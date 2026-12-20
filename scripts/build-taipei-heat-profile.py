#!/usr/bin/env python3
"""
Build scooter/taipei-heat-profile.json for Taipei City's scooter availability heatmap.

Combines up to 3 data sources:
  1. Worker /forecast (Cloudflare KV hourly average remaining spaces, taipei_pma_forecast)
  2. Taipei MRT hourly OD flow CSV (dataset 63f31c7e-7fc3-418b-bd82-b95158755b4d, mrt_od)
  3. TDX Taipei roadside parking dynamic/segment data (--tdx, when TDX_CLIENT_ID /
     TDX_CLIENT_SECRET are set), otherwise falls back to off-street lot capacity &
     fee-tier proxy (roadside_proxy).

Pure Python 3 stdlib; safe to run in GitHub Actions or locally.
"""

from __future__ import annotations

import argparse
import concurrent.futures
import csv
import datetime as dt
import io
import json
import math
import os
import re
import sys
import urllib.parse
import urllib.request
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_PATH = ROOT / "scooter" / "taipei-heat-profile.json"
LOTS_PATH = ROOT / "scooter" / "lots.json"
STREET_PATH = ROOT / "scooter" / "street.json"

MRT_INDEX_URL = (
    "https://data.taipei/api/dataset/63f31c7e-7fc3-418b-bd82-b95158755b4d"
    "/resource/eb481f58-1238-4cff-8caa-fa7bb20cb4f4/download"
)
MRT_STATIONS_URL = (
    "https://raw.githubusercontent.com/3cmFatHome/taipei-metro-stations/master/taipei.csv"
)
WORKER_FORECAST_BASE = "https://motorbang-live.mathew0504.workers.dev/forecast"
TAIPEI_DESC_URL = "https://tcgbusfs.blob.core.windows.net/blobtcmsv/TCMSV_alldesc.json"
TDX_TOKEN_URL = (
    "https://tdx.transportdata.tw/auth/realms/TDXConnect/protocol/openid-connect/token"
)
TDX_ROADSIDE_URL = (
    "https://tdx.transportdata.tw/api/basic/v1/Parking/OnStreet/"
    "ParkingSegmentAvailability/City/Taipei?$format=JSON"
)

TAIPEI_LAT_MIN, TAIPEI_LAT_MAX = 24.96, 25.16
TAIPEI_LNG_MIN, TAIPEI_LNG_MAX = 121.45, 121.66
MAX_BYTES = 79_000  # strictly under 80 KB

# Baseline Taipei hourly fullness curves (0-100) used when smoothing sparse stations/cells
DEFAULT_WEEKDAY = [
    22, 18, 16, 16, 18, 25, 38, 55,
    70, 78, 75, 72, 76, 74, 70, 68,
    72, 80, 88, 86, 78, 64, 48, 32,
]
DEFAULT_WEEKEND = [
    28, 22, 18, 16, 16, 18, 24, 32,
    42, 52, 64, 74, 80, 86, 90, 90,
    86, 84, 88, 86, 76, 62, 46, 34,
]


def http_get_bytes(url: str, timeout: int = 30, headers: dict | None = None) -> bytes:
    hdrs = {"User-Agent": "motorbang-heat-profile/1.0"}
    if headers:
        hdrs.update(headers)
    req = urllib.request.Request(url, headers=hdrs)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def norm_station(name: str) -> str:
    s = name.strip().replace("台", "臺")
    s = re.sub(r"\s+", "", s)
    if s.endswith("站") and len(s) > 1:
        s = s[:-1]
    return s


def load_env_file() -> None:
    env_path = ROOT / ".env"
    if not env_path.exists():
        return
    for line in env_path.read_text(encoding="utf-8", errors="ignore").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


def fetch_mrt_station_coords() -> dict[str, tuple[float, float]]:
    raw = http_get_bytes(MRT_STATIONS_URL, timeout=20).decode("utf-8-sig", errors="ignore")
    coords: dict[str, tuple[float, float]] = {}
    sums: dict[str, list[list[float]]] = defaultdict(lambda: [[], []])
    for row in csv.DictReader(io.StringIO(raw)):
        name = norm_station(row.get("station_name_tw") or "")
        if not name:
            continue
        try:
            lat = float(row["lat"])
            lng = float(row["lon"])
        except (KeyError, ValueError, TypeError):
            continue
        if TAIPEI_LAT_MIN - 0.05 <= lat <= TAIPEI_LAT_MAX + 0.05 and TAIPEI_LNG_MIN - 0.05 <= lng <= TAIPEI_LNG_MAX + 0.05:
            sums[name][0].append(lat)
            sums[name][1].append(lng)
    for name, (lats, lngs) in sums.items():
        coords[name] = (sum(lats) / len(lats), sum(lngs) / len(lngs))
    return coords


def fetch_latest_mrt_od_url() -> tuple[str, str]:
    raw = http_get_bytes(MRT_INDEX_URL, timeout=25).decode("utf-8-sig", errors="ignore")
    rows = list(csv.reader(io.StringIO(raw)))
    best_ym = ""
    best_url = ""
    for row in rows[1:]:
        if len(row) < 4:
            continue
        year = row[1].strip()
        month = row[2].strip().zfill(2)
        url = row[3].strip()
        if not (year.isdigit() and month.isdigit() and url.startswith("http")):
            continue
        ym = f"{year}-{month}"
        if ym >= best_ym:
            best_ym = ym
            best_url = url
    if not best_url:
        raise RuntimeError("No MRT OD CSV URL found in index")
    return best_ym, best_url


def fetch_mrt_od_profiles(
    station_coords: dict[str, tuple[float, float]], timeout: int = 90
) -> tuple[list[dict], str]:
    ym, od_url = fetch_latest_mrt_od_url()
    print(f"[mrt_od] Downloading {ym} CSV: {od_url}", flush=True)

    # Stream CSV to avoid loading whole multi-tens-of-MB file into RAM
    req = urllib.request.Request(od_url, headers={"User-Agent": "motorbang-heat-profile/1.0"})
    # station -> dayType ('w' or 'e') -> 24-hour lists
    entries: dict[str, dict[str, list[float]]] = defaultdict(
        lambda: {"w": [0.0] * 24, "e": [0.0] * 24}
    )
    exits: dict[str, dict[str, list[float]]] = defaultdict(
        lambda: {"w": [0.0] * 24, "e": [0.0] * 24}
    )
    dates_seen: dict[str, set[str]] = {"w": set(), "e": set()}
    day_cache: dict[str, str] = {}

    with urllib.request.urlopen(req, timeout=timeout) as resp:
        text_stream = io.TextIOWrapper(resp, encoding="utf-8-sig", errors="ignore")
        reader = csv.reader(text_stream)
        header = next(reader, None)
        if not header or len(header) < 5:
            raise RuntimeError("Unexpected MRT OD CSV header")
        for row in reader:
            if len(row) < 5:
                continue
            date_s, hour_s, orig_s, dest_s, cnt_s = row[0], row[1], row[2], row[3], row[4]
            try:
                hour = int(hour_s)
                cnt = float(cnt_s)
            except ValueError:
                continue
            if not (0 <= hour <= 23) or cnt <= 0:
                continue
            dt_key = day_cache.get(date_s)
            if dt_key is None:
                try:
                    d = dt.date.fromisoformat(date_s.strip())
                    dt_key = "e" if d.weekday() >= 5 else "w"
                except ValueError:
                    continue
                day_cache[date_s] = dt_key
                dates_seen[dt_key].add(date_s.strip())
            orig = norm_station(orig_s)
            dest = norm_station(dest_s)
            if orig in station_coords:
                entries[orig][dt_key][hour] += cnt
            if dest in station_coords:
                exits[dest][dt_key][hour] += cnt

    n_w = max(1, len(dates_seen["w"]))
    n_e = max(1, len(dates_seen["e"]))

    # Compute citywide station totals for relative busyness weighting
    station_totals = {}
    for name in station_coords:
        tot_w = sum(entries[name]["w"]) / n_w + sum(exits[name]["w"]) / n_w
        tot_e = sum(entries[name]["e"]) / n_e + sum(exits[name]["e"]) / n_e
        if tot_w + tot_e > 0:
            station_totals[name] = (tot_w, tot_e)

    if not station_totals:
        raise RuntimeError("No MRT OD records matched Taipei station coordinates")

    max_log_tot = max(math.log1p(v[0] + v[1]) for v in station_totals.values())
    stations_out = []
    for name, (tot_w, tot_e) in station_totals.items():
        lat, lng = station_coords[name]
        busy = math.log1p(tot_w + tot_e) / max_log_tot  # 0..1
        curves = {}
        for k, n_days, base_curve in (("w", n_w, DEFAULT_WEEKDAY), ("e", n_e, DEFAULT_WEEKEND)):
            # Arrival (exits) drives parking demand slightly more than departures (entries)
            raw = [
                (0.65 * exits[name][k][h] + 0.35 * entries[name][k][h]) / n_days
                for h in range(24)
            ]
            peak = max(raw) or 1.0
            norm = []
            for h in range(24):
                rel = raw[h] / peak  # 0..1 station shape
                # Blend station shape with busyness scale & modest floor
                val = (0.14 + 0.86 * rel) * (0.68 + 0.32 * busy) * 100.0
                # Lightly stabilize overnight hours (0-5) when MRT is closed
                if h in (1, 2, 3, 4) and raw[h] < peak * 0.02:
                    val = base_curve[h] * (0.8 + 0.25 * busy)
                norm.append(max(5, min(98, round(val))))
            curves[k] = norm
        stations_out.append({"name": name, "lat": lat, "lng": lng, "busy": busy, **curves})

    print(
        f"[mrt_od] Loaded {len(stations_out)} stations (w_days={len(dates_seen['w'])}, e_days={len(dates_seen['e'])})",
        flush=True,
    )
    return stations_out, ym


def fetch_worker_forecast(lots_by_id: dict[str, tuple[float, float, int]]) -> tuple[list[dict], int]:
    """Fetch Worker /forecast for all 48 (dayType, hour) buckets. Keep lots with samples >= 3."""
    def _one(args: tuple[str, int]):
        day_type, hour = args
        url = f"{WORKER_FORECAST_BASE}?dayType={day_type}&hour={hour}"
        try:
            data = json.loads(http_get_bytes(url, timeout=10).decode("utf-8"))
            return day_type, hour, data
        except Exception:
            return day_type, hour, None

    tasks = [(d, h) for d in ("weekday", "weekend") for h in range(24)]
    lot_curves: dict[str, dict[str, dict[int, float]]] = defaultdict(lambda: {"w": {}, "e": {}})
    buckets_ready = 0

    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as ex:
        for day_type, hour, data in ex.map(_one, tasks):
            if not data or not data.get("ready"):
                continue
            buckets_ready += 1
            k = "w" if day_type == "weekday" else "e"
            lots = data.get("lots") or {}
            for key, rec in lots.items():
                if not key.startswith("motor:"):
                    continue
                if not isinstance(rec, dict) or (rec.get("samples") or 0) < 3:
                    continue
                lid = key.split(":", 1)[1]
                if lid not in lots_by_id:
                    continue
                _, _, cap = lots_by_id[lid]
                if cap <= 0:
                    continue
                avg_avail = float(rec.get("avgAvail", 0))
                fullness = max(0.0, min(100.0, (1.0 - avg_avail / cap) * 100.0))
                lot_curves[lid][k][hour] = fullness

    records = []
    for lid, curves in lot_curves.items():
        if not curves["w"] and not curves["e"]:
            continue
        lat, lng, cap = lots_by_id[lid]
        records.append({"id": lid, "lat": lat, "lng": lng, "cap": cap, **curves})
    print(f"[forecast] Ready buckets={buckets_ready}/48, qualified motor lots(samples>=3)={len(records)}", flush=True)
    return records, buckets_ready


def fetch_tdx_roadside() -> list[dict] | None:
    """Optional TDX Taipei on-street parking segment availability (requires TDX keys)."""
    cid = os.environ.get("TDX_CLIENT_ID", "").strip()
    csec = os.environ.get("TDX_CLIENT_SECRET", "").strip()
    if not cid or not csec:
        return None
    try:
        body = urllib.parse.urlencode(
            {
                "grant_type": "client_credentials",
                "client_id": cid,
                "client_secret": csec,
            }
        ).encode("utf-8")
        req = urllib.request.Request(
            TDX_TOKEN_URL,
            data=body,
            headers={"Content-Type": "application/x-www-form-urlencoded"},
        )
        with urllib.request.urlopen(req, timeout=15) as resp:
            token = json.loads(resp.read().decode("utf-8"))["access_token"]
        raw = http_get_bytes(
            TDX_ROADSIDE_URL,
            timeout=20,
            headers={"Authorization": f"Bearer {token}"},
        )
        data = json.loads(raw.decode("utf-8"))
        segs = data.get("CurbParkingSegmentAvailabilities") or []
        out = []
        for s in segs:
            pos = s.get("Position") or {}
            lat, lng = pos.get("PositionLat"), pos.get("PositionLon")
            total = s.get("TotalSpaces") or 0
            avail = s.get("AvailableSpaces")
            if lat is None or lng is None or total <= 0 or avail is None:
                continue
            out.append(
                {
                    "lat": float(lat),
                    "lng": float(lng),
                    "fullness": max(0.0, min(100.0, (1.0 - float(avail) / float(total)) * 100.0)),
                }
            )
        return out or None
    except Exception as exc:
        print(f"[tdx] Skipped ({exc})", flush=True)
        return None


def fetch_roadside_proxy_weights(taipei_lots: list[dict]) -> list[dict]:
    """
    Without TDX keys, derive regional roadside pressure weights from Taipei off-street
    static parking descriptions (hourly pay rate / commercial intensity) & lot capacity.
    """
    pay_bonus_by_id: dict[str, float] = {}
    try:
        raw = json.loads(http_get_bytes(TAIPEI_DESC_URL, timeout=20).decode("utf-8", errors="ignore"))
        for p in (raw.get("data") or {}).get("park") or []:
            pid = str(p.get("id") or "")
            pay = str(p.get("payex") or "")
            # Higher hourly rates correlate with tighter core commercial districts
            m = re.findall(r"(\d+)\s*元", pay)
            if m:
                rate = min(100, max(int(x) for x in m))
                pay_bonus_by_id[pid] = max(0.0, min(1.0, (rate - 20) / 60.0))
    except Exception as exc:
        print(f"[roadside_proxy] Static fee lookup skipped ({exc}); using capacity density", flush=True)

    pts = []
    for lot in taipei_lots:
        cap = lot["cap"]
        bonus = pay_bonus_by_id.get(lot["id"], 0.35)
        # Weight = modest capacity + fee tier intensity (0.75..1.18 multiplier)
        weight = 0.78 + 0.24 * bonus + min(0.14, math.log10(cap + 1) * 0.045)
        pts.append({"lat": lot["lat"], "lng": lot["lng"], "weight": weight, "cap": cap})
    return pts


def load_local_taipei_inputs() -> tuple[list[dict], dict[str, tuple[float, float, int]], list[tuple[float, float]]]:
    lots_raw = json.loads(LOTS_PATH.read_text(encoding="utf-8"))
    taipei_lots = []
    lots_by_id: dict[str, tuple[float, float, int]] = {}
    for row in lots_raw.get("臺北市") or []:
        # [name, addr, cap, lat, lng, id]
        if len(row) < 6:
            continue
        cap = int(row[2] or 0)
        lat = float(row[3])
        lng = float(row[4])
        lid = str(row[5] or "")
        taipei_lots.append({"id": lid, "lat": lat, "lng": lng, "cap": cap})
        if lid:
            lots_by_id[lid] = (lat, lng, cap)

    street_raw = json.loads(STREET_PATH.read_text(encoding="utf-8")).get("taipei") or {}
    groups = street_raw.get("groups") or {}
    street_pts: list[tuple[float, float]] = []
    for xy in groups.values():
        for i in range(0, len(xy) - 1, 2):
            lat = 25.0 + xy[i] / 1e6
            lng = 121.5 + xy[i + 1] / 1e6
            if TAIPEI_LAT_MIN <= lat <= TAIPEI_LAT_MAX and TAIPEI_LNG_MIN <= lng <= TAIPEI_LNG_MAX:
                street_pts.append((lat, lng))
    return taipei_lots, lots_by_id, street_pts


def idw_blend(
    lat: float,
    lng: float,
    mrt_stations: list[dict],
    kv_lots: list[dict],
    proxy_pts: list[dict],
    tdx_pts: list[dict] | None,
) -> dict[str, list[int]]:
    # 1. Nearest MRT station hourly curve (IDW within ~1.8 km)
    mrt_w_sum = 0.0
    mrt_curve = {"w": [0.0] * 24, "e": [0.0] * 24}
    for st in mrt_stations:
        d = math.hypot(lat - st["lat"], lng - st["lng"])
        if d > 0.020:
            continue
        w = 1.0 / ((d + 0.0025) ** 1.6)
        mrt_w_sum += w
        for h in range(24):
            mrt_curve["w"][h] += st["w"][h] * w
            mrt_curve["e"][h] += st["e"][h] * w

    # 2. Roadside proxy regional pressure multiplier (or TDX live adjustment)
    p_w_sum = 0.0
    p_val_sum = 0.0
    for pt in proxy_pts:
        d = math.hypot(lat - pt["lat"], lng - pt["lng"])
        if d > 0.015:
            continue
        w = 1.0 / (d + 0.003)
        p_w_sum += w
        p_val_sum += pt["weight"] * w
    proxy_mult = (p_val_sum / p_w_sum) if p_w_sum > 0 else 0.92

    tdx_bias = 0.0
    if tdx_pts:
        tw = ts = 0.0
        for pt in tdx_pts:
            d = math.hypot(lat - pt["lat"], lng - pt["lng"])
            if d > 0.012:
                continue
            w = 1.0 / (d + 0.002)
            tw += w
            ts += pt["fullness"] * w
        if tw > 0:
            tdx_bias = ((ts / tw) - 60.0) * 0.15

    # 3. Build 24-hour curves combining MRT + baseline + proxy + KV historical (if any)
    out: dict[str, list[int]] = {"w": [], "e": []}
    for k, base in (("w", DEFAULT_WEEKDAY), ("e", DEFAULT_WEEKEND)):
        for h in range(24):
            if mrt_w_sum > 0:
                mrt_h = mrt_curve[k][h] / mrt_w_sum
                est = mrt_h * 0.65 + base[h] * 0.35
            else:
                est = float(base[h])
            est = est * proxy_mult + tdx_bias

            # Blend in nearby KV historical lots when present for this exact (k, h)
            kw = ks = 0.0
            for lot in kv_lots:
                if h not in lot[k]:
                    continue
                d = math.hypot(lat - lot["lat"], lng - lot["lng"])
                if d > 0.015:
                    continue
                w = 1.0 / (d + 0.002)
                kw += w
                ks += lot[k][h] * w
            if kw > 0:
                est = (ks / kw) * 0.55 + est * 0.45

            out[k].append(max(5, min(98, round(est))))
    return out


def build_grid(
    step: float,
    street_pts: list[tuple[float, float]],
    taipei_lots: list[dict],
    mrt_stations: list[dict],
    kv_lots: list[dict],
    proxy_pts: list[dict],
    tdx_pts: list[dict] | None,
) -> dict[str, dict[str, list[int]]]:
    cell_hits: dict[tuple[int, int], int] = defaultdict(int)
    for lat, lng in street_pts:
        cell_hits[(round(lat / step), round(lng / step))] += 1
    for lot in taipei_lots:
        cell_hits[(round(lot["lat"] / step), round(lot["lng"] / step))] += 10
    for st in mrt_stations:
        lat, lng = st["lat"], st["lng"]
        if TAIPEI_LAT_MIN <= lat <= TAIPEI_LAT_MAX and TAIPEI_LNG_MIN <= lng <= TAIPEI_LNG_MAX:
            cell_hits[(round(lat / step), round(lng / step))] += 25

    cells = {}
    for (li, gi) in sorted(cell_hits.keys()):
        lat = li * step
        lng = gi * step
        cells[f"{li},{gi}"] = idw_blend(lat, lng, mrt_stations, kv_lots, proxy_pts, tdx_pts)
    return cells


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--tdx", action="store_true", help="Enable TDX roadside parking lookup")
    parser.add_argument("--out", type=Path, default=OUT_PATH)
    args = parser.parse_args()

    load_env_file()
    taipei_lots, lots_by_id, street_pts = load_local_taipei_inputs()
    print(f"[local] Taipei lots={len(taipei_lots)}, street_pts={len(street_pts)}", flush=True)

    sources = []
    mrt_stations: list[dict] = []
    mrt_ym = ""
    try:
        coords = fetch_mrt_station_coords()
        mrt_stations, mrt_ym = fetch_mrt_od_profiles(coords)
        sources.append("mrt_od")
    except Exception as exc:
        print(f"[mrt_od] WARNING: failed ({exc})", file=sys.stderr)

    kv_lots, ready_buckets = fetch_worker_forecast(lots_by_id)
    if ready_buckets > 0 and kv_lots:
        sources.append("taipei_pma_forecast")

    tdx_pts = fetch_tdx_roadside() if args.tdx else None
    if tdx_pts:
        sources.append("tdx_roadside")
        proxy_pts = fetch_roadside_proxy_weights(taipei_lots)
    else:
        proxy_pts = fetch_roadside_proxy_weights(taipei_lots)
        sources.append("roadside_proxy")

    if not mrt_stations and not kv_lots:
        print("[error] Both MRT OD and KV forecast failed; keeping existing profile.", file=sys.stderr)
        return 1

    # Choose the finest grid step (starting at 0.003 ~= 300m) that stays strictly < 80 KB
    chosen_step = 0.003
    chosen_bytes = b""
    chosen_cells = {}
    for step in (0.003, 0.004, 0.005, 0.006, 0.007, 0.008, 0.009, 0.010):
        cells = build_grid(step, street_pts, taipei_lots, mrt_stations, kv_lots, proxy_pts, tdx_pts)
        payload = {
            "version": dt.date.today().isoformat(),
            "mrtMonth": mrt_ym or None,
            "step": step,
            "sources": sources,
            "cells": cells,
        }
        raw = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        print(f"[grid] step={step} cells={len(cells)} size={len(raw)} bytes", flush=True)
        chosen_step, chosen_bytes, chosen_cells = step, raw, cells
        if len(raw) <= MAX_BYTES:
            break

    if len(chosen_bytes) > MAX_BYTES:
        # Safety cap: keep densest cells so file strictly remains under 80 KB
        density: dict[str, int] = defaultdict(int)
        for lat, lng in street_pts:
            density[f"{round(lat / chosen_step)},{round(lng / chosen_step)}"] += 1
        for lot in taipei_lots:
            density[f"{round(lot['lat'] / chosen_step)},{round(lot['lng'] / chosen_step)}"] += 10
        for st in mrt_stations:
            density[f"{round(st['lat'] / chosen_step)},{round(st['lng'] / chosen_step)}"] += 25
        top_keys = sorted(chosen_cells.keys(), key=lambda k: density[k], reverse=True)
        trimmed = dict(chosen_cells)
        while len(chosen_bytes) > MAX_BYTES and top_keys:
            drop_k = top_keys.pop()
            trimmed.pop(drop_k, None)
            payload["cells"] = trimmed
            chosen_bytes = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        chosen_cells = trimmed

    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_bytes(chosen_bytes)
    print(
        f"[done] Wrote {args.out} | step={chosen_step} | cells={len(chosen_cells)} "
        f"| size={len(chosen_bytes)} bytes ({len(chosen_bytes)/1024:.1f} KB) | sources={sources}",
        flush=True,
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

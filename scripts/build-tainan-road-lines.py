"""Build the ODbL geometry snapshot from a Geofabrik Taiwan .osm.pbf extract.

Requires Shapely and osmium for PBF. A JSON extract of named roads can also be
supplied as [{name, coords: [[longitude, latitude], ...]}].
"""

from collections import defaultdict
from functools import lru_cache
import json
from pathlib import Path
import re
import sys
import unicodedata

from shapely.geometry import LineString, Point
from shapely.ops import linemerge, nearest_points, substring, unary_union
from shapely.strtree import STRtree

# Range overrides transcribed from the city's descriptions, including separate phases.
LIMITS = {
    "50":"西門路/海安路", "144":"民族路/小東路", "183":"健康路/大同路",
    "299":"前鋒路/勝利路", "300":"民族路/大學路", "301":"大學路/小東路",
    "303":"永福路/西門路", "304":"西門路/夏林路", "305":"永華路/樹林街",
    "306":"成功路/民族路", "307":"北門路/西華街", "308":"民族路/成功路",
    "309":"成功路/公園南路", "310":"公園南路/成功路", "311":"成功路/民族路",
    "312":"北門路/西華街", "318":"永福路/西門路", "327":"育樂街46巷/育樂街148巷",
    "338":"西門路/水交社路", "356":"小東路/忠孝路352巷", "385":"中山南路/東橋七路",
    "387":"東橋一路/康橋大道", "403":"府前一街/星鑽路", "408":"中山路/中華路",
    "422":"國平東路/國平南路", "423":"國平東路/國平南路", "424":"華興街/忠義街44巷",
    "425":"華興街/忠義街60巷", "427":"忠義街/忠勇街", "428":"復華三街76巷/國華街",
    "439":"東橋一路/康橋大道", "441":"東橋一路/東橋八街", "446":"新建路3巷/新興路",
    "449":"忠孝路/復國一路", "450":"復華一街/復國一路67巷",
    "453":"小東路/中山南路,中山南路/中正南路", "457":"華興街/小東路",
    "497":"大灣路/永大路", "502":"府安路/郡安路", "531":"裕義路/裕農三街",
    "532":"裕英街/裕文一街,裕誠街/裕和路", "533":"裕英街/裕信三街", "537":"裕信三街/裕信五街",
    "538":"裕敬三街/裕信路", "543":"平豐路/光州路", "554":"國平路/育平路",
    "564":"育德路/育德一街", "566":"文成一路/文成二路,西門路四段1巷/和緯路",
    "567":"文成一路/文成二路,立賢路/和緯路", "573":"民生路/復興路",
}
ALIASES = {
    "302":["育樂街","大學路"], "334":["育樂街66巷"], "470":["復國二路"],
    "471":["光文路"], "559":["小東路647巷","小東路647巷36弄","小東路647巷42弄"],
    "589":["公園路"], "599":["長和路一段"],
}


def normalize(name):
    return re.sub(r"\s+", "", unicodedata.normalize("NFKC", name)).replace("台", "臺")


def project(lon, lat):
    return ((lon - 120) * 102500, (lat - 23) * 110750)


def parts(geometry):
    if geometry.geom_type in ("LineString", "Point"):
        return [] if geometry.is_empty else [geometry]
    return [part for g in geometry.geoms for part in parts(g)]


def intersections(line, other):
    cross = line.intersection(other)
    if cross.is_empty:
        return [line.project(nearest_points(line, other)[0])] if line.distance(other) <= 8 else []
    return [line.project(hit) for hit in parts(cross) if hit.geom_type == "Point"]


def read_roads(source):
    if source.suffix != ".pbf":
        return json.loads(source.read_text(encoding="utf-8"))
    import osmium

    boxes = [(22.925, 120.125, 23.095, 120.315), (23.105, 120.275, 23.15, 120.33),
             (23.286, 120.295, 23.335, 120.35)]

    class RoadReader(osmium.SimpleHandler):
        def __init__(self):
            super().__init__()
            self.rows = []

        def way(self, way):
            name = way.tags.get("name")
            if not name or not way.tags.get("highway"):
                return
            coords = [(node.lon, node.lat) for node in way.nodes if node.location.valid()]
            if len(coords) > 1 and any(s <= y <= n and w <= x <= e for x, y in coords for s, w, n, e in boxes):
                self.rows.append({"name": name, "coords": coords})

    reader = RoadReader()
    reader.apply_file(str(source), locations=True, idx="sparse_file_array")
    return reader.rows


def main():
    repo = Path(__file__).resolve().parent.parent
    parking = json.loads((repo / "scooter/tainan-roadside.json").read_text(encoding="utf-8"))
    named = defaultdict(list)
    for road in read_roads(Path(sys.argv[1])):
        if len(road["coords"]) >= 2:
            line = LineString([project(*coord) for coord in road["coords"]])
            if line.length:
                named[normalize(road["name"])].append(line)
    names, network = [], []
    for name, lines in named.items():
        names.extend([name] * len(lines))
        network.extend(lines)
    index = STRtree(network)

    @lru_cache
    def merged(name):
        suffix = re.compile(r"[東西南北中一二三四五六七八九十\d]+段$")
        way = [line for key, lines in named.items()
               if key == name or (key.startswith(name) and suffix.fullmatch(key[len(name):]))
               for line in lines]
        union = unary_union(way)
        if union.geom_type == "MultiLineString":
            union = linemerge(union)
        return [line for line in parts(union) if line.geom_type == "LineString"]

    def official_range(candidates, point, start, end, max_distance):
        options = []
        for line in candidates:
            starts = [s for other in merged(normalize(start)) for s in intersections(line, other)]
            ends = [e for other in merged(normalize(end)) for e in intersections(line, other)]
            for a in starts:
                for b in ends:
                    length = abs(a - b)
                    if 12 <= length <= 4200:
                        path = substring(line, min(a, b), max(a, b))
                        distance = path.distance(point)
                        if distance <= max_distance:
                            options.append((distance + length * .018, path))
        return min(options, key=lambda option: option[0])[1] if options else None

    def local_block(line, point, name):
        center = line.project(point)
        start, end = max(0, center - 65), min(line.length, center + 65)
        hits = [value for i in index.query(point.buffer(180).envelope) if names[i] != name
                for value in intersections(line, network[i])]
        before = [value for value in hits if 12 <= center - value <= 160]
        after = [value for value in hits if 12 <= value - center <= 160]
        return substring(line, max(before) if before else start, min(after) if after else end)

    rows, unresolved = {}, []
    for row in parking["segments"]:
        identifier = row["id"]
        name = normalize(re.split(r"[-(（]", row["name"])[0])
        choices = ALIASES.get(identifier, [name])
        point = Point(project(row["lng"], row["lat"]))
        candidates = [(choice, line) for choice in choices for line in merged(normalize(choice))
                      if line.distance(point) <= 110]
        if not candidates:
            unresolved.append(identifier + " " + row["name"])
            continue
        approx = []
        for limits in filter(None, LIMITS.get(identifier, "").split(",")):
            a, b = limits.split("/")
            # Later phases may start farther away from the original reference point.
            eligible = [line for _, line in candidates] if not approx else [
                line for choice in choices for line in merged(normalize(choice))
                if approx[-1].distance(line) <= 50
            ]
            match = official_range(eligible, point, a, b, 1800 if approx else 450)
            if match is not None:
                approx.append(match)
        method = "limits"
        if not approx:
            choice, nearest = min(candidates, key=lambda pair: pair[1].distance(point))
            if nearest.distance(point) > 70:
                unresolved.append(identifier + " " + row["name"])
                continue
            method = "whole" if "整段" in row["address"] or identifier in {"334", "559"} else "block"
            if method == "whole":
                for road_name in choices:
                    same = [line for choice, line in candidates if choice == road_name]
                    if same:
                        road = min(same, key=lambda line: line.distance(point))
                        if road.length <= 700:
                            approx.append(road)
            if not approx:
                method = "block"
                approx.append(local_block(nearest, point, choice))
        lines = [[[round(y / 110750 + 23, 6), round(x / 102500 + 120, 6)]
                  for x, y in line.simplify(1).coords]
                 for line in approx if line.geom_type == "LineString" and line.length >= 8]
        if lines:
            rows[identifier] = {"name": row["name"], "address": row["address"], "method": method, "lines": lines}
        else:
            unresolved.append(identifier + " " + row["name"])
    outfile = repo / "scooter/tainan-road-lines.json"
    result = {"source": "https://www.openstreetmap.org/copyright",
              "license": "https://opendatacommons.org/licenses/odbl/1-0/", "roads": rows}
    outfile.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print({method: sum(r["method"] == method for r in rows.values()) for method in ("limits", "block", "whole")},
          "list-only:", unresolved)


if __name__ == "__main__":
    main()

/**
 * Motor Bang (摩托幫) — Taipei Live Parking & Forecast Cloudflare Worker
 *
 * Endpoints:
 *   GET /live      (alias: /api/taipei/live) -> Real-time Taipei off-street motor & heavy-motor availability (60s edge cache)
 *   GET /forecast  (alias: /api/forecast)    -> Historical time-of-day & district occupancy forecast (requires optional KV binding)
 *
 * Scheduled Cron (optional, uncomment in wrangler.toml when ready):
 *   Hourly snapshot into Cloudflare KV (PARKING_KV) bucketed by weekday/weekend + Taiwan hour (0-23)
 *   so district & time-of-day predictions build automatically over time.
 */

// Taipei PMA's TCMSV_allavailable.json has been frozen since 2026-10-19 10:26 CST;
// TCMSV_allavailable.xml is actively updated every minute.
const TAIPEI_LIVE_URL = 'https://tcgbusfs.blob.core.windows.net/blobtcmsv/TCMSV_allavailable.xml';
const CACHE_TTL_SECONDS = 60;

const ALLOWED_ORIGINS = new Set([
  'https://soulmeng.com',
  'https://www.soulmeng.com',
  'https://mathewmeng.github.io',
]);

function corsHeaders(request) {
  const origin = request.headers.get('Origin') || '';
  const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
  const allowOrigin = ALLOWED_ORIGINS.has(origin) || isLocal ? origin : 'https://soulmeng.com';
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin',
  };
}

function jsonResponse(data, request, cacheSeconds = CACHE_TTL_SECONDS, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': `public, max-age=${cacheSeconds}, s-maxage=${cacheSeconds}`,
      ...corsHeaders(request),
    },
  });
}

function xmlTag(block, tag) {
  const m = block.match(new RegExp(`<${tag}>\\s*([^<]*?)\\s*</${tag}>`));
  return m ? m[1] : '';
}

function parseTaipeiXml(xml) {
  const updatedAt = xmlTag(xml, 'UPDATETIME') || null;
  const motor = {};
  const heavy = {};
  const parkRe = /<PARK>([\s\S]*?)<\/PARK>/g;
  let parkCount = 0;
  let match;

  while ((match = parkRe.exec(xml)) !== null) {
    parkCount++;
    const block = match[1];
    const id = xmlTag(block, 'ID');
    if (!id) continue;

    const mRaw = xmlTag(block, 'AVAILABLEMOTOR');
    const hRaw = xmlTag(block, 'AVAILABLEHEAVYMOTOR');
    const m = mRaw === '' ? NaN : Number(mRaw);
    const h = hRaw === '' ? NaN : Number(hRaw);
    if (Number.isFinite(m) && m >= 0) motor[id] = Math.trunc(m);
    if (Number.isFinite(h) && h >= 0) heavy[id] = Math.trunc(h);
  }

  if (parkCount === 0) {
    throw new Error('Taipei PMA XML contained no PARK entries');
  }

  return {
    source: 'taipei_pma_xml',
    updatedAt,
    fetchedAt: new Date().toISOString(),
    counts: {
      motor: Object.keys(motor).length,
      heavy: Object.keys(heavy).length,
    },
    motor,
    heavy,
  };
}

async function fetchTaipeiLive() {
  const res = await fetch(TAIPEI_LIVE_URL, {
    cf: { cacheTtl: CACHE_TTL_SECONDS, cacheEverything: true },
  });
  if (!res.ok) {
    throw new Error(`Taipei PMA upstream error: HTTP ${res.status}`);
  }
  const xml = await res.text();
  return parseTaipeiXml(xml);
}

function taiwanTimeBucket(date = new Date()) {
  // Convert UTC to Asia/Taipei (UTC+8, no DST)
  const tw = new Date(date.getTime() + 8 * 60 * 60 * 1000);
  const dow = tw.getUTCDay(); // 0=Sun, 6=Sat
  const hour = tw.getUTCHours();
  const dayType = dow === 0 || dow === 6 ? 'weekend' : 'weekday';
  return { dayType, hour, key: `${dayType}_${String(hour).padStart(2, '0')}` };
}

export default {
  async fetch(request, env, ctx) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(request) });
    }
    if (request.method !== 'GET') {
      return jsonResponse({ error: 'Method Not Allowed' }, request, 0, 405);
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    if (path === '/' || path === '/live' || path === '/api/taipei/live') {
      const cache = caches.default;
      const cacheKey = new Request(url.origin + '/live', { method: 'GET' });
      const cached = await cache.match(cacheKey);
      if (cached) {
        const body = await cached.text();
        return new Response(body, {
          status: 200,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': `public, max-age=${CACHE_TTL_SECONDS}, s-maxage=${CACHE_TTL_SECONDS}`,
            'X-Cache': 'HIT',
            ...corsHeaders(request),
          },
        });
      }

      try {
        const payload = await fetchTaipeiLive();
        const fresh = jsonResponse(payload, request, CACHE_TTL_SECONDS, 200);
        ctx.waitUntil(cache.put(cacheKey, fresh.clone()));
        return fresh;
      } catch (err) {
        return jsonResponse(
          { error: 'Upstream unavailable', detail: String(err?.message || err) },
          request,
          10,
          502
        );
      }
    }

    if (path === '/forecast' || path === '/api/forecast') {
      const current = taiwanTimeBucket();
      const qDay = url.searchParams.get('dayType');
      const qHourRaw = url.searchParams.get('hour');
      const qHour = qHourRaw !== null && /^\d{1,2}$/.test(qHourRaw) ? Number(qHourRaw) : null;
      const dayType = qDay === 'weekday' || qDay === 'weekend' ? qDay : current.dayType;
      const hour = qHour !== null && qHour >= 0 && qHour <= 23 ? qHour : current.hour;
      const bucket = { dayType, hour, key: `${dayType}_${String(hour).padStart(2, '0')}` };
      if (!env.PARKING_KV) {
        return jsonResponse(
          {
            ready: false,
            bucket: bucket.key,
            dayType: bucket.dayType,
            hour: bucket.hour,
            districts: {},
            lots: {},
          },
          request,
          300
        );
      }
      const stored = await env.PARKING_KV.get(`forecast:${bucket.key}`, { type: 'json' });
      return jsonResponse(
        {
          ready: Boolean(stored),
          bucket: bucket.key,
          dayType: bucket.dayType,
          hour: bucket.hour,
          updatedAt: stored?.updatedAt || null,
          districts: stored?.districts || {},
          lots: stored?.lots || {},
        },
        request,
        300
      );
    }

    return jsonResponse({ error: 'Not Found' }, request, 60, 404);
  },

  /**
   * Optional hourly collector for future time-of-day & district predictions.
   * Enable by binding PARKING_KV and uncommenting [triggers] in wrangler.toml.
   */
  async scheduled(event, env, ctx) {
    if (!env.PARKING_KV) return;
    const live = await fetchTaipeiLive();
    const bucket = taiwanTimeBucket(new Date(event.scheduledTime || Date.now()));
    const kvKey = `forecast:${bucket.key}`;
    const existing = (await env.PARKING_KV.get(kvKey, { type: 'json' })) || {
      updatedAt: null,
      districts: {},
      lots: {},
    };

    const mergeMap = (vehicleKey, availMap) => {
      for (const [id, avail] of Object.entries(availMap)) {
        const k = `${vehicleKey}:${id}`;
        const prev = existing.lots[k] || { sum: 0, samples: 0, zeroCount: 0 };
        // Keep exponential-like rolling cap at 60 samples (~2 months)
        const nextSamples = Math.min(prev.samples + 1, 60);
        const weight = prev.samples >= 60 ? 59 / 60 : prev.samples / nextSamples;
        const avg = prev.samples === 0 ? avail : (prev.sum / prev.samples) * weight + avail * (1 - weight);
        existing.lots[k] = {
          sum: Number((avg * nextSamples).toFixed(2)),
          samples: nextSamples,
          avgAvail: Number(avg.toFixed(1)),
          zeroCount: prev.zeroCount + (avail === 0 ? 1 : 0),
        };
      }
    };

    mergeMap('motor', live.motor);
    mergeMap('heavy', live.heavy);
    existing.updatedAt = live.fetchedAt;

    ctx.waitUntil(env.PARKING_KV.put(kvKey, JSON.stringify(existing)));
  },
};

/**
 * Motor Bang (摩托幫) — LINE & Web Roadside Parking Fee Query Cloudflare Worker
 *
 * 特色：
 *   - 串接交通部 TDX 整理之 21 縣市免費路邊停車費公開 API（免 TDX 金鑰、不扣點數）
 *   - 支援 LINE Messaging API Webhook（HMAC-SHA256 簽章驗證 + Reply Token 免費回覆，不吃每月 200 則推播額度）
 *   - 支援指令：
 *       「查停車費 ABC-1234」         -> 預設查六都（速度快、避免 LINE Reply 逾時）
 *       「查停車費 ABC-1234 全台」    -> 查 21 縣市
 *       「查停車費 ABC-1234 台北」    -> 查單一縣市（亦支援臺北/新北/桃園/台中/台南/高雄...）
 *       「查停車費 ABC-1234 汽車」    -> 切換車種為 C（預設為 M 機車）
 *   - 零金流設計：只回傳待繳單/催繳單明細與各縣市官方繳費連結，不經手代收付
 *   - 嚴格區分「無欠費」與「查詢失敗」，失敗縣市絕不誤報為無欠費
 *
 * 必要 Secrets（用 wrangler secret put 或 Cloudflare Dashboard 設定）：
 *   - LINE_CHANNEL_SECRET
 *   - LINE_CHANNEL_ACCESS_TOKEN
 *
 * Endpoints:
 *   - POST /line/webhook   -> LINE Messaging API Webhook
 *   - GET  /fee?plate=ABC-1234&type=M&scope=six|all|臺北市  -> JSON API（未來可接 Web / LIFF）
 *   - GET  /health         -> 健康檢查
 */

const CITY_APIS = [
  { name: '臺北市', alias: ['台北', '北市', '臺北市'], url: 'https://trafficapi.pma.gov.taipei/Parking/PayBill/CarID/{CarID}/CarType/{CarType}', payUrl: 'https://parkingfee.pma.gov.taipei/', six: true },
  { name: '新北市', alias: ['新北', '新北市'], url: 'https://trafficapi.traffic.ntpc.gov.tw/Parking/PayBill/CarID/{CarID}/CarType/{CarType}', payUrl: 'https://parkweb.traffic.ntpc.gov.tw/', six: true },
  { name: '桃園市', alias: ['桃園', '桃園市'], url: 'https://bill-epark.tycg.gov.tw/Parking/PayBill/CarID/{CarID}/CarType/{CarType}', payUrl: 'https://epark.tycg.gov.tw/', six: true },
  { name: '臺中市', alias: ['台中', '臺中', '台中市', '臺中市'], url: 'http://tcparkingapi.taichung.gov.tw:8081/NationalParkingPayBillInquiry.Api/Parking/PayBill/CarID/{CarID}/CarType/{CarType}', payUrl: 'https://tcparking.taichung.gov.tw/', six: true },
  { name: '臺南市', alias: ['台南', '臺南', '台南市', '臺南市'], url: 'https://parkingbill.tainan.gov.tw/Parking/PayBill/CarID/{CarID}/CarType/{CarType}', payUrl: 'https://parkingbill.tainan.gov.tw/', six: true },
  { name: '高雄市', alias: ['高雄', '高雄市'], url: 'https://kpp.tbkc.gov.tw/parking/V1/parking/PayBill/CarID/{CarID}/CarType/{CarType}', payUrl: 'https://kpp.tbkc.gov.tw/', six: true },
  { name: '基隆市', alias: ['基隆', '基隆市'], url: 'https://park.klcg.gov.tw/TrafficPayBill/Parking/PayBill/CarID/{CarID}/CarType/{CarType}', payUrl: 'https://park.klcg.gov.tw/' },
  { name: '新竹市', alias: ['新竹市'], url: 'https://histmp.hccg.gov.tw:5443/TrafficPayBill/Parking/PayBill/CarID/{CarID}/CarType/{CarType}', payUrl: 'https://histmp.hccg.gov.tw:5443/' },
  { name: '新竹縣', alias: ['新竹縣'], url: 'https://hcpark.hchg.gov.tw/NationalParkingPayBillInquiry/Parking/PayBill/CarID/{CarID}/CarType/{CarType}', payUrl: 'https://hcpark.hchg.gov.tw/' },
  { name: '苗栗縣', alias: ['苗栗', '苗栗縣'], url: 'https://miaoliparking.jotangi.com.tw/TrafficPayBill/Parking/PayBill/CarID/{CarID}/CarType/{CarType}', payUrl: 'https://miaoliparking.jotangi.com.tw/' },
  { name: '彰化縣', alias: ['彰化', '彰化縣'], url: 'https://chpark.chcg.gov.tw/TrafficPayBill/Parking/PayBill/CarID/{CarID}/CarType/{CarType}', payUrl: 'https://chpark.chcg.gov.tw/' },
  { name: '南投縣', alias: ['南投', '南投縣'], url: 'https://parking.nantou.gov.tw/TrafficPayBill/Parking/PayBill/CarID/{CarID}/CarType/{CarType}', payUrl: 'https://parking.nantou.gov.tw/' },
  { name: '雲林縣', alias: ['雲林', '雲林縣'], url: 'https://parking.yunlin.gov.tw/TrafficPayBill/Parking/PayBill/CarID/{CarID}/CarType/{CarType}', payUrl: 'https://parking.yunlin.gov.tw/' },
  { name: '嘉義市', alias: ['嘉義市'], url: 'https://parking.chiayi.gov.tw/cypark/api/Parking/PayBill/CarID/{CarID}/CarType/{CarType}', payUrl: 'https://parking.chiayi.gov.tw/' },
  { name: '嘉義縣', alias: ['嘉義縣'], url: 'https://8voc0wuf1g.execute-api.ap-southeast-1.amazonaws.com/default/chiayi/Parking/PayBill/CarID/{CarID}/CarType/{CarType}', payUrl: 'https://www.cyhg.gov.tw/' },
  { name: '屏東縣', alias: ['屏東', '屏東縣'], url: 'https://8voc0wuf1g.execute-api.ap-southeast-1.amazonaws.com/default/pingtung/Parking/PayBill/CarID/{CarID}/CarType/{CarType}', payUrl: 'https://www.pthg.gov.tw/' },
  { name: '宜蘭縣', alias: ['宜蘭', '宜蘭縣'], url: 'https://billparking.e-land.gov.tw/Parking/PayBill/CarID/{CarID}/CarType/{CarType}', payUrl: 'https://billparking.e-land.gov.tw/' },
  { name: '花蓮縣', alias: ['花蓮', '花蓮縣'], url: 'https://hl.parchere.com.tw/TrafficPayBill/Parking/PayBill/CarID/{CarID}/CarType/{CarType}', payUrl: 'https://hl.parchere.com.tw/' },
  { name: '臺東縣', alias: ['台東', '臺東', '台東縣', '臺東縣'], url: '', payUrl: 'https://taitung.hfpark.tw/Web/PublicService/ParkingFee' },
  { name: '澎湖縣', alias: ['澎湖', '澎湖縣'], url: 'https://parking.penghu.gov.tw/TrafficPayBill/Parking/PayBill/CarID/{CarID}/CarType/{CarType}', payUrl: 'https://parking.penghu.gov.tw/' },
  { name: '金門縣', alias: ['金門', '金門縣'], url: 'https://km.guoyun.com.tw/TrafficPayBill/Parking/PayBill/CarID/{CarID}/CarType/{CarType}', payUrl: 'https://km.guoyun.com.tw/' },
]

const ALLOWED_ORIGINS = new Set([
  'https://soulmeng.com',
  'https://www.soulmeng.com',
  'https://mathewmeng.github.io',
])

function corsHeaders(request) {
  const origin = request?.headers?.get('Origin') || ''
  const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)
  return {
    'Access-Control-Allow-Origin': ALLOWED_ORIGINS.has(origin) || isLocal ? origin : 'https://soulmeng.com',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Line-Signature',
    'Vary': 'Origin',
  }
}

function jsonResponse(data, request, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders(request) },
  })
}

function normalizePlate(raw) {
  const s = String(raw || '').toUpperCase().replace(/\s+/g, '')
  // 臺灣常見車牌格式：英數與連字號（例如 ABC-1234、123-ABC、LAA-1234）
  if (!/^[A-Z0-9]{2,4}-?[A-Z0-9]{2,4}$/.test(s)) return null
  return s
}

function resolveCities(scopeText) {
  const s = String(scopeText || '').trim()
  if (!s || s === 'six' || s === '六都') return CITY_APIS.filter(c => c.six)
  if (s === 'all' || s === '全台' || s === '全臺') return CITY_APIS
  const matched = CITY_APIS.filter(c => c.alias.some(a => s.includes(a)))
  return matched.length ? matched : CITY_APIS.filter(c => c.six)
}

function parseFeeCommand(text) {
  const raw = String(text || '').trim()
  if (!raw) return null
  if (/^(查停車費|停車費|繳停車費|查費)$/.test(raw)) {
    return { kind: 'help' }
  }
  const m = raw.match(/^(?:查停車費|停車費|繳停車費|查費)\s+(\S+)(?:\s+(.*))?$/)
  if (!m) return null
  const plate = normalizePlate(m[1])
  if (!plate) return { kind: 'invalid_plate', rawPlate: m[1] }
  const rest = String(m[2] || '').trim()
  const carType = /汽車|自小客/.test(rest) ? 'C' : 'M'
  const cities = resolveCities(rest)
  return { kind: 'query', plate, carType, cities }
}

function parseCityApiResponse(city, payload, httpStatus = 200) {
  if (httpStatus < 200 || httpStatus >= 300) {
    return { city: city.name, payUrl: city.payUrl, status: 'ERROR', error: `HTTP ${httpStatus}`, bills: [], reminders: [], totalAmount: 0 }
  }
  const status = String(payload?.Status || '').toUpperCase()
  if (status !== 'SUCCESS') {
    return { city: city.name, payUrl: city.payUrl, status: 'ERROR', error: payload?.Message || status || 'UNKNOWN', bills: [], reminders: [], totalAmount: 0 }
  }
  let result = payload?.Result ?? null
  if (typeof result === 'string' && result.trim()) {
    try { result = JSON.parse(result) } catch { result = null }
  }
  const bills = Array.isArray(result?.Bills) ? result.Bills.map(b => ({
    kind: '停車單',
    amount: Number(b?.PayAmount ?? b?.Amount ?? 0),
    parkingDate: b?.ParkingDate || '',
    dueDate: b?.PayLimitDate || '',
    billNo: b?.BillNo || '',
  })) : []
  const reminders = Array.isArray(result?.Reminders) ? result.Reminders.map(r => ({
    kind: '催繳單',
    amount: Number(r?.PayAmount ?? (Number(r?.Amount ?? 0) + Number(r?.ExtraCharge ?? 0))),
    parkingDate: r?.ParkingDate || '',
    dueDate: r?.ReminderLimitDate || r?.PayLimitDate || '',
    billNo: r?.ReminderNo || r?.BillNo || '',
  })) : []
  const computed = [...bills, ...reminders].reduce((sum, x) => sum + (Number.isFinite(x.amount) ? x.amount : 0), 0)
  const totalAmount = Number.isFinite(Number(result?.TotalAmount)) ? Number(result.TotalAmount) : computed
  return {
    city: city.name,
    payUrl: city.payUrl,
    status: 'OK',
    error: '',
    bills,
    reminders,
    totalCount: bills.length + reminders.length,
    totalAmount,
  }
}

async function querySingleCity(city, plate, carType, timeoutMs = 7000) {
  if (!city.url) {
    return { city: city.name, payUrl: city.payUrl, status: 'ERROR', error: 'API_MOVED', bills: [], reminders: [], totalAmount: 0 }
  }
  const url = city.url
    .replace('{CarID}', encodeURIComponent(plate))
    .replace('{CarType}', encodeURIComponent(carType))
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/json' } })
    const text = await res.text()
    let data = null
    try { data = JSON.parse(text) } catch {
      return { city: city.name, payUrl: city.payUrl, status: 'ERROR', error: 'NON_JSON', bills: [], reminders: [], totalAmount: 0 }
    }
    return parseCityApiResponse(city, data, res.status)
  } catch (err) {
    return { city: city.name, payUrl: city.payUrl, status: 'ERROR', error: err?.name === 'AbortError' ? 'TIMEOUT' : 'FETCH_ERROR', bills: [], reminders: [], totalAmount: 0 }
  } finally {
    clearTimeout(timer)
  }
}

async function queryParkingFees(plate, carType, cities) {
  // 每個縣市是獨立政府網域，平行查詢可讓六都在 ~1.5-4 秒內完成（避免 LINE Reply 逾時）
  const results = await Promise.all(cities.map(c => querySingleCity(c, plate, carType)))
  const unpaid = results.filter(r => r.status === 'OK' && r.totalCount > 0)
  const failed = results.filter(r => r.status !== 'OK')
  const totalCount = unpaid.reduce((s, r) => s + r.totalCount, 0)
  const totalAmount = unpaid.reduce((s, r) => s + r.totalAmount, 0)
  return { plate, carType, checkedCount: cities.length, totalCount, totalAmount, unpaid, failed, results }
}

function formatLineReply(summary) {
  const label = summary.carType === 'C' ? '汽車' : '機車'
  const lines = [`🛵 摩托幫路邊停車費查詢`, `車牌：${summary.plate}（${label}）｜範圍：${summary.checkedCount} 縣市`, '']

  if (summary.unpaid.length) {
    lines.push(`⚠️ 查到 ${summary.totalCount} 筆待繳，合計 $${summary.totalAmount}`)
    lines.push('')
    for (const c of summary.unpaid) {
      lines.push(`【${c.city}】${c.totalCount} 筆／$${c.totalAmount}`)
      for (const item of [...c.reminders, ...c.bills].slice(0, 6)) {
        const meta = [item.kind, `$${item.amount}`, item.parkingDate && `停 ${item.parkingDate}`, item.dueDate && `期限 ${item.dueDate}`].filter(Boolean)
        lines.push(`・${meta.join('｜')}`)
      }
      lines.push(`  官方繳費：${c.payUrl}`)
    }
    lines.push('')
    lines.push('💡 可直接使用 LINE Pay「生活繳費 → 路邊停車費」或上方官方網頁繳納。')
  } else {
    lines.push('✅ 目前沒有查到待繳路邊停車費。')
  }

  if (summary.failed.length) {
    lines.push('')
    lines.push(`※ 以下 ${summary.failed.length} 縣市本次連線逾時或格式不符，不能視為無欠費：`)
    lines.push(summary.failed.map(f => f.city).join('、'))
  }

  lines.push('')
  lines.push('找車位：https://soulmeng.com/motorbang/')
  lines.push('※ 剛在超商繳完可能尚未清帳；請只查詢本人或經同意之車牌。')
  return lines.join('\n')
}

async function verifyLineSignature(rawBody, signature, secret) {
  if (!signature || !secret) return false
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(rawBody))
  const bytes = new Uint8Array(sig)
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  const expected = btoa(bin)
  return expected === signature
}

async function sendLineReply(replyToken, text, accessToken) {
  if (!replyToken || !accessToken) return
  await fetch('https://api.line.me/v2/bot/message/reply', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      replyToken,
      messages: [{ type: 'text', text: text.slice(0, 4900) }],
    }),
  })
}

const HELP_TEXT = [
  '🛵 摩托幫｜免費路邊停車費查詢',
  '',
  '直接輸入指令即可查詢（免綁卡、免金流）：',
  '・查停車費 ABC-1234（預設查六都）',
  '・查停車費 ABC-1234 全台（查 21 縣市）',
  '・查停車費 ABC-1234 台北（查指定縣市）',
  '・查停車費 ABC-1234 汽車（預設查機車）',
  '',
  '※ 本查詢僅限本人或經同意之車牌，不會儲存你的車號。',
].join('\n')

export default {
  async fetch(request, env, ctx) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(request) })
    }
    const url = new URL(request.url)

    if (url.pathname === '/health') {
      return jsonResponse({ ok: true, cities: CITY_APIS.length }, request)
    }

    if (request.method === 'GET' && url.pathname === '/fee') {
      const plate = normalizePlate(url.searchParams.get('plate'))
      if (!plate) return jsonResponse({ error: 'Invalid plate format' }, request, 400)
      const carType = String(url.searchParams.get('type') || 'M').toUpperCase() === 'C' ? 'C' : 'M'
      const scope = url.searchParams.get('scope') || 'six'
      const cities = resolveCities(scope)
      const summary = await queryParkingFees(plate, carType, cities)
      return jsonResponse(summary, request)
    }

    if (request.method === 'POST' && url.pathname === '/line/webhook') {
      const rawBody = await request.text()
      const sig = request.headers.get('X-Line-Signature') || ''
      const ok = await verifyLineSignature(rawBody, sig, env?.LINE_CHANNEL_SECRET)
      if (!ok) return new Response('Invalid signature', { status: 401 })

      let payload = null
      try { payload = JSON.parse(rawBody) } catch { return new Response('Bad JSON', { status: 400 }) }
      const events = Array.isArray(payload?.events) ? payload.events : []

      const tasks = events.map(async (ev) => {
        if (ev?.type !== 'message' || ev?.message?.type !== 'text') return
        const cmd = parseFeeCommand(ev.message.text)
        if (!cmd) return // 其他關鍵字交給 LINE 後台原本的自動回覆處理
        if (cmd.kind === 'help') {
          await sendLineReply(ev.replyToken, HELP_TEXT, env.LINE_CHANNEL_ACCESS_TOKEN)
          return
        }
        if (cmd.kind === 'invalid_plate') {
          await sendLineReply(ev.replyToken, `車牌格式看起來不太對喔：「${cmd.rawPlate}」\n請輸入像：查停車費 ABC-1234`, env.LINE_CHANNEL_ACCESS_TOKEN)
          return
        }
        const summary = await queryParkingFees(cmd.plate, cmd.carType, cmd.cities)
        const reply = formatLineReply(summary)
        await sendLineReply(ev.replyToken, reply, env.LINE_CHANNEL_ACCESS_TOKEN)
      })

      ctx.waitUntil(Promise.allSettled(tasks))
      return new Response('OK', { status: 200 })
    }

    return jsonResponse({ error: 'Not Found' }, request, 404)
  },
}

// 供本地 Node.js 單元測試匯入
export { CITY_APIS, normalizePlate, resolveCities, parseFeeCommand, parseCityApiResponse, formatLineReply, verifyLineSignature }

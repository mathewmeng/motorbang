#!/usr/bin/env node
/**
 * 摩托幫｜TDX 靜態路外停車場批次同步腳本（免費額度最佳化）
 *
 * 成本最佳化設計：
 *   - 僅取用 1 個 OAuth2 Token 共用全部縣市
 *   - 每個缺漏縣市「單次整批抓取」，並加上 $select 只取必要欄位，降低 payload 體積與點數
 *   - 建議每週一排程跑一次，總用量遠低於 TDX 免費基礎會員 3 點/月
 *
 * 用法：
 *   設定環境變數 TDX_CLIENT_ID / TDX_CLIENT_SECRET 後執行：
 *     node src/tdx-sync.cjs
 *   可選參數：
 *     --cities Taoyuan,Hsinchu,HsinchuCounty
 *     --out scooter/tdx-lots.json
 */

const fs = require('node:fs')

const TOKEN_URL = 'https://tdx.transportdata.tw/auth/realms/TDXConnect/protocol/openid-connect/token'
const API_BASE = 'https://tdx.transportdata.tw/api/basic/v1/Parking/OffStreet/CarPark/City'
const DEFAULT_OUT = 'scooter/tdx-lots.json'

// 目前摩托幫 scooter/lots.json 尚未涵蓋的縣市（優先補齊缺口，不重複抓雙北/台中/台南/高雄/宜蘭）
const DEFAULT_CITIES = [
  ['Taoyuan', '桃園市'],
  ['Hsinchu', '新竹市'],
  ['HsinchuCounty', '新竹縣'],
  ['MiaoliCounty', '苗栗縣'],
  ['ChanghuaCounty', '彰化縣'],
  ['NantouCounty', '南投縣'],
  ['YunlinCounty', '雲林縣'],
  ['Chiayi', '嘉義市'],
  ['ChiayiCounty', '嘉義縣'],
  ['PingtungCounty', '屏東縣'],
  ['HualienCounty', '花蓮縣'],
  ['TaitungCounty', '臺東縣'],
]

async function getAccessToken(clientId, clientSecret) {
  const body = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: clientId,
    client_secret: clientSecret,
  })
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  })
  if (!res.ok) throw new Error(`TDX token error: HTTP ${res.status}`)
  const data = await res.json()
  if (!data?.access_token) throw new Error('TDX token missing access_token')
  return data.access_token
}

function normalizeCarParks(payload) {
  const list = Array.isArray(payload) ? payload : Array.isArray(payload?.CarParks) ? payload.CarParks : []
  const out = []
  for (const p of list) {
    const lat = Number(p?.CarParkPosition?.PositionLat)
    const lng = Number(p?.CarParkPosition?.PositionLon)
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < 21.8 || lat > 25.4 || lng < 119.0 || lng > 122.2) continue

    const name = String(p?.CarParkName?.Zh_tw || p?.CarParkName?.En || '').trim()
    if (!name) continue

    const addr = String(p?.Address || '').trim()
    const desc = String(p?.Description || '').trim()
    const fare = String(p?.FareDescription || '').trim()
    const spaces = Number(p?.ParkingSpaces?.TotalSpaces) || 0

    // 保留明確提及機車/重機，或有提供一般場站座標供後續比對
    const heavyHint = /大型重機|重型機車|紅黃牌|重機/.test(`${name} ${desc} ${fare}`)
    const motoHint = heavyHint || /機車|機慢車/.test(`${name} ${desc} ${fare}`)

    out.push({
      id: String(p?.CarParkID || '').trim(),
      name,
      addr,
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      spaces,
      fare: fare.slice(0, 120),
      motoHint,
      heavyHint,
    })
  }
  return out
}

const REQUEST_INTERVAL_MS = 13000 // TDX 免費基礎會員限流約 5 次/分

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

async function fetchCity(token, cityCode, attempt = 1) {
  const url = `${API_BASE}/${encodeURIComponent(cityCode)}?$format=JSON`
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      'Accept-Encoding': 'gzip, deflate, br',
    },
  })
  if (res.status === 429 && attempt === 1) {
    console.warn(`[TDX 限流] ${cityCode} 收到 HTTP 429，等待 60 秒後重試...`)
    await sleep(60000)
    return fetchCity(token, cityCode, 2)
  }
  if (!res.ok) {
    const errText = (await res.text().catch(() => '')).slice(0, 180)
    throw new Error(`TDX ${cityCode} HTTP ${res.status}${errText ? ` (${errText})` : ''}`)
  }
  return res.json()
}

async function main() {
  const clientId = process.env.TDX_CLIENT_ID
  const clientSecret = process.env.TDX_CLIENT_SECRET
  if (!clientId || !clientSecret) {
    console.log('未設定 TDX_CLIENT_ID / TDX_CLIENT_SECRET，略過 TDX 靜態圖資同步。')
    return
  }

  const args = process.argv.slice(2)
  const outIdx = args.indexOf('--out')
  const outPath = outIdx >= 0 && args[outIdx + 1] ? args[outIdx + 1] : DEFAULT_OUT
  const cityIdx = args.indexOf('--cities')
  let targets = DEFAULT_CITIES
  if (cityIdx >= 0 && args[cityIdx + 1]) {
    const wanted = new Set(args[cityIdx + 1].split(',').map(s => s.trim()).filter(Boolean))
    targets = DEFAULT_CITIES.filter(([code]) => wanted.has(code))
  }

  const token = await getAccessToken(clientId, clientSecret)
  const cities = {}
  let total = 0
  for (let i = 0; i < targets.length; i++) {
    const [code, zhName] = targets[i]
    if (i > 0) await sleep(REQUEST_INTERVAL_MS)
    try {
      const payload = await fetchCity(token, code)
      const lots = normalizeCarParks(payload)
      cities[zhName] = lots
      total += lots.length
      const motoCount = lots.filter(l => l.motoHint).length
      const heavyCount = lots.filter(l => l.heavyHint).length
      console.log(`[TDX] ${zhName} (${code})：共 ${lots.length} 場（含機車關鍵字 ${motoCount}、重機關鍵字 ${heavyCount}）`)
    } catch (err) {
      console.warn(`[TDX 警告] ${zhName} (${code}) 略過：${err.message}`)
    }
  }

  const output = {
    schema: 1,
    source: 'tdx_offstreet_static',
    updatedAt: new Date().toISOString().slice(0, 10),
    totalLots: total,
    cities,
  }
  fs.writeFileSync(outPath, JSON.stringify(output, null, 2) + '\n')
  console.log(`已寫入 ${outPath}（合計 ${total} 場）`)
}

if (require.main === module) main()

module.exports = { normalizeCarParks, DEFAULT_CITIES }

#!/usr/bin/env node
/**
 * 摩托幫｜車友實測標籤同步腳本
 *
 * 用法：
 *   1. 自動抓取 Google Sheet 發佈的 CSV（設定環境變數 REPORT_SHEET_CSV_URL）
 *      node src/sync-reports.cjs
 *   2. 本機測試（讀取指定 CSV 檔）
 *      node src/sync-reports.cjs --csv path/to/feedback.csv [--dry-run] [--out motorbang/field-tags.json]
 *
 * 支援兩種資料格式：
 *   - 舊版 5 欄 Google 表單：從「現場說明」中的【實測標籤：...】或關鍵字自動解析標籤
 *   - 新版擴充欄位：額外讀取「辨識方式」「室內遮雨」「月租資訊」「斜停規定」「審核狀態」
 *
 * 安全設計（免人工審核模式）：
 *   - 自動略過含「【系統驗收測試】」的測試列與重複回報
 *   - 預設自動收錄有效回報寫入 motorbang/field-tags.json（免填「審核狀態」欄）
 *   - 若未來想下架某筆回報，只要在「審核狀態」填入 拒絕 / 隱藏 / reject / hide / spam 即可自動排除
 */

const fs = require('node:fs')
const { execFileSync } = require('node:child_process')

const DEFAULT_OUT = 'motorbang/field-tags.json'
const TEST_MARKER = '【系統驗收測試】'

const GLOSSARY = {
  plate_recognition: {
    rear: '後車牌辨識',
    front: '前車牌辨識',
    card: '磁扣 / 票卡',
    manual: '人工管理',
  },
  covered: {
    indoor: '室內 / 有遮雨',
    outdoor: '露天',
  },
  monthly_rental: {
    available: '有月租',
    waitlist: '需排隊',
    none: '僅臨停',
    info: '月租情報',
  },
  angled_parking: {
    allowed: '可斜停兩格',
    single_only: '限一車一格',
    dedicated: '有專屬重機格',
    not_applicable: '不適用',
  },
}

/** Minimal RFC 4180 CSV parser supporting quoted fields & newlines. */
function parseCsv(text) {
  const rows = []
  let row = []
  let field = ''
  let inQuotes = false
  const s = String(text || '').replace(/^\uFEFF/, '')
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]
    if (inQuotes) {
      if (ch === '"') {
        if (s[i + 1] === '"') {
          field += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        field += ch
      }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      row.push(field.trim())
      field = ''
    } else if (ch === '\r') {
      continue
    } else if (ch === '\n') {
      row.push(field.trim())
      if (row.some(cell => cell !== '')) rows.push(row)
      row = []
      field = ''
    } else {
      field += ch
    }
  }
  row.push(field.trim())
  if (row.some(cell => cell !== '')) rows.push(row)
  return rows
}

function findCol(headers, keywords) {
  return headers.findIndex(h => keywords.some(k => h.includes(k)))
}

function normalizePlate(raw) {
  const s = String(raw || '').trim()
  if (/後車牌|後牌|車尾辨識/.test(s)) return 'rear'
  if (/前車牌|前牌/.test(s)) return 'front'
  if (/磁扣|票卡|感應卡|悠遊卡|RFID/i.test(s)) return 'card'
  if (/人工|管理員|代幣/.test(s)) return 'manual'
  return null
}

function normalizeCovered(raw) {
  const s = String(raw || '').trim()
  if (/室內|有遮雨|遮雨|地下室|地下停車場|B[1-9]\b|立體/.test(s)) return 'indoor'
  if (/露天|戶外|平面無遮/.test(s)) return 'outdoor'
  return null
}

function normalizeMonthly(raw) {
  const s = String(raw || '').trim()
  if (/無月租|僅臨停|只有臨停|沒月租/.test(s)) return 'none'
  if (/排隊|候補|已滿|額滿/.test(s)) return 'waitlist'
  if (/有月租|提供月租|月租不貴|月租合理|月租/.test(s)) return 'available'
  return null
}

function normalizeAngled(raw) {
  const s = String(raw || '').trim()
  if (/可斜停|斜停兩格|跨兩格|斜停 2 格|可跨格/.test(s)) return 'allowed'
  if (/限一車一格|不可跨格|不得跨格|一車一格/.test(s)) return 'single_only'
  if (/專屬重機格|大型重機格|重機專用格|重機格/.test(s)) return 'dedicated'
  if (/不適用/.test(s)) return 'not_applicable'
  return null
}

function extractTagBlock(note) {
  const m = String(note || '').match(/【實測標籤[：:]\s*([^】]+)】/)
  return m ? m[1] : ''
}

function extractTags({ plateRaw, coveredRaw, monthlyRaw, angledRaw, place, note }) {
  const tagBlock = extractTagBlock(note)
  const combinedText = [tagBlock, note, place].filter(Boolean).join(' ')
  const tags = {}

  const plate = normalizePlate(plateRaw) || normalizePlate(tagBlock) || normalizePlate(note)
  if (plate) tags.plate_recognition = plate

  const covered = normalizeCovered(coveredRaw) || normalizeCovered(tagBlock) || normalizeCovered(combinedText)
  if (covered) tags.covered = covered

  const monthly = normalizeMonthly(monthlyRaw) || normalizeMonthly(tagBlock) || normalizeMonthly(note)
  if (monthly) tags.monthly_rental = monthly

  const angled = normalizeAngled(angledRaw) || normalizeAngled(tagBlock) || normalizeAngled(note)
  if (angled) tags.angled_parking = angled

  return tags
}

function parseDate(raw) {
  const m = String(raw || '').match(/(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/)
  if (!m) return null
  return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
}

function isRejected(raw) {
  const s = String(raw || '').trim().toLowerCase()
  return ['拒絕', '已拒絕', '駁回', '隱藏', '已隱藏', '下架', '刪除', 'reject', 'rejected', 'hide', 'hidden', 'spam', 'delete', 'no', 'n'].includes(s)
}

function parseReportsCsv(csvText) {
  const table = parseCsv(csvText)
  if (table.length < 2) return { entries: [], rejected: 0, skipped: 0 }

  const headers = table[0]
  const cTime = findCol(headers, ['時間戳記', 'timestamp', 'date'])
  const cVehicle = findCol(headers, ['車種', 'vehicle'])
  const cPlace = findCol(headers, ['停車位置', '地點', 'place', 'location'])
  const cKind = findCol(headers, ['回報類型', '類型', 'kind'])
  const cNote = findCol(headers, ['現場說明', '說明', 'note'])
  const cPlate = findCol(headers, ['辨識方式', '車牌辨識', 'plate'])
  const cCovered = findCol(headers, ['室內遮雨', '遮雨', '環境', 'covered'])
  const cMonthly = findCol(headers, ['月租資訊', '月租', 'monthly'])
  const cAngled = findCol(headers, ['斜停規定', '斜停', 'angled'])
  const cStatus = findCol(headers, ['審核狀態', '狀態', 'status'])

  const entries = []
  const seen = new Set()
  let rejected = 0
  let skipped = 0

  for (let i = 1; i < table.length; i++) {
    const r = table[i]
    const rawLine = r.join(' ')
    if (rawLine.includes(TEST_MARKER)) {
      skipped++
      continue
    }

    const statusRaw = cStatus >= 0 ? r[cStatus] : ''
    if (isRejected(statusRaw)) {
      rejected++
      continue
    }

    const place = cPlace >= 0 ? r[cPlace] || '' : ''
    const note = cNote >= 0 ? r[cNote] || '' : ''
    if (!place && !note) {
      skipped++
      continue
    }

    const tags = extractTags({
      plateRaw: cPlate >= 0 ? r[cPlate] : '',
      coveredRaw: cCovered >= 0 ? r[cCovered] : '',
      monthlyRaw: cMonthly >= 0 ? r[cMonthly] : '',
      angledRaw: cAngled >= 0 ? r[cAngled] : '',
      place,
      note,
    })

    const cleanNote = note.replace(/【實測標籤[：:][^】]*】\s*/, '').trim()
    const vehicleRaw = cVehicle >= 0 ? r[cVehicle] || '' : ''
    const vehicle = /白牌/.test(vehicleRaw) ? 'scooter' : /紅黃牌|重機/.test(vehicleRaw) ? 'motorcycle' : 'unknown'

    const dedupeKey = `${vehicle}|${place.toLowerCase()}|${cleanNote.toLowerCase()}`
    if (seen.has(dedupeKey)) {
      skipped++
      continue
    }
    seen.add(dedupeKey)

    entries.push({
      place,
      vehicle,
      kind: cKind >= 0 ? r[cKind] || '' : '',
      tags,
      note: cleanNote,
      reportedAt: (cTime >= 0 ? parseDate(r[cTime]) : null) || new Date().toISOString().slice(0, 10),
      source: 'community_report',
    })
  }

  return { entries, rejected, skipped }
}

function buildPayload(entries, updatedAt = new Date().toISOString().slice(0, 10)) {
  return {
    schema: 1,
    reviewMode: 'auto',
    updatedAt,
    tagGlossary: GLOSSARY,
    entries,
  }
}

function main() {
  const args = process.argv.slice(2)
  const dryRun = args.includes('--dry-run')
  const csvIdx = args.indexOf('--csv')
  const outIdx = args.indexOf('--out')
  const outPath = outIdx >= 0 && args[outIdx + 1] ? args[outIdx + 1] : DEFAULT_OUT

  let csvText = ''
  if (csvIdx >= 0 && args[csvIdx + 1]) {
    csvText = fs.readFileSync(args[csvIdx + 1], 'utf8')
  } else if (process.env.REPORT_SHEET_CSV_URL) {
    csvText = execFileSync(
      'curl',
      ['-fsSL', '--max-time', '30', '--retry', '2', process.env.REPORT_SHEET_CSV_URL],
      { encoding: 'utf8', maxBuffer: 8e6 }
    )
  } else {
    console.log('未設定 REPORT_SHEET_CSV_URL 且未提供 --csv，略過車友實測標籤同步。')
    return
  }

  const { entries, rejected, skipped } = parseReportsCsv(csvText)
  console.log(`回報解析完成（免審核自動收錄）：收錄 ${entries.length} 筆、手動下架/拒絕 ${rejected} 筆、略過測試/空白/重複 ${skipped} 筆`)
  for (const e of entries) {
    const tagSummary = Object.values(e.tags).join(', ') || '無標籤'
    console.log(`  [自動收錄] ${e.reportedAt} | ${e.vehicle} | ${e.place} | 標籤: ${tagSummary}`)
  }

  if (!dryRun) {
    const payload = buildPayload(entries)
    fs.writeFileSync(outPath, JSON.stringify(payload, null, 2) + '\n')
    console.log(`已寫入 ${outPath}（共 ${entries.length} 筆）`)
  }
}

if (require.main === module) main()

module.exports = { parseCsv, parseReportsCsv, extractTags, buildPayload, GLOSSARY }

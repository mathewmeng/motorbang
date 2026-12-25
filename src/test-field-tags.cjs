const assert = require('node:assert/strict')
const { parseReportsCsv, extractTags } = require('./sync-reports.cjs')

const sampleCsv = [
  '時間戳記,車種,停車位置（縣市、場名、地址或地圖連結）,回報類型,現場說明（請附觀察日期及異動內容）,審核狀態',
  '2026/12/18 下午 2:30:01,白牌一般機車,【系統驗收測試】,其他,系統驗收，確認送出後寫入 Google 試算表。,',
  '2026/12/18 下午 11:34:47,紅黃牌大型重機,https://maps.app.goo.gl/2FZe3Sstra3K7Wbs9?g_st=ic,新增停車點,自由時報停車大樓,',
  '2026/12/19 下午 3:23:18,紅黃牌大型重機,南港車站地下停車場,新增停車點,他們有後車牌辨識，大型重機格、月租也不貴合理,',
  '2026/12/20 下午 1:00:00,紅黃牌大型重機,南港車站地下停車場,新增停車點,他們有後車牌辨識，大型重機格、月租也不貴合理,',
  '2026/12/25 上午 9:15:00,紅黃牌大型重機,垃圾測試場,新增停車點,錯誤資料,隱藏',
].join('\n')

const res = parseReportsCsv(sampleCsv)
assert.equal(res.skipped, 2, '應略過系統驗收測試列與重複列')
assert.equal(res.rejected, 1, '應排除明確標記為隱藏/拒絕的列')
assert.equal(res.entries.length, 2, '其餘有效回報應免審核自動收錄')

const nangang = res.entries.find(e => e.place === '南港車站地下停車場')
assert.ok(nangang)
assert.equal(nangang.vehicle, 'motorcycle')
assert.equal(nangang.reportedAt, '2026-12-19')
assert.equal(nangang.tags.plate_recognition, 'rear')
assert.equal(nangang.tags.covered, 'indoor')
assert.equal(nangang.tags.monthly_rental, 'available')
assert.equal(nangang.tags.angled_parking, 'dedicated')

const tagged = extractTags({
  note: '【實測標籤：前車牌辨識｜室內 / 有遮雨｜僅臨停｜限一車一格】限高 2.1m',
})
assert.deepEqual(tagged, {
  plate_recognition: 'front',
  covered: 'indoor',
  monthly_rental: 'none',
  angled_parking: 'single_only',
})

console.log('test-field-tags.cjs PASS')

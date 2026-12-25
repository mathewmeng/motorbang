const assert = require('node:assert/strict')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

async function run() {
  const mod = await import(pathToFileURL(path.resolve(__dirname, '../worker/parking-fee-worker.js')).href)
  const { CITY_APIS, normalizePlate, resolveCities, parseFeeCommand, parseCityApiResponse, formatLineReply } = mod

  assert.equal(CITY_APIS.length, 21, '應涵蓋 21 個縣市（不含連江縣）')
  assert.equal(normalizePlate('abc-1234'), 'ABC-1234')
  assert.equal(normalizePlate('123456789'), null)

  assert.equal(parseFeeCommand('查停車費').kind, 'help')
  assert.equal(parseFeeCommand('你好'), null, '非查費指令應忽略，不干擾既有 LINE 關鍵字')
  assert.equal(parseFeeCommand('查停車費 ???').kind, 'invalid_plate')

  const qSix = parseFeeCommand('查停車費 abc-1234')
  assert.equal(qSix.kind, 'query')
  assert.equal(qSix.plate, 'ABC-1234')
  assert.equal(qSix.carType, 'M')
  assert.equal(qSix.cities.length, 6)

  const qAll = parseFeeCommand('查停車費 ABC-1234 全台')
  assert.equal(qAll.cities.length, 21)

  const qOne = parseFeeCommand('查停車費 ABC-1234 台南 汽車')
  assert.equal(qOne.carType, 'C')
  assert.deepEqual(qOne.cities.map(c => c.name), ['臺南市'])
  assert.equal(resolveCities('台北')[0].name, '臺北市')

  const tainan = CITY_APIS.find(c => c.name === '臺南市')
  assert.ok(tainan.url.startsWith('https://'), '臺南 API 必須使用 https')

  const okBill = parseCityApiResponse(tainan, {
    Status: 'SUCCESS',
    Result: {
      TotalAmount: 40,
      Bills: [{ BillNo: 'B1', PayAmount: 20, ParkingDate: '2026-12-20', PayLimitDate: '2027-01-03' }],
      Reminders: [{ ReminderNo: 'R1', Amount: 10, ExtraCharge: 10, ParkingDate: '2026-12-01', ReminderLimitDate: '2026-12-30' }],
    },
  }, 200)
  assert.equal(okBill.status, 'OK')
  assert.equal(okBill.totalCount, 2)
  assert.equal(okBill.totalAmount, 40)

  const errRes = parseCityApiResponse(tainan, { Status: 'ERR02', Message: '格式錯誤' }, 200)
  assert.equal(errRes.status, 'ERROR')

  const text = formatLineReply({
    plate: 'ABC-1234',
    carType: 'M',
    checkedCount: 6,
    totalCount: 2,
    totalAmount: 40,
    unpaid: [okBill],
    failed: [{ city: '基隆市' }],
  })
  assert.ok(text.includes('合計 $40'))
  assert.ok(text.includes('官方繳費：https://parkingbill.tainan.gov.tw/'))
  assert.ok(text.includes('不能視為無欠費'))
  assert.ok(text.includes('基隆市'))

  console.log('test-parking-fee.cjs PASS')
}

run().catch(err => {
  console.error(err)
  process.exit(1)
})

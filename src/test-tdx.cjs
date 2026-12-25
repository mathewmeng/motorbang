const assert = require('node:assert/strict')
const { normalizeCarParks, DEFAULT_CITIES } = require('./tdx-sync.cjs')

assert.ok(DEFAULT_CITIES.length >= 10, '應涵蓋主要缺漏縣市')

const mockPayload = {
  CarParks: [
    {
      CarParkID: 'TY001',
      CarParkName: { Zh_tw: '桃園藝文特區地下停車場' },
      Address: '桃園市桃園區中正路',
      CarParkPosition: { PositionLat: 25.0165, PositionLon: 121.3005 },
      Description: '含大型重機專屬格位',
      FareDescription: '重機每小時20元',
      ParkingSpaces: { TotalSpaces: 120 },
    },
    {
      CarParkID: 'HC002',
      CarParkName: { Zh_tw: '新竹市東門停車場' },
      Address: '新竹市東區',
      CarParkPosition: { PositionLat: 24.8047, PositionLon: 120.9685 },
      Description: '一般機車格',
      FareDescription: '機車計次20元',
      ParkingSpaces: { TotalSpaces: 80 },
    },
    {
      CarParkID: 'BAD',
      CarParkName: { Zh_tw: '無效座標場' },
      CarParkPosition: { PositionLat: 0, PositionLon: 0 },
    },
  ],
}

const out = normalizeCarParks(mockPayload)
assert.equal(out.length, 2, '應過濾無效座標')
assert.equal(out[0].heavyHint, true)
assert.equal(out[0].motoHint, true)
assert.equal(out[1].heavyHint, false)
assert.equal(out[1].motoHint, true)

console.log('test-tdx.cjs PASS')

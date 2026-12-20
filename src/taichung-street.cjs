const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const {execFileSync} = require('node:child_process')
const {createHash} = require('node:crypto')
const proj = require('proj4')

const indexUrl = 'https://newdatacenter.taichung.gov.tw/api/v1/no-auth/resource.download?rid=cccb8eb9-ad58-4e30-b078-cac890e7c56b'
const sourceFolder = '19a4333ZTnE61Yv9OaYwCaqjiSeQDiRwf'
const output = 'scooter/taichung-street'
const districts = new Set(['中區', '東區', '西區', '南區', '北區', '西屯區', '南屯區', '北屯區'])
const extensions = ['shp', 'dbf', 'prj']
const decode = new TextDecoder('utf-8', {fatal: true})
const clean = bytes => decode.decode(bytes).replace(/\0/g, '').trim()
const scale = 1e6
const coordinates = proj('+proj=tmerc +lat_0=0 +lon_0=121 +k=0.9999 +x_0=250000 +y_0=0 +ellps=GRS80 +units=m', 'EPSG:4326')
const hash = text => createHash('sha256').update(text).digest('hex')
const check = (valid, message) => { if (!valid) throw new Error(message) }

function download(dir) {
 const curl = (url, file, seconds = 45) => execFileSync('curl', [
  '--fail', '--silent', '--show-error', '--location', '--retry', '2',
  '--retry-max-time', '420', '--connect-timeout', '15', '--max-time', String(seconds),
  '--output', file, url
 ], {stdio: 'inherit'})
 const indexFile = path.join(dir, 'index.csv')
 curl(indexUrl, indexFile)
 check(fs.readFileSync(indexFile, 'utf8').includes('drive.google.com/drive/folders/' + sourceFolder),
  'The city changed the published folder. Verify the new link before refreshing.')
 const listing = path.join(dir, 'folder.html')
 curl('https://drive.google.com/drive/folders/' + sourceFolder, listing)
 const html = fs.readFileSync(listing, 'utf8')
 for (const ext of extensions) {
  const pattern = new RegExp('data-id="([\\w-]+)"[^>]*data-tooltip="路邊停車格\\.' + ext + ' Binary"')
  const id = html.match(pattern)?.[1]
  check(id, 'Could not locate the city source .' + ext)
  curl('https://drive.usercontent.google.com/download?id=' + id + '&export=download&confirm=t',
   path.join(dir, 'slots.' + ext), 180)
 }
}

function read(dir) {
 const [shp, dbf, prj] = extensions.map(ext => fs.readFileSync(path.join(dir, 'slots.' + ext)))
 check(/GRS_1980/.test(prj) && /"Central_Meridian",121(?:\.0)?\]/.test(prj) &&
  /"False_Easting",250000(?:\.0)?\]/.test(prj) && /"Scale_Factor",0\.9999\]/.test(prj) &&
  /"False_Northing",0(?:\.0)?\]/.test(prj) && /"Latitude_Of_Origin",0(?:\.0)?\]/.test(prj), 'Unexpected projection')
 check(shp.length > 100 && shp.readInt32BE(0) === 9994 && shp.readInt32LE(32) === 5 &&
  shp.readInt32BE(24) * 2 === shp.length, 'Invalid or incomplete SHP')
 const count = dbf.readUInt32LE(4), header = dbf.readUInt16LE(8), width = dbf.readUInt16LE(10)
 check(header > 32 && width > 1 && [0, 1].includes(dbf.length - header - width * count), 'Incomplete DBF')
 const fields = new Map()
 let offset = 1
 for (let i = 32; i + 32 <= header && dbf[i] !== 13; i += 32) {
  const size = dbf[i + 16]
  fields.set(clean(dbf.subarray(i, i + 11)), [offset, offset + size])
  offset += size
 }
 for (const name of ['車格種', '路段起', '備註說', '車格中', '車格_1', '機車格']) check(fields.has(name), 'Missing DBF field ' + name)
 check(offset === width, 'Invalid DBF field widths')

 const borders = require('./borders.cjs')
 const locate = require('./locate.cjs')([borders[0], borders[1], borders[2].filter(([city]) => /[臺台]中市/.test(city))], 0)
 const stats = {outside: 0, special: 0, multiple: 0, mismatched: 0, duplicates: 0}
 const tiles = new Map(), roads = new Map(), seen = new Set()
 let cursor = 100, total = 0, matched = 0
 for (let i = 0; i < count; i++) {
  check(cursor + 12 <= shp.length && shp.readInt32BE(cursor) === i + 1, 'SHP and DBF record mismatch at ' + i)
  const end = cursor + 8 + shp.readInt32BE(cursor + 4) * 2
  check(end >= cursor + 12 && end <= shp.length, 'Invalid SHP record length')
  const shape = shp.subarray(cursor + 8, end), row = header + i * width
  cursor = end
  if (dbf[row] !== 32 || shape.readInt32LE(0) !== 5) continue
  const field = name => {
   const [begin, end] = fields.get(name)
   return clean(dbf.subarray(row + begin, row + end))
  }
  if (field('車格種') !== '一般機車車格') continue
  matched++
  if (/共享|專用|洽公|限停|時段|禁停/.test(field('備註說'))) { stats.special++; continue }
  if (+field('機車格') > 1) { stats.multiple++; continue }
  const n = shape.readInt32LE(40) - 1
  check(shape.readInt32LE(36) === 1 && n >= 3 && n <= 32 &&
   shape.length === 48 + 16 * (n + 1), 'Unsupported motorcycle polygon at ' + i)
  const x = (shape.readDoubleLE(4) + shape.readDoubleLE(20)) / 2
  const y = (shape.readDoubleLE(12) + shape.readDoubleLE(28)) / 2
  const [lng, lat] = coordinates.forward([x, y])
  const cityX = +field('車格中'), cityY = +field('車格_1')
  // Cross-check paired rows with the city-provided WGS84 centers when present.
  if (cityX && cityY && Math.hypot(cityX - lng, cityY - lat) >= .00012) { stats.mismatched++; continue }
  const {district} = locate(lat, lng)
  if (!districts.has(district)) { stats.outside++; continue }
  const centerY = Math.round(lat * scale), centerX = Math.round(lng * scale)
  const key = centerY + ':' + centerX
  if (seen.has(key)) { stats.duplicates++; continue }
  seen.add(key)
  const name = field('路段起') || '未標示路段'
  const road = district + ' ' + name
  const tileY = Math.floor(centerY / 10000), tileX = Math.floor(centerX / 10000)
  const tileKey = tileY + '-' + tileX
  if (!tiles.has(tileKey)) tiles.set(tileKey, {y: tileY, x: tileX, roads: new Map(), count: 0, sumY: 0, sumX: 0})
  const tile = tiles.get(tileKey)
  if (!tile.roads.has(road)) tile.roads.set(road, {xy: [], ring: []})
  const group = tile.roads.get(road)
  group.xy.push(centerY - tileY * 10000, centerX - tileX * 10000)
  // Match the existing renderer's signed-byte offsets at 2 cm or 10 cm precision.
  const mx = 111319.49 * Math.cos(lat * Math.PI / 180)
  const offsets = []
  for (let j = 0; j < n; j++) {
   const [px, py] = coordinates.forward([shape.readDoubleLE(48 + j * 16), shape.readDoubleLE(56 + j * 16)])
   offsets.push((px - centerX / scale) * mx, (py - centerY / scale) * 111319.49)
  }
  const coarse = offsets.some(v => Math.abs(v) > 2.53)
  const packed = offsets.map(v => Math.round(v / (coarse ? .1 : .02)))
  check(packed.every(v => v >= -127 && v <= 127), 'Polygon exceeds display encoding at ' + i)
  group.ring.push(coarse ? -n : n, ...packed)
  tile.count++; tile.sumY += centerY; tile.sumX += centerX
  if (!roads.has(road)) roads.set(road, [centerY, centerX])
  total++
 }
 check(cursor === shp.length, 'SHP has records without DBF attributes')
 check(stats.mismatched < matched * .01, 'SHP and DBF centers disagree across the source')
 return {tiles, roads, total, matched, stats}
}

function save(data) {
 const previousPath = path.join(output, 'index.json')
 const previous = fs.existsSync(previousPath) ? JSON.parse(fs.readFileSync(previousPath)) : null
 check(data.total >= Math.max(10000, (previous?.count || 0) * .85), 'Motorcycle count dropped unexpectedly')
 const coverage = new Set([...data.roads.keys()].map(name => name.split(' ')[0]))
 check(coverage.size === districts.size, 'Incomplete district coverage')
 const tiles = {}, files = {}
 for (const [key, t] of [...data.tiles].sort(([a], [b]) => a.localeCompare(b))) {
  const base = (sum, coord) => Math.round(sum / t.count) - coord * 10000
  tiles[key] = [t.count, base(t.sumY, t.y), base(t.sumX, t.x)]
  files[key + '.json'] = JSON.stringify([...t.roads].map(([road, {xy, ring}]) => [road, xy, Buffer.from(ring).toString('base64')]))
 }
 files['roads.json'] = JSON.stringify([...data.roads].sort(([a], [b]) => a.localeCompare(b, 'zh-Hant')).map(([road, xy]) => [road, ...xy]))
 const version = hash(JSON.stringify(files)).slice(0, 16)
 const manifest = {count: data.total, version, tiles}
 for (const [file, value] of Object.entries(files)) {
  check(Buffer.byteLength(value) < 250000, 'Oversized map shard ' + file)
 }
 fs.mkdirSync(output, {recursive: true})
 for (const [file, value] of Object.entries(files)) fs.writeFileSync(path.join(output, file), value + '\n')
 fs.writeFileSync(previousPath, JSON.stringify(manifest) + '\n')
 for (const file of fs.readdirSync(output)) {
  if (/^\d+-\d+\.json$/.test(file) && !(file in files)) fs.unlinkSync(path.join(output, file))
 }
 console.log('Taichung general motorcycle stalls', data.total, 'of', data.matched, data.stats,
  '·', data.tiles.size, 'tiles ·', data.roads.size, 'road sections ·', version)
}

const source = process.argv[2]
const temp = source ? null : fs.mkdtempSync(path.join(os.tmpdir(), 'motorbang-taichung-'))
try {
 if (temp) download(temp)
 save(read(source || temp))
} finally {
 if (temp) fs.rmSync(temp, {recursive: true, force: true})
}

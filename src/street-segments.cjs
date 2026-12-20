const fs = require('node:fs')

const maxGap = 2.8
const metersPerUnit = .11132

// Connect close points on the same named road. Accept a second connection only
// if it continues the row, so lines stop at gaps and do not turn across a street.
function roadSegments(coordinates) {
 const points = coordinates.map(([lat, lng]) => ({
  lat, lng, x: lng * metersPerUnit * .91, y: lat * metersPerUnit, neighbors: []
 }))
 const cells = new Map(), edges = []
 for (const p of points) {
  const col = Math.floor(p.x / maxGap), row = Math.floor(p.y / maxGap)
  for (let x = col - 1; x <= col + 1; x++) for (let y = row - 1; y <= row + 1; y++) {
   for (const q of cells.get(x + ':' + y) || []) {
    const gap = Math.hypot(p.x - q.x, p.y - q.y)
    if (gap > 0 && gap <= maxGap) edges.push({p, q, gap})
   }
  }
  const key = col + ':' + row
  if (!cells.has(key)) cells.set(key, [])
  cells.get(key).push(p)
 }
 function extendsRow(p, q, gap) {
  if (p.neighbors.length === 2) return false
  if (!p.neighbors.length) return true
  const [r] = p.neighbors
  const dot = (r.x - p.x) * (q.x - p.x) + (r.y - p.y) * (q.y - p.y)
  return dot <= -.5 * gap * Math.hypot(r.x - p.x, r.y - p.y)
 }
 for (const {p, q, gap} of edges.sort((a, b) => a.gap - b.gap)) {
  if (!extendsRow(p, q, gap) || !extendsRow(q, p, gap)) continue
  p.neighbors.push(q)
  q.neighbors.push(p)
 }
 // Keep bends while dropping intermediate points less than a meter off-line.
 function simplify(line, start, end, kept) {
  if (end <= start + 1) return
  const a = line[start], b = line[end]
  const dx = b.x - a.x, dy = b.y - a.y, length = Math.hypot(dx, dy)
  let farthest = -1, distance = .8
  for (let i = start + 1; i < end; i++) {
   const p = line[i], d = Math.abs(dx * (p.y - a.y) - dy * (p.x - a.x)) / (length || 1)
   if (d > distance) { farthest = i; distance = d }
  }
  if (farthest < 0) return
  simplify(line, start, farthest, kept)
  kept.push(line[farthest])
  simplify(line, farthest, end, kept)
 }
 const segments = []
 for (const start of points) {
  if (start.used || start.neighbors.length !== 1) continue
  const line = []
  for (let p = start; p; p = p.neighbors.find(q => !q.used)) {
   p.used = true
   line.push(p)
  }
  if (line.length < 2) continue
  const kept = [start], end = line.length - 1
  simplify(line, 0, end, kept)
  kept.push(line[end])
  segments.push(kept.flatMap(({lat, lng}) => [lat, lng]))
 }
 return segments
}

function writeStreetSegments(taipei, taichung) {
 const taipeiRoads = Object.values(taipei.groups).map(xy => {
  const points = []
  for (let i = 0; i < xy.length; i += 2) points.push([25000000 + xy[i], 121500000 + xy[i + 1]])
  return points
 })
 const taichungRoads = new Map()
 for (const tile of Object.keys(taichung.tiles)) {
  const [baseY, baseX] = tile.split('-').map(Number)
  const rows = JSON.parse(fs.readFileSync('scooter/taichung-street/' + tile + '.json', 'utf8'))
  for (const [name, xy] of rows) {
   if (!taichungRoads.has(name)) taichungRoads.set(name, [])
   const points = taichungRoads.get(name)
   for (let i = 0; i < xy.length; i += 2) points.push([baseY * 10000 + xy[i], baseX * 10000 + xy[i + 1]])
  }
 }
 for (const [city, roads] of [['taipei', taipeiRoads], ['taichung', [...taichungRoads.values()]]]) {
  const segments = roads.flatMap(roadSegments)
  const [lat, lng] = city === 'taipei' ? [25000000, 121500000] : [24000000, 120600000]
  const lines = segments.map(segment => segment.map((value, i) =>
   value - (i >= 2 ? segment[i - 2] : i === 0 ? lat : lng)))
  fs.writeFileSync('scooter/' + city + '-street-segments.json', JSON.stringify({origin: [lat, lng], lines}) + '\n')
 }
}

module.exports = {roadSegments, writeStreetSegments}

const assert=require('node:assert/strict'),fs=require('node:fs')
const lots=require('../scooter/lots.json'),{taipei}=require('../scooter/street.json')
let polygons=0
const seen=new Set(),areas=new Set()
for(const [road,xy] of Object.entries(taipei.groups)){
 const ring=Buffer.from(taipei.outline[road],'base64')
 let j=0
 for(let i=0;i<xy.length;i+=2){
  const n=Math.abs(ring.readInt8(j))
  assert(n===0||(n>=3&&n<=32))
  j+=1+n*2
  if(n)polygons++
 }
 assert.equal(j,ring.length)
 areas.add(road.split(' ')[0])
 assert.equal(xy.length%2,0)
 for(let i=0;i<xy.length;i+=2){
  const y=xy[i],x=xy[i+1]
  assert(Number.isInteger(x)&&Number.isInteger(y)&&x>=-60000&&x<=180000&&y>=-60000&&y<=230000)
  seen.add(y+','+x)
 }
}
assert.equal(areas.size,12)
assert(polygons>taipei.count*.999)
console.log('Verified official outlines',polygons)
assert.equal(seen.size,taipei.count)
assert(seen.size>200000&&/^\d{8}$/.test(taipei.date))
const taichung=require('../scooter/taichung-street/index.json')
const tcDir='scooter/taichung-street/'
const tcRoads=new Set()
let tcTotal=0
assert.match(taichung.version,/^[a-f0-9]{16}$/)
for(const [tile,[count,y,x]] of Object.entries(taichung.tiles)){
 assert.match(tile,/^24\d\d-120\d\d$/)
 assert([y,x].every(v=>Number.isInteger(v)&&v>=0&&v<10000))
 let tileTotal=0
 const raw=fs.readFileSync(tcDir+tile+'.json','utf8')
 assert(Buffer.byteLength(raw)<250001)
 for(const [road,xy,packed] of JSON.parse(raw)){
  tcRoads.add(road)
  assert.equal(xy.length%2,0)
  assert(xy.every(v=>Number.isInteger(v)&&v>=0&&v<10000))
  const ring=Buffer.from(packed,'base64')
  let offset=0
  for(let i=0;i<xy.length;i+=2){
   const n=Math.abs(ring.readInt8(offset))
   assert(n>=3&&n<=32)
   offset+=1+n*2
   tileTotal++
  }
  assert.equal(offset,ring.length)
 }
 assert.equal(tileTotal,count)
 tcTotal+=tileTotal
}
assert.equal(tcTotal,taichung.count)
const tcSearch=require('../scooter/taichung-street/roads.json')
assert.deepEqual(new Set(tcSearch.map(([name])=>name)),tcRoads)
assert.deepEqual(new Set(tcSearch.map(([name])=>name.split(' ')[0])),
 new Set(['中區','東區','西區','南區','北區','西屯區','南屯區','北屯區']))
assert(tcSearch.some(([name])=>name.includes('福星路')))
console.log('Verified Taichung street tiles',tcTotal)
const {segments:tainan}=require('../scooter/tainan-roadside.json')
assert(tainan.length>=10)
assert.equal(new Set(tainan.map(p=>p.id)).size,tainan.length)
for(const p of tainan){
 assert(p.id&&p.name&&Number.isInteger(p.motor)&&p.motor>0)
 assert(Number.isInteger(p.accessible)&&p.accessible>=0)
 assert(p.lat>22.8&&p.lat<23.5&&p.lng>120&&p.lng<120.7)
 assert.equal(typeof p.time,'string')
 assert.equal(typeof p.fee,'string')
 assert(!p.fee.includes('剩餘格位'))
}
console.log('Verified Tainan paid roadside segments',tainan.length)
const tainanRoadLines=require('../scooter/tainan-road-lines.json').roads
assert(tainanRoadLines['144'].lines[0].length>=2)
assert.equal(tainanRoadLines['453'].lines.length,2)
assert.equal(tainanRoadLines['369'],undefined)
for(const {lines} of Object.values(tainanRoadLines)){
 assert(lines.length&&lines.every(line=>line.length>=2&&
  line.every(([lat,lng])=>lat>22.8&&lat<23.5&&lng>120&&lng<120.7)))
}
const parseTainanLive=require('./tainan-live.js')
const liveCodes=new Set(require('./tainan-live-codes.json'))
const tainanCodes=lots['臺南市'].map(row=>row[5]).filter(Boolean)
assert.equal(new Set(tainanCodes).size,tainanCodes.length)
assert(tainanCodes.every(code=>liveCodes.has(code)))
const clock=Date.parse('2026-12-20T12:15:00Z')
const sample={code:'A02271',typeId:'2',moto:'0',moto_total:45,update_time:'2026-12-20 20:14:00'}
const [valid]=parseTainanLive({success:true,data:[sample]},liveCodes,clock).values()
assert.deepEqual(valid,{available:0,total:45,updated:clock-60000,label:'20:14'})
for(const bad of [{code:'A99999'},{typeId:4},{moto:null},{moto:-1},{moto:46},{moto_total:0},
 {update_time:'2026-12-20 20:05:00'},{update_time:'2026-12-20 20:20:00'}]){
 assert.equal(parseTainanLive({success:true,data:[{...sample,...bad}]},liveCodes,clock).size,0)
}
assert.equal(parseTainanLive({success:true,data:[sample,sample]},liveCodes,clock).size,0)
const {roadSegments}=require('./street-segments.cjs')
assert.deepEqual(roadSegments([[0,0],[0,10],[0,20],[0,100],[0,110]]),
 [[0,0,0,20],[0,100,0,110]])
assert.deepEqual(roadSegments([[0,0],[0,10],[0,20],[35,0],[35,10],[35,20]]),
 [[0,0,0,20],[35,0,35,20]])
for(const city of ['taipei','taichung']){
 const {origin,lines}=require('../scooter/'+city+'-street-segments.json')
 assert.equal(origin.length,2)
 assert(lines.length>1000)
 assert(lines.every(line=>line.length>=4&&line.length%2===0&&line.every(Number.isInteger)))
}
const locate=require('./locate.cjs')(require('./borders.cjs'))
for(const city of ['臺北市','新北市','臺中市','臺南市','高雄市','宜蘭縣','停車彎']){
 const rows=lots[city]
 assert(rows.length>=(city==='宜蘭縣'?30:50))
 assert.equal(new Set(rows.map(r=>JSON.stringify(r.slice(0,city==='停車彎'?1:2)))).size,rows.length)
 for(const [name,addr,num,y,x] of rows){
  assert(name&&!/拖吊|保管場/.test(name))
  if(city==='停車彎'){assert(Number.isInteger(addr)&&addr>0&&y===undefined);continue}
  assert(Number.isInteger(num)&&num>0)
  assert.equal(locate(y,x).city,city)
 }
}
const home=fs.readFileSync('index.html','utf8'),page=fs.readFileSync('scooter/index.html','utf8')
const arcades=require('./keelung-arcades.json')
assert.deepEqual(arcades.sections.map(([id])=>id),Array.from({length:87},(_,i)=>i+1))
assert.equal(new Set(arcades.sections.map(([,district])=>district)).size,7)
assert.match(arcades.sections.find(([id])=>id===12)[3],/仁二路1號至127號單號側/)
assert.match(arcades.sections.find(([id])=>id===86)[3],/15號除外/)
assert(page.includes('騎樓（基隆）')&&arcades.sources.every(url=>page.includes(url)))
for(const url of ['scooter/','motorbang/motorparkingv3.html'])assert(home.includes('href="'+url+'"'))
assert(page.includes('rel="canonical" href="https://soulmeng.com/motorbang/scooter/"'))
assert.equal(JSON.parse(page.match(/<script type="application\/ld\+json">([^<]+)/)[1]).url,'https://soulmeng.com/motorbang/scooter/')
assert(!page.includes('motorFav'))
new Function(page.split('<script>').pop().split('</script>')[0])
console.log('Scooter map OK',seen.size,Object.values(lots).map(v=>v.length))

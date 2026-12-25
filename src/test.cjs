const assert=require('node:assert/strict'),locate=require('./locate.cjs')(require('./borders.cjs'))
for(const [lat,lng,city,district] of [[25.0338,121.5645,'臺北市','信義區'],[25.014,121.464,'新北市','板橋區'],[24.973,121.543,'新北市','新店區'],[25.061,121.489,'新北市','三重區'],[24.993,121.301,'桃園市'],[24.163,120.647,'臺中市'],[22.980,120.225,'臺南市'],[22.628,120.302,'高雄市'],[25.128,121.74,'基隆市']]){
 const r=locate(lat,lng,15)
 console.log(r)
 assert.equal(r.city,city)
 if(district)assert.equal(r.district,district)
 if(city==='新北市')assert.equal(r.note.includes('均開放'),district!=='三重區')
}
assert.ok(locate(0,0).warning)
assert.ok(locate(25.014,121.464,900).warning)
const data=require('../motorbang/parking.json')
assert.equal(data.schema,2)
assert.ok(data.rows.every(x=>x.nt||x.n>0))
assert.ok(!data.rows.some(x=>x.legacy))

assert.match(data.directoryDate,/^\d{4}-\d\d-\d\d$/)
assert.equal(new URL(data.directoryUrl).origin,'https://www.traffic.ntpc.gov.tw')
for(const p of data.rows.filter(p=>p.nt)){
 assert.ok(data.directory.some(([district,name,spaces])=>p.addr.includes(district)&&name===p.name&&spaces===p.spaces))
}
const extra=require('./supplement.cjs')
const testLot={ID:'110052',NAME:'iFG遠雄廣場停車場',ADDRESS:'汐止區',PAYEX:'重型機車計時80元'}
const point=()=>({lat:25,lng:121.6})
assert.equal(extra([testLot],[],point)[0].kind,'待確認')
assert.deepEqual(extra([testLot,testLot],[],point),[])
assert.deepEqual(extra([{...testLot,PAYEX:'機車計時10元'}],[],point),[])
assert.deepEqual(extra([testLot],[],()=>({lat:0,lng:0})),[])
const combined=data.rows.concat(data.extra)
assert.equal(new Set(combined.map(p=>p.id)).size,combined.length)
assert.ok(data.extra.every(p=>p.nt&&p.url.startsWith('https://')&&(!p.commercial||p.kind==='待確認')))
const readPage=path=>require('node:fs').readFileSync(path,'utf8')
const dirs=['taipei/index.html','new-taipei/index.html','guide/index.html'].map(readPage)
for(const html of [...dirs,readPage('index.html'),readPage('motorbang/motorparkingv3.html')]){
 assert.equal((html.match(/<link rel="canonical"/g)||[]).length,1)
 assert.ok(html.includes('<meta name="description"'))
 assert.ok(JSON.parse(html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1]).url.startsWith('https://soulmeng.com/motorbang/'))
}
for(const p of combined)assert.ok(dirs[+!!p.nt].includes('#lot='+encodeURIComponent(p.id)+'"'))

const regional=data.regional
assert.equal(regional.length,19)
assert.equal(regional.filter(p=>p.lat).length,15)
assert.equal(new Set([...combined,...regional].map(p=>p.id)).size,combined.length+regional.length)
for(const p of regional){
 assert.ok(dirs[2].includes(p.name))
 if(p.lat==null){assert.equal(p.lng,undefined);continue}
 const pos=locate(p.lat,p.lng)
 if(!pos.warning)assert.ok(pos.city===p.city&&p.addr.startsWith(pos.district))
 assert.ok(dirs[2].includes('#lot='+encodeURIComponent(p.id)))
}
assert.equal(Object.keys(require('./rules.json')).length,22)
assert.ok(!readPage('src/page.html').includes("removeItem('motorFav')"))

const details=require('./taipei.cjs'),tpe=data.rows.filter(p=>p.n)
assert(tpe.filter(p=>p.gates?.length).length>=80)
assert(tpe.filter(p=>p.rate).length>=70)
const station=tpe[0]
const gate={Xcod:station.lat,Ycod:station.lng,Address:'入口'}
assert.equal(details(station,{...station,EntranceCoord:{EntrancecoordInfo:[gate,gate,{Xcod:0,Ycod:0}]}}).gates.length,1)
for(const p of tpe)for(const g of p.gates)assert(Math.hypot((g.lat-p.lat)*111320,(g.lng-p.lng)*101000)<=350)
require('./test-scooter.cjs')
require('./test-search.cjs')
require('./test-field-tags.cjs')
require('./test-tdx.cjs')
require('./test-parking-fee.cjs')

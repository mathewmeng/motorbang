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
for(const url of ['scooter/','motorbang/motorparkingv3.html'])assert(home.includes('href="'+url+'"'))
assert(page.includes('rel="canonical" href="https://soulmeng.com/motorbang/scooter/"'))
assert.equal(JSON.parse(page.match(/<script type="application\/ld\+json">([^<]+)/)[1]).url,'https://soulmeng.com/motorbang/scooter/')
assert(!page.includes('motorFav'))
new Function(page.split('<script>').pop().split('</script>')[0])
console.log('Scooter map OK',seen.size,Object.values(lots).map(v=>v.length))

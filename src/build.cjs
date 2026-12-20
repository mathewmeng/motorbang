const fs=require('fs'),proj=require('proj4'),{execFileSync}=require('child_process')
const read=p=>fs.readFileSync(p,'utf8').replaceAll('\r\n','\n')
const get=url=>JSON.parse(execFileSync('curl',['-fsSL','--max-time','70','--retry','2',url],{encoding:'utf8',maxBuffer:16e6}).replace(/^\uFEFF/,''))
const city='https://tcgbusfs.blob.core.windows.net/blobtcmsv/TCMSV_alldesc.json'
const file='motorbang/parking.json'
const prev=fs.existsSync(file)?JSON.parse(read(file)):null
const clean=x=>String(x??'').trim()
function coords(x,y){
 const [lng,lat]=proj('+proj=tmerc +lat_0=0 +lon_0=121 +k=0.9999 +x_0=250000 +y_0=0 +ellps=GRS80 +units=m','EPSG:4326',[+x,+y])
 return {lat,lng}
}
function refresh(){
 const t=get(city).data
 const date=new Date(t.UPDATETIME.replace('CST','GMT+0800')).toISOString().slice(0,10)
 if(date<prev?.date)throw Error('City date rollback')
 const rows=t.park.filter(r=>+r.totallargemotor>0).map(r=>{
 const {lat,lng}=coords(r.tw97x,r.tw97y)
 if(!(lat>24.9&&lat<25.3&&lng>121.4&&lng<121.7&&r.id&&Number.isInteger(+r.totallargemotor)))throw Error(r.id)
 return require('./taipei.cjs')({id:r.id,name:clean(r.name),addr:r.area+r.address,lat,lng,n:+r.totallargemotor,hours:r.serviceTime,tel:r.tel},r)
 })
 const cityCount=rows.length
 if(cityCount<Math.max(60,(prev?.cityCount||0)*.8))throw Error('Taipei count dropped')
 const source=JSON.parse(execFileSync('python3',['src/directory.py'],{encoding:'utf8'}))
 const {directory,directoryDate}=source
 if(directoryDate<prev?.directoryDate||directory.length<Math.max(50,(prev?.directory.length||0)*.8))throw Error('New Taipei directory rollback or incomplete')
 console.log('New Taipei PDF',directoryDate,directory.length)
 const all=[]
 for(let i=0;i<10;i++){
 const page=get('https://data.ntpc.gov.tw/api/datasets/b1464ef0-9c7c-4a6f-abf7-6bdf32847e68/json?page='+i+'&size=1000')
 if(!Array.isArray(page))throw Error('New Taipei response')
 all.push(...page)
 if(page.length<1000)break
 }
 if(all.length<1000||all.length>=10000)throw Error('New Taipei incomplete')
 for(const [district,name,spaces] of directory){
 const found=all.filter(r=>r.AREA===district&&[name,district+name].includes(clean(r.NAME)))
 if(found.length!==1)continue
 const r=found[0],{lat,lng}=coords(r.TW97X,r.TW97Y)
 if(!r.ID||!r.ADDRESS||!(lat>24.65&&lat<25.32&&lng>121.25&&lng<122.02))continue
 rows.push({id:'NT'+r.ID,name,addr:r.ADDRESS.includes(district)?r.ADDRESS:district+r.ADDRESS,lat,lng,nt:true,spaces,hours:r.SERVICETIME,tel:r.TEL})
 }
 if(rows.length-cityCount<Math.max(10,((prev?.rows.length||0)-(prev?.cityCount||0))*.8)&&prev?.schema===2)throw Error('New Taipei count dropped')
 rows.sort((a,b)=>a.id.localeCompare(b.id))
 const extra=require('./supplement.cjs')(all,rows,coords)
 const regional=JSON.parse(execFileSync('python3',['src/regional.py'],{encoding:'utf8',stdio:['ignore','pipe','inherit']}))
 return {regional,schema:2,date,city,cityCount,...source,rows,extra}
}
const data=process.argv.includes('--offline')?prev:refresh()
if(data?.schema!==2||data.rows.some(p=>!p.name||!Number.isFinite(p.lat)||!Number.isFinite(p.lng)||p.legacy||!(p.nt||p.n>0))||new Set(data.rows.map(x=>x.id)).size!==data.rows.length)throw Error('Invalid data')

const points=d=>[...d.rows,...d.extra,...(d.regional||[]).filter(p=>p.lat!=null)]
const ids=d=>new Set(points(d).map(p=>p.id))
const lost=points(prev).filter(p=>!ids(data).has(p.id))
console.log('New IDs',points(data).filter(p=>!ids(prev).has(p.id)).map(p=>p.id))
if(lost.length)throw Error('Review missing lots before removing: '+lost.map(p=>p.id))
if(ids(data).size!==points(data).length||points(data).some(p=>!p.addr||!p.id||!p.name||!(p.lat>21.8&&p.lat<25.4&&p.lng>120&&p.lng<122.1)))throw Error('Invalid or duplicate point')
for(const p of points(data)){
 const old=points(prev).find(o=>o.id===p.id)
 if(old&&Math.hypot(old.lat-p.lat,old.lng-p.lng)>.005)throw Error('Review moved lot '+p.id)
}
require('./map-assets.cjs')
const lib='node_modules/leaflet/'
const compressed=require('node:zlib').gzipSync(JSON.stringify(require('./borders.cjs'))).toString('base64')
const guide=require('./guide.cjs')
const html=read('src/page.html').replace('/*SEARCH_NAV*/',()=>read('src/position.js')+'\n'+read('src/cream.js')+'\n'+read('src/search-nav.js')+'\n'+read('src/live-parking.js')).replace('/*RULES*/',()=>JSON.stringify(require('./rules.json'))).replace('/*BRAND*/',()=>guide.brand+read('src/cream.css')).replace('<!--MAP_META-->',()=>guide.mapMeta).replace('/*LOCATOR*/',()=> '/*'+read('node_modules/taiwan-atlas/LICENSE')+'*/\n'+read('src/locate.cjs')).replace('/*BOUNDARY*/',()=>compressed).replace('/*STYLE*/',()=>read(lib+'dist/leaflet.css')).replace('/*LIB*/',()=> '/*'+read(lib+'LICENSE')+'*/\n'+read(lib+'dist/leaflet.js').split('//# sourceMappingURL')[0]).replace('/*DATA*/',()=>JSON.stringify(data).replaceAll('<','\\u003c'))
new Function(html.split('<script>').pop().split('</script>')[0])
fs.writeFileSync(file,JSON.stringify(data,null,1)+'\n')
fs.writeFileSync('motorbang/motorparkingv3.html',html)
guide.generate(data)
require('./scooter-page.cjs')
console.log(data.date,data.cityCount,data.rows.length)

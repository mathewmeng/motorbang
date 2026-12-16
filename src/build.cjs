const fs=require('fs'),proj=require('proj4'),{execFileSync}=require('child_process')
const read=p=>fs.readFileSync(p,'utf8')
const get=url=>JSON.parse(execFileSync('curl',['-fsSL','--max-time','70','--retry','2',url],{encoding:'utf8',maxBuffer:16e6}).replace(/^\uFEFF/,''))
const arc='https://services6.arcgis.com/gDvgvk6tNkAnOdO4/arcgis/rest/services/09111_WFL1/FeatureServer/0'
const city='https://tcgbusfs.blob.core.windows.net/blobtcmsv/TCMSV_alldesc.json'
const file='motorbang/parking.json'
const prev=fs.existsSync(file)?JSON.parse(read(file)):null
const clean=x=>String(x??'').trim()
const norm=s=>s.replace(/[\s臺（）()]/g,m=>m==='臺'?'台':'')
function refresh(){
 const a=get(arc+'/query?where=1%3D1&outFields=*&outSR=4326&f=json'), t=get(city).data
 if(a.exceededTransferLimit)throw Error('ArcGIS truncated')
 const date=new Date(t.UPDATETIME.replace('CST','GMT+0800')).toISOString().slice(0,10)
 if(date<prev?.date)throw Error('City date rollback')
 const old=a.features.map(({attributes:r,geometry:g})=>({id:'m'+r.FID,name:clean(r.PARKING),lat:g.y,lng:g.x,type:clean(r.PARKTYPE),fee:clean(r.COST),note:clean(r.NOTE)}))
 const official=t.park.filter(r=>+r.totallargemotor>0).map(r=>{
 const [lng,lat]=proj('+proj=tmerc +lat_0=0 +lon_0=121 +k=0.9999 +x_0=250000 +y_0=0 +ellps=GRS80 +units=m','EPSG:4326',[+r.tw97x,+r.tw97y])
 if(!(lat>24.9&&lat<25.3&&lng>121.4&&lng<121.7&&r.id&&Number.isInteger(+r.totallargemotor)))throw Error(r.id)
 return {id:r.id,name:clean(r.name),addr:r.area+r.address,lat,lng,n:+r.totallargemotor,hours:r.serviceTime,tel:r.tel}
 })
 if(old.length<Math.max(150,(prev?.oldCount||0)*.8)||official.length<Math.max(60,(prev?.cityCount||0)*.8))throw Error('Unexpected drop')
 const rows=[...official]
 for(const p of old){
 const match=official.find(q=>norm(q.name)===norm(p.name)&&Math.hypot(q.lat-p.lat,q.lng-p.lng)<.0015&&!q.legacy)
 if(match)match.legacy=p
 else rows.push(p)
 }
 if(rows.some(p=>!p.name||!(p.lat>21&&p.lat<27&&p.lng>118&&p.lng<123))||new Set(rows.map(x=>x.id)).size!==rows.length)throw Error('Invalid record')
 rows.sort((a,b)=>a.id.localeCompare(b.id))
 return {date,arc,city,oldCount:old.length,cityCount:official.length,rows}
}
const data=process.argv.includes('--offline')?prev:refresh()
const lib='node_modules/leaflet/'
const html=read('src/page.html').replace('/*STYLE*/',()=>read(lib+'dist/leaflet.css')).replace('/*LIB*/',()=> '/*'+read(lib+'LICENSE')+'*/\n'+read(lib+'dist/leaflet.js').split('//# sourceMappingURL')[0]).replace('/*DATA*/',()=>JSON.stringify(data).replaceAll('<','\\u003c'))
new Function(html.split('<script>').pop().split('</script>')[0])
fs.writeFileSync(file,JSON.stringify(data,null,1)+'\n')
fs.writeFileSync('motorbang/motorparkingv3.html',html)
console.log(data.date,data.oldCount,data.cityCount,data.rows.length)

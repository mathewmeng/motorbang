// Refresh only from municipal open datasets. No live occupancy or inferred fees.
const fs=require('node:fs'),{execFileSync:run}=require('node:child_process'),os=require('node:os'),path=require('node:path')
const proj=require('proj4')('+proj=tmerc +lat_0=0 +lon_0=121 +k=0.9999 +x_0=250000 +y_0=0 +ellps=GRS80 +units=m','EPSG:4326')
const locate=require('./locate.cjs')(require('./borders.cjs'))
const out='scooter/',tmp=fs.mkdtempSync(path.join(os.tmpdir(),'mb-'))
fs.mkdirSync(out,{recursive:true})
function get(url,target){
 const buf=run('curl',['-fsSL','--connect-timeout','12','--max-time',target?'240':'25','--retry','1',...(target?['-o',target]:[]),url],{maxBuffer:24e6})
 return buf.toString().replace(/^\uFEFF/,'')
}
const json=url=>JSON.parse(get(url))
function pages(id){
 const a=[]
 for(let i=0;i<12;i++){
  const r=json('https://data.ntpc.gov.tw/api/datasets/'+id+'/json?page='+i+'&size=1000')
  if(!Array.isArray(r))throw Error('invalid NTPC response')
  a.push(...r)
  if(r.length<1000)return a
 }
 throw Error('pagination limit')
}
function streets(){
 const home='https://data.taipei/dataset/detail?id=5a911ea5-1694-4301-808e-e1780d971611'
 const rid=get(home).split('<tr').find(t=>t.includes('SHP')&&t.includes('臺北市路邊停車格位'))?.match(/resource.download\?rid=([a-f0-9-]{36})/)?.[1]
 if(!rid)throw Error('Taipei SHP missing')
 const zip=path.join(tmp,'streets.zip')
 get('https://data.taipei/api/frontstage/tpeod/dataset/resource.download?rid='+rid,zip)
 if(process.platform==='win32')run('tar',['-xf',zip,'-C',tmp]);else run('unzip',['-oq',zip,'-d',tmp])
 const name=fs.readdirSync(tmp).find(n=>/^park01_\d+\.dbf$/.test(n))
 const base=path.join(tmp,name.slice(0,-3)),date=name.slice(7,15)
 const b=fs.readFileSync(base+'dbf'),s=fs.readFileSync(base+'shp'),f={},groups={},outline={},seen=new Set()
 if(!fs.readFileSync(base+'prj','utf8').includes('TWD_1997')||s.readInt32LE(32)!==5)throw Error('projection or geometry changed')
 const start=b.readUInt16LE(8),step=b.readUInt16LE(10)
 for(let i=32,j=1;i<start-1;i+=32){
  const n=b[i+16];f[b.toString('ascii',i,i+11).split('\0')[0]]=[j,j+n];j+=n
 }
 for(let r=0,p=108;r<b.readUInt32LE(4);r++,p+=8+s.readUInt32BE(p-4)*2){
  const i=start+r*step,v=k=>b.toString('utf8',i+f[k][0],i+f[k][1]).trim()
  if(b[i]===42||v('pktype')!=='02'||!['','機車','機車.','機 車','02'].includes(v('pktype1'))||
     v('pkdel')||!v('area_name')||v('pknum')!=='1'||v('pktime')||v('pkrate')||s.readInt32LE(p)!==5)continue
  const d=j=>s.readDoubleLE(p+j),[lng,lat]=proj.forward([(d(4)+d(20))/2,(d(12)+d(28))/2])
  const a=Math.round((lat-25)*1e6),c=Math.round((lng-121.5)*1e6),key=a+','+c
  if(!(lat>24.94&&lat<25.23&&lng>121.44&&lng<121.68)||seen.has(key))continue
  // Store the open ring in 2 cm units relative to the rounded WGS84 centre.
  // A zero count flags a missing/unsupported ring, never an invented rectangle.
  const road=v('area_name')+' '+v('roadname'),ring=outline[road]??=[]
  seen.add(key);(groups[road]??=[]).push(a,c)
  const parts=s.readInt32LE(p+36),n=s.readInt32LE(p+40)-1
  const offset=[]
  if(parts===1&&n>=3&&n<=32){
   const east=5566000*Math.cos(lat*Math.PI/180)
   for(let j=0;j<n;j++){
    const [x,y]=proj.forward([d(48+j*16),d(56+j*16)])
    offset.push(Math.round((x-121.5-c/1e6)*east),Math.round((y-25-a/1e6)*5539000))
   }
  }
  if(offset.length&&offset.every(m=>Number.isInteger(m)&&m>=-127&&m<=127))ring.push(n,...offset)
  // Negative count denotes the wider 10 cm encoding for unusual shapes.
  else if(offset.length&&offset.every(m=>Number.isInteger(m)&&Math.abs(m)<=635))ring.push(-n,...offset.map(m=>Math.round(m/5)))
  else ring.push(0)
 }
 for(const road in outline)outline[road]=Buffer.from(outline[road]).toString('base64')
 return {date,groups,count:seen.size,outline}
}
const text=s=>String(s??'').trim()
const tainanLiveCodes=new Set(require('./tainan-live-codes.json'))
const fmt=(n,a,num,x,y,id)=>id?[text(n),text(a),Number(num),+x,+y,text(id)]:[text(n),text(a),Number(num),+x,+y]
function tw(n,a,num,x,y,id){
 if(!(num>0&&x>0&&y>0))return []
 const [lng,lat]=proj.forward([+x,+y])
 return fmt(n,a,num,lat,lng,id)
}
const sources={
 臺北市:()=>json('https://tcgbusfs.blob.core.windows.net/blobtcmsv/TCMSV_alldesc.json').data.park.map(r=>tw(r.name,r.area+r.address,r.totalmotor,r.tw97x,r.tw97y,r.id)),
 新北市:()=>pages('b1464ef0-9c7c-4a6f-abf7-6bdf32847e68').map(r=>tw(r.NAME,r.ADDRESS,r.TOTALMOTOR,r.TW97X,r.TW97Y)),
 臺中市:()=>json('https://newdatacenter.taichung.gov.tw/api/v1/no-auth/resource.download?rid=4f9c4d26-d826-4277-8f8a-6d2469fe9653').map(r=>fmt(r.Position,r.KeyWord,r.TotalMotor,r.Lat,r.Lng)),
 臺南市:()=>json('https://soa.tainan.gov.tw/Api/Service/Get/24b8d897-7971-45f9-8489-b4918ee41ed7').data.map(r=>{
  const [lat,lng]=text(r.經緯度).split(/[,，]/),code=text(r.停車場代碼)
  return fmt(r.停車場名稱,r.停車場地址,r.一般機車數量,lat,lng,tainanLiveCodes.has(code)?code:undefined)
 }),
 高雄市:()=>json('https://openapi.kcg.gov.tw/Api/Service/Get/30c58c88-4f53-45a0-8393-e655feaaa65b').data.map(r=>fmt(r.場名,r.行政區+r.位置,r.機車,r.緯度,r.經度)),
 宜蘭縣:()=>{
  // Embedded newlines split some rows in the publisher's JSON export.
  const csv=get('https://opendataap2.e-land.gov.tw/resource/files/2023-02-13/5e1f7197006565417e7830517155fb7c.csv')
  const parse='import csv,io,json,sys; print(json.dumps(list(csv.DictReader(io.StringIO(sys.stdin.buffer.read().decode("utf-8-sig"))))))'
  return JSON.parse(run(process.env.PYTHON||'python3',['-c',parse],{input:csv})).map(r=>fmt(r.名稱,r.地址,r.機車位總數,r.緯度,r.經度))
 },
 停車彎:()=>pages('68243cc9-706e-4bf5-96ba-979e0b90d1aa').map(r=>[text(r.area)+'區'+text(r.address),+r.parking_lots1quantity])
}
function lots(city){
 const m=new Map()
 for(const [name,addr,num,y,x,id] of sources[city]()){
  if(!name||name==='-'||/拖吊|保管場/.test(name))continue
  if(city==='停車彎'){
   if(Number.isInteger(addr)&&addr>0&&name.length>4)m.set(name,[name,addr])
  }else if(Number.isInteger(num)&&num>0&&y>21&&y<26&&x>119&&x<123&&locate(y,x).city===city){
   const row=[name,addr,num,+y.toFixed(6),+x.toFixed(6)]
   if(id)row.push(id)
   m.set(name+'|'+addr,row)
  }
 }
 return [...m.values()].sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0)
}
function update(file,key,build,min,minFraction=.95){
 const prev=fs.existsSync(file)?JSON.parse(fs.readFileSync(file))[key]:null
 try{
  const next=build(),n=next.count??next.length
  if(n<min||n<(prev?.count??prev?.length??0)*minFraction||next.date<prev?.date)throw Error('review count/date '+n)
  console.log(key,n)
  return next
 }catch(e){
  if(!prev)throw e
  console.warn('::warning::'+key+' 保留前次快照 '+e.message.slice(0,150))
  return prev
 }
}
function tainanRoadside(){
 const response=json('https://soa.tainan.gov.tw/Api/Service/Get/7e2b9b87-6d0a-472b-8de2-d3db3c60177f')
 const columns=['id','name','zone','address','moto','motoDis','chargeTime','chargeFee','lnglat']
 if(response.success!==true||!Array.isArray(response.data)||
    response.data.some(row=>!row||!columns.every(column=>Object.hasOwn(row,column))))throw Error('Tainan roadside schema changed')
 const segments=[]
 for(const row of response.data){
  const motor=Number(row.moto),accessible=Number(row.motoDis)
  if(!Number.isInteger(motor)||motor<=0)continue
  const coords=text(row.lnglat).split(/[,，]/)
  const [lat,lng]=coords.map(Number)
  if(coords.length!==2||!(lat>22.8&&lat<23.5&&lng>120&&lng<120.7)||!text(row.name))continue
  if(!Number.isInteger(accessible)||accessible<0)throw Error('Invalid accessible stall count')
  // Some publisher fee strings append a vacancy count. Keep only the rate.
  const fee=text(row.chargeFee).replace(/\s*☆?\s*剩餘格位\s*[:：].*$/s,'').trim()
  segments.push({id:text(row.id),name:text(row.name),district:text(row.zone),address:text(row.address),
   motor,accessible,time:text(row.chargeTime),fee,lat,lng})
 }
 if(segments.some(p=>!p.id)||new Set(segments.map(p=>p.id)).size!==segments.length)throw Error('Missing or duplicate Tainan roadside ID')
 return segments.sort((a,b)=>Number(a.id)-Number(b.id))
}
try{
 const tainanFile=out+'tainan-roadside.json'
 const segments=update(tainanFile,'segments',tainanRoadside,10,.8)
 const snapshot=JSON.stringify({segments})+'\n'
 if(!fs.existsSync(tainanFile)||fs.readFileSync(tainanFile,'utf8').replaceAll('\r\n','\n')!==snapshot){
  const staged=tainanFile+'.'+process.pid+'.tmp'
  try{
   fs.writeFileSync(staged,snapshot)
   fs.renameSync(staged,tainanFile)
  }finally{fs.rmSync(staged,{force:true})}
 }
 if(!process.argv.includes('--tainan-roadside-only')){
  const file=out+'lots.json',data={}
  for(const [i,key] of Object.keys(sources).entries())data[key]=update(file,key,()=>lots(key),[100,100,100,50,50,30,1800][i])
  const street=update(out+'street.json','taipei',streets,200000)
  fs.writeFileSync(file,JSON.stringify(data))
  fs.writeFileSync(out+'street.json',JSON.stringify({taipei:street}))
 }
}finally{fs.rmSync(tmp,{recursive:true,force:true})}

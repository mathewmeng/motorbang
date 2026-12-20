const tainanLiveMaxAge=10*60*1000
function parseTainanLive(payload,allowed,now=Date.now()){
 if(payload?.success!==true||!Array.isArray(payload.data))throw Error('Invalid Tainan parking response')
 const observations=new Map(),seen=new Set()
 for(const row of payload.data){
  const code=String(row?.code??'').trim()
  if(!allowed.has(code))continue
  if(seen.has(code)){observations.delete(code);continue}
  seen.add(code)
  if(!['2','3'].includes(String(row.typeId)))continue
  const count=value=>/^\d+$/.test(String(value??'').trim())?Number(value):NaN
  const available=count(row.moto),total=count(row.moto_total)
  if(!Number.isSafeInteger(available)||!Number.isSafeInteger(total)||total<=0||available>total)continue
  const timestamp=/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})$/.exec(String(row.update_time??'').trim())
  if(!timestamp)continue
  const updated=Date.parse(timestamp[1]+'T'+timestamp[2]+'+08:00')
  if(!Number.isFinite(updated)||updated>now+60000||now-updated>=tainanLiveMaxAge)continue
  observations.set(code,{available,total,updated,label:timestamp[2].slice(0,5)})
 }
 return observations
}

function tainanLiveParking(codes,onUpdate){
 const url='https://soa.tainan.gov.tw/Api/Service/Get/91073f40-d251-42cc-9f4c-88e8937c9911'
 const allowed=new Set(codes),interval=60000
 let active=false,pending=false,lastAttempt=0,pollTimer,expiryTimer,observations=new Map()
 function scheduleExpiry(){
  clearTimeout(expiryTimer)
  const now=Date.now()
  const expiries=[...observations.values()].map(p=>p.updated+tainanLiveMaxAge).filter(time=>time>now)
  if(expiries.length)expiryTimer=setTimeout(()=>{
   if(!active)return
   scheduleExpiry()
   onUpdate()
  },Math.min(...expiries)-now+1)
 }
 async function refresh(){
  if(!active||document.hidden||pending)return
  pending=true
  lastAttempt=Date.now()
  const controller=new AbortController()
  const timeout=setTimeout(()=>controller.abort(),10000)
  try{
   const response=await fetch(url,{credentials:'omit',cache:'no-store',signal:controller.signal})
   if(!response.ok)throw Error('Tainan parking request failed')
   observations=parseTainanLive(await response.json(),allowed)
  }catch{observations.clear()}
  finally{
   clearTimeout(timeout)
   pending=false
   if(active){
    clearTimeout(pollTimer)
    pollTimer=setTimeout(refresh,interval)
    scheduleExpiry()
    onUpdate()
   }
  }
 }
 function setActive(enabled){
  if(active===enabled)return
  active=enabled
  if(active){scheduleExpiry();refresh()}
  else{clearTimeout(pollTimer);clearTimeout(expiryTimer)}
 }
 document.addEventListener('visibilitychange',()=>{
  if(!active||document.hidden)return
  scheduleExpiry()
  onUpdate()
  if(Date.now()-lastAttempt>=interval)refresh()
 })
 function get(code){
  const p=observations.get(code)
  return p&&Date.now()-p.updated<tainanLiveMaxAge?p:null
 }
 return {setActive,get}
}

if(typeof module==='object'&&module.exports)module.exports=parseTainanLive

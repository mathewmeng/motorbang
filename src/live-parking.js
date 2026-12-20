// Shared live availability & future time-of-day/district forecast client.
// Used by both scooter/index.html (vehicle='motor') and motorbang/motorparkingv3.html (vehicle='heavy').
function liveParking(vehicle, onUpdate){
 // Deploy worker/live-parking-worker.js on Cloudflare Workers and paste your Worker URL below.
 const LIVE_API_BASE='https://motorbang-live.mathew0504.workers.dev'
 const override=new URLSearchParams(location.search).get('liveApi')
 const base=(override||window.MOTORBANG_LIVE_API||LIVE_API_BASE||'').replace(/\/+$/,'')
 const state={
  enabled:Boolean(base),
  ready:false,
  map:{},
  forecastReady:false,
  forecastLots:{},
  forecastDistricts:{},
  forecastCache:{},
  forecastPending:{},
  updatedAt:'',
  fetchedAt:0,
  timer:null
 }
 function parseHHMM(isoOrText){
  if(!isoOrText)return ''
  const m=String(isoOrText).match(/(\d{2}:\d{2})/)
  if(m)return m[1]
  const d=new Date(isoOrText)
  if(Number.isNaN(d.getTime()))return ''
  return d.toLocaleTimeString('zh-TW',{hour12:false,hour:'2-digit',minute:'2-digit'})
 }
 async function refresh(){
  if(!base)return
  try{
   const r=await fetch(base+'/live',{credentials:'omit'})
   if(!r.ok)return
   const d=await r.json()
   const bucket=d?.[vehicle]
   if(bucket&&typeof bucket==='object'){
    state.map=bucket
    state.ready=true
    state.updatedAt=d.updatedAt||d.fetchedAt||''
    state.fetchedAt=Date.now()
    onUpdate?.()
   }
  }catch{}
 }
 async function loadForecast(){
  if(!base)return
  try{
   const r=await fetch(base+'/forecast',{credentials:'omit'})
   if(!r.ok)return
   const d=await r.json()
   if(d?.bucket)state.forecastCache[d.bucket]=d
   if(d?.ready){
    state.forecastReady=true
    state.forecastLots=d.lots||{}
    state.forecastDistricts=d.districts||{}
    onUpdate?.()
   }
  }catch{}
 }
 async function loadForecastFor(dayType,hour){
  if(!base)return
  const key=dayType+'_'+String(hour).padStart(2,'0')
  if(state.forecastCache[key]||state.forecastPending[key])return
  state.forecastPending[key]=true
  try{
   const r=await fetch(base+'/forecast?dayType='+encodeURIComponent(dayType)+'&hour='+encodeURIComponent(hour),{credentials:'omit'})
   if(!r.ok)return
   const d=await r.json()
   state.forecastCache[key]=d
   if(d?.ready)onUpdate?.()
  }catch{}finally{delete state.forecastPending[key]}
 }
 function start(){
  if(!base)return
  refresh()
  loadForecast()
  state.timer=setInterval(()=>{if(!document.hidden)refresh()},60000)
  document.addEventListener('visibilitychange',()=>{
   if(!document.hidden&&Date.now()-state.fetchedAt>60000)refresh()
  })
 }
 function getAvailable(id){
  if(!state.ready||!id)return null
  const v=state.map[String(id)]
  return typeof v==='number'&&v>=0?v:null
 }
 function status(avail,total){
  if(avail===null||avail===undefined)return null
  if(avail===0)return {code:'full',label:'即時已滿',short:'滿'}
  const low=avail<=5||(total>0&&avail/total<=0.15)
  return {code:low?'low':'open',label:'即時剩 '+avail+' 格',short:String(avail)}
 }
 function getForecast(id,district){
  if(!state.forecastReady)return null
  if(id){
   const lot=state.forecastLots[vehicle+':'+String(id)]
   if(lot&&lot.samples>=3)return {type:'lot',avgAvail:lot.avgAvail,samples:lot.samples}
  }
  if(district&&state.forecastDistricts[district]){
   return {type:'district',...state.forecastDistricts[district]}
  }
  return null
 }
 function getForecastFor(id,dayType,hour){
  const key=dayType+'_'+String(hour).padStart(2,'0')
  const cached=state.forecastCache[key]
  if(!cached?.ready||!id)return null
  const lot=cached.lots?.[vehicle+':'+String(id)]
  if(lot&&lot.samples>=3)return {type:'lot',avgAvail:lot.avgAvail,samples:lot.samples}
  return null
 }
 function updatedLabel(){
  const hhmm=parseHHMM(state.updatedAt)
  return hhmm?'即時 '+hhmm:''
 }
 start()
 return {
  get enabled(){return state.enabled},
  get ready(){return state.ready},
  getAvailable,
  status,
  getForecast,
  getForecastFor,
  loadForecastFor,
  updatedLabel,
  refresh
 }
}

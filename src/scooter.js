const $=s=>document.querySelector(s),city=$('#city'),kind=$('#kind'),query=$('input'),panel=$('aside'),toggle=$('#toggle')
const small=matchMedia('(max-width:740px)')
function statusText(text,hint){
 const status=$('#status')
 status.textContent=text
 if(hint){
  const note=document.createElement('button')
  note.type='button'
  note.className='zoom-hint'
  note.textContent='附近有路邊格 · 放大看'
  note.onclick=()=>zoomToStreet(hint)
  if(text)status.append(' · ')
  status.append(note)
 }
}
const overviewZoom=streetDetailZoom
const map=L.map('map',{preferCanvas:true,minZoom:8,maxZoom:22}).setView([25.0417,121.5436],overviewZoom)
function zoomToStreet(pos){
 show(false)
 map.setView(pos,Math.max(streetBandZoom,map.getZoom()+1),{animate:false})
}
creamMap(map)($('#baseChoice'))
const layer=L.layerGroup().addTo(map),lots=[],roads=[],bays=[],grid=new Map()
const tainanRoadRenderer=L.canvas({tolerance:6})
const taichung=taichungStreet(load,draw)
const drawStreetOverview=streetOverview(map,layer,load,draw)
const centers={'臺北市':[25.0417,121.5436],'新北市':[25.014,121.464],'基隆市':[25.129,121.744],'臺中市':[24.144,120.678],'臺南市':[22.994,120.204],'高雄市':[22.631,120.302],'宜蘭縣':[24.754,121.758]}
const norm=s=>s.replace(/台/g,'臺').replace(/\s/g,'').replace(/[一二三四五六七八九](?=段)/g,c=>'一二三四五六七八九'.indexOf(c)+1).toLowerCase()
const arcades=keelungArcades.sections.map(([,district,name,addr,lookup])=>({
 city:'基隆市',type:'騎樓',district,name,addr,lookup,
 key:norm('基隆市'+district+addr+'騎樓')
}))
const tainanRoadType='路邊路段'
const tainanRoadNote='僅收費路段、非即時空位'
const tainanBounds=L.latLngBounds([22.8,120],[23.5,120.7])
const matches=p=>(!city.value||p.city===city.value)&&
 (!kind.value||p.type===kind.value||kind.value==='路邊格'&&p.type===tainanRoadType)&&(!term||p.key.includes(term))
let resultsOnMap=false,term='',warning='',ready=false,searchRequest=0,taichungDetails=[]
let taipeiRequest,taipeiLoaded=false,taipeiFailed=false
let tainanRequest,tainanRoads=[],tainanFailed=false
const taipeiBounds=L.latLngBounds([24.94,121.44],[25.18,121.73])
const taipeiEnabled=()=> (!city.value||city.value==='臺北市')&&(!kind.value||kind.value==='路邊格')
const tainanEnabled=()=> (!city.value||city.value==='臺南市')&&(!kind.value||['路邊格',tainanRoadType].includes(kind.value))
function show(list){panel.hidden=small.matches&&!list;toggle.textContent=panel.hidden?(resultsOnMap?'回結果':'看清單'):'看地圖';toggle.setAttribute('aria-expanded',String(!panel.hidden))}
const nav=searchNavigation(map,query,$('#returnMap'),()=>[city.value,kind.value],([region,type])=>{
 searchRequest++;city.value=region;kind.value=type;resultsOnMap=false;term='';show(false);draw()
})
show(false);small.onchange=()=>show(nav.active());toggle.onclick=()=>show(panel.hidden)
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!$('dialog').open&&small.matches&&!panel.hidden)show(false)
})
$('#about').onclick=()=>$('dialog').showModal();$('#close').onclick=()=>$('dialog').close()
const live=liveParking('motor',()=>{syncLiveLots();if(ready)draw()})
const tainanLive=tainanLiveParking(tainanLiveCodes,()=>{if(ready)draw()})
const tainanLotsByCode=new Map()
let tainanPopup
const heat=scooterHeatmap(map,live,()=>lots.filter(p=>!city.value||p.city===city.value))
function syncLiveLots(){
 for(const p of lots){
  if(p.city==='臺北市'&&p.id){
   p.liveAvail=live.getAvailable(p.id)
   p.liveStatus=live.status(p.liveAvail,p.num)
  }
 }
}
function syncTainanLots(active){
 tainanLive.setActive(active)
 let hasLive=false
 for(const [code,lot] of tainanLotsByCode){
  const current=active?tainanLive.get(code):null
  lot.liveStatus=live.status(current?.available,current?.total)
  lot.liveTotal=current?.total
  lot.tainanTime=current?.label
  if(current)hasLive=true
 }
 for(const node of panel.querySelectorAll('[data-tainan-live]')){
  const lot=tainanLotsByCode.get(node.dataset.tainanLive)
  node.firstChild.nodeValue=detail(lot)
 }
 if(tainanPopup)tainanPopup.details.textContent=detail(tainanPopup.lot)
 const summary=active?(hasLive?'臺南部分路外場即時':''):live.ready?'臺北路外場'+live.updatedLabel():''
 $('#liveNote').textContent=(summary?summary+' · ':'')+'路邊格非即時'
}
const label=p=>p.type+' · '+p.name
const detail=p=>{
 if(p.type==='路邊格')return p.city+'路邊機車格（格位中心）'
 if(p.type===tainanRoadType)return [
  p.city+p.district,p.addr,'一般機車 '+p.motor+' 格／身障機車 '+p.accessible+' 格',
  p.motorFee?'費率 '+p.motorFee:'機車費率未明列'+(p.fee?'（路段費率原文 '+p.fee+'）':''),
  '收費時段 '+(p.time||'來源未提供'),tainanRoadNote,p.lineBounds?'':'範圍待核對'
 ].filter(Boolean).join(' · ')
 if(p.type==='停車彎')return '新北市 · '+p.num+' 格 · 僅地址'
 if(p.type==='騎樓')return p.district+' · '+p.addr+' · 查附近地址'
 if(p.source==='tdx'){
  const tag=p.heavyHint?'含重機／機車資訊':p.motoHint?'含機車資訊':'TDX 路外場'
  return [p.city,tag,p.num?p.num+' 格':'',p.fare||'',p.addr].filter(Boolean).join(' · ')
 }
 const liveText=p.liveStatus?p.liveStatus.label+'（總 '+(p.liveTotal??p.num)+' 格）':p.num+' 格'
 if(p.tainanTime)return p.city+' · '+liveText+' · 市府更新 '+p.tainanTime+' · '+p.addr
 return p.city+(p.city==='宜蘭縣'?'（舊資料待確認）':'')+' · '+liveText+' '+p.addr
}
function openPoint(p,clickedPos){
 if(!p.pos){window.open('https://www.google.com/maps/search/?api=1&query='+encodeURIComponent('新北市'+p.name),'_blank','noopener');return}
 show(false)
 const pos=clickedPos?[clickedPos.lat,clickedPos.lng]:p.pos
 if(!clickedPos){
  if(p.lineBounds)map.fitBounds(p.lineBounds,{maxZoom:17,padding:[30,45],animate:false})
  else map.setView(pos,Math.max(map.getZoom(),p.type==='路邊格'?20:17),{animate:false})
 }
 const el=document.createElement('div'),b=document.createElement('b'),a=document.createElement('a')
 b.textContent=label(p);a.textContent='用 Google 地圖開啟 ↗';a.target='_blank';a.rel='noopener'
 a.href='https://www.google.com/maps/search/?api=1&query='+pos.join(',')
 const report=document.createElement('a')
 const place=[p.city,p.name,p.addr,pos.join(', ')].filter(Boolean).join('｜')
 report.href='../report/?'+new URLSearchParams({vehicle:'scooter',place})
 report.textContent='回報此停車點 ↗';report.target='_blank';report.rel='noopener'
 const extra=[]
 if(p.city==='臺北市'&&p.liveStatus&&live.updatedLabel())extra.push(document.createElement('br'),'臺北市停管處'+live.updatedLabel())
 const fc=p.city==='臺北市'&&p.id?live.getForecast(p.id):null
 if(fc&&fc.type==='lot')extra.push(document.createElement('br'),'此時段歷史平均約 '+fc.avgAvail+' 格')
 if(p.source==='tdx'){
  if(p.fare)extra.push(document.createElement('br'),'費率：'+p.fare)
  extra.push(document.createElement('br'),p.motoHint?'來源：TDX 靜態資料（含機車資訊，請以現場標示為準）':'來源：TDX 靜態資料（請現場確認是否開放機車停放）')
 }
 if(p.type===tainanRoadType){
  if(p.motorFee&&p.fee!==p.motorFee)extra.push(document.createElement('br'),'官方路段費率原文 '+p.fee)
  extra.push(document.createElement('br'),p.lineBounds?'虛線是可能有格位的路段，請以現場標線為準。':'此路段可依公告地址查找，地圖沒有可核對的範圍。')
 }
 const details=document.createElement('span')
 details.textContent=detail(p)
 el.append(b,document.createElement('br'),details,...extra,document.createElement('br'),a,document.createElement('br'),report)
 const popup=L.popup({maxWidth:240}).setLatLng(pos).setContent(el).openOn(map)
 if(p.tainanCode){
  tainanPopup={lot:p,details}
  popup.once('remove',()=>{tainanPopup=null})
 }
}
function renderList(rows,title,zoomHint){
 statusText(warning+title,zoomHint)
 panel.replaceChildren()
 toggle.hidden=!!term&&!rows.length
 if(rows.some(p=>p.type==='騎樓')){
  const note=document.createElement('p'),source=document.createElement('a')
  note.className='arcade-note'
  note.textContent='基隆騎樓開放範圍以公告門牌及現場標示為準。查地址會開啟路段參考位置。'
  source.textContent='市府公告 ↗';source.href=keelungArcades.sources[1];source.target='_blank';source.rel='noopener'
  note.append(' ',source)
  panel.append(note)
 }
 let i=0
 function more(){
  const end=Math.min(i+35,rows.length)
  for(;i<end;i++){
   const p=rows[i],isArcade=p.type==='騎樓'
   const listOnly=p.type===tainanRoadType&&!p.lineBounds
   const btn=document.createElement(isArcade||listOnly?'a':'button'),b=document.createElement('strong'),s=document.createElement('span')
   b.textContent=label(p)
   s.append(detail(p),p.pos?' · 距圖心 '+Math.round(map.distance(map.getCenter(),p.pos))+' 公尺':' ↗')
   if(p.tainanCode)s.dataset.tainanLive=p.tainanCode
   if(isArcade||listOnly){
    btn.className='arcade-result';btn.target='_blank';btn.rel='noopener'
    btn.href='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(p.city+p.district+(p.lookup||p.name.replace(/\(.*?\)/g,'')))
   }else btn.onclick=()=>openPoint(p)
   btn.append(b,s);panel.append(btn)
  }
  if(i<rows.length){const btn=document.createElement('button');btn.textContent='顯示更多';btn.onclick=()=>{btn.remove();more()};panel.append(btn)}
 }
 more()
 if(!rows.length){
  const empty=document.createElement('div'),title=document.createElement('h2'),hint=document.createElement('p')
  empty.className='empty'
  title.textContent=term?'找不到「'+query.value+'」':zoomHint?'放大看路邊格':'這一帶沒有符合的資料'
  hint.textContent=term?'試試較短的路名、行政區或停車場名稱。':zoomHint?'也可以直接搜尋路名。':'可放大搜尋範圍，或改查其他縣市。'
  empty.append(title,hint)
  function action(text,fn,cls=''){
   const b=document.createElement('button');b.textContent=text;b.onclick=fn;b.className=cls;empty.append(b)
  }
  if(zoomHint)action('放大地圖',()=>zoomToStreet(zoomHint),'return')
  else action('← 回到地圖',()=>{if(nav.active())nav.close();else{show(false);map.zoomOut()}},'return')
  action('重新搜尋',()=>{query.focus();query.select()})
  if(city.value||kind.value)action('清除篩選',()=>{city.value=kind.value='';filter()})
  panel.append(empty)
 }
 panel.scrollTop=0
}
const dist=(c,p)=>(p.pos[0]-c.lat)**2+((p.pos[1]-c.lng)*.91)**2
function taipeiPoints(bounds,visit){
 if(!taipeiEnabled())return
 for(const [k,bucket] of grid){
  const y=Math.floor(k/100000)/100,x=(k%100000)/100
  if(y>bounds.getNorth()||y+.01<bounds.getSouth()||x>bounds.getEast()||x+.01<bounds.getWest())continue
  for(let i=0;i<bucket.length;i+=4){
   const y=bucket[i],x=bucket[i+1],road=bucket[i+2]
   if((!term||road.key.includes(term))&&y>=bounds.getSouth()&&y<=bounds.getNorth()&&x>=bounds.getWest()&&x<=bounds.getEast())visit(y,x,road,bucket[i+3])
  }
 }
}
function streetPoints(bounds,visit){
 taipeiPoints(bounds,visit)
 taichung.visit(taichungDetails,bounds,term,visit)
}
const taichungEnabled=()=> (!city.value||city.value==='臺中市')&&(!kind.value||kind.value==='路邊格')
function draw(){
 if(!ready)return
 layer.clearLayers()
 const bounds=map.getBounds(),z=map.getZoom(),c=map.getCenter(),slots=[],clusters=new Map(),byRoad=new Map()
 syncTainanLots((!city.value||city.value==='臺南市')&&(!kind.value||kind.value==='路外場')&&z>=13&&bounds.intersects(tainanBounds))
 const nearTaipei=taipeiEnabled()&&bounds.intersects(taipeiBounds)
 const nearTainan=tainanEnabled()&&z>=13&&bounds.intersects(tainanBounds)
 if(nearTaipei&&!taipeiRequest&&!taipeiFailed)loadTaipei().catch(()=>{}).finally(draw)
 if(nearTainan&&!tainanRequest&&!tainanFailed)loadTainan().catch(()=>{}).finally(draw)
 const size=map.getSize(),originPx=map.containerPointToLayerPoint([0,0]).add(map.getPixelOrigin())
 const w=size.x/Math.max(1,Math.floor(size.x/101)),h=size.y/Math.max(1,Math.floor(size.y/84))
 const showStreets=z>=streetBandZoom,showDetail=z>=streetDetailZoom
 let hasStreets=false
 const local=taichung.visible(bounds,z,taichungEnabled())
 taichungDetails=local.details
 function cluster(y,x,count){
   const px=map.project([y,x],z).subtract(originPx)
   const col=Math.floor(px.x/w),row=Math.floor(px.y/h),k=col*10000+row
   const cx=(col+.5)*w,cy=(row+.5)*h
   if(!clusters.has(k))clusters.set(k,{dist:Infinity,n:0})
   const cluster=clusters.get(k),delta=(cx-px.x)**2+(cy-px.y)**2
   cluster.n+=count
   if(delta<cluster.dist)Object.assign(cluster,{dist:delta,pos:[y,x]})
 }
 if(!term)for(const {pos,count} of local.overview)cluster(...pos,count)
 streetPoints(bounds,(y,x,road,index)=>{
  hasStreets=true
  if(!showDetail)cluster(y,x,1)
  if(!showStreets)return
  slots.push({lat:y,lng:x,road,index})
  const d=(y-c.lat)**2+((x-c.lng)*.91)**2
  const roadId=road.city+':'+road.name
  if(!byRoad.has(roadId)||byRoad.get(roadId).d>d)byRoad.set(roadId,{...road,pos:[y,x],d})
 })
 const visible=lots.filter(p=>matches(p)&&bounds.contains(p.pos))
 const overviewCities=[]
 if(z===streetOverviewZoom&&!term){
  if(nearTaipei)overviewCities.push('taipei')
  if(taichungEnabled()&&bounds.intersects(taichungStreetBounds))overviewCities.push('taichung')
 }
 const outlined=drawStreetOverview(bounds,overviewCities)
 parkingArt(map,layer,slots,visible,openPoint,z)
 const paidRoads=nearTainan?tainanRoads.filter(p=>matches(p)&&(p.lineBounds?bounds.intersects(p.lineBounds):bounds.contains(p.sourcePos))):[]
 if(z>=14)for(const p of paidRoads){
  if(!p.lines.length)continue
  const line=L.polyline(p.lines,{renderer:tainanRoadRenderer,color:'#a33b3a',weight:z>=17?5:3.5,
   opacity:.9,dashArray:'7 5',bubblingMouseEvents:false,
   attribution:'臺南路段 © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(layer)
  line.on('click',e=>{
   const nearest=line.closestLayerPoint(e.layerPoint)
   openPoint(p,nearest?map.layerPointToLatLng(nearest):e.latlng)
  })
 }
 const heatStreets=[]
 if(z<=18){
  if(showDetail){
   for(const r of byRoad.values())heatStreets.push({pos:r.pos,count:r.xy?r.xy.length/2:10})
  }else{
   for(const cl of clusters.values())if(cl.pos)heatStreets.push({pos:cl.pos,count:cl.n})
  }
 }
 heat.draw(heatStreets)
 // Keep the full results and scroll position while inspecting a point.
 if(resultsOnMap)return
 const list=[...visible,...byRoad.values(),...paidRoads].sort((a,b)=>dist(c,a)-dist(c,b))
 const addresses=kind.value==='停車彎'||term||city.value==='新北市'?bays.filter(matches):[]
 list.push(...addresses)
 const sections=city.value==='基隆市'?arcades.filter(matches):[]
 list.push(...sections)
 if(kind.value==='騎樓'||city.value==='基隆市'&&!kind.value){
  renderList(list,'基隆公告開放騎樓 '+sections.length+' 處')
  return
 }
 const summary=[
  visible.length||kind.value==='路外場'?visible.length+' 處路外場':'',
  addresses.length?addresses.length+' 筆地址':'',
  paidRoads.length?tainanRoadNote:'',
  nearTainan&&tainanFailed?'臺南收費路段暫時無法載入。':'',
  local.message,
  nearTaipei&&!taipeiLoaded?(taipeiFailed?'臺北圖資載入失敗，請重整。':'正在讀取臺北圖資…'):''
 ].filter(Boolean).join(' · ')
 let hint
 if(!outlined&&!slots.length&&((!showStreets&&hasStreets)||(!term&&local.overview.length))){
  const spots=showDetail?local.overview:clusters.values()
  let closest=Infinity
  for(const {pos} of spots){
   const distance=dist(c,{pos})
   if(distance<closest){closest=distance;hint=pos}
  }
 }
 renderList(list,summary,hint)
}
map.on('moveend',draw)
map.on('click',e=>{
 if(kind.value==='騎樓'||kind.value===tainanRoadType||city.value==='臺南市'||map.getZoom()<streetBandZoom)return
 let best,d=Infinity
 streetPoints(e.latlng.toBounds(200),(y,x,road)=>{
  const m=map.distance(e.latlng,[y,x]);if(m<d){best={...road,pos:[y,x]};d=m}
 })
 if(best&&d<100)openPoint(best)
 else statusText('點選處 100 公尺內無符合的路邊格，請點綠色 P 查路外場。')
})
async function search(){
 query.blur()
 if(!norm(query.value)){if(nav.active())nav.close();else{draw();show(true)}return}
 if(!ready){statusText('圖資讀取中，載入後會自動搜尋。');return}
 nav.begin()
 resultsOnMap=false;term=norm(query.value);map.closePopup()
 const id=++searchRequest
 const c=map.getCenter()
 statusText('搜尋路段中…')
 const [tpe,tc,tn]=await Promise.allSettled([
  taipeiEnabled()?loadTaipei():null,taichungEnabled()?taichung.search():null,tainanEnabled()?loadTainan():null
 ])
 if(id!==searchRequest||term!==norm(query.value))return
 const found=[...lots,...roads,...bays,...(tc.value||[]),...tainanRoads,...arcades].filter(matches)
 const searchNote=(tpe.status==='rejected'?' · 臺北路名暫時無法搜尋':'')+(tc.status==='rejected'?' · 臺中路名暫時無法搜尋':'')+
  (tn.status==='rejected'?' · 臺南收費路段暫時無法搜尋':'')
 if(!found.length){draw();resultsOnMap=true;renderList([],'查無結果'+searchNote);show(true);return}
 const result=found.map(p=>{
  if(!p.xy)return p
  let best,d=Infinity
  for(let i=0;i<p.xy.length;i+=2){
   const pos=[25+p.xy[i]/1e6,121.5+p.xy[i+1]/1e6],m=dist(c,{pos})
   if(m<d){best=pos;d=m}
  }
  return {...p,pos:best}
 }).sort((a,b)=>(a.pos?dist(c,a):Infinity)-(b.pos?dist(c,b):Infinity))
 if(result[0].pos)map.setView(result[0].pos,17,{animate:false})
 const grouped=result.some(p=>p.type==='路邊格')?' · 路邊格依路段分組':''
 draw();resultsOnMap=true;renderList(result,'符合 '+result.length+' 筆'+grouped+searchNote);show(true)
}
$('form').onsubmit=e=>{e.preventDefault();search()}
query.oninput=()=>{if(!query.value&&nav.active())nav.close()}
function filter(){
 map.closePopup()
 if(kind.value==='路邊格'&&!['臺北市','臺中市','臺南市'].includes(city.value))city.value=''
 if(kind.value===tainanRoadType)city.value='臺南市'
 if(kind.value==='停車彎')city.value='新北市'
 if(kind.value==='騎樓')city.value='基隆市'
 if(query.value){search();return}
 term=''
 if(city.value){
  const roadside=kind.value!=='路外場'
  const zoom=city.value==='臺北市'&&roadside?17:city.value==='臺中市'&&roadside?16:city.value==='臺南市'&&roadside?15:14
  map.setView(centers[city.value],zoom,{animate:false})
 }
 draw();show(kind.value==='停車彎'||city.value==='基隆市'&&(!kind.value||kind.value==='騎樓'))
}
city.onchange=()=>{
 if(kind.value==='停車彎'&&city.value!=='新北市'||kind.value==='路邊格'&&city.value&&!['臺北市','臺中市','臺南市'].includes(city.value))kind.value=''
 if(kind.value===tainanRoadType&&city.value!=='臺南市')kind.value=''
 if(kind.value==='騎樓'&&city.value!=='基隆市')kind.value=''
 filter()
};kind.onchange=filter
let startupNote=''
const gpsNote=$('#gpsNote')
function showGpsNote(text){
 gpsNote.textContent=text
 gpsNote.hidden=!text
}
const gps=riderPosition(map,$('#gps'),overviewZoom,20,(pos,zoom,accuracy,manual)=>{
 startupNote=''
 nav.close()
 city.value=kind.value=query.value=term=''
 map.closePopup()
 map.setView(pos,zoom,{animate:false,reset:true})
 show(false);draw()
 showGpsNote(manual&&accuracy>100?'目前是約略位置，藍圈顯示定位範圍。':'')
},(manual,reason)=>{
 if(manual)showGpsNote(riderPositionMessage(reason))
 else{
  startupNote='未取得定位，先顯示忠孝復興周邊。'
  statusText(startupNote)
 }
},()=>showGpsNote(''))
async function load(file){const r=await fetch(file);if(!r.ok)throw Error(file);return r.json()}
function loadTainan(){
 tainanRequest ||= Promise.all([load('tainan-roadside.json'),load('tainan-road-lines.json').catch(()=>({roads:{}}))]).then(([{segments},{roads:shapes}])=>{
  tainanRoads=segments.map(p=>{
   const shape=shapes[p.id]
   const lines=shape?.name===p.name&&shape.address===p.address?shape.lines:[]
   const lineBounds=lines.length?L.latLngBounds(lines.flat()):null
   const path=lines[0]
   const half=path?(path.length-1)/2:0
   const left=path?.[Math.floor(half)],right=path?.[Math.ceil(half)]
   const pos=left?[(left[0]+right[0])/2,(left[1]+right[1])/2]:null
   return {...p,city:'臺南市',type:tainanRoadType,addr:p.address,lines,lineBounds,
    pos,sourcePos:[p.lat,p.lng],
    motorFee:p.fee.match(/(?:^|[、，；。])\s*(機車[^、，；。]*?\d+\s*元[^、，；。]*)/)?.[1],
    key:norm('臺南市'+p.district+p.name+p.address+'收費機車路段')}
  })
  tainanFailed=false
 }).catch(error=>{tainanRequest=null;tainanFailed=true;throw error})
 return tainanRequest
}
function loadTaipei(){
 taipeiRequest ||= load('street.json').then(({taipei})=>{
  for(const [name,xy] of Object.entries(taipei.groups)){
   const road={city:'臺北市',type:'路邊格',key:norm('臺北市'+name),name,xy}
   roads.push(road)
   const packed=taipei.outline?.[name]
   if(packed)road.ring=Int8Array.from(atob(packed),c=>c.charCodeAt(0))
   let offset=0
   for(let i=0;i<xy.length;i+=2){
    const y=25+xy[i]/1e6,x=121.5+xy[i+1]/1e6,k=Math.floor(y*100)*100000+Math.floor(x*100)
    if(!grid.has(k))grid.set(k,[])
    grid.get(k).push(y,x,road,offset)
    if(road.ring)offset+=1+Math.abs(road.ring[offset])*2
   }
  }
  taipeiLoaded=true
 }).catch(error=>{taipeiFailed=true;taipeiRequest=null;throw error})
 return taipeiRequest
}
async function init(){
 try{
  const data=await load('lots.json')
  for(const [city,rows] of Object.entries(data)){
   if(city==='停車彎')for(const [name,num] of rows)bays.push({city:'新北市',type:city,name,num,key:norm('新北市'+name)})
   else for(const [name,addr,num,y,x,id] of rows){
    const lot={city,name,addr,num,id:city==='臺南市'?'':id||'',pos:[y,x],type:'路外場',key:norm(city+name+addr)}
    if(city==='臺南市'&&tainanLiveCodes.includes(id)){
     lot.tainanCode=id
     tainanLotsByCode.set(id,lot)
    }
    lots.push(lot)
   }
  }
 }catch{warning+='場站載入失敗，請重整。'}
 try{
  const tdx=await load('tdx-lots.json')
  for(const [city,rows] of Object.entries(tdx?.cities||{})){
   for(const p of rows){
    if(!Number.isFinite(p.lat)||!Number.isFinite(p.lng)||!p.name)continue
    lots.push({city,name:p.name,addr:p.addr||'',num:Number(p.spaces)||0,id:p.id||'',fare:p.fare||'',motoHint:!!p.motoHint,heavyHint:!!p.heavyHint,source:'tdx',pos:[p.lat,p.lng],type:'路外場',key:norm(city+p.name+(p.addr||'')+(p.fare||''))})
   }
  }
 }catch{}
 syncLiveLots()
 ready=true
 if(location.hash==='#keelung')showKeelung()
 else if(query.value)search();else if(city.value||kind.value)filter();else draw()
 if(startupNote&&!query.value&&!city.value&&!kind.value)statusText(startupNote)
}
init()
if(!query.value&&!location.hash)gps(false)
if(location.hash==='#near')gps()
function showKeelung(){
 nav.close()
 query.value=''
 city.value='基隆市';kind.value='騎樓'
 filter()
}
window.addEventListener('hashchange',()=>{
 if(location.hash==='#near')gps()
 if(location.hash==='#keelung'&&ready)showKeelung()
})

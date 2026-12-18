// Both maps share this style and the same opt-in local preference.
function creamMap(map){
 const host=map.getContainer(),key='motorBang.base',names={cream:'奶油街道',color:'國土彩色',gray:'國土灰階'}
 let preferred='cream',layer,serial=0,timer,control
 try{const old=localStorage.getItem(key);if(Object.hasOwn(names,old))preferred=old}catch{}
 map.attributionControl.setPrefix(false)
 function loadScript(file){
  return new Promise((resolve,reject)=>{
   const script=document.createElement('script')
   script.src='../assets/'+file;script.onload=resolve;script.onerror=reject;document.head.append(script)
  })
 }
 async function vectorStyle(){
  const r=await fetch('https://tiles.openfreemap.org/styles/positron')
  if(!r.ok)throw Error('Style unavailable')
  const s=await r.json()
  for(const l of s.layers){
   const p=l.paint??={}
   if(l.type==='background')p['background-color']='#f3ede1'
   if(l.type==='fill'){
    const palette={building:'#e3d8c7',water:'#afd4d8',landuse_residential:'#f3ede1',park:'#bdd6ba',landcover_wood:'#bdd6ba'}
    if(palette[l.id])p['fill-color']=palette[l.id]
   }
   if(l.type==='line'&&l.id.startsWith('highway_'))p['line-color']=l.id.includes('casing')?'#d5b997':l.id.includes('motorway')?'#ffd597':'#fffdf8'
   if(l.type==='symbol'&&l.layout?.['text-field']){
    if(!l.id.includes('shield')&&JSON.stringify(l.layout['text-field']).includes('name')){
     l.layout['text-field']=['coalesce',['get','name:zh-Hant'],['get','name'],['get','name:zh'],['get','name:latin']]
    }
    Object.assign(p,{'text-color':'#594333','text-halo-color':'#fffaf1','text-halo-width':1.6})
   }
  }
  s.layers.push({id:'stations',type:'symbol',source:'openmaptiles','source-layer':'poi',minzoom:14,filter:['==',['get','subclass'],'subway'],layout:{'text-field':['concat','捷運 ',['coalesce',['get','name:zh-Hant'],['get','name'],['get','name:zh']]],'text-font':['Noto Sans Regular'],'text-size':14,'text-max-width':12},paint:{'text-color':'#215989','text-halo-color':'#f4faff','text-halo-width':2}})
  return s
 }
 function sync(){
  if(control)control.textContent='底圖 · '+names[host.dataset.base]+(host.dataset.fallback?'（備援）':'')
 }
 function raster(mode){
  return L.tileLayer('https://wmts.nlsc.gov.tw/wmts/'+(mode==='gray'?'EMAP01':'EMAP')+'/default/GoogleMapsCompatible/{z}/{y}/{x}',{maxZoom:22,maxNativeZoom:mode==='gray'?18:19,attribution:'© <a href="https://maps.nlsc.gov.tw/">國土測繪中心</a>'})
 }
 async function switchTo(mode,save=false,fallback=false){
  const request=++serial
  clearTimeout(timer)
  if(save)try{localStorage.setItem(key,mode)}catch{}
  host.dataset.ready='';host.dataset.base=mode;host.dataset.fallback=fallback?'yes':''
  sync()
  const notice=document.getElementById('tiles')
  if(notice)notice.hidden=true
  if(layer){layer.remove();layer=null}
  if(mode!=='cream'){
   const msg=document.getElementById('tiles')
   let ok=false
   layer=raster(mode).on('tileerror',()=>{if(msg&&!ok)msg.hidden=false}).on('tileload',()=>{ok=true;if(msg)msg.hidden=true}).addTo(map)
   return
  }
  function fail(){if(request===serial)switchTo('color',false,true)}
  timer=setTimeout(fail,12000)
  try{
   if(!window.WebGL2RenderingContext)throw Error('Requires WebGL2')
   const test=document.createElement('canvas').getContext('webgl2')
   if(!test)throw Error('WebGL disabled')
   test.getExtension('WEBGL_lose_context')?.loseContext()
   const [style]=await Promise.all([vectorStyle(),(async()=>{
    if(!window.maplibregl)await loadScript('maplibre-5.12.js')
    if(!L.maplibreGL)await loadScript('bridge-0.1.4.js')
   })()])
   if(request!==serial)return
   const credit='<a href="https://openfreemap.org/">OpenFreeMap</a> · © <a href="https://openmaptiles.org/">OpenMapTiles</a> · © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
   const gl=L.maplibreGL({style,interactive:false,localIdeographFontFamily:'Microsoft JhengHei, PingFang TC, sans-serif',maxZoom:22,attributionControl:{customAttribution:credit}})
   try{gl.addTo(map)}catch(err){
    gl.getContainer()?.remove()
    if(map.hasLayer(gl))try{map.removeLayer(gl)}catch{}
    throw err
   }
   layer=gl
   const view=gl.getMaplibreMap()
   let errors=0
   view.on('error',e=>{if(!e.tile&&!e.sourceId&&view.loaded())return;if(++errors>=3||e.sourceId&&!e.tile)fail()})
   view.on('webglcontextlost',fail)
   view.on('load',()=>{if(request===serial){clearTimeout(timer);host.dataset.ready='cream'}})
  }catch{fail()}
 }
 switchTo(preferred)
 return button=>{
  control=button
  button.onclick=()=>{
   const mode=host.dataset.base
   switchTo(mode==='cream'?'color':mode==='color'?'gray':'cream',true)
  }
  sync()
 }
}

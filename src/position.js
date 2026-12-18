// Open on the rider's neighbourhood. Explicit requests use a fresh, closer fix.
// Never override a destination selected while the browser was locating the rider.
function riderPosition(map,button,overview,detail,onFix,onFailure){
 let ticket=0,pending=false,dot
 const pane=map.createPane('rider')
 pane.style.zIndex=625
 pane.style.pointerEvents='none'
 const normal=button.textContent
 const around=document.createElement('button')
 around.type='button';around.id='around';around.textContent='看周邊';around.hidden=true
 around.setAttribute('aria-label','縮小地圖查看定位點周邊')
 map.getContainer().append(around)
 L.DomEvent.disableClickPropagation(around)
 function cancel(){
  ticket++
  pending=false
  button.removeAttribute('aria-busy')
  button.textContent=normal
 }
 function interrupt(){if(pending)cancel()}
 for(const event of ['pointerdown','wheel','keydown','input','change','submit'])document.addEventListener(event,interrupt,true)
 window.addEventListener('hashchange',interrupt)
 map.on('dragstart zoomstart',interrupt)
 map.on('movestart',()=>{around.hidden=true})
 around.onclick=()=>{around.hidden=true;map.setView(dot.getLatLng(),overview,{animate:false})}
 function locate(manual=true){
  const id=++ticket
  pending=true
  button.textContent='定位中…'
  button.setAttribute('aria-busy','true')
  const fail=()=>{
   if(ticket!==id)return
   cancel()
   onFailure(manual)
  }
  if(!navigator.geolocation)return fail()
  try{
   navigator.geolocation.getCurrentPosition(({coords})=>{
    if(ticket!==id)return
    const {latitude,longitude,accuracy}=coords
    if(!Number.isFinite(latitude)||!Number.isFinite(longitude))return fail()
    cancel()
    const pos=[latitude,longitude]
    const zoom=manual?Math.max(map.getZoom(),detail):overview
    onFix(pos,zoom,accuracy,manual)
    dot?.remove()
    dot=L.circleMarker(pos,{pane:'rider',radius:8,weight:3,color:'white',fillColor:'#1263dc',fillOpacity:1,interactive:false}).addTo(map)
    around.hidden=!manual
   },fail,{enableHighAccuracy:true,maximumAge:manual?0:30000,timeout:manual?12000:9000})
  }catch{fail()}
 }
 button.onclick=()=>locate()
 return locate
}

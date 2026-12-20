function riderPositionMessage(reason){
 if(reason==='denied')return '請允許網站使用位置，並確認手機的定位服務已開啟。若從 LINE 開啟，可用選單改在 Safari 或 Chrome 開啟。'
 if(reason==='unsupported')return '目前的瀏覽器無法取得位置，請用 Safari 或 Chrome 開啟地圖。'
 if(reason==='timeout')return '定位逾時。可到訊號較好的地方再試，或直接搜尋路名。'
 return '手機暫時無法提供位置。請確認定位服務已開啟，或直接搜尋路名。'
}

// Prefer a quick network or cached fix and retry with GPS when that fails.
// Never override a destination selected while the browser was locating the rider.
function riderPosition(map,button,overview,detail,onFix,onFailure,onStart){
 let ticket=0,pending=false,dot,range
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
  onStart?.(manual)
  button.textContent='定位中…'
  button.setAttribute('aria-busy','true')
  const fail=reason=>{
   if(ticket!==id)return
   cancel()
   onFailure(manual,reason)
  }
  if(window.isSecureContext===false||!navigator.geolocation)return fail('unsupported')
  function request(precise){
   const retry=reason=>{
    if(ticket!==id)return
    if(manual&&!precise&&reason!=='denied')request(true)
    else fail(reason)
   }
   try{
    navigator.geolocation.getCurrentPosition(({coords})=>{
     if(ticket!==id)return
     const {latitude,longitude,accuracy}=coords
     if(!Number.isFinite(latitude)||!Number.isFinite(longitude))return retry('unavailable')
     cancel()
     const pos=[latitude,longitude]
     const coarseZoom=accuracy>500?14:accuracy>100?16:Infinity
     const zoom=Math.min(manual?Math.max(map.getZoom(),detail):overview,coarseZoom)
     onFix(pos,zoom,accuracy,manual)
     dot?.remove();range?.remove()
     if(Number.isFinite(accuracy)&&accuracy>0)range=L.circle(pos,{
      radius:accuracy,pane:'rider',weight:1,color:'#1263dc',fillOpacity:.1,interactive:false
     }).addTo(map)
     dot=L.circleMarker(pos,{pane:'rider',radius:8,weight:3,color:'white',fillColor:'#1263dc',fillOpacity:1,interactive:false}).addTo(map)
     around.hidden=!manual||zoom<=overview
    },error=>retry(error?.code===1?'denied':error?.code===3?'timeout':'unavailable'),{
     enableHighAccuracy:precise,maximumAge:precise?0:manual?30000:60000,timeout:precise?15000:6500
    })
   }catch{retry('unavailable')}
  }
  request(false)
 }
 button.onclick=()=>locate()
 return locate
}

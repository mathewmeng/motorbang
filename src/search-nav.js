// Keep one history entry per search session, including repeated queries.
// The previous viewport and filters live in memory, never in the shared URL.
function searchNavigation(map,input,back,capture,restore){
 let before=null, leaving=false
 function begin(){
  if(before||leaving)return
  before={center:map.getCenter(),zoom:map.getZoom(),filters:capture()}
  back.hidden=false
  try{history.pushState({mbSearch:true},'',location.href)}catch{}
 }
 function reset(){
  if(!before)return
  const previous=before
  before=null
  back.hidden=true
  input.value=''
  input.blur()
  map.stop()
  map.closePopup()
  restore(previous.filters)
  map.setView(previous.center,previous.zoom,{animate:false})
 }
 function close(){
  if(!before)return
  reset()
  if(history.state?.mbSearch){
   leaving=true
   history.back()
  }
 }
 window.addEventListener('popstate',()=>{
  leaving=false
  if(before)reset()
 })
 document.addEventListener('keydown',e=>{
  if(!e.isComposing&&e.key==='Escape'&&before&&!document.querySelector('dialog[open]')){
   e.preventDefault()
   close()
  }
 })
 back.onclick=close
 return {begin,close,active:()=>!!before}
}

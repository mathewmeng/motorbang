const taichungStreetBounds=L.latLngBounds([24.06,120.54],[24.26,120.82])
function taichungStreet(load, redraw){
 const root='taichung-street/'
 const tiles=new Map()
 let manifest, pendingManifest, pendingRoads, viewport='', failed=false
 const point=(key,y,x)=>{
  const [baseY,baseX]=key.split('-').map(Number)
  return [(baseY*10000+y)/1e6,(baseX*10000+x)/1e6]
 }
 function index(){
  pendingManifest ||= load(root+'index.json').then(data=>manifest=data).catch(error=>{
   pendingManifest=null
   throw error
  })
  return pendingManifest
 }
 function request(key){
  const entry={rows:null}
  tiles.set(key,entry)
  load(root+key+'.json?v='+manifest.version).then(data=>{
   entry.rows=data.map(([name,xy,packed])=>({
    name,xy,ring:Int8Array.from(atob(packed),c=>c.charCodeAt(0)),
    city:'臺中市',type:'路邊格',key:norm('臺中市'+name)
   }))
  }).catch(()=>{
   entry.error=true
  }).finally(redraw)
 }
 function visible(bounds, zoom, enabled){
  const none={details:[], overview:[], message:''}
  if(!enabled||zoom<12||!bounds.intersects(taichungStreetBounds))return none
  const view=[zoom,bounds.toBBoxString()].join('/')
  if(view!==viewport){
   viewport=view;failed=false
   for(const [key,entry] of tiles)if(entry.error)tiles.delete(key)
  }
  if(!manifest){
   if(!pendingManifest&&!failed)index().catch(()=>{failed=true}).finally(redraw)
   return {...none,message:failed?'臺中圖資暫時無法載入。':'正在讀取臺中圖資…'}
  }
  const keys=Object.keys(manifest.tiles).filter(key=>{
   const sw=point(key,0,0),ne=point(key,10000,10000)
   return bounds.getSouth()<=ne[0]&&bounds.getNorth()>=sw[0]&&bounds.getWest()<=ne[1]&&bounds.getEast()>=sw[1]
  })
  // Coarse views use fixed cell totals. Detailed views fetch only intersecting cells.
  if(zoom<15||keys.length>16){
   const overview=keys.map(key=>{
    const [count,y,x]=manifest.tiles[key]
    const [lat,lng]=point(key,y,x)
    return {pos:[lat,lng],count}
   }).filter(p=>bounds.contains(p.pos))
   return {...none,overview}
  }
  const details=[]
  let loading=false,error=false
  for(const key of keys){
   if(!tiles.has(key))request(key)
   const entry=tiles.get(key)
   tiles.delete(key);tiles.set(key,entry)
   if(entry.rows)details.push([key,entry.rows])
   else if(entry.error)error=true
   else loading=true
  }
  for(const [key,entry] of tiles){
   if(tiles.size<=48)break
   if((entry.rows||entry.error)&&!keys.includes(key))tiles.delete(key)
  }
  return {...none,details,message:error?'部分臺中圖資載入失敗，移動地圖可重試。':loading?'正在載入附近臺中格位…':''}
 }
 function visit(details,bounds,term,fn){
  for(const [key,roads] of details)for(const road of roads){
   if(term&&!road.key.includes(term))continue
   let offset=0
   for(let i=0;i<road.xy.length;i+=2){
    const [y,x]=point(key,road.xy[i],road.xy[i+1])
    if(y>=bounds.getSouth()&&y<=bounds.getNorth()&&x>=bounds.getWest()&&x<=bounds.getEast())fn(y,x,road,offset)
    offset+=1+Math.abs(road.ring[offset])*2
   }
  }
 }
 function search(){
  pendingRoads ||= index().then(data=>load(root+'roads.json?v='+data.version)).then(rows=>
   rows.map(([name,y,x])=>({name,pos:[y/1e6,x/1e6],city:'臺中市',type:'路邊格',key:norm('臺中市'+name)}))
  ).catch(error=>{pendingRoads=null;throw error})
  return pendingRoads
 }
 return {visible,visit,search}
}

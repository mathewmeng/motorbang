// Use the same Leaflet projection for the street paint, markers and hit tests.
const streetBandZoom=16
const streetOverviewZoom=streetBandZoom-1
const streetDetailZoom=17
function streetOverview(map,layer,load,redraw){
 const cache=new Map()
 const renderer=L.canvas({tolerance:7})
 function lines(bounds,regions){
  const visible=[]
  for(const city of regions){
   if(!cache.has(city)){
    const entry={lines:[]}
    cache.set(city,entry)
    load(city+'-street-segments.json').then(({origin,lines})=>{
     entry.lines=lines.map(line=>{
      const points=[]
      let [y,x]=origin
      for(let i=0;i<line.length;i+=2)points.push([(y+=line[i])/1e6,(x+=line[i+1])/1e6])
      return {points,bounds:L.latLngBounds(points)}
     })
     redraw()
    }).catch(()=>cache.delete(city))
   }
   for(const line of cache.get(city).lines)if(bounds.intersects(line.bounds))visible.push(line.points)
  }
  if(!visible.length)return false
  const sketch=L.polyline(visible,{
   renderer,color:'#a33b3a',weight:2.5,opacity:.9,smoothFactor:0,bubblingMouseEvents:false
  }).addTo(layer)
  sketch.on('click',({latlng,layerPoint})=>{
   const nearest=sketch.closestLayerPoint(layerPoint)
   map.setView(nearest?map.layerPointToLatLng(nearest):latlng,19,{animate:false})
  })
  return true
 }
 return lines
}
function parkingArt(map,layer,slots,visible,openPoint,zoom){
 const size=map.getSize(),corner=map.containerPointToLayerPoint([0,0]).add(map.getPixelOrigin())
 const project=pos=>map.project(pos,zoom).subtract(corner)
 const occupied=[]
 function reserve(x,y,w,h){
  if(x<w/2+2||y<h/2+3||x>size.x-w/2-2||y>size.y-h/2-18||x-w/2<55&&y-h/2<90)return false
  if(occupied.some(b=>Math.abs(x-b.x)<(w+b.w)/2+5&&Math.abs(y-b.y)<(h+b.h)/2+4))return false
  occupied.push({x,y,w,h});return true
 }
 function badge(pos,cls,html,title,click,w=34,h=30){
  const icon=L.divIcon({className:'parking-badge '+cls,html,iconSize:[w,h]})
  L.marker(pos,{icon,title,keyboard:true,riseOnHover:true}).on('click',click).addTo(layer)
 }
 const lotCells=new Map()
 const lotCellW=zoom<=13?94:zoom===14?82:68,lotCellH=zoom<=13?76:zoom===14?68:60
 for(const lot of visible){
  const {x,y}=project(lot.pos),k=zoom>=15?lot:Math.floor(x/lotCellW)+':'+Math.floor(y/lotCellH)
  if(!lotCells.has(k))lotCells.set(k,[])
  lotCells.get(k).push(lot)
 }
 const sortedGroups=[...lotCells.values()].sort((a,b)=>b.length-a.length)
 for(const group of sortedGroups){
  const p=group[0],{x,y}=project(p.pos),many=group.length>1
  const st=!many&&p.liveStatus
  const cls='garage'+(st?' live-'+st.code:'')
  const html=many?'P '+group.length:st?(st.code==='full'?'滿':'P '+st.short):'P'
  const tip=many?group.length+' 處路外場':p.name+' · '+(st?st.label+'（總 '+(p.liveTotal??p.num)+' 格）':p.num+' 格')
  const w=many?52:st?(st.short.length>=3?54:46):30
  if(zoom<=14){
   if(!reserve(x,y,Math.max(38,w),34))continue
  }else{
   reserve(x,y,Math.max(36,w),35)
  }
  badge(p.pos,cls,html,tip,()=>many?map.fitBounds(group.map(g=>g.pos),{maxZoom:17}):openPoint(p),w,30)
 }
 if(!slots.length)return
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
 svg.setAttribute('viewBox','0 0 '+size.x+' '+size.y)
 svg.setAttribute('preserveAspectRatio','none')
 svg.classList.add('stall-art')
 const node=(type,props)=>{
  const el=document.createElementNS(svg.namespaceURI,type)
  for(const [key,value] of Object.entries(props))el.setAttribute(key,value)
  svg.append(el);return el
 }
 if(zoom<streetDetailZoom){
  // Merge sub-pixel stalls into one light layer at the neighborhood scale.
  const strokes=new Set()
  for(const {lat,lng} of slots){
   const {x,y}=project([lat,lng])
   strokes.add('M'+Math.round(x)+' '+Math.round(y)+'h.1')
  }
  node('path',{class:'street-preview',d:[...strokes].join(''),fill:'none',stroke:'#ad3f2a',
   'stroke-width':2.25,'stroke-linecap':'round','stroke-opacity':.85})
  L.svgOverlay(svg,map.getBounds(),{interactive:false}).addTo(layer)
  return
 }
 const step=256*2**zoom/40075016.686/Math.cos(map.getCenter().lat*Math.PI/180)
 const geo=[],unknown=[]
 for(const b of slots){
  const p=project([b.lat,b.lng])
  b.x=p.x;b.y=p.y
  const data=b.road.ring,j=b.index,n=Math.abs(data?.[j]),scale=step*(data?.[j]<0 ? .1 : .02)
  if(!n){unknown.push(b);continue}
  let d=''
  for(let i=0;i<n;i++){
   const x=p.x+data[j+1+2*i]*scale,y=p.y-data[j+2+2*i]*scale
   d+=(i?'L':'M')+x.toFixed(2)+' '+y.toFixed(2)
  }
  geo.push(d+'Z')
 }
 const ink='#ba321e',paper='#fffaf0',d=geo.join('')
 const path=(stroke,width,fill='none')=>node('path',{d,fill,stroke,'stroke-width':width,'stroke-linejoin':'round'})
 if(geo.length){
  if(zoom<19){
   path(paper,zoom===18?6:5)
   path(ink,zoom===18?3:2.4,ink)
  }else{
   path('#fffaf1',zoom===19?1.9:3)
   path('#9e2b16',zoom===19?.5:1.35,'#d64a29')
   path(paper,zoom===19?.58:zoom===20?.95:1.5)
   if(zoom>=21)for(const b of slots)if(b.road.ring?.[b.index]){
    const el=node('text',{x:b.x,y:b.y,'text-anchor':'middle','dominant-baseline':'central',fill:paper,'font-family':'Arial','font-size':zoom===21?7:12,'font-weight':700})
    el.textContent='P'
   }
  }
 }
 for(const b of unknown)node('path',{d:'M'+b.x+' '+(b.y-6)+'l6 6 -6 6 -6 -6Z',stroke:paper,fill:ink,'stroke-width':1.5})
 // Label only nearby, contiguous stalls on the same road, without covering the paint.
 if(zoom<=19){
  const span=step*1.55,cells=new Map()
  for(const b of slots){
   b.u=Math.floor(b.x/span);b.v=Math.floor(b.y/span)
   const k=b.u+':'+b.v
   if(!cells.has(k))cells.set(k,[])
   cells.get(k).push(b)
  }
  const groups=[]
  for(const seed of slots){
   if(seed.used)continue
   seed.used=true
   const group=[seed]
   for(const a of group)for(let u=a.u-1;u<=a.u+1;u++)for(let v=a.v-1;v<=a.v+1;v++){
    for(const b of cells.get(u+':'+v)||[]){
     if(b.used||b.road!==a.road||Math.hypot(a.x-b.x,a.y-b.y)>span)continue
     group.push(b);b.used=true
    }
   }
   if(group.length>=3)groups.push(group)
  }
  for(const group of groups.sort((a,b)=>b.length-a.length)){
   const avg=group.reduce((s,p)=>[s[0]+p.x/group.length,s[1]+p.y/group.length],[0,0])
   const dist=p=>Math.hypot(p.x-avg[0],p.y-avg[1])
   const b=group.reduce((a,v)=>dist(a)<dist(v)?a:v)
   const horizontal=Math.abs(group[0].x-b.x)>Math.abs(group[0].y-b.y)
   const offsets=horizontal?[[0,-26],[0,26]]:[[35,0],[-35,0]]
   for(const [dx,dy] of offsets){
    const x=b.x+dx,y=b.y+dy
    if(slots.some(p=>Math.abs(p.x-x)<23&&Math.abs(p.y-y)<15)||!reserve(x,y,42,25))continue
    node('path',{d:'M'+b.x+' '+b.y+'L'+x+' '+y,stroke:ink,'stroke-width':1.5,fill:'none'})
    badge(map.containerPointToLatLng([x,y]),'row-count',group.length+'<small>格</small>',b.road.name+' · 畫面內相鄰 '+group.length+' 格，點按放大',
     ()=>map.setView([b.lat,b.lng],Math.max(20,zoom+1),{animate:false}),42,24)
    break
   }
  }
 }
 L.svgOverlay(svg,map.getBounds(),{interactive:false}).addTo(layer)
}

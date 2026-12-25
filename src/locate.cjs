// Coordinates stay in the browser. Decode the shared TopoJSON arcs once.
function makeLocator([transform,arcs,towns],buffer=60){
 const paths=arcs.map(a=>{
  let x=0,y=0
  return a.map(([dx,dy])=>[(x+=dx)*transform.scale[0]+transform.translate[0],(y+=dy)*transform.scale[1]+transform.translate[1]])
 })
 const shapes=towns.flatMap(([city,district,polygons])=>polygons.map(poly=>{
  let left=180,right=-180,bottom=90,top=-90
  const rings=poly.map(ids=>ids.flatMap(id=>id<0?paths[~id].slice().reverse():paths[id]))
  for(const [x,y] of rings[0]){
   left=Math.min(left,x);right=Math.max(right,x);bottom=Math.min(bottom,y);top=Math.max(top,y)
  }
  return {city:city.replace('台','臺'),district,rings,left,right,bottom,top}
 }))
 return (lat,lng,accuracy=0)=>{
  if(![lat,lng,accuracy].every(Number.isFinite)||accuracy>500)return {warning:'定位範圍過大，請移動地圖後按「查這一帶」。'}
  for(const s of shapes){
   if(lng<s.left||lng>s.right||lat<s.bottom||lat>s.top)continue
   let inside=false,nearest=Infinity
   const mx=111320*Math.cos(lat*Math.PI/180)
   for(const ring of s.rings){
    let [a,b]=ring[ring.length-1]
    for(const [x,y] of ring){
     if((y>lat)!==(b>lat)&&lng<(a-x)*(lat-y)/(b-y)+x)inside=!inside
     if(!buffer){a=x;b=y;continue}
     const u=(x-lng)*mx,v=(y-lat)*110574,dx=(a-x)*mx,dy=(b-y)*110574
     const t=Math.min(1,Math.max(0,-(u*dx+v*dy)/(dx*dx+dy*dy||1)))
     nearest=Math.min(nearest,(u+t*dx)**2+(v+t*dy)**2)
     a=x;b=y
    }
   }
   if(!inside)continue
   if(nearest<(accuracy+buffer)**2)return {warning:'接近行政界線或海岸，請核對所在區與現場標示。'}
   const {city,district}=s
   const note={
    臺北市:'公有路邊收費機車格可斜停兩格，免費格未納入。',
    新北市:(['板橋區','新店區'].includes(district)?'收費和免費路邊機車格均開放。':'開放路邊收費機車格，免費格請另查公告。')+'收費格每 4 小時 30 元。',
    桃園市:'路邊收費、免費機車格均試辦開放，必要時最多斜停兩格。',
    臺中市:'公有路邊機車格限一格，放不下改停機慢車停放區。',
    臺南市:'路邊機車格與機慢車停放區已開放（不含人行道與騎樓），車長至多斜停兩格並按格計費。',
    基隆市:'路邊請停汽車格，不適用一般機車格。'
   }[city]
   return {city,district,note:note||'未確認通案開放。除非公告允許，請停一般小型車格或重機格。'}
  }
  return {warning:'未辨識到臺灣行政區，請查看當地公告。'}
 }
}
if(typeof module==='object'&&module.exports)module.exports=makeLocator

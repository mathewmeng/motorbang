// EntranceCoord describes the facility. It does not specify red/yellow plate access.
module.exports=function details(p,r){
 if(String(r.id)!==p.id||String(r.name).trim()!==p.name)throw Error('Station identity changed: '+p.id)
 const gates=[]
 for(const v of r.EntranceCoord?.EntrancecoordInfo||[]){
  const lat=Number(v.Xcod),lng=Number(v.Ycod)
  if(!(lat>24.9&&lat<25.3&&lng>121.4&&lng<121.7))continue
  if(Math.hypot((lat-p.lat)*111320,(lng-p.lng)*101000)>350)continue
  if(gates.some(g=>g.lat===lat&&g.lng===lng))continue
  gates.push({lat,lng,label:String(v.Address||'入口')})
 }
 const rate=String(r.payex??'').trim()
 return {...p,gates,...(/大型重型機車|大型重機|大重機/.test(rate)?{rate}:{})}
}

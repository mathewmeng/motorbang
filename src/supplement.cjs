// Only join a named site by exact registry ID and name. A rate never grants access.
const sources=[
 ['270007','金山區金山立體停車場','一般機車格試辦','https://www.storm.mg/lifestyle/11169394'],
 ['060104','宜家家居股份有限公司新店分公司停車場','待確認','https://www.ikea.com.tw/zh/store/xindian'],
 ['110052','iFG遠雄廣場停車場','待確認','https://www.ifg.com.tw/Transport/transportParking?dian_id=1&id=3'],
 ['060148','裕隆城停車場','待確認','https://www.yuloncity.com.tw/'],
 ['050113','宜家家居股份有限公司新莊分公司戶外停車場','待確認','https://www.ikea.com.tw/zh/store/hsin-chuang/info']
]
module.exports=function supplement(all,rows,coords){
 const result=[]
 for(const [id,name,kind,url] of sources){
  const found=all.filter(r=>r.ID===id)
  if(found.length!==1||found[0].NAME!==name||!found[0].ADDRESS)continue
  const r=found[0],commercial=kind==='待確認'
  if(commercial&&!/重型機車計[時次]/.test(r.PAYEX))continue
  const {lat,lng}=coords(r.TW97X,r.TW97Y)
  if(!(lat>24.65&&lat<25.32&&lng>121.25&&lng<122.02))continue
  const existing=rows.find(p=>p.id==='NT'+id)
  const detail={commercial,kind,url}
  if(existing)Object.assign(existing,detail)
  else result.push({id:'NT'+id,name,addr:r.ADDRESS,lat,lng,nt:true,hours:r.SERVICETIME,tel:r.TEL,...detail})
 }
 return result
}

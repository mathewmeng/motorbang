const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm')
const source=fs.readFileSync('src/search-nav.js','utf8').trim()
const handlers={},on=(name,fn)=>handlers[name]=fn
const history={depth:0,pushState(state){this.state=state;this.depth++},back(){this.depth--;this.state=null;handlers.popstate()}}
const scope={history,location:{href:'https://example.org/map'},window:{addEventListener:on},document:{addEventListener:on,querySelector:()=>null}}
const make=vm.runInNewContext(source+'\nsearchNavigation',scope)
let point=3,zoom=15,city='臺中市'
const map={getCenter:()=>point,getZoom:()=>zoom,stop(){},closePopup(){},setView(p,z){point=p;zoom=z}}
const input={blur(){}},back={hidden:true},nav=make(map,input,back,()=>city,c=>city=c)
for(const close of [()=>back.onclick(),()=>history.back(),()=>handlers.keydown({key:'Escape',preventDefault(){}})]){
 nav.begin()
 point=10;zoom=17;city='臺北市';input.value='修改搜尋'
 nav.begin()
 assert.equal(history.depth,1)
 assert(!back.hidden)
 close()
 assert.deepEqual([history.depth,point,zoom,city,back.hidden,input.value],[0,3,15,'臺中市',true,''])
}
for(const path of ['scooter/index.html','motorbang/motorparkingv3.html']){
 const body=fs.readFileSync(path,'utf8').replaceAll('\r\n','\n')
 assert(body.includes(source.replaceAll('\r\n','\n'))&&body.includes('id="returnMap"'))
}
console.log('Search return OK')

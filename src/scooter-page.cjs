const fs=require('node:fs'),guide=require('./guide.cjs')
const lots=require('../scooter/lots.json'),street=require('../scooter/street.json').taipei
const taichung=require('../scooter/taichung-street/index.json')
require('./street-segments.cjs').writeStreetSegments(street,taichung)
const keelung=require('./keelung-arcades.json')
const tainanLiveCodes=require('./tainan-live-codes.json')
const tdxLots=fs.existsSync('scooter/tdx-lots.json')?require('../scooter/tdx-lots.json'):{totalLots:0,updatedAt:''}
const text=path=>fs.readFileSync(path,'utf8').replaceAll('\r\n','\n')
const counts=Object.entries(lots).map(([key,rows])=>(key==='停車彎'?'新北停車彎':key+'路外場')+rows.length+' 筆').join('、')+(tdxLots.totalLots?'、TDX 12 縣市路外場'+tdxLots.totalLots+' 筆（'+tdxLots.updatedAt+'）':'')
const sources=[
 ['臺北路邊格','https://data.taipei/dataset/detail?id=5a911ea5-1694-4301-808e-e1780d971611'],
 ['臺北路外','https://data.taipei/dataset/detail?id=d5c0656b-5250-4179-a491-c94daa56ef2c'],
 ['新北路外','https://data.ntpc.gov.tw/datasets/b1464ef0-9c7c-4a6f-abf7-6bdf32847e68'],
 ['新北停車彎',125781],['基隆騎樓完整路段',keelung.sources[0]],['基隆騎樓增補與更正',keelung.sources[1]],['臺中路邊格',84296],['臺中路外',83931],['臺南收費路段',102770],['臺南路外',102773],['臺南路外即時',102772],['高雄',46944],['宜蘭',85833],['TDX 12 縣市路外場','https://tdx.transportdata.tw/']]
const html=text('src/scooter.html')
 .replace('<!--SEO-->',()=>guide.meta('白牌機車停車地圖｜路邊機車格、新北停車彎、基隆騎樓｜摩托幫','搜尋一般機車停車格、路名與機車停車場。收錄臺北及臺中部分區域的路邊機車格、臺南收費路段、新北停車彎、基隆公告騎樓及六縣市路外場。','https://soulmeng.com/motorbang/scooter/'))
 .replace('<!--COUNTS-->',()=> '臺北路邊格圖檔日期 '+street.date+'。臺中路邊格涵蓋中、東、西、南、北、西屯、南屯及北屯八區的一般機車格。基隆公告騎樓 '+keelung.sections.length+' 處（'+keelung.date+'）。'+counts+'。')
 .replace('<!--LINKS-->',()=>sources.map(([name,url])=>'<a target="_blank" rel="noopener" href="'+(typeof url==='number'?'https://data.gov.tw/dataset/'+url:url)+'">'+name+' ↗</a>').join(' '))
 .replace('/*STYLE*/',()=>guide.brand+text('node_modules/leaflet/dist/leaflet.css')+text('src/cream.css')+text('src/parking-art.css'))
 .replace('/*LIB*/',()=> '/*'+text('node_modules/leaflet/LICENSE')+'*/\n'+text('node_modules/leaflet/dist/leaflet.js').split('//# sourceMappingURL')[0])
 .replace('/*APP*/',()=> 'const keelungArcades='+JSON.stringify(keelung).replaceAll('<','\\u003c')+'\n'+
  'const tainanLiveCodes='+JSON.stringify(tainanLiveCodes)+'\n'+
  ['position','cream','search-nav','live-parking','tainan-live','scooter-heat','parking-art','taichung-map','scooter'].map(name=>text('src/'+name+'.js')).join('\n'))
fs.writeFileSync('scooter/index.html',html)

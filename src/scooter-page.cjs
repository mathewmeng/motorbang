const fs=require('node:fs'),guide=require('./guide.cjs')
const lots=require('../scooter/lots.json'),street=require('../scooter/street.json').taipei
const taichung=require('../scooter/taichung-street/index.json')
const text=path=>fs.readFileSync(path,'utf8').replaceAll('\r\n','\n')
const counts=Object.entries(lots).map(([key,rows])=>(key==='停車彎'?'新北停車彎':key+'路外場')+rows.length+' 筆').join('、')
const sources=[
 ['臺北路邊格','https://data.taipei/dataset/detail?id=5a911ea5-1694-4301-808e-e1780d971611'],
 ['臺北路外','https://data.taipei/dataset/detail?id=d5c0656b-5250-4179-a491-c94daa56ef2c'],
 ['新北路外','https://data.ntpc.gov.tw/datasets/b1464ef0-9c7c-4a6f-abf7-6bdf32847e68'],
 ['新北停車彎',125781],['臺中路邊格',84296],['臺中路外',83931],['臺南',102773],['高雄',46944],['宜蘭',85833]]
const html=text('src/scooter.html')
 .replace('<!--SEO-->',()=>guide.meta('白牌機車停車地圖｜臺北與臺中路邊機車格、新北停車彎｜摩托幫','搜尋附近一般機車停車格、路名與機車停車場。提供臺北和臺中部分區域的路邊機車格、新北停車彎及六縣市路外場，支援定位及導航。','https://soulmeng.com/motorbang/scooter/'))
 .replace('<!--COUNTS-->',()=> '臺北路邊格 '+street.count.toLocaleString('en-US')+' 點（圖檔 '+street.date+'）。臺中路邊格 '+taichung.count.toLocaleString('en-US')+' 筆，涵蓋中、東、西、南、北、西屯、南屯及北屯八區的一般機車格。'+counts+'。')
 .replace('<!--LINKS-->',()=>sources.map(([name,url])=>'<a target="_blank" rel="noopener" href="'+(typeof url==='number'?'https://data.gov.tw/dataset/'+url:url)+'">'+name+' ↗</a>').join(' '))
 .replace('/*STYLE*/',()=>guide.brand+text('node_modules/leaflet/dist/leaflet.css')+text('src/cream.css')+text('src/parking-art.css'))
 .replace('/*LIB*/',()=> '/*'+text('node_modules/leaflet/LICENSE')+'*/\n'+text('node_modules/leaflet/dist/leaflet.js').split('//# sourceMappingURL')[0])
 .replace('/*APP*/',()=>['position','cream','search-nav','live-parking','scooter-heat','parking-art','taichung-map','scooter'].map(name=>text('src/'+name+'.js')).join('\n'))
fs.writeFileSync('scooter/index.html',html)

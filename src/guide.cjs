const fs = require('node:fs')
const base = 'https://soulmeng.com/motorbang/'
const map = base + 'motorbang/motorparkingv3.html'
const image = base + 'motorbang/motorbang.png?v=cat1'
const esc = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
function meta(title, desc, url, type='WebPage'){
 const schema={'@context':'https://schema.org','@type':type,name:title,url,description:desc,inLanguage:'zh-Hant-TW',image}
 return `<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:type" content="website">
<meta property="og:locale" content="zh_TW">
<meta property="og:image" content="${image}">
<meta property="og:image:alt" content="摩托幫 Motor Bang 安全帽貓標誌">
<meta name="twitter:card" content="summary">
<script type="application/ld+json">${JSON.stringify(schema).replaceAll('<','\\u003c')}</script>`
}
const mapMeta=meta('重機停車地圖｜雙北、台中、高雄｜找附近紅黃牌停車場與格位｜摩托幫','搜尋台北、新北、台中及高雄大型重機停車場，依距離、格種或收藏查找，開啟導航並核對各縣市路邊機車格規定。',map)
function page(path,title,desc,body){
 const url=base+path
 const content=`<!doctype html><html lang="zh-Hant-TW"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
${meta(title+'｜摩托幫',desc,url,path?'CollectionPage':'WebPage')}
<link rel="icon" href="${base}motorbang/mb.svg?v=cat1">
<style>
${brand}
*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.75 system-ui,sans-serif}
main,nav{max-width:880px;margin:auto;padding:18px 5%}nav,.brand,.chips{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
nav{justify-content:space-between;border-bottom:1px solid var(--edge)}.brand{font-size:20px;text-decoration:none;color:var(--brand)}
h1{font-size:clamp(28px,5vw,44px);line-height:1.3;letter-spacing:-.03em;margin:20px 0 12px}h2{margin:28px 0 8px;line-height:1.45}
a{color:var(--brick);font-weight:700;text-underline-offset:4px}.go,.chips a{display:inline-block;text-decoration:none;background:var(--brand);color:white;padding:9px 15px;border-radius:12px}
.chips a{background:var(--blush);color:var(--brick);font-size:15px;padding:7px 13px}
section{margin:20px 0;background:white;border:1px solid var(--edge);border-radius:18px;padding:18px}
section h2{margin:0 0 6px;font-size:21px}p{margin:6px 0 14px}article{border-top:1px solid var(--edge);padding:14px 0}article p{margin:4px 0;color:var(--muted)}small{font-size:14px;color:#82512a}footer{padding:28px 0}
.choice{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(270px,100%),1fr));gap:14px;margin:22px 0 26px}.choice a{font-size:15px;color:#fffaf0;text-decoration:none;background:var(--brand);padding:22px;border-radius:20px;box-shadow:0 4px #88230e;transition:transform .15s}.choice a+a{background:var(--ink);box-shadow:0 4px #22110c}.choice a:hover{transform:translateY(-3px)}.choice strong{display:block;font-size:28px;margin:5px 0}.choice small{color:var(--cream);letter-spacing:.08em}@media(max-width:600px){.choice a{padding:16px}.choice strong{font-size:24px;margin:0}nav{padding:8px 5%}h1{font-size:26px;margin-top:5px}}
</style></head><body><nav><a class="brand" href="${base}"><img alt="" width="46" height="44" src="${base}motorbang/mb.svg?v=cat1">摩托幫</a>${path?'<a class=go href="'+map+'">重機地圖</a>':''}</nav>
<main id="top"><h1>${path?title:'機車停車地圖'}</h1><p>${desc}</p>
${path?'':'<div class="choice"><a href="scooter/"><small>一般機車　／　SCOOTER</small><strong>白牌機車 ↗</strong>臺北路邊格・新北停車彎<br>雙北、臺中、臺南、高雄、宜蘭路外場</a><a href="motorbang/motorparkingv3.html"><small>大型重機　／　MOTORCYCLE</small><strong>紅黃牌機車 ↗</strong>專用格・試辦場站<br>收藏、導航與各縣市規則</a></div>'}
${path?'<a href="'+base+'scooter/">白牌機車停車地圖</a>':'<h2 id="heavy">紅黃牌重機專區</h2>'}
<div class="chips"><a href="${map}#rules">各縣市停車規則</a><a href="${base}taipei/">台北重機停車場</a><a href="${base}new-taipei/">新北重機停車場</a><a href="${base}#regional">台中、高雄試辦場</a><a href="${base}#rules">停車常見問題</a></div>
${body}
<footer><a href="#top">回頁首 ↑</a>　<a href="${map}#near">定位找附近重機停車場 →</a></footer></main></body></html>\n`
 if(path)fs.mkdirSync(path,{recursive:true})
 fs.writeFileSync(path+'index.html',content)
}
function generate(d){
 page('','機車停車地圖｜一般機車與大型重機','找附近機車停車格與重機停車場，依車牌選擇地圖。格數為設置量，出發前請核對停車限制。',`
<p><a class="go" href="${map}#near">◎ 找附近重機停車場</a>　<a href="report/">回報停車資訊</a></p>
<section><h2>雙北重機停車場怎麼找？</h2>
<p>臺北市停管處列有 ${d.cityCount} 處設置大型重機格的停車場。新北市交通局名單共 ${d.directory.length} 處，其中 ${d.rows.length-d.cityCount} 處成功比對地址與座標。每週一檢查圖資。臺北有 ${d.rows.filter(p=>p.gates?.length).length} 場附一般入口位置，請先查紅黃牌動線。格數代表場內設置量，並非即時空位。</p>
<a href="${map}">在地圖上依距離或格種找車位 →</a></section>
<h2 id="regional">台中、高雄重機停車場</h2>
<p>2026 年 12 月 17 日依市府試辦公告與政府開放資料比對。箭頭可開啟場址，座標未確認者只列地址。格位及收費以現場最新公告為準。</p>
${['臺中市','高雄市'].map(city=>{
 const list=d.regional.filter(p=>p.city===city),first=list[0]
 return '<section><h2>'+city+' · '+list.length+' 場</h2><p>'+esc(first.policy)+'</p><a href="'+esc(first.url)+'">市府公告</a>　<a href="'+esc(first.registry)+'">座標來源</a>'+list.map(p=>'<article>'+(p.lat?'<a href="'+map+'#lot='+encodeURIComponent(p.id)+'">'+esc(p.name)+' →</a>':esc(p.name)+' · 座標待查')+'<p>'+esc(p.addr)+'</p></article>').join('')+'</section>'
}).join('')}
<h2 id="rules">大型重機可以停機車格嗎？</h2>
<p>先分清楚路邊和場內。紅黃牌可使用一般小型車格，遇到專用格、禁停時段或其他特別規定，依現場標示。一般機車格須確認當地是否開放。</p>
<h2>重機可以停汽車格嗎？</h2><p>一般小型車格可停一輛以上大型重機。停放範圍、專用車位與費率依標線和公告。以下整理至 2026/12/17，未載明截止日的試辦仍須核對是否延續。</p>
<p><a href="${map}#rules">在地圖選擇縣市 →</a></p>
${Object.entries(require('./rules.json')).filter(([,r])=>r[2]).map(([city,[title,note,url]])=>'<section><h2>'+city+' · '+title+'</h2><p>'+note+'</p><a href="'+esc(url)+'">地方資料 ↗</a></section>').join('')}
<p>${Object.entries(require('./rules.json')).filter(([,r])=>!r[2]).map(([city])=>city).join('、')}等地的一般機車格、跨格及公有路外例外尚待確認，請依中央通則與現場標示。</p>
<h2>民營停車場能停汽車格嗎？</h2><p>各場規定不同。即使收費表列出重型機車，也要先確認是否接受紅黃牌、使用哪個入口、停汽車格或機車格，以及怎麼計費。地圖上的深棕色問號代表還需向場方確認。</p>
<a href="https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=K0040013&amp;flno=112">道路交通安全規則第 112 條 ↗</a>`)
 for(const nt of [false,true]){
  const city=nt?'新北市':'台北市'
  const groups=new Map()
  for(const p of d.rows.concat(d.extra).filter(p=>!!p.nt===nt)){
   const area=p.addr.replace(/^(新北市?|臺北市|台北市)/,'').match(/^.{2,3}?區/)?.[0]||'其他'
   if(!groups.has(area))groups.set(area,[])
   groups.get(area).push(p)
  }
  const areas=[...groups.keys()].sort((a,b)=>a.localeCompare(b,'zh-TW'))
  const source=nt?d.directoryUrl:'https://data.taipei/dataset/detail?id=d5c0656b-5250-4179-a491-c94daa56ef2c'
  const intro=nt?'交通局名單另附試辦與民營待查場站。民營場是否接受紅黃牌、可用格種與費率，請先致電確認。':'查詢臺北市各區大型重機格數、地址與導航。可在場站詳情查看已收錄的入口及費率原文。格數是登記總量，並非即時剩餘車位。'
  page(nt?'new-taipei/':'taipei/',city+'重機停車場｜依行政區找紅黃牌車位',intro,
   `<p><a href="${esc(source)}">${city}官方資料 · ${esc(nt?d.directoryDate:d.date)} ↗</a></p>
<div class="chips">${areas.map(a=>`<a href="#${esc(a)}">${esc(a)} · ${groups.get(a).length}</a>`).join('')}</div>\n`+
   areas.map(a=>`<section id="${esc(a)}"><h2>${esc(a)}重機停車場</h2>\n`+groups.get(a).map(p=>{
    const label=p.n?'大型重機格 '+p.n+' 格':p.commercial?'民營場 · 紅黃牌入場與格種待確認':p.kind?p.kind+' · 請確認是否續辦':/^\d+$/.test(p.spaces)?'名單列有 '+p.spaces+' 處停放空間 · 格種待確認':p.spaces
    return `<article><a href="${map}#lot=${encodeURIComponent(p.id)}">${esc(p.name)} →</a><p>${esc(p.addr)}</p><small>${esc(label)}</small></article>`
   }).join('\n')+'<a href="#top">返回選區 ↑</a></section>').join('\n'))
 }
}
const brand=fs.readFileSync('src/brand.css','utf8').replaceAll('\r\n','\n')
module.exports={meta,generate,mapMeta,brand}

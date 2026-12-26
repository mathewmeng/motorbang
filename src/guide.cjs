const fs = require('node:fs')
const base = 'https://soulmeng.com/motorbang/'
const map = base + 'motorbang/motorparkingv3.html'
const image = base + 'motorbang/motorbang.png?v=cat1'
const lineUrl = 'line/'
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
<script type="application/ld+json">${JSON.stringify(schema).replaceAll('<','\\u003c')}</script>
<script defer src='https://static.cloudflareinsights.com/beacon.min.js' data-cf-beacon='{"token": "ea096c21e082446a86738b4922bc11c0"}'></script>`
}
const mapMeta=meta('重機停車地圖｜雙北、台中、高雄｜找附近紅黃牌停車場與格位｜摩托幫','搜尋台北、新北、台中及高雄大型重機停車場，依距離、格種或收藏查找，開啟導航並核對各縣市路邊機車格規定。',map)
function homePage(title,desc){
 const content=`<!doctype html><html lang="zh-Hant-TW"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
${meta(title+'｜摩托幫',desc,base,'WebPage')}
<link rel="icon" href="${base}motorbang/mb.svg?v=cat1">
<style>
${brand}
*{box-sizing:border-box}
body{margin:0;min-height:100dvh;display:flex;flex-direction:column;background-color:var(--paper);background-image:radial-gradient(ellipse 68% 48% at 14% -6%,rgba(255,214,186,.55),transparent 64%),radial-gradient(ellipse 56% 42% at 90% 8%,rgba(255,228,176,.46),transparent 60%),radial-gradient(rgba(112,89,77,.11) 1px,transparent 1px);background-size:100% 100%,100% 100%,24px 24px;color:var(--ink);font:16px/1.6 system-ui,-apple-system,"Noto Sans TC","Microsoft JhengHei",sans-serif;-webkit-font-smoothing:antialiased}
nav,main{width:min(880px,100%);margin-inline:auto;padding-inline:clamp(18px,5vw,32px)}
nav{display:flex;align-items:center;justify-content:space-between;gap:12px;padding-block:18px 16px}
.brand{display:inline-flex;align-items:center;gap:11px;text-decoration:none;color:var(--ink)}
.brand img{display:block;width:44px;height:42px;filter:drop-shadow(0 3px 6px rgba(146,36,16,.14))}
.brand-name{display:flex;flex-direction:column;line-height:1.1}
.brand-name strong{font-size:19px;font-weight:850;letter-spacing:.04em;color:var(--brand)}
.brand-name small{font-size:10.5px;font-weight:750;letter-spacing:.16em;color:var(--muted);margin-top:2px}
.nav-link{display:inline-flex;align-items:center;gap:6px;padding:8px 15px;border-radius:999px;border:1px solid var(--edge);background:rgba(255,255,255,.82);backdrop-filter:blur(6px);color:var(--ink);font-size:13.5px;font-weight:650;text-decoration:none;transition:all .18s ease}
.nav-link:hover{background:white;border-color:#d5bda2;transform:translateY(-1px);box-shadow:0 4px 12px rgba(57,41,34,.06)}
main{flex:1;display:flex;flex-direction:column;justify-content:center;padding-block:clamp(16px,4vh,42px) 36px}
.hero{text-align:center;margin:0 auto clamp(24px,4vh,34px);max-width:540px}
.eyebrow{display:inline-flex;align-items:center;gap:7px;padding:5px 13px;border-radius:999px;background:rgba(255,255,255,.88);border:1px solid var(--edge);color:var(--brick);font-size:12.5px;font-weight:700;letter-spacing:.06em;margin-bottom:14px;box-shadow:0 2px 8px rgba(57,41,34,.04)}
.eyebrow i{width:7px;height:7px;border-radius:50%;background:var(--brand);box-shadow:0 0 0 3px var(--blush)}
h1{font-size:clamp(32px,5.6vw,48px);font-weight:850;line-height:1.15;letter-spacing:-.035em;margin:0 0 12px;color:var(--ink)}
.lead{margin:0;color:var(--muted);font-size:clamp(15px,2.1vw,17px);line-height:1.6}
.choice{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px;margin:0 0 18px}
.card{position:relative;display:flex;flex-direction:column;justify-content:space-between;gap:22px;padding:26px 26px 22px;border-radius:26px;text-decoration:none;overflow:hidden;transition:transform .22s cubic-bezier(.2,.8,.2,1),box-shadow .22s ease,border-color .22s ease}
.card-bg{position:absolute;right:-14px;bottom:-18px;width:136px;height:136px;opacity:.07;pointer-events:none;transition:transform .28s ease,opacity .28s ease}
.card:hover .card-bg{transform:scale(1.06) rotate(-3deg);opacity:.11}
.card-scooter{background:linear-gradient(165deg,#ffffff 0%,#fff8ee 100%);color:var(--ink);border:1.5px solid #ead9c5;box-shadow:0 16px 34px -18px rgba(120,76,42,.26),0 2px 6px rgba(57,41,34,.04)}
.card-scooter::before{content:"";position:absolute;inset:0 0 auto 0;height:5px;background:linear-gradient(90deg,var(--brand),#e4572e)}
.card-scooter:hover{transform:translateY(-4px);border-color:#dfb79b;box-shadow:0 24px 42px -18px rgba(191,38,15,.26),0 4px 12px rgba(57,41,34,.06)}
.card-heavy{background:linear-gradient(155deg,#3d2b23 0%,#221611 100%);color:#fffaf0;border:1.5px solid rgba(255,220,180,.14);box-shadow:0 18px 36px -16px rgba(34,22,17,.58)}
.card-heavy::before{content:"";position:absolute;inset:0 0 auto 0;height:5px;background:linear-gradient(90deg,#e03e2d 0%,#e03e2d 50%,#f5b82e 50%,#f5b82e 100%)}
.card-heavy:hover{transform:translateY(-4px);border-color:rgba(255,184,78,.36);box-shadow:0 26px 46px -16px rgba(34,22,17,.72)}
.card:active{transform:translateY(-1px)}
.card-top{display:flex;align-items:center;justify-content:space-between;gap:10px}
.plate{display:inline-flex;align-items:center;gap:7px;padding:5px 11px;border-radius:8px;font-size:12px;font-weight:800;letter-spacing:.06em}
.plate-white{background:white;color:var(--ink);border:1.5px solid #d5c6b4;box-shadow:0 2px 0 #e6d7c4}
.plate-white::before,.plate-white::after{content:"";width:4px;height:4px;border-radius:50%;background:#bfa992}
.plate-heavy{display:inline-flex;align-items:center;gap:6px;padding:5px 10px;border-radius:8px;background:rgba(255,250,240,.1);border:1px solid rgba(255,250,240,.16);color:#ffefd8;font-size:12px;font-weight:750;letter-spacing:.06em}
.swatch{display:inline-flex;gap:3px}
.swatch i{width:9px;height:12px;border-radius:2.5px;display:block}
.swatch .r{background:#e03e2d}.swatch .y{background:#f5b82e}
.cc{font-size:11.5px;font-weight:700;letter-spacing:.08em;opacity:.62}
.card-body strong{display:block;font-size:clamp(26px,3.6vw,32px);font-weight:850;line-height:1.18;letter-spacing:-.025em;margin:0 0 8px}
.card-body p{margin:0 0 14px;font-size:14.5px;line-height:1.55}
.card-scooter .card-body p{color:var(--muted)}
.card-heavy .card-body p{color:rgba(255,246,232,.78)}
.tags{display:flex;flex-wrap:wrap;gap:6px}
.tags span{padding:4px 10px;border-radius:999px;font-size:12.5px;font-weight:650}
.card-scooter .tags span{background:var(--sand);color:#65483a}
.card-heavy .tags span{background:rgba(255,250,240,.11);color:#f7e8d6}
.card-foot{display:flex;align-items:center;justify-content:space-between;padding-top:14px;border-top:1px solid rgba(112,89,77,.14);font-size:14.5px;font-weight:750}
.card-scooter .card-foot{color:var(--brand)}
.card-heavy .card-foot{border-top-color:rgba(255,250,240,.12);color:#ffd58f}
.go-ico{display:inline-grid;place-items:center;width:32px;height:32px;border-radius:50%;font-size:16px;transition:transform .2s ease,background .2s ease}
.card-scooter .go-ico{background:var(--blush);color:var(--brand)}
.card-scooter:hover .go-ico{background:var(--brand);color:white;transform:translate(2px,-2px)}
.card-heavy .go-ico{background:rgba(255,184,78,.18);color:#ffd58f}
.card-heavy:hover .go-ico{background:var(--amber);color:#2b1a12;transform:translate(2px,-2px)}
.fee-bar{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:15px 18px;margin:0 0 14px;border-radius:20px;background:linear-gradient(95deg,#fff4eb 0%,#fffdf9 55%,#ffffff 100%);border:1.5px solid #ecc6ad;text-decoration:none;color:var(--ink);box-shadow:0 10px 24px -18px rgba(146,36,16,.38);transition:transform .18s ease,border-color .18s ease,box-shadow .18s ease}
.fee-bar:hover{transform:translateY(-2px);border-color:var(--brand);box-shadow:0 14px 28px -16px rgba(146,36,16,.44)}
.fee-main{display:flex;align-items:center;gap:13px;min-width:0}
.fee-ico{flex:none;display:grid;place-items:center;width:40px;height:40px;border-radius:13px;background:linear-gradient(145deg,#c9341a,#922410);color:#fffaf0;box-shadow:0 6px 14px -6px rgba(146,36,16,.65)}
.fee-text strong{display:flex;align-items:center;flex-wrap:wrap;gap:6px;font-size:15px;font-weight:800;line-height:1.3}
.fee-pill{padding:2px 8px;border-radius:999px;background:var(--blush);color:var(--brick);font-size:11.5px;font-weight:750}
.fee-text span{display:block;font-size:13.5px;color:var(--muted);line-height:1.45;margin-top:2px}
.fee-cta{flex:none;display:inline-flex;align-items:center;gap:4px;padding:8px 16px;border-radius:999px;background:var(--brick);color:#fffaf0;font-size:13.5px;font-weight:750;white-space:nowrap;transition:filter .15s ease,transform .15s ease}
.fee-bar:hover .fee-cta{filter:brightness(1.06);transform:translateX(1px)}
.line-bar{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:14px 18px;border-radius:20px;background:linear-gradient(95deg,rgba(6,199,85,.08) 0%,rgba(255,255,255,.92) 42%,rgba(255,255,255,.96) 100%);border:1px solid rgba(6,199,85,.24);text-decoration:none;color:var(--ink);box-shadow:0 8px 22px -16px rgba(6,199,85,.4);transition:transform .18s ease,border-color .18s ease,box-shadow .18s ease}
.line-bar:hover{transform:translateY(-2px);border-color:#06c755;box-shadow:0 12px 26px -14px rgba(6,199,85,.45)}
.line-main{display:flex;align-items:center;gap:13px;min-width:0}
.line-ico{flex:none;display:grid;place-items:center;width:40px;height:40px;border-radius:13px;background:linear-gradient(145deg,#09d45d,#05b34c);color:white;box-shadow:0 6px 14px -6px rgba(6,199,85,.7)}
.line-text strong{display:flex;align-items:center;flex-wrap:wrap;gap:6px;font-size:15px;font-weight:800;line-height:1.3}
.line-pill{padding:2px 8px;border-radius:999px;background:#e6f9ed;color:#058a3b;font-size:11.5px;font-weight:750}
.line-text span{display:block;font-size:13.5px;color:var(--muted);line-height:1.45;margin-top:2px}
.line-cta{flex:none;display:inline-flex;align-items:center;gap:4px;padding:8px 16px;border-radius:999px;background:#06c755;color:white;font-size:13.5px;font-weight:750;white-space:nowrap;transition:filter .15s ease,transform .15s ease}
.line-bar:hover .line-cta{filter:brightness(1.04);transform:translateX(1px)}
footer{margin-top:26px;padding-top:18px;border-top:1px solid rgba(232,217,198,.85);display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center}
.links{display:flex;flex-wrap:wrap;justify-content:center;gap:6px 18px;font-size:13.5px}
.links a{color:var(--muted);font-weight:600;text-decoration:none;transition:color .15s}
.links a:hover{color:var(--brick);text-decoration:underline;text-underline-offset:4px}
.note{margin:0;font-size:12.5px;color:#937b6d}
@media(max-width:680px){
 nav{padding-block:14px 10px}
 .hero{text-align:left;margin-bottom:20px}
 main{justify-content:flex-start;padding-block:12px 26px}
 .choice{grid-template-columns:1fr;gap:14px}
 .card{padding:22px 20px 18px;gap:16px;border-radius:22px}
 .fee-bar,.line-bar{padding:13px 14px;gap:10px;border-radius:18px}
 .fee-cta,.line-cta{padding:7px 13px;font-size:13px}
 footer{align-items:flex-start;text-align:left}
 .links{justify-content:flex-start}
}
</style></head><body>
<nav><a class="brand" href="${base}"><img alt="" width="44" height="42" src="${base}motorbang/mb.svg?v=cat1"><span class="brand-name"><strong>摩托幫</strong><small>MOTOR BANG</small></span></a><a class="nav-link" href="report/">回報停車資訊</a></nav>
<main id="top">
<header class="hero"><span class="eyebrow"><i></i>全臺機車停車地圖</span><h1>機車停車地圖</h1><p class="lead">依車牌選擇地圖，快速找附近停車格與停車場。</p></header>
<div class="choice">
<a class="card card-scooter" href="scooter/">
<svg class="card-bg" viewBox="0 0 120 120" fill="none" aria-hidden="true"><rect x="14" y="14" width="92" height="92" rx="22" stroke="currentColor" stroke-width="8"/><path d="M44 84V36h20c11 0 18 6.5 18 16s-7 16-18 16H44" stroke="currentColor" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/></svg>
<div class="card-top"><span class="plate plate-white">白牌機車</span><span class="cc">SCOOTER</span></div>
  <div class="card-body"><strong>一般機車地圖</strong><p>查路邊一般機車格、停車彎與全台 18 縣市路外停車場。</p><div class="tags"><span>臺北路邊格</span><span>臺中八區路邊格</span><span>新北停車彎</span><span>18 縣市路外場</span></div></div>
<div class="card-foot"><span>開啟白牌地圖</span><span class="go-ico" aria-hidden="true">↗</span></div>
</a>
<a class="card card-heavy" href="motorbang/motorparkingv3.html">
<svg class="card-bg" viewBox="0 0 120 120" fill="none" aria-hidden="true"><path d="M60 14c-20 0-36 16-36 36 0 26 36 56 36 56s36-30 36-56c0-20-16-36-36-36z" stroke="currentColor" stroke-width="8"/><circle cx="60" cy="50" r="13" stroke="currentColor" stroke-width="8"/></svg>
<div class="card-top"><span class="plate-heavy"><span class="swatch"><i class="r"></i><i class="y"></i></span>紅黃牌重機</span><span class="cc">MOTORCYCLE</span></div>
<div class="card-body"><strong>大型重機地圖</strong><p>找重機專用格、試辦場站，快速導航與查詢各縣市規定。</p><div class="tags"><span>雙北・台中・高雄</span><span>收藏導航</span><span>22 縣市規則</span></div></div>
<div class="card-foot"><span>開啟紅黃牌地圖</span><span class="go-ico" aria-hidden="true">↗</span></div>
</a>
</div>
<a class="fee-bar" href="parkingfee/"><span class="fee-main"><span class="fee-ico" aria-hidden="true"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3h14a1 1 0 0 1 1 1v17l-2.5-1.8L15 21l-3-1.8L9 21l-2.5-1.8L4 21V4a1 1 0 0 1 1-1z"/><path d="M8 8h8M8 12h8M8 16h5"/></svg></span><span class="fee-text"><strong>查路邊停車費<em class="fee-pill" style="font-style:normal">NEW</em></strong><span>支援全台多數縣市，常用車牌存在手機瀏覽器、免登入免金流</span></span></span><span class="fee-cta">立即查詢 ↗</span></a>
<a class="line-bar" href="${lineUrl}" target="_blank" rel="noopener noreferrer"><span class="line-main"><span class="line-ico" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M12 3C6.48 3 2 6.58 2 11c0 2.55 1.5 4.82 3.84 6.29-.14.52-.9 3.35-.93 3.57 0 0-.02.17.09.24.11.07.24.02.24.02.32-.04 3.71-2.43 4.3-2.85.79.11 1.61.18 2.46.18 5.52 0 10-3.58 10-8s-4.48-8-10-8z"/></svg></span><span class="line-text"><strong>加 LINE 釘選，找車位 1 秒開啟<em class="line-pill" style="font-style:normal">免下載 App</em></strong><span>免記網址，加入並釘選聊天室就能隨時快速取用停車地圖</span></span></span><span class="line-cta">免費加入 ↗</span></a>
<footer>
<div class="links"><a href="parkingfee/">查路邊停車費</a><a href="taipei/">台北重機清單</a><a href="new-taipei/">新北重機清單</a><a href="guide/">各縣市規則與試辦場</a><a href="report/">回報停車資訊</a></div>
<p class="note">格數為場內設置量，並非即時空位；出發前請核對現場停車限制。</p>
</footer>
</main></body></html>\n`
 fs.writeFileSync('index.html',content)
}
function page(path,title,desc,body){
 const url=base+path
 const content=`<!doctype html><html lang="zh-Hant-TW"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
${meta(title+'｜摩托幫',desc,url,'CollectionPage')}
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
@media(max-width:600px){nav{padding:8px 5%}h1{font-size:26px;margin-top:5px}}
</style></head><body><nav><a class="brand" href="${base}"><img alt="" width="46" height="44" src="${base}motorbang/mb.svg?v=cat1">摩托幫</a><a class=go href="${map}">重機地圖</a></nav>
<main id="top"><h1>${title}</h1><p>${desc}</p>
<a href="${base}scooter/">白牌機車停車地圖</a>
<div class="chips"><a href="${map}#rules">各縣市停車規則</a><a href="${base}taipei/">台北重機停車場</a><a href="${base}new-taipei/">新北重機停車場</a><a href="${base}guide/#regional">台中、高雄試辦場</a><a href="${base}guide/#rules">停車常見問題</a></div>
${body}
<footer><a href="#top">回頁首 ↑</a>　<a href="${map}#near">定位找附近重機停車場 →</a></footer></main></body></html>\n`
 fs.mkdirSync(path,{recursive:true})
 fs.writeFileSync(path+'index.html',content)
}
function generate(d){
 homePage('機車停車地圖｜一般機車與大型重機','找附近機車停車格與重機停車場，依車牌選擇地圖。格數為設置量，出發前請核對停車限制。')
 page('guide/','重機停車規則與試辦場站','查詢雙北重機停車場整理、台中與高雄試辦場站，以及全臺各縣市大型重機路邊停車規則。',`
<p><a class="go" href="${map}#near">◎ 找附近重機停車場</a>　<a href="${base}report/">回報停車資訊</a></p>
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

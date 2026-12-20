// Time-estimated availability heatmap for the white-plate scooter map.
// Visual modes:
//   - Zoom <= 15: Crisp hexagonal grid aggregation with clean color fills + % labels (no muddy fog!)
//   - Zoom 16-18: Clean street-level soft halos beneath stalls and P badges
//   - Zoom >= 19: Auto-hidden so individual stall outlines stay completely crisp
//
// Hybrid scoring:
//   1. Real KV historical average for (dayType, hour) when samples >= 3
//   2. Live Taipei off-street availability when viewing the current hour
//   3. Transparent weekday/weekend x hour pressure estimate (labeled as estimated)
function scooterHeatmap(map, live, getLots){
 const pane = map.createPane('heatPane')
 pane.style.zIndex = 350
 pane.style.pointerEvents = 'none'
 const canvas = document.createElement('canvas')
 canvas.className = 'heat-canvas'
 pane.append(canvas)
 const ctx = canvas.getContext('2d')

 function nowTW(){
  const d = new Date(Date.now() + 8 * 3600 * 1000)
  const dow = d.getUTCDay()
  return { dayType: (dow === 0 || dow === 6) ? 'weekend' : 'weekday', hour: d.getUTCHours() }
 }

 const WEEKDAY_PRESSURE = [
  0.22,0.18,0.16,0.16,0.18,0.25,0.38,0.55,
  0.70,0.78,0.75,0.72,0.76,0.74,0.70,0.68,
  0.72,0.80,0.88,0.86,0.78,0.64,0.48,0.32
 ]
 const WEEKEND_PRESSURE = [
  0.28,0.22,0.18,0.16,0.16,0.18,0.24,0.32,
  0.42,0.52,0.64,0.74,0.80,0.86,0.90,0.90,
  0.86,0.84,0.88,0.86,0.76,0.62,0.46,0.34
 ]

 const initTime = nowTW()
 const state = {
  enabled: true,
  dayType: initTime.dayType,
  hour: initTime.hour,
  isNow: true,
  mode: 'est', // 'kv' | 'live' | 'est'
 }

 const toggleBtn = document.querySelector('#heatToggle')
 const bar = document.querySelector('#heatBar')
 const dayBtns = bar ? [...bar.querySelectorAll('[data-day]')] : []
 const slider = document.querySelector('#heatHour')
 const hourLabel = document.querySelector('#heatTime')
 const sourceBadge = document.querySelector('#heatSource')
 const nowBtn = document.querySelector('#heatNow')

 function isCurrentSlot(){
  const cur = nowTW()
  return state.dayType === cur.dayType && state.hour === cur.hour
 }

 function scoreLot(p){
  const total = Math.max(1, p.num || 0)
  if(p.id){
   const fc = live.getForecastFor(p.id, state.dayType, state.hour)
   if(fc) return { score: Math.max(0, Math.min(1, fc.avgAvail / total)), kind: 'kv' }
  }
  if(isCurrentSlot() && p.liveAvail !== null && p.liveAvail !== undefined){
   return { score: Math.max(0, Math.min(1, p.liveAvail / total)), kind: 'live' }
  }
  const curve = state.dayType === 'weekend' ? WEEKEND_PRESSURE : WEEKDAY_PRESSURE
  const pressure = curve[state.hour] ?? 0.65
  const capBonus = Math.min(0.14, Math.log10(total + 1) * 0.045)
  const est = Math.max(0.05, Math.min(0.95, 1 - pressure + capBonus))
  return { score: est, kind: 'est' }
 }

 // Clean 3-tier cartographic palette (never muddy!)
 function tierColor(score){
  if(score >= 0.58) return { fill: 'rgba(18, 168, 113, 0.34)', stroke: 'rgba(11, 122, 83, 0.58)', pill: '#0b7a53' }
  if(score >= 0.34) return { fill: 'rgba(245, 174, 38, 0.34)', stroke: 'rgba(194, 118, 10, 0.56)', pill: '#a66008' }
  return { fill: 'rgba(226, 72, 54, 0.36)', stroke: 'rgba(180, 35, 24, 0.60)', pill: '#b42318' }
 }

 function colorRGBA(score, alpha){
  if(score >= 0.58) return `rgba(18,168,113,${alpha})`
  if(score >= 0.34) return `rgba(245,174,38,${alpha})`
  return `rgba(226,72,54,${alpha})`
 }

 function drawHexPath(cx, cy, r){
  ctx.beginPath()
  for(let i = 0; i < 6; i++){
   const a = (Math.PI / 3) * i // flat-top hex
   const x = cx + Math.cos(a) * r
   const y = cy + Math.sin(a) * r
   if(i === 0) ctx.moveTo(x, y)
   else ctx.lineTo(x, y)
  }
  ctx.closePath()
 }

 function syncUI(){
  state.isNow = isCurrentSlot()
  if(toggleBtn){
   toggleBtn.setAttribute('aria-pressed', String(state.enabled))
   toggleBtn.classList.toggle('on', state.enabled)
  }
  if(bar) bar.hidden = !state.enabled
  if(slider) slider.value = String(state.hour)
  for(const btn of dayBtns){
   const active = btn.dataset.day === state.dayType
   btn.classList.toggle('on', active)
   btn.setAttribute('aria-pressed', String(active))
  }
  if(hourLabel){
   const hh = String(state.hour).padStart(2, '0') + ':00'
   hourLabel.textContent = (state.dayType === 'weekend' ? '假日 ' : '平日 ') + hh + (state.isNow ? '（現在）' : '')
  }
  if(nowBtn) nowBtn.hidden = state.isNow
  if(sourceBadge){
   const labelMap = {
    kv: '歷史實測',
    live: '即時＋推估',
    est: '時段推估（累積中）',
   }
   sourceBadge.textContent = labelMap[state.mode] || '時段推估'
   sourceBadge.dataset.mode = state.mode
  }
 }

 let lastStreetPoints = []
 function draw(streetPointsList){
  if(Array.isArray(streetPointsList)) lastStreetPoints = streetPointsList
  else streetPointsList = lastStreetPoints

  const size = map.getSize()
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  const z = map.getZoom()
  const topLeft = map.containerPointToLayerPoint([0, 0])
  L.DomUtil.setPosition(canvas, topLeft)
  if(canvas.width !== Math.round(size.x * dpr) || canvas.height !== Math.round(size.y * dpr)){
   canvas.width = Math.round(size.x * dpr)
   canvas.height = Math.round(size.y * dpr)
   canvas.style.width = size.x + 'px'
   canvas.style.height = size.y + 'px'
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, size.x, size.y)

  if(!state.enabled || z >= 19){
   syncUI()
   return
  }

  const bounds = map.getBounds().pad(0.25)
  const lots = getLots()
  const liveScored = []
  let countKV = 0, countLive = 0
  const curve = state.dayType === 'weekend' ? WEEKEND_PRESSURE : WEEKDAY_PRESSURE
  const fallbackScore = Math.max(0.08, Math.min(0.92, 1 - (curve[state.hour] ?? 0.65)))

  for(const p of lots){
   if(!p.pos) continue
   const { score, kind } = scoreLot(p)
   if(kind === 'kv' || kind === 'live') liveScored.push({ pos: p.pos, score, kind })
   if(!bounds.contains(p.pos)) continue
   if(kind === 'kv') countKV++
   else if(kind === 'live') countLive++
  }

  // --- MODE 1: Zoomed out (z <= 15) -> Crisp Hexagonal Grid (zero muddiness!) ---
  if(z <= 15){
   const hexR = z <= 12 ? 28 : z === 13 ? 34 : z === 14 ? 40 : 46
   const dx = hexR * 1.5
   const dy = hexR * Math.sqrt(3)
   const buckets = new Map()

   function addSample(pos, score, weight){
    const pt = map.latLngToContainerPoint(pos)
    if(pt.x < -hexR || pt.y < -hexR || pt.x > size.x + hexR || pt.y > size.y + hexR) return
    const col = Math.round(pt.x / dx)
    const yOffset = (col & 1) ? dy / 2 : 0
    const row = Math.round((pt.y - yOffset) / dy)
    const cx = col * dx
    const cy = row * dy + yOffset
    const key = col + ':' + row
    let b = buckets.get(key)
    if(!b){ b = { cx, cy, wSum: 0, sSum: 0, count: 0 }; buckets.set(key, b) }
    b.wSum += weight
    b.sSum += score * weight
    b.count++
   }

   for(const p of lots){
    if(!p.pos || !bounds.contains(p.pos)) continue
    const { score, kind } = scoreLot(p)
    const w = (kind === 'kv' ? 2.5 : kind === 'live' ? 2.2 : 1.0) * Math.max(0.7, Math.min(2.2, Math.sqrt((p.num || 40) / 80)))
    addSample(p.pos, score, w)
   }

   if(Array.isArray(streetPointsList)){
    for(const sp of streetPointsList){
     if(!sp.pos || !bounds.contains(sp.pos)) continue
     addSample(sp.pos, fallbackScore, 0.35)
    }
   }

   // Draw crisp translucent hex tiles with clean light border
   for(const b of buckets.values()){
    const avg = b.sSum / Math.max(0.001, b.wSum)
    const c = tierColor(avg)
    drawHexPath(b.cx, b.cy, hexR - 2)
    ctx.fillStyle = c.fill
    ctx.fill()
    ctx.lineWidth = 1.6
    ctx.strokeStyle = 'rgba(255, 250, 240, 0.92)'
    ctx.stroke()

    // Crisp micro % pill in the bottom edge of each hex (easy to read even behind map labels)
    const pct = Math.round(avg * 100) + '%'
    ctx.font = '700 10.5px system-ui, -apple-system, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const py = b.cy + hexR * 0.44
    const tw = ctx.measureText(pct).width + 8
    ctx.fillStyle = c.pill
    ctx.beginPath()
    ctx.roundRect ? ctx.roundRect(b.cx - tw / 2, py - 7.5, tw, 15, 7.5) : ctx.rect(b.cx - tw / 2, py - 7.5, tw, 15)
    ctx.fill()
    ctx.fillStyle = '#fffaf0'
    ctx.fillText(pct, b.cx, py + 0.5)
   }

   state.mode = countKV >= 5 ? 'kv' : countLive >= 1 ? 'live' : 'est'
   syncUI()
   return
  }

  // --- MODE 2: Street level (z = 16..18) -> Crisp non-muddy circles ---
  const zoomFade = z === 16 ? 0.95 : z === 17 ? 0.85 : 0.55
  const baseRadius = z === 16 ? 54 : z === 17 ? 66 : 56

  function paintHalo(pos, score, r, alpha){
   const pt = map.latLngToContainerPoint(pos)
   const grad = ctx.createRadialGradient(pt.x, pt.y, r * 0.12, pt.x, pt.y, r)
   grad.addColorStop(0, colorRGBA(score, alpha))
   grad.addColorStop(0.62, colorRGBA(score, alpha * 0.5))
   grad.addColorStop(1, colorRGBA(score, 0))
   ctx.fillStyle = grad
   ctx.beginPath()
   ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2)
   ctx.fill()
  }

  for(const p of lots){
   if(!p.pos || !bounds.contains(p.pos)) continue
   const { score, kind } = scoreLot(p)
   const capScale = Math.max(0.8, Math.min(1.3, Math.sqrt((p.num || 40) / 120)))
   paintHalo(p.pos, score, baseRadius * capScale, (kind === 'est' ? 0.22 : 0.30) * zoomFade)
  }

  if(Array.isArray(streetPointsList) && streetPointsList.length){
   const maxDistDeg = 0.015
   for(const sp of streetPointsList){
    if(!sp.pos || !bounds.contains(sp.pos)) continue
    let wSum = 0, sSum = 0, hasReal = false
    for(const lv of liveScored){
     const d = Math.hypot(sp.pos[0] - lv.pos[0], sp.pos[1] - lv.pos[1])
     if(d > maxDistDeg) continue
     const w = 1 / (d + 0.002)
     wSum += w
     sSum += lv.score * w
     hasReal = true
    }
    const score = hasReal ? (sSum / wSum) * 0.65 + fallbackScore * 0.35 : fallbackScore
    if(hasReal && countLive === 0) countLive = 1
    paintHalo(sp.pos, score, baseRadius * 0.72, (hasReal ? 0.18 : 0.15) * zoomFade)
   }
  }

  state.mode = countKV >= 5 ? 'kv' : countLive >= 1 ? 'live' : 'est'
  syncUI()
 }

 if(toggleBtn){
  toggleBtn.onclick = () => {
   state.enabled = !state.enabled
   draw()
  }
 }
 for(const btn of dayBtns){
  btn.onclick = () => {
   state.dayType = btn.dataset.day
   live.loadForecastFor(state.dayType, state.hour)
   draw()
  }
 }
 if(slider){
  slider.oninput = () => {
   state.hour = Number(slider.value)
   live.loadForecastFor(state.dayType, state.hour)
   draw()
  }
 }
 if(nowBtn){
  nowBtn.onclick = () => {
   const cur = nowTW()
   state.dayType = cur.dayType
   state.hour = cur.hour
   draw()
  }
 }

 map.on('moveend zoomend resize', draw)
 live.loadForecastFor(state.dayType, state.hour)
 syncUI()
 return { draw }
}

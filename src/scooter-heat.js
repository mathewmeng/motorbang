// Time-estimated availability heatmap for the white-plate scooter map.
// Hybrid scoring:
//   1. Live Taipei off-street availability when viewing the current hour
//   2. Real KV historical average for (dayType, hour) when samples >= 3
//   3. Calibrated regional profile (scooter/taipei-heat-profile.json) from MRT OD + lots
//   4. Default weekday/weekend x hour pressure curve (last-resort fallback)
function scooterHeatmap(map, live, getLots){
 const pane = map.createPane('heatPane')
 pane.style.zIndex = 350
 pane.style.pointerEvents = 'none'
 const canvas = document.createElement('canvas')
 canvas.className = 'heat-canvas'
 pane.append(canvas)
 const ctx = canvas.getContext('2d')

 // Taiwan current local time (UTC+8, no DST)
 function nowTW(){
  const d = new Date(Date.now() + 8 * 3600 * 1000)
  const dow = d.getUTCDay()
  return { dayType: (dow === 0 || dow === 6) ? 'weekend' : 'weekday', hour: d.getUTCHours() }
 }

 // Hourly pressure factor: higher = tighter / fuller (0..1)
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
  mode: 'est', // 'kv' | 'live' | 'profile' | 'est'
 }
 let heatProfile = null
 function lookupProfile(pos){
  if(!heatProfile?.cells || !heatProfile.step || !pos) return null
  const step = heatProfile.step
  const li = Math.round(pos[0] / step)
  const gi = Math.round(pos[1] / step)
  const dayKey = state.dayType === 'weekend' ? 'e' : 'w'
  let cell = heatProfile.cells[li + ',' + gi]
  if(!cell){
   let bestD = Infinity
   for(let dy = -1; dy <= 1; dy++){
    for(let dx = -1; dx <= 1; dx++){
     if(dy === 0 && dx === 0) continue
     const c = heatProfile.cells[(li + dy) + ',' + (gi + dx)]
     if(!c) continue
     const d = Math.hypot(dy, dx)
     if(d < bestD){ bestD = d; cell = c }
    }
   }
  }
  const arr = cell?.[dayKey]
  const val = Array.isArray(arr) ? arr[state.hour] : null
  return (typeof val === 'number' && val >= 0) ? Math.max(0, Math.min(1, val / 100)) : null
 }
 fetch('taipei-heat-profile.json',{credentials:'omit'})
  .then(r => r.ok ? r.json() : null)
  .then(d => { if(d?.cells){ heatProfile = d; draw() } })
  .catch(() => {})

 const toggleBtn = document.querySelector('#heatToggle')
 const bar = document.querySelector('#heatBar')
 if(bar){
  L.DomEvent.disableClickPropagation(bar)
  L.DomEvent.disableScrollPropagation(bar)
  // Prevent Leaflet from stealing touch/pointer drags on the slider on mobile Safari
  for(const ev of ['touchstart','touchmove','pointerdown','pointermove','mousedown']){
   bar.addEventListener(ev, e => e.stopPropagation(), { passive: true })
  }
 }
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
  // 1. Real-time availability when viewing current hour
  if(isCurrentSlot() && p.liveAvail !== null && p.liveAvail !== undefined){
   return { score: Math.max(0, Math.min(1, p.liveAvail / total)), kind: 'live' }
  }
  // 2. Real KV historical forecast when enough samples exist
  if(p.id){
   const fc = live.getForecastFor(p.id, state.dayType, state.hour)
   if(fc){
    return { score: Math.max(0, Math.min(1, fc.avgAvail / total)), kind: 'kv' }
   }
  }
  // 3. Calibrated regional profile (Taipei MRT OD + off-street lot proxy)
  const prof = lookupProfile(p.pos)
  if(prof !== null){
   const capBonus = Math.min(0.10, Math.log10(total + 1) * 0.032)
   return { score: Math.max(0.05, Math.min(0.95, 1 - prof + capBonus)), kind: 'profile' }
  }
  // 4. Default weekday/weekend x hour pressure curve (fallback)
  const curve = state.dayType === 'weekend' ? WEEKEND_PRESSURE : WEEKDAY_PRESSURE
  const pressure = curve[state.hour] ?? 0.65
  const capBonus = Math.min(0.14, Math.log10(total + 1) * 0.045)
  const est = Math.max(0.05, Math.min(0.95, 1 - pressure + capBonus))
  return { score: est, kind: 'est' }
 }

 // Color ramp: red (0, 易滿) -> amber (0.5, 普通) -> green (1, 易有位)
 function colorRGBA(score, alpha){
  let r, g, b
  if(score < 0.5){
   const t = score * 2
   r = Math.round(214 + (234 - 214) * t)
   g = Math.round(52 + (179 - 52) * t)
   b = Math.round(40 + (34 - 40) * t)
  }else{
   const t = (score - 0.5) * 2
   r = Math.round(234 + (16 - 234) * t)
   g = Math.round(179 + (163 - 179) * t)
   b = Math.round(34 + (107 - 34) * t)
  }
  return `rgba(${r},${g},${b},${alpha})`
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
    profile: '分區推估（捷運校正）',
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

  if(!state.enabled){
   syncUI()
   return
  }

  const bounds = map.getBounds().pad(z >= 18 ? 0.8 : 0.25)
  const lots = getLots()
  const liveScored = []
  let countKV = 0, countLive = 0, countProfile = 0

  // Lighter when zoomed out so overlapping halos never look muddy; keep clearly visible through street-level zoom (z >= 19)
  const zoomFade = z <= 12 ? 0.38 : z === 13 ? 0.46 : z === 14 ? 0.60 : z === 15 ? 0.78 : z === 16 ? 1.05 : z === 17 ? 1.15 : z === 18 ? 0.88 : z === 19 ? 0.78 : 0.70
  const baseRadius = z <= 12 ? 28 : z === 13 ? 36 : z === 14 ? 44 : z === 15 ? 54 : z === 16 ? 66 : z === 17 ? 82 : z === 18 ? 96 : z === 19 ? 120 : 140

  function paintBlob(pos, score, r, alpha){
   const pt = map.latLngToContainerPoint(pos)
   const grad = ctx.createRadialGradient(pt.x, pt.y, r * 0.08, pt.x, pt.y, r)
   grad.addColorStop(0, colorRGBA(score, alpha))
   grad.addColorStop(0.55, colorRGBA(score, alpha * 0.56))
   grad.addColorStop(1, colorRGBA(score, 0))
   ctx.fillStyle = grad
   ctx.beginPath()
   ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2)
   ctx.fill()
  }

  for(const p of lots){
   if(!p.pos) continue
   const { score, kind } = scoreLot(p)
   if(kind === 'kv' || kind === 'live') liveScored.push({ pos: p.pos, score, kind })
   if(!bounds.contains(p.pos)) continue
   if(kind === 'kv') countKV++
   else if(kind === 'live') countLive++
   else if(kind === 'profile') countProfile++
   const capScale = Math.max(0.75, Math.min(1.28, Math.sqrt((p.num || 40) / 120)))
   paintBlob(p.pos, score, baseRadius * capScale, (kind === 'est' ? 0.28 : 0.38) * zoomFade)
  }

  if(Array.isArray(streetPointsList) && streetPointsList.length){
   const curve = state.dayType === 'weekend' ? WEEKEND_PRESSURE : WEEKDAY_PRESSURE
   const fallbackScore = Math.max(0.08, Math.min(0.92, 1 - (curve[state.hour] ?? 0.65)))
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
    const prof = lookupProfile(sp.pos)
    if(prof !== null) countProfile++
    const baseScore = prof !== null ? Math.max(0.06, Math.min(0.94, 1 - prof)) : fallbackScore
    const score = hasReal ? (sSum / wSum) * 0.65 + baseScore * 0.35 : baseScore
    if(hasReal && countLive === 0) countLive = 1
    const r = Math.min(baseRadius * 0.85, baseRadius * (0.55 + Math.min(0.28, Math.log10((sp.count || 10) + 1) * 0.12)))
    paintBlob(sp.pos, score, r, (hasReal ? 0.24 : 0.20) * zoomFade)
   }
  }

  state.mode = countKV >= 5 ? 'kv' : countLive >= 1 ? 'live' : countProfile >= 1 ? 'profile' : 'est'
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
  const onSlide = () => {
   const v = Number(slider.value)
   if(v === state.hour) return
   state.hour = v
   live.loadForecastFor(state.dayType, state.hour)
   draw()
  }
  slider.oninput = onSlide
  slider.onchange = onSlide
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

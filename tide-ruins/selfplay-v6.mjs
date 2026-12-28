// 真实单文件整局实玩（v6）：只走屏幕上的键鼠；读取画面/状态用于瞄准、走位和点按钮，
// 不传送、不改血量/伤害/位置，不调用游戏内触发函数。可设 TIDE_TARGET 指向最终离线单文件。
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'
const require = createRequire('C:/Users/21573/.dsh/profiles/desktop/')
const WebSocket = require('ws')
const here = path.dirname(fileURLToPath(import.meta.url))
const shots = path.join(here, 'shots', 'selfplay'); mkdirSync(shots, { recursive: true })
const target = process.env.TIDE_TARGET || path.join(here, '..', '潮汐遗迹.html')
const sleep = ms => new Promise(r => setTimeout(r, ms))
let ws
for (let i = 0; i < 60; i++) {
  try { const list = await (await fetch('http://127.0.0.1:9333/json/list')).json(); const p = list.find(x => x.type === 'page' && x.url.startsWith('file:')); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break } } catch {}
  if (!ws) await sleep(200)
}
if (!ws) throw new Error('headless Edge was not started on port 9333')
await new Promise((res, rej) => { ws.once('open', res); ws.once('error', rej) })
let seq = 0; const pending = new Map(); const errors = []
ws.on('message', raw => {
  const m = JSON.parse(raw.toString())
  if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result) }
  else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text)
  else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push(m.params.entry.text)
})
const send = (method, params = {}) => new Promise((resolve, reject) => { const i = ++seq; pending.set(i, { resolve, reject }); ws.send(JSON.stringify({ id: i, method, params })) })
async function ev(expression) {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text)
  return r.result.value
}
const waitFor = async (expr, ms = 4000, step = 40) => { const start = Date.now(); while (Date.now() - start < ms) { if (await ev(expr)) return true; await sleep(step) } return false }
const shot = async name => { const r = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(path.join(shots, name + '.png'), Buffer.from(r.data, 'base64')) }
const KEYS = { KeyW: ['w', 87], KeyA: ['a', 65], KeyS: ['s', 83], KeyD: ['d', 68], KeyF: ['f', 70], KeyE: ['e', 69], KeyR: ['r', 82], KeyQ: ['q', 81], KeyG: ['g', 71], KeyH: ['h', 72], J: ['j', 74], Space: [' ', 32], Enter: ['Enter', 13], Digit1: ['1', 49], Digit2: ['2', 50], Digit3: ['3', 51] }
const keyDown = async code => { const [key, vk] = KEYS[code]; await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code, key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk }) }
const keyUp = async code => { const [key, vk] = KEYS[code]; await send('Input.dispatchKeyEvent', { type: 'keyUp', code, key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk }) }
const tap = async (code, hold = 42) => { await keyDown(code); await sleep(hold); await keyUp(code) }
const mouse = async (type, x, y, extra = {}) => { await send('Input.dispatchMouseEvent', { type, x, y, pointerType: 'mouse', ...extra }) }
async function clickSel(sel) {
  const r = await ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`)
  if (!r) throw new Error('missing ' + sel)
  await mouse('mouseMoved', r.x, r.y); await sleep(35); await mouse('mousePressed', r.x, r.y, { button: 'left', buttons: 1, clickCount: 1 }); await sleep(65); await mouse('mouseReleased', r.x, r.y, { button: 'left', buttons: 0, clickCount: 1 }); await sleep(130)
}
const held = new Set(); let firing = false; let aimX = 0, aimY = 0
async function releaseAll() {
  for (const code of [...held]) { await keyUp(code); held.delete(code) }
  if (firing) { await mouse('mouseReleased', aimX, aimY, { button: 'left', buttons: 0, clickCount: 1 }); firing = false }
}
async function setKeys(want) {
  for (const code of [...held]) if (!want.has(code)) { await keyUp(code); held.delete(code) }
  for (const code of want) if (!held.has(code)) { await keyDown(code); held.add(code) }
}
async function fireAt(x, y, bounds) {
  aimX = Math.max(20, Math.min(bounds.w - 20, x)); aimY = Math.max(20, Math.min(bounds.h - 20, y))
  if (!firing) { await mouse('mouseMoved', aimX, aimY); await mouse('mousePressed', aimX, aimY, { button: 'left', buttons: 1, clickCount: 1 }); firing = true }
  else await mouse('mouseMoved', aimX, aimY, { button: 'left', buttons: 1 })
}
async function snapshot() {
  return await ev(`(()=>{const T=__tide,s=T.state,p=T.player,E=T.enemies||[],d=s.dive;
    const alive=E.filter(e=>!e.dead);
    return {scene:s.scene,mode:s.mode,depth:s.depth,hp:p.hp,maxHp:p.maxHp,x:p.x,y:p.y,weapon:p.weapon,runTime:s.runTime,kills:s.kills,battles:s.battles,
      owned:p.upgrades?Object.values(p.upgrades).reduce((a,b)=>a+(Number(b)||0),0):0,dashCd:p.dashCd,fireCd:p.fireCd,dashTime:p.dashTime,invuln:p.invuln,
      mouseDown:T.input.mouseDown,paused:s.paused,divePaused:s.divePaused,keys:[...T.input.keys],runBeans:s.runBeans,dashMax:p.dashMax,
      biteT:p.biteT||0,grabT:p.grabT||0,biteMash:p.biteMash||0,biteNeed:p.biteNeed||0,grabMash:p.grabMash||0,grabNeed:p.grabNeed||0,stunT:p.stunT||0,
      sonar:d?.sonar,sites:d?d.sites.map(x=>({id:x.id,kind:x.kind,x:x.x,y:x.y,revealed:!!x.revealed,alerted:!!x.alerted,cleared:!!x.cleared,waveTotal:x.waveTotal||0,spawnedWaves:x.spawnedWaves||0,wavesCleared:x.wavesCleared||0,hornT:x.hornT||0})):[],
      exit:d?.sites.find(x=>x.kind==='exit')?{x:d.sites.find(x=>x.kind==='exit').x,y:d.sites.find(x=>x.kind==='exit').y}:null,
      orbs:(T.pickups||[]).filter(p=>!p.dead&&p.kind==='boon').map(p=>({x:p.x,y:p.y})),
      heals:(T.pickups||[]).filter(p=>!p.dead&&p.kind==='heal').map(p=>({x:p.x,y:p.y,value:p.value})),
      allAlive:alive.length,awake:alive.filter(e=>e.aggro).length,
      songCd:p.v5?.raceCd?.song||0,spoutCd:p.v5?.raceCd?.spout||0,
      nearShopId:T.diveFx?.nearShopId??null,
      camera:{x:T.cam.x,y:T.cam.y},bounds:{w:innerWidth,h:innerHeight},
      bossDefeated:!!d?.bossDefeated,bossDownT:d?.bossDownT||0,
      foes:alive.filter(e=>e.diveSiteId!=null||e.v6FreeGroup!=null).map(e=>({id:e.id,x:e.x,y:e.y,type:e.type,r:e.r,aggro:!!e.aggro,role:e.v6Role||e.diveRole||'',site:e.diveSiteId,free:e.v6FreeGroup||0,den:!!e.v6Den,boss:!!e.isBoss,elite:!!e.elite,hp:e.hp,maxHp:e.maxHp,spawnT:e.spawnT||0})),
    }})()`)
}

const PICK_BASE = { hearttide:120, shellsong:105, cocoon:95, thousandlights:92, burnheart:88, frenzy:85, heart:82, retwave:78, chainres:76, angler:72, rapid:70, pearl:68, keen:50, eye:58, sip:60, rhythm:58, still:45, lightcrit:52, farsea:50, denbreak:48, warbanner:56, returnshot:48, tidering:44, wake:45, burn:50, ember:46, heavybreak:42, salvage:34, pick:32, merchantmark:42, caravan:30, haggle:24, heatproof:26, watchtide:38, moist:54, filter:36, retide:44, fin:40, swift:42, focus:40, tread:36, grit:30, tail:28, ripple:28 }
function rewardScore(b) {
  const base = PICK_BASE[b.id] ?? 35
  return base + (b.tier ?? 0) * 12
}
async function chooseReward() {
  await releaseAll()
  const ready = await waitFor(`document.querySelectorAll('.boon-card[data-index]').length===3`, 2500)
  if (!ready) return null
  const info = await ev(`(()=>{const s=__tide.state,cs=s.rewardChoices.map(b=>({id:b.id,name:b.name,tier:b.tier,desc:b.desc}));return {choices:cs,kind:s.rewardContext?.type,battles:s.battles,depth:s.depth}})()`)
  const scored = info.choices.map((b, i) => ({ ...b, i, score: rewardScore(b) }))
  const pick = scored.slice().sort((a, b) => b.score - a.score)[0]
  await clickSel(`.boon-card[data-index="${pick.i}"]`)
  const back = await waitFor(`__tide.state.scene==='dive'`, 3200)
  return { ...info, index: pick.i, picked: pick.name, ids: info.choices.map(b => b.id), back }
}
async function doShop() {
  await releaseAll()
  const state = await ev(`(()=>{const s=__tide.state, d=s.dive; const site=d&&d.sites.find(x=>x.id===s.shopSiteId); return {beans:s.runBeans, stock:(site?.shopStock||[]).map(it=>({id:it.id,black:it.black,sold:it.sold}))}})()`)
  let bought = []
  for (let round = 0; round < 3; round++) {
    const info = await ev(`(()=>{const s=__tide.state; const items=[...document.querySelectorAll('.shop-item')].map(el=>{const btn=el.querySelector('.shop-buy'); const name=el.querySelector('h3')?.textContent||''; const num=parseInt((btn?.textContent||'').match(/(\\d+)\\s*潮贝/)?.[1]||'9999'); return {name,price:num,disabled:!!btn?.disabled,idx:btn?.dataset?.shopBuy};}); return {beans:s.runBeans,items};})()`)
    const opts = info.items.filter(it => !it.disabled && it.price <= info.beans).sort((a, b) => b.price - a.price)
    if (!opts.length) break
    const pick = opts[0]
    await clickSel(`.shop-buy[data-shop-buy="${pick.idx}"]`)
    await sleep(250)
    bought.push(pick.name)
  }
  const after = await ev(`({beans:__tide.state.runBeans,scene:__tide.state.scene})`)
  await clickSel('#shopClose')
  await waitFor(`__tide.state.scene==='dive'`, 2000)
  return { bought, beansBefore: state.beans, beansAfter: after.beans, stock: state.stock }
}
async function tapIfCan(code, last, minMs = 1800) {
  if (Date.now() - last < minMs) return false
  await tap(code)
  return true
}

let phase = '', lastLog = 0, lastDebug = 0, lastDepthShot = 0, lastSonar = 0, lastDash = 0, lastSong = 0, lastSpout = 0
const visitedShops = new Set()
const rewards = [], routes = [], shops = [], descents = [], sonarLog = []
const debugTimeline = []
try {
  await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false })
  await send('Page.navigate', { url: pathToFileURL(target).href }); await sleep(900); await send('Page.bringToFront')
  await ev('localStorage.clear()'); await send('Page.reload', { ignoreCache: true }); await sleep(900)
  await ev('localStorage.clear()'); await send('Page.reload', { ignoreCache: true }); await sleep(1000)
  if (!await waitFor(`!!window.__tide && __tide.state.scene==='menu' && __tide.artReady && __tide.oysterArtReady`, 9000)) throw new Error('menu/art not ready')
  await clickSel('#btnStartDive')
  if (!await waitFor(`__tide.state.scene==='dive' && __tide.state.mode==='dive' && __tide.state.depth===1`, 3000)) throw new Error('dive did not start')
  const startedAt = Date.now(); let dialogs = 0, routeDialogs = 0, sonarUsed = 0, dashUsed = 0, maxAwake = 0, maxBullets = 0, didFightShot = false
  let orbit = 1, lastOrbitFlip = 0
  let lastMovePos = { x: 0, y: 0 }, lastMoveAt = Date.now(), unstickUntil = 0, unstickSign = 1, unstickStage = 0, unstickDepth = 0
  const limitMs = Number(process.env.TIDE_PLAY_LIMIT || 660000)
  await shot('start-dive-1')
  while (Date.now() - startedAt < limitMs) {
    const s = await snapshot()
    if (process.env.TIDE_DEBUG && Date.now() - lastDebug > 250) {
      lastDebug = Date.now()
      debugTimeline.push({ wall: Number(((lastDebug - startedAt) / 1000).toFixed(2)), t: Number(Number(s.runTime).toFixed(2)), hp: Math.round(s.hp), pos: [Math.round(s.x), Math.round(s.y)], cam: [Math.round(s.camera.x), Math.round(s.camera.y)], scene: s.scene, awake: s.awake, alert: s.sites.filter(x => x.alerted).map(x => x.id), sites: s.sites.map(x => `${x.id}:${x.kind}:${x.alerted ? 'A' : '-'}:${x.spawnedWaves}/${x.waveTotal}`).join(' ') })
    }
    // 驱动侧失焦后同步松开
    if (firing && !s.mouseDown) firing = false
    // 注意：T.input.keys 存的是语义动作名（moveRight 等），不是物理键码；不能用它核对 held，否则会误以为键已松开而漏发 keyUp，造成方向键粘住、四向同时按下原地不动。
    if (s.scene === 'victory') break
    if (s.scene === 'gameover') { await releaseAll(); await shot('gameover'); throw new Error('PLAYER DEFEATED at depth ' + s.depth + ' t=' + s.runTime.toFixed(1) + ' kills=' + s.kills) }
    if (s.scene === 'reward') {
      if (phase !== 'reward') { phase = 'reward'; await releaseAll() }
      const got = await chooseReward(); dialogs++
      if (!got?.back) throw new Error('reward click did not return to dive: ' + JSON.stringify(got))
      rewards.push({ at: s.runTime, depth: s.depth, kind: got.kind, picked: got.picked, ids: got.ids })
      console.log('REWARD', dialogs, JSON.stringify(got.ids), 'picked', got.picked, 'depth', s.depth)
      phase = 'dive'; await sleep(120); continue
    }
    if (s.scene === 'routePick') {
      await releaseAll()
      const ready = await waitFor(`document.querySelectorAll('.route-pick-card').length>=3`, 2500)
      if (!ready) throw new Error('chapter route screen has no cards')
      const route = await ev(`(()=>{const s=__tide.state; return {from:s.pendingChapter,depth:s.depth,options:[...document.querySelectorAll('.route-pick-card')].map(e=>e.dataset.chapterRoute)}})()`)
      await clickSel('.route-pick-card[data-chapter-route="calm"]')
      await waitFor(`__tide.state.scene==='dive' && __tide.state.depth===${route.depth + 1}`, 3200)
      routeDialogs++; routes.push({ fromDepth: route.from, chosen: 'calm', options: route.options })
      console.log('ROUTE', routeDialogs, JSON.stringify(route))
      await sleep(500); continue
    }
    if (s.scene === 'shop') {
      const info = await doShop()
      const siteId = s.sites.find(x => x.kind === 'shop')?.id
      shops.push({ depth: s.depth, ...info, shopsVisited: visitedShops.size + 1 })
      console.log('SHOP', s.depth, JSON.stringify(info))
      phase = 'dive'; await sleep(250); continue
    }
    if (s.scene !== 'dive') { await sleep(50); continue }
    if (phase !== 'dive') { await releaseAll(); phase = 'dive' }
    // 被灯鮟鱇咬住 / 被巨螯擒拿时，像玩家一样快速连按空格挣脱；不要还在一秒一次地掐闪避冷却。
    if (s.biteT > 0 || s.grabT > 0) {
      if (firing) await releaseAll(); else await setKeys(new Set())
      for (let i = 0; i < 18; i++) {
        await tap('Space', 24); await sleep(34)
        if (i % 2 === 1) { const q = await snapshot(); if (!(q.biteT > 0 || q.grabT > 0) || q.scene !== 'dive') break }
      }
      lastDash = Date.now()
      continue
    }
    if (s.depth !== unstickDepth) { unstickDepth = s.depth; unstickStage = 0; unstickUntil = 0; lastMovePos = { x: s.x, y: s.y }; lastMoveAt = Date.now() }
    else if (Math.hypot(s.x - lastMovePos.x, s.y - lastMovePos.y) > 5) {
      lastMovePos = { x: s.x, y: s.y }; lastMoveAt = Date.now()
      if (Date.now() > unstickUntil) unstickStage = 0
    }
    if (s.depth !== lastDepthShot) {
      lastDepthShot = s.depth; lastSonar = 0; orbit *= -1
      if (s.depth > 1) { descents.push({ depth: s.depth, at: s.runTime, hp: Math.round(s.hp), maxHp: s.maxHp, beans: s.runBeans }); await sleep(1650); await shot(`dive-${s.depth}`) }
    }
    const awakeFoes = s.foes.filter(e => e.aggro)
    const nonDenAwake = awakeFoes.filter(e => !e.den)
    maxAwake = Math.max(maxAwake, s.awake)
    // F 声呐默认不用：它会把附近尚未醒的营地一起叫来，对自动走位反而致命。可用 TIDE_SONAR=1 开启观察。
    const USE_SONAR = process.env.TIDE_SONAR === '1'
    if (USE_SONAR && s.sonar > 0 && s.runTime > 9 && Date.now() - lastSonar > 14000 && nonDenAwake.length >= 1 && nonDenAwake.length <= 4 && s.depth < 10 && !nonDenAwake.some(e => e.boss) && sonarUsed < 10) {
      await tap('KeyF'); sonarUsed++; lastSonar = Date.now(); sonarLog.push({ depth: s.depth, awakeBefore: s.awake, left: s.sonar - 1 })
    }
    // 白鲸之歌 / 喷潮
    const nearestAwakeDist = nonDenAwake.reduce((m, e) => Math.min(m, Math.hypot(e.x - s.x, e.y - s.y)), 99999)
    if (s.songCd <= 0 && nearestAwakeDist < 380 && Date.now() - lastSong > 1000) { await tap('KeyE'); lastSong = Date.now() }
    if (s.spoutCd <= 0 && nearestAwakeDist < 170 && Date.now() - lastSpout > 1000) { await tap('KeyR'); lastSpout = Date.now() }
    // 闪避：有清醒敌人在近处就周期性用
    if (nearestAwakeDist < 220 && Date.now() - lastDash > 1150 && !s.divePaused) { await tap('Space'); lastDash = Date.now(); dashUsed++ }
    // 目标：先看计划（商店/出口/潮印光球），没有计划时打最近的敌人
    const shopSite = s.sites.find(x => x.kind === 'shop')
    const shopKey = shopSite ? `${s.depth}:${shopSite.id}` : null
    const shopRelevant = shopSite && !visitedShops.has(shopKey) && s.runBeans >= 14 && nonDenAwake.length === 0
    const camps = s.sites.filter(x => x.kind === 'guard' || x.kind === 'elite')
    const exitReady = s.exit && camps.length > 0 && camps.every(x => x.cleared)
    const sleepy = s.foes.filter(e => !e.aggro && !e.den)
    const campSleepy = sleepy.filter(e => e.site != null && !e.free)
    const regularCampSleepy = campSleepy.filter(e => !e.boss)
    let target = null, plan = null, movingGoal = null
    if (shopRelevant) {
      plan = 'shop'
      movingGoal = { x: shopSite.x, y: shopSite.y }
      if (s.nearShopId === shopSite.id) {
        await releaseAll(); await sleep(70)
        await tap('Enter'); await sleep(200)
        if (await waitFor(`__tide.state.scene==='shop'`, 1500)) { visitedShops.add(shopKey); continue }
      }
    } else if (exitReady && nonDenAwake.length === 0) {
      plan = 'exit'; movingGoal = { x: s.exit.x, y: s.exit.y }
    } else if (nonDenAwake.length) {
      plan = 'fight'
      const warn = nonDenAwake.find(e => e.role === 'horner' && s.sites.find(x => x.id === e.site)?.hornT > 0)
      // 玩家式打法：号手/旗手一露头就优先集火，避免拖到满屏波次，也顺手打断吹号。
      const heralds = nonDenAwake.filter(e => e.role === 'horner' || e.role === 'vice')
      const nearAwake = list => list.slice().sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y))[0]
      target = warn || nearAwake(heralds) || nearAwake(nonDenAwake)
    } else if (awakeFoes.some(e => e.den)) {
      plan = 'fight'; target = awakeFoes.filter(e => e.den).sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y))[0]
    } else if (sleepy.length) {
      // 先清普通/精锐营地攒潮印和潮贝，章末首领留到最后再打；自由游群更靠后。
      const pool = regularCampSleepy.length ? regularCampSleepy : (campSleepy.length ? campSleepy : sleepy)
      plan = 'fight'; target = pool.slice().sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y))[0]
    } else if (s.orbs.length) {
      plan = 'orb'; movingGoal = s.orbs.slice().sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y))[0]
    }
    let wx = 0, wy = 0
    if (target) {
      const dx = target.x - s.x, dy = target.y - s.y, d = Math.hypot(dx, dy) || 1
      const sleeping = !target.aggro
      let desired = sleeping ? 305 : 360
      if (!sleeping && (s.hp < s.maxHp * .55 || s.awake > 6)) desired = 430
      if (!sleeping && target.boss) desired = 310
      const radial = sleeping ? Math.max(0, Math.min(1.35, (d - 305) / 130)) : Math.max(-1, Math.min(1, (d - desired) / 110))
      const tangent = sleeping ? 0.3 : (s.awake > 5 ? 1.05 : 1.35)
      if (s.hp < s.maxHp * .35 && Date.now() - lastOrbitFlip > 3000) { orbit = -orbit; lastOrbitFlip = Date.now() }
      wx = tangent * orbit * (-dy / d) + radial * (dx / d)
      wy = tangent * orbit * (dx / d) + radial * (dy / d)
      const aimXScreen = target.x - s.camera.x, aimYScreen = target.y - s.camera.y
      await fireAt(aimXScreen, aimYScreen, s.bounds)
    } else {
      if (firing) await releaseAll()
      if (movingGoal) { const dx = movingGoal.x - s.x, dy = movingGoal.y - s.y, d = Math.hypot(dx, dy) || 1; wx = dx / d; wy = dy / d }
    }
    // 离出口/商船足够近时直走，避免绕圈
    if (movingGoal) { const dx = movingGoal.x - s.x, dy = movingGoal.y - s.y, d = Math.hypot(dx, dy) || 1; wx = dx / d; wy = dy / d }
    // 绕圈时躲开还沉睡的营地；尤其别在打别的营地时散步踩到沉睡的章末首领身上把三方一起叫醒。
    for (const e of s.foes) {
      if (e.aggro || e.den) continue
      const ex = s.x - e.x, ey = s.y - e.y, ed = Math.hypot(ex, ey) || 1
      const rad = e.boss ? 340 : (e.free ? 150 : 125)
      if (ed < rad) { const push = ((rad - ed) / rad) * (e.boss ? 2.6 : 1.1); wx += ex / ed * push; wy += ey / ed * push }
    }
    // 世界边缘柔和回推（实际 DIVE_WORLD 为 2240×1440；留 82px 缓冲，不能挡住近边缘的出口/商船）
    if (s.x < 82) wx += (82 - s.x) / 45
    if (s.x > 2240 - 82) wx -= (s.x - (2240 - 82)) / 45
    if (s.y < 82) wy += (82 - s.y) / 45
    if (s.y > 1440 - 82) wy -= (s.y - (1440 - 82)) / 45
    if (target && target.aggro) { const d = Math.hypot(target.x - s.x, target.y - s.y) || 1; wx += (target.x - s.x) / d * .35 * Math.max(-1, Math.min(1, (d - 250) / 120)); wy += (target.y - s.y) / d * .35 * Math.max(-1, Math.min(1, (d - 250) / 120)) }
    // 残血时优先靠向场上的生命珠，濒死时不再恋战。
    if (s.hp < s.maxHp * .62 && s.heals.length) {
      const heal = s.heals.slice().sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y))[0]
      const hx = heal.x - s.x, hy = heal.y - s.y, hd = Math.hypot(hx, hy)
      if (hd < 650) { wx = hx / (hd || 1); wy = hy / (hd || 1) }
    }
    // 碰到礁石/珊瑚等实体障碍被卡住时，沿切线方向绕行一小段，再继续朝目标走。
    if (Math.abs(wx) + Math.abs(wy) > .08) {
      const now = Date.now()
      if (now < unstickUntil) {
        const ox = wx, oy = wy; wx = -oy * unstickSign; wy = ox * unstickSign
      } else if (now - lastMoveAt > 850) {
        unstickStage += 1; unstickSign = (orbit > 0 ? 1 : -1) * (unstickStage % 2 ? 1 : -1); unstickUntil = now + 700; lastMoveAt = now
        const ox = wx, oy = wy; wx = -oy * unstickSign; wy = ox * unstickSign
      }
    }
    const want = new Set(); if (wx > .2) want.add('KeyD'); if (wx < -.2) want.add('KeyA'); if (wy > .2) want.add('KeyS'); if (wy < -.2) want.add('KeyW')
    await setKeys(want)
    if (!didFightShot && s.awake >= 3 && s.kills >= 3) { didFightShot = true; await shot('fight') }
    const now = Date.now()
    if (now - lastLog > 5000) {
      lastLog = now
      const goal = movingGoal ? {x:Math.round(movingGoal.x),y:Math.round(movingGoal.y)} : null
      console.log(JSON.stringify({ wall: ((now - startedAt) / 1000).toFixed(1), depth: s.depth, hp: Math.round(s.hp), maxHp: s.maxHp, kills: s.kills, awake: s.awake, beans: s.runBeans, owned: s.owned, plan, goal, tx: target ? Math.round(target.x) : null, ty: target ? Math.round(target.y) : null, td: target ? Math.round(Math.hypot(target.x - s.x, target.y - s.y)) : null, targetType: target?.type || null, targetRole: target?.role || null, firing, keys: [...held], pos: [Math.round(s.x), Math.round(s.y)], run: Number(s.runTime).toFixed(1) }))
    }
    await sleep(38)
  }
  const end = await snapshot(); const wallSeconds = (Date.now() - startedAt) / 1000
  await releaseAll()
  const victory = end.scene === 'victory'
  if (victory) { await waitFor(`document.querySelector('#overlay') && document.querySelector('#overlay').innerText.length > 0`, 2500); await shot('victory') }
  const report = { pass: victory, target: path.basename(target), wallSeconds, gameSeconds: end.runTime, finalDepth: end.depth, kills: end.kills, battles: end.battles, rewards: dialogs, routes: routeDialogs, shops: shops.length, sonarsUsed: sonarUsed, dashes: dashUsed, finalHp: end.hp, maxHp: end.maxHp, ownedUpgrades: end.owned, maxAwake, maxBullets, runtimeErrors: errors.length, errors: errors.slice(0, 10), events: { rewards, routes, shops, descents, sonar: sonarLog }, debug: debugTimeline.slice(-160) }
  writeFileSync(path.join(shots, 'selfplay-report.json'), JSON.stringify(report, null, 2))
  console.log('SELFPLAY', JSON.stringify({ ...report, events: undefined }))
  if (!victory) { console.error('SELFPLAY ENDED WITHOUT VICTORY'); process.exitCode = 1 }
} catch (e) {
  console.error('SELFPLAY FAILED', e.stack || e); errors.push(String(e.message || e))
  try { await releaseAll(); await shot('failed') } catch {}
  let snap = null; try { snap = await snapshot() } catch {}
  writeFileSync(path.join(shots, 'selfplay-report.json'), JSON.stringify({ pass: false, error: String(e.message || e), errors, final: snap, rewards, routes, shops, descents, sonar: sonarLog, debug: debugTimeline.slice(-160) }, null, 2))
  process.exitCode = 1
} finally {
  try { await releaseAll() } catch {}
  ws.close()
}

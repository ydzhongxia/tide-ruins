// 真实单文件整局实玩：只走屏幕上的键鼠。不用调试传送、改血量、改伤害或改位置。
// 前置：干净的 headless Edge 开在 9333；可设 TIDE_TARGET 指向最终离线单文件。
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'
const require = createRequire('C:/Users/21573/.dsh/profiles/desktop/')
const WebSocket = require('ws')
const here = path.dirname(fileURLToPath(import.meta.url))
const shots = path.join(here, 'shots'); mkdirSync(shots, { recursive: true })
const target = process.env.TIDE_TARGET || path.join(here, 'index.html')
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
const KEYS = { KeyW: ['w', 87], KeyA: ['a', 65], KeyS: ['s', 83], KeyD: ['d', 68], KeyF: ['f', 70], Space: [' ', 32] }
const keyDown = async code => { const [key, vk] = KEYS[code]; await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code, key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk }) }
const keyUp = async code => { const [key, vk] = KEYS[code]; await send('Input.dispatchKeyEvent', { type: 'keyUp', code, key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk }) }
const mouse = async (type, x, y, extra = {}) => { await send('Input.dispatchMouseEvent', { type, x, y, pointerType: 'mouse', ...extra }) }
async function clickSel(sel) {
  const r = await ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`)
  if (!r) throw new Error('missing ' + sel)
  await mouse('mouseMoved', r.x, r.y); await sleep(35); await mouse('mousePressed', r.x, r.y, { button: 'left', buttons: 1, clickCount: 1 }); await sleep(65); await mouse('mouseReleased', r.x, r.y, { button: 'left', buttons: 0, clickCount: 1 }); await sleep(130)
}
const K_DIVE = 'tideRuins.dive.v1'
const held = new Set(); let firing = false; let aimX = 0, aimY = 0
async function releaseAll() {
  for (const code of [...held]) { await keyUp(code); held.delete(code) }
  if (firing) { await mouse('mouseReleased', aimX, aimY, { button: 'left', buttons: 0, clickCount: 1 }); firing = false }
}
async function setKeys(want) {
  for (const code of [...held]) if (!want.has(code)) { await keyUp(code); held.delete(code) }
  for (const code of want) if (!held.has(code)) { await keyDown(code); held.add(code) }
}
async function fireAt(x, y) {
  aimX = Math.max(20, Math.min(1420, x)); aimY = Math.max(20, Math.min(940, y))
  if (!firing) { await mouse('mouseMoved', aimX, aimY); await mouse('mousePressed', aimX, aimY, { button: 'left', buttons: 1, clickCount: 1 }); firing = true }
  else await mouse('mouseMoved', aimX, aimY, { button: 'left', buttons: 1 })
}
async function snapshot() {
  return await ev(`(()=>{const T=__tide,s=T.state,p=T.player,E=T.enemies||[],d=s.dive;
    const alive=E.filter(e=>!e.dead),awake=alive.filter(e=>e.aggro);
    return {scene:s.scene,mode:s.mode,depth:s.depth,hp:p.hp,maxHp:p.maxHp,x:p.x,y:p.y,weapon:p.weapon,runTime:s.runTime,kills:s.kills,battles:s.battles,
      owned:p.upgrades?Object.values(p.upgrades).reduce((a,b)=>a+(Number(b)||0),0):0,dashCd:p.dashCd,fireCd:p.fireCd,dashTime:p.dashTime,invuln:p.invuln,
      mouseDown:T.input.mouseDown,paused:s.paused,divePaused:s.divePaused,keys:[...T.input.keys],
      sonar:d?.sonar,guards:d?.sites.filter(x=>x.kind==='guard'||x.kind==='elite').map(g=>({id:g.id,kind:g.kind,cleared:g.cleared,revealed:g.revealed})),
      exit:d?.sites.find(x=>x.kind==='exit')?{x:d.sites.find(x=>x.kind==='exit').x,y:d.sites.find(x=>x.kind==='exit').y}:null,
      relic:d?.sites.filter(x=>x.kind==='relic').map(g=>({id:g.id,x:g.x,y:g.y,cleared:g.cleared})),
      bossDefeated:d?.bossDefeated,clearing:s.clearing,bullets:T.pBullets?.length||0,
      orbs:(T.pickups||[]).filter(p=>!p.dead&&p.kind==='boon').map(p=>({x:p.x,y:p.y})),
      alive:awake.length,allAlive:alive.length,foes:alive.filter(e=>e.diveSiteId!=null).map(e=>({x:e.x,y:e.y,type:e.type,r:e.r,aggro:e.aggro,boss:e.isBoss,role:e.diveRole})),
      totalAlive:T.enemies.length+awake.length*0,// overwritten below for compatibility
    }})()`)
}
async function chooseReward() {
  await releaseAll()
  const ready = await waitFor(`document.querySelectorAll('.boon-card[data-index]').length===3`, 2500)
  if (!ready) return null
  const info = await ev(`(()=>{const s=__tide.state,c=document.querySelector('.boon-card[data-index="0"]');return {ids:s.rewardChoices.map(b=>b.id),names:s.rewardChoices.map(b=>b.name),kind:s.rewardContext?.type,battles:s.battles,depth:s.depth,title:document.querySelector('.reward-title')?.textContent||''}})()`)
  // 三张都真的画在屏上，任选第一张；选牌就是真实鼠标点击。
  await clickSel('.boon-card[data-index="0"]')
  const back = await waitFor(`__tide.state.scene==='dive'`, 3200)
  return { ...info, back }
}
try {
  await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false })
  await send('Page.navigate', { url: pathToFileURL(target).href }); await sleep(900); await send('Page.bringToFront')
  await ev('localStorage.clear()'); await send('Page.reload', { ignoreCache: true }); await sleep(800)
  if (!await waitFor(`!!window.__tide && __tide.state.scene==='menu' && __tide.artReady && __tide.oysterArtReady`, 9000)) throw new Error('menu/art not ready')
  await clickSel('#btnStartDive')
  if (!await waitFor(`__tide.state.scene==='dive' && __tide.state.mode==='dive' && __tide.state.depth===1`, 3000)) throw new Error('dive did not start')
  const startedAt = Date.now(); const timeline = []; let lastLog = 0, lastDash = 0, lastSonar = 0, lastDepth = 1, rewPending = false, dialogs = 0
  let sonarUsed = 0, dashUsed = 0, maxAwake = 0, maxBullets = 0, px = 0, py = 0, aimScreenX = 0, aimScreenY = 0, didFightShot = false
  let orbit = 1, phase = 0, lastMode = ''
  const limitMs = Number(process.env.TIDE_PLAY_LIMIT || 330000)
  while (Date.now() - startedAt < limitMs) {
    const s = await snapshot()
    // 无头浏览器偶尔因窗口失焦清空游戏侧按住状态；驱动侧要跟着松手，下一次才能重新真实按下。
    if (firing && !s.mouseDown) firing = false
    for (const code of [...held]) if (!s.keys.includes(code)) held.delete(code)
    if (s.scene === 'victory') break
    if (s.scene === 'gameover') throw new Error('PLAYER DEFEATED at depth ' + s.depth + ' t=' + s.runTime.toFixed(1))
    if (s.scene === 'reward') {
      if (phase !== 'reward') { phase = 'reward'; await releaseAll() }
      const got = await chooseReward(); dialogs++
      if (!got?.back) throw new Error('reward click did not return to dive: ' + JSON.stringify(got))
      timeline.push({ at: s.runTime, event: 'reward', kind: got.kind, depth: got.depth, battles: got.battles, picked: got.names[0], ids: got.ids })
      console.log('reward', dialogs, JSON.stringify(got.ids), 'battles', got.battles, 'depth', got.depth)
      phase = 'dive'; continue
    }
    if (s.scene !== 'dive') { await sleep(50); continue }
    phase = 'dive'; maxAwake = Math.max(maxAwake, s.alive); maxBullets = Math.max(maxBullets, s.bullets)
    if (s.depth !== lastDepth) { timeline.push({ at: s.runTime, event: 'descend', from: lastDepth, to: s.depth }); lastDepth = s.depth; lastSonar = 0; orbit *= -1 }
    // 真实 F：只在已经有一小群醒着时偶尔用，作为战术探知，避免一开始就唤醒整张地图。
    if (!process.env.TIDE_PLAY_NO_SONAR && s.sonar > 0 && s.alive >= 1 && s.alive <= 6 && Date.now() - lastSonar > 9000 && sonarUsed < 4) {
      const [key, vk] = KEYS.KeyF; await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code: 'KeyF', key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk }); await sleep(45); await keyUp('KeyF')
      sonarUsed++; lastSonar = Date.now(); timeline.push({ at: s.runTime, event: 'sonar', depth: s.depth, left: s.sonar - 1, awakeBefore: s.alive })
    }
    // 真实 Space：清醒接战时每约 1.25 秒用一次闪避，让角色确实用过位移和无敌帧。
    if (s.alive > 0 && s.foes.some(e => e.aggro && Math.hypot(e.x-s.x,e.y-s.y) < 175) && Date.now() - lastDash > 1700) {
      const [key, vk] = KEYS.Space; await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code: 'Space', key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk }); await sleep(42); await keyUp('Space')
      dashUsed++; lastDash = Date.now()
    }
    const guards = s.guards || []; const exitReady = s.exit && guards.some(g => g.cleared)
    let target = null
    if (s.alive > 0) {
      target = s.foes.filter(e => e.aggro).sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y))[0]
    } else if ((s.orbs || []).length === 0) {
      // 没有醒着的守卫时，把沉睡最近的一只作为瞄准点：先手出铳把它和同据点整群惊醒。
      // 这只是读取画面里真实存在的敌人位置来移动鼠标，不修改世界。
      target = s.foes.filter(e => !e.aggro && e.role !== 'minion').sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y))[0]
    }
    const sleepingTarget = target && s.alive === 0
    const wantedOrb = !target && (s.orbs || []).length ? s.orbs.slice().sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y))[0] : null
    let wx = 0, wy = 0, movingGoal = null
    if (!target && exitReady) {
      // 守卫清尽后真实游向当前可见的涡流；路上碰到可选遗珍会照常弹三选一。
      movingGoal = { x: s.exit.x, y: s.exit.y }; wx = movingGoal.x - s.x; wy = movingGoal.y - s.y
    }
    if (!target && wantedOrb) { wx = wantedOrb.x - s.x; wy = wantedOrb.y - s.y }
    if (target && !exitReady && (s.orbs || []).length) { /* 先接住上一处追光潮印，再接新敌人；下面照常走瞄准/走位。 */ }
    if (target) {
      const dx = target.x - s.x, dy = target.y - s.y, d = Math.hypot(dx, dy) || 1
      // 保持约 330px 的绕射距离；靠太近就向外游，太远则靠近。顺时针绕圈有切线速度，甩鞭不会原地贴脸。
      const radial = sleepingTarget ? Math.max(0, Math.min(1.35, (d - 305) / 130)) : Math.max(-1, Math.min(1, (d - 330) / 110))
      const tangent = sleepingTarget ? 0.3 : (s.alive > 5 ? 0.7 : 1.25)
      wx = tangent * orbit * (-dy / d) + radial * (dx / d)
      wy = tangent * orbit * (dx / d) + radial * (dy / d)
      // 听到 BOSS 蓄势或自己掉了血就换绕行方向，避免一路撞到底。
      if (!sleepingTarget && ((target.boss && s.alive >= 1 && Math.floor(s.runTime / 3.1) % 2 === 0) || s.hp < s.maxHp * .35)) orbit = -1
      aimScreenX = target.x + (target.x - s.x) * .02 - (s.x - 720) // 取景镜头大多数时候居中；下一行改用真实镜头投影。
      aimScreenX = target.x - (await ev('__tide.cam.x')); aimScreenY = target.y - (await ev('__tide.cam.y'))
      await fireAt(aimScreenX, aimScreenY)
    } else if (firing) { await releaseAll() }
    if (movingGoal && !wantedOrb) {
      const d = Math.hypot(wx, wy) || 1
      // 只接近到武器有效射程/触发圈附近，避免一路挤进怪堆。
      if (movingGoal === undefined || (target === null && !exitReady && d < 315)) { wx = -wy * .7; wy = (wx || 1) * .45 * orbit }
      else { wx = wx / d * (exitReady ? 1.5 : 1); wy = wy / d * (exitReady ? 1.5 : 1) }
    }
    // 世界边缘柔和回推，避免直线贴边被潮群堵死。
    if (s.x < 260) wx += (260 - s.x) / 75
    if (s.x > 2240 - 260) wx -= (s.x - (2240 - 260)) / 75
    if (s.y < 250) wy += (250 - s.y) / 70
    if (s.y > 1440 - 250) wy -= (s.y - (1440 - 250)) / 70
    if (target && !sleepingTarget) {
      const d = Math.hypot(target.x - s.x, target.y - s.y); wx += (target.x - s.x) / d * .35 * Math.max(-1, Math.min(1, (d - 250) / 120)); wy += (target.y - s.y) / d * .35 * Math.max(-1, Math.min(1, (d - 250) / 120))
    }
    const want = new Set(); if (wx > .24) want.add('KeyD'); if (wx < -.24) want.add('KeyA'); if (wy > .24) want.add('KeyS'); if (wy < -.24) want.add('KeyW')
    await setKeys(want)
    if (!didFightShot && s.alive >= 3 && s.kills >= 4) { didFightShot = true; await shot('81-playthrough-fight'); timeline.push({ at: s.runTime, event: 'shot', name: '81-playthrough-fight' }) }
    const now = Date.now()
    if (now - lastLog > 4000) {
      lastLog = now
      console.log(JSON.stringify({ wall: ((now - startedAt) / 1000).toFixed(1), depth: s.depth, hp: s.hp, kills: s.kills, battles: s.battles, awake: s.alive, allAlive: s.allAlive, sonar: s.sonar, bullets: s.bullets, run: s.runTime.toFixed(1), px:Math.round(s.x), py:Math.round(s.y), tx:target?Math.round(target.x):null, ty:target?Math.round(target.y):null, td:target?Math.round(Math.hypot(target.x-s.x,target.y-s.y)):null, asleep:!!sleepingTarget, firing, fireCd:s.fireCd, dashT:s.dashTime, inv:s.invuln, md:s.mouseDown, keys:s.keys, aim:[Math.round(aimX),Math.round(aimY)], cam:await ev('({x:Math.round(__tide.cam.x),y:Math.round(__tide.cam.y)})') }))
    }
    await sleep(38)
  }
  const end = await snapshot(); const wallSeconds = (Date.now() - startedAt) / 1000
  await releaseAll()
  const victory = end.scene === 'victory'
  if (victory && !await waitFor(`document.querySelector('#btnAgain') && getComputedStyle(document.querySelector('#overlay')).display!=='none'`, 2500)) throw new Error('victory buttons not ready')
  if (victory) await shot('85-playthrough-victory')
  const report = { pass: victory, mode: end.mode, target: path.basename(target), wallSeconds, gameSeconds: end.runTime, finalDepth: end.depth, kills: end.kills, battles: end.battles, dialogs, rewards: dialogs, sonarsUsed: sonarUsed, dashes: dashUsed, finalHp: end.hp, maxHp: end.maxHp, ownedUpgrades: end.owned, maxAwake, maxBullets, runtimeErrors: errors.length, errors: errors.slice(0, 5), timeline }
  writeFileSync(path.join(shots, 'playthrough-report.json'), JSON.stringify(report, null, 2))
  console.log('FULL PLAYTHROUGH', JSON.stringify(report))
  if (!victory) process.exitCode = 1
} catch (e) {
  console.error('PLAYTHROUGH FAILED', e.stack || e); errors.push(String(e.message || e))
  try { await releaseAll(); await shot('_playthrough-failed') } catch {}
  writeFileSync(path.join(shots, 'playthrough-report.json'), JSON.stringify({ pass: false, error: String(e.message || e), errors }, null, 2))
  process.exitCode = 1
} finally {
  try { await releaseAll() } catch {}
  ws.close()
}

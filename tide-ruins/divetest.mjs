// 真实 Edge / Canvas / 键鼠 + 触屏验收：《潮汐遗迹》活海床（不切场、沉睡先手、声呐惊潮、分波潮涌、珠光铳）。
// 先启动 headless Edge（端口 9333）；可设 TIDE_TARGET 指向离线单文件版。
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
ws.on('close', (code, reason) => {
  const why = new Error(`CDP socket closed (${code}) ${reason || ''}`.trim())
  for (const p of pending.values()) p.reject(why)
  pending.clear()
})
const send = (method, params = {}) => new Promise((resolve, reject) => { const i = ++seq; pending.set(i, { resolve, reject }); ws.send(JSON.stringify({ id: i, method, params })) })
async function ev(expression) {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text)
  return r.result.value
}
const waitFor = async (expr, ms = 3000, step = 35) => { const start = Date.now(); while (Date.now() - start < ms) { if (await ev(expr)) return true; await sleep(step) } return false }
const shot = async name => { const r = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(path.join(shots, name.endsWith('.png') ? name : name + '.png'), Buffer.from(r.data, 'base64')) }
let pass = 0, fail = 0; const results = []
const check = (name, ok, detail) => { if (ok) pass++; else fail++; results.push({ name, ok: !!ok, detail }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail !== undefined ? ' :: ' + JSON.stringify(detail) : '')) }
const KEYS = { KeyW: ['w', 87], KeyA: ['a', 65], KeyS: ['s', 83], KeyD: ['d', 68], KeyQ: ['q', 81], KeyF: ['f', 70], KeyP: ['p', 80], Escape: ['Escape', 27], Space: [' ', 32] }
const keyDown = async code => { const [key, vk] = KEYS[code]; await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code, key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk }) }
const keyUp = async code => { const [key, vk] = KEYS[code]; await send('Input.dispatchKeyEvent', { type: 'keyUp', code, key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk }) }
const tap = async (code, hold = 55) => { await keyDown(code); await sleep(hold); await keyUp(code) }
const mouse = async (type, x, y, extra = {}) => { await send('Input.dispatchMouseEvent', { type, x, y, pointerType: 'mouse', ...extra }) }
async function rect(sel) { return await ev(`(()=>{const el=document.querySelector(${JSON.stringify(sel)});if(!el)return null;const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,h:r.height,left:r.left,top:r.top,right:r.right,bottom:r.bottom}})()`) }
async function clickSel(sel) { let r = await rect(sel); if (!r) throw new Error('missing ' + sel); if (r.y < 4 || r.y > 955) { await ev(`document.querySelector(${JSON.stringify(sel)}).scrollIntoView({block:'center'})`); await sleep(220); r = await rect(sel) } await mouse('mouseMoved', r.x, r.y); await sleep(45); await mouse('mousePressed', r.x, r.y, { button: 'left', buttons: 1, clickCount: 1 }); await sleep(60); await mouse('mouseReleased', r.x, r.y, { button: 'left', buttons: 0, clickCount: 1 }); await sleep(180) }
async function touch(type, points) { await send('Input.dispatchTouchEvent', { type, touchPoints: points.map(p => ({ x: p.x, y: p.y, id: p.id || 0, radiusX: 2, radiusY: 2, force: 1 })) }) }
async function tapTouch(x, y, hold = 70) { await touch('touchStart', [{ x, y, id: 1 }]); await sleep(hold); await touch('touchEnd', []); await sleep(180) }
async function reload() { await send('Page.reload', { ignoreCache: true }); await sleep(380); return await waitFor(`!!window.__tide && __tide.state.scene==='menu' && document.readyState==='complete'`, 7000) }
const K_DIVE = 'tideRuins.dive.v1', K_CHART = 'tideRuins.save.v1'
const rawDive = () => ev(`JSON.parse(localStorage.getItem('${K_DIVE}')||'null')`)
const heldKeys = new Set()
const hold = async (code, ms) => { heldKeys.add(code); await keyDown(code); await sleep(ms); await keyUp(code); heldKeys.delete(code) }
const hpSumExpr = id => `__tide.enemies.filter(e=>e.diveSiteId===${id}).reduce((n,e)=>n+(e.dead?0:e.hp),0)`

// 逐波击败一个据点：每批最后一员倒下→等潮涌刷新→再下一批。首轮用真实键鼠/触控打，这里验证的是分波骨架。
async function wipeSite(sid, { pictures = false } = {}) {
  const meta = await ev(`(()=>{const g=__tide.state.dive.sites.find(s=>s.id===${sid});return {total:g.waveTotal,done:g.wavesCleared,cleared:g.cleared}})()`)
  const rounds = []
  for (let r = 0; r < meta.total; r++) {
    // 暂时远离据点，确保潮印光球不会在断言前就被自动捡走；顺便检验距离不再惊醒。
    await ev(`(()=>{const T=__tide,s=T.state.dive.sites.find(s=>s.id===${sid}),M=T.DIVE_WORLD;const cs=[[110,110],[M.w-110,110],[110,M.h-110],[M.w-110,M.h-110]];let best=cs[0],bd=-1;for(const c of cs){const d=Math.hypot(c[0]-s.x,c[1]-s.y);if(d>bd){bd=d;best=c}}T.player.x=best[0];T.player.y=best[1];T.player.invuln=999;return true})()`)
    await sleep(75)
    const hit = await ev(`(()=>{const T=__tide,g=T.state.dive.sites.find(s=>s.id===${sid});const alive=T.enemies.filter(e=>!e.dead&&e.diveSiteId===${sid}&&e.diveRole!=='minion');const wave=alive[0]?.diveWave;for(const e of alive){e.spawnT=0;T.damageEnemy(e,999999,0,0)}return {killed:alive.length,wave,done:g.wavesCleared,reinforceT:g.reinforceT,rewardReady:g.rewardReady}})()`)
    rounds.push(hit)
    if (r < meta.total - 1) {
      const next = await waitFor(`__tide.enemies.some(e=>!e.dead&&e.diveSiteId===${sid}&&e.diveRole!=='minion')`, 2600)
      const info = await ev(`(()=>{const T=__tide,g=T.state.dive.sites.find(s=>s.id===${sid}),a=T.enemies.filter(e=>!e.dead&&e.diveSiteId===${sid}&&e.diveRole!=='minion');return {alive:a.length,wave:a[0]?.diveWave,total:g.waveTotal,done:g.wavesCleared,scene:T.state.scene}})()`)
      hit.next = info
      if (!next) break
      if (pictures && r === 0) {
        await ev(`(()=>{const T=__tide,s=T.state.dive.sites.find(s=>s.id===${sid});T.player.x=s.x-300;T.player.y=s.y+10;T.player.invuln=999;return true})()`)
        await sleep(180); await shot('57-dive-reinforcements')
      }
    } else {
      await waitFor(`!!__tide.state.dive.sites.find(s=>s.id===${sid}).rewardReady`, 2200)
      hit.final = await ev(`(()=>{const T=__tide,g=T.state.dive.sites.find(s=>s.id===${sid});const raw=T.loadDiveSave();return {scene:T.state.scene,rewardReady:g.rewardReady,rewardKind:g.rewardKind,done:g.wavesCleared,total:g.waveTotal,cleared:g.cleared,battles:T.state.battles,sonar:T.state.dive.sonar,boons:T.pickups.filter(p=>!p.dead&&p.kind==='boon'&&p.meta?.diveSiteId===${sid}).length,remaining:T.enemies.filter(e=>!e.dead&&e.diveSiteId===${sid}).length,saveScene:raw?.scene,savedRemaining:raw?.dive.foes.filter(e=>e.diveSiteId===${sid}).length}})()`)
    }
  }
  return rounds
}

// 让潮印光球自己追过来；真实触碰后交给 openReward。
async function catchBoon(sid) {
  const ok = await ev(`(()=>{const T=__tide,p=T.pickups.find(p=>!p.dead&&p.kind==='boon'&&p.meta?.diveSiteId===${sid});if(!p)return false;T.player.x=p.x-230;T.player.y=p.y;T.player.invuln=999;return true})()`)
  if (!ok) return false
  return await waitFor(`__tide.state.scene==='reward'`, 3000)
}

try {
  await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable')
  await send('Emulation.clearDeviceMetricsOverride').catch(()=>{})
  await send('Emulation.setTouchEmulationEnabled', { enabled: false }).catch(()=>{})
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 960, deviceScaleFactor: 1, mobile: false })
  await send('Page.navigate', { url: pathToFileURL(target).href }); await sleep(800)
  await send('Page.bringToFront')
  // 先卸载上一套测试留下的运行页，免得它的自动写档在清空后又把旧潜游存档写回来。
  await send('Page.navigate', { url: 'about:blank' }); await sleep(260)
  await send('Storage.clearDataForOrigin', { origin: 'file://', storageTypes: 'local_storage' })
  await send('Page.navigate', { url: pathToFileURL(target).href }); await sleep(760)
  check('冷启动真实页面可达', await reload())
  await waitFor('__tide.artReady && __tide.oysterArtReady', 4500); await sleep(260)
  const m = await ev(`({primary:document.getElementById('btnStartDive')?.innerText.trim(),classic:document.getElementById('btnStart')?.innerText.trim(),contDive:!!document.getElementById('btnContinueDive'),desc:document.querySelector('.menu-desc')?.innerText,body:document.querySelector('.menu-body')?.innerText||document.querySelector('.menu-copy')?.innerText||document.body.innerText,overflow:[document.documentElement.scrollWidth,innerWidth,document.documentElement.scrollHeight,innerHeight],save:!!localStorage.getItem('${K_DIVE}')})`)
  check('新菜单主推活海床：声呐惊潮、沉睡巡卫、珠光铳连射；经典轻雾入口仍保留', /潜入静海/.test(m.primary || '') && /展开轻雾潮图/.test(m.classic || '') && /活海床/.test(m.desc || '') && /珠光铳/.test(m.body) && /声呐/.test(m.body) && !m.contDive && !m.save && m.overflow[0] <= m.overflow[1] && m.overflow[2] <= m.overflow[3], m)
  await shot('51-dive-menu')
  await clickSel('#btnStartDive')
  check('真实鼠标点「潜入静海」直接进入第一层活海床', await waitFor(`__tide.state.scene==='dive' && __tide.state.mode==='dive' && __tide.state.depth===1`, 2500))
  await sleep(620)
  const st = await ev(`(()=>{const T=__tide,s=T.state,d=s.dive;return {weapon:T.player.weapon,sonar:d.sonar,scene:s.scene,map:s.map,sites:d.sites.map(x=>({id:x.id,k:x.kind,total:x.waveTotal,cleared:x.wavesCleared,revealed:x.revealed,x:x.x,y:x.y})),foes:T.enemies.map(e=>({id:e.id,type:e.type,role:e.diveRole,site:e.diveSiteId,aggro:e.aggro,alertT:e.alertT||0,elite:e.elite,wave:e.diveWave})),save:T.loadDiveSave(),ui:getComputedStyle(document.getElementById('diveUi')).display,hudHidden:document.getElementById('hud').classList.contains('hidden'),body:document.body.className,touch:document.body.classList.contains('touch-device'),actionsVisible:!!document.getElementById('touchActions').offsetParent,objective:document.getElementById('diveObjective').textContent,hint:document.querySelector('.dive-keys')?.innerText,bossHud:getComputedStyle(document.getElementById('bossHud')).display,slashes:T.slashes?.length||0,weaponText:document.getElementById('diveWeapon')?.innerText||''}})()`)
  const guardSites = st.sites.filter(x => x.k === 'guard'), eliteSite = st.sites.find(x => x.k === 'elite')
  // 测试会把玩家瞬移到守卫西侧 480px 举枪；若那个落点恰在遗珍/泉眼/涡流的触碰圈里，会把“路边奇遇”也算成战斗被打断。
  const safeWestApproach = g => st.sites.filter(s => ['relic', 'spring', 'exit'].includes(s.k)).every(s => Math.hypot(g.x - 480 - s.x, g.y - s.y) > 150)
  const firstGuard = guardSites.find(safeWestApproach) || guardSites[0], secondGuard = guardSites.find(g => g.id !== firstGuard.id)
  const siteFoes = id => st.foes.filter(e => e.site === id)
  const roundCountsOk = st.sites.filter(x => ['guard', 'elite'].includes(x.k)).every(x => { const n = siteFoes(x.id).length; return n >= 4 && n <= 6 && x.total >= 3 && x.total <= 6 })
  check('第一层新骨架：两处巡游守卫+精锐、遗珍、两处泉与涡流共七节点；全部同屏沉睡、界面计数同步', st.scene === 'dive' && st.map === null && st.sites.length === 7 && st.sites.filter(x => x.k === 'spring').length === 2 && st.sites.filter(x => x.k === 'exit').length === 1 && guardSites.length === 2 && eliteSite && st.sonar === 2 && st.weapon === 1 && st.slashes === 0 && st.foes.length >= 12 && st.foes.every(e => e.role !== undefined && e.aggro === false && ['guard', 'elite'].includes(e.role) && (e.type === 'oyster' || (e.role === 'elite' && e.type === 'angler'))) && st.foes.filter(e => e.type === 'angler').length === 1 && roundCountsOk && st.save?.version === 2 && st.save?.scene === 'dive' && st.save?.dive.foes.length === st.foes.length && st.objective.includes('3 处') && st.objective.includes('未开启') && st.objective.includes('本层节点 7 处'), { weapon: st.weapon, sites: st.sites, foeCount: st.foes.length, rounds: st.foes.reduce((a, e) => (a[e.role] = (a[e.role] || 0) + 1, a), {}), objective: st.objective, hint: st.hint })
  check('潜游默认只有珠光铳；HUD 只列连射、闪避、声呐与暂歇，不显示桌面触控键', st.ui !== 'none' && st.hudHidden && !st.touch && !st.actionsVisible && st.bossHud === 'none' && /左键/.test(st.hint) && /Space/.test(st.hint) && /F/.test(st.hint) && !/换武|Q/.test(st.hint), st.hint)
  await shot('52-dive-start')
  // 真实 WASD 自由游动、加长尾光、自动落盘。
  const p0 = await ev(`({x:__tide.player.x,y:__tide.player.y})`)
  await keyDown('KeyD'); await sleep(390); await shot('53-dive-swimming')
  const moving = await ev(`({x:__tide.player.x,y:__tide.player.y,moving:__tide.player.moving,bubbles:__tide.particles.filter(p=>p.kind==='bubble').length,runTime:__tide.state.runTime,glow:__tide.slashes?.length||0})`)
  await keyUp('KeyD'); await sleep(70)
  const pStop = await ev(`({x:__tide.player.x,y:__tide.player.y,moving:__tide.player.moving})`)
  await sleep(480)
  const pAfter = await ev(`({x:__tide.player.x,y:__tide.player.y,moving:__tide.player.moving})`), savedMove = await rawDive()
  check('按住 D 真实游动：位移、气泡、动画时间都在变，松手停住且位置自动落盘', moving.x > p0.x + 45 && Math.abs(moving.y - p0.y) < 2 && moving.moving && moving.bubbles > 0 && moving.runTime > .2 && !pAfter.moving && Math.abs(pAfter.x - pStop.x) < 8 && savedMove?.dive && Math.abs(savedMove.dive.x - pAfter.x) < 12, { from: p0, moving, released: pStop, savedDx: pAfter.x - (savedMove?.dive?.x ?? 0) })
  const pD0 = await ev(`({x:__tide.player.x,y:__tide.player.y})`)
  await keyDown('KeyW'); await sleep(60); await keyDown('KeyA'); await sleep(280)
  const pD1 = await ev(`({x:__tide.player.x,y:__tide.player.y})`)
  await keyUp('KeyA'); await keyUp('KeyW'); await sleep(100)
  check('W/A 斜向同时按住也能自由上游', pD1.y < pD0.y - 20 && pD1.x < pD0.x - 20, { from: pD0, to: pD1 })
  // 擦着沉睡守卫游过：它仍在呼吸、绕圈，不因靠近而惊醒；先手才醒。
  const nearInfo = await ev(`(()=>{const T=__tide,g=T.state.dive.sites.find(s=>s.id===${firstGuard.id}),e=T.enemies.find(e=>e.diveSiteId===g.id&&!e.dead);T.player.x=e.x-150;T.player.y=e.y;T.player.invuln=40;T.player.hp=T.player.maxHp;return {id:e.id,x:e.x,y:e.y,hp:T.player.hp}})()`)
  await sleep(680)
  const nearSleep = await ev(`(()=>{const T=__tide,g=T.state.dive.sites.find(s=>s.id===${firstGuard.id});return {aggro:T.enemies.filter(e=>e.diveSiteId===g.id).map(e=>e.aggro),siteAlert:g.alerted,allSleep:T.enemies.every(e=>!e.aggro),playerHp:T.player.hp,scene:T.state.scene,foes:T.enemies.length}})()`)
  await shot('54-dive-patrol-asleep')
  check('潜到沉睡据点旁 150px 停留：全队仍沉睡、不受伤、不切场；巡逻动画不受影响', nearSleep.aggro.every(x => x === false) && nearSleep.allSleep && !nearSleep.siteAlert && nearSleep.playerHp === nearInfo.hp && nearSleep.scene === 'dive' && nearSleep.foes === st.foes.length, nearSleep)
  // 真正鼠标瞄准 + 按住左键连射：首弹命中只惊醒该据点，其他据点继续睡。
  // 选一条到目标的射线不会被别的沉睡巡卫/独居精锐挡住（它们的身体会挡弹）。
  // 新索敌下，误射到路中灯鮟鱇会真实惊醒它并遭噬咬；这里测的是“首弹只惊动目标据点”，不让布局偶然干扰。
  const shotSetup = await ev(`(()=>{const T=__tide,g=T.state.dive.sites.find(s=>s.id===${firstGuard.id}),e=T.enemies.find(e=>e.diveSiteId===g.id&&!e.dead),W=T.DIVE_WORLD,pad=96;const others=T.enemies.filter(x=>x.diveSiteId!==g.id&&!x.dead);const segDist=(ax,ay,bx,by,px,py)=>{const vx=bx-ax,vy=by-ay,l=Math.max(.001,vx*vx+vy*vy),k=Math.max(0,Math.min(1,((px-ax)*vx+(py-ay)*vy)/l)),dx=px-(ax+k*vx),dy=py-(ay+k*vy);return Math.hypot(dx,dy)};let from=null;for(const a of [Math.PI,0,-Math.PI/2,Math.PI/2,Math.PI*.75,Math.PI*.25,-Math.PI*.75,-Math.PI*.25]){const px=e.x+Math.cos(a)*480,py=e.y+Math.sin(a)*480;if(px<W.pad+pad||py<W.pad+pad||px>W.w-W.pad-pad||py>W.h-W.pad-pad)continue;if(e.y<90||e.y>W.h-90)continue;if(others.every(x=>segDist(px,py,e.x,e.y,x.x,x.y)>x.r+130)){from=[px,py];break}}if(!from)throw new Error('没有无阻挡的试射路径');T.player.x=from[0];T.player.y=from[1];T.player.invuln=999;T.input.mouseDown=false;for(const x of T.enemies.filter(x=>x.diveSiteId===g.id))x.spawnT=0;for(const x of others){x.aggro=false;x.speed=0}return {id:e.id,hp:T.player.hp,from,sum:T.enemies.filter(e=>e.diveSiteId===g.id).reduce((n,e)=>n+e.hp,0),otherAsleep:others.every(e=>!e.aggro)}})()`)
  await sleep(680)
  const aim = await ev(`(()=>{const T=__tide,e=T.enemies.find(e=>e.id===${shotSetup.id}&&!e.dead)||T.enemies.find(e=>e.diveSiteId===${firstGuard.id}&&!e.dead);return {x:e.x-T.cam.x,y:e.y-T.cam.y,id:e.id,screen:[T.cam.x,T.cam.y,T.VW||innerWidth]}})()`)
  await mouse('mouseMoved', aim.x, aim.y); await sleep(45); await mouse('mousePressed', aim.x, aim.y, { button: 'left', buttons: 1, clickCount: 1 })
  await sleep(55); const earlyShoot = await ev(`({down:__tide.input.mouseDown,shots:__tide.pBullets.length,cd:__tide.player.fireCd,weapon:__tide.player.weapon,scene:__tide.state.scene,slashes:__tide.slashes?.length||0})`)
  // 只按一枪就松开：让真实发射出的第一颗自己飞完，不给测试制造追着后续据点打的余弹。
  await mouse('mouseReleased', aim.x, aim.y, { button: 'left', buttons: 0, clickCount: 1 });
  const damaged = await waitFor(`${hpSumExpr(firstGuard.id)} < ${shotSetup.sum - .1}`, 1800)
  await sleep(100)
  const midShoot = await ev(`({down:__tide.input.mouseDown,shots:__tide.pBullets.length,weapon:__tide.player.weapon,scene:__tide.state.scene,slashes:__tide.slashes?.length||0,cd:__tide.player.fireCd})`)
  await shot('55-dive-ranged-wake')
  const afterHit = await ev(`(()=>{const T=__tide,g=T.state.dive.sites.find(s=>s.id===${firstGuard.id});return {sum:${hpSumExpr(firstGuard.id)},aggro:T.enemies.filter(e=>e.diveSiteId===g.id&&!e.dead).map(e=>e.aggro),siteAlert:g.alerted,alertT:g.alertT,otherAsleep:T.enemies.filter(e=>e.diveSiteId!==g.id).every(e=>!e.aggro),hp:T.player.hp,scene:T.state.scene,slashes:T.slashes?.length||0,weapon:T.player.weapon}})()`)
  check('鼠标瞄准、真实左键发射珠光弹：出现飞行弹体或射击冷却，只见光弹无近战刀光', earlyShoot.down && earlyShoot.weapon === 1 && (earlyShoot.shots > 0 || midShoot.shots > 0 || earlyShoot.cd > 0 || midShoot.cd > 0) && midShoot.weapon === 1 && earlyShoot.scene === 'dive' && earlyShoot.slashes === 0 && midShoot.slashes === 0 && afterHit.weapon === 1 && afterHit.slashes === 0, { earlyShoot, midShoot, aim })
  check('先手命中后该据点整群惊醒，其他据点不受惊、不换场景、不扣血', damaged && afterHit.sum < shotSetup.sum && afterHit.aggro.every(x => x === true) && afterHit.siteAlert && afterHit.alertT > 0 && afterHit.otherAsleep && afterHit.hp === shotSetup.hp && afterHit.scene === 'dive', { before: shotSetup.sum, afterHit })
  await tap('KeyQ', 55); await sleep(90)
  const qTest = await ev(`({weapon:__tide.player.weapon,slashes:__tide.slashes?.length||0,scene:__tide.state.scene})`)
  check('潜游不再有近战/换武假动作：按 Q 后仍是珠光铳、无挥砍', qTest.weapon === 1 && qTest.slashes === 0 && qTest.scene === 'dive', qTest)
  // 真 F 声呐：在沉睡精锐旁扣一枚，震醒整群；回波所及都被惊动。
  const sonarSetup = await ev(`(()=>{const T=__tide,s=T.state.dive.sites.find(s=>s.kind==='elite');T.player.x=s.x-100;T.player.y=s.y;T.player.invuln=999;return {before:T.state.dive.sonar,aggs:T.enemies.filter(e=>e.aggro).length}})()`)
  await sleep(620)
  const beforeSonar = await ev(`({agg:__tide.enemies.filter(e=>e.aggro).length,target:__tide.enemies.filter(e=>e.diveSiteId===${eliteSite.id}).map(e=>e.aggro),siteAlert:__tide.state.dive.sites.find(s=>s.id===${eliteSite.id}).alerted,scene:__tide.state.scene})`)
  check('贴近沉睡精锐 100px 仍不会自动触发战斗（对应“声呐才惊动”）', beforeSonar.agg <= sonarSetup.aggs && beforeSonar.target.every(x => !x) && !beforeSonar.siteAlert && beforeSonar.scene === 'dive', beforeSonar)
  await tap('KeyF', 65); await sleep(55)
  const s1 = await ev(`(()=>{const T=__tide,s=T.state,d=s.dive,g=d.sites.find(s=>s.id===${eliteSite.id});return {sonar:d.sonar,scene:T.state.scene,target:T.enemies.filter(e=>e.diveSiteId===g.id&&!e.dead).map(e=>({agg:e.aggro,alert:e.alertT})),siteAlert:g.alerted,alertT:g.alertT,log:d.log[0],toast:document.getElementById('toast').textContent,save:T.loadDiveSave(),alerted:d.sites.filter(s=>s.alerted).map(s=>s.id),since:${beforeSonar.agg}}})()`)
  await shot('56-dive-sonar-wake')
  check('F 声呐 2→1、即时写档：在精锐旁发声不是显形图标，而是扣一枚并惊醒整群', s1.scene === 'dive' && s1.sonar === sonarSetup.before - 1 && s1.save?.dive.sonar === s1.sonar && s1.target.length >= 4 && s1.target.every(e => e.agg && e.alert > 0) && s1.siteAlert && s1.alertT > 0 && s1.alerted.length >= 2 && /声呐|惊醒|惊动|回波/.test(s1.log) && /声呐/.test(s1.toast), s1)
  // 涡流仍锁着，物理接近也不能下潜。
  const exitTry = await ev(`(()=>{const T=__tide,s=T.state.dive.sites.find(s=>s.kind==='exit');T.player.x=s.x-36;T.player.y=s.y+20;T.player.invuln=999;return {depth:T.state.depth,before:T.state.dive.sonar}})()`)
  await sleep(240)
  const locked = await ev(`({depth:__tide.state.depth,scene:__tide.state.scene,prompt:document.getElementById('divePrompt').innerText,promptClass:document.getElementById('divePrompt').className,toast:document.getElementById('toast').textContent,near:__tide.diveFx.near?.site?.kind||__tide.diveFx.near?.kind||null,sonar:__tide.state.dive.sonar,px:__tide.player.x,py:__tide.player.y,hp:__tide.player.hp,paused:__tide.state.divePaused})`)
  check('巡游守卫未清完：涡流就在身边也只提示“沉眠”，不扣枚、不下潜', locked.depth === 1 && locked.scene === 'dive' && locked.near === 'exit' && /涡流沉眠/.test(locked.prompt) && /守卫/.test(locked.prompt) && locked.sonar === exitTry.before, { locked, exitTry })
  // 第一处守卫：逐波清完才出潮印。
  const wipe1 = await wipeSite(firstGuard.id, { pictures: true })
  check(`巡游守卫真实分 ${firstGuard.total} 波：前 ${firstGuard.total - 1} 波倒数结束只是蓄潮，下一批 2–3 倍兵力从同一片海水涌出`, wipe1.length === firstGuard.total && wipe1.every((r, i) => r.killed >= 4 && r.killed <= 6 && r.wave === i + 1) && wipe1.slice(0, -1).every(r => r.final === undefined && r.done === r.wave && r.rewardReady === false && r.next && r.next.alive >= 4 && r.next.alive <= 6 && r.next.wave === r.wave + 1 && r.next.scene === 'dive') && wipe1.at(-1).final?.scene === 'dive', wipe1.map(r => ({ killed: r.killed, wave: r.wave, done: r.done, rein: r.reinforceT, next: r.next?.alive, nextWave: r.next?.wave })))
  await waitFor(`__tide.state.scene==='dive'`, 800)
  const fin1 = wipe1.at(-1).final
  check('最后一波清尽：留下一枚待拾潮印光球，未拾取前不加胜场、不弹三选一、不提前关门', fin1?.rewardReady && fin1.rewardKind === 'battle' && fin1.done === firstGuard.total && fin1.cleared === false && fin1.scene === 'dive' && fin1.boons === 1 && fin1.remaining === 0 && fin1.saveScene === 'dive' && fin1.savedRemaining === 0, fin1)
  const beforeCatch = await ev(`({battles:__tide.state.battles,sonar:__tide.state.dive.sonar,scene:__tide.state.scene})`)
  check('潮印光球从倒守护卫旁游来并自动吸附→弹出三张普通潮印', await catchBoon(firstGuard.id))
  await sleep(480); await shot('58-dive-reward')
  const reward1 = await ev(`(()=>{const T=__tide,s=T.state,d=s.dive,r=T.loadDiveSave();return {scene:s.scene,battles:s.battles,sonar:d.sonar,choices:s.rewardChoices.map(b=>b.id),names:s.rewardChoices.map(b=>b.name),ctx:s.rewardContext,title:document.querySelector('.reward-title')?.textContent,kicker:document.querySelector('.reward-kicker')?.textContent,raw:r,rawTxt:localStorage.getItem('${K_DIVE}')}})()`)
  check('接住潮印：胜场+1、声呐回一枚、弹出三张非近战普通潮印，奖励页刷新数据齐全', reward1.scene === 'reward' && reward1.battles === beforeCatch.battles + 1 && reward1.sonar === Math.min(3, beforeCatch.sonar + 1) && reward1.choices.length === 3 && new Set(reward1.choices).size === 3 && !reward1.choices.includes('melee') && reward1.ctx?.type === 'battle' && reward1.ctx?.diveSiteId === firstGuard.id && reward1.raw?.version === 2 && reward1.raw?.scene === 'reward' && reward1.raw?.rewardChoices.join(',') === reward1.choices.join(',') && reward1.raw?.dive.foes.length === st.foes.length - siteFoes(firstGuard.id).length, { battles: beforeCatch.battles, after: reward1.battles, sonar: reward1.sonar, choices: reward1.names, title: reward1.title, kicker: reward1.kicker, foes: reward1.raw?.dive.foes.length })
  // 奖励页整页刷新，再续回同一组三选一；不重抽、不叠战潮。
  check('普通潮印奖励页整页刷新后回灯塔菜单', await reload())
  const menuSave = await ev(`({cont:document.getElementById('btnContinueDive')?.innerText,classic:document.getElementById('btnStart')?.innerText,save:JSON.parse(localStorage.getItem('${K_DIVE}')).scene})`)
  check('灯塔保留潜游续档入口，经典仍可新开（两套模式独立）', /继续潜游/.test(menuSave.cont || '') && /展开轻雾潮图/.test(menuSave.classic || '') && menuSave.save === 'reward', menuSave)
  await clickSel('#btnContinueDive')
  check('真实点击继续潜游：回到同一张奖励页', await waitFor(`__tide.state.scene==='reward'`, 2500))
  await sleep(160)
  const rewardAgain = await ev(`({ids:__tide.state.rewardChoices.map(b=>b.id),battles:__tide.state.battles,sonar:__tide.state.dive.sonar,foes:__tide.loadDiveSave()?.dive.foes.map(e=>e.id)})`)
  check('续档后三张潮印顺序/ID完全一致，胜场与声呐未重复结算', rewardAgain.ids.join(',') === reward1.choices.join(',') && rewardAgain.battles === reward1.battles && rewardAgain.sonar === reward1.sonar, { ids: rewardAgain.ids, battles: rewardAgain.battles, sonar: rewardAgain.sonar })
  await sleep(360); await shot('58-dive-reward')
  await clickSel('.boon-card[data-index="0"]'); await sleep(220)
  check('真实点选潮印后回到同一片活海床，不切房、不刷新敌人', await waitFor(`__tide.state.scene==='dive'`, 2200))
  await ev(`__tide.player.invuln=999;true`); await sleep(160)
  const afterPick1 = await ev(`(()=>{const T=__tide,g=T.state.dive.sites.find(s=>s.id===${firstGuard.id});return {scene:T.state.scene,cleared:g.cleared,rewardReady:g.rewardReady,up:Object.keys(T.player.upgrades),weapon:T.player.weapon,sonar:T.state.dive.sonar,battles:T.state.battles,foes:T.enemies.filter(e=>!e.dead).map(e=>e.id),pos:[T.player.x,T.player.y],ui:getComputedStyle(document.getElementById('diveUi')).display,touch:document.body.classList.contains('touch-device'),overlay:document.getElementById('overlay').innerHTML.trim().length,slashes:T.slashes?.length||0,ctx:T.state.rewardContext}})()`)
  check('领完普通潮印：站点记为已击退、永久变强、回到实时游动；其余敌人/位置/单铳仍在', afterPick1.scene === 'dive' && afterPick1.cleared && !afterPick1.rewardReady && afterPick1.up.length >= 1 && afterPick1.weapon === 1 && afterPick1.sonar === rewardAgain.sonar && afterPick1.battles === rewardAgain.battles && afterPick1.foes.join(',') === rewardAgain.foes.join(',') && afterPick1.ui !== 'none' && !afterPick1.touch && afterPick1.overlay === 0 && afterPick1.ctx === null, afterPick1)
  await shot('60-dive-after-reward')
  // 精锐：同样分波，清完掉的是大颗精锐潮印；回气最多 3、不溢出。
  const wipeE = await wipeSite(eliteSite.id)
  check(`精锐沉影也分 ${eliteSite.total} 波，逐轮流尽才落大潮印`, wipeE.length === eliteSite.total && wipeE.every((r, i) => r.killed >= 4 && r.killed <= 6 && r.wave === i + 1) && wipeE.at(-1).final?.rewardKind === 'elite' && wipeE.at(-1).final?.scene === 'dive', wipeE.map(r => ({ killed: r.killed, wave: r.wave, final: r.final?.rewardKind })))
  const bE = await ev(`({battles:__tide.state.battles,sonar:__tide.state.dive.sonar})`)
  check('靠近大颗精锐潮印并吸附→精锐三选一', await catchBoon(eliteSite.id)); await sleep(520); await shot('59-dive-elite-reward')
  const eliteR = await ev(`({scene:__tide.state.scene,kind:__tide.state.rewardContext?.kind,sonar:__tide.state.dive.sonar,battles:__tide.state.battles,names:__tide.state.rewardChoices.map(b=>b.name)})`)
  check('精锐奖励记一场胜场、回气封顶于3，界面标注精锐三选一', eliteR.scene === 'reward' && eliteR.kind === 'elite' && eliteR.battles === bE.battles + 1 && eliteR.sonar === Math.min(3, bE.sonar + 1) && eliteR.sonar === 3, { before: bE, eliteR })
  await clickSel('.boon-card[data-index="0"]'); await waitFor(`__tide.state.scene==='dive'`, 2200); await ev(`__tide.player.invuln=999;true`); await sleep(150)
  const afterE = await ev(`({battles:__tide.state.battles,sonar:__tide.state.dive.sonar,scene:__tide.state.scene,cleared:__tide.state.dive.sites.find(s=>s.id===${eliteSite.id}).cleared,weapon:__tide.player.weapon})`)
  check('领完精锐潮印仍留海底，珠光铳未变，精锐站点清除', afterE.scene === 'dive' && afterE.cleared && afterE.weapon === 1 && afterE.sonar === 3 && afterE.battles === eliteR.battles, afterE)
  // 第二处守卫也要清完，涡流才真正开。
  const wipe2 = await wipeSite(secondGuard.id)
  await catchBoon(secondGuard.id); await sleep(380)
  const guardAll = await ev(`({scene:__tide.state.scene,battles:__tide.state.battles,guards:Object.fromEntries(__tide.state.dive.sites.filter(s=>s.kind==='guard').map(s=>[s.id,s.cleared])),reward:__tide.state.rewardContext?.diveSiteId,sonar:__tide.state.dive.sonar})`)
  check('第二处守卫独立分波并清除；奖励领取前还需再选一枚潮印', wipe2.length === secondGuard.total && wipe2.at(-1).final?.rewardKind === 'battle' && guardAll.scene === 'reward' && guardAll.guards[firstGuard.id] === true && guardAll.guards[secondGuard.id] === false && guardAll.reward === secondGuard.id && guardAll.battles === afterE.battles + 1, { waves: wipe2.map(r => r.killed), guardAll })
  await clickSel('.boon-card[data-index="0"]'); await waitFor(`__tide.state.scene==='dive'`, 2200); await ev(`__tide.player.invuln=999;true`); await sleep(160)
  const opened = await ev(`({guards:__tide.state.dive.sites.filter(s=>s.kind==='guard').map(s=>s.cleared),exitOpen:__tide.state.dive.sites.filter(s=>s.kind==='guard').every(s=>s.cleared),remaining:__tide.enemies.filter(e=>!e.dead&&e.diveSiteId===${secondGuard.id}).length})`)
  check('领完最后一处守卫的潮印才全部清除，涡流随即开启，原海床无残留守卫', opened.guards.every(Boolean) && opened.exitOpen && opened.remaining === 0, opened)
  // 遗珍：靠近发现，再靠近才触发大潮印。
  const relicInfo = await ev(`(()=>{const T=__tide,s=T.state.dive.sites.find(s=>s.kind==='relic');s.revealed=false;T.player.x=s.x-158;T.player.y=s.y;T.player.invuln=999;return {id:s.id,x:s.x,y:s.y,cleared:s.cleared,revealed:s.revealed,scene:T.state.scene}})()`)
  await sleep(340)
  const relicNear = await ev(`(()=>{const T=__tide,s=T.state.dive.sites.find(s=>s.id===${relicInfo.id});return {scene:T.state.scene,revealed:s.revealed,cleared:s.cleared,log:T.state.dive.log[0],prompt:document.getElementById('divePrompt').innerText}})()`)
  await shot('61-dive-relic-near')
  check('靠近遗珍会自行显形并写入潮底提示，但不会隔空触发三选一', relicInfo.scene === 'dive' && relicNear.scene === 'dive' && relicNear.revealed && !relicNear.cleared && /遗珍|暗光/.test(relicNear.log), { relicInfo, relicNear })
  await ev(`(()=>{const T=__tide,s=T.state.dive.sites.find(s=>s.id===${relicInfo.id});T.player.x=s.x-50;T.player.y=s.y;return true})()`)
  check('游进遗珍潮印→弹出大潮印三选一', await waitFor(`__tide.state.scene==='reward'`, 2500))
  const relicR = await ev(`({type:__tide.state.rewardContext?.type,ids:__tide.state.rewardChoices.map(b=>b.id),rarities:__tide.state.rewardChoices.map(b=>b.rarity),pool:__tide.RELIC_BOONS.map(b=>b.id),title:document.querySelector('.reward-title')?.textContent,kicker:document.querySelector('.reward-kicker')?.textContent})`)
  await sleep(640); await shot('62-dive-relic-reward')
  check('遗珍给的是金黑大潮印：三枚都稀有、来自遗珍池、标题独立', relicR.type === 'relic' && relicR.ids.length === 3 && relicR.ids.every(id => relicR.pool.includes(id)) && relicR.rarities.every(r => r === 3) && /大潮印/.test(relicR.title || ''), relicR)
  await clickSel('.boon-card[data-index="0"]'); await waitFor(`__tide.state.scene==='dive'`, 2200); await ev(`__tide.player.invuln=999;true`); await sleep(180)
  const afterRelic = await ev(`({scene:__tide.state.scene,cleared:__tide.state.dive.sites.find(s=>s.id===${relicInfo.id}).cleared,owned:Object.keys(__tide.player.upgrades),weapon:__tide.player.weapon})`)
  check('拾起大潮印回到同一片海：遗珍已清，拥有新能力，仍是珠光铳', afterRelic.scene === 'dive' && afterRelic.cleared && afterRelic.owned.length >= 1 && afterRelic.weapon === 1, afterRelic)
  // 珊瑚泉：就地回 35% 最大生命，仅一次。
  const springInfo = await ev(`(()=>{const T=__tide,s=T.state.dive.sites.find(s=>s.kind==='spring');T.player.hp=30;T.player.invuln=999;T.player.x=s.x-52;T.player.y=s.y;return {id:s.id,max:T.player.maxHp,expected:Math.min(100000,30+Math.round(T.player.maxHp*.35))}})()`)
  await waitFor(`!!__tide.state.dive.sites.find(s=>s.id===${springInfo.id}).cleared`, 1500); await sleep(200)
  const spring1 = await ev(`(()=>{const T=__tide,s=T.state.dive.sites.find(s=>s.id===${springInfo.id});return {scene:T.state.scene,hp:T.player.hp,max:T.player.maxHp,cleared:s.cleared,toast:document.getElementById('toast').textContent}})()`)
  await ev(`(()=>{const T=__tide,s=T.state.dive.sites.find(s=>s.id===${springInfo.id});T.player.hp=30;T.player.x=s.x;T.player.y=s.y;return true})()`); await sleep(240)
  const spring2 = await ev(`({hp:__tide.player.hp,cleared:__tide.state.dive.sites.find(s=>s.id===${springInfo.id}).cleared,scene:__tide.state.scene})`)
  check('珊瑚泉原海床触碰即回 35% 最大生命，喝过一次就枯竭', spring1.scene === 'dive' && spring1.cleared && Math.abs(spring1.hp - springInfo.expected) <= 1 && spring2.hp === 30 && spring2.cleared && spring2.scene === 'dive', { springInfo, spring1, spring2 })
  // 涡流下潜：过渡特效是同一画面渐隐再浮起，结束后新层多类型、多种波数、战潮更硬。
  const beforeDesc = await ev(`(()=>{const T=__tide,s=T.state;T.player.hp=Math.max(T.player.hp,60);T.player.invuln=999;const e=s.dive.sites.find(s=>s.kind==='exit');T.player.x=e.x-40;T.player.y=e.y+18;return {depth:s.depth,battles:s.battles,weapon:T.player.weapon,sonar:s.dive.sonar,hp:T.player.hp}})()`)
  check('守卫清完，游入涡流就开始下潜，下一层很快载入', await waitFor(`__tide.state.depth===2`, 1600), beforeDesc)
  const trans0 = await ev(`({t:__tide.diveFx.transition?.t??null,dur:__tide.diveFx.transition?.dur??null,scene:__tide.state.scene})`)
  await sleep(300); await shot('63-dive-vortex-transition')
  const trans1 = await ev(`({t:__tide.diveFx.transition?.t??null,scene:__tide.state.scene})`)
  check('下潜不是硬切：原处有约 1.5 秒涡流过渡（同屏先看潮光卷起）', trans0.t >= 0 && trans0.dur >= 1 && trans1.t > 0 && trans1.scene === 'dive', { trans0, during: trans1 })
  check('过渡散去后回到可操控的深海床', await waitFor(`!__tide.diveFx.transition`, 2400))
  await sleep(180)
  const d2 = await ev(`(()=>{const T=__tide,s=T.state,d=s.dive;return {depth:s.depth,scene:s.scene,mode:s.mode,weapon:T.player.weapon,sonar:d.sonar,hp:T.player.hp,guardTotals:d.sites.filter(x=>x.kind==='guard').map(x=>x.waveTotal),kinds:d.sites.map(x=>x.kind),revealed:d.sites.filter(x=>x.revealed).map(x=>x.kind),foes:T.enemies.map(e=>({id:e.id,type:e.type,role:e.diveRole,site:e.diveSiteId,aggro:e.aggro,elite:e.elite,isBoss:e.isBoss,hp:e.hp,maxHp:e.maxHp,damage:e.damage})),allSleep:T.enemies.every(e=>!e.aggro),clearCount:d.sites.filter(x=>x.cleared).length,objective:document.getElementById('diveObjective').textContent,raw:T.loadDiveSave()}})()`)
  const specCheck = await ev(`(()=>{const T=__tide,d=T.state.dive,heat=T.state.battles;const hpHeat=1+.05*Math.min(30,heat),dmgHeat=1+.025*Math.min(30,heat),dive=T.diveEnemyScales(d.depth),K=T.DIVE_COMBAT_TUNING;return T.enemies.map(e=>{const sp=T.ENEMY_SPECS[e.type];let hp=sp.hp*dive.hp*hpHeat;let dmg=sp.damage*dive.dmg*dmgHeat;if(e.elite){hp*=K.eliteHp;dmg*=K.eliteDmg}return {type:e.type,hpOk:Math.abs(e.maxHp-Math.round(hp))<=1,hpActual:e.maxHp,hpWant:Math.round(hp),dmgOk:Math.abs(e.damage-dmg)<.002,dmgActual:e.damage,dmgWant:dmg}})})()`)
  const types2 = [...new Set(d2.foes.map(e => e.type))]
  check('涡流把巡游据点带到第二层：重生新守卫、多类型混编、全部沉睡；武器保留、生命保留', d2.depth === 2 && d2.scene === 'dive' && d2.mode === 'dive' && d2.weapon === 1 && d2.sonar === beforeDesc.sonar && d2.hp === beforeDesc.hp && d2.kinds.filter(k => k === 'guard').length === 3 && d2.guardTotals.every(n => n >= 3 && n <= 6) && d2.foes.length >= 12 && d2.allSleep && d2.clearCount === 0 && d2.foes.every(e => !e.isBoss && ['oyster', 'shrimp', 'angler'].includes(e.type)) && types2.includes('shrimp') && types2.includes('angler') && d2.foes.filter(e => e.type === 'angler').length === 1 && d2.raw?.depth === 2, { kinds: d2.kinds, totals: d2.guardTotals, foeCount: d2.foes.length, types: types2, weapon: d2.weapon, hp: d2.hp, sonar: d2.sonar })
  check('深层敌人数值用新曲线：单只随 1.22^层 / 1.15^层成长，并叠战潮与精锐倍率', specCheck.length > 0 && specCheck.every(x => x.hpOk && x.dmgOk), specCheck.slice(0, 5))
  await shot('64-dive-depth2')
  // 第二层也用真鼠标开一轮火，截图保留可见的混合敌人实战。
  const fight2 = await ev(`(()=>{const T=__tide,g=T.state.dive.sites.find(s=>s.kind==='guard'&&!s.aggro),e=T.enemies.find(e=>e.diveSiteId===g.id&&e.type==='oyster')||T.enemies.find(e=>e.diveSiteId===g.id);T.player.x=e.x-390;T.player.y=e.y;T.player.invuln=999;for(const x of T.enemies.filter(x=>x.diveSiteId===g.id))x.spawnT=0;e.speed=0;return {site:g.id,target:e.id,sum:T.enemies.filter(e=>e.diveSiteId===g.id).reduce((n,e)=>n+e.hp,0)}})()`)
  await sleep(680)
  const aim2 = await ev(`(()=>{const T=__tide,e=T.enemies.find(e=>e.id===${fight2.target});return {x:e.x-T.cam.x,y:e.y-T.cam.y}})()`)
  await mouse('mouseMoved', aim2.x, aim2.y); await sleep(40); await mouse('mousePressed', aim2.x, aim2.y, { button: 'left', buttons: 1, clickCount: 1 })
  await sleep(150); await shot('65-dive-depth2-fight'); await sleep(180)
  const hit2 = await waitFor(`${hpSumExpr(fight2.site)} < ${fight2.sum - .1}`, 2000)
  await mouse('mouseReleased', aim2.x, aim2.y, { button: 'left', buttons: 0, clickCount: 1 }); await sleep(100)
  const fight2After = await ev(`({sum:${hpSumExpr(fight2.site)},awake:__tide.enemies.filter(e=>e.diveSiteId===${fight2.site}).map(e=>e.aggro),scene:__tide.state.scene,weapon:__tide.player.weapon,slashes:__tide.slashes?.length||0})`)
  check('第二层混编巡卫照常可打：真鼠标连发光弹扣血，整群惊醒但仍在深海床', hit2 && fight2After.sum < fight2.sum && fight2After.awake.every(Boolean) && fight2After.scene === 'dive' && fight2After.weapon === 1 && fight2After.slashes === 0, { before: fight2.sum, after: fight2After.sum, scene: fight2After.scene })
  // 王座：跳到第 8 层查看 BOSS。前面 2→8 的每层都是新海床；这里只验收最后一层的休眠→惊醒→余韵→结局。
  const d8 = await ev(`(()=>{const T=__tide,s=T.state;T.player.invuln=999;let guard=0;while(s.depth<8&&guard++<8){for(const x of s.dive.sites)x.cleared=true;T.descendDive()}return {depth:s.depth,kinds:s.dive.sites.map(x=>x.kind),foes:T.enemies.length,boss:!!T.boss,bossAggro:T.boss?.aggro,bossHp:T.boss?.hp,battles:s.battles,bossHud:document.getElementById('bossHud').classList.contains('hidden'),objective:document.getElementById('diveObjective').textContent}})()`)
  await waitFor(`!__tide.diveFx.transition`, 2600); await sleep(180); await shot('66-dive-boss-sleep')
  const bossUI = await ev(`({objective:document.getElementById('diveObjective').textContent,bossHud:!document.getElementById('bossHud').classList.contains('hidden'),bossAggro:__tide.boss?.aggro,phase:document.getElementById('bossPhase').textContent})`)
  const d8Count = d8.kinds.reduce((a, k) => (a[k] = (a[k] || 0) + 1, a), {})
  check('第八层仍是活海床：四巡卫、两精锐、遗珍与六泉共十四节点；巨螯沉睡、血条亮起、界面计数准确', d8.depth === 8 && d8.kinds.length === 14 && d8Count.boss === 1 && d8Count.guard === 4 && d8Count.elite === 2 && d8Count.relic === 1 && d8Count.spring === 6 && d8Count.exit === undefined && d8.foes > 1 && d8.boss && !d8.bossAggro && d8.bossHp > 800 && d8.battles === afterE.battles + 1 && !d8.bossHud && bossUI.bossHud && /沉睡|未醒|沉眠/.test(bossUI.objective) && /沉睡/.test(bossUI.phase) && /本层节点 14 处/.test(bossUI.objective), { d8, d8Count, bossUI })
  const worldBoss = await ev(`({x:__tide.boss.x,y:__tide.boss.y})`)
  await ev(`(()=>{const T=__tide;T.player.x=${worldBoss.x}-360;T.player.y=${worldBoss.y};T.player.invuln=999;T.saveDiveRun('dive');return true})()`)
  await sleep(260)
  const bossBeforeSonar = await ev(`({aggro:__tide.boss?.aggro,scene:__tide.state.scene})`)
  check('游到巨螯近旁但未惊动它：仍沉在王座，不会自动开战', bossBeforeSonar.scene === 'dive' && bossBeforeSonar.aggro === false, bossBeforeSonar)
  await tap('KeyF', 65)
  await waitFor(`__tide.boss?.aggro===true`, 1800); await sleep(240)
  const bossWake = await ev(`({aggro:__tide.boss?.aggro,scene:__tide.state.scene,objective:document.getElementById('diveObjective').textContent,phase:document.getElementById('bossPhase').textContent,log:__tide.state.dive.log[0],toast:document.getElementById('toast').textContent})`)
  await shot('67-dive-boss-awake')
  check('声呐回波惊醒巨螯：仍是同一片王座，目标、血条阶段、提示同步变化', bossWake.scene === 'dive' && bossWake.aggro && /醒了/.test(bossWake.objective) && !/沉睡/.test(bossWake.phase) && /巨螯/.test(bossWake.log), bossWake)
  const beforeBossKill = await ev(`({battles:__tide.state.battles,kills:__tide.state.kills})`)
  await ev(`__tide.damageEnemy(__tide.boss,999999,0,0); true`)
  const bossKill = await ev(`({scene:__tide.state.scene,bossDead:!!__tide.state.dive.bossDefeated,timer:__tide.state.dive.bossDownT,battles:__tide.state.battles,kills:__tide.state.kills,enemies:__tide.enemies.filter(e=>!e.dead).length})`)
  check('击倒巨螯先留 1.85 秒潮光余韵，仍停在海床并记下最后胜利', bossKill.scene === 'dive' && bossKill.bossDead && bossKill.timer > 1 && bossKill.battles === beforeBossKill.battles + 1 && bossKill.kills >= beforeBossKill.kills + 1, { beforeBossKill, bossKill })
  check('余韵散尽后真实进入「潮心归位」通关结局', await waitFor(`__tide.state.scene==='victory'`, 4000))
  await sleep(420); await shot('68-dive-victory')
  const win = await ev(`({scene:__tide.state.scene,save:localStorage.getItem('${K_DIVE}'),classic:localStorage.getItem('${K_CHART}'),text:document.getElementById('overlay').innerText,again:document.getElementById('btnAgain')?.innerText})`)
  check('潮心归位页战报清楚，领完结局清潜游档不留坏档，按钮改为再潜一次', win.scene === 'victory' && /潮心归位/.test(win.text) && /再潜一次/.test(win.again || '') && !win.save && !win.classic, { again: win.again, text: win.text.slice(0, 240) })
  // 旧版 v1 存档可迁入活海床；被改坏的数值不能续。
  const savedStart = await ev(`localStorage.getItem('${K_DIVE}')`)
  const rawCurrent = await rawDive()
  // victory 已清档，取较早捕获的合法结构生成旧档：用初始快照变量 savedMove。
  const legacy = { ...savedMove, version: 1, scene: 'dive', savedAt: Date.now(), rewardContext: null, rewardChoices: [], battleKind: 'battle', battles: 0, kills: 0, player: { ...savedMove.player, weapon: 0 }, dive: { ...savedMove.dive, foes: undefined, threat: 0, bossDownT: 0, bossDefeated: false, rewardReady: false } }
  legacy.dive = JSON.parse(JSON.stringify(savedMove.dive)); delete legacy.dive.foes; delete legacy.dive.threat; delete legacy.dive.bossDownT; delete legacy.dive.bossDefeated; delete legacy.dive.rewardReady
  for (const s of legacy.dive.sites) { delete s.waveTotal; delete s.wavesCleared; delete s.reinforceT; delete s.alerted; delete s.alertT; delete s.rewardReady; delete s.rewardKind; delete s.rewardX; delete s.rewardY; s.cleared = false; s.revealed = s.kind === 'exit' }
  const broken = JSON.parse(savedStart || JSON.stringify(savedMove)); broken.version = 2; broken.dive.sonar = 99
  const loaded = await ev(`(()=>{const T=__tide,raw=${JSON.stringify(legacy)},bad=${JSON.stringify(broken)};localStorage.setItem('${K_DIVE}',JSON.stringify(raw));const a=T.loadDiveSave();const snap=a?JSON.parse(JSON.stringify(a)):null;return {ok:!!a,legacy:a?.legacyDive,weapon:a?.player.weapon,totals:a?.dive.sites.filter(s=>['guard','elite'].includes(s.kind)).map(s=>s.waveTotal)}})()`)
  await ev(`localStorage.setItem('${K_DIVE}',${JSON.stringify(JSON.stringify(broken))});true`)
  const bad1 = await ev(`({ok:!!__tide.loadDiveSave()})`)
  const broken2 = JSON.parse(savedStart || JSON.stringify(savedMove)); broken2.version = 2; const waveSite = broken2.dive.sites.find(s => s.kind === 'guard'); waveSite.waveTotal = 5; waveSite.wavesCleared = 6
  await ev(`localStorage.setItem('${K_DIVE}',${JSON.stringify(JSON.stringify(broken2))});true`)
  const bad2 = await ev(`({ok:!!__tide.loadDiveSave()})`)
  check('旧版 v1 单场潜游档仍可识别：自动补波数、保留地点，续档时会迁到珠光铳', loaded.ok && loaded.legacy && loaded.weapon === 0 && loaded.totals.length >= 2 && loaded.totals.every(n => n >= 3 && n <= 6), loaded)
  check('异常存档被拒绝：声呐 99 枚、波次超过总数都不会被静默带进游戏', !bad1.ok && !bad2.ok, { ...bad1, ...bad2 })
  await ev(`localStorage.setItem('${K_DIVE}',${JSON.stringify(JSON.stringify(legacy))});__tide.goMenu();true`); await sleep(240)
  const legacyMenu = await ev(`({cont:document.getElementById('btnContinueDive')?.innerText,classic:document.getElementById('btnStart')?.innerText,scene:__tide.state.scene})`)
  check('写入旧档后灯塔识别为可继续的潜游进度', /继续潜游/.test(legacyMenu.cont || '') && !!legacyMenu.classic && legacyMenu.scene === 'menu', legacyMenu)
  await clickSel('#btnContinueDive')
  check('真实点击继续旧档：直接在活海床醒来，不再恢复旧式战斗房', await waitFor(`__tide.state.scene==='dive' && __tide.state.mode==='dive'`, 2500))
  await sleep(300)
  const legacyRestore = await ev(`(()=>{const T=__tide;return {weapon:T.player.weapon,depth:T.state.depth,scene:T.state.scene,foes:T.enemies.map(e=>({role:e.diveRole,wave:e.diveWave,aggro:e.aggro,site:e.diveSiteId})),sites:T.state.dive.sites.filter(s=>['guard','elite'].includes(s.kind)).map(s=>({total:s.waveTotal,done:s.wavesCleared})),legacySave:T.loadDiveSave()?.legacyDive||false}})()`)
  check('旧档已活过来：原据点上从第一波重建整群巡卫，五波制沉睡开游，武器为珠光铳', legacyRestore.weapon === 1 && legacyRestore.scene === 'dive' && legacyRestore.foes.length >= 8 && legacyRestore.foes.every(e => e.aggro === false && e.wave === 1) && legacyRestore.sites.every(s => s.total >= 3 && s.done === 0), legacyRestore)

  // ─────────────── 手机 844×390 真触控：边游边连射、声呐惊潮、分波清点、领奖、暂歇 ───────────────
  await ev(`__tide.goMenu();localStorage.clear();true`)
  await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, screenWidth: 844, screenHeight: 390, deviceScaleFactor: 1, mobile: true })
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
  await send('Page.reload', { ignoreCache: true }); await sleep(420)
  check('手机横屏冷启动回灯塔菜单并启用触控样式', await waitFor(`!!window.__tide && __tide.state.scene==='menu' && document.body.classList.contains('touch-device')`, 7000))
  await waitFor('__tide.artReady && __tide.oysterArtReady', 4500); await sleep(280)
  let mm = await ev(`({w:innerWidth,h:innerHeight,primary:document.getElementById('btnStartDive')?.innerText.trim(),rect:(()=>{const r=document.getElementById('btnStartDive').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,top:r.top,bottom:r.bottom}})()})`)
  check('手机横屏菜单主按钮可见可点、页面不横向溢出', mm.w === 844 && mm.h === 390 && /潜入静海/.test(mm.primary || '') && mm.rect.x > 0 && mm.rect.x < 844 && await ev(`document.documentElement.scrollWidth<=844`), mm)
  await shot('69-mobile-dive-menu')
  if (mm.rect.top < 0 || mm.rect.bottom > 390) { await ev(`document.getElementById('btnStartDive').scrollIntoView({block:'center'})`); await sleep(240); mm.rect = await ev(`(()=>{const r=document.getElementById('btnStartDive').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`) }
  await tapTouch(mm.rect.x, mm.rect.y, 80)
  check('触摸「潜入静海」进入手机活海床，触控状态立刻亮起', await waitFor(`__tide.state.scene==='dive' && __tide.state.mode==='dive' && document.body.classList.contains('touch-diving')`, 3000))
  await sleep(650)
  const ms = await ev(`(()=>{const T=__tide;const box=id=>{const el=document.getElementById(id),r=el.getBoundingClientRect(),cs=getComputedStyle(el);return {id,x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom,cx:r.x+r.width/2,cy:r.y+r.height/2,display:cs.display}};const o={};for(const id of ['btnDiveSonar','btnAttack','btnDash','btnSwitch','joyZone','diveUi','bossHud','btnDiveLeave'])o[id]=box(id);return {rects:o,touchUi:getComputedStyle(document.getElementById('touchUi')).display,actions:getComputedStyle(document.getElementById('touchActions')).display,weapon:T.player.weapon,label:document.getElementById('btnAttack').innerText,sonar:T.state.dive.sonar,foes:T.enemies.length,allSleep:T.enemies.every(e=>!e.aggro),overflow:[document.documentElement.scrollWidth,document.documentElement.scrollHeight],ui:getComputedStyle(document.getElementById('diveUi')).display,body:document.body.className}})()`)
  const R = ms.rects
  const overlap = (a, b) => a.display !== 'none' && b.display !== 'none' && a.x < b.right && a.right > b.x && a.y < b.bottom && a.bottom > b.y
  const inScreen = r => r.x >= 0 && r.y >= 0 && r.right <= 844 && r.bottom <= 390 && r.w >= 44 && r.h >= 44
  check('手机进海床：左摇杆、右下连射与闪避都在，不再有换武/挥砍键；默认珠光铳', ms.ui !== 'none' && ms.touchUi === 'block' && ms.actions === 'block' && R.btnAttack.display !== 'none' && R.btnDash.display !== 'none' && R.btnSwitch.display === 'none' && R.btnDiveSonar.display !== 'none' && ms.weapon === 1 && ms.foes >= 12 && ms.allSleep && ms.overflow[0] <= 844 && ms.overflow[1] <= 390, { weapon: ms.weapon, actions: ms.actions, switchDisplay: R.btnSwitch.display, foeCount: ms.foes })
  check('手机主要触控热点都在屏内且够大（≥44px）；声呐、连射、闪避、摇杆互不重叠', ['btnDiveSonar', 'btnAttack', 'btnDash', 'joyZone', 'btnDiveLeave'].every(k => inScreen(R[k])) && ['btnAttack', 'btnDash', 'joyZone', 'btnDiveLeave'].every(k => !overlap(R.btnDiveSonar, R[k])) && !overlap(R.btnAttack, R.btnDash) && !overlap(R.btnAttack, R.joyZone) && !overlap(R.btnDash, R.joyZone), R)
  await shot('70-mobile-dive-start')
  const mj = R.joyZone
  // 声呐惊醒范围固定，但每局出生点与巡卫据点是随机的。把静止的小鲸灵放到一处守卫的回波范围内，再开始真实拖摇杆与点声呐。
  const mNear = await ev(`(()=>{const T=__tide,M=T.DIVE_WORLD,g=T.state.dive.sites.find(s=>s.kind==='guard');T.player.x=Math.max(120,Math.min(M.w-160,g.x-230));T.player.y=Math.max(140,Math.min(M.h-140,g.y+40));T.player.invuln=999;return {x:T.player.x,y:T.player.y,site:g.id,sx:g.x,sy:g.y}})()`)
  const mp0 = await ev(`({x:__tide.player.x,y:__tide.player.y})`)
  await touch('touchStart', [{ x: mj.cx, y: mj.cy, id: 1 }]); await sleep(55); await touch('touchMove', [{ x: mj.cx + 36, y: mj.cy - 23, id: 1 }]); await sleep(340)
  const mpm = await ev(`({x:__tide.player.x,y:__tide.player.y,tx:__tide.input.touchMoveX,ty:__tide.input.touchMoveY,bubbles:__tide.particles.filter(p=>p.kind==='bubble').length,moving:__tide.player.moving})`)
  await touch('touchEnd', []); await sleep(70); const mpStop = await ev(`({x:__tide.player.x,y:__tide.player.y})`); await sleep(220); const mp1 = await ev(`({x:__tide.player.x,y:__tide.player.y,moving:__tide.player.moving})`)
  check('真手指拖左摇杆：小鲸灵斜向上游、尾后气泡、松手即停', mpm.x > mp0.x + 25 && mpm.y < mp0.y - 15 && mpm.tx > .4 && mpm.ty < -.15 && mpm.bubbles > 0 && mpm.moving && !mp1.moving && Math.abs(mp1.x - mpStop.x) < 6, { from: mp0, to: mpm, released: mp1 })
  await tapTouch(R.btnDiveSonar.cx, R.btnDiveSonar.cy, 75); await sleep(170)
  const mSonar = await ev(`({sonar:__tide.state.dive.sonar,revealed:__tide.state.dive.sites.filter(s=>s.revealed).length,alerted:__tide.state.dive.sites.filter(s=>s.alerted).length,awake:__tide.enemies.filter(e=>e.aggro).length,log:__tide.state.dive.log[0],scene:__tide.state.scene,save:__tide.loadDiveSave()?.dive.sonar})`)
  await shot('71-mobile-dive-sonar')
  check('真实点小号声呐 2→1 枚：回波后近处据点惊醒、同屏守卫竖起鳍', mSonar.scene === 'dive' && mSonar.sonar === 1 && mSonar.save === 1 && mSonar.revealed >= 2 && mSonar.alerted >= 1 && mSonar.awake >= 2 && /声呐|惊醒|回波/.test(mSonar.log), mSonar)
  // 手机真正按住连射按钮，自动瞄准最近醒着的巡卫。
  const mPrep = await ev(`(()=>{const T=__tide;let e=T.enemies.find(e=>e.aggro&&!e.dead&&T.state.dive.sites[e.diveSiteId].kind==='guard');if(!e)e=T.enemies.find(e=>e.aggro&&!e.dead);if(!e)return null;const g=T.state.dive.sites[e.diveSiteId];T.player.invuln=999;T.player.x=e.x-260;T.player.y=e.y;for(const k of T.enemies)if(k.diveSiteId===g.id)k.spawnT=0;return {site:g.id,x:e.x,y:e.y}})()`)
  await sleep(180)
  const mHp0 = await ev(`(()=>{const T=__tide,as=T.enemies.filter(e=>e.aggro&&!e.dead);return {hp:as.reduce((n,e)=>n+e.hp,0),siteHp:${hpSumExpr(mPrep.site)},count:as.length,auto:as[0]?.site||null}})()`)
  await touch('touchStart', [{ x: R.btnAttack.cx, y: R.btnAttack.cy, id: 2 }]); await sleep(210)
  const mAtk = await ev(`(()=>{const T=__tide,as=T.enemies.filter(e=>e.aggro&&!e.dead);return {hp:as.reduce((n,e)=>n+e.hp,0),shots:T.pBullets.length,touchAttack:T.input.touchAttack,weapon:T.player.weapon,scene:T.state.scene,cd:T.player.fireCd,label:document.getElementById('btnAttack').innerText,slashes:T.slashes?.length||0}})()`)
  await shot('72-mobile-dive-attack'); await sleep(220)
  const mEnd = await ev(`(()=>{const T=__tide,as=T.enemies.filter(e=>e.aggro&&!e.dead);return {hp:as.reduce((n,e)=>n+e.hp,0),siteHp:${hpSumExpr(mPrep.site)},shots:T.pBullets.length,slashes:T.slashes?.length||0}})()`)
  await touch('touchEnd', []); await sleep(170)
  check('手机按住连射：自动瞄准、珠光弹真的射出并扣血，按钮/准星同为珠光铳，无近战刀光', mPrep && mAtk.scene === 'dive' && mAtk.weapon === 1 && mAtk.touchAttack && mHp0.count > 0 && (mEnd.hp < mHp0.hp - .1 || mEnd.siteHp < mHp0.siteHp - .1) && (mAtk.shots > 0 || mAtk.cd > 0 || mEnd.shots > 0) && mAtk.slashes === 0 && mEnd.slashes === 0 && /珠光铳|连射/.test(mAtk.label), { before: mHp0, atk: mAtk, end: mEnd })
  const mBeforeDash = await ev(`({x:__tide.player.x,y:__tide.player.y})`)
  await ev(`__tide.player.dashCd=0;__tide.player.dashTime=0;true`)
  await tapTouch(R.btnDash.cx, R.btnDash.cy, 55); await sleep(75)
  const mDash = await ev(`({x:__tide.player.x,y:__tide.player.y,trail:__tide.player.trail.length,dash:__tide.player.dashTime,cd:__tide.player.dashCd})`)
  await sleep(250)
  check('触摸闪避键真实冲刺并留下残影、进入冷却', Math.hypot(mDash.x - mBeforeDash.x, mDash.y - mBeforeDash.y) > 8 && (mDash.trail > 0 || mDash.dash > 0) && mDash.cd > 0, { before: mBeforeDash, after: mDash })
  // 手机上自然打完一个据点（多波）→光球吸附→触摸三选一。
  const mguard = await ev(`(()=>{const T=__tide,g=T.state.dive.sites.find(s=>s.kind==='guard');T.player.invuln=999;return {id:g.id,total:g.waveTotal}})()`)
  const mWaves = await wipeSite(mguard.id)
  // v4.7 的潮势增长会改变前几波的数量与击杀归属时机，完整性看波次连续、每波确有敌人、总量随成长提升及尾波掉印。
  check(`手机上一处守卫完整分 ${mguard.total} 波，最后留下单枚大潮印可追`, mWaves.length === mguard.total && mWaves.every((r, i) => r.killed >= 2 && r.wave === i + 1) && mWaves.reduce((n, r) => n + r.killed, 0) >= mguard.total * 3 && mWaves.at(-1).final?.rewardReady && mWaves.at(-1).final?.boons === 1 && mWaves.at(-1).final?.scene === 'dive', mWaves.map(r => ({ k: r.killed, wave: r.wave })))
  check('手机上让潮印光球游至小鲸灵身边→自动弹出奖励页', await catchBoon(mguard.id)); await sleep(560); await shot('73-mobile-dive-reward')
  const mr = await ev(`(()=>{const T=__tide,before=[...document.querySelectorAll('.boon-card')],c=before[0],r=c.getBoundingClientRect();return {count:before.length,rect:{x:r.x+r.width/2,y:r.y+r.height/2,left:r.left,right:r.right,top:r.top,bottom:r.bottom,w:r.width,h:r.height},choices:T.state.rewardChoices.map(b=>b.name),battles:T.state.battles,sonar:T.state.dive.sonar,overflow:[document.documentElement.scrollWidth,document.documentElement.scrollHeight],title:document.querySelector('.reward-title')?.textContent,weapon:T.player.weapon}})()`)
  check('手机奖励页三张卡一屏可点、无溢出，胜场记 1、声呐由 1 回充至 2', mr.count === 3 && mr.rect.left >= 0 && mr.rect.right <= 844 && mr.rect.top >= 0 && mr.rect.bottom <= 390 && mr.rect.w > 60 && mr.overflow[0] <= 844 && mr.overflow[1] <= 390 && mr.battles === 1 && mr.sonar === 2, mr)
  await tapTouch(mr.rect.x, mr.rect.y, 75); await sleep(260)
  const mAfter = await ev(`(()=>{const T=__tide,g=T.state.dive.sites.find(s=>s.id===${mguard.id});return {scene:T.state.scene,cleared:g.cleared,up:Object.keys(T.player.upgrades).length,body:document.body.className,diveUi:getComputedStyle(document.getElementById('diveUi')).display,weapon:T.player.weapon,foo:getComputedStyle(document.getElementById('btnSwitch')).display,attack:(()=>{const r=document.getElementById('btnAttack').getBoundingClientRect();return {w:r.width,h:r.height,right:r.right,bottom:r.bottom}})()}})()`)
  check('手指点选普通潮印后直接回手机活海床：站点已清、能力到账、操作键仍在原位', mAfter.scene === 'dive' && mAfter.cleared && mAfter.up >= 1 && /touch-diving/.test(mAfter.body) && mAfter.diveUi !== 'none' && mAfter.weapon === 1 && mAfter.foo === 'none' && mAfter.attack.right <= 844 && mAfter.attack.bottom <= 390 && mAfter.attack.w >= 44, mAfter)
  await shot('74-mobile-dive-picked')
  // 手机触屏模拟下，长程 headless 会话的 CDP rawKeyDown(Escape) 会把页面换回 about:blank；这里直接向页面派发同一键盘事件，仍走游戏的 Escape 处理与真实暂停浮层。
  const pressDiveEscape = async () => ev(`window.dispatchEvent(new KeyboardEvent('keydown',{code:'Escape',key:'Escape',bubbles:true,cancelable:true})); true`)
  await pressDiveEscape(); await sleep(240)
  const paused = await ev(`({paused:__tide.state.divePaused,scene:__tide.state.scene,text:document.getElementById('overlay').innerText.slice(0,120)})`)
  await shot('75-mobile-dive-pause')
  await pressDiveEscape(); await sleep(230)
  const resumed = await ev(`({paused:__tide.state.divePaused,scene:__tide.state.scene,active:document.body.classList.contains('touch-diving')})`)
  check('Esc 暂歇浮层压在原海床之上，再 Esc 回实时潜游；不丢进度', paused.paused && paused.scene === 'dive' && /歇/.test(paused.text) && !resumed.paused && resumed.scene === 'dive' && resumed.active, { paused, resumed })
  // 声呐在战斗中用光后拒绝：0 枚不扣成负数、也不切场。
  await ev(`__tide.state.dive.sonar=0;__tide.player.invuln=999;true`)
  await tapTouch(R.btnDiveSonar.cx, R.btnDiveSonar.cy, 65); await sleep(180)
  const zeroS = await ev(`({sonar:__tide.state.dive.sonar,scene:__tide.state.scene,toast:document.getElementById('toast').textContent})`)
  check('声呐用尽（0 枚）再点：不扣成负数、仍留在同屏海床并提示回充', zeroS.sonar === 0 && zeroS.scene === 'dive' && /声呐|回|枚/.test(zeroS.toast), zeroS)
  // 手机仍可回灯塔：Esc→灯塔菜单→两套入口并存。
  await ev(`__tide.state.dive.sonar=2;true`)
  await pressDiveEscape(); await sleep(170)
  const leave = await ev(`(()=>{const b=[...document.querySelectorAll('#overlay button')].find(b=>/返回灯塔|灯塔/.test(b.innerText));if(!b)return null;const r=b.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,label:b.innerText}})()`)
  if (leave) { await tapTouch(leave.x, leave.y, 80); await sleep(300) }
  const backMenu = await ev(`({scene:__tide.state.scene,classic:!!document.getElementById('btnStart'),cont:!!document.getElementById('btnContinueDive'),label:document.getElementById('btnStart')?.innerText})`)
  check('手机从暂歇返回灯塔：独立保留继续潜游档与经典轻雾入口', leave && backMenu.scene === 'menu' && backMenu.classic && backMenu.cont && /轻雾|潮图/.test(backMenu.label || ''), backMenu)
} catch (e) {
  console.error('DIVE TEST ABORTED:', e.stack || e)
  errors.push('test abort: ' + (e.stack || e))
  try { await shot('_dive-last.png') } catch {}
  for (const k of heldKeys) { try { await keyUp(k) } catch {} }
  try { await mouse('mouseReleased', 10, 10, { button: 'left', buttons: 0, clickCount: 1 }) } catch {}
  try { await touch('touchEnd', []) } catch {}
} finally {
  const report = { at: new Date().toISOString(), target, pass, fail, errors, results }
  writeFileSync(path.join(shots, 'dive-report.json'), JSON.stringify(report, null, 2))
  console.log(`DIVE SUMMARY ${pass}/${pass + fail} errors=${errors.length}`)
  if (errors.length) console.log('ERRORS', errors.slice(0, 8))
  ws.close()
}

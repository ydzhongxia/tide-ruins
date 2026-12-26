// Real touch-event playtest in a landscape phone viewport.
import { writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
const require = createRequire('C:/Users/21573/.dsh/profiles/desktop/')
const WebSocket = require('ws')
const here = path.dirname(fileURLToPath(import.meta.url))
const sleep = ms => new Promise(r => setTimeout(r, ms))
const report = { checks: [], logs: [], errors: [] }
const check = (name, ok, detail = '') => { report.checks.push({ name, ok: !!ok, detail }); if (!ok) report.errors.push(name + ' ' + detail); console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' :: ' + detail : '')) }
let ws
for (let i = 0; i < 30; i++) { try { const list = await (await fetch('http://127.0.0.1:9333/json/list')).json(); const p = list.find(x => x.type === 'page' && x.url.startsWith('file:')); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break } } catch {} await sleep(200) }
if (!ws) throw new Error('no target')
await new Promise(res => ws.once('open', res))
let id = 0; const pending = new Map()
ws.on('message', raw => { const m = JSON.parse(raw.toString()); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result) } else if (m.method === 'Runtime.exceptionThrown') report.logs.push('EXCEPTION: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text)) })
const send = (method, params = {}) => new Promise((resolve, reject) => { const i = ++id; pending.set(i, { resolve, reject }); ws.send(JSON.stringify({ id: i, method, params })) })
const ev = async expression => { const r = await send('Runtime.evaluate', { expression, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'eval error'); return r.result.value }
const shot = async name => { const r = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(path.join(here, 'shots', name + '.png'), Buffer.from(r.data, 'base64')) }
async function waitFor(expr, timeout = 5000) { const end = Date.now() + timeout; while (Date.now() < end) { if (await ev(expr)) return true; await sleep(75) } return false }
async function rect(sel) { return await ev(`(()=>{const r=document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,h:r.height,left:r.left,right:r.right,top:r.top,bottom:r.bottom}})()`) }
async function touch(type, points) { await send('Input.dispatchTouchEvent', { type, touchPoints: points.map(p => ({ x: p.x, y: p.y, id: p.id || 0, radiusX: 2, radiusY: 2, force: 1 })) }) }
async function tapTouch(x, y, hold = 60) { await touch('touchStart', [{ x, y, id: 1 }]); await sleep(hold); await touch('touchEnd', []); await sleep(150) }
try {
  await send('Runtime.enable'); await send('Page.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, screenWidth: 844, screenHeight: 390, deviceScaleFactor: 1, mobile: true })
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
  await send('Page.reload', { ignoreCache: true }); await sleep(350)
  check('mobile page boots', await waitFor('!!window.__tide && __tide.state.scene==="menu"', 8000))
  await sleep(300)
  let s = await ev(`({touchClass:document.body.classList.contains('touch-device'),touchUi:getComputedStyle(document.getElementById('touchUi')).display,inner:[innerWidth,innerHeight],doc:[document.documentElement.scrollWidth,document.documentElement.scrollHeight],overflowY:getComputedStyle(document.getElementById('overlay')).overflowY,startRect:(()=>{const r=document.getElementById('btnStart').getBoundingClientRect();return {top:r.top,bottom:r.bottom}})()})`)
  report.mobileMenu = s
  check('touch device detected; controls hidden behind menu', s.touchClass && s.touchUi === 'none' && s.inner[0] === 844, JSON.stringify(s))
  check('menu starts at the top on short landscape screen', await ev(`(()=>{const e=document.querySelector('.menu-emblem').getBoundingClientRect(); return e.top>=0 && e.height>30})()`))
  await shot('12-mobile-menu')
  // Scroll only if the compact landscape menu really needs it, then real touch.
  let r = await rect('#btnStart')
  if (r.bottom > 390 || r.top < 0) { await ev(`document.getElementById('btnStart').scrollIntoView({block:'center'})`); await sleep(300); r = await rect('#btnStart') }
  check('start button reachable in landscape', r.top >= 0 && r.bottom <= 390, JSON.stringify(r))
  await tapTouch(r.x, r.y, 80)
  check('touch tap opens the tide chart', await waitFor(`__tide.state.scene==='map' && __tide.state.map?.nodes?.length===24`, 2500), 'scene=' + await ev('__tide.state.scene'))
  await sleep(500); await shot('13-mobile-map')
  // 触摸左上角声呐按钮，再触摸远方的隐藏遗珍：不移动、不扣血、直接显形。
  let sonarRect = await rect('#btnSonar')
  check('touch reachability: sonar button inside landscape viewport', sonarRect.x >= 0 && sonarRect.y >= 0 && sonarRect.right <= 844 && sonarRect.bottom <= 390, JSON.stringify(sonarRect))
  await tapTouch(sonarRect.x, sonarRect.y, 80)
  check('touch on sonar opens far-reveal targets without moving', await waitFor(`__tide.state.sonarMode===true && document.querySelectorAll('.map-node.sonar-target:not(:disabled)').length>0`, 1400) && await ev(`__tide.state.scene==='map' && __tide.state.map.current===18 && __tide.state.map.sonar===2`))
  await sleep(420); await shot('26-mobile-sonar-mode')
  const mobileRelic = await ev(`__tide.state.map.relicId`)
  let mr = await rect(`.map-node[data-map-node="${mobileRelic}"]`)
  check('fog target has a real on-screen hotspot', mr.w >= 36 && mr.h >= 36 && mr.x >= 0 && mr.right <= 844 && mr.y >= 0 && mr.bottom <= 390, JSON.stringify(mr))
  await tapTouch(mr.x, mr.y, 80)
  check('touch far-reveals the hidden relic, spends one sonar and stays on chart', await waitFor(`__tide.state.sonarMode===false && __tide.state.map.nodes[${mobileRelic}].known===true`, 1400) && await ev(`__tide.state.scene==='map' && __tide.state.map.current===18 && __tide.state.map.sonar===1 && __tide.state.map.nodes[${mobileRelic}].cleared===false && __tide.state.map.nodes[${mobileRelic}].type==='relic' && !document.querySelector('[data-map-node="${mobileRelic}"]').classList.contains('fogged')`), 'relic=' + mobileRelic)
  await sleep(480); await shot('27-mobile-sonar-revealed')
  s = await ev(`(()=>{const box=e=>{const r=e.getBoundingClientRect();return {x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height),right:Math.round(r.right),bottom:Math.round(r.bottom)}};const ms=document.querySelector('.map-screen');const side=document.querySelector('.chart-side');const kids=[...side.children].filter(e=>{const cs=getComputedStyle(e),r=e.getBoundingClientRect();return cs.display!=='none'&&cs.visibility!=='hidden'&&r.width>0&&r.height>0}).map(e=>({cls:e.className,box:box(e)}));const overlaps=[];for(let i=0;i<kids.length;i++)for(let j=i+1;j<kids.length;j++){const a=kids[i].box,b=kids[j].box;if(a.x<b.right&&a.right>b.x&&a.y<b.bottom&&a.bottom>b.y)overlaps.push([kids[i].cls,kids[j].cls])}return {board:box(document.querySelector('.map-board')),side:box(side),head:box(document.querySelector('.chart-head')),view:[innerWidth,innerHeight],screenScroll:[ms.scrollHeight,ms.clientHeight],overlayScroll:[overlay.scrollHeight,overlay.clientHeight],sideScroll:[side.scrollHeight,side.clientHeight],sideOverlaps:overlaps,touchUi:getComputedStyle(document.getElementById('touchUi')).display,sonar:(()=>{const b=document.getElementById('btnSonar');return {text:b.innerText,pressed:b.getAttribute('aria-pressed'),w:b.getBoundingClientRect().width,h:b.getBoundingClientRect().height}})(),enabled:[...document.querySelectorAll('.map-node:not(:disabled)')].map(b=>({id:b.dataset.mapNode,type:__tide.state.map.nodes.find(n=>n.id===+b.dataset.mapNode).type,rect:box(b)}))}})()`)
  report.mobileChart = s
  const btnBattle = s.enabled.find(n => n.type === 'battle' || n.type === 'elite')
  check('touch controls stay hidden on the chart', s.touchUi === 'none')
  check('landscape chart sidebar can scroll without overlapping children', s.sideOverlaps.length === 0 && s.side.h <= 390 && s.side.bottom <= 390, JSON.stringify({ scroll: s.sideScroll, overlaps: s.sideOverlaps }))
  check('sonar stat reflects remaining one of three after touch reveal', /1\s*\/\s*3/.test(s.sonar.text) && s.sonar.pressed === 'false' && s.sonar.w >= 40 && s.sonar.h >= 40, JSON.stringify(s.sonar))
  check('desktop-style chart layout is usable in landscape phone', btnBattle && btnBattle.rect.x >= 0 && btnBattle.rect.right <= 844 && btnBattle.rect.bottom <= 390 && s.board.bottom <= 390, JSON.stringify(s))
  if (!btnBattle) throw new Error('no reachable battle node on first chart')
  await tapTouch(btnBattle.rect.x + btnBattle.rect.w / 2, btnBattle.rect.y + btnBattle.rect.h / 2, 80)
  check('touch tap on a battle tile enters combat', await waitFor(`__tide.state.scene==='playing'`, 2500), 'scene=' + await ev('__tide.state.scene'))
  await sleep(700); await shot('14-mobile-combat')
  check('touch controls appear only in active combat', await ev(`getComputedStyle(document.getElementById('touchUi')).display==='block' && document.body.classList.contains('touch-playing')`))
  s = await ev(`(()=>{const ids=['joyZone','btnAttack','btnDash','btnSwitch','hud']; const out={}; for(const id of ids){const r=document.getElementById(id).getBoundingClientRect(); out[id]={x:r.x,y:r.y,w:r.width,h:r.height,cx:r.x+r.width/2,cy:r.y+r.height/2}} return {rects:out,overflow:[document.documentElement.scrollWidth,document.documentElement.scrollHeight],enemyScreen:__tide.enemies.filter(e=>!e.dead).map(e=>({x:e.x-__tide.cam.x,y:e.y-__tide.cam.y}))}})()`)
  report.mobileCombat = s
  check('touch controls fit inside 844×390 viewport', s.rects.btnAttack.x + s.rects.btnAttack.w <= 844 && s.rects.btnAttack.y + s.rects.btnAttack.h <= 390 && s.rects.joyZone.x >= 0 && s.rects.joyZone.y >= 0 && s.rects.btnAttack.x >= s.rects.joyZone.x + s.rects.joyZone.w, JSON.stringify(s.rects))
  // Joystick: press centre, drag up 40px, hold, release.
  const joy = s.rects.joyZone; const jx = joy.cx, jy = joy.cy
  const p0 = await ev(`({x:__tide.player.x,y:__tide.player.y})`)
  await touch('touchStart', [{ x: jx, y: jy, id: 1 }]); await sleep(60)
  await touch('touchMove', [{ x: jx, y: jy - 42, id: 1 }]); await sleep(320)
  let joyState = await ev(`({tx:__tide.input.touchMoveX,ty:__tide.input.touchMoveY,joyId:__tide.input.joyId,transform:document.getElementById('joyThumb').style.transform})`)
  const p1 = await ev(`({x:__tide.player.x,y:__tide.player.y})`)
  check('virtual joystick moves player up', p1.y < p0.y - 25 && joyState.ty < -0.5 && Math.abs(joyState.tx) < 0.2, `y ${p0.y.toFixed(1)}→${p1.y.toFixed(1)}, input=${JSON.stringify(joyState)}`)
  await touch('touchEnd', []); await sleep(220)
  joyState = await ev(`({tx:__tide.input.touchMoveX,ty:__tide.input.touchMoveY,joyId:__tide.input.joyId,transform:document.getElementById('joyThumb').style.transform})`)
  check('releasing joystick resets movement', joyState.tx === 0 && joyState.ty === 0 && joyState.joyId === null, JSON.stringify(joyState))
  // Switch weapon with touch.
  await tapTouch(s.rects.btnSwitch.cx, s.rects.btnSwitch.cy, 70)
  const w = await ev(`__tide.player.weapon`)
  check('touch switch changes to pearl gun', w === 1, 'weapon=' + w + ' label=' + await ev(`document.getElementById('btnAttack').innerText`))
  // Hold attack: auto aim should hit nearest enemy.
  const k0 = await ev('__tide.state.kills'), h0 = await ev('__tide.enemies.reduce((a,e)=>a+Math.max(0,e.hp),0)')
  await ev(`__tide.player.hp=__tide.player.maxHp`)
  await touch('touchStart', [{ x: s.rects.btnAttack.cx, y: s.rects.btnAttack.cy, id: 2 }]); await sleep(160)
  const holding = await ev(`({attack:__tide.input.touchAttack,pressed:document.getElementById('btnAttack').classList.contains('pressed')})`)
  await sleep(820); await shot('15-mobile-attack'); await touch('touchEnd', []); await sleep(220)
  const k1 = await ev('__tide.state.kills'), h1 = await ev('__tide.enemies.reduce((a,e)=>a+Math.max(0,e.hp),0)'), released = await ev('__tide.input.touchAttack')
  check('holding attack fires with auto-aim', holding.attack && holding.pressed && (k1 > k0 || h1 < h0 - 4), `holding=${JSON.stringify(holding)} kills ${k0}→${k1}, hp ${h0}→${h1}`)
  check('releasing attack stops firing', released === false && !(await ev(`document.getElementById('btnAttack').classList.contains('pressed')`)), 'touchAttack=' + released)
  // Dash touch.
  await ev(`__tide.player.dashCd=0; __tide.player.hp=__tide.player.maxHp`)
  await tapTouch(s.rects.btnDash.cx, s.rects.btnDash.cy, 45); await sleep(50)
  const dashCd = await ev('__tide.player.dashCd')
  check('touch dash button triggers invulnerable dash', dashCd > 0.4, 'dashCd=' + dashCd.toFixed(2))
  // Mobile reward screen cards should stack and be reachable by scrolling.
  await ev(`(()=>{const g=__tide; g.player.hp=g.player.maxHp; for(const e of [...g.enemies])if(!e.dead)g.killEnemy(e)})()`)
  check('mobile reward opens', await waitFor(`__tide.state.scene==='reward'`, 2500))
  check('touch controls hidden on reward screen', await waitFor(`getComputedStyle(document.getElementById('touchUi')).display==='none'`, 800), 'display=' + await ev(`getComputedStyle(document.getElementById('touchUi')).display`))
  await sleep(320); await shot('16-mobile-reward')
  s = await ev(`(()=>{const cards=[...document.querySelectorAll('.boon-card')].map(c=>{const r=c.getBoundingClientRect();return {x:r.x,w:r.width,top:r.top,h:r.height}});const ov=document.getElementById('overlay');return {cards,scrollH:ov.scrollHeight,clientH:ov.clientHeight,overflowY:getComputedStyle(ov).overflowY}})()`)
  report.mobileReward = s
  check('reward cards sized for mobile and scrollable', s.cards.length === 3 && s.cards.every(c => c.x >= 0 && c.x + c.w <= 844.5 && c.h > 100), JSON.stringify(s))
  // real touch on first card advances.
  let c0r = await rect('.boon-card'); if (c0r.bottom > 390 || c0r.top < 0) { await ev(`document.querySelector('.boon-card').scrollIntoView({block:'center'})`); await sleep(250); c0r = await rect('.boon-card') }
  await tapTouch(c0r.x, c0r.y, 80)
  check('touch reward choice returns to the chart and autosaves', await waitFor(`__tide.state.scene==='map' && __tide.state.depth===1 && !('ap' in __tide.state.map) && __tide.loadSave()?.scene==='map' && __tide.state.map.nodes.some(n=>n.type==='battle'||n.type==='elite')`, 2000), 'scene=' + await ev('__tide.state.scene') + ' depth=' + await ev('__tide.state.depth'))
  await sleep(500); await shot('17-mobile-map-after-battle')
  // Reload in the phone viewport: the autosave must survive and both menu buttons must fit.
  await send('Page.reload', { ignoreCache: true }); await sleep(450)
  check('phone reload returns to a saved-game menu', await waitFor(`!!window.__tide && __tide.state.scene==='menu' && !!document.getElementById('btnContinue') && !!__tide.loadSave()`, 6000))
  await sleep(300)
  s = await ev(`(()=>{const box=id=>{const e=document.getElementById(id),r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,w:r.width,h:r.height,cx:r.x+r.width/2,cy:r.y+r.height/2,text:e.innerText}};return {continue:box('btnContinue'),newRun:box('btnNewRun'),saveLine:document.querySelector('.save-line')?.innerText,start:!!document.getElementById('btnStart'),doc:[document.documentElement.scrollWidth,document.documentElement.scrollHeight],overlay:[overlay.clientWidth,overlay.scrollWidth]}})()`)
  report.mobileSavedMenu = s
  check('phone saved menu fits width, shows autosave info and no old start button', s.continue.left >= 0 && s.newRun.right <= 844 && s.start === false && /本机存档/.test(s.saveLine || '') && /航图探索/.test(s.saveLine || '') && s.doc[0] <= 844 && s.overlay[1] <= s.overlay[0], JSON.stringify(s))
  await shot('24-mobile-menu-with-save')
  r = await rect('#btnContinue')
  if (r.bottom > 390 || r.top < 0) { await ev(`document.getElementById('btnContinue').scrollIntoView({block:'center'})`); await sleep(300); r = await rect('#btnContinue') }
  check('continue button reachable on the short landscape screen', r.top >= 0 && r.bottom <= 390, JSON.stringify(r))
  await tapTouch(r.x, r.y, 80)
  check('touch continue restores the saved chart, boon and sonar state', await waitFor(`__tide.state.scene==='map' && Object.values(__tide.player.upgrades).reduce((a,b)=>a+b,0)===1 && __tide.loadSave()?.scene==='map' && __tide.state.map.sonar===2 && __tide.state.map.nodes[${mobileRelic}].known===true`, 2500), 'scene=' + await ev('__tide.state.scene') + ' upgrades=' + await ev(`JSON.stringify(__tide.player.upgrades)`))
  await sleep(300); await shot('25-mobile-continued')
  check('no mobile runtime exceptions', report.logs.length === 0, report.logs.join(' | '))
} catch (e) { report.errors.push(String(e.stack || e)); console.error(e) }
try { ws.close() } catch {}
writeFileSync(path.join(here, 'shots', 'mobiletest-report.json'), JSON.stringify(report, null, 2))
console.log('SUMMARY', report.checks.filter(c => c.ok).length + '/' + report.checks.length, 'errors=', report.errors.length)
process.exit(report.errors.length ? 1 : 0)

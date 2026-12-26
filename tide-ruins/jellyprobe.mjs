// 潮盈水母 · 像素游动与潮泡弹实机验收：真实 Edge/CDP，真实点菜单入海。可设 TIDE_TARGET 指向离线单文件。
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'
const require = createRequire('C:/Users/21573/.dsh/profiles/desktop/')
const WebSocket = require('ws')
const here = path.dirname(fileURLToPath(import.meta.url)), shots = path.join(here, 'shots'); mkdirSync(shots, { recursive: true })
const target = process.env.TIDE_TARGET || path.join(here, 'index.html')
const sleep = ms => new Promise(r => setTimeout(r, ms))
let ws
for (let i = 0; i < 60; i++) {
  try { const list = await (await fetch('http://127.0.0.1:9333/json/list')).json(); const p = list.find(x => x.type === 'page'); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break } } catch {}
  if (!ws) await sleep(200)
}
if (!ws) throw new Error('headless Edge with the game page was not found on 9333')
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
const waitFor = async (expr, ms = 3000, step = 30) => { const start = Date.now(); while (Date.now() - start < ms) { if (await ev(expr)) return true; await sleep(step) } return false }
const shot = async name => { const r = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(path.join(shots, name + '.png'), Buffer.from(r.data, 'base64')) }
let pass = 0, fail = 0; const results = []
const check = (name, ok, detail) => { if (ok) pass++; else fail++; results.push({ name, ok: !!ok, detail }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail !== undefined ? ' :: ' + JSON.stringify(detail) : '')) }
const mouse = async (type, x, y, extra = {}) => { await send('Input.dispatchMouseEvent', { type, x, y, pointerType: 'mouse', ...extra }) }
async function rect(sel) { return await ev(`(()=>{const el=document.querySelector(${JSON.stringify(sel)});if(!el)return null;const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`) }
async function clickSel(sel) { const r = await rect(sel); if (!r) throw new Error('missing ' + sel); await mouse('mouseMoved', r.x, r.y); await sleep(45); await mouse('mousePressed', r.x, r.y, { button: 'left', buttons: 1, clickCount: 1 }); await sleep(60); await mouse('mouseReleased', r.x, r.y, { button: 'left', buttons: 0, clickCount: 1 }); await sleep(180) }
async function reload() { await send('Page.reload', { ignoreCache: true }); await sleep(380); return await waitFor(`!!window.__tide && __tide.state.scene==='menu' && document.readyState==='complete'`, 7000) }
const state = () => ev(`(()=>{const T=__tide,p=T.player,e=T.enemies[0],s=T.state;return {mode:s.mode,scene:s.scene,paused:s.divePaused,hp:p.hp,maxHp:p.maxHp,x:p.x,y:p.y,invuln:p.invuln||0,jelly:e&&e.type==='jelly'?{id:e.id,x:e.x,y:e.y,hp:e.hp,maxHp:e.maxHp,elite:e.elite,r:e.r,damage:e.damage,speed:e.speed,phase:e.gaitPhase,blend:e.moveBlend,castT:e.jellyCastT||0,shootCd:e.shootCd}:null,bullets:T.eBullets.map(b=>({type:b.type,variant:b.variant,r:b.r,damage:b.damage,age:b.age,x:b.x,y:b.y,angle:Math.atan2(b.vy,b.vx),speed:Math.hypot(b.vx,b.vy)}))}})()`)

try {
  await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable')
  await send('Emulation.clearDeviceMetricsOverride').catch(() => {})
  await send('Emulation.setTouchEmulationEnabled', { enabled: false }).catch(() => {})
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 960, deviceScaleFactor: 1, mobile: false })
  await send('Page.navigate', { url: pathToFileURL(target).href }); await sleep(850)
  await send('Page.bringToFront')
  await ev('localStorage.clear()'); await sleep(120)
  check('潮盈水母版页面冷启动可达', await reload())
  check('四帧巡游帧、吐泡帧和三枚潮泡均已载入', await waitFor('__tide.jellyArtReady && __tide.artReady && __tide.oysterArtReady && __tide.shrimpArtReady && __tide.anglerArtReady', 6500))
  const art = await ev(`(()=>{const T=__tide,A=T.jellyArt,j=T.jellyImages;return {name:T.ENEMY_SPECS.jelly.name,color:T.ENEMY_SPECS.jelly.color,scale:A.display.scale,sprites:Object.keys(A.sprites),loaded:Object.keys(j.frames),bubbles:Object.keys(A.bubbles),loadedBubbles:Object.keys(j.bubbles),dims:Object.fromEntries(Object.entries(A.sprites).map(([k,s])=>[k,[s.w,s.h,s.anchor]])),bubbleDims:Object.fromEntries(Object.entries(A.bubbles).map(([k,s])=>[k,[s.w,s.h]])),uniqueSprites:new Set(Object.values(A.sprites).map(s=>s.uri)).size,uniqueBubbles:new Set(Object.values(A.bubbles).map(s=>s.uri)).size,naturals:Object.fromEntries(Object.entries(j.frames).map(([k,im])=>[k,[im.naturalWidth,im.naturalHeight]]))}})()`)
  check('名字改为潮盈水母，配色换成浅潮蓝，旧名不在角色表', art.name === '潮盈水母' && art.color === '#93d9ff', { name: art.name, color: art.color })
  check('五张水母帧各自不同：四张巡游姿 81×104 与一张 61×101 吐泡姿，均以1.8倍最近邻显示', art.scale === 1.8 && art.uniqueSprites === 5 && art.sprites.length === 5 && art.loaded.length === 5 && ['swim0', 'swim1', 'swim2', 'swim3'].every(k => art.dims[k][0] === 81 && art.dims[k][1] === 104 && art.naturals[k][0] === 81 && art.naturals[k][1] === 104) && art.dims.cast[0] === 61 && art.dims.cast[1] === 101, art.dims)
  check('图三拆出三枚不同圆泡：两侧小珠 22／21px，中间大珠 32×35px，图像完整', art.uniqueBubbles === 3 && art.bubbles.length === 3 && art.loadedBubbles.length === 3 && art.bubbleDims.smallA[0] === 22 && art.bubbleDims.big[0] === 32 && art.bubbleDims.big[1] === 35 && art.bubbleDims.smallB[0] === 21, art.bubbleDims)
  const keysByPhase = await ev(`(()=>{const T=__tide,e=T.enemies[0]||{gaitPhase:0,type:'jelly'};return [0,Math.PI/2,Math.PI,Math.PI*1.5].map(p=>T.jellySwimKey(Object.assign({},e,{gaitPhase:p})))})()`)
  check('步态四相位映射到四张不同的巡游帧', new Set(keysByPhase).size === 4 && keysByPhase[0] === 'swim0' && keysByPhase[3] === 'swim3', keysByPhase)
  await clickSel('#btnStartDive')
  check('真实鼠标进入活海床', await waitFor(`__tide.state.scene==='dive'`, 2600))
  await sleep(650)
  await ev(`(()=>{const T=__tide,p=T.player;T.state.divePaused=false;T.enemies.length=0;T.eBullets.length=0;T.pBullets.length=0;p.x=1080;p.y=720;p.vx=0;p.vy=0;p.hp=p.maxHp=100;p.invuln=0;p.divePaused=false;for(const s of T.state.dive.sites){if(s.kind==='relic'||s.kind==='spring')s.cleared=true}const e=T.makeEnemy('jelly',1240,712,false);e.spawnT=0;e.aggro=true;e.diveSiteId=null;e.speed=0;e.shootCd=999;e.alertT=0;T.enemies.push(e);T.cam.x=p.x-720;T.cam.y=p.y-480;return true})()`)
  await sleep(220)
  check('醒着的潮盈水母出现在活海床画面（四帧精灵替代旧矢量）', await ev(`(()=>{const e=__tide.enemies[0];return !!e&&e.type==='jelly'&&__tide.jellyArtReady&&__tide.jellySwimKey(e).startsWith('swim')})()`))
  await shot('101-jelly-tide-full')
  // 同一只真实场景里的水母，把步相停在四个象限各拍一张，确认上屏的是不同立绘、不是只改了预览图。
  for (let i = 0; i < 4; i++) {
    const info = await ev(`(()=>{const T=__tide,e=T.enemies[0];T.state.divePaused=true;e.gaitPhase=${i * Math.PI / 2 + .22};e.moveBlend=1;e.jellyCastT=0;return {key:T.jellySwimKey(e),phase:e.gaitPhase}})()`)
    await sleep(95); await shot('102-jelly-swim-' + i)
    check(`游姿第${i + 1}帧在真实海床渲染：${info.key}`, info.key === 'swim' + i)
  }
  // 恢复运行：真实 AI 游动应同时推进位移与步态；并非原地播放动画。
  await ev(`(()=>{const T=__tide,e=T.enemies[0],p=T.player;T.state.divePaused=false;p.x=1080;p.y=720;e.x=1360;e.y=700;e.speed=82;e.moveBlend=0;e.gaitPhase=.3;e.shootCd=999;e.kite=0;return true})()`)
  const move0 = await state(); await sleep(760); const move1 = await state()
  const naturalAdv = ((move1.jelly.phase - move0.jelly.phase + Math.PI * 2) % (Math.PI * 2))
  check('自然醒着游动：位置由 AI 推进，步态相位随真实位移前行', Math.hypot(move1.jelly.x - move0.jelly.x, move1.jelly.y - move0.jelly.y) > 12 && naturalAdv > .35, { from: [move0.jelly.x, move0.jelly.y], to: [move1.jelly.x, move1.jelly.y], phaseAdvance: naturalAdv })
  // 普通潮盈水母吐一枚大泡：暂停在同一帧看吐泡姿态、弹体样式与原有速度半径。
  await ev(`(()=>{const T=__tide,e=T.enemies[0],p=T.player;T.eBullets.length=0;p.x=1080;p.y=720;p.invuln=0;e.x=1280;e.y=720;e.speed=0;e.shootCd=0;T.state.divePaused=false;return true})()`)
  check('普通潮盈水母按原节奏吐出一枚潮泡', await waitFor(`__tide.eBullets.length===1 && __tide.eBullets[0].type==='ink'`, 1600, 15))
  await sleep(235); await ev(`__tide.state.divePaused=true;true`)
  const normalShot = await state(); await shot('103-jelly-cast-big-bubble')
  check('普通一发：中间大泡变体、视觉半径8、速度约232，水母切到冰蓝吐泡姿态', normalShot.bullets.length === 1 && normalShot.bullets[0].variant === 'big' && normalShot.bullets[0].r === 8 && Math.abs(normalShot.bullets[0].speed - 232) < 1 && normalShot.jelly.castT > 0, { bullets: normalShot.bullets, castT: normalShot.jelly.castT })
  // 真实碰撞：恢复运行，让刚吐出的潮泡沿原轨道飞到静止小鲸灵身上，原有伤害仍生效。
  await ev(`(()=>{const T=__tide,p=T.player;T.state.divePaused=false;p.x=1080;p.y=720;p.hp=100;p.maxHp=100;p.invuln=0;p.dashTime=0;p.dashCd=9;p.invulnSource=null;const b=T.eBullets[0];b.x=p.x+66;b.y=p.y;b.vx=-232;b.vy=0;T.enemies[0].shootCd=999;T.enemies[0].speed=0;return true})()`)
  check('新潮泡弹仍是真实敌方弹：沿轨迹飞行并命中静止目标', await waitFor(`__tide.player.hp<100`, 1800, 15))
  const hit = await state()
  check('受击伤害仍按潮盈水母原伤害结算，没有因换皮丢失碰撞或改动数值', Math.abs((100 - hit.hp) - normalShot.jelly.damage) < .02 && hit.hp > 0, { hp: hit.hp, damage: normalShot.jelly.damage })
  // 精锐三连：左小、中大、右小，沿原有三个扇射角各飞一枚。
  await sleep(900)
  await ev(`(()=>{const T=__tide,e=T.enemies[0],p=T.player;T.eBullets.length=0;T.pBullets.length=0;p.x=1080;p.y=720;p.hp=p.maxHp=100;p.invuln=0;p.hurtFlash=0;p.hitFlash=0;T.state.hurtOverlay=0;T.state.shake=0;e.elite=true;e.x=1280;e.y=720;e.r=20*1.27;e.speed=0;e.shootCd=0;e.jellyCastT=0;T.state.divePaused=false;return true})()`)
  check('精锐潮盈水母一次吐出三枚潮泡', await waitFor(`__tide.eBullets.length===3 && __tide.eBullets.every(b=>b.type==='ink')`, 1800, 15))
  await sleep(85); await ev(`__tide.state.divePaused=true;true`)
  const eliteShot = await state(); await shot('104-jelly-elite-three-bubbles')
  const variants = eliteShot.bullets.map(b => b.variant), signs = eliteShot.bullets.map(b => Math.cos(b.angle) < 0 ? -1 : 1)
  // 三连朝左飞时靠近 ±π；相对正左方向归一后再排序，避免把 -2.89 与 +2.88 误当成相隔6弧度。
  const angles = eliteShot.bullets.map(b => Math.atan2(Math.sin(b.angle - Math.PI), Math.cos(b.angle - Math.PI))).sort((a, b) => a - b)
  const spread = angles.length === 3 ? angles[2] - angles[0] : 0
  check('精锐三连与图三对应：两枚小泡夹着一枚大泡，方向朝玩家呈约0.5弧度扇开', variants.join(',') === 'smallA,big,smallB' && angles[0] < -.18 && Math.abs(angles[1]) < .04 && angles[2] > .18 && spread > .40 && spread < .62 && eliteShot.bullets.length === 3, { variants, angles, spread, castT: eliteShot.jelly.castT })
  await ev(`__tide.state.divePaused=false;true`)
  await sleep(410); await ev(`__tide.state.divePaused=true;true`)
  await shot('105-jelly-elite-bubbles-spread')
  const flying = await state()
  check('三枚潮泡沿各自真实速度继续分开飞行（不是三张贴图堆在伞口）', flying.bullets.length === 3 && Math.max(...flying.bullets.map(b => b.y)) - Math.min(...flying.bullets.map(b => b.y)) > 18, flying.bullets.map(b => ({ v: b.variant, x: Math.round(b.x), y: Math.round(b.y), age: +b.age.toFixed(2) })))
  await ev(`__tide.state.divePaused=false;true`)
  await sleep(180)
  check('吐泡与三连期间角色运行无异常，弹幕仍继续推进', await ev(`__tide.eBullets.every(b=>b.type==='ink') && __tide.jellyImages.frames.cast.naturalWidth===61`))
  check('运行期间无脚本异常或控制台错误', errors.length === 0, errors)
} catch (e) {
  fail++; errors.push(String(e && e.stack || e)); console.error('PROBE ERROR', e)
} finally {
  const report = { at: new Date().toISOString(), target, pass, fail, errors, results }
  writeFileSync(path.join(shots, 'jelly-report.json'), JSON.stringify(report, null, 2))
  console.log(`JELLY SUMMARY ${pass}/${pass + fail} errors=${errors.length}`)
  ws.close()
}

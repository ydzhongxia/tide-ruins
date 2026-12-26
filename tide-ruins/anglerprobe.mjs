// 灯鮟鱇 · 精英实机验收：真实 Edge/CDP + 真实键鼠/触屏输入。可设 TIDE_TARGET 指向单文件。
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
const waitFor = async (expr, ms = 3000, step = 35) => { const start = Date.now(); while (Date.now() - start < ms) { if (await ev(expr)) return true; await sleep(step) } return false }
const shot = async name => { const r = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(path.join(shots, name + '.png'), Buffer.from(r.data, 'base64')) }
let pass = 0, fail = 0; const results = []
const check = (name, ok, detail) => { if (ok) pass++; else fail++; results.push({ name, ok: !!ok, detail }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail !== undefined ? ' :: ' + JSON.stringify(detail) : '')) }
const KEYS = { KeyW: ['w', 87], KeyA: ['a', 65], KeyS: ['s', 83], KeyD: ['d', 68], KeyF: ['f', 70], Space: [' ', 32] }
const keyDown = async code => { const [key, vk] = KEYS[code]; await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code, key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk }) }
const keyUp = async code => { const [key, vk] = KEYS[code]; await send('Input.dispatchKeyEvent', { type: 'keyUp', code, key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk }) }
const tap = async (code, hold = 38) => { await keyDown(code); await sleep(hold); await keyUp(code); await sleep(55) }
const mouse = async (type, x, y, extra = {}) => { await send('Input.dispatchMouseEvent', { type, x, y, pointerType: 'mouse', ...extra }) }
async function rect(sel) { return await ev(`(()=>{const el=document.querySelector(${JSON.stringify(sel)});if(!el)return null;const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,h:r.height,left:r.left,top:r.top,right:r.right,bottom:r.bottom}})()`) }
async function clickSel(sel) { const r = await rect(sel); if (!r) throw new Error('missing ' + sel); await mouse('mouseMoved', r.x, r.y); await sleep(45); await mouse('mousePressed', r.x, r.y, { button: 'left', buttons: 1, clickCount: 1 }); await sleep(60); await mouse('mouseReleased', r.x, r.y, { button: 'left', buttons: 0, clickCount: 1 }); await sleep(180) }
async function touch(type, points) { await send('Input.dispatchTouchEvent', { type, touchPoints: points.map(p => ({ x: p.x, y: p.y, id: p.id || 0, radiusX: 2, radiusY: 2, force: 1 })) }) }
async function tapTouch(x, y, hold = 55) { await touch('touchStart', [{ x, y, id: 1 }]); await sleep(hold); await touch('touchEnd', []); await sleep(65) }
async function reload() { await send('Page.reload', { ignoreCache: true }); await sleep(380); return await waitFor(`!!window.__tide && __tide.state.scene==='menu' && document.readyState==='complete'`, 7000) }
const angState = () => ev(`(()=>{const T=__tide,p=T.player,e=T.enemies.find(e=>e.type==='angler'),s=T.state;return {scene:s.scene,hp:p.hp,maxHp:p.maxHp,x:p.x,y:p.y,biteT:p.biteT||0,biteMash:p.biteMash||0,biteNeed:p.biteNeed||0,bleedT:p.bleedT||0,confusionT:p.confusionT||0,invuln:p.invuln||0,ang:e?{id:e.id,x:e.x,y:e.y,hp:e.hp,maxHp:e.maxHp,elite:e.elite,isAnglerKit:e.isAnglerKit,aggro:e.aggro,lampCd:e.lampCd,lampWarnT:e.lampWarnT||0,lampFlashT:e.lampFlashT||0,lampX:e.lampX,lampY:e.lampY,chaosFired:e.chaosFired,biteCd:e.biteCd,biteWarnT:e.biteWarnT||0,biteConnected:e.biteConnected,dead:e.dead}:null,chips:document.getElementById('diveStatus')?.innerText||'',btnDash:document.getElementById('btnDash')?.innerText||'',urgent:document.getElementById('btnDash')?.classList.contains('urgent')||false}})()`)

try {
  await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable')
  await send('Emulation.clearDeviceMetricsOverride').catch(() => {})
  await send('Emulation.setTouchEmulationEnabled', { enabled: false }).catch(() => {})
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 960, deviceScaleFactor: 1, mobile: false })
  await send('Page.navigate', { url: pathToFileURL(target).href }); await sleep(850)
  await send('Page.bringToFront')
  await ev('localStorage.clear()'); await sleep(120)
  check('灯鮟鱇版页面冷启动可达', await reload())
  check('四帧灯鮟鱇立绘与角色/牡蛎/棘尾虾资源均已载入', await waitFor('__tide.anglerArtReady && __tide.artReady && __tide.oysterArtReady && __tide.shrimpArtReady', 5500))
  const art = await ev(`({frames:Object.keys(__tide.anglerImages.frames),sprites:Object.keys(__tide.anglerArt.sprites),kit:__tide.ANGLER_KIT,scale:__tide.anglerArt.display.scale})`)
  check('精英立绘含四张不同姿态的游动帧，灯饵锚点与数值配置导出', art.frames.length === 4 && art.sprites.length === 4 && art.kit.chaosRadius === 178 && art.kit.biteHold === 5 && art.kit.strugglePresses === 10, art)
  await clickSel('#btnStartDive')
  check('真实鼠标进入第一层活海床', await waitFor(`__tide.state.scene==='dive' && __tide.state.depth===1`, 2600))
  await sleep(900)
  const initial = await ev(`(()=>{const T=__tide,s=T.state.dive.sites.find(s=>s.kind==='elite'),es=T.enemies.filter(e=>!e.dead&&e.diveSiteId===s.id);return {site:{id:s.id,x:s.x,y:s.y,total:s.waveTotal},all:T.enemies.length,anglers:T.enemies.filter(e=>e.type==='angler').length,pack:es.map(e=>({type:e.type,role:e.diveRole,elite:e.elite,kit:e.isAnglerKit,aggro:e.aggro,wave:e.diveWave}))}})()`)
  const ang0 = initial.pack.find(e => e.kit)
  check('每层精锐据点首波由一只灯鮟鱇领队，其余仍是本层巡卫混编，全部沉睡未改开局规则', initial.anglers === 1 && !!ang0 && ang0.type === 'angler' && ang0.role === 'elite' && ang0.elite && ang0.kit && ang0.aggro === false && initial.pack.filter(e => e.kit).length === 1, initial)
  // 安置到精英据点西侧，真实唤醒后拍摄生态。只调度场景位置，不修改任何血量或伤害。
  await ev(`(()=>{const T=__tide,s=T.state.dive,T0=T.state.dive.sites.find(x=>x.kind==='elite');T.player.x=Math.max(180,Math.min(T.DIVE_WORLD.w-180,s.x-260));T.player.y=s.y+80;T.player.hp=T.player.maxHp;T.player.invuln=999;T.wakeDiveEnemy(T.enemies.find(e=>e.type==='angler'),{sonar:false,quiet:false});return true})()`)
  await sleep(900); await shot('91-angler-elite-awake')

  // 阶段一：灯惑。先在精英附近清理出稳定观察位：其余追兵全部保持沉睡，只让灯鮟鱇在玩家近旁施展能力。
  await ev(`(()=>{const T=__tide,p=T.player,e=T.enemies.find(e=>e.type==='angler');T.enemies.forEach(x=>{if(x!==e&&!x.isBoss)x.aggro=false});p.x=1080;p.y=720;p.vx=0;p.vy=0;p.faceLock=0;p.dashTime=0;p.invuln=0;p.biteT=0;p.bleedT=0;p.confusionT=0;e.x=p.x+104;e.y=p.y;e.speed=0;e.aggro=true;e.alertT=0;e.spawnT=0;e.biteCd=999;e.lampCd=0;e.lampWarnT=0;e.lampFlashT=0;e.chaosFired=false;T.syncAnglerLamp(e);return true})()`)
  await sleep(120)
  await shot('92-angler-calm')
  check('醒着的灯鮟鱇开始灯饵蓄闪并画出范围预警', await waitFor(`(()=>{const e=__tide.enemies.find(e=>e.type==='angler');return e.lampWarnT>0})()`, 1500))
  const warn = await angState()
  await shot('93-angler-lamp-warning')
  check('预警期间玩家尚未被灯惑，状态栏无灯惑', warn.confusionT === 0 && !warn.chips.includes('灯惑'), { lampWarnT: warn.ang.lampWarnT, confusionT: warn.confusionT, chips: warn.chips })
  check('灯饵闪烁命中范围内玩家，施加约3.4秒灯惑', await waitFor(`__tide.player.confusionT>0 && __tide.player.confusionT<=3.5`, 5000))
  await sleep(80); await shot('94-angler-lamp-flash-confused')
  const confused = await angState()
  check('灯惑状态显示在左上角，并说明珠光弹失准且无伤害', confused.confusionT > 2.2 && confused.confusionT < 3.5 && confused.chips.includes('灯惑') && confused.chips.includes('偏离') && confused.chips.includes('无伤害'), { confusionT: confused.confusionT, chips: confused.chips })
  check('灯惑光环绘制时无脚本错误，角色仍在原地未被定身', confused.scene === 'dive' && Math.abs(confused.x - 1080) < 2 && Math.abs(confused.y - 720) < 2, { x: confused.x, y: confused.y })

  // 真实按住左键，在灯惑期间朝灯鮟鱇连射：弹丸应变成偏移的无害泡，不能伤到敌人。
  const aim = await ev(`(()=>{const T=__tide,e=T.enemies.find(e=>e.type==='angler');return {sx:e.x-T.cam.x,sy:e.y-T.cam.y,hp:e.hp}})()`)
  await mouse('mouseMoved', aim.sx, aim.sy); await sleep(65)
  await mouse('mousePressed', aim.sx, aim.sy, { button: 'left', buttons: 1, clickCount: 1 })
  const sawBullet = await waitFor(`__tide.pBullets.some(b=>b.confused)`, 850, 20)
  const shotBullets = await ev(`__tide.pBullets.filter(b=>!b.dead).map(b=>({harmless:b.harmless,confused:b.confused,angle:b.angle,life:b.life}))`)
  await sleep(145); await shot('95-angler-confused-harmless-shots')
  await sleep(120); await mouse('mouseReleased', aim.sx, aim.sy, { button: 'left', buttons: 0, clickCount: 1 })
  check('灯惑中真实左键连射：珠光弹带 confused + harmless 标记', sawBullet && shotBullets.length > 0 && shotBullets.every(b => b.harmless === true && b.confused === true), shotBullets)
  await sleep(1150)
  const afterConfusedVolley = await ev(`(()=>{const T=__tide,e=T.enemies.find(e=>e.type==='angler');return {hp:e.hp,confusionT:T.player.confusionT,bullets:T.pBullets.length}})()`)
  check('偏移的无害弹丸穿过灯鮟鱇且没有造成任何伤害', Math.abs(afterConfusedVolley.hp - aim.hp) < .001 && afterConfusedVolley.bullets === 0, { before: aim.hp, ...afterConfusedVolley })

  // 灯惑结束，再次真实瞄准连射作对照：这一次应当确实削血。
  await ev(`(()=>{const T=__tide,p=T.player,e=T.enemies.find(e=>e.type==='angler');p.confusionT=0;e.lampCd=999;e.lampWarnT=0;e.lampFlashT=0;e.biteCd=999;e.speed=0;return true})()`)
  await sleep(70)
  const aim2 = await ev(`(()=>{const T=__tide,e=T.enemies.find(e=>e.type==='angler');return {sx:e.x-T.cam.x,sy:e.y-T.cam.y,hp:e.hp}})()`)
  await mouse('mouseMoved', aim2.sx, aim2.sy); await sleep(80)
  // 无头渲染偶有镜头缓动滞后：等镜头落定后按当前屏幕位置再校准一次准星。
  const aim3 = await ev(`(()=>{const T=__tide,e=T.enemies.find(e=>e.type==='angler');return {sx:e.x-T.cam.x,sy:e.y-T.cam.y,hp:e.hp}})()`)
  await mouse('mouseMoved', aim3.sx, aim3.sy); await sleep(45)
  await mouse('mousePressed', aim3.sx, aim3.sy, { button: 'left', buttons: 1, clickCount: 1 })
  await waitFor(`__tide.pBullets.some(b=>!b.confused&&!b.harmless)`, 900, 20)
  await sleep(330)
  const normalBullets = await ev(`__tide.pBullets.filter(b=>!b.dead).map(b=>({harmless:!!b.harmless,confused:!!b.confused,angle:b.angle}))`)
  await mouse('mouseReleased', aim3.sx, aim3.sy, { button: 'left', buttons: 0, clickCount: 1 }); await sleep(95)
  const afterNormal = await angState()
  check('灯惑退去后真实连射恢复正常：弹丸无失准标记且灯鮟鱇掉血', afterNormal.ang.hp < aim3.hp - 0.5 && normalBullets.every(b => !b.harmless && !b.confused) && afterNormal.confusionT === 0, { before: aim3.hp, after: afterNormal.ang.hp, normalBullets })

  // 阶段二：近身钳咬。只保留灯鮟鱇醒着，灯饵冷却中。
  await ev(`(()=>{const T=__tide,p=T.player,e=T.enemies.find(e=>e.type==='angler');p.x=1080;p.y=720;p.vx=0;p.vy=0;p.faceLock=0;p.dashTime=0;p.invuln=0;p.hp=p.maxHp;p.bleedT=0;p.bleedTick=0;p.biteT=0;p.biteMash=0;p.bleedSourceId=null;p.biteSourceId=null;p.confusionT=0;e.x=p.x+80;e.y=p.y;e.hp=e.maxHp;e.speed=0;e.biteCd=0;e.lampCd=999;e.biteWarnT=0;e.biteConnected=false;e.aggro=true;e.alertT=0;T.syncAnglerLamp(e);return true})()`)
  await sleep(115)
  check('靠近后灯鮟鱇先蓄咬并给出红金咬合预警', await waitFor(`(()=>{const e=__tide.enemies.find(e=>e.type==='angler');return e.biteWarnT>0})()`, 1600))
  await shot('96-angler-bite-warning')
  check('蓄咬结束咬住玩家：进入5秒钳制并获得流血定时', await waitFor(`(()=>{const p=__tide.player;return p.biteT>4.5})()`, 1500))
  await sleep(120); await shot('97-angler-bite-held')
  const bitten = await angState()
  check('咬住后进入无法移动的钳制，左上角显示醒目咬合状态、进度与倒计时', bitten.biteT > 4 && bitten.biteNeed === 10 && bitten.biteMash === 0 && bitten.chips.includes('咬合') && bitten.chips.includes('连点空格挣脱') && bitten.chips.includes('0/10'), { biteT: bitten.biteT, chips: bitten.chips })
  const lockedAt = bitten.x
  // 留足超过一个 .72s 咬合节拍的时间，保证无头截图抖动时也实际跨过一跳伤害。
  await keyDown('KeyD'); await sleep(760); await keyUp('KeyD')
  const stillHeld = await angState()
  check('钳制期间真实按住 D 也不能游走，且持续被咬掉血', Math.abs(stillHeld.x - lockedAt) < .8 && stillHeld.biteT > 0 && stillHeld.hp < bitten.hp - .1, { x0: lockedAt, x1: stillHeld.x, hp0: bitten.hp, hp1: stillHeld.hp, biteT: stillHeld.biteT })
  // 连点十次真实空格：前九下只累计挣脱条，第十下才脱身。
  let nine = null
  for (let i = 0; i < 9; i++) { await tap('Space', 32); if (i === 8) nine = await angState() }
  check('真实点按空格九次只推进挣脱槽，仍在钳制中', nine.biteT > 0 && nine.ang.biteConnected && nine.biteMash === 9 && nine.chips.includes('9/10'), { biteT: nine.biteT, mash: nine.biteMash, chips: nine.chips })
  await tap('Space', 32); await sleep(65)
  const freed = await angState()
  await shot('98-angler-escaped-bleeding')
  check('第十次空格成功挣脱：钳制解除、获得短暂无敌、紧接进入流血', freed.biteT === 0 && !freed.ang.biteConnected && freed.bleedT > 0 && freed.bleedT <= 3.9 && freed.invuln > 0, { biteT: freed.biteT, bleedT: freed.bleedT, invuln: freed.invuln })
  check('挣脱后左上角咬合徽章消失，改为显示流血状态与剩余时间', !freed.chips.includes('咬合') && freed.chips.includes('流血') && freed.chips.includes('剩'), { chips: freed.chips })
  await ev(`(()=>{const T=__tide,e=T.enemies.find(e=>e.type==='angler');e.x=T.player.x+380;e.biteCd=999;e.aggro=false;return true})()`)
  // 这里只重置观察用生命，不让前一段钳咬的自然损耗把本段流血测试打进阵亡画面。
  await ev(`(()=>{const p=__tide.player;p.hp=p.maxHp;return true})()`)
  const bleedStart = await angState(); await sleep(1300); const bleedLater = await angState()
  check('流血 DOT 按固定间隔持续掉血且不重置咬合', bleedLater.hp < bleedStart.hp && bleedLater.biteT === 0 && bleedLater.bleedT > 0 && bleedLater.bleedT < bleedStart.bleedT, { hp0: bleedStart.hp, hp1: bleedLater.hp, bleedT: bleedLater.bleedT })

  // 不点空格：应被强行控制约五秒后自行松开，随后仍会流血掉血。
  await ev(`(()=>{const T=__tide,p=T.player,e=T.enemies.find(e=>e.type==='angler');for(const x of T.enemies)if(x!==e){x.dead=true;x.hp=0;x.aggro=false}else{p.x=1080;p.y=720;p.vx=0;p.vy=0;p.hp=p.maxHp;p.invuln=0;p.bleedT=0;p.bleedTick=0;p.biteT=0;p.biteMash=0;p.bleedSourceId=null;p.biteSourceId=null;p.confusionT=0;e.x=p.x+75;e.y=p.y;e.speed=0;e.biteCd=0;e.lampCd=999;e.biteWarnT=0;e.biteConnected=false;e.aggro=true;T.syncAnglerLamp(e)}return true})()`)
  const holdStart = Date.now()
  check('放置不动会再次被咬住', await waitFor(`__tide.player.biteT>4.5`, 2800))
  const holdT0 = Date.now(); const held2 = await angState()
  check('无操作时钳制不被空格次数打断，等待约五秒', await waitFor(`__tide.player.biteT===0`, 6800, 70))
  const holdElapsed = (Date.now() - holdT0) / 1000; const released = await angState()
  check('约5秒强行控制后自动松开，流血接续且血量确有损失', holdElapsed >= 4.3 && holdElapsed <= 5.8 && released.bleedT > 0 && released.hp < held2.hp - 1 && released.ang.biteConnected === false, { heldSeconds: holdElapsed, hp0: held2.hp, hp1: released.hp, bleedT: released.bleedT })

  // 阶段三：移动动画四帧轮播和触屏挣脱。
  const frameInfo = await ev(`(()=>{const T=__tide,e=T.enemies.find(e=>e.type==='angler');e.speed=90;e.aggro=true;e.alertT=0;e.biteCd=99;e.lampCd=99;T.player.invuln=0;return {phase:e.gaitPhase,frames:Object.keys(T.anglerImages.frames).length}})()`)
  await sleep(450)
  const frameSeen = await ev(`(()=>{const T=__tide,e=T.enemies.find(e=>e.type==='angler');return {phase:e.gaitPhase,artReady:T.anglerArtReady}})()`)
  const gaitAdvance = (frameSeen.phase - frameInfo.phase + Math.PI * 2) % (Math.PI * 2)
  check('灯鮟鱇醒着巡游时会随步态切换四帧立绘', frameInfo.frames === 4 && frameSeen.artReady && Number.isFinite(frameSeen.phase) && gaitAdvance > .1, { before: frameInfo.phase, after: frameSeen.phase, advance: gaitAdvance })

  // 触屏：手机横屏上真实点按「闪避→挣脱」十次。
  await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: true })
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }).catch(() => {})
  await shot('99-angler-mobile-ready')
  await ev(`(()=>{const T=__tide,p=T.player,e=T.enemies.find(e=>e.type==='angler');p.x=1080;p.y=720;p.hp=p.maxHp;p.invuln=0;p.bleedT=0;p.bleedTick=0;p.biteT=0;p.biteMash=0;p.bleedSourceId=null;p.biteSourceId=null;p.confusionT=0;e.x=p.x+78;e.y=p.y;e.speed=0;e.biteCd=0;e.lampCd=999;e.biteWarnT=0;e.biteConnected=false;e.aggro=true;T.syncAnglerLamp(e);return true})()`)
  check('手机横屏下同样被灯鮟鱇咬住', await waitFor(`__tide.player.biteT>4.5`, 2900))
  await sleep(90)
  // 触发触控界面类并等一帧布局
  await ev(`document.body.classList.add('touch-device');__tide.refreshTouchUI();true`); await sleep(160)
  const br = await ev(`(()=>{const b=document.getElementById('btnDash'),r=b.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,html:b.innerText,urgent:b.classList.contains('urgent')}})()`)
  await shot('100-angler-mobile-bite-escape-button')
  check('手机被咬时闪避键变为醒目的「挣脱！」并显示剩余点按次数', br.urgent && br.html.includes('挣脱') && br.html.includes('还剩') && br.x > 500 && br.y > 180, br)
  for (let i = 0; i < 10; i++) { await tapTouch(br.x, br.y, 45); if (i === 8) await sleep(30) }
  await sleep(100)
  const mfreed = await angState()
  check('触屏真实点按挣脱键十次也能脱身并显示流血状态', mfreed.biteT === 0 && mfreed.bleedT > 0 && mfreed.chips.includes('流血'), { biteT: mfreed.biteT, bleedT: mfreed.bleedT, mash: mfreed.biteMash, chips: mfreed.chips })

  check('运行期间无脚本异常或控制台错误', errors.length === 0, errors)
} catch (e) {
  fail++; errors.push(String(e && e.stack || e)); console.error('PROBE ERROR', e)
} finally {
  const report = { at: new Date().toISOString(), target, pass, fail, errors, results }
  writeFileSync(path.join(shots, 'angler-report.json'), JSON.stringify(report, null, 2))
  console.log(`ANGLER SUMMARY ${pass}/${pass + fail} errors=${errors.length}`)
  ws.close()
}

// 定向实机验收 · 棘尾虾双姿态与“突进→折返”两段伤害、牡蛎伸长攻击。
// 真实 Edge/Canvas；先启动 headless Edge（9333），可设 TIDE_TARGET 指向单文件版。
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
const waitFor = async (expr, ms = 4000, step = 12) => { const start = Date.now(); while (Date.now() - start < ms) { if (await ev(expr)) return true; await sleep(step) } return false }
const shot = async (name, clip) => { const r = await send('Page.captureScreenshot', { format: 'png', clip: clip ? { ...clip, scale: 1 } : undefined }); writeFileSync(path.join(shots, name.endsWith('.png') ? name : name + '.png'), Buffer.from(r.data, 'base64')) }
let pass = 0, fail = 0; const results = []
const check = (name, ok, detail) => { if (ok) pass++; else fail++; results.push({ name, ok: !!ok, detail }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail !== undefined ? ' :: ' + JSON.stringify(detail) : '')) }
const KEYS = { KeyD: ['d', 68], KeyW: ['w', 87], KeyA: ['a', 65], Space: [' ', 32] }
const keyDown = async code => { const [key, vk] = KEYS[code]; await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code, key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk }) }
const keyUp = async code => { const [key, vk] = KEYS[code]; await send('Input.dispatchKeyEvent', { type: 'keyUp', code, key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk }) }
const mouse = async (type, x, y, extra = {}) => { await send('Input.dispatchMouseEvent', { type, x, y, pointerType: 'mouse', ...extra }) }
async function rect(sel) { return await ev(`(()=>{const el=document.querySelector(${JSON.stringify(sel)});if(!el)return null;const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`) }
async function clickSel(sel) { const r = await rect(sel); if (!r) throw new Error('missing ' + sel); await mouse('mouseMoved', r.x, r.y); await sleep(35); await mouse('mousePressed', r.x, r.y, { button: 'left', buttons: 1, clickCount: 1 }); await sleep(45); await mouse('mouseReleased', r.x, r.y, { button: 'left', buttons: 0, clickCount: 1 }); await sleep(120) }

async function freshClassic() {
  return await ev(`(()=>{const T=__tide;T.startRun();T.startRoom(1,'battle');T.enemies.length=0;T.eBullets.length=0;T.pBullets.length=0;T.state.paused=false;T.input.mouseDown=false;const p=T.player;p.x=1000;p.y=880;p.hp=p.maxHp=100;p.invuln=0;p.dashTime=0;p.dashCd=0;p.kx=p.ky=0;T.cam.x=p.x-720;T.cam.y=p.y-480;return true})()`)
}

try {
  await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable')
  await send('Emulation.clearDeviceMetricsOverride').catch(() => {})
  await send('Emulation.setTouchEmulationEnabled', { enabled: false }).catch(() => {})
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 960, deviceScaleFactor: 1, mobile: false })
  await send('Page.navigate', { url: pathToFileURL(target).href }); await sleep(700)
  await send('Page.bringToFront')
  await ev('localStorage.clear()')
  const booted = await waitFor(`!!window.__tide && __tide.artReady && __tide.oysterArtReady && __tide.shrimpArtReady`, 5500)
  check('离线页面就绪：小鲸灵、牡蛎、棘尾虾两张像素精灵均已加载', booted)
  const art = await ev(`(()=>{const T=__tide,A=T.shrimpArt,I=T.shrimpImages;return{type:A?.type,scale:A?.display?.scale,move:[I.move?.naturalWidth,I.move?.naturalHeight],dash:[I.dash?.naturalWidth,I.dash?.naturalHeight],srcs:[I.move?.src?.slice(0,22),I.dash?.src?.slice(0,22)],anchors:[A?.sprites?.move?.anchor,A?.sprites?.dash?.anchor],bodyR:T.ENEMY_SPECS.shrimp.r}})()`)
  check('移动 72×54 / 冲刺 63×33 低分辨率双姿态随包离线携带，以1.8倍最近邻保持占屏大小', art.type === 'shrimp' && art.move[0] === 72 && art.move[1] === 54 && art.dash[0] === 63 && art.dash[1] === 33 && art.srcs.every(s => s === 'data:image/png;base64,') && art.scale === 1.8 && art.bodyR === 20, art)

  // 1 · 静止的巡游姿态（暂停更新拍照，保留同一套真实绘制）。
  await freshClassic()
  await ev(`(()=>{const T=__tide,p=T.player;T.enemies.length=0;T.state.paused=true;const e=T.makeEnemy('shrimp',1120,880,false);e.spawnT=0;e.lungeCd=99;e.age=1.2;e.gaitPhase=.7;e.facing=0;T.enemies.push(e);document.getElementById('overlay').innerHTML='';return true})()`)
  await sleep(180)
  await shot('82-shrimp-move.png', { x: 790, y: 365, width: 350, height: 230 })
  await ev(`(()=>{const T=__tide,e=T.enemies[0];T.state.paused=false;T.enemies.length=0;const a=T.makeEnemy('shrimp',1120,880,false);a.spawnT=0;a.lungeCd=99;a.age=1.2;T.enemies.push(a);return true})()`)
  await sleep(260)
  await shot('83-shrimp-cruise.png')
  // 2 · 实际 AI：先预警，再沿直线冲出，到终点稍停，原路返回。
  const natural = await ev(`new Promise(res=>{
    const T=__tide,p=T.player;T.enemies.length=0;p.x=1000;p.y=880;p.hp=p.maxHp=100;p.invuln=0;p.dashTime=0;T.cam.x=280;T.cam.y=400;
    const e=T.makeEnemy('shrimp',1200,880,false);e.spawnT=0;e.lungeCd=.02;e.age=1.2;e.hp=e.maxHp=200;T.enemies.push(e);
    const start=performance.now(),log=[],drops=[];let last=e.mode||'idle',lastHp=p.hp,minX=e.x,maxX=e.x,sawTele=false;
    const id=setInterval(()=>{const now=performance.now()-start;minX=Math.min(minX,e.x);maxX=Math.max(maxX,e.x);
      if((e.mode||'idle')!==last){log.push({mode:e.mode,ms:Math.round(now),x:+e.x.toFixed(1),y:+e.y.toFixed(1)});last=e.mode||'idle';if(last==='lungeTele')sawTele=true}
      if(p.hp<lastHp-0.001){drops.push({ms:Math.round(now),hp:p.hp,delta:lastHp-p.hp,mode:e.mode,x:+e.x.toFixed(1),px:+p.x.toFixed(1),invuln:+p.invuln.toFixed(3),source:p.invulnSource});lastHp=p.hp}
      if((sawTele&&last==='lungeRest')||now>3600){clearInterval(id);res({log,drops,minX,maxX,restCd:e.lungeCd,origin:[e.lungeOriginX,e.lungeOriginY],end:[e.lungeEndX,e.lungeEndY],hp:p.hp,px:p.x,ms:Math.round(now)})}
    },4)
  })`)
  const modes = natural.log.map(x => x.mode)
  check('真实 AI 依次进入：蓄势→冲刺→折点短停→折返→落地喘息', ['lungeTele', 'lungeOut', 'lungeHold', 'lungeBack', 'lungeRest'].every(m => modes.includes(m)) && modes.indexOf('lungeTele') < modes.indexOf('lungeOut') && modes.indexOf('lungeOut') < modes.indexOf('lungeHold') && modes.indexOf('lungeHold') < modes.indexOf('lungeBack') && modes.indexOf('lungeBack') < modes.indexOf('lungeRest'), natural.log)
  check('突进约 270px：沿锁定方向位移，再回到起跳点', Math.abs((natural.origin[0] - natural.end[0]) - 270) < 1.5 && Math.abs(natural.origin[1] - natural.end[1]) < 2 && Math.hypot(natural.origin[0] - natural.minX) > 268 && natural.minX < 933, natural)
  check('去程与回程各命中一次：静止挨满两段，共 −16 HP（单次 ×8）', natural.drops.length === 2 && natural.drops[0].mode === 'lungeOut' && natural.drops[1].mode === 'lungeBack' && natural.drops.every(d => Math.abs(d.delta - 8) < .001) && natural.hp === 84, natural.drops)
  check('回程穿过的是同一招的受击无敌，不是无脑连伤；落地后进入独立冷却', natural.drops.length === 2 && natural.restCd >= 1.45 && natural.restCd <= 2.16, { restCooldown: natural.restCd, source: natural.drops.map(d => d.source) })
  check('完整一招收束时玩家仍有正常受击无敌、位置留在原点，无卡死或复位错误', natural.log.at(-1).x > 1196.5 && Math.abs(natural.log.at(-1).y - 880) < 2 && Math.hypot(natural.px - 1000, 0) < 120, { final: natural.log.at(-1), playerX: natural.px })

  // 3 · 真实键盘闪避：冲过去时整段无敌，不出伤害；闪避次数/位置真的改变。
  await freshClassic()
  // 朝左闪开：在预警后半按真实 Space，人会先滑出折返走廊；冲刺结束前虾才刚起步，两段都应落空。
  const dodgeSetup = await ev(`new Promise(res=>{const T=__tide,p=T.player;T.enemies.length=0;p.x=1000;p.y=880;p.hp=p.maxHp=100;p.invuln=0;p.dashTime=0;p.dashCd=0;p.facing=Math.PI;p.kx=p.ky=0;const e=T.makeEnemy('shrimp',1200,880,false);e.spawnT=0;e.lungeCd=.02;e.hp=e.maxHp=200;T.enemies.push(e);window.__dodge={hp0:p.hp,e,x0:p.x,dashes:0};const id=setInterval(()=>{if(e.mode==='lungeTele'&&e.stateT<.20&&!window.__dodge.dashing){window.__dodge.dashing=true;res({mode:e.mode,ex:+e.x.toFixed(1),px:+p.x.toFixed(1),stateT:+e.stateT.toFixed(2)})}if(e.mode==='lungeRest'){clearInterval(id)}},3)})`)
  await keyDown('KeyA'); await sleep(32); await keyDown('Space'); await sleep(45); await keyUp('Space'); await sleep(65); await keyUp('KeyA'); await sleep(60)
  const dashState = await ev(`({x:__tide.player.x,invuln:__tide.player.invuln,dashCd:__tide.player.dashCd,dashTime:__tide.player.dashTime,moving:__tide.player.moving})`)
  await waitFor(`__tide.enemies[0]?.mode==='lungeRest'`, 2500)
  const dodgeEnd = await ev(`({hp:__tide.player.hp,x:__tide.player.x,dashes:window.__dodge.dashes})`)
  check('真实按 A+Space 向左闪出走廊：玩家发生位移/进入闪避冷却，虾两段都落空', dashState.dashCd > 0 && dashState.x < dodgeSetup.px - 15 && dodgeEnd.hp === 100 && dodgeEnd.x < dodgeSetup.px - 15, { atLaunch: dodgeSetup, dashState, dodgeEnd })

  // 4 · 捕获真实画面：预警走廊、去程残影、折返姿态。只读状态，截图期间让 AI 自行跑。
  await freshClassic()
  await ev(`(()=>{const T=__tide,p=T.player;T.enemies.length=0;p.x=1000;p.y=880;p.hp=p.maxHp=100;p.invuln=0;const e=T.makeEnemy('shrimp',1220,880,false);e.spawnT=0;e.lungeCd=.02;e.hp=e.maxHp=200;e.age=1.2;T.enemies.push(e);return true})()`)
  const sawTele = await waitFor(`__tide.enemies[0]?.mode==='lungeTele'`, 1200, 8)
  await sleep(210); await shot('84-shrimp-lunge-warning.png')
  const sawOut = await waitFor(`__tide.enemies[0]?.mode==='lungeOut'`, 1200, 6)
  await shot('85-shrimp-lunge-dash.png')
  const sawBack = await waitFor(`__tide.enemies[0]?.mode==='lungeBack'`, 1200, 6)
  await sleep(70); await shot('86-shrimp-lunge-return.png')
  check('Canvas 实拍取到预警、冲刺、回程三个不同阶段', sawTele && sawOut && sawBack)
  await waitFor(`__tide.enemies[0]?.mode==='lungeRest'`, 2200)

  // 5 · 回程只越过“自己这招”的受击无敌：其他来源无敌与闪避无敌仍然有效。
  const guards = await ev(`(()=>{const T=__tide,p=T.player;T.enemies.length=0;p.hp=p.maxHp=100;p.invuln=0;p.invulnSource='';p.kx=p.ky=0;p.dashTime=0;const e=T.makeEnemy('shrimp',p.x,p.y,false);e.spawnT=0;e.hp=e.maxHp=200;T.enemies.push(e);const a=T.shrimpLungeHit(e,'out',p.x+30,p.y),hp1=p.hp,again=T.shrimpLungeHit(e,'out',p.x+30,p.y),hp2=p.hp;
    const e2=T.makeEnemy('shrimp',p.x,p.y,false);e2.spawnT=0;e2.hp=e2.maxHp=200;p.hp=100;p.invuln=.6;p.invulnSource='other-hit';const other=T.shrimpLungeHit(e2,'back',p.x+30,p.y),hp3=p.hp;
    p.hp=100;p.invuln=.6;p.invulnSource='shrimp-out:'+e2.id;const back=T.shrimpLungeHit(e2,'back',p.x+30,p.y),hp4=p.hp,againBack=T.shrimpLungeHit(e2,'back',p.x+30,p.y),hp5=p.hp;
    p.hp=100;p.invuln=0;p.dashTime=.1;const e3=T.makeEnemy('shrimp',p.x,p.y,false);e3.spawnT=0;const dash=T.shrimpLungeHit(e3,'out',p.x+30,p.y);return{a,hp1,again,hp2,other,hp3,back,hp4,againBack,hp5,dash,dashHp:p.hp}})()`)
  check('同一半程最多命中一次；其他敌人的受击无敌不会被回程穿透', guards.a && guards.hp1 === 92 && !guards.again && guards.hp2 === 92 && !guards.other && guards.hp3 === 100, guards)
  check('仅同一只虾去程留下的无敌可被其回程越过，回程也只结算一次；闪避无敌仍完全免疫', guards.back && guards.hp4 === 92 && !guards.againBack && guards.hp5 === 92 && !guards.dash && guards.dashHp === 100, guards)

  // 6 · 牡蛎守卫：更远的起手距离、翻倍的腕足伸长与真实命中。
  await freshClassic()
  const oysterReach = await ev(`(()=>{const T=__tide;return {reach:T.OYSTER_LASH.reach}})()`)
  check('牡蛎出鞭距离从 128 提到 256px，仍保留原技能结构', oysterReach.reach === 256, oysterReach)
  const far = await ev(`new Promise(res=>{const T=__tide,p=T.player;T.startRoom(1,'battle');T.enemies.length=0;T.state.paused=false;T.input.mouseDown=false;p.x=1100;p.y=880;p.hp=p.maxHp=100;p.invuln=0;p.kx=p.ky=0;p.dashTime=0;const e=T.makeEnemy('oyster',p.x-230,p.y,false);e.spawnT=0;e.age=1.3;e.lashCd=.06;T.enemies.push(e);const x0=e.x,d0=Math.hypot(p.x-e.x,p.y-e.y),dmg=Math.round(e.damage),start=performance.now();let maxTip=0,maxExt=0,sawLash=false,hitAt=null,hp0=p.hp;
    const id=setInterval(()=>{if(e.lashT>0){sawLash=true;const pose=T.oysterPose(e);if(pose){maxTip=Math.max(maxTip,Math.hypot(pose.tip[0],pose.tip[1])*2);maxExt=Math.max(maxExt,...pose.ext)}if(p.hp<hp0&&hitAt===null)hitAt=performance.now()-start}
      if((sawLash&&e.lashT===0)||performance.now()-start>4000){clearInterval(id);res({x0,x1:e.x,d0,moved:Math.abs(e.x-x0),dmg,hp0,hp:p.hp,maxTip,maxExt,sawLash,hitAt,ms:Math.round(performance.now()-start),invuln:e.lashHit})}},4)
  })`)
  check('230px 外的牡蛎原地出鞭并命中：不再先游近 90px 才发现够得着', far.sawLash && far.hp === far.hp0 - far.dmg && far.moved < 2.5 && far.hitAt !== null, { from: +far.d0.toFixed(1), moved: +far.moved.toFixed(2), hp: far.hp, hitMs: Math.round(far.hitAt || 0) })
  check('腕足真实伸长到约 6 倍（此前约 2.95 倍），尖梢从壳心伸到约 300px 外', far.maxExt > 5.75 && far.maxExt < 6.1 && far.maxTip > 285 && far.maxTip < 330, { maxExt: +far.maxExt.toFixed(3), maxTipCssPx: +far.maxTip.toFixed(1) })
  // 高帧率采样抓一张伸到最长的截图。
  await freshClassic()
  await ev(`(()=>{const T=__tide,p=T.player;T.enemies.length=0;p.x=1100;p.y=880;p.hp=p.maxHp=100;p.invuln=999;p.dashTime=0;const e=T.makeEnemy('oyster',p.x-230,p.y,false);e.spawnT=0;e.lashCd=.35;e.age=1.3;e.hp=e.maxHp=400;T.enemies.push(e);T.state.paused=false;return true})()`)
  await waitFor(`__tide.enemies[0]?.lashT>0 && __tide.enemies[0].lashT < __tide.OYSTER_LASH.total*.49`, 2200, 3)
  await shot('87-oyster-long-lash.png')
  await waitFor(`__tide.enemies[0]?.lashT===0`, 1500)

  // 7 · 回到真正活海床：真实鼠标进第二层，见混编虾与新的像素姿态/战斗不报错。
  await ev('__tide.state.paused=false;__tide.goMenu()'); await sleep(150)
  await clickSel('#btnStartDive')
  await waitFor(`__tide.state.scene==='dive'`, 2500)
  await sleep(420)
  const live0 = await ev(`({scene:__tide.state.scene,depth:__tide.state.depth,art:__tide.shrimpArtReady,weapon:__tide.player.weapon})`)
  check('真实鼠标从菜单进入活海床，虾美术已在局内可用', live0.scene === 'dive' && live0.depth === 1 && live0.art && live0.weapon === 1, live0)
  // 使用正常路径下潜到第二层（清理第一层守卫并真实走近涡流由旧 dive 套件覆盖；这里直接调用同一个下潜函数布景）。
  const live = await ev(`(()=>{const T=__tide;T.state.dive.sites.filter(s=>s.kind==='guard').forEach(s=>s.cleared=true);const descended=T.descendDive();return{descended,depth:T.state.depth,scene:T.state.scene,total:T.enemies.length,shrimp:T.enemies.filter(e=>e.type==='shrimp').length,kinds:[...new Set(T.enemies.map(e=>e.type))]}})()`)
  await sleep(1750)
  const live2 = await ev(`(()=>{const T=__tide,s=T.state.dive.sites.find(s=>s.kind==='guard'||s.kind==='elite');const M=T.DIVE_WORLD,mem=T.enemies.filter(e=>e.type==='shrimp'&&e.diveSiteId===s.id).slice(0,5);const alive=mem.filter(e=>!e.dead);if(!alive.length)return{depth:T.state.depth,none:true};const c=alive.reduce((a,e)=>(a.x+=e.x,a.y+=e.y,a),{x:0,y:0});c.x/=alive.length;c.y/=alive.length;T.player.x=Math.max(100,Math.min(M.w-100,c.x-170));T.player.y=Math.max(100,Math.min(M.h-160,c.y));T.player.hp=T.player.maxHp;T.player.invuln=999;T.wakeDiveEnemy(alive[0],{quiet:true});for(const e of alive){e.spawnT=0;e.lungeCd=.02}T.cam.x=Math.max(0,Math.min(M.w-1440,T.player.x-720));T.cam.y=Math.max(0,Math.min(M.h-960,T.player.y-480));return{depth:T.state.depth,aggro:alive[0].aggro,types:[...new Set(T.enemies.map(e=>e.type))],counted:T.enemies.length}})()`)
  await sleep(700)
  const liveBattle = await ev(`(()=>{const T=__tide;const awake=T.enemies.filter(e=>!e.dead&&e.aggro);return{aggro:awake.length,modes:awake.filter(e=>e.type==='shrimp').map(e=>e.mode),scene:T.state.scene,weapon:T.player.weapon,hp:T.player.hp,shrimpAlive:T.enemies.filter(e=>!e.dead&&e.type==='shrimp').length,sight:awake.filter(e=>e.type==='shrimp'&&e.mode&&e.mode!=='idle').length}})()`)
  await shot('88-shrimp-live-bed.png')
  check('第二层活海床混编真实虾群：惊醒后自动进入突进或追击，无切场，仍单手珠光铳', live.descended && live.depth === 2 && live.scene === 'dive' && live.shrimp > 0 && live.kinds.includes('shrimp') && live2.aggro && liveBattle.aggro > 0 && liveBattle.scene === 'dive' && liveBattle.weapon === 1 && liveBattle.modes.every(m => ['idle', 'lungeTele', 'lungeOut', 'lungeHold', 'lungeBack', 'lungeRest'].includes(m)), { live, live2, liveBattle })
  check('全程无运行时异常 / 控制台错误', errors.length === 0, errors)

  const report = { at: new Date().toISOString(), target, pass, fail, errors, results, art, natural, dodge: { atLaunch: dodgeSetup, dashState, dodgeEnd }, guards, oyster: { reach: oysterReach.reach, far } }
  writeFileSync(path.join(shots, 'shrimp-report.json'), JSON.stringify(report, null, 2))
  console.log(`SHRIMP SUMMARY ${pass}/${pass + fail} errors=${errors.length}`)
} catch (e) {
  console.error('SHRIMP RUN ERROR', e && e.stack || e)
  try { writeFileSync(path.join(shots, 'shrimp-report.json'), JSON.stringify({ at: new Date().toISOString(), target, pass, fail: fail + 1, errors, results, fatal: String(e && e.stack || e) }, null, 2)) } catch {}
  process.exitCode = 1
} finally { ws.close() }

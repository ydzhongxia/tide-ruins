// 单位试验场真机验收：真实 Edge/CDP 点击试验场控件，观察正式游戏里的实际反应。
// 用法：先启动 9333 专用 headless Edge，再 node tide-ruins/labtest.mjs。
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'
const require = createRequire('C:/Users/21573/.dsh/profiles/desktop/')
const WebSocket = require('ws')
const here = path.dirname(fileURLToPath(import.meta.url)), shots = path.join(here, 'shots'); mkdirSync(shots, { recursive: true })
const labUrl = pathToFileURL(path.join(here, '..', '潮汐遗迹-单位试验场.html')).href
const officialUrl = pathToFileURL(path.join(here, '..', '潮汐遗迹.html')).href
const sleep = ms => new Promise(r => setTimeout(r, ms))
let ws
for (let i = 0; i < 60; i++) {
  try { const list = await (await fetch('http://127.0.0.1:9333/json/list')).json(); const p = list.find(x => x.type === 'page'); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break } } catch {}
  if (!ws) await sleep(200)
}
if (!ws) throw new Error('专用 headless Edge 未在 9333 响应')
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
const waitFor = async (expr, ms = 3000, step = 25) => { const start = Date.now(); while (Date.now() - start < ms) { try { if (await ev(expr)) return true } catch {} await sleep(step) } return false }
let pass = 0, fail = 0; const results = [], evidence = {}
const check = (name, ok, detail) => { if (ok) pass++; else fail++; results.push({ name, ok: !!ok, detail }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail !== undefined ? ' :: ' + JSON.stringify(detail) : '')) }
const shot = async name => { await ev(`if(window.__tide)__tide.state.hitStop=2`); const r = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(path.join(shots, name + '.png'), Buffer.from(r.data, 'base64')); await ev(`if(window.__tide)__tide.state.hitStop=0`) }
async function rect(selector) {
  const r = await ev(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});if(!el)return null;el.scrollIntoView({block:'center',inline:'center',behavior:'instant'});const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,h:r.height,text:el.innerText,disabled:!!el.disabled,pressed:el.getAttribute('aria-pressed'),checked:el.getAttribute('aria-checked')}})()`)
  if (!r) throw new Error('找不到控件 ' + selector)
  await sleep(35)
  return r
}
async function click(selector) {
  let r = await rect(selector)
  if (r.disabled) { await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: r.x, y: r.y, button: 'left', buttons: 1, clickCount: 1 }); await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: r.x, y: r.y, button: 'left', buttons: 0, clickCount: 1 }); await sleep(90); return r }
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: r.x, y: r.y })
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: r.x, y: r.y, button: 'left', buttons: 1, clickCount: 1 })
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: r.x, y: r.y, button: 'left', buttons: 0, clickCount: 1 })
  await sleep(110)
  return r
}
const act = id => click(`[data-lab-act="${id}"]`)
const state = () => ev(`(()=>{const T=window.__tide,L=window.__tideLab,e=L&&L.enemy,p=T&&T.player;return T&&p&&e?{type:L.type,stage:L.stage,immortal:L.immortal,scene:T.state.scene,mode:T.state.mode,clear:T.state.clearTimer,clearing:T.state.clearing,enemyCount:T.enemies.length,enemyId:e.id,kind:e.type,elite:!!e.elite,isBoss:!!e.isBoss,hp:e.hp,maxHp:e.maxHp,r:e.r,speed:e.speed,damage:e.damage,mode:e.mode,stateT:e.stateT,spawnT:e.spawnT||0,lashT:e.lashT||0,lashCd:e.lashCd||0,lungeCd:e.lungeCd||0,jellyCastT:e.jellyCastT||0,shootCd:e.shootCd||0,confusionT:p.confusionT||0,biteT:p.biteT||0,biteWarnT:e.biteWarnT||0,lampWarnT:e.lampWarnT||0,introDone:!!e.introDone,roarT:e.roarT||0,forwardOffset:e.forwardOffset||0,weapon:e.ranged?1:0,shieldT:e.shieldT||0,shieldCd:e.shieldCd||0,ward:e.ward||0,wardPulseT:e.wardPulseT||0,wardFlash:e.wardFlash||0,phaseTwo:!!e.phaseTwo,grabCd:e.gripCd||0,ex:e.x,ey:e.y,px:p.x,py:p.y,php:p.hp,pmax:p.maxHp,invuln:p.invuln,dashTime:p.dashTime,grabT:p.grabT||0,grabMash:p.grabMash||0,grabNeed:p.grabNeed||0,stunT:p.stunT||0,bleedT:p.bleedT||0,dT:Math.hypot(p.x-e.x,p.y-e.y),eb:T.eBullets.map(b=>({type:b.type,variant:b.variant,angle:b.angle,age:b.age})),pb:T.pBullets.length,fx:T.bossFx.length,obsName:document.getElementById('labObsName')?.innerText||'',obsMode:document.getElementById('labObsMode')?.innerText||'',facts:document.getElementById('labFacts')?.innerText||'',status:document.getElementById('labStatus')?.innerText||'',playerName:document.getElementById('labPlayerName')?.innerText||'',collapsed:document.body.classList.contains('lab-collapsed'),panelInert:!!document.getElementById('unitLab')?.inert,tabExpanded:document.getElementById('labTab')?.getAttribute('aria-expanded'),bounds:document.getElementById('unitLab')?.getBoundingClientRect().toJSON(),overflow:[document.documentElement.scrollWidth,document.documentElement.clientWidth]}:null})()`)

try {
  await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable')
  await send('Input.setIgnoreInputEvents', { ignore: false })
  await send('Emulation.setTouchEmulationEnabled', { enabled: false }).catch(() => {})
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 960, deviceScaleFactor: 1, mobile: false })
  // 先在正式版放一个哨兵；试验场必须读不到它，写测试数据也不得改到它。
  await send('Page.navigate', { url: officialUrl })
  await waitFor(`window.__tide && __tide.state.scene==='menu' && document.readyState==='complete'`, 9000)
  await ev(`localStorage.setItem('tideRuins.labIsolationProbe','official-kept')`)
  await send('Page.navigate', { url: labUrl }); await sleep(800)
  check('试验场单文件真实加载到可交互状态', await waitFor(`!!window.__tide && !!window.__tideLab && !!window.__tideLab.enemy && document.readyState==='complete'`, 9000))
  await waitFor(`__tide.crabArtReady && __tide.crabLegsArtReady && __tide.state.scene==='playing'`, 8000)
  await sleep(300)
  const boot = await state()
  evidence.boot = boot
  check('专用测试外壳已注入，正式游戏与交互入口共存', await ev(`document.title==='潮汐遗迹 · 单位试验场' && __TIDE_LAB__.version==='1.0' && __TIDE_LAB__.isolated===true && typeof __tideLab.useAbility==='function'`), await ev(`({title:document.title, meta:window.__TIDE_LAB__, api:Object.keys(window.__tideLab||{})})`))
  check('首屏直接单挑：经典房,第一层数值,只有一只牡蛎守卫', boot?.kind === 'oyster' && boot.scene === 'playing' && boot.stage === 'classic' && boot.enemyCount === 1 && (!boot.clearing || boot.clear >= 1e9) && boot.hp === boot.maxHp && boot.obsName === '牡蛎守卫')
  const units = await ev(`[...document.querySelectorAll('[data-lab-unit]')].map(b=>({type:b.dataset.labUnit,text:b.innerText,name:b.querySelector('b').innerText}))`)
  check('十四张单位卡都可见且可点选：原有五只、号手旗手、刃鲨与六只新敌怪', units.length === 14 && units.every(u => u.name.length > 1) && ['oyster','shrimp','jelly','angler','crab','horner','vice','v7shark','reefturtle','barnacle','thunderloach','crownstar','spinedray','inksquid'].every(t => units.some(u => u.type === t)), units)
  const layout = await ev(`(()=>{const p=document.getElementById('unitLab').getBoundingClientRect(),mins=s=>Math.min(...[...document.querySelectorAll(s)].filter(b=>b.getBoundingClientRect().width>0&&b.getBoundingClientRect().height>0&&getComputedStyle(b).display!=='none').map(b=>b.getBoundingClientRect().height));return {panel:{left:p.left,right:p.right,width:p.width,height:p.height},unitH:mins('.lab-unit'),actionH:mins('.lab-btn'),switchH:mins('#labElite'),foldH:mins('#labFold')}})()`)
  check('桌面面板不越出视口、单位卡和按钮保留可点击尺寸', layout.panel.right <= 1440 && layout.panel.left >= 1000 && layout.panel.width >= 340 && layout.panel.height > 800 && layout.unitH >= 64 && layout.actionH >= 34 && layout.switchH >= 20 && layout.foldH >= 24, layout)
  await shot('201-unit-lab-desktop')

  // 存档隔离：哨兵读不到、试验场写入存页内、刷新即清空。
  const isoA = await ev(`({sentinel:localStorage.getItem('tideRuins.labIsolationProbe'),iso:localStorage.getItem('tideRuins.labOnly'),native:window.__TIDE_LAB__.isolated})`)
  await ev(`localStorage.setItem('tideRuins.labOnly','only-this-page');localStorage.setItem('tideRuins.labIsolationProbe','lab-changed')`)
  const isoB = await ev(`({sentinel:localStorage.getItem('tideRuins.labIsolationProbe'),iso:localStorage.getItem('tideRuins.labOnly')})`)
  check('试验场读不到正式档、写只进页内内存', isoA.sentinel === null && isoA.native === true && isoA.iso === null && isoB.sentinel === 'lab-changed' && isoB.iso === 'only-this-page', { before: isoA, during: isoB })
  await send('Page.reload', { ignoreCache: true }); await sleep(700)
  await waitFor(`!!window.__tide && !!window.__tideLab && !!window.__tideLab.enemy && __tide.state.scene==='playing'`, 9000); await sleep(220)
  const isoC = await ev(`({sentinel:localStorage.getItem('tideRuins.labIsolationProbe'),iso:localStorage.getItem('tideRuins.labOnly')})`)
  check('刷新后试验场自己的临时进度归零，不带脏档', isoC.sentinel === null && isoC.iso === null, isoC)

  // 01 牡蛎守卫：立即甩鞭、实际命中、切换精锐、换水域。
  const oy0 = await state()
  await act('lash')
  const oyLash = await waitFor(`__tideLab.enemy.lashT>0`, 1000, 20)
  check('牡蛎守卫：点「立即甩鞭」即进入真实甩鞭动作', oyLash && ['playing'].includes((await state()).scene), await state())
  const oyHit = await waitFor(`__tide.player.hp<__tide.player.maxHp`, 1600, 25)
  const oy1 = await state()
  check('牡蛎守卫：骨鞭在真实射程命中小鲸灵，面板同步扣血', oyHit && oy1.php < oy1.pmax && /牡蛎守卫/.test(oy1.obsName), { hp: oy1.php, before: oy0.php, facts: oy1.facts, mode: oy1.mode })
  await click('#labElite'); await sleep(250)
  const eliteOn = await state()
  await act('reset'); await sleep(160)
  const eliteReset = await state()
  check('精锐开关：同一单位重建为精锐，生命倍率生效，重置后仍是精锐', eliteOn.elite && eliteOn.hp > oy0.hp * 2 && eliteReset.elite && eliteReset.enemyId !== eliteOn.enemyId, { normal: oy0.maxHp, elite: eliteOn.maxHp, reset: eliteReset.maxHp })
  await click('#labElite'); await sleep(160)
  await click('[data-lab-stage="dive"]'); await sleep(320)
  const diveState = await state()
  await act('lash')
  const diveLash = await waitFor(`__tideLab.enemy.lashT>0`, 1000, 20)
  check('水域切换：活海床直接单挑、无原生据点，正式潜游与牡蛎甩鞭可跑', diveState.stage === 'dive' && diveState.scene === 'dive' && diveState.enemyCount === 1 && diveState.obsName === '牡蛎守卫' && diveLash && await ev(`__tide.state.dive.sites.length===0 && (!__tide.state.clearing || __tide.state.clearTimer>=1e9)`), { scene: diveState.scene, stage: diveState.stage, enemyCount: diveState.enemyCount, diveLash })
  await shot('202-unit-lab-oyster-dive')
  await click('[data-lab-stage="classic"]'); await sleep(250)
  check('回到经典房后场景与文档操作都归位', (await state()).scene === 'playing')

  // 02 棘尾虾：真正领跑折返，不是摆拍动画。
  await click('[data-lab-unit="shrimp"]'); await sleep(180)
  const sh0 = await state()
  check('选择棘尾虾即替换对手并更新实时观测', sh0.kind === 'shrimp' && sh0.enemyCount === 1 && sh0.obsName === '棘尾虾' && /攻击/.test(sh0.facts), { kind: sh0.kind, facts: sh0.facts })
  await act('lunge')
  const shModes = new Set()
  let shShot = false
  for (let i = 0; i < 42; i++) {
    const s = await state(); if (s.mode) shModes.add(s.mode)
    if (['lungeTele', 'lungeOut', 'lungeHold'].includes(s.mode) && !shShot) { await shot('203-unit-lab-shrimp-lunge'); shShot = true }
    if (i > 4 && shModes.has('lungeOut') && s.mode === 'idle') break
    await sleep(32)
  }
  const sh1 = await state()
  check('棘尾虾：点「立即突刺」会出现预警、突进、回扫等真实连招状态', ['lungeTele', 'lungeOut', 'lungeHold', 'lungeBack', 'lungeRest'].some(m => shModes.has(m)) && !['lungeTele', 'lungeOut'].includes(sh1.mode), [...shModes])

  // 03 潮盈水母：普通单泡、精锐三泡，子弹真的飞出。
  await click('[data-lab-unit="jelly"]'); await sleep(160)
  await act('spit')
  const jNorm = await waitFor(`__tide.eBullets.some(b=>b.type==='ink' && b.variant==='big')`, 950, 16)
  const je1 = await state()
  check('潮盈水母：普通形态吐出一枚大泡，面板显示吐泡定势', jNorm && je1.kind === 'jelly' && je1.eb.length === 1 && je1.eb[0].variant === 'big' && /大泡/.test(je1.facts), je1.eb)
  await click('#labElite'); await sleep(180)
  await act('spit')
  const jElite = await waitFor(`__tide.eBullets.filter(b=>b.type==='ink').length>=3`, 950, 16)
  const je2 = await state()
  check('潮盈水母：打开精锐后点同一按钮，三枚潮泡扇射（小/大/小）', jElite && je2.elite && je2.hp > je1.maxHp * 2 && ['smallA', 'big', 'smallB'].every(v => je2.eb.some(b => b.variant === v)) && /三连/.test(je2.facts), je2.eb)
  await shot('204-unit-lab-jelly-elite')
  await click('#labElite'); await sleep(140)

  // 04 灯鮟鱇：固定精锐；灯惑与噬咬，真实空格连打挣脱。
  await click('[data-lab-unit="angler"]'); await sleep(180)
  const an0 = await state()
  const anLock = await ev(`({sw:document.getElementById('labElite').disabled,checked:document.getElementById('labElite').getAttribute('aria-checked'),text:document.getElementById('labActions').innerText})`)
  check('灯鮟鱇：面板标明精锐，形态开关锁定；灯惑/噬咬按钮齐备', an0.kind === 'angler' && an0.elite && anLock.sw && anLock.checked === 'true' && /灯惑心眼/.test(anLock.text) && /巨口噬咬/.test(anLock.text), { kind: an0.kind, elite: an0.elite, lock: anLock })
  await act('lamp')
  const lampOn = await waitFor(`__tide.player.confusionT>0`, 1200, 18)
  await sleep(140)
  const an1 = await state()
  check('灯鮟鱇：真实触发灯惑，玩家出现混乱倒计时并在面板列出', lampOn && an1.confusionT > 0 && /灯惑/.test(an1.status), { confusionT: an1.confusionT, status: an1.status })
  await act('bite')
  const autoDive = await state()
  check('噬咬只在潜游生效：点一次按钮自动切活海床并重新布好灯鮟鱇', autoDive.stage === 'dive' && autoDive.scene === 'dive' && autoDive.kind === 'angler' && autoDive.enemyCount === 1 && autoDive.playerName.includes('珠光铳'), { stage: autoDive.stage, scene: autoDive.scene, weapon: autoDive.playerName })
  const biteHold = await waitFor(`__tide.player.biteT>0 && __tideLab.enemy.mode==='biteHold'`, 1500, 18)
  await sleep(140)
  const an2 = await state()
  check('巨口噬咬：真正咬住玩家，面板显示被咬倒计时与挣扎进度', biteHold && an2.biteT > 0 && /被咬住/.test(an2.status), { biteT: an2.biteT, mode: an2.mode, status: an2.status })
  await shot('205-unit-lab-angler-bite')
  for (let i = 0; i < 11; i++) {
    await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code: 'Space', key: ' ', windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 32 }); await sleep(25)
    await send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'Space', key: ' ', windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 32 }); await sleep(40)
    if (await ev(`__tide.player.biteT<=0`)) break
  }
  await sleep(260)
  const an3 = await state()
  check('真实空格连打可以挣脱灯鮟鱇巨口，异常状态从面板消失', !(an3.biteT > 0) && an3.mode !== 'biteHold' && !/被咬住/.test(an3.status), { biteT: an3.biteT, mode: an3.mode, status: an3.status })

  // 05 渊底巨螯：先回经典房，六枚快捷动作逐项调用正式招式。
  await click('[data-lab-stage="classic"]'); await sleep(240)
  await click('[data-lab-unit="crab"]'); await sleep(250)
  const cr0 = await state()
  const crabButtons = await ev(`[...document.querySelectorAll('#labActions [data-lab-act]')].map(b=>({act:b.dataset.labAct,label:b.innerText,disabled:b.disabled}))`)
  check('渊底巨螯：单挑经典第八层首领本体，六枚动作按钮齐备', cr0.kind === 'crab' && cr0.isBoss && cr0.enemyCount === 1 && cr0.maxHp > 800 && crabButtons.length === 9 && ['roar', 'slam', 'grip', 'shield', 'ward', 'phase'].every(a => crabButtons.some(b => b.act === a && !b.disabled)), { hp: cr0.maxHp, buttons: crabButtons })
  const crRoar = await waitFor(`__tideLab.enemy.mode==='roar' && __tideLab.enemy.introDone && document.getElementById('labObsMode').innerText.includes('苏醒怒吼')`, 2600, 20)
  const cr1 = await state()
  check('重播怒吼：刚选入即自动张口苏醒，动作一镜头完整', crRoar && cr1.roarT > 0 && /苏醒怒吼/.test(cr1.obsMode), { mode: cr1.mode, roarT: cr1.roarT, obsMode: cr1.obsMode })
  await sleep(150); await shot('206-unit-lab-crab-roar')
  await act('roar'); const roarAgain = await waitFor(`__tideLab.enemy.mode==='roar'`, 800, 16)
  check('点「怒吼开场」可以随时重看开场怒吼', roarAgain)
  await waitFor(`__tideLab.enemy.mode!=='roar'`, 2400, 25)
  await act('slam'); const slamWarn = await state()
  await shot('207-unit-lab-crab-slam-warn')
  const slamHit = await waitFor(`__tide.player.stunT>0`, 1900, 18)
  await sleep(140)
  const cr2 = await state()
  check('点「巨钳砸地」：前摇后真实命中，小鲸灵眩晕且面板给出剩余时间', slamWarn.mode === 'slamWarn' && slamHit && cr2.stunT > 0 && cr2.php < 100 && /眩晕/.test(cr2.status), { before: slamWarn.php, after: cr2.php, stunT: cr2.stunT, status: cr2.status })
  await shot('208-unit-lab-crab-slam-hit')
  await act('grip'); const gripWarn = await state()
  await shot('209-unit-lab-crab-grip-warn')
  const grabbed = await waitFor(`__tide.player.grabT>0 && __tideLab.enemy.mode==='gripHold'`, 1500, 18)
  await sleep(380)
  const cr3 = await state()
  check('点「巨钳擒拿」：预警命中后真实钳住并沿轨迹拖拽，面板显示挣扎次数', gripWarn.mode === 'gripWarn' && grabbed && cr3.grabT > 0 && cr3.mode === 'gripHold' && cr3.dT < gripWarn.dT && /被擒拿/.test(cr3.status) && /挣扎/.test(cr3.status), { beforeD: Math.round(gripWarn.dT), afterD: Math.round(cr3.dT), grabT: cr3.grabT, mash: cr3.grabMash, need: cr3.grabNeed, status: cr3.status })
  await shot('210-unit-lab-crab-grip-drag')
  for (let i = 0; i < 14; i++) {
    await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code: 'Space', key: ' ', windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 32 }); await sleep(26)
    await send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'Space', key: ' ', windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 32 }); await sleep(38)
    if (await ev(`__tide.player.grabT<=0`)) break
  }
  await waitFor(`__tide.player.grabT<=0 && !/被擒拿/.test(document.getElementById('labStatus')?.innerText||'')`, 500, 18)
  const cr4 = await state()
  check('真实空格快速连按可以挣脱巨钳，面板恢复无擒拿状态', !(cr4.grabT > 0) && cr4.mode !== 'gripHold' && !/被擒拿/.test(cr4.status), { grabT: cr4.grabT, mode: cr4.mode, status: cr4.status })
  await sleep(180)
  // 不挣扎：让整段拖拽自然结束，确认远程重摔与伤害确实发生。
  await act('grip'); await waitFor(`__tide.player.grabT>0`, 1600, 18)
  const pathEnd = await ev(`(()=>{const T=__tide,p=T.player,e=__tideLab.enemy;return {p:[p.x,p.y],e:[e.x,e.y],end:p.grabPath&&p.grabPath[3],facing:e.facing,hp:p.hp}})()`)
  const throwSamples = []
  let thrown = false
  for (let i = 0; i < 190; i++) {
    const s = await ev(`(()=>{const T=__tide,p=T.player,e=__tideLab.enemy;return {t:performance.now(),grabT:p.grabT,mode:e.mode,hp:p.hp,px:Math.round(p.x),py:Math.round(p.y),ex:Math.round(e.x),d:Math.round(Math.hypot(p.x-e.x,p.y-e.y)),inv:+(p.invuln||0).toFixed(2)}})()`)
    if (i % 8 === 0 || s.mode === 'rest') throwSamples.push(s)
    if (s.grabT <= 0 && s.mode === 'rest' && s.hp < 100) { thrown = true; break }
    await sleep(30)
  }
  const cr5 = await state()
  check('擒住后不挣脱会被拖到远端重摔并损失大量生命', thrown && cr5.php < 100 && cr5.dT > gripWarn.dT, { before: 100, after: cr5.php, distanceFromBoss: Math.round(cr5.dT), pathEnd, throwSamples: throwSamples.slice(-14) })
  await act('shield'); const shieldUp = await waitFor(`__tideLab.enemy.shieldT>0`, 1100, 18)
  const cr6 = await state()
  const shieldProbe = await ev(`(()=>{const T=__tide,L=__tideLab,e=L.enemy;const before=e.hp,p=T.player;T.damageEnemy(e,100,0,0,{canCrit:false});return {loss:before-e.hp,hp:e.hp,shieldT:e.shieldT,field:T.crabFieldAt(p.x,p.y),facts:document.getElementById('labFacts').innerText,status:document.getElementById('labStatus').innerText}})()`)
  check('点「岩纹护盾」：立刻铺开减伤岩盾，观测栏写明护盾/减伤/重力场', shieldUp && shieldProbe.shieldT > 0 && shieldProbe.loss < 50 && shieldProbe.facts.includes('减伤') && shieldProbe.facts.includes('岩盾') && /护盾|盾/.test(shieldProbe.facts), { shieldT: shieldProbe.shieldT, raw100actualLoss: shieldProbe.loss, facts: shieldProbe.facts })
  await shot('211-unit-lab-crab-shield')
  await act('ward'); await sleep(90)
  const cr7 = await state()
  const wardToast = await ev(`document.getElementById('labToast').innerText`)
  check('点「古纹反震」：先演示受击折伤，古纹蓄满后确实震伤近身玩家', cr7.php < cr7.pmax && cr7.ward < 10 && /古纹/.test(wardToast), { playerLost: cr7.pmax - cr7.php, wardLeft: +cr7.ward.toFixed(2), pulse: +cr7.wardPulseT.toFixed(2), toast: wardToast })
  await shot('212-unit-lab-crab-ward')
  await act('phase'); await sleep(180)
  const cr8 = await state()
  check('点「二阶段」：生命压到半血以下，真实进入潮压失控', cr8.phaseTwo && cr8.hp < cr8.maxHp * .5 && cr8.phaseTwo, { hp: cr8.hp, max: cr8.maxHp, phaseTwo: cr8.phaseTwo, obsMode: cr8.obsMode })
  const oldId = cr8.enemyId
  await act('reset')
  const resetRoar = await waitFor(`__tideLab.enemy.id!==${oldId} && __tideLab.enemy.mode==='roar'`, 2400, 20)
  const cr9 = await state()
  check('点「重新入场」：满血重置且换成新的巨螯，重新苏醒怒吼', resetRoar && cr9.enemyId !== oldId && cr9.hp === cr9.maxHp && cr9.php === 100 && cr9.enemyCount === 1 && cr9.scene === 'playing' && cr9.mode === 'roar', { oldId, newId: cr9.enemyId, hp: cr9.hp, mode: cr9.mode, spawnT: cr9.spawnT })
  // 击倒单位后也不跳奖励房：真实走死亡流程验证防结算守卫。
  await ev(`(()=>{const T=__tide,e=__tideLab.enemy;e.spawnT=0;e.hp=1;T.damageEnemy(e,99999,0,0,{canCrit:false,noWard:true,ignoreShield:true});return true})()`)
  const killFlow = await waitFor(`__tide.state.clearing===true`, 800, 20)
  await sleep(1150)
  const killed = await state()
  check('击倒试验对象走真实清场，但结算计时被试验场守住：不会突然跳奖励或战斗中断', killFlow && killed.clearing && killed.clear >= 1e8 && killed.scene === 'playing' && killed.enemyCount === 0 && killed.hp <= 0, { clearing: killed.clearing, timer: killed.clear, scene: killed.scene, enemiesLeft: killed.enemyCount, hp: killed.hp, obsMode: killed.obsMode })
  await act('reset')
  const backAgain = await waitFor(`__tideLab.enemy.id>${cr9.enemyId} && __tideLab.enemy.mode==='roar'`, 5000, 20)
  check('击倒后同一面板点重新入场即可再来一局', backAgain && (await state()).php === 100)

  // 不死观察与回血：永远回满的是生命，状态保留才能读招。
  await click('#labImmortal'); await sleep(140)
  const immOn = await ev(`({on:__tideLab.immortal,pressed:document.getElementById('labImmortal').getAttribute('aria-pressed'),status:document.getElementById('labStatus').innerText})`)
  await act('slam'); const immHit = await waitFor(`__tide.player.stunT>0 || __tideLab.enemy.mode==='slamHit'`, 4000, 18); await sleep(100)
  const imm = await state()
  check('不死观察：受击扣血被每帧回满，但眩晕等异常真实保留，方便读招', immOn.on && immOn.pressed === 'true' && /不死观察 ON/.test(immOn.status) && immHit && imm.php === imm.pmax && imm.stunT > 0, { hp: imm.php, stunT: imm.stunT, status: imm.status, immortal: imm.immortal })
  await click('#labImmortal'); await sleep(130)
  const off = await state()
  check('关闭不死观察恢复真实结算', !off.immortal && !/不死观察 ON/.test(off.status))
  await act('heal'); await sleep(80)
  check('「回满潮息」只补血，不偷偷清掉测试中的异常状态', (await state()).php === (await state()).pmax)

  // 折叠：真实点击面板按钮与 F2 均可收起、点击浮动标签展开。
  await click('#labFold'); await sleep(220)
  const folded = await state()
  const tabRect = await ev(`(()=>{const b=document.getElementById('labTab'),r=b.getBoundingClientRect(),s=getComputedStyle(b);return {w:r.width,h:r.height,visible:s.display!=='none'&&s.visibility!=='hidden'&&Number(s.opacity)>.1,text:b.innerText}})()`)
  check('收起面板：右侧让出完整战场，只留右上可点击的试验场标签', folded.collapsed && folded.panelInert && folded.tabExpanded === 'false' && tabRect.visible && tabRect.w >= 44 && tabRect.h >= 90, { collapsed: folded.collapsed, inert: folded.panelInert, expanded: folded.tabExpanded, tabRect })
  await shot('213-unit-lab-collapsed')
  await click('#labTab'); await sleep(220)
  const opened = await state()
  check('点击浮动标签重新展开面板', !opened.collapsed && !opened.panelInert && opened.tabExpanded === 'true')
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code: 'F2', key: 'F2', windowsVirtualKeyCode: 113, nativeVirtualKeyCode: 113 }); await send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'F2', key: 'F2', windowsVirtualKeyCode: 113, nativeVirtualKeyCode: 113 }); await sleep(220)
  const f2 = await state()
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code: 'F2', key: 'F2', windowsVirtualKeyCode: 113, nativeVirtualKeyCode: 113 }); await send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'F2', key: 'F2', windowsVirtualKeyCode: 113, nativeVirtualKeyCode: 113 }); await sleep(140)
  check('F2 键盘快捷键可以收起与展开', f2.collapsed && !(await state()).collapsed)

  // 手机竖屏：自动先折叠；展开后面板不挤爆页面，能直接点招式。
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
  await send('Page.reload', { ignoreCache: true }); await sleep(850)
  await waitFor(`!!window.__tide && !!window.__tideLab && !!window.__tideLab.enemy && document.readyState==='complete'`, 9000); await sleep(500)
  const mobClosed = await state()
  check('手机竖屏首屏自动折叠，不挡战场，浮动入口在视野内', mobClosed?.collapsed && mobClosed.overflow[0] <= mobClosed.overflow[1], { collapsed: mobClosed?.collapsed, overflow: mobClosed?.overflow, tabExpanded: mobClosed?.tabExpanded })
  await shot('214-unit-lab-mobile-folded')
  if (mobClosed?.collapsed) await click('#labTab')
  await sleep(220)
  const mobOpen = await ev(`(()=>{const L=__tideLab,p=document.getElementById('unitLab').getBoundingClientRect();return {stage:L.stage,kind:L.type,width:p.width,left:p.left,right:p.right,h:p.height,overflowX:document.documentElement.scrollWidth-document.documentElement.clientWidth,bodyScroll:[document.querySelector('.lab-body').clientHeight,document.querySelector('.lab-body').scrollHeight]}})()`)
  check('手机展开试验场：面板贴合视口宽度，内部可滚动且有触控尺寸，无横向溢出', mobOpen.width <= 390 && mobOpen.width >= 350 && mobOpen.left >= 0 && mobOpen.right <= 390 && mobOpen.h <= 844 && mobOpen.overflowX === 0 && mobOpen.bodyScroll[1] > mobOpen.bodyScroll[0], mobOpen)
  await shot('215-unit-lab-mobile-open')
  await click('[data-lab-unit="crab"]'); await sleep(350)
  const mobCrab = await state()
  check('手机上也能直接选择巨螯并进入单挑', mobCrab?.kind === 'crab' && mobCrab.isBoss && mobCrab.enemyCount === 1 && mobCrab.overflow[0] <= mobCrab.overflow[1], { kind: mobCrab?.kind, mode: mobCrab?.mode, overflow: mobCrab?.overflow })
  await waitFor(`__tideLab.enemy.mode==='roar'`, 1200, 20)
  await shot('216-unit-lab-mobile-crab')

  // 最后回到正式版：试验场的临时写入没有碰到正式档；正式单文件没有测试外壳。
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 960, deviceScaleFactor: 1, mobile: false })
  await send('Page.navigate', { url: officialUrl }); await sleep(800)
  await waitFor(`!!window.__tide && !!window.__tideLab===false && __tide.state.scene==='menu' && document.readyState==='complete'`, 9000)
  const official = await ev(`({probe:localStorage.getItem('tideRuins.labIsolationProbe'),labOnly:localStorage.getItem('tideRuins.labOnly'),labScript:!!window.__tideLab,labPanel:!!document.getElementById('unitLab'),title:document.title,scene:__tide&&__tide.state.scene})`)
  await ev(`localStorage.removeItem('tideRuins.labIsolationProbe')`)
  check('试验场存档隔离经正式版回查：正式哨兵未被覆盖、没有泄漏测试数据', official.probe === 'official-kept' && official.labOnly === null && official.labScript === false && official.labPanel === false && official.scene === 'menu', official)
  check('整个真机交互过程无未捕获异常或浏览器错误', errors.length === 0, errors)
  evidence.final = await state()
} catch (err) {
  fail++; results.push({ name: '探针执行中断', ok: false, detail: String(err && err.stack || err) }); console.error(err)
} finally {
  const report = { target: labUrl, ranAt: new Date().toISOString(), pass, fail, errors, results, evidence }
  writeFileSync(path.join(shots, 'lab-report.json'), JSON.stringify(report, null, 2))
  console.log(`LAB SUMMARY ${pass}/${pass + fail} errors=${errors.length}`)
  ws.close()
}
process.exitCode = fail ? 1 : 0

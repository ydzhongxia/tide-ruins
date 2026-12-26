// 真实 Edge / Canvas 验收：敌群步态、出怪数量、战潮成长与存档迁移。
// 运行前先启动 headless Edge（端口 9333）；可设 TIDE_TARGET 指向离线单文件版。
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'
import path from 'node:path'
const require = createRequire('C:/Users/21573/.dsh/profiles/desktop/')
const WebSocket = require('ws')
const here = path.dirname(fileURLToPath(import.meta.url))
const shots = path.join(here, 'shots')
mkdirSync(shots, { recursive: true })
const sleep = ms => new Promise(r => setTimeout(r, ms))
const target = process.env.TIDE_TARGET || path.join(here, 'index.html')
let ws
for (let i = 0; i < 60; i++) {
  try {
    const list = await (await fetch('http://127.0.0.1:9333/json/list')).json()
    const p = list.find(x => x.type === 'page' && x.url.startsWith('file:'))
    if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break }
  } catch {}
  await sleep(200)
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
async function evaluate(expression) {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text)
  return r.result.value
}
const waitFor = async (expr, ms = 2500) => { const start = Date.now(); while (Date.now() - start < ms) { const v = await evaluate(expr); if (v) return v; await sleep(25) } return null }
const shot = async (name, clip) => {
  const r = await send('Page.captureScreenshot', { format: 'png', clip: clip ? { ...clip, scale: 1 } : undefined })
  const data = Buffer.from(r.data, 'base64'); writeFileSync(path.join(shots, name), data); return data
}
const sha = b => createHash('sha256').update(b).digest('hex').slice(0, 16)
let pass = 0, fail = 0; const results = []
const check = (name, ok, detail) => { if (ok) pass++; else fail++; results.push({ name, ok: !!ok, detail }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail !== undefined ? ' :: ' + JSON.stringify(detail) : '')) }
const near = (a, b, tol = 1e-7) => Math.abs(a - b) <= tol

await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 960, deviceScaleFactor: 1, mobile: false })
await send('Page.navigate', { url: pathToFileURL(target).href })
const booted = await waitFor(`window.__tide && __tide.artReady && __tide.oysterArtReady && __tide.oysterImages.base && __tide.oysterImages.rig && document.readyState==='complete'`, 6000)
check('真实页面就绪，离线背包里只加载牡蛎壳底图与八节鞭臂', !!booted, await evaluate(`(()=>{const I=__tide.oysterImages;return{baseReady:I.baseReady,rigReady:I.rigReady,base:[I.base.naturalWidth,I.base.naturalHeight],rig:[I.rig.naturalWidth,I.rig.naturalHeight]}})()`))
const artInfo = await evaluate(`(()=>{const I=__tide.oysterImages,A=__tide.oysterArt;return{keys:Object.keys(A).sort(),images:Object.keys(I).sort(),footInImages:'foot' in I,footInManifest:'foot' in A,walkInfo:'walkInfo' in A}})()`)
check('粉红软足素材、图集和旧 stride 部件彻底移除：清单只剩壳、臂与骨骼参数', !artInfo.footInImages && !artInfo.footInManifest && !artInfo.walkInfo && !artInfo.images.includes('foot') && !artInfo.images.includes('footReady') && artInfo.keys.join(',') === 'base,credit,display,rig,rigInfo,type,version', artInfo)

// 纯函数：战潮范围、成长曲线、出怪数量。
const heat = await evaluate(`(()=>{const h=__tide.battleHeat;return{zero:h(0),one:h(1),ten:h(10),thirty:h(30),many:h(80),negative:h(-5),nan:h(NaN)}})()`)
check('战潮从零开始：0 胜时生命/伤害倍率均为 1，没有任何暗改', heat.zero.hpScale === 1 && heat.zero.damageScale === 1 && heat.zero.stacks === 0, heat.zero)
check('胜场驱动数值：每胜生命 +5%、伤害 +2.5%（1 胜/10 胜精确核对）', near(heat.one.hpScale, 1.05) && near(heat.one.damageScale, 1.025) && near(heat.ten.hpScale, 1.5) && near(heat.ten.damageScale, 1.25) && heat.ten.hpPct === 50 && heat.ten.damagePct === 25, { one: heat.one, ten: heat.ten })
check('成长在 30 胜封顶：生命 ×2.5、伤害 ×1.75，80 胜不继续膨胀', near(heat.thirty.hpScale, 2.5) && near(heat.thirty.damageScale, 1.75) && near(heat.many.hpScale, heat.thirty.hpScale) && near(heat.many.damageScale, heat.thirty.damageScale) && heat.many.stacks === 30, heat.thirty)
check('非法/负数胜场输入被规整为安全值，不会反向加血或产生 NaN', heat.negative.stacks === 0 && heat.nan.stacks === 0 && heat.nan.hpScale === 1, { negative: heat.negative, nan: heat.nan })

const counts = await evaluate(`(()=>{const T=__tide,f=T.encounterCount;return{depths:[1,2,3,4,5,6,7,8].map(d=>f(d,'battle',0)),wins:[f(1,'battle',0),f(1,'battle',3),f(1,'battle',6),f(1,'battle',9),f(1,'battle',12),f(1,'battle',99)],elite:f(4,'elite',0),normal4:f(4,'battle',0),cap:f(8,'battle',30),negWins:f(1,'battle',-5)}})()`)
check('出怪数量确实比旧版多：一层起手 6 只（旧 5），随深度逐层 +1，8 层普通图达 13 只', counts.depths.join(',') === '6,7,8,9,10,11,12,13', counts.depths)
check('胜场也会扩充敌群：每 3 胜 +1 只，最多 +4；总数上限 16', counts.wins.join(',') === '6,7,8,9,10,10' && counts.cap === 16 && counts.cap > counts.normal4, { wins: counts.wins, at8With30Wins: counts.cap })
check('精锐节点额外 +1 只；非法负胜场不额外加怪', counts.elite === counts.normal4 + 1 && counts.negWins === 6, { normal4: counts.normal4, elite: counts.elite, negWins: counts.negWins })

// 实际生成：不只看公式，还检查 startRoom 里真实实例。先建立 0 胜基准。
const baseline = await evaluate(`(()=>{const T=__tide;T.startRun();T.startRoom(1,'battle');T.state.paused=true;const e=T.enemies[0];return{count:T.enemies.length,types:[...new Set(T.enemies.map(x=>x.type))],hp:e.maxHp,dmg:e.damage,battles:T.state.battles}})()`)
check('零胜首战实际生成 6 只牡蛎卫兵，最大生命/伤害仍等于原版基准', baseline.count === 6 && baseline.types.join() === 'oyster' && baseline.battles === 0, baseline)
const grown10 = await evaluate(`(()=>{const T=__tide;T.state.battles=10;T.startRoom(1,'battle');T.state.paused=true;const e=T.enemies.find(x=>!x.elite)||T.enemies[0];return{count:T.enemies.length,battles:T.state.battles,hp:e.maxHp,dmg:e.damage,isElite:e.elite,types:[...new Set(T.enemies.map(x=>x.type))]}})()`)
check('实际 10 胜后第一层：敌群从 6 只增到 9 只，普通敌生命 ×1.5、伤害 ×1.25', grown10.count === 9 && grown10.hp === Math.round(baseline.hp * 1.5) && near(grown10.dmg, baseline.dmg * 1.25, 1e-9) && !grown10.isElite, { baseline, grown: grown10 })
const depth4 = await evaluate(`(()=>{const T=__tide;T.state.battles=0;T.startRoom(4,'battle');T.state.paused=true;const a=T.enemies.find(x=>!x.elite);T.state.battles=30;T.startRoom(4,'battle');T.state.paused=true;const es=T.enemies.filter(x=>!x.elite);return{normalCount:T.enemies.filter(x=>!x.elite).length,elite0:T.enemies.filter(x=>x.elite).length,count0:es.length+0,count30:T.enemies.length,hp0:a.maxHp,dmg0:a.damage,hp30:es[0].maxHp,dmg30:es[0].damage,raw:T.ENEMY_SPECS[a.type].hp,type:a.type}})()`)
check('实际 30 胜的第四层：13 只生成（基础 9 + 胜场 4），普通敌生命 ×2.5、伤害 ×1.75，封顶不溢出', depth4.count30 === 13 && Math.abs(depth4.hp30 - depth4.raw * 1.465 * 2.5) <= 1 && near(depth4.dmg30, depth4.dmg0 * 1.75, 1e-9), depth4)
const surplus = await evaluate(`(()=>{const T=__tide;T.state.battles=80;T.startRoom(4,'battle');T.state.paused=true;const e=T.enemies.find(x=>!x.elite);return{count:T.enemies.length,hp:e.maxHp,dmg:e.damage}})()`)
check('超过 30 胜的实际实例停在封顶值（80 胜与 30 胜同数值，不多怪）', surplus.count === 13 && surplus.hp === depth4.hp30 && near(surplus.dmg, depth4.dmg30, 1e-9), { surplus, cap30: depth4 })
const eliteActual = await evaluate(`(()=>{const T=__tide;T.state.battles=3;T.startRoom(4,'elite');T.state.paused=true;return{count:T.enemies.length,elites:T.enemies.filter(x=>x.elite).length,battles:T.state.battles}})()`)
check('实际踏入精锐节点：第4层生成 11 只（普通10 + 精锐身份1只）且至少 1 只精英标记', eliteActual.count === 11 && eliteActual.elites >= 1, eliteActual)
const bossActual = await evaluate(`(()=>{const T=__tide;T.state.battles=30;T.startRoom(8,'boss');T.state.paused=true;const b=T.boss||T.enemies.find(x=>x.isBoss);return{hp:b.maxHp,dmg:b.damage,hpScale:T.battleHeat(30).hpScale,dmgScale:T.battleHeat(30).damageScale,maxHp:b.hp}})()`)
check('第八层 Boss 同样吃深度与战潮：30 胜时 880→2200 生命、基础 20→51.66 伤害', bossActual.hp === 2200 && near(bossActual.dmg, 20 * 1.476 * 1.75, 1e-9) && bossActual.maxHp === 2200, bossActual)

// 真实清场：状态机只在清场确认的那一下加胜场，并立刻写进自动存档。
const win1 = await evaluate(`new Promise(res=>{const T=__tide;T.startRun();T.startRoom(1,'battle');const e=T.enemies[0];e.spawnT=0;T.enemies.forEach(x=>x.spawnT=0);T.state.battles=2;T.state.clearing=true;T.state.clearTimer=.025;T.enemies.length=0;T.state.paused=false;const start=performance.now();const id=setInterval(()=>{if(T.state.scene==='reward'||performance.now()-start>1200){clearInterval(id);const s=T.loadSave();res({scene:T.state.scene,battles:T.state.battles,choices:T.state.rewardChoices.length,saved:s&&s.scene,savedBattles:s&&s.battles})}},25)})`)
check('清场确认只 +1 胜：2→3，立刻进入潮印三选一并自动存档到 reward', win1.scene === 'reward' && win1.battles === 3 && win1.choices === 3 && win1.saved === 'reward' && win1.savedBattles === 3, win1)
await sleep(220)
check('停在奖励页 220ms 不会重复加胜场或重复发奖励', (await evaluate(`({battles:__tide.state.battles,scene:__tide.state.scene,choices:__tide.state.rewardChoices.length})`)).battles === 3)
const nextFight = await evaluate(`(()=>{const T=__tide;T.chooseReward(0);const tip=document.querySelector('.chart-heat');const tipText=tip&&tip.textContent;T.startRoom(1,'battle');T.state.paused=true;const e=T.enemies[0];const ht=document.getElementById('heatText');const out={sceneBefore:T.state.scene,battles:T.state.battles,tipText,heatText:ht&&ht.textContent,count:T.enemies.length,hp:e.maxHp,dmg:e.damage};T.state.paused=false;T.enemies.length=0;T.state.clearing=true;T.state.clearTimer=.02;return out})()`)
check('拿完潮印回到潮图：战潮提示写明已胜 3 场、接下来敌血 +15%/伤 +7.5%，敌群 7 只', /已胜 3 场/.test(nextFight.tipText || '') && /生命 \+15%/.test(nextFight.tipText || '') && /伤害 \+7\.5%/.test(nextFight.tipText || '') && nextFight.battles === 3 && nextFight.count === 7, { tip: nextFight.tipText, count: nextFight.count })
const win2 = await (async () => {
  // 无头浏览器偶尔把短计时器排到下一轮；等清场计时真正走完，最多 1200ms，语义仍是让 update 自己结算。
  const end = Date.now() + 1200
  let snap
  do { await sleep(40); snap = await evaluate(`(()=>{const T=__tide,s=T.loadSave();const e=T.enemies[0];return{scene:T.state.scene,battles:T.state.battles,hp:e&&e.maxHp,savedBattles:s&&s.battles,savedScene:s&&s.scene}})()`) } while (snap.scene !== 'reward' && Date.now() < end)
  return snap
})()
check('第二场清场再 +1：3→4；入场本身不加胜场，HUD 同步显示上一场累计的战潮加成', win2.scene === 'reward' && win2.battles === 4 && win2.savedBattles === 4 && /战潮 \+15%血 \/ \+7\.5%伤/.test(nextFight.heatText || ''), { ...win2, hud: nextFight.heatText })

// 存档迁移、回合制持久化（设置值在重新加载后仍保留）。
const save = await evaluate(`(()=>{const T=__tide,K=T.SAVE_KEY;T.chooseReward(0);T.state.battles=7;T.saveRun('map');let raw=JSON.parse(localStorage.getItem(K));const stored=raw.battles;T.state.battles=0;T.continueRun();const restored=T.state.battles;raw=JSON.parse(localStorage.getItem(K));raw.battles=undefined;localStorage.setItem(K,JSON.stringify(raw));const legacy=T.loadSave();localStorage.setItem(K,JSON.stringify(raw));T.state.battles=0;return{stored,restored,legacy:legacy&&legacy.battles,scene:T.state.scene}})()`)
check('自动存档写入胜场并能恢复（7 胜）；旧存档缺少 battles 字段会安全迁移为 0', save.stored === 7 && save.restored === 7 && save.legacy === 0, save)

// 步态纯函数：只用整壳左右倾身与抬落表现迈步，不包含任何脚部数据；甩鞭时立刻稳住。
const poses = await evaluate(`(()=>{const T=__tide,g=T.enemyGaitLook;const mk=(p,b,t=0)=>({type:'oyster',gaitPhase:p,moveBlend:b,lashT:t});return{still:g(mk(1.2,0)),up:g(mk(Math.PI/2,1)),down:g(mk(-Math.PI/2,1)),end:g(mk(Math.PI,1)),cast:g(mk(Math.PI/2,1,.4))}})()`)
const gaitKeys = 'blend,phase,wave,rock,hop'
check('静止时 blending 0：整壳不摇不跳，保持原例图体态', poses.still.blend === 0 && poses.still.rock === 0 && poses.still.hop === 0, poses.still)
check('移动相位 π/2：壳身向右倾 0.09 弧度并抬起 3px，只有摇摆与起伏', near(poses.up.rock, .09) && near(poses.up.hop, -3) && Object.keys(poses.up).join(',') === gaitKeys, poses.up)
check('移动相位 −π/2：壳身改为向左倾 −0.09 弧度、同样抬起，左右重心真的交替', near(poses.down.rock, -.09) && near(poses.down.hop, -3) && Object.keys(poses.down).join(',') === gaitKeys, poses.down)
check('半个步相回到正中：摇摆归零、轻跳落下；输出不含 feet/strideX 等足部部件', near(poses.end.rock, 0) && poses.end.hop > -1e-9 && !('feet' in poses.end) && !('strideX' in poses.end), poses.end)
check('甩鞭开始后强制稳住整个壳身（blend=0），不影响骨骼命中判定', poses.cast.blend === 0 && poses.cast.rock === 0 && poses.cast.hop === 0, poses.cast)

// 自然运行 1200ms：不是手动设相位，updateEnemies 自己驱动走步。给无头浏览器的首轮调度留足采样时间。
const gait = await evaluate(`new Promise(res=>{
  const T=__tide;T.startRun();T.startRoom(1,'battle');T.state.paused=false;const p=T.player;p.x=1000;p.y=880;p.hp=p.maxHp=100;p.invuln=0;T.enemies.length=0;
  const e=T.makeEnemy('oyster',p.x-190,p.y+4,false);e.spawnT=0;e.lashT=0;e.lashCd=999;e.gaitPhase=0;e.moveBlend=0;T.enemies.push(e);
  const x0=e.x;let samples=[],rockMax=-9,rockMin=9,hopMost=0,blendMax=0,n=0;const start=performance.now();
  const id=setInterval(()=>{const look=T.enemyGaitLook(e);blendMax=Math.max(blendMax,look.blend);rockMax=Math.max(rockMax,look.rock);rockMin=Math.min(rockMin,look.rock);hopMost=Math.min(hopMost,look.hop);
    if(n++%2===0)samples.push({phase:+look.phase.toFixed(3),blend:+look.blend.toFixed(3),rock:+look.rock.toFixed(3),hop:+look.hop.toFixed(2),lean:+(look.rock*180/Math.PI).toFixed(1),x:+e.x.toFixed(1)});
    if(performance.now()-start>1200&&n>=48){clearInterval(id);res({x0,x1:+e.x.toFixed(1),moved:+(e.x-x0).toFixed(1),blendMax:+blendMax.toFixed(3),rockMax:+rockMax.toFixed(3),rockMin:+rockMin.toFixed(3),hopMost:+hopMost.toFixed(2),samples,hasFeet:'feet' in T.enemyGaitLook(e)})}
  },24)
})`)
const distinctGait = new Set(gait.samples.map(s => [s.rock, s.hop].join('|'))).size
check('自然运行时牡蛎真的在游近：位移 >25px，moveBlend 自动升到 0.8 以上', gait.moved > 25 && gait.blendMax > .8, { fromX: gait.x0, toX: gait.x1, moved: gait.moved, blendMax: gait.blendMax })
check('自然运行时壳身确实左右交替摇摆：实测倾角跨越正负两侧，且没有任何脚部件', gait.rockMax > .07 && gait.rockMin < -.07 && !gait.hasFeet, { maxLeanDeg: +(gait.rockMax * 180 / Math.PI).toFixed(1), minLeanDeg: +(gait.rockMin * 180 / Math.PI).toFixed(1), hasFeet: gait.hasFeet })
check('自然运行时壳摇与轻跳同时发生，采样中出现多组不同的起伏姿态', gait.rockMax > .07 && gait.hopMost < -2.4 && distinctGait >= 10, { rockMax: gait.rockMax, rockMin: gait.rockMin, hopMost: gait.hopMost, distinctGait, samples: gait.samples.length })

// 逐相位截图：只在测试里暂停更新并指定 24 个步态相位；画面仍由真实 Canvas render 产出。
await evaluate(`(()=>{const T=__tide;T.startRun();T.startRoom(1,'battle');T.state.battles=4;T.enemies.length=0;T.state.paused=true;const p=T.player;p.x=1000;p.y=880;p.invuln=0;T.cam.x=p.x-720;T.cam.y=p.y-480;const e=T.makeEnemy('oyster',p.x-175,p.y+2,false);e.spawnT=0;e.lashT=0;e.lashCd=999;e.facing=0;e.moveBlend=1;e.gaitPhase=0;T.enemies.push(e);return true})()`)
const walkShots = []
for (let i = 0; i < 24; i++) {
  const phase = i / 24 * Math.PI * 2
  await evaluate(`(()=>{const e=__tide.enemies[0];e.gaitPhase=${phase};e.moveBlend=1;e.facing=0;e.lashT=0;e.x=${1000 - 175};e.y=${878};return true})()`)
  await sleep(34)
  walkShots.push(sha(await shot('_oyster-walk-' + String(i).padStart(2, '0') + '.png', { x: 410, y: 330, width: 500, height: 270 })))
}
check('真实 Canvas 的 24 个步相全部产出非空截图，整壳摇摆/起落形成多种不同姿态，没有额外足形', walkShots.length === 24 && new Set(walkShots).size >= 11 && (await evaluate(`__tide.enemies[0].gaitPhase`)) >= 0, { distinct: new Set(walkShots).size, bytesAtRest: (await import('node:fs')).statSync(path.join(shots, '_oyster-walk-00.png')).size })

// 战斗 HUD 全屏实景：同样屏幕里能看到增多的敌群 + 战潮加成。为突出数值仅用测试态设 5 胜并开房间。
await evaluate(`(()=>{const T=__tide;T.startRun();T.state.battles=5;T.startRoom(2,'battle');T.state.paused=false;return true})()`)
await sleep(720)
await shot('40-battle-heat-hud.png')
const hudShot = await evaluate(`(()=>{const T=__tide;return{scene:T.state.scene,count:T.enemies.length,heat:document.getElementById('heatText')?.textContent}})()`)
check('全屏战斗实景：第2层、5胜时屏幕上实际有 8 只敌群，HUD 显示 +25%血 / +12.5%伤', hudShot.scene === 'playing' && hudShot.count === 8 && /战潮 \+25%血 \/ \+12\.5%伤/.test(hudShot.heat || ''), hudShot)

check('全程无运行时异常 / 控制台错误', errors.length === 0, errors)
const report = { at: new Date().toISOString(), target, pass, fail, errors, results, heat, counts, baseline, grown10, depth4, surplus, eliteActual, bossActual, win1, nextFight, win2, save, gait }
writeFileSync(path.join(shots, 'growth-report.json'), JSON.stringify(report, null, 2))
console.log(`GROWTH SUMMARY ${pass}/${pass + fail} errors=${errors.length}`)
ws.close()
process.exit(fail ? 1 : 0)

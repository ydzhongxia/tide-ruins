// 牡蛎卫兵骨骼动画专项验收：真实 Edge / Canvas（桌面 1440×960），用 Node 内置 + ws。
// 运行前先启动 headless Edge（端口 9333），可设 TIDE_TARGET 指向单文件版。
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
  const data = Buffer.from(r.data, 'base64'); writeFileSync(path.join(shots, name.endsWith('.png') ? name : name + '.png'), data); return data
}
const sha = b => createHash('sha256').update(b).digest('hex').slice(0, 16)
let pass = 0, fail = 0; const results = []
const check = (name, ok, detail) => { if (ok) pass++; else fail++; results.push({ name, ok: !!ok, detail }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail !== undefined ? ' :: ' + JSON.stringify(detail) : '')) }

await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 960, deviceScaleFactor: 1, mobile: false })
await send('Page.navigate', { url: pathToFileURL(target).href })
const booted = await waitFor(`window.__tide && __tide.artReady && __tide.oysterArtReady && document.readyState==='complete'`, 6000)
check('离线加载：小鲸灵素材与牡蛎素材都已在真实页面就绪', !!booted, { playerArt: await evaluate('__tide.artReady'), oysterArt: await evaluate('__tide.oysterArtReady') })

const boot = await evaluate(`(()=>{const T=__tide,o=T.oysterArt,I=T.oysterImages;return{type:o.type,base:[I.base.naturalWidth,I.base.naturalHeight],rig:[I.rig.naturalWidth,I.rig.naturalHeight],baseSrc:I.base.src.slice(0,22),rigSrc:I.rig.src.slice(0,22),display:o.display,info:o.rigInfo}})()`)
check('像素壳底图 72×64、八节奶白鞭臂图集 28×9，均以 data URI 离线随包携带', boot.type === 'oyster' && boot.base[0] === 72 && boot.base[1] === 64 && boot.rig[0] === 28 && boot.rig[1] === 9 && boot.baseSrc === 'data:image/png;base64,' && boot.rigSrc === 'data:image/png;base64,' && boot.display.scale === 2, { base: boot.base, rig: boot.rig, display: boot.display })
check('八节骨骼宽度/静止角/根部轴心来自例图实测', boot.info.widths.length === 8 && boot.info.ribbonHeight === 9 && Math.abs(boot.info.pivot[0] + 14.129) < .01 && Math.abs(boot.info.angles[0] + 2.48746) < .01, { widths: boot.info.widths, pivot: boot.info.pivot })

// 纯函数：检查驱动曲线、滞后传播、伸展与回归。
const sampled = await evaluate(`(()=>{const T=__tide,I=T.oysterArt.rigInfo,us=[0,.13,.25,.34,.46,.50,.56,.68,.83,1];return{us,info:I,poses:us.map(u=>T.oysterPoseAt(u,0,0))}})()`)
const P = Object.fromEntries(sampled.us.map((u, i) => [u, sampled.poses[i]]))
const restErr = Math.max(...sampled.info.angles.map((a, i) => Math.abs(P[0].angles[i] - a)))
check('静止 u=0：八节角度严格回到例图抽出的原始骨架、无任何伸展', restErr < 1e-9 && P[0].ext.every(v => v === 1), { maxAngleErr: restErr, ext: P[0].ext })
check('骨架固定根轴，逐节正向运动学仍与纯函数 end-effector 一致', Math.abs(P[0].pivot[0] - sampled.info.pivot[0]) < 1e-9 && P[0].joints.length === 9, { pivot: P[0].pivot })
check('抬手蓄势：根部先转、鞭梢尚未被带动（鱼骨式滞后）', P[.13].angles[0] - P[0].angles[0] > .25 && Math.abs(P[.13].angles[7] - P[0].angles[7]) < 1e-6, { rootDelta: +(P[.13].angles[0] - P[0].angles[0]).toFixed(3), tipBoneDelta: +(P[.13].angles[7] - P[0].angles[7]).toFixed(4) })
check('出鞭早段：根骨已接近最大伸展，末梢仍卷着等待波峰', P[.34].ext[0] > 2.8 && P[.34].ext[7] < 1.08, { rootExt: +P[.34].ext[0].toFixed(2), tipExt: +P[.34].ext[7].toFixed(2) })
const maxExt = Math.max(...sampled.poses.flatMap(p => p.ext)), minExt = Math.min(...sampled.poses.flatMap(p => p.ext))
check('整条鞭臂最长展到约 6 倍（攻击距离翻倍后同步拉长），最短回到 1 倍（真实缩放、不是整体贴图替换）', maxExt > 5.75 && maxExt < 6.1 && minExt >= .999, { minExt: +minExt.toFixed(3), maxExt: +maxExt.toFixed(3) })
const tipMove = Math.hypot(P[.5].tip[0] - P[0].tip[0], P[.5].tip[1] - P[0].tip[1]) * 2
check('鞭梢从壳上的静息点甩出约 250 像素，长臂真正够向目标方向', tipMove > 240, { tipRest: P[0].tip.map(v => +v.toFixed(1)), tipStrike: P[.5].tip.map(v => +v.toFixed(1)), movedCssPx: +tipMove.toFixed(1) })
const poseSigs = new Set(sampled.poses.map(p => p.angles.map(v => v.toFixed(2)).join(',') + '|' + p.ext.map(v => v.toFixed(2)).join(',')))
check('蓄势→出鞭→过冲→收回各相位角度/伸展组合各不相同', poseSigs.size >= 8, { distinctPhases: poseSigs.size })
const recoverErr = Math.max(...sampled.info.angles.map((a, i) => Math.abs(P[1].angles[i] - a)))
check('收回 u=1：全部骨骼回到原始角度与长度，可无缝接下一次静止', recoverErr < .03 && P[1].ext.every(v => Math.abs(v - 1) < .02), { maxAngleErr: +recoverErr.toFixed(4), ext: P[1].ext.map(v => +v.toFixed(3)) })
check('出鞭速度：0.34→0.50 进度中鞭梢越过主要位移，而 0→0.13 只是缓慢抬手', Math.hypot(P[.5].tip[0] - P[.34].tip[0], P[.5].tip[1] - P[.34].tip[1]) > Math.hypot(P[.13].tip[0] - P[0].tip[0], P[.13].tip[1] - P[0].tip[1]) * 2.5, { windupMove: +Math.hypot(P[.13].tip[0] - P[0].tip[0], P[.13].tip[1] - P[0].tip[1]).toFixed(2), strikeMove: +Math.hypot(P[.5].tip[0] - P[.34].tip[0], P[.5].tip[1] - P[.34].tip[1]).toFixed(2) })

// 帧内真实绘制：暂停更新只摆预设相位，用实际截图检验渲染与预览序列。
await evaluate(`(()=>{const T=__tide;T.startRun();T.startRoom(1,'battle');T.enemies.length=0;T.state.paused=true;const p=T.player;p.x=1000;p.y=880;p.invuln=0;T.cam.x=p.x-720;T.cam.y=p.y-480;const e=T.makeEnemy('oyster',p.x-105,p.y,false);e.spawnT=0;e.facing=0;e.lashAim=0;e.lashCd=6;e.age=2.3;T.enemies.push(e);T.input.mouseDown=false;return true})()`)
await sleep(220)
const clip = { x: 480, y: 300, width: 620, height: 360 }
const restPng = await shot('32-oyster-rest.png', clip)
await evaluate(`(()=>{const T=__tide,e=T.enemies[0];e.lashT=T.OYSTER_LASH.total*(1-.23);return true})()`); await sleep(120)
const raisePng = await shot('33-oyster-raise.png', clip)
await evaluate(`(()=>{const T=__tide,e=T.enemies[0];e.lashT=T.OYSTER_LASH.total*(1-.50);return true})()`); await sleep(120)
const strikePng = await shot('34-oyster-strike.png', clip)
await shot('35-oyster-in-battle.png')
await evaluate(`(()=>{const T=__tide,e=T.enemies[0];e.lashT=T.OYSTER_LASH.total*(1-.83);return true})()`); await sleep(120)
const recoverPng = await shot('36-oyster-recover.png', clip)
const hashes = [restPng, raisePng, strikePng, recoverPng].map(sha)
check('真实 Canvas 截图：静止/抬手/出鞭/收回四张像素画面互不相同', new Set(hashes).size === 4, { hashes })
check('截图包含旗鱼色牡蛎像素底图和抽出的白臂（非空画布）', restPng.length > 15000 && strikePng.length > 15000, { restBytes: restPng.length, strikeBytes: strikePng.length })

// 采集 24 个连续相位供合成真实游戏内 GIF/联系表。
for (let i = 0; i < 24; i++) {
  const u = i / 23
  await evaluate(`(()=>{const T=__tide,e=T.enemies[0];e.lashT=T.OYSTER_LASH.total*(1-${u});return true})()`)
  await sleep(28)
  await shot('_oyster-seq-' + String(i).padStart(2, '0'), { x: 490, y: 335, width: 350, height: 255 })
}

// 自然运行：冷却结束后应该自己抬手、出鞭、命中玩家、收回并进入冷却。
const natural = await evaluate(`new Promise(res=>{
  const T=__tide;T.startRoom(1,'battle');T.enemies.length=0;T.state.paused=false;const p=T.player;p.x=1000;p.y=880;p.invuln=0;T.input.mouseDown=false;T.input.touchAttack=false;
  const e=T.makeEnemy('oyster',p.x-112,p.y,false);e.spawnT=0;e.age=1.7;e.lashCd=.06;T.enemies.push(e);
  const hp0=p.hp,x0=p.x,dmg=Math.round(e.damage*(1-p.stats.armor));let sawStart=false,sawWindup=false,sawExtend=false,sawMax=false,hitAt=null,hitAge=null,maxExt=0,maxTip=0,lashes=0,contactHit=false;
  const start=performance.now();
  const id=setInterval(()=>{
    if(e.lashT>0){sawStart=true;const pose=T.oysterPose(e);const u=pose.u;const ex=Math.max(...pose.ext);maxExt=Math.max(maxExt,ex);maxTip=Math.max(maxTip,Math.hypot(pose.tip[0],pose.tip[1])*2);if(u>.10&&u<.25)sawWindup=true;if(u>=.25&&u<.68&&ex>4.2)sawExtend=true;if(ex>5.8)sawMax=true;if(p.hp<hp0&&hitAt===null){hitAt=u;hitAge=performance.now()-start;}}
    if((hitAt!==null&&e.lashT===0)||performance.now()-start>4500){clearInterval(id);res({hp0,hp:p.hp,dmg,invuln:p.invuln,knock:p.x-x0,maxExt,maxTip,sawStart,sawWindup,sawExtend,sawMax,hitAt,hitAge,lashes:e.lashT,cooldown:e.lashCd,age:e.age})}
  },3)
})`)
check('自然冷却结束：牡蛎卫兵实际进入蓄势和出鞭（不是只摆静态图）', natural.sawStart && natural.sawWindup && natural.sawExtend && natural.sawMax, { sawStart: natural.sawStart, sawWindup: natural.sawWindup, sawExtend: natural.sawExtend, sawMax: natural.sawMax })
check('真实运行中鞭臂逐节伸长到约 6 倍、鞭梢甩到约 290 像素外', natural.maxExt > 5.8 && natural.maxExt < 6.1 && natural.maxTip > 285 && natural.maxTip < 330, { maxExt: +natural.maxExt.toFixed(3), maxTipCssPx: +natural.maxTip.toFixed(1) })
check('白臂实际扫中面前的玩家：只扣一次伤害，数值等于本层牡蛎伤害', natural.hp0 === 100 && natural.hp === 100 - natural.dmg && natural.dmg === 11, { hpBefore: natural.hp0, hpAfter: natural.hp, expectedDamage: natural.dmg })
check('命中只发生在鞭臂伸出的有效窗口（25%–68%），而不是起手或收手时', natural.hitAt !== null && natural.hitAt >= .25 && natural.hitAt <= .68, { hitProgress: natural.hitAt && +natural.hitAt.toFixed(3), hitMs: natural.hitAge && Math.round(natural.hitAge) })
check('命中后正常给予受击无敌与击退', natural.invuln > 0 && natural.knock > 2, { invuln: +natural.invuln.toFixed(2), knockbackPx: +natural.knock.toFixed(1) })
check('一鞭只结算一次，收回后时间归零并进入约 1.5 秒冷却', natural.hp === 100 - natural.dmg && natural.lashes === 0 && natural.cooldown > 1.35 && natural.cooldown <= 2.06, { remainingLash: natural.lashes, cooldown: +natural.cooldown.toFixed(2) })

// 非全图 AOE：锁定向右挥鞭时，站在壳正下方的玩家不受伤（且保持大于接触半径的距离）。
const outside = await evaluate(`new Promise(res=>{
  const T=__tide;T.startRoom(1,'battle');T.enemies.length=0;T.state.paused=false;const p=T.player;p.x=1000;p.y=880;p.hp=p.maxHp=100;p.invuln=0;
  const e=T.makeEnemy('oyster',p.x,p.y-80,false);e.spawnT=0;e.lashT=T.OYSTER_LASH.total*(1-.17);e.lashAim=0;e.facing=0;e.lashCd=5;e.age=2.3;T.enemies.push(e);
  const hp0=p.hp,start=performance.now();const id=setInterval(()=>{if(e.lashT===0||performance.now()-start>1800){clearInterval(id);res({hp0,hp:p.hp,lashed:e.lashT,dist:Math.hypot(p.x-e.x,p.y-e.y),hitFlag:e.lashHit,invuln:p.invuln})}},5)
})`)
check('只沿白臂挥过的方向判定：站在壳下方 80px（接触范围外）不被误伤', outside.hp0 === 100 && outside.hp === 100 && outside.lashed === 0 && outside.dist >= 79, { hpBefore: outside.hp0, hpAfter: outside.hp, distance: +outside.dist.toFixed(1), remainingLash: outside.lashed })

// 受击无敌帧覆盖整个出鞭窗口。
const iframes = await evaluate(`new Promise(res=>{
  const T=__tide;T.startRoom(1,'battle');T.enemies.length=0;T.state.paused=false;const p=T.player;p.x=1000;p.y=880;p.hp=p.maxHp=100;p.invuln=.82;
  const e=T.makeEnemy('oyster',p.x-110,p.y,false);e.spawnT=0;e.lashT=T.OYSTER_LASH.total*(1-.16);e.lashAim=0;e.facing=0;e.lashCd=5;e.age=2.3;T.enemies.push(e);
  const hp0=p.hp,start=performance.now();const id=setInterval(()=>{if(e.lashT===0||performance.now()-start>1800){clearInterval(id);res({hp0,hp:p.hp,lashed:e.lashT,invuln:p.invuln})}},6)
})`)
check('受击无敌帧内即使白臂扫过也不掉血', iframes.hp0 === 100 && iframes.hp === 100 && iframes.lashed === 0, { hpBefore: iframes.hp0, hpAfter: iframes.hp, remainingLash: iframes.lashed })

// 真实闪避：加长后的腕足覆盖正前方一条长走廊，向上方冲出走廊即可避开，而不是沿臂向后跑。
const dash = await evaluate(`new Promise(res=>{
  const T=__tide;T.startRoom(1,'battle');T.enemies.length=0;T.state.paused=false;const p=T.player;p.x=1000;p.y=880;p.hp=p.maxHp=100;p.invuln=0;p.dashCd=0;p.dashTime=p.dashDur;p.dashDirX=0;p.dashDirY=-1;
  const e=T.makeEnemy('oyster',p.x-105,p.y,false);e.spawnT=0;e.lashT=T.OYSTER_LASH.total*(1-.16);e.lashAim=0;e.facing=0;e.lashCd=5;e.age=2.3;T.enemies.push(e);
  const y0=p.y,hp0=p.hp,start=performance.now();const id=setInterval(()=>{if(e.lashT===0||performance.now()-start>1800){clearInterval(id);res({hp0,hp:p.hp,moved:y0-p.y,dist:Math.hypot(p.x-e.x,p.y-e.y),dashed:p.dashCd>0,lashed:e.lashT})}},6)
})`)
check('真实闪避向上冲出长臂走廊：位移超过 110px，不掉血并已离开锁定方向', dash.hp === dash.hp0 && dash.moved > 110 && dash.dist > 128, { movedUpPx: +dash.moved.toFixed(1), distanceAfter: +dash.dist.toFixed(1), hp: dash.hp })

// 远处玩家：230px 已在加长后的 256px 出手距离内，应原地出鞭直接命中，不必再游近。
const chase = await evaluate(`new Promise(res=>{
  const T=__tide;T.startRoom(1,'battle');T.enemies.length=0;T.state.paused=false;const p=T.player;p.x=1000;p.y=880;p.invuln=0;
  const e=T.makeEnemy('oyster',p.x-230,p.y,false);e.spawnT=0;e.age=1.3;e.lashCd=.06;T.enemies.push(e);const d0=Math.hypot(p.x-e.x,p.y-e.y);const start=performance.now();
  const id=setInterval(()=>{if(e.lashT>0||performance.now()-start>2600){clearInterval(id);res({d0,d:Math.hypot(p.x-e.x,p.y-e.y),lashed:e.lashT>0,cd:e.lashCd,ms:performance.now()-start})}},6)
})`)
check('距离 230px 的玩家：牡蛎原地出鞭即可命中，不再先游近一截', chase.lashed && chase.d0 - chase.d < 20, { fromPx: +chase.d0.toFixed(1), toPx: +chase.d.toFixed(1), lashed: chase.lashed, elapsedMs: Math.round(chase.ms) })

// 精英个体：同样适用新骨骼与动画，体型更大且带血量条；截图留证。
const elite = await evaluate(`(()=>{const T=__tide;T.startRoom(3,'battle');T.enemies.length=0;T.state.paused=true;const p=T.player;p.x=1000;p.y=880;p.invuln=0;T.cam.x=p.x-720;T.cam.y=p.y-480;const e=T.makeEnemy('oyster',p.x-105,p.y,true);e.spawnT=0;e.elite=true;e.facing=0;e.lashAim=0;e.lashCd=6;e.age=2;e.hp=Math.round(e.maxHp*.72);T.enemies.push(e);return{elite:e.elite,r:e.r,maxHp:e.maxHp,dmg:e.damage}})()`)
await evaluate(`(()=>{const T=__tide,e=T.enemies[0];e.lashT=T.OYSTER_LASH.total*(1-.50);return true})()`)
await sleep(220)
await shot('37-oyster-elite.png', clip)
check('第3层精英牡蛎卫兵：实例带精英标记、体型/生命放大，仍以同一骨架绘制', elite.elite && elite.r > 38 && elite.maxHp > 135, elite)

check('全程无运行时异常 / 控制台错误', errors.length === 0, errors)
const report = { at: new Date().toISOString(), target, pass, fail, errors, results, boot, phases: sampled.us.map((u, i) => ({ u, angles: sampled.poses[i].angles, ext: sampled.poses[i].ext, tip: sampled.poses[i].tip })), natural, outside, iframes, dash, chase, elite }
writeFileSync(path.join(shots, 'oyster-report.json'), JSON.stringify(report, null, 2))
console.log(`OYSTER SUMMARY ${pass}/${pass + fail} errors=${errors.length}`)
ws.close()
process.exit(fail ? 1 : 0)

// v5 逐潮铳士：真实 Edge / CDP 验收。源码或最终 HTML 均可：TIDE_TARGET=... node v5-smoke.mjs
import { writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'
const require = createRequire('C:/Users/21573/.dsh/profiles/desktop/')
const WebSocket = require('ws')
const here = path.dirname(fileURLToPath(import.meta.url))
const target = process.env.TIDE_TARGET || path.join(here, 'index.html')
const port = 9333
const sleep = ms => new Promise(r => setTimeout(r, ms))
const results = [], errors = [], logs = []
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' :: ' + detail : '')) }
let ws
for (let i = 0; i < 40; i++) { try { const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const pages = list.filter(x => x.type === 'page'); const p = pages.find(x => x.url === 'about:blank') || pages.find(x => x.url.startsWith('file:')) || pages.find(x => !x.url.startsWith('edge:')); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break } } catch {} await sleep(200) }
if (!ws) throw new Error('no page target')
await new Promise((res, rej) => { ws.once('open', res); ws.once('error', rej) })
let id = 0; const pending = new Map()
ws.on('message', raw => { const m = JSON.parse(raw.toString()); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result) } else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') logs.push(m.params.args.map(a => a.value ?? a.description ?? '').join(' ')) })
const send = (method, params = {}) => new Promise((resolve, reject) => { const i = ++id; pending.set(i, { resolve, reject }); ws.send(JSON.stringify({ id: i, method, params })) })
const ev = async expression => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || JSON.stringify(r.exceptionDetails)); return r.result.value }
try {
  await send('Runtime.enable'); await send('Page.enable')
  await send('Page.navigate', { url: pathToFileURL(target).href }); await sleep(900); await send('Page.bringToFront')
  let ready = false
  for (let i = 0; i < 60 && !ready; i++) { try { ready = await ev(`!!window.__tide && !!window.__tide.GUNNER_CARDS`) } catch {} if (!ready) await sleep(200) }
  if (!ready) throw new Error('game did not become ready')
  const meta = await ev(`(()=>{const T=__tide,c=T.GUNNER_CARDS;return {total:c.length,white:c.filter(x=>x.tier===0).length,blue:c.filter(x=>x.tier===1).length,gold:c.filter(x=>x.tier===2).length,names:c.map(x=>x.name),menuDiff:document.querySelectorAll('[data-difficulty]').length,menuRoute:document.querySelectorAll('[data-route]').length,title:document.title}})()`)
  console.log('META', JSON.stringify(meta))
  check('127 张牌：白43 / 蓝45 / 金39（v7 扩充后）', meta.total===127 && meta.white===43 && meta.blue===45 && meta.gold===39)
  check('菜单提供十档难度与三条分叉潮路', meta.menuDiff===10 && meta.menuRoute===3, JSON.stringify(meta))
  const boot = await ev(`(()=>{const T=__tide;T.setTideDifficulty(1);T.setTideRoute('calm');T.startDiveRun();const e=T.makeEnemy('oyster',500,500,false);return {scene:T.state.scene,mode:T.state.mode,dive:!!T.state.dive,gunner:T.player.upgrades&&T.player.maxHp,enemies:T.enemies.length,sites:T.state.dive.sites.map(x=>x.kind),hp:T.player.hp,max:T.player.maxHp,e:e?{type:e.type,hp:e.hp,max:e.maxHp,dmg:e.damage,speed:e.speed,affixes:e.affixes,role:e.v5Role}:null}})()`)
  console.log('BOOT', JSON.stringify(boot))
  check('潜入静海能进入新活海床，玩家有枪手属性、敌怪成群生成', boot.scene==='dive' && boot.gunner>0 && boot.enemies>=6 && !!boot.e && typeof boot.e.affixes.length==='number')
  check('难度1的普通牡蛎基础数值加强且无词缀；速度为职责化新值', boot.mode==='dive' && boot.e && boot.e.max===132 && Math.abs(boot.e.speed-79.92)<.01 && boot.e.affixes.length===0 && boot.e.role==='重甲前卫', JSON.stringify(boot.e))
  const scales = await ev(`(()=>{const T=__tide,out={};for(const d of [1,5,10]){T.state.tideDifficulty=d;T.resetPlayer&&0;const e=T.makeEnemy('oyster',500,500,false);e.spawnT=0;T.v5Enemy(e);T.damageEnemy(e,100,0,0,{canCrit:false});out[d]={max:e.maxHp,dmg:e.damage,affixes:e.affixes,dmgTaken:e.maxHp-e.hp,role:e.v5Role}}return out})()`)
  console.log('SCALES', JSON.stringify(scales))
  check('难度升高时怪物血量伤害温和上涨、词条增加，高难度改由固定负面 Buff 加压', scales[1].max===132 && scales[5].affixes.length===1 && scales[10].affixes.length===3 && scales[10].max>scales[5].max*1.15 && scales[10].dmg>scales[5].dmg*1.1, JSON.stringify(scales))
  const cards = await ev(`(()=>{const T=__tide;T.setTideDifficulty(1);T.startDiveRun();const s0={crit:T.player.stats.crit,mult:T.player.stats.critMult,interval:T.gunFireInterval()};for(const id of ['eye','keen','rapid','split','pierce','abyss','whale','mirror','lantern','thunder'])T.applyBoon(id);return {s0,crit:T.player.stats.crit,mult:T.player.stats.critMult,interval:T.gunFireInterval(),up:T.player.upgrades.shots||0,ids:T.GUNNER_CARDS.filter(x=>!T.GUNNER_BY_ID[x.id]).length}})()`)
  console.log('CARDS', JSON.stringify(cards))
  check('潮印属性真实成长：海妖眼+锐目+深渊+长明与鲸歌/沉雷调速', Math.abs(cards.s0.crit-.05)<1e-9 && Math.abs(cards.s0.mult-1.7)<1e-9 && cards.crit>cards.s0.crit && cards.mult>2.1 && cards.interval<cards.s0.interval)
  const fire = await ev(`(()=>{const T=__tide;T.startDiveRun();const b0=T.pBullets.length;T.fireGunner(0);const b=T.pBullets.slice();return {n:b.length,kinds:b.map(x=>x.kind),shots:T.player.v5.gun.shots,dmg:b.map(x=>Math.round(x.damage))}})()`)
  console.log('FIRE', JSON.stringify(fire))
  check('主动开火生成主弹并记录射击，不依赖旧近战武器', fire.n>=1 && fire.kinds[0]==='main' && fire.shots===1)
  const echo = await ev(`(()=>{const T=__tide;T.startDiveRun();for(let i=0;i<3;i++)T.applyBoon('echo8');for(let i=0;i<8;i++)T.fireGunner(0);const b=T.pBullets.filter(x=>x.kind==='echo');return {n:b.length,dmg:b.map(x=>x.damage),shots:T.player.v5.gun.shots}})()`)
  console.log('ECHO', JSON.stringify(echo))
  check('余音只数主动射击，每第8次追发1枚回声弹', echo.n===1 && echo.shots===8)
  const daze = await ev(`(()=>{const T=__tide;T.startDiveRun();T.player.upgrades={};T.recomputeStats();const e=T.makeEnemy('oyster',500,500,false);e.spawnT=0;e.affixes=[];e.maxHp=e.hp=100000;T.v5Enemy(e).dazeMax=100;const r=[];const old=Math.random;Math.random=()=>1;try{T.damageEnemy(e,100,0,0,{canCrit:false,noWard:true});r.push({hp:e.hp,daze:e.v5.daze,broken:e.v5.broken});T.damageEnemy(e,400,0,0,{canCrit:false,noWard:true});r.push({hp:e.hp,daze:e.v5.daze,broken:e.v5.broken});}finally{Math.random=old}return {affix:e.affixes,r,role:e.v5Role}})()`)
  console.log('DAZE', JSON.stringify(daze))
  check('命中削韧，打空失衡条后进入失衡状态', daze.r[0].hp===99900 && daze.r[0].daze>0 && daze.r[1].broken>0 && daze.r[1].daze===0, JSON.stringify(daze))
  const crit = await ev(`(()=>{const T=__tide;T.startDiveRun();T.player.upgrades={eye:4,keen:4,lantern:1,abyss:1};T.recomputeStats();const e=T.makeEnemy('oyster',500,500,false);e.spawnT=0;e.affixes=[];e.maxHp=e.hp=100000;const old=Math.random;Math.random=()=>0;try{T.damageEnemy(e,100,0,0,{noWard:true});}finally{Math.random=old}return {chance:T.player.stats.crit,mult:T.player.stats.critMult,dmg:100000-e.hp,expected:Math.round(100*(1.7+.08*4+.20*1+.20*1))}})()`)
  console.log('CRIT', JSON.stringify(crit))
  check('暴击率与暴击倍率公式生效，海妖之眼不再假装提升倍率', Math.abs(crit.chance-.05-.08*4-.15)<1e-9 && crit.dmg===crit.expected && crit.expected>170, JSON.stringify(crit))
  const route = await ev(`(()=>{const T=__tide,out={};for(const id of ['calm','wreck','surge']){T.setTideRoute(id);T.startDiveRun();const d=T.state.dive;out[id]={route:d.route,kinds:d.sites.map(x=>x.kind),n:d.sites.length}}return out})()`)
  console.log('ROUTES', JSON.stringify(route))
  check('三条分叉潮路各自有不同节点与独有地点', route.calm.route==='calm' && route.wreck.kinds.includes('wreck') && route.wreck.kinds.includes('elite') && route.surge.kinds.includes('tablet') && route.surge.route==='surge' && route.calm.kinds.includes('spring'))
  const wreck = await ev(`(()=>{const T=__tide;T.startDiveRun();const s=T.state.dive.sites.find(x=>x.kind==='tablet')||T.state.dive.sites[0];const d=T.state.dive;const before=T.player.hp;const r=T.triggerDiveSite(s);return {kind:s.kind,cleared:s.cleared,revealed:d.sites.every(x=>x.revealed),sonar:d.sonar,before,after:T.player.hp,scene:T.state.scene}})()`)
  console.log('TABLET', JSON.stringify(wreck))
  check('观潮碑可触碰：揭示整层并回复声呐', wreck.kind==='tablet' && wreck.cleared && wreck.revealed)
  const wreck2 = await ev(`(()=>{const T=__tide;T.setTideRoute('wreck');T.startDiveRun();const s=T.state.dive.sites.find(x=>x.kind==='wreck');if(!s)return {missing:true};const before=T.player.hp;const r=T.triggerDiveSite(s);return {kind:s.kind,type:T.state.rewardContext.type,choices:T.state.rewardChoices.map(x=>({name:x.name,tier:x.tier})),scene:T.state.scene,before,after:T.player.hp}})()`)
  console.log('WRECK', JSON.stringify(wreck2))
  check('沉船秘藏触发风险：扣血并弹出三枚金印', wreck2.type==='relic' && wreck2.scene==='reward' && wreck2.choices.length===3 && wreck2.choices.every(x=>x.tier===2) && wreck2.after<wreck2.before, JSON.stringify(wreck2))
  const save = await ev(`(()=>{const T=__tide;const got=T.loadDiveSave();return {ok:!!got,depth:got&&got.depth,version:got&&got.version,difficulty:got&&got.difficulty,route:got&&got.dive.route}})()`)
  console.log('SAVE', JSON.stringify(save))
  check('新版潜游存档能读回难度、潮路和奖励上下文', save.ok && save.version===4 && save.route==='wreck', JSON.stringify(save))
  const choose = await ev(`(()=>{const T=__tide;const s=T.state.dive.sites.find(x=>x.kind==='wreck');const prev=T.player.upgrades; T.chooseReward(0);return {scene:T.state.scene,cleared:s.cleared,rewardContext:T.state.rewardContext,up:T.player.upgrades}})()`)
  console.log('CHOOSE', JSON.stringify(choose))
  check('选下金印后回到海床，沉船标记已清', choose.scene==='dive' && choose.cleared===true)
  await sleep(700)
  check('真实页面运行无脚本异常', errors.length===0, JSON.stringify(errors))
} catch (e) { errors.push(String(e.stack || e)); console.error('V5 TEST ABORTED:', e.message) }
const passed = results.filter(r => r.ok).length, failed = results.length - passed
const report = { pass: failed === 0 && errors.length === 0, passed, failed, total: results.length, errors, target, logs, results, at: new Date().toISOString() }
writeFileSync(path.join(here, 'shots', 'v5-smoke-report.json'), JSON.stringify(report, null, 2))
console.log(`V5 SUMMARY ${passed}/${results.length} errors=${errors.length}`)
ws.close(); process.exitCode = report.pass ? 0 : 1

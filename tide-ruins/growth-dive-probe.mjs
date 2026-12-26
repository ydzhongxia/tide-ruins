// 潮汐遗迹 · 潜海成长真机验收：真实 Edge/CDP 加载成品，核对逐层节点、奖励池容量、
// 回息与回血、敌人新曲线、存档往返。只读取/驱动真实函数；不改产品逻辑或初始资源。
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
for (let i = 0; i < 60 && !ws; i++) {
  try { const list = await (await fetch('http://127.0.0.1:9333/json/list')).json(); const p = list.find(x => x.type === 'page'); if (p) ws = new WebSocket(p.webSocketDebuggerUrl) } catch {}
  if (!ws) await sleep(200)
}
if (!ws) throw new Error('headless Edge with a page was not found on 9333')
await new Promise((res, rej) => { ws.once('open', res); ws.once('error', rej) })
let seq = 0; const pending = new Map(), errors = []
ws.on('message', raw => {
  const m = JSON.parse(raw.toString())
  if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result) }
  else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text)
  else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push(m.params.entry.text)
})
const send = (method, params = {}) => new Promise((resolve, reject) => { const i = ++seq; pending.set(i, { resolve, reject }); ws.send(JSON.stringify({ id: i, method, params })) })
async function ev(expression) { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value }
const waitFor = async (expr, ms = 4000) => { const start = Date.now(); while (Date.now() - start < ms) { if (await ev(expr)) return true; await sleep(30) } return false }
const shot = async name => { const r = await send('Page.captureScreenshot', { format: 'png', fromSurface: true }); writeFileSync(path.join(shots, name), Buffer.from(r.data, 'base64')) }
let pass = 0, fail = 0; const results = [], evidence = {}
const check = (name, ok, detail) => { if (ok) pass++; else fail++; results.push({ name, ok: !!ok, detail }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail !== undefined ? ' :: ' + JSON.stringify(detail) : '')) }
try {
  await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable'); await send('Network.enable'); await send('Network.setCacheDisabled', { cacheDisabled: true })
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 960, deviceScaleFactor: 1, mobile: false })
  await send('Page.navigate', { url: pathToFileURL(target).href }); await sleep(900); await send('Page.bringToFront')
  await ev(`localStorage.clear(); true`); await send('Page.reload', { ignoreCache: true }); await sleep(700)
  check('成长版页面冷启动可达，低延迟特效、背景乐与八层海床资源均已就绪', await waitFor(`!!window.__tide && __tide.state.scene==='menu' && __tide.artReady && __tide.crabSlamArtReady && !!__tide.abyssBgmArt && __tide.abyssMapArtReady`, 10000))

  const plan = await ev(`(()=>{const T=__tide,A=T.DIVE_DEPTH_PLANS.map((_,i)=>T.diveDepthPlan(i+1)),caps=T.BOONS.reduce((a,b)=>{a.all=(a.all||0)+b.max;if(b.id!=='melee'){a.gun=(a.gun||0)+b.max;a.dives=(a.dives||0)+1;a.list.push(b.max)}return a},{all:0,gun:0,dives:0,list:[]});caps.list.sort((a,b)=>a-b);caps.minExhaust11=caps.list.slice(0,11).reduce((a,b)=>a+b,0);const relicCaps=T.RELIC_BOONS.map(b=>b.max).sort((a,b)=>a-b);return {A,K:T.DIVE_COMBAT_TUNING,anchors:T.DIVE_LAYOUT_ANCHORS.length,gap:T.DIVE_BOSS_ANCHOR_GAP,caps,rc:T.RELIC_BOONS.reduce((a,b)=>a+b.max,0),relicCaps,minRelicExhaust3:relicCaps.slice(0,3).reduce((a,b)=>a+b,0),boosted:T.BOONS.filter(b=>['maxhp','speed','dashcd','armor','killheal','dashdmg','crit','regen'].includes(b.id)).map(b=>[b.id,b.max])}})()`)
  evidence.plan = plan
  check('八层成长表严格增节点：7、8、9、10、11、12、13、14；每层馈赠点位与泉眼均随层数增加', plan.A.length === 8 && plan.A.every((p, i) => p.nodes === i + 7 && p.nodes > 0 && p.guards + p.elites + p.relics === p.cards && p.cards + p.springs === p.rewards && p.rewards + p.exit + p.boss === p.nodes) && plan.A[7].boss === 1 && plan.A[7].exit === 0 && plan.A.slice(0, 7).every(p => p.boss === 0 && p.exit === 1) && plan.A.map(p => p.rewards).join(',') === '6,7,8,9,10,11,12,13', plan.A.map(p => ({ n: p.nodes, r: p.rewards, c: p.cards })))
  check('深层精锐、巡卫与泉眼逐级扩充；渊底四巡卫、两精锐、六泉、遗珍一与首领一', plan.A.map(p => p.guards).join(',') === '2,3,3,4,4,4,4,4' && plan.A.map(p => p.elites).join(',') === '1,1,1,1,1,1,2,2' && plan.A.map(p => p.springs).join(',') === '2,2,3,3,4,5,5,6' && plan.A.every(p => p.relics === 1), plan.A.map(p => ({ guards: p.guards, elites: p.elites, springs: p.springs })))
  const cardCum = plan.A.reduce((s, p) => s + p.guards + p.elites, 0), relicDraws = plan.A.reduce((s, p) => s + p.relics, 0)
  check('奖励机会真实可拿：全八层38次普通、8次金印三选一；普通可用容量40→48、金印各2→3层，耗尽足以只留两张牌前所需次数仍大于总抽数', cardCum === 38 && relicDraws === 8 && plan.caps.all === 52 && plan.caps.gun === 48 && plan.caps.dives === 13 && plan.rc === 15 && plan.relicCaps.every(n => n === 3) && plan.caps.minExhaust11 === 39 && plan.caps.minExhaust11 > cardCum - 1 && plan.minRelicExhaust3 === 9 && plan.minRelicExhaust3 > relicDraws - 1 && plan.boosted.length === 8 && plan.boosted.every(pair => pair[0] === 'regen' ? pair[1] === 3 : pair[1] === 4), { cardCum, relicDraws, caps: plan.caps, rc: plan.rc, relicCaps: plan.relicCaps, boosted: plan.boosted })
  check('精英与普通回息率随层加深：清场 2%→8.5%、精锐 12%→28%、泉涌 35%→50%', plan.A.every((p, i, a) => p.guardHealPct > 0 && p.guardHealPct <= .1 && p.eliteHealPct > p.guardHealPct && p.eliteHealPct < p.springHealPct && p.springHealPct <= .5 && (i === 0 || (p.guardHealPct > a[i - 1].guardHealPct && p.eliteHealPct > a[i - 1].eliteHealPct && p.springHealPct >= a[i - 1].springHealPct))) && plan.A[0].guardHealPct === .02 && plan.A[7].guardHealPct === .085 && plan.A[0].springHealPct === .35 && plan.A[7].springHealPct === .5, plan.A.map(p => [p.guardHealPct, p.eliteHealPct, p.springHealPct]))
  check('新敌人曲线参数：血量 1.10×1.22^层阶、伤害 1.08×1.15^层阶；精锐 2.55 倍血/1.40 倍伤', plan.K.hpBase === 1.10 && plan.K.hpGrowth === 1.22 && plan.K.dmgBase === 1.08 && plan.K.dmgGrowth === 1.15 && plan.K.eliteHp === 2.55 && plan.K.eliteDmg === 1.40 && plan.anchors === 20 && plan.gap === 320, plan.K)

  await ev(`__tide.startDiveRun(); true`)
  check('真实新开潜游进入第一层活海床', await waitFor(`__tide.state.scene==='dive' && !!__tide.state.dive`, 4000))
  await sleep(400)
  const skip = await ev(`(()=>{const T=__tide;return (()=>{const live=[];for(let depth=1;depth<=8;depth++){const s=T.state,d=s.dive,e=T.enemies,b=e.find(x=>x.isBoss);const kinds=d.sites.reduce((a,q)=>(a[q.kind]=(a[q.kind]||0)+1,a),{});const max=max=>Math.max(...max);const spec=e.every(x=>{const sp=T.ENEMY_SPECS[x.type],m=T.diveEnemyScales(depth),heat=T.battleHeat(s.battles);let hp=sp.hp*m.hp*heat.hpScale,dmg=sp.damage*m.dmg*heat.damageScale;if(x.elite&&x.diveRole!=='boss'){hp*=T.DIVE_COMBAT_TUNING.eliteHp;dmg*=T.DIVE_COMBAT_TUNING.eliteDmg}return Math.abs(x.maxHp-Math.round(hp))<=1&&Math.abs(x.damage-dmg)<.002});live.push({depth:s.depth,n:d.sites.length,k:kinds,foes:e.length,roles:e.reduce((a,x)=>{a[x.diveRole]=(a[x.diveRole]||0)+1;return a},{},),spec,boss:b?{maxHp:b.maxHp,damage:b.damage,elite:b.elite}:null,minBossDist:b?Math.min(...d.sites.filter(x=>x.kind!=='boss').map(x=>Math.hypot(x.x-b.x,x.y-b.y))):null,minGap:(()=>{let g=1e9;for(let i=0;i<d.sites.length;i++)for(let j=i+1;j<d.sites.length;j++)g=Math.min(g,Math.hypot(d.sites[i].x-d.sites[j].x,d.sites[i].y-d.sites[j].y));return Math.round(g)})(),inBounds:d.sites.every(x=>x.x>=90&&x.x<=T.DIVE_WORLD.w-90&&x.y>=80&&x.y<=T.DIVE_WORLD.h-80),decor:d.decor.length,objective:document.getElementById('diveObjective').textContent,log:d.log});if(depth<8){for(const x of d.sites)x.cleared=true;T.descendDive();} }return live})()})()`)
  evidence.live = skip
  check('真实逐层下潜：节点数 7→14，所有站位在界内且彼此留距；八层都是环境布景20处', skip.every((x, i) => x.depth === i + 1 && x.n === i + 7 && x.inBounds && x.decor === 20 && x.minGap >= 100) && skip[7].minBossDist >= 250, skip.map(x => ({ depth: x.depth, sites: x.n, foes: x.foes, minGap: x.minGap, minBossDist: x.minBossDist && Math.round(x.minBossDist), decor: x.decor })))
  check('逐层实际站点配比与成长表一致；七层有涡流无首领，渊底有首领无涡流、尚有六泉和七个战斗据点', skip.every((x, i) => x.k.guard === plan.A[i].guards && x.k.elite === plan.A[i].elites && x.k.relic === plan.A[i].relics && x.k.spring === plan.A[i].springs && (x.k.exit || 0) === plan.A[i].exit && (x.k.boss || 0) === plan.A[i].boss) && skip[7].k.guard === 4 && skip[7].k.elite === 2 && skip[7].k.spring === 6 && !skip[7].k.exit, skip.map(x => ({ depth: x.depth, k: x.k, foes: x.foes })))
  check('真机初波敌人确实变多且分布到新据点：2/3/4/1/2/1/1 精锐与巡卫均出怪；中后层总量抬升而凶险可控', skip.slice(0, 6).every(x => x.foes >= 12 && x.roles.guard >= 6 && x.roles.elite >= 3) && skip[6].roles.guard >= 30 && skip[6].roles.elite >= 12 && skip[7].roles.guard >= 30 && skip[7].roles.elite >= 12 && skip[7].foes < 160, skip.map(x => ({ depth: x.depth, foes: x.foes, roles: x.roles })))
  check('在场每只怪都套用新曲线：成长/战潮/精锐逐只吻合，渊底巨螯首战血量与伤害显著上调且仍可存档上限内', skip.every(x => x.spec) && skip[7].boss && skip[7].boss.maxHp > 3700 && skip[7].boss.damage > 55 && skip[7].boss.maxHp < 3950 && skip[7].boss.damage < 60, skip.map(x => ({ depth: x.depth, boss: x.boss })))
  check('每层界面直接显示节点总数，深渊目标保留沉睡读条，潮汐日志列出本层更深的馈赠配比', skip.every((x, i) => x.objective.includes(`本层节点 ${i + 7} 处`)) && /沉睡/.test(skip[7].objective) && /巡卫 4、精锐 2、遗珍 1、珊瑚泉 6/.test(skip[7].log[1]) && skip[7].log[1].includes('潮路节点 14 处'), { objectives: skip.map(x => x.objective), log: skip[7].log })

  const saved = await ev(`(()=>{const T=__tide;T.saveDiveRun('dive');const s=T.loadDiveSave();const live=T.state.dive;return {ok:!!s,version:s&&s.version,depth:s&&s.depth,n:s&&s.dive.sites.length,foes:s&&s.dive.foes.length,current:T.state.dive.foes.length,sites:s&&s.dive.sites.map(x=>[x.id,x.kind,x.x,x.y,x.waveTotal]).join('|'),same:(s&&s.dive.sites.map(x=>[x.id,x.kind,x.x,x.y,x.waveTotal]).join('|'))===live.sites.map(x=>[x.id,x.kind,x.x,x.y,x.waveTotal]).join('|'),maxHp:T.boss.maxHp}})()`)
  evidence.save = saved
  check('渊底14节点与多据点敌人可写档并读回：站点、种类、坐标、波数、79只在场敌人不丢失', saved.ok && saved.version === 2 && saved.depth === 8 && saved.n === 14 && saved.foes === skip[7].foes && saved.current === saved.foes && saved.same && saved.maxHp === skip[7].boss.maxHp, saved)

  await ev(`__tide.startDiveRun();true`); await sleep(300)
  const springs = await ev(`(()=>{const T=__tide,out=[];for(let depth=1;depth<=8;depth++){const s=T.state,d=s.dive,q=d.sites.find(x=>x.kind==='spring');const max=T.player.maxHp;T.player.hp=1;const r=T.triggerDiveSite(q);out.push({depth,ok:r,max,healed:T.player.hp-1,hp:T.player.hp,pct:T.diveDepthPlan(depth).springHealPct,msg:d.log[0],cleared:q.cleared});if(depth<8){for(const x of d.sites)x.cleared=true;T.descendDive();}}return out})()`)
  evidence.springs = springs
  check('逐层真触发泉眼回血：从1点起回 35/36/37/39/41/43/46/50% 最大生命，消息标出层别比例，泉只喝一次', springs.every((x, i) => x.ok && x.hp === 1 + Math.round(x.max * x.pct) && x.cleared && x.msg.includes(`回复 ${x.healed} 点生命（${Math.round(x.pct * 100)}% 最大生命）`)) && springs[0].pct === .35 && springs[7].pct === .5, springs.map(x => ({ depth: x.depth, heal: x.healed, pct: x.pct })))

  await ev(`__tide.startDiveRun();true`); await sleep(300)
  const rewards = await ev(`(()=>{const T=__tide,s=T.state,d=s.dive,p=T.player,out=[];for(const kind of ['guard','elite']){const site=d.sites.find(x=>x.kind==='guard');site.cleared=false;site.rewardReady=true;site.revealed=true;site.rewardKind=kind;T.openReward({type:'battle',kind,nodeId:null,diveSiteId:site.id});p.hp=1;const before=p.hp,max=p.maxHp;const idx=s.rewardChoices.findIndex(b=>!['maxhp','crown'].includes(b.id));const b=s.rewardChoices[idx>=0?idx:0];const pct=T.diveDepthPlan(s.depth)[kind==='elite'?'eliteHealPct':'guardHealPct'];T.chooseReward(idx>=0?idx:0);out.push({kind,b:b.id,scene:s.scene,after:p.hp,max,before,pct,cleared:site.cleared,want:1+Math.round(max*pct),msg:d.log[0]});}return out})()`)
  evidence.rewards = rewards
  check('第一层真领普通/精锐潮印：边领牌边回息 2% / 12%，非满血实际到账，清站点并回海床；文字说明回息', rewards.length === 2 && rewards.every(x => x.scene === 'dive' && x.cleared && x.after === x.want && !['maxhp', 'crown'].includes(x.b)) && rewards[0].msg.includes('潮息回涌，回复 2 点生命') && rewards[1].msg.includes('暖潮，回复 12 点生命'), rewards.map(x => ({ kind: x.kind, b: x.b, before: x.before, after: x.after, max: x.max, want: x.want, msg: x.msg })))

  await ev(`__tide.startDiveRun();true`); await sleep(300)
  const pools = await ev(`(()=>{const T=__tide,p=T.player;const trials=[];for(let t=0;t<80;t++){p.upgrades={};const lens=[];for(let i=0;i<38;i++){const r=T.rollBoons(3);lens.push(r.length);if(r.length!==3)break;let k;if(t===0)k=0;else if(t===1)k=r.length-1;else if(t===2)k=r.reduce((best,b,j)=>((p.upgrades[b.id]||0)/b.max>(p.upgrades[r[best].id]||0)/r[best].max?j:best),0);else k=(t*7+i*5+t*i)%r.length;T.applyBoon(r[k].id);}trials.push(lens);}const trialsR=[];for(let t=0;t<80;t++){p.upgrades={};const lens=[];for(let i=0;i<8;i++){const r=T.rollRelics(3);lens.push(r.length);if(r.length!==3)break;let k;if(t===0)k=0;else if(t===1)k=r.length-1;else k=r.reduce((best,b,j)=>(p.upgrades[b.id]||0)>(p.upgrades[r[best].id]||0)?j:best,0);T.applyBoon(r[k].id);}trialsR.push(lens);}const rRest=T.RELIC_BOONS.filter(b=>(p.upgrades[b.id]||0)<b.max).length;return {bad:trials.filter(a=>a.length!==38||a.some(n=>n!==3)).length,normalChoices:trials[0].slice(-6),relicBad:trialsR.filter(a=>a.length!==8||a.some(n=>n!==3)).length,relicSamples:trialsR[0],rRest,relicPicked:T.RELIC_BOONS.reduce((a,b)=>a+(p.upgrades[b.id]||0),0)}})()`)
  evidence.pools = pools
  check('真实随机池压力验收：80种取舍策略各领38次普通与8次金印，每次都稳定出三张不同牌；专拿已叠最多的牌也不竭', pools.bad === 0 && pools.relicBad === 0 && pools.normalChoices.length === 6 && pools.relicSamples.length === 8 && pools.rRest >= 3 && pools.relicPicked === 8, pools)

  const seeds = await ev(`(() => {
    const T = __tide, out = [];
    for (let s = 0; s < 6; s++) {
      T.startDiveRun();
      for (let depth = 1; depth <= 8; depth++) {
        const d = T.createDive(depth);
        const k = {};
        for (const x of d.sites) k[x.kind] = (k[x.kind] || 0) + 1;
        const others = d.sites.filter(x => x.kind !== 'boss');
        const gap = depth === 8 ? Math.min(...others.map(x => Math.hypot(x.x - d.sites[0].x, x.y - d.sites[0].y))) : null;
        const b = d.sites.every(x => x.x > 0 && x.x < T.DIVE_WORLD.w && x.y > 0 && x.y < T.DIVE_WORLD.h);
        const wave = d.sites.filter(x => x.kind === 'guard' || x.kind === 'elite').map(x => x.waveTotal);
        out.push({ s, depth, n: d.sites.length, k, gap, b, wave });
      }
    }
    return out;
  })()`)
  evidence.seeds = seeds
  check('六种子×八层48次新开图：配比与节点数零例外，全部站位合法；渊底非首领节点离巨螯至少约270px，避免开局叠成一团', seeds.length === 48 && seeds.every((x, j) => { const i = j % 8, p = plan.A[i]; return x.depth === i + 1 && x.n === i + 7 && x.b && x.k.guard === p.guards && x.k.elite === p.elites && x.k.relic === p.relics && x.k.spring === p.springs && (x.k.exit || 0) === p.exit && (x.k.boss || 0) === p.boss && x.wave.every(w => w >= 3 && w <= 6) && (i !== 7 || x.gap >= 270) }) && seeds.filter(x => x.depth === 8).length === 6, seeds.filter(x => x.depth === 8).map(x => ({ s: x.s, n: x.n, gap: Math.round(x.gap), k: x.k })))
  await shot('_growth-final-run.png')
  console.log('errors', JSON.stringify(errors))
} catch (e) { console.error(e); fail++; errors.push(String(e)) }
const report = { pass: fail === 0 && errors.length === 0, passed: pass, failed: fail, total: pass + fail, errors, target, evidence, results, at: new Date().toISOString() }
writeFileSync(path.join(shots, 'growth-dive-report.json'), JSON.stringify(report, null, 2))
console.log(`GROWTH SUMMARY ${pass}/${pass + fail} errors=${errors.length}`)
ws.close(); process.exitCode = report.pass ? 0 : 1

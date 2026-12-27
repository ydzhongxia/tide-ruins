// 海妖之眼文案与叠层回归（真实 Edge / CDP）：说明只承诺实际会成长的暴击率。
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
const results = [], errors = [], logs = [], evidence = {}
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); if (!ok) errors.push(name + ' ' + detail); console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' :: ' + detail : '')) }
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
  for (let i = 0; i < 50 && !ready; i++) { try { ready = await ev(`!!window.__tide && !!window.__tide.BOONS`) } catch {} if (!ready) await sleep(200) }
  if (!ready) throw new Error('game did not become ready')
  const card = await ev(`(()=>{const T=__tide,b=T.BOONS.find(x=>x.id==='crit');T.startRun();T.applyBoon('crit');T.applyBoon('crit');T.applyBoon('crit');T.state.scene='reward';T.state.rewardContext={type:'battle',kind:'guard'};T.state.rewardChoices=[b,T.BOONS.find(x=>x.id==='armor'),T.BOONS.find(x=>x.id==='speed')];T.renderReward();const el=document.querySelector('.boon-card[data-index="0"]');return {id:b.id,name:b.name,desc:b.desc,rendered:el.querySelector('.boon-desc').textContent,aria:el.getAttribute('aria-label'),owned:el.querySelector('.boon-stack').textContent}})()`)
  evidence.card = card
  check('海妖之眼的三叠卡片只说明实际会成长的暴击率 +10%', card.desc === '暴击率 +10%。' && card.rendered === card.desc && card.aria === '海妖之眼：暴击率 +10%。' && card.owned.includes('3 / 4'), JSON.stringify(card))
  check('卡片不再声称每次选择提升或改变暴击伤害倍率', !/1\.7|倍伤害|暴击伤害|暴击造成/.test(card.desc) && !/1\.7|倍伤害|暴击伤害|暴击造成/.test(card.rendered), JSON.stringify({ desc: card.desc }))
  const stats = await ev(`(()=>{const T=__tide;T.startRun();const out=[{owned:0,crit:T.player.stats.crit}];for(let i=1;i<=4;i++){T.applyBoon('crit');out.push({owned:T.player.upgrades.crit,crit:T.player.stats.crit})}return out})()`)
  evidence.stats = stats
  check('底层暴击率确实逐叠提高：基础 5% 起，每次 +10 个百分点，叠满四层 45%', stats.every((s, i) => Math.abs(s.crit - (.05 + .10 * i)) < 1e-9 && s.owned === i), JSON.stringify(stats))
  const hits = await ev(`(()=>{const T=__tide,out={};T.startRun();const old=Math.random;Math.random=()=>0;try{for(const n of [0,1,3,4]){while((T.player.upgrades.crit||0)<n)T.applyBoon('crit');const e=T.makeEnemy('oyster',500,500,false);e.spawnT=0;e.hp=e.maxHp=100000;T.damageEnemy(e,100,0,0,{noWard:true});out['crit'+n]={rolled:T.player.stats.crit,hpBefore:100000,hpAfter:e.hp,damage:100000-e.hp}}}finally{Math.random=old}return out})()`)
  evidence.hits = hits
  check('本次仅修正文案：未暴击基准 100，必定暴击时零至四叠均造成 170，伤害公式未被擅改', hits.crit0.damage === 170 && [1, 3, 4].every(n => hits['crit' + n].damage === 170), JSON.stringify(hits))
  check('真实页面运行与回归期间无脚本异常', errors.length === 0, JSON.stringify(errors))
} catch (e) { errors.push(String(e.stack || e)); console.error('CRIT TEST ABORTED:', e.message) }
const passed = results.filter(r => r.ok).length, failed = results.length - passed
const report = { pass: failed === 0 && errors.length === 0, passed, failed, total: results.length, errors, target, logs, evidence, results, at: new Date().toISOString() }
writeFileSync(path.join(here, 'shots', 'critcopy-report.json'), JSON.stringify(report, null, 2))
console.log(`CRIT SUMMARY ${passed}/${results.length} errors=${errors.length}`)
ws.close(); process.exitCode = report.pass ? 0 : 1

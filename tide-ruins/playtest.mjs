// Real-browser playtest via Edge CDP: tide chart, exploration nodes, action rooms, boss.
import { readdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
const require = createRequire('C:/Users/21573/.dsh/profiles/desktop/')
const WebSocket = require('ws')
const here = path.dirname(fileURLToPath(import.meta.url))
const port = 9333
const sleep = ms => new Promise(r => setTimeout(r, ms))
const report = { checks: [], logs: [], errors: [] }
const check = (name, ok, detail = '') => { report.checks.push({ name, ok: !!ok, detail }); if (!ok) report.errors.push(name + ' ' + detail); console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' :: ' + detail : '')) }
let ws
for (let i = 0; i < 40; i++) { try { const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = list.find(x => x.type === 'page' && x.url.startsWith('file:')); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break } } catch {} await sleep(200) }
if (!ws) throw new Error('no page target')
await new Promise((res, rej) => { ws.once('open', res); ws.once('error', rej) })
let id = 0; const pending = new Map()
ws.on('message', raw => {
  const m = JSON.parse(raw.toString())
  if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result) }
  else if (m.method === 'Runtime.consoleAPICalled') report.logs.push(m.params.type + ': ' + m.params.args.map(a => a.value ?? a.description ?? '').join(' '))
  else if (m.method === 'Runtime.exceptionThrown') report.logs.push('EXCEPTION: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text))
  else if (m.method === 'Log.entryAdded') report.logs.push('LOG ' + m.params.entry.level + ': ' + m.params.entry.text + ' ' + (m.params.entry.url || ''))
})
const send = (method, params = {}) => new Promise((resolve, reject) => { const i = ++id; pending.set(i, { resolve, reject }); ws.send(JSON.stringify({ id: i, method, params })) })
const ev = async expression => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || JSON.stringify(r.exceptionDetails)); return r.result.value }
const shot = async name => { const r = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(path.join(here, 'shots', name + '.png'), Buffer.from(r.data, 'base64')) }
async function waitFor(expr, timeout = 5000, step = 80) { const end = Date.now() + timeout; while (Date.now() < end) { if (await ev(expr)) return true; await sleep(step) } return false }
const KEYS = { KeyW: ['w', 87], KeyA: ['a', 65], KeyS: ['s', 83], KeyD: ['d', 68], KeyQ: ['q', 81], KeyX: ['x', 88], KeyE: ['e', 69], KeyF: ['f', 70], Space: [' ', 32], Escape: ['Escape', 27], Enter: ['Enter', 13], Digit1: ['1', 49], Digit2: ['2', 50], Digit3: ['3', 51] }
async function keyDown(code) { const [key, vk] = KEYS[code]; await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code, key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk }) }
async function keyUp(code) { const [key, vk] = KEYS[code]; await send('Input.dispatchKeyEvent', { type: 'keyUp', code, key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk }) }
async function tap(code, hold = 55) { await keyDown(code); await sleep(hold); await keyUp(code) }
async function mouse(type, x, y, extra = {}) { await send('Input.dispatchMouseEvent', { type, x, y, pointerType: 'mouse', ...extra }) }
async function clickAt(x, y) { await mouse('mouseMoved', x, y); await sleep(40); await mouse('mousePressed', x, y, { button: 'left', buttons: 1, clickCount: 1 }); await sleep(60); await mouse('mouseReleased', x, y, { button: 'left', buttons: 0, clickCount: 1 }); await sleep(180) }
async function rect(selector) { return await ev(`(()=>{const el=document.querySelector(${JSON.stringify(selector)}); if(!el)return null; const r=el.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,h:r.height,left:r.left,top:r.top,right:r.right,bottom:r.bottom}})()`) }
async function clickSel(selector) { let r = await rect(selector); if (!r) throw new Error('missing ' + selector); if (r.y < 4 || r.y > 956) { await ev(`document.querySelector(${JSON.stringify(selector)}).scrollIntoView({block:'center'})`); await sleep(220); r = await rect(selector) } await clickAt(r.x, r.y) }
async function chartNode(id) { let sel = `[data-map-node="${id}"]`; let r = await rect(sel); if (!r) throw new Error('chart node missing ' + id); if (r.y < 4 || r.y > 956) { await ev(`document.querySelector(${JSON.stringify(sel)}).scrollIntoView({block:'center'})`); await sleep(220); r = await rect(sel) } await clickAt(r.x, r.y) }
async function stageNode(type, second = false) {
  const res = await ev(`(()=>{const g=__tide,m=g.state.map; const targets=m.nodes.filter(n=>n.type===${JSON.stringify(type)} && !n.cleared && !n.visited); const n=targets[${second ? 1 : 0}]; if(!n)return null; const nbs=m.edges.flatMap(([a,b])=>a===n.id?[b]:b===n.id?[a]:[]); const from=m.nodes[nbs.find(i=>!['exit','boss'].includes(m.nodes[i].type)) ?? nbs[0]]; m.pending=null; m.current=from.id; from.visited=true; from.cleared=true; g.renderMap(); return {target:n.id,from:from.id};})()`)
  if (!res) throw new Error('no free node of type ' + type)
  return res
}
const upCount = () => ev(`Object.values(__tide.player.upgrades).reduce((a,b)=>a+b,0)`)
try {
  await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 960, deviceScaleFactor: 1, mobile: false })
  await send('Page.reload', { ignoreCache: true }); await sleep(300)
  check('page boots', await waitFor('!!window.__tide && __tide.state.scene==="menu"', 8000))
  await shot('01-menu')
  // ── Opening the chart with a real mouse click ──
  await clickSel('#btnStart')
  check('start opens the tide chart instead of combat', await waitFor(`__tide.state.scene==='map' && __tide.state.map?.nodes.length===24`, 2500), 'scene=' + await ev('__tide.state.scene'))
  let m = await ev(`(()=>{const m=__tide.state.map; return {depth:m.depth,cols:m.cols,rows:m.rows,nodes:m.nodes.length,edges:m.edges.length,hasAp:'ap' in m,hasMaxAp:'maxAp' in m,saved:__tide.loadSave()?.scene,current:m.current,start:m.startId,end:m.endId,visited:m.nodes.filter(n=>n.visited).length,bosses:m.nodes.filter(n=>n.type==='boss').length,exit:m.nodes[m.endId].type,domNodes:document.querySelectorAll('.map-node').length,enabled:document.querySelectorAll('.map-node:not(:disabled)').length,overflow:[document.documentElement.scrollWidth,innerWidth]}})()`)
  report.chartDepth1 = m
  check('chart is a 6×4 branching graph with start, exit and no step limit', m.depth === 1 && m.cols === 6 && m.rows === 4 && m.nodes === 24 && m.edges >= 30 && m.edges <= 32 && !m.hasAp && !m.hasMaxAp && m.saved === 'map' && m.current === 18 && m.start === 18 && m.end === 5 && m.exit === 'exit' && m.visited === 1, JSON.stringify(m))
  check('all chart nodes rendered and only adjacent cells are enabled', m.domNodes === 24 && m.enabled === 2 && m.overflow[0] <= m.overflow[1], JSON.stringify({ nodes: m.domNodes, enabled: m.enabled }))
  let layout = await ev(`(()=>{const b=document.querySelector('.map-board').getBoundingClientRect(); const ns=[...document.querySelectorAll('.map-node')].map(n=>{const r=n.getBoundingClientRect();return {l:r.left,t:r.top,r:r.right,b:r.bottom,label:n.innerText}}); return {board:{x:b.x,y:b.y,w:b.width,h:b.height},inside:ns.every(n=>n.l>=b.left-1&&n.r<=b.right+1&&n.t>=b.top-1&&n.b<=b.bottom+28),side:[...document.querySelectorAll('.chart-stat')].every(x=>x.getBoundingClientRect().right<=innerWidth)}})()`)
  check('nodes, labels and stat cards fit inside the desktop chart', layout.inside && layout.side, JSON.stringify(layout.board))
  await sleep(350); await shot('02-map-chart')
  // ── Deterministic graph quality across all eight floors ──
  const charts = await ev(`(()=>{const out=[]; const save=__tide.state.map; for(let d=1;d<=8;d++){const m=__tide.createChart(d);const adj=new Map();for(const [a,b] of m.edges){if(!adj.has(a))adj.set(a,[]);if(!adj.has(b))adj.set(b,[]);adj.get(a).push(b);adj.get(b).push(a)}const q=[m.startId],dist=new Map([[m.startId,0]]);while(q.length){const cur=q.shift();for(const to of adj.get(cur)||[])if(!dist.has(to)){dist.set(to,dist.get(cur)+1);q.push(to)}}const nb=adj.get(m.startId)||[];const counts={};for(const n of m.nodes)counts[n.type]=(counts[n.type]||0)+1;const unique=new Set(m.edges.map(([a,b])=>a<b?a+'-'+b:b+'-'+a));out.push({depth:d,edges:m.edges.length,connected:dist.size,path:dist.get(m.endId),attackEntry:nb.some(i=>['battle','elite'].includes(m.nodes[i].type)),hasAp:'ap' in m,exit:m.nodes[m.endId].type,unique:unique.size,counts,visited:m.nodes.filter(n=>n.visited).length,cleared:m.nodes.filter(n=>n.cleared).length})}__tide.state.map=save;return out})()`)
  report.charts = charts
  check('all 8 floors are connected, concise and always offer an attack route', charts.every(c => c.connected === 24 && c.edges >= 30 && c.unique === c.edges && c.path <= 10 && c.attackEntry && !c.hasAp && c.visited === 1 && c.cleared === 1 && (c.depth === 8 ? c.exit === 'boss' : c.exit === 'exit')), JSON.stringify(charts.map(c => ({ d: c.depth, e: c.edges, u: c.unique, p: c.path, atk: c.attackEntry, v: c.visited, cl: c.cleared, exit: c.exit }))))
  check('each floor gets its own node mix', charts[0].counts.battle === 8 && charts[0].counts.elite === 1 && charts[2].counts.elite === 2 && charts[7].counts.battle === 9 && charts[7].counts.boss === 1, JSON.stringify(charts.map(c => c.counts)))
  const stress = await ev(`(()=>{const g=__tide,original=g.state.seed,save=g.state.map;let total=0;const bad=[];for(let s=1;s<=120;s++){g.state.seed=(Math.imul(s,2654435761)>>>0);for(let d=1;d<=8;d++){const m=g.createChart(d);const adj=new Map();for(const [a,b] of m.edges){if(!adj.has(a))adj.set(a,[]);if(!adj.has(b))adj.set(b,[]);adj.get(a).push(b);adj.get(b).push(a)}const q=[m.startId],seen=new Set(q);for(let h=0;h<q.length;h++)for(const to of adj.get(q[h])||[])if(!seen.has(to)){seen.add(to);q.push(to)}const unique=new Set(m.edges.map(([a,b])=>a<b?a+'-'+b:b+'-'+a));const startBattle=(adj.get(m.startId)||[]).some(i=>['battle','elite'].includes(m.nodes[i].type));total++;if(seen.size!==24||m.edges.length<30||m.edges.length>32||unique.size!==m.edges.length||!startBattle||!Number.isFinite(m.log.length)||m.nodes[m.startId].type!=='start'||m.nodes[m.endId].type!==(d===8?'boss':'exit'))bad.push({s,d,seen:seen.size,edges:m.edges.length,unique:unique.size,startBattle})}}g.state.seed=original;g.state.map=save;return {total,bad}})()`)
  check('120 random seeds × 8 floors stay connected, unique-edged and battle-ready', stress.total === 960 && stress.bad.length === 0, JSON.stringify({ total: stress.total, bad: stress.bad.slice(0, 4) }))
  // ── Enter the first real battle by clicking a glowing adjacent battle node ──
  const firstBattle = await ev(`(()=>{const m=__tide.state.map; const ns=m.nodes.filter(n=>m.edges.some(([a,b])=>(a===m.current&&b===n.id)||(b===m.current&&a===n.id))); return (ns.find(n=>n.type==='battle')||ns.find(n=>n.type==='elite')).id})()`)
  const firstKind = await ev(`__tide.state.map.nodes[${firstBattle}].type`)
  await chartNode(firstBattle)
  check('clicking a battle node enters action combat', await waitFor(`__tide.state.scene==='playing' && __tide.state.map.current===${firstBattle} && __tide.loadSave()?.scene==='combat'`, 2500), 'scene=' + await ev('__tide.state.scene'))
  let s = await ev(`(()=>{const g=__tide; return {scene:g.state.scene,depth:g.state.depth,kind:g.state.battleKind,hp:g.player.hp,weapon:g.player.weapon,px:g.player.x,py:g.player.y,enemies:g.enemies.length,elites:g.enemies.filter(e=>e.elite).length,hud:document.getElementById('hud').className,visited:g.state.map.nodes[${firstBattle}].visited,cleared:g.state.map.nodes[${firstBattle}].cleared}})()`)
  report.initialCombat = s
  check('HUD visible; ordinary or elite encounter built from chart node', s.scene === 'playing' && s.depth === 1 && s.kind === firstKind && s.enemies >= 4 && s.elites === (firstKind === 'elite' ? 1 : 0) && !s.hud.includes('hidden') && s.visited && !s.cleared, JSON.stringify(s))
  await sleep(600); await shot('03-combat-start')
  // ── WASD movement and weapon switch inside a battle ──
  let p0 = await ev(`({x:__tide.player.x,y:__tide.player.y})`)
  await keyDown('KeyW'); await sleep(330); await keyUp('KeyW'); await sleep(60)
  let p1 = await ev(`({x:__tide.player.x,y:__tide.player.y})`)
  check('W moves up in battle', p1.y < p0.y - 10, `${p0.y.toFixed(1)} → ${p1.y.toFixed(1)}`)
  await keyDown('KeyD'); await sleep(300); await keyUp('KeyD'); await sleep(60)
  let p2 = await ev(`({x:__tide.player.x,y:__tide.player.y})`)
  check('D moves right in battle', p2.x > p1.x + 20, `${p1.x.toFixed(1)} → ${p2.x.toFixed(1)}`)
  const wBefore = await ev(`__tide.player.weapon`); await tap('KeyX'); await sleep(100)
  const wAfter = await ev(`__tide.player.weapon`)
  check('X switches to pearl gun in battle', wAfter !== wBefore && (await ev(`document.getElementById('weapon'+${wAfter}).classList.contains('active')`)), `${wBefore} → ${wAfter}`)
  if (wAfter !== 1) { await tap('KeyX'); await sleep(80) }
  const hp0 = await ev(`__tide.enemies.reduce((a,e)=>a+Math.max(0,e.hp),0)`); const kills0 = await ev(`__tide.state.kills`)
  await ev(`__tide.player.hp=__tide.player.maxHp`)
  for (let i = 0; i < 24; i++) {
    const t = await ev(`(()=>{const g=__tide; let best=null,bd=1e12; for(const e of g.enemies){if(e.dead||e.spawnT>0.3)continue; const d=(e.x-g.player.x)**2+(e.y-g.player.y)**2; if(d<bd){bd=d;best=e}} if(!best)return null; return {x:best.x-g.cam.x,y:best.y-g.cam.y}})()`)
    if (!t) { await sleep(100); continue }
    if (i === 0) await mouse('mouseMoved', t.x, t.y)
    if (i === 0) { await mouse('mousePressed', t.x, t.y, { button: 'left', buttons: 1, clickCount: 1 }) } else await mouse('mouseMoved', t.x, t.y, { buttons: 1 })
    await sleep(95)
    if (await ev(`__tide.state.kills>${kills0}`)) break
  }
  const shotsInFlight = await ev(`__tide.pBullets.length`); await shot('04-combat-action'); await mouse('mouseReleased', 720, 480, { button: 'left', buttons: 0, clickCount: 1 }); await sleep(320)
  const kills1 = await ev(`__tide.state.kills`); const hp1 = await ev(`__tide.enemies.reduce((a,e)=>a+Math.max(0,e.hp),0)`)
  check('holding mouse fires, damages or defeats a guard', kills1 > kills0 || hp1 < hp0 - 5 || shotsInFlight > 0, `kills ${kills0}→${kills1}, hp ${hp0}→${hp1}, shots=${shotsInFlight}`)
  await ev(`__tide.player.dashCd=0`)
  await tap('Space', 45); await sleep(60)
  const dashCd = await ev(`__tide.player.dashCd`)
  check('Space triggers dash with cooldown', dashCd > 0.4, 'dashCd=' + dashCd.toFixed(2))
  await sleep(900)
  await tap('Escape'); await sleep(160)
  check('Escape pauses battle', await ev(`__tide.state.paused===true && document.getElementById('overlay').innerText.includes('暂 停')`))
  await sleep(240); await shot('05-pause')
  await tap('Escape'); await sleep(160)
  check('Escape resumes battle', await ev(`__tide.state.paused===false && document.getElementById('overlay').innerHTML===''`))
  // ── Clear battle → reward → back to chart, AP spent, node cleared ──
  const beforeBattleUp = await upCount()
  await ev(`(()=>{const g=__tide; g.player.hp=g.player.maxHp; for(const e of [...g.enemies]) if(!e.dead) g.killEnemy(e); return true})()`)
  check('cleared battle opens reward screen', await waitFor(`__tide.state.scene==='reward'`, 2500))
  s = await ev(`({depth:__tide.state.depth, ctx:__tide.state.rewardContext, cards:document.querySelectorAll('.boon-card').length, choices:__tide.state.rewardChoices.map(b=>b.name), title:document.querySelector('.reward-title')?.textContent,kicker:document.querySelector('.reward-kicker')?.innerText})`)
  check('battle reward offers three distinct boons', s.cards === 3 && s.choices.length === 3 && s.ctx.kind === firstKind && s.ctx.type === 'battle' && s.depth === 1, JSON.stringify(s))
  await sleep(250); await shot('06-reward')
  await clickSel('.boon-card')
  check('picking a boon resumes the same chart without spending another step', await waitFor(`__tide.state.scene==='map' && __tide.state.map.current===${firstBattle} && __tide.state.depth===1`, 2500), 'scene=' + await ev('__tide.state.scene'))
  let afterBattle = await ev(`({up:Object.values(__tide.player.upgrades).reduce((a,b)=>a+b,0),cleared:__tide.state.map.nodes[${firstBattle}].cleared,log:__tide.state.map.log[0],touch:document.body.classList.contains('touch-playing'),hud:document.getElementById('hud').className})`)
  check('battle marks its chart node cleared and hides combat HUD', afterBattle.up === beforeBattleUp + 1 && afterBattle.cleared && !afterBattle.hud.includes('hidden') === false && afterBattle.touch === false, JSON.stringify(afterBattle))
  await sleep(320); await shot('07-map-after-battle')
  // ── Keyboard walks back to the cleared start node, costing exactly 1 AP ──
  const backCode = await ev(`(()=>{const m=__tide.state.map,c=m.nodes[m.current],s=m.nodes[m.startId];return c.row>s.row?'KeyW':c.col>s.col?'KeyA':c.row<s.row?'KeyS':'KeyD'})()`)
  await tap(backCode); await sleep(260)
  s = await ev(`({scene:__tide.state.scene,cur:__tide.state.map.current,hasAp:'ap' in __tide.state.map,pending:__tide.state.map.pending,startVisited:__tide.state.map.nodes[18].visited})`)
  check('keyboard walks along an edge and re-entering a cleared node is free of events', s.scene === 'map' && s.cur === 18 && !s.hasAp && !s.pending && s.startVisited, JSON.stringify(s))
  // ── Event node: a real click and a real choice, no combat ──
  let staged = await stageNode('event')
  await chartNode(staged.target)
  check('event node opens a story panel and waits for a choice', await waitFor(`__tide.state.scene==='map' && __tide.state.map.pending?.kind==='event'`, 1800))
  let evt = await ev(`(()=>{const g=__tide,m=g.state.map,e=g.MAP_EVENTS.find(x=>x.id===m.pending.eventId);return {title:e.title,id:e.id,text:document.querySelector('.chart-event-text')?.innerText,choices:document.querySelectorAll('.map-choice').length,choice0:e.options[0],titleDom:document.querySelector('.chart-event h4')?.innerText}})()`)
  check('event story and two meaningful options are shown', evt.choices === 2 && evt.titleDom === evt.title && evt.text.length > 15, JSON.stringify({ title: evt.title, choices: evt.choices }))
  await sleep(250); await shot('08-map-event')
  await ev(`__tide.player.hp=40`)
  let beforeEvt = await ev(`({hp:__tide.player.hp,up:Object.values(__tide.player.upgrades).reduce((a,b)=>a+b,0),maxHp:__tide.player.maxHp,log:__tide.state.map.log.length})`)
  await clickSel('.map-choice')
  await sleep(320)
  let afterEvt = await ev(`(()=>{const g=__tide,m=g.state.map; return {scene:g.state.scene,pending:m.pending,cleared:m.nodes[${staged.target}].cleared,hp:g.player.hp,up:Object.values(g.player.upgrades).reduce((a,b)=>a+b,0),log:m.log[0]}})()`)
  check('choosing an event option applies its reward/cost and stays on the chart', afterEvt.scene === 'map' && !afterEvt.pending && afterEvt.cleared && (afterEvt.hp !== beforeEvt.hp || afterEvt.up !== beforeEvt.up) && afterEvt.log.includes(evt.title), JSON.stringify({before:beforeEvt,after:afterEvt}))
  // ── Treasure: reward without battle ──
  staged = await stageNode('treasure'); let up0 = await upCount()
  await chartNode(staged.target)
  check('treasure node opens boons directly without entering combat', await waitFor(`__tide.state.scene==='reward' && __tide.state.rewardContext?.type==='treasure'`, 2000))
  let kicker = await ev(`document.querySelector('.reward-kicker').innerText`)
  check('treasure reward has its own flavour', kicker.includes('沉匣'), kicker)
  await clickSel('.boon-card')
  await waitFor(`__tide.state.scene==='map' && __tide.state.map.pending===null`, 2000)
  s = await ev(`({cleared:__tide.state.map.nodes[${staged.target}].cleared,up:Object.values(__tide.player.upgrades).reduce((a,b)=>a+b,0),scene:__tide.state.scene})`)
  check('treasure grants one chosen boon and clears its node', s.scene === 'map' && s.cleared && s.up === up0 + 1, JSON.stringify(s))
  // ── Rest: both warm spring and listening to its heart ──
  staged = await stageNode('rest'); await ev(`__tide.player.hp=Math.min(40,__tide.player.maxHp-5)`)
  let restHp0 = await ev(`__tide.player.hp`)
  await chartNode(staged.target)
  check('rest node offers two peaceful options', await waitFor(`__tide.state.scene==='map' && __tide.state.map.pending?.kind==='rest' && document.querySelectorAll('.map-choice').length===2`, 1800))
  await clickSel('.map-choice'); await sleep(350)
  s = await ev(`({scene:__tide.state.scene,pending:__tide.state.map.pending,hp:__tide.player.hp,cleared:__tide.state.map.nodes[${staged.target}].cleared,log:__tide.state.map.log[0]})`)
  check('warm coral spring heals 40% and clears the rest node', s.scene === 'map' && !s.pending && s.cleared && s.hp > restHp0 + 20 && s.log.includes('回复'), JSON.stringify({hp0:restHp0,...s}))
  // 第一处泉眼已用过，这里取当前仍空闲的第一处即可；潮图随机布局不保证还剩两处未访问泉眼。
  staged = await stageNode('rest'); up0 = await upCount()
  await chartNode(staged.target)
  await waitFor(`__tide.state.scene==='map' && __tide.state.map.pending?.kind==='rest'`, 1800)
  await clickSel('[data-map-choice="1"]')
  check('listening to the spring heart opens a non-combat boon reward', await waitFor(`__tide.state.scene==='reward' && __tide.state.rewardContext?.type==='restBoon'`, 1800))
  await clickSel('.boon-card'); await waitFor(`__tide.state.scene==='map'`, 1800)
  s = await ev(`({pending:__tide.state.map.pending,cleared:__tide.state.map.nodes[${staged.target}].cleared,up:Object.values(__tide.player.upgrades).reduce((a,b)=>a+b,0)})`)
  check('spring-heart boon returns to chart and clears the node', !s.pending && s.cleared && s.up === up0 + 1, JSON.stringify(s))
  // ── Exit: linger or dive to a fresh floor ──
  staged = await stageNode('exit')
  await chartNode(staged.target)
  check('exit tile opens a dive menu', await waitFor(`__tide.state.scene==='map' && __tide.state.map.pending?.kind==='exit' && document.querySelectorAll('.map-choice').length===2`, 1800))
  await clickSel('[data-map-choice="1"]'); await sleep(320)
  s = await ev(`({depth:__tide.state.depth,pending:__tide.state.map.pending,cleared:__tide.state.map.nodes[${staged.target}].cleared,log:__tide.state.map.log[0]})`)
  check('lingering at the vortex returns to the same floor', s.depth === 1 && !s.pending && s.cleared && s.log.includes('多停'), JSON.stringify(s))
  await chartNode(staged.from)
  check('stepping off the vortex to its cleared neighbour stays on the chart without a step limit', await waitFor(`__tide.state.scene==='map' && __tide.state.map.current===${staged.from}`, 1500))
  await chartNode(staged.target)
  await waitFor(`__tide.state.map?.pending?.kind==='exit'`, 1800)
  await clickSel('[data-map-choice="0"]'); await sleep(450)
  s = await ev(`(()=>{const m=__tide.state.map;return {scene:__tide.state.scene,depth:__tide.state.depth,mapDepth:m.depth,cur:m.current,hasAp:'ap' in m,nodes:m.nodes.length,visited:m.nodes.filter(n=>n.visited).length,cleared:m.nodes.filter(n=>n.cleared).length,log:m.log[0],oldEdge:JSON.stringify(m.edges).length}})()`)
  check('diving opens a brand-new second-floor 6×4 chart', s.scene === 'map' && s.depth === 2 && s.mapDepth === 2 && s.cur === 18 && !s.hasAp && s.nodes === 24 && s.visited === 1 && s.cleared === 1 && s.log.includes('第二层') && s.log.includes('珊瑚井'), JSON.stringify(s))
  await sleep(320); await shot('09-depth2-chart')
  // ── Elite: visibly stronger encounter, extra healing, and a boon ──
  staged = await stageNode('elite'); up0 = await upCount()
  await chartNode(staged.target)
  check('elite node starts a distinct elite encounter', await waitFor(`__tide.state.scene==='playing' && __tide.state.battleKind==='elite'`, 2000))
  s = await ev(`({kind:__tide.state.battleKind,elites:__tide.enemies.filter(e=>e.elite).length,hp:__tide.player.hp,maxHp:__tide.player.maxHp,names:__tide.enemies.map(e=>e.type)})`)
  check('elite encounter contains an enhanced guard', s.elites >= 1 && s.kind === 'elite', JSON.stringify(s))
  await ev(`__tide.player.hp=Math.round(__tide.player.maxHp*.5); for(const e of [...__tide.enemies]) if(!e.dead) __tide.killEnemy(e); true`)
  check('elite defeat opens its reward', await waitFor(`__tide.state.scene==='reward' && __tide.state.rewardContext?.kind==='elite'`, 2800))
  let hpBeforePick = await ev(`__tide.player.hp`); let maxHpAtElite = await ev(`__tide.player.maxHp`)
  kicker = await ev(`document.querySelector('.reward-kicker').innerText`)
  check('elite reward shows its own kicker', kicker.includes('精锐沉影'), kicker)
  await clickSel('.boon-card'); await waitFor(`__tide.state.scene==='map'`, 2200)
  s = await ev(`({hp:__tide.player.hp,maxHp:__tide.player.maxHp,cleared:__tide.state.map.nodes[${staged.target}].cleared,up:Object.values(__tide.player.upgrades).reduce((a,b)=>a+b,0),log:__tide.state.map.log[0]})`)
  const expectedHeal = Math.round(maxHpAtElite * 0.12)
  check('elite victory heals 12% of max HP, adds a boon and clears the node', s.cleared && s.up === up0 + 1 && (s.hp >= Math.min(s.maxHp, hpBeforePick + expectedHeal - 1)) && s.log.includes('精锐'), JSON.stringify({hpBeforePick,maxHpAtElite,expectedHeal,...s}))
  // ── No hunt / no AP dead-end: many revisits stay on the chart and keep autosaving ──
  await ev(`(()=>{const m=__tide.state.map;m.current=${staged.from};m.pending=null;__tide.renderMap();__tide.saveRun('map');return true})()`)
  for(let i=0;i<16;i++) await chartNode(i%2===0?staged.target:staged.from)
  s = await ev(`({scene:__tide.state.scene,cur:__tide.state.map.current,hasAp:'ap' in __tide.state.map,saved:__tide.loadSave()?.scene,noHunt:!('checkExhaustion' in __tide)&&!__tide.MAP_EVENTS.some(e=>e.options.some(o=>'ap' in o))})`)
  check('16 extra revisits never trigger a hunt and no AP mechanics remain', s.scene === 'map' && s.cur === staged.from && !s.hasAp && s.saved === 'map' && s.noHunt, JSON.stringify(s))
  s = await ev(`({combatKinds:[...new Set(__tide.state.map.nodes.map(n=>n.type))],blueprint:Object.keys(__tide.state.map)})`)
  check('chart state keeps only exploration data, no action-point counters', !s.blueprint.includes('ap') && !s.blueprint.includes('maxAp'), JSON.stringify(s))
  // ── The eighth floor: its end tile is the boss itself ──
  await ev(`(()=>{const g=__tide;g.state.depth=8;g.state.battleKind='battle';g.state.map=g.createChart(8);g.renderMap();return true})()`)
  s = await ev(`({depth:__tide.state.depth,bossNodes:[...document.querySelectorAll('.map-node')].filter(x=>x.innerText.includes('螯')).length,title:document.querySelector('.chart-title').innerText})`)
  check('depth 8 chart replaces the exit with the Abyssal Crab tile', s.depth === 8 && s.bossNodes === 1 && s.title.includes('渊底王座'), JSON.stringify(s))
  await sleep(320); await shot('11-boss-chart')
  staged = await stageNode('boss'); await chartNode(staged.target)
  check('clicking the boss tile enters the action boss fight', await waitFor(`__tide.state.scene==='playing' && __tide.state.battleKind==='boss' && !!__tide.boss`, 2200))
  s = await ev(`({depth:__tide.state.depth, boss:!!__tide.boss, bossHp:__tide.boss?.hp, bossName:__tide.boss?.name, bossHud:document.getElementById('bossHud').className, enemies:__tide.enemies.length})`)
  report.boss = s
  check('depth 8 spawns colossal crab with its HUD', s.depth === 8 && s.boss && s.bossHp > 500 && !s.bossHud.includes('hidden'), JSON.stringify(s))
  await sleep(600); await shot('12-boss')
  await ev(`__tide.player.hp=__tide.player.maxHp`)
  await tap('KeyX'); await sleep(80)
  let t = await ev(`(()=>{const g=__tide; return {x:g.boss.x-g.cam.x,y:g.boss.y-g.cam.y}})()`); await mouse('mouseMoved', t.x, t.y); await mouse('mousePressed', t.x, t.y, { button: 'left', buttons: 1, clickCount: 1 }); await sleep(620); await shot('13-boss-fight'); await mouse('mouseReleased', t.x, t.y, { button: 'left', buttons: 0, clickCount: 1 }); await sleep(200)
  await ev(`(()=>{const g=__tide; if(g.boss && !g.boss.dead) g.killEnemy(g.boss); return true})()`)
  check('defeating the chart boss enters victory without a regular reward', await waitFor(`__tide.state.scene==='victory'`, 5500))
  await sleep(900)
  s = await ev(`({scene:__tide.state.scene,title:document.querySelector('.end-title')?.textContent,best:__tide.state.best,stats:[...document.querySelectorAll('.stat-box')].map(x=>x.innerText.replace(/\\n/g,': ')),buttons:[...document.querySelectorAll('.end-actions button')].map(b=>b.id)})`)
  report.victory = s
  check('victory is complete and the best run is saved locally', s.title === '潮心归位' && s.best?.victory === true && s.best.depth === 8 && s.best.kills > 0 && s.stats.length === 4, JSON.stringify(s))
  await shot('14-victory')
  // ── Restart, game-over, menu memory ──
  await clickSel('#btnAgain')
  check('again starts a fresh run at a fresh first-floor chart', await waitFor(`__tide.state.scene==='map' && __tide.state.depth===1 && __tide.state.kills===0 && __tide.player.weapon===0 && !('ap' in __tide.state.map) && __tide.state.map.current===18`, 1800))
  await ev(`__tide.finishRun(false)`); await sleep(260)
  s = await ev(`({scene:__tide.state.scene,title:document.querySelector('.end-title')?.textContent,kicker:document.querySelector('.end-kicker')?.textContent})`)
  check('game-over screen still renders', s.scene === 'gameover' && s.title === '潮声渐远', JSON.stringify(s))
  await shot('15-gameover')
  await clickSel('#btnBack')
  check('back button returns to menu', await waitFor(`__tide.state.scene==='menu' && !!document.getElementById('btnStart')`, 1500))
  s = await ev(`({bestText:document.querySelector('.best-line')?.innerText, overflow:[document.documentElement.scrollWidth,document.documentElement.clientWidth]})`)
  check('menu remembers the successful best run', /第八层/.test(s.bestText) && /击败/.test(s.bestText), JSON.stringify(s))
  await sleep(250); await shot('16-menu-best')
  check('no runtime exceptions/log errors', report.logs.length === 0, report.logs.join(' | '))
} catch (e) { report.errors.push(String(e.stack || e)); console.error(e) }
try { ws.close() } catch {}
writeFileSync(path.join(here, 'shots', 'playtest-report.json'), JSON.stringify(report, null, 2))
console.log('SUMMARY', report.checks.filter(c => c.ok).length + '/' + report.checks.length, 'errors=', report.errors.length)
process.exit(report.errors.length ? 1 : 0)

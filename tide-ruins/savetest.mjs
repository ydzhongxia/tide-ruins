// Real Edge browser regression for autosave, reload/continue, undoable new-run confirm and save clearing.
import { writeFileSync } from 'node:fs'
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
async function waitFor(expr, timeout = 5000) { const end = Date.now() + timeout; while (Date.now() < end) { try { if (await ev(expr)) return true } catch {} await sleep(80) } return false }
async function reloadToMenu() { await send('Page.reload', { ignoreCache: true }); await sleep(350); return waitFor(`!!window.__tide && __tide.state.scene==='menu' && !!document.querySelector('.menu-screen')`, 8000) }
async function mouse(type, x, y, extra = {}) { await send('Input.dispatchMouseEvent', { type, x, y, pointerType: 'mouse', ...extra }) }
async function clickAt(x, y) { await mouse('mouseMoved', x, y); await sleep(35); await mouse('mousePressed', x, y, { button: 'left', buttons: 1, clickCount: 1 }); await sleep(55); await mouse('mouseReleased', x, y, { button: 'left', buttons: 0, clickCount: 1 }); await sleep(220) }
async function rect(selector) { return await ev(`(()=>{const el=document.querySelector(${JSON.stringify(selector)}); if(!el)return null; const r=el.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,h:r.height,left:r.left,top:r.top,right:r.right,bottom:r.bottom}})()`) }
async function clickSel(selector) { let r = await rect(selector); if (!r) throw new Error('missing ' + selector); if (r.y < 4 || r.y > 956) { await ev(`document.querySelector(${JSON.stringify(selector)}).scrollIntoView({block:'center'})`); await sleep(220); r = await rect(selector) } await clickAt(r.x, r.y) }
async function chartNode(nodeId) { const sel = `[data-map-node="${nodeId}"]`; const r = await rect(sel); if (!r) throw new Error('missing map node ' + nodeId); await clickAt(r.x, r.y) }
try {
  await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 960, deviceScaleFactor: 1, mobile: false })
  await reloadToMenu()
  await ev(`localStorage.clear(); true`)
  check('clean profile reloads to a fresh menu', await reloadToMenu())
  check('fresh menu has no continue button and no save', await ev(`!document.getElementById('btnContinue') && !__tide.loadSave() && !!document.getElementById('btnStart')`))

  // ── 1. New run writes a map checkpoint immediately ──
  await clickSel('#btnStart')
  check('new run opens the tide chart', await waitFor(`__tide.state.scene==='map' && __tide.state.map?.depth===1`, 2500))
  let s = await ev(`(()=>{const g=__tide,m=g.state.map,sv=g.loadSave();return {scene:sv?.scene,version:sv?.version,depth:sv?.depth,cur:sv?.map?.current,trail:sv?.map?.trail,hp:sv?.player?.hp,up:Object.keys(sv?.player?.upgrades||{}).length,savedAt:sv?.savedAt,hasAp:'ap' in m,hasMaxAp:'maxAp' in m,local:!!localStorage.getItem(g.SAVE_KEY),enemies:g.enemies.length}})()`)
  check('starting a run immediately autosaves map, HP and current tile', s.scene === 'map' && s.version === 1 && s.depth === 1 && s.cur === s.trail[0] && s.hp === 100 && s.up === 0 && s.local && s.savedAt > 0, JSON.stringify(s))
  check('map has no AP counters or hunt encounter state', !s.hasAp && !s.hasMaxAp && !('checkExhaustion' in await ev(`__tide`)) && !(await ev(`__tide.MAP_EVENTS.some(e=>e.options.some(o=>'ap' in o))`)))

  // ── 2. Combat checkpoint: survives a real reload and restores from room start ──
  const firstBattle = await ev(`(()=>{const m=__tide.state.map;const ns=m.nodes.filter(n=>m.edges.some(([a,b])=>(a===m.current&&b===n.id)||(b===m.current&&a===n.id)));return (ns.find(n=>n.type==='battle')||ns.find(n=>n.type==='elite')).id})()`)
  const firstKind = await ev(`__tide.state.map.nodes[${firstBattle}].type`)
  await ev(`__tide.player.hp=73; __tide.player.weapon=1; true`)
  await chartNode(firstBattle)
  check('battle opens and autosaves a combat checkpoint', await waitFor(`__tide.state.scene==='playing' && __tide.loadSave()?.scene==='combat'`, 2500))
  let preCombat = await ev(`(()=>{const g=__tide,sv=g.loadSave();return {depth:g.state.depth,kind:g.state.battleKind,cur:g.state.map.current,hp:g.player.hp,weapon:g.player.weapon,seed:g.state.seed,enemies:g.enemies.map(e=>e.type).sort(),saveKind:sv.battleKind,saveHp:sv.player.hp,saveWeapon:sv.player.weapon,saveCur:sv.map.current,saveDepth:sv.depth}})()`)
  check('combat checkpoint records room start, player, seed and chart', preCombat.depth === 1 && preCombat.kind === firstKind && preCombat.cur === firstBattle && preCombat.hp === 73 && preCombat.weapon === 1 && preCombat.saveKind === firstKind && preCombat.saveHp === 73 && preCombat.saveWeapon === 1 && preCombat.saveCur === firstBattle && preCombat.seed > 0, JSON.stringify(preCombat))
  check('reload returns to menu with a continue button', await reloadToMenu())
  s = await ev(`({continueBtn:document.getElementById('btnContinue')?.innerText,newBtn:document.getElementById('btnNewRun')?.innerText,saveLine:document.querySelector('.save-line')?.innerText,hasStart:!!document.getElementById('btnStart')})`)
  check('menu advertises the saved combat at its room start', /继续上次/.test(s.continueBtn || '') && /重新开始/.test(s.newBtn || '') && /第一层/.test(s.saveLine || '') && /作战起点/.test(s.saveLine || '') && !s.hasStart, JSON.stringify(s))
  await sleep(300); await shot('18-menu-with-save')
  await clickSel('#btnContinue')
  check('continue enters action combat', await waitFor(`__tide.state.scene==='playing' && __tide.state.depth===1`, 2500))
  s = await ev(`(()=>{const g=__tide;return {kind:g.state.battleKind,cur:g.state.map.current,hp:g.player.hp,weapon:g.player.weapon,seed:g.state.seed,enemies:g.enemies.map(e=>e.type).sort(),hud:getComputedStyle(document.getElementById('hud')).display,overlay:document.getElementById('overlay').innerHTML}})()`)
  check('combat restore keeps seed, weapon, HP, chart tile and enemy roster', s.kind === firstKind && s.cur === firstBattle && Math.abs(s.hp - 73) < 0.01 && s.weapon === 1 && s.seed === preCombat.seed && JSON.stringify(s.enemies) === JSON.stringify(preCombat.enemies) && s.hud !== 'none' && s.overlay === '', JSON.stringify(s))

  // ── 3. Reward checkpoint: exact three choices survive reload ──
  await ev(`(()=>{const g=__tide;g.player.hp=g.player.maxHp;for(const e of [...g.enemies])if(!e.dead)g.killEnemy(e);return true})()`)
  check('combat victory opens the boon choice', await waitFor(`__tide.state.scene==='reward' && __tide.loadSave()?.scene==='reward'`, 3000))
  let preReward = await ev(`(()=>{const g=__tide,sv=g.loadSave();return {choices:g.state.rewardChoices.map(b=>b.id),hp:g.player.hp,kind:g.state.rewardContext.kind,node:g.state.rewardContext.nodeId,savedChoices:sv.rewardChoices,savedHp:sv.player.hp,up:Object.values(g.player.upgrades).reduce((a,b)=>a+b,0)}})()`)
  check('reward screen autosaves its exact three boons, HP and context', preReward.choices.length === 3 && JSON.stringify(preReward.choices) === JSON.stringify(preReward.savedChoices) && preReward.hp === preReward.savedHp && preReward.kind === firstKind && preReward.node === firstBattle, JSON.stringify(preReward))
  check('reload from reward returns to menu with reward checkpoint', await reloadToMenu())
  s = await ev(`({saveLine:document.querySelector('.save-line')?.innerText})`)
  check('menu labels the reward checkpoint', /第一层/.test(s.saveLine || '') && /潮印待择/.test(s.saveLine || ''), JSON.stringify(s))
  await clickSel('#btnContinue')
  check('continue reopens the reward screen, not combat', await waitFor(`__tide.state.scene==='reward'`, 2500))
  s = await ev(`({choices:__tide.state.rewardChoices.map(b=>b.id),names:__tide.state.rewardChoices.map(b=>b.name),cards:document.querySelectorAll('.boon-card').length,hp:__tide.player.hp,kind:__tide.state.rewardContext.kind,overlay:document.getElementById('overlay').innerHTML.includes('择一潮印')})`)
  check('reward restore keeps the same choices, amount of HP and context', JSON.stringify(s.choices) === JSON.stringify(preReward.choices) && s.cards === 3 && Math.abs(s.hp - preReward.hp) < 0.01 && s.kind === firstKind && s.overlay, JSON.stringify(s))
  await sleep(350); await shot('19-reward-restored')
  await clickSel('.boon-card')
  check('restored reward choice returns to chart and saves the boon', await waitFor(`__tide.state.scene==='map' && __tide.loadSave()?.scene==='map'`, 2500))
  s = await ev(`(()=>{const g=__tide,sv=g.loadSave();return {up:Object.values(g.player.upgrades).reduce((a,b)=>a+b,0),cleared:g.state.map.nodes[${firstBattle}].cleared,savedUp:Object.values(sv.player.upgrades).reduce((a,b)=>a+b,0),savedCleared:sv.map.nodes[${firstBattle}].cleared,hp:g.player.hp,savedHp:sv.player.hp}})()`)
  check('map save contains the new boon, cleared tile and current HP', s.up === preReward.up + 1 && s.savedUp === s.up && s.cleared && s.savedCleared && Math.abs(s.hp - s.savedHp) < 0.02, JSON.stringify(s))

  // ── 4. Pending story event and exploration result survive reload ──
  const staged = await ev(`(()=>{const g=__tide,m=g.state.map,n=m.nodes.find(n=>n.type==='event'&&!n.visited&&!n.cleared);const nbs=m.edges.flatMap(([a,b])=>a===n.id?[b]:b===n.id?[a]:[]);m.current=nbs[0];m.pending=null;m.nodes[m.current].visited=true;m.nodes[m.current].cleared=true;g.player.hp=41;g.renderMap();g.saveRun('map');return {target:n.id,from:m.current}})()`)
  await chartNode(staged.target)
  check('stepping on a story node autosaves the pending choice', await waitFor(`__tide.state.scene==='map' && __tide.state.map.pending?.kind==='event' && __tide.loadSave()?.map?.pending?.kind==='event'`, 2200))
  let preEvent = await ev(`(()=>{const g=__tide,m=g.state.map,sv=g.loadSave();return {pending:{...m.pending},hp:g.player.hp,up:Object.values(g.player.upgrades).reduce((a,b)=>a+b,0),cur:m.current,savedPending:{...sv.map.pending},savedHp:sv.player.hp,eventTitle:g.MAP_EVENTS.find(e=>e.id===m.pending.eventId).title}})()`)
  check('pending event and character state are written to storage', preEvent.cur === staged.target && preEvent.pending.decision === undefined && preEvent.savedPending.eventId === preEvent.pending.eventId && preEvent.savedPending.nodeId === staged.target && preEvent.savedHp === 41, JSON.stringify(preEvent))
  check('reload from a story panel returns to the menu', await reloadToMenu())
  s = await ev(`({saveLine:document.querySelector('.save-line')?.innerText})`)
  check('menu labels the pending-event checkpoint', /奇遇停泊/.test(s.saveLine || '') && /第一层/.test(s.saveLine || ''), JSON.stringify(s))
  await clickSel('#btnContinue')
  check('continue reopens the same story event with its two responses', await waitFor(`__tide.state.scene==='map' && __tide.state.map.pending?.kind==='event' && document.querySelectorAll('.map-choice').length===2`, 2500))
  s = await ev(`(()=>{const g=__tide,m=g.state.map;return {pending:{...m.pending},hp:g.player.hp,up:Object.values(g.player.upgrades).reduce((a,b)=>a+b,0),cur:m.current,title:document.querySelector('.chart-event h4')?.innerText,savedCur:g.loadSave().map.current}})()`)
  check('event restore keeps exact event, tile, HP and boons', s.pending.eventId === preEvent.pending.eventId && s.cur === staged.target && s.savedCur === staged.target && Math.abs(s.hp - 41) < 0.01 && s.up === preEvent.up && s.title === preEvent.eventTitle, JSON.stringify(s))
  await sleep(350); await shot('20-event-restored')
  await clickSel('.map-choice'); await sleep(300)
  s = await ev(`(()=>{const g=__tide,m=g.state.map,sv=g.loadSave();return {pending:m.pending,cleared:m.nodes[${staged.target}].cleared,hp:g.player.hp,up:Object.values(g.player.upgrades).reduce((a,b)=>a+b,0),savedPending:sv.map.pending,savedCleared:sv.map.nodes[${staged.target}].cleared,savedUp:Object.values(sv.player.upgrades).reduce((a,b)=>a+b,0),savedHp:sv.player.hp}})()`)
  check('resolving an event immediately updates the save', !s.pending && s.cleared && s.savedPending === null && s.savedCleared && s.savedUp === s.up && Math.abs(s.savedHp - s.hp) < 0.02 && (s.up === preEvent.up + 1 || s.hp !== 41), JSON.stringify(s))

  // ── 5. New-run confirmation: first click warns, Escape cancels, second click overwrites ──
  check('returning to menu keeps the autosave', await reloadToMenu() && await ev(`!!document.getElementById('btnContinue') && !!__tide.loadSave()`))
  const beforeNew = await ev(`localStorage.getItem(__tide.SAVE_KEY)`)
  await clickSel('#btnNewRun'); await sleep(180)
  s = await ev(`({confirm:__tide.state.confirmNew,label:document.getElementById('btnNewRun')?.innerText,same:localStorage.getItem(__tide.SAVE_KEY)===${JSON.stringify(beforeNew)},scene:__tide.state.scene})`)
  check('first new-run click only warns and preserves the save', s.confirm === true && /再点一次/.test(s.label || '') && /覆盖旧存档/.test(s.label || '') && s.same && s.scene === 'menu', JSON.stringify(s))
  await sleep(160); await shot('21-new-run-confirm')
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code: 'Escape', key: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 }); await send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'Escape', key: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 }); await sleep(180)
  s = await ev(`({confirm:__tide.state.confirmNew,label:document.getElementById('btnNewRun')?.innerText,same:localStorage.getItem(__tide.SAVE_KEY)===${JSON.stringify(beforeNew)}})`)
  check('Escape cancels new-run confirmation without touching the save', s.confirm === false && /^重新开始$/.test(s.label || '') && s.same, JSON.stringify(s))
  await clickSel('#btnNewRun'); await sleep(140); await clickSel('#btnNewRun')
  check('second confirming click starts a brand-new run', await waitFor(`__tide.state.scene==='map' && __tide.state.depth===1 && __tide.loadSave()?.savedAt>=${beforeNew ? Date.now() - 1000 : 0}`, 2500))
  s = await ev(`(()=>{const g=__tide,sv=g.loadSave();return {hp:g.player.hp,weapon:g.player.weapon,up:Object.values(g.player.upgrades).reduce((a,b)=>a+b,0),cur:g.state.map.current,visited:g.state.map.nodes.filter(n=>n.visited).length,cleared:g.state.map.nodes.filter(n=>n.cleared).length,confirm:g.state.confirmNew,savedScene:sv.scene,savedHp:sv.player.hp,savedUp:Object.values(sv.player.upgrades).reduce((a,b)=>a+b,0)}})()`)
  check('overwriting resets character, map and stored checkpoint', s.hp === 100 && s.weapon === 0 && s.up === 0 && s.cur === 18 && s.visited === 1 && s.cleared === 1 && s.confirm === false && s.savedScene === 'map' && s.savedHp === 100 && s.savedUp === 0, JSON.stringify(s))

  // ── 6. Pause → restart requires confirmation too ──
  const battle2 = await ev(`(()=>{const m=__tide.state.map;const ns=m.nodes.filter(n=>m.edges.some(([a,b])=>(a===m.current&&b===n.id)||(b===m.current&&a===n.id)));return (ns.find(n=>n.type==='battle')||ns.find(n=>n.type==='elite')).id})()`)
  await chartNode(battle2)
  check('second run enters a fresh battle', await waitFor(`__tide.state.scene==='playing' && __tide.state.depth===1`, 2500))
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code: 'Escape', key: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 }); await send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'Escape', key: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 }); await sleep(200)
  check('paused battle shows autosave note', await ev(`__tide.state.paused && !!document.querySelector('.pause-save-note') && document.getElementById('btnRestartPause')?.innerText==='重新开始'`))
  await clickSel('#btnRestartPause'); await sleep(180)
  s = await ev(`({scene:__tide.state.scene,confirm:__tide.state.confirmNew,label:document.getElementById('btnRestartPause')?.innerText,savedScene:__tide.loadSave()?.scene,savedCur:__tide.loadSave()?.map?.current})`)
  check('first restart click in pause only asks for confirmation', s.scene === 'playing' && s.confirm === true && /再点一次/.test(s.label || '') && s.savedScene === 'combat' && s.savedCur === battle2, JSON.stringify(s))
  await sleep(160); await shot('22-pause-confirm')
  await clickSel('#btnRestartPause')
  check('second restart click begins a clean map run', await waitFor(`__tide.state.scene==='map' && __tide.state.map?.nodes?.length===24 && !__tide.state.paused`, 2500))
  s = await ev(`({hp:__tide.player.hp,up:Object.values(__tide.player.upgrades).reduce((a,b)=>a+b,0),confirm:__tide.state.confirmNew,saved:__tide.loadSave()?.scene,overlay:document.getElementById('overlay').innerHTML.length>0})`)
  check('pause restart resets player and refreshed checkpoint', s.hp === 100 && s.up === 0 && s.confirm === false && s.saved === 'map' && s.overlay, JSON.stringify(s))

  // ── 7. Saved run disappears after victory / defeat; menu goes back to fresh start ──
  await ev(`__tide.finishRun(true)`); await sleep(220)
  check('finishing a run clears its active save', await ev(`__tide.state.scene==='victory' && !__tide.loadSave() && !localStorage.getItem(__tide.SAVE_KEY)`))
  await clickSel('#btnBack')
  check('menu after victory only offers a new run', await waitFor(`__tide.state.scene==='menu' && !!document.getElementById('btnStart') && !document.getElementById('btnContinue')`, 1800))
  await shot('23-menu-save-cleared')
  await clickSel('#btnStart'); await waitFor(`__tide.state.scene==='map'`, 1800)
  await ev(`__tide.finishRun(false)`); await sleep(220)
  check('defeat also clears the autosave', await ev(`__tide.state.scene==='gameover' && !__tide.loadSave()`))
  check('no runtime exceptions/log errors', report.logs.length === 0, report.logs.join(' | '))
} catch (e) { report.errors.push(String(e.stack || e)); console.error(e) }
try { ws.close() } catch {}
writeFileSync(path.join(here, 'shots', 'savetest-report.json'), JSON.stringify(report, null, 2))
console.log('SUMMARY', report.checks.filter(c => c.ok).length + '/' + report.checks.length, 'errors=', report.errors.length)
process.exit(report.errors.length ? 1 : 0)

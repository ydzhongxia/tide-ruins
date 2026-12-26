// 轻雾潮图专项验收（真实 Edge / CDP）：迷雾、误导回声、声呐、胜场回充、遗珍大潮印与自动存档。
import { writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
const require = createRequire('C:/Users/21573/.dsh/profiles/desktop/')
const WebSocket = require('ws')
const here = path.dirname(fileURLToPath(import.meta.url))
const port = 9333
const sleep = ms => new Promise(r => setTimeout(r, ms))
const report = { at: new Date().toISOString(), checks: [], logs: [], errors: [] }
const check = (name, ok, detail = '') => { report.checks.push({ name, ok: !!ok, detail }); if (!ok) report.errors.push(name + ' ' + detail); console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' :: ' + detail : '')) }
const approx = (a, b) => Math.abs(a - b) < 1e-9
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
const KEYS = { KeyF: ['f', 70], Escape: ['Escape', 27], Enter: ['Enter', 13] }
async function keyDown(code) { const [key, vk] = KEYS[code]; await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code, key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk }) }
async function keyUp(code) { const [key, vk] = KEYS[code]; await send('Input.dispatchKeyEvent', { type: 'keyUp', code, key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk }) }
async function tapKey(code, hold = 55) { await keyDown(code); await sleep(hold); await keyUp(code); await sleep(120) }
async function mouse(type, x, y, extra = {}) { await send('Input.dispatchMouseEvent', { type, x, y, pointerType: 'mouse', ...extra }) }
async function clickAt(x, y) { await mouse('mouseMoved', x, y); await sleep(35); await mouse('mousePressed', x, y, { button: 'left', buttons: 1, clickCount: 1 }); await sleep(55); await mouse('mouseReleased', x, y, { button: 'left', buttons: 0, clickCount: 1 }); await sleep(220) }
async function rect(selector) { return await ev(`(()=>{const el=document.querySelector(${JSON.stringify(selector)}); if(!el)return null; const r=el.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,h:r.height,left:r.left,top:r.top,right:r.right,bottom:r.bottom}})()`) }
async function clickSel(selector) { let r = await rect(selector); if (!r) throw new Error('missing ' + selector); if (r.y < 4 || r.y > 956) { await ev(`document.querySelector(${JSON.stringify(selector)}).scrollIntoView({block:'center'})`); await sleep(220); r = await rect(selector) } await clickAt(r.x, r.y) }
async function clickNode(id) { const sel = `[data-map-node="${id}"]`; let r = await rect(sel); if (!r) throw new Error('missing node ' + id); if (r.y < 4 || r.y > 956) { await ev(`document.querySelector(${JSON.stringify(sel)}).scrollIntoView({block:'center'})`); await sleep(220); r = await rect(sel) } await clickAt(r.x, r.y) }
const saveObj = async () => JSON.parse(await ev('localStorage.getItem(__tide.SAVE_KEY)'))
const reload = async () => { await send('Page.reload', { ignoreCache: true }); await sleep(280); return await waitFor('!!window.__tide && __tide.state.scene==="menu"', 8000) }
try {
  await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 960, deviceScaleFactor: 1, mobile: false })
  await ev('localStorage.clear()'); await reload()
  check('clean browser boots to menu', await waitFor('!!window.__tide && __tide.state.scene==="menu"', 4000))
  await clickSel('#btnStart')
  check('展开潮图 enters light-fog chart and autosaves', await waitFor(`__tide.state.scene==='map' && __tide.state.map?.nodes.length===24 && __tide.loadSave()?.scene==='map'`, 3000))
  const init = await ev(`(()=>{const T=__tide,m=T.state.map;const start=m.nodes[m.startId]; const n=m.edges.reduce((a,[x,y])=>{a[x]=(a[x]||0)+1;a[y]=(a[y]||0)+1;return a},{}); const expectedKnown=m.nodes.filter(q=>q.id===m.startId||q.id===m.endId||Math.max(Math.abs(q.row-start.row),Math.abs(q.col-start.col))<=2).map(q=>q.id); return {sonar:m.sonar,relicSide:m.relicId,relicCount:m.nodes.filter(q=>q.type==='relic').length,known:m.nodes.filter(q=>q.known).map(q=>q.id),expectedKnown,unknown:m.nodes.filter(q=>!q.known).length,echoes:m.nodes.filter(q=>q.known===false&&Number.isInteger(q.echo)).length,knownHasEcho:m.nodes.filter(q=>q.known&&q.echo!==null).length,boundaryMissing:m.nodes.filter(q=>!q.known&&m.edges.some(([a,b])=>(a===q.id&&m.nodes[b].known)||(b===q.id&&m.nodes[a].known))&&!Number.isInteger(q.echo)).length,interiorEcho:m.nodes.filter(q=>!q.known&&!m.edges.some(([a,b])=>(a===q.id&&m.nodes[b].known)||(b===q.id&&m.nodes[a].known))&&q.echo!==null).length,domFog:document.querySelectorAll('.map-node.fogged').length,domEcho:document.querySelectorAll('.map-node.echoing').length,fogLabels:document.querySelectorAll('.map-node.fogged .node-label').length,enabled:[...document.querySelectorAll('.map-node:not(:disabled)')].map(b=>+b.dataset.mapNode).sort((a,b)=>a-b),expectedReach:m.edges.filter(([a,b])=>a===m.current||b===m.current).map(([a,b])=>a===m.current?b:a).sort((a,b)=>a-b),sonarText:document.getElementById('btnSonar')?.textContent,sonarPips:document.querySelectorAll('.sonar-pips i.on').length,board:document.querySelector('.map-board')?.innerText.includes('未探明海域'),mainText:document.querySelector('.map-chart')?.innerText||''}})()`)
  report.initial = init
  check('每层开局 2 枚声呐（上限 3），声呐按钮和两格亮起的指示可见', init.sonar === 2 && init.sonarPips === 2 && /2\s*\/\s*3/.test(init.sonarText) && /点击发声/.test(init.sonarText), init.sonarText)
  check('开局只点亮启潮点切比雪夫半径 2 与始终可见的涡流，其余留在雾里', init.known.length === init.expectedKnown.length && init.known.every(x => init.expectedKnown.includes(x)) && init.unknown === 24 - init.expectedKnown.length && init.domFog === init.unknown && init.fogLabels === 0, JSON.stringify({ known: init.known, unknown: init.unknown }))
  check('每层恰有一处潮底遗珍，开局绝不亮明', init.relicCount === 1 && init.relicSide !== null && !init.known.includes(init.relicSide))
  check('只有亮区边界会飘出模糊回声，已探明格不带回声', init.echoes > 0 && init.domEcho === init.echoes && init.knownHasEcho === 0 && init.boundaryMissing === 0 && init.interiorEcho === 0, JSON.stringify({ echoes: init.echoes, missing: init.boundaryMissing, deep: init.interiorEcho }))
  check('普通模式只有当前格的相邻亮区可走，未探明格保持禁用', JSON.stringify(init.enabled) === JSON.stringify(init.expectedReach) && init.enabled.every(x => init.known.includes(x)), JSON.stringify({ enabled: init.enabled, reach: init.expectedReach }))
  await sleep(280); await shot('43-fog-chart')
  // ── 960 张潮图：遗珍、初始雾层与回声的统计/确定性 ──
  const stress = await ev(`(()=>{const T=__tide,g=T.state,orig=g.seed,origMap=g.map;const out={maps:0,bad:[],relics:{},echoes:0,match:0,misleading:0,echoKinds:[0,0,0,0],relicInInitial:0,determinism:true};const combat=['battle','elite','boss'],reward=['treasure','relic','rest','start'];for(let s=1;s<=120;s++){g.seed=Math.imul(s,2654435761)>>>0;for(let d=1;d<=8;d++){const m=T.createChart(d);out.maps++;const r=m.nodes.filter(n=>n.type==='relic');const relic=r[0];if(r.length!==1||!relic||relic.known||m.nodes[m.relicId]?.type!=='relic'||m.sonar!==2||m.current!==m.startId||m.nodes[m.endId].known!==true||m.routeEdges.length!==0||m.pending!==null||m.trail.length!==1||m.nodes.filter(n=>n.visited).length!==1||m.nodes.filter(n=>n.cleared).length!==1)out.bad.push({s,d,kind:'shape',relic:r.length});if(relic){const st=m.nodes[m.startId];if(Math.max(Math.abs(relic.row-st.row),Math.abs(relic.col-st.col))<=2)out.relicInInitial++;}const start=m.nodes[m.startId];for(const n of m.nodes){const bright=n.id===m.startId||n.id===m.endId||Math.max(Math.abs(n.row-start.row),Math.abs(n.col-start.col))<=2;if(n.known!==bright||(n.known&&n.echo!==null))out.bad.push({s,d,kind:'bright',id:n.id});if(!n.known){const near=m.edges.some(([a,b])=>(a===n.id&&m.nodes[b].known)||(b===n.id&&m.nodes[a].known));if(near&&!Number.isInteger(n.echo))out.bad.push({s,d,kind:'echoMissing',id:n.id});if(!near&&n.echo!==null)out.bad.push({s,d,kind:'echoTooDeep',id:n.id});if(Number.isInteger(n.echo)&&n.echo<0||n.echo>3)out.bad.push({s,d,kind:'echoRange',id:n.id});if(Number.isInteger(n.echo)){out.echoes++;out.echoKinds[n.echo]++;const guess=n.echo===0?combat.includes(n.type):n.echo===1?reward.includes(n.type):n.echo===2?['event','rest','start'].includes(n.type):true;if(n.echo===3)continue;if(guess)out.match++;else out.misleading++;}}}}const a=JSON.stringify(T.createChart(3)),b=JSON.stringify(T.createChart(3));if(a!==b)out.determinism=false}g.src=g.src;g.seed=orig;g.map=origMap;return out})()`)
  report.stress = stress
  check('120 个种子 × 8 层 = 960 张图都恰有一处隐藏遗珍且不在开局亮区', stress.maps === 960 && stress.bad.length === 0 && stress.relicInInitial === 0, JSON.stringify({ maps: stress.maps, bad: stress.bad.slice(0, 3), relicInInitial: stress.relicInInitial }))
  check('960 张图的亮区、边界回声、取值范围、拓扑与声呐初值始终合法', stress.bad.length === 0 && stress.determinism, JSON.stringify({ bad: stress.bad.length, deterministic: stress.determinism }))
  check('回声确定且会听岔：不是把真实类型换个符号直接泄露', stress.determinism && stress.echoes > 100 && stress.match > 100 && stress.misleading > 30 && stress.echoKinds.every(n => n > 0), JSON.stringify({ echoes: stress.echoes, match: stress.match, misleading: stress.misleading, kinds: stress.echoKinds }))
  // ── 真实右键？不：先切到声呐模式，再用真实鼠标点远方的雾格 ──
  await clickSel('#btnSonar')
  check('点击右上角声呐进入选格，不改位置、不扣余量', await waitFor(`__tide.state.sonarMode===true`, 1200) && await ev(`__tide.state.map.current===18 && __tide.state.map.sonar===2`))
  let mode = await ev(`(()=>{const T=__tide,m=T.state.map;return {pressed:document.getElementById('btnSonar').getAttribute('aria-pressed'),active:document.getElementById('btnSonar').classList.contains('active'),board:document.querySelector('.map-board').classList.contains('sonar-mode'),targets:document.querySelectorAll('.map-node.sonar-target:not(:disabled)').length,fog:document.querySelectorAll('.map-node.fogged').length,knownEnabled:document.querySelectorAll('.map-node:not(.fogged):not(:disabled)').length,tooltip:m.nodes.filter(n=>!n.known).every(n=>document.querySelector('[data-map-node="'+n.id+'"]').getAttribute('aria-label').includes('声呐')),label:document.getElementById('btnSonar').textContent}})()`)
  report.sonarMode = mode
  check('声呐选格时全部墨雾变为可探目标，原有相邻格暂不可走', mode.pressed === 'true' && mode.active && mode.board && mode.targets === mode.fog && mode.targets === init.unknown && mode.knownEnabled === 0 && mode.tooltip && /取消选格/.test(mode.label), JSON.stringify(mode))
  await sleep(180); await shot('44-sonar-mode')
  await tapKey('Escape')
  check('Esc 只退出选格，不耗声呐、不揭雾', await ev(`__tide.state.sonarMode===false && __tide.state.map.sonar===2 && __tide.state.map.nodes.filter(n=>n.known).length===${init.expectedKnown.length} && __tide.state.map.current===18`))
  await tapKey('KeyF')
  check('F 键也能打开声呐选格', await ev(`__tide.state.sonarMode===true && document.getElementById('btnSonar').getAttribute('aria-pressed')==='true'`))
  const target1 = await ev(`(()=>{const m=__tide.state.map;const n=m.nodes.find(n=>!n.known&&n.echo===null&&n.id!==m.relicId)||m.nodes.find(n=>!n.known&&n.id!==m.relicId);return n.id})()`)
  const before1 = await ev(`(()=>{const m=__tide.state.map;return {known:m.nodes.filter(n=>n.known).length,echoes:m.nodes.filter(n=>!n.known&&Number.isInteger(n.echo)).length}})()`)
  await clickNode(target1)
  let after1 = await ev(`(()=>{const T=__tide,m=T.state.map,n=m.nodes[${target1}],el=document.querySelector('[data-map-node="${target1}"]');const meta=T.MAP_NODE_META[n.type];const around=m.edges.filter(([a,b])=>a===n.id||b===n.id).map(([a,b])=>a===n.id?b:a);return {scene:T.state.scene,mode:T.state.sonarMode,sonar:m.sonar,current:m.current,visited:m.nodes.filter(x=>x.visited).length,known:m.nodes.filter(x=>x.known).length,targetKnown:n.known,targetType:n.type,targetEcho:n.echo,uiFog:el.classList.contains('fogged'),uiEcho:el.classList.contains('echoing'),uiText:el.innerText,uiLabel:el.querySelector('.node-label')?.textContent,log:m.log[0],echoes:m.nodes.filter(x=>!x.known&&Number.isInteger(x.echo)).length,newNeighborEchoes:around.filter(id=>!m.nodes[id].known).map(id=>m.nodes[id].echo),savedSonar:T.loadSave().map.sonar,savedKnown:T.loadSave().map.nodes[${target1}].known,enabled:[...document.querySelectorAll('.map-node:not(:disabled)')].map(b=>+b.dataset.mapNode).sort((a,b)=>a-b)}})()`)
  report.firstSonar = after1
  check('声呐仅用 1 枚远探目标：仍停在原位、不触发战斗、不耗移动', after1.scene === 'map' && after1.mode === false && after1.sonar === 1 && after1.current === 18 && after1.visited === 1, JSON.stringify({ scene: after1.scene, sonar: after1.sonar, current: after1.current }))
  check('目标立即显形：真实字/名、雾壳与回声一起褪去', after1.targetKnown && after1.targetEcho === null && !after1.uiFog && !after1.uiEcho && !!after1.uiLabel && after1.uiText.includes(after1.uiLabel))
  const metaTitle = await ev(`__tide.MAP_NODE_META[__tide.state.map.nodes[${target1}].type].label`)
  check('点亮的节点显示正确真名，日志和提示记录声呐回响', after1.uiLabel === metaTitle && after1.uiText.includes(metaTitle) && after1.uiText.length > 0 && after1.log.includes('潮汐声呐') && after1.log.includes(await ev(`__tide.MAP_NODE_META[__tide.state.map.nodes[${target1}].type].title`)), JSON.stringify({ title: metaTitle, log: after1.log }))
  check('远探只新增目标这一格，邻雾只出现回声而不被顺带揭开', after1.known === before1.known + 1 && after1.echoes >= before1.echoes && after1.newNeighborEchoes.length > 0 && after1.newNeighborEchoes.every(x => Number.isInteger(x)), JSON.stringify({ beforeKnown: before1.known, afterKnown: after1.known, beforeEcho: before1.echoes, afterEcho: after1.echoes, newEcho: after1.newNeighborEchoes }))
  check('远探结果写入自动存档，正常行走与相邻按钮立刻恢复', after1.savedSonar === 1 && after1.savedKnown === true && JSON.stringify(after1.enabled) === JSON.stringify(init.expectedReach) && !after1.enabled.includes(target1), JSON.stringify({ enabled: after1.enabled }))
  await sleep(180); await shot('45-sonar-revealed')
  // ── 第二枚声呐直接找出遗珍 ──
  await clickSel('#btnSonar'); await waitFor(`__tide.state.sonarMode===true`, 1200)
  let relicId = await ev(`__tide.state.map.relicId`)
  const relicBefore = await ev(`(()=>{const n=__tide.state.map.nodes[${relicId}];return {known:n.known,cleared:n.cleared,visited:n.visited}})()`)
  check('送出第一枚声呐后，隐藏遗珍仍是雾格', !relicBefore.known && !relicBefore.visited && !relicBefore.cleared)
  await clickNode(relicId)
  let relicReveal = await ev(`(()=>{const m=__tide.state.map,n=m.nodes[${relicId}],el=document.querySelector('[data-map-node="${relicId}"]');return {scene:__tide.state.scene,sonar:m.sonar,targetKnown:n.known,cleared:n.cleared,visited:n.visited,label:el.querySelector('.node-label')?.textContent,fog:el.classList.contains('fogged'),text:el.innerText,button:document.getElementById('btnSonar').textContent,log:m.log[0],saved:__tide.loadSave().map.sonar}})()`)
  report.relicReveal = relicReveal
  check('第二枚声呐可探明隐藏的「潮底遗珍」：只揭形、不自动拾取', relicReveal.scene === 'map' && relicReveal.sonar === 0 && relicReveal.targetKnown && !relicReveal.cleared && !relicReveal.visited && !relicReveal.fog && relicReveal.label === '潮底遗珍' && relicReveal.text.includes('珍') && relicReveal.log.includes('潮底遗珍') && relicReveal.saved === 0, JSON.stringify(relicReveal))
  await sleep(180); await shot('46-relic-revealed')
  // ── 刷新后仍保持雾图与遗珍 ──
  const mapBeforeReload = await ev(`(()=>{const m=__tide.state.map;return {known:m.nodes.map(n=>n.known),echo:m.nodes.map(n=>n.echo),sonar:m.sonar,relicId:m.relicId,current:m.current}})()`)
  check('刷新前菜单进入读取态', await reload())
  check('有存档时菜单出现「继续上次的潜入」，而非新开局', await ev(`!!document.getElementById('btnContinue') && !document.getElementById('btnStart') && !![...document.querySelectorAll('.save-line')].find(x=>x.innerText.includes('航图探索'))`))
  await clickSel('#btnContinue'); await sleep(220)
  const mapAfterReload = await ev(`(()=>{const m=__tide.state?.map;return m?{scene:__tide.state.scene,known:m.nodes.map(n=>n.known),echo:m.nodes.map(n=>n.echo),sonar:m.sonar,relicId:m.relicId,current:m.current,mode:__tide.state.sonarMode}:null})()`)
  check('刷新并继续后：所有亮/雾、回声、遗珍位置、余量和位置精确恢复', mapAfterReload?.scene === 'map' && JSON.stringify(mapAfterReload.known) === JSON.stringify(mapBeforeReload.known) && JSON.stringify(mapAfterReload.echo) === JSON.stringify(mapBeforeReload.echo) && mapAfterReload.sonar === 0 && mapAfterReload.relicId === mapBeforeReload.relicId && mapAfterReload.current === mapBeforeReload.current && mapAfterReload.mode === false, JSON.stringify({ sonar: mapAfterReload?.sonar, relic: mapAfterReload?.relicId, fog: mapAfterReload?.known.filter(x => !x).length }))
  await tapKey('KeyF'); await sleep(80)
  let emptySonar = await ev(`({mode:__tide.state.sonarMode,sonar:__tide.state.map.sonar,toast:document.getElementById('toast')?.textContent||'',pressed:document.getElementById('btnSonar').getAttribute('aria-pressed')})`)
  check('声呐用尽时 F 不再进入选格，提示打赢守卫回气', emptySonar.sonar === 0 && emptySonar.mode === false && emptySonar.pressed === 'false' && emptySonar.toast.includes('回气'), JSON.stringify(emptySonar))
  // ── 没有声呐仍可正常行走：靠近会自己揭雾并进战 ──
  const moveTarget = await ev(`(()=>{const m=__tide.state.map;const ad=m.edges.filter(([a,b])=>a===m.current||b===m.current).map(([a,b])=>a===m.current?b:a);return ad.find(id=>m.nodes[id].known&&['battle','elite'].includes(m.nodes[id].type))??null})()`)
  check('开局邻域仍保证可步行进入的作战', moveTarget !== null)
  const moveBefore = await ev(`(()=>{const m=__tide.state.map;return {known:m.nodes.filter(n=>n.known).length,sonar:m.sonar}})()`)
  await clickNode(moveTarget)
  check('普通点击相邻点亮作战，有声呐也照常进入动作战斗', await waitFor(`__tide.state.scene==='playing' && __tide.state.map.current===${moveTarget}`, 2500))
  const moved = await ev(`(()=>{const T=__tide,m=T.state.map;const n=m.nodes[${moveTarget}];return {known:m.nodes.filter(x=>x.known).length,nKnown:n.known,nVisited:n.visited,nCleared:n.cleared,local:m.nodes.filter(x=>Math.max(Math.abs(x.row-n.row),Math.abs(x.col-n.col))<=1).every(x=>x.known),nearbyUnknownEcho:m.nodes.filter(x=>!x.known&&m.edges.some(([a,b])=>(a===x.id&&m.nodes[b].known)||(b===x.id&&m.nodes[a].known))).every(x=>Number.isInteger(x.echo)),sonar:m.sonar,scene:T.state.scene,saved:T.loadSave()?.scene,savedKnown:T.loadSave()?.map.nodes.filter(x=>x.known).length,savedSonar:T.loadSave()?.map.sonar}})()`)
  report.moved = moved
  check('走入相邻格会揭开周围 3×3 轻雾，并只走一格入战', moved.nKnown && moved.nVisited && !moved.nCleared && moved.known >= moveBefore.known && moved.local && moved.nearbyUnknownEcho && moved.scene === 'playing' && moved.saved === 'combat' && moved.savedKnown === moved.known && moved.sonar === 0, JSON.stringify(moved))
  check('战斗中刷新仍回到同一场作战', await reload())
  await clickSel('#btnContinue'); await sleep(180)
  check('继续作战存档：回到同层同节点，雾层完好、没有偷偷补声呐', await waitFor(`__tide.state.scene==='playing' && __tide.state.map.current===${moveTarget}`, 1800) && await ev(`__tide.state.map.nodes.filter(x=>x.known).length===${moved.known} && __tide.state.map.sonar===0`))
  // ── 真实胜利→奖励→回到图上，声呐从 0 回充至 1 ──
  const win1 = await ev(`new Promise(res=>{const T=__tide;T.enemies.forEach(e=>e.spawnT=0);T.enemies.length=0;T.state.clearing=true;T.state.clearTimer=.03;const st=performance.now();const h=setInterval(()=>{if(T.state.scene==='reward'||performance.now()-st>1800){clearInterval(h);const s=T.loadSave();res({scene:T.state.scene,battles:T.state.battles,sonar:T.state.map?.sonar,savedSonar:s?.map.sonar,savedScene:s?.scene,ctx:s?.rewardContext,offers:s?.rewardChoices,kinds:T.state.rewardChoices.map(b=>b.rarity),names:T.state.rewardChoices.map(b=>b.id),title:document.querySelector('.reward-title')?.textContent})}},20)})`)
  report.win1 = win1
  check('第一场真实清场胜利：声呐 0 → 1，奖励页与自动存档同步', win1.scene === 'reward' && win1.battles === 1 && win1.sonar === 1 && win1.savedSonar === 1 && win1.savedScene === 'reward' && win1.ctx.type === 'battle' && win1.offers.length === 3 && win1.kinds.every(r => r < 3) && win1.title === '择一潮印', JSON.stringify(win1))
  await sleep(220); await shot('47-reward-after-sonar-refill')
  await clickSel('.boon-card[data-index="0"]'); await sleep(200)
  const back1 = await ev(`(()=>{const T=__tide,m=T.state.map,s=T.loadSave();return {scene:T.state.scene,sonar:m.sonar,cleared:m.nodes[${moveTarget}].cleared,up:Object.values(T.player.upgrades).reduce((a,b)=>a+b,0),log:m.log[0],savedSonar:s.map.sonar,savedScene:s.scene,heat:document.querySelector('.chart-heat')?.textContent}})()`)
  check('选完普通潮印回图：节点清掉、声呐保留 1 枚、金句记录战利回响', back1.scene === 'map' && back1.sonar === 1 && back1.cleared && back1.up === 1 && back1.log.includes('战利回响') && back1.log.includes('1 枚') && back1.savedSonar === 1 && back1.savedScene === 'map' && back1.heat.includes('已胜 1 场'), JSON.stringify(back1))
  // ── 第三枚：达到上限后不再溢出 ──
  const staged2 = await ev(`(()=>{const T=__tide,g=T.state,m=g.map;const n=m.nodes.find(n=>n.type==='battle'&&!n.cleared&&!n.visited&&n.id!==${moveTarget});const nb=m.edges.flatMap(([a,b])=>a===n.id?[b]:b===n.id?[a]:[]);const from=m.nodes[nb.find(id=>id!==m.relicId&&!['exit','boss'].includes(m.nodes[id].type))??nb[0]];m.pending=null;m.current=from.id;from.visited=true;from.cleared=true;T.revealNear(m,from.id,1);m.sonar=3;T.renderMap();T.saveRun('map');return {target:n.id,from:from.id}})()`)
  await clickNode(staged2.target)
  check('打第二场前已有 3 枚声呐（上限）', await waitFor(`__tide.state.scene==='playing'&&__tide.state.map.current===${staged2.target}`, 2000) && await ev(`__tide.state.map.sonar===3`))
  const win2 = await ev(`new Promise(res=>{const T=__tide;T.enemies.forEach(e=>e.spawnT=0);T.enemies.length=0;T.state.clearing=true;T.state.clearTimer=.03;const st=performance.now();const h=setInterval(()=>{if(T.state.scene==='reward'||performance.now()-st>1800){clearInterval(h);const s=T.loadSave();res({scene:T.state.scene,battles:T.state.battles,sonar:T.state.map.sonar,savedSonar:s?.map.sonar})}},20)})`)
  check('再赢一场仍封顶 3 枚，不会叠成 4 枚；胜场变 2', win2.scene === 'reward' && win2.battles === 2 && win2.sonar === 3 && win2.savedSonar === 3, JSON.stringify(win2))
  await clickSel('.boon-card[data-index="0"]'); await sleep(200)
  // ── 靠近遗珍：真实鼠标打开大潮印奖励，刷新可恢复，再真实点击选择 ──
  const relicArrival = await ev(`(()=>{const T=__tide,g=T.state,m=g.map;const rid=m.relicId;if(m.nodes[rid].cleared)return {error:'relic already cleared'};const nb=m.edges.flatMap(([a,b])=>a===rid?[b]:b===rid?[a]:[]);const from=m.nodes[nb.find(id=>!['exit','boss'].includes(m.nodes[id].type))??nb[0]];m.pending=null;m.current=from.id;from.visited=true;from.cleared=true;from.known=true;T.revealNear(m,from.id,1);T.renderMap();return {rid,from:from.id,visible:!m.nodes[rid].fogged,enabled:!document.querySelector('[data-map-node="'+rid+'"]').disabled,label:document.querySelector('[data-map-node="'+rid+'"] .node-label')?.textContent}})()`)
  check('抵达邻格后，之前声呐找出的遗珍是可见、可点的相邻格', relicArrival.rid === relicId && relicArrival.visible && relicArrival.enabled && relicArrival.label === '潮底遗珍', JSON.stringify(relicArrival))
  await clickNode(relicId)
  check('踏入遗珍不拔刃，直接进入大潮印馈赠', await waitFor(`__tide.state.scene==='reward' && __tide.state.rewardContext?.type==='relic' && __tide.state.rewardChoices.length===3`, 2000))
  const relicReward = await ev(`(()=>{const T=__tide,s=T.loadSave(),cs=[...document.querySelectorAll('.boon-card')];return {ctx:T.state.rewardContext,offers:T.state.rewardChoices.map(b=>({id:b.id,rarity:b.rarity,max:b.max})),allowed:T.RELIC_BOONS.map(b=>b.id),title:document.querySelector('.reward-title')?.textContent,kicker:document.querySelector('.reward-kicker')?.textContent,sub:document.querySelector('.reward-sub')?.textContent,cards:cs.map(c=>({cls:c.className,rarity:c.querySelector('.boon-rarity')?.textContent,icon:c.querySelector('.boon-icon')?.textContent,owned:c.querySelector('.boon-stack')?.textContent,desc:c.querySelector('.boon-desc')?.textContent,box:(()=>{const r=c.getBoundingClientRect();return {l:r.left,r:r.right,t:r.top,b:r.bottom}})(),bg:getComputedStyle(c).getPropertyValue('--rarity')})),savedScene:s.scene,savedCtx:s.rewardContext,savedOffers:s.rewardChoices}})()`)
  report.relicReward = relicReward
  check('遗珍奖励只从 5 种大潮印里给出 3 枚不重复的选项，成长版每种可叠三层', relicReward.offers.length === 3 && new Set(relicReward.offers.map(b => b.id)).size === 3 && relicReward.offers.every(b => relicReward.allowed.includes(b.id) && b.rarity === 3 && b.max === 3), JSON.stringify(relicReward.offers))
  check('界面标题/导语换成遗珍大潮印主题，三卡有 relic 金边与稀有度', relicReward.title === '拾起大潮印' && relicReward.kicker.includes('大潮印现世') && relicReward.sub.includes('潮底遗珍') && relicReward.cards.length === 3 && relicReward.cards.every(c => c.cls.includes('relic') && c.rarity === '大潮印' && c.icon && c.desc && c.owned.includes('0 / 3') && c.bg.trim() !== '') && relicReward.cards.every(c => c.box.l >= 0 && c.box.r <= 1440 && c.box.t >= 0 && c.box.b <= 960), JSON.stringify(relicReward.cards.map(c => ({ id: c.cls, rarity: c.rarity, icon: c.icon, color: c.bg }))))
  check('遗珍奖励已写进奖励存档：type=relic + 三个大潮印 id', relicReward.savedScene === 'reward' && relicReward.savedCtx.type === 'relic' && JSON.stringify(relicReward.savedOffers) === JSON.stringify(relicReward.offers.map(b => b.id)))
  await sleep(260); await shot('48-relic-reward')
  const relicSaveRaw = await saveObj()
  await reload()
  await clickSel('#btnContinue'); await sleep(220)
  const restoredReward = await ev(`({scene:__tide.state.scene,title:document.querySelector('.reward-title')?.textContent,offers:__tide.state.rewardChoices.map(b=>b.id),ctx:__tide.state.rewardContext,cards:document.querySelectorAll('.boon-card.relic').length})`)
  check('刷新后继续仍停留在同一个大潮印三选一（不会重置成普通潮印）', restoredReward.scene === 'reward' && restoredReward.ctx.type === 'relic' && JSON.stringify(restoredReward.offers) === JSON.stringify(relicReward.offers.map(b => b.id)) && restoredReward.cards === 3 && restoredReward.title === '拾起大潮印', JSON.stringify(restoredReward))
  const chosenRelic = restoredReward.offers[0]
  await clickSel('.boon-card[data-index="0"]'); await sleep(220)
  const relicChosen = await ev(`(()=>{const T=__tide,m=T.state.map,s=T.loadSave();return {scene:T.state.scene,up:T.player.upgrades,nodeCleared:m.nodes[${relicId}].cleared,log:m.log[0],sonar:m.sonar,maxHp:T.player.maxHp,dmg:T.player.stats.damage,speed:T.player.speed,ranged:T.player.stats.ranged,multishot:T.player.stats.multishot,crit:T.player.stats.crit,fireRate:T.player.stats.fireRate,regen:T.player.stats.regen,savedUp:s.player.upgrades,savedScence:s.scene,savedSonar:s.map.sonar}})()`)
  report.relicChosen = relicChosen
  check('点击第一枚大潮印后收入角色、遗珍节点清除、回到雾图且出现专属日志', relicChosen.scene === 'map' && relicChosen.up[chosenRelic] === 1 && relicChosen.nodeCleared && relicChosen.log.includes('大潮印') && relicChosen.savedUp[chosenRelic] === 1 && relicChosen.savedScence === 'map' && relicChosen.savedSonar === 3, JSON.stringify({ chosen: chosenRelic, log: relicChosen.log }))
  await sleep(200); await shot('49-after-relic')
  // ── 五种大潮印各自的数值与上限 ──
  const relicStats = await ev(`(() => {
    const T = __tide, out = {}, earlierSave = T.loadSave();
    const snap = (p, id) => ({ maxHp: p.maxHp, hp: p.hp, damage: p.stats.damage, armor: p.stats.armor, speed: p.speed, dashMax: p.dashMax, dashDamage: p.stats.dashDamage, ranged: p.stats.ranged, multishot: p.stats.multishot, pierce: p.stats.pierce, crit: p.stats.crit, killHeal: p.stats.killHeal, fireRate: p.stats.fireRate, regen: p.stats.regen, owned: p.upgrades[id] });
    for (const b of T.RELIC_BOONS) {
      T.startRun(); T.player.hp = 60;
      for (const [i, id] of ['one', 'two', 'three'].entries()) { T.applyBoon(b.id); out[b.id] = out[b.id] || {}; out[b.id][id] = snap(T.player, b.id); }
      out[b.id].normalOffers = T.rollBoons(3).map(x => x.rarity);
    }
    T.startRun();
    const draws = Array.from({ length: 30 }, () => T.rollRelics(3).map(x => x.id));
    const ids = T.RELIC_BOONS.map(b => b.id);
    const unique = draws.every(a => a.length === 3 && new Set(a).size === 3 && a.every(id => ids.includes(id)));
    const seen = new Set(draws.flat());
    for (const b of T.RELIC_BOONS) for (let n = 0; n < b.max; n++) T.applyBoon(b.id);
    const exhausted = T.rollRelics(3).length;
    T.startRun();
    return { out, unique, seen: [...seen].sort(), exhausted, earlierSave };
  })()`)
  report.relicStats = relicStats
  const r1 = relicStats.out.crown.one, r2 = relicStats.out.crown.two, r3 = relicStats.out.crown.three
  check('大潮印·万古潮冠：上限 +30 并立刻回 30；全伤 +25%、承伤 -8%，可叠三层', r1.maxHp === 130 && r1.hp === 90 && approx(r1.damage, 1.25) && approx(r1.armor, .08) && r2.maxHp === 160 && r2.hp === 120 && approx(r2.damage, 1.5) && approx(r2.armor, .16) && r3.owned === 3 && r3.maxHp === 190 && r3.hp === 150 && approx(r3.damage, 1.75) && approx(r3.armor, .24), JSON.stringify({ one: r1, three: r3 }))
  const w1 = relicStats.out.whirl.one, w2 = relicStats.out.whirl.two, w3 = relicStats.out.whirl.three
  check('大潮印·不灭漩心：移速 +12%、闪械冷却 ×.70、破浪伤害 +30，可叠三层', approx(w1.speed, 295 * 1.12) && approx(w1.dashMax, 1.05 * .7) && approx(w1.dashDamage, 30) && approx(w2.speed, 295 * 1.24) && approx(w2.dashMax, 1.05 * .49) && approx(w2.dashDamage, 60) && w3.owned === 3 && approx(w3.speed, 295 * 1.36) && approx(w3.dashMax, 1.05 * .343) && approx(w3.dashDamage, 90), JSON.stringify({ one: w1, three: w3 }))
  const m1 = relicStats.out.mirror.one, m2 = relicStats.out.mirror.two, m3 = relicStats.out.mirror.three
  check('大潮印·千面潮镜：弹丸 +1、贯穿 +1、弹丸伤害 ×1.30，可叠三层', approx(m1.ranged, 1.3) && m1.multishot === 1 && m1.pierce === 1 && approx(m2.ranged, 1.6) && m2.multishot === 2 && m2.pierce === 2 && m3.owned === 3 && approx(m3.ranged, 1.9) && m3.multishot === 3 && m3.pierce === 3, JSON.stringify({ one: m1, three: m3 }))
  const s1 = relicStats.out.star.one, s2 = relicStats.out.star.two, s3 = relicStats.out.star.three
  check('大潮印·长明灯魄：暴击率 +18%、每次击杀回 3 生命，可叠三层', approx(s1.crit, .23) && s1.killHeal === 3 && approx(s2.crit, .41) && s2.killHeal === 6 && s3.owned === 3 && approx(s3.crit, .59) && s3.killHeal === 9, JSON.stringify({ one: s1, three: s3 }))
  const a1 = relicStats.out.melody.one, a2 = relicStats.out.melody.two, a3 = relicStats.out.melody.three
  check('大潮印·鲸歌回响：攻击间隔 ×.82、清房回复 +12，可叠三层', approx(a1.fireRate, .82) && a1.regen === 12 && approx(a2.fireRate, .6724) && a2.regen === 24 && a3.owned === 3 && approx(a3.fireRate, .551368) && a3.regen === 36, JSON.stringify({ one: a1, three: a3 }))
  check('普通三选一永不出大潮印；大潮印池不重复、30 次抽样覆盖五种，三层叠满后不再产出', Object.values(relicStats.out).every(x => x.normalOffers.every(r => r < 3) && x.one.owned === 1 && x.two.owned === 2 && x.three.owned === 3) && relicStats.unique && relicStats.seen.length === 5 && relicStats.exhausted === 0, JSON.stringify({ normalRarities: Object.values(relicStats.out).map(x => x.normalOffers), seen: relicStats.seen, exhausted: relicStats.exhausted }))
  // ── 旧存档迁移 + 新字段防篡改 ──
  const currentRaw = JSON.stringify(relicStats.earlierSave)
  const legacy = JSON.parse(currentRaw)
  delete legacy.battles; delete legacy.map.sonar; delete legacy.map.relicId
  for (const n of legacy.map.nodes) { delete n.known; delete n.echo }
  await ev(`localStorage.setItem(__tide.SAVE_KEY, ${JSON.stringify(JSON.stringify(legacy))}); true`)
  check('装载旧版（无雾层/声呐/战潮/遗珍元数据）的存档后重新引导', await reload())
  const migrated = await ev(`(()=>{const s=__tide.loadSave();if(!s)return null;const m=s.map,start=m.nodes[m.startId];const expected=m.nodes.map(n=>n.visited||n.id===m.startId||n.id===m.endId||Math.max(Math.abs(n.row-start.row),Math.abs(n.col-start.col))<=2||m.edges.some(([a,b])=>(a===n.id&&m.nodes[b].visited)||(b===n.id&&m.nodes[a].visited)));return {battles:s.battles,sonar:m.sonar,relicId:m.relicId,relic:m.nodes.find(n=>n.type==='relic')?.id,known:m.nodes.map(n=>n.known),expected,echoBoundary:m.nodes.filter(n=>!n.known).every(n=>{const near=m.edges.some(([a,b])=>(a===n.id&&m.nodes[b].known)||(b===n.id&&m.nodes[a].known));return near?Number.isInteger(n.echo):n.echo===null}),up:s.player.upgrades}})()`)
  report.migrated = migrated
  check('旧档迁移：战潮归零、声呐补 2 枚、遗珍指向正确，已访问附近自动补亮并重建回声', migrated?.battles === 0 && migrated.sonar === 2 && migrated.relicId === migrated.relic && JSON.stringify(migrated.known) === JSON.stringify(migrated.expected) && migrated.echoBoundary && Object.keys(migrated.up).length >= 1, JSON.stringify({ battles: migrated?.battles, sonar: migrated?.sonar, up: migrated?.up, bright: migrated?.known.filter(Boolean).length }))
  await clickSel('#btnContinue'); await sleep(240)
  check('旧档继续后可实际进入轻雾航图且带上 2 枚声呐', await ev(`__tide.state.scene==='map' && __tide.state.map.sonar===2 && __tide.state.map.nodes.filter(n=>n.known).length===${migrated.known.filter(Boolean).length} && document.querySelectorAll('.map-node.fogged').length>0`))
  await shot('50-legacy-save-in-fog')
  const validMapRaw = await ev('localStorage.getItem(__tide.SAVE_KEY)')
  const invalidCases = []
  const addBad = async (label, mutate, expectNull = true) => { const raw = JSON.parse(validMapRaw); mutate(raw); const got = await ev(`localStorage.setItem(__tide.SAVE_KEY, ${JSON.stringify(JSON.stringify(raw))}); __tide.loadSave()===null`); await ev(`localStorage.setItem(__tide.SAVE_KEY, ${JSON.stringify(validMapRaw)}); true`); invalidCases.push({ label, rejected: got, expectNull }); check('校验拒绝：' + label, got === expectNull) }
  await addBad('声呐余量大于上限', r => { r.map.sonar = 4 })
  await addBad('声呐为负或小数', r => { r.map.sonar = -1 })
  await addBad('节点 known 非布尔值', r => { r.map.nodes[0].known = 'yes' })
  await addBad('未知节点的回声越界', r => { const n = r.map.nodes.find(n => !n.known); n.echo = 4 })
  await addBad('relicId 指向非遗珍格', r => { r.map.relicId = (r.map.relicId + 1) % 24 })
  const swapRelic = JSON.parse(JSON.stringify(relicSaveRaw)); swapRelic.rewardChoices[0] = 'maxhp'
  check('校验拒绝：大潮印奖励档里混入普通潮印', await ev(`localStorage.setItem(__tide.SAVE_KEY, ${JSON.stringify(JSON.stringify(swapRelic))}); __tide.loadSave()===null`))
  const fakeRelicCtx = JSON.parse(JSON.stringify(relicSaveRaw)); fakeRelicCtx.rewardContext.type = 'treasure'
  check('校验拒绝：普通奖励档里塞入大潮印 id', await ev(`localStorage.setItem(__tide.SAVE_KEY, ${JSON.stringify(JSON.stringify(fakeRelicCtx))}); __tide.loadSave()===null`))
  await ev(`localStorage.setItem(__tide.SAVE_KEY, ${JSON.stringify(validMapRaw)}); true`)
  check('恢复合法存档后仍可正常读取', await ev(`!!__tide.loadSave()`))
  report.invalidCases = invalidCases
  check('全程无运行时异常 / 控制台错误', report.logs.length === 0, report.logs.join(' | ').slice(0, 600))
} catch (e) { report.errors.push(String(e.stack || e)); console.error(e) }
report.ok = report.checks.filter(c => c.ok).length; report.total = report.checks.length
writeFileSync(path.join(here, 'shots', 'fog-report.json'), JSON.stringify(report, null, 2))
console.log('FOG SUMMARY', report.ok + '/' + report.total, 'errors=' + report.errors.length)
ws.close(); process.exit(report.errors.length ? 1 : 0)

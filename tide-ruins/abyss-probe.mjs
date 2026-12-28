// 深海底图、环境融合布景与灯鮟鱇索敌的真机验收。
// 用法：专用 headless Edge 在9333启动后，node tide-ruins/abyss-probe.mjs；
// 可设 TIDE_TARGET 指向构建后的根单文件。观察期间不改产品逻辑，只读取状态、截图和驱动真实出招。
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
for (let i = 0; i < 80 && !ws; i++) {
  try { const list = await (await fetch('http://127.0.0.1:9333/json/list')).json(); const p = list.find(x => x.type === 'page'); if (p) ws = new WebSocket(p.webSocketDebuggerUrl) } catch {}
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
const send = (method, params = {}) => new Promise((resolve, reject) => { const id = ++seq; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })) })
async function ev(expression) {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text)
  return r.result.value
}
const waitFor = async (expr, ms = 3000, step = 25) => { const start = Date.now(); while (Date.now() - start < ms) { try { if (await ev(expr)) return true } catch {} await sleep(step) } return false }
let pass = 0, fail = 0; const results = [], evidence = {}
const check = (name, ok, detail) => { if (ok) pass++; else fail++; results.push({ name, ok: !!ok, detail }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail !== undefined ? ' :: ' + JSON.stringify(detail) : '')) }
const shot = async name => { const r = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(path.join(shots, name + '.png'), Buffer.from(r.data, 'base64')) }

await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 960, deviceScaleFactor: 1, mobile: false })
await send('Page.navigate', { url: pathToFileURL(path.resolve(target)).href }); await sleep(700); await send('Page.bringToFront')
check('真机加载到游戏且两份新增素材全部就绪', await waitFor(`!!window.__tide && __tide.abyssMapArtReady && __tide.abyssDecorArtReady && __tide.anglerArtReady && document.readyState==='complete'`, 12000))

// 01 素材：逐层解码求真实色彩，逐件读出透明/实色像素。
const assets = await ev(`(()=>{
  const T=__tide,map=T.abyssMapArt,mi=T.abyssMapImages,dec=T.abyssDecorArt,di=T.abyssDecorImages;
  const cv=document.createElement('canvas'),cx=cv.getContext('2d',{willReadFrequently:true});
  const imgStats=img=>{cv.width=img.naturalWidth;cv.height=img.naturalHeight;cx.clearRect(0,0,cv.width,cv.height);cx.drawImage(img,0,0);const a=cx.getImageData(0,0,cv.width,cv.height).data;let r=0,g=0,b=0,n=0,luma=0,lo=0,opaque=0,clear=0,soft=0,minA=255,vals=[];const cols=new Set();for(let i=0;i<a.length;i+=4){const al=a[i+3];if(al<255)minA=Math.min(minA,al);if(al===255){opaque++;const k=(a[i]<<16)|(a[i+1]<<8)|a[i+2];cols.add(k);r+=a[i];g+=a[i+1];b+=a[i+2];luma+=.299*a[i]+.587*a[i+1]+.114*a[i+2];vals.push(.299*a[i]+.587*a[i+1]+.114*a[i+2]);n++}else if(al===0)clear++;else soft++}vals.sort((a,b)=>a-b);return {w:cv.width,h:cv.height,opaque,clear,soft,minA,colors:cols.size,rgb:n?[r/n,g/n,b/n].map(v=>+v.toFixed(2)):null,luma:n?+(luma/n).toFixed(2):null,medianLuma:n?+vals[Math.floor(n/2)].toFixed(2):null}};
  return {version:map.version,type:map.type,world:map.world,grades:map.grades,scenery:map.scenery,depths:map.depths.map((m,i)=>{const img=mi.frames[m.depth];return {depth:m.depth,name:m.name,w:m.w,h:m.h,flipx:m.flipx,flipy:m.flipy,zoom:m.zoom,colors:m.colors,uri:m.uri.startsWith('data:image/png;base64,'),img:img?{naturalWidth:img.naturalWidth,naturalHeight:img.naturalHeight,complete:img.complete}:null,stats:img?imgStats(img):null,isFrame:img===mi.frames[m.depth]}}),framesReady:mi.ready,loaded:mi.loaded,
    decorVersion:dec.version,decorType:dec.type,pixelGrid:dec.pixelGrid,sheet:dec.sheet,painting:dec.painting,items:dec.items.map((it,i)=>{const img=di.images[i];return {i,key:it.key,kind:it.kind,w:it.w,h:it.h,anchor:it.anchor,scale:it.scale,colors:it.colors,sourceBox:it.sourceBox,uri:it.uri.startsWith('data:image/png;base64,'),img:img?{naturalWidth:img.naturalWidth,naturalHeight:img.naturalHeight,complete:img.complete}:null,stats:img?imgStats(img):null}}),decorReady:di.ready,decorLoaded:di.loaded}
})()`)
evidence.assets = { maps: assets.depths.map(d => ({ depth: d.depth, name: d.name, rgb: d.stats?.rgb, luma: d.stats?.luma, medianLuma: d.stats?.medianLuma, opaque: d.stats?.opaque })), decor: assets.items.map(d => ({ i: d.i, key: d.key, kind: d.kind, w: d.w, h: d.h, scale: d.scale, rgb: d.stats?.rgb, luma: d.stats?.luma, opaque: d.stats?.opaque, clear: d.stats?.clear, colors: d.stats?.colors })), grades: assets.grades, painting: assets.painting, scenery: assets.scenery }
check('底图 manifest v2：八个深度、2240×1440、448×288粗粒像素、112色全内联，带逐层环境光与沙床候选池', assets.version === 2 && assets.type === 'abyss-map' && assets.world[0] === 2240 && assets.world[1] === 1440 && assets.depths.length === 8 && assets.depths.every((d, i) => d.depth === i + 1 && d.w === 448 && d.h === 288 && d.colors === 112 && d.uri) && Array.isArray(assets.grades) && assets.grades.length === 8 && assets.grades.every((g, i) => Number.isFinite(g.tone) && g.tint.length === 3 && g.tint.every(Number.isFinite)) && Array.isArray(assets.scenery) && assets.scenery.length === 8 && assets.scenery.every(s => s.groves.length > 200 && s.ruins.length > 600 && s.flats.length > 900))
check('八张底图全部解码：每张完整、不透明，形态处理不再全相同', assets.framesReady && assets.loaded === 8 && assets.depths.every(d => d.img?.complete && d.img.naturalWidth === 448 && d.img.naturalHeight === 288 && d.stats.opaque === 448 * 288 && d.isFrame) && new Set(assets.depths.map(d => d.flipx + '/' + d.flipy + '/' + d.zoom)).size === 8, assets.depths.map(d => [d.depth, d.flipx, d.flipy, d.zoom]))
check('层名对齐游戏：从微光回廊到渊底王座', assets.depths.map(d => d.name).join('|') === ['微光回廊', '珊瑚井', '潮声墓道', '蓝洞沉阶', '遗失祭坛', '无光珊瑚林', '深渊潮眼', '渊底王座'].join('|'), assets.depths.map(d => d.name))
const rgbDist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
let minPaletteGap = Infinity
for (let i = 0; i < assets.depths.length; i++) for (let j = i + 1; j < assets.depths.length; j++) minPaletteGap = Math.min(minPaletteGap, rgbDist(assets.depths[i].stats.rgb, assets.depths[j].stats.rgb))
check('八层底图色调彼此可辨（任意两层平均RGB不同）', minPaletteGap > 6, { minPaletteGap: +minPaletteGap.toFixed(2), rgb: assets.depths.map(d => d.stats.rgb) })
check('装饰 manifest v2：29件独立内联素材，3地标/6珠贝/10珊瑚/10海草，4px，带环境绘画参数', assets.decorVersion === 2 && assets.decorType === 'abyss-decor' && assets.pixelGrid === 4 && assets.decorReady && assets.decorLoaded === 29 && assets.items.length === 29 && ['landmark', 'pearl', 'coral', 'weed'].map(k => assets.items.filter(d => d.kind === k).length).join('/') === '3/6/10/10' && assets.painting?.ambientMix === .58 && assets.painting.pearl.sat === .45 && assets.painting.pearl.gain === .52 && assets.painting.coral.sat === .60 && assets.painting.weed.sat === .58 && assets.painting.landmark.sat === .76)
check('29件装饰全部解码到正确尺寸，宽高与manifest一致', assets.items.every(d => d.uri && d.img?.complete && d.img.naturalWidth === d.w && d.img.naturalHeight === d.h && d.w > 10 && d.h > 10 && d.anchor[0] === d.w / 2 && d.anchor[1] === d.h))
check('29件装饰都是真透明像素素材（无白底、无半透毛边），每件实色量在色板上限内', assets.items.every(d => d.stats.opaque > 50 && d.stats.clear > 10 && d.stats.soft === 0 && d.stats.minA === 0 && d.stats.colors <= d.colors), assets.items.map(d => [d.key, d.stats.opaque, d.stats.clear, d.stats.colors]))
check('珠贝的亮心保留青白珠光，符溪保留明亮青蓝（没有被抠底挖空）', assets.items.slice(3, 9).every(d => d.stats.rgb[1] > 160 && d.stats.rgb[2] > 150) && assets.items[1].stats.rgb[2] > 100 && assets.items[1].stats.rgb[0] < 60, assets.items.slice(0, 9).map(d => [d.key, d.stats.rgb]))
check('素材保留原色与原形，但珠贝、珊瑚等不再以原先的巨大近景尺寸硬贴', assets.items.filter(d => d.kind === 'pearl').every(d => d.scale === .92) && assets.items.filter(d => d.kind === 'coral').every(d => d.scale <= 1.3 && d.scale >= 1.1) && assets.items.filter(d => d.kind === 'weed').every(d => d.scale <= 1.3 && d.scale >= 1.1), assets.items.map(d => [d.key, d.scale, d.stats.luma]))

// 02 环境染色：原始亮青珠贝、暖珊瑚在运行时按每层底图的环境色和明度压进场景。
const blend = await ev(`(()=>{
  const T=__tide,art=T.abyssDecorArt,items=art.items;
  const stat=cv=>{const w=cv.width,h=cv.height,d=cv.getContext('2d').getImageData(0,0,w,h).data;let r=0,g=0,b=0,l=0,n=0;for(let i=0;i<d.length;i+=4)if(d[i+3]>200){r+=d[i];g+=d[i+1];b+=d[i+2];l+=.299*d[i]+.587*d[i+1]+.114*d[i+2];n++}return {rgb:[r/n,g/n,b/n].map(v=>+v.toFixed(1)),luma:+(l/n).toFixed(1),spread:+((Math.max(r,g,b)-Math.min(r,g,b))/n).toFixed(1)}};
  const raw=items.map((it,i)=>{const c=document.createElement('canvas');c.width=it.w;c.height=it.h;c.getContext('2d').drawImage(T.abyssDecorImages.images[i],0,0);return stat(c)});
  const depths=[];
  for(let dep=1;dep<=8;dep++){
    const layer=T.decorLayer(dep),cached=T.decorLayer(dep)===layer;
    const st=layer.map(stat),maxLuma=Math.max(...st.map(x=>x.luma)),maxSpread=Math.max(...st.map(x=>x.spread)),pearlLuma=st.slice(3,9).reduce((s,x)=>s+x.luma,0)/6;
    depths.push({depth:dep,cached,count:layer.length,sizeOk:layer.every((c,i)=>c.width===items[i].w&&c.height===items[i].h),maxLuma,maxSpread,pearlLuma:+pearlLuma.toFixed(1),pearlRgb:st[3].rgb,tinted:st.map((x,i)=>({key:items[i].key,luma:x.luma,spread:x.spread,rgb:x.rgb})),maxWarm:Math.max(...st.map(x=>x.rgb[0]-x.rgb[2]))});
  }
  return {raw,depths};
})()`)
const rawMaxSpread = Math.max(...blend.raw.map(d => d.spread)), rawPearlLuma = blend.raw.slice(3, 9).reduce((s, d) => s + d.luma, 0) / 6
evidence.blend = { rawPearlLuma: +rawPearlLuma.toFixed(1), rawMaxSpread, depths: blend.depths.map(d => ({ depth: d.depth, cached: d.cached, count: d.count, maxLuma: d.maxLuma, baseMedian: assets.depths[d.depth - 1].stats.medianLuma, pearlLuma: d.pearlLuma, pearlRgb: d.pearlRgb, maxSpread: d.maxSpread, maxWarm: +d.maxWarm.toFixed(1) })) }
check('逐层环境染色已实装：八层各缓存29张着色图，尺寸正确、同层复用、原素材不被改写', blend.depths.length === 8 && blend.depths.every(d => d.cached && d.count === 29 && d.sizeOk) && rawMaxSpread > 120 && rawPearlLuma > 160, { rawPearlLuma: +rawPearlLuma.toFixed(1), rawMaxSpread })
check('八层所有装饰的平均亮度都不盖过该层沙床中位亮度（融入环境而非发亮贴纸）', blend.depths.every(d => d.maxLuma <= assets.depths[d.depth - 1].stats.medianLuma), blend.depths.map(d => [d.depth, d.maxLuma, assets.depths[d.depth - 1].stats.medianLuma]))
check('珠贝亮心被压暗并染上环境色，珊瑚艳色收敛但仍保留可辨的冷暖层次', blend.depths.every(d => d.pearlLuma <= rawPearlLuma * .58 && d.maxWarm <= 50 && d.maxWarm >= (([3, 4, 6].includes(d.depth)) ? -Infinity : 9)) && blend.depths.filter(d => [3, 4, 6].includes(d.depth)).every(d => d.maxWarm < 0), { rawPearlLuma: +rawPearlLuma.toFixed(1), rawMaxWarm: rawMaxSpread, pearl: blend.depths.map(d => [d.depth, d.pearlLuma, d.pearlRgb]), warmestRedMinusBlue: blend.depths.map(d => [d.depth, +d.maxWarm.toFixed(1)]) })

// 03 随机布景：固定种子可复现；48组合都只有疏密有致的20件，三带成簇，不盖起点与据点。
const gen = await ev(`(()=>{
  const T=__tide,art=T.abyssDecorArt,orig=T.state.seed,W=T.DIVE_WORLD.w,H=T.DIVE_WORLD.h;
  const seeds=[1,7,42,20261226,305419896,987654321],stats=[];let problems=[],different=0;
  const footprint=it=>{const w=it.w*it.scale,h=it.h*it.scale;return it.kind==='landmark'?Math.max(w,h)*.43:it.kind==='pearl'?Math.max(w,h)*.40:it.kind==='coral'?Math.max(w,h)*.33:Math.max(w,h)*.30};
  for(const seed of seeds){T.state.seed=seed;for(let depth=1;depth<=8;depth++){
    const d=T.createDive(depth,5),list=d.decor,ids=list.map(o=>o.i),kind={};for(const o of list){const k=art.items[o.i].kind;kind[k]=(kind[k]||0)+1}
    const footprintAt=o=>{const r=footprint(art.items[o.i]);return r};
    const nearStart=list.filter(o=>{const r=footprintAt(o);return Math.hypot(o.x-d.x,o.y-d.y)<Math.max(102,r*.92)-.75}).length;
    const unsafeCover=list.filter(o=>{const r=footprintAt(o);return d.sites.some(s=>{const gap=s.kind==='boss'?315:s.kind==='exit'?105:(s.kind==='guard'||s.kind==='elite'?112:92);return Math.hypot(o.x-s.x,o.y-s.y)<gap+r*.58-.75})}).length;
    const of=k=>list.filter(o=>art.items[o.i].kind===k),rows=k=>new Set(of(k).map(o=>Math.floor(o.y/H*3))).size;
    const pairs=k=>{const a=of(k);let c=0;for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++)if(Math.hypot(a[i].x-a[j].x,a[i].y-a[j].y)<=98)c++;return c};
    const badData=list.some(o=>!Number.isInteger(o.i)||o.i<0||o.i>=29||!Number.isFinite(o.x)||!Number.isFinite(o.y)||o.x<0||o.x>W||o.y<0||o.y>H||!Number.isFinite(o.phase)||typeof o.flip!=='boolean');
    if(badData||nearStart||unsafeCover||d.decorStyle!==2)problems.push({seed,depth,bad:badData,nearStart,unsafeCover,style:d.decorStyle});
    stats.push({seed,depth,count:list.length,kind,unique:new Set(ids).size,landmarks:new Set(ids.filter(i=>art.items[i].kind==='landmark')).size,pearls:new Set(ids.filter(i=>art.items[i].kind==='pearl')).size,corals:new Set(ids.filter(i=>art.items[i].kind==='coral')).size,weeds:new Set(ids.filter(i=>art.items[i].kind==='weed')).size,rows:{coral:rows('coral'),weed:rows('weed')},pairs:{coral:pairs('coral'),weed:pairs('weed')},nearStart,unsafeCover});
  }}
  T.state.seed=424242;const a=T.createDive(5,5),b=T.createDive(5,5);const repeat=JSON.stringify(a.decor)===JSON.stringify(b.decor);
  T.state.seed=424243;const c=T.createDive(5,5),differentSeeds=JSON.stringify(a.decor)!==JSON.stringify(c.decor);
  T.state.seed=314159;const base=T.createDive(3,5),ref=JSON.stringify(base.decor),sameRef=T.ensureDiveDecor(base,314159)===base.decor;
  const old=JSON.parse(JSON.stringify(base));delete old.decor;const migrated=T.ensureDiveDecor(old,314159);const restored=JSON.stringify(migrated)===ref;
  base.decor=[{i:0,x:10,y:10}];const repaired=T.ensureDiveDecor(base,314159);const fixed=repaired.length===20&&base.decorStyle===2&&JSON.stringify(repaired)!==JSON.stringify([{i:0,x:10,y:10}]);
  T.state.seed=orig;
  return {orig,trials:stats.length,problems,minCount:Math.min(...stats.map(s=>s.count)),maxCount:Math.max(...stats.map(s=>s.count)),minKind:{landmark:Math.min(...stats.map(s=>s.kind.landmark||0)),pearl:Math.min(...stats.map(s=>s.kind.pearl||0)),coral:Math.min(...stats.map(s=>s.kind.coral||0)),weed:Math.min(...stats.map(s=>s.kind.weed||0))},minVariety:{landmark:Math.min(...stats.map(s=>s.landmarks)),pearl:Math.min(...stats.map(s=>s.pearls)),coral:Math.min(...stats.map(s=>s.corals)),weed:Math.min(...stats.map(s=>s.weeds))},rows:{coral:[Math.min(...stats.map(s=>s.rows.coral)),Math.max(...stats.map(s=>s.rows.coral))],weed:[Math.min(...stats.map(s=>s.rows.weed)),Math.max(...stats.map(s=>s.rows.weed))]},pairs:{coral:[Math.min(...stats.map(s=>s.pairs.coral)),Math.max(...stats.map(s=>s.pairs.coral))],weed:[Math.min(...stats.map(s=>s.pairs.weed)),Math.max(...stats.map(s=>s.pairs.weed))]},repeat,differentSeeds,sameRef,restored,fixed,samples:stats.filter((s,i)=>i%8===0).map(s=>({seed:s.seed,depth:s.depth,count:s.count,kind:s.kind,unique:s.unique,rows:s.rows,pairs:s.pairs}))}
})()`)
evidence.generation = gen
check('布景随机生成：同种子形态/位置完全一致，换种子确实换布局', gen.repeat && gen.differentSeeds)
check('48组深度×种子都只放20件：两件地标、两种珠贝各一、八种珊瑚与八种海草各一', gen.trials === 48 && gen.problems.length === 0 && gen.minCount === 20 && gen.maxCount === 20 && gen.minKind.landmark === 2 && gen.minKind.pearl === 2 && gen.minKind.coral === 8 && gen.minKind.weed === 8 && gen.minVariety.landmark === 2 && gen.minVariety.pearl === 2 && gen.minVariety.coral === 8 && gen.minVariety.weed === 8, { range: [gen.minCount, gen.maxCount], minKind: gen.minKind, minVariety: gen.minVariety, problems: gen.problems, sample: gen.samples[0] })
evidence.clusters = { rows: gen.rows, pairsWithin98: gen.pairs }
check('植物随机成簇而非全图均撒：每组都跨上中下三带，珊瑚与海草各有近距离伴生对', gen.rows.coral[0] === 3 && gen.rows.coral[1] === 3 && gen.rows.weed[0] === 3 && gen.rows.weed[1] === 3 && gen.pairs.coral[0] >= 2 && gen.pairs.weed[0] >= 2, evidence.clusters)
check('布景点位合法：不越出世界，不压玩家出生点，不给任何据点影响力范围铺装饰', gen.problems.length === 0)
check('存档兼容：有效布景不重洗；缺decor的旧潜档补齐同一布局；坏decor自动重建', gen.sameRef && gen.restored && gen.fixed)

// 04 进入真实潜海：原据点、玩家、布景同时在场；逐层截图并采画面颜色证明确实换层换景。
await ev(`__tide.startDiveRun()`); await sleep(700)
const live = await ev(`(()=>{const T=__tide,d=T.state.dive,a=JSON.stringify(d.decor);return {mode:T.state.mode,scene:T.state.scene,depth:T.state.depth,count:d.decor.length,sites:d.sites.length,foes:T.enemies.length,map:T.abyssMapImage(T.state.depth)===T.abyssMapImages.frames[T.state.depth],decor:a}})()`)
await sleep(600)
const liveAfter = await ev(`JSON.stringify(__tide.state.dive.decor)`)
evidence.live = { mode: live.mode, scene: live.scene, depth: live.depth, count: live.count, sites: live.sites, foes: live.foes, map: live.map, stable: live.decor === liveAfter }
check('正式潜海首层：地图与20件布景直接入场，布景没有每帧乱跳', live.mode === 'dive' && live.scene === 'dive' && live.depth === 1 && live.map && live.count === 20 && live.sites > 0 && live.foes > 0 && live.decor === liveAfter, evidence.live)
await shot('220-abyss-live-shallow')
const scenic = []
for (const depth of [1, 2, 3, 4, 5, 6, 7, 8]) {
  await ev(`(()=>{const T=__tide;T.state.depth=${depth};T.state.dive=T.createDive(${depth},5);T.enemies.length=0;T.eBullets.length=0;T.state.dive.sites=[];T.state.clearing=false;T.state.clearTimer=0;Object.assign(T.player,{x:1040,y:710});T.player.invuln=0;T.state.hitStop=0})()`)
  await sleep(420)
  await ev(`Object.assign(__tide.player,{x:1040,y:710})`); await sleep(100)
  const mean = await ev(`(()=>{const c=document.getElementById('game'),x=c.getContext('2d'),w=c.width,h=c.height;const a=x.getImageData(0,0,w,h).data;let r=0,g=0,b=0,n=0;for(let yy=120;yy<h-120;yy+=23)for(let xx=40;xx<w-40;xx+=29){const i=(yy*w+xx)*4;r+=a[i];g+=a[i+1];b+=a[i+2];n++}return {size:[w,h],rgb:[r/n,g/n,b/n].map(v=>+v.toFixed(1)),img:document.getElementById('game').toDataURL().length}})()`)
  await shot(`221-abyss-depth-${depth}`)
  scenic.push({ depth, rgb: mean.rgb, canvas: mean.size, decor: await ev(`__tide.state.dive.decor.length`), map: await ev(`__tide.abyssMapImage(${depth})===__tide.abyssMapImages.frames[${depth}]`), mapName: await ev(`document.getElementById('diveLog')?.innerText.split('\\n')[0]||''`) })
}
evidence.scenic = scenic
let minSceneGap = Infinity
for (let i = 0; i < scenic.length; i++) for (let j = i + 1; j < scenic.length; j++) minSceneGap = Math.min(minSceneGap, rgbDist(scenic[i].rgb, scenic[j].rgb))
check('八层都通过正式海床渲染出真实画面，各带20件环境融合布景，画布取样颜色互不相同', scenic.length === 8 && scenic.every((s, i) => s.depth === i + 1 && s.map && s.canvas[0] >= 1440 && s.canvas[1] >= 960 && s.decor === 20) && minSceneGap > 3, { minGap: +minSceneGap.toFixed(2), rgb: scenic.map(s => s.rgb), decor: scenic.map(s => s.decor) })

// 05 灯鮟鱇：玩家完全不移动，不替它调CD、不强制起手，只造一只真实会更新AI的灯鮟鱇。
const K = await ev(`({...__tide.ANGLER_KIT})`)
// 验收机是无头软件画布，合成器会把 requestAnimationFrame 压到约 10Hz，而游戏每帧最多走 33ms。
// 只在 AI 观察段把浏览器回调改为尽快触发并给固定 33ms 时间步，是等价的慢帧调度；不改游戏代码、AI 或数值。
await ev(`(()=>{window.__abyssRealRaf=window.requestAnimationFrame;window.__abyssRealCaf=window.cancelAnimationFrame;let tick=performance.now();window.requestAnimationFrame=cb=>setTimeout(()=>{tick+=33;cb(tick)},0);window.cancelAnimationFrame=clearTimeout;return true})()`)
const aiRuns = []
for (const gap of [620, 330, 230, 196]) {
  await ev(`(()=>{
    const T=__tide,K=T.ANGLER_KIT;T.startDiveRun();T.enemies.length=0;T.eBullets.length=0;const p=T.player,e=T.makeEnemy('angler',p.x+${gap},p.y);
    e.spawnT=0;e.diveSiteId=null;e.aggro=true;T.enemies.push(e);p.invuln=0;p.maxHp=100000;p.hp=100000;p.confusionT=0;
    const R=__abyssAi={gap:${gap},start:Math.hypot(e.x-p.x,e.y-p.y),t0:performance.now(),t:0,minD:1e9,minFreeD:1e9,events:[],last:'',lampHits:0,bites:0,holdFrames:0,wasConf:false,wasHold:false,minHp:p.hp,firstBiteWarnD:null,firstLampWarnD:null,orbitSamples:[],maxBiteT:0};
    R.iv=setInterval(()=>{
      const q=__tide.enemies.find(x=>!x.dead&&x.type==='angler'),p=T.player;if(!q)return;
      const R=__abyssAi;R.t=Math.round(performance.now()-R.t0);const d=Math.hypot(q.x-p.x,q.y-p.y),hold=p.biteT>0;R.minD=Math.min(R.minD,d);if(!R.wasHold)R.minFreeD=Math.min(R.minFreeD,d);R.minHp=Math.min(R.minHp,p.hp);if(hold){R.holdFrames++;R.maxBiteT=Math.max(R.maxBiteT,p.biteT||0)}
      const conf=(p.confusionT||0)>.01;if(conf&&!R.wasConf)R.lampHits++;R.wasConf=conf;if(hold&&!R.wasHold)R.bites++;R.wasHold=hold;
      if(q.mode!==R.last){R.events.push([R.t,q.mode,Math.round(d),+(p.confusionT||0).toFixed(1),hold?+(p.biteT||0).toFixed(1):0]);R.last=q.mode;if(q.mode==='biteWarn'&&R.firstBiteWarnD===null)R.firstBiteWarnD=d;if(q.mode==='lampWarn'&&R.firstLampWarnD===null)R.firstLampWarnD=d}
      if(q.mode==='idle'&&!hold&&R.orbitSamples.length<16)R.orbitSamples.push(Math.round(d));
    },40);
  })()`)
  await sleep([8500, 9200, 9200, 9200][[620, 330, 230, 196].indexOf(gap)])
  const r = await ev(`(()=>{const R=__abyssAi,p=__tide.player,q=__tide.enemies.find(x=>x.type==='angler');clearInterval(R.iv);delete R.iv;return {...R,minD:+R.minD.toFixed(1),minFreeD:+R.minFreeD.toFixed(1),firstBiteWarnD:R.firstBiteWarnD===null?null:+R.firstBiteWarnD.toFixed(1),firstLampWarnD:R.firstLampWarnD===null?null:+R.firstLampWarnD.toFixed(1),hpLoss:100000-R.minHp,finalHp:p.hp,finalBiteT:p.biteT||0,finalD:+Math.hypot(q.x-p.x,q.y-p.y).toFixed(1)}})()`)
  aiRuns.push(r)
}
evidence.angler = { orbitRadius: K.orbitRadius, orbitBand: K.orbitBand, biteReachForWarning: K.biteTrigger + K.bitePad, chaosRadius: K.chaosRadius, runs: aiRuns }
check('灯鮟鱇 v7：绕游在灯照内，灯饵标记后接远距收线猛扑与扑空硬直', K.orbitRadius < K.chaosRadius && K.biteLungeDur > 0 && K.biteWarn > 0 && K.biteTrigger > K.orbitRadius, { target: K.orbitRadius, ring: [K.orbitRadius - K.orbitBand, K.orbitRadius + K.orbitBand], lamp: K.chaosRadius, lunge: K.biteLungeDur, trigger: K.biteTrigger })
check('四档起始距离（最远620px）都不靠玩家靠近：AI先主动逼近，而不是停在旧210px圈', aiRuns.every(r => r.start > K.orbitRadius + K.orbitBand && r.firstBiteWarnD !== null && r.firstBiteWarnD <= K.biteTrigger + K.bitePad + 1 && r.firstBiteWarnD < r.start - 8), aiRuns.map(r => ({ gap: r.gap, warningAt: r.firstBiteWarnD, minFreeD: r.minFreeD })))
check('玩家站着不动也被真实巨口咬住并掉血：四档均出现biteHold和生命损失', aiRuns.every(r => r.bites >= 1 && r.holdFrames > 0 && r.hpLoss > 0 && r.events.some(e => e[1] === 'biteHold')), aiRuns.map(r => ({ gap: r.gap, bites: r.bites, holdFrames: r.holdFrames, hpLoss: r.hpLoss, maxBiteT: +r.maxBiteT.toFixed(2) })))
check('不靠近也会吃到灯惑：近中三档都真实触发混乱计时（计时与噬咬阶段均在真实运行中观察到）', [330, 230, 196].every(g => { const r = aiRuns.find(x => x.gap === g); return r.lampHits >= 1 && r.events.some(e => e[1] === 'lampWarn') && r.firstLampWarnD <= K.chaosRadius * 1.55 }), aiRuns.map(r => ({ gap: r.gap, lampHits: r.lampHits, firstLampWarnD: r.firstLampWarnD, events: r.events.map(e => ({ t: e[0], mode: e[1], distance: e[2], confusion: e[3], bite: e[4] })) })))
check('绕游是出手间的走位：近中三档都既有灯惑又有真实噬咬，没有卡在只转圈不出招', [330, 230, 196].every(g => { const r = aiRuns.find(x => x.gap === g); return r.lampHits >= 1 && r.bites >= 1 }), aiRuns.map(r => ({ gap: r.gap, lampHits: r.lampHits, bites: r.bites })))

// 单独隔离灯惑路线：不让巨口抢先，仍应由AI自己走近到灯环内起手，而非等玩家送上门。
await ev(`(()=>{
  const T=__tide,K=T.ANGLER_KIT;T.startDiveRun();T.enemies.length=0;T.eBullets.length=0;const p=T.player,e=T.makeEnemy('angler',p.x+330,p.y);
  e.spawnT=0;e.diveSiteId=null;e.aggro=true;e.biteCd=999;T.enemies.push(e);p.invuln=0;p.maxHp=100000;p.hp=100000;p.confusionT=0;
  const R=__abyssAi={start:Math.hypot(e.x-p.x,e.y-p.y),t0:performance.now(),t:0,minD:1e9,events:[],last:'',lampHits:0,wasConf:false,firstLampWarnD:null,confAtD:null,maxConf:0};
  R.iv=setInterval(()=>{
    const q=__tide.enemies.find(x=>!x.dead&&x.type==='angler'),p=T.player;if(!q)return;const R=__abyssAi;R.t=Math.round(performance.now()-R.t0);const d=Math.hypot(q.x-p.x,q.y-p.y);R.minD=Math.min(R.minD,d);
    const conf=(p.confusionT||0)>.01;if(conf&&!R.wasConf){R.lampHits++;R.confAtD=d;if(R.firstLampWarnD===null)R.firstLampWarnD=d}R.wasConf=conf;R.maxConf=Math.max(R.maxConf,p.confusionT||0);
    if(q.mode!==R.last){R.events.push([R.t,q.mode,Math.round(d),+(p.confusionT||0).toFixed(1)]);R.last=q.mode;if(q.mode==='lampWarn'&&R.firstLampWarnD===null)R.firstLampWarnD=d}
  },40);
})()`)
await sleep(4600)
const lampOnly = await ev(`(()=>{const R=__abyssAi,p=__tide.player;clearInterval(R.iv);delete R.iv;return {...R,start:Math.round(R.start),minD:+R.minD.toFixed(1),confAtD:R.confAtD===null?null:+R.confAtD.toFixed(1),firstLampWarnD:R.firstLampWarnD===null?null:+R.firstLampWarnD.toFixed(1),maxConf:+R.maxConf.toFixed(2),confusionT:p.confusionT||0,hp:p.hp}})()`)
evidence.angler.lampOnly = lampOnly
  check('只留灯惑也主动进攻：从330px自行逼近，在灯照半径内起灯惑并让静止玩家陷入混乱', lampOnly.firstLampWarnD !== null && lampOnly.firstLampWarnD <= K.chaosRadius * 1.55 && lampOnly.firstLampWarnD < lampOnly.start - 120 && lampOnly.lampHits >= 1 && lampOnly.maxConf > 1 && lampOnly.events.some(e => e[1] === 'lampWarn'), { start: lampOnly.start, firstLampWarnD: lampOnly.firstLampWarnD, confAtD: lampOnly.confAtD, lampHits: lampOnly.lampHits, maxConf: lampOnly.maxConf, confusionT: +lampOnly.confusionT.toFixed(2), events: lampOnly.events })

await sleep(120)
const report = { at: new Date().toISOString(), target, pass: pass + fail > 0 && fail === 0, passed: pass, total: pass + fail, errors, results, evidence }
writeFileSync(path.join(shots, 'abyss-report.json'), JSON.stringify(report, null, 2))
console.log(`ABYSS SUMMARY ${pass}/${pass + fail} errors=${errors.length}`)
if (fail || errors.length) { console.log('FAILURES', JSON.stringify(results.filter(r => !r.ok))); console.log('ERRORS', JSON.stringify(errors)) }
ws.close()
process.exitCode = fail || errors.length ? 1 : 0

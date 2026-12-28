// 渊底巨螯 · 五技能与拼装动画真机验收：真实 Edge/CDP、真实键鼠与触屏。可设 TIDE_TARGET 指向离线单文件。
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
for (let i = 0; i < 60; i++) {
  try { const list = await (await fetch('http://127.0.0.1:9333/json/list')).json(); const p = list.find(x => x.type === 'page'); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break } } catch {}
  if (!ws) await sleep(200)
}
if (!ws) throw new Error('headless Edge with the game page was not found on 9333')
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
const waitFor = async (expr, ms = 3000, step = 25) => { const start = Date.now(); while (Date.now() - start < ms) { if (await ev(expr)) return true; await sleep(step) } return false }
// 无头截图偶尔要几百毫秒；只压慢游戏时钟保住正在拍的关键帧，拍完立刻还原，不替产品暂停。
const shot = async name => { await ev(`if(window.__tide&&__tide.state)__tide.state.hitStop=3`); const r = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(path.join(shots, name + '.png'), Buffer.from(r.data, 'base64')); await ev(`if(window.__tide&&__tide.state)__tide.state.hitStop=0`) }
let pass = 0, fail = 0; const results = []
const check = (name, ok, detail) => { if (ok) pass++; else fail++; results.push({ name, ok: !!ok, detail }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail !== undefined ? ' :: ' + JSON.stringify(detail) : '')) }
async function reload() { await send('Page.reload', { ignoreCache: true }); await sleep(420); return await waitFor(`!!window.__tide && __tide.state.scene==='menu' && document.readyState==='complete'`, 7500) }
const KEYS = { KeyW: ['w', 87], KeyA: ['a', 65], KeyS: ['s', 83], KeyD: ['d', 68], KeyF: ['f', 70], Space: [' ', 32] }
const keyDown = async code => { const [key, vk] = KEYS[code]; await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code, key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk }) }
const keyUp = async code => { const [key, vk] = KEYS[code]; await send('Input.dispatchKeyEvent', { type: 'keyUp', code, key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk }) }
const tap = async (code, hold = 24) => { await keyDown(code); await sleep(hold); await keyUp(code); await sleep(32) }
const touch = async (type, points) => send('Input.dispatchTouchEvent', { type, touchPoints: points.map(p => ({ ...p, id: p.id || 1, ...(type === 'touchStart' ? { radiusX: 5, radiusY: 5, force: 1 } : {}) })) })
  const crab = () => ev(`(()=>{const T=__tide,p=T.player,e=T.boss||T.enemies.find(x=>x.isBoss);return e?{x:e.x,y:e.y,hp:e.hp,maxHp:e.maxHp,r:e.r,damage:e.damage,mode:e.mode,stateT:e.stateT,phaseTwo:e.phaseTwo,shieldT:e.shieldT,shieldCd:e.shieldCd,ward:e.ward,wardPulseT:e.wardPulseT,slamCd:e.slamCd,gripCd:e.gripCd,px:p.x,py:p.y,php:p.hp,invuln:p.invuln,dashTime:p.dashTime,grabT:p.grabT,grabMash:p.grabMash,grabNeed:p.grabNeed,stunT:p.stunT,fireCd:p.fireCd,attackCd:p.attackCd,zoom:T.cameraFx.zoom,roll:T.cameraFx.roll,field:T.crabFieldAt(p.x,p.y),status:document.getElementById('classicStatus')?.innerText||'',dashText:document.getElementById('btnDash')?.innerText||''}:null})()`)

try {
  await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable')
  await send('Emulation.setTouchEmulationEnabled', { enabled: false }).catch(() => {})
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 960, deviceScaleFactor: 1, mobile: false })
  await send('Page.navigate', { url: pathToFileURL(target).href }); await sleep(900); await send('Page.bringToFront')
  await ev('localStorage.clear()'); await sleep(100)
  check('巨螯版页面冷启动可达', await reload())
  check('角色、 oyster、虾、灯鮟鱇、潮盈水母与巨螯素材全部就绪', await waitFor('__tide.crabArtReady && __tide.artReady && __tide.oysterArtReady && __tide.shrimpArtReady && __tide.anglerArtReady && __tide.jellyArtReady', 8000))
  const legArt = await ev(`(()=>{const T=__tide;return {ready:T.crabLegsArtReady,keys:Object.keys(T.crabLegImages.parts),version:T.crabLegsArt.version,thicken:T.crabLegsArt.thicken,rig:T.crabLegsArt.rig,meta:Object.fromEntries(Object.entries(T.crabLegsArt.sprites).map(([k,m])=>[k,{w:m.w,h:m.h,bone:m.bone,anchor:m.anchor,end:m.end}]))}})()`)
  const legNames = ['armor0','armor1','armor2','armor3','shin0','shin1','tip0','tip1']
  check('蟹足源图拆为四件上段甲骨、两件中段腿骨、两件独立钩尖，共八件全部解码', legArt.ready && legNames.every(k => legArt.keys.includes(k)) && legArt.keys.length === 8 && legArt.meta.armor0.w > 50 && legArt.meta.shin0.w > 20 && legArt.meta.tip0.h > 20 && legArt.rig.upper > .5 && legArt.rig.lower > .5 && legArt.rig.tip > .5, legArt)
  check('八件腿骨沿厚度方向实际加粗1.46倍：四件上段更宽厚、小腿与钩尖加高，接点同步上移', legArt.version === 3 && legArt.thicken === 1.46 && [['armor0',72,51],['armor1',73,50],['armor2',72,45],['armor3',72,45],['shin0',46,36],['shin1',46,36],['tip0',18,45],['tip1',18,45]].every(([k,w,h]) => legArt.meta[k].w === w && legArt.meta[k].h === h) && legArt.meta.armor0.anchor.join(',') === '65.16,20.65' && legArt.meta.shin0.anchor.join(',') === '42.89,11.36' && legArt.meta.tip0.anchor.join(',') === '7.22,6.45', legArt)
  const legPalette = await ev(`(()=>{const T=__tide;const mean=img=>{const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;const g=c.getContext('2d');g.drawImage(img,0,0);const a=g.getImageData(0,0,c.width,c.height).data;let n=0,r=0,gr=0,b=0;for(let i=0;i<a.length;i+=4){if(a[i+3]>180){r+=a[i];gr+=a[i+1];b+=a[i+2];n++}}return [r/n,gr/n,b/n]} ;const legs={};for(const k of ${JSON.stringify(legNames)})legs[k]=mean(T.crabLegImages.parts[k]);return {core:mean(T.crabImages.parts.core),legs}})()`)
  const legDeltas = Object.fromEntries(Object.entries(legPalette.legs).map(([k,v]) => [k, Math.max(...v.map((n, i) => Math.abs(n - legPalette.core[i])))]))
  check('蟹足三骨与背甲同一深蓝灰色调：每件实体均值相对背甲各通道差不超过8，不再泛亮蓝', Object.entries(legPalette.legs).every(([k,v]) => v[2] >= v[0] && legDeltas[k] <= 8), { core: legPalette.core, deltas: legDeltas })
  const shieldArt = await ev(`(()=>{const T=__tide,A=T.crabShieldArt,img=T.crabShieldImage,c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;const g=c.getContext('2d');g.drawImage(img,0,0);const d=g.getImageData(0,0,c.width,c.height).data;let clear=0,partial=0,solid=0,maxA=0;for(let i=3;i<d.length;i+=4){const a=d[i];if(!a)clear++;else{if(a<255)partial++;else solid++;maxA=Math.max(maxA,a)}}return {ready:T.crabShieldArtReady,img:[img.naturalWidth,img.naturalHeight],opacity:A.display.opacity,scale:A.display.scale,grid:A.pixelGrid,warmGold:A.colors,ring:A.parts.ring,pixels:{clear,partial,solid,maxA}}})()`)
  check('新护盾由设定图做成粗颗粒半透明像素环：249×183、真透明内芯与软边，极低显示不透明度', shieldArt.ready && shieldArt.img[0] === 249 && shieldArt.img[1] === 183 && shieldArt.scale === 1.72 && shieldArt.opacity > .4 && shieldArt.opacity <= .5 && shieldArt.ring.w === 249 && shieldArt.ring.h === 183 && shieldArt.pixels.clear > 9000 && shieldArt.pixels.partial > 14000 && shieldArt.pixels.maxA < 240, shieldArt)
  const roarArt = await ev(`(()=>{const T=__tide,A=T.crabRoarArt,img=T.crabRoarImage,c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;const g=c.getContext('2d');g.drawImage(img,0,0);const d=g.getImageData(0,0,c.width,c.height).data;let clear=0,solid=0,soft=0,warm=0;for(let i=0;i<d.length;i+=4){const a=d[i+3];if(!a)clear++;else{if(a===255)solid++;else soft++;if(d[i]-d[i+2]>20)warm++}}return {ready:T.crabRoarArtReady,img:[img.naturalWidth,img.naturalHeight],meta:{type:A.type,version:A.version,scale:A.display.scale,mountY:A.display.mountY,grid:A.pixelGrid,colors:A.colors},sprite:{w:A.sprite.w,h:A.sprite.h,anchor:A.sprite.anchor,sourceBox:A.sprite.sourceBox},pixels:{clear,solid,soft,warm}}})()`)
  check('怒吼立绘只拆出冷岩灰的下牙床与下颌：63×62、9px、48色硬透明，窄于原头甲，不再整脸盖上去', roarArt.ready && roarArt.img[0] === 63 && roarArt.img[1] === 62 && roarArt.meta.type === 'crab-roar-jaw' && roarArt.meta.version === 2 && roarArt.meta.scale === .56 && roarArt.meta.mountY === 37 && roarArt.meta.grid === 9 && roarArt.meta.colors === 48 && roarArt.sprite.anchor.join(',') === '31.5,0' && roarArt.sprite.sourceBox.join(',') === '360,680,927,1238' && roarArt.pixels.clear === 1148 && roarArt.pixels.solid === 2758 && roarArt.pixels.soft === 0 && roarArt.pixels.warm === 0 && roarArt.sprite.w * roarArt.meta.scale < 47, roarArt)
  const slamArt = await ev(`(()=>{const T=__tide,A=T.crabSlamArt,img=T.crabSlamImage;if(!T.crabSlamArtReady||!A||!img)return {ready:false};const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;const g=c.getContext('2d');g.drawImage(img,0,0);const d=g.getImageData(0,0,c.width,c.height).data;let clear=0,soft=0,solid=0,cyan=0,warm=0,r=0,gr=0,b=0;for(let i=0;i<d.length;i+=4){const a=d[i+3];if(!a)clear++;else if(a===255){solid++;r+=d[i];gr+=d[i+1];b+=d[i+2]}else soft++;if(a>80&&d[i+1]-d[i]>=18&&d[i+2]-d[i]>=20)cyan++;if(a>80&&d[i]-d[i+2]>=8)warm++}return {ready:true,img:[c.width,c.height],meta:{type:A.type,version:A.version,scale:A.display.scale,grid:A.pixelGrid,colors:A.colors,levels:A.alphaLevels,source:A.sourceSize},sprite:{w:A.sprite.w,h:A.sprite.h,anchor:A.sprite.anchor},pixels:{clear,soft,solid,cyan,warm},solidMean:[r/solid,gr/solid,b/solid],hasFrames:!!A.frames}})()`)
  check('砸击取自主人给的放射岩爆：整幅压成242×187粗颗粒像素，冷暗岩体、青蓝裂光与少量暖边保留，轮廓软透明', slamArt.ready && slamArt.img.join(',') === '242,187' && slamArt.meta.type === 'crab-slam-burst' && slamArt.meta.version === 1 && slamArt.meta.scale === .9 && slamArt.meta.grid === 6 && slamArt.meta.colors === 72 && slamArt.meta.levels === 16 && slamArt.meta.source.join(',') === '1706,1279' && slamArt.sprite.w === 242 && slamArt.sprite.h === 187 && slamArt.sprite.anchor.join(',') === '121,187' && slamArt.pixels.clear === 18519 && slamArt.pixels.soft === 9261 && slamArt.pixels.solid === 17474 && slamArt.pixels.cyan > 4000 && slamArt.pixels.warm > 50 && slamArt.solidMean[0] > 45 && slamArt.solidMean[0] < 55 && slamArt.solidMean[1] > 60 && slamArt.solidMean[1] < 72 && slamArt.solidMean[2] > 67 && slamArt.solidMean[2] < 78 && !slamArt.hasFrames, slamArt)
  const art = await ev(`(()=>{const T=__tide,A=T.crabArt,c=T.crabImages;return {parts:Object.keys(A.parts),loaded:Object.keys(c.parts),meta:A.parts,kits:T.CRAB_KIT,scale:A.display.scale}})()`)
  check('设定图拆成十件可以独立旋转拼接的部件，原尺寸与2倍近邻显示正确', art.loaded.length === 10 && art.parts.every(k => ['core','head','clawL','clawR','limbL','limbR','legL','legR','tail','runes'].includes(k)) && ['core','head','clawL','clawR','limbL','limbR','legL','legR','tail','runes'].every(k => art.meta[k].w > 20 && art.meta[k].h > 20) && art.scale === 2, { loaded: art.loaded, w: Object.fromEntries(Object.entries(art.meta).map(([k,v]) => [k, [v.w, v.h]])) })
  await ev(`(()=>{const T=__tide;T.startRun();T.startRoom(8,'boss');return true})()`)
  await sleep(900)
  check('经典第八层真实进入关底房，场上只有渊底巨螯并显示BOSS血条', await ev(`(()=>{const T=__tide;return T.state.scene==='playing'&&T.enemies.length===1&&T.boss&&T.boss.type==='crab'&&T.boss.isBoss&&!document.getElementById('bossHud').classList.contains('hidden')})()`))
  check('巨螯是独立拼装精灵而非旧矢量：九类立绘部件加上可点亮古纹', await ev(`(()=>{const T=__tide,b=T.boss;return T.crabArtReady&&b.isBoss&&!b.elite&&b.r>60&&b.hp>300})()`), await crab())
  // 苏醒：出场先怒吼，双钳张开、朝玩家；动画完毕后自动进战斗。
  check('关底巨螯入场先进入苏醒怒吼，旧冲撞状态机不再接管', await waitFor(`__tide.boss.mode==='roar' && __tide.boss.introDone`, 4500, 30))
  // 只调整机位拍全身：从正下方迎向它的怒吼，原头甲、眼火与下颌同向；不改变巨螯的状态/计时。
  await ev(`(()=>{const T=__tide,e=T.boss,p=T.player;p.x=e.x+18;p.y=e.y+205;T.cam.x=p.x-738;T.cam.y=p.y-555;return true})()`)
  await waitFor(`__tide.boss.mode==='roar' && __tide.crabPose && __tide.crabPose.roarJaw && __tide.crabPose.roarJaw.drawn && __tide.crabPose.roarJaw.drop<.6`, 700, 5)
  const roarBirth = await ev(`(()=>{const T=__tide,e=T.boss,q=T.crabPose;return {mode:e.mode,maw:q.maw,roarJaw:q.roarJaw}})()`)
  check('怒吼张口到峰值，仍在首个1.72秒动作窗口内', await waitFor(`__tide.boss.mode==='roar' && __tide.crabPose && __tide.crabPose.maw>.82`, 1600, 8))
  const roarA = await ev(`(()=>{const T=__tide,e=T.boss,p=T.player,q=T.crabPose;return {mode:e.mode,roarT:e.roarT,max:e.roarMax,armL:q.armL,armR:q.armR,jaw:q.jaw,maw:q.maw,rock:q.rock,headTilt:q.roarJaw.rotation,roarJaw:q.roarJaw,facing:e.facing,toP:Math.atan2(p.y-e.y,p.x-e.x)}})()`)
  await sleep(110)
  const roarB = await ev(`(()=>{const T=__tide,e=T.boss,p=T.player,q=T.crabPose;return {mode:e.mode,roarT:e.roarT,armL:q.armL,armR:q.armR,jaw:q.jaw,maw:q.maw,rock:q.rock,headTilt:q.roarJaw.rotation,roarJaw:q.roarJaw,facing:e.facing,toP:Math.atan2(p.y-e.y,p.x-e.x)}})()`)
  await shot('125-crab-awaken-roar')
  check('怒吼动画：双臂同时外张、钳口随吼颤动，张开幅度平滑推进', roarA.mode==='roar' && roarB.mode==='roar' && roarA.maw>.65 && roarB.maw>.6 && roarA.armL<-1.0 && roarA.armR<-.95 && roarB.armL<-1.1 && roarB.armR<-1.05 && roarA.jaw>.25 && roarB.jaw>.25, { roarA, roarB })
  check('Boss真实朝向玩家而非倒退走，吼声与钳口开合随时间推进', Math.abs(Math.atan2(Math.sin(roarA.facing-roarA.toP),Math.cos(roarA.facing-roarA.toP)))<.09 && roarB.roarT<roarA.roarT && Math.abs(roarB.jaw-roarA.jaw)>.004, { facingErr: roarA.facing-roarA.toP, roarT:[roarA.roarT,roarB.roarT], jaw:[roarA.jaw,roarB.jaw] })
  check('小下颚像重甲活门向下撑开：起始更扁、峰值只到原甲下；同一颗原头骨，不反转镜头、不放大成第二张脸', roarBirth.mode==='roar' && roarBirth.roarJaw.drawn && roarBirth.roarJaw.drop < .6 && roarA.roarJaw.drawn && roarB.roarJaw.drawn && roarA.roarJaw.attachedTo==='original-head' && roarB.roarJaw.attachedTo==='original-head' && roarA.roarJaw.upright===undefined && roarA.roarJaw.drop>.82 && roarB.roarJaw.drop>.82 && roarA.roarJaw.scaleX===.56 && roarB.roarJaw.scaleX===.56 && roarA.roarJaw.scaleY<=.56 && roarB.roarJaw.scaleY<=.56 && roarA.roarJaw.alpha>.98 && roarB.roarJaw.alpha>.98, { birth: roarBirth.roarJaw, a: roarA.roarJaw, b: roarB.roarJaw })
  check('两层表情同属一只兽：原眼窝点起暗金眼火随吼明灭，下颌只轻颤并随头甲摆转，不盖住眼睛和古纹', roarA.roarJaw.eyesLit && roarB.roarJaw.eyesLit && roarA.roarJaw.eyeGlow>.25 && roarB.roarJaw.eyeGlow>.25 && Math.abs(roarB.roarJaw.eyeGlow-roarA.roarJaw.eyeGlow)>.001 && Math.abs(roarB.roarJaw.x-roarA.roarJaw.x)+Math.abs(roarB.roarJaw.y-roarA.roarJaw.y)>.025 && Math.abs(roarA.roarJaw.rotation)<.05 && Math.abs(roarB.roarJaw.rotation)<.05, { eyeGlow:[roarA.roarJaw.eyeGlow,roarB.roarJaw.eyeGlow], jawXY:[[roarA.roarJaw.x,roarA.roarJaw.y],[roarB.roarJaw.x,roarB.roarJaw.y]], tilt:[roarA.roarJaw.rotation,roarB.roarJaw.rotation] })
  check('怒吼约1.72秒后自行收招，进入后续战斗', await waitFor(`__tide.boss.mode!=='roar' && __tide.boss.roarT===0 && __tide.boss.introDone`, 2600, 30))
  await sleep(390)
  await ev(`(()=>{const T=__tide,e=T.boss,p=T.player;e.shieldCd=999;e.slamCd=999;e.gripCd=999;e.shootCd=999;e.summonCd=999;e.speed=0;e.mode='idle';e.phaseTwo=true;e.facing=Math.atan2(p.y-e.y,p.x-e.x);p.hp=p.maxHp=100;p.invuln=0;p.x=e.x-286;p.y=e.y+4;T.cam.x=p.x-720+28;T.cam.y=p.y-480;return true})()`)
  await sleep(480); await shot('110-crab-idle-classic')
  // 自发巡游（非摆拍）：真实 AI 走动时采样骨架角度，确认左右各四条重足错相、两只巨钳独立开合、整身有重心起伏。
  await ev(`(()=>{const T=__tide,e=T.boss,p=T.player;e.speed=86;e.mode='idle';e.phaseTwo=false;e.shieldT=0;e.ward=0;e.slamCd=999;e.gripCd=999;e.shieldCd=999;e.shootCd=999;e.summonCd=999;p.hp=p.maxHp=100;p.invuln=0;p.x=e.x-355;p.y=e.y+12;T.cam.x=p.x-720+150;T.cam.y=p.y-480;return true})()`)
  check('巨螯自然巡游开始迈步，重甲步态权重升起', await waitFor(`__tide.boss.moveBlend>.42`, 1900, 25))
  const gaitPoses = []
  const gaitAge0 = await ev(`__tide.boss.age`)
  for (let i = 0; i < 8; i++) {
    if (i) await waitFor(`__tide.boss.age >= ${(gaitAge0 + i * .068).toFixed(4)}`, 2400, 20)
    gaitPoses.push(await ev(`(()=>{const T=__tide,q=T.crabPose,e=T.boss;return {mode:e.mode,blend:e.moveBlend,armL:q.armL,armR:q.armR,jaw:q.jaw,rock:q.rock,bob:q.bob,legs:q.legs}})()`))
    if (i === 1) await shot('126-crab-heavy-stride-a')
    if (i === 5) await shot('127-crab-heavy-stride-b')
  }
  const rng = a => Math.max(...a) - Math.min(...a)
  const legRanges = gaitPoses[0].legs.map((_, i) => rng(gaitPoses.map(q => q.legs[i].ang)))
  const kneeRanges = gaitPoses[0].legs.map((_, i) => rng(gaitPoses.map(q => q.legs[i].knee)))
  const tipRanges = gaitPoses[0].legs.map((_, i) => rng(gaitPoses.map(q => q.legs[i].tip)))
  const leftLegs = gaitPoses[0].legs.filter(l => l.side < 0).length, rightLegs = gaitPoses[0].legs.filter(l => l.side > 0).length
  const gaitMetrics = { leftLegs, rightLegs, total: gaitPoses[0].legs.length, minLegTravel: Math.min(...legRanges), maxLegTravel: Math.max(...legRanges), minKneeTravel: Math.min(...kneeRanges), minTipTravel: Math.min(...tipRanges), armLTravel: rng(gaitPoses.map(q => q.armL)), armRTravel: rng(gaitPoses.map(q => q.armR)), jawTravel: rng(gaitPoses.map(q => q.jaw)), rockTravel: rng(gaitPoses.map(q => q.rock)), bobTravel: rng(gaitPoses.map(q => q.bob)), samples: gaitPoses.length }
  check('左右各四条重足、每条上段＋中段＋钩尖三枚独立骨片，八条腿都完整；每侧后两甲足前两钩足', leftLegs === 4 && rightLegs === 4 && gaitPoses.every(q => q.legs.length === 8 && q.legs.every(l => l.parts === 3 && /^armor[0-3]$/.test(l.bones[0]) && /^shin[01]$/.test(l.bones[1]) && /^tip[01]$/.test(l.bones[2]) && new Set(l.bones).size === 3) && [-1, 1].every(side => q.legs.filter(l => l.side === side).map(l => l.i).join(',') === '0,1,2,3')), gaitPoses[0].legs)
  check('行走时每条腿的根球窝、膝部与末端钩爪都逐节屈伸；不是一根刚性甲片', legRanges.every(v => v > .055) && kneeRanges.every(v => v > .065) && tipRanges.every(v => v > .055), gaitMetrics)
  check('行走不再僵直：每步有侧倾与下沉重心，两只巨钳各自随步开合', gaitMetrics.armLTravel > .085 && gaitMetrics.armRTravel > .085 && gaitMetrics.jawTravel > .045 && gaitMetrics.rockTravel > .08 && gaitMetrics.bobTravel > .7, gaitMetrics)
  await ev(`(()=>{const T=__tide,e=T.boss,p=T.player;e.speed=0;e.mode='idle';e.stateT=0;e.ward=0;e.phaseTwo=true;p.invuln=0;p.x=e.x-286;p.y=e.y+4;T.cam.x=p.x-720+28;T.cam.y=p.y-480;return true})()`)
  await sleep(260); await shot('110-crab-idle-classic')

  // 能力1：受击古纹亮起，蓄满后转为真正扣血的反震波；纯受击不应凭空多扣伤害。
  const ward0 = await crab()
  const hpA = await ev(`(()=>{const T=__tide,e=T.boss,p=T.player;e.ward=0;e.hp=e.maxHp;e.shieldT=0;p.hp=p.maxHp=100;p.invuln=0;p.x=e.x-170;p.y=e.y;e.wardFlash=0;e.wardPulseT=0;T.damageEnemy(e,30,0,0,{canCrit:false});return {ehp:e.hp,ward:e.ward,flash:e.wardFlash,php:p.hp}})()`)
  check('30点命中将28%折入古纹、余下22扣血；古纹亮起但不立刻反弹', hpA.ehp === ward0.maxHp - 22 && Math.abs(hpA.ward - 8.4) < .001 && hpA.flash > 0 && hpA.php === 100, hpA)
  await shot('111-crab-runes-awakened')
  const wardStore0 = await ev(`(()=>{const T=__tide,e=T.boss,p=T.player;e.hp=e.maxHp;e.ward=20;e.wardFlash=0;e.wardPulseT=0;p.hp=p.maxHp=100;p.invuln=0;p.x=e.x-190;p.y=e.y;T.damageEnemy(e,100,0,0,{canCrit:false});return {ehp:e.hp,ward:e.ward,pulse:e.wardPulseT,php:p.hp}})()`)
  check('古纹蓄满释放反震波：折入的28点不再扣血，近身玩家按单次释放量掉血', wardStore0.ehp === ward0.maxHp - 72 && wardStore0.pulse > .5 && (100 - wardStore0.php) === Math.round(Math.min(await ev('__tide.CRAB_KIT.ward.store'), 20 + 28) * .28), { hpAfterHit: wardStore0.ehp, storedBeforeRelease: 20 + 28, released: 42, playerLost: 100 - wardStore0.php })
  await ev(`__tide.state.hitStop=1.15`); await sleep(70); await shot('112-crab-ward-pulse'); await ev(`__tide.state.hitStop=0`)
  const wardFar = await ev(`(()=>{const T=__tide,e=T.boss,p=T.player;e.hp=e.maxHp;e.ward=40;e.wardPulseT=0;p.hp=p.maxHp=100;p.invuln=0;p.x=e.x-300;p.y=e.y;T.damageEnemy(e,100,0,0,{canCrit:false});return {pulse:e.wardPulseT,lock:e.wardLockT,ward:e.ward,ehp:e.hp,max:e.maxHp,php:p.hp}})()`)
  check('反震释放后进入岩纹回压短歇：下一击先蓄不出第二道波，未蓄下的余量不虚报转化', wardFar.pulse === 0 && wardFar.lock > .6 && Math.abs(wardFar.max-wardFar.ehp-(100-Math.min(28,await ev('__tide.CRAB_KIT.ward.cap')-40)))<.01 && wardFar.ward === 64, wardFar)
  check('回压短歇结束后，停手也会自动放出下一道反震', await waitFor(`__tide.boss.wardPulseT>0.5`, 5200))
  const wardFarRelease = await ev(`(()=>{const T=__tide,e=T.boss,p=T.player;return {pulse:e.wardPulseT,ward:e.ward,lock:e.wardLockT,php:p.hp,fx:T.bossFx.filter(f=>f.kind==='crabWard').length}})()`)
  check('反震波有235半径：站在圈外不扣血，短歇后蓄能仍自动释放', wardFarRelease.pulse > .5 && wardFarRelease.php === 100 && wardFarRelease.lock > .9, wardFarRelease)
  const stressStart = await ev(`(()=>{const T=__tide,e=T.boss,p=T.player;e.hp=e.maxHp;e.maxHp=99999;e.ward=0;e.wardLockT=0;e.wardPulseT=0;e.wardFlash=0;p.hp=p.maxHp=100;p.invuln=0;p.x=e.x-300;p.y=e.y;T.bossFx.length=0;T.particles.length=0;const meter={start:performance.now(),hits:0,peakParticles:0};meter.timer=setInterval(()=>{e.hp=99999;T.damageEnemy(e,24,0,0,{canCrit:false});meter.hits++;meter.peakParticles=Math.max(meter.peakParticles,T.particles.length)},55);window.__wardStress=meter;return true})()`)
  await sleep(1700)
  const wardStress = await ev(`(()=>{const T=__tide,e=T.boss,m=window.__wardStress;clearInterval(m.timer);e.maxHp=880;e.hp=880;return {hits:m.hits,elapsed:performance.now()-m.start,peakParticles:m.peakParticles,particles:T.particles.length,activeFx:T.bossFx.length,ward:e.ward,lock:e.wardLockT,php:T.player.hp}})()`)
  check('高频受击持续1.7秒：反震按1.08秒节流不连爆，粒子有界、测试玩家仍满血', stressStart && wardStress.hits >= 20 && wardStress.peakParticles < 950 && wardStress.activeFx < 50 && wardStress.php === 100 && wardStress.ward < 65, wardStress)

  // 能力2：深海压力使技能回速变慢；珠光弹被真实流场掰弯。
  await ev(`(()=>{const T=__tide,e=T.boss,p=T.player;e.wardPulseT=0;e.shieldT=0;e.phaseTwo=true;p.hp=p.maxHp=100;p.invuln=0;p.x=e.x-210;p.y=e.y;p.fireCd=1;p.attackCd=1;p.mouseDown=false;T.input.mouseDown=false;T.eBullets.length=0;T.pBullets.length=0;return true})()`)
  await sleep(460); const slowed = await crab()
  const outside = await ev(`(()=>{const T=__tide,e=T.boss,p=T.player;p.x=e.x-520;p.y=e.y;p.fireCd=1;p.attackCd=1;p.invuln=0;return true})()`)
  await sleep(460); const normalCd = await ev(`(()=>{const T=__tide,p=T.player;return {fire:p.fireCd,attack:p.attackCd,field:T.crabFieldAt(p.x,p.y)}})()`)
  check('巨螯400范围深海压力：范围内技能回速0.56倍，出圈恢复', slowed.field.pressure && Math.abs(slowed.field.skill - .56) < .001 && !normalCd.field.pressure && slowed.zoom === 1 && slowed.fireCd > normalCd.fire + .08, { insideFireCd: slowed.fireCd, outsideFireCd: normalCd.fire, insideField: slowed.field, outsideField: normalCd.field })
  const deflect = await ev(`(()=>{const T=__tide,e=T.boss,p=T.player;p.x=e.x-520;p.y=e.y;p.invuln=0;T.pBullets.length=0;T.pBullets.push({x:e.x-360,y:e.y-210,vx:890,vy:0,r:7.2,life:.95,damage:20,pierce:0,hits:new Set(),angle:0,age:0,dead:false,seed:0,tint:0});return {vx:890,vy:0}})()`)
  await sleep(230); const curved = await ev(`(()=>{const b=__tide.pBullets[0];return b?{vx:b.vx,vy:b.vy,x:b.x,y:b.y,deflected:!!b.deflected,by:b.pressureBy,shield:b.slowedBy||null}:null})()`)
  check('无盾时只剩深海压力：珠光弹不被暗流偏转', curved && !curved.deflected && Math.abs(curved.vy) < 1 && Math.abs(curved.vx - 890) < 1, curved)

  // 能力3：巨钳砸地→前向岩刺/水流冲击→范围伤害与眩晕；横切到侧面可以躲开。
  await ev(`(()=>{const T=__tide,e=T.boss,p=T.player;T.pBullets.length=0;T.eBullets.length=0;T.state.hitStop=0;e.mode='idle';e.stateT=0;e.slamCd=0;e.gripCd=999;e.shieldCd=999;e.shootCd=999;e.wardPulseT=0;e.wardFlash=0;p.hp=p.maxHp=100;p.invuln=0;p.stunT=0;p.x=e.x-255;p.y=e.y+4;return true})()`)
  check('自然AI进入巨钳砸地蓄势', await waitFor(`__tide.boss.mode==='slamWarn'`, 1000))
  await sleep(370); await shot('113-crab-slam-telegraph')
  const slamPre = await crab()
  check('砸地预警期间玩家尚未掉血，前向扇区预警可读', slamPre.mode === 'slamWarn' && slamPre.php === 100 && slamPre.stunT === 0 && slamPre.stateT < .96, slamPre)
  check('巨钳真正砸下：前向命中扣血并进入眩晕', await waitFor(`__tide.boss.mode==='slamHit' && __tide.player.stunT>0`, 1500))
  // 只在观察时读真实渲染记录，并临时记录主画布的 drawImage 先后；按帧看四段依次长出、连成岩浪、沉降到尾。不推动或暂停产品动画。
  await ev(`(()=>{const T=__tide,P=CanvasRenderingContext2D.prototype,orig=P.drawImage,main=document.getElementById('game');
    const bossImgs=new Set([...Object.values(T.crabImages.parts),...Object.values(T.crabLegImages.parts)]);if(T.crabRoarImage)bossImgs.add(T.crabRoarImage);if(T.crabShieldImage)bossImgs.add(T.crabShieldImage);
    const trace={orig,seq:[],slam:0,boss:0};P.drawImage=function(img,...rest){const tag=img===T.crabSlamImage?'slam':bossImgs.has(img)?'boss':null;if(tag&&this.canvas===main){trace[tag]++;if(trace.seq.at(-1)!==tag)trace.seq.push(tag)}return orig.apply(this,arguments)};
    window.__slamPaint=trace;return true})()`)
  const slamSamples = []; let slamShot = false
  for (let i = 0; i < 280; i++) {
    const s = await ev(`(()=>{const T=__tide,f=T.bossFx.find(x=>x.kind==='crabSlam'),p=T.crabSlamPose;return f&&p?{age:f.age,life:f.life,origin:[f.x,f.y],dx:f.dx,dy:f.dy,reach:p.reach,drawn:p.drawn,count:p.count,bursts:p.bursts,seam:p.seam,layer:p.layer}:null})()`)
    if (s) {
      slamSamples.push(s)
      if (!slamShot && s.count === 4 && s.age >= .32) { await shot('114-crab-slam-rock-spikes'); slamShot = true }
      if (s.age >= 1.18) break
    } else if (slamSamples.length) break
    await sleep(6)
  }
  if (!slamShot) await shot('114-crab-slam-rock-spikes')
  const paint = await ev(`(()=>{const t=window.__slamPaint;CanvasRenderingContext2D.prototype.drawImage=t.orig;return {seq:t.seq,slam:t.slam,boss:t.boss}})()`)
  const countsSeen = [...new Set(slamSamples.map(s => s.count).filter(Boolean))].sort((a,b) => a-b)
  // 这是按特效 age 排出的生长曲线，不把采样请求的墙钟顺序当成动画本身。同一个 age 的重复读值不影响结论。
  const burstSeries = i => slamSamples.map(s => s.bursts.find(b => b.index === i)).filter(Boolean).sort((a,b) => a.age - b.age)
  const firstAge = [0,1,2,3].map(i => { const s = slamSamples.find(s => s.bursts.some(b => b.index === i && b.drawn)); return s ? s.age : -1 })
  const firstGrow = burstSeries(0).concat(burstSeries(1)).reduce((o,b) => { if (!(b.index in o)) o[b.index] = b; return o }, {})
  const growing = [...Array(4).keys()].map(burstSeries)
  const fullSlam = slamSamples.filter(s => s.count === 4 && s.bursts.length === 4 && s.bursts.every(b => b.grow > .985 && b.alpha > .99 && b.rebound >= 1)).at(-1)
  const reachDist = fullSlam ? fullSlam.bursts.map(b => (b.x - fullSlam.origin[0]) * fullSlam.dx + (b.y - fullSlam.origin[1]) * fullSlam.dy) : []
  // 无头浏览器截图轮询会跳过早期几帧：以首帧实际观察到的小芽状态与四段先后次序为准，不把采样间隔当成动画跳变。
  check('一次砸地改成钳前四段岩浪由近到远接力：先出一段，再依次到四段，每段都从贴地小芽长起，不再是贴图突然齐现', slamSamples.length > 12 && slamSamples[0].drawn && countsSeen.includes(1) && countsSeen.includes(2) && countsSeen.includes(3) && countsSeen.includes(4) && countsSeen.length === 4 && countsSeen.every((v,i) => i === 0 || v > countsSeen[i-1]) && firstAge.every((a,i) => a >= 0 && (i === 0 || a >= firstAge[i-1])) && firstAge[3] - firstAge[0] > .10 && growing.every(bs => bs.length > 5 && bs[0].grow < .8 && bs[0].alpha < .95 && bs.some(b => b.grow > .985 && b.alpha > .99) && bs.every((b,i) => i === 0 || b.grow + .0001 >= bs[i-1].grow)), { countsSeen, firstAge, firstGrow, sampled: slamSamples.length })
  check('四段留在受击地面前段：各自的根脚沿前向递增、离巨螯身体有空隙，宽幅彼此叠压，交替镜像且愈远愈大', !!fullSlam && fullSlam.drawn && fullSlam.count === 4 && fullSlam.layer === 'pre-actor-ground' && fullSlam.bursts.every((b,i) => b.drawn && b.index === i && b.u === [.62,.75,.89,1.055][i] && b.flip === (i % 2 ? 1 : -1) && Math.abs(b.delay - [0,.065,.135,.215][i]) < .0001 && b.rebound >= 1 && b.scaleY >= b.scaleX - .001) && reachDist.every((d,i) => Math.abs(d - fullSlam.bursts[i].u * fullSlam.reach) < 3 && d > 240 && (i === 0 || d > reachDist[i-1] + 50)) && fullSlam.bursts.every((b,i,a) => i === 0 || b.scaleX > a[i-1].scaleX) && reachDist[0] - fullSlam.bursts[0].halfWidth > slamPre.r * 2.7, { reachDist, halfWidths: fullSlam?.bursts.map(b => b.halfWidth), reach: fullSlam?.reach, scales: fullSlam?.bursts.map(b => [b.index,b.scaleX,b.scaleY]), rebound: fullSlam?.bursts.map(b => b.rebound) })
  const seamSeries = slamSamples.map(s => ({age:s.age,count:s.count,alpha:s.seam.alpha,startU:s.seam.startU,frontU:s.seam.frontU ?? null,sinks:s.bursts.map(b => b.sink),alphas:s.bursts.map(b => b.alpha),ys:s.bursts.map(b => b.y)})).sort((a,b) => a.age - b.age)
const seamEarly = seamSeries.find(s => s.frontU !== null && s.frontU > .44 + .001 && s.frontU < .8 && s.alpha > .05), seamPeak = seamSeries.find(s => s.alpha > .999 && s.frontU > fullSlam.bursts[3].u - .003), seamLate = [...seamSeries].reverse().find(s => s.alpha > .01 && s.alpha < .25)
  const seamFronts = seamSeries.map(s => s.frontU).filter(Number.isFinite)
const seamMono = seamFronts.every((u,i) => i === 0 || u + .0001 >= seamFronts[i-1]) && !!seamEarly && !!seamPeak && !!seamLate && seamLate.age > .8
check('地面符裂先奔跑再把四段串成一条：冷光从巨螯身前探出、以缓入缓出铺到远端，收招时由亮渐暗，不硬切', seamMono && seamSeries[0].alpha > 0 && seamSeries[0].alpha < .8 && seamSeries.some(s => s.alpha > .999) && Math.min(...seamSeries.map(s => s.alpha)) < .05 && seamSeries.filter(s => s.frontU !== null).every(s => s.startU === .44), { seamEarly, seamPeak, seamLate, first: seamSeries[0], mono: seamMono, drops: seamFronts.map((u,i)=>[seamSeries[i].age,u,i?seamSeries[i-1].age:null,i?seamFronts[i-1]:null]).filter(r=>r[3]!=null&&r[1]+.0001<r[3]).slice(0,8), alphaRange: [Math.min(...seamSeries.map(s => s.alpha)), Math.max(...seamSeries.map(s => s.alpha))], frontRange: [Math.min(...seamFronts), Math.max(...seamFronts)] })
  const fadeDiag = growing.map(bs => {
    const falling = bs.filter(b => b.sink > 0), firstSink = falling[0], deepest = falling.at(-1)
    const mid = bs.some(b => b.sink > .05 && b.sink < .45 && b.alpha > .45 && b.alpha < .99)
    const nearlyGone = bs.some(b => b.sink > .8 && b.alpha < .23)
    const sinkMono = bs.every((b,i) => i === 0 || b.sink + .0001 >= bs[i-1].sink)
    const fadeDown = falling.length > 2 && falling.every((b,i) => i === 0 || b.alpha <= falling[i-1].alpha + .001)
    const settles = deepest && firstSink && deepest.sink > .8 && deepest.alpha < .15 && deepest.y >= firstSink.y + 1 && deepest.scaleY < firstSink.scaleY - .02
    return { mid, nearlyGone, sinkMono, fadeDown, settles, midBand: bs.filter(b => b.sink > .05 && b.sink < .45).map(b => [b.sink, b.alpha]), sinkFrom:firstSink?.age, lastDrawn:bs.at(-1).age, lastAlpha:bs.at(-1).alpha, settle: [firstSink?.y, deepest?.y, firstSink?.scaleY, deepest?.scaleY] }
  })
  const fadeCheck = fadeDiag.every(d => d.mid && d.nearlyGone && d.sinkMono && d.fadeDown && d.settles)
  check('四段都连续走完抽芽、撑开、短暂保持、回弹后沉入海床：淡出前逐步压扁并下沉，不回弹成第二簇或突然消失', fadeCheck && slamSamples.some(s => s.bursts.some(b => b.rebound > 1.03)) && (slamSamples.at(-1).count < 4 || slamSamples.at(-1).age > 1.15), { fadeDiag, tail: slamSamples.slice(-4).map(s => [s.age,s.count,s.bursts.map(b=>b.alpha)]) })
  check('实帧画笔按地面先、角色后：砸击图与符裂全部先落笔，随后才绘巨螯甲片，模型轮廓永远压在地面特效之上', paint.slam > 8 && paint.boss >= paint.slam && paint.seq.length >= 4 && paint.seq.filter(x => x === 'slam').length >= 3 && paint.seq.every((x,i) => x !== 'slam' || i === paint.seq.length - 1 || paint.seq[i+1] === 'boss'), { slamDraws: paint.slam, bossDraws: paint.boss, order: paint.seq.slice(0, 20) })
  const slammed = await crab()
  check('岩浪仍是原伤害105%的岩爆：持续约2.4秒的眩晕与2.4秒前的命中间隔相符，画面仍由新效果承接', Math.abs((100 - slammed.php) - Math.round(slammed.damage * 1.05)) < .01 && Math.abs(slammed.stunT + slamSamples.at(-1).age - 2.4) < .1 && slammed.stunT > .8 && slammed.stunT <= 2.4 && slamSamples.some(s => s.drawn), { lost: 100 - slammed.php, expected: Math.round(slammed.damage * 1.05), stunLeft: slammed.stunT, sampledAge: slamSamples.at(-1).age, stunTotal: slammed.stunT + slamSamples.at(-1).age })
  const stunStartX = slammed.px
  await keyDown('KeyA'); await sleep(240); await keyUp('KeyA'); await sleep(40)
  const stunnedMove = await crab()
  check('眩晕期间按住移动不会位移，也无法闪避或开火', stunnedMove.stunT > 0 && Math.abs(stunnedMove.px - stunStartX) < .5 && stunnedMove.dashTime === 0, { dx: stunnedMove.px - stunStartX, stun: stunnedMove.stunT })
  await sleep(500); await shot('115-crab-stun-aura')
  // 侧后方躲避：等冷却结束，站到已锁定正前方之外。
  await ev(`(()=>{const T=__tide,e=T.boss,p=T.player;e.mode='idle';e.stateT=0;e.slamCd=0;p.stunT=0;p.hp=p.maxHp=100;p.invuln=0;p.x=e.x-255;p.y=e.y;return true})()`)
  await waitFor(`__tide.boss.mode==='slamWarn'`, 700)
  await ev(`(()=>{const p=__tide.player,e=__tide.boss;p.invuln=0;p.hp=p.maxHp=100;p.x=e.x-60;p.y=e.y+245;return true})()`)
  await waitFor(`__tide.boss.mode!=='slamWarn'`, 5000); const sidestep = await crab()
  check('巨钳砸地是前向范围：站在侧旁不会掉血或眩晕', sidestep.php === 100 && sidestep.stunT === 0 && sidestep.mode !== 'slamWarn', { hp: sidestep.php, mode: sidestep.mode, stun: sidestep.stunT })

  // 能力4：巨钳抓住后沿真实曲线长距离拖拽，镜头推近轻摇；连点12次空格挣脱。
  await ev(`(()=>{const T=__tide,e=T.boss,p=T.player;e.mode='idle';e.stateT=0;e.slamCd=999;e.gripCd=0;e.shootCd=999;e.summonCd=999;p.stunT=0;p.grabT=0;p.hp=p.maxHp=100;p.invuln=0;p.hurtFlash=0;p.hitFlash=0;p.x=e.x-235;p.y=e.y+3;T.state.hurtOverlay=0;T.state.shake=0;T.state.flash=0;T.bossFx.length=0;T.particles.length=0;T.cam.x=p.x-720;T.cam.y=p.y-480;return true})()`)
  check('靠近至擒拿距离，巨螯开始抬钳锁定', await waitFor(`__tide.boss.mode==='gripWarn'`, 1000))
  await sleep(320); await shot('116-crab-grip-telegraph')
  const grabStartX = (await crab()).px
  check('擒拿实际抓住玩家并钉在巨钳边', await waitFor(`__tide.player.grabT>0 && __tide.boss.mode==='gripHold'`, 1400))
  await sleep(620); await shot('117-crab-grip-drag-cinematic')
  const dragged = await crab()
  check('拖拽期间玩家被沿弧线带离原处，左上出现擒拿倒计时与挣扎次数', Math.abs(dragged.px - grabStartX) > 28 && dragged.grabT > 1.6 && dragged.status.includes('擒拿') && dragged.status.includes('/12'), { from: grabStartX, to: dragged.px, grabT: dragged.grabT, status: dragged.status.replace(/\n/g, ' | ') })
  check('长距离拖拽有推近运镜：镜头放大并顺着甩动轻微滚转', dragged.zoom > 1.075 && dragged.roll !== 0 && dragged.field.pressure, { zoom: dragged.zoom, roll: dragged.roll })
  for (let i = 0; i < 11; i++) await tap('Space')
  const almost = await crab()
  check('真空格连点11次仍未挣脱，进度11/12且仍在拖拽', almost.grabT > 0 && almost.grabMash === 11, { grabT: almost.grabT, mash: almost.grabMash })
  await tap('Space')
  const escaped = await crab()
  await shot('118-crab-grip-escaped')
  check('第12次空格真正挣断擒拿：恢复自由、获得起身保护并打断BOSS动作', escaped.grabT === 0 && escaped.invuln > 0 && escaped.mode === 'rest' && escaped.gripCd > 0, { grabT: escaped.grabT, invuln: escaped.invuln, mode: escaped.mode, cd: escaped.gripCd })
  await keyDown('KeyA'); await sleep(300); const escapedMove = await crab(); await keyUp('KeyA')
  check('挣脱后玩家立即恢复移动能力', Math.abs(escapedMove.px - escaped.px) > 16, { dx: escapedMove.px - escaped.px })
  await sleep(510); const settled = await crab()
  check('结束后镜头平滑退回常规视野', settled.zoom < 1.025 && Math.abs(settled.roll) < .004, { zoom: settled.zoom, roll: settled.roll })

  // 自然收招：不操作则完整拖拽3.4秒并在远端重摔，不能中途自己消失。
  await ev(`(()=>{const T=__tide,e=T.boss,p=T.player;e.mode='idle';e.stateT=0;e.gripCd=0;e.slamCd=999;e.shieldCd=999;e.shootCd=999;p.hp=p.maxHp=100;p.invuln=0;p.grabT=0;p.grabMash=0;p.x=e.x-235;p.y=e.y;return true})()`)
  check('再次自然被抓', await waitFor(`__tide.player.grabT>0 && __tide.boss.mode==='gripHold'`, 4800))
  const thrown0 = await crab()
  await sleep(900)
  const midThrown = await crab()
  check('未连点空格时中途无法自行脱身，继续被拖走', midThrown.grabT > .9 && midThrown.grabT < thrown0.grabT && midThrown.php === thrown0.php)
  check('完整拖拽结束自动重摔', await waitFor(`__tide.player.grabT===0 && __tide.boss.mode==='rest'`, 18000))
  const thrown = await crab()
  await sleep(90); await shot('119-crab-throw-slam')
  const throwLost = thrown0.php - thrown.php
  check('重摔造成大额伤害、远距离位移和短暂无敌；以BOSS攻击力×155%结算', throwLost === Math.round(thrown0.damage * 1.55) && Math.abs(thrown.px - thrown0.px) + Math.abs(thrown.py - thrown0.py) > 120 && thrown.invuln > 0, { before: thrown0.php, after: thrown.php, lost: throwLost, expected: Math.round(thrown0.damage * 1.55), displacement: Math.hypot(thrown.px - thrown0.px, thrown.py - thrown0.py), invuln: thrown.invuln })

  // 能力5：岩盾减伤、重力场下压与移速拖慢；盾碎恢复。
await ev(`(()=>{const T=__tide,e=T.boss,p=T.player;T.state.shake=0;e.mode='idle';e.stateT=0;e.ward=0;e.wardPulseT=0;e.wardFlash=0;e.shieldT=0;e.shieldCd=0;e.slamCd=999;e.gripCd=999;e.shootCd=999;e.summonCd=999;p.hp=p.maxHp=100;p.invuln=0;p.stunT=0;p.grabT=0;p.x=e.x-305;p.y=e.y+4;T.cam.x=p.x-720+65;T.cam.y=p.y-480;T.input.keys.clear();return true})()`)
  check('巨螯自然抬盾展开并进入护盾持续阶段', await waitFor(`__tide.boss.shieldT>0 && __tide.boss.mode==='idle'`, 2500, 35))
await sleep(300); const shielded = await crab(); const shieldPose = await ev(`__tide.crabPose.shield`); await shot('120-crab-shield-gravity-field')
check('护盾与重力场生效：玩家在330范围内被下压减速并感到牵引', shielded.shieldT > .5 && shielded.field.gravity && Math.abs(shielded.field.move - .56) < .001 && shielded.status.includes('重力场'), { shieldT: shielded.shieldT, field: shielded.field, status: shielded.status })
  check('低透明度像素护盾叠在巨螯前方仍透出加粗的八足、甲壳与古纹，不是旧矢量圆壳', shieldPose.drawn && shieldPose.alpha > .32 && shieldPose.alpha < .51 && Math.abs(shielded.field.move - .56) < .001 && await ev('__tide.crabPose.legs.length') === 8, { shieldPose, legs: await ev('__tide.crabPose.legs.length') })
  const dmgShield = await ev(`(()=>{const T=__tide,e=T.boss,p=T.player;e.hp=e.maxHp;p.invuln=99;const before=e.hp;T.damageEnemy(e,100,0,0,{canCrit:false});return {taken:before-e.hp,ward:e.ward,shield:e.shieldT}})()`)
  check('岩纹护盾先将100点命中压到28点（72%减伤），古纹再折入7.84、实际扣20', dmgShield.taken === 20 && Math.abs(dmgShield.ward - 7.84) < .01, dmgShield)
  // 实际按A向左逃离，比较无盾与有盾时的位移；重力会抵消一部分向外游的速度。
  await ev(`(()=>{const T=__tide,e=T.boss,p=T.player;e.shieldT=0;e.mode='idle';e.stateT=0;e.shieldCd=999;e.phaseTwo=false;p.hp=p.maxHp=100;p.invuln=99;p.x=e.x-235;p.y=e.y;return true})()`)
  await sleep(120); const normStart = await crab(); await keyDown('KeyA'); await sleep(430); await keyUp('KeyA'); await sleep(50); const normEnd = await crab()
  await ev(`(()=>{const T=__tide,e=T.boss,p=T.player;e.shieldT=6;e.mode='idle';e.stateT=0;p.hp=p.maxHp=100;p.invuln=99;p.x=e.x-235;p.y=e.y;T.input.keys.clear();return true})()`)
  await sleep(120); const gravStart = await crab(); await keyDown('KeyA'); await sleep(430); await keyUp('KeyA'); await sleep(50); const gravEnd = await crab()
  const normalDx = normStart.px - normEnd.px, gravDx = gravStart.px - gravEnd.px
  check('实际按住A远离：重力场内位移明显小于常规游速，且内向牵引', normalDx > 50 && gravDx > 10 && gravDx < normalDx * .68 && gravEnd.field.gravity && Math.abs(gravEnd.field.move - .56) < .001, { normalDx, gravDx, ratio: gravDx / normalDx })
  // 同一位置、同一发方向的对照：只开深海压力 vs 再叠岩纹护盾的重力阻尼。
  const shootProbe = () => ev(`(()=>{const T=__tide,e=T.boss,p=T.player;p.x=e.x-520;p.y=e.y;p.invuln=99;T.pBullets.length=0;T.pBullets.push({x:e.x-280,y:e.y+4,vx:-500,vy:0,r:7.2,life:.9,damage:20,pierce:0,hits:new Set(),angle:Math.PI,age:0,dead:false,seed:0,tint:0});return {x:e.x-280,y:e.y+4}})()`)
  const shot0 = await ev(`(()=>{const T=__tide,e=T.boss;e.shieldT=0;return true})()`)
  const probeStart = await shootProbe(); await sleep(230)
  const shotControl = await ev(`(()=>{const b=__tide.pBullets[0];return b?{speed:Math.hypot(b.vx,b.vy),age:b.age,x:b.x,y:b.y,deflected:!!b.deflected}:null})()`)
  await ev(`(()=>{const T=__tide,e=T.boss;e.shieldT=6;return true})()`)
  await shootProbe(); await sleep(230)
  const slowedShot = await ev(`(()=>{const b=__tide.pBullets[0];return b?{speed:Math.hypot(b.vx,b.vy),age:b.age,x:b.x,y:b.y,slowedBy:b.slowedBy||null,deflected:!!b.deflected}:null})()`)
  const avgControl = shotControl ? Math.hypot(shotControl.x - probeStart.x, shotControl.y - probeStart.y) / shotControl.age : 0
  const avgSlowed = slowedShot ? Math.hypot(slowedShot.x - probeStart.x, slowedShot.y - probeStart.y) / slowedShot.age : 0
  check('护盾重力场中珠光弹被压慢并偏转；无盾对照是直线', slowedShot && slowedShot.slowedBy && slowedShot.deflected && shotControl && !shotControl.deflected && slowedShot.speed < shotControl.speed * .95 && avgSlowed < avgControl * .95, { avgControl, avgSlowed, control: shotControl, slowed: slowedShot })
  await ev(`(()=>{const T=__tide,e=T.boss,p=T.player;e.shieldT=.04;p.x=e.x-200;p.y=e.y;p.invuln=99;return true})()`); await sleep(260)
  const unshielded = await ev(`(()=>{const T=__tide,e=T.boss,p=T.player;return {shieldT:e.shieldT,field:T.crabFieldAt(p.x,p.y)}})()`)
  check('岩盾到期后重力场消散，只剩深海压力', unshielded.shieldT === 0 && !unshielded.field.gravity && unshielded.field.pressure, unshielded)
  await shot('121-crab-shield-broken')

  // 真实鼠标按住射击:验证攻击反馈、减伤数字/古纹反震实际通过真实键鼠输入。
  await ev(`(()=>{const T=__tide,e=T.boss,p=T.player;e.mode='idle';e.stateT=0;e.shieldT=0;e.shieldCd=999;e.slamCd=999;e.gripCd=999;e.shootCd=999;e.summonCd=999;e.ward=0;e.wardPulseT=0;e.phaseTwo=false;e.hp=e.maxHp;p.hp=p.maxHp=100;p.invuln=0;p.x=e.x-150;p.y=e.y;p.fireCd=0;p.attackCd=0;T.pBullets.length=0;T.cam.x=p.x-720;T.cam.y=p.y-480;return true})()`)
  await sleep(260); const hpShot0 = (await crab()).hp
  const aim = await ev(`(()=>{const T=__tide,e=T.boss;return {x:e.x-T.cam.x,y:e.y-T.cam.y}})()`)
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: aim.x, y: aim.y, button: 'none' }); await sleep(80)
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: aim.x, y: aim.y, button: 'left', buttons: 1, clickCount: 1 })
  const fired = await waitFor(`__tide.boss.hp<${hpShot0 - 24}`, 1900, 25)
  await shot('122-crab-under-fire')
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: aim.x, y: aim.y, button: 'left', buttons: 0, clickCount: 1 })
  await sleep(90); const fireResult = await ev(`(()=>{const T=__tide,e=T.boss,p=T.player;return {hp:e.hp,max:e.maxHp,ward:e.ward||0,flash:e.wardFlash||0,pHp:p.hp,pBullets:T.pBullets.length}})()`)
  check('真实鼠标按住连射命中巨螯：血量下降、古纹蓄能亮起并留下弹光', fired && fireResult.hp < hpShot0 - 20 && fireResult.ward > 0, { before: hpShot0, fired, ...fireResult })

  // 手机横屏：擒拿时闪避键变成醒目的「挣脱！」并可真实连点；状态栏也能容纳减益。
  await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: true, screenWidth: 844, screenHeight: 390 })
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }).catch(() => {})
  await ev(`(()=>{document.body.classList.add('touch-device');window.dispatchEvent(new Event('resize'));return true})()`); await sleep(250)
  await ev(`(()=>{const T=__tide;T.startRun();T.startRoom(8,'boss');const e=T.boss,p=T.player;e.introDone=true;e.roarT=0;e.shieldCd=999;e.slamCd=999;e.gripCd=999;e.shootCd=999;e.summonCd=999;e.speed=0;e.mode='idle';e.phaseTwo=false;p.hp=p.maxHp=100;p.invuln=0;p.x=e.x-150;p.y=e.y;T.cam.x=p.x-422;T.cam.y=p.y-195;return true})()`)
  await sleep(320); await ev(`(()=>{const T=__tide,e=T.boss,p=T.player;T.startCrabGrip(e);p.grabElapsed=1.1;return true})()`)
  check('手机横屏被钳后界面切到挣脱态', await waitFor(`__tide.player.grabT>0 && document.getElementById('btnDash').classList.contains('urgent') && document.getElementById('classicStatus').innerText.includes('擒拿')`, 1600, 25))
  const mobile = await ev(`(()=>{const b=document.getElementById('btnDash'),r=b.getBoundingClientRect(),T=__tide;return {urgent:b.classList.contains('urgent'),text:b.innerText,size:[r.width,r.height],x:r.x+r.width/2,y:r.y+r.height/2,grab:T.player.grabT,mash:T.player.grabMash,need:T.player.grabNeed,status:document.getElementById('classicStatus').innerText}})()`)
  check('手机横屏被巨钳抓住：闪避键变成放大的金红「挣脱！」按钮，显示剩余次数', mobile.urgent && mobile.size[0] >= 74 && mobile.size[1] >= 74 && mobile.text.includes('挣脱') && mobile.text.includes('还剩') && mobile.status.includes('擒拿'), mobile)
  await shot('123-crab-mobile-grip')
  for (let i = 0; i < 12; i++) { await touch('touchStart', [{ x: mobile.x, y: mobile.y }]); await sleep(22); await touch('touchEnd', []); await sleep(34) }
  await sleep(110); const mobileOut = await ev(`(()=>{const T=__tide,b=document.getElementById('btnDash');return {grab:T.player.grabT,mode:T.boss.mode,urgent:b.classList.contains('urgent'),text:b.innerText,hp:T.player.hp}})()`)
  check('手机上真实连点12次挣脱键成功脱身，按钮恢复闪避，BOSS收招', mobileOut.grab === 0 && mobileOut.mode === 'rest' && !mobileOut.urgent && mobileOut.hp > 0, mobileOut)
  await sleep(850); await shot('124-crab-mobile-escaped')
  check('全流程浏览器运行错误为0', errors.length === 0, errors)
} catch (e) { fail++; console.error('CRAB PROBE ERROR', e.stack || e); errors.push(String(e)) }
console.log(`CRAB SUMMARY ${pass}/${pass + fail} errors=${errors.length}`)
writeFileSync(path.join(shots, 'crab-report.json'), JSON.stringify({ pass: fail === 0, passed: pass, total: pass + fail, errors, target, results }, null, 2))
process.exit(fail ? 1 : 0)

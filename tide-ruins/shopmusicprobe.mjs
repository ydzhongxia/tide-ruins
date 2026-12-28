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
for (let i = 0; i < 60; i++) { try { const list = await (await fetch('http://127.0.0.1:9333/json/list')).json(); const p = list.find(x => x.type === 'page' && /index\.html|tide-ruins|file:/.test(x.url)); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break } } catch {} if (!ws) await sleep(200) }
if (!ws) throw new Error('page not found')
await new Promise((res, rej) => { ws.once('open', res); ws.once('error', rej) })
let seq = 0; const pending = new Map(), errors = []
ws.on('message', raw => { const m = JSON.parse(raw.toString()); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result) } else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text) })
const send = (method, params = {}) => new Promise((resolve, reject) => { const id = ++seq; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })) })
const ev = async expression => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value }
const waitFor = async (expr, ms = 5000, step = 30) => { const t = Date.now(); while (Date.now() - t < ms) { if (await ev(expr)) return true; await sleep(step) } return false }
let pass = 0, fail = 0; const results = []
const check = (name, ok, detail) => { if (ok) pass++; else fail++; results.push({ name, ok: !!ok, detail }); console.log((ok ? 'PASS ' : 'FAIL ') + name + ' :: ' + JSON.stringify(detail)) }
const mouseClick = async (x, y) => { await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 }); await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 }) }
const state = () => ev(`(()=>{const S=__tide.sound, A=__tide.shopBgm, B=__tide.abyssBgm; const g=x=>x&&x.gain?+x.gain.gain.value.toFixed(3):null; return {ac:!!S.ac,acState:S.ac&&S.ac.state,muted:S.muted,mode:S.mode,abyss:!!B,shop:!!A,abyssBuf:!!(B&&B.buffer),shopBuf:!!(A&&A.buffer),abyssSrc:!!(B&&B.src),shopSrc:!!(A&&A.src),abyssGain:g(B),shopGain:g(A),abyssStarts:B?B.startCount:0,shopStarts:A?A.startCount:0,abyssErr:B?B.error:null,shopErr:A?A.error:null,durA:A?A.duration:0,durB:B?B.duration:0,scene:__tide.state.scene}})()`)
try {
  await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 960, deviceScaleFactor: 1, mobile: false })
  await send('Page.navigate', { url: pathToFileURL(target).href })
  await waitFor(`!!window.__tide && __tide.state.scene==='menu' && __tide.artReady && document.readyState==='complete'`, 8000)
  await ev(`localStorage.clear(); __tide.goMenu(); true`); await waitFor(`!!document.getElementById('btnStartDive')`, 3000)
  let s = await state(); check('冷启动不偷跑音频', s.ac === false && !s.abyssSrc && !s.shopSrc, s)
  const rect = await ev(`(()=>{const r=document.getElementById('btnStartDive').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`)
  await mouseClick(rect.x, rect.y)
  await waitFor(`!!__tide.sound.ac && !!__tide.abyssBgm && !!__tide.shopBgm && !!__tide.abyssBgm.buffer && !!__tide.shopBgm.buffer`, 12000)
  await sleep(600)
  s = await state(); check('真实点击后两首乐曲都解码成功', s.ac && s.abyssBuf && s.shopBuf && !s.abyssErr && !s.shopErr && s.durA > 110 && s.durA < 125 && s.durB > 300, s)
  check('菜单/海床时只有深海曲在播，商船曲无声源', s.mode === 'abyss' && s.abyssSrc && !s.shopSrc && s.abyssGain > .05 && (s.shopGain === null || s.shopGain === 0), s)
  await ev(`(()=>{const T=__tide;if(!T.state.dive||!T.state.dive.sites.some(x=>x.kind==='shop'))T.descendDive({force:true,nodeType:'shop'});const s=T.state.dive.sites.find(x=>x.kind==='shop');T.openShop(s);return true})()`)
  await sleep(1000)
  s = await state(); check('进店立刻切到商船曲：唯一源且目标增益约0.142（与深海战歌同响度）', s.scene === 'shop' && s.mode === 'shop' && !s.abyssSrc && s.shopSrc && s.shopGain > .10 && s.shopGain < .25 && s.abyssGain === null && s.shopStarts === 1, s)
  await ev(`__tide.closeShop(); true`); await sleep(800)
  s = await state(); check('离店停商船曲并恢复唯一深海曲', s.scene === 'dive' && s.mode === 'abyss' && s.abyssSrc && !s.shopSrc && s.abyssGain > .05 && (s.shopGain === null || s.shopGain === 0), s)
  await ev(`(()=>{const T=__tide,s=T.state.dive.sites.find(x=>x.kind==='shop');T.openShop(s);T.closeShop();return true})()`); await sleep(900)
  s = await state(); check('快速开关商店后仍只有深海曲一个源', s.mode === 'abyss' && s.abyssSrc && !s.shopSrc && s.abyssGain > .05, s)
  await ev(`document.getElementById('soundBtn').click(); true`); await sleep(500)
  s = await state(); check('静音同时收掉当前音乐', s.muted === true && s.abyssGain < .01 && !s.shopSrc, s)
  await ev(`document.getElementById('soundBtn').click(); true`); await sleep(500)
  s = await state(); check('取消静音恢复唯一音轨', s.muted === false && s.abyssGain > .05 && s.abyssSrc && !s.shopSrc, s)
  await ev(`__tide.goMenu(); true`); await sleep(500)
  s = await state(); check('返回菜单仍只留深海曲', s.scene === 'menu' && s.mode === 'abyss' && s.abyssSrc && !s.shopSrc, s)
} catch (e) { fail++; console.error(e); results.push({ name: '探针异常', ok: false, detail: String(e && e.stack || e) }) }
console.log(`SHOP MUSIC SUMMARY ${pass}/${pass + fail} errors=${errors.length}`)
writeFileSync(path.join(shots, 'v8-shop-music-report.json'), JSON.stringify({ pass: fail === 0, passed: pass, total: pass + fail, errors, target, results }, null, 2))
ws.close(); process.exitCode = fail === 0 ? 0 : 1

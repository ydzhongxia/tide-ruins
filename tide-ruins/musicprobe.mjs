// 潮汐遗迹 · 背景音乐真机验收：真实 Edge/CDP、真实鼠标手势、实际 WebAudio 解码、淡入/静音/恢复。
// 可设 TIDE_TARGET 指向最终离线单文件；不修改游戏难度、音量或时间。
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
const waitFor = async (expr, ms = 4000, step = 25) => { const start = Date.now(); while (Date.now() - start < ms) { if (await ev(expr)) return true; await sleep(step) } return false }
let pass = 0, fail = 0; const results = []
const check = (name, ok, detail) => { if (ok) pass++; else fail++; results.push({ name, ok: !!ok, detail }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail !== undefined ? ' :: ' + JSON.stringify(detail) : '')) }
const mouseClick = async (x, y) => { await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 }); await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 }) }
const bgmState = () => ev(`(()=>{const T=__tide,a=T.abyssBgm,s=T.sound;return {hasSound:!!s.ac,ac:s.ac?s.ac.state:null,muted:s.muted,music:!!a,buffer:!!(a&&a.buffer),error:a?a.error:null,duration:a?a.duration:0,loop:a&&a.src?a.src.loop:false,startCount:a?a.startCount:0,src:!!(a&&a.src),gain:a&&a.gain?a.gain.gain.value:null,target:a&&a.gain?a.gain.gain.value:0,startedAt:a?a.startedAt:0,now:a&&a.src?a.src.context.currentTime:0,stored:localStorage.getItem('tideRuins.muted.v1')}})()`)

try {
  await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 960, deviceScaleFactor: 1, mobile: false })
  await send('Page.navigate', { url: pathToFileURL(target).href }); await sleep(900); await send('Page.bringToFront')
  await ev(`localStorage.clear(); true`)
  await send('Page.reload', { ignoreCache: true }); await sleep(600)
  check('音乐版页面冷启动可达，内嵌乐谱清单与砸击像素图都已就绪', await waitFor(`!!window.__tide && __tide.state.scene==='menu' && __tide.artReady && __tide.crabArtReady && __tide.crabSlamArtReady && !!__tide.abyssBgmArt && document.readyState==='complete'`, 8000))
  const initial = await bgmState()
  check('进入页面不自动播放：未发生用户手势前 AudioContext 尚未创建，也没有偷偷占着扬声器', initial.hasSound === false && initial.music === false && initial.muted === false, initial)
  const art = await ev(`(()=>{const A=__tide.abyssBgmArt;return {version:A.version,type:A.type,title:A.title,codec:A.codec,duration:A.durationSeconds,bakedGainDb:A.bakedGainDb,original:A.originalLufs,originalPeak:A.originalTruePeakDbfs,integrated:A.integratedLufs,output:A.outputGain,master:A.masterGain,effective:A.effectiveLufs,loop:A.loop,uriPrefix:A.uri.slice(0,22),uriLength:A.uri.length,mime:A.uri.slice(5,A.uri.indexOf(';'))}})()`)
  check('背景乐已换成主人给的深海战歌并压暗：AAC 44.1k 立体声，原曲约 -11.0 LUFS，成品约 -21.7 LUFS', art.version === 2 && art.type === 'abyss-bgm' && art.title.includes('深海战歌') && art.codec === 'AAC-LC 44.1 kHz stereo 64 kbps' && art.mime === 'audio/mp4' && art.uriPrefix === 'data:audio/mp4;base64,' && art.duration === 352.24 && Math.abs(art.original + 11.0) < .05 && Math.abs(art.bakedGainDb + 10.8) < .001 && Math.abs(art.integrated + 21.7) < .05 && art.loop === true, art)
  check('配乐独立走在低增益支路：音乐增益约 0.38、叠在音效主增益 0.60 之下，折算约 -34.5 LUFS 的背景层', Math.abs(art.output - .38) < .001 && art.master === .6 && Math.abs(art.effective + 34.5) < .05 && art.effective < art.integrated - 12, { output: art.output, master: art.master, integrated: art.integrated, effective: art.effective })
  // 菜单空白处：真实鼠标手势，不点开始按钮，不代替浏览器解锁音频。
  await mouseClick(720, 500)
  const decoded = await waitFor(`!!__tide.abyssBgm && !!__tide.abyssBgm.buffer`, 8000, 50)
  await sleep(300)
  const early = await bgmState()
  check('第一次真实手势后才解码并起播：约 352 秒内嵌 AAC 成功解成真实 AudioBuffer，音频时钟正在走', decoded && early.music && early.buffer && early.error === null && early.ac === 'running' && early.src && early.startCount === 1 && early.duration > 352.1 && early.duration < 352.4 && early.now > early.startedAt && early.now - early.startedAt < 3, early)
  check('乐曲循环播放但渐入不突兀：起播时只是低音量，尚未一下推到满增益', early.loop === true && early.gain > 0 && early.gain < .38 * .25, { gain: early.gain, elapsed: early.now - early.startedAt })
  const full = await waitFor(`(()=>{const a=__tide.abyssBgm;return a&&a.gain.gain.value>=.36})()`, 3800, 50)
  const settled = await bgmState()
  check('约 2.4 秒线性淡入到背景层目标音量，仍只起播一次、同一首循环', full && settled.gain >= .36 && settled.gain <= .381 && settled.startCount === 1 && settled.src && settled.loop === true && settled.buffer && settled.error === null, settled)
  // 进入游戏后才能看到并实点声音开关。
  await ev(`__tide.startRun();__tide.startRoom(8,'boss'); true`)
  await waitFor(`!!__tide.boss && __tide.state.scene==='playing'`, 3500)
  const btn = await ev(`(()=>{const b=document.getElementById('soundBtn'),r=b.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,hit:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.id,title:b.title,pressed:b.getAttribute('aria-pressed')}})()`)
  check('游戏内声音按钮可见且可命中，初始以 aria-pressed 正确告知音乐正在播放', btn.hit === 'soundBtn' && btn.title.includes('音乐') && btn.pressed === 'true' && btn.x > 1300 && btn.y > 20, btn)
  await mouseClick(btn.x, btn.y); await sleep(500)
  const muted = await bgmState()
  check('真实点击声音按钮：背景乐增益平滑降到 0，节点不销毁、曲目位置不重置，偏好记入本地', muted.muted === true && muted.gain === 0 && muted.src && muted.buffer && muted.startCount === 1 && muted.loop === true && muted.stored === 'true' && (await ev(`document.getElementById('soundBtn').getAttribute('aria-pressed')`)) === 'false', muted)
  await mouseClick(btn.x, btn.y); await sleep(680)
  const resumed = await bgmState()
  check('再次真实点击恢复音乐：从静音淡回约 0.38，仍只起播一次，没有重播/叠轨', resumed.muted === false && resumed.gain >= .36 && resumed.gain <= .381 && resumed.src && resumed.buffer && resumed.startCount === 1 && resumed.loop === true && resumed.stored === 'false' && (await ev(`document.getElementById('soundBtn').getAttribute('aria-pressed')`)) === 'true', resumed)
  await sleep(350)
  const after = await bgmState()
  check('恢复后的音频时钟持续前进，背景乐不是假状态或一次性音效', after.ac === 'running' && after.gain >= .36 && after.now > resumed.now && after.startCount === 1, { before: resumed.now, after: after.now, gain: after.gain })
  check('全流程浏览器运行错误为0', errors.length === 0, errors)
} catch (e) { fail++; console.error(e); results.push({ name: '探针异常', ok: false, detail: String(e && e.stack || e) }) }
console.log(`MUSIC SUMMARY ${pass}/${pass + fail} errors=${errors.length}`)
writeFileSync(path.join(shots, 'music-report.json'), JSON.stringify({ pass: fail === 0, passed: pass, total: pass + fail, errors, target, results }, null, 2))
ws.close()
process.exitCode = fail === 0 ? 0 : 1

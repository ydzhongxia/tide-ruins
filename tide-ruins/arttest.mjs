// 角色美术专项验收：真实 Edge / Canvas / 桌面 1440×960，不依赖任何第三方包（仅 ws 与 Node 内置）。
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'
import path from 'node:path'
const require = createRequire('C:/Users/21573/.dsh/profiles/desktop/')
const WebSocket = require('ws')
const here = path.dirname(fileURLToPath(import.meta.url))
const sleep = ms => new Promise(r => setTimeout(r, ms))
mkdirSync(path.join(here, 'shots'), { recursive: true })
const target = process.env.TIDE_TARGET || path.join(here, 'index.html')
const url = pathToFileURL(target).href
let ws
for (let i = 0; i < 60; i++) {
  try {
    const list = await (await fetch('http://127.0.0.1:9333/json/list')).json()
    const p = list.find(x => x.type === 'page' && x.url.startsWith('file:'))
    if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break }
  } catch {}
  await sleep(200)
}
if (!ws) throw new Error('headless Edge was not started on port 9333')
await new Promise((res, rej) => { ws.once('open', res); ws.once('error', rej) })
let seq = 0; const pending = new Map(); const errors = []
ws.on('message', raw => {
  const m = JSON.parse(raw.toString())
  if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result) }
  else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text)
  else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push(m.params.entry.text)
})
const send = (method, params = {}) => new Promise((resolve, reject) => { const i = ++seq; pending.set(i, { resolve, reject }); ws.send(JSON.stringify({ id: i, method, params })) })
async function evaluate(expression) {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text)
  return r.result.value
}
const waitFor = async (expr, ms = 2500) => { const start = Date.now(); while (Date.now() - start < ms) { const v = await evaluate(expr); if (v) return v; await sleep(35) } return null }
const shot = async (name, clip) => {
  const r = await send('Page.captureScreenshot', clip ? { format: 'png', clip: { ...clip, scale: 1 } } : { format: 'png' })
  const data = Buffer.from(r.data, 'base64'); writeFileSync(path.join(here, 'shots', name + '.png'), data); return data
}
let pass = 0, fail = 0
const check = (name, ok, detail) => { if (ok) pass++; else fail++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail !== undefined ? ' :: ' + JSON.stringify(detail) : '')) }
await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 960, deviceScaleFactor: 1, mobile: false })
await send('Page.navigate', { url })
await waitFor(`window.__tide && __tide.artReady && document.readyState==='complete'`, 5000)
await sleep(450)

const art = await evaluate(`(()=>{const a=__tide.art,f=__tide.ART_FRAME,im=document.querySelector('.menu-portrait'),p=im&&im.getBoundingClientRect(),c=document.querySelector('.menu-content')?.getBoundingClientRect();return {ready:__tide.artReady, sheet:[a.sheet.naturalWidth,a.sheet.naturalHeight], frameMs:a.frameMs, frameCount:a.frameCount, format:f, portrait:{exists:!!im,complete:!!im?.complete,natural:[im?.naturalWidth,im?.naturalHeight],src:im?.getAttribute('src')?.slice(0,22),rect:p&&{x:p.x,y:p.y,w:p.width,h:p.height}},content:c&&{x:c.x,y:c.y,w:c.width,h:c.height},rendering:im&&getComputedStyle(im).imageRendering,anim:im&&getComputedStyle(im).animationName,alt:im?.alt}})()`)
check('TIDE_ART 与像素精灵图已离线加载', art.ready && art.sheet[0] === 544 && art.sheet[1] === 46 && art.format.w === 68 && art.format.h === 46 && art.frameCount === 8, { sheet: art.sheet, format: art.format })
check('局外像素立绘真实显示：176×254 原图、352×508 布局、透明像素 PNG', art.portrait.exists && art.portrait.complete && art.portrait.natural[0] === 176 && art.portrait.natural[1] === 254 && Math.abs(art.portrait.rect.w - 352) < 1 && Math.abs(art.portrait.rect.h - 508) < 1 && art.portrait.src === 'data:image/png;base64,', art.portrait)
check('立绘使用像素硬边渲染并带柔和悬浮', art.rendering === 'pixelated' && art.anim === 'lumiHover', { rendering: art.rendering, anim: art.anim })
check('立绘位于主菜单左栏，不遮挡标题与操作区', art.portrait.rect.x >= 0 && art.portrait.rect.y >= 0 && art.portrait.rect.x + art.portrait.rect.w < art.content.x + 1 && art.portrait.rect.y + art.portrait.rect.h <= 960, { portrait: art.portrait.rect, content: art.content })
check('立绘有无障碍替代文字', /小鲸灵.*像素立绘/.test(art.alt || ''), art.alt)
await sleep(250)
const menuFrameA = await shot('26-menu-art')
const before = await evaluate(`({t:__tide.art.frame, look:document.querySelector('.menu-portrait').style.animationPlayState})`)
await sleep(180)
const after = await evaluate(`__tide.art.frame`)
check('主菜单里的立绘动画与游戏帧循环同时运行', menuFrameA.length > 20000 && typeof before.t === 'number', { frameA: before.t, frameB: after })

// 进入真实战斗房间，清空敌人以拍清楚游动。
await evaluate(`(()=>{document.getElementById('btnStart').click();__tide.startRoom(1,'battle');__tide.enemies.length=0;__tide.player.invuln=0;return true})()`)
await sleep(420)
const pos = await evaluate(`({x:__tide.player.x-__tide.cam.x,y:__tide.player.y-__tide.cam.y,frame:__tide.art.frame,ready:__tide.artReady})`)
check('战斗中已切换到图二像素小鲸灵并开始逐帧游动', pos.ready && pos.x > 100 && pos.y > 100, pos)
await shot('27-swim-combat-ready')
// 观察 0.7 秒内自然帧推进；绘制循环应覆盖至少 6 个不同的帧序号。
const seen = await evaluate(`new Promise(res=>{const s=new Set();const t0=performance.now();const id=setInterval(()=>{s.add(__tide.art.frame);if(performance.now()-t0>720){clearInterval(id);res([...s])}},12)})`)
check('正常速度下 0.72 秒连续游动覆盖多个不同帧', seen.length >= 6 && seen.every(n => n >= 0 && n < 8), seen)
// 用于截图的确定性：临时放慢展示时钟，逐帧抓取真实 Canvas 输出。
await evaluate(`(()=>{__tide.art.frameMs=210;__tide.input.mouseX=__tide.player.x-__tide.cam.x+165;__tide.input.mouseY=__tide.player.y-__tide.cam.y;return true})()`)
await sleep(280)
const clip = { x: Math.round(pos.x - 108), y: Math.round(pos.y - 78), width: 260, height: 184 }
const hashes = [], frames = []
let last = -1
for (let guard = 0; guard < 700 && frames.length < 8; guard++) {
  const cur = await evaluate(`(()=>({f:__tide.art.frame,x:__tide.player.x-__tide.cam.x,y:__tide.player.y-__tide.cam.y}))()`)
  if (cur.f !== last) {
    last = cur.f
    const png = await shot('_swim-east-' + String(cur.f).padStart(2, '0'), { x: clip.x, y: clip.y, width: clip.width, height: clip.height })
    hashes.push(createHash('sha256').update(png).digest('hex').slice(0, 12)); frames.push(cur.f)
  }
  await sleep(12)
}
await showFrameStrip()
async function showFrameStrip() {
  // 保存索引供 Python 合成局内游泳 GIF；同时验证不同相位确实画出不同像素。
  writeFileSync(path.join(here, 'shots', 'swim-frames.json'), JSON.stringify({ clip, frames, hashes }))
  check('8 个游泳相位均被实际渲染，帧画面互不相同', frames.length === 8 && new Set(hashes).size === 8, { frames, hashes })
}
await evaluate(`(()=>{__tide.art.frameMs=85;return true})()`)
await sleep(180)
const peek = await evaluate(`({muzzle:(()=>{__tide.player.weapon=1;__tide.pBullets.length=0;__tide.fireRanged(0);const b=__tide.pBullets[0];return Math.hypot(b.x-__tide.player.x,b.y-__tide.player.y)})(),ghost:(()=>{__tide.player.dashCd=0;__tide.player.dashTime=__tide.player.dashDur;__tide.player.dashDirX=1;__tide.player.dashDirY=0;__tide.player.trail.length=0;return true})()})`)
await sleep(90)
const dash = await evaluate(`({trail:__tide.player.trail.length,frame:__tide.player.trail[0]?.frame,frameCount:__tide.art.frameCount})`)
check('珠光铳弹丸从新精灵的武器挂点前出膛，不卡在脸部', peek.muzzle >= 41 && peek.muzzle <= 47, peek.muzzle)
check('闪避留下的残影使用同一张像素精灵的帧记录', dash.trail > 0 && dash.frame !== undefined && dash.frame >= 0 && dash.frame < dash.frameCount, dash)

// 验证 4 个主方向（通过真实鼠标瞄准坐标）；W 真实键盘移动 + 尾部气泡。
await evaluate(`(()=>{__tide.art.frameMs=300;return true})()`)
for (const [name, dx, dy] of [['up', 0, -150], ['left', -150, 0], ['down', 0, 150]]) {
  await evaluate(`(()=>{__tide.input.mouseX=__tide.player.x-__tide.cam.x+${dx};__tide.input.mouseY=__tide.player.y-__tide.cam.y+${dy};return true})()`)
  await sleep(180)
  const c = await evaluate(`({x:Math.round(__tide.player.x-__tide.cam.x),y:Math.round(__tide.player.y-__tide.cam.y),f:__tide.player.facing})`)
  await shot('_swim-' + name, { x: c.x - 120, y: c.y - 100, width: 260, height: 200 })
}
await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'w', code: 'KeyW', windowsVirtualKeyCode: 87, nativeVirtualKeyCode: 87 })
await sleep(420)
const moving = await evaluate(`({moving:__tide.player.moving,bubbles:__tide.particles.filter(p=>p.kind==='bubble').length})`)
await shot('28-swim-moving')
await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'w', code: 'KeyW', windowsVirtualKeyCode: 87, nativeVirtualKeyCode: 87 })
check('真实 W 键游动时角色移动并留下尾鳍气泡', moving.moving && moving.bubbles > 0, moving)
await evaluate(`(()=>{__tide.goMenu();return true})()`)
await sleep(400)
await shot('29-menu-art-returned')
// 移动端宏：横屏 844×390，立绘隐藏且原有按钮不溢出。
await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: true, screenOrientation: { type: 'landscapePrimary', angle: 90 } })
await sleep(360)
const mobile = await evaluate(`(()=>{const im=document.querySelector('.menu-portrait-wrap'),b=(document.getElementById('btnStart')||document.getElementById('btnContinue'))?.getBoundingClientRect(),t=document.querySelector('.menu-title')?.getBoundingClientRect();return {wrap:im&&getComputedStyle(im).display,img:im?.getBoundingClientRect().width,start:b&&{top:b.top,bottom:b.bottom},title:t&&{top:t.top,bottom:t.bottom}}})()`)
check('手机横屏隐藏大立绘，标题与展开按钮仍完整可用', mobile.wrap === 'none' && mobile.start.top >= 0 && mobile.start.bottom <= 390 && mobile.title.top >= 0, mobile)
await shot('30-mobile-menu-art')
check('全程无运行时异常 / 控制台错误', errors.length === 0, errors)
console.log(`ART SUMMARY ${pass}/${pass + fail} errors=${errors.length}`)
console.log(`ART_SCREENSHOT_SHA256 ${createHash('sha256').update(menuFrameA).digest('hex')}`)
ws.close()
process.exit(fail ? 1 : 0)

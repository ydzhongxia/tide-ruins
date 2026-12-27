// 开发调试：给当前专用 Edge 页面截图。node cdp-shot.mjs 输出.png [宽x高]
import { writeFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
const require = createRequire('C:/Users/21573/.dsh/profiles/desktop/')
const WebSocket = require('ws')
const port = Number(process.env.CDP_PORT || 9333)
const out = path.resolve(process.argv[2])
const [w, h] = (process.argv[3] || '1600x1000').split('x').map(Number)
const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
const p = list.find(x => x.type === 'page' && x.url.startsWith('file:'))
if (!p) throw new Error('no file page')
const ws = new WebSocket(p.webSocketDebuggerUrl)
await new Promise((r, j) => { ws.once('open', r); ws.once('error', j) })
let id = 0
const send = (method, params = {}) => new Promise((resolve, reject) => { const i = ++id; const fn = raw => { const m = JSON.parse(raw.toString()); if (m.id === i) { ws.off('message', fn); m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result) } }; ws.on('message', fn); ws.send(JSON.stringify({ id: i, method, params })) })
if (process.argv[4]) await send('Runtime.evaluate', { expression: process.argv[4], awaitPromise: true })
await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: Number(process.env.DPR || 1), mobile: false })
await new Promise(r => setTimeout(r, 350))
const { data } = await send('Page.captureScreenshot', { format: 'png' })
mkdirSync(path.dirname(out), { recursive: true })
writeFileSync(out, Buffer.from(data, 'base64'))
console.log('saved', out, w + 'x' + h)
ws.close()

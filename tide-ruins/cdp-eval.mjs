// 开发调试：在已打开的专用 Edge 页面求值。用法：node cdp-eval.mjs "表达式" [port]
import { createRequire } from 'node:module'
const require = createRequire('C:/Users/21573/.dsh/profiles/desktop/')
const WebSocket = require('ws')
const port = Number(process.argv[3] || 9333)
const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
const p = list.find(x => x.type === 'page' && x.url.startsWith('file:'))
if (!p) throw new Error('no file page')
const ws = new WebSocket(p.webSocketDebuggerUrl)
await new Promise((r, j) => { ws.once('open', r); ws.once('error', j) })
let id = 0
const res = await new Promise((resolve, reject) => {
  ws.on('message', raw => { const m = JSON.parse(raw.toString()); if (m.id === 1) resolve(m); })
  ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: process.argv[2], returnByValue: true, awaitPromise: true } }))
})
if (res.error) console.error(JSON.stringify(res.error))
else if (res.result?.exceptionDetails) console.error(res.result.exceptionDetails.exception?.description || JSON.stringify(res.result.exceptionDetails))
else console.log(typeof res.result?.result?.value === 'string' ? res.result.result.value : JSON.stringify(res.result?.result?.value, null, 2))
ws.close()

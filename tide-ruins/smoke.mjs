// Local smoke harness for Tide Ruins. Uses only Node built-ins + Edge CDP.
import { mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'
const require = createRequire('C:/Users/21573/.dsh/profiles/desktop/')
const WebSocket = require('ws')

const here = path.dirname(fileURLToPath(import.meta.url))
const port = 9333
const profile = path.join(here, '.edge-profile')
mkdirSync(path.join(here, 'shots'), { recursive: true })
const url = pathToFileURL(process.env.TIDE_TARGET || path.join(here, 'index.html')).href
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function getTarget() {
  for (let i = 0; i < 80; i++) {
    try { const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = list.find(x => x.type === 'page' && x.url.startsWith('file:')); if (p) return p } catch {}
    await sleep(200)
  }
  throw new Error('browser did not start; expected headless Edge on port ' + port)
}
try {
  const target = await getTarget()
  console.error('target', target.url, target.webSocketDebuggerUrl)
  const ws = new WebSocket(target.webSocketDebuggerUrl)
  ws.on('close', (code, reason) => console.error('WS CLOSE', code, String(reason)))
  ws.on('error', err => console.error('WS ERROR', err.message))
  await new Promise((res, rej) => { ws.once('open', res); ws.once('error', rej) })
  let id = 0; const pending = new Map(); const logs = []
  ws.on('message', raw => {
    const m = JSON.parse(raw.toString())
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result) }
    else if (m.method === 'Runtime.consoleAPICalled') logs.push(m.params.type + ': ' + m.params.args.map(a => a.value ?? a.description ?? '').join(' '))
    else if (m.method === 'Runtime.exceptionThrown') logs.push('EXCEPTION: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text))
    else if (m.method === 'Log.entryAdded') logs.push('LOG ' + m.params.entry.level + ': ' + m.params.entry.text + ' ' + (m.params.entry.url || ''))
  })
  const send = (method, params = {}) => new Promise((resolve, reject) => { const i = ++id; pending.set(i, { resolve, reject }); ws.send(JSON.stringify({ id: i, method, params })) })
  const evaluate = async expression => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails)); return r.result.value }
  const shot = async name => { const r = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(path.join(here, 'shots', name + '.png'), Buffer.from(r.data, 'base64')) }
  await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable'); await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 960, deviceScaleFactor: 1, mobile: false })
  await send('Page.reload', { ignoreCache: true })
  await sleep(350)
  for (let i = 0; i < 120; i++) {
    const ready = await evaluate(`({ready:document.readyState,tide:!!window.__tide,href:location.href,html:document.documentElement?.outerHTML.length||0})`)
    if (ready.tide) break
    if (i === 119) console.error('PAGE NEVER READY', ready)
    await sleep(150)
  }
  await sleep(300)
  const report = { logs }
  report.initial = await evaluate(`(()=>{const g=window.__tide; if(!g)return {missing:true,body:document.body.innerText.slice(0,300)}; const c=document.getElementById('game'); return {scene:g.state.scene, bgReady:g.bgReady, canvas:[c.width,c.height], menuTitle:document.querySelector('.menu-title')?.textContent, buttons:[...document.querySelectorAll('button')].map(b=>b.id||b.className), overflow:[document.documentElement.scrollWidth,document.documentElement.clientWidth,document.documentElement.scrollHeight,document.documentElement.clientHeight]}})()`)
  await shot('01-menu')
  writeFileSync(path.join(here, 'shots', 'smoke-report.json'), JSON.stringify(report, null, 2))
  console.log(JSON.stringify(report, null, 2))
  ws.close()
} finally {
  await sleep(200)
}

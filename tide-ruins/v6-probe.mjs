// 潮汐遗迹 v6 真实页面机制验收：用 Edge CDP 重载本地源码，直接驱动已导出的游戏接口。
// 用法：先启动带 9333 调试端口的专用 Edge，再 node tide-ruins/v5-probe.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.TIDE_CDP_PORT || 9333);
const targetPath = process.env.TIDE_TARGET ? path.resolve(process.env.TIDE_TARGET) : path.join(here, 'index.html');
const targetUrl = pathToFileURL(targetPath).href;
const pageScript = readFileSync(path.join(here, 'v6-probe-page.js'), 'utf8');

const tabs = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const pages = tabs.filter(t => t.type === 'page' && !t.url.startsWith('edge://'));
const target = pages.find(t => t.url.startsWith('file:')) || pages[0];
if (!target) throw new Error('没有可用的普通页面；请检查专用 Edge 的调试端口。');

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.addEventListener('open', resolve); ws.addEventListener('error', reject); });
let seq = 0;
const pending = new Map();
const pageErrors = [];
ws.addEventListener('message', e => {
  const msg = JSON.parse(e.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id); pending.delete(msg.id);
    msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
  } else if (msg.method === 'Runtime.exceptionThrown') {
    const d = msg.params.exceptionDetails;
    pageErrors.push(d.exception?.description || d.text || "Runtime exception");
  }
});
function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++seq; pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function evalValue(expression, awaitPromise = false) {
  const r = await send('Runtime.evaluate', { expression, awaitPromise, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text || 'evaluate failed');
  return r.result.value;
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

await send('Runtime.enable');
await send('Page.enable');
await evalValue('localStorage.clear(); "cleared"');
await send('Page.navigate', { url: targetUrl });
let ready = false;
for (let i = 0; i < 80; i++) {
  await sleep(150);
  try { ready = await evalValue('document.readyState === "complete" && !!window.__tide && !!window.__tide.state'); } catch (_) {}
  if (ready) break;
}
if (!ready) throw new Error('页面未在 12 秒内就绪');

let report;
try {
  report = await evalValue(pageScript, false);
} catch (e) {
  console.error('PROBE FATAL', e.message);
  ws.close();
  process.exit(2);
}
mkdirSync(path.join(here, 'shots'), { recursive: true });
const outPath = path.join(here, 'shots', 'v6-report.json');
writeFileSync(outPath, JSON.stringify({ ...report, pageErrors, target: targetPath }, null, 2));
for (const r of report.results) if (!r.pass) console.log('FAIL', r.name, '\n   ', r.detail);
console.log(`V6 REPORT ${report.passed}/${report.total} errors=${pageErrors.length} target=${targetPath}`);
for (const e of pageErrors) console.log('PAGE ERROR', e);
ws.close();
process.exit(report.passed === report.total && pageErrors.length === 0 ? 0 : 1);

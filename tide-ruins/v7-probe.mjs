// 潮汐遗迹 v7 真机探针：连接 9333 的 Edge，加载源码或 TIDE_TARGET 构建产物。
// 1) 页面探针验证 v7 规则/UI/刃鲨/架势；2) 真实鼠标点击选择珊瑚刃；3) 实际 WebAudio 验证进店只播一曲。
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.TIDE_CDP_PORT || 9333);
const targetPath = process.env.TIDE_TARGET ? path.resolve(process.env.TIDE_TARGET) : path.join(here, 'index.html');
const targetUrl = pathToFileURL(targetPath).href;
const pageScript = readFileSync(path.join(here, 'v7-probe-page.js'), 'utf8');
const sleep = ms => new Promise(r => setTimeout(r, ms));

const tabs = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const pages = tabs.filter(t => t.type === 'page' && !t.url.startsWith('edge://'));
const target = pages.find(t => t.url.startsWith('file:')) || pages[0];
if (!target) throw new Error('没有可用的普通页面；请检查专用 Edge 的调试端口。');

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.addEventListener('open', resolve); ws.addEventListener('error', reject); });
let seq = 0;
const pending = new Map(), pageErrors = [];
ws.addEventListener('message', e => {
  const msg = JSON.parse(e.data);
  if (msg.id && pending.has(msg.id)) { const { resolve, reject } = pending.get(msg.id); pending.delete(msg.id); msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result); }
  else if (msg.method === 'Runtime.exceptionThrown') { const d = msg.params.exceptionDetails; pageErrors.push(d.exception?.description || d.text || 'Runtime exception'); }
});
function send(method, params = {}) {
  return new Promise((resolve, reject) => { const id = ++seq; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); });
}
async function ev(expression) {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text || 'evaluate failed');
  return r.result.value;
}
const waitFor = async (expr, ms = 5000, step = 50) => { const start = Date.now(); while (Date.now() - start < ms) { if (await ev(expr)) return true; await sleep(step); } return false; };
const clickAt = async (x, y) => { await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 }); await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 }); };
const centerOf = async sel => ev(`(()=>{const el=document.querySelector(${JSON.stringify(sel)});if(!el)return null;el.scrollIntoView({block:'center'});const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,h:r.height}})()`);
const clickSel = async sel => { const c = await centerOf(sel); if (!c) throw new Error('缺少元素 ' + sel); await sleep(120); await clickAt(c.x, c.y); };

await send('Runtime.enable'); await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false });
await ev('localStorage.clear(); "cleared"');
await send('Page.navigate', { url: targetUrl });
if (!await waitFor('document.readyState === "complete" && !!window.__tide && !!window.__tide.state && !!window.__tide.artReady && __tide.v7ArtReady && __tide.merchantImageReady', 15000)) throw new Error('页面未在 15 秒内就绪');

let report;
try { report = await ev(pageScript); }
catch (e) { console.error('PROBE FATAL', e.message); ws.close(); process.exit(2); }

// 真实手势：页面探针之后清档重载，用鼠标点主菜单的「珊瑚刃」开局。
await ev('localStorage.clear(); location.reload(); "reloaded"');
if (!await waitFor('document.readyState === "complete" && !!window.__tide && __tide.state.scene === "menu" && __tide.v7ArtReady', 15000)) throw new Error('重载后主菜单未就绪');
await ev('localStorage.clear(); __tide.goMenu(); true');
if (!await waitFor('__tide.state.scene === "menu" && document.querySelectorAll(".v7-weapon-btn").length === 2', 4000)) throw new Error('清档后主菜单未出现双武器按钮');
await sleep(250);
await clickSel('#btnStartBlade');
const started = await waitFor('__tide.state.scene === "dive" && __tide.state.runWeapon === "blade" && __tide.player.weapon === 0', 3500);
report.results.push({ name: '真实鼠标点击主菜单「珊瑚刃」可开局，且局内固定为近战武器', pass: started, detail: JSON.stringify(await ev('({scene:__tide.state.scene,runWeapon:__tide.state.runWeapon,weapon:__tide.player.weapon,attack:__tide.player.weapon===0})')) });

// 真实 WebAudio：手势已解锁 AudioContext。等待背景曲解码，再进商店检查两个音轨互斥。
await waitFor('!!(__tide.sound.ac) && !!(__tide.abyssBgm && __tide.abyssBgm.buffer)', 9000);
await sleep(500);
const abyssBefore = await ev('(()=>{const T=__tide;return {ac:T.sound.ac?T.sound.ac.state:null,musicMode:T.musicMode,abyssSrc:!!(T.abyssBgm&&T.abyssBgm.src),abyssBuffer:!!(T.abyssBgm&&T.abyssBgm.buffer),shopSrc:!!(T.shopBgm&&T.shopBgm.src),shopBuffer:!!(T.shopBgm&&T.shopBgm.buffer),shopDur:T.shopBgm?T.shopBgm.duration:0,abyssGain:T.abyssBgm&&T.abyssBgm.gain?T.abyssBgm.gain.gain.value:0}})()');
report.results.push({ name: '真实点击后音频解锁，深海背景曲在播；进店前商船曲尚未播放', pass: abyssBefore.ac === 'running' && abyssBefore.musicMode === 'abyss' && abyssBefore.abyssSrc && abyssBefore.shopSrc === false, detail: JSON.stringify(abyssBefore) });

const opened = await ev('(()=>{const T=__tide;const ok=T.descendDive({force:true,nodeType:"shop"});const site=T.state.dive&&T.state.dive.sites.find(s=>s.kind==="shop");if(site)T.openShop(site);return {ok,scene:T.state.scene,mode:T.musicMode,shop:!!site}})()');
await waitFor('__tide.musicMode === "shop" && !!(__tide.shopBgm && __tide.shopBgm.src)', 7000);
await sleep(900);
const inShop = await ev('(()=>{const T=__tide;return {scene:T.state.scene,mode:T.musicMode,abyssSrc:!!(T.abyssBgm&&T.abyssBgm.src),shopSrc:!!(T.shopBgm&&T.shopBgm.src),shopBuffer:!!(T.shopBgm&&T.shopBgm.buffer),shopGain:T.shopBgm&&T.shopBgm.gain?T.shopBgm.gain.gain.value:0,shopDur:T.shopBgm?T.shopBgm.duration:0,shopStart:T.shopBgm?T.shopBgm.startCount:0}})()');
report.results.push({ name: '进入商店关闭背景曲，只播放 120 秒 MP3 商船曲（同时只有一个 source）', pass: opened.scene === 'shop' && opened.mode === 'shop' && inShop.mode === 'shop' && inShop.shopSrc && inShop.abyssSrc === false && inShop.shopGain > .10 && inShop.shopGain < .25 && Math.abs(inShop.shopDur - 120) < 1, detail: JSON.stringify({ opened, inShop }) });

await clickSel('#shopClose');
await waitFor('__tide.state.scene === "dive" && __tide.musicMode === "abyss" && !!(__tide.abyssBgm && __tide.abyssBgm.src)', 5000);
await sleep(1600);
const outShop = await ev('(()=>{const T=__tide;return {scene:T.state.scene,mode:T.musicMode,abyssSrc:!!(T.abyssBgm&&T.abyssBgm.src),shopSrc:!!(T.shopBgm&&T.shopBgm.src),abyssGain:T.abyssBgm&&T.abyssBgm.gain?T.abyssBgm.gain.gain.value:0}})()');
report.results.push({ name: '离开商店后商船曲停止，深海曲恢复；真实点击离开按钮生效', pass: outShop.scene === 'dive' && outShop.mode === 'abyss' && outShop.abyssSrc && outShop.shopSrc === false && outShop.abyssGain > .05, detail: JSON.stringify(outShop) });

const reopened = await ev('(()=>{const T=__tide;const site=T.state.dive&&T.state.dive.sites.find(s=>s.kind==="shop");if(site)T.openShop(site);return {scene:T.state.scene,mode:T.musicMode,shop:!!site}})()');
await waitFor('__tide.musicMode === "shop" && !!(__tide.shopBgm && __tide.shopBgm.src)', 4000);
await sleep(700);
const again = await ev('(()=>{const T=__tide;return {abyssSrc:!!(T.abyssBgm&&T.abyssBgm.src),shopSrc:!!(T.shopBgm&&T.shopBgm.src),shopGain:T.shopBgm&&T.shopBgm.gain?T.shopBgm.gain.gain.value:0,shopStart:T.shopBgm?T.shopBgm.startCount:0}})()');
report.results.push({ name: '再次进店不会叠加旧音轨：背景曲仍停、商船曲重新起一只', pass: reopened.scene === 'shop' && again.abyssSrc === false && again.shopSrc && again.shopStart >= 2, detail: JSON.stringify({ reopened, again }) });

await ev('document.getElementById("soundBtn").click(); true'); await sleep(650);
const muted = await ev('(()=>{const T=__tide;return {muted:T.sound.muted,shopGain:T.shopBgm&&T.shopBgm.gain?T.shopBgm.gain.gain.value:0}})()');
await ev('document.getElementById("soundBtn").click(); true'); await sleep(700);
const unmuted = await ev('(()=>{const T=__tide;return {muted:T.sound.muted,shopGain:T.shopBgm&&T.shopBgm.gain?T.shopBgm.gain.gain.value:0}})()');
report.results.push({ name: '静音开关同时作用于当前在播的商船曲，再点恢复', pass: muted.muted === true && muted.shopGain < .06 && unmuted.muted === false && unmuted.shopGain > .08, detail: JSON.stringify({ muted, unmuted }) });

await ev('__tide.closeShop(); true');
const passed = report.results.filter(x => x.pass).length, total = report.results.length, errors = pageErrors.length;
mkdirSync(path.join(here, 'shots'), { recursive: true });
writeFileSync(path.join(here, 'shots', 'v7-report.json'), JSON.stringify({ passed, total, errors, pageErrors, target: targetPath, results: report.results }, null, 2));
for (const r of report.results) if (!r.pass) console.log('FAIL', r.name, '\n   ', r.detail);
if (errors) for (const e of pageErrors) console.log('PAGE ERROR', e);
console.log(`V7 REPORT ${passed}/${total} errors=${errors} target=${targetPath}`);
ws.close();
process.exit(passed === total && errors === 0 ? 0 : 1);

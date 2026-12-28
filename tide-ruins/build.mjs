// 把 index.html + 角色/敌怪像素图数据 + game.js 合成一个可离线双击的单文件。
// 同一次构建也从同一份源码产出试验场；正式版不包含 lab 脚本、样式或存档转接。
// 用法：node tide-ruins/build.mjs
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const read = name => readFileSync(join(here, name), 'utf8');
const inlineCss = (document, href) => {
  const tag = `<link rel="stylesheet" href="${href}">`;
  if (!document.includes(tag)) throw new Error(`missing stylesheet link: ${tag}`);
  const css = read(href).replace(/^\uFEFF/, '');
  if (/<\/style/i.test(css)) throw new Error(`unsafe closing style sequence in ${href}`);
  return document.replace(tag, () => `<style data-source="${href}">\n${css}\n</style>`);
};
let html = read('index.html');
html = inlineCss(html, 'ui-theme.css');

 for (const src of ['assets/character-art.js', 'assets/oyster-art.js', 'assets/shrimp-art.js', 'assets/angler-art.js', 'assets/jelly-art.js', 'assets/crab-art.js', 'assets/crab-legs-art.js', 'assets/crab-shield-art.js', 'assets/crab-roar-art.js', 'assets/crab-slam-art.js', 'assets/abyss-bgm-art.js', 'assets/abyss-map-art.js', 'assets/abyss-decor-art.js', 'assets/card-frames-art.js', 'assets/v7-art.js', 'assets/v8-art.js', 'assets/shop-bgm-art.js', 'assets/merchant-art.js', 'game.js']) {
  const tag = `<script src="${src}"></script>`;
  if (!html.includes(tag)) throw new Error(`missing script tag: ${tag}`);
  const code = read(src).replace(/^\uFEFF/, '');
  if (/<\/script/i.test(code)) throw new Error(`unsafe closing script sequence in ${src}`);
  html = html.replace(tag, () => `<script>\n${code}\n</script>`);
}

if (/<script\s+src=/.test(html)) throw new Error('an external script reference was left behind');
if (/<link[^>]+rel=["']stylesheet["']/i.test(html)) throw new Error('an external stylesheet reference was left behind');

const out = resolve(here, '..', '潮汐遗迹.html');
const bytes = Buffer.from(html, 'utf8');
writeFileSync(out, bytes);
const sha256 = createHash('sha256').update(bytes).digest('hex').toUpperCase();
const desktop = join(homedir(), 'Desktop');
copyFileSync(out, join(desktop, '潮汐遗迹.html'));
console.log(`built ${out}`);
console.log(`${bytes.length} bytes  SHA-256 ${sha256}`);
console.log(`copied to ${desktop}`);
console.log('offline check: no external script references');

// ── 单位试验场：正式脚本原样内联，只加测试外壳与存档隔离前置。 ──
const inline = (html, src) => {
  const tag = `<script src="${src}"></script>`;
  if (!html.includes(tag)) throw new Error(`missing script tag: ${tag}`);
  const code = read(src).replace(/^\uFEFF/, '');
  if (/<\/script/i.test(code)) throw new Error(`unsafe closing script sequence in ${src}`);
  return html.replace(tag, () => `<script>\n${code}\n</script>`);
};
let labHtml = inlineCss(read('index.html'), 'ui-theme.css');
const style = read('lab.css');
if (/<\/style/i.test(style)) throw new Error('unsafe closing style sequence in lab.css');
if (labHtml.split('</head>').length !== 2) throw new Error('expected exactly one </head> in lab shell');
labHtml = labHtml.replace('</head>', () => `<style>\n${style}\n</style>\n</head>`);
const bootLab = `<script>\nwindow.__TIDE_LAB__ = ${JSON.stringify({ version: '1.0', mainHash: sha256, mainBytes: bytes.length })};\n${read('lab-preload.js').replace(/^\uFEFF/, '')}\n</script>`;
if (!labHtml.includes('<script src="assets/character-art.js"></script>')) throw new Error('lab: missing asset entry for preload');
labHtml = labHtml.replace('<script src="assets/character-art.js"></script>', () => `${bootLab}\n<script src="assets/character-art.js"></script>`);
 for (const src of ['assets/character-art.js', 'assets/oyster-art.js', 'assets/shrimp-art.js', 'assets/angler-art.js', 'assets/jelly-art.js', 'assets/crab-art.js', 'assets/crab-legs-art.js', 'assets/crab-shield-art.js', 'assets/crab-roar-art.js', 'assets/crab-slam-art.js', 'assets/abyss-bgm-art.js', 'assets/abyss-map-art.js', 'assets/abyss-decor-art.js', 'assets/card-frames-art.js', 'assets/v7-art.js', 'assets/v8-art.js', 'assets/shop-bgm-art.js', 'assets/merchant-art.js', 'game.js']) {
  labHtml = inline(labHtml, src);
}
const labCode = read('lab.js').replace(/^\uFEFF/, '');
if (/<\/script/i.test(labCode)) throw new Error('unsafe closing script sequence in lab.js');
if (labHtml.split('</body>').length !== 2) throw new Error('expected exactly one </body> in lab shell');
labHtml = labHtml.replace('</body>', () => `<script>\n${labCode}\n</script>\n</body>`);
if (/<script\s+src=/.test(labHtml)) throw new Error('lab: an external script reference was left behind');
if (/<link[^>]+rel=["']stylesheet["']/i.test(labHtml)) throw new Error('lab: an external stylesheet reference was left behind');
const labOut = resolve(here, '..', '潮汐遗迹-单位试验场.html');
const labBytes = Buffer.from(labHtml, 'utf8');
writeFileSync(labOut, labBytes);
const labSha = createHash('sha256').update(labBytes).digest('hex').toUpperCase();
copyFileSync(labOut, join(desktop, '潮汐遗迹-单位试验场.html'));
console.log(`built ${labOut}`);
console.log(`${labBytes.length} bytes  SHA-256 ${labSha}`);
console.log(`lab references main ${sha256.slice(0, 12)} · copied to ${desktop}`);

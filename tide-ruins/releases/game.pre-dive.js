/* 潮汐遗迹 · TIDE RUINS — 单文件深海动作肉鸽
 * 原生 Canvas 2D + DOM UI，无外部依赖。
 * 世界坐标单位为 CSS 像素；逻辑与绘制均在此闭包中。
 */
(() => {
'use strict';

const TAU = Math.PI * 2;
const $ = id => document.getElementById(id);
const canvas = $('game');
const ctx = canvas.getContext('2d');
const overlay = $('overlay');
const hud = $('hud');
const bossHud = $('bossHud');
const toastEl = $('toast');
const hurtEl = $('hurtFlash');
const soundBtn = $('soundBtn');
const pauseBtn = $('pauseBtn');
const WORLD = { w: 2320, h: 1540, pad: 64 };
const BEST_KEY = 'tideRuins.best.v1';
const SAVE_KEY = 'tideRuins.save.v1';
const SAVE_VERSION = 1;
const SAVE_SOUND_KEY = 'tideRuins.muted.v1';
/* 角色美术来自主人提供的两张设定图；assets/character-art.js 由 tools/make_character_art.py 生成。 */
const ART = window.TIDE_ART || null;
const ART_FRAME = (ART && ART.frame) || { w: 68, h: 46, count: 8 };
const art = { sheet: null, ready: false, frame: 0, frameMs: 85, frameCount: ART_FRAME.count };
if (ART && ART.sheet) {
  const sheetImage = new Image();
  sheetImage.onload = () => { art.sheet = sheetImage; art.ready = true; };
  sheetImage.src = ART.sheet;
}
/* 牡蛎卫兵：主人给的例图 → 像素底图 + 按弧长切片的奶白鞭臂；assets/oyster-art.js 由 tools/make_oyster_art.py 生成。 */
const OYSTER_ART = window.TIDE_ART_OYSTER || null;
const oart = { base: null, rig: null, baseReady: false, rigReady: false };
if (OYSTER_ART && OYSTER_ART.base && OYSTER_ART.rig) {
  let pending = 2;
  const done = () => { if (--pending === 0) { oart.ready = true; } };
  const baseImage = new Image();
  baseImage.onload = () => { oart.base = baseImage; oart.baseReady = true; done(); };
  baseImage.src = OYSTER_ART.base;
  const rigImage = new Image();
  rigImage.onload = () => { oart.rig = rigImage; oart.rigReady = true; done(); };
  rigImage.src = OYSTER_ART.rig;
}
const OYSTER_LASH = {
  total: 1.1, activeStart: 0.25, activeEnd: 0.68, reach: 128,
  rest: [ // 甩鞭驱动曲线：抬起蓄势 → 根骨先甩 → 过冲 → 顺着波峰收回
    [0, 0], [0.22, 0.58], [0.30, 0.58], [0.44, 2.10], [0.54, 2.62],
    [0.63, 2.34], [0.78, 0.78], [0.91, 0.12], [1, 0],
  ],
};
function oysterSmooth(a, b, v) {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}
function oysterDrive(v) {
  const keys = OYSTER_LASH.rest;
  for (let i = 1; i < keys.length; i++) {
    if (v <= keys[i][0]) {
      const t = (v - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]);
      // 前半程抬臂要缓，出鞭段要猛；在过冲附近自然减速。
      const e = i >= 3 && i <= 5 ? t * t * (3 - 2 * t) : t;
      return lerp(keys[i - 1][1], keys[i][1], e);
    }
  }
  return 0;
}
/** 纯函数：给定 0..1 挥鞭进度，返回每节骨头的绝对角、伸展倍率、关节点（逻辑像素，朝右为 0 弧度）。 */
function oysterPoseAt(u, wiggle = 0, seed = 0) {
  const info = OYSTER_ART && OYSTER_ART.rigInfo;
  if (!info) return null;
  u = clamp(u, 0, 1);
  const n = info.widths.length;
  // 根骨先动；越靠尖梢，动作越晚，形成一条沿手臂传播的波。
  const lag = 0.032, span = 1 - (n - 1) * lag;
  const angles = [], ext = [], joints = [[info.pivot[0], info.pivot[1]]];
  const rootRest = info.angles[0];
  let x = info.pivot[0], y = info.pivot[1];
  for (let i = 0; i < n; i++) {
    const v = clamp((u - i * lag) / span, 0, 1);
    const d = oysterDrive(v) * (u > 0 ? 1 : 0);
    // 出鞭时把原本卷在壳上的弧逐步抻直；收回时又恢复柔软的弯钩。
    const flat = oysterSmooth(0.55, 2.25, d);
    const sway = wiggle ? Math.sin(wiggle * 2.25 + i * 0.62 + seed) * 0.028 * (0.25 + i / Math.max(1, n - 1)) : 0;
    const ang = lerp(info.angles[i], rootRest, flat) + d + sway;
    const grow = oysterSmooth(0.42, 2.24, d);
    const len = info.widths[i] * (1 + 1.95 * grow);
    angles.push(ang); ext.push(len / info.widths[i]);
    x += Math.cos(ang) * len; y += Math.sin(ang) * len;
    joints.push([x, y]);
  }
  return { u, angles, ext, joints, pivot: info.pivot, tip: joints[joints.length - 1] };
}
function oysterPose(e) {
  if (!OYSTER_ART || !OYSTER_ART.rigInfo) return null;
  const active = e.lashT > 0;
  const u = active ? clamp(1 - e.lashT / OYSTER_LASH.total, 0, 1) : 0;
  return oysterPoseAt(u, e.age, e.id);
}
function distToSegmentSq(px, py, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay, l2 = vx * vx + vy * vy;
  const t = l2 > 0 ? clamp(((px - ax) * vx + (py - ay) * vy) / l2, 0, 1) : 0;
  const dx = px - (ax + vx * t), dy = py - (ay + vy * t);
  return dx * dx + dy * dy;
}

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const pick = arr => arr[(Math.random() * arr.length) | 0];
const sign = v => v < 0 ? -1 : 1;
const dist2 = (ax, ay, bx, by) => { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; };
const normAngle = a => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
const angleDiff = (a, b) => normAngle(a - b);
const round2 = n => Math.round(n * 100) / 100;

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function readJSON(key, fallback) {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch (_) { return fallback; }
}
function writeJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) {}
}

let VW = Math.max(320, window.innerWidth);
let VH = Math.max(320, window.innerHeight);
let DPR = 1;
function resize() {
  VW = Math.max(320, window.innerWidth);
  VH = Math.max(320, window.innerHeight);
  DPR = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(VW * DPR);
  canvas.height = Math.round(VH * DPR);
}
window.addEventListener('resize', resize);
resize();

/* ───────────────────────────── 音效（WebAudio 实时合成） ───────────────────────────── */
const Sound = {
  ac: null, master: null, muted: readJSON(SAVE_SOUND_KEY, false), last: {},
  init() {
    if (this.ac) { if (this.ac.state === 'suspended') this.ac.resume().catch(() => {}); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ac = new AC();
      this.master = this.ac.createGain();
      this.master.gain.value = 0.6;
      this.master.connect(this.ac.destination);
      this.noiseBuf = this.ac.createBuffer(1, this.ac.sampleRate * 0.4, this.ac.sampleRate);
      const ch = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
    } catch (_) { this.ac = null; }
  },
  throttle(key, ms) {
    const now = performance.now();
    if (this.last[key] && now - this.last[key] < ms) return false;
    this.last[key] = now; return true;
  },
  tone(freq, dur, type = 'sine', vol = 0.04, slide = 0, delay = 0) {
    if (!this.ac || this.muted) return;
    try {
      const t0 = this.ac.currentTime + delay;
      const osc = this.ac.createOscillator(); const g = this.ac.createGain();
      osc.type = type; osc.frequency.setValueAtTime(Math.max(24, freq), t0);
      if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(24, freq + slide), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + Math.min(0.018, dur * 0.25));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g); g.connect(this.master); osc.start(t0); osc.stop(t0 + dur + 0.025);
    } catch (_) {}
  },
  noise(dur = 0.08, vol = 0.025, freq = 1400, q = 0.8, delay = 0, slide = 0) {
    if (!this.ac || this.muted) return;
    try {
      const t0 = this.ac.currentTime + delay;
      const src = this.ac.createBufferSource(); src.buffer = this.noiseBuf;
      const flt = this.ac.createBiquadFilter(); flt.type = 'bandpass'; flt.frequency.setValueAtTime(freq, t0); flt.Q.value = q;
      if (slide) flt.frequency.exponentialRampToValueAtTime(Math.max(60, freq + slide), t0 + dur);
      const g = this.ac.createGain(); g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(flt); flt.connect(g); g.connect(this.master); src.start(t0); src.stop(t0 + dur + 0.03);
    } catch (_) {}
  },
  slash() { if (!this.throttle('slash', 70)) return; this.noise(0.11, 0.035, 2800, 0.7, 0, -1900); this.tone(460, 0.08, 'triangle', 0.02, -190); },
  shoot() { if (!this.throttle('shoot', 55)) return; this.tone(880, 0.065, 'sine', 0.024, 340); },
  hit() { if (!this.throttle('hit', 35)) return; this.tone(190, 0.055, 'triangle', 0.04, -85); this.noise(0.04, 0.018, 700, 1); },
  kill() { if (!this.throttle('kill', 50)) return; this.tone(330, 0.09, 'triangle', 0.032, 170); this.noise(0.12, 0.022, 520, 0.8, 0, -300); },
  hurt() { this.tone(170, 0.2, 'sawtooth', 0.045, -95); this.noise(0.16, 0.035, 380, 0.8, 0, -200); },
  dash() { this.tone(240, 0.16, 'sine', 0.036, 360); this.noise(0.13, 0.025, 900, 0.7, 0, 1300); },
  deflect() { this.throttle('deflect', 45) && this.tone(1320, 0.055, 'triangle', 0.018, 500); },
  pickup() { this.throttle('pickup', 80) && (this.tone(660, 0.075, 'sine', 0.03, 180), this.tone(990, 0.08, 'sine', 0.022, 120, 0.055)); },
  swap() { this.tone(420, 0.055, 'triangle', 0.026, 170); },
  enemyShoot() { if (this.throttle('eshoot', 90)) this.tone(260, 0.11, 'sine', 0.017, -90); },
  lashWind() { if (this.throttle('lashwind', 130)) { this.tone(150, 0.17, 'triangle', 0.018, 56); this.noise(0.16, 0.012, 520, 1.2, 0, 240); } },
  lashSwing() { if (this.throttle('lashswing', 90)) { this.noise(0.12, 0.032, 1150, 0.8, 0, 1550); this.tone(290, 0.085, 'triangle', 0.018, 210); } },
  bossRoar() { this.tone(95, 0.45, 'sawtooth', 0.045, -35); this.noise(0.35, 0.035, 210, 0.8, 0, 90); },
  reward() { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(f, 0.25, 'sine', 0.035, 0, i * 0.075)); },
  win() { [392, 523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => this.tone(f, 0.42, 'triangle', 0.035, 0, i * 0.11)); },
  lose() { [330, 293.66, 246.94, 196].forEach((f, i) => this.tone(f, 0.42, 'sine', 0.035, -12, i * 0.16)); }
};
soundBtn.classList.toggle('muted', Sound.muted);
soundBtn.textContent = Sound.muted ? '×♪' : '♪';

/* ───────────────────────────── 全局状态 ───────────────────────────── */
const state = {
  scene: 'menu', paused: false, time: 0, runTime: 0, roomTime: 0, depth: 1,
  kills: 0, battles: 0, seed: 1, rng: mulberry32(1), clearing: false, clearTimer: 0,
  shake: 0, flash: 0, toastTimer: 0, rewardChoices: [], rewardKey: '', hitStop: 0,
  best: readJSON(BEST_KEY, null), soundHint: false, lastTime: 0, hurtOverlay: 0,
  map: null, battleKind: 'battle', rewardContext: null, confirmNew: false, sonarMode: false,
};
const cam = { x: 0, y: 0 };
let shakeX = 0, shakeY = 0;

const player = {
  x: WORLD.w / 2, y: WORLD.h * 0.64, r: 19, hp: 100, maxHp: 100, speed: 295,
  facing: 0, weapon: 0, attackCd: 0, fireCd: 0, dashCd: 0, dashMax: 1.05,
  dashTime: 0, dashDur: 0.17, dashDirX: 1, dashDirY: 0, invuln: 0, hurtFlash: 0,
  hitFlash: 0, upgrades: {}, stats: {}, trail: [], dashHit: new Set(), moving: false,
};

let enemies = [], pBullets = [], eBullets = [], particles = [], floatTexts = [], slashes = [], pickups = [];
let boss = null, nextId = 1;

const input = {
  keys: new Set(), mouseX: VW / 2, mouseY: VH / 2, mouseDown: false,
  touchMoveX: 0, touchMoveY: 0, touchAttack: false, usingTouch: false,
  joyId: null, joyOX: 0, joyOY: 0,
};

/* ───────────────────────────── 潮汐刻印 / 祝福 ───────────────────────────── */
const RARITY_LABEL = ['普通潮印', '稀有潮印', '史诗潮印', '大潮印'];
const RARITY_CLASS = ['common', 'rare', 'epic', 'relic'];
const BOONS = [
  { id: 'maxhp', name: '潮涌之心', glyph: '心', rarity: 1, max: 3, desc: '最大生命 +25，并立刻回复 25 点生命。' },
  { id: 'damage', name: '深渊回响', glyph: '潮', rarity: 1, max: 5, desc: '所有武器的伤害 +12%。' },
  { id: 'melee', name: '绯珊瑚之怒', glyph: '刃', rarity: 0, max: 4, desc: '珊瑚刃的斩击伤害 +25%。' },
  { id: 'ranged', name: '鮟鱇灯芯', glyph: '珠', rarity: 0, max: 4, desc: '珠光铳的弹丸伤害 +25%。' },
  { id: 'firerate', name: '连珠', glyph: '疾', rarity: 1, max: 4, desc: '珠光铳的射击间隔 -15%。' },
  { id: 'speed', name: '快鳍', glyph: '鳍', rarity: 0, max: 3, desc: '游动速度 +8%。' },
  { id: 'dashcd', name: '逆潮', glyph: '汐', rarity: 1, max: 3, desc: '闪避的冷却时间 -15%。' },
  { id: 'armor', name: '珍珠甲', glyph: '甲', rarity: 1, max: 3, desc: '受到的伤害 -10%。' },
  { id: 'killheal', name: '潮生', glyph: '生', rarity: 2, max: 3, desc: '每击败一个敌人，回复 2 点生命。' },
  { id: 'dashdmg', name: '破浪', glyph: '浪', rarity: 2, max: 3, desc: '闪避穿过敌人时造成 26 点伤害；每次闪避对同一敌人只触发一次。' },
  { id: 'multishot', name: '分潮', glyph: '分', rarity: 2, max: 2, desc: '珠光铳每次额外射出 1 枚弹丸。' },
  { id: 'pierce', name: '穿萤', glyph: '穿', rarity: 1, max: 2, desc: '珠光铳的弹丸额外贯穿 1 个敌人。' },
  { id: 'crit', name: '海妖之眼', glyph: '瞳', rarity: 1, max: 3, desc: '暴击率 +10%；暴击造成 1.7 倍伤害。' },
  { id: 'regen', name: '回春潮', glyph: '愈', rarity: 2, max: 2, desc: '每净化一个房间，回复 15 点生命。' },
];
/** 藏在潮底遗珍里的「大潮印」：不进普通三选一池，单枚更强、各有明确流派。 */
const RELIC_BOONS = [
  { id: 'crown', name: '万古潮冠', glyph: '冠', rarity: 3, max: 2, desc: '最大生命 +30，并立刻回复 30 点生命；所有伤害 +25%，受到的伤害 -8%。' },
  { id: 'whirl', name: '不灭漩心', glyph: '漩', rarity: 3, max: 2, desc: '游动速度 +12%，闪避冷却 -30%；闪避穿身的破浪伤害 +30。' },
  { id: 'mirror', name: '千面潮镜', glyph: '镜', rarity: 3, max: 2, desc: '珠光铳额外 +1 枚弹丸、额外贯穿 1 个敌人，且弹丸伤害 +30%。' },
  { id: 'star', name: '长明灯魄', glyph: '星', rarity: 3, max: 2, desc: '暴击率 +18%；每击败一个敌人，额外回复 3 点生命。' },
  { id: 'melody', name: '鲸歌回响', glyph: '歌', rarity: 3, max: 2, desc: '珠光铳的射击间隔 -18%；每清空一个房间，回复 12 点生命。' },
];
const ALL_BOONS = BOONS.concat(RELIC_BOONS);
const BOON_BY_ID = Object.fromEntries(ALL_BOONS.map(b => [b.id, b]));
const NORMAL_BY_ID = Object.fromEntries(BOONS.map(b => [b.id, b]));
const RELIC_BY_ID = Object.fromEntries(RELIC_BOONS.map(b => [b.id, b]));

function recomputeStats() {
  const u = player.upgrades;
  const n = id => u[id] || 0;
  player.maxHp = 100 + 25 * n('maxhp') + 30 * n('crown');
  player.speed = 295 * (1 + 0.08 * n('speed') + 0.12 * n('whirl'));
  player.dashMax = 1.05 * Math.pow(0.85, n('dashcd')) * Math.pow(0.70, n('whirl'));
  player.stats = {
    damage: 1 + 0.12 * n('damage') + 0.25 * n('crown'),
    melee: 1 + 0.25 * n('melee'),
    ranged: 1 + 0.25 * n('ranged') + 0.30 * n('mirror'),
    fireRate: Math.pow(0.85, n('firerate')) * Math.pow(0.82, n('melody')),
    armor: Math.min(0.5, 0.10 * n('armor') + 0.08 * n('crown')),
    killHeal: 2 * n('killheal') + 3 * n('star'),
    dashDamage: 26 * n('dashdmg') + 30 * n('whirl'),
    multishot: n('multishot') + n('mirror'),
    pierce: n('pierce') + n('mirror'),
    crit: 0.05 + 0.10 * n('crit') + 0.18 * n('star'),
    regen: 15 * n('regen') + 12 * n('melody'),
  };
}

function resetPlayer() {
  player.upgrades = {};
  recomputeStats();
  player.maxHp = 100; player.hp = 100; player.baseSpeed = 295; player.speed = 295;
  player.facing = 0; player.weapon = 0; player.attackCd = 0; player.fireCd = 0;
  player.dashCd = 0; player.dashMax = 1.05; player.dashTime = 0; player.invuln = 0;
  player.hurtFlash = 0; player.hitFlash = 0; player.trail = []; player.dashHit.clear();
}

/* ───────────────────────────── 本机自动存档 ───────────────────────────── */
function clearSavedRun() {
  try { localStorage.removeItem(SAVE_KEY); } catch (_) {}
}

function loadSave() {
  const raw = readJSON(SAVE_KEY, null);
  if (!raw || raw.version !== SAVE_VERSION) return null;
  if (!['map', 'reward', 'combat'].includes(raw.scene)) return null;
  if (!Number.isInteger(raw.depth) || raw.depth < 1 || raw.depth > 8) return null;
  if (!Number.isFinite(raw.seed) || !Number.isFinite(raw.runTime) || raw.runTime < 0 || !Number.isFinite(raw.kills) || raw.kills < 0) return null;
  // 旧存档还没有战绩字段：从零场战潮开始；恶意或损坏的负数/小数不接收。
  if (raw.battles === undefined) raw.battles = 0;
  else if (!Number.isInteger(raw.battles) || raw.battles < 0) return null;
  if (!raw.player || !Number.isFinite(raw.player.hp) || raw.player.hp <= 0) return null;
  const m = raw.map;
  if (!m || m.depth !== raw.depth || m.nodes?.length !== 24 || !Array.isArray(m.edges) || !Array.isArray(m.routeEdges) || !Array.isArray(m.trail) || !Array.isArray(m.log)) return null;
  if (![m.current, m.startId, m.endId].every(n => Number.isInteger(n) && n >= 0 && n < 24)) return null;
  if (!m.nodes.every((n, i) => n && n.id === i && Number.isInteger(n.row) && Number.isInteger(n.col) && MAP_NODE_META[n.type])) return null;
  if (!m.edges.every(([a, b]) => Number.isInteger(a) && Number.isInteger(b) && a >= 0 && a < 24 && b >= 0 && b < 24 && a !== b)) return null;
  if (m.pending && (!['event', 'rest', 'exit'].includes(m.pending.kind) || !m.nodes[m.pending.nodeId])) return null;
  // 轻雾存档：旧版（尚无 known/sonar）的进行中航图也能接着走；损坏的字段则拒绝。
  if (m.sonar === undefined) m.sonar = SONAR_START;
  else if (!Number.isInteger(m.sonar) || m.sonar < 0 || m.sonar > SONAR_MAX) return null;
  for (const n of m.nodes) {
    if (n.known === undefined) {
      const start = m.nodes[m.startId];
      n.known = n.visited || n.id === m.startId || n.id === m.endId
        || Math.max(Math.abs(n.row - start.row), Math.abs(n.col - start.col)) <= 2
        || mapNeighbors(m, n.id).some(id => m.nodes[id].visited);
    } else if (typeof n.known !== 'boolean') return null;
    if (n.echo === undefined || n.echo === null) n.echo = null;
    else if (!Number.isInteger(n.echo) || n.echo < 0 || n.echo >= ECHO_META.length) return null;
    if (n.known) n.echo = null;
  }
  if (m.relicId === undefined) m.relicId = m.nodes.find(n => n.type === 'relic')?.id ?? null;
  else if (m.relicId !== null && (!Number.isInteger(m.relicId) || m.nodes[m.relicId]?.type !== 'relic')) return null;
  refreshEchoHints(m);
  const upgrades = {};
  for (const b of ALL_BOONS) {
    const n = raw.player.upgrades?.[b.id];
    if (Number.isInteger(n) && n > 0) upgrades[b.id] = Math.min(b.max, n);
  }
  raw.player.upgrades = upgrades;
  raw.player.weapon = raw.player.weapon === 1 ? 1 : 0;
  raw.battleKind = ['battle', 'elite', 'boss'].includes(raw.battleKind) ? raw.battleKind : 'battle';
  const rewardPool = raw.rewardContext?.type === 'relic' ? RELIC_BY_ID : NORMAL_BY_ID;
  const savedChoicesValid = Array.isArray(raw.rewardChoices) && raw.rewardChoices.length === 3
    && new Set(raw.rewardChoices).size === 3 && raw.rewardChoices.every(id => typeof id === 'string' && rewardPool[id]);
  raw.rewardChoices = savedChoicesValid ? raw.rewardChoices : [];
  if (raw.scene === 'reward') {
    if (!raw.rewardChoices.length || !raw.rewardContext || !['battle', 'treasure', 'restBoon', 'relic'].includes(raw.rewardContext.type)) return null;
  }
  raw.rewardContext = raw.rewardContext ? { type: raw.rewardContext.type, kind: raw.rewardContext.kind, nodeId: raw.rewardContext.nodeId } : null;
  return raw;
}

/** scene: 'map' 航图/事件/休憩；'combat' 从本场作战的开端继续；'reward' 保留本次三选一。 */
function saveRun(scene) {
  if (!state.map || !['map', 'reward', 'combat'].includes(scene)) return false;
  if ((scene === 'map' && state.scene !== 'map') || (scene === 'reward' && state.scene !== 'reward') || (scene === 'combat' && state.scene !== 'playing')) return false;
  const data = {
    version: SAVE_VERSION, savedAt: Date.now(), scene,
    depth: state.depth, seed: state.seed >>> 0, runTime: round2(state.runTime), kills: state.kills, battles: state.battles,
    battleKind: state.battleKind,
    rewardContext: state.rewardContext ? { type: state.rewardContext.type, kind: state.rewardContext.kind, nodeId: state.rewardContext.nodeId } : null,
    rewardChoices: scene === 'reward' ? state.rewardChoices.map(b => b.id) : [],
    player: { upgrades: { ...player.upgrades }, hp: round2(player.hp), weapon: player.weapon },
    map: JSON.parse(JSON.stringify(state.map)),
  };
  writeJSON(SAVE_KEY, data);
  return true;
}

function continueRun() {
  const save = loadSave();
  if (!save) { renderMenu(); return false; }
  Sound.init();
  state.confirmNew = false;
  enemies.length = 0; pBullets.length = 0; eBullets.length = 0; particles.length = 0; floatTexts.length = 0; slashes.length = 0; pickups.length = 0; boss = null;
  resetPlayer();
  player.upgrades = { ...save.player.upgrades };
  recomputeStats();
  player.hp = clamp(save.player.hp, 1, player.maxHp);
  player.weapon = save.player.weapon;
  Object.assign(state, {
    seed: save.seed >>> 0, depth: save.depth, kills: save.kills, battles: save.battles, runTime: save.runTime,
    battleKind: save.battleKind, map: save.map, rewardContext: save.rewardContext,
    rewardChoices: [], paused: false, clearing: false, clearTimer: 0, flash: 0, shake: 0, hitStop: 0, hurtOverlay: 0,
  });
  state.sonarMode = false;
  input.mouseDown = false; input.touchAttack = false; input.keys.clear(); resetJoy();
  pauseBtn.textContent = 'Ⅱ'; hurtEl.style.opacity = '0';
  if (save.scene === 'combat') {
    startRoom(save.depth, save.battleKind);
    showToast(`已读取存档 · 从第${CN_NUM[save.depth]}层本场作战的开端继续`);
    return true;
  }
  if (save.scene === 'reward') {
    state.scene = 'reward';
    state.rewardChoices = save.rewardChoices.map(id => BOON_BY_ID[id]).filter(Boolean);
    if (!state.rewardChoices.length) return false;
    hud.classList.add('hidden'); bossHud.classList.add('hidden'); overlay.innerHTML = '';
    refreshTouchUI(); Sound.reward(); renderReward(); saveRun('reward');
    return true;
  }
  state.battleKind = 'battle'; state.rewardContext = null;
  resumeMap();
  showToast(`已读取存档 · 第${CN_NUM[save.depth]}层，航图还在原处等你`);
  return true;
}

/* ───────────────────────────── 粒子、浮字与掉落 ───────────────────────────── */
function burst(x, y, color, count = 10, speed = 190, life = 0.5, size = 3, kind = 'dot') {
  for (let i = 0; i < count; i++) {
    const a = rand(TAU), s = rand(0.25, 1) * speed;
    particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.55, 1) * life, maxLife: life, size: rand(0.55, 1.3) * size, color, kind, drag: kind === 'bubble' ? 1.8 : 3.1, rise: kind === 'bubble' ? rand(30, 78) : 0 });
  }
}
function ripple(x, y, color, r0 = 14, grow = 220, life = 0.36, width = 2) {
  particles.push({ kind: 'ring', x, y, r: r0, grow, life, maxLife: life, color, width });
}
function addText(x, y, text, color = '#ffffff', size = 16) {
  floatTexts.push({ x: x + rand(-4, 4), y, text: String(text), color, size, life: 0.7, maxLife: 0.7, vy: -62 });
  if (floatTexts.length > 70) floatTexts.splice(0, floatTexts.length - 70);
}
function emitTrail(x, y, vx = 0, vy = 0) {
  particles.push({ kind: 'bubble', x: x + rand(-5, 5), y: y + rand(-5, 5), vx: vx * 0.1 + rand(-16, 16), vy: vy * 0.1 + rand(-18, 6), life: rand(.28, .55), maxLife: .55, size: rand(1.2, 3.6), color: '#9df6ff', drag: 1.8, rise: -24 });
}
function spawnPickup(x, y, value, kind = 'heal') {
  pickups.push({ x, y, vx: rand(-85, 85), vy: rand(-85, 85), r: 10, value, kind, age: 0, dead: false });
}
function healPlayer(amount, quiet = false) {
  if (amount <= 0) return;
  const before = player.hp;
  player.hp = Math.min(player.maxHp, player.hp + amount);
  if (player.hp > before + 0.1 && !quiet) addText(player.x, player.y - 30, '+' + Math.round(player.hp - before), '#88ffd1', 16);
}

/* ───────────────────────────── 敌人定义 ───────────────────────────── */
const ENEMY_SPECS = {
  oyster: { name: '牡蛎卫兵', r: 31, hp: 46, speed: 94, damage: 11, color: '#ff9a82' },
  shrimp: { name: '棘尾虾', r: 16, hp: 27, speed: 174, damage: 8, color: '#ffac79' },
  jelly: { name: '墨汁水母', r: 20, hp: 34, speed: 82, damage: 9, color: '#b591ff' },
  angler: { name: '灯鮟鱇', r: 25, hp: 64, speed: 86, damage: 15, color: '#ffd372' },
  crab: { name: '渊底巨螯', r: 68, hp: 880, speed: 76, damage: 20, color: '#ff7c78' },
};
const DEPTH_META = [
  { name: '微光回廊', sub: '浅海遗迹 · 潮光尚温' },
  { name: '珊瑚井', sub: '潮声在井壁间回荡' },
  { name: '潮声墓道', sub: '有什么东西在暗处呼吸' },
  { name: '蓝洞沉阶', sub: '一步步滑向更深的蓝' },
  { name: '遗失祭坛', sub: '旧日的供奉者仍未安息' },
  { name: '无光珊瑚林', sub: '只有生物光记得来路' },
  { name: '深渊潮眼', sub: '潮水在此处失去方向' },
  { name: '渊底王座', sub: '渊底巨螯正等着你' },
];

/** 战潮：只按已经打赢的作战场次成长；每场敌人更硬、更疼，30 场封顶。 */
function battleHeat(battles = state.battles) {
  const count = Number.isFinite(battles) ? Math.max(0, Math.floor(battles)) : 0;
  const stacks = Math.min(30, count);
  return { battles: count, stacks, hpScale: 1 + .05 * stacks, damageScale: 1 + .025 * stacks, hpPct: stacks * 5, damagePct: stacks * 2.5 };
}

/** 每次踏入守卫格会出几只：较旧版多两只起手，随层数、胜场与精锐身份增多，至多 16 只。 */
function encounterCount(depth, kind = 'battle', battles = state.battles) {
  const wins = Number.isFinite(battles) ? Math.max(0, Math.floor(battles)) : 0;
  const base = Math.min(16, 6 + Math.max(0, Math.floor(depth) - 1) + Math.min(4, Math.floor(wins / 3)) + (kind === 'elite' ? 1 : 0));
  return base;
}

/** 纯函数：把步相/移动混合度变成牡蛎的左右摇摆与轻跳；不加外露的脚，甩鞭时立刻稳住壳身。 */
function enemyGaitLook(e) {
  const blend = e.type === 'oyster' && e.lashT > 0 ? 0 : clamp(e.moveBlend || 0, 0, 1);
  const phase = e.gaitPhase || 0;
  const wave = Math.sin(phase);
  return {
    blend, phase, wave,
    rock: wave * .09 * blend,
    hop: -Math.abs(wave) * 3 * blend,
  };
}

function makeEnemy(type, x, y, elite = false) {
  const spec = ENEMY_SPECS[type];
  const depth = state.depth;
  const hpScale = 1 + 0.155 * (depth - 1);
  const dmgScale = 1 + 0.068 * (depth - 1);
  const heat = battleHeat(state.battles);
  const isBoss = type === 'crab';
  let hp = (isBoss ? 880 : spec.hp * hpScale) * heat.hpScale;
  let dmg = (isBoss ? 20 : spec.damage) * dmgScale * heat.damageScale;
  let r = spec.r, speed = spec.speed;
  if (elite && !isBoss) { hp *= 2.3; dmg *= 1.28; r *= 1.27; speed *= 0.92; }
  const e = {
    id: nextId++, type, x, y, r, hp: Math.round(hp), maxHp: Math.round(hp), speed, damage: dmg,
    elite: elite && !isBoss, isBoss, age: rand(0, 8), facing: rand(TAU), hitFlash: 0, dead: false,
    kx: 0, ky: 0, contactCd: rand(0.3, 0.9), shootCd: rand(0.9, 2.0), chargeCd: rand(1.1, 2.0),
    stateT: 0, mode: 'idle', dirX: 0, dirY: 0, chargeDirX: 0, chargeDirY: 0, pattern: 0,
    strafeDir: Math.random() < 0.5 ? -1 : 1, spawnT: 0.85 + rand(0, 0.35), summonCd: 5.2, phaseTwo: false,
    lashT: 0, lashCd: type === 'oyster' ? rand(0.55, 1.15) : 0, lashAim: 0, lashHit: false, lashWarned: false,
    lashSwingCued: false, lashInit: true, gaitPhase: rand(0, TAU), moveBlend: 0,
  };
  if (isBoss) { e.spawnT = 1.25; e.hp = e.maxHp = Math.round(880 * heat.hpScale); }
  return e;
}

function pickWeighted(weights) {
  const total = weights.reduce((a, b) => a + b, 0);
  let r = state.rng() * total;
  for (let i = 0; i < weights.length; i++) { r -= weights[i]; if (r <= 0) return i; }
  return weights.length - 1;
}

function generateEncounter(depth, kind = 'battle') {
  if (depth >= 8 || kind === 'boss') {
    // 巨螯从王座上方斜斜压下来：留在初始视野里，给玩家看清它的时间
    const b = makeEnemy('crab', WORLD.w / 2 + 320, WORLD.h * 0.64 - 258, false);
    boss = b; return [b];
  }
  const count = encounterCount(depth, kind);
  const tables = {
    1: [1, 0, 0, 0],
    2: [0.58, 0.42, 0, 0],
    3: [0.38, 0.28, 0.34, 0],
    4: [0.28, 0.28, 0.28, 0.16],
    5: [0.23, 0.23, 0.26, 0.28],
    6: [0.20, 0.22, 0.24, 0.34],
    7: [0.18, 0.22, 0.24, 0.36],
  };
  const order = ['oyster', 'shrimp', 'jelly', 'angler'];
  const types = [];
  for (let i = 0; i < count; i++) types.push(order[pickWeighted(tables[depth] || tables[7])]);
  let eliteCount = { 3: 1, 5: 1, 6: 1, 7: 2 }[depth] || 0;
  if (kind === 'elite') eliteCount = Math.max(1, eliteCount);
  const eliteIdx = new Set();
  while (eliteIdx.size < Math.min(eliteCount, count)) eliteIdx.add((state.rng() * count) | 0);
  const result = [];
  const start = { x: WORLD.w / 2, y: WORLD.h * 0.64 };
  for (let i = 0; i < count; i++) {
    let x = start.x + 300, y = start.y - 260, ok = false;
    // 围成一圈自深处游来，而不是撒在看不到的角落里等玩家找
    for (let tr = 0; tr < 80; tr++) {
      const angle = (i / count) * TAU + rand(-0.28, 0.28) + (tr ? rand(-0.35, 0.35) : 0);
      const ring = (i % 2 === 0 ? rand(258, 335) : rand(350, 470)) + Math.min(tr, 5) * 14;
      x = clamp(start.x + Math.cos(angle) * ring / 0.86, 160, WORLD.w - 160);
      y = clamp(start.y + Math.sin(angle) * ring * 0.84, 150, WORLD.h - 150);
      if (dist2(x, y, start.x, start.y) < 225 * 225) continue;
      let good = true;
      for (const other of result) if (dist2(x, y, other.x, other.y) < 92 * 92) { good = false; break; }
      if (good) { ok = true; break; }
    }
    if (!ok) { x = start.x + Math.cos(i * TAU / count) * (300 + (i % 2) * 70); y = start.y + Math.sin(i * TAU / count) * (250 + (i % 2) * 55); }
    const e = makeEnemy(types[i], x, y, eliteIdx.has(i));
    result.push(e);
  }
  return result;
}

/* ───────────────────────────── 伤害、死亡与结算 ───────────────────────────── */
function damageEnemy(e, baseDamage, kx = 0, ky = 0, opts = {}) {
  if (!e || e.dead || e.spawnT > 0.28) return false;
  let crit = false;
  if (opts.canCrit !== false && Math.random() < player.stats.crit) crit = true;
  let dmg = Math.max(1, Math.round(baseDamage * (crit ? 1.7 : 1)));
  e.hp -= dmg;
  e.hitFlash = 0.12;
  if (!e.isBoss) {
    const resist = e.elite ? 0.48 : 1;
    e.kx += kx * resist; e.ky += ky * resist;
  }
  addText(e.x + rand(-9, 9), e.y - e.r - (e.isBoss ? 14 : 5), dmg, crit ? '#ffe393' : '#f3feff', crit ? 23 : 15.5);
  if (crit) addText(e.x, e.y - e.r - 30, '会心', '#ffd277', 12);
  burst(e.x + (kx ? -sign(kx) * e.r * 0.3 : 0), e.y + (ky ? -sign(ky) * e.r * 0.3 : 0), crit ? '#ffe4a1' : '#c5fbff', crit ? 8 : 5, 240, 0.28, 2.5, 'spark');
  state.shake = Math.max(state.shake, crit ? 5 : 2.5);
  Sound.hit();
  if (e.hp <= 0) killEnemy(e);
  return true;
}

function killEnemy(e) {
  if (e.dead) return;
  e.dead = true; e.hp = 0;
  state.kills += 1;
  const big = e.isBoss || e.elite;
  const col = e.isBoss ? '#ffb48a' : e.elite ? '#ffe08e' : (ENEMY_SPECS[e.type].color || '#9df5ff');
  burst(e.x, e.y, col, e.isBoss ? 70 : big ? 30 : 17, e.isBoss ? 440 : big ? 300 : 230, e.isBoss ? 1.05 : 0.64, e.isBoss ? 5 : 3.5, 'spark');
  burst(e.x, e.y, '#aef7ff', e.isBoss ? 36 : big ? 15 : 8, e.isBoss ? 270 : 160, 0.8, 4.2, 'bubble');
  ripple(e.x, e.y, col, e.r * 0.6, e.isBoss ? 520 : big ? 340 : 220, e.isBoss ? 0.9 : 0.5, e.isBoss ? 3 : 2);
  state.shake = Math.max(state.shake, e.isBoss ? 24 : e.elite ? 10 : 5.5);
  Sound.kill();
  if (player.stats.killHeal > 0) healPlayer(player.stats.killHeal);
  if (!e.isBoss) {
    let drops = e.elite ? 2 : (Math.random() < (player.hp / player.maxHp < 0.45 ? 0.17 : 0.085) ? 1 : 0);
    for (let i = 0; i < drops; i++) spawnPickup(e.x + rand(-20, 20), e.y + rand(-20, 20), e.elite ? 24 : 12);
  } else {
    state.bossDead = true;
    boss = null;
    Sound.bossRoar();
    state.flash = 0.55;
    for (let i = 0; i < 4; i++) ripple(e.x + rand(-80, 80), e.y + rand(-60, 60), '#ffe1a1', 20, 450 + i * 90, 1.1 + i * .14, 2.5);
  }
  if (!state.clearing && enemies.every(en => en.dead)) {
    state.clearing = true;
    state.clearTimer = e.isBoss ? 1.7 : 0.7;
  }
}

function hurtPlayer(rawDamage, sourceX = player.x, sourceY = player.y) {
  if (state.scene !== 'playing' || state.paused) return false;
  if (player.invuln > 0 || player.dashTime > 0) return false;
  const dmg = Math.max(1, Math.round(rawDamage * (1 - player.stats.armor)));
  player.hp -= dmg;
  player.invuln = 0.82; player.hurtFlash = 0.3; player.hitFlash = 0.16;
  state.shake = Math.max(state.shake, 12); state.hurtOverlay = 1;
  const a = Math.atan2(player.y - sourceY, player.x - sourceX);
  player.x = clamp(player.x + Math.cos(a) * 16, WORLD.pad, WORLD.w - WORLD.pad);
  player.y = clamp(player.y + Math.sin(a) * 16, WORLD.pad, WORLD.h - WORLD.pad);
  addText(player.x, player.y - 32, '-' + dmg, '#ff9692', 19);
  burst(player.x, player.y, '#ff8d88', 10, 240, .42, 3, 'spark');
  Sound.hurt();
  if (player.hp <= 0) { player.hp = 0; finishRun(false); }
  return true;
}

function applyBoon(id) {
  const b = BOON_BY_ID[id]; if (!b) return;
  player.upgrades[id] = (player.upgrades[id] || 0) + 1;
  recomputeStats();
  if (id === 'maxhp') healPlayer(25);
  else if (id === 'crown') healPlayer(30);
}

function rollBoons(count = 3) {
  const pool = BOONS.filter(b => b.rarity < 3 && (player.upgrades[b.id] || 0) < b.max);
  const out = [];
  while (out.length < count && pool.length) {
    const weights = pool.map(b => [1.0, 0.78, 0.5][b.rarity]);
    const idx = pickWeighted(weights);
    out.push(pool[idx]);
    pool.splice(idx, 1);
  }
  return out;
}

function rollRelics(count = 3) {
  const pool = RELIC_BOONS.filter(b => (player.upgrades[b.id] || 0) < b.max);
  const out = [];
  while (out.length < count && pool.length) {
    const idx = (Math.random() * pool.length) | 0;
    out.push(pool[idx]); pool.splice(idx, 1);
  }
  return out;
}

function finishRun(victory) {
  if (state.scene === 'victory' || state.scene === 'gameover') return;
  state.scene = victory ? 'victory' : 'gameover';
  state.paused = false; state.clearing = false;
  clearSavedRun(); state.confirmNew = false;
  input.mouseDown = false; input.touchAttack = false; input.keys.clear(); refreshTouchUI();
  bossHud.classList.add('hidden');
  const record = { depth: state.depth, kills: state.kills, time: Math.round(state.runTime), victory };
  const old = state.best;
  if (!old || (victory && !old.victory) || record.depth > old.depth || (record.depth === old.depth && record.kills > old.kills && !old.victory)) {
    state.best = record; writeJSON(BEST_KEY, record);
  }
  victory ? Sound.win() : Sound.lose();
  renderEnd(victory);
}

/* ───────────────────────────── 房间流转 ───────────────────────────── */
function showToast(text) {
  toastEl.textContent = text;
  toastEl.classList.add('show');
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2100);
}

function snapCamera() {
  const tx = VW >= WORLD.w ? (WORLD.w - VW) / 2 : clamp(player.x - VW / 2, 0, WORLD.w - VW);
  const ty = VH >= WORLD.h ? (WORLD.h - VH) / 2 : clamp(player.y - VH / 2, 0, WORLD.h - VH);
  cam.x = tx; cam.y = ty;
}

function startRun() {
  Sound.init();
  state.scene = 'map'; state.paused = false; state.runTime = 0; state.kills = 0; state.battles = 0;
  state.depth = 1; state.battleKind = 'battle'; state.rewardContext = null; state.confirmNew = false; state.sonarMode = false;
  enemies.length = 0; pBullets.length = 0; eBullets.length = 0; particles.length = 0; floatTexts.length = 0; slashes.length = 0; pickups.length = 0; boss = null;
  state.clearing = false; state.flash = 0; state.shake = 0; state.hitStop = 0; state.hurtOverlay = 0;
  input.mouseDown = false; input.touchAttack = false; input.keys.clear(); resetJoy(); refreshTouchUI();
  state.seed = (Date.now() ^ ((Math.random() * 0x7fffffff) | 0)) >>> 0;
  resetPlayer();
  state.map = createChart(1);
  hud.classList.add('hidden'); bossHud.classList.add('hidden'); pauseBtn.textContent = 'Ⅱ'; hurtEl.style.opacity = '0';
  overlay.innerHTML = '';
  renderMap();
  saveRun('map');
  showToast('潮雾已起 · 点右上角「潮汐声呐」可远探墨雾');
}

function startRoom(depth, kind = 'battle') {
  state.depth = depth; state.scene = 'playing'; state.paused = false; state.battleKind = kind; state.rewardContext = null; state.sonarMode = false;
  state.rng = mulberry32((state.seed ^ (depth * 0x9e3779b1)) >>> 0);
  enemies.length = 0; pBullets.length = 0; eBullets.length = 0; particles.length = 0; floatTexts.length = 0; slashes.length = 0; pickups.length = 0;
  boss = null; state.clearing = false; state.clearTimer = 0; state.roomTime = 0; state.flash = 0.28; state.hitStop = 0;
  player.x = WORLD.w / 2; player.y = WORLD.h * 0.64; player.facing = -Math.PI / 2;
  player.attackCd = 0; player.fireCd = 0; player.dashCd = 0; player.dashTime = 0; player.invuln = 0.72;
  player.hurtFlash = 0; player.hitFlash = 0; player.trail = []; player.dashHit.clear();
  player.hp = clamp(player.hp, 1, player.maxHp);
  buildBackground();
  enemies = generateEncounter(depth, kind);
  snapCamera();
  overlay.innerHTML = '';
  hud.classList.remove('hidden');
  bossHud.classList.toggle('hidden', !boss);
  input.mouseDown = false; input.touchAttack = false; input.keys.clear(); refreshTouchUI();
  updateHud();
  saveRun('combat');
}

function openReward(context = null) {
  if (context) state.rewardContext = context;
  else if (!state.rewardContext) state.rewardContext = { type: 'battle', kind: state.battleKind, nodeId: state.map ? state.map.current : null };
  state.scene = 'reward';
  state.sonarMode = false;
  state.rewardChoices = state.rewardContext.type === 'relic' ? rollRelics(3) : rollBoons(3);
  input.mouseDown = false; input.touchAttack = false; input.keys.clear(); refreshTouchUI();
  if (player.stats.regen > 0) healPlayer(player.stats.regen, true);
  Sound.reward();
  renderReward();
  updateHud();
  saveRun('reward');
}

function chooseReward(index) {
  if (state.scene !== 'reward') return;
  const b = state.rewardChoices[index]; if (!b) return;
  const ctx = state.rewardContext || { type: 'battle', kind: state.battleKind, nodeId: state.map ? state.map.current : null };
  applyBoon(b.id);
  Sound.pickup();
  if (state.map) {
    const m = state.map;
    const node = ctx.nodeId != null ? m.nodes[ctx.nodeId] : null;
    let message = `拾得潮印 · ${b.name}。`;
    if (ctx.type === 'battle') {
      if (node) node.cleared = true;
      if (ctx.kind === 'elite') {
        const amount = Math.round(player.maxHp * 0.12);
        healPlayer(amount, true);
        message = `精锐沉影化作暖潮，回复 ${amount} 点生命，拾得「${b.name}」。`;
      } else {
        message = `守卫已击退，拾得潮印「${b.name}」。`;
      }
    } else if (ctx.type === 'treasure') {
      if (node) node.cleared = true;
      message = `沉匣打开，潮印「${b.name}」落进掌心。`;
    } else if (ctx.type === 'restBoon') {
      if (node) node.cleared = true;
      if (m.pending && m.pending.kind === 'rest') m.pending = null;
      message = `泉心凝成潮印「${b.name}」，暖意还留在鳍尖。`;
    } else if (ctx.type === 'relic') {
      if (node) node.cleared = true;
      message = `潮底遗珍苏醒，大潮印「${b.name}」认你为主。`;
    }
    if (ctx.type === 'battle' && m.sonar > 0) message += ` 战利回响：声呐已备好 ${m.sonar} 枚。`;
    m.log.unshift(message); if (m.log.length > 6) m.log.length = 6;
    state.rewardChoices = []; state.rewardContext = null;
    resumeMap();
    showToast(message);
    return;
  }
  showToast(`获得潮印 · ${b.name}`);
  startRoom(Math.min(8, state.depth + 1));
}

/* ───────────────────────────── 潮汐航图：轻雾、声呐与潮底遗珍 ───────────────────────────── */
const MAP_COLS = 6, MAP_ROWS = 4;
const SONAR_START = 2, SONAR_MAX = 3;
const MAP_NODE_META = {
  start: { glyph: '≈', label: '启潮点', tone: '#8cecff', title: '启潮点', desc: '潮声从这里漫开。沿着发光的连线走向相邻的格子，想先探索哪一边都可以。' },
  battle: { glyph: '刃', label: '守卫游廊', tone: '#ff9c90', title: '守卫游廊', desc: '听见了鳍边的水响。踏入这里会进入动作战斗，击退守卫后可从三枚潮印中择一。' },
  elite: { glyph: '煞', label: '精锐沉影', tone: '#ffd37e', title: '精锐沉影', desc: '一道比周围更重的暗影。精锐守卫更快、更硬，但胜利后能额外回复生命并带走潮印。' },
  event: { glyph: '？', label: '未知奇遇', tone: '#bfa4ff', title: '未知奇遇', desc: '潮光在这里打了个转。踏入后会遇见一段小小的故事，并亲手选择怎么回应。' },
  rest: { glyph: '泉', label: '珊瑚泉', tone: '#81ebd0', title: '珊瑚泉', desc: '一汪温热的泉眼。可以停下来回复生命，也可以安静聆听泉心，带走一枚潮印。' },
  treasure: { glyph: '匣', label: '沉没宝匣', tone: '#ffdd92', title: '沉没宝匣', desc: '珊瑚枝上挂着一只旧匣。打开它不必拔刃，可以直接从三枚潮印中择一。' },
  exit: { glyph: '涡', label: '下潜涡流', tone: '#7de3ff', title: '下潜涡流', desc: '通往更深处的蓝色涡流。顺着它下潜可以保留生命与潮印，前往下一层的全新潮图。' },
  boss: { glyph: '螯', label: '渊底王座', tone: '#ff8d83', title: '渊底巨螯', desc: '潮图的尽头，王座上的巨螯已经睁开了眼睛。击败它，带回失落的潮心。' },
  relic: { glyph: '珍', label: '潮底遗珍', tone: '#ffe6a3', title: '潮底遗珍', desc: '雾里藏着的一枚古老潮心。它不标在地图上，只有凑近或听到声呐的回音才会显出轮廓；里面封存着一枚远胜寻常的大潮印。' },
};
const FOG_META = { glyph: '？', label: '未探明', tone: '#537f93', title: '未探明的海域', desc: '墨蓝潮雾遮住了这里的真貌。走近一格会揭开附近的雾，也可以让潮汐声呐向任意一片墨雾发声。' };
// 「刃?」类回声只表示“像是”，不代表真实节点类型；save/load 也使用这四条。
const ECHO_META = [
  { glyph: '刃?', label: '隐约像刃鸣，又像空匣在风里轻轻合上。' },
  { glyph: '珠?', label: '像有一点珠光与潮印的暖意，也可能只是鱼群。' },
  { glyph: '潮?', label: '像有暗流在低语，说不清是奇遇还是泉声。' },
  { glyph: '…?', label: '只听见很轻的水声，什么也辨不真切。' },
];
const MAP_EVENTS = [
  { id: 'lullaby', title: '灯水母的摇篮曲', text: '一圈淡金色的灯水母绕着一座沉没的钟楼缓缓明灭，像谁把夜晚哼成了一首歌。', options: [
    { label: '坐在摇篮曲里歇一会儿', note: '回复 28% 最大生命。', healPct: 0.28, outcome: '光的涟漪一层层洗过鳍尖，疲惫慢慢化开了。' },
    { label: '轻轻碰一碰最大的灯伞', note: '失去 12 点生命，获得一枚随机潮印。', loseHp: 12, boon: true, outcome: '灯伞受惊炸开暖光，你从光里抓住了一枚潮印。' },
  ] },
  { id: 'pearlDiver', title: '迷路的采珠人', text: '一位抱着空蚌壳的采珠人迷了路。他说自己的珍珠灯熄了，只记得泉眼边有很亮的光。', options: [
    { label: '把备用灯芯分给他', note: '失去 10 点生命，获得一枚随机潮印。', loseHp: 10, boon: true, outcome: '他接过灯芯，从旧蚌里摸出一枚温热的潮印塞进你掌心。' },
    { label: '带他沿着泉声找出去', note: '回复 24% 最大生命。', healPct: 0.24, outcome: '泉声绕了两圈，你们在出口处挥手道别，鳍尖也暖了起来。' },
  ] },
  { id: 'undertow', title: '水下暗涌', text: '一股暗流横穿遗迹长廊，把散落的贝壳卷成一个缓慢旋转的圈。它像一面镜子，照见你的鳍。', options: [
    { label: '逆着暗涌练一套斩浪', note: '失去 14 点生命，获得一枚随机潮印。', loseHp: 14, boon: true, outcome: '你被暗流拍得晕头转向，却在水压里摸到了一枚发亮的潮印。' },
    { label: '贴着地面潜过去', note: '回复 12 点生命。', heal: 12, outcome: '顺着水势滑行，呼吸慢慢平稳，被暗流擦过的鳍尖也缓了过来。' },
  ] },
  { id: 'whaleSong', title: '鲸歌遗响', text: '残柱之间飘来一段很远的鲸歌，低低的，像深海里有人替你记住了一盏灯。', options: [
    { label: '坐在残柱旁把歌听完', note: '回复 32% 最大生命。', healPct: 0.32, outcome: '鲸歌散去，你发现伤口已经被缓缓托住了。' },
    { label: '把最后一个泛音收进潮印', note: '获得一枚随机潮印。', boon: true, outcome: '泛音落在掌心，凝成一枚带着回声的潮印。' },
  ] },
  { id: 'twinPearls', title: '两生珠影', text: '一只合拢的巨蚌里并排躺着两颗珠影：暖色的那颗像炉火，冷色的那颗像深冬的星光。', options: [
    { label: '握住暖色的那颗', note: '回复 24 点生命。', heal: 24, outcome: '暖意沿着鳍脉散开，连呼吸都变得绵长而安稳。' },
    { label: '触碰冷色的那颗', note: '失去 10 点生命，获得一枚随机潮印。', loseHp: 10, boon: true, outcome: '指尖一凉，冷光在掌心挣了一下，凝成潮印。' },
  ] },
];
function mapEdgeKey(a, b) { return a < b ? `${a}-${b}` : `${b}-${a}`; }
function mapNeighbors(map, id) {
  const out = [];
  for (const [a, b] of map.edges) { if (a === id) out.push(b); else if (b === id) out.push(a); }
  return out;
}
function mapAdjacent(map, a, b) { return map.edges.some(([x, y]) => (x === a && y === b) || (x === b && y === a)); }

/** 雾里的回声由节点位置与层数确定；常与真相同类，也会听岔，始终只是猜测。 */
function echoForNode(map, node) {
  let h = (Math.imul(map.depth + 1, 0x9e3779b1) ^ Math.imul(node.id + 7, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d); h = Math.imul(h ^ (h >>> 15), 0x846ca68b); h ^= h >>> 16;
  const roll = (h >>> 0) % 100;
  if (['battle', 'elite', 'boss'].includes(node.type)) return roll < 62 ? 0 : roll < 78 ? 1 : roll < 91 ? 2 : 3;
  if (['treasure', 'relic', 'rest'].includes(node.type)) return roll < 62 ? 1 : roll < 76 ? 2 : roll < 90 ? 0 : 3;
  if (node.type === 'event') return roll < 58 ? 2 : roll < 72 ? 1 : roll < 86 ? 0 : 3;
  return roll < 55 ? 2 : roll < 80 ? 3 : roll < 92 ? 1 : 0;
}
/** 只给紧贴已知区域的雾格补上一枚模糊回声；已探明或已经听过的回声不重掷。 */
function refreshEchoHints(map) {
  for (const n of map.nodes) {
    if (n.known) { n.echo = null; continue; }
    if (n.echo !== null && n.echo !== undefined) continue;
    if (mapNeighbors(map, n.id).some(id => map.nodes[id].known)) n.echo = echoForNode(map, n);
  }
}
/** 点亮一块方形潮光；启潮点半径 2，之后每踏足一格半径 1。 */
function revealNear(map, id, radius = 1) {
  const origin = map.nodes[id]; if (!origin) return;
  for (const n of map.nodes) {
    if (Math.max(Math.abs(n.row - origin.row), Math.abs(n.col - origin.col)) <= radius) { n.known = true; n.echo = null; }
  }
  refreshEchoHints(map);
}

function createChart(depth) {
  const rng = mulberry32((state.seed ^ Math.imul(depth, 0x45d9f3b3)) >>> 0);
  const cols = MAP_COLS, rows = MAP_ROWS;
  const startId = (rows - 1) * cols, endId = cols - 1;
  const nodes = Array.from({ length: cols * rows }, (_, id) => ({
    id, row: Math.floor(id / cols), col: id % cols, type: 'battle',
    visited: id === startId, cleared: id === startId, known: false, echo: null,
  }));
  let edges = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const id = r * cols + c;
    if (c + 1 < cols) edges.push([id, id + 1]);
    if (r + 1 < rows) edges.push([id, id + cols]);
  }
  const probe = { nodes, edges };
  const distanceToEnd = adj => {
    const d = new Map([[startId, 0]]); const q = [startId];
    while (q.length) {
      const cur = q.shift();
      if (cur === endId) return d.get(cur);
      for (const to of (adj.get(cur) || [])) if (!d.has(to)) { d.set(to, d.get(cur) + 1); q.push(to); }
    }
    return Infinity;
  };
  const buildAdj = es => { const a = new Map(); for (const [x, y] of es) { if (!a.has(x)) a.set(x, []); if (!a.has(y)) a.set(y, []); a.get(x).push(y); a.get(y).push(x); } return a; };
  const connectedCount = adj => {
    const seen = new Set([startId]); const q = [startId];
    for (let h = 0; h < q.length; h++) for (const to of (adj.get(q[h]) || [])) if (!seen.has(to)) { seen.add(to); q.push(to); }
    return seen.size;
  };
  const targetRemoved = 6 + Math.floor(rng() * 3);
  let removed = 0, attempts = 0;
  while (removed < targetRemoved && attempts < 200) {
    attempts++;
    const i = (rng() * edges.length) | 0;
    const candidate = edges.filter((_, k) => k !== i);
    const adj = buildAdj(candidate);
    if ((adj.get(startId) || []).length < 2 || (adj.get(endId) || []).length < 2) continue;
    if (adj.size !== cols * rows || connectedCount(adj) !== cols * rows) continue;
    if (distanceToEnd(adj) > 10) continue;
    edges = candidate; removed++;
  }
  const inner = nodes.filter(n => n.id !== startId && n.id !== endId);
  // 每一层的配色/布局都是同一潮图种子的一部分，不是简单复制上一张图。
  while (edges.length > 0 && (() => {
    const adj = buildAdj(edges);
    return adj.size !== cols * rows || connectedCount(adj) !== cols * rows || (adj.get(startId) || []).length < 2 || (adj.get(endId) || []).length < 2 || distanceToEnd(adj) > 10;
  })()) edges = [];
  if (!edges.length) {
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const id = r * cols + c;
      if (c + 1 < cols) edges.push([id, id + 1]);
      if (r + 1 < rows) edges.push([id, id + cols]);
    }
  }
  let counts;
  if (depth === 1) counts = { battle: 8, elite: 1, event: 5, rest: 4, treasure: 4 };
  else if (depth <= 4) counts = { battle: 8, elite: 2, event: 5, rest: 3, treasure: 4 };
  else counts = { battle: 9, elite: 2, event: 4, rest: 3, treasure: 4 };
  const types = [];
  for (const [t, n] of Object.entries(counts)) for (let i = 0; i < n; i++) types.push(t);
  for (let i = types.length - 1; i > 0; i--) { const j = (rng() * (i + 1)) | 0; [types[i], types[j]] = [types[j], types[i]]; }
  inner.forEach((n, i) => { n.type = types[i]; });
  nodes[startId].type = 'start';
  nodes[endId].type = depth >= 8 ? 'boss' : 'exit';
  nodes[endId].known = true;
  // 每层把一只原本的沉没宝匣换成暗藏的潮底遗珍；它绝不落在开局的亮区里。
  const litAtStart = n => n.id === startId || n.id === endId || Math.max(Math.abs(n.row - (rows - 1)), n.col) <= 2;
  if (!inner.some(n => n.type === 'treasure' && !litAtStart(n))) {
    // 极少数地图会把四只宝匣都洗进开局亮区；此时把一只宝匣与远离起点的普通格对调，仍保持原节点数量与起始可战机。
    const visibleTreasure = inner.find(n => n.type === 'treasure' && litAtStart(n));
    const deepNode = inner.find(n => !litAtStart(n) && ['battle', 'elite', 'event', 'rest'].includes(n.type));
    if (visibleTreasure && deepNode) [visibleTreasure.type, deepNode.type] = [deepNode.type, visibleTreasure.type];
  }
  const buried = inner.filter(n => n.type === 'treasure' && !litAtStart(n));
  if (buried.length) {
    const relicNode = buried[(rng() * buried.length) | 0];
    relicNode.type = 'relic';
  }
  const relicId = nodes.find(n => n.type === 'relic')?.id ?? null;
  // 启潮点旁边一定有一个能立刻进入作战的入口，避免开局无处可攻。
  const map = { depth, cols, rows, nodes, edges, current: startId, startId, endId, trail: [startId], routeEdges: [], pending: null, log: [], sonar: SONAR_START, relicId };
  const startNeighbors = mapNeighbors(map, startId);
  if (!startNeighbors.some(id => nodes[id].type === 'battle' || nodes[id].type === 'elite')) {
    const from = nodes.find(n => n.id !== startId && n.id !== endId && (n.type === 'battle' || n.type === 'elite'));
    const to = nodes[startNeighbors[0]];
    if (from && to) { const tmp = from.type; from.type = to.type; to.type = tmp; }
  }
  revealNear(map, startId, 2);
  map.log.unshift(depth >= 8 ? '第8层 · 渊底王座。墨雾之后，巨螯的影子压在涡流之上，潮底还藏着一处遗珍。' : `第${CN_NUM[depth]}层 · ${DEPTH_META[depth - 1].name}。潮雾遮住了远海；靠近会点亮周围，两枚声呐可远探雾格。潮底还藏着一处未标注的遗珍。`);
  return map;
}

function mapLog(text) {
  const m = state.map; if (!m) return;
  m.log.unshift(text); if (m.log.length > 6) m.log.length = 6;
}
function gainRandomBoon() {
  const pool = BOONS.filter(b => (player.upgrades[b.id] || 0) < b.max);
  if (!pool.length) { healPlayer(18, true); return '潮印已满，回复 18 点生命'; }
  const b = pool[(Math.random() * pool.length) | 0];
  applyBoon(b.id);
  return `获得潮印「${b.name}」`;
}

function handleMapNodeClick(id) {
  const m = state.map;
  if (state.scene !== 'map' || !m || m.pending) return false;
  if (state.sonarMode) return useSonar(id);
  const node = m.nodes[id];
  if (!node || !mapAdjacent(m, m.current, id)) return false;
  const from = m.current;
  m.current = id;
  m.trail.push(id);
  const key = mapEdgeKey(from, id);
  if (!m.routeEdges.includes(key)) m.routeEdges.push(key);
  node.visited = true;
  revealNear(m, id, 1);
  Sound.init(); Sound.tone(520, 0.075, 'sine', 0.024, 110);
  enterMapNode(node, m);
  if (state.scene === 'map') saveRun('map');
  return true;
}

/** 点右上角声呐（或按 F）进入/退出选雾模式；不消耗任何行动力。 */
function toggleSonar() {
  const m = state.map;
  if (state.scene !== 'map' || !m || m.pending) return false;
  if (!state.sonarMode && (m.sonar || 0) <= 0) {
    showToast('声呐还在回气 · 打赢一场守卫会恢复 1 枚');
    return false;
  }
  state.sonarMode = !state.sonarMode;
  Sound.init(); Sound.tone(state.sonarMode ? 430 : 300, .08, 'sine', .022, 50);
  renderMap();
  return true;
}

/** 只对尚未探明的墨雾格生效：扣一枚声呐，把目标格看清，相邻雾格仍只是模糊回声。 */
function useSonar(id) {
  const m = state.map;
  if (state.scene !== 'map' || !m || m.pending || !state.sonarMode) return false;
  const node = m.nodes[id];
  if (!node || node.known) return false;
  if ((m.sonar || 0) <= 0) { state.sonarMode = false; renderMap(); return false; }
  m.sonar -= 1;
  node.known = true; node.echo = null;
  refreshEchoHints(m);
  state.sonarMode = false;
  const meta = MAP_NODE_META[node.type];
  mapLog(`潮汐声呐 · 一枚声呐落进墨雾，探明「${meta.title}」；周围飘回几缕模糊回声。`);
  Sound.init(); Sound.tone(380, .10, 'sine', .04, 150); Sound.tone(570, .16, 'sine', .035, 260);
  renderMap(); saveRun('map');
  showToast(`声呐回响 · 探明了「${meta.title}」`);
  return true;
}

function enterMapNode(node, m) {
  if (node.type === 'exit') {
    m.pending = { kind: 'exit', nodeId: node.id };
    renderMap();
    return;
  }
  if (node.cleared) {
    renderMap();
    return;
  }
  if (node.type === 'battle' || node.type === 'elite' || node.type === 'boss') {
    state.battleKind = node.type === 'elite' ? 'elite' : node.type === 'boss' ? 'boss' : 'battle';
    startRoom(m.depth, state.battleKind);
    return;
  }
  if (node.type === 'treasure') {
    openReward({ type: 'treasure', nodeId: node.id });
    return;
  }
  if (node.type === 'relic') {
    openReward({ type: 'relic', nodeId: node.id });
    return;
  }
  if (node.type === 'event') {
    const evt = MAP_EVENTS[(node.id * 7 + m.depth * 3 + ((state.seed >>> 4) % 5)) % MAP_EVENTS.length];
    m.pending = { kind: 'event', eventId: evt.id, nodeId: node.id };
    renderMap();
    return;
  }
  if (node.type === 'rest') {
    m.pending = { kind: 'rest', nodeId: node.id };
    renderMap();
    return;
  }
  renderMap();
}

function applyMapOption(index) {
  if (state.scene !== 'map' || !state.map || !state.map.pending) return;
  state.sonarMode = false;
  const m = state.map, p = m.pending, node = m.nodes[p.nodeId];
  if (!node) return;
  if (p.kind === 'event') {
    const evt = MAP_EVENTS.find(e => e.id === p.eventId);
    const o = evt && evt.options[index]; if (!o) return;
    const effects = [];
    if (o.healPct) { const n = Math.round(player.maxHp * o.healPct); healPlayer(n, true); effects.push(`生命 +${n}`); }
    if (o.heal) { healPlayer(o.heal, true); effects.push(`生命 +${o.heal}`); }
    if (o.loseHp) { player.hp = Math.max(1, player.hp - o.loseHp); effects.push(`生命 −${o.loseHp}`); }
    if (o.boon) effects.push(gainRandomBoon());
    node.cleared = true; m.pending = null;
    mapLog(`${evt.title} · ${o.outcome}${effects.length ? `（${effects.join('，')}）` : ''}`);
    Sound.pickup();
    renderMap();
    saveRun('map');
    return;
  }
  if (p.kind === 'rest') {
    if (index === 0) {
      const n = Math.round(player.maxHp * 0.4);
      healPlayer(n, true); node.cleared = true; m.pending = null;
      mapLog(`珊瑚泉 · 暖流托住了伤口，回复 ${n} 点生命。`);
      Sound.pickup(); renderMap(); saveRun('map');
    } else if (index === 1) {
      m.pending = null;
      openReward({ type: 'restBoon', nodeId: node.id });
    }
    return;
  }
  if (p.kind === 'exit') {
    if (index === 0) {
      const next = Math.min(8, m.depth + 1);
      node.cleared = true; state.depth = next; state.battleKind = 'battle'; state.map = createChart(next);
      Sound.pickup(); renderMap(); saveRun('map');
      showToast(`潮图展开 · 第${CN_NUM[next]}层「${DEPTH_META[next - 1].name}」`);
    } else {
      node.cleared = true; m.pending = null;
      mapLog('下潜涡流 · 你在涡边多停了一刻，把没走完的路看仔细。');
      renderMap(); saveRun('map');
    }
  }
}

function resumeMap() {
  state.scene = 'map'; state.paused = false; state.clearing = false; state.clearTimer = 0; state.battleKind = 'battle'; state.rewardContext = null; state.sonarMode = false;
  input.mouseDown = false; input.touchAttack = false; input.keys.clear(); resetJoy(); refreshTouchUI();
  hud.classList.add('hidden'); bossHud.classList.add('hidden'); hurtEl.style.opacity = '0'; pauseBtn.textContent = 'Ⅱ';
  overlay.innerHTML = '';
  renderMap(); saveRun('map');
}

function renderMap() {
  const m = state.map; if (!m) return;
  if (m.pending) state.sonarMode = false;
  const cur = m.nodes[m.current];
  const reachable = new Set(m.pending || state.sonarMode ? [] : mapNeighbors(m, m.current));
  const head = MAP_NODE_META[cur.type];
  const px = n => ((n.col + 0.5) / m.cols * 600).toFixed(1);
  const py = n => ((n.row + 0.5) / m.rows * 400).toFixed(1);
  const edgesSvg = m.edges.map(([a, b]) => {
    const A = m.nodes[a], B = m.nodes[b];
    const key = mapEdgeKey(a, b);
    const trail = m.routeEdges.includes(key);
    const open = !m.pending && (a === m.current || b === m.current);
    const cl = 'map-edge' + (open ? ' open' : '') + (trail ? ' trail' : '');
    return `<line class="${cl}" x1="${px(A)}" y1="${py(A)}" x2="${px(B)}" y2="${py(B)}"/>`;
  }).join('');
  const nodesHtml = m.nodes.map(n => {
    const known = n.known === true;
    const meta = known ? MAP_NODE_META[n.type] : FOG_META;
    const isCur = n.id === m.current;
    const isReach = reachable.has(n.id);
    const fogged = !known;
    const echo = fogged && Number.isInteger(n.echo) ? ECHO_META[n.echo] : null;
    const sonarTarget = state.sonarMode && fogged;
    const enabled = sonarTarget || (!state.sonarMode && isReach);
    const classes = ['map-node', isCur ? 'current' : '', isReach ? 'reachable' : '', n.visited ? 'visited' : '', fogged ? 'fogged' : '', echo ? 'echoing' : '', sonarTarget ? 'sonar-target' : ''].filter(Boolean).join(' ');
    const mark = known && n.cleared && n.visited && !isCur && n.type !== 'start' ? '<span class="node-mark">✓</span>' : '';
    const label = isCur ? `此处 · ${meta.label}` : meta.label;
    const aria = fogged
      ? (sonarTarget ? `未探明的海域${echo ? `，隐约有回声：${echo.label}` : ''}；点击让声呐探明` : `未探明的海域${echo ? `，模糊回声：${echo.label}` : ''}`)
      : `${meta.title}${isCur ? '，当前位置' : isReach ? '，可以前往' : '，需先抵达相邻格'}`;
    const echoHtml = echo ? `<span class="node-echo" title="${echo.label}" aria-hidden="true">${echo.glyph}</span>` : '';
    const labelHtml = known ? `<span class="node-label">${label}</span>` : '';
    return `<button class="${classes}" style="left:${((n.col + 0.5) / m.cols * 100).toFixed(2)}%;top:${((n.row + 0.5) / m.rows * 100).toFixed(2)}%;--tone:${meta.tone}" data-map-node="${n.id}" type="button" aria-label="${aria}"${echo ? ` title="${echo.label}"` : ''} ${enabled ? '' : 'disabled'}>${meta.glyph}${echoHtml}${labelHtml}${mark}</button>`;
  }).join('');
  const relicKnown = m.nodes.some(n => n.known && n.type === 'relic');
  const legend = ['battle', 'elite', 'event', 'rest', 'treasure', ...(relicKnown ? ['relic'] : []), m.depth >= 8 ? 'boss' : 'exit'].map(k => {
    const x = MAP_NODE_META[k];
    return `<span class="legend-item"><span class="legend-dot" style="--tone:${x.tone}">${x.glyph}</span>${x.label}</span>`;
  }).join('');
  let sideTitle = head.title, panel = '';
  if (m.pending && m.pending.kind === 'event') {
    const evt = MAP_EVENTS.find(e => e.id === m.pending.eventId);
    if (evt) {
      sideTitle = evt.title;
      panel = `<div class="chart-event"><div class="chart-event-kicker">奇遇 · 未知潮光</div><h4>${evt.title}</h4><p class="chart-event-text">${evt.text}</p><div class="map-choices">${evt.options.map((o, i) => `<button class="map-choice" data-map-choice="${i}" type="button"><span><b>${o.label}</b><small>${o.note}</small></span><span class="choice-key">${i + 1}</span></button>`).join('')}</div></div>`;
    }
  } else if (m.pending && m.pending.kind === 'rest') {
    sideTitle = '珊瑚泉';
    panel = `<div class="chart-event"><div class="chart-event-kicker">憩息 · 泉水正暖</div><h4>要在这里停一停吗？</h4><p class="chart-event-text">暖泉从珊瑚缝里涌上来，细小的气泡贴着你的鳍。泉心深处，还有一枚没睡醒的潮印。</p><div class="map-choices"><button class="map-choice" data-map-choice="0" type="button"><span><b>让暖泉裹住伤口</b><small>回复 40% 最大生命，然后继续上路。</small></span><span class="choice-key">1</span></button><button class="map-choice" data-map-choice="1" type="button"><span><b>闭眼听一会儿泉心</b><small>带走一枚潮印，再从三枚里慢慢挑。</small></span><span class="choice-key">2</span></button></div></div>`;
  } else if (m.pending && m.pending.kind === 'exit') {
    const next = Math.min(8, m.depth + 1);
    sideTitle = '下潜涡流';
    panel = `<div class="chart-event"><div class="chart-event-kicker">前路 · 向下</div><h4>涡流通往第${CN_NUM[next]}层</h4><p class="chart-event-text">蓝光在脚下慢慢旋转。顺着它下潜，会展开一张全新的六乘四潮图；再往下，巨螯就在王座边等你。</p><div class="map-choices"><button class="map-choice" data-map-choice="0" type="button"><span><b>顺着涡流潜入第${CN_NUM[next]}层</b><small>保留生命与已拾潮印，继续向更深一层下潜。</small></span><span class="choice-key">1</span></button><button class="map-choice" data-map-choice="1" type="button"><span><b>再沿着涡边探索一会儿</b><small>回到当前潮图，已走过的路会一直为你亮着。</small></span><span class="choice-key">2</span></button></div></div>`;
  } else {
    panel = `<div class="chart-focus" style="--tone:${head.tone}"><div class="chart-focus-icon">${head.glyph}</div><div><strong>${head.title}</strong><p>${head.desc}</p></div></div>`;
  }
  const logs = m.log.slice(0, 4).map(s => `<div class="journal-line">${s}</div>`).join('');
  const boonCount = Object.values(player.upgrades).reduce((a, b) => a + b, 0);
  const explored = m.nodes.filter(n => n.visited).length;
  const sonar = clamp(Number.isInteger(m.sonar) ? m.sonar : 0, 0, SONAR_MAX);
  const sonarPips = Array.from({ length: SONAR_MAX }, (_, i) => `<i class="${i < sonar ? 'on' : ''}"></i>`).join('');
  const sonarLabel = m.pending ? '潮汐声呐 · 停泊中' : state.sonarMode ? '潮汐声呐 · 取消选格' : sonar > 0 ? '潮汐声呐 · 点击发声' : '潮汐声呐 · 等场胜利';
  const heat = battleHeat(state.battles);
  const heatTip = heat.stacks > 0
    ? `战潮渐盛 · 已胜 ${heat.battles} 场：接下来敌人的生命 +${heat.hpPct}%、伤害 +${heat.damagePct}%${heat.battles >= 30 ? '（已封顶）' : '，每场胜仗都会再涨一点'}。`
    : '战潮尚未起浪 · 已胜 0 场：每打赢一场，接下来敌人的生命与伤害都会更高。';
  const pips = Array.from({ length: m.nodes.length }, (_, i) => `<i class="${i < explored ? 'on' : ''}"></i>`).join('');
  const caption = state.sonarMode ? '潮汐声呐 · 选一片墨雾里的海域' : '轻雾潮图 · 走近才看清，声呐可远探一格';
  const sideKicker = m.pending ? `此刻 · 在此处停泊 · 潮印 ${boonCount} 枚` : `此刻 · 舟行之处 · 潮印 ${boonCount} 枚`;
  overlay.innerHTML = `<section class="screen map-screen" aria-label="潮汐航图">
    <header class="chart-head">
      <div class="chart-brand"><div class="chart-sigil">✦</div><div><div class="chart-kicker">TIDE CHART · DEEP-SEA ROGUELIKE</div><h2 class="chart-title">潮汐航图<small>第${CN_NUM[m.depth]}层 · ${DEPTH_META[m.depth - 1].name}</small></h2></div></div>
      <div class="chart-stats">
        <div class="chart-stat"><span>航迹 · 已踏足</span><b>${explored}<small> / ${m.nodes.length} 格</small></b><div class="chart-pips">${pips}</div></div>
        <div class="chart-stat"><span>潮灵之息</span><b>${Math.ceil(player.hp)}<small> / ${player.maxHp}</small></b></div>
        <button class="chart-stat sonar-stat${state.sonarMode ? ' active' : ''}" id="btnSonar" type="button" aria-pressed="${state.sonarMode}" title="潮汐声呐：每层开局 ${SONAR_START} 枚，战斗胜利恢复 1 枚，最多存 ${SONAR_MAX} 枚。点击或按 F 选一片墨雾远探。" ${m.pending ? 'disabled' : ''}><span>${sonarLabel}</span><b>${sonar}<small> / ${SONAR_MAX} 枚</small></b><div class="sonar-pips">${sonarPips}</div></button>
      </div>
    </header>
    <div class="chart-body">
      <div class="chart-main">
        <div class="chart-caption"><span>${caption}</span><span class="chart-pos">你在 · ${head.title}</span></div>
        <div class="map-board${state.sonarMode ? ' sonar-mode' : ''}"><svg class="map-edges" viewBox="0 0 600 400" preserveAspectRatio="none" aria-hidden="true">${edgesSvg}</svg>${nodesHtml}</div>
        <div class="chart-legend">${legend}</div>
      </div>
      <aside class="chart-side">
        <div><div class="chart-side-kicker">${sideKicker}</div><h3 class="chart-side-title">${sideTitle}</h3></div>
        ${panel}
        <p class="chart-tip"><b class="chart-fog-tip">轻雾探索：</b>走近会揭开周围墨雾；点右上角声呐再点雾格，可远探一格（胜场回 1 枚，最多 ${SONAR_MAX} 枚）。带「?」的回声只是猜测；每层还藏着一处未标出的潮底遗珍，封存着大潮印。<br><b class="chart-heat">${heatTip}</b></p>
        <div class="chart-journal"><h5>潮汐日志</h5>${logs}</div>
        <button class="btn-map-abandon" id="btnMapAbandon" type="button">结束这次探索 · 返回灯塔</button>
      </aside>
    </div>
  </section>`;
  if (state.sonarMode) requestAnimationFrame(() => { const first = overlay.querySelector('.map-node.sonar-target'); if (first) first.focus({ preventScroll: true }); });
}

/* ───────────────────────────── 玩家行动 ───────────────────────────── */
function getMoveVector() {
  let x = 0, y = 0;
  const k = input.keys;
  if (k.has('KeyW') || k.has('ArrowUp')) y -= 1;
  if (k.has('KeyS') || k.has('ArrowDown')) y += 1;
  if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1;
  if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
  if (Math.hypot(input.touchMoveX, input.touchMoveY) > 0.08) { x += input.touchMoveX; y += input.touchMoveY; }
  const len = Math.hypot(x, y);
  if (len > 1) { x /= len; y /= len; }
  return { x, y, len: Math.min(1, len) };
}

function nearestEnemy() {
  let best = null, bd = Infinity;
  for (const e of enemies) {
    if (e.dead || e.spawnT > 0.35) continue;
    const d = dist2(e.x, e.y, player.x, player.y);
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}

function getAimAngle(mv = getMoveVector()) {
  if (input.usingTouch) {
    const t = nearestEnemy();
    if (t) return Math.atan2(t.y - player.y, t.x - player.x);
    if (mv.len > 0.1) return Math.atan2(mv.y, mv.x);
    return player.facing;
  }
  return Math.atan2(input.mouseY + cam.y - player.y, input.mouseX + cam.x - player.x);
}

function tryDash() {
  if (state.scene !== 'playing' || state.paused || player.dashCd > 0 || player.dashTime > 0) return;
  const mv = getMoveVector();
  let dx, dy;
  if (mv.len > 0.12) { const l = Math.hypot(mv.x, mv.y) || 1; dx = mv.x / l; dy = mv.y / l; }
  else { dx = Math.cos(player.facing); dy = Math.sin(player.facing); }
  player.dashDirX = dx; player.dashDirY = dy; player.dashTime = player.dashDur; player.dashCd = player.dashMax;
  player.dashHit.clear(); player.facing = Math.atan2(dy, dx);
  ripple(player.x, player.y, '#8df6ff', 14, 190, 0.36, 2);
  burst(player.x, player.y, '#b7fbff', 10, 160, 0.45, 3.2, 'bubble');
  state.shake = Math.max(state.shake, 4);
  Sound.dash();
}

function switchWeapon(index) {
  if (state.scene !== 'playing' || state.paused) return;
  const next = index === 0 || index === 1 ? index : 1 - player.weapon;
  if (next === player.weapon) return;
  player.weapon = next;
  Sound.swap();
  addText(player.x, player.y - 40, next === 0 ? '珊瑚刃' : '珠光铳', next === 0 ? '#ffb6a3' : '#a5f8ff', 15);
  ripple(player.x, player.y, next === 0 ? '#ff9e8d' : '#8cefff', 22, 110, .3, 1.5);
  refreshTouchUI();
}

function doMelee(angle) {
  const range = 114, half = 1.04;
  const dmg = 26 * player.stats.damage * player.stats.melee;
  player.swingDir = -(player.swingDir || 1);
  slashes.push({ x: player.x, y: player.y, angle, dir: player.swingDir, t: 0, dur: 0.21, range });
  const cx = Math.cos(angle), cy = Math.sin(angle);
  burst(player.x + cx * 78, player.y + cy * 78, '#bafaff', 4, 120, 0.23, 2, 'spark');
  for (const e of enemies) {
    if (e.dead || e.spawnT > 0.28) continue;
    const dx = e.x - player.x, dy = e.y - player.y;
    const d = Math.hypot(dx, dy);
    if (d <= range + e.r && Math.abs(angleDiff(angle, Math.atan2(dy, dx))) <= half + Math.min(.24, e.r / d * .45)) {
      const nx = dx / (d || 1), ny = dy / (d || 1);
      damageEnemy(e, dmg, nx * 270, ny * 270);
    }
  }
  for (let i = eBullets.length - 1; i >= 0; i--) {
    const b = eBullets[i];
    const dx = b.x - player.x, dy = b.y - player.y, d = Math.hypot(dx, dy);
    if (d <= range + b.r && Math.abs(angleDiff(angle, Math.atan2(dy, dx))) <= half + .14) {
      eBullets.splice(i, 1);
      burst(b.x, b.y, '#c8fbff', 5, 140, .28, 2.2, 'spark');
      Sound.deflect();
    }
  }
  player.attackCd = 0.34;
  Sound.slash();
  state.shake = Math.max(state.shake, 2.2);
}

function fireRanged(angle) {
  const n = 1 + player.stats.multishot;
  const spread = 0.15;
  const dmg = 13 * player.stats.damage * player.stats.ranged;
  const muzzle = art.ready ? 44 : 30;
  for (let i = 0; i < n; i++) {
    const a = angle + (i - (n - 1) / 2) * spread + rand(-0.014, 0.014);
    pBullets.push({
      x: player.x + Math.cos(angle) * muzzle + Math.cos(a + Math.PI / 2) * (i - (n - 1) / 2) * 5,
      y: player.y + Math.sin(angle) * muzzle + Math.sin(a + Math.PI / 2) * (i - (n - 1) / 2) * 5,
      vx: Math.cos(a) * 890, vy: Math.sin(a) * 890, r: 7.2, life: 0.95,
      damage: dmg, pierce: player.stats.pierce, hits: new Set(), angle: a, age: 0, dead: false,
    });
  }
  burst(player.x + Math.cos(angle) * (muzzle + 4), player.y + Math.sin(angle) * (muzzle + 4), '#b8fcff', 4, 115, 0.22, 2.2, 'spark');
  player.fireCd = 0.185 * player.stats.fireRate;
  Sound.shoot();
  state.shake = Math.max(state.shake, 1.1);
}

function updatePlayer(dt) {
  player.attackCd = Math.max(0, player.attackCd - dt);
  player.fireCd = Math.max(0, player.fireCd - dt);
  player.dashCd = Math.max(0, player.dashCd - dt);
  player.invuln = Math.max(0, player.invuln - dt);
  player.hurtFlash = Math.max(0, player.hurtFlash - dt);
  player.hitFlash = Math.max(0, player.hitFlash - dt);
  for (const t of player.trail) t.life -= dt;
  player.trail = player.trail.filter(t => t.life > 0);

  if (player.dashTime > 0) {
    const progress = 1 - player.dashTime / player.dashDur;
    const dashSpeed = 980 - progress * 160;
    player.x += player.dashDirX * dashSpeed * dt;
    player.y += player.dashDirY * dashSpeed * dt;
    player.trail.push({ x: player.x, y: player.y, facing: player.facing, frame: art.frame, life: 0.22, maxLife: 0.22 });
    if (Math.random() < dt * 55) emitTrail(player.x, player.y, -player.dashDirX * 220, -player.dashDirY * 220);
    if (player.stats.dashDamage > 0) {
      for (const e of enemies) {
        if (e.dead || e.spawnT > 0.25 || player.dashHit.has(e.id)) continue;
        if (dist2(e.x, e.y, player.x, player.y) < (player.r + e.r + 12) ** 2) {
          player.dashHit.add(e.id);
          damageEnemy(e, player.stats.dashDamage, player.dashDirX * 110, player.dashDirY * 110);
        }
      }
    }
    player.dashTime -= dt;
    if (player.dashTime <= 0) player.dashTime = 0;
  } else {
    const mv = getMoveVector();
    player.moving = mv.len > 0.06;
    if (player.moving) {
      player.x += mv.x * player.speed * dt;
      player.y += mv.y * player.speed * dt;
      if (Math.random() < dt * 8) emitTrail(player.x + rand(-10, 10), player.y + rand(-8, 12), -mv.x * 45, -mv.y * 45);
      if (art.ready && Math.random() < dt * 22) {
        // 尾鳍扫出的细碎气泡拖在身后，让游动的方向感更明显。
        const backX = player.x - Math.cos(player.facing) * rand(24, 50);
        const backY = player.y - Math.sin(player.facing) * rand(24, 50) + rand(-10, 10);
        emitTrail(backX, backY, -mv.x * 120, -mv.y * 90);
      }
    }
    player.facing = getAimAngle(mv);
    const attacking = input.mouseDown || input.touchAttack;
    if (attacking) {
      if (player.weapon === 0) { if (player.attackCd <= 0) doMelee(player.facing); }
      else if (player.fireCd <= 0) fireRanged(player.facing);
    }
  }
  player.x = clamp(player.x, WORLD.pad + 8, WORLD.w - WORLD.pad - 8);
  player.y = clamp(player.y, WORLD.pad + 8, WORLD.h - WORLD.pad - 8);
}

/* ───────────────────────────── 敌方弹幕与 AI ───────────────────────────── */
function spawnEnemyBullet(x, y, angle, speed, damage, type = 'ink', r = 8, color = '#c499ff') {
  eBullets.push({
    x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, r, damage, type, color,
    age: 0, life: 6.5, dead: false, spin: rand(TAU),
  });
}

function moveEnemy(e, angle, speed, dt) {
  e.x += Math.cos(angle) * speed * dt;
  e.y += Math.sin(angle) * speed * dt;
}

function updateEnemies(dt) {
  for (const e of [...enemies]) {
    if (e.dead) continue;
    e.hitFlash = Math.max(0, e.hitFlash - dt);
    e.contactCd = Math.max(0, e.contactCd - dt);
    e.age += dt;
    if (e.spawnT > 0) { e.spawnT -= dt; continue; }
    // knockback
    e.x += e.kx * dt; e.y += e.ky * dt;
    const kd = Math.exp(-8 * dt); e.kx *= kd; e.ky *= kd;
    const gaitX0 = e.x, gaitY0 = e.y;
    const dx = player.x - e.x, dy = player.y - e.y, d = Math.hypot(dx, dy) || 1;
    const toP = Math.atan2(dy, dx);
    let moveAngle = toP, moveSpeed = e.speed;

    if (e.type === 'oyster') {
      if (e.lashT > 0) {
        // 甩鞭：瞄准在蓄势开始时锁定，根骨先动、尖端随后追上；命中只认真正伸出去的白臂骨节。
        e.lashT = Math.max(0, e.lashT - dt);
        e.facing = e.lashAim;
        const pose = oysterPose(e);
        if (pose) {
          if (pose.u >= 0.25 && !e.lashSwingCued) { e.lashSwingCued = true; Sound.lashSwing(); }
          if (pose.u >= OYSTER_LASH.activeStart && pose.u <= OYSTER_LASH.activeEnd && !e.lashHit) {
            const sc = OYSTER_ART.display.scale, cf = Math.cos(e.facing), sf = Math.sin(e.facing);
            const world = pose.joints.map(([lx, ly]) => [e.x + (lx * cf - ly * sf) * sc, e.y + (lx * sf + ly * cf) * sc]);
            for (let i = 0; i < world.length - 1; i++) {
              const thick = lerp(6.4, 2.8, i / Math.max(1, world.length - 2));
              const hitR = player.r + thick;
              if (distToSegmentSq(player.x, player.y, world[i][0], world[i][1], world[i + 1][0], world[i + 1][1]) <= hitR * hitR) {
                if (hurtPlayer(e.damage, world[i + 1][0], world[i + 1][1])) {
                  e.lashHit = true;
                  burst(player.x, player.y, '#ffd5de', 7, 125, .24, 2.2, 'spark');
                }
                break;
              }
            }
          }
          // 甩到最快的时候，在尖梢拖出一些被带起的细小气泡。
          if (pose.u > 0.26 && pose.u < 0.72 && Math.random() < dt * 48) {
            const sc = OYSTER_ART.display.scale, cf = Math.cos(e.facing), sf = Math.sin(e.facing);
            emitTrail(e.x + (pose.tip[0] * cf - pose.tip[1] * sf) * sc, e.y + (pose.tip[0] * sf + pose.tip[1] * cf) * sc, -Math.cos(e.facing) * 65, -Math.sin(e.facing) * 38 - 8);
          }
        }
        if (e.lashT <= 0) {
          e.lashT = 0; e.lashHit = false; e.lashSwingCued = false; e.lashWarned = false;
          e.lashCd = (e.elite ? 1.15 : 1.5) + Math.random() * 0.55;
        }
      } else {
        e.facing = toP;
        if (!Number.isFinite(e.lashCd)) e.lashCd = rand(0.55, 1.15);
        e.lashCd -= dt;
        const wob = Math.sin(e.age * 2.1 + e.id) * 0.22;
        if (e.lashCd <= 0 && d <= OYSTER_LASH.reach && d > 34) {
          e.lashT = OYSTER_LASH.total; e.lashAim = toP; e.lashHit = false; e.lashWarned = true; e.lashSwingCued = false;
          Sound.lashWind();
          ripple(e.x, e.y, '#ffd1df', e.r * .7, 105, .3, 1.6);
        } else if (d > 72) {
          // 靠近但保持一点出鞭距离；蓄势前放慢脚步，让玩家能读出抬手。
          const caution = e.lashCd < 0.22 && d <= OYSTER_LASH.reach ? 0.42 : 1;
          moveEnemy(e, toP + wob, e.speed * caution, dt);
        } else {
          moveEnemy(e, toP + Math.PI / 2 * e.strafeDir, e.speed * .32, dt);
        }
      }
    } else if (e.type === 'shrimp') {
      const a = toP + Math.sin(e.age * 5.4 + e.id * 1.3) * 0.58;
      e.facing = a; moveEnemy(e, a, e.speed, dt);
    } else if (e.type === 'jelly') {
      e.facing = toP;
      if (d < 255) moveAngle = toP + Math.PI;
      else if (d > 410) moveAngle = toP;
      else moveAngle = toP + Math.PI / 2 * e.strafeDir;
      moveEnemy(e, moveAngle + Math.sin(e.age * 1.7) * 0.18, e.speed, dt);
      e.shootCd -= dt;
      if (e.shootCd <= 0 && d < 860) {
        const offsets = e.elite ? [-0.25, 0, 0.25] : [0];
        for (const off of offsets) {
          spawnEnemyBullet(e.x + Math.cos(toP + off) * e.r * .7, e.y + Math.sin(toP + off) * e.r * .7, toP + off + rand(-.035, .035), 232, e.damage, 'ink', 8, '#c99dff');
        }
        burst(e.x + Math.cos(toP) * e.r, e.y + Math.sin(toP) * e.r, '#cda6ff', 4, 100, .25, 2.2, 'spark');
        e.shootCd = e.elite ? 1.55 : rand(1.9, 2.45);
        Sound.enemyShoot();
      }
    } else if (e.type === 'angler') {
      e.chargeCd -= dt;
      if (e.mode === 'idle') {
        e.facing = toP; moveEnemy(e, toP, e.speed, dt);
        if (e.chargeCd <= 0 && d < 590) {
          e.mode = 'tele'; e.stateT = 0.62; e.dirX = dx / d; e.dirY = dy / d; e.facing = toP;
          ripple(e.x, e.y, '#ffd372', e.r * .7, 190, .5, 2);
        }
      } else if (e.mode === 'tele') {
        e.stateT -= dt; e.facing = Math.atan2(e.dirY, e.dirX);
        if (Math.random() < dt * 28) emitTrail(e.x + rand(-14, 14), e.y + rand(-14, 14), 0, -20);
        if (e.stateT <= 0) { e.mode = 'charge'; e.stateT = 0.35; Sound.dash(); }
      } else if (e.mode === 'charge') {
        e.stateT -= dt; e.facing = Math.atan2(e.dirY, e.dirX);
        e.x += e.dirX * 668 * dt; e.y += e.dirY * 668 * dt;
        if (Math.random() < dt * 36) emitTrail(e.x, e.y, -e.dirX * 100, -e.dirY * 100);
        if (e.stateT <= 0) { e.mode = 'rest'; e.stateT = 0.64; e.chargeCd = rand(2.1, 2.9); }
      } else {
        e.stateT -= dt;
        if (e.stateT <= 0) e.mode = 'idle';
      }
    } else if (e.type === 'crab') {
      const ratio = e.hp / e.maxHp;
      if (!e.phaseTwo && ratio < 0.48) {
        e.phaseTwo = true; state.shake = 18; Sound.bossRoar(); state.flash = .25;
        ripple(e.x, e.y, '#ffb18f', 60, 520, .8, 4);
        burst(e.x, e.y, '#ffb68a', 26, 360, .8, 4.5, 'bubble');
        showToast('渊底巨螯 · 潮压失控');
      }
      e.facing = toP;
      e.shootCd -= dt; e.summonCd -= dt; e.chargeCd -= dt;
      if (e.mode === 'idle') {
        if (d > 155) moveEnemy(e, toP, e.speed * (ratio < .48 ? 1.28 : 1), dt);
        if (e.shootCd <= 0) {
          e.pattern = (e.pattern + 1) % 2;
          if (e.pattern === 0) {
            const n = ratio < .48 ? 14 : 11, start = rand(TAU);
            for (let i = 0; i < n; i++) spawnEnemyBullet(e.x, e.y, start + i / n * TAU, 218, e.damage * .46, 'bubble', 8.5, '#ffad94');
            ripple(e.x, e.y, '#ffc2a3', e.r, 250, .4, 2);
          } else {
            const offs = ratio < .48 ? [-.42, -.28, -.14, 0, .14, .28, .42] : [-.3, -.15, 0, .15, .3];
            for (const o of offs) spawnEnemyBullet(e.x + Math.cos(toP) * e.r * .6, e.y + Math.sin(toP) * e.r * .6, toP + o, 268, e.damage * .52, 'orb', 8, '#ffd58f');
          }
          e.shootCd = ratio < .48 ? 1.62 : 2.12;
          Sound.enemyShoot(); state.shake = Math.max(state.shake, 3.5);
        }
        if (e.summonCd <= 0) {
          const aliveMinions = enemies.filter(en => !en.dead && !en.isBoss).length;
          if (aliveMinions < 6) {
            for (let i = 0; i < 2; i++) {
              const a = rand(TAU), dist = e.r + 48;
              const m = makeEnemy('shrimp', e.x + Math.cos(a) * dist, e.y + Math.sin(a) * dist, false);
              m.spawnT = 0.62; enemies.push(m);
              ripple(m.x, m.y, '#ffb08b', 10, 150, .45, 2);
            }
            Sound.enemyShoot();
          }
          e.summonCd = ratio < .48 ? 7.2 : 9;
        }
        if (e.chargeCd <= 0 && d > 110) {
          e.mode = 'tele'; e.modeT = .72; e.chargeDirX = dx / d; e.chargeDirY = dy / d;
          ripple(e.x, e.y, '#ffb18f', e.r * .8, 320, .6, 3);
        }
      } else if (e.mode === 'tele') {
        e.modeT -= dt; e.facing = Math.atan2(e.chargeDirY, e.chargeDirX);
        if (e.modeT <= 0) { e.mode = 'charge'; e.modeT = .46; Sound.dash(); }
      } else if (e.mode === 'charge') {
        e.modeT -= dt;
        const cs = ratio < .48 ? 735 : 630;
        e.x += e.chargeDirX * cs * dt; e.y += e.chargeDirY * cs * dt;
        if (Math.random() < dt * 48) emitTrail(e.x + rand(-35, 35), e.y + rand(-25, 25), -e.chargeDirX * 160, -e.chargeDirY * 160);
        if (e.modeT <= 0) { e.mode = 'rest'; e.modeT = .68; e.chargeCd = ratio < .48 ? 3.15 : 4.15; }
      } else if (e.mode === 'rest') {
        e.modeT -= dt; if (e.modeT <= 0) e.mode = 'idle';
      }
    }

    const margin = WORLD.pad + Math.max(0, e.r - 22);
    e.x = clamp(e.x, margin, WORLD.w - margin);
    e.y = clamp(e.y, margin, WORLD.h - margin);
    // 只把 AI 真正走出来的位移记进步态：被墙挡住或原地蓄力时不空踩。
    const stepRatio = dt > 0 ? clamp(Math.hypot(e.x - gaitX0, e.y - gaitY0) / Math.max(.001, e.speed * dt), 0, 1) : 0;
    e.moveBlend += (stepRatio - e.moveBlend) * (1 - Math.exp(-dt * 11));
    const gaitCadence = { oyster: 9.6, shrimp: 16, jelly: 7.2, angler: 6.4, crab: 5.6 }[e.type] || 8;
    e.gaitPhase = (e.gaitPhase + dt * gaitCadence * (.38 + .62 * stepRatio)) % TAU;

    if (!e.dead && e.spawnT <= 0 && e.contactCd <= 0) {
      const hitDist = e.r + player.r - 3;
      if (dist2(e.x, e.y, player.x, player.y) < hitDist * hitDist) {
        if ((e.type === 'crab' && e.mode === 'tele') || (e.type === 'angler' && e.mode === 'tele')) {
          // 蓄力时仍保持威胁，但给玩家一次闪开的机会
          e.contactCd = 0.14;
        } else {
          const wasHit = hurtPlayer(e.damage, e.x, e.y);
          e.contactCd = e.isBoss ? 0.45 : e.elite ? 0.55 : 0.68;
          if (!wasHit) e.contactCd = 0.18;
        }
      }
    }
  }

  // 轻量分离，避免敌人完全叠在一起
  for (let i = 0; i < enemies.length; i++) {
    const a = enemies[i]; if (a.dead || a.spawnT > 0) continue;
    for (let j = i + 1; j < enemies.length; j++) {
      const b = enemies[j]; if (b.dead || b.spawnT > 0) continue;
      const dx = b.x - a.x, dy = b.y - a.y; const minD = (a.r + b.r) * .82;
      const d = Math.hypot(dx, dy);
      if (d > 0.01 && d < minD) {
        const push = (minD - d) * 0.42;
        const nx = dx / d, ny = dy / d;
        const wa = a.isBoss ? 0 : b.isBoss ? 1 : .5;
        const wb = b.isBoss ? 0 : a.isBoss ? 1 : .5;
        a.x -= nx * push * 2 * wa; a.y -= ny * push * 2 * wa;
        b.x += nx * push * 2 * wb; b.y += ny * push * 2 * wb;
      }
    }
  }
  enemies = enemies.filter(e => !e.dead);
  if (boss && boss.dead) boss = null;
}

function updateEBullets(dt) {
  for (const b of eBullets) {
    if (b.dead) continue;
    b.age += dt; b.life -= dt;
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.type === 'bubble') { b.vx += Math.sin(b.age * 6 + b.spin) * 18 * dt; b.vy += Math.cos(b.age * 5 + b.spin) * 18 * dt; }
    if (b.life <= 0 || b.x < WORLD.pad - 20 || b.y < WORLD.pad - 20 || b.x > WORLD.w - WORLD.pad + 20 || b.y > WORLD.h - WORLD.pad + 20) { b.dead = true; continue; }
    if (dist2(b.x, b.y, player.x, player.y) < (b.r + player.r - 2) ** 2) {
      if (player.invuln <= 0 && player.dashTime <= 0) {
        if (hurtPlayer(b.damage, b.x - b.vx * .1, b.y - b.vy * .1)) b.dead = true;
      }
    }
  }
  eBullets = eBullets.filter(b => !b.dead);
}

function updatePBullets(dt) {
  for (const b of pBullets) {
    if (b.dead) continue;
    b.age += dt; b.life -= dt; b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.life <= 0 || b.x < WORLD.pad || b.x > WORLD.w - WORLD.pad || b.y < WORLD.pad || b.y > WORLD.h - WORLD.pad) { b.dead = true; continue; }
    for (const e of enemies) {
      if (e.dead || e.spawnT > .28 || b.hits.has(e.id)) continue;
      const rr = b.r + e.r;
      if (dist2(b.x, b.y, e.x, e.y) < rr * rr) {
        b.hits.add(e.id);
        const inv = 1 / (Math.hypot(b.vx, b.vy) || 1);
        burst(b.x, b.y, '#d2fdff', 5, 150, .25, 2, 'spark');
        damageEnemy(e, b.damage, b.vx * inv * 92, b.vy * inv * 92);
        if (b.pierce > 0) b.pierce -= 1; else { b.dead = true; }
        break;
      }
    }
  }
  pBullets = pBullets.filter(b => !b.dead);
}

function updatePickups(dt) {
  for (const p of pickups) {
    if (p.dead) continue;
    p.age += dt;
    const dx = player.x - p.x, dy = player.y - p.y, d = Math.hypot(dx, dy) || 1;
    if (state.clearing || d < 168) {
      const pull = state.clearing ? 1250 : 640;
      p.x += dx / d * pull * dt; p.y += dy / d * pull * dt;
    } else {
      p.x += p.vx * dt; p.y += p.vy * dt;
      const f = Math.exp(-4 * dt); p.vx *= f; p.vy *= f;
    }
    p.x = clamp(p.x, WORLD.pad + 12, WORLD.w - WORLD.pad - 12);
    p.y = clamp(p.y, WORLD.pad + 12, WORLD.h - WORLD.pad - 12);
    if (d < player.r + p.r + 5) {
      p.dead = true; healPlayer(p.value);
      burst(p.x, p.y, '#83ffd8', 8, 130, .45, 2.5, 'spark');
      ripple(p.x, p.y, '#8affdc', 7, 90, .28, 1.5);
      Sound.pickup();
    }
  }
  pickups = pickups.filter(p => !p.dead);
}

function updateEffects(dt) {
  for (const p of particles) {
    p.life -= dt;
    if (p.kind === 'ring') { p.r += p.grow * dt; continue; }
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.rise) p.y += p.rise * dt;
    const f = Math.exp(-(p.drag || 2.4) * dt); p.vx *= f; p.vy *= f;
  }
  particles = particles.filter(p => p.life > 0);
  for (const t of floatTexts) { t.life -= dt; t.y += t.vy * dt; t.vy *= Math.exp(-2.3 * dt); }
  floatTexts = floatTexts.filter(t => t.life > 0);
  for (const s of slashes) s.t += dt;
  slashes = slashes.filter(s => s.t < s.dur);
}

function updateCamera(dt) {
  const tx = VW >= WORLD.w ? (WORLD.w - VW) / 2 : clamp(player.x - VW / 2, 0, WORLD.w - VW);
  const ty = VH >= WORLD.h ? (WORLD.h - VH) / 2 : clamp(player.y - VH / 2, 0, WORLD.h - VH);
  const k = 1 - Math.exp(-7.5 * dt);
  cam.x = lerp(cam.x, tx, k); cam.y = lerp(cam.y, ty, k);
  state.shake *= Math.exp(-9 * dt);
  if (state.shake < 0.08) state.shake = 0;
  shakeX = rand(-state.shake, state.shake); shakeY = rand(-state.shake, state.shake);
  state.flash = Math.max(0, state.flash - dt * 1.6);
  state.hurtOverlay = Math.max(0, state.hurtOverlay - dt * 3.4);
  hurtEl.style.opacity = String(clamp(state.hurtOverlay, 0, 1));
}

function update(dt) {
  state.time += dt;
  art.frame = Math.floor(state.time * 1000 / art.frameMs) % art.frameCount;
  if (state.scene === 'playing' && !state.paused) {
    let d = dt;
    if (state.hitStop > 0) { state.hitStop -= dt; d *= .14; }
    state.runTime += dt; state.roomTime += dt;
    updatePlayer(d);
    updateEnemies(d);
    updatePBullets(d);
    updateEBullets(d);
    updatePickups(d);
    updateEffects(d);
    updateCamera(dt);
    if (state.clearing) {
      state.clearTimer -= dt;
      if (state.clearTimer <= 0) {
        state.clearing = false;
        // 只在这里记一场胜利：清场、Boss 算胜场；重载奖励页/重开本场都不会重复叠加。
        state.battles += 1;
        if (state.map && state.battleKind !== 'boss') state.map.sonar = Math.min(SONAR_MAX, (state.map.sonar || 0) + 1);
        if (state.battleKind === 'boss') finishRun(true); else openReward();
      }
    }
    updateHud();
  } else if (state.scene === 'map') {
    state.runTime += dt;
  } else if (state.scene === 'reward' || state.scene === 'gameover' || state.scene === 'victory') {
    updateEffects(dt * .5);
    updateCamera(dt);
  }
}

/* ───────────────────────────── 背景与配色 ───────────────────────────── */
const PALETTES = [
  { bg0: '#0a3340', bg1: '#061d2d', bg2: '#03111d', glow: '#40e4d6', accent: '#ff9e88', line: '#7beeff', ink: '#02121e' },
  { bg0: '#0a2949', bg1: '#071b35', bg2: '#030b1c', glow: '#4aaeff', accent: '#ff88ad', line: '#81d5ff', ink: '#031024' },
  { bg0: '#21174a', bg1: '#10102f', bg2: '#040818', glow: '#9d8aff', accent: '#ff7f93', line: '#c5b8ff', ink: '#08061d' },
];
let bgCanvas = null, bgPalette = PALETTES[0];
function paletteFor(depth) { return depth <= 3 ? PALETTES[0] : depth <= 6 ? PALETTES[1] : PALETTES[2]; }
function hexToRgba(hex, a) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
function roundRectPath(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

function buildBackground() {
  bgPalette = paletteFor(state.depth);
  const p = bgPalette;
  const c = document.createElement('canvas'); c.width = WORLD.w; c.height = WORLD.h;
  const g = c.getContext('2d');
  const rng = mulberry32((state.seed ^ Math.imul(state.depth + 7, 0x85ebca6b)) >>> 0);
  const R = (a = 1, b) => b === undefined ? rng() * a : a + rng() * (b - a);
  const W = WORLD.w, H = WORLD.h;

  let grd = g.createLinearGradient(0, 0, W * .4, H);
  grd.addColorStop(0, p.bg0); grd.addColorStop(.48, p.bg1); grd.addColorStop(1, p.bg2);
  g.fillStyle = grd; g.fillRect(0, 0, W, H);
  // 巨大的环境光斑
  g.save(); g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 9; i++) {
    const x = R(W), y = R(H), rad = R(250, 620);
    const rg = g.createRadialGradient(x, y, 0, x, y, rad);
    rg.addColorStop(0, hexToRgba(p.glow, R(.06, .13))); rg.addColorStop(.55, hexToRgba(p.glow, .035)); rg.addColorStop(1, hexToRgba(p.glow, 0));
    g.fillStyle = rg; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  g.restore();

  // 沉没的潮汐石盘 / 遗迹符环
  for (let i = 0; i < 7; i++) {
    const x = R(160, W - 160), y = R(140, H - 140), rad = R(110, 290), rot = R(TAU);
    g.save(); g.translate(x, y); g.rotate(rot);
    g.strokeStyle = hexToRgba(p.line, .075); g.lineWidth = 2;
    [1, .78, .52, .3].forEach((k, idx) => {
      g.beginPath(); g.arc(0, 0, rad * k, 0, TAU); g.setLineDash(idx === 1 ? [10, 18] : idx === 2 ? [3, 9] : []); g.stroke();
    });
    g.setLineDash([]);
    g.strokeStyle = hexToRgba(p.line, .05); g.lineWidth = 1.3;
    for (let j = 0; j < 8; j++) {
      const a = j / 8 * TAU;
      g.beginPath(); g.moveTo(Math.cos(a) * rad * .33, Math.sin(a) * rad * .33); g.lineTo(Math.cos(a) * rad * .76, Math.sin(a) * rad * .76); g.stroke();
      g.beginPath(); g.arc(Math.cos(a) * rad * .88, Math.sin(a) * rad * .88, 5 + (j % 3) * 2, 0, TAU); g.stroke();
    }
    g.restore();
  }
  // 地砖缝与潮纹
  g.lineWidth = 1.2;
  for (let i = 0; i < 18; i++) {
    const x0 = R(W), y0 = R(H);
    g.strokeStyle = hexToRgba(p.line, R(.035, .08));
    g.beginPath(); g.moveTo(x0, y0);
    g.bezierCurveTo(x0 + R(-260, 260), y0 + R(-70, 70), x0 + R(-320, 320), y0 + R(70, 220), x0 + R(-420, 420), y0 + R(-120, 240)); g.stroke();
  }
  // 细碎海砂与荧光浮游点
  for (let i = 0; i < 950; i++) {
    const x = R(W), y = R(H), r = R(.7, 2.7);
    g.fillStyle = i % 6 === 0 ? hexToRgba(p.accent, R(.14, .34)) : hexToRgba(i % 4 === 0 ? p.glow : p.line, R(.04, .2));
    g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  }
  // 低矮的沉没石柱 / 断墙阴影（纯装饰）
  for (let i = 0; i < 10; i++) {
    const x = R(130, W - 130), y = R(120, H - 120), w = R(55, 120), h = R(30, 76), rot = R(-.45, .45);
    g.save(); g.translate(x, y); g.rotate(rot);
    g.fillStyle = 'rgba(1,7,14,.23)'; roundRectPath(g, -w / 2 + 7, -h / 2 + 9, w, h, 12); g.fill();
    g.fillStyle = hexToRgba(p.line, .045); roundRectPath(g, -w / 2, -h / 2, w, h, 12); g.fill();
    g.strokeStyle = hexToRgba(p.line, .10); g.lineWidth = 1.4; g.stroke();
    g.restore();
  }

  // 边缘的珊瑚与海草
  function coral(x, y, ang, len, width, col, alpha, depth = 3) {
    if (depth <= 0 || len < 5) return;
    const x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len;
    g.strokeStyle = hexToRgba(col, alpha); g.lineWidth = width; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(ang + .4) * len * .55, y + Math.sin(ang + .4) * len * .55, x2, y2); g.stroke();
    coral(x2, y2, ang - R(.25, .55), len * R(.62, .8), width * .7, col, alpha * .9, depth - 1);
    coral(x2, y2, ang + R(.25, .55), len * R(.62, .8), width * .7, col, alpha * .9, depth - 1);
  }
  g.save(); g.shadowBlur = 14; g.shadowColor = hexToRgba(p.accent, .35);
  for (let i = 0; i < 26; i++) {
    let x, y, ang; const side = rng();
    if (side < .33) { x = R(80, W - 80); y = R(H - 94, H - 55); ang = -Math.PI / 2 + R(-.6, .6); }
    else if (side < .66) { x = R(80, W - 80); y = R(54, 98); ang = Math.PI / 2 + R(-.6, .6); }
    else if (side < .83) { x = R(56, 104); y = R(100, H - 100); ang = R(-.9, .9); }
    else { x = R(W - 104, W - 56); y = R(100, H - 100); ang = Math.PI + R(-.9, .9); }
    coral(x, y, ang, R(34, 76), R(3.2, 5.8), i % 3 === 0 ? p.accent : p.glow, R(.22, .46), 3);
  }
  g.restore();
  // 海草
  g.save(); g.lineCap = 'round';
  for (let i = 0; i < 42; i++) {
    let x = R(70, W - 70), y, dir;
    if (i % 2) { y = H - R(48, 78); dir = -1; } else { y = R(48, 74); dir = 1; }
    if (i % 5 === 0) { x = R(48, 90); y = R(100, H - 100); dir = 1; } else if (i % 7 === 0) { x = W - R(48, 90); y = R(100, H - 100); dir = -1; }
    g.strokeStyle = hexToRgba(p.glow, R(.13, .25)); g.lineWidth = R(1.7, 3);
    const hh = R(25, 70) * dir, bend = R(-28, 28);
    g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + bend, y + hh * .25, x - bend, y + hh * .7, x + bend * .5, y + hh); g.stroke();
  }
  g.restore();

  // 世界边界的遗迹外壁
  g.save();
  g.strokeStyle = 'rgba(0,5,12,.75)'; g.lineWidth = 22; roundRectPath(g, 28, 28, W - 56, H - 56, 50); g.stroke();
  g.shadowBlur = 22; g.shadowColor = hexToRgba(p.glow, .55);
  g.strokeStyle = hexToRgba(p.line, .48); g.lineWidth = 3; roundRectPath(g, 39, 39, W - 78, H - 78, 40); g.stroke();
  g.shadowBlur = 0; g.strokeStyle = hexToRgba(p.accent, .22); g.lineWidth = 1.2; roundRectPath(g, 49, 49, W - 98, H - 98, 33); g.stroke();
  // 沿边的符文光点
  for (let i = 0; i < 56; i++) {
    const t = rng();
    let x, y; const edge = i % 4;
    if (edge === 0) { x = 60 + t * (W - 120); y = 50; } else if (edge === 1) { x = 60 + t * (W - 120); y = H - 50; }
    else if (edge === 2) { x = 50; y = 60 + t * (H - 120); } else { x = W - 50; y = 60 + t * (H - 120); }
    g.fillStyle = hexToRgba(i % 3 ? p.line : p.accent, R(.25, .6)); g.beginPath(); g.arc(x, y, R(1.1, 2.8), 0, TAU); g.fill();
  }
  g.restore();
  bgCanvas = c;
}

/* ───────────────────────────── 主渲染 ───────────────────────────── */
function drawPlankton(t) {
  ctx.save();
  for (let i = 0; i < 46; i++) {
    const h1 = (Math.sin(i * 127.1 + 3.7) * 43758.5453) % 1 + 1, h2 = (Math.sin(i * 311.7 + 9.2) * 43758.5453) % 1 + 1;
    const h3 = (Math.sin(i * 74.7 + 5.1) * 24634.6345) % 1 + 1, h4 = (Math.sin(i * 49.3 + 1.3) * 19341.233) % 1 + 1;
    const rnd1 = h1 - Math.floor(h1), rnd2 = h2 - Math.floor(h2), rnd3 = h3 - Math.floor(h3), rnd4 = h4 - Math.floor(h4);
    const x = ((rnd1 * (VW + 80) + t * (6 + rnd2 * 15) + Math.sin(t * .35 + i) * 22) % (VW + 80) + VW + 80) % (VW + 80) - 40;
    const y = VH - ((rnd3 * (VH + 100) + t * (11 + rnd4 * 24)) % (VH + 100)) + 45;
    const r = .8 + rnd4 * 2.8;
    ctx.fillStyle = `rgba(159,241,255,${.08 + rnd2 * .19})`;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    if (i % 8 === 0) { ctx.strokeStyle = `rgba(171,244,255,${.11 + rnd2 * .12})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, r + 2.4, 0, TAU); ctx.stroke(); }
  }
  ctx.restore();
}

function drawMenuBackdrop(t) {
  const p = PALETTES[0];
  const g = ctx.createLinearGradient(0, 0, 0, VH);
  g.addColorStop(0, '#031927'); g.addColorStop(.55, '#041421'); g.addColorStop(1, '#020a13');
  ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
  if (bgCanvas) {
    const scale = Math.max(VW / WORLD.w, VH / WORLD.h);
    const dw = WORLD.w * scale, dh = WORLD.h * scale;
    const dx = (VW - dw) / 2 + Math.sin(t * .12) * 14, dy = (VH - dh) / 2 + Math.cos(t * .1) * 10;
    ctx.save(); ctx.globalAlpha = .72; ctx.drawImage(bgCanvas, dx, dy, dw, dh); ctx.restore();
  }
  // 海底光柱
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 5; i++) {
    const sway = Math.sin(t * .17 + i * 1.7) * 70;
    const x = VW * (.12 + i * .2) + sway;
    const w = 70 + i * 16;
    const gr = ctx.createLinearGradient(x, 0, x + w, VH);
    gr.addColorStop(0, 'rgba(94,224,242,.09)'); gr.addColorStop(.5, 'rgba(74,196,219,.035)'); gr.addColorStop(1, 'rgba(58,160,190,0)');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(x, -20); ctx.lineTo(x + w, -20); ctx.lineTo(x + w * 2.6 + 130, VH + 20); ctx.lineTo(x + 80, VH + 20); ctx.closePath(); ctx.fill();
  }
  // 远处游过的荧光水母剪影
  for (let i = 0; i < 4; i++) {
    const x = VW * (.12 + i * .25) + Math.sin(t * .18 + i * 2) * 48;
    const y = VH * (.26 + (i % 2) * .18) + Math.sin(t * .55 + i) * 22;
    const s = 24 + i * 7;
    ctx.save(); ctx.globalAlpha = .11 + i * .018; ctx.translate(x, y); ctx.scale(s / 24, s / 24);
    const rg = ctx.createRadialGradient(-5, -8, 2, 0, 0, 30); rg.addColorStop(0, '#c8f8ff'); rg.addColorStop(.5, 'rgba(84,214,236,.6)'); rg.addColorStop(1, 'rgba(32,148,192,0)');
    ctx.fillStyle = rg; ctx.beginPath(); ctx.ellipse(0, 0, 27, 21, 0, Math.PI, 0); ctx.lineTo(22, 5); ctx.lineTo(10, 0); ctx.lineTo(0, 7); ctx.lineTo(-11, 1); ctx.lineTo(-23, 6); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(140,236,250,.55)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(k * 8, 3); ctx.bezierCurveTo(k * 8 + Math.sin(t * 1.1 + k) * 9, 20, k * 8 - Math.sin(t + k) * 7, 34, k * 8 + Math.sin(t * .8 + i + k) * 8, 48); ctx.stroke(); }
    ctx.restore();
  }
  ctx.restore();
  drawPlankton(t);
}

function drawBackgroundView() {
  ctx.save(); ctx.translate(shakeX, shakeY);
  if (VW <= WORLD.w && VH <= WORLD.h && cam.x >= 0 && cam.y >= 0 && cam.x + VW <= WORLD.w && cam.y + VH <= WORLD.h) {
    ctx.drawImage(bgCanvas, cam.x, cam.y, VW, VH, 0, 0, VW, VH);
  } else {
    ctx.save(); ctx.translate(-cam.x, -cam.y); ctx.drawImage(bgCanvas, 0, 0); ctx.restore();
  }
  ctx.restore();
}

function drawPickups(t) {
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const p of pickups) {
    const pulse = 1 + Math.sin(t * 5 + p.age * 5) * .1;
    ctx.save(); ctx.translate(p.x, p.y);
    const gr = ctx.createRadialGradient(0, 0, 1, 0, 0, 27 * pulse);
    gr.addColorStop(0, 'rgba(190,255,238,.7)'); gr.addColorStop(.35, 'rgba(91,255,208,.36)'); gr.addColorStop(1, 'rgba(70,255,200,0)');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, 27 * pulse, 0, TAU); ctx.fill();
    ctx.fillStyle = '#a9ffe6'; ctx.beginPath(); ctx.arc(0, 0, 7.5 * pulse, 0, TAU); ctx.fill();
    ctx.fillStyle = '#f5fffc'; ctx.beginPath(); ctx.arc(-2, -2, 2.5, 0, TAU); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  // 治疗球的十字更清楚，画在普通层
  for (const p of pickups) {
    ctx.save(); ctx.translate(p.x, p.y); ctx.strokeStyle = '#0b6f68'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-3.2, 0); ctx.lineTo(3.2, 0); ctx.moveTo(0, -3.2); ctx.lineTo(0, 3.2); ctx.stroke(); ctx.restore();
  }
}

function drawSlash(s) {
  const k = clamp(s.t / s.dur, 0, 1);
  const ease = 1 - Math.pow(1 - k, 2.2);
  const fade = Math.pow(1 - k, .7);
  const half = 1.06;
  const from = s.dir > 0 ? -half : half;
  const to = from + s.dir * 2 * half * ease;
  const radius = s.range * (0.8 + ease * .22);
  ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.angle);
  ctx.lineCap = 'round';
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = `rgba(66,222,255,${.22 * fade})`; ctx.lineWidth = 30 * fade + 3;
  ctx.beginPath(); ctx.arc(0, 0, radius, from, to, s.dir < 0); ctx.stroke();
  ctx.strokeStyle = `rgba(166,249,255,${.82 * fade})`; ctx.lineWidth = 8 * fade + 1.2;
  ctx.beginPath(); ctx.arc(0, 0, radius + 3, from, to, s.dir < 0); ctx.stroke();
  ctx.strokeStyle = `rgba(255,245,235,${.92 * fade})`; ctx.lineWidth = 2.3;
  ctx.beginPath(); ctx.arc(0, 0, radius + 6, from, to, s.dir < 0); ctx.stroke();
  // 珊瑚色的刃缘
  ctx.strokeStyle = `rgba(255,150,132,${.52 * fade})`; ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.arc(0, 0, radius - 2, from + s.dir * .15, to, s.dir < 0); ctx.stroke();
  ctx.restore();
}

function drawPlayerGhost(tr) {
  const a = clamp(tr.life / tr.maxLife, 0, 1) * .33;
  if (art.ready) {
    const w = ART_FRAME.w, h = ART_FRAME.h;
    const f = (tr.frame === undefined ? art.frame : tr.frame) % art.frameCount;
    ctx.save(); ctx.translate(tr.x, tr.y); ctx.rotate(tr.facing);
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = clamp(a * 1.15, 0, .46);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(art.sheet, f * w, 0, w, h, -w, -h, w * 2, h * 2);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = `rgba(194,250,255,${a * 1.1})`; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(0, 0, 41 + (1 - tr.life / tr.maxLife) * 11, 0, TAU); ctx.stroke();
    ctx.restore();
    return;
  }
  ctx.save(); ctx.translate(tr.x, tr.y); ctx.rotate(tr.facing); ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = `rgba(110,239,255,${a})`;
  ctx.beginPath(); ctx.moveTo(-8, -7); ctx.quadraticCurveTo(-34, 0, -48, Math.sin(tr.life * 30) * 6); ctx.lineTo(-20, 8); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, 0, 21, 16, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = `rgba(206,250,255,${a * .9})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, 25 + (1 - tr.life / tr.maxLife) * 8, 0, TAU); ctx.stroke();
  ctx.restore();
}

/** 小鲸灵手中的当前武器：沿用原来的珊瑚刃 / 珠光球，但握点与新立绘的体型相配。 */
function drawWeaponRig() {
  ctx.save();
  if (player.weapon === 0) {
    ctx.save(); ctx.rotate(.16); ctx.strokeStyle = '#ff9c8d'; ctx.shadowColor = '#ff8e82'; ctx.shadowBlur = 12; ctx.lineWidth = 4.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(13, 22); ctx.lineTo(55, 12); ctx.stroke();
    ctx.strokeStyle = '#ffe2ca'; ctx.shadowBlur = 0; ctx.lineWidth = 1.35; ctx.beginPath(); ctx.moveTo(25, 20); ctx.lineTo(52, 13); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,171,148,.8)'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(50, 12.6); ctx.lineTo(60, 7.4); ctx.stroke();
    ctx.restore();
  } else {
    ctx.save(); ctx.translate(48, 9);
    ctx.strokeStyle = 'rgba(129,233,255,.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-10, 7); ctx.lineTo(-24, 17); ctx.stroke();
    ctx.fillStyle = '#d6fdff'; ctx.shadowColor = '#85f5ff'; ctx.shadowBlur = 14; ctx.beginPath(); ctx.arc(0, 0, 5.2, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.shadowBlur = 0; ctx.beginPath(); ctx.arc(-1.3, -1.4, 1.8, 0, TAU); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

/** 像素小鲸灵的局内图层：8 帧尾摆精灵 + 朝向 + 轻浮沉 + 武器挂点。 */
function drawPlayerArt(t) {
  const w = ART_FRAME.w, h = ART_FRAME.h;
  ctx.save(); ctx.translate(player.x, player.y);
  ctx.fillStyle = 'rgba(0,6,16,.36)'; ctx.beginPath(); ctx.ellipse(2, 14, 36, 14, 0, 0, TAU); ctx.fill();
  const blink = player.invuln > 0 && player.dashTime <= 0 ? (Math.sin(t * 45) > -.25 ? 1 : .48) : 1;
  ctx.globalAlpha = blink;
  // 水下柔光；亮白裙与鱼尾需要一点冷色的轮廓托举。
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const aura = ctx.createRadialGradient(0, 0, 5, 0, 0, 64);
  aura.addColorStop(0, 'rgba(135,241,255,.27)'); aura.addColorStop(.5, 'rgba(74,202,255,.10)'); aura.addColorStop(1, 'rgba(60,180,255,0)');
  ctx.fillStyle = aura; ctx.beginPath(); ctx.arc(0, 0, 64, 0, TAU); ctx.fill();
  ctx.restore();
  ctx.save(); ctx.rotate(player.facing);
  const bob = Math.sin(t * 2.7) * 1.5;
  const roll = Math.sin(t * 2.7 - .8) * .028 + (player.moving ? Math.sin(t * 5.4) * .018 : 0);
  ctx.translate(0, bob); ctx.rotate(roll);
  ctx.imageSmoothingEnabled = false;
  const f = art.frame % art.frameCount;
  ctx.drawImage(art.sheet, f * w, 0, w, h, -w, -h, w * 2, h * 2);
  ctx.restore();
  drawWeaponRig();
  if (player.hitFlash > 0) {
    ctx.strokeStyle = `rgba(255,255,255,${player.hitFlash * 4})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, 42, 0, TAU); ctx.stroke();
  }
  ctx.restore();
}

function drawPlayer(t) {
  for (const tr of player.trail) drawPlayerGhost(tr);
  if (art.ready) { drawPlayerArt(t); return; }
  ctx.save(); ctx.translate(player.x, player.y);
  ctx.fillStyle = 'rgba(0,6,16,.38)'; ctx.beginPath(); ctx.ellipse(3, 10, 27, 16, 0, 0, TAU); ctx.fill();
  const blink = player.invuln > 0 && player.dashTime <= 0 ? (Math.sin(t * 45) > -.25 ? 1 : .48) : 1;
  ctx.globalAlpha = blink;
  // 水下柔光
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const aura = ctx.createRadialGradient(0, 0, 4, 0, 0, 52);
  aura.addColorStop(0, 'rgba(130,245,255,.28)'); aura.addColorStop(.55, 'rgba(71,205,255,.10)'); aura.addColorStop(1, 'rgba(60,180,255,0)');
  ctx.fillStyle = aura; ctx.beginPath(); ctx.arc(0, 0, 52, 0, TAU); ctx.fill(); ctx.restore();
  ctx.rotate(player.facing);
  const wag = Math.sin(t * 8.2) * 7 + Math.sin(t * 3.4) * 2.5;
  // 鲸尾
  let tail = ctx.createLinearGradient(-62, 0, -8, 0); tail.addColorStop(0, '#8bf2ff'); tail.addColorStop(1, '#38b7dd');
  ctx.fillStyle = tail; ctx.shadowColor = '#58eaff'; ctx.shadowBlur = 13;
  ctx.beginPath(); ctx.moveTo(-7, -7);
  ctx.quadraticCurveTo(-25, -5, -42, wag - 4);
  ctx.quadraticCurveTo(-53, wag - 14, -62, wag - 18);
  ctx.quadraticCurveTo(-54, wag - 2, -47, wag + 1);
  ctx.quadraticCurveTo(-55, wag + 8, -63, wag + 19);
  ctx.quadraticCurveTo(-50, wag + 14, -41, wag + 5);
  ctx.quadraticCurveTo(-24, 9, -7, 8); ctx.closePath(); ctx.fill();
  ctx.shadowBlur = 0; ctx.strokeStyle = 'rgba(5,50,78,.5)'; ctx.lineWidth = 1.5; ctx.stroke();
  // 小鳍
  ctx.fillStyle = '#5ddcf2';
  ctx.beginPath(); ctx.ellipse(-4, -17, 9, 5, -.6, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(-4, 17, 9, 5, .6, 0, TAU); ctx.fill();
  // 发光的小小躯体
  const body = ctx.createRadialGradient(-5, -6, 2, 0, 0, 24);
  body.addColorStop(0, '#f4feff'); body.addColorStop(.32, '#9ff4ff'); body.addColorStop(.72, '#3bc4e7'); body.addColorStop(1, '#147ca5');
  ctx.fillStyle = body; ctx.shadowColor = '#6eefff'; ctx.shadowBlur = 16;
  ctx.beginPath(); ctx.ellipse(0, 0, 22, 17.5, 0, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;
  ctx.strokeStyle = '#06354d'; ctx.lineWidth = 2.1; ctx.stroke();
  // 脸颊与眼睛
  ctx.fillStyle = 'rgba(255,151,150,.42)'; ctx.beginPath(); ctx.arc(9, -10, 3.2, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(9, 10, 3.2, 0, TAU); ctx.fill();
  ctx.fillStyle = '#062539'; ctx.beginPath(); ctx.ellipse(10, -6.2, 2.7, 3.2, 0, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(10, 6.2, 2.7, 3.2, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(10.8, -7.1, .9, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(10.8, 5.3, .9, 0, TAU); ctx.fill();
  // 当前武器的小小剪影
  if (player.weapon === 0) {
    ctx.save(); ctx.rotate(.2); ctx.strokeStyle = '#ff9c8d'; ctx.shadowColor = '#ff8e82'; ctx.shadowBlur = 10; ctx.lineWidth = 3.8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(4, 15); ctx.lineTo(36, 9); ctx.stroke();
    ctx.strokeStyle = '#ffe2ca'; ctx.shadowBlur = 0; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(14, 13.4); ctx.lineTo(33, 9.8); ctx.stroke(); ctx.restore();
  } else {
    ctx.save(); ctx.translate(16, 12); ctx.fillStyle = '#d6fdff'; ctx.shadowColor = '#85f5ff'; ctx.shadowBlur = 12; ctx.beginPath(); ctx.arc(0, 0, 4.2, 0, TAU); ctx.fill(); ctx.restore();
  }
  if (player.hitFlash > 0) {
    ctx.strokeStyle = `rgba(255,255,255,${player.hitFlash * 4})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, 28, 0, TAU); ctx.stroke();
  }
  ctx.restore();
}

function drawPBullets(t) {
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const b of pBullets) {
    ctx.save(); ctx.translate(b.x, b.y);
    const trail = ctx.createLinearGradient(0, 0, -b.vx * .028, -b.vy * .028);
    trail.addColorStop(0, 'rgba(118,244,255,.55)'); trail.addColorStop(1, 'rgba(90,230,255,0)');
    ctx.strokeStyle = trail; ctx.lineWidth = 5.4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-b.vx * .028, -b.vy * .028); ctx.stroke();
    const gr = ctx.createRadialGradient(0, 0, 1, 0, 0, b.r * 2.8);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(.28, '#c4fcff'); gr.addColorStop(.55, 'rgba(71,225,255,.6)'); gr.addColorStop(1, 'rgba(50,190,255,0)');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, b.r * 2.8, 0, TAU); ctx.fill();
    ctx.fillStyle = '#f4ffff'; ctx.beginPath(); ctx.arc(0, 0, b.r * .52, 0, TAU); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function drawEBullets(t) {
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const b of eBullets) {
    ctx.save(); ctx.translate(b.x, b.y);
    let col = b.color;
    if (b.type === 'ink') col = '#c28cff'; else if (b.type === 'bubble') col = '#ff9d8c'; else if (b.type === 'orb') col = '#ffd182';
    const gr = ctx.createRadialGradient(-b.r * .25, -b.r * .25, 1, 0, 0, b.r * 2.5);
    gr.addColorStop(0, '#fff8ef'); gr.addColorStop(.28, col); gr.addColorStop(.6, hexToRgba(col, .62)); gr.addColorStop(1, hexToRgba(col, 0));
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, b.r * 2.5, 0, TAU); ctx.fill();
    ctx.strokeStyle = hexToRgba('#ffffff', .55); ctx.lineWidth = 1.1; ctx.beginPath(); ctx.arc(0, 0, b.r * .68, 0, TAU); ctx.stroke();
    if (b.type === 'orb') { ctx.fillStyle = 'rgba(255,250,235,.9)'; ctx.beginPath(); ctx.arc(-b.r * .23, -b.r * .23, b.r * .23, 0, TAU); ctx.fill(); }
    if (b.type === 'bubble') { ctx.strokeStyle = hexToRgba('#ffded2', .75); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(0, 0, b.r * .48, 0, TAU); ctx.stroke(); }
    ctx.restore();
  }
  ctx.restore();
}

function drawParticles() {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const p of particles) {
    if (p.kind === 'ring') continue;
    const a = clamp(p.life / p.maxLife, 0, 1);
    if (p.kind === 'bubble') {
      ctx.strokeStyle = hexToRgba(p.color, a * .62); ctx.lineWidth = 1.05;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, TAU); ctx.stroke();
    } else {
      ctx.fillStyle = hexToRgba(p.color, a * (p.kind === 'spark' ? .95 : .8));
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (p.kind === 'spark' ? a * .8 + .25 : 1), 0, TAU); ctx.fill();
    }
  }
  ctx.restore();
  ctx.save();
  for (const p of particles) {
    if (p.kind !== 'ring') continue;
    const a = clamp(p.life / p.maxLife, 0, 1);
    ctx.strokeStyle = hexToRgba(p.color, a * .65); ctx.lineWidth = p.width * (a * .6 + .4);
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.stroke();
  }
  ctx.restore();
}

function drawFloatTexts() {
  ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const t of floatTexts) {
    const a = clamp(t.life / t.maxLife, 0, 1);
    ctx.globalAlpha = Math.min(1, a * 1.8);
    ctx.font = `800 ${t.size}px "Microsoft YaHei UI","Microsoft YaHei",sans-serif`;
    ctx.lineWidth = 3.4; ctx.strokeStyle = 'rgba(1,10,20,.78)'; ctx.strokeText(t.text, t.x, t.y);
    ctx.fillStyle = t.color; ctx.fillText(t.text, t.x, t.y);
  }
  ctx.restore();
}

/* ───────────────────────────── 敌人造型 ───────────────────────────── */
/** 牡蛎卫兵离线原画的运行时骨骼：像素壳底图 + 8 节可旋转、可伸展的奶白鞭臂。 */
function drawOysterArt(e, t) {
  if (!oart.ready || !OYSTER_ART) return false;
  const info = OYSTER_ART.rigInfo, disp = OYSTER_ART.display, sc = disp.scale;
  const pose = oysterPose(e);
  if (!pose) return false;
  const look = enemyGaitLook(e);
  ctx.save();
  ctx.translate(e.x, e.y);
  // 贴地软影
  ctx.fillStyle = 'rgba(6,3,24,.34)';
  ctx.beginPath(); ctx.ellipse(2, 19, 54, 20, 0, 0, TAU); ctx.fill();
  const bob = Math.sin(e.age * 2.25 + e.id) * 1.25;
  const idleSway = pose.u > 0 ? 0 : Math.sin(e.age * 1.65 + e.id * 1.7) * 0.026;
  const lashLean = pose.u > 0 ? Math.sin(pose.u * Math.PI) * -0.035 : 0;
  ctx.rotate(e.facing + idleSway + lashLean + look.rock);
  ctx.imageSmoothingEnabled = false;
  // 不加外露的脚：由整个壳身左右摇摆、随步点轻轻抬起再落下表现行走，鞭臂跟着同一重心摆动。
  ctx.translate(0, bob + look.hop);
  const bw = info.logicalWidth * sc, bh = info.logicalHeight * sc;
  ctx.drawImage(oart.base, -bw / 2, -bh / 2, bw, bh);
  // 沿关节逐节正向运动学摆放；伸展时每节随波形拉长，静止时正好拼回例图的姿态。
  let jx = pose.pivot[0] * sc, jy = pose.pivot[1] * sc;
  let sx = 0;
  for (let i = 0; i < info.widths.length; i++) {
    const w = info.widths[i], ang = pose.angles[i];
    const dw = w * sc * pose.ext[i];
    ctx.save();
    ctx.translate(jx, jy);
    ctx.rotate(ang);
    ctx.drawImage(oart.rig, sx, 0, w, info.ribbonHeight, -.35, -info.half * sc, dw + .7, info.ribbonHeight * sc);
    ctx.restore();
    const d = w * pose.ext[i] * sc;
    jx += Math.cos(ang) * d; jy += Math.sin(ang) * d;
    sx += w;
  }
  ctx.restore();
  return true;
}

function drawEnemyBody(e, t) {
  const flash = e.hitFlash > 0;
  if (e.elite) {
    ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(t * .6);
    ctx.strokeStyle = 'rgba(255,216,139,.62)'; ctx.lineWidth = 2; ctx.setLineDash([8, 7]);
    ctx.shadowColor = '#ffd88b'; ctx.shadowBlur = 10;
    ctx.beginPath(); ctx.arc(0, 0, e.r + (e.type === 'oyster' ? 20 : 8), 0, TAU); ctx.stroke();
    ctx.setLineDash([]); ctx.restore();
  }
  if (e.type === 'oyster' && oart.ready && drawOysterArt(e, t)) return;
  if (e.type === 'oyster') {
    ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(e.facing);
    ctx.fillStyle = 'rgba(0,5,12,.34)'; ctx.beginPath(); ctx.ellipse(2, 9, 26, 17, 0, 0, TAU); ctx.fill();
    const shell = ctx.createRadialGradient(-9, -8, 2, 0, 0, 32);
    shell.addColorStop(0, e.elite ? '#ffe0ba' : '#ffc0a2'); shell.addColorStop(.38, '#e87879'); shell.addColorStop(.8, '#92365e'); shell.addColorStop(1, '#481b40');
    ctx.fillStyle = shell; ctx.shadowColor = '#ff8f8d'; ctx.shadowBlur = e.hitFlash > 0 ? 22 : 10;
    ctx.beginPath(); ctx.moveTo(-25, 0); ctx.bezierCurveTo(-22, -19, -9, -23, 4, -21); ctx.bezierCurveTo(18, -21, 26, -11, 26, 0); ctx.bezierCurveTo(26, 11, 18, 21, 4, 21); ctx.bezierCurveTo(-9, 23, -22, 19, -25, 0); ctx.closePath(); ctx.fill(); ctx.shadowBlur = 0;
    ctx.strokeStyle = '#3a1435'; ctx.lineWidth = 2.1; ctx.stroke();
    // 牡蛎壳的放射纹
    ctx.strokeStyle = 'rgba(86,30,70,.55)'; ctx.lineWidth = 1.6;
    for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(16, i * 2.4); ctx.quadraticCurveTo(-4, i * 6.3, -22, i * 5.8); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(255,222,198,.38)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.ellipse(-6, -10, 12, 5, -.2, 0, TAU); ctx.stroke();
    // 壳口里的珠光
    ctx.fillStyle = '#36132e'; ctx.beginPath(); ctx.ellipse(12, 0, 9, 12, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff1d2'; ctx.shadowColor = '#ffd88f'; ctx.shadowBlur = 12; ctx.beginPath(); ctx.arc(15.5, 0, 5.2, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;
    ctx.fillStyle = '#231126'; ctx.beginPath(); ctx.arc(17, 0, 2.3, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.beginPath(); ctx.arc(14.8, -1.8, 1.1, 0, TAU); ctx.fill();
    // 背上的珊瑚棘
    ctx.fillStyle = e.elite ? '#ffe1a0' : '#ff9e8b'; ctx.strokeStyle = '#5b2149'; ctx.lineWidth = 1.2;
    for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(-10 + i * 8, -19); ctx.lineTo(-14 + i * 8, -28); ctx.lineTo(-4 + i * 8, -21); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    ctx.restore();
  } else if (e.type === 'jelly') {
    const look = enemyGaitLook(e);
    const pump = Math.sin(look.phase);
    ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(e.facing + Math.PI / 2);
    ctx.fillStyle = 'rgba(0,5,12,.28)'; ctx.beginPath(); ctx.ellipse(0, 11, 23, 14, 0, 0, TAU); ctx.fill();
    ctx.translate(0, look.hop * .45);
    ctx.scale(1 + .055 * pump + .085 * look.blend * pump, 1 - .05 * pump - .085 * look.blend * pump);
    // 飘动的触手
    ctx.lineCap = 'round';
    for (let i = -2; i <= 2; i++) {
      const x = i * 6.4, wob = Math.sin(look.phase * 1.65 + i * 1.25) * (3.2 + 3.0 * look.blend);
      ctx.strokeStyle = i % 2 ? 'rgba(255,173,238,.78)' : 'rgba(193,157,255,.8)'; ctx.lineWidth = i === 0 ? 2.5 : 2;
      ctx.beginPath(); ctx.moveTo(x, 8); ctx.bezierCurveTo(x + wob, 16, x - wob, 22, x + wob * .8, 31 + Math.abs(i) * 1.5); ctx.stroke();
    }
    const bell = ctx.createRadialGradient(-6, -8, 1, 0, -1, 25);
    bell.addColorStop(0, '#fff0ff'); bell.addColorStop(.35, '#d2a6ff'); bell.addColorStop(.78, e.elite ? '#b47dff' : '#8050da'); bell.addColorStop(1, '#45228e');
    ctx.fillStyle = bell; ctx.shadowColor = '#c095ff'; ctx.shadowBlur = flash ? 24 : 13;
    ctx.beginPath(); ctx.ellipse(0, -3, 19, 17, 0, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;
    ctx.strokeStyle = '#2b155f'; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,238,255,.38)'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.ellipse(-6, -9, 9, 4, -.5, 0, TAU); ctx.stroke();
    // 小裙边
    ctx.strokeStyle = 'rgba(255,200,248,.55)'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(-15, 7); ctx.quadraticCurveTo(-9, 13, -3, 8); ctx.quadraticCurveTo(3, 13, 9, 8); ctx.quadraticCurveTo(13, 12, 16, 6); ctx.stroke();
    ctx.fillStyle = '#281045'; ctx.beginPath(); ctx.arc(-6, -6, 2.4, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(6, -6, 2.4, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(-5.2, -7, .9, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(6.8, -7, .9, 0, TAU); ctx.fill();
    ctx.restore();
  } else if (e.type === 'angler') {
    const look = enemyGaitLook(e);
    ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(e.facing + look.rock * .55); ctx.translate(0, look.hop * .45);
    ctx.fillStyle = 'rgba(0,5,12,.36)'; ctx.beginPath(); ctx.ellipse(0, 10, 29, 18, 0, 0, TAU); ctx.fill();
    // 尾鳍绕着尾根摆：游动越用力，摆幅越大。
    ctx.save(); ctx.translate(-17, 0); ctx.rotate(Math.sin(look.phase) * (.15 + .22 * look.blend)); ctx.translate(17, 0);
    ctx.fillStyle = '#146174'; ctx.strokeStyle = '#041f2f'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-17, 0); ctx.lineTo(-36, -15); ctx.quadraticCurveTo(-30, 0, -36, 15); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#1e7786'; ctx.beginPath(); ctx.moveTo(-4, -15); ctx.lineTo(-15, -29); ctx.lineTo(4, -19); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-4, 15); ctx.lineTo(-15, 29); ctx.lineTo(4, 19); ctx.closePath(); ctx.fill();
    ctx.restore();
    const body = ctx.createRadialGradient(-7, -8, 2, 0, 0, 28);
    body.addColorStop(0, '#4cc1c8'); body.addColorStop(.42, e.mode === 'tele' ? '#378697' : '#1f6b7c'); body.addColorStop(1, '#082e43');
    ctx.fillStyle = body; ctx.beginPath(); ctx.ellipse(0, 0, 23, 19.5, 0, 0, TAU); ctx.fill();
    ctx.shadowColor = e.mode === 'tele' ? '#ffd372' : '#48d8e8'; ctx.shadowBlur = e.mode === 'tele' ? 24 : 9;
    ctx.strokeStyle = e.mode === 'tele' ? '#ffe0a0' : '#041d2d'; ctx.lineWidth = e.mode === 'tele' ? 2.4 : 1.8; ctx.stroke(); ctx.shadowBlur = 0;
    // 背上的斑纹
    ctx.fillStyle = 'rgba(103,233,230,.24)'; ctx.beginPath(); ctx.ellipse(-7, -7, 9, 5, -.25, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.18)'; [[-17, 7], [-8, 12], [3, 11]].forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, 2, 0, TAU); ctx.fill(); });
    // 牙齿与脸
    ctx.fillStyle = '#04131e'; ctx.beginPath(); ctx.ellipse(12, 5.5, 10, 6.5, .1, 0, TAU); ctx.fill();
    ctx.fillStyle = '#f0ffe7';
    for (let i = 0; i < 4; i++) { const x = 6 + i * 4.6; ctx.beginPath(); ctx.moveTo(x, 2); ctx.lineTo(x + 2, 6); ctx.lineTo(x + 4, 2); ctx.fill(); }
    ctx.fillStyle = '#ffe993'; ctx.shadowColor = '#ffd372'; ctx.shadowBlur = 9; ctx.beginPath(); ctx.arc(4.5, -6.5, 4.1, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;
    ctx.fillStyle = '#102031'; ctx.beginPath(); ctx.arc(5.3, -6.5, 1.9, 0, TAU); ctx.fill();
    // 发光的“小灯笼”
    const pulse = e.mode === 'tele' ? 1.25 + Math.sin(t * 15 + e.id) * .18 : e.mode === 'charge' ? 1.1 : 1;
    ctx.strokeStyle = '#4aa0a8'; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(3, -15); ctx.quadraticCurveTo(15, -30, 28, -19); ctx.stroke();
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const lg = ctx.createRadialGradient(29, -18, 1, 29, -18, 26 * pulse);
    lg.addColorStop(0, 'rgba(255,246,196,.85)'); lg.addColorStop(.35, 'rgba(255,211,114,.46)'); lg.addColorStop(1, 'rgba(255,170,80,0)');
    ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(29, -18, 26 * pulse, 0, TAU); ctx.fill(); ctx.restore();
    ctx.fillStyle = '#fff5c6'; ctx.beginPath(); ctx.arc(29, -18, 5.2 * pulse, 0, TAU); ctx.fill();
    ctx.restore();
  } else if (e.type === 'shrimp') {
    const look = enemyGaitLook(e);
    ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(e.facing + look.rock * .65);
    ctx.fillStyle = 'rgba(0,5,12,.28)'; ctx.beginPath(); ctx.ellipse(0, 8, 24, 12, 0, 0, TAU); ctx.fill();
    ctx.translate(0, look.hop * .55);
    // 尾扇
    const sw = Math.sin(look.phase) * (.14 + .28 * look.blend);
    ctx.fillStyle = '#ff837e'; ctx.strokeStyle = '#551f3a'; ctx.lineWidth = 1.4;
    for (let i = -1; i <= 1; i++) { ctx.save(); ctx.translate(-17, 0); ctx.rotate(sw + i * .42); ctx.beginPath(); ctx.ellipse(-9, 0, 10, 4.2, 0, 0, TAU); ctx.fill(); ctx.stroke(); ctx.restore(); }
    ctx.fillStyle = '#ff987e';
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-13 - i * 5, -4); ctx.lineTo(-21 - i * 5, -8 - i * 2); ctx.lineTo(-15 - i * 4, -1); ctx.fill(); }
    const sg = ctx.createLinearGradient(0, -12, 0, 12);
    sg.addColorStop(0, '#ffe0ad'); sg.addColorStop(.45, '#ffa586'); sg.addColorStop(1, '#db5a71');
    ctx.fillStyle = sg; ctx.shadowColor = '#ff896f'; ctx.shadowBlur = e.hitFlash > 0 ? 20 : 8;
    ctx.beginPath(); ctx.moveTo(-18, 0); ctx.bezierCurveTo(-14, -13, 8, -12, 19, -4); ctx.quadraticCurveTo(25, 0, 19, 4); ctx.bezierCurveTo(8, 12, -14, 13, -18, 0); ctx.fill(); ctx.shadowBlur = 0;
    ctx.strokeStyle = '#68213b'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.strokeStyle = 'rgba(112,29,59,.45)'; ctx.lineWidth = 1.2;
    for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(i * 7 - 2, -8.5); ctx.quadraticCurveTo(i * 7 + 2, 0, i * 7 - 2, 8.5); ctx.stroke(); }
    ctx.fillStyle = '#fff0a8'; ctx.beginPath(); ctx.arc(13, -4.4, 2.6, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(13, 4.4, 2.6, 0, TAU); ctx.fill();
    ctx.fillStyle = '#371226'; ctx.beginPath(); ctx.arc(13.6, -4.4, 1.15, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(13.6, 4.4, 1.15, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,215,165,.55)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(17, -4); ctx.quadraticCurveTo(30, -12, 34, -18); ctx.stroke(); ctx.beginPath(); ctx.moveTo(17, 4); ctx.quadraticCurveTo(30, 9, 33, 15); ctx.stroke();
    ctx.restore();
  } else if (e.type === 'crab') {
    drawBoss(e, t, flash);
  }
}

function drawBoss(e, t, flash) {
  const phase = e.phaseTwo ? 2 : 1;
  const roar = e.mode === 'tele' ? 1 : 0;
  const look = enemyGaitLook(e);
  const drive = look.blend;
  ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(e.facing + look.rock * .8);
  ctx.fillStyle = 'rgba(0,3,10,.45)'; ctx.beginPath(); ctx.ellipse(4, 16, 82, 58, 0, 0, TAU); ctx.fill();
  ctx.translate(0, look.hop * .55);
  // 三对步足：左右错开相位，抬脚、前探、落地踏回，爬行时才用力。
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const bx = -18 + i * 20, by = side * 32;
      const stepPhase = look.phase + i * 2.1 + side * .95;
      const trip = Math.sin(stepPhase), reach = Math.cos(stepPhase) * drive;
      const wave = trip * (2.2 + 6.0 * drive), lift = Math.max(0, reach) * 4.5;
      const kx = bx + 9 + i * 2 + reach * 2.2, ky = side * (51 + i * 3) + wave - lift * .25;
      const fx = bx - 8 + i * 7 - reach * 5, fy = side * (72 + i * 3) - wave - lift;
      ctx.strokeStyle = '#2a102b'; ctx.lineWidth = 11; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(kx, ky); ctx.lineTo(fx, fy); ctx.stroke();
      ctx.strokeStyle = e.phaseTwo ? '#ff9b7e' : '#d46268'; ctx.lineWidth = 5.5; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(kx, ky); ctx.lineTo(fx, fy); ctx.stroke();
      ctx.fillStyle = '#ffcfae'; ctx.beginPath(); ctx.arc(kx, ky, 2.3, 0, TAU); ctx.fill();
    }
  }
  // 一对巨螯（蓄力时高举）
  for (const side of [-1, 1]) {
    ctx.save();
    const raise = roar ? -8 : Math.sin(t * 5 + side) * 2.5;
    const baseX = 28, baseY = side * 34;
    const elbowX = 48, elbowY = side * 58 + raise * .4;
    const clawX = 68 + (roar ? 6 : 0), clawY = side * (52 + raise * side * .5);
    ctx.strokeStyle = '#37152f'; ctx.lineWidth = 18; ctx.beginPath(); ctx.moveTo(baseX, baseY); ctx.lineTo(elbowX, elbowY); ctx.lineTo(clawX, clawY); ctx.stroke();
    ctx.strokeStyle = '#d66269'; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(baseX, baseY); ctx.lineTo(elbowX, elbowY); ctx.lineTo(clawX, clawY); ctx.stroke();
    ctx.save(); ctx.translate(clawX, clawY); ctx.rotate(side * .25);
    const cg = ctx.createRadialGradient(-5, -6, 2, 0, 0, 30);
    cg.addColorStop(0, '#ffd2b4'); cg.addColorStop(.42, '#ff8b79'); cg.addColorStop(1, '#9b2e4c');
    ctx.fillStyle = cg; ctx.shadowColor = e.phaseTwo ? '#ff7d68' : '#ff9f8f'; ctx.shadowBlur = flash || roar ? 22 : 10;
    ctx.beginPath(); ctx.ellipse(0, 0, 26, 17, 0, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;
    ctx.strokeStyle = '#42122b'; ctx.lineWidth = 2.3; ctx.stroke();
    ctx.fillStyle = '#ffd2b4'; ctx.beginPath(); ctx.moveTo(15, -11); ctx.quadraticCurveTo(33, -13, 26, 0); ctx.quadraticCurveTo(21, 6, 13, 5); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(13, 6); ctx.quadraticCurveTo(21, 10, 24, 3); ctx.lineTo(13, 2); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.restore();
  }
  // 背甲
  const shell = ctx.createRadialGradient(-16, -14, 4, 0, 0, 74);
  shell.addColorStop(0, e.phaseTwo ? '#ffe0c6' : '#ffccb0'); shell.addColorStop(.32, '#ff927d'); shell.addColorStop(.67, '#c14661'); shell.addColorStop(1, '#4b183b');
  ctx.fillStyle = shell; ctx.shadowColor = e.phaseTwo ? '#ff6d72' : '#ff9e86'; ctx.shadowBlur = flash || roar ? 36 : 19;
  ctx.beginPath(); ctx.moveTo(-58, 3); ctx.bezierCurveTo(-57, -31, -28, -48, 0, -43); ctx.bezierCurveTo(28, -48, 57, -31, 58, 3); ctx.bezierCurveTo(54, 34, 26, 43, 0, 40); ctx.bezierCurveTo(-26, 43, -54, 34, -58, 3); ctx.closePath(); ctx.fill(); ctx.shadowBlur = 0;
  ctx.strokeStyle = e.phaseTwo ? '#702238' : '#47122d'; ctx.lineWidth = 4; ctx.stroke();
  // 甲片纹路
  ctx.strokeStyle = 'rgba(91,26,55,.5)'; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.moveTo(-42, 0); ctx.quadraticCurveTo(-16, -15, 4, 0); ctx.quadraticCurveTo(24, 15, 45, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-22, -36); ctx.quadraticCurveTo(-10, -12, 0, -37); ctx.quadraticCurveTo(14, -12, 27, -35); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-28, 34); ctx.quadraticCurveTo(-12, 13, 2, 35); ctx.quadraticCurveTo(16, 14, 30, 34); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,238,222,.32)'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.ellipse(-20, -21, 22, 7, -.3, 0, TAU); ctx.stroke();
  // 发光裂纹（狂暴阶段）
  if (e.phaseTwo) {
    ctx.strokeStyle = `rgba(255,239,175,${.66 + Math.sin(t * 8) * .18})`; ctx.lineWidth = 2.2; ctx.shadowColor = '#ffe08c'; ctx.shadowBlur = 10;
    ctx.beginPath(); ctx.moveTo(-28, -22); ctx.lineTo(-15, -9); ctx.lineTo(-21, 2); ctx.lineTo(-4, 16); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(16, -25); ctx.lineTo(8, -12); ctx.lineTo(23, 1); ctx.lineTo(15, 18); ctx.stroke(); ctx.shadowBlur = 0;
  }
  // 四只亮晶晶的小眼睛
  for (const [x, y, r] of [[27, -15, 4.5], [27, 15, 4.5], [40, -8, 3.4], [40, 8, 3.4]]) {
    ctx.fillStyle = '#fff3b1'; ctx.shadowColor = '#ffd372'; ctx.shadowBlur = 10; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;
    ctx.fillStyle = '#32102a'; ctx.beginPath(); ctx.arc(x + 1, y, r * .48, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x - .3, y - r * .25, r * .2, 0, TAU); ctx.fill();
  }
  // 口器
  ctx.fillStyle = '#43112f'; ctx.beginPath(); ctx.ellipse(49, 0, 6, 9, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffe1bb';
  for (const side of [-1, 1]) { ctx.beginPath(); ctx.moveTo(48, side * 5); ctx.lineTo(61, side * 1.5); ctx.lineTo(50, side * 1.5); ctx.closePath(); ctx.fill(); }
  ctx.restore();
}

function drawEnemy(e, t) {
  if (e.dead) return;
  if (e.spawnT > 0) {
    const total = e.isBoss ? 1.25 : .95;
    const k = clamp(1 - e.spawnT / total, 0, 1);
    ctx.save();
    for (let i = 0; i < 2; i++) {
      const rr = e.r * (1.2 + (.8 + i * .5) * k);
      ctx.strokeStyle = hexToRgba(i ? '#a9fbff' : '#ffd6b8', (1 - k) * .55 + .1); ctx.lineWidth = e.isBoss ? 3 : 1.8;
      ctx.setLineDash(i ? [9, 12] : []);
      ctx.beginPath(); ctx.arc(e.x, e.y, rr, t * (i ? -1.2 : .8), t * (i ? -1.2 : .8) + Math.PI * 1.55); ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.globalAlpha = .18 + k * .67;
    const sc = .55 + k * .45;
    ctx.translate(e.x, e.y); ctx.scale(sc, sc); ctx.translate(-e.x, -e.y);
    drawEnemyBody(e, t);
    ctx.restore();
    return;
  }
  // 蓄力预警
  if (e.type === 'angler' && e.mode === 'tele') {
    ctx.save(); ctx.strokeStyle = `rgba(255,211,114,${.55 + Math.sin(t * 18) * .22})`; ctx.lineWidth = 2.2; ctx.setLineDash([7, 7]);
    ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 12 + Math.sin(t * 16) * 2, 0, TAU); ctx.stroke();
    ctx.setLineDash([3, 13]); ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(e.x + e.dirX * (e.r + 16), e.y + e.dirY * (e.r + 16)); ctx.lineTo(e.x + e.dirX * 190, e.y + e.dirY * 190); ctx.stroke(); ctx.restore();
  }
  if (e.type === 'oyster' && e.lashT > 0) {
    const u = clamp(1 - e.lashT / OYSTER_LASH.total, 0, 1);
    if (u < 0.34) {
      // 抬手蓄势：壳边亮起一圈粉白潮光，提示下一鞭会沿当前朝向抽出。
      const k = u / 0.34, a = Math.sin(k * Math.PI);
      ctx.save();
      ctx.strokeStyle = `rgba(255,218,228,${.2 + a * .6})`; ctx.lineWidth = 2.2;
      ctx.setLineDash([5, 8]); ctx.lineDashOffset = -k * 24;
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 15 + k * 13, e.facing - 1.25, e.facing + 1.25); ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = `rgba(255,233,229,${a * .28})`; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(e.x + Math.cos(e.facing) * (e.r + 8), e.y + Math.sin(e.facing) * (e.r + 8)); ctx.lineTo(e.x + Math.cos(e.facing) * OYSTER_LASH.reach, e.y + Math.sin(e.facing) * OYSTER_LASH.reach); ctx.stroke();
      ctx.restore();
    }
  }
  if (e.isBoss && e.mode === 'tele') {
    const rx = e.chargeDirX || 0, ry = e.chargeDirY || 0;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const lg = ctx.createLinearGradient(e.x, e.y, e.x + rx * 380, e.y + ry * 380);
    lg.addColorStop(0, 'rgba(255,170,114,.38)'); lg.addColorStop(1, 'rgba(255,115,96,0)');
    ctx.strokeStyle = lg; ctx.lineWidth = e.r * 1.25; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.x + rx * 380, e.y + ry * 380); ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = `rgba(255,208,164,${.55 + Math.sin(t * 18) * .22})`; ctx.lineWidth = 3; ctx.setLineDash([12, 12]);
    ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 20 + Math.sin(t * 16) * 3, 0, TAU); ctx.stroke(); ctx.setLineDash([]); ctx.restore();
  }
  drawEnemyBody(e, t);
  if (e.hitFlash > 0) {
    ctx.save();
    if (e.type === 'oyster' && oart.ready && OYSTER_ART) {
      const info = OYSTER_ART.rigInfo, sc = OYSTER_ART.display.scale;
      const look = enemyGaitLook(e);
      const sway = e.lashT > 0 ? 0 : Math.sin(e.age * 1.65 + e.id * 1.7) * .026;
      ctx.translate(e.x, e.y); ctx.rotate(e.facing + sway + look.rock);
      ctx.translate(0, Math.sin(e.age * 2.25 + e.id) * 1.25 + look.hop);
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = clamp(e.hitFlash * 2.2, 0, 1); ctx.imageSmoothingEnabled = false;
      ctx.drawImage(oart.base, -info.logicalWidth * sc / 2, -info.logicalHeight * sc / 2, info.logicalWidth * sc, info.logicalHeight * sc);
    } else {
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(255,250,235,${e.hitFlash * 2.1})`;
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r * .88, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  if (!e.isBoss && (e.elite || e.hp < e.maxHp)) {
    const chunky = e.type === 'oyster';
    const w = chunky ? (e.elite ? 76 : 60) : (e.elite ? 58 : 42);
    const x = e.x - w / 2, y = e.y - (chunky ? 68 : e.r) - (chunky ? (e.elite ? 18 : 10) : (e.elite ? 27 : 20));
    ctx.save();
    ctx.fillStyle = 'rgba(2,12,22,.75)'; ctx.beginPath(); ctx.roundRect(x - 1, y - 1, w + 2, 6, 3); ctx.fill();
    const gr = ctx.createLinearGradient(x, 0, x + w, 0); gr.addColorStop(0, e.elite ? '#ffd483' : '#ff8d8c'); gr.addColorStop(1, '#ffe8c7');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.roundRect(x, y, Math.max(1, w * clamp(e.hp / e.maxHp, 0, 1)), 4, 2); ctx.fill();
    ctx.restore();
  }
}

function render() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.shadowBlur = 0; ctx.setLineDash([]);
  ctx.clearRect(0, 0, VW, VH);
  const t = state.time;
  if (state.scene === 'menu' || state.scene === 'map') { drawMenuBackdrop(t); return; }
  drawBackgroundView();
  ctx.save(); ctx.translate(-cam.x + shakeX, -cam.y + shakeY);
  drawPickups(t);
  for (const e of [...enemies].sort((a, b) => a.y - b.y)) drawEnemy(e, t);
  drawPlayer(t);
  for (const s of slashes) drawSlash(s);
  drawPBullets(t); drawEBullets(t); drawParticles(); drawFloatTexts();
  ctx.restore();
  drawPlankton(t);
  if (state.flash > 0) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(180,243,255,${state.flash * .5})`; ctx.fillRect(0, 0, VW, VH); ctx.restore();
  }
  if (state.scene === 'playing' && player.hp / player.maxHp < .3) {
    const pulse = .12 + Math.sin(t * 5) * .05;
    const gr = ctx.createRadialGradient(VW / 2, VH / 2, Math.min(VW, VH) * .32, VW / 2, VH / 2, Math.max(VW, VH) * .72);
    gr.addColorStop(0, 'rgba(255,54,74,0)'); gr.addColorStop(1, `rgba(255,54,74,${pulse})`);
    ctx.fillStyle = gr; ctx.fillRect(0, 0, VW, VH);
  }
}

/* ───────────────────────────── DOM 界面 ───────────────────────────── */
const CN_NUM = ['零', '一', '二', '三', '四', '五', '六', '七', '八'];
function formatTime(sec) {
  sec = Math.max(0, Math.round(sec));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

function updateHud() {
  if (state.scene === 'menu' || state.scene === 'map') return;
  const pct = clamp(player.hp / player.maxHp * 100, 0, 100);
  const hpFill = $('hpFill');
  if (hpFill) { hpFill.style.width = pct.toFixed(1) + '%'; hpFill.classList.toggle('low', pct <= 30); }
  const hpText = $('hpText'); if (hpText) hpText.textContent = Math.ceil(Math.max(0, player.hp)) + ' / ' + player.maxHp;
  const w0 = $('weapon0'), w1 = $('weapon1');
  if (w0) w0.classList.toggle('active', player.weapon === 0);
  if (w1) w1.classList.toggle('active', player.weapon === 1);
  const meta = DEPTH_META[state.depth - 1] || DEPTH_META[7];
  const eyebrow = $('depthEyebrow'); if (eyebrow) eyebrow.textContent = 'TIDE RUINS · DEPTH ' + String(state.depth).padStart(2, '0');
  const dn = $('depthName'); if (dn) dn.textContent = `第${CN_NUM[state.depth]}层 · ${meta.name}`;
  const ds = $('depthSub');
  if (ds) {
    const alive = enemies.filter(e => !e.dead).length;
    ds.textContent = boss ? `讨伐渊底巨螯 · 潮压 ${Math.ceil(clamp(boss.hp / boss.maxHp, 0, 1) * 100)}%` : state.clearing ? '潮光汇聚 · 遗迹正在平息' : `${state.battleKind === 'elite' ? '精锐沉影' : '遗迹守卫'} ${alive} · 潮光为引`;
  }
  const kt = $('killText'); if (kt) kt.textContent = '击败 ' + state.kills;
  const heat = battleHeat(state.battles);
  const ht = $('heatText');
  if (ht) { ht.textContent = heat.stacks > 0 ? `战潮 +${heat.hpPct}%血 / +${heat.damagePct}%伤` : '战潮未起'; ht.title = `已胜 ${heat.battles} 场 · 每场提升敌人生命 5%、伤害 2.5%，最高 30 层`; }
  const showBoss = !!boss && !boss.dead && state.depth >= 8;
  bossHud.classList.toggle('hidden', !showBoss);
  if (showBoss) {
    const bf = $('bossFill'); if (bf) bf.style.width = clamp(boss.hp / boss.maxHp * 100, 0, 100).toFixed(1) + '%';
    const bp = $('bossPhase'); if (bp) bp.textContent = boss.phaseTwo ? '第二阶段 · 潮压失控' : '潮压 · 一阶段';
  }
}

function refreshTouchUI() {
  const ar = $('btnAttack'), sw = $('btnSwitch');
  if (ar) ar.innerHTML = player.weapon === 0 ? '珊瑚刃<small>按住挥砍</small>' : '珠光铳<small>按住连射</small>';
  if (sw) sw.innerHTML = '换武<small>' + (player.weapon === 0 ? '→ 珠光铳' : '→ 珊瑚刃') + '</small>';
}

function whaleEmblemSVG() {
  return `<svg class="menu-emblem" viewBox="0 0 96 96" aria-hidden="true">
    <defs>
      <radialGradient id="wbg" cx="35%" cy="28%" r="80%"><stop offset="0" stop-color="#1b5970"/><stop offset="1" stop-color="#061c2d"/></radialGradient>
      <linearGradient id="wgm" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f3feff"/><stop offset=".52" stop-color="#86efff"/><stop offset="1" stop-color="#31a7cf"/></linearGradient>
    </defs>
    <circle cx="48" cy="48" r="44" fill="url(#wbg)" stroke="rgba(133,237,255,.48)" stroke-width="1.5"/>
    <circle cx="48" cy="48" r="37" fill="none" stroke="rgba(133,237,255,.16)" stroke-width="1" stroke-dasharray="3 6"/>
    <path d="M22 52 C26 37 43 34 55 43 C59 46 63 49 68 45 L65 55 L75 56 C68 63 60 62 54 56 C42 69 28 65 22 52 Z" fill="url(#wgm)"/>
    <path d="M19 58 C30 69 48 68 60 58" fill="none" stroke="rgba(255,255,255,.33)" stroke-width="1.6" stroke-linecap="round"/>
    <circle cx="35" cy="48" r="2.1" fill="#052435"/>
    <circle cx="34.3" cy="47.2" r=".7" fill="#ffffff"/>
    <circle cx="70" cy="30" r="2.2" fill="none" stroke="#b6f8ff" stroke-width="1.2"/><circle cx="77" cy="22" r="1.3" fill="#b6f8ff"/>
    <path d="M28 29 l1.5 3.8 3.8 1.5 -3.8 1.5 -1.5 3.8 -1.5 -3.8 -3.8 -1.5 3.8 -1.5 z" fill="#ffe3a6"/>
  </svg>`;
}

function savedMoment(ts) {
  const d = new Date(ts);
  if (!Number.isFinite(d.getTime())) return '刚才';
  const pad = n => String(n).padStart(2, '0');
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return d.toDateString() === new Date().toDateString() ? `今天 ${hm}` : `${d.getMonth() + 1}月${d.getDate()}日 ${hm}`;
}

function renderMenu() {
  const b = state.best;
  const save = loadSave();
  const bestLine = b
    ? `最深抵达 <b>第${CN_NUM[b.depth] || b.depth}层</b>${b.victory ? ' · 已讨伐渊底巨螯' : ''}　最佳战绩 <b>击败 ${b.kills} 名守卫</b>`
    : save ? '这次潜入还在继续 · 灯塔会一直替你留着位置' : '还没有留下足迹 · 第一局，由你来点亮潮汐';
  let actions;
  if (save) {
    const place = save.scene === 'combat' ? '作战起点' : save.scene === 'reward' ? '潮印待择' : save.map.pending ? '奇遇停泊' : '航图探索';
    actions = `<div class="menu-actions has-save">
      <button class="start-btn" id="btnContinue" type="button">继续上次的潜入 <i>›</i></button>
      <button class="btn-menu-new${state.confirmNew ? ' confirm' : ''}" id="btnNewRun" type="button">${state.confirmNew ? '再点一次 · 覆盖旧存档' : '重新开始'}</button>
    </div>
    <div class="save-line"><span class="save-dot"></span><b>本机存档</b><span>第${CN_NUM[save.depth]}层 · ${place} · ${savedMoment(save.savedAt)}</span></div>
    <div class="best-line ${save ? 'compact' : ''}">${bestLine}</div>`;
  } else {
    actions = `<div class="menu-actions"><button class="start-btn" id="btnStart" type="button">展开潮图 <i>›</i></button></div>
    <div class="best-line">${bestLine}</div>`;
  }
  const portraitSrc = ART && ART.portrait ? ART.portrait : '';
  const portrait = portraitSrc ? `<aside class="menu-portrait-wrap" aria-label="小鲸灵 · 像素立绘">
      <div class="menu-portrait-stage">
        <span class="menu-portrait-halo"></span>
        <span class="menu-portrait-ring r1"></span><span class="menu-portrait-ring r2"></span>
        <span class="menu-portrait-spark s1">✦</span><span class="menu-portrait-spark s2">·</span><span class="menu-portrait-spark s3">✧</span>
        <img class="menu-portrait" src="${portraitSrc}" alt="小鲸灵的白裙像素立绘：银白长发与冰蓝挑染，双蓝眼，白色长裙，蓝色鱼尾" draggable="false">
        <div class="menu-portrait-caption"><i></i>灯塔的守望者 · 小鲸灵<i></i></div>
      </div>
    </aside>` : '';
  overlay.innerHTML = `<section class="screen menu-screen">
    <div class="menu-layout${portraitSrc ? ' has-portrait' : ''}">
      ${portrait}
      <div class="menu-content">
        ${whaleEmblemSVG()}
        <div class="menu-eyebrow">A DEEP-SEA TACTICAL ROGUELIKE</div>
        <h1 class="menu-title">潮汐遗迹</h1>
        <div class="menu-sub">T I D E　R U I N S</div>
        <div class="menu-rule"><span>✦ 潜潮 ✦</span></div>
        <p class="menu-desc">潮声退去，沉没的遗迹在生物光里醒来。<br><b>循着微光拨开轻雾，选一条自己的航线。</b><br>走近才看清周围，声呐可远探雾格；别全信回声，潮底还藏着遗珍。</p>
        <div class="menu-tags"><span class="tag">轻雾潮图 · 声呐远探</span><span class="tag">自动存档 · 随时继续</span><span class="tag">大潮印 · 动作肉鸽</span></div>
        ${actions}
        <div class="menu-controls">
          <div class="ctrl-card"><span class="ctrl-icon">◈</span><div><h4>潮图 · 键盘与鼠标</h4><p>点发光的相邻格，或用 <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> / 方向键走一格；按 <kbd>F</kbd> 或点右上声呐，再点雾格远探；数字键选岸边选项。<br>进入作战后：鼠标瞄准 · 按住左键攻击，<kbd>Q</kbd> 换武器，<kbd>Space</kbd> 闪避，<kbd>Esc</kbd> 暂停。</p></div></div>
          <div class="ctrl-card"><span class="ctrl-icon">◉</span><div><h4>手机 · 触屏</h4><p>潮图上轻点相邻节点或事件选项；点右上「潮汐声呐」再点任意墨雾格即可远探。<br>作战时左侧摇杆移动、右侧按住攻击（自动瞄准）；「闪避」短暂无敌，「换武」切换武器。建议横屏。</p></div></div>
        </div>
        <div class="menu-foot">离线可玩 · 无需安装 · 玩法纯属原创 · 自动存档、最佳战绩与音效仅保存在本机</div>
      </div>
    </div>
  </section>`;
}

function renderReward() {
  const meta = DEPTH_META[state.depth - 1] || DEPTH_META[0];
  const ctx = state.rewardContext || { type: 'battle', kind: state.battleKind };
  let kicker;
  const isRelic = ctx.type === 'relic';
  if (isRelic) kicker = `第${CN_NUM[state.depth]}层「${meta.name}」· 潮底遗珍醒来 · 大潮印现世`;
  else if (ctx.type === 'treasure') kicker = `第${CN_NUM[state.depth]}层「${meta.name}」· 沉匣轻响 · 遗珍馈赠`;
  else if (ctx.type === 'restBoon') kicker = `珊瑚泉的泉心 · 一缕暖光凝成潮印`;
  else if (ctx.kind === 'elite') kicker = `第${CN_NUM[state.depth]}层「${meta.name}」· 精锐沉影已消散 · 潮汐馈赠`;
  else kicker = `第${CN_NUM[state.depth]}层「${meta.name}」· 守卫已击退 · 潮汐馈赠`;
  const cards = state.rewardChoices.map((b, i) => {
    const owned = player.upgrades[b.id] || 0;
    return `<button class="boon-card ${RARITY_CLASS[b.rarity]}" data-index="${i}" type="button" aria-label="${b.name}：${b.desc}">
      <div class="boon-top"><span class="boon-icon">${b.glyph}</span><span class="boon-rarity">${RARITY_LABEL[b.rarity]}</span></div>
      <h3>${b.name}</h3><p class="boon-desc">${b.desc}</p>
      <div class="boon-foot"><span class="boon-stack">已持有 ${owned} / ${b.max}</span><span class="boon-key">按 ${i + 1} 选择</span></div>
    </button>`;
  }).join('');
  overlay.innerHTML = `<section class="screen reward-screen">
    <div class="reward-kicker">${kicker}</div>
    <h2 class="reward-title">${isRelic ? '拾起大潮印' : '择一潮印'}</h2>
    <p class="reward-sub">${isRelic ? '潮底遗珍把三股古老潮汐推到你面前，只能带走其中一枚。' : '潮光在掌心凝成三枚印记，选一枚带进更深的黑暗。'}</p>
    <div class="cards">${cards}</div>
  </section>`;
}

function renderPause() {
  overlay.innerHTML = `<section class="screen pause-screen">
    <div class="end-emblem">≈</div><div class="end-kicker">潮声暂歇 · PAUSED</div>
    <h2 class="pause-title">暂 停</h2>
    <p class="pause-sub">吐个泡泡，慢慢呼吸。遗迹会在这里等你。</p>
    <p class="pause-save-note">本机自动存档 · 本场作战的起点 · 第${CN_NUM[state.depth]}层</p>
    <div class="end-actions">
      <button class="btn-primary" id="btnResume" type="button">继续潜行</button>
      <button class="btn-ghost${state.confirmNew ? ' confirm' : ''}" id="btnRestartPause" type="button">${state.confirmNew ? '再点一次 · 覆盖这次存档' : '重新开始'}</button>
      <button class="btn-ghost" id="btnMenuPause" type="button">返回灯塔</button>
    </div>
  </section>`;
}

function renderEnd(victory) {
  const boonCount = Object.values(player.upgrades).reduce((a, b) => a + b, 0);
  const title = victory ? '潮心归位' : '潮声渐远';
  const kicker = victory ? '渊底巨螯已被讨伐 · RUN COMPLETE' : '一场潜入，到此为止';
  const line = victory ? '你带回了失落的潮心。深渊不会忘记今晚的光。' : '遗迹还在呼吸。下一次，潮水会带你去更深的地方。';
  const emblem = victory ? '✦' : '❖';
  overlay.innerHTML = `<section class="screen end-screen">
    <div class="end-emblem">${emblem}</div>
    <div class="end-kicker">${kicker}</div>
    <h2 class="end-title ${victory ? 'victory' : 'defeat'}">${title}</h2>
    <p class="end-line">${line}</p>
    <div class="stats-grid">
      <div class="stat-box"><span>抵达深度</span><b>${state.depth} / 8</b></div>
      <div class="stat-box"><span>击败守卫</span><b>${state.kills}</b></div>
      <div class="stat-box"><span>潜行用时</span><b>${formatTime(state.runTime)}</b></div>
      <div class="stat-box"><span>潮印收集</span><b>${boonCount} 枚</b></div>
    </div>
    <div class="end-actions">
      <button class="btn-primary" id="btnAgain" type="button">${victory ? '再潜一次' : '再次潜入'}</button>
      <button class="btn-ghost" id="btnBack" type="button">返回灯塔</button>
    </div>
  </section>`;
}

function togglePause(force) {
  if (state.scene !== 'playing') return;
  const next = force === undefined ? !state.paused : !!force;
  if (next === state.paused) return;
  state.paused = next;
  state.confirmNew = false;
  input.mouseDown = false; input.touchAttack = false; input.keys.clear(); refreshTouchUI();
  if (state.paused) { pauseBtn.textContent = '▶'; renderPause(); }
  else { pauseBtn.textContent = 'Ⅱ'; overlay.innerHTML = ''; state.lastTime = performance.now(); }
}

function goMenu() {
  state.scene = 'menu'; state.paused = false; state.clearing = false; state.flash = 0; state.shake = 0; state.hitStop = 0; state.confirmNew = false;
  state.map = null; state.battleKind = 'battle'; state.rewardContext = null; state.sonarMode = false;
  state.rewardChoices = []; state.rng = null;
  state.depth = 1; state.seed = 20261225;
  input.keys.clear(); input.mouseDown = false; input.touchAttack = false; input.touchMoveX = 0; input.touchMoveY = 0;
  if (input.joyId !== null) { input.joyId = null; $('joyThumb').style.transform = 'translate(0px,0px)'; }
  hud.classList.add('hidden'); bossHud.classList.add('hidden'); overlay.innerHTML = '';
  pauseBtn.textContent = 'Ⅱ'; hurtEl.style.opacity = '0';
  enemies.length = 0; eBullets.length = 0; pBullets.length = 0; particles.length = 0; floatTexts.length = 0; slashes.length = 0; pickups.length = 0; boss = null;
  buildBackground(); renderMenu(); refreshTouchUI();
}

/* ───────────────────────────── 输入 ───────────────────────────── */
/** 新开一局 / 放弃暂停中的战斗前确认，避免误覆盖唯一存档。 */
function requestFreshRun() {
  if (state.confirmNew) { startRun(); return; }
  const needsConfirm = state.scene === 'menu' ? !!loadSave() : state.scene === 'playing';
  if (!needsConfirm) { startRun(); return; }
  state.confirmNew = true;
  if (state.scene === 'menu') renderMenu(); else renderPause();
}

function bindOverlayClicks() {
  overlay.addEventListener('click', e => {
    const target = e.target.closest('button');
    if (!target) return;
    if (target.id === 'btnStart') { startRun(); return; }
    if (target.id === 'btnContinue') { continueRun(); return; }
    if (target.id === 'btnNewRun') { requestFreshRun(); return; }
    if (target.id === 'btnSonar') { toggleSonar(); return; }
    if (target.dataset.mapNode !== undefined) { handleMapNodeClick(Number(target.dataset.mapNode)); return; }
    if (target.dataset.mapChoice !== undefined) { applyMapOption(Number(target.dataset.mapChoice)); return; }
    if (target.id === 'btnMapAbandon') { goMenu(); return; }
    if (target.classList.contains('boon-card')) { chooseReward(Number(target.dataset.index)); return; }
    if (target.id === 'btnResume') { togglePause(false); return; }
    if (target.id === 'btnRestartPause' || target.id === 'btnAgain') { requestFreshRun(); return; }
    if (target.id === 'btnMenuPause' || target.id === 'btnBack') { goMenu(); return; }
  });
}

window.addEventListener('keydown', e => {
  const code = e.code;
  if (e.repeat) {
    if (state.scene === 'playing' && ['Space', 'KeyQ', 'KeyP', 'Escape'].includes(code)) e.preventDefault();
    return;
  }
  if (state.scene === 'menu') {
    if (code === 'Enter' || code === 'Space') {
      e.preventDefault();
      if (state.confirmNew || !loadSave()) startRun(); else continueRun();
    } else if (code === 'Escape' && state.confirmNew) { state.confirmNew = false; renderMenu(); }
    return;
  }
  if (state.scene === 'map') {
    const m = state.map; if (!m) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) e.preventDefault();
    if (m.pending) {
      if (/^(Digit|Numpad)[12]$/.test(code)) applyMapOption(Number(code.slice(-1)) - 1);
      return;
    }
    if (code === 'KeyF') { e.preventDefault(); toggleSonar(); return; }
    if (state.sonarMode) {
      if (code === 'Escape') { e.preventDefault(); state.sonarMode = false; renderMap(); }
      return;
    }
    const dir = { KeyW: [-1, 0], ArrowUp: [-1, 0], KeyS: [1, 0], ArrowDown: [1, 0], KeyA: [0, -1], ArrowLeft: [0, -1], KeyD: [0, 1], ArrowRight: [0, 1] }[code];
    if (!dir) return;
    const cur = m.nodes[m.current];
    const next = m.nodes.find(n => n.row === cur.row + dir[0] && n.col === cur.col + dir[1]);
    if (next && mapAdjacent(m, cur.id, next.id)) handleMapNodeClick(next.id);
    return;
  }
  if (state.scene === 'reward') {
    if (['Digit1', 'Digit2', 'Digit3', 'Numpad1', 'Numpad2', 'Numpad3'].includes(code)) {
      e.preventDefault();
      const idx = Number(code.slice(-1)) - 1; chooseReward(idx);
    }
    return;
  }
  if (state.scene === 'victory' || state.scene === 'gameover') {
    if (code === 'Enter') { e.preventDefault(); startRun(); }
    else if (code === 'Escape') { goMenu(); }
    return;
  }
  if (state.scene !== 'playing') return;
  if (state.paused) { if (code === 'Escape' || code === 'KeyP') { e.preventDefault(); togglePause(false); } return; }
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) e.preventDefault();
  if (code === 'Escape' || code === 'KeyP') { togglePause(true); return; }
  if (code === 'Space') { tryDash(); return; }
  if (code === 'KeyQ') { switchWeapon(); return; }
  if (code === 'Digit1' || code === 'Numpad1') { switchWeapon(0); return; }
  if (code === 'Digit2' || code === 'Numpad2') { switchWeapon(1); return; }
  input.keys.add(code);
});
window.addEventListener('keyup', e => { input.keys.delete(e.code); });
window.addEventListener('blur', () => {
  input.keys.clear(); input.mouseDown = false; input.touchAttack = false; refreshTouchUI();
});
document.addEventListener('visibilitychange', () => { if (document.hidden && state.scene === 'playing' && !state.paused) togglePause(true); });

canvas.addEventListener('pointermove', e => {
  if (e.pointerType === 'touch') return;
  input.mouseX = e.clientX; input.mouseY = e.clientY; input.usingTouch = false;
});
canvas.addEventListener('pointerdown', e => {
  if (e.pointerType === 'touch') return;
  if (e.button === 0) {
    input.mouseX = e.clientX; input.mouseY = e.clientY; input.usingTouch = false;
    if (state.scene === 'playing' && !state.paused) input.mouseDown = true;
    Sound.init();
    e.preventDefault();
  } else if (e.button === 2) { switchWeapon(); e.preventDefault(); }
});
window.addEventListener('pointerup', e => { if (e.pointerType !== 'touch') input.mouseDown = false; });
window.addEventListener('pointercancel', e => { if (e.pointerType !== 'touch') input.mouseDown = false; });
canvas.addEventListener('contextmenu', e => e.preventDefault());

// 首次真实触摸即启用触控界面（混合设备也能用）
window.addEventListener('pointerdown', e => {
  if (e.pointerType === 'touch') { document.body.classList.add('touch-device'); input.usingTouch = true; }
}, { capture: true, passive: true });
if ((window.matchMedia && matchMedia('(pointer: coarse)').matches) || navigator.maxTouchPoints > 0 && window.innerWidth < 1100) {
  document.body.classList.add('touch-device');
}

const joyZone = $('joyZone'), joyThumb = $('joyThumb'), btnAttack = $('btnAttack'), btnDash = $('btnDash'), btnSwitch = $('btnSwitch');
const JOY_RADIUS = 46;
function resetJoy() {
  input.joyId = null; input.touchMoveX = 0; input.touchMoveY = 0;
  if (joyThumb) joyThumb.style.transform = 'translate(0px,0px)';
}
function updateJoy(e) {
  const dx = e.clientX - input.joyOX, dy = e.clientY - input.joyOY;
  const len = Math.hypot(dx, dy);
  const k = len > JOY_RADIUS ? JOY_RADIUS / len : 1;
  const cx = dx * k, cy = dy * k;
  joyThumb.style.transform = `translate(${cx.toFixed(1)}px,${cy.toFixed(1)}px)`;
  input.touchMoveX = Math.abs(cx) < 3 ? 0 : cx / JOY_RADIUS;
  input.touchMoveY = Math.abs(cy) < 3 ? 0 : cy / JOY_RADIUS;
}
if (joyZone) {
  joyZone.addEventListener('pointerdown', e => {
    if (input.joyId !== null) return;
    input.joyId = e.pointerId; input.joyOX = e.clientX; input.joyOY = e.clientY;
    try { joyZone.setPointerCapture(e.pointerId); } catch (_) {}
    joyZone.classList.add('active'); Sound.init(); updateJoy(e); e.preventDefault();
  });
  joyZone.addEventListener('pointermove', e => { if (e.pointerId === input.joyId) { updateJoy(e); e.preventDefault(); } });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    joyZone.addEventListener(ev, e => { if (e.pointerId === input.joyId || input.joyId === null) { resetJoy(); joyZone.classList.remove('active'); } });
  }
}
function bindTouchButton(btn, onDown, onUp) {
  if (!btn) return;
  btn.addEventListener('pointerdown', e => {
    e.preventDefault(); e.stopPropagation();
    try { btn.setPointerCapture(e.pointerId); } catch (_) {}
    btn.classList.add('pressed'); Sound.init();
    if (onDown) onDown(e);
  });
  const up = e => { btn.classList.remove('pressed'); if (onUp) onUp(e); };
  btn.addEventListener('pointerup', up); btn.addEventListener('pointercancel', up); btn.addEventListener('lostpointercapture', up);
  btn.addEventListener('contextmenu', e => e.preventDefault());
}
bindTouchButton(btnAttack, () => { if (state.scene === 'playing' && !state.paused) input.touchAttack = true; }, () => { input.touchAttack = false; });
bindTouchButton(btnDash, () => { tryDash(); }, null);
bindTouchButton(btnSwitch, () => { switchWeapon(); }, null);

soundBtn.addEventListener('click', () => {
  Sound.muted = !Sound.muted; writeJSON(SAVE_SOUND_KEY, Sound.muted);
  soundBtn.classList.toggle('muted', Sound.muted); soundBtn.textContent = Sound.muted ? '×♪' : '♪';
  soundBtn.setAttribute('aria-pressed', String(!Sound.muted));
  if (!Sound.muted) { Sound.init(); Sound.pickup(); }
});
pauseBtn.addEventListener('click', () => togglePause());

/* ───────────────────────────── 启动与主循环 ───────────────────────────── */
bindOverlayClicks();
let lastFrame = performance.now();
function frame(now) {
  let dt = (now - lastFrame) / 1000; lastFrame = now;
  if (!Number.isFinite(dt) || dt < 0) dt = 0;
  dt = Math.min(dt, 0.033);
  const inCombat = state.scene === 'playing' && !state.paused;
  if (document.body.classList.contains('touch-playing') !== inCombat) document.body.classList.toggle('touch-playing', inCombat);
  update(dt);
  render();
  requestAnimationFrame(frame);
}

// 调试接口：仅用于本地自动化试玩 / 数值核对
window.__tide = {
  get state() { return state; }, get player() { return player; }, get enemies() { return enemies; }, get boss() { return boss; },
  get eBullets() { return eBullets; }, get pBullets() { return pBullets; }, get particles() { return particles; }, get pickups() { return pickups; },
  get input() { return input; }, get cam() { return cam; }, get bgReady() { return !!bgCanvas; },
  get artReady() { return art.ready; }, get art() { return art; }, ART_FRAME,
  get oysterArtReady() { return !!oart.ready; }, get oysterArt() { return OYSTER_ART; }, get oysterImages() { return oart; },
  oysterPoseAt, oysterPose, oysterDrive, OYSTER_LASH, ENEMY_SPECS,
  startRun, goMenu, startRoom, chooseReward, finishRun, tryDash, switchWeapon, doMelee, fireRanged,
  createChart, renderMap, handleMapNodeClick, applyMapOption, resumeMap, continueRun, saveRun, loadSave, clearSavedRun, requestFreshRun,
  toggleSonar, useSonar, revealNear, refreshEchoHints, rollRelics, RELIC_BOONS, ALL_BOONS, BOONS, RARITY_LABEL,
  SONAR_START, SONAR_MAX, FOG_META, ECHO_META,
  SAVE_KEY,
  MAP_EVENTS, MAP_NODE_META,
  battleHeat, encounterCount, enemyGaitLook, updateEnemies,
  makeEnemy, damageEnemy, killEnemy, applyBoon, rollBoons, openReward, togglePause, refreshTouchUI, renderMenu, renderReward,
};

resetPlayer();
state.depth = 1; state.seed = 20261225;
buildBackground();
refreshTouchUI();
renderMenu();
requestAnimationFrame(frame);

//__END__
})();

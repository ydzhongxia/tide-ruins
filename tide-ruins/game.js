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
const DIVE_KEY = 'tideRuins.dive.v1';
const DIVE_VERSION = 4;
const TIDE_META_KEY = 'tideRuins.gunner.v1';

const V6_HISTORY_KEY = 'tideRuins.history.v1';
const V6_CHAPTERS = [
  {n:1,name:'微光浅海',from:1,to:3,color:'#8cecff',theme:'潮印初鸣，气泡珊瑚与轻暗流；熟悉潮号手与潮穴。'},
  {n:2,name:'沉船暗流',from:4,to:6,color:'#7fb4ff',theme:'沉船与黑市潜伏在暗流中，水母群与甲壳精锐守着旧日财宝。'},
  {n:3,name:'热泉裂谷',from:7,to:9,color:'#ffb27e',theme:'热泉喷口与灼烧裂地遍布，敌群更密，走位压力陡增。'},
  {n:4,name:'潮心王座',from:10,to:12,color:'#d8b5ff',theme:'无光深海、复合词缀精锐与号手大军，终局巨螯盘踞王座。'},
];
const V6_AFFIX_DEFS = {
  '厚甲':{glyph:'甲',color:'#c7b9a0',kind:'通用',desc:'最大生命 +25%，体型略微增大。',counter:'用失衡、破绽与持续输出慢慢压。'},
  '铁甲':{glyph:'铁',color:'#b9c5cf',kind:'通用',desc:'受到的武器伤害 -20%；失衡、破绽和持续伤害不减。',counter:'先控场或失衡，用破绽窗口和持续伤害处理。'},
  '迅潮':{glyph:'迅',color:'#7ee8ff',kind:'通用',desc:'移速 +20%，伤害 +12%。',counter:'优先减速、控场或点杀。'},
  '凶潮':{glyph:'凶',color:'#ff9585',kind:'通用',desc:'造成的伤害 +18%。',counter:'看清前摇躲避，喷潮清弹，优先解决。'},
  '疾袭':{glyph:'疾',color:'#ffd27e',kind:'通用',desc:'出手与攻击间隔 -20%。',counter:'留闪避或白鲸之歌，不要原地对射。'},
  '再生':{glyph:'生',color:'#8ef0ba',kind:'通用',desc:'2.5 秒未受伤后每秒回复 1.5% 最大生命；失衡会中断并推迟重新计时。',counter:'保持压制或用潮歌打断。'},
  '潮盾':{glyph:'盾',color:'#84d8ff',kind:'通用',desc:'每 8 秒获得吸收 15% 最大生命的潮盾；失衡可直接震破并使其踉跄。',counter:'留失衡技能破盾后再交爆发。'},
  '噬潮':{glyph:'噬',color:'#d59aff',kind:'通用',desc:'造成伤害的 30% 转化为自身生命；自身失衡时无法吸取。',counter:'别贴脸，先用控制压住再远程消耗。'},
  '缚潮':{glyph:'缚',color:'#a6c9ff',kind:'通用',desc:'命中玩家后使移速 -15%，持续 1.5 秒，不叠加。',counter:'用闪避或喷潮躲开命中，减速时先拉开。'},
  '棘囊':{glyph:'棘',color:'#ffb58e',kind:'通用',desc:'死亡后原地留下 2.5 秒棘刺区，踏入每秒受伤并减速。',counter:'别站在尸体旁收尾，闪避穿出或远程点杀。'},
  '潮蚀':{glyph:'蚀',color:'#c08aff',kind:'通用',desc:'靠近时使玩家受疗效果 -30%；不会分配给巨螯首领。',counter:'先清或拉远再回血。'},
  '怒潮':{glyph:'怒',color:'#ff8d7c',kind:'通用',desc:'生命 ≤50% 时移速 +20%、接触伤害 +15%。',counter:'把爆发和潮歌留到下半血收尾。'},
  '护法':{glyph:'护',color:'#ffdf8e',kind:'通用',desc:'成对出现；彼此在 160 范围内时各自受到的伤害 -18%，落单无效。',counter:'用控制分开、先集火一只或范围伤害一起压。'},
  '王冠·深壳':{glyph:'壳',color:'#e4c98d',kind:'王冠',desc:'最大生命 +20%，失衡条 +15%。',counter:'持续削韧，不能只靠单次爆发。'},
  '王冠·回潮':{glyph:'潮',color:'#8ee7ff',kind:'王冠',desc:'生命首次降到 60% 和 30% 时，各获得吸收 15% 最大生命的潮盾。',counter:'把主要爆发留到盾破之后再交。'},
  '王冠·唤潮':{glyph:'唤',color:'#d3a8ff',kind:'王冠',desc:'每 25 秒召来 2 只无词条的幼体，场上最多 4 只。',counter:'用穿透、弹射、溅射清掉幼体，或专注压低首领血线。'},
  '王冠·狂涛':{glyph:'狂',color:'#ffae83',kind:'王冠',desc:'生命低于 50% 时攻击频率 +25%，但破绽窗口延长 30%。',counter:'把闪避和喷潮留到后半程，抓变长的破绽反打。'},
  '王冠·裂地':{glyph:'裂',color:'#ff8f79',kind:'王冠',desc:'砸地后留下 4 秒灼烧裂地，不伤害敌怪。',counter:'立即走出红圈，喷潮处理周围弹幕。'},
};
const V6_TREE = {
  gunnery:{name:'铳术',glyph:'铳',desc:'稳定提升武器直接伤害，核心让每局多一次开局选牌。',nodes:[
    {id:'g_dmg',name:'淬膛',max:5,cost:8,desc:'武器伤害 +2%／级。'},
    {id:'g_crit',name:'锐潮',max:5,cost:8,desc:'暴击率 +0.6%／级。'},
    {id:'g_hunt',name:'猎隙',max:3,cost:12,desc:'对精英与首领伤害 +1.2%／级。'},
    {id:'g_start',name:'启程潮印',max:1,cost:38,desc:'核心：新潜入开局从 3 枚白印中选 1 枚免费带走。'}]},
  agility:{name:'身法',glyph:'鳍',desc:'更快、更灵巧、更敢穿过弹幕。',nodes:[
    {id:'a_speed',name:'轻鳍',max:5,cost:8,desc:'移速 +1.5%／级。'},
    {id:'a_dash',name:'顺流',max:5,cost:8,desc:'闪避冷却恢复 +1.2%／级。'},
    {id:'a_dist',name:'长尾',max:3,cost:10,desc:'冲刺距离 +0.8%／级。'},
    {id:'a_free',name:'踏浪无痕',max:1,cost:38,desc:'核心：每层第一次闪避不进入冷却。'}]},
  survival:{name:'生存',glyph:'心',desc:'更稳的生命线与一层暖潮。',nodes:[
    {id:'s_hp',name:'厚息',max:5,cost:8,desc:'最大生命 +4／级。'},
    {id:'s_armor',name:'珠鳞',max:3,cost:10,desc:'受到的伤害 -1%／级。'},
    {id:'s_heal',name:'润息',max:3,cost:10,desc:'治疗效果 +3%／级。'},
    {id:'s_layer',name:'暖潮',max:1,cost:38,desc:'核心：进入新一层回复 6% 最大生命。'}]},
  trade:{name:'商路',glyph:'贝',desc:'让潮贝滚动得更快，核心送每层一次免费刷新。',nodes:[
    {id:'t_beans',name:'起步本钱',max:5,cost:8,desc:'每局开局潮贝 +6／级。'},
    {id:'t_price',name:'熟客',max:5,cost:8,desc:'商船售价 -3%／级。'},
    {id:'t_refresh',name:'消息灵通',max:3,cost:10,desc:'商船刷新费用 -10%／级。'},
    {id:'t_free',name:'老主顾',max:1,cost:38,desc:'核心：每层商船的第一次刷新免费。'}]},
};
const V6_ENEMY_CODEX = [
  {id:'oyster',name:'牡蛎卫兵',role:'重甲前卫',desc:'缓慢逼近，用长臂白鞭横扫前方走廊；甩鞭前有粉白警示。',counter:'向侧方闪避绕出鞭廊，保持距离或用近潮/弹丸压制。'},
  {id:'shrimp',name:'棘尾虾',role:'疾掠游击',desc:'冲去约 270px 再折返，两段斩击各有一次命中；起手竖戟预警。',counter:'斜向或反向闪开折返线，别沿直线后退。'},
  {id:'jelly',name:'潮盈水母',role:'控制施法',desc:'漂浮吐泡，普通个体发一枚大泡，精锐扇射三连潮泡。',counter:'用喷潮清弹或侧移穿过泡隙，优先点杀精锐。'},
  {id:'angler',name:'灯鮟鱇',role:'猎手精锐',desc:'灯饵致盲使弹丸偏转，近身钳咬需连点挣脱，否则流血。',counter:'灯亮时收火拉开，挣脱后迅速脱离咬合。'},
  {id:'horner',name:'潮号手',role:'潮群核心',desc:'号手不只是标记：金色号螺会射出成排潮音弹；只要号手还在，清完一波普通潮群后就会吹号唤来下一波。失衡或眩晕会打断吹号。',counter:'先站稳躲开号螺扇射，再用失衡打断吹号，最后决定是留它唤出全额击杀还是斩首全额化解。'},
  {id:'vice',name:'暗潮旗手',role:'精锐副手',desc:'披着暗蓝旗幡的近卫旗手，会用旗杆扇射潮弹并贴身护卫。主号手倒下后，旗手会接过号角补位成为新的潮号手。',counter:'精锐营地先处理旗手可防止补位；但它同样会在号手死后成为唤潮核心，优先控制再集火。'},
  {id:'crab',name:'渊底巨螯',role:'关底首领',desc:'岩甲巨螯会怒吼、古纹反震、巨钳砸地、擒拿重摔，并以护盾和重力场压场。',counter:'护盾期避重力与偏弹，卸盾再输出；砸地走出红区，被夹时连点挣脱。'},
];
const V6_WEAPON_CODEX = [
  {id:'pearlgun',name:'珠光铳',type:'远程 · 弹丸',desc:'逐潮铳士的基础武器：按住朝鼠标/触控方向连射珠贝光弹。',stats:'基础伤害 18 · 攻击间隔 0.19 秒 · 弹速 890 · 射程 0.95 秒',forms:['弹丸'],note:'吃武器伤害、弹丸形态与暴击/命中类卡牌；以后的新武器将按自身形态进入对应选牌池。'},
  {id:'future_melee',name:'待造 · 潮刃（规划）',type:'近战 · 武器',desc:'未来武器示意：挥砍/重击形态，接入统一武器伤害口径与自定义动作表。',stats:'尚未实装',forms:['近战','重击'],note:'用于说明图鉴的扩展位；图鉴只展示已实装武器时可忽略此规划条目。'},
];
const V6_RACE = {name:'白鲸',role:'逐潮铳士',passive:'回声定位',passiveDesc:'潮汐声呐备弹与上限各 +1；被声呐照到的敌人留下 8 秒声纹，武器命中时额外积累 15% 失衡。',skills:[
  {id:'song',name:'白鲸之歌',glyph:'歌',key:'KeyE',defaultKey:'E',cd:12,desc:'发出扩散潮歌：已惊醒的敌人减速 25% 持续 3 秒并积累 20% 失衡；精英与首领效果减半。不直伤、不惊醒沉睡者。'},
  {id:'spout',name:'喷潮',glyph:'潮',key:'KeyR',defaultKey:'R',cd:16,desc:'向外喷出水环：清除 180 范围内敌弹，击退并积累 15% 失衡；首领不吃击退，精英效果减半。'},
]};
const SAVE_VERSION = 1;
const SAVE_SOUND_KEY = 'tideRuins.muted.v1';
/* 背景音乐：assets/abyss-bgm-art.js 由 tools/make_abyss_audio.py 生成，独立于实时合成的音效。 */
const ABYSS_BGM_ART = window.TIDE_ART_ABYSS_BGM || null;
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
/* 棘尾虾：主人给的两张姿态立绘 → 巡游 / 冲刺像素精灵；assets/shrimp-art.js 由 tools/make_shrimp_art.py 生成。 */
const SHRIMP_ART = window.TIDE_ART_SHRIMP || null;
const sart = { move: null, dash: null, moveReady: false, dashReady: false, ready: false };
if (SHRIMP_ART && SHRIMP_ART.sprites && SHRIMP_ART.sprites.move && SHRIMP_ART.sprites.dash) {
  let pending = 2;
  const done = () => { if (--pending === 0) sart.ready = true; };
  for (const key of ['move', 'dash']) {
    const img = new Image(), suffix = key === 'move' ? 'move' : 'dash';
    img.onload = () => { sart[key] = img; sart[suffix + 'Ready'] = true; done(); };
    img.src = SHRIMP_ART.sprites[key].uri;
  }
}
const SHRIMP_LUNGE = {
  // 先亮出折返路线，再高速去、短暂转身、高速回。两段各能命中一次；第三段不存在。
  distance: 270, tele: 0.56, outDur: 0.34, hold: 0.12, backDur: 0.38, rest: 0.28,
  trigger: 440, hitPad: 3, cooldownMin: 1.45, cooldownMax: 2.15,
};
/* 灯鮟鱇 · 精英：主人给的单张立绘 → 四帧深绿像素游姿；灯饵在立绘的右上方。 */
const ANGLER_ART = window.TIDE_ART_ANGLER || null;
const aart = { frames: {}, ready: false };
if (ANGLER_ART && ANGLER_ART.sprites) {
  const keys = Object.keys(ANGLER_ART.sprites);
  let pending = keys.length;
  for (const key of keys) {
    const img = new Image();
    img.onload = () => { aart.frames[key] = img; if (--pending === 0) { aart.ready = true; } };
    img.src = ANGLER_ART.sprites[key].uri;
  }
}
/* 潮盈水母：图二的蓝紫立绘派生四帧巡游，图一的冰蓝姿态作吐泡瞬间；图三的三枚水珠拆成敌弹。 */
const JELLY_ART = window.TIDE_ART_JELLY || null;
const jart = { frames: {}, bubbles: {}, ready: false };
if (JELLY_ART && JELLY_ART.sprites && JELLY_ART.bubbles) {
  const spriteKeys = Object.keys(JELLY_ART.sprites), bubbleKeys = Object.keys(JELLY_ART.bubbles);
  let pending = spriteKeys.length + bubbleKeys.length;
  const loaded = () => { if (--pending === 0) jart.ready = true; };
  for (const key of spriteKeys) {
    const img = new Image();
    img.onload = () => { jart.frames[key] = img; loaded(); };
    img.src = JELLY_ART.sprites[key].uri;
  }
  for (const key of bubbleKeys) {
    const img = new Image();
    img.onload = () => { jart.bubbles[key] = img; loaded(); };
    img.src = JELLY_ART.bubbles[key].uri;
  }
}
/* 渊底巨螯：九块设定拆件 + 暖金古纹遮罩；运行时按步态、提螯、砸击、擒拿与护盾重新拼装。 */
const CRAB_ART = window.TIDE_ART_CRAB || null;
const cart = { parts: {}, ready: false };
let crabPoseProbe = null;
if (CRAB_ART && CRAB_ART.parts) {
  const keys = Object.keys(CRAB_ART.parts);
  let pending = keys.length;
  for (const key of keys) {
    const img = new Image();
    img.onload = () => { cart.parts[key] = img; if (--pending === 0) cart.ready = true; };
    img.src = CRAB_ART.parts[key].uri;
  }
}
/* 八只蟹足使用主人给的示范骨片；每侧四只，两甲两钩，每条腿由腿骨、胫骨与弯钩尖三节接成。 */
const CRAB_LEGS_ART = window.TIDE_ART_CRAB_LEGS || null;
const clegs = { parts: {}, ready: false };
if (CRAB_LEGS_ART && CRAB_LEGS_ART.sprites) {
  const keys = Object.keys(CRAB_LEGS_ART.sprites);
  let pending = keys.length;
  for (const key of keys) {
    const img = new Image();
    img.onload = () => { clegs.parts[key] = img; if (--pending === 0) clegs.ready = true; };
    img.src = CRAB_LEGS_ART.sprites[key].uri;
  }
}
/* 岩纹护盾：主人给的霜蓝环盾像素化后低不透明度叠在巨螯身前，既能认出盾，也能透见甲壳与双钳。 */
const CRAB_SHIELD_ART = window.TIDE_ART_CRAB_SHIELD || null;
const cshield = { img: null, ready: false };
if (CRAB_SHIELD_ART && CRAB_SHIELD_ART.parts && CRAB_SHIELD_ART.parts.ring) {
  const img = new Image();
  img.onload = () => { cshield.ready = true; };
  cshield.img = img;
  img.src = CRAB_SHIELD_ART.parts.ring.uri;
}
/* 张嘴怒吼：从主人给的表情图里只拆下牙床与下颌，接在原面甲下方；不换掉原本的头、眼与朝向。 */
const CRAB_ROAR_ART = window.TIDE_ART_CRAB_ROAR || null;
const croar = { img: null, ready: false };
if (CRAB_ROAR_ART && CRAB_ROAR_ART.sprite) {
  const img = new Image();
  img.onload = () => { croar.ready = true; };
  croar.img = img;
  img.src = CRAB_ROAR_ART.sprite.uri;
}
/* 砸地岩刺：主人给的单段喷发图做成像素素材；一次砸击沿方向排下数个这样的单段。 */
const CRAB_SLAM_ART = window.TIDE_ART_CRAB_SLAM || null;
const cslam = { img: null, ready: false };
if (CRAB_SLAM_ART && CRAB_SLAM_ART.sprite) {
  const img = new Image();
  img.onload = () => { cslam.ready = true; };
  cslam.img = img;
  img.src = CRAB_SLAM_ART.sprite.uri;
}
/* 巨钳砸击：岩浪只在钳前的受击带铺开，四段单幅由近到远、略有搭接地逐段拱起。
   u 是沿挥击方向距巨螯原点的比例；首段及其整幅像素框都留在主体外。
   lat 是横向错位（同样按射程折算），flip 交替，delay 是各段起势的次第。 */
const CRAB_SLAM_BURSTS = [
  { u: 0.620, lat: -0.024, scale: 0.60, flip: -1, delay: 0.000 },
  { u: 0.750, lat: 0.030, scale: 0.72, flip: 1, delay: 0.065 },
  { u: 0.890, lat: -0.028, scale: 0.83, flip: -1, delay: 0.135 },
  { u: 1.055, lat: 0.012, scale: 0.95, flip: 1, delay: 0.215 },
];
const CRAB_SLAM_RISE = .26, CRAB_SLAM_HOLD = .64, CRAB_SLAM_FALL = .34;
const CRAB_SLAM_SEAM_START = .44, CRAB_SLAM_SEAM_GROW = .42;
let crabSlamProbe = null;
/* 活海床：主人给的蓝绿沙地图按层数换色、翻转、取景；装饰表拆成独立像素件随机布景。 */
const ABYSS_MAP_ART = window.TIDE_ART_ABYSS_MAP || null;
const amap = { frames: {}, loaded: 0, ready: false };
if (ABYSS_MAP_ART && Array.isArray(ABYSS_MAP_ART.depths)) {
  const wanted = ABYSS_MAP_ART.depths.length;
  for (const layer of ABYSS_MAP_ART.depths) {
    const img = new Image();
    img.onload = () => { amap.frames[layer.depth] = img; amap.loaded += 1; amap.ready = amap.loaded === wanted; };
    img.src = layer.uri;
  }
}
const ABYSS_DECOR_ART = window.TIDE_ART_ABYSS_DECOR || null;
const adecor = { images: [], loaded: 0, ready: false, layers: {} };
if (ABYSS_DECOR_ART && Array.isArray(ABYSS_DECOR_ART.items)) {
  const wanted = ABYSS_DECOR_ART.items.length;
  ABYSS_DECOR_ART.items.forEach((item, i) => {
    const img = new Image();
    img.onload = () => { adecor.images[i] = img; adecor.loaded += 1; adecor.ready = adecor.loaded === wanted; };
    img.src = item.uri;
  });
}
const CRAB_KIT = {
  roar: { duration: 1.72, spread: 1.06, mouth: 1, cryGap: 0.46 },
  ward: { ratio: 0.28, store: 42, cap: 64, radius: 235, duration: 0.68, lock: 1.08 },
  pressure: { radius: 400, skillSlow: 0.56, swirl: 2100, radial: 480, bulletSlow: 0.32 },
  slam: { range: 370, half: 0.62, warn: 0.95, damageRatio: 1.05, stun: 2.4, cooldown: 8.8, first: 2.6 },
  grip: { range: 335, cone: 0.36, warn: 0.86, hold: 3.4, mash: 12, throwDistance: 300, throwDamageRatio: 1.55, initialDamageRatio: 0.25, cooldown: 12.5, first: 4.8, minY: 0.0 },
  shield: { reduce: 0.72, duration: 6.2, cooldown: 15.5, first: 7.2, radius: 330, slow: 0.56, pull: 72, bulletSlow: 1.25, bulletPull: 420 },
};
const ANGLER_KIT = {
  chaosRadius: 178, lampWarn: 0.95, lampFlash: 0.42, lampFirstMin: 1.25, lampFirstMax: 1.9,
  lampCdMin: 4.1, lampCdMax: 4.9, confusionTime: 3.4,
  biteTrigger: 152, bitePad: 30, biteWarn: 0.58, biteRest: 0.82, biteHold: 5,
  // 灯饵罩得住的巡游半径。旧值把绕游圈留在灯照半径之外，玩家不来贴近就永远出不了手。
  orbitRadius: 160, orbitBand: 20,
  biteTick: 0.72, biteTickRatio: 0.25, strugglePresses: 10,
  bleedDuration: 3.8, bleedTick: 0.55, bleedRatio: 0.095,
};
const OYSTER_LASH = {
  total: 1.1, activeStart: 0.25, activeEnd: 0.68, reach: 256,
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
    const grow = oysterSmooth(0.42, 2.24, d);
    // 拉长时把卷在壳上的弧顺势抻向正前方；只留一小成摆幅，腕足才能真正扫到远处的目标。
    const whip = lerp(info.angles[i], rootRest, flat) + d + sway;
    const ang = lerp(whip, sway, grow * 0.9);
    // 攻击半径扩大到约两倍：腕足最远时也从约 1.95 倍抻到约 5 倍（尖梢到壳心约翻一倍）。
    const len = info.widths[i] * (1 + 5 * grow);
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

/* ───────────────────────────── 音效（WebAudio 实时合成）与低音量背景乐 ───────────────────────────── */
const Sound = {
  ac: null, master: null, music: null, muted: readJSON(SAVE_SOUND_KEY, false), last: {},
  init() {
    if (this.ac) {
      if (this.ac.state === 'suspended') this.ac.resume().catch(() => {});
      this.syncMusic(0.45);
      return;
    }
    // 浏览器只允许在真实手势之后启动音频；没有手势时（如自动续档、测试驱动）先静默等待，
    // 下一次真实点击/按键会再次调用 init 并正常创建，避免在控制台留下 AudioContext 警告。
    if (navigator.userActivation && !navigator.userActivation.isActive) return;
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
      this.initMusic();
    } catch (_) { this.ac = null; }
  },
  /* 配乐只在第一次真实手势之后创建；先解码到内存，循环时不重复解码，也不发起网络请求。 */
  initMusic() {
    if (this.music || !this.ac || !ABYSS_BGM_ART || !ABYSS_BGM_ART.uri) return;
    const m = { buffer: null, src: null, gain: null, startedAt: 0, startCount: 0, duration: 0, error: null };
    this.music = m;
    try {
      m.gain = this.ac.createGain();
      m.gain.gain.value = 0;
      m.gain.connect(this.master);
      const encoded = ABYSS_BGM_ART.uri.slice(ABYSS_BGM_ART.uri.indexOf(',') + 1);
      const binary = atob(encoded);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const decoded = this.ac.decodeAudioData(bytes.buffer);
      if (!decoded || !decoded.then) return;
      decoded.then(buffer => {
        if (this.music !== m) return;
        m.buffer = buffer;
        m.duration = buffer.duration;
        this.startMusic();
      }).catch(error => { m.error = String(error && error.message || error); });
    } catch (error) { m.error = String(error && error.message || error); }
  },
  musicTarget() {
    if (!this.music || this.muted || document.hidden) return 0;
    return Math.max(0, Number(ABYSS_BGM_ART && ABYSS_BGM_ART.outputGain) || 0.38);
  },
  startMusic() {
    const m = this.music;
    if (!m || !m.buffer || m.src || !this.ac || !m.gain) return;
    try {
      const src = this.ac.createBufferSource();
      src.buffer = m.buffer;
      src.loop = true;
      src.connect(m.gain);
      const now = this.ac.currentTime;
      m.gain.gain.cancelScheduledValues(now);
      m.gain.gain.setValueAtTime(0, now);
      const target = this.musicTarget();
      if (target > 0) m.gain.gain.linearRampToValueAtTime(target, now + 2.4);
      src.onended = () => { if (m.src === src) m.src = null; };
      m.src = src;
      m.startedAt = now;
      m.startCount++;
      src.start(now);
    } catch (error) { m.error = String(error && error.message || error); }
  },
  /* 开关音效时也把已经在播的配乐收声/淡回来；切到后台则静音但不丢播放位置。 */
  syncMusic(fade = 0.18) {
    const m = this.music;
    if (!m || !m.gain || !this.ac) return;
    const now = this.ac.currentTime;
    const target = this.musicTarget();
    const gain = m.gain.gain;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(gain.value, now);
    if (fade > 0) gain.linearRampToValueAtTime(target, now + fade);
    else gain.setValueAtTime(target, now);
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
  lampCharge() { if (this.throttle('lampcharge', 160)) { this.tone(740, 0.22, 'sine', 0.022, 240); this.tone(1110, 0.3, 'triangle', 0.014, 380, 0.08); } },
  lampChaos() { if (this.throttle('lampchaos', 160)) { this.tone(1120, 0.38, 'sine', 0.03, -520); this.tone(760, 0.46, 'triangle', 0.022, -280, 0.08); this.noise(0.32, 0.02, 2200, 1.1, 0, -1300); } },
  bite() { this.tone(128, 0.25, 'sawtooth', 0.046, -68); this.noise(0.18, 0.04, 640, 0.85, 0, -360); },
  struggle() { if (this.throttle('struggle', 34)) this.tone(340, 0.045, 'triangle', 0.023, 120); },
  bossRoar() { this.tone(95, 0.45, 'sawtooth', 0.045, -35); this.noise(0.35, 0.035, 210, 0.8, 0, 90); },
  wardPulse() { if (this.throttle('wardpulse', 220)) { this.tone(148, 0.24, 'triangle', 0.032, -52); this.tone(420, 0.19, 'sine', 0.02, 180, 0.03); this.noise(0.16, 0.018, 880, 0.9, 0, -420); } },
  bash() { this.tone(72, 0.34, 'sawtooth', 0.05, -32); this.noise(0.38, 0.045, 180, 0.7, 0, 60); this.tone(154, 0.13, 'square', 0.02, -80); },
  reward() { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(f, 0.25, 'sine', 0.035, 0, i * 0.075)); },
  win() { [392, 523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => this.tone(f, 0.42, 'triangle', 0.035, 0, i * 0.11)); },
  lose() { [330, 293.66, 246.94, 196].forEach((f, i) => this.tone(f, 0.42, 'sine', 0.035, -12, i * 0.16)); }
};
soundBtn.classList.toggle('muted', Sound.muted);
soundBtn.textContent = Sound.muted ? '×♪' : '♪';
soundBtn.title = '音效与音乐开关';
soundBtn.setAttribute('aria-label', '音效与音乐开关');
soundBtn.setAttribute('aria-pressed', String(!Sound.muted));

/* ───────────────────────────── 全局状态 ───────────────────────────── */
const state = {
  scene: 'menu', paused: false, time: 0, runTime: 0, roomTime: 0, depth: 1,
  kills: 0, battles: 0, seed: 1, rng: mulberry32(1), clearing: false, clearTimer: 0,
  shake: 0, flash: 0, toastTimer: 0, rewardChoices: [], rewardKey: '', hitStop: 0,
  best: readJSON(BEST_KEY, null), soundHint: false, lastTime: 0, hurtOverlay: 0,
  map: null, battleKind: 'battle', rewardContext: null, confirmNew: false, sonarMode: false,
  mode: 'chart', dive: null, divePaused: false, confirmDive: false,
  tideDifficulty: 1, menuDifficulty: 1, tideRoute: 'calm', tideRecords: {},
  metaGlow: 0, metaTree: {}, settledRuns: [], history: [], codexSeen: {}, runBeans: 0, scoreItems: 0, scoreEnemies: 0, scoreResolved: 0, runStats: {}, settled: false, activeRunId: '', shop: null, shopSiteId: null, historyView: null, historyDetail: null, codexPage: null, metaUI: false, rebindAction: null, layoutEdit: false,
};
try {
  const tm = readJSON(TIDE_META_KEY, null);
  if (tm) {
    if (tm.difficulty !== undefined) state.tideDifficulty = clamp(Math.round(Number(tm.difficulty) || 1), 1, 10); state.menuDifficulty = state.tideDifficulty;
    if (V5_ROUTES[tm.route]) state.tideRoute = tm.route;
    if (Number.isFinite(Number(tm.glow))) state.metaGlow = Math.max(0, Math.ceil(Number(tm.glow) - 1e-9));
    if (tm.tree && typeof tm.tree === 'object') { for (const [k, v] of Object.entries(tm.tree)) { const br = Object.values(V6_TREE).find(x => x.nodes.some(n => n.id === k)); if (br && Number.isInteger(v)) state.metaTree[k] = Math.max(0, Math.min(br.nodes.find(n => n.id === k).max, v)); } }
    if (Array.isArray(tm.settledRuns)) state.settledRuns = tm.settledRuns.filter(x => typeof x === 'string').slice(-120);
    if (tm.seen && typeof tm.seen === 'object') state.codexSeen = { ...tm.seen };
    if (tm.records && typeof tm.records === 'object') {
      for (const [k, v] of Object.entries(tm.records)) {
        const d = Number(k);
        if (d >= 1 && d <= 10 && v && Number.isFinite(v.depth)) state.tideRecords[d] = { depth: clamp(Math.round(v.depth), 1, 12), kills: Math.max(0, Math.round(v.kills || 0)), time: Math.max(0, Math.round(v.time || 0)), victory: !!v.victory };
      }
    }
  }
} catch (_) { /* 旧本机没有潮阶记录时从第一阶开始。 */ }
function saveTideMeta() {
  const records = {};
  for (const [k, v] of Object.entries(state.tideRecords || {})) {
    const d = Number(k);
    if (d >= 1 && d <= 10 && v && Number.isFinite(v.depth)) records[d] = { depth: clamp(Math.round(v.depth), 1, 12), kills: Math.max(0, Math.round(v.kills || 0)), time: Math.max(0, Math.round(v.time || 0)), victory: !!v.victory };
  }
  writeJSON(TIDE_META_KEY, { difficulty: state.menuDifficulty || 1, route: state.tideRoute || 'calm', records, glow: ceilCurrency(state.metaGlow), tree: state.metaTree || {}, seen: state.codexSeen || {}, settledRuns: (state.settledRuns || []).slice(-120) });
}
try { const h = readJSON(V6_HISTORY_KEY, []); if (Array.isArray(h)) state.history = h.slice(0, 80); } catch (_) {}
function setTideDifficulty(n) { state.menuDifficulty = Math.max(1, Math.min(10, Math.round(Number(n) || 1))); state.tideDifficulty = state.menuDifficulty; saveTideMeta(); renderMenu(); }
function setTideRoute(id) { if (!V5_ROUTES[id]) return; state.tideRoute = id; saveTideMeta(); renderMenu(); }
const cam = { x: 0, y: 0 };
let shakeX = 0, shakeY = 0;
const cameraFx = { zoom: 1, roll: 0 };

const player = {
  x: WORLD.w / 2, y: WORLD.h * 0.64, r: 19, hp: 100, maxHp: 100, speed: 295,
  facing: 0, weapon: 0, attackCd: 0, fireCd: 0, dashCd: 0, dashMax: 1.05,
  dashTime: 0, dashDur: 0.17, dashDirX: 1, dashDirY: 0, invuln: 0, hurtFlash: 0,
  hitFlash: 0, upgrades: {}, stats: {}, trail: [], dashHit: new Set(), moving: false,
};

let enemies = [], pBullets = [], eBullets = [], particles = [], floatTexts = [], slashes = [], pickups = [];
let bossFx = [];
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
  { id: 'maxhp', name: '潮涌之心', glyph: '心', rarity: 1, max: 4, desc: '最大生命 +25，并立刻回复 25 点生命。' },
  { id: 'damage', name: '深渊回响', glyph: '潮', rarity: 1, max: 5, desc: '所有武器的伤害 +12%。' },
  { id: 'melee', name: '绯珊瑚之怒', glyph: '刃', rarity: 0, max: 4, desc: '珊瑚刃的斩击伤害 +25%。' },
  { id: 'ranged', name: '鮟鱇灯芯', glyph: '珠', rarity: 0, max: 4, desc: '珠光铳的弹丸伤害 +25%。' },
  { id: 'firerate', name: '连珠', glyph: '疾', rarity: 1, max: 4, desc: '珠光铳的射击间隔 -15%。' },
  { id: 'speed', name: '快鳍', glyph: '鳍', rarity: 0, max: 4, desc: '游动速度 +8%。' },
  { id: 'dashcd', name: '逆潮', glyph: '汐', rarity: 1, max: 4, desc: '闪避的冷却时间 -15%。' },
  { id: 'armor', name: '珍珠甲', glyph: '甲', rarity: 1, max: 4, desc: '受到的伤害 -10%。' },
  { id: 'killheal', name: '潮生', glyph: '生', rarity: 2, max: 4, desc: '每击败一个敌人，回复 2 点生命。' },
  { id: 'dashdmg', name: '破浪', glyph: '浪', rarity: 2, max: 4, desc: '闪避穿过敌人时造成 26 点伤害；每次闪避对同一敌人只触发一次。' },
  { id: 'multishot', name: '分潮', glyph: '分', rarity: 2, max: 2, desc: '珠光铳每次额外射出 1 枚弹丸。' },
  { id: 'pierce', name: '穿萤', glyph: '穿', rarity: 1, max: 2, desc: '珠光铳的弹丸额外贯穿 1 个敌人。' },
  { id: 'crit', name: '海妖之眼', glyph: '瞳', rarity: 1, max: 4, desc: '暴击率 +10%。' },
  { id: 'regen', name: '回春潮', glyph: '愈', rarity: 2, max: 3, desc: '每净化一个房间，回复 15 点生命。' },
];
/** 藏在潮底遗珍里的「大潮印」：不进普通三选一池，单枚更强、各有明确流派。 */
const RELIC_BOONS = [
  { id: 'crown', name: '万古潮冠', glyph: '冠', rarity: 3, max: 3, desc: '最大生命 +30，并立刻回复 30 点生命；所有伤害 +25%，受到的伤害 -8%。' },
  { id: 'whirl', name: '不灭漩心', glyph: '漩', rarity: 3, max: 3, desc: '游动速度 +12%，闪避冷却 -30%；闪避穿身的破浪伤害 +30。' },
  { id: 'mirror', name: '千面潮镜', glyph: '镜', rarity: 3, max: 3, desc: '珠光铳额外 +1 枚弹丸、额外贯穿 1 个敌人，且弹丸伤害 +30%。' },
  { id: 'star', name: '长明灯魄', glyph: '星', rarity: 3, max: 3, desc: '暴击率 +18%；每击败一个敌人，额外回复 3 点生命。' },
  { id: 'melody', name: '鲸歌回响', glyph: '歌', rarity: 3, max: 3, desc: '珠光铳的射击间隔 -18%；每清空一个房间，回复 12 点生命。' },
];
const ALL_BOONS = BOONS.concat(RELIC_BOONS);
const BOON_BY_ID = Object.fromEntries(ALL_BOONS.map(b => [b.id, b]));
const NORMAL_BY_ID = Object.fromEntries(BOONS.map(b => [b.id, b]));
const RELIC_BY_ID = Object.fromEntries(RELIC_BOONS.map(b => [b.id, b]));

// ── v5 · 逐潮铳士：三档潮印共 57 张。tier 0 白 / 1 蓝 / 2 金；rarity 沿用奖励卡片配色。
const GUNNER_DIR = {"rapid": "连射", "angler": "武器", "eye": "会心", "fin": "身法", "retide": "身法", "heart": "生存", "pearl": "生存", "swift": "弹丸", "focus": "弹丸", "tread": "身法", "grit": "身法", "sip": "生存", "keen": "会心", "tail": "身法", "ripple": "身法", "moist": "生存", "filter": "生存", "first": "连射", "reap": "收割", "flow": "身法", "string": "弹丸", "scale": "生存", "gap": "破防", "echo8": "连射", "split": "弹丸", "pierce": "弹丸", "zhemirror": "弹丸", "jade": "弹丸", "abyss": "会心", "hunt": "会心", "wave": "身法", "back": "身法", "sun": "破防", "lifetide": "生存", "spring": "生存", "win": "连射", "runshot": "身法", "chain": "弹丸", "mark": "弹丸", "risk": "会心", "dew": "生存", "unyield": "生存", "ret": "身法", "near": "弹丸", "walk": "身法", "slow": "控制", "whale": "连射", "mirror": "弹丸", "lantern": "会心", "whirl": "身法", "crown": "生存", "thunder": "武器", "starfire": "会心", "sentinel": "哨灯", "bloodheart": "会心", "rewind": "反击", "kaleido": "弹丸", "rhythm": "连射", "thousandlights": "哨灯", "wake": "身法", "hearttide": "生存", "frenzy": "会心", "chainres": "群攻", "hunterking": "破防", "merchantmark": "经济", "pick": "经济", "still": "连射", "lightcrit": "会心", "retwave": "生存", "watchtide": "连射", "heatproof": "生存", "haggle": "经济", "salvage": "经济", "burn": "持续", "ember": "持续", "denbreak": "破防", "returnshot": "身法", "heavybreak": "破防", "caravan": "经济", "burnheart": "持续", "cocoon": "生存", "warbanner": "破防", "farsea": "弹丸", "tidering": "身法", "shellsong": "经济"};
const GUNNER_CARDS = [
  {id:'rapid',name:"连珠",glyph:'连',tier:0,max:4,desc:"主动攻击间隔 -12%（逐层乘算）。"},
  {id:'angler',name:"鮟鱇灯芯",glyph:'灯',tier:0,max:4,desc:"武器伤害 +15%。"},
  {id:'eye',name:"海妖之眼",glyph:'眼',tier:0,max:4,desc:"暴击率 +8%。"},
  {id:'fin',name:"快鳍",glyph:'鳍',tier:0,max:4,desc:"游动速度 +6%。"},
  {id:'retide',name:"逆潮",glyph:'汐',tier:0,max:4,desc:"闪避冷却 -12%（逐层乘算）。"},
  {id:'heart',name:"潮涌之心",glyph:'心',tier:0,max:4,desc:"最大生命 +20，并立刻回复 20 点生命。"},
  {id:'pearl',name:"珍珠甲",glyph:'珠',tier:0,max:4,desc:"受到的伤害 -8%。"},
  {id:'swift',name:"疾珠",glyph:'快',tier:0,max:3,desc:"弹丸飞行速度 +12%，射程 +10%。"},
  {id:'focus',name:"屏息",glyph:'息',tier:0,max:3,desc:"弹丸散射偏移 -12%。"},
  {id:'tread',name:"踏浪",glyph:'踏',tier:0,max:3,desc:"闪避的无敌时间 +0.02 秒。"},
  {id:'grit',name:"余勇",glyph:'勇',tier:0,max:3,desc:"受伤后 1.2 秒内，游动速度 +15%。"},
  {id:'sip',name:"潮息",glyph:'息',tier:0,max:4,desc:"每击败一个敌人，回复 1 点生命。"},
  {id:'keen',name:"锐目",glyph:'锐',tier:0,max:4,desc:"暴击伤害倍率 +0.08。"},
  {id:'tail',name:"轻尾",glyph:'尾',tier:0,max:3,desc:"闪避结束后 0.8 秒内，游动速度 +10%。"},
  {id:'ripple',name:"细浪",glyph:'纹',tier:0,max:3,desc:"闪避距离 +8%。"},
  {id:'moist',name:"潮润",glyph:'润',tier:0,max:3,desc:"每次下潜到新一层，回复 10 点生命。"},
  {id:'filter',name:"滤珠",glyph:'滤',tier:0,max:3,desc:"生命珠的回复量 +10%。"},
  {id:'first',name:"先声",glyph:'先',tier:0,max:3,desc:"对满血敌人的武器伤害 +8%。"},
  {id:'reap',name:"收割",glyph:'割',tier:0,max:3,desc:"对生命低于 30% 的敌人，武器伤害 +8%。"},
  {id:'flow',name:"顺流",glyph:'流',tier:0,max:3,desc:"闪避结束后 0.8 秒内，武器伤害 +6%。"},
  {id:'string',name:"震弦",glyph:'震',tier:0,max:3,desc:"弹丸击退 +15%。"},
  {id:'scale',name:"逆鳞",glyph:'鳞',tier:0,max:3,desc:"受伤后 1.2 秒内，武器伤害 +8%。"},
  {id:'gap',name:"寻隙",glyph:'隙',tier:0,max:3,desc:"对精英与首领的武器伤害 +6%。"},
  {id:'echo8',name:"余音",glyph:'音',tier:1,max:3,desc:"每第 8 次主动攻击追发 1 枚回声弹；伤害为本次弹丸的 40%，每多一层 +20%。"},
  {id:'split',name:"分潮",glyph:'分',tier:1,max:2,desc:"每次主动攻击额外 +1 枚弹丸。"},
  {id:'pierce',name:"穿萤",glyph:'萤',tier:1,max:2,desc:"弹丸额外贯穿 1 个敌人。"},
  {id:'zhemirror',name:"折镜",glyph:'折',tier:1,max:1,desc:"弹丸命中后向 180 范围内另一名敌人弹射 1 次，造成 60% 伤害；每次主动攻击的每枚原弹仅一次，折镜弹不再折镜。"},
  {id:'jade',name:"溅玉",glyph:'玉',tier:1,max:2,desc:"弹丸命中时对周围 80 范围内其他敌人溅射本次武器伤害的 30%，每多一层 +15%。"},
  {id:'abyss',name:"深渊回响",glyph:'渊',tier:1,max:4,desc:"暴击伤害倍率 +0.20。"},
  {id:'hunt',name:"弱点追猎",glyph:'猎',tier:1,max:3,desc:"对精英与首领的暴击率 +8%。"},
  {id:'wave',name:"破浪",glyph:'浪',tier:1,max:4,desc:"闪避穿过敌人时造成 26 点伤害；每次闪避对同一敌人只触发一次。"},
  {id:'back',name:"回身后发",glyph:'返',tier:1,max:2,desc:"闪避结束后 0.8 秒内的首次射击必定暴击，并额外 +1 枚弹丸。"},
  {id:'sun',name:"贯日",glyph:'日',tier:1,max:3,desc:"对精英与首领的武器伤害 +12%。"},
  {id:'lifetide',name:"潮生",glyph:'生',tier:1,max:4,desc:"每击败一个敌人，回复 2 点生命。"},
  {id:'spring',name:"回春潮",glyph:'春',tier:1,max:3,desc:"每次开启潮印奖励，回复 15 点生命。"},
  {id:'win',name:"乘胜",glyph:'胜',tier:1,max:3,desc:"击杀敌人后 1.5 秒内，攻击间隔 -8%。"},
  {id:'runshot',name:"走潮",glyph:'走',tier:1,max:3,desc:"游动时攻击间隔 -5%。"},
  {id:'chain',name:"贯势",glyph:'势',tier:1,max:3,desc:"同一弹丸每额外贯穿一个敌人，后续伤害 +12%。"},
  {id:'mark',name:"浪痕",glyph:'痕',tier:1,max:3,desc:"被闪避穿过的敌人 4 秒内受到的武器伤害 +6%。"},
  {id:'risk',name:"危潮",glyph:'危',tier:1,max:2,desc:"生命低于 50% 时，暴击率 +12%。"},
  {id:'dew',name:"珠露",glyph:'露',tier:1,max:3,desc:"武器暴击时回复 1 点生命，每多一层 +1；每次主动攻击至多触发一次。"},
  {id:'unyield',name:"不退",glyph:'定',tier:1,max:2,desc:"生命低于 50% 时，受到的伤害 -10%。"},
  {id:'ret',name:"珠返",glyph:'珠',tier:1,max:3,desc:"主动攻击只要有至少一枚命中，闪避冷却缩短 0.04 秒。"},
  {id:'near',name:"近潮",glyph:'近',tier:1,max:2,desc:"对 240 范围内的敌人，武器伤害 +10%。"},
  {id:'walk',name:"逐浪",glyph:'逐',tier:1,max:3,desc:"游动时闪避冷却恢复速度 +10%。"},
  {id:'slow',name:"沉珠",glyph:'沉',tier:1,max:2,desc:"弹丸命中使敌人移速 -12%，持续 1 秒并刷新；首领减速减半。"},
  {id:'whale',name:"鲸歌回响",glyph:'歌',tier:2,max:3,desc:"每层攻击间隔 -10%，每次主动攻击追发 1 枚 30% 伤害的回声弹；每多一层再追发 1 枚。"},
  {id:'mirror',name:"千面潮镜",glyph:'镜',tier:2,max:3,desc:"每次主动攻击额外 +1 枚弹丸、额外贯穿 1 个敌人，武器伤害 +30%。"},
  {id:'lantern',name:"长明灯魄",glyph:'魄',tier:2,max:3,desc:"暴击率 +15%，暴击伤害倍率 +0.20。"},
  {id:'whirl',name:"不灭漩心",glyph:'漩',tier:2,max:3,desc:"游动速度 +12%，闪避冷却缩短 30%，闪避穿身伤害 +30。"},
  {id:'crown',name:"万古潮冠",glyph:'冠',tier:2,max:3,desc:"最大生命 +30 并立刻回复 30 点生命；受到的伤害 -8%。"},
  {id:'thunder',name:"渊底沉雷",glyph:'雷',tier:2,max:1,desc:"攻击间隔 +20%，但每发武器伤害 +75%。"},
  {id:'starfire',name:"星火连潮",glyph:'星',tier:2,max:2,desc:"暴击时对周围 150 范围内其他敌人造成该次暴击伤害的 25%，第二层提高到 40%。"},
  {id:'sentinel',name:"不眠哨灯",glyph:'哨',tier:2,max:3,desc:"进入战斗后每 2.5 秒自动向附近一名敌人追发 1 枚哨弹，造成弹丸伤害的 40%；每多一层再追发 1 枚。可暴击、触发命中效果，不计入主动攻击。"},
  {id:'bloodheart',name:"逆潮之心",glyph:'心',tier:2,max:1,desc:"已损生命每满 10%，武器伤害 +4%、暴击率 +2%。"},
  {id:'rewind',name:"怒潮倒卷",glyph:'卷',tier:2,max:2,desc:"受到直接伤害时向四周迸发 6 枚反击弹，每枚造成 50% 武器伤害；第二层 8 枚。每 2.5 秒至多一次，持续伤害不触发；反击弹不再触发反击、回声或星火。"},
  {id:'kaleido',name:"万花镜界",glyph:'界',tier:2,max:2,desc:"弹丸额外弹射 2 次，每多一层再 +2 次；每次弹射造成上一段 70% 的伤害，镜弹可继续弹射。"},
  {id:'rhythm',name:'潮汐律动',glyph:'拍',tier:2,max:3,desc:'主动攻击命中叠加1层节拍（每0.35秒至多1层），最多4×层；每层使攻击间隔-2.5%，连续3秒未命中清空。'},
  {id:'thousandlights',name:'千灯守夜',glyph:'千',tier:2,max:3,desc:'不眠哨灯每轮优先锁定不同目标，每层额外多打1个目标；目标提前死亡则转打最近的敌人。'},
  {id:'wake',name:'浪影成潮',glyph:'影',tier:2,max:3,desc:'闪避路径留下2.5秒浪影，每0.5秒对经过的敌人造成25%×层武器伤害并积累失衡；浪影不暴击，不触发命中类效果。'},
  {id:'hearttide',name:'万潮归心',glyph:'归',tier:2,max:1,desc:'每局第一次受到致命伤害时免死，回复30%最大生命并获得1.2秒无敌。'},
  {id:'frenzy',name:'绝境狂潮',glyph:'狂',tier:2,max:2,desc:'生命低于40%时，武器伤害+20%×层、暴击率+8%×层、闪避冷却恢复+20%×层；生命回到40%以上失效。'},
  {id:'chainres',name:'潮链共鸣',glyph:'链',tier:2,max:3,desc:'武器命中后向170内最近敌人牵一条潮链，造成25%×层武器伤害并减速15%、积累失衡；每层多连1名目标，链伤不暴击、不再触发命中效果。'},
  {id:'hunterking',name:'猎潮王印',glyph:'猎',tier:2,max:3,desc:'命中破绽时伤害额外+20%×层且该次失衡积累+30%；暴击失衡目标可延长失衡0.12秒×层（每目标0.8秒一次，至多延长3秒）。'},
  {id:'merchantmark',name:'聚潮商徽',glyph:'商',tier:2,max:3,desc:'潮贝获取+15%×层；商船售价和刷新费用-7%×层；每进入新一层获得8×层潮贝。'},
  {id:'pick',name:'拾贝',glyph:'拾',tier:0,max:3,desc:'每击败一名敌人，额外获得1×层潮贝。'},
  {id:'still',name:'定潮',glyph:'定',tier:0,max:3,desc:'停止游动0.45秒后，主动攻击间隔-5%×层；重新移动立刻失效。'},
  {id:'lightcrit',name:'逐光',glyph:'逐',tier:0,max:3,desc:'对灼烧或减速的敌人，暴击率+5%×层。'},
  {id:'retwave',name:'回澜',glyph:'澜',tier:0,max:3,desc:'每次闪避结束时回复3×层生命。'},
  {id:'watchtide',name:'观潮',glyph:'观',tier:0,max:3,desc:'使用潮汐声呐后5秒内，武器伤害+6%×层。'},
  {id:'heatproof',name:'耐热',glyph:'耐',tier:0,max:2,desc:'受到的灼烧与热泉喷发伤害-30%×层。'},
  {id:'haggle',name:'会讲价',glyph:'价',tier:0,max:3,desc:'商船售价和刷新费用-3%×层。'},
  {id:'salvage',name:'打捞',glyph:'捞',tier:1,max:2,desc:'开启沉船后返还这次消耗的生命，并额外获得15×层潮贝。'},
  {id:'burn',name:'燃珠',glyph:'燃',tier:1,max:2,desc:'同一敌人累计被武器命中5次后灼烧3秒，每秒造成10%×层武器伤害；灼烧目标额外积累15%×层失衡。'},
  {id:'ember',name:'灰烬余温',glyph:'烬',tier:1,max:2,desc:'灼烧中的敌人死亡时爆燃，对120内其他敌人造成30%×层武器伤害并附加1.5秒灼烧；每0.5秒至多一次，不暴击。'},
  {id:'denbreak',name:'破巢',glyph:'巢',tier:1,max:2,desc:'对潮穴与潮号手伤害+30%×层；摧毁潮穴或击杀号手时引发潮爆，对180内敌人造成40%×层武器伤害并使其失衡。'},
  {id:'returnshot',name:'回马潮',glyph:'马',tier:1,max:2,desc:'闪避结束后0.8秒内，下一枚命中的武器弹丸追发1枚25%×层伤害的回马珠，优先打附近另一名敌人；不暴击、不触发命中类效果。'},
  {id:'heavybreak',name:'重击失衡',glyph:'重',tier:1,max:3,desc:'命中失衡敌人额外造成8%×层武器伤害，并延长失衡0.08×层秒；每目标0.8秒至多一次。'},
  {id:'caravan',name:'商旅',glyph:'旅',tier:1,max:2,desc:'商船售价和刷新费用-10%；每层第一艘商船额外多陈列1×层潮印。'},
  {id:'burnheart',name:'焚潮之心',glyph:'焚',tier:2,max:3,desc:'武器弹丸命中直接点燃目标，灼烧3秒，每秒造成12%×层本次武器伤害；重复命中刷新时间，灼烧目标失衡积累+15%。'},
  {id:'cocoon',name:'潮生之茧',glyph:'茧',tier:2,max:2,desc:'每6秒凝一层吸收12%×层最大生命的潮茧，持续5秒；潮茧被击破时对140内敌人造成30%×层武器伤害并积累失衡。'},
  {id:'warbanner',name:'破阵号角',glyph:'阵',tier:2,max:2,desc:'对潮号手、潮穴和首领伤害+20%×层；击杀号手、击破潮穴或击破巨螯护盾时释放潮爆，对250内敌人造成60%×层武器伤害并积累35×层失衡。'},
  {id:'farsea',name:'远海遗星',glyph:'星',tier:2,max:2,desc:'武器弹丸每飞行0.15秒伤害+6%×层，最多8次；命中320距离外敌人时额外+1贯穿。'},
  {id:'tidering',name:'潮环轮转',glyph:'环',tier:2,max:2,desc:'每累计闪避2次，下一次主动攻击同时放出潮环，对220内敌人造成35%×层武器伤害并积累失衡；不暴击，触发后重新计数。'},
  {id:'shellsong',name:'潮贝共鸣',glyph:'贝',tier:2,max:2,desc:'每持有100潮贝，武器伤害+4%×层（不设层数或800潮贝上限）；商船购买后返还该次花费的8%×层潮贝。'},
].map(c => ({...c, rarity:c.tier===2?3:c.tier, dir:GUNNER_DIR[c.id]||'通用', forms:['弹丸']}));
const GUNNER_BY_ID = Object.fromEntries(GUNNER_CARDS.map(c => [c.id,c]));
/* 逐潮铳士 v5：敌人新基准与十档「难度」。难度只放大敌怪，不放大玩家，也不改变领牌次数。 */
const V5_DIFFICULTY = [
  null,
  {name:'潮平', hp:1.00, dmg:1.00, speed:1},
  {name:'细浪', hp:1.48, dmg:1.32, speed:1},
  {name:'涌流', hp:2.19, dmg:1.74, speed:1},
  {name:'暗潮', hp:3.24, dmg:2.30, speed:1},
  {name:'逆潮', hp:4.80, dmg:3.04, speed:1},
  {name:'狂澜', hp:7.10, dmg:4.01, speed:1},
  {name:'渊啸', hp:10.51, dmg:5.29, speed:1},
  {name:'天倾', hp:15.55, dmg:6.98, speed:1},
  {name:'归墟', hp:23.02, dmg:9.22, speed:1},
  {name:'寂渊', hp:34.07, dmg:12.17, speed:1},
];
const V5_ENEMY_BASE = {
  oyster:{hp:132,dmg:15,speed:74,r:32}, shrimp:{hp:72,dmg:11,speed:184,r:20},
  jelly:{hp:92,dmg:12,speed:82,r:20}, angler:{hp:225,dmg:20,speed:108,r:27},
  crab:{hp:1350,dmg:28,speed:76,r:68},
  horner:{hp:178,dmg:13,speed:96,r:27}, vice:{hp:215,dmg:15,speed:102,r:30},
};
const V5_AFFIX_NAMES = ['厚甲','铁甲','迅潮','凶潮','疾袭','再生','潮盾','噬潮','缚潮','棘囊','潮蚀','怒潮','护法'];
const V6_CROWN_AFFIX_NAMES = ['王冠·深壳','王冠·回潮','王冠·唤潮','王冠·狂涛','王冠·裂地'];
const V5_AFFIXES = {
  '铁甲':{desc:'受到珠弹伤害 -20%'}, '迅潮':{desc:'移速 +20%，伤害 +12%'}, '再生':{desc:'2.5 秒未受伤后缓慢自愈'},
  '棘囊':{desc:'死亡时向身边迸出一圈潮刺'}, '潮蚀':{desc:'靠近时令你的治疗 -30%'}, '怒潮':{desc:'半血后移速 +20%，接触伤害 +15%'},
  '护法':{desc:'周围有其他护法时受到的伤害 -18%'}, '厚甲':{desc:'最大生命 +25%，体型更大'},
  '凶潮':{desc:'造成的伤害 +18%'}, '疾袭':{desc:'出手与攻击间隔 -20%'}, '潮盾':{desc:'每 8 秒获得潮盾，失衡可震破'},
  '噬潮':{desc:'造成伤害的 30% 转化为自身生命'}, '缚潮':{desc:'命中后令玩家移速 -15% 持续 1.5 秒'},
  '王冠·深壳':{desc:'最大生命 +20%，失衡条 +15%'}, '王冠·回潮':{desc:'生命首次降至 60%/30% 获得潮盾'},
  '王冠·唤潮':{desc:'每 25 秒召来 2 只幼体，最多 4 只'}, '王冠·狂涛':{desc:'半血后攻击频率 +25%，破绽窗口 +30%'},
  '王冠·裂地':{desc:'砸地后留下 4 秒灼烧裂地'},
};
function hasAffix(e, name) { return !!(e && Array.isArray(e.affixes) && e.affixes.includes(name)); }
function v5AffixCounts(diff, elite, boss) {
  if (boss) return [0,0,1,1,2,2,3,3,4,4,5][diff];
  if (elite) {
    const base = [0,1,1,2,2,3,3,4,4,5,5][diff];
    return base + ((diff===4 || diff===6 || diff===8 || diff===10) && Math.random() < .5 ? 1 : 0);
  }
  const base = [0,0,0,0,1,1,1,1,2,2,3][diff];
  if (diff === 3) return Math.random() < .35 ? 1 : 0;
  if (diff === 6 || diff === 7 || diff === 9) return base + (Math.random() < .5 ? 1 : 0);
  return base;
}
function v5AffixWeight(name, diff) {
  if (V6_CROWN_AFFIX_NAMES.includes(name)) return 1;
  if (name === '缚潮') return diff >= 2 ? 1 : 0;
  if (name === '潮盾' || name === '噬潮') return diff >= 3 ? 1.4 : 0;
  if (name === '凶潮' || name === '疾袭') return 1;
  if (name === '潮蚀') return diff >= 6 ? 2.5 : 0;
  if (name === '棘囊' || name === '护法' || name === '怒潮') return diff >= 3 ? (diff >= 6 ? 2 : 1.5) : 0;
  return 1;
}
function rollV5Affixes(e, diff) {
  const count = v5AffixCounts(diff, e.elite, e.isBoss);
  const pool = (e.isBoss ? V6_CROWN_AFFIX_NAMES : V5_AFFIX_NAMES).filter(a => v5AffixWeight(a, diff) > 0 && !(e.type === 'crab' && a === '潮蚀'));
  const picked = [];
  while (picked.length < count && pool.length) {
    // 回复/护盾类三选一：同一只普通/精锐最多带其中一条，避免叠成打不动的铁王八。
    const blocks = ['再生','潮盾','噬潮'];
    const blocked = picked.find(a => blocks.includes(a));
    const available = pool.filter(a => !(blocked && blocks.includes(a)));
    if (!available.length) break;
    const total = available.reduce((sum, a) => sum + v5AffixWeight(a, diff), 0);
    let r = Math.random() * total, i = 0;
    while (i < available.length - 1 && r >= v5AffixWeight(available[i], diff)) { r -= v5AffixWeight(available[i], diff); i++; }
    const chosen = available[i];
    picked.push(chosen);
    pool.splice(pool.indexOf(chosen), 1);
  }
  return picked;
}
const V5_ROLE_NAMES = {oyster:'重甲前卫',shrimp:'疾掠游击',jelly:'控制施法',angler:'猎手精锐',crab:'渊底巨螯',horner:'潮号手',vice:'暗潮旗手'};
function v5Difficulty(){ return V5_DIFFICULTY[clamp(Math.round(state.tideDifficulty||1),1,10)]; }
const V5_ROUTES = {
  calm:   {name:'静潮支路', glyph:'静', color:'#8de8e2', desc:'珊瑚泉更多，沉船秘藏较少——稳稳补足状态再前进。'},
  wreck:  {name:'沉船支路', glyph:'舟', color:'#ffd88f', desc:'多一处悬赏精锐与沉船秘藏，风险更高，金印机会更多。'},
  surge:  {name:'逆潮支路', glyph:'逆', color:'#ffad91', desc:'守卫与观潮碑更多；敌群更密，但能更快看清整片潮路。'},
};
const GUNNER_SUIT_LABEL = ['白印 · 基础','蓝印 · 进阶','金印 · 大潮'];
let gunnerMode = false;
let rewardContext = null;
let v6Hazards = [];
function updateV6Hazards(dt) {
  if (!gunnerMode) { if (v6Hazards.length) v6Hazards = []; return; }
  for (const h of v6Hazards) {
    h.life -= dt; h.tick -= dt;
    if (h.life > 0 && h.tick <= 0 && player.hp > 0 && Math.hypot(player.x - h.x, player.y - h.y) <= h.r) {
      h.tick = .5; hurtPlayer(h.dps * .5, h.x, h.y, { tick: false, fire: true, source: 'crack', knock: 0 });
    }
  }
  v6Hazards = v6Hazards.filter(h => h.life > 0);
}
function drawV6Hazards(t) {
  if (!v6Hazards.length) return;
  ctx.save();
  for (const h of v6Hazards) {
    const a = clamp(h.life / 1.0, 0, 1), pulse = .5 + .5 * Math.sin(t * 6 + h.x);
    const g = ctx.createRadialGradient(h.x, h.y, h.r * .15, h.x, h.y, h.r);
    g.addColorStop(0, `rgba(255,164,92,${.16 * a})`); g.addColorStop(.72, `rgba(255,116,76,${(.24 + .08 * pulse) * a})`); g.addColorStop(1, 'rgba(255,88,60,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(h.x, h.y, h.r, h.r * .72, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = `rgba(255,190,120,${.6 * a})`; ctx.lineWidth = 2; ctx.setLineDash([9, 8]);
    ctx.beginPath(); ctx.ellipse(h.x, h.y, h.r, h.r * .72, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.restore();
}

function recomputeStats() {
  if (gunnerMode) { recomputeGunner(); return; }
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
  player.baseSpeed = 295;
  if (gunnerMode) { player.v5 = {}; recomputeGunner(); player.hp = player.maxHp; recomputeGunner(); }
  else { player.maxHp = 100; player.hp = 100; player.speed = 295; }
  player.facing = 0; player.weapon = 0; player.attackCd = 0; player.fireCd = 0;
  player.dashCd = 0; player.dashMax = 1.05; player.dashTime = 0; player.invuln = 0;
  player.hurtFlash = 0; player.hitFlash = 0; player.trail = []; player.dashHit.clear();
  player.confusionT = 0; player.bleedT = 0; player.bleedTick = 0; player.bleedRaw = 0; player.bleedSourceId = null;
  player.biteT = 0; player.biteMax = ANGLER_KIT.biteHold; player.biteMash = 0; player.biteNeed = ANGLER_KIT.strugglePresses;
  player.biteTick = 0; player.biteRaw = 0; player.biteSourceId = null;
  player.grabT = 0; player.grabMax = CRAB_KIT.grip.hold; player.grabMash = 0; player.grabNeed = CRAB_KIT.grip.mash;
  player.grabSourceId = null; player.grabElapsed = 0; player.grabRaw = 0; player.grabPath = null;
  player.stunT = 0; player.crabMarks = {};
}

function gunN(id) { return player.upgrades[id] || 0; }
function v5Enemy(e) {
  if (!e.v5) e.v5 = { daze:0, dazeMax:Math.max(24, Math.round(e.maxHp * (e.isBoss ? .17 : .36) * (e.v6DazeMul || 1))), broken:0, slowUntil:0, slowPct:0, weakAngle:Math.random()*TAU };
  return e.v5;
}
/** 逐潮铳士的基础倍率；局外只有难度与路线选择，没有隐藏的永久成长。 */
const GUNNER_RANK_BASE = Object.freeze({ hp: 1, damage: 1, speed: 1, armor: 0 });
function recomputeGunner() {
  const n = gunN, rb = GUNNER_RANK_BASE;
  const oldMax = player.maxHp || 0, oldHp = player.hp || 0;
  player.maxHp = Math.round((100 + 20*n('heart') + 30*n('crown') + 4 * metaLevel('s_hp')) * rb.hp);
  player.speed = 295 * rb.speed * (1 + .06*n('fin') + .12*n('whirl') + .015 * metaLevel('a_speed'));
  const dashRecovery = 1 + .012 * metaLevel('a_dash') + (player.hp > 0 && player.hp / Math.max(1, player.maxHp) < .4 ? .20 * n('frenzy') : 0);
  player.dashMax = 1.05 * Math.pow(.88, n('retide')) * Math.pow(.70, n('whirl')) / dashRecovery;
  player.stats = {
    damage: rb.damage, fireRate: 1,
    armor: Math.min(.8, rb.armor + .08*n('pearl') + .08*n('crown') + .01 * metaLevel('s_armor')),
    killHeal: 0, dashDamage: 0, multishot: 0, pierce: 0,
    crit: .05 + .08*n('eye') + .15*n('lantern') + .006 * metaLevel('g_crit'),
    critMult: 1.7 + .08*n('keen') + .20*n('lantern') + .20*n('abyss'),
    lanterns: n('lantern'), regen: 0,
  };
  if (!player.v5) player.v5 = {};
  player.v5.gun = player.v5.gun || { shots:0, sentinelT:0, rewindCd:0, healShots:{} };
  player.v5.gun.sentinelT = Math.min(player.v5.gun.sentinelT || 0, 2.5);
  if (oldMax && oldHp) player.hp = Math.min(player.maxHp, oldHp + Math.max(0, player.maxHp - oldMax));
}
function gunIsLow() { return player.hp / Math.max(1, player.maxHp) < .4; }
function gunDamageMul() {
  const n = gunN, v = player.v5 || {};
  let mul = GUNNER_RANK_BASE.damage * (1 + .15*n('angler')) * (1 + .30*n('mirror'));
  mul *= 1 + .02 * metaLevel('g_dmg');
  if (gunIsLow()) mul *= 1 + .20 * n('frenzy');
  if ((v.watchUntil || 0) > state.runTime) mul *= 1 + .06 * n('watchtide');
  const shells = Math.floor((state.runBeans || 0) / 100);
  if (n('shellsong') && shells > 0) mul *= 1 + .04 * n('shellsong') * shells;
  return mul;
}
function gunCritChance(e, opts = {}) {
  const n = gunN, v = player.v5 || {}, low = player.hp / Math.max(1, player.maxHp) < .5;
  let c = .05 + .08*n('eye') + .15*n('lantern') + .006 * metaLevel('g_crit') + (low ? .12*n('risk') : 0);
  if (gunIsLow()) c += .08 * n('frenzy');
  if (e && (e.elite || e.isBoss)) c += .08*n('hunt');
  const lost = 1 - player.hp / Math.max(1, player.maxHp);
  c += Math.floor(Math.max(0, lost) * 10) * .02 * n('bloodheart');
  if (e) { const ev = v5Enemy(e); if ((ev.burnUntil || 0) > state.runTime || (ev.slowUntil || 0) > state.runTime) c += .05 * n('lightcrit'); }
  if (opts.forcedCrit) c = 1;
  return Math.max(0, Math.min(1, c));
}
function gunCritMultiplier() { return 1.7 + .08*gunN('keen') + .20*gunN('lantern') + .20*gunN('abyss'); }
function gunFireInterval() {
  const n = gunN, v = player.v5 || {};
  let t = .19;
  t *= Math.pow(.88, n('rapid'));
  if (n('win') && (v.winUntil || 0) > state.runTime) t *= Math.max(.35, 1 - .08*n('win'));
  if (player.moving) t *= Math.max(.35, 1 - .05*n('runshot'));
  if (n('still') && !player.moving && (v.stillSince || 0) > 0 && state.runTime - v.stillSince >= .45) t *= Math.max(.5, 1 - .05*n('still'));
  const beats = (v.gun && v.gun.beats) || 0;
  if (n('rhythm') && beats > 0) t *= Math.pow(.975, Math.min(12, beats));
  if (n('whale')) t *= Math.pow(.9, n('whale'));
  if (n('thunder')) t *= 1.2;
  return Math.max(.055, t);
}
function gunDashCooldownMax() {
  const n = gunN; const recovery = 1 + .012 * metaLevel('a_dash') + (gunIsLow() ? .20 * n('frenzy') : 0);
  return 1.05 * Math.pow(.88, n('retide')) * Math.pow(.70, n('whirl')) / recovery;
}
function clearPlayerDebuffs() {
  player.confusionT = 0; player.bleedT = 0; player.bleedTick = 0; player.bleedRaw = 0; player.bleedSourceId = null;
  player.biteT = 0; player.biteMash = 0; player.biteTick = 0; player.biteRaw = 0; player.biteSourceId = null;
  player.grabT = 0; player.grabMash = 0; player.grabElapsed = 0; player.grabPath = null; player.grabSourceId = null;
  player.stunT = 0; player.crabMarks = {};
}
function addPlayerBleed(raw, sourceId) {
  if (state.mode !== 'dive' || state.scene !== 'dive' || player.hp <= 0) return;
  player.bleedRaw = Math.max(raw, player.bleedRaw || 0);
  player.bleedT = Math.max(player.bleedT || 0, ANGLER_KIT.bleedDuration);
  if (!player.bleedSourceId) player.bleedSourceId = sourceId || null;
  if (player.bleedTick <= 0) player.bleedTick = 0.08;
}

/* ───────────────────────────── 渊底巨螯：古纹反震、深海压力、岩刺、擒拖、岩盾重力场 ───────────────────────────── */
function crabActive(e) {
  if (!e || e.dead || e.type !== 'crab' || e.spawnT > 0) return false;
  return state.mode !== 'dive' || e.aggro === true;
}
function crabFieldAt(x, y) {
  const K = CRAB_KIT;
  const field = { pressure: false, gravity: false, source: null, skill: 1, move: 1 };
  if (state.scene !== 'playing' && state.scene !== 'dive') return field;
  for (const e of enemies) {
    if (!crabActive(e)) continue;
    const d = Math.hypot(x - e.x, y - e.y);
    // 深海压力常驻；护盾期才在压力之上追加重力场与偏弹。
    if (d <= K.pressure.radius) { field.pressure = true; field.source = e; }
    if (e.shieldT > 0 && d <= K.shield.radius) {
      field.gravity = true; field.source = e; field.move *= K.shield.slow;
    }
  }
  field.skill = field.pressure ? K.pressure.skillSlow : 1;
  return field;
}
function crabFx(kind, x, y, props = {}) {
  const f = { kind, x, y, age: 0, life: props.life || .8, ...props };
  bossFx.push(f);
  if (bossFx.length > 90) bossFx.shift();
  return f;
}
function updateBossFx(dt) {
  for (const f of bossFx) {
    f.age += dt;
    if (f.kind === 'crabRock') { f.x += (f.vx || 0) * dt; f.y += (f.vy || 0) * dt; f.vy = (f.vy || 0) + 360 * dt; f.vx *= Math.exp(-1.8 * dt); f.rot = (f.rot || 0) + (f.spin || 0) * dt; }
    if (f.kind === 'crabBolt') { f.x += (f.vx || 0) * dt; f.y += (f.vy || 0) * dt; }
  }
  bossFx = bossFx.filter(f => f.age < f.life);
}

/** 苏醒：先张钳、昂身怒吼，再进入正常出招；经典关与活海床的苏醒都走这一处。 */
function beginCrabRoar(e) {
  const K = CRAB_KIT.roar;
  e.introDone = true; e.mode = 'roar'; e.stateT = K.duration; e.roarT = K.duration; e.roarMax = K.duration;
  e.roarMouth = 0; e.contactCd = Math.max(e.contactCd || 0, .4);
  crabFx('crabRoar', e.x, e.y, { life: K.duration, radius: 300, sourceId: e.id });
  ripple(e.x, e.y, '#f5cb8b', e.r * .8, 520, .92, 4);
  state.shake = Math.max(state.shake, 10); state.flash = Math.max(state.flash || 0, .12);
  Sound.bossRoar();
  addText(e.x, e.y - e.r - 68, '苏醒怒吼 · 巨钳张开', '#ffe3ae', 21);
}
/** 缓存的古纹能量达到阈值后放一次反震，并锁住下一次的蓄能；不丢伤害。 */
function crabWardRelease(e) {
  const K = CRAB_KIT.ward;
  if (!crabActive(e) || e.ward < K.store || (e.wardLockT || 0) > 0) return false;
  const stored = Math.min(e.ward, K.store); e.ward = Math.max(0, e.ward - K.store);
  e.wardLockT = K.lock; e.wardPulseT = K.duration;
  const raw = stored * K.ratio;
  const dx = player.x - e.x, dy = player.y - e.y, d = Math.hypot(dx, dy) || 1;
  crabFx('crabWard', e.x, e.y, { life: K.duration, radius: K.radius, raw });
  ripple(e.x, e.y, '#ffd27e', e.r * .72, K.radius * 2.6, .62, 3.4);
  // 一次爆散成簇而非每个命中都造粒子：收束到14枚晶屑，避免高频重叠时卡顿。
  for (let i = 0; i < 14; i++) {
    const a = i / 14 * TAU + rand(-.15, .15), rr = e.r * rand(.72, 1.08);
    burst(e.x + Math.cos(a) * rr, e.y + Math.sin(a) * rr, i % 3 ? '#ffd37e' : '#fff2c4', 1, rand(150, 280), rand(.32, .52), rand(2, 3.4), 'spark');
  }
  state.shake = Math.max(state.shake, 8); Sound.wardPulse();
  addText(e.x, e.y - e.r - 42, '古纹反震', '#ffdd91', 18);
  if (d <= K.radius && player.hp > 0) hurtPlayer(raw, e.x, e.y, { ward: true, source: 'crab-ward:' + e.id, knock: 0, attacker: e });
  return true;
}
/** 古纹只把每枚命中的一部分伤害反震回来；反震不再次触发古纹。 */
function crabWard(e, dmg, opts) {
  const K = CRAB_KIT.ward;
  if (!crabActive(e) || opts.ward || opts.noWard) return;
  e.ward = Math.min(K.cap, (e.ward || 0) + (opts.wardStore === undefined ? dmg * K.ratio : opts.wardStore));
  e.wardFlash = .2;
  // 反震后的 1.08 秒只蓄不放；快照仍留在 ward 里，静默期结束自动放下一发。
  if (e.ward >= K.store && (e.wardLockT || 0) <= 0) crabWardRelease(e);
}
function crabStartSlam(e) {
  const K = CRAB_KIT.slam;
  e.mode = 'slamWarn'; e.stateT = K.warn; e.slamResolved = false;
  e.slamCd = K.cooldown * (e.phaseTwo ? .76 : 1);
  e.slamDirX = Math.cos(e.facing); e.slamDirY = Math.sin(e.facing);
  Sound.bash(); ripple(e.x, e.y, '#ffbf86', e.r * .9, 190, .5, 2.6);
}
function crabSlamImpact(e) {
  const K = CRAB_KIT.slam;
  const dx = e.x + e.slamDirX * e.r * .55, dy = e.y + e.slamDirY * e.r * .55;
  e.mode = 'slamHit'; e.stateT = .52; e.slamResolved = true;
  state.shake = Math.max(state.shake, 23); state.flash = Math.max(state.flash, .2); Sound.bossRoar();
  crabFx('crabSlam', e.x, e.y, { life: 1.22, dx: e.slamDirX, dy: e.slamDirY, range: K.range + e.r * .55, half: K.half });
  if (gunnerMode && hasAffix(e,'王冠·裂地')) {
    v6Hazards.push({ x: dx, y: dy, r: 205, life: 4, tick: .18, dps: Math.max(5, Math.round(e.damage * .32)), sourceId: e.id });
    addText(dx, dy - 28, '王冠·裂地 · 灼烧区', '#ffb083', 16);
  }
  ripple(dx, dy, '#e7aa72', 22, 460, .62, 3.2);
  ripple(dx, dy, '#fff1c0', 12, 260, .46, 2);
  burst(dx, dy, '#d49c6a', 24, 370, .85, 4.6, 'spark');
  burst(dx, dy, '#a9cbe0', 15, 270, .8, 5.2, 'bubble');
  for (let i = 0; i < 16; i++) {
    const a = Math.atan2(e.slamDirY, e.slamDirX) + rand(-K.half, K.half), sp = rand(120, 410), dist = rand(35, K.range);
    crabFx('crabRock', dx + Math.cos(a) * dist, dy + Math.sin(a) * dist, {
      life: rand(.55, .95), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - rand(50, 150), size: rand(4, 10), rot: rand(TAU), spin: rand(-9, 9), hot: i % 4 === 0,
    });
  }
  if (!crabActive(e) && state.mode === 'dive') return;
  const rx = player.x - e.x, ry = player.y - e.y;
  const fwd = rx * e.slamDirX + ry * e.slamDirY, lat = Math.abs(rx * (-e.slamDirY) + ry * e.slamDirX);
  const reach = K.range + e.r * .55;
  const halfWidth = e.r * .55 + Math.max(0, fwd) * Math.tan(K.half);
  if (fwd >= -e.r * .25 && fwd <= reach + player.r && lat <= halfWidth + player.r) {
    const hit = hurtPlayer(e.damage * K.damageRatio, e.x, e.y, { source: 'crab-slam:' + e.id, knock: 0, attacker: e });
    if (hit && player.hp > 0) {
      player.stunT = Math.max(player.stunT, K.stun); player.dashTime = 0;
      addText(player.x, player.y - 48, `眩晕 ${K.stun.toFixed(1)}s`, '#ffe09a', 14);
    }
  }
}
function crabGrabPath(e) {
  const F = state.mode === 'dive' ? DIVE_WORLD : WORLD;
  const K = CRAB_KIT.grip;
  const fx = Math.cos(e.facing), fy = Math.sin(e.facing), rx = -fy, ry = fx;
  const mx = (F.w + F.pad) / 2 - e.x, my = (F.h + F.pad) / 2 - e.y;
  const side = (mx * rx + my * ry) >= 0 ? 1 : -1;
  const cm = v => clamp(v, F.pad + player.r, (state.mode === 'dive' ? F.w - F.pad - player.r : F.w - F.pad - 8));
  const pad = state.mode === 'dive' ? F.pad + player.r : F.pad + 8;
  const pt = (x, y) => ({ x: clamp(x, pad, F.w - pad), y: clamp(y, pad, F.h - pad) });
  const d0 = Math.hypot(player.x - e.x, player.y - e.y) || 1;
  return [
    pt(player.x, player.y),
    pt(e.x + fx * Math.max(d0 * .48, e.r + 58) + rx * side * 95, e.y + fy * Math.max(d0 * .48, e.r + 58) + ry * side * 95),
    pt(e.x - fx * (e.r * .4) + rx * side * 138, e.y - fy * (e.r * .4) + ry * side * 138),
    pt(e.x - fx * (K.throwDistance - e.r * .32) + rx * side * 18, e.y - fy * (K.throwDistance - e.r * .32) + ry * side * 18),
  ];
}
function crabBezier(path, u) {
  const v = 1 - u, a = v * v * v, b = 3 * v * v * u, c = 3 * v * u * u, d = u * u * u;
  return { x: a * path[0].x + b * path[1].x + c * path[2].x + d * path[3].x, y: a * path[0].y + b * path[1].y + c * path[2].y + d * path[3].y };
}
function startCrabGrip(e) {
  const K = CRAB_KIT.grip;
  const initial = hurtPlayer(e.damage * K.initialDamageRatio, e.x, e.y, { grab: true, source: 'crab-grip:' + e.id, attacker: e });
  if (!initial || player.hp <= 0) return false;
  player.dashTime = 0; player.invuln = 0; player.grabT = K.hold; player.grabMax = K.hold; player.grabElapsed = 0;
  player.grabMash = 0; player.grabNeed = K.mash; player.grabSourceId = e.id; player.grabRaw = e.damage;
  player.grabPath = crabGrabPath(e); player.grabHostile = e;
  e.mode = 'gripHold'; e.stateT = 0; e.grabResolved = true; e.contactCd = 999;
  input.mouseDown = false; input.keyAttack = false; input.touchAttack = false; input.keys.clear();
  state.shake = Math.max(state.shake, 13);
  ripple(e.x, e.y, '#ffd08d', 35, 280, .45, 3); Sound.bossRoar();
  addText(e.x, e.y - e.r - 36, '巨钳擒拿!', '#ffd48a', 18);
  return true;
}
function crabEndGrab(e, escaped) {
  player.grabT = 0; player.grabElapsed = 0; player.grabPath = null; player.grabMash = 0;
  if (e && !e.dead) {
    e.mode = 'rest'; e.stateT = .7; e.gripCd = (escaped ? K_CRAB_GRIP_CD() : K_CRAB_GRIP_CD()) * (escaped ? .62 : 1); e.contactCd = .45;
  }
  state.shake = Math.max(state.shake, 4.5);
}
function K_CRAB_GRIP_CD() { return CRAB_KIT.grip.cooldown; }
function attemptCrabStruggle() {
  if (player.grabT <= 0) return;
  player.grabMash = Math.min(player.grabNeed, (player.grabMash || 0) + 1);
  Sound.tone(420 + player.grabMash * 34, .05, 'triangle', .028, 90);
  if (player.grabMash < player.grabNeed) return;
  const e = enemies.find(x => !x.dead && x.id === player.grabSourceId);
  player.invuln = Math.max(player.invuln, .62);
  ripple(player.x, player.y, '#ffe6a0', 24, 230, .42, 2.2);
  burst(player.x, player.y, '#ffd69a', 12, 180, .45, 3, 'spark');
  addText(player.x, player.y - 44, '挣脱!', '#ffe7a6', 19);
  showToast('从巨钳里挣脱了！趁它回力，快游开');
  crabEndGrab(e, true);
}
function updateCrabGrabMotion(dt) {
  const K = CRAB_KIT.grip;
  const e = enemies.find(x => !x.dead && x.id === player.grabSourceId);
  if (!e || player.hp <= 0) { player.grabT = 0; player.grabPath = null; return; }
  player.grabElapsed += dt;
  const u = clamp(player.grabElapsed / player.grabMax, 0, 1);
  const path = player.grabPath || (player.grabPath = crabGrabPath(e));
  const p = crabBezier(path, u);
  const nx = crabBezier(path, Math.min(1, u + .012));
  player.x = p.x; player.y = p.y;
  if (Math.hypot(nx.x - p.x, nx.y - p.y) > .02) player.facing = Math.atan2(nx.y - p.y, nx.x - p.x);
  player.dashTime = 0; player.moving = true;
  // 巨螯拖着战利品转身：不是瞬移朝向，而是沉重地逐帧拧过身来。
  const turnGoal = Math.atan2(path[3].y - e.y, path[3].x - e.x);
  e.facing += angleDiff(turnGoal, e.facing) * clamp(dt * 5.4, 0, 1);
  state.shake = Math.max(state.shake, 2.4 + 4 * Math.sin(u * Math.PI));
  if (Math.random() < dt * 64) {
    emitTrail(player.x + rand(-10, 10), player.y + rand(-10, 10), rand(-40, 40) - (nx.x - p.x) * 190, rand(-40, 40) - (nx.y - p.y) * 190);
  }
  if (Math.random() < dt * 28) burst(player.x, player.y, '#ffe4b3', 1, 120, .38, 2.5, 'spark');
  player.grabT = Math.max(0, player.grabMax - player.grabElapsed);
  if (player.grabElapsed + dt >= player.grabMax) {
    player.x = path[3].x; player.y = path[3].y;
    const raw = player.grabRaw || e.damage;
    player.grabT = 0; player.grabElapsed = 0; player.grabPath = null; player.grabMash = 0;
    // 砸向远处：重击可以越过擒拿起始伤害留下的受击无敌，命中后给短暂起身保护。
    player.invuln = 0;
    const hit = hurtPlayer(raw * K.throwDamageRatio, e.x, e.y, { grab: true, source: 'crab-throw:' + e.id, knock: 0, attacker: e });
    if (hit && player.hp > 0) {
      player.invuln = Math.max(player.invuln, .58);
      state.shake = Math.max(state.shake, 25); state.flash = Math.max(state.flash, .3);
      ripple(player.x, player.y, '#ffd191', 34, 480, .68, 4.2);
      ripple(player.x, player.y, '#eef9ff', 18, 260, .5, 2.6);
      burst(player.x, player.y, '#ffbb85', 24, 350, .75, 4.2, 'spark');
      burst(player.x, player.y, '#c4e8ff', 12, 230, .8, 4, 'bubble');
      addText(player.x, player.y - 50, '重摔', '#ffbb86', 21);
      Sound.bossRoar();
    }
    crabEndGrab(e, false);
  }
}
function updateCrabAI(e, dt, dx, dy, d, toP) {
  const K = CRAB_KIT, ratio = e.hp / e.maxHp;
  if (!e.introDone) beginCrabRoar(e);
  if (e.mode === 'roar' || (e.roarT || 0) > 0) {
    const was = e.roarT || 0, total = e.roarMax || K.roar.duration;
    e.roarT = Math.max(0, was - dt); e.stateT = e.roarT; e.mode = 'roar'; e.facing = toP; e.contactCd = Math.max(e.contactCd || 0, .18);
    // 第一声闷吼掀起外圈，随后的裂音再推一层水压；不逐帧刷粒子。
    if (was > total * .62 && e.roarT <= total * .62) {
      ripple(e.x, e.y, '#ffd798', e.r, 640, .78, 5); state.shake = Math.max(state.shake, 14);
      Sound.bossRoar(); burst(e.x + Math.cos(e.facing) * e.r * .8, e.y + Math.sin(e.facing) * e.r * .8, '#e7d4b2', 12, 240, .58, 3.6, 'bubble');
    }
    if (was > total * .34 && e.roarT <= total * .34) { ripple(e.x, e.y, '#ffbc91', e.r * 1.15, 760, .6, 3.2); state.shake = Math.max(state.shake, 8); }
    if (e.roarT <= 0) {
      e.mode = 'rest'; e.stateT = .38; e.roarMouth = 0; state.shake = Math.max(state.shake, 5);
      showToast('怒吼毕，渊底巨螯张开双钳迎了上来');
    }
    return;
  }
  if (!e.phaseTwo && ratio < .48) {
    e.phaseTwo = true; state.shake = 20; Sound.bossRoar(); state.flash = .25;
    ripple(e.x, e.y, '#ffb18f', e.r, 560, .86, 4.5);
    burst(e.x, e.y, '#ffb68a', 32, 380, .86, 4.5, 'bubble');
    crabFx('crabPhase', e.x, e.y, { life: 1.1, radius: e.r });
    showToast('渊底巨螯 · 潮压失控，古纹和重击都更急了');
  }
  const speedUp = e.phaseTwo ? 1.24 : 1;
  // ward 是已经蓄下的反震能量，不随时间流失；只有真正释放或跨房间才清零。
  e.wardFlash = Math.max(0, (e.wardFlash || 0) - dt);
  e.wardPulseT = Math.max(0, (e.wardPulseT || 0) - dt);
  e.wardLockT = Math.max(0, (e.wardLockT || 0) - dt);
  if (e.wardLockT <= 0 && e.ward >= K.ward.store) crabWardRelease(e);
  e.shieldCd = Math.max(0, (e.shieldCd ?? K.shield.first) - dt);
  e.slamCd = Math.max(0, (e.slamCd ?? K.slam.first) - dt);
  e.gripCd = Math.max(0, (e.gripCd ?? K.grip.first) - dt);
  e.shootCd -= dt; e.summonCd -= dt;
  if (e.shieldT > 0) {
    e.shieldT = Math.max(0, e.shieldT - dt);
    if (Math.random() < dt * 16) {
      const a = rand(TAU), rr = rand(e.r * .5, K.shield.radius);
      emitTrail(e.x + Math.cos(a) * rr, e.y + Math.sin(a) * rr, -Math.cos(a) * 24, rand(30, 80));
    }
    if (e.shieldT === 0) {
      ripple(e.x, e.y, '#ffd391', e.r * 1.5, 420, .6, 3);
      burst(e.x, e.y, '#b0bfd6', 20, 260, .75, 4, 'spark');
      addText(e.x, e.y - e.r - 38, '岩盾崩解', '#ffe1ad', 17);
      state.shake = Math.max(state.shake, 8);
    }
  }
  if (e.mode === 'gripHold') {
    e.contactCd = 999;
    // 玩家若是被别的首领效果打断，不要再悬空锁着动作。
    if (player.grabT <= 0) { e.mode = 'rest'; e.stateT = .7; }
    return;
  }
  if (e.mode === 'slamWarn') {
    e.stateT -= dt;
    if (e.stateT <= 0) { crabSlamImpact(e); return; }
  } else if (e.mode === 'slamHit') {
    e.stateT -= dt;
    if (e.stateT <= 0) { e.mode = 'rest'; e.stateT = .46; }
    return;
  } else if (e.mode === 'gripWarn') {
    e.stateT -= dt;
    if (Math.random() < dt * 16) emitTrail(e.x + Math.cos(e.facing) * e.r, e.y + Math.sin(e.facing) * e.r, rand(-24, 24), rand(-34, 34));
    if (e.stateT <= 0) {
      const hitDist = d <= K.grip.range + player.r + e.r * .2;
      const hitCone = Math.abs(angleDiff(e.facing, toP)) <= K.grip.cone;
      if (hitDist && hitCone && player.dashTime <= 0 && player.invuln <= 0 && player.hp > 0) {
        startCrabGrip(e);
      } else {
        e.mode = 'rest'; e.stateT = .48; e.gripCd = Math.min(e.gripCd, 4.8 * (e.phaseTwo ? .78 : 1));
        if (hitDist && !hitCone) addText(e.x + Math.cos(e.facing) * 170, e.y + Math.sin(e.facing) * 170 - 48, '侧闪！', '#c5f5ff', 16);
      }
    }
    return;
  } else if (e.mode === 'shieldUp') {
    e.stateT -= dt;
    if (e.stateT <= 0) { e.mode = 'idle'; e.stateT = 0; }
  } else if (e.mode === 'rest') {
    e.stateT -= dt;
    if (e.stateT <= 0) { e.mode = 'idle'; e.stateT = 0; }
  } else if (e.mode !== 'idle') {
    // 旧档/旧状态兼容：任何不再认识的姿态都先回到可读的站立。
    e.mode = 'idle'; e.stateT = 0;
  }
  if (e.mode === 'idle') {
    e.facing = toP;
    // 岩盾：先让背甲纹路在约一秒里铺开；盾亮起时减伤和重力场就已经生效。
    if (e.shieldCd <= 0 && e.shieldT <= 0) {
      e.mode = 'shieldUp'; e.stateT = 1.05; e.shieldT = K.shield.duration / speedUp; e.shieldCd = K.shield.cooldown;
      state.shake = Math.max(state.shake, 7); Sound.bossRoar();
      addText(e.x, e.y - e.r - 44, '岩纹护盾 · 重力下压', '#ffe4a8', 18);
      ripple(e.x, e.y, '#ffd28a', e.r, K.shield.radius * 1.7, .78, 3.4);
      return;
    }
    if (e.gripCd <= 0 && d <= K.grip.range && d > 45) {
      e.mode = 'gripWarn'; e.stateT = K.grip.warn; e.facing = toP; e.grabResolved = false;
      Sound.bossRoar(); ripple(e.x, e.y, '#ffbf83', e.r, 230, .46, 2.5);
      addText(e.x, e.y - e.r - 42, '巨钳探出', '#ffdca7', 16);
      return;
    }
    if (e.slamCd <= 0 && d <= K.slam.range + e.r) { crabStartSlam(e); return; }
    if (d > 168) moveEnemy(e, toP, e.speed * speedUp * (e.shieldT > 0 ? .62 : 1), dt);
    else if (d < 112) moveEnemy(e, toP + Math.PI, e.speed * .42, dt);
    // 保留巨螯的潮泡/金珠远攻作为压力场里的持续威胁；所有弹丸都会在压力范围内偏转。
    if (e.shootCd <= 0) {
      e.pattern = (e.pattern + 1) % 2;
      if (e.pattern === 0) {
        const n = ratio < .48 ? 12 : 9, start = rand(TAU);
        for (let i = 0; i < n; i++) spawnEnemyBullet(e.x, e.y, start + i / n * TAU, 196, e.damage * .38, 'bubble', 8.5, '#ffad94', 'big', e.id);
        ripple(e.x, e.y, '#ffc2a3', e.r, 250, .4, 2);
      } else {
        const offs = ratio < .48 ? [-.36, -.24, -.12, 0, .12, .24, .36] : [-.24, -.12, 0, .12, .24];
        for (const o of offs) spawnEnemyBullet(e.x + Math.cos(toP) * e.r * .7, e.y + Math.sin(toP) * e.r * .7, toP + o, 230, e.damage * .42, 'orb', 8, '#ffd58f', 'big', e.id);
      }
      e.shootCd = (ratio < .48 ? 1.82 : 2.42) * speedUp;
      Sound.enemyShoot(); state.shake = Math.max(state.shake, 3);
    }
    if (e.summonCd <= 0) {
      const aliveMinions = enemies.filter(en => !en.dead && !en.isBoss).length;
      if (aliveMinions < 4) {
        for (let i = 0; i < 2; i++) {
          const a = rand(TAU), dist = e.r + 72;
          const m = makeEnemy('shrimp', e.x + Math.cos(a) * dist, e.y + Math.sin(a) * dist, false);
          m.spawnT = .62; enemies.push(m);
          m.diveSiteId = e.diveSiteId; m.diveRole = 'minion'; m.aggro = true;
          ripple(m.x, m.y, '#ffb08b', 10, 150, .45, 2);
        }
        Sound.enemyShoot();
      }
      e.summonCd = ratio < .48 ? 10.2 : 13.4;
    }
  }
}
function updatePlayerStatus(dt) {
  const inDive = state.mode === 'dive' && state.scene === 'dive';
  if ((!inDive && state.scene !== 'playing') || player.hp <= 0) return;
  const K = ANGLER_KIT;
  if (inDive) {
    if (player.confusionT > 0) player.confusionT = Math.max(0, player.confusionT - dt);
    if (player.biteT > 0) {
      player.biteT = Math.max(0, player.biteT - dt);
      player.biteTick -= dt;
      if (player.biteTick <= 0 && player.biteT > 0) {
        player.biteTick += K.biteTick;
        const atk = enemies.find(e => !e.dead && e.id === player.biteSourceId);
        hurtPlayer(Math.max(1, player.biteRaw) * K.biteTickRatio, atk ? atk.x : player.x + 10, atk ? atk.y : player.y, { tick: true, attacker: atk || null });
      }
      if (player.biteT <= 0) {
        const atk = enemies.find(e => !e.dead && e.id === player.biteSourceId);
        if (atk) { atk.biteCd = Math.max(atk.biteCd || 0, K.biteRest); atk.stateT = 0; }
        player.biteMash = 0; player.invuln = Math.max(player.invuln, 0.38);
        if (player.hp > 0) showToast('挣脱了！快离开它的灯饵与嘴下');
      }
    } else if (player.bleedT > 0) {
      player.bleedT = Math.max(0, player.bleedT - dt);
      player.bleedTick -= dt;
      if (player.bleedTick <= 0 && player.bleedT > 0) {
        player.bleedTick += K.bleedTick;
        const raw = Math.max(1, player.bleedRaw);
        const src = enemies.find(e => !e.dead && e.id === player.bleedSourceId);
        hurtPlayer(raw * K.bleedRatio, src ? src.x : player.x - 8, src ? src.y : player.y, { tick: true, attacker: src || null });
      }
      if (player.bleedT <= 0) { player.bleedRaw = 0; player.bleedSourceId = null; player.bleedTick = 0; }
    }
  }
  if (player.stunT > 0) player.stunT = Math.max(0, player.stunT - dt);
  if (player.grabT > 0) updateCrabGrabMotion(dt);
}

/* ───────────────────────────── 本机自动存档 ───────────────────────────── */
function clearSavedRun() {
  try { localStorage.removeItem(state.mode === 'dive' ? DIVE_KEY : SAVE_KEY); } catch (_) {}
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
  if (state.mode === 'dive') return saveDiveRun(scene);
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
  state.mode = 'chart'; state.dive = null; state.divePaused = false; hideDiveUi();
  state.confirmNew = false;
  enemies.length = 0; pBullets.length = 0; eBullets.length = 0; particles.length = 0; floatTexts.length = 0; slashes.length = 0; pickups.length = 0; boss = null;
  gunnerMode = false; resetPlayer();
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
  input.mouseDown = false; input.keyAttack = false; input.touchAttack = false; input.keys.clear(); resetJoy();
  pauseBtn.textContent = 'Ⅱ'; hurtEl.style.opacity = '0';
  if (save.scene === 'combat') {
    startRoom(save.depth, save.battleKind);
    showToast(`已读取存档 · 从第${CN_NUM[save.depth]}层本场作战的开端继续`);
    return true;
  }
  if (save.scene === 'reward') {
    state.scene = 'reward';
    state.rewardChoices = save.rewardChoices.map(id => GUNNER_BY_ID[id] || BOON_BY_ID[id]).filter(Boolean);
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
  if (particles.length > 680) particles.splice(0, particles.length - 680);
  for (let i = 0; i < count; i++) {
    const a = rand(TAU), s = rand(0.25, 1) * speed;
    particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.55, 1) * life, maxLife: life, size: rand(0.55, 1.3) * size, color, kind, drag: kind === 'bubble' ? 1.8 : 3.1, rise: kind === 'bubble' ? rand(30, 78) : 0 });
  }
}
function ripple(x, y, color, r0 = 14, grow = 220, life = 0.36, width = 2) {
  if (particles.length > 680) particles.splice(0, particles.length - 680);
  particles.push({ kind: 'ring', x, y, r: r0, grow, life, maxLife: life, color, width });
}
function addText(x, y, text, color = '#ffffff', size = 16) {
  floatTexts.push({ x: x + rand(-4, 4), y, text: String(text), color, size, life: 0.7, maxLife: 0.7, vy: -62 });
  if (floatTexts.length > 70) floatTexts.splice(0, floatTexts.length - 70);
}
function emitTrail(x, y, vx = 0, vy = 0) {
  particles.push({ kind: 'bubble', x: x + rand(-5, 5), y: y + rand(-5, 5), vx: vx * 0.1 + rand(-16, 16), vy: vy * 0.1 + rand(-18, 6), life: rand(.28, .55), maxLife: .55, size: rand(1.2, 3.6), color: '#9df6ff', drag: 1.8, rise: -24 });
}
function spawnPickup(x, y, value, kind = 'heal', meta = null) {
  pickups.push({ x, y, vx: kind === 'boon' ? 0 : rand(-85, 85), vy: kind === 'boon' ? 0 : rand(-85, 85), r: kind === 'boon' ? 13 : 10, value, kind, meta, age: 0, dead: false });
}
function healPlayer(amount, quiet = false) {
  if (amount <= 0) return;
  if (gunnerMode && enemies.some(e => !e.dead && e.aggro && hasAffix(e,'潮蚀') && Math.hypot(e.x-player.x,e.y-player.y) <= 180)) {
    amount *= .70;
    if (!quiet) addText(player.x, player.y - 48, '潮蚀 · 治疗 -30%', '#c5a6ff', 13);
  }
  if (gunnerMode) amount *= 1 + .03 * metaLevel('s_heal');
  const before = player.hp;
  player.hp = Math.min(player.maxHp, player.hp + amount);
  if (gunnerMode && state.runStats) state.runStats.healed = (state.runStats.healed || 0) + Math.max(0, player.hp - before);
  if (player.hp > before + 0.1 && !quiet) addText(player.x, player.y - 30, '+' + Math.round(player.hp - before), '#88ffd1', 16);
}

/* ───────────────────────────── 敌人定义 ───────────────────────────── */
const ENEMY_SPECS = {
  oyster: { name: '牡蛎卫兵', r: 31, hp: 46, speed: 94, damage: 11, color: '#ff9a82' },
  shrimp: { name: '棘尾虾', r: 20, hp: 27, speed: 174, damage: 8, color: '#ffac79' },
  jelly: { name: '潮盈水母', r: 20, hp: 34, speed: 82, damage: 9, color: '#93d9ff' },
  angler: { name: '灯鮟鱇', r: 25, hp: 64, speed: 86, damage: 15, color: '#ffd372' },
  crab: { name: '渊底巨螯', r: 68, hp: 880, speed: 76, damage: 20, color: '#ff7c78' },
  den: { name: '潮穴', r: 28, hp: 220, speed: 0, damage: 0, color: '#ffb26b' },
  horner: { name: '潮号手', r: 27, hp: 178, speed: 96, damage: 13, color: '#ffd27e' },
  vice: { name: '暗潮旗手', r: 30, hp: 215, speed: 102, damage: 15, color: '#8bdcff' },
};
/* 活海床的敌怪成长。浅层也比旧曲线更结实、更疼；每下一层，生命按 22%、伤害按 15% 复利增长。
   经典潮图仍用原来的线性成长，这里的常数只给潜游的 makeEnemy 使用。 */
const DIVE_COMBAT_TUNING = { hpBase: 1.10, hpGrowth: 1.22, dmgBase: 1.08, dmgGrowth: 1.15, eliteHp: 2.55, eliteDmg: 1.40 };
function diveEnemyScales(depth) {
  const steps = Math.max(0, depth - 1);
  return {
    hp: DIVE_COMBAT_TUNING.hpBase * Math.pow(DIVE_COMBAT_TUNING.hpGrowth, steps),
    dmg: DIVE_COMBAT_TUNING.dmgBase * Math.pow(DIVE_COMBAT_TUNING.dmgGrowth, steps),
  };
}
const DEPTH_META = [
  { name: '微光回廊', sub: '第一章 · 微光浅海 · 气泡珊瑚与轻暗流' },
  { name: '珊瑚井', sub: '第一章 · 微光浅海 · 潮声在井壁间回荡' },
  { name: '潮声墓道', sub: '第一章章末 · 微光浅海 · 章末守卫' },
  { name: '蓝洞沉阶', sub: '第二章 · 沉船暗流 · 水母与甲壳暗流' },
  { name: '遗失祭坛', sub: '第二章 · 沉船暗流 · 旧日的供奉者仍未安息' },
  { name: '无光珊瑚林', sub: '第二章章末 · 沉船暗流 · 章末守卫' },
  { name: '沸潮裂口', sub: '第三章 · 热泉裂谷 · 热泉喷口与灼烧地面' },
  { name: '无光热泉', sub: '第三章 · 热泉裂谷 · 只在生物光里辨路' },
  { name: '失灯火泉', sub: '第三章章末 · 热泉裂谷 · 章末守卫' },
  { name: '潮心长廊', sub: '第四章 · 潮心王座 · 复合词缀与潮群大军' },
  { name: '无光潮眼', sub: '第四章 · 潮心王座 · 所有潮声汇聚于此' },
  { name: '潮心王座', sub: '终章 · 潮心王座 · 渊底巨螯等候多时' },
];
// 经典潮图仍是原来的八层与旧层名；四章十二层的新名字只属于逐潮模式，不能串到经典航路里。
const CLASSIC_DEPTH_META = DEPTH_META.slice(0, 6).map((m, i) => ({ name: m.name, sub: `第${i + 1}层 · 潮雾深处` })).concat([
  { name: '深渊潮眼', sub: '第七层 · 潮眼凝视' },
  { name: '渊底王座', sub: '第八层 · 巨螯盘踞' },
]);
function depthMetaAt(depth) {
  const arr = gunnerMode ? DEPTH_META : CLASSIC_DEPTH_META;
  return arr[Math.max(1, Math.min(arr.length, depth | 0)) - 1] || arr[0];
}
function isBossDepth(depth) {
  return gunnerMode ? (depth | 0) % 3 === 0 : (depth | 0) === 8;
}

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
  const inDive = state.mode === 'dive' && !!state.dive;
  // 经典潮图沿用原来的线性成长；活海床的巡卫按更陡的复利变硬、变疼。
  const dive = diveEnemyScales(depth);
  const diveHpScale = dive.hp, diveDmgScale = dive.dmg;
  const hpScale = inDive ? diveHpScale : 1 + 0.155 * (depth - 1);
  const dmgScale = inDive ? diveDmgScale : 1 + 0.068 * (depth - 1);
  const heat = battleHeat(state.battles);
  const isBoss = type === 'crab';
  let hp = (isBoss ? 880 : spec.hp * hpScale) * heat.hpScale;
  let dmg = (isBoss ? 20 : spec.damage) * dmgScale * heat.damageScale;
  let r = spec.r, speed = spec.speed;
  // 灯鮟鱇在两种模式里都按精英生态计算：金环、较高的生命/伤害与精英掉落。
  const isElite = (elite || type === 'angler') && !isBoss;
  if (isElite) { const eliteHp = inDive ? DIVE_COMBAT_TUNING.eliteHp : 2.3, eliteDmg = inDive ? DIVE_COMBAT_TUNING.eliteDmg : 1.28; hp *= eliteHp; dmg *= eliteDmg; r *= 1.27; speed *= 0.92; }
  if (gunnerMode && inDive) {
    const roles = { oyster:{hp:1.6,dmg:.95,spd:.88,r:1.08}, shrimp:{hp:.85,dmg:.85,spd:1.18,r:1}, jelly:{hp:1.05,dmg:1,spd:1,r:.95}, angler:{hp:1.06,dmg:1.05,spd:1.05,r:1}, crab:{hp:1.18,dmg:1.05,spd:1.03,r:1} }[type];
    if (roles) { hp *= roles.hp; dmg *= roles.dmg; speed *= roles.spd; r *= roles.r; }
  }
  const e = {
    id: nextId++, type, x, y, r, hp: Math.round(hp), maxHp: Math.round(hp), speed, damage: dmg,
    elite: isElite, isBoss, isAnglerKit: type === 'angler', age: rand(0, 8), facing: rand(TAU), hitFlash: 0, dead: false,
    kx: 0, ky: 0, contactCd: rand(0.3, 0.9), shootCd: rand(0.9, 2.0), chargeCd: rand(1.1, 2.0),
    stateT: 0, mode: 'idle', dirX: 0, dirY: 0, chargeDirX: 0, chargeDirY: 0, pattern: 0,
    strafeDir: Math.random() < 0.5 ? -1 : 1, spawnT: 0.85 + rand(0, 0.35), summonCd: 5.2, phaseTwo: false,
    lashT: 0, lashCd: type === 'oyster' ? rand(0.55, 1.15) : 0, lashAim: 0, lashHit: false, lashWarned: false,
    lashSwingCued: false, lashInit: true, gaitPhase: rand(0, TAU), moveBlend: 0,
    lungeCd: type === 'shrimp' ? rand(0.65, 1.35) : 0, lungeDirX: 1, lungeDirY: 0,
    lungeOriginX: x, lungeOriginY: y, lungeEndX: x, lungeEndY: y, lungeHitOut: false, lungeHitBack: false,
    lampCd: type === 'angler' ? rand(ANGLER_KIT.lampFirstMin, ANGLER_KIT.lampFirstMax) : 0,
    lampWarnT: 0, lampFlashT: 0, lampX: x, lampY: y, lampWorldX: x, lampWorldY: y, chaosFired: false,
    biteCd: type === 'angler' ? rand(1.1, 1.8) : 0, biteWarnT: 0, biteConnected: false, artSnap: null,
    jellyCastT: 0,
    roarT: 0, roarMax: CRAB_KIT.roar.duration, introDone: !isBoss, roarMouth: 0,
    ward: 0, wardFlash: 0, wardPulseT: 0, wardLockT: 0, slamCd: isBoss ? CRAB_KIT.slam.first : 0,
    gripCd: isBoss ? CRAB_KIT.grip.first : 0, shieldCd: isBoss ? CRAB_KIT.shield.first : 0,
    shieldT: 0, slamDirX: 0, slamDirY: 1, slamResolved: false, grabResolved: false,
  };
  if (isBoss) { e.spawnT = 1.25; e.hp = e.maxHp = Math.round(880 * (inDive ? diveHpScale : 1) * heat.hpScale); }
  if (gunnerMode && inDive) {
    const B = V5_ENEMY_BASE[type], D = v5Difficulty(), step = Math.max(0, depth - 1);
    const eliteMul = isBoss ? 1.42 : isElite ? 2.30 : 1.0;
    e.r = Math.round(B.r * (isBoss ? 1.12 : isElite ? 1.10 : 1.0));
    e.maxHp = Math.round(B.hp * Math.pow(1.22, step) * D.hp * heat.hpScale * eliteMul);
    e.hp = e.maxHp;
    e.dmg = Math.max(1, Math.round(B.dmg * Math.pow(1.15, step) * D.dmg * heat.damageScale * (isBoss ? 1.28 : isElite ? 1.32 : 1.0))); e.damage = e.dmg;
    e.speed = B.speed * D.speed * (isBoss ? 1.04 : 1.08);
    e.baseDamage = e.dmg; e.baseSpeed = e.speed;
    e.v5Role = V5_ROLE_NAMES[type] || '沉影';
    e.role = e.v5Role;
    e.affixes = rollV5Affixes(e, state.tideDifficulty || 1);
    if (hasAffix(e,'厚甲')) { e.maxHp = Math.round(e.maxHp * 1.25); e.hp = e.maxHp; e.r = Math.round(e.r * 1.18); }
    if (hasAffix(e,'迅潮')) { e.speed *= 1.20; e.dmg = Math.round(e.dmg * 1.12); }
    if (hasAffix(e,'凶潮')) { e.dmg = Math.round(e.dmg * 1.18); e.damage = e.dmg; }
    if (hasAffix(e,'疾袭')) e.v6Haste = .80;
    if (hasAffix(e,'王冠·深壳')) { e.maxHp = Math.round(e.maxHp * 1.20); e.hp = e.maxHp; e.v6DazeMul = 1.15; }
    if (hasAffix(e,'王冠·回潮')) e.v6TideWaves = [];
    if (hasAffix(e,'王冠·唤潮')) e.v6CrownSummonCd = 25;
    if (hasAffix(e,'王冠·狂涛')) e.v6CrownRage = true;
    if (hasAffix(e,'王冠·裂地')) e.v6CrackSlam = true;
    if (hasAffix(e,'潮盾')) { const ev0 = v5Enemy(e); ev0.v6ShieldMax = Math.round(e.maxHp * .15); ev0.v6Shield = 0; ev0.v6ShieldCd = 2; }
    e.damage = e.dmg; e.affix = e.affixes.join(' · ');
    e.dmgBase = e.dmg;
    if (type === 'horner') { e.v6Role = 'horner'; e.hornCd = rand(1.2, 2.0); }
    else if (type === 'vice') { e.v6Role = 'vice'; e.bannerCd = rand(1.3, 2.1); }
  }
  e.alertT = 0; e.diveWave = 0;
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
/** v5 逐潮铳士命中：所有弹种共用的伤害结算。proc 表示溅射/星火等派生伤害，不再连锁触发。 */
function v6ApplyBurn(e, seconds = 3, dps = 0) {
  if (!e || e.dead) return;
  const ev = v5Enemy(e);
  ev.burnUntil = Math.max(ev.burnUntil || 0, state.runTime + seconds);
  ev.burnDps = Math.max(ev.burnDps || 0, dps);
}
function v6ChainDamage(e, dmg, radius, ratio, opts = {}, maxTargets = 1, extra = {}) {
  if (!e || e.dead) return 0;
  let hit = 0;
  const seen = opts.seen || new Set([e.id]);
  for (let k = 0; k < maxTargets; k++) {
    const o = enemies.slice().filter(x => !x.dead && !seen.has(x.id) && Math.hypot(x.x - e.x, x.y - e.y) <= radius)
      .sort((a,b) => Math.hypot(a.x-e.x,a.y-e.y) - Math.hypot(b.x-e.x,b.y-e.y))[0];
    if (!o) break; seen.add(o.id); hit++;
    gunHitEnemy(o, dmg * ratio, 0, 0, {proc:true, canCrit:false, noWard:true, ...extra});
    if (extra.chainres) { const ev = v5Enemy(o); ev.slowUntil = Math.max(ev.slowUntil||0, state.runTime+1.2); ev.slowPct = Math.max(ev.slowPct||0, .15); if (ev.broken <= 0) ev.daze += Math.max(1, dmg * ratio * .40); }
    if (extra.emberBurn) v6ApplyBurn(o, 1.5, extra.emberBurn);
  }
  return hit;
}
function gunHitEnemy(e, baseDamage, kx = 0, ky = 0, opts = {}) {
  if (!e || e.dead) return false;
  // 号手、副旗手与潮穴在第一波真正惊醒营地之前裹着潮膜：命中只唤醒，不受伤。
  if (state.mode === 'dive' && state.dive && e.diveSiteId != null
      && (e.v6Den || e.v6Role === 'horner' || e.v6Role === 'vice')) {
    const site = state.dive.sites.find(s => s.id === e.diveSiteId);
    if (site && !site.alerted) {
      wakeDiveEnemy(e);
      addText(e.x, e.y - e.r - 26, '潮膜护佑 · 号手与潮穴尚未暴露', '#9fe8ff', 13);
      return false;
    }
  }
  if (e.spawnT > 0.28) return false;
  if (state.mode === 'dive' && state.dive && (e.diveSiteId != null || e.v6FreeGroup != null) && !e.aggro) wakeDiveEnemy(e);
  const n = gunN, ev = v5Enemy(e), v = player.v5.gun || (player.v5.gun = { shots:0,sentinelT:0,rewindCd:0 });
  const proc = !!opts.proc;
  const lowEnemy = e.hp / Math.max(1, e.maxHp) < .30;
  const fullEnemy = e.hp >= e.maxHp - 1e-6;
  let crit = !!opts.forcedCrit;
  if (!proc && opts.canCrit !== false && !crit) crit = Math.random() < gunCritChance(e);
  const mulHit = crit ? gunCritMultiplier() : 1;
  let dmg = baseDamage * mulHit;
  if (!proc && !opts.fixed) {
    if (fullEnemy) dmg *= 1 + .08 * n('first');
    if (lowEnemy) dmg *= 1 + .08 * n('reap');
    if ((player.v5.afterDashUntil || 0) > state.runTime) dmg *= 1 + .06 * n('flow');
    if ((player.v5.hurtUntil || 0) > state.runTime) dmg *= 1 + .08 * n('scale');
    if (e.elite || e.isBoss) dmg *= 1 + .06 * n('gap') + .12 * n('sun') + .012 * metaLevel('g_hunt');
    if (Math.hypot(e.x - player.x, e.y - player.y) <= 240) dmg *= 1 + .10 * n('near');
    if ((ev.bandUntil || 0) > state.runTime) dmg *= 1 + .06 * n('mark');
    if (opts.chainHits) dmg *= 1 + .12 * n('chain') * opts.chainHits;
    if (ev.broken > 0) { dmg *= 1.12; dmg *= 1 + .08 * n('heavybreak'); }
    if (opts.hitWeak) { dmg *= 1.5; dmg *= 1 + .20 * n('hunterking'); }
    if (opts.extraDamage) dmg *= 1 + opts.extraDamage;
    if ((ev.burnUntil || 0) > state.runTime) dmg *= 1; // 灼烧只增幅失衡，不额外改变该次武器直伤
    const travelStacks = Math.min(8, Math.floor((opts.travelAge || 0) / .15));
    if (n('farsea') && travelStacks > 0) dmg *= 1 + .06 * n('farsea') * travelStacks;
  }
  if (hasAffix(e,'铁甲')) dmg *= .80;
  if (hasAffix(e,'护法') && enemies.some(o => o.id !== e.id && !o.dead && hasAffix(o,'护法') && Math.hypot(o.x-e.x,o.y-e.y) <= 190)) dmg *= .82;
  dmg = Math.max(1, Math.round(dmg));
  // 普通/精锐的「潮盾」：先吃潮盾再掉生命；完全吸收时只反馈护盾数值。
  if (ev.v6Shield > 0) {
    const absorbed = Math.min(ev.v6Shield, dmg); ev.v6Shield = Math.max(0, ev.v6Shield - absorbed); dmg -= absorbed;
    if (absorbed > 0) addText(e.x, e.y - e.r - 24, `潮盾 -${absorbed}`, '#8fdcff', 12);
  }
  const warded = e.type === 'crab' && e.shieldT > 0 && !opts.ignoreShield;
  if (warded) dmg = Math.max(1, Math.round(dmg * (1 - CRAB_KIT.shield.reduce)));
  let wardSource = dmg, wardStore = 0;
  if (e.type === 'crab' && dmg < e.hp && !opts.ward && !opts.noWard && crabActive(e)) {
    const K = CRAB_KIT.ward, room = Math.max(0, K.cap - (e.ward || 0));
    wardStore = Math.min(dmg * K.ratio, room);
    dmg = Math.max(1, Math.round(dmg - wardStore));
  }
  e.hp -= dmg; e.hitFlash = .12;
  if (state.runStats) { state.runStats.damageDealt = (state.runStats.damageDealt || 0) + dmg; if (crit) state.runStats.crits = (state.runStats.crits || 0) + 1; }
  if (!e.isBoss) { const resist = e.elite ? .48 : 1; const kb = opts.isDash ? 1 : 1 + .15 * n('string'); e.kx += kx * resist * kb; e.ky += ky * resist * kb; }
  addText(e.x + rand(-9,9), e.y - e.r - (e.isBoss ? 14 : 5), warded ? dmg + ' 减伤' : dmg, warded ? '#b9e9ff' : crit ? '#ffe393' : '#f3feff', crit ? 23 : 15.5);
  if (crit) addText(e.x, e.y - e.r - 30, '会心', '#ffd277', 12);
  else if (opts.hitWeak && !proc) addText(e.x, e.y-e.r-26, '破绽', '#ffcf77', 13);
  burst(e.x, e.y, crit ? '#ffe4a1' : '#c5fbff', crit ? 8 : 4, 220, .28, 2.5, 'spark');
  state.shake = Math.max(state.shake, crit ? 4.5 : 2.2);
  ev.lastHitT = state.runTime;
  Sound.hit();
  if (proc || opts.noTrigger) { if (e.type === 'crab' && e.hp > 0) crabWard(e, wardSource, {...opts,wardStore}); if(e.hp<=0) killEnemy(e); return true; }
  // 命中效果：主弹、回声、自动哨弹、反击与弹射都能触发；派生伤害已在上方提前返回。
  if (crit && n('dew') > 0 && v.dewShot !== opts.shotId) { v.dewShot = opts.shotId; healPlayer(n('dew'), true); }
  if (n('slow') > 0) { ev.slowUntil = state.runTime + 1.0; ev.slowPct = Math.max(ev.slowPct || 0, .12 * n('slow') * (e.isBoss ? .5 : 1)); }
  // 失衡必须在击杀前够得着：普通一击积攒约 0.65–0.80 倍伤害的失衡值，打金色破绽再快 25%。
  const burningTarget = (ev.burnUntil || 0) > state.runTime;
  if (ev.broken <= 0) {
    const burnDaze = burningTarget ? 1 + .15 * (n('burn') + n('burnheart')) : 1;
    const hunterDaze = opts.hitWeak ? 1 + .30 * n('hunterking') : 1;
    const echoDaze = (ev.sonarMarkUntil || 0) > state.runTime ? 1.15 : 1;
    if (!opts.isDash) ev.daze += dmg * (crit ? .65 : .80) * (opts.hitWeak ? 1.25 : 1) * burnDaze * hunterDaze * echoDaze;
    else ev.daze += dmg * .60 * burnDaze * echoDaze;
  }
  if (ev.broken > 0) {
    if (crit && n('hunterking') > 0 && (state.runTime - (ev.hunterExtT || -9)) >= .8) {
      const addT = Math.min(.12 * n('hunterking'), Math.max(0, 3 - (ev.breakExt || 0)));
      if (addT > 0) { ev.broken += addT; ev.breakExt = (ev.breakExt || 0) + addT; ev.hunterExtT = state.runTime; addText(e.x, e.y-e.r-36, '猎潮 · 失衡延长', '#ffd88a', 12); }
    }
    if (n('heavybreak') > 0 && (state.runTime - (ev.heavyExtT || -9)) >= .8) {
      const addT = Math.min(.08 * n('heavybreak'), Math.max(0, 3 - (ev.breakExt || 0)));
      if (addT > 0) { ev.broken += addT; ev.breakExt = (ev.breakExt || 0) + addT; ev.heavyExtT = state.runTime; }
    }
  }
  if (n('burn') > 0) { ev.burnHits = (ev.burnHits || 0) + 1; if (ev.burnHits >= 5) { ev.burnHits = 0; v6ApplyBurn(e, 3, gunBaseDamage() * .10 * n('burn')); addText(e.x, e.y-e.r-26, '燃珠', '#ffb469', 13); } }
  if (n('burnheart') > 0) v6ApplyBurn(e, 3, dmg * .12 * n('burnheart'));
  if (n('rhythm') > 0 && opts.kind === 'main' && !opts.isDash) {
    const vg = player.v5.gun;
    const maxBeats = 4 * n('rhythm');
    if ((vg.beats || 0) < maxBeats && (state.runTime - (vg.lastBeatHit || -9)) >= .35) { vg.beats = (vg.beats || 0) + 1; vg.lastBeatHit = state.runTime; }
    else if ((vg.beats || 0) >= maxBeats) vg.lastBeatHit = state.runTime;
  }
  if (n('chainres') > 0) v6ChainDamage(e, dmg, 170, .25 * n('chainres'), {seen:new Set([e.id])}, n('chainres'), {chainres:true, noStarfire:true});
  if (n('jade') > 0 && e.hp > 0) {
    const ratio = .30 + .15 * Math.max(0, n('jade') - 1);
    for (const o of enemies.slice()) if (!o.dead && o.id !== e.id && Math.hypot(o.x-e.x,o.y-e.y) <= 80) gunHitEnemy(o, dmg * ratio, 0, 0, {proc:true, canCrit:false, noWard:true});
  }
  if (crit && n('starfire') > 0 && !opts.noStarfire) {
    const ratio = n('starfire') >= 2 ? .40 : .25;
    for (const o of enemies.slice()) if (!o.dead && o.id !== e.id && Math.hypot(o.x-e.x,o.y-e.y) <= 150) gunHitEnemy(o, dmg * ratio, 0, 0, {proc:true, canCrit:false, noWard:true});
  }
  if (!e.dead && e.hp > 0 && ev.broken <= 0 && ev.daze >= ev.dazeMax) {
    ev.daze = 0; ev.broken = (e.isBoss ? 1.20 : 1.85) * (hasAffix(e,'王冠·狂涛') && e.hp / Math.max(1,e.maxHp) < .5 ? 1.30 : 1);
    ev.slowUntil = Math.max(ev.slowUntil || 0, state.runTime + ev.broken);
    // 潮盾被失衡震破，自身踉跄：延緩动作并多停顿一下。
    if (hasAffix(e,'潮盾') && ev.v6Shield > 0) {
      ev.v6Shield = 0; ev.v6ShieldCd = 8; ev.slowUntil = Math.max(ev.slowUntil, state.runTime + ev.broken + .8);
      addText(e.x, e.y - e.r - 42, '潮盾震破 · 踉跄', '#b9f1ff', 15);
      ripple(e.x, e.y, '#a9ecff', 16, 185, .46, 2.5);
    }
    addText(e.x, e.y-e.r-24, '失 衡 ！', '#ffd77e', 24); state.shake = Math.max(state.shake,7); Sound.deflect();
    burst(e.x,e.y,'#ffe59b',18,210,.55,2.6,'spark'); ripple(e.x,e.y,'#ffe59b',22,180,.5,2);
  }
  // 王冠·回潮：首次降到 60% / 30% 生命时各获得一次 15% 最大生命的潮盾。
  if (hasAffix(e,'王冠·回潮') && e.hp > 0) {
    const waves = ev.v6TideWaves || (ev.v6TideWaves = []);
    for (const th of [.6, .3]) if (e.hp <= e.maxHp * th && !waves.includes(th)) {
      waves.push(th); const amt = Math.round(e.maxHp * .15); ev.v6Shield = (ev.v6Shield || 0) + amt;
      addText(e.x, e.y - e.r - 42, `王冠·回潮 · 潮盾 +${amt}`, '#9fe9ff', 16);
      ripple(e.x, e.y, '#8ee5ff', e.r, 210, .55, 2.6); Sound.deflect();
    }
  }
  if (e.type === 'crab' && e.hp > 0) crabWard(e, wardSource, {...opts, wardStore});
  if (e.hp <= 0) killEnemy(e);
  return true;
}

function damageEnemy(e, baseDamage, kx = 0, ky = 0, opts = {}) {
  if (gunnerMode) return gunHitEnemy(e, baseDamage, kx, ky, opts);
  if (!e || e.dead || e.spawnT > 0.28) return false;
  if (state.mode === 'dive' && state.dive && e.diveSiteId != null && !e.aggro) wakeDiveEnemy(e);
  const gs = gunnerMode ? player.stats : null, ev = gs ? v5Enemy(e) : null;
  let crit = false, critChance = gs ? gs.crit : player.stats.crit;
  if (gs) {
    if (player.v5.lockedCrit) critChance = 1;
    const dd = Math.hypot(e.x-player.x,e.y-player.y);
    critChance += (player.v5.critNext || 0) + (dd > 350 ? gs.longCrit : 0);
  }
  if (opts.forcedCrit || (opts.canCrit !== false && Math.random() < critChance)) crit = true;
  let critMul = gs ? gs.critMult + (player.v5.headUntil > state.runTime ? gs.headCrit : 0) : 1.7;
  let dmg = Math.max(1, Math.round(baseDamage * (crit ? critMul : 1)));
  if (gs) {
    if (ev.broken > 0) dmg *= 1 + .15 * gunN('g_dazebreak');
    if (e.affix === '铁甲') dmg *= .80;
    if (opts.chain) dmg *= 1 + Math.min(4, opts.chain) * gs.pierceGrow;
    if (opts.hitWeak) { ev.weakT = 1.4; dmg *= 1 + .25 * gunN('g_markboom'); if (gunN('g_headhit')) player.v5.headUntil = state.runTime + 1.1; }
    if (ev.lure > 0) dmg *= 1 + Math.min(8, ev.lure) * gs.lurePct;
    if (ev.slowT > 0) dmg *= 1 + .06 * gunN('g_slowcrit');
    if (e.hp / Math.max(1,e.maxHp) < .35) dmg *= 1 + [0,.18,.30,.45,.60][Math.min(4,gs.harvest)];
    if (opts.everyNth) dmg *= 1.15;
  }
  const warded = e.type === 'crab' && e.shieldT > 0 && !opts.ignoreShield;
  if (warded) dmg = Math.max(1, Math.round(dmg * (1 - CRAB_KIT.shield.reduce)));
  // 古纹转化的那部分伤害改道蓄进背甲，不重复扣血；致命一击不留手。
  let wardSource = dmg, wardStore = 0;
  if (e.type === 'crab' && dmg < e.hp && !opts.ward && !opts.noWard && crabActive(e)) {
    const K = CRAB_KIT.ward, room = Math.max(0, K.cap - (e.ward || 0));
    wardStore = Math.min(dmg * K.ratio, room);
    dmg = Math.max(1, Math.round(dmg - wardStore));
  }
  e.hp -= dmg;
  if (gs) { ev.lastHitT = state.runTime || 0; }
  if (gs && crit) {
    player.v5.critNext = Math.min(.28, (player.v5.critNext || 0) + .04 * gunN('g_critcrit'));
    if (gs.critHeal3) {
      player.v5.critDew = (player.v5.critDew || 0) + 1;
      if (player.v5.critDew % 3 === 0 && state.dive) { state.dive.sonar = Math.min(sonarCap(), (state.dive.sonar || 0) + 1); player.v5.critDew = 0; addText(player.x, player.y - 38, '凝露 · 潮珠 +1', '#a8f1ff', 15); }
    }
    if (!opts.fromCrit && e.hp > 0) {
      const splash = gs.starfire + .30 * Math.min(1, gunN('g_crack') ? 1 : 0);
      if (splash > 0) {
        const near = enemies.filter(o => !o.dead && o.id !== e.id && Math.hypot(o.x-e.x,o.y-e.y) < 165).sort((a,b) => Math.hypot(a.x-e.x,a.y-e.y)-Math.hypot(b.x-e.x,b.y-e.y)).slice(0,1+Math.max(0,gunN('g_starfire')-1));
        for (const o of near) damageEnemy(o, dmg * splash, 0, 0, {canCrit:false, fromCrit:true, noWard:true});
      }
    }
  }
  if (gs && !opts.fromCrit && !opts.fromDot) {
    if (opts.isLure) ev.lure = Math.min(8, ev.lure + 1);
    if (opts.isDash) { ev.daze += (gs.dashDamage + 4) * (opts.pierceN ? 1.5 : 1) * (e.affix === '铁甲' ? 1.25 : 1); }
    else if (opts.echo) ev.daze += dmg * .16;
    else ev.daze += dmg * (crit ? .16 : .25) * (crit && opts.hitWeak ? 1.3 : 1);
    if (gunN('g_cold') && !opts.everyNth) ev.cold = Math.min(4, ev.cold + 1);
    if (ev.cold > 0) ev.slowT = Math.max(ev.slowT, .9 + .2 * ev.cold);
    if (ev.cold >= 4) {
      ev.cold = 0; addText(e.x, e.y-e.r-18, '霜爆', '#a9efff', 19); ripple(e.x,e.y,'#a9efff',32,230,.44,2);
      const burstDmg = 12 * (1 + .3 * (gs.damage - 1));
      for (const o of enemies) if (!o.dead && Math.hypot(o.x-e.x,o.y-e.y) < 128) { o.v5 && (o.v5.slowT = 1.5); damageEnemy(o, burstDmg, 0,0,{canCrit:false,fromCrit:true,noWard:true}); }
    }
    if (crit && gs.sear && e.hp > 0) { ev.searT = 2.6 + .3 * gs.sear; ev.searDps = dmg * (.16 + .05 * (gs.sear - 1)); }
    if (ev.daze >= ev.dazeMax && ev.broken <= 0) {
      ev.daze = 0; ev.broken = e.isBoss ? 1.15 : 2.1; ev.slowT = Math.max(ev.slowT, ev.broken);
      addText(e.x, e.y-e.r-22, '失 衡 ！', '#ffd77e', 24); state.shake = Math.max(state.shake, 7); Sound.deflect && Sound.deflect();
      burst(e.x,e.y,'#ffe59b',18,210,.55,2.6,'spark');
      if (gunN('g_dazeshoot')) damageEnemy(e, 60 * (1 + .25*(gunN('g_dazeshoot')-1)), 0,0,{canCrit:false,fromCrit:true,fromDot:true});
    }
  }
  e.hitFlash = 0.12;
  if (!e.isBoss) {
    const resist = e.elite ? 0.48 : 1;
    e.kx += kx * resist; e.ky += ky * resist;
  }
  addText(e.x + rand(-9, 9), e.y - e.r - (e.isBoss ? 14 : 5), warded ? dmg + ' 减伤' : dmg, warded ? '#b9e9ff' : crit ? '#ffe393' : '#f3feff', crit ? 23 : 15.5);
  if (crit) addText(e.x, e.y - e.r - 30, '会心', '#ffd277', 12);
  burst(e.x + (kx ? -sign(kx) * e.r * 0.3 : 0), e.y + (ky ? -sign(ky) * e.r * 0.3 : 0), crit ? '#ffe4a1' : '#c5fbff', crit ? 8 : 5, 240, 0.28, 2.5, 'spark');
  state.shake = Math.max(state.shake, crit ? 5 : 2.5);
  Sound.hit();
  if (e.type === 'crab' && e.hp > 0) crabWard(e, wardSource, { ...opts, wardStore });
  if (e.hp <= 0) killEnemy(e);
  return true;
}

function v6WarbannerBlast(x, y) {
  const nb = gunN('warbanner'); if (!nb) return;
  ripple(x, y, '#ffe0a0', 20, 252, .62, 3.2); burst(x, y, '#ffe8b5', 18, 220, .55, 2.8, 'spark');
  for (const o of enemies.slice()) {
    if (o.dead || o.spawnT > .28 || Math.hypot(o.x-x,o.y-y) > 250) continue;
    const dmg = gunBaseDamage() * .60 * nb;
    gunHitEnemy(o, dmg, 0, 0, {proc:true, canCrit:false, noWard:true, noStarfire:true});
    const ev = v5Enemy(o); if (!o.dead && ev.broken <= 0) ev.daze += dmg * .35 * nb;
  }
}
function killEnemy(e) {
  if (e.dead) return;
  if (e.v6Den) { e.dead = true; e.hp = 0; const dd = state.mode === 'dive' && state.dive ? state.dive : null; if (dd) v6DenBroken(dd, e); return; }
  e.dead = true; e.hp = 0;
  state.kills += 1;
  if (gunnerMode) {
    const heal = 2*gunN('lifetide') + gunN('sip'); if (heal > 0) healPlayer(heal, true);
    player.v5.gun.winUntil = state.runTime + 1.5;
    if (!e.v6Scored) {
      e.v6Scored = true;
      const ev = v5Enemy(e);
      const val = e.isBoss ? 20 : e.elite ? 4 : 1;
      state.scoreEnemies = (state.scoreEnemies || 0) + val;
      addBeans(val + gunN('pick'));
      if (gunnerMode && e.v6ResolvedOnly) { state.resolvedEnemiesV6 = (state.resolvedEnemiesV6 || 0) + val; }
      if (state.runStats) state.runStats.kills = (state.runStats.kills || 0) + 1;
    }
    const burning = (v5Enemy(e).burnUntil || 0) > state.runTime;
    if (burning && gunN('ember') > 0 && (state.runTime - (player.v5.lastEmber || -9)) >= .5) {
      player.v5.lastEmber = state.runTime;
      ripple(e.x, e.y, '#ffb066', 10, 126, .42, 2.4);
      v6ChainDamage({ ...e, dead:false, hp:1, v6Den:false, spawnT:0 }, gunBaseDamage(), 120, .30 * gunN('ember'), {seen:new Set([e.id]), noStarfire:true}, 99, { emberBurn:gunBaseDamage()*.10*gunN('ember') });
    }
    if (gunN('denbreak') && (e.v6Role === 'horner' || e.v6Role === 'drummer')) {
      ripple(e.x, e.y, '#ffd393', 12, 184, .5, 2.6);
      v6ChainDamage({ ...e, dead:false, hp:1, v6Den:false, spawnT:0 }, gunBaseDamage(), 180, .40 * gunN('denbreak'), {seen:new Set([e.id]), noStarfire:true}, 99);
    }
    if (gunN('warbanner') && (e.v6Role === 'horner' || e.v6Role === 'drummer')) v6WarbannerBlast(e.x, e.y);
  }
  if (gunnerMode && hasAffix(e,'棘囊')) { const rad = 106 + e.r; ripple(e.x,e.y,'#ffb1a1',rad*.5,rad*2.2,.42,2); if (Math.hypot(player.x-e.x,player.y-e.y) < rad) hurtPlayer(Math.max(1, Math.round(e.damage*.45)),e.x,e.y,{noRewind:true}); }
  const dive = state.mode === 'dive' && state.scene === 'dive' && state.dive && (e.diveSiteId != null || e.v6FreeGroup != null) ? state.dive : null;
  const diveSite = dive ? dive.sites.find(s => s.id === e.diveSiteId) : null;
  const big = e.isBoss || e.elite;
  const col = e.isBoss ? '#ffb48a' : e.elite ? '#ffe08e' : (ENEMY_SPECS[e.type].color || '#9df5ff');
  burst(e.x, e.y, col, e.isBoss ? 70 : big ? 30 : 17, e.isBoss ? 440 : big ? 300 : 230, e.isBoss ? 1.05 : 0.64, e.isBoss ? 5 : 3.5, 'spark');
  burst(e.x, e.y, '#aef7ff', e.isBoss ? 36 : big ? 15 : 8, e.isBoss ? 270 : 160, 0.8, 4.2, 'bubble');
  ripple(e.x, e.y, col, e.r * 0.6, e.isBoss ? 520 : big ? 340 : 220, e.isBoss ? 0.9 : 0.5, e.isBoss ? 3 : 2);
  state.shake = Math.max(state.shake, e.isBoss ? 24 : e.elite ? 10 : 5.5);
  Sound.kill();
  if (player.stats.killHeal > 0) healPlayer(player.stats.killHeal);
  if (dive) {
    if (!diveSite) {
      // 自由游群不属于营地：击杀后只给分数/潮贝（上面已结算）与常规小概率血珠，不触发清场奖励。
      if (!e.isBoss && Math.random() < (player.hp / player.maxHp < 0.45 ? 0.14 : 0.065)) spawnPickup(e.x + rand(-18, 18), e.y + 16, 12, 'heal');
      saveRun('dive');
      return;
    }
    // 活海床：守卫就在你身边化作战利品。真正清场的是「击退」，之后不会切去另一片房间。
    if (e.isBoss) {
      // finishRun(true) 留给这阵短暂余韵之后，让爆光、气泡与最后一击被看清。
      dive.bossDownT = 1.85;
      dive.bossDefeated = true;
      dive.rewardReady = true;
      state.battles += 1;
      saveRun('dive');
    } else if (e.diveRole !== 'minion') {
      if (e.elite) spawnPickup(e.x - 18, e.y + 12, 24, 'heal');
      else if (Math.random() < (player.hp / player.maxHp < 0.45 ? 0.14 : 0.065)) spawnPickup(e.x + rand(-18, 18), e.y + 16, 12, 'heal');
      if (e.v6Role === 'horner' || e.v6Role === 'vice') {
        v6PromoteVice(diveSite, e); v6CampResolve(dive, diveSite, 'horner');
        if (e.v6Role === 'horner' && state.runStats) state.runStats.horners = (state.runStats.horners || 0) + 1;
      }
      // 一波普通潮群清空即可推进；号手/副旗手留到最后击倒，因此不挡「满潮击溃」路线。
      if (!v6CampWaveCombatAlive(diveSite)) v6CampAfterWaveCleared(dive, diveSite, e.diveWave || diveSite.spawnedWaves || 1);
    }
    return;
  }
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

function hurtPlayer(rawDamage, sourceX = player.x, sourceY = player.y, opts = {}) {
  const inDive = state.scene === 'dive' && state.mode === 'dive';
  if ((state.scene !== 'playing' && !inDive) || state.paused || (inDive && state.divePaused)) return false;
  // 棘尾虾的折返是招式自身的第二段：只允许它越过「刚被同一只虾去程命中」留下的受击无敌；
  // 冲刺闪避的无敌、其他敌人的受击无敌都不让步，所以闪避仍能完整穿过一去一回。
  const returnAfterOwnHit = !!opts.breakGraceFrom && player.invuln > 0 && player.invulnSource === opts.breakGraceFrom;
  const tick = !!opts.tick, grab = !!opts.grab;
  // 咬住的起始伤害要能穿过自身受击无敌；持续伤害/流血是状态伤害，闪避不能清除它，但也不会刷新受击无敌。
  if (!tick && (player.dashTime > 0 || (player.invuln > 0 && !returnAfterOwnHit && !grab))) return false;
  let incoming = rawDamage, armorNow = player.stats.armor;
  if (gunnerMode && player.stats) {
    const v = player.v5 || (player.v5 = {});
    v.hurtUntil = state.runTime + 1.2;
    if (player.hp / Math.max(1, player.maxHp) < .5) armorNow += .10 * gunN('unyield');
  }
  if (gunnerMode && (opts.fire || opts.heat || opts.burn) && gunN('heatproof') > 0) incoming *= Math.max(.1, 1 - .30 * gunN('heatproof'));
  let dmg = Math.max(1, Math.round(incoming * (1 - Math.min(.8, armorNow))));
  if (gunnerMode) {
    const v = player.v5 || (player.v5 = {});
    if ((v.cocoon || 0) > 0) {
      const absorbed = Math.min(v.cocoon, dmg); v.cocoon -= absorbed; dmg -= absorbed;
      addText(player.x, player.y - 38, `潮茧吸收 ${absorbed}`, '#a8f4ff', 13);
      if (v.cocoon <= 1e-6) { v.cocoon = 0; v.cocoonUntil = 0; ripple(player.x, player.y, '#b9f6ff', 14, 144, .48, 2.6); v6ChainDamage({x:player.x,y:player.y,id:-1,dead:false}, gunBaseDamage(), 140, .30 * gunN('cocoon'), {seen:new Set([-1]), noStarfire:true}, 99); }
    }
    if (dmg > 0 && player.hp - dmg <= 0 && gunN('hearttide') > 0 && !v.hearttideUsed) {
      v.hearttideUsed = true; dmg = 0; player.hp = Math.max(1, Math.round(player.maxHp * .30));
      player.invuln = Math.max(player.invuln || 0, 1.2); player.dashTime = 0;
      addText(player.x, player.y - 48, '万潮归心 · 免死回潮', '#ffe8a1', 22); ripple(player.x, player.y, '#ffe7a3', 30, 220, .8, 3);
    }
  }
  player.hp -= dmg;
  if (gunnerMode && dmg > 0 && state.runStats) state.runStats.damageTaken = (state.runStats.damageTaken || 0) + dmg;
  if (gunnerMode && dmg > 0 && opts.attacker && !opts.attacker.dead) {
    const atk = opts.attacker;
    // 噬潮：敌人实际打到玩家生命的伤害有 30% 回流给它自己，自身失衡时不能吸取。
    if (hasAffix(atk,'噬潮') && atk.hp > 0 && v5Enemy(atk).broken <= 0) {
      const healAmt = Math.max(1, Math.round(dmg * .30));
      const before = atk.hp; atk.hp = Math.min(atk.maxHp, atk.hp + healAmt);
      const got = Math.round(atk.hp - before);
      if (got > 0) addText(atk.x, atk.y - atk.r - 26, `噬潮 +${got}`, '#d7a3ff', 12);
    }
    // 缚潮：命中后使玩家移速 -15%，持续 1.5 秒，不叠加。
    if (hasAffix(atk,'缚潮')) {
      const v = player.v5 || (player.v5 = {});
      v.playerSlowUntil = state.runTime + 1.5; v.playerSlowPct = .15;
      addText(player.x, player.y - 30, '缚潮 · 缓行', '#b8d7ff', 12);
    }
  }
  if (!tick && !grab) { if (player.hp > 0) { player.invuln = 0.82; player.invulnSource = opts.source || 'hit'; } }
  player.hurtFlash = 0.3; player.hitFlash = 0.16;
  state.shake = Math.max(state.shake, 12); state.hurtOverlay = 1;
  const a = Math.atan2(player.y - sourceY, player.x - sourceX);
  const kb = opts.knock === undefined ? 16 : opts.knock;
  if (!tick && !grab && !(player.biteT > 0) && !(player.grabT > 0) && kb > 0) {
    if (inDive) {
      player.x = clamp(player.x + Math.cos(a) * kb, DIVE_WORLD.pad, DIVE_WORLD.w - DIVE_WORLD.pad);
      player.y = clamp(player.y + Math.sin(a) * kb, DIVE_WORLD.pad, DIVE_WORLD.h - DIVE_WORLD.pad);
    } else {
      player.x = clamp(player.x + Math.cos(a) * kb, WORLD.pad, WORLD.w - WORLD.pad);
      player.y = clamp(player.y + Math.sin(a) * kb, WORLD.pad, WORLD.h - WORLD.pad);
    }
  }
  addText(player.x, player.y - 32, '-' + dmg, '#ff9692', 19);
  burst(player.x, player.y, '#ff8d88', 10, 240, .42, 3, 'spark');
  Sound.hurt();
  if (gunnerMode && player.stats && !tick && gunN('rewind') > 0 && !opts.noRewind && player.hp > 0) {
    const v = player.v5 || (player.v5 = {}), g = v.gun || (v.gun = {shots:0,sentinelT:0,rewindCd:0});
    if ((g.rewindCd || 0) <= 0) {
      g.rewindCd = 2.5; g.counterSeq = (g.counterSeq || 0) + 1;
      const count = 6 + 2 * Math.max(0, gunN('rewind') - 1), base = gunBaseDamage() * .50;
      for (let i=0;i<count;i++) { const a = i / count * TAU; spawnGunnerProjectile(a, base, {kind:'counter',shotId:'r'+g.counterSeq,canCrit:true,originX:player.x,originY:player.y,lifeMul:.80}); }
      addText(player.x,player.y-38,'怒潮倒卷 · '+count+' 枚反击弹','#ffe08a',17); ripple(player.x,player.y,'#ffd886',26,220,.45,2.2); state.shake=Math.max(state.shake,6);
    }
  }
  if (player.hp <= 0) { player.hp = 0; finishRun(false); }

  return true;
}

function applyBoon(id) {
  if (gunnerMode) {
    const g = GUNNER_BY_ID[id]; if (!g) return;
    grantGunnerCard(id); recomputeStats();
    state.codexSeen = state.codexSeen || {}; state.codexSeen[id] = true; saveTideMeta();
    return;
  }
  const b = BOON_BY_ID[id]; if (!b) return;
  player.upgrades[id] = (player.upgrades[id] || 0) + 1;
  recomputeStats();
  if (id === 'maxhp') healPlayer(25);
  else if (id === 'crown') healPlayer(30);
}

function rollBoons(count = 3, whiteOnly = false) {
  if (gunnerMode) {
    const d = state.depth || 1, r = Math.random;
    const pool = GUNNER_CARDS.filter(b => b.tier < 2 && (!whiteOnly || b.tier === 0));
    const out = [];
    while (out.length < count && pool.length) {
      const weights = pool.map(b => b.tier === 0 ? 1 : .28 + d * .075);
      let sum = weights.reduce((a,b) => a+b, 0), pick = r() * sum, idx = 0;
      while (idx < pool.length - 1 && (pick -= weights[idx]) > 0) idx++;
      out.push(pool[idx]); pool.splice(idx, 1);
    }
    return out;
  }
  // 活海床只剩珠光铳一条攻击路线：不再给珊瑚刃的斩击强化。
  // 经典潮图保留它原有的双武器与全部卡池，旧存档与回归不受影响。
  const liveOnlyGun = state.mode === 'dive' && !!state.dive;
  const pool = BOONS.filter(b => b.rarity < 3 && (player.upgrades[b.id] || 0) < b.max && !(liveOnlyGun && b.id === 'melee'));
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
  if (gunnerMode) {
    const pool = GUNNER_CARDS.filter(b => b.tier === 2);
    const out = []; while (out.length < count && pool.length) { const idx = (Math.random() * pool.length) | 0; out.push(pool[idx]); pool.splice(idx, 1); }
    return out;
  }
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
  clearPlayerDebuffs();
  bossFx.length = 0;
  clearSavedRun(); state.confirmNew = false;
  input.mouseDown = false; input.keyAttack = false; input.touchAttack = false; input.keys.clear(); refreshTouchUI();
  bossHud.classList.add('hidden');
  const record = { depth: state.depth, kills: state.kills, time: Math.round(state.runTime), victory };
  const old = state.best;
  // 经典的八层纪录只由经典航路写入；逐潮用各自的潮阶纪录，互不污染。
  if (!gunnerMode && (!old || (victory && !old.victory) || record.depth > old.depth || (record.depth === old.depth && record.kills > old.kills && !old.victory))) {
    state.best = record; writeJSON(BEST_KEY, record);
  }
  if (gunnerMode) {
    const diff = clamp(state.tideDifficulty || 1, 1, 10), prev = state.tideRecords[diff];
    if (!prev || (victory && !prev.victory) || record.depth > prev.depth || (record.depth === prev.depth && !prev.victory && record.kills > prev.kills)) {
      state.tideRecords[diff] = record; saveTideMeta();
    }
    settleGunnerRun(victory);
    // 潮贝只属于这一局：先写入本局快照，再把随身余额清空。
    state.runBeans = 0;
  }
  victory ? Sound.win() : Sound.lose();
  renderEnd(victory);
}
function settleGunnerRun(victory) {
  if (state.settled || !gunnerMode || state.mode !== 'dive') return null;
  state.settled = true;
  const diff = clamp(state.tideDifficulty || 1, 1, 10), st = state.runStats || {};
  const runId = state.activeRunId || String(Date.now());
  if ((state.settledRuns || []).includes(runId)) { state.lastGlow = 0; return null; }
  const glow = glowForRun(victory);
  state.lastGlow = glow;
  state.metaGlow = ceilCurrency(state.metaGlow) + glow;
  state.settledRuns = [...(state.settledRuns || []), runId].slice(-120);
  const build = Object.entries(player.upgrades).filter(([,v]) => v > 0).map(([id,v]) => ({ id, name: GUNNER_BY_ID[id]?.name || id, count:v, tier:GUNNER_BY_ID[id]?.tier ?? 0 }));
  const rec = { id:runId, date:new Date().toISOString(), difficulty:diff, route:state.tideRoute || 'calm', depth:state.depth, victory:!!victory, time:Math.round(state.runTime || 0),
    build, score:{ items:state.scoreItems||0, enemies:state.scoreEnemies||0, resolved:state.scoreResolved||0, total:(state.scoreItems||0)+(state.scoreEnemies||0)+(state.scoreResolved||0) },
    glow, beans:{ earned:st.beansIn||0, spent:st.beansOut||0, left:state.runBeans||0 }, stats:{ ...st }, badges:{ ...(st.badges||{}) } };
  saveHistory(rec); saveTideMeta();
  return glow;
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
  state.mode = 'chart'; state.dive = null; state.divePaused = false; state.confirmDive = false; hideDiveUi();
  state.scene = 'map'; state.paused = false; state.runTime = 0; state.kills = 0; state.battles = 0;
  state.depth = 1; state.battleKind = 'battle'; state.rewardContext = null; state.confirmNew = false; state.sonarMode = false;
  enemies.length = 0; pBullets.length = 0; eBullets.length = 0; particles.length = 0; floatTexts.length = 0; slashes.length = 0; pickups.length = 0; boss = null;
  bossFx.length = 0;
  state.clearing = false; state.flash = 0; state.shake = 0; state.hitStop = 0; state.hurtOverlay = 0;
  input.mouseDown = false; input.keyAttack = false; input.touchAttack = false; input.keys.clear(); resetJoy(); refreshTouchUI();
  state.seed = (Date.now() ^ ((Math.random() * 0x7fffffff) | 0)) >>> 0;
  gunnerMode = false; resetPlayer();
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
  boss = null; bossFx.length = 0; state.clearing = false; state.clearTimer = 0; state.roomTime = 0; state.flash = 0.28; state.hitStop = 0;
  player.x = WORLD.w / 2; player.y = WORLD.h * 0.64; player.facing = -Math.PI / 2;
  player.attackCd = 0; player.fireCd = 0; player.dashCd = 0; player.dashTime = 0; player.invuln = 0.72;
  player.hurtFlash = 0; player.hitFlash = 0; player.trail = []; player.dashHit.clear();
  clearPlayerDebuffs(); player.invuln = .72;
  player.hp = clamp(player.hp, 1, player.maxHp);
  buildBackground();
  enemies = generateEncounter(depth, kind);
  snapCamera();
  overlay.innerHTML = '';
  hud.classList.remove('hidden');
  bossHud.classList.toggle('hidden', !boss);
  hideDiveUi();
  input.mouseDown = false; input.keyAttack = false; input.touchAttack = false; input.keys.clear(); refreshTouchUI();
  updateHud();
  saveRun('combat');
}

function openReward(context = null) {
  if (context) state.rewardContext = context;
  else if (!state.rewardContext) state.rewardContext = { type: 'battle', kind: state.battleKind, nodeId: state.map ? state.map.current : null, diveSiteId: state.mode === 'dive' && state.dive ? state.dive.currentSiteId : null };
  state.scene = 'reward';
  rewardContext = state.rewardContext;
  state.sonarMode = false;
  clearPlayerDebuffs();
  state.rewardChoices = state.rewardContext.type === 'relic' ? rollRelics(3) : state.rewardContext.type === 'start' ? rollBoons(3, true) : rollBoons(3);
  input.mouseDown = false; input.keyAttack = false; input.touchAttack = false; input.keys.clear(); refreshTouchUI();
  hideDiveUi();
  if (state.rewardContext.type !== 'start') {
    if (player.stats.regen > 0) healPlayer(player.stats.regen, true);
    if (gunnerMode && gunN('spring') > 0) healPlayer(15 * gunN('spring'), true);
  }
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
  if (state.mode === 'dive' && state.dive) {
    const d = state.dive;
    if (ctx.type === 'start') {
      d.log.unshift(`启程潮印「${b.name}」落在掌心。`); if (d.log.length > 6) d.log.length = 6;
      state.rewardChoices = []; state.rewardContext = null; resumeDive(); showToast(`启程潮印 · 获得「${b.name}」`); saveRun('dive'); return;
    }
    const site = d.sites.find(s => s.id === ctx.diveSiteId) || null;
    let message;
    if (ctx.type === 'relic') {
      if (site) { site.cleared = true; site.revealed = true; }
      message = `${site && site.kind === 'wreck' ? '沉船秘藏' : '潮底遗珍'}苏醒，金印「${b.name}」认你为主。`;
    } else {
      if (site) { site.cleared = true; site.revealed = true; site.rewardReady = false; site.rewardKind = null; }
      const plan = diveDepthPlan(state.depth);
      const amount = Math.round(player.maxHp * (ctx.kind === 'elite' ? plan.eliteHealPct : plan.guardHealPct));
      const before = player.hp;
      healPlayer(amount, true);
      const got = Math.round(player.hp - before);
      const who = ctx.kind === 'elite' ? '精锐沉影化作暖潮' : '守卫已击退，潮息回涌';
      message = `${who}${got > 0 ? `，回复 ${got} 点生命` : '，暖意拂过满潮的生命'}，拾得「${b.name}」。`;
      if (d.sonar > 0) message += ` 战利回响：声呐已备好 ${d.sonar} 枚。`;
    }
    d.log.unshift(message); if (d.log.length > 6) d.log.length = 6;
    state.rewardChoices = []; state.rewardContext = null;
    resumeDive();
    showToast(message);
    return;
  }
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
  map.log.unshift(depth >= 8 ? '第8层 · 渊底王座。墨雾之后，巨螯的影子压在涡流之上，潮底还藏着一处遗珍。' : `第${CN_NUM[depth]}层 · ${depthMetaAt(depth).name}。潮雾遮住了远海；靠近会点亮周围，两枚声呐可远探雾格。潮底还藏着一处未标注的遗珍。`);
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
      showToast(`潮图展开 · 第${CN_NUM[next]}层「${depthMetaAt(next).name}」`);
    } else {
      node.cleared = true; m.pending = null;
      mapLog('下潜涡流 · 你在涡边多停了一刻，把没走完的路看仔细。');
      renderMap(); saveRun('map');
    }
  }
}

function resumeMap() {
  state.scene = 'map'; state.paused = false; state.clearing = false; state.clearTimer = 0; state.battleKind = 'battle'; state.rewardContext = null; state.sonarMode = false;
  input.mouseDown = false; input.keyAttack = false; input.touchAttack = false; input.keys.clear(); resetJoy(); refreshTouchUI();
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
      <div class="chart-brand"><div class="chart-sigil">✦</div><div><div class="chart-kicker">TIDE CHART · DEEP-SEA ROGUELIKE</div><h2 class="chart-title">潮汐航图<small>第${CN_NUM[m.depth]}层 · ${depthMetaAt(m.depth).name}</small></h2></div></div>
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
  // 键盘只认动作名（由当前键位映射产生）；这样重绑移动键后旧键不会仍然生效。
  if (k.has('moveUp')) y -= 1;
  if (k.has('moveDown')) y += 1;
  if (k.has('moveLeft')) x -= 1;
  if (k.has('moveRight')) x += 1;
  if (Math.hypot(input.touchMoveX, input.touchMoveY) > 0.08) { x += input.touchMoveX; y += input.touchMoveY; }
  const len = Math.hypot(x, y);
  if (len > 1) { x /= len; y /= len; }
  return { x, y, len: Math.min(1, len) };
}

function nearestEnemy() {
  let best = null, bd = Infinity;
  for (const e of enemies) {
    if (e.dead || e.spawnT > 0.35) continue;
    if (state.mode === 'dive' && (e.diveSiteId != null || e.v6FreeGroup != null) && !e.aggro) continue;
    const d = dist2(e.x, e.y, player.x, player.y);
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}

function getAimAngle(mv = getMoveVector()) {
  if (input.usingTouch) {
    const t = nearestEnemy();
    // 活海床：只自动盯住已醒来的守卫；沉睡的守卫要玩家主动出手或靠得很近。
    if (t && !(state.mode === 'dive' && (t.diveSiteId != null || t.v6FreeGroup != null) && !t.aggro)) return Math.atan2(t.y - player.y, t.x - player.x);
    if (mv.len > 0.1) return Math.atan2(mv.y, mv.x);
    return player.facing;
  }
  return Math.atan2(input.mouseY + cam.y - player.y, input.mouseX + cam.x - player.x);
}

function tryDash() {
  if (player.grabT > 0) { attemptCrabStruggle(); return; }
  if (state.mode === 'dive' && player.biteT > 0) { attemptPlayerStruggle(); return; }
  if (player.stunT > 0) return;
  if ((state.scene !== 'playing' && state.scene !== 'dive') || state.paused || state.divePaused || player.dashCd > 0 || player.dashTime > 0) return;
  const mv = getMoveVector();
  let dx, dy;
  if (mv.len > 0.12) { const l = Math.hypot(mv.x, mv.y) || 1; dx = mv.x / l; dy = mv.y / l; }
  else { dx = Math.cos(player.facing); dy = Math.sin(player.facing); }
  const v0 = player.v5 || (player.v5 = {});
  player.dashDirX = dx; player.dashDirY = dy;
  if (gunnerMode) {
    player.dashTime = player.dashDur * (1 + .08 * gunN('ripple') + .008 * metaLevel('a_dist'));
    if (state.runStats) state.runStats.dodges = (state.runStats.dodges || 0) + 1;
    player.dashCd = (metaLevel('a_free') > 0 && !v0.freeDashUsed) ? 0 : gunDashCooldownMax();
    if (metaLevel('a_free') > 0 && !v0.freeDashUsed) { v0.freeDashUsed = true; addText(player.x, player.y - 42, '踏浪无痕 · 本层首次不冷却', '#bff7ff', 14); }
    v0.postDashT = 0; v0.afterDashUntil = 0; v0.reshot = false;
    ripple(player.x,player.y,'#b9f6ff',22,160,.32,2.2);
  } else { player.dashTime = player.dashDur; player.dashCd = player.dashMax; }
  player.dashHit.clear(); player.facing = Math.atan2(dy, dx);
  ripple(player.x, player.y, '#8df6ff', 14, 190, 0.36, 2);
  burst(player.x, player.y, '#b7fbff', 10, 160, 0.45, 3.2, 'bubble');
  state.shake = Math.max(state.shake, 4);
  Sound.dash();
}

function switchWeapon(index) {
  if ((state.scene !== 'playing' && state.scene !== 'dive') || state.paused || state.divePaused) return;
  // 活海床：小鲸灵只带珠光铳，珊瑚刃已封存；Q / 换武键不再有作用。
  if (state.mode === 'dive') return;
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
  if (gunnerMode) { fireGunner(angle); return; }
  const n = 1 + player.stats.multishot;
  const spread = 0.15;
  const dmg = 13 * player.stats.damage * player.stats.ranged;
  const muzzle = art.ready ? 44 : 30;
  const confused = state.mode === 'dive' && player.confusionT > 0;
  for (let i = 0; i < n; i++) {
    const chaos = confused ? (rand(-1, 1) * .58 + Math.sin(player.confusionT * 9 + i * 2.1) * .13) : 0;
    const a = angle + (i - (n - 1) / 2) * spread + rand(-0.014, 0.014) + chaos;
    pBullets.push({
      x: player.x + Math.cos(angle) * muzzle + Math.cos(a + Math.PI / 2) * (i - (n - 1) / 2) * 5,
      y: player.y + Math.sin(angle) * muzzle + Math.sin(a + Math.PI / 2) * (i - (n - 1) / 2) * 5,
      vx: Math.cos(a) * 890, vy: Math.sin(a) * 890, r: 7.2, life: 0.95,
      damage: dmg, pierce: player.stats.pierce, hits: new Set(), angle: a, age: 0, dead: false,
      seed: rand(TAU), tint: i % 3 === 0 ? 1 : 0, harmless: confused, confused,
    });
  }
  const mx = player.x + Math.cos(angle) * (muzzle + 4), my = player.y + Math.sin(angle) * (muzzle + 4);
  burst(mx, my, '#d9fbff', 4, 115, 0.22, 2.2, 'spark');
  burst(mx, my, '#ffc6e0', 3, 86, .3, 2.0, 'bubble');
  ripple(mx, my, confused ? '#f1ff9b' : n > 1 ? '#ffd0e6' : '#9bf4ff', 7, 74, .24, 1.3);
  player.fireCd = 0.185 * player.stats.fireRate;
  Sound.shoot();
  state.shake = Math.max(state.shake, 1.1);
}

let gunnerShotSerial = 0;
function gunBaseDamage() {
  const lost = 1 - player.hp / Math.max(1, player.maxHp);
  return 18 * gunDamageMul() * (1 + .04 * Math.floor(Math.max(0,lost) * 10) * gunN('bloodheart')) * (gunN('thunder') ? 1.75 : 1);
}
function spawnGunnerProjectile(angle, damage, extra = {}) {
  const n = gunN, kind = extra.kind || 'main', v = player.v5.gun;
  const speed = 890 * (1 + .12*n('swift'));
  const muzzle = art.ready ? 44 : 30;
  const ox = extra.originX === undefined ? player.x + Math.cos(angle) * muzzle : extra.originX;
  const oy = extra.originY === undefined ? player.y + Math.sin(angle) * muzzle : extra.originY;
  pBullets.push({ x:ox, y:oy, vx:Math.cos(angle)*speed, vy:Math.sin(angle)*speed, r:kind==='echo'?6.4:kind==='sentinel'?5.6:7.2,
    life:(.95*(1+.10*n('swift')))*(extra.lifeMul||1), damage, baseSpeed:speed, kind, shotId:extra.shotId || '', hits:new Set(), pierceLeft:extra.pierce||0,
    bouncesLeft:extra.bounces||0, zhBouncePending:!!extra.zhBouncePending, chainHits:0, canCrit:extra.canCrit !== false, forcedCrit:!!extra.forcedCrit, angle, age:0, dead:false,
    seed:rand(TAU), tint:kind==='echo'?1:0, harmless:!!extra.harmless, confused:!!extra.harmless });
  return pBullets[pBullets.length - 1];
}
function fireGunner(angle) {
  const n = gunN, v = player.v5 || (player.v5 = {}), g = v.gun || (v.gun = {shots:0,sentinelT:0,rewindCd:0});
  g.shots += 1; const shotId = 'g' + g.shots;
  if (v.ringReady && n('tidering') > 0) { v.ringReady = false; v6TideRing(); }
  const after = (v.postDashT || 0) > 0;
  const back = after && !!v.reshot && n('back') > 0;
  if (back) v.reshot = false;
  const forced = back;
  let count = 1 + n('split') + n('mirror') + (back ? n('back') : 0);
  const spread = .14 * Math.pow(.88, n('focus'));
  const muzzle = art.ready ? 44 : 30;
  const base = gunBaseDamage();
  const confused = state.mode === 'dive' && player.confusionT > 0;
  const ka = n('kaleido');
  const zhe = n('zhemirror');
  const mainBounces = (zhe ? 1 : 0) + 2*ka;
  const mainPierce = n('pierce') + n('mirror');
  for (let i=0;i<count;i++) {
    const chaos = confused ? rand(-1,1)*.58 : 0;
    const a = angle + (i-(count-1)/2)*spread + rand(-.014,.014) + chaos;
    spawnGunnerProjectile(a, base, {kind:'main',shotId,pierce:mainPierce,bounces:mainBounces,zhBouncePending:zhe>0,canCrit:true,harmless:confused,forcedCrit:forced});
  }
  // 鲸歌每层追发一枚30%回声；余音只认每第8次主动射击，回声不吃分潮/千面/穿萤/折镜等弹药数量词条。
  let echoes = n('whale');
  for (let i=0;i<echoes;i++) { const chaos=confused?rand(-1,1)*.58:0; spawnGunnerProjectile(angle+(i-(echoes-1)/2)*.12+chaos, base*.30, {kind:'echo',shotId,bounces:2*ka+(n('whale')?0:0),zhBouncePending:false,canCrit:true,harmless:confused,forcedCrit:forced}); }
  if (n('echo8') && g.shots % 8 === 0) {
    const ratio = .40 + .20*(n('echo8')-1);
    const chaos=confused?rand(-1,1)*.58:0;
    spawnGunnerProjectile(angle+chaos, base*ratio, {kind:'echo',shotId,bounces:2*ka,canCrit:true,harmless:confused,forcedCrit:forced});
    addText(player.x,player.y-38,'余音追发','#ffe7ae',14);
  }
  const mx=player.x+Math.cos(angle)*(muzzle+4), my=player.y+Math.sin(angle)*(muzzle+4);
  burst(mx,my,n('whale')?'#ffe6a1':'#d9fbff',back?6:4,120,.24,2.2,'spark');
  ripple(mx,my,n('whale')?'#ffe6a1':'#9bf4ff',7,76,.24,1.3);
  player.fireCd = gunFireInterval(); Sound.shoot(); state.shake=Math.max(state.shake,back?1.8:1.1);
}
function v6TideRing() {
  const n = gunN; if (!n('tidering')) return;
  ripple(player.x, player.y, '#8ff2ff', 12, 222, .48, 2.8);
  for (const e of enemies.slice()) {
    if (e.dead || e.spawnT > .28 || Math.hypot(e.x-player.x,e.y-player.y) > 220) continue;
    const dmg = gunBaseDamage() * .35 * n('tidering');
    gunHitEnemy(e, dmg, 0, 0, {proc:true, canCrit:false, noWard:true, noStarfire:true});
    const ev = v5Enemy(e); if (ev.broken <= 0 && !e.dead) ev.daze += dmg * .45;
  }
}
function v6ProcessWakeTrails(dt) {
  const v = player.v5 || {}, n = gunN, list = v.wakeTrails || (v.wakeTrails = []);
  for (const w of list) {
    w.life -= dt;
    if (!w.next) w.next = state.runTime + .2;
    while (w.life > 0 && state.runTime >= w.next) {
      w.next += .5;
      const dmg = gunBaseDamage() * .25 * n('wake');
      for (const e of enemies.slice()) {
        if (e.dead || e.spawnT > .28 || Math.hypot(e.x-w.x,e.y-w.y) > e.r + 30) continue;
        gunHitEnemy(e, dmg, 0, 0, {proc:true, canCrit:false, noWard:true, noStarfire:true});
        const ev = v5Enemy(e); if (!e.dead && ev.broken <= 0) ev.daze += dmg * .45;
      }
      ripple(w.x, w.y, '#8defff', 4, 30, .3, 1.3);
    }
  }
  if (list.length) v.wakeTrails = list.filter(w => w.life > 0);
}
function updateGunExtras(dt) {
  const v = player.v5 || (player.v5 = {}), g = v.gun || (v.gun = {shots:0,sentinelT:0,rewindCd:0}), n = gunN;
  g.rewindCd = Math.max(0, (g.rewindCd || 0) - dt);
  const targets = enemies.filter(e => !e.dead && e.spawnT <= .28 && (e.aggro || state.mode !== 'dive'));
  if (n('cocoon') > 0) {
    v.cocoonT = (v.cocoonT || 0) + dt;
    if (!(v.cocoon > 0) && v.cocoonT >= 6) { v.cocoonT = 0; v.cocoon = player.maxHp * .12 * n('cocoon'); v.cocoonUntil = state.runTime + 5; addText(player.x, player.y - 38, '潮生之茧', '#b9f6ff', 13); }
  }
  if (v.cocoon > 0 && state.runTime >= (v.cocoonUntil || 0)) v.cocoon = 0;
  const sent = n('sentinel');
  if (sent > 0 && targets.length) {
    g.sentinelT = (g.sentinelT || 0) + dt;
    if (g.sentinelT >= 2.5) {
      g.sentinelT -= 2.5; g.autoSeq = (g.autoSeq || 0) + 1;
      const sorted = targets.slice().sort((a,b)=>Math.hypot(a.x-player.x,a.y-player.y)-Math.hypot(b.x-player.x,b.y-player.y));
      const extraT = n('thousandlights') > 0 ? n('thousandlights') : 0;
      const shots = sent + extraT;
      const ka = n('kaleido');
      for (let i=0;i<shots;i++) {
        const target = extraT > 0 ? sorted[i % sorted.length] : sorted[0];
        const a = Math.atan2(target.y-player.y,target.x-player.x) + (extraT > 0 ? rand(-.015,.015) : 0);
        const b = spawnGunnerProjectile(a, gunBaseDamage()*.40, {kind:'sentinel',shotId:'a'+g.autoSeq,pierce:n('pierce')+n('mirror'),bounces:2*ka+(n('zhemirror')?1:0),zhBouncePending:n('zhemirror')>0,canCrit:true});
        b.autoTarget = target.id;
      }
      addText(player.x,player.y-38,n('thousandlights')?'千灯守夜 · 分锁追发':'哨灯 · 自动追发','#ffe7ae',14); ripple(player.x,player.y,'#ffe7ae',16,110,.28,1.5);
    }
  } else if (g.sentinelT > 2.5) g.sentinelT = 2.5;
  v6ProcessWakeTrails(dt);
}
function updateGunnerBullets(dt) {
  const F = state.mode === 'dive' ? DIVE_WORLD : WORLD, K = CRAB_KIT, n = gunN;
  const fieldsOn = (state.scene === 'dive' || state.scene === 'playing') && enemies.some(e => crabActive(e));
  for (const b of pBullets) {
    if (b.dead) continue;
    b.age += dt; b.life -= dt;
    if (fieldsOn && !b.harmless) {
      for (const e of enemies) {
        if (!crabActive(e)) continue;
        const dx=b.x-e.x,dy=b.y-e.y,d=Math.hypot(dx,dy)||1;
        if (e.shieldT>0 && d<=K.pressure.radius) { const sp=Math.hypot(b.vx,b.vy)||1, ang=K.pressure.swirl*(e.phaseTwo?1.1:1)/Math.max(300,sp)*dt, c=Math.cos(ang), s=Math.sin(ang); const vx=b.vx*c-b.vy*s, vy=b.vx*s+b.vy*c; const damp=Math.exp(-K.pressure.bulletSlow*dt*.5); b.vx=vx*damp; b.vy=vy*damp; b.deflected=true; b.pressureBy=e.id; }
        if (e.shieldT>0 && d<=K.shield.radius) { const damp=Math.exp(-K.shield.bulletSlow*dt); b.vx*=damp; b.vy*=damp; }
      }
    }
    b.x += b.vx*dt; b.y += b.vy*dt;
    if (b.life<=0 || b.x<F.pad || b.x>F.w-F.pad || b.y<F.pad || b.y>F.h-F.pad) { b.dead=true; continue; }
    if (b.harmless) continue;
    let hitOne = null;
    for (const e of enemies) { if (e.dead || e.spawnT > .28 || b.hits.has(e.id)) continue; const rr=b.r+e.r; if (dist2(b.x,b.y,e.x,e.y) < rr*rr) { hitOne=e; break; } }
    if (!hitOne) continue;
    const e = hitOne; b.hits.add(e.id); const inv = 1/(Math.hypot(b.vx,b.vy)||1);
    burst(b.x,b.y,'#d2fdff',5,150,.25,2,'spark'); burst(b.x,b.y,b.kind==='echo'?'#ffc9e3':'#ffecc0',3,115,.3,2,'bubble');
    if (n('farsea') && !b.farPierceUsed && Math.hypot(e.x-player.x,e.y-player.y) > 320) { b.pierceLeft = (b.pierceLeft || 0) + 1; b.farPierceUsed = true; }
    const g0 = player.v5 || {}, gv = g0.gun || (g0.gun = {});
    if (n('returnshot') && (g0.afterDashUntil || 0) > state.runTime && !gv.returnShotUsed && b.kind !== 'return') {
      gv.returnShotUsed = true;
      const others = enemies.filter(o => !o.dead && o.id !== e.id && o.spawnT <= .28).sort((a,c)=>Math.hypot(a.x-e.x,a.y-e.y)-Math.hypot(c.x-e.x,c.y-e.y));
      const tgt = others[0] || e, ra = Math.atan2(tgt.y-player.y, tgt.x-player.x);
      const rb = spawnGunnerProjectile(ra, gunBaseDamage()*.25*n('returnshot'), {kind:'return', shotId:'r'+Math.floor(state.runTime*1000), canCrit:false, harmless:false});
      rb.harmless = false; rb.returnProc = true;
    }
    const ev = v5Enemy(e);
    const weakWidth = .43 * (hasAffix(e,'王冠·狂涛') && e.hp / Math.max(1,e.maxHp) < .5 ? 1.30 : 1);
    const hitWeak = Math.abs(angleDiff(b.angle, ev.weakAngle)) < weakWidth;
    const g = player.v5.gun;
    if ((b.kind==='main'||b.kind==='echo') && g.hitShot !== b.shotId) { g.hitShot = b.shotId; if (n('ret')>0) player.dashCd = Math.max(0, player.dashCd - .04*n('ret')); }
    gunHitEnemy(e, b.damage * (b.kind !== 'sentinel' || true ? (1) : 1), b.vx*inv*92, b.vy*inv*92, {shotId:b.shotId, kind:b.kind, travelAge:b.age, echo:b.kind==='echo', hitWeak: hitWeak && b.kind!=='sentinel', chainHits:b.chainHits||0, forcedCrit:b.forcedCrit, noStarfire:b.kind==='counter', proc:b.kind==='return', extraDamage:(e.v6Den||e.v6Role==='horner'||e.v6Role==='vice'||e.isBoss) ? (.30*n('denbreak') + .20*n('warbanner')) : 0});
    if (b.pierceLeft > 0) { b.pierceLeft -= 1; b.chainHits = (b.chainHits || 0) + 1; continue; }
    if (b.bouncesLeft > 0) {
      const next = enemies.filter(x=>!x.dead && !b.hits.has(x.id) && Math.hypot(x.x-b.x,x.y-b.y)<=320).sort((a,c)=>Math.hypot(a.x-b.x,a.y-b.y)-Math.hypot(c.x-b.x,c.y-b.y))[0];
      if (next) { b.bouncesLeft -= 1; const factor = b.zhBouncePending ? .60 : .70; b.zhBouncePending=false; b.damage *= factor; b.chainHits=0; const na=Math.atan2(next.y-b.y,next.x-b.x), speed=Math.hypot(b.vx,b.vy)||b.baseSpeed; b.vx=Math.cos(na)*speed; b.vy=Math.sin(na)*speed; b.angle=na; b.life=Math.max(b.life,.28); continue; }
    }
    b.dead = true;
  }
  pBullets = pBullets.filter(b => !b.dead);
}

function useWhaleSong() {
  if (!gunnerMode || state.scene !== 'dive' || state.divePaused || player.hp <= 0) return false;
  const v = player.v5 || (player.v5 = {}), rc = v.raceCd || (v.raceCd = {song:0, spout:0});
  if ((rc.song || 0) > 0) { addText(player.x, player.y - 34, `白鲸之歌 ${rc.song.toFixed(1)}s`, '#9defff', 13); return false; }
  rc.song = 12;
  ripple(player.x, player.y, '#b7f5ff', 18, 430, .8, 3.2);
  ripple(player.x, player.y, '#78dcff', 8, 310, .56, 2.3);
  Sound.sonar?.(); let affected = 0;
  for (const e of enemies) {
    if (e.dead || e.spawnT > .28 || !e.aggro || Math.hypot(e.x-player.x,e.y-player.y) > 420) continue;
    const ev = v5Enemy(e), half = (e.isBoss || e.elite) ? .5 : 1;
    if (ev.broken <= 0) ev.daze = Math.min(ev.dazeMax, ev.daze + ev.dazeMax * .20 * half);
    ev.slowUntil = Math.max(ev.slowUntil || 0, state.runTime + 3); ev.slowPct = Math.max(ev.slowPct || 0, .25 * half); affected++;
    addText(e.x, e.y - e.r - 22, half < 1 ? '潮歌·半效' : '潮歌', '#9defff', 13);
  }
  addText(player.x, player.y - 44, affected ? `白鲸之歌 · 震慑 ${affected}` : '白鲸之歌', '#baf5ff', 15);
  return true;
}
function useWhaleSpout() {
  if (!gunnerMode || state.scene !== 'dive' || state.divePaused || player.hp <= 0) return false;
  const v = player.v5 || (player.v5 = {}), rc = v.raceCd || (v.raceCd = {song:0, spout:0});
  if ((rc.spout || 0) > 0) { addText(player.x, player.y - 34, `喷潮 ${rc.spout.toFixed(1)}s`, '#9bf2ff', 13); return false; }
  rc.spout = 16; player.invuln = Math.max(player.invuln || 0, .18);
  ripple(player.x, player.y, '#d4fbff', 16, 186, .45, 3); burst(player.x, player.y, '#c4f7ff', 20, 220, .46, 2.8, 'bubble');
  let cleared = 0;
  for (const b of eBullets) { if (!b.dead && Math.hypot(b.x-player.x,b.y-player.y) <= 180) { b.dead = true; cleared++; } }
  for (const e of enemies) {
    if (e.dead || e.spawnT > .28 || !e.aggro) continue;
    const dx = e.x-player.x, dy = e.y-player.y, d = Math.hypot(dx,dy); if (d > 180) continue;
    const ev = v5Enemy(e), half = (e.isBoss || e.elite) ? .5 : 1;
    if (ev.broken <= 0) ev.daze = Math.min(ev.dazeMax, ev.daze + ev.dazeMax * .15 * half);
    if (!e.isBoss) { const push = 540 * (e.elite ? .5 : 1); e.kx = (e.kx||0) + dx / Math.max(1,d) * push; e.ky = (e.ky||0) + dy / Math.max(1,d) * push; }
    addText(e.x, e.y - e.r - 22, e.isBoss ? '潮涌不退' : half < 1 ? '弹开·半效' : '弹开', '#c9f9ff', 13);
  }
  addText(player.x, player.y - 44, `喷潮 · 清弹 ${cleared}`, '#d6fbff', 15);
  return true;
}
function updatePlayer(dt) {
  const inDive = state.mode === 'dive' && state.scene === 'dive';
  if (inDive || state.scene === 'playing') {
    updatePlayerStatus(dt);
    if (player.hp <= 0 || state.scene !== 'dive' && state.scene !== 'playing') return;
  }
  const field = crabFieldAt(player.x, player.y);
  const actionDt = dt * field.skill;
  player.attackCd = Math.max(0, player.attackCd - actionDt);
  player.fireCd = Math.max(0, player.fireCd - actionDt);
  player.dashCd = Math.max(0, player.dashCd - actionDt);
  player.invuln = Math.max(0, player.invuln - dt);
  if (gunnerMode && player.v5) {
    const v = player.v5;
    v.postDashT = Math.max(0, (v.postDashT || 0) - dt);
    if (v.postDashT <= 0) v.reshot = false;
    if ((player.dashTime || 0) <= 0 && player.moving && gunN('walk') > 0) player.dashCd = Math.max(0, player.dashCd - actionDt * .10 * gunN('walk'));
    if (v.raceCd) { v.raceCd.song = Math.max(0, (v.raceCd.song || 0) - dt); v.raceCd.spout = Math.max(0, (v.raceCd.spout || 0) - dt); }
    if (!player.moving) { if (!v.stillSince) v.stillSince = state.runTime; } else v.stillSince = 0;
    if (v.gun && v.gun.beats && state.runTime - (v.gun.lastBeatHit || 0) > 3) v.gun.beats = 0;
    if (v.monsterHealthT > 0) v.monsterHealthT = Math.max(0, v.monsterHealthT - dt);
    updateGunExtras(dt);
  }
  player.hurtFlash = Math.max(0, player.hurtFlash - dt);
  player.hitFlash = Math.max(0, player.hitFlash - dt);
  for (const t of player.trail) t.life -= dt;
  player.trail = player.trail.filter(t => t.life > 0);
  if (inDive) {
    if (player.biteT > 0) {
      // 被咬住：无法游动、闪避或开火；只有连续挣扎能提前脱身，否则等 5 秒束缚结束。
      player.moving = false; player.dashTime = 0;
      const captor = enemies.find(e => !e.dead && e.id === player.biteSourceId);
      if (captor) player.facing = Math.atan2(captor.y - player.y, captor.x - player.x);
      return;
    }
  }
  if (player.grabT > 0) {
    // 大钳拖拽的弧线由 updateCrabGrabMotion 驱动；期间连闪避/普通移动都被夺走。
    player.dashTime = 0; player.dashCd = Math.max(player.dashCd, .22);
    return;
  }
  if (player.stunT > 0) {
    // 岩刺震晕：还能艰难挪动一点，但挥刃、开铳、闪避都停摆。
    player.moving = false; player.dashTime = 0;
    return;
  }
  if (field.gravity && field.source) {
    const gx = field.source.x - player.x, gy = field.source.y - player.y, gd = Math.hypot(gx, gy) || 1;
    const pull = CRAB_KIT.shield.pull * dt * clamp(gd / 110, .25, 1);
    player.x += gx / gd * pull; player.y += gy / gd * pull;
  }

  if (player.dashTime > 0) {
    const progress = 1 - player.dashTime / player.dashDur;
    const dashSpeed = (980 - progress * 160) * (gunnerMode ? 1 + .08*gunN('ripple') : 1);
    player.x += player.dashDirX * dashSpeed * dt;
    player.y += player.dashDirY * dashSpeed * dt;
    player.trail.push({ x: player.x, y: player.y, facing: player.facing, frame: art.frame, life: 0.22, maxLife: 0.22 });
    if (gunnerMode && gunN('wake') > 0) { const vv = player.v5 || (player.v5 = {}); vv.wakeTrails = vv.wakeTrails || []; vv.wakeTrails.push({ x:player.x, y:player.y, life:2.5, next:0 }); }
    if (Math.random() < dt * 55) emitTrail(player.x, player.y, -player.dashDirX * 220, -player.dashDirY * 220);
    player.moving = false;
    if (player.stats.dashDamage > 0 || gunnerMode) {
      for (const e of enemies) {
        if (e.dead || e.spawnT > 0.25 || player.dashHit.has(e.id)) continue;
        if (dist2(e.x, e.y, player.x, player.y) < (player.r + e.r + 12) ** 2) {
          player.dashHit.add(e.id);
          if (gunnerMode) {
            const ev = v5Enemy(e); ev.bandUntil = state.runTime + 4;
            const dashPower = 26 * gunN('wave') + 30 * gunN('whirl');
            if (dashPower > 0) gunHitEnemy(e, dashPower * gunDamageMul(), player.dashDirX * 110, player.dashDirY * 110, {isDash:true, canCrit:false, shotId:'d'+((player.v5.gun.shots||0))});
          } else damageEnemy(e, player.stats.dashDamage, player.dashDirX * 110, player.dashDirY * 110);
        }
      }
    }
    player.dashTime -= dt;
    if (player.dashTime <= 0) {
      player.dashTime = 0;
      if (gunnerMode) {
        const v = player.v5 || (player.v5 = {});
        v.postDashT = .8; v.afterDashUntil = state.runTime + .8; v.reshot = true; v.returnShotUsed = false;
        if (gunN('retwave') > 0) healPlayer(3 * gunN('retwave'), true);
        v.dodgeCount = (v.dodgeCount || 0) + 1;
        if (gunN('tidering') > 0 && v.dodgeCount >= 2) { v.dodgeCount -= 2; v.ringReady = true; addText(player.x, player.y - 38, '潮环待发', '#aef6ff', 13); }
        const tread = .02 * gunN('tread');
        if (tread > 0) player.invuln = Math.max(player.invuln || 0, tread);
      }
    }
  } else {
    const mv = getMoveVector();
    player.moving = mv.len > 0.06;
    if (player.moving) {
      let moveMul = player.speed * field.move;
      if (gunnerMode) { const v = player.v5 || {}; if ((v.afterDashUntil || 0) > state.runTime) moveMul *= 1 + .10*gunN('tail'); if ((v.hurtUntil || 0) > state.runTime) moveMul *= 1 + .15*gunN('grit'); if ((v.playerSlowUntil || 0) > state.runTime) moveMul *= 1 - (v.playerSlowPct || .15); }
      player.x += mv.x * moveMul * dt;
      player.y += mv.y * moveMul * dt;
      if (Math.random() < dt * 8) emitTrail(player.x + rand(-10, 10), player.y + rand(-8, 12), -mv.x * 45, -mv.y * 45);
      if (art.ready && Math.random() < dt * 22) {
        // 尾鳍扫出的细碎气泡拖在身后，让游动的方向感更明显。
        const backX = player.x - Math.cos(player.facing) * rand(24, 50);
        const backY = player.y - Math.sin(player.facing) * rand(24, 50) + rand(-10, 10);
        emitTrail(backX, backY, -mv.x * 120, -mv.y * 90);
      }
    }
    player.facing = getAimAngle(mv);
    const attacking = input.mouseDown || input.keyAttack || input.touchAttack;
    if (attacking) {
      if (state.mode === 'dive') { if (player.fireCd <= 0) fireRanged(player.facing); }
      else if (player.weapon === 0) { if (player.attackCd <= 0) doMelee(player.facing); }
      else if (player.fireCd <= 0) fireRanged(player.facing);
    }
  }
  if (state.mode === 'dive' && state.scene === 'dive') {
    player.x = clamp(player.x, DIVE_WORLD.pad, DIVE_WORLD.w - DIVE_WORLD.pad);
    player.y = clamp(player.y, DIVE_WORLD.pad, DIVE_WORLD.h - DIVE_WORLD.pad);
  } else {
    player.x = clamp(player.x, WORLD.pad + 8, WORLD.w - WORLD.pad - 8);
    player.y = clamp(player.y, WORLD.pad + 8, WORLD.h - WORLD.pad - 8);
  }
}

/* ───────────────────────────── 敌方弹幕与 AI ───────────────────────────── */
function spawnEnemyBullet(x, y, angle, speed, damage, type = 'ink', r = 8, color = '#c499ff', variant = 'big', ownerId = null) {
  eBullets.push({
    x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, r, damage, type, color, variant,
    age: 0, life: 6.5, dead: false, spin: rand(TAU), ownerId,
  });
}

function moveEnemy(e, angle, speed, dt) {
  if (gunnerMode && e.v5) {
    const ev = e.v5;
    if ((ev.slowUntil || 0) > state.runTime) speed *= Math.max(.45, 1 - Math.min(.50, ev.slowPct || 0));
    if (ev.broken > 0) speed *= e.isBoss ? .62 : .48;
    if (hasAffix(e,'怒潮') && e.hp / e.maxHp < .5) speed *= 1.20;
  }
  e.x += Math.cos(angle) * speed * dt;
  e.y += Math.sin(angle) * speed * dt;
}

function advanceEnemyGait(e, x0, y0, dt) {
  // 只把 AI 真正走出来的位移记进步态：被墙挡住或原地蓄力时不空踩。
  const stepRatio = dt > 0 ? clamp(Math.hypot(e.x - x0, e.y - y0) / Math.max(.001, e.speed * dt), 0, 1) : 0;
  e.moveBlend += (stepRatio - (e.moveBlend || 0)) * (1 - Math.exp(-dt * 11));
  const gaitCadence = { oyster: 9.6, shrimp: 16, jelly: 7.2, angler: 6.4, crab: 5.6 }[e.type] || 8;
  e.gaitPhase = ((e.gaitPhase || 0) + dt * gaitCadence * (.38 + .62 * stepRatio)) % TAU;
}

function shrimpLungeHit(e, phase, x0, y0) {
  // 一次去程、一次回程：各用扫掠线段判一次，已经命中过的半程不重复扣血。
  const flag = phase === 'out' ? 'lungeHitOut' : 'lungeHitBack';
  if (e[flag] || e.dead || player.hp <= 0) return false;
  const hitR = e.r + player.r + SHRIMP_LUNGE.hitPad;
  if (distToSegmentSq(player.x, player.y, x0, y0, e.x, e.y) > hitR * hitR) return false;
  const source = 'shrimp-' + phase + ':' + e.id;
  const landed = hurtPlayer(e.damage, e.x, e.y, phase === 'out'
    ? { source, attacker: e }
    : { source, breakGraceFrom: 'shrimp-out:' + e.id });
  if (!landed) return false;
  e[flag] = true;
  burst(player.x, player.y, phase === 'out' ? '#ffd5a6' : '#bfeeff', 7, 138, .24, 2.3, 'spark');
  ripple(player.x, player.y, phase === 'out' ? '#ffbe94' : '#b5eaff', 9, 58, .22, 1.8);
  return true;
}

/* ───────────── 灯鮟鱇 · 精英的灯饵与咬合 ───────────── */
function syncAnglerLamp(e) {
  if (!ANGLER_ART || !aart.ready) { e.lampX = e.x + Math.cos(e.facing) * e.r; e.lampY = e.y + Math.sin(e.facing) * e.r; return; }
  const anchor = ANGLER_ART.sprites.swim0.anchor, sc = ANGLER_ART.display.scale;
  let lx = (ANGLER_ART.lure[0] - anchor[0]) * sc, ly = (ANGLER_ART.lure[1] - anchor[1]) * sc;
  if (e.artKey === 'angler-dash') { lx *= 1.22; ly *= .84; }
  const cf = Math.cos(e.facing), sf = Math.sin(e.facing);
  e.lampX = e.x + lx * cf - ly * sf; e.lampY = e.y + lx * sf + ly * cf;
}
function triggerAnglerChaos(e) {
  const K = ANGLER_KIT;
  e.lampFlashT = K.lampFlash; e.lampCd = rand(K.lampCdMin, K.lampCdMax); e.lampWarnT = 0;
  ripple(e.lampX, e.lampY, '#f2ff8b', 16, K.chaosRadius, .68, 3.4);
  ripple(e.lampX, e.lampY, '#b7ffb3', 6, K.chaosRadius * .62, .46, 2.2);
  burst(e.lampX, e.lampY, '#f4ff9e', 22, 250, .62, 3, 'spark');
  Sound.lampChaos();
  if (dist2(e.lampX, e.lampY, player.x, player.y) <= K.chaosRadius * K.chaosRadius && player.hp > 0) {
    player.confusionT = K.confusionTime;
    showToast('灯饵乱了心神 · 珠光弹会偏离准星，先挪出光圈再开火');
  }
}
function startAnglerBite(e,dx,dy,d) {
  const K = ANGLER_KIT;
  e.biteWarnT = K.biteWarn; e.biteConnected = false; e.facing = Math.atan2(dy, dx);
  ripple(e.x, e.y, '#ffbd7e', e.r * .6, e.r + 54, .34, 2.3);
  Sound.lashWind();
}
function attemptPlayerStruggle() {
  if (state.mode !== 'dive' || state.scene !== 'dive' || player.biteT <= 0) return false;
  player.biteMash = (player.biteMash || 0) + 1;
  const atk = enemies.find(e => !e.dead && e.id === player.biteSourceId);
  if (atk) {
    const p = player.biteMash / player.biteNeed;
    ripple(atk.x + Math.cos(atk.facing) * atk.r, atk.y + Math.sin(atk.facing) * atk.r, '#ffd48c', 8 + p * 9, 28 + p * 34, .2, 2.1);
    burst(atk.x + Math.cos(atk.facing) * atk.r * .8, atk.y + Math.sin(atk.facing) * atk.r * .8, '#ffeeae', 2 + Math.round(p * 3), 96, .22, 2, 'spark');
  }
  Sound.struggle();
  if (player.biteMash < player.biteNeed) return false;
  player.biteT = 0; player.biteMash = 0; player.bleedTick = Math.max(player.bleedTick || 0, .16);
  player.invuln = Math.max(player.invuln, .48);
  if (atk) { atk.biteCd = Math.max(atk.biteCd || 0, ANGLER_KIT.biteRest); atk.biteWarnT = 0; }
  ripple(player.x, player.y, '#bfefff', 12, 72, .32, 2.4);
  showToast('挣脱！灯鮟鱇的流血还在，趁现在离开它的灯下');
  return true;
}
function updateAnglerAI(e, dt, dx, dy, d, toP) {
  const K = ANGLER_KIT;
  e.lampCd = Math.max(0, e.lampCd - dt);
  e.biteCd = Math.max(0, e.biteCd - dt);
  e.lampFlashT = Math.max(0, e.lampFlashT - dt);
  e.artKey = null;
  if (player.biteT > 0 && player.biteSourceId === e.id) {
    // 咬住时身体原地绷紧、灯饵急促闪烁；玩家由状态更新钉在嘴前，仍可挣扎。
    e.biteConnected = true; e.facing = toP; e.mode = 'biteHold'; e.artKey = 'angler-dash';
    if (Math.random() < dt * 20) emitTrail(e.lampX + rand(-4, 4), e.lampY + rand(-4, 4), rand(-12, 12), -rand(12, 30));
    return;
  }
  if (e.mode === 'biteHold') { e.mode = 'idle'; e.biteConnected = false; }
  if (e.biteWarnT > 0) {
    // 张口前缩身：尾鳍与灯杆往后拉、金牙前探，给玩家半个呼吸的走位窗口。
    e.mode = 'biteWarn'; e.biteWarnT = Math.max(0, e.biteWarnT - dt); e.facing = toP;
    if (Math.random() < dt * 26) emitTrail(e.x + rand(-e.r, e.r) * .7, e.y + rand(-e.r, e.r) * .7, -Math.cos(toP) * 45, -Math.sin(toP) * 45);
    if (e.biteWarnT <= 0) {
      e.mode = 'idle';
      const inDive = state.mode === 'dive' && state.scene === 'dive';
      if (d <= K.biteTrigger + K.bitePad && player.dashTime <= 0 && player.hp > 0 && inDive) {
        const hold = Math.max(12, Math.min(d, e.r + player.r * .3));
        player.x = clamp(e.x + dx / d * hold, DIVE_WORLD.pad, DIVE_WORLD.w - DIVE_WORLD.pad);
        player.y = clamp(e.y + dy / d * hold, DIVE_WORLD.pad, DIVE_WORLD.h - DIVE_WORLD.pad);
        player.biteT = K.biteHold; player.biteMax = K.biteHold; player.biteMash = 0; player.biteNeed = K.strugglePresses;
        player.biteTick = K.biteTick; player.biteSourceId = e.id; player.biteRaw = e.damage; player.biteConnected = true;
        player.bleedRaw = Math.max(e.damage, player.bleedRaw || 0); player.bleedSourceId = e.id; player.bleedT = K.bleedDuration; player.bleedTick = .08;
        player.invulnSource = 'bite:' + e.id;
        e.biteConnected = true; e.mode = 'biteHold'; e.artKey = 'angler-dash';
        hurtPlayer(e.damage, e.x, e.y, { source: 'bite:' + e.id, grab: true, attacker: e });
        if (player.hp > 0) { Sound.bite(); showToast('被灯鮟鱇咬住了！连续点按 空格 / 闪避键 挣脱，否则被困 5 秒并持续流血'); }
      } else {
        e.biteCd = Math.max(e.biteCd, K.biteRest);
        ripple(e.x + Math.cos(toP) * e.r, e.y + Math.sin(toP) * e.r, '#ffd894', 10, 52, .28, 2.1);
      }
    }
    return;
  }
  if (e.lampWarnT > 0) {
    e.mode = 'lampWarn'; e.lampWarnT = Math.max(0, e.lampWarnT - dt); e.facing = toP;
    if (Math.random() < dt * 20) emitTrail(e.lampX + rand(-4, 4), e.lampY + rand(-4, 4), 0, -rand(10, 28));
    if (e.lampWarnT <= 0) triggerAnglerChaos(e);
    return;
  }
  e.mode = 'idle'; e.facing = toP;
  // 先逼近到灯照范围之内，再绕着玩家侧游；绕游只是出手之间的走位，不是脱战。
  const strafe = toP + Math.PI / 2 * e.strafeDir;
  if (d > K.orbitRadius + K.orbitBand) moveEnemy(e, toP + Math.sin(e.age * 2.3) * .24, e.speed, dt);
  else if (d < K.orbitRadius - K.orbitBand) moveEnemy(e, toP + Math.PI * .62 * e.strafeDir, e.speed * .52, dt);
  else {
    // 绕圈时缓缓靠回灯环：太远会滑进灯照边缘，太近则向外让开。
    const drift = clamp((K.orbitRadius - d) / K.orbitBand, -1, 1);
    moveEnemy(e, strafe + drift * .55 * e.strafeDir, e.speed * .72, dt);
  }
  // 噬咬在预警时就锁住方向；给嘴够得着的预警余量，脱战只靠玩家自己走出巨口。
  if (e.biteCd <= 0 && d <= K.biteTrigger + K.bitePad && player.biteT <= 0 && player.dashTime <= 0) {
    startAnglerBite(e, dx, dy, d);
  } else if (e.lampCd <= 0 && d <= K.chaosRadius) {
    e.lampWarnT = K.lampWarn; e.mode = 'lampWarn';
    ripple(e.lampX, e.lampY, '#f4ff98', 8, 68, .35, 2.3);
    Sound.lampCharge();
  }
}

/** 潮号手与暗潮旗手是独立敌怪：保持中距离，用号螺/旗杆蓄力扇射出可闪避的潮音弹。 */
function updateHeraldAI(e, dt, dx, dy, d, toP) {
  const isVice = e.type === 'vice';
  const key = isVice ? 'bannerCd' : 'hornCd';
  if (!Number.isFinite(e[key])) e[key] = isVice ? rand(1.3, 2.1) : rand(1.2, 2.0);
  e[key] = Math.max(0, e[key] - dt);
  e.facing = toP;
  if ((e.heraldWindT || 0) > 0) {
    e.heraldWindT = Math.max(0, e.heraldWindT - dt);
    e.facing = e.heraldAim ?? toP;
    if (Math.random() < dt * 26) emitTrail(e.x + Math.cos(e.facing) * e.r * .7, e.y + Math.sin(e.facing) * e.r * .7, Math.cos(e.facing) * 45, Math.sin(e.facing) * 45);
    if (e.heraldWindT <= 0) {
      const mode = e.heraldMode || (isVice ? 'vice' : 'horner');
      const aim = e.heraldAim ?? toP;
      const vc = mode === 'vice';
      const offsets = vc ? [-.44, -.22, 0, .22, .44] : [-.27, 0, .27];
      for (const off of offsets) {
        spawnEnemyBullet(e.x + Math.cos(aim + off) * e.r * .8, e.y + Math.sin(aim + off) * e.r * .8, aim + off, vc ? 238 : 208, e.damage * (vc ? .72 : .82), 'note', vc ? 8 : 7, vc ? '#8fe5ff' : '#ffd58e', 'note', e.id);
      }
      burst(e.x + Math.cos(aim) * e.r, e.y + Math.sin(aim) * e.r, vc ? '#a8edff' : '#ffe4a8', 8, 130, .34, 2.3, 'spark');
      ripple(e.x, e.y, vc ? '#8fe5ff' : '#ffd58e', e.r * .6, 86, .3, 2);
      Sound.enemyShoot();
    }
    return;
  }
  let moveAngle;
  if (d < 168) moveAngle = toP + Math.PI + Math.sin(e.age * 1.6 + e.id) * .32;
  else if (d > 390) moveAngle = toP + Math.sin(e.age * 1.7 + e.id) * .24;
  else moveAngle = toP + Math.PI / 2 * e.strafeDir;
  moveEnemy(e, moveAngle, e.speed * (d > 390 ? .9 : .68), dt);
  if (e[key] <= 0 && d < 780) {
    e.heraldWindT = .32; e.heraldAim = toP; e.heraldMode = isVice ? 'vice' : 'horner';
    e[key] = isVice ? rand(1.85, 2.45) : rand(2.25, 2.95);
    ripple(e.x, e.y, isVice ? '#8fe5ff' : '#ffd58e', 8, e.r + 28, .28, 2.2);
  }
}

function updateEnemies(dt) {
  for (const e of [...enemies]) {
    if (e.dead) continue;
    e.hitFlash = Math.max(0, e.hitFlash - dt);
    e.contactCd = Math.max(0, e.contactCd - dt);
    e.age += dt;
    e.jellyCastT = Math.max(0, (e.jellyCastT || 0) - dt);
    if (e.v6Den) {
      // 潮穴是据点实体而非临时特效：惊醒计时会自然退去，只有首次苏醒才短暂荡一圈涟漪。
      if (e.alertT > 0) e.alertT = Math.max(0, e.alertT - dt);
      if (e.spawnT > 0 && e.spawnT < 900) e.spawnT = Math.max(0, e.spawnT - dt);
      continue;
    }
    if (e.spawnT > 0) { e.spawnT -= dt; continue; }
    // 疾袭：出手与攻击间隔 -20%；王冠·狂涛半血后攻击频率 +25%。只加快攻击计时，不改变预警给玩家的读秒。
    if (gunnerMode && e.aggro) {
      let haste = e.v6Haste ? 1 / e.v6Haste : 1;
      if (e.v6CrownRage && e.hp / Math.max(1, e.maxHp) < .5) haste *= 1.25;
      if (haste > 1) for (const key of ['lashCd','lungeCd','shootCd','lampCd','biteCd','slamCd','gripCd','shieldCd','hornCd','bannerCd']) {
        if (typeof e[key] === 'number' && e[key] > 0) e[key] = Math.max(0, e[key] - dt * (haste - 1));
      }
    }
    if (gunnerMode) {
      const ev = v5Enemy(e);
      ev.weakAngle = (ev.weakAngle + dt * (e.isBoss ? .38 : e.elite ? .62 : .9)) % TAU;
      ev.broken = Math.max(0, ev.broken - dt);
      if (ev.broken > 0) ev.daze = Math.max(0, ev.daze - dt * 5);
      if (hasAffix(e,'再生') && ev.broken <= 0 && e.hp > 0 && e.hp < e.maxHp && (state.runTime || 0) - (ev.lastHitT || 0) > 2.5) {
        e.hp = Math.min(e.maxHp, e.hp + e.maxHp * .024 * dt);
      }
      if ((ev.burnUntil || 0) > state.runTime && (ev.burnDps || 0) > 0) {
        if (!ev.burnNext) ev.burnNext = state.runTime;
        if (state.runTime >= ev.burnNext) { ev.burnNext = state.runTime + .5; const bd = Math.max(1, Math.round(ev.burnDps * .5)); e.hp -= bd; if (e.hp <= 0) { e.dead = false; e.hp = 0; gunHitEnemy(e, 0, 0, 0, {proc:true, canCrit:false, noWard:true}); if (!e.dead) killEnemy(e); } else addText(e.x + rand(-6,6), e.y - e.r - 8, bd, '#ffb35f', 12); }
      }
      // 普通/精锐的潮盾：未破时不再计时，破了后每 8 秒重新凝一层。
      if (hasAffix(e,'潮盾')) {
        ev.v6ShieldMax = ev.v6ShieldMax || Math.max(1, Math.round(e.maxHp * .15));
        if ((ev.v6Shield || 0) <= 0) {
          ev.v6ShieldCd = Math.max(0, (ev.v6ShieldCd ?? 8) - dt);
          if (ev.v6ShieldCd <= 0) {
            ev.v6Shield = Math.round(e.maxHp * .15); ev.v6ShieldCd = 8;
            addText(e.x, e.y - e.r - 34, '潮盾凝成', '#9be4ff', 13); ripple(e.x, e.y, '#8edcff', e.r * .8, 150, .4, 2);
          }
        }
      }
      // 王冠·唤潮：每 25 秒召来 2 只无词条幼体，场上最多 4 只。
      if (e.isBoss && hasAffix(e,'王冠·唤潮')) {
        e.v6CrownSummonCd = Math.max(0, (e.v6CrownSummonCd ?? 25) - dt);
        if (e.v6CrownSummonCd <= 0) {
          const kids = enemies.filter(x => !x.dead && x.v6CrownMinion);
          if (kids.length < 4) {
            for (let i = 0; i < Math.min(2, 4 - kids.length); i++) {
              const a = rand(TAU), m = makeEnemy('jelly', e.x + Math.cos(a) * (e.r + 64), e.y + Math.sin(a) * (e.r + 64), false);
              m.affixes = []; m.affix = ''; m.v5 = null; m.v6CrownMinion = true; m.spawnT = .6; m.diveSiteId = e.diveSiteId; m.diveRole = 'minion'; m.aggro = true;
              enemies.push(m);
            }
            addText(e.x, e.y - e.r - 46, '王冠·唤潮 · 幼体现身', '#d2adff', 16); ripple(e.x, e.y, '#d3afff', e.r, 190, .5, 2.2);
          }
          e.v6CrownSummonCd = 25;
        }
      }
    }
    // knockback
    e.x += e.kx * dt; e.y += e.ky * dt;
    const kd = Math.exp(-8 * dt); e.kx *= kd; e.ky *= kd;
    const gaitX0 = e.x, gaitY0 = e.y;
    const dx = player.x - e.x, dy = player.y - e.y, d = Math.hypot(dx, dy) || 1;
    const toP = Math.atan2(dy, dx);
    let moveAngle = toP, moveSpeed = e.speed;

    // ── 活海床：没被声呐或攻击惊动的据点只在自己的潮印周围洄游。
    // 玩家即使从它身边游过，它也保持沉睡：不会隔空锁定、不会甩鞭、不会接触伤害。
    if (state.mode === 'dive' && state.scene === 'dive' && (e.diveSiteId != null || e.v6FreeGroup != null)) {
      const edge = DIVE_WORLD.pad + Math.max(0, e.r - 20);
      if (e.aggro && e.alertT > 0) {
        // 惊动后的短暂昂首/摆鳍：身体停在原地，让玩家看清是哪一群醒了，随后才全速追来。
        e.alertT = Math.max(0, e.alertT - dt);
        e.facing = toP;
        if (Math.random() < dt * 18) emitTrail(e.x + rand(-e.r * .4, e.r * .4), e.y - e.r * .4, rand(-22, 22), -rand(20, 58));
        e.x = clamp(e.x, edge, DIVE_WORLD.w - edge); e.y = clamp(e.y, edge, DIVE_WORLD.h - edge);
        advanceEnemyGait(e, gaitX0, gaitY0, dt);
        continue;
      }
      if (!e.aggro) {
        // 不需要 wakeR：靠近、擦肩都不会自动惊醒，只有声呐回波或落在它身上的伤害会。
        if (!e.isBoss) {
          e.patrolAng = (e.patrolAng || 0) + dt * (e.diveRole === 'elite' ? .34 : .46);
          const orbitAng = e.patrolAng + (e.v6PatrolOffset || 0);
          const tx = e.patrolHomeX + Math.cos(orbitAng) * e.patrolR;
          const ty = e.patrolHomeY + Math.sin(orbitAng) * e.patrolR * .64;
          const ax = tx - e.x, ay = ty - e.y, ad = Math.hypot(ax, ay) || 1;
          if (ad > 4) {
            e.facing = Math.atan2(ay, ax);
            moveEnemy(e, e.facing, Math.min(e.speed * (e.diveRole === 'elite' ? .25 : .31), ad / Math.max(dt, .0001)), dt);
          }
        }
        e.x = clamp(e.x, edge, DIVE_WORLD.w - edge);
        e.y = clamp(e.y, edge, DIVE_WORLD.h - edge);
        advanceEnemyGait(e, gaitX0, gaitY0, dt);
        continue;
      }
    }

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
                if (hurtPlayer(e.damage, world[i + 1][0], world[i + 1][1], { attacker: e })) {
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
      const L = SHRIMP_LUNGE;
      const mode = e.mode || 'idle';
      if (mode === 'lungeTele') {
        e.stateT = Math.max(0, e.stateT - dt);
        e.facing = Math.atan2(e.lungeDirY, e.lungeDirX);
        // 蓄势时枪尖轻颤，双钳把重心压低；不移动，路线一直亮着。
        if (Math.random() < dt * 15) emitTrail(e.x + rand(-14, 14), e.y + rand(-7, 9), rand(-15, 15), -rand(12, 32));
        if (e.stateT <= 0) {
          e.mode = 'lungeOut'; e.stateT = L.outDur; e.lungeHitOut = false; e.lungeHitBack = false;
          Sound.dash();
          ripple(e.x, e.y, '#ffc292', e.r * .8, 118, .28, 2);
        }
      } else if (mode === 'lungeOut') {
        const x0 = e.x, y0 = e.y;
        e.stateT = Math.max(0, e.stateT - dt);
        const k = clamp(1 - e.stateT / L.outDur, 0, 1);
        e.x = lerp(e.lungeOriginX, e.lungeEndX, k); e.y = lerp(e.lungeOriginY, e.lungeEndY, k);
        e.facing = Math.atan2(e.lungeDirY, e.lungeDirX);
        shrimpLungeHit(e, 'out', x0, y0);
        if (Math.random() < dt * 58) emitTrail(e.x - e.lungeDirX * e.r + rand(-5, 5), e.y - e.lungeDirY * e.r + rand(-6, 6), -e.lungeDirX * 135 + rand(-25, 25), -e.lungeDirY * 135 + rand(-25, 25));
        if (e.stateT <= 0) {
          e.x = e.lungeEndX; e.y = e.lungeEndY; e.mode = 'lungeHold'; e.stateT = L.hold;
          ripple(e.x, e.y, '#ffd5ac', 8, 72, .22, 1.8);
        }
      } else if (mode === 'lungeHold') {
        e.stateT -= dt; e.facing = Math.atan2(e.lungeDirY, e.lungeDirX);
        if (e.stateT <= 0) {
          e.mode = 'lungeBack'; e.stateT = L.backDur;
          Sound.lashSwing();
        }
      } else if (mode === 'lungeBack') {
        const x0 = e.x, y0 = e.y;
        e.stateT = Math.max(0, e.stateT - dt);
        const k = clamp(1 - e.stateT / L.backDur, 0, 1);
        e.x = lerp(e.lungeEndX, e.lungeOriginX, k); e.y = lerp(e.lungeEndY, e.lungeOriginY, k);
        e.facing = Math.atan2(e.lungeOriginY - e.lungeEndY, e.lungeOriginX - e.lungeEndX);
        shrimpLungeHit(e, 'back', x0, y0);
        if (Math.random() < dt * 54) emitTrail(e.x - Math.cos(e.facing) * e.r + rand(-5, 5), e.y - Math.sin(e.facing) * e.r + rand(-6, 6), -Math.cos(e.facing) * 130 + rand(-22, 22), -Math.sin(e.facing) * 130 + rand(-22, 22));
        if (e.stateT <= 0) {
          e.x = e.lungeOriginX; e.y = e.lungeOriginY; e.mode = 'lungeRest'; e.stateT = L.rest;
          e.lungeCd = rand(L.cooldownMin, L.cooldownMax);
          burst(e.x, e.y, '#ffd5a6', 6, 74, .28, 2, 'bubble');
        }
      } else if (mode === 'lungeRest') {
        e.stateT -= dt; e.facing = toP;
        if (e.stateT <= 0) { e.mode = 'idle'; e.stateT = 0; }
      } else {
        e.mode = 'idle';
        if (!Number.isFinite(e.lungeCd)) e.lungeCd = rand(.65, 1.35);
        e.lungeCd = Math.max(0, e.lungeCd - dt);
        e.facing = toP;
        if (e.lungeCd <= 0 && d <= L.trigger) {
          // 锁下从当前位置出发的一条直线；目标点与终点都留在本场景的可行水域里。
          const edge = state.mode === 'dive' && (e.diveSiteId != null || e.v6FreeGroup != null) ? DIVE_WORLD : WORLD;
          const margin = (edge === DIVE_WORLD ? DIVE_WORLD.pad : WORLD.pad) + Math.max(0, e.r - 20);
          const ex = clamp(e.x + dx / d * L.distance, margin, edge.w - margin);
          const ey = clamp(e.y + dy / d * L.distance, margin, edge.h - margin);
          const travel = Math.hypot(ex - e.x, ey - e.y);
          if (travel >= 64) {
            e.lungeOriginX = e.x; e.lungeOriginY = e.y; e.lungeEndX = ex; e.lungeEndY = ey;
            e.lungeDirX = (ex - e.x) / travel; e.lungeDirY = (ey - e.y) / travel;
            e.mode = 'lungeTele'; e.stateT = L.tele; e.facing = Math.atan2(e.lungeDirY, e.lungeDirX);
            e.lungeHitOut = false; e.lungeHitBack = false;
            Sound.lashWind();
            ripple(e.x, e.y, '#ffb99a', e.r * .75, 88, .35, 2);
          } else e.lungeCd = .22;
        } else {
          const a = toP + Math.sin(e.age * 5.4 + e.id * 1.3) * 0.58;
          e.facing = a; moveEnemy(e, a, e.speed, dt);
        }
      }
    } else if (e.type === 'jelly') {
      e.facing = toP;
      if (d < 255) moveAngle = toP + Math.PI;
      else if (d > 410) moveAngle = toP;
      else moveAngle = toP + Math.PI / 2 * e.strafeDir;
      moveEnemy(e, moveAngle + Math.sin(e.age * 1.7) * 0.18, e.speed, dt);
      e.shootCd -= dt;
      if (e.shootCd <= 0 && d < 860) {
        // 普通吐一枚大潮泡；精锐的三连与图三对应：两侧小珠，中间一枚饱满的大珠。
        const bubbles = e.elite ? [['smallA', -0.25], ['big', 0], ['smallB', 0.25]] : [['big', 0]];
        for (const [variant, off] of bubbles) {
          spawnEnemyBullet(e.x + Math.cos(toP + off) * e.r * .7, e.y + Math.sin(toP + off) * e.r * .7, toP + off + rand(-.035, .035), 232, e.damage, 'ink', 8, '#8edfff', variant, e.id);
        }
        burst(e.x + Math.cos(toP) * e.r, e.y + Math.sin(toP) * e.r, '#b7ecff', 4, 100, .25, 2.2, 'spark');
        e.jellyCastT = .36;
        e.shootCd = e.elite ? 1.55 : rand(1.9, 2.45);
        Sound.enemyShoot();
      }
    } else if (e.type === 'angler') {
      updateAnglerAI(e, dt, dx, dy, d, toP);
    } else if (e.type === 'horner' || e.type === 'vice') {
      updateHeraldAI(e, dt, dx, dy, d, toP);
    } else if (e.type === 'crab') {
      updateCrabAI(e, dt, dx, dy, d, toP);
    }

    if (state.mode === 'dive' && (e.diveSiteId != null || e.v6FreeGroup != null)) {
      const margin = DIVE_WORLD.pad + Math.max(0, e.r - 20);
      e.x = clamp(e.x, margin, DIVE_WORLD.w - margin);
      e.y = clamp(e.y, margin, DIVE_WORLD.h - margin);
    } else {
      const margin = WORLD.pad + Math.max(0, e.r - 22);
      e.x = clamp(e.x, margin, WORLD.w - margin);
      e.y = clamp(e.y, margin, WORLD.h - margin);
    }
    if (e.type === 'angler') syncAnglerLamp(e);
    const gaitPhaseBefore = e.gaitPhase || 0;
    advanceEnemyGait(e, gaitX0, gaitY0, dt);
    if (e.type === 'crab' && e.isBoss && e.mode === 'idle' && e.moveBlend > .2) {
      // 每落半拍一侧蟹足压底：小范围水尘 + 轻震，身体起伏与十六足波次共用同一拍子。
      const advance = (e.gaitPhase - gaitPhaseBefore + TAU) % TAU, prevStep = Math.floor(gaitPhaseBefore / Math.PI), nowStep = Math.floor((gaitPhaseBefore + advance) / Math.PI);
      if (nowStep > prevStep) {
        const fx = Math.cos(e.facing), fy = Math.sin(e.facing), side = nowStep % 2 ? 1 : -1;
        const px = e.x + fx * 24 - fy * side * 54, py = e.y + fy * 24 + fx * side * 54;
        const power = clamp(e.moveBlend, 0, 1);
        ripple(px, py, '#8fb6c9', 10, 92 + power * 46, .34, 1.5);
        burst(px, py, '#b0d3db', 2, 52 + power * 36, .42, 2.4, 'bubble');
        state.shake = Math.max(state.shake, 1.9 * power);
      }
    }

    const lungePass = e.type === 'shrimp' && (e.mode === 'lungeOut' || e.mode === 'lungeHold' || e.mode === 'lungeBack');
    const anglerBusy = e.type === 'angler' && (e.biteWarnT > 0 || (player.biteT > 0 && player.biteSourceId === e.id));
    const crabBusy = e.type === 'crab' && ['roar', 'slamWarn', 'slamHit', 'gripWarn', 'gripHold', 'shieldUp', 'rest'].includes(e.mode);
    if (!e.dead && e.spawnT <= 0 && e.contactCd <= 0 && !lungePass && !anglerBusy && !crabBusy && !(state.mode === 'dive' && (e.diveSiteId != null || e.v6FreeGroup != null) && !e.aggro)) {
      const hitDist = e.r + player.r - 3;
      if (dist2(e.x, e.y, player.x, player.y) < hitDist * hitDist) {
        const contactDmg = e.damage * (hasAffix(e,'怒潮') && e.hp / e.maxHp < .5 ? 1.15 : 1);
        const wasHit = hurtPlayer(contactDmg, e.x, e.y, { attacker: e });
        e.contactCd = e.isBoss ? 0.45 : e.elite ? 0.55 : 0.68;
        if (!wasHit) e.contactCd = 0.18;
      }
    }
  }

  // 轻量分离，避免敌人完全叠在一起
  for (let i = 0; i < enemies.length; i++) {
    const a = enemies[i]; if (a.dead || a.spawnT > 0) continue;
    for (let j = i + 1; j < enemies.length; j++) {
      const b = enemies[j]; if (b.dead || b.spawnT > 0) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      // 逐潮的立绘比碰撞半径大：按视觉体量做软分离，让同屏潮群各自读得清；不改碰撞/伤害。
      const visualR = e => gunnerMode ? ({oyster:60, shrimp:28, jelly:34, angler:44, crab:68}[e.type] || e.r) : e.r;
      const minD = (visualR(a) + visualR(b)) * .82;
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
  if (state.mode === 'dive') {
    for (const e of enemies) {
      if (e.dead) continue;
      const m = DIVE_WORLD.pad + Math.max(0, e.r - 20);
      e.x = clamp(e.x, m, DIVE_WORLD.w - m); e.y = clamp(e.y, m, DIVE_WORLD.h - m);
    }
  }
  enemies = enemies.filter(e => !e.dead);
  if (boss && boss.dead) boss = null;
}

function updateEBullets(dt) {
  const F = state.mode === 'dive' ? DIVE_WORLD : WORLD;
  for (const b of eBullets) {
    if (b.dead) continue;
    b.age += dt; b.life -= dt;
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.type === 'bubble') { b.vx += Math.sin(b.age * 6 + b.spin) * 18 * dt; b.vy += Math.cos(b.age * 5 + b.spin) * 18 * dt; }
    if (b.life <= 0 || b.x < F.pad - 20 || b.y < F.pad - 20 || b.x > F.w - F.pad + 20 || b.y > F.h - F.pad + 20) { b.dead = true; continue; }
    if (dist2(b.x, b.y, player.x, player.y) < (b.r + player.r - 2) ** 2) {
      if (player.invuln <= 0 && player.dashTime <= 0) {
        if (hurtPlayer(b.damage, b.x - b.vx * .1, b.y - b.vy * .1, { attacker: enemies.find(x => x.id === b.ownerId) || null })) b.dead = true;
      }
    }
  }
  eBullets = eBullets.filter(b => !b.dead);
}

function updatePBullets(dt) {
  if (gunnerMode) { updateGunnerBullets(dt); return; }
  const F = state.mode === 'dive' ? DIVE_WORLD : WORLD;
  const K = CRAB_KIT;
  const fieldsOn = (state.scene === 'dive' || state.scene === 'playing') && enemies.some(e => crabActive(e));
  for (const b of pBullets) {
    if (b.dead) continue;
    b.age += dt; b.life -= dt;
    if (fieldsOn && !b.harmless) {
      for (const e of enemies) {
        if (!crabActive(e)) continue;
        const dx = b.x - e.x, dy = b.y - e.y, d = Math.hypot(dx, dy) || 1;
        if (e.shieldT > 0 && d <= K.pressure.radius) {
          // 护盾期深海压力：只旋转弹丸方向并叠阻尼，不凭空给它加速；无盾时深海压力只拖慢技能回速。
          const sp = Math.hypot(b.vx, b.vy) || 1, swirl = K.pressure.swirl * (e.phaseTwo ? 1.1 : 1);
          const ang = swirl / Math.max(300, sp) * dt, c = Math.cos(ang), s = Math.sin(ang);
          const vx = b.vx * c - b.vy * s, vy = b.vx * s + b.vy * c;
          const damp = Math.exp(-K.pressure.bulletSlow * dt * .5);
          b.vx = vx * damp; b.vy = vy * damp;
          b.deflected = true; b.pressureBy = e.id;
        }
        if (e.shieldT > 0 && d <= K.shield.radius) {
          const damp = Math.exp(-K.shield.bulletSlow * dt);
          b.vx *= damp; b.vy *= damp; b.deflected = true; b.slowedBy = e.id;
        }
      }
    }
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.life <= 0 || b.x < F.pad || b.x > F.w - F.pad || b.y < F.pad || b.y > F.h - F.pad) { b.dead = true; continue; }
    // 被灯饵扰乱时射出的只是走神的失准珠光：从敌群里穿过去，不结算任何命中。
    if (b.harmless) {
      if (Math.random() < dt * 20) emitTrail(b.x + rand(-4, 4), b.y + rand(-4, 4), rand(-22, 22), rand(-26, 10));
      continue;
    }
    for (const e of enemies) {
      if (e.dead || e.spawnT > .28 || b.hits.has(e.id)) continue;
      const rr = b.r + e.r;
      if (dist2(b.x, b.y, e.x, e.y) < rr * rr) {
        b.hits.add(e.id);
        const inv = 1 / (Math.hypot(b.vx, b.vy) || 1);
        burst(b.x, b.y, '#d2fdff', 5, 150, .25, 2, 'spark');
        burst(b.x, b.y, b.tint === 1 ? '#ffc9e3' : '#ffecc0', 3, 115, .3, 2, 'bubble');
        ripple(b.x, b.y, b.tint === 1 ? '#ffc4df' : '#9cf3ff', 5, 46, .24, 1.3);
        if (gunnerMode) {
          const ev = v5Enemy(e), s = player.stats;
          const hitWeak = Math.abs(angleDiff(b.angle, ev.weakAngle)) < .43;
          if (b.opts?.isLure) ev.lureT = .8; else ev.lureT = Math.max(ev.lureT || 0, .8);
          const o = {...(b.opts || {}), hitWeak: hitWeak && !b.echo && !b.isLure && !b.everyNth, chain:b.hits.size - 1, pierceN:b.hits.size === 1 ? s.pierceN : 0};
          if (b.isLure) o.isLure = true;
          damageEnemy(e, b.damage, b.vx * inv * 92, b.vy * inv * 92, o);
          if (s.dew && hitWeak && player.hp < player.maxHp) { /* 凝露回复由每三次会心统一返还潮珠 */ }
          let linked = false;
          if (b.bounces > 0) {
            const next = enemies.filter(x => !x.dead && x.id !== e.id && !b.hits.has(x.id) && Math.hypot(x.x-b.x,x.y-b.y) < 300).sort((a,c)=>Math.hypot(a.x-b.x,a.y-b.y)-Math.hypot(c.x-b.x,c.y-b.y))[0];
            if (next) { b.bounces--; b.damage *= .68; const na = Math.atan2(next.y-b.y,next.x-b.x); const speed = Math.hypot(b.vx,b.vy); b.vx=Math.cos(na)*speed; b.vy=Math.sin(na)*speed; b.angle=na; linked = true; b.life=Math.max(b.life,.28); }
          }
          if (!linked) { if (b.pierce > 0) b.pierce -= 1; else { b.dead = true; } }
        } else {
          damageEnemy(e, b.damage, b.vx * inv * 92, b.vy * inv * 92);
          if (b.pierce > 0) b.pierce -= 1; else { b.dead = true; }
        }
        break;
      }
    }
  }
  pBullets = pBullets.filter(b => !b.dead);
}

function updatePickups(dt) {
  const F = state.mode === 'dive' ? DIVE_WORLD : WORLD;
  for (const p of pickups) {
    if (p.dead) continue;
    p.age += dt;
    const dx = player.x - p.x, dy = player.y - p.y, d = Math.hypot(dx, dy) || 1;
    const isBoonDrop = p.kind === 'boon';
    if (state.clearing || d < (isBoonDrop ? 270 : 168)) {
      const pull = isBoonDrop ? 1050 : state.clearing ? 1250 : 640;
      p.x += dx / d * pull * dt; p.y += dy / d * pull * dt;
    } else {
      p.x += p.vx * dt; p.y += p.vy * dt;
      const f = Math.exp(-4 * dt); p.vx *= f; p.vy *= f;
    }
    p.x = clamp(p.x, F.pad + 12, F.w - F.pad - 12);
    p.y = clamp(p.y, F.pad + 12, F.h - F.pad - 12);
    if (d < player.r + p.r + 5) {
      if (isBoonDrop) {
        if (state.mode === 'dive' && state.scene === 'dive') collectDiveReward(p);
        else p.dead = true;
        if (state.scene !== 'dive') break;
        continue;
      }
      p.dead = true; healPlayer(gunnerMode ? Math.max(1, Math.round(p.value * (1 + .10 * gunN('filter')))) : p.value);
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
  const F = state.mode === 'dive' && state.dive ? DIVE_WORLD : WORLD;
  const grabber = player.grabT > 0 ? enemies.find(e => !e.dead && e.type === 'crab' && e.id === player.grabSourceId) : null;
  const focusX = grabber ? (player.x + grabber.x) / 2 : player.x;
  const focusY = grabber ? (player.y + grabber.y) / 2 : player.y;
  const tx = VW >= F.w ? (F.w - VW) / 2 : clamp(focusX - VW / 2, 0, F.w - VW);
  const ty = VH >= F.h ? (F.h - VH) / 2 : clamp(focusY - VH / 2, 0, F.h - VH);
  const k = 1 - Math.exp(-7.5 * dt);
  cam.x = lerp(cam.x, tx, k); cam.y = lerp(cam.y, ty, k);
  // 擒拿运镜：镜头推近，跟着被甩动的身躯轻轻倾斜；挣脱后迅速回稳。
  const zoomGoal = grabber ? 1.17 : 1;
  const rollGoal = grabber ? Math.sin(state.time * 4.4) * .023 + clamp((player.x - grabber.x) / 520, -1, 1) * .014 : 0;
  const ck = 1 - Math.exp(-(grabber ? 6.5 : 10) * dt);
  cameraFx.zoom = lerp(cameraFx.zoom, zoomGoal, ck); cameraFx.roll = lerp(cameraFx.roll, rollGoal, ck);
  if (!grabber && Math.abs(cameraFx.zoom - 1) < .001) cameraFx.zoom = 1;
  if (!grabber && Math.abs(cameraFx.roll) < .0001) cameraFx.roll = 0;
  state.shake *= Math.exp(-9 * dt);
  if (state.shake < 0.08) state.shake = 0;
  shakeX = rand(-state.shake, state.shake); shakeY = rand(-state.shake, state.shake);
  state.flash = Math.max(0, state.flash - dt * 1.6);
  state.hurtOverlay = Math.max(0, state.hurtOverlay - dt * 3.4);
  hurtEl.style.opacity = String(clamp(state.hurtOverlay, 0, 1));
}

/* 世界坐标 → 屏幕：普通时与原相机一致；擒拿时绕屏幕中心推近并轻摇。 */
function beginWorldView() {
  const z = cameraFx.zoom;
  ctx.save();
  ctx.translate(VW / 2 + shakeX, VH / 2 + shakeY);
  if (cameraFx.roll) ctx.rotate(cameraFx.roll);
  ctx.scale(z, z);
  ctx.translate(-cam.x - VW / 2, -cam.y - VH / 2);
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
    updateBossFx(d);
    updateEffects(d);
    updateCamera(dt);
    if (state.clearing) {
      state.clearTimer -= dt;
      if (state.clearTimer <= 0) {
        state.clearing = false;
        // 只在这里记一场胜利：清场、Boss 算胜场；重载奖励页/重开本场都不会重复叠加。
        state.battles += 1;
        if (state.map && state.battleKind !== 'boss') state.map.sonar = Math.min(SONAR_MAX, (state.map.sonar || 0) + 1);
        if (state.mode === 'dive' && state.dive && state.battleKind !== 'boss') state.dive.sonar = Math.min(sonarCap(), (state.dive.sonar || 0) + 1);
        if (state.battleKind === 'boss') finishRun(true); else openReward();
      }
    }
    updateHud();
  } else if (state.scene === 'map') {
    state.runTime += dt;
  } else if (state.scene === 'dive') {
    updateDive(dt);
  } else if (state.scene === 'reward' || state.scene === 'gameover' || state.scene === 'victory') {
    updateEffects(dt * .5);
    updateCamera(dt);
  }
}

/* ───────────────────────────── 潜游探海：没有切场的活海床 ───────────────────────────── */
const DIVE_WORLD = { w: 2240, h: 1440, pad: 68 };
const DIVE_SONAR_MAX = 3, DIVE_START_SONAR = 2, DIVE_SONAR_RADIUS = 820;
function sonarCap() { return DIVE_SONAR_MAX + (gunnerMode ? 1 : 0); }
const DIVE_DISCOVER = 190, DIVE_TRIGGER = 74;
const DIVE_SITE_META = {
  guard: { label: '巡游守卫', glyph: '刃', color: '#ff9c86', hint: '巡卫分几波守着潮印。沉睡时只沿据点洄游，擦肩而过也不会醒；声呐回波或先手命中才会惊醒整群。清完所有增援，潮印才会浮出来追向你。' },
  elite: { label: '精锐沉影', glyph: '煞', color: '#ffd183', hint: '更凶的沉影带着一群护卫分波巡游，守着一枚额外潮印。靠近不会惊醒它；声呐或先手命中后会整群追来，清完所有增援，大份潮印才会漂向你。' },
  relic: { label: '潮底遗珍', glyph: '珍', color: '#ffe4a3', hint: '暖金色的潮光藏在暗处。靠近它，会醒来一枚大潮印。' },
  spring: { label: '珊瑚泉', glyph: '泉', color: '#7df3dc', hint: '温热的泉眼。靠近会回复 35% 最大生命，每层只有一次。' },
  wreck: { label: '沉船秘藏', glyph: '舟', color: '#ffd88f', hint: '沉船里锁着三枚金印。靠近可选择支付当前最大生命的 18% 撬开它；生命不足时不会致死，但会只剩一滴血。' },
  tablet: { label: '观潮碑', glyph: '碑', color: '#b8baff', hint: '触碰石碑，整层的据点都会显形，并回复 1 枚声呐（不超过上限）。' },
  shop: { label: '潮汐商船', glyph: '商', color: '#ffd27d', hint: '每层一艘可选商船：靠近后只显示登船提示，按 Enter 或点按提示才进入货栈；每个货栈均陈列至少一枚金印，可用本局潮贝购买白蓝金潮印、刷新货单或淬炼已有潮印。沉船潮路另多一枚黑市寄售金印。' },
  exit: { label: '下潜涡流', glyph: '涡', color: '#8cecff', hint: '通往下一层的涡流。先击退本层守卫，它才肯回应你。' },
  boss: { label: '渊底巨螯', glyph: '螯', color: '#ff8f8a', hint: '盘在渊底的巨大阴影正沉睡着。游近不会惊动它；声呐回波或珠光铳命中才会惊醒；讨伐巨螯，把潮心带回灯塔。' },
};
const DIVE_WAVE_MIN = 3, DIVE_WAVE_MAX = 6, DIVE_BATCH_MIN = 2, DIVE_BATCH_MAX = 3;
/* 每一层的潮路都更长：总节点 7→8→9→10→11→12→13→14，含回息与遗珍的馈赠点 6→7→…→13。
   普通潮印的三选一机会逐层增加，渊底两处精锐沉影还会给两枚大潮印；新增的泉眼与更深回息保证每层奖励继续变多。
   全八层最多拿 38 枚普通潮印，潜海可用叠层容量扩展到 48；任意取舍都不可能抽干到凑不齐三张。
   八枚遗珍大潮印从总容量 15（每种 3 层）的五种金印里选，任意拿法八次都能保住三选一。 */
const DIVE_DEPTH_PLANS = [
  { guards: 2, elites: 1, relics: 1, springs: 2, guardHealPct: .020, eliteHealPct: .12, springHealPct: .35 },
  { guards: 3, elites: 1, relics: 1, springs: 2, guardHealPct: .025, eliteHealPct: .14, springHealPct: .36 },
  { guards: 3, elites: 1, relics: 1, springs: 3, guardHealPct: .030, eliteHealPct: .16, springHealPct: .37 },
  { guards: 4, elites: 1, relics: 1, springs: 3, guardHealPct: .035, eliteHealPct: .18, springHealPct: .39 },
  { guards: 4, elites: 1, relics: 1, springs: 4, guardHealPct: .045, eliteHealPct: .20, springHealPct: .41 },
  { guards: 4, elites: 1, relics: 1, springs: 5, guardHealPct: .055, eliteHealPct: .22, springHealPct: .43 },
  { guards: 4, elites: 2, relics: 1, springs: 5, guardHealPct: .070, eliteHealPct: .25, springHealPct: .46 },
  { guards: 4, elites: 2, relics: 1, springs: 6, guardHealPct: .085, eliteHealPct: .28, springHealPct: .50 },
  { guards: 4, elites: 2, relics: 1, springs: 4, guardHealPct: .085, eliteHealPct: .28, springHealPct: .50 },
  { guards: 4, elites: 2, relics: 1, springs: 4, guardHealPct: .090, eliteHealPct: .29, springHealPct: .50 },
  { guards: 4, elites: 2, relics: 1, springs: 4, guardHealPct: .095, eliteHealPct: .30, springHealPct: .52 },
  { guards: 3, elites: 2, relics: 2, springs: 4, guardHealPct: .100, eliteHealPct: .32, springHealPct: .55 },
];
function diveDepthPlan(depth) {
  const p = DIVE_DEPTH_PLANS[Math.max(1, Math.min(12, depth | 0)) - 1];
  // 四章 × 三小层：每章最后一层（3 / 6 / 9 / 12）是章末守卫，讨伐后换路或带走潮心。
  const boss = isBossDepth(depth) ? 1 : 0, exit = boss ? 0 : 1;
  return { ...p, exit, boss, cards: p.guards + p.elites + p.relics, rewards: p.guards + p.elites + p.relics + p.springs, nodes: p.guards + p.elites + p.relics + p.springs + exit + boss };
}
const DIVE_LAYOUT_ANCHORS = [
  [.31, .26], [.51, .28], [.71, .25], [.25, .52], [.46, .51],
  [.65, .50], [.83, .54], [.41, .76], [.61, .78], [.79, .77],
  [.17, .32], [.37, .125], [.14, .15], [.12, .50], [.50, .66],
  [.74, .64], [.90, .78], [.30, .68], [.55, .90], [.77, .38],
];
const DIVE_BOSS_ANCHOR_GAP = 320;
const diveFx = { sonarT: 0, sonarDur: .95, originX: 0, originY: 0, bubbleT: 0, near: null, saveT: 0, ambientT: 0, transition: null };

function diveHash(i, salt = 0) {
  const v = Math.sin(i * 127.1 + salt * 311.7 + state.depth * 17.13 + (state.seed % 9973) * 0.013) * 43758.5453;
  return v - Math.floor(v);
}
/**
 * 活海床的随机布景。每次下潜由存档种子、深度与据点位置决定：
 * 三件地景随机取两件，珠贝取两种各一，八株珊瑚与八株海草分成三簇与三丛，
 * 都从底图自己的「亮沙靠岩缘」候选带落脚。大件半嵌在沙缘，小件成片而不铺满。
 * 纯视觉，不写入碰撞、不清据点、不挡掉落；只避开据点与落脚处，并保存在 d.decor。
 * decorStyle 绑定素材版本：旧版均匀撒贴纸的缓存布局会自动换成新布景。
 */
function generateDiveDecor(d, seed = state.seed) {
  const art = ABYSS_DECOR_ART;
  if (!d || !art || !Array.isArray(art.items) || !art.items.length) return [];
  const all = art.items, W = DIVE_WORLD.w, H = DIVE_WORLD.h;
  const scene = ABYSS_MAP_ART && Array.isArray(ABYSS_MAP_ART.scenery) ? ABYSS_MAP_ART.scenery[d.depth - 1] : null;
  if (!scene || !Array.isArray(scene.groves) || !scene.groves.length || !Array.isArray(scene.ruins) || !scene.ruins.length) return [];
  const rng = mulberry32(((seed >>> 0) ^ Math.imul(d.depth, 0x27d4eb2f) ^ 0x165667b1) >>> 0);
  const byKind = kind => all.map((item, i) => ({ item, i })).filter(o => o.item.kind === kind);
  const landmarks = byKind('landmark'), pearls = byKind('pearl'), corals = byKind('coral'), weeds = byKind('weed');
  if (!landmarks.length || !pearls.length || !corals.length || !weeds.length) return [];
  const shuffled = arr => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };
  const footprint = entry => {
    const it = entry.item, big = it.w * it.scale, tall = it.h * it.scale;
    return it.kind === 'landmark' ? Math.max(big, tall) * .43
      : it.kind === 'pearl' ? Math.max(big, tall) * .40
      : it.kind === 'coral' ? Math.max(big, tall) * .33
      : Math.max(big, tall) * .30;
  };
  const out = [], taken = [];
  const sites = d.sites || [], startX = Number.isFinite(d.x) ? d.x : W * .13, startY = Number.isFinite(d.y) ? d.y : H * .74;
  const blocked = (x, y, radius) => {
    if (Math.hypot(x - startX, y - startY) < Math.max(102, radius * .92)) return true;
    for (const s of sites) {
      const gap = s.kind === 'boss' ? 315 : s.kind === 'exit' ? 105 : (s.kind === 'guard' || s.kind === 'elite' ? 112 : 92);
      if (Math.hypot(x - s.x, y - s.y) < gap + radius * .58) return true;
    }
    return false;
  };
  const fits = (x, y, radius, gap) => taken.every(t => Math.hypot(x - t.x, y - t.y) >= t.radius + radius + gap);
  const add = (entry, x, y, gap) => {
    const radius = footprint(entry);
    const w = entry.item.w * entry.item.scale, h = entry.item.h * entry.item.scale;
    const nx = clamp(x, w / 2 + 24, W - w / 2 - 24), ny = clamp(y, h + 70, H - 26);
    // 候选点本来就在沙上；若安放边界把它推得很远，宁可另找一处，不把物件塞回岩壁。
    if (Math.abs(nx - x) > 30 || Math.abs(ny - y) > 38) return null;
    if (blocked(nx, ny, radius) || !fits(nx, ny, radius, gap)) return null;
    const o = { i: entry.i, x: Math.round(nx), y: Math.round(ny), flip: rng() < .5, phase: Math.round(rng() * 1000) / 1000 };
    out.push(o); taken.push({ x: o.x, y: o.y, radius });
    return o;
  };
  // 从一层自己的落脚带取点；可要求与某丛根脚相距 [from,to] 世界像素。
  const scatter = (entry, pool, { gap = 8, jitter = 0, from = 0, to = Infinity } = {}) => {
    if (!pool.length) return null;
    for (let k = 0; k < Math.min(320, pool.length * 2 + 48); k++) {
      const p = pool[Math.floor(rng() * pool.length)];
      const x = p[0] * W + (rng() * 2 - 1) * jitter, y = p[1] * H + (rng() * 2 - 1) * jitter * .55;
      if (from && typeof from === 'object') { const dd = Math.hypot(x - from.x, y - from.y); if (dd < from.r || dd > to) continue; }
      const got = add(entry, x, y, gap);
      if (got) return got;
    }
    return null;
  };
  const ring = p => Math.hypot((p[0] - .5) / .5, (p[1] - .5) / .5);
  const groves = scene.groves, ruins = scene.ruins.filter(p => ring(p) > .42);
  const flats = Array.isArray(scene.flats) ? scene.flats : [];
  const sand = flats.concat(groves);
  const ruinsOpen = ruins.concat(flats.filter(p => ring(p) > .46));

  // 大件只取两种：或礁石与石砖，或一带潮溪；放在外圈亮沙，不压住起点、王座与彼此。
  const landmarkPlan = shuffled(landmarks).slice(0, 2);
  const bands = [ruinsOpen.filter(p => p[1] < .55), ruinsOpen.filter(p => p[1] > .45)];
  for (const [li, entry] of landmarkPlan.entries()) {
    scatter(entry, bands[li], { gap: 82, jitter: 26 }) || scatter(entry, ruinsOpen, { gap: 82, jitter: 22 });
  }
  // 贝壳是低处的小饰物：两种随机各一，上下半区各安一枚在亮沙上。
  const pearlBands = [sand.filter(p => p[1] < .48), sand.filter(p => p[1] >= .52)];
  for (const [pi, entry] of shuffled(pearls).slice(0, 2).entries()) {
    scatter(entry, pi ? pearlBands[1] : pearlBands[0], { gap: 30, jitter: 12 }) || scatter(entry, sand, { gap: 24, jitter: 10 });
  }
  // 把全图分成上中下三带、左右两列，六个视野区块各安一簇；两种植物在每一带各得一片。
  const cells = Array.from({ length: 6 }, () => []);
  for (const p of sand) cells[Math.min(2, Math.floor(p[1] * 3)) * 2 + (p[0] < .5 ? 0 : 1)].push(p);
  const usedCells = new Set(), coralRoots = [];
  for (let row = 0; row < 3; row++) {
    const pick = [row * 2, row * 2 + 1][Math.floor(rng() * 2)];
    usedCells.add(pick); coralRoots.push(cells[pick].length ? cells[pick] : sand);
  }
  const weedRoots = [0, 1, 2, 3, 4, 5].filter(i => !usedCells.has(i)).map(i => cells[i].length ? cells[i] : sand);
  // 珊瑚与海草各自成片：先扎根，再在根脚附近找同一片沙床上的伴生点。
  const grow = (plan, sizes, rootPools, { rootGap, rootJitter, nearMin, nearMax, leafGap, leafJitter, fallbackGap }) => {
    let p = 0;
    for (const [ci, size] of sizes.entries()) {
      if (p >= plan.length) break;
      const pool = rootPools[ci % rootPools.length];
      const root = scatter(plan[p++], pool, { gap: rootGap, jitter: rootJitter }) || scatter(plan[p - 1], sand, { gap: rootGap, jitter: rootJitter });
      if (!root) { p -= 1; continue; }
      for (let j = 1; j < size && p < plan.length; j++) {
        const entry = plan[p];
        const got = scatter(entry, pool, { gap: leafGap, jitter: leafJitter, from: { x: root.x, y: root.y, r: nearMin }, to: nearMax })
          || scatter(entry, sand, { gap: fallbackGap, jitter: leafJitter });
        if (got) p += 1;
      }
    }
    // 某一簇若被据点挤散，剩余种类仍各自找到沙面，不丢件也不硬塞。
    while (p < plan.length) {
      const entry = plan[p];
      if (!scatter(entry, sand, { gap: fallbackGap, jitter: leafJitter })) break;
      p += 1;
    }
  };
  const coralPlan = shuffled(corals).slice(0, Math.min(8, corals.length));
  grow(coralPlan, [3, 3, 2], coralRoots, { rootGap: 58, rootJitter: 18, nearMin: 24, nearMax: 78, leafGap: 5, leafJitter: 4, fallbackGap: 10 });
  const weedPlan = shuffled(weeds).slice(0, Math.min(8, weeds.length));
  grow(weedPlan, [3, 3, 2], weedRoots, { rootGap: 42, rootJitter: 16, nearMin: 24, nearMax: 68, leafGap: 2, leafJitter: 3, fallbackGap: 3 });
  d.decorStyle = art.version;
  return out;
}
function ensureDiveDecor(d, seed = state.seed) {
  if (!d) return [];
  const count = ABYSS_DECOR_ART && Array.isArray(ABYSS_DECOR_ART.items) ? ABYSS_DECOR_ART.items.length : 0;
  const valid = count > 0 && d.decorStyle === ABYSS_DECOR_ART.version && Array.isArray(d.decor) && d.decor.length >= 14 && d.decor.length <= 36
    && d.decor.every(o => o && Number.isInteger(o.i) && o.i >= 0 && o.i < count && Number.isFinite(o.x) && Number.isFinite(o.y)
      && o.x >= 0 && o.x <= DIVE_WORLD.w && o.y >= 0 && o.y <= DIVE_WORLD.h && Number.isFinite(o.phase) && typeof o.flip === 'boolean');
  if (!valid) d.decor = generateDiveDecor(d, seed);
  return d.decor;
}
function diveExitOpen(d) {
  // 潮钥：攻克任意一处守卫/精锐据点即可开涡流；想继续拿潮印、泉眼则由玩家自己取舍。
  return d.sites.some(s => (s.kind === 'guard' || s.kind === 'elite') && s.cleared);
}
function createDive(depth, sonar = DIVE_START_SONAR, route = 'calm') {
  if (!V5_ROUTES[route]) route = 'calm';
  const rng = mulberry32((state.seed ^ Math.imul(depth, 0x9e3779b1) ^ 0x5bd1e995) >>> 0);
  const jitter = (v, amount) => Math.round(v + (rng() * 2 - 1) * amount);
  const sites = [];
  const add = (kind, rx, ry, jx, jy, revealed = false) => {
    const site = {
      id: sites.length, kind, x: jitter(DIVE_WORLD.w * rx, jx), y: jitter(DIVE_WORLD.h * ry, jy),
      revealed, cleared: false, rewardReady: false, alerted: false, alertT: 0,
      waveTotal: 0, wavesCleared: 0, reinforceT: 0,
    };
    if (kind === 'guard' || kind === 'elite') {
      // 这是总波数：第一波现在就在海里，之后还会再涌出 2–5 批。
      site.waveTotal = DIVE_WAVE_MIN + Math.floor(rng() * (DIVE_WAVE_MAX - DIVE_WAVE_MIN + 1));
    }
    sites.push(site);
  };
  const plan = diveDepthPlan(depth);
  const bossAt = isBossDepth(depth);
  if (bossAt) add('boss', .58, .49, 36, 30, true);
  const routeExtra = route === 'calm' ? {spring:1, tablet:1} : route === 'wreck' ? {relic:1, elite:1, wreck:1, spring:-1} : {guard:1, tablet:1, spring:1};
  // 三条支路各有不同的潮路节点；数量足够，所有金色潮印三选一都可能凑齐三张。
  const routePlan = { guards:plan.guards+(routeExtra.guard||0), elites:plan.elites+(routeExtra.elite||0), relics:plan.relics+(routeExtra.relic||0), springs:plan.springs+(routeExtra.spring||0), wrecks:routeExtra.wreck||0, tablets:routeExtra.tablet||0 };
  const kinds = [
    ...Array(routePlan.guards).fill('guard'), ...Array(routePlan.elites).fill('elite'),
    ...Array(routePlan.relics).fill('relic'), ...Array(Math.max(1,routePlan.springs)).fill('spring'),
    ...Array(routePlan.wrecks).fill('wreck'), ...Array(routePlan.tablets).fill('tablet'),
  ];
  if (gunnerMode) kinds.push('shop');
  // 每次下潜重新洗牌：潮声墓道起普通据点增加，后段加精锐与泉眼，渊底王座沿途的馈赠最多。
  // 首领层避开首领会占住的中轴岩台，免得战斗据点、光效和巨螯挤在同一处。
  const anchors = DIVE_LAYOUT_ANCHORS
    .filter(([rx, ry]) => !bossAt || Math.hypot(DIVE_WORLD.w * (rx - .58), DIVE_WORLD.h * (ry - .49)) >= DIVE_BOSS_ANCHOR_GAP)
    .map(a => a.slice());
  for (let i = anchors.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [anchors[i], anchors[j]] = [anchors[j], anchors[i]]; }
  for (let i = kinds.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; }
  kinds.forEach((kind, i) => {
    const [rx, ry] = anchors[i];
    add(kind, rx, ry, kind === 'guard' || kind === 'elite' ? 24 : 20, 20, false);
  });
  if (plan.exit) add('exit', .90, .22, 30, 25, true);
  const d = {
    depth, route, x: Math.round(DIVE_WORLD.w * .13), y: Math.round(DIVE_WORLD.h * .74), facing: 0,
    sonar: clamp(Math.round(sonar), 0, gunnerMode ? DIVE_SONAR_MAX + 1 : DIVE_SONAR_MAX), sites, log: [], currentSiteId: null,
    foes: [], threat: 0, bossDownT: 0, bossDefeated: false, rewardReady: false,
  };
  d.decor = generateDiveDecor(d, state.seed);
  const meta = depthMetaAt(depth);
  d.log.push(bossAt
    ? `第${CN_NUM[depth]}层 · ${meta.name}。渊底巨螯沉在暗处，讨伐它，带回潮心。`
    : `第${CN_NUM[depth]}层 · ${meta.name}。巡卫分波守着据点；不必切场，沿着海底游；攻克任意一处守卫或精锐据点拿到潮钥，涡流便会醒来，也可留下继续搜刮。`);
  d.log.push(`${V5_ROUTES[route].name} · ${routePlan.guards} 巡卫 / ${routePlan.elites} 精锐 / ${routePlan.relics + routePlan.wrecks} 遗珍 / ${routePlan.springs} 泉 / ${routePlan.tablets} 观潮碑 ${gunnerMode ? ' · 潮汐商船 1' : ''}${plan.boss ? ` · ${bossAt && depth < 12 ? '章末巨螯' : '渊底巨螯'} 1` : ' · 涡流 1'}。`);
  return d;
}

const DIVE_TYPE_POOLS = {
  1: [['oyster', 1]], 2: [['oyster', .72], ['shrimp', .28]],
  3: [['oyster', .55], ['shrimp', .27], ['jelly', .18]],
  4: [['oyster', .49], ['shrimp', .28], ['jelly', .23]],
  5: [['oyster', .40], ['shrimp', .29], ['jelly', .31]],
};
function diveTypeFor(depth, rng) {
  const pool = DIVE_TYPE_POOLS[Math.max(1, Math.min(5, depth | 0))];
  let r = rng(), acc = 0;
  for (const [type, weight] of pool) { acc += weight; if (r <= acc) return type; }
  return pool[pool.length - 1][0];
}

/** 每次潮涌有自己独立的随机流：同一份存档续上后，下一批仍会从同一片潮水里长出来。 */
function diveWaveRng(d, site, wave) {
  const seed = ((state.seed >>> 0) ^ Math.imul(d.depth, 0x9e3779b1) ^ Math.imul(site.id + 1, 0x85ebca6b)
    ^ Math.imul(wave, 0xc2b2ae35) ^ 0x27d4eb2f) >>> 0;
  return mulberry32(seed);
}
function diveWaveBaseSize(d, site) {
  if (site.kind === 'elite') return 1 + Math.min(3, 1 + Math.floor((d.depth - 1) / 3));
  return Math.min(7, 2 + Math.floor((d.depth - 1) / 2) + Math.min(2, Math.floor((state.battles || 0) / 4)));
}

/**
 * 一波活潮涌出来。每一只的兵种由本波自己的随机流挑选（浅层先见牡蛎，往深处才混进虾、水母、鮟鱇），
 * 数量是同一据点单波基数的约 2–3 倍。它们绕着据点潮印现身，位置、半径、登场节奏彼此错开。
 */
function spawnDiveWave(d, site, wave, opts = {}) {
  if (!d || !site || (site.kind !== 'guard' && site.kind !== 'elite')) return [];
  if (!site.waveSizes) site.waveSizes = {};
  if (!site.waveSizes[wave]) {
    const wrng = diveWaveRng(d, site, wave), b0 = diveWaveBaseSize(d, site);
    const mm = DIVE_BATCH_MIN + wrng() * (DIVE_BATCH_MAX - DIVE_BATCH_MIN);
    site.waveSizes[wave] = Math.max(2, Math.min(24, Math.round(b0 * mm)));
  }
  const count = site.waveSizes[wave], rng = diveWaveRng(d, site, wave);
  const ring = Math.min(230, Math.max(112, 82 + Math.sqrt(count) * 27));
  const origin = opts.den || site, fromDen = !!opts.den;
  const born = [];
  for (let i = 0; i < count; i++) {
    const angle = (fromDen && i === 0 ? (site.id * .41 + wave) : i / count * TAU + site.id * .71 + wave * .83) + (rng() - .5) * .22;
    const radius = fromDen ? (i === 0 ? 0 : 28 + (i % 3) * 12) : ring + (rng() - .5) * 24;
    const x = clamp(origin.x + Math.cos(angle) * radius * (fromDen ? 1 : 1.10), 112, DIVE_WORLD.w - 112);
    const y = clamp(origin.y + Math.sin(angle) * radius * (fromDen ? 1 : .80), 106, DIVE_WORLD.h - 170);
    const roll = rng();
    let leader = false, type, role = null;
    if (wave === 1 && site.kind === 'guard' && i === 0) { type = 'horner'; role = 'horner'; }
    else if (wave === 1 && site.kind === 'elite' && i === 0) { type = 'horner'; role = 'horner'; }
    else if (wave === 1 && site.kind === 'elite' && i === 1) { type = 'vice'; role = 'vice'; }
    else {
      leader = site.kind === 'elite' && wave === 1 && i === 2 && count >= 3;
      type = leader ? 'angler' : (roll < .18 + (d.depth >= 5 ? .10 : 0) ? 'jelly' : roll < .40 + (d.depth >= 3 ? .12 : 0) ? 'shrimp' : 'oyster');
    }
    const e = makeEnemy(type, x, y, leader);
    if (opts.becomeHorner && !role && i === 0) {
      role = 'horner'; e.type = 'horner'; e.v6Role = 'horner'; e.isAnglerKit = false;
      e.v5Role = '潮号手'; e.role = '潮号手'; e.hornCd = rand(1.2, 2.0);
    }
    if (role) e.v6Role = role;
    Object.assign(e, {
      diveSiteId: site.id, diveRole: site.kind, aggro: !!site.alerted,
      patrolHomeX: origin.x, patrolHomeY: origin.y, patrolR: radius, patrolAng: angle + Math.PI, patrolT: 0,
      diveWave: wave, facing: angle + Math.PI,
      spawnT: (opts.initial ? .30 : .46) + i * .065 + rng() * .10, alertT: site.alerted ? .45 : 0,
      v6FromDen: fromDen, v6Arrived: !fromDen,
    });
    enemies.push(e); born.push(e);
  }
  site.spawnedWaves = Math.max(site.spawnedWaves || 0, wave);
  return born;
}
/** 第一波：把一层所有尚存的据点实体化。之后的潮涌由 updateDiveReinforcements 分波接上。 */
function v6MakeDen(d, site, idx, count, waveFrom, waveTo, D, waveList) {
  const ang = idx / count * TAU + site.id * .67 + .35, rad = 86 + (idx % 2) * 14;
  const x = clamp(site.x + Math.cos(ang) * rad, DIVE_WORLD.pad + 30, DIVE_WORLD.w - DIVE_WORLD.pad - 30);
  const y = clamp(site.y + Math.sin(ang) * rad * .82, DIVE_WORLD.pad + 30, DIVE_WORLD.h - DIVE_WORLD.pad - 30);
  const hp = Math.round(250 * Math.pow(1.22, Math.max(0, d.depth - 1)) * D.hp);
  return { id: nextId++, type:'den', x, y, vx:0, vy:0, kx:0, ky:0, r:28, hp, maxHp:hp, damage:0, speed:0, age:0, spawnT:999,
    diveSiteId:site.id, diveRole:'den', v6Den:true, v6DenIndex:idx, waveFrom, waveTo,
    waveList:Array.isArray(waveList) ? waveList.slice() : null, aggro:false, alertT:0, elite:false,
    isBoss:false, dead:false, contactCd:0, hitFlash:0, v5:{}, facing:ang };
}
function v6SetupCamp(d, site) {
  if (site.kind !== 'guard' && site.kind !== 'elite') return;
  const D = v5Difficulty();
  if (!site.waveSizes) {
    site.waveSizes = {};
    for (let w = 1; w <= site.waveTotal; w++) {
      const r = diveWaveRng(d, site, w), b = diveWaveBaseSize(d, site);
      site.waveSizes[w] = Math.max(2, Math.min(24, Math.round(b * (DIVE_BATCH_MIN + r() * (DIVE_BATCH_MAX - DIVE_BATCH_MIN)))));
    }
  }
  site.spawnedWaves = 1; site.resolvedWaves = site.resolvedWaves || []; site.brokenWaves = site.brokenWaves || [];
  site.hornT = 0; site.hornWarn = false; site.densReady = true;
  if (!site.densBuilt) {
    const remaining = site.waveTotal - 1, denCount = Math.max(2, Math.min(4, remaining));
    for (let i = 0; i < denCount; i++) {
      const waves = []; for (let w = 2; w <= site.waveTotal; w++) if ((w - 2) % denCount === i) waves.push(w);
      if (!waves.length) continue;
      const e = v6MakeDen(d, site, i, denCount, Math.min(...waves), Math.max(...waves), D, waves);
      enemies.push(e);
    }
    site.densBuilt = true;
  }
  site.hasHornerAlive = true;
}
function v6CampHornersAlive(site) {
  return enemies.some(o => !o.dead && o.diveSiteId === site.id && (o.v6Role === 'horner' || o.v6Role === 'vice' || o.type === 'horner' || o.type === 'vice'));
}
function v6PromoteVice(site, dead) {
  if (!dead || (dead.v6Role !== 'horner' && dead.type !== 'horner')) return;
  const vice = enemies.find(o => !o.dead && o.diveSiteId === site.id && (o.v6Role === 'vice' || o.type === 'vice'));
  if (vice) {
    vice.type = 'horner'; vice.v6Role = 'horner'; vice.v5Role = '潮号手'; vice.role = '潮号手'; vice.v6Promoted = true;
    vice.maxHp = Math.round(vice.maxHp * 1.12); vice.hp = Math.min(vice.maxHp, vice.hp + Math.round(vice.maxHp * .12));
    if (!Number.isFinite(vice.hornCd)) vice.hornCd = rand(1.1, 1.8);
    addText(vice.x, vice.y - vice.r - 30, '旗手接过号角补位！', '#ffd88a', 15); showToast('暗潮旗手接过号角，成为新的潮号手，继续吹号！');
  }
}
function v6CampResolve(d, site, source = '') {
  const aliveHorner = v6CampHornersAlive(site), total = site.waveTotal || 1;
  let newly = 0, resolvedCount = 0;
  for (let w = (site.spawnedWaves || 1) + 1; w <= total; w++) {
    if (site.resolvedWaves.includes(w)) continue;
    const broken = (site.brokenWaves || []).includes(w);
    if (!aliveHorner || broken) {
      site.resolvedWaves.push(w); newly++; const cnt = site.waveSizes?.[w] || 3; resolvedCount += cnt;
    }
  }
  if (newly > 0) {
    state.scoreResolved = (state.scoreResolved || 0) + resolvedCount;
    addBeans(resolvedCount * (1 + gunN('pick')));
    if (state.runStats) state.runStats.resolved = (state.runStats.resolved || 0) + resolvedCount;
    addText(site.x, site.y - 42, `潮穴溃散 ${newly} 波 · 全额化解 ${resolvedCount}`, '#ffd88a', 14);
    if (d) { d.log.unshift(`潮穴溃散 · 未出场的 ${newly} 波按全额化解，潮贝与潮汐评分不会少算。`); if (d.log.length > 6) d.log.length = 6; }
  }
  const upcomingUnresolved = [];
  for (let w = (site.spawnedWaves || 1) + 1; w <= total; w++) if (!site.resolvedWaves.includes(w)) upcomingUnresolved.push(w);
  return { allRemainingResolved: !upcomingUnresolved.length, newly };
}
function v6CampAfterWaveCleared(d, site, wave) {
  if (site.cleared || site.rewardReady) return;
  site.wavesCleared = Math.max(site.wavesCleared || 0, wave);
  const r = v6CampResolve(d, site, 'wave');
  const aliveHorner = v6CampHornersAlive(site);
  if (r.allRemainingResolved) {
    site.hornT = 0; site.hornWarn = false;
    if (!v6CampCombatAlive(site)) {
      site.wavesCleared = site.waveTotal;
      dropDiveReward(d, site, site.kind === 'elite' ? 'elite' : 'battle', site.x, site.y);
    } else saveRun('dive');
    return;
  }
  if (aliveHorner && site.wavesCleared < site.waveTotal) {
    site.hornT = 1.25; site.hornWarn = true; site.hornWave = (site.spawnedWaves || wave) + 1;
    ripple(site.x, site.y, '#ffd38a', 18, 220, .58, 2.4);
    Sound.tone?.(330, .18, 'triangle', .03, 80);
    addText(site.x, site.y - 30, '潮群已退 · 留号手一命，号角还会唤来下一波', '#ffe0a0', 13);
    saveRun('dive');
    return;
  }
  if (site.wavesCleared >= site.waveTotal) {
    site.wavesCleared = site.waveTotal; site.hornT = 0; site.hornWarn = false;
    if (v6CampCombatAlive(site)) { saveRun('dive'); return; }
    dropDiveReward(d, site, site.kind === 'elite' ? 'elite' : 'battle', site.x, site.y);
  } else saveRun('dive');
}
function v6DenBroken(d, e) {
  const site = d?.sites?.find(s => s.id === e.diveSiteId); if (!site) return;
  const owned = Array.isArray(e.waveList) ? e.waveList : Array.from({ length: e.waveTo - e.waveFrom + 1 }, (_, i) => e.waveFrom + i);
  for (const w of owned) if (!site.brokenWaves.includes(w)) site.brokenWaves.push(w);
  d.log.unshift(`潮穴被击破 · 该洞口负责的后续波次化作全额化解。`); if (d.log.length > 6) d.log.length = 6;
  ripple(e.x, e.y, '#ffc47e', 18, 220, .58, 2.7); burst(e.x, e.y, '#ffe0a0', 26, 250, .68, 3, 'spark');
  if (state.runStats) { state.runStats.dens = (state.runStats.dens || 0) + 1; state.runStats.badges = state.runStats.badges || {}; state.runStats.badges.dens = (state.runStats.badges.dens || 0) + 1; }
  const denBonus = addBeans((site.kind === 'elite' ? 18 : 12) + Math.max(0, state.depth || 1) * 2);
  spawnPickup(e.x, e.y + 8, 18, 'heal');
  addText(e.x, e.y - 48, `破巢爆奖 · +${denBonus} 潮贝 · 生命珠`, '#ffe6a8', 15);
  const n = gunN;
  if (n('denbreak')) v6ChainDamage({ ...e, dead:false, v6Den:false, spawnT:0 }, gunBaseDamage(), 180, .40 * n('denbreak'), {seen:new Set([e.id]), noStarfire:true}, 99);
  if (n('warbanner')) v6WarbannerBlast(e.x, e.y);
  const r = v6CampResolve(d, site, 'den');
  if (r.allRemainingResolved && !v6CampCombatAlive(site)) {
    site.wavesCleared = site.waveTotal; site.hornT = 0;
    dropDiveReward(d, site, site.kind === 'elite' ? 'elite' : 'battle', e.x, e.y);
  } else saveRun('dive');
}
function v6CampCombatAlive(site) {
  return enemies.some(o => !o.dead && o.diveSiteId === site.id && !o.v6Den);
}
function v6CampWaveCombatAlive(site) {
  // 号手/副旗手是唤潮链本身：清掉每波普通潮群后，号手仍活着就会吹号唤来下一波。
  return enemies.some(o => !o.dead && o.diveSiteId === site.id && !o.v6Den && o.v6Role !== 'horner' && o.v6Role !== 'vice' && o.type !== 'horner' && o.type !== 'vice');
}
/** 每层 1–2 支独立自由游群：没有号手与潮穴，绕着海床自己的椭圆潮路巡游。 */
function v6SpawnFreeGroups(d) {
  const rng = mulberry32(((state.seed >>> 0) ^ Math.imul(d.depth, 0x3c6ef372) ^ 0x51ed270b) >>> 0);
  const packCount = 1 + (rng() < .55 ? 1 : 0);
  const made = [];
  for (let g = 1; g <= packCount; g++) {
    let cx = 0, cy = 0, ok = false;
    for (let tries = 0; tries < 24 && !ok; tries++) {
      cx = clamp(410 + rng() * (DIVE_WORLD.w - 820), 360, DIVE_WORLD.w - 360);
      cy = clamp(310 + rng() * (DIVE_WORLD.h - 660), 290, DIVE_WORLD.h - 300);
      ok = Math.hypot(cx - d.x, cy - d.y) > 380 && d.sites.every(s =>
        (s.kind === 'guard' || s.kind === 'elite' || s.kind === 'boss')
          ? Math.hypot(cx - s.x, cy - s.y) > 390 : Math.hypot(cx - s.x, cy - s.y) > 230);
    }
    if (!ok) { cx = g === 1 ? DIVE_WORLD.w * .48 : DIVE_WORLD.w * .60; cy = g === 1 ? DIVE_WORLD.h * .40 : DIVE_WORLD.h * .64; }
    const count = 2 + (rng() < .45 ? 1 : 0);
    const r0 = rng();
    const baseType = d.depth >= 5 ? (r0 < .40 ? 'jelly' : r0 < .72 ? 'shrimp' : 'oyster')
      : d.depth >= 3 ? (r0 < .28 ? 'jelly' : r0 < .58 ? 'shrimp' : 'oyster')
      : (r0 < .55 ? 'oyster' : 'shrimp');
    const radius = 128 + g * 26;
    for (let i = 0; i < count; i++) {
      const off = i * .42, type = i === 0 ? baseType : (d.depth >= 3 && rng() < .22 ? (rng() < .5 ? 'jelly' : 'shrimp') : baseType);
      const x = clamp(cx + Math.cos(off + g * .9) * radius * .82, 96, DIVE_WORLD.w - 96);
      const y = clamp(cy + Math.sin(off + g * .9) * radius * .55, 96, DIVE_WORLD.h - 150);
      const e = makeEnemy(type, x, y, false);
      Object.assign(e, {
        diveSiteId: null, diveRole: 'guard', v6FreeGroup: g, v6FreePackSize: count,
        aggro: false, alertT: 0, spawnT: .55 + i * .16 + rng() * .08,
        patrolHomeX: cx, patrolHomeY: cy, patrolR: radius, patrolAng: g * .9, v6PatrolOffset: off,
        facing: off + g * .9 + Math.PI / 2, v6FromDen: false, v6Arrived: true,
      });
      enemies.push(e); made.push(e);
    }
  }
  return made;
}
function populateDiveFoes(d) {
  enemies.length = 0; boss = null;
  if (!d) return enemies;
  d.bossDownT = 0; d.bossDefeated = false; d.rewardReady = false;
  for (const site of d.sites) {
    if (site.kind !== 'guard' && site.kind !== 'elite' && site.kind !== 'boss') continue;
    site.rewardReady = false;
    if (site.cleared) continue;
    if (site.kind === 'boss') {
      const e = makeEnemy('crab', site.x, site.y, false);
      Object.assign(e, {
        diveSiteId: site.id, diveRole: 'boss', aggro: false, alertT: 0,
        patrolHomeX: site.x, patrolHomeY: site.y, patrolR: 0, patrolAng: -Math.PI / 2, spawnT: 1.05,
      });
      enemies.push(e); boss = e;
      continue;
    }
    // 旧版续档没有波次字段时，在这里补齐一个确定的波数；新开局则由 createDive 抽好。
    if (!Number.isInteger(site.waveTotal) || site.waveTotal < DIVE_WAVE_MIN || site.waveTotal > DIVE_WAVE_MAX) {
      site.waveTotal = DIVE_WAVE_MIN + (site.id * 3 + d.depth) % (DIVE_WAVE_MAX - DIVE_WAVE_MIN + 1);
    }
    site.wavesCleared = 0; site.reinforceT = 0; site.alerted = false; site.alertT = 0;
    site.spawnedWaves = 0; site.brokenWaves = []; site.resolvedWaves = []; site.densBuilt = false;
    v6SetupCamp(d, site);
    // 新波次必须在自己的第一只还没出现前就定下是否已惊动；否则第一波会因 site.alerted=false 又睡着。
    spawnDiveWave(d, site, 1, { initial: true });
  }
  if (gunnerMode) v6SpawnFreeGroups(d);
  d.threat = 0;
  return enemies;
}

/**
 * 惊醒一处据点：一只被先手打中，或声呐惊动了整片潮水。同据点的整群都会醒来；
 * alertT 是短暂的「炸尾/竖起鳍」停顿，既给玩家读得清的惊动动画，也让先手有一瞬间的先机。
 */
function wakeDiveEnemy(e, opts = {}) {
  if (!e || e.dead || !state.dive) return;
  const d = state.dive;
  if (e.v6FreeGroup != null) {
    let newlyFree = 0;
    for (const o of enemies) {
      if (o.dead || o.v6FreeGroup !== e.v6FreeGroup) continue;
      if (!o.aggro) { o.alertT = Math.max(o.alertT || 0, opts.sonar ? 1.05 : .76); newlyFree += 1; }
      o.aggro = true;
    }
    if (!newlyFree) e.aggro = true;
    if (!opts.quiet) {
      addText(e.x, e.y - e.r - 24, '自由游群 · 惊醒', '#ffd38a', 14);
      ripple(e.x, e.y, '#ffd1a6', e.r + 8, 92, .50, 2.2);
      d.log.unshift('自由游群循声醒来，海床上的巡游者从潮路一侧追来。'); if (d.log.length > 6) d.log.length = 6;
    }
    return;
  }
  const site = d.sites.find(s => s.id === e.diveSiteId);
  let newlyAwake = 0;
  for (const o of enemies) {
    if (o.dead || o.diveSiteId !== e.diveSiteId || o.diveRole === 'minion') continue;
    if (!o.aggro) {
      o.alertT = Math.max(o.alertT || 0, opts.sonar ? 1.05 : .76);
      newlyAwake += 1;
    }
    o.aggro = true;
  }
  if (!site) { if (!newlyAwake) { e.aggro = true; } return; }
  if (!newlyAwake) { e.aggro = true; site.alerted = true; }
  else { e.aggro = true; site.revealed = true; site.alerted = true; }
  for (const o of enemies) if (o.v6Den && !o.dead && o.diveSiteId === site.id) { o.aggro = true; if (o.spawnT > 900) { o.spawnT = 1.45; o.alertT = .6; } }
  if (site.kind === 'guard' || site.kind === 'elite') { if (!(site.hornT > 0) && site.wavesCleared < site.waveTotal) { site.hornT = 1.25; site.hornWarn = true; } addText(site.x, site.y - 30, '号角将响 · 留意潮穴', '#ffd38a', 14); }
  site.alertT = Math.max(site.alertT || 0, opts.sonar ? 1.15 : .82);
  if (opts.quiet) return;
  const msg = e.isBoss ? '警觉 · 渊底巨螯睁开了眼，整片海床都在震颤！'
    : `警觉 · 「${DIVE_SITE_META[site.kind].label}」的潮水竖起了一片鳍，循着你追来了！`;
  d.log.unshift(msg); if (d.log.length > 6) d.log.length = 6;
  ripple(site.x, site.y, e.isBoss ? '#ff9c8b' : '#ffd1a6', e.r * .8, e.isBoss ? 360 : 170, .6, 2.4);
  burst(site.x, site.y, '#ffd6a2', 12, 150, .55, 3, 'bubble');
  Sound.init();
  if (e.isBoss) Sound.bossRoar(); else Sound.tone(196, .22, 'triangle', .032, 96);
  showToast(msg);
}

/** 上一批最后一只倒下后，隔 0.78 秒潮印再亮，下一批从据点周围涌出来。 */
function updateDiveReinforcements(d, dt) {
  for (const site of d.sites) {
    if (site.kind !== 'guard' && site.kind !== 'elite') { if (site.alertT > 0) site.alertT = Math.max(0, site.alertT - dt); continue; }
    if (site.alertT > 0) site.alertT = Math.max(0, site.alertT - dt);
    if (site.cleared || site.rewardReady || !site.alerted) continue;
    if (v6CampWaveCombatAlive(site)) continue;
    // 当前已出场的这一波已清空；能否唤出下一波取决于号手。
    if ((site.wavesCleared || 0) < (site.spawnedWaves || 1)) site.wavesCleared = site.spawnedWaves || 1;
    if ((site.wavesCleared || 0) >= site.waveTotal) {
      if (v6CampCombatAlive(site)) { site.hornT = 0; site.hornWarn = false; continue; }
      const dens = enemies.filter(o => o.v6Den && !o.dead && o.diveSiteId === site.id);
      for (const o of dens) o.dead = true;
      site.hornT = 0; site.hornWarn = false;
      dropDiveReward(d, site, site.kind === 'elite' ? 'elite' : 'battle', site.x, site.y);
      continue;
    }
    if (!v6CampHornersAlive(site)) {
      const rr = v6CampResolve(d, site, 'horner');
      if (rr.allRemainingResolved) { site.wavesCleared = site.waveTotal; const dens = enemies.filter(o => o.v6Den && !o.dead && o.diveSiteId === site.id); for (const o of dens) o.dead = true; dropDiveReward(d, site, site.kind === 'elite' ? 'elite' : 'battle', site.x, site.y); }
      continue;
    }
    if (!(site.hornT > 0)) continue;
    const hornerBroken = enemies.some(o => !o.dead && o.diveSiteId === site.id && (o.v6Role === 'horner' || o.v6Role === 'vice') && (v5Enemy(o).broken || 0) > 0);
    if (hornerBroken) { site.hornT = Math.max(site.hornT, 1.7); site.hornWarn = true; continue; }
    site.hornT = Math.max(0, site.hornT - dt);
    if (site.hornT > 0) continue;
    let next = (site.spawnedWaves || 1) + 1;
    while (next <= site.waveTotal && site.resolvedWaves.includes(next)) next++;
    if (next > site.waveTotal) { site.wavesCleared = site.waveTotal; dropDiveReward(d, site, site.kind === 'elite' ? 'elite' : 'battle', site.x, site.y); continue; }
    const dens = enemies.filter(o => o.v6Den && !o.dead && o.diveSiteId === site.id
      && (Array.isArray(o.waveList) ? o.waveList.includes(next) : (o.waveFrom <= next && next <= o.waveTo)))
      .sort((a,b)=>Math.hypot(a.x-player.x,a.y-player.y)-Math.hypot(b.x-player.x,b.y-player.y));
    if (!dens.length) { if (!site.brokenWaves.includes(next)) site.brokenWaves.push(next); v6CampResolve(d, site, 'den'); continue; }
    const born = spawnDiveWave(d, site, next, { den: dens[0] });
    if (!born.length) continue;
    site.hornT = 0; site.hornWarn = false; site.revealed = true;
    const meta = DIVE_SITE_META[site.kind], msg = `号手唤潮 ${next}/${site.waveTotal} · 「${meta.label}」的潮穴成队游出！`;
    d.log.unshift(msg); if (d.log.length > 6) d.log.length = 6;
    ripple(dens[0].x, dens[0].y, meta.color, 12, 140, .6, 2.2);
    burst(dens[0].x, dens[0].y, meta.color, 12, 140, .68, 3, 'bubble');
    Sound.init(); Sound.tone(146.83, .26, 'triangle', .034, 68); Sound.tone(220, .3, 'sine', .022, 52, .08);
    showToast(msg); saveRun('dive');
  }
}

function dropDiveReward(d, site, kind, x, y) {
  if (!d || !site || site.cleared || site.rewardReady) return;
  site.rewardReady = true; site.rewardKind = kind; site.revealed = true;
  if (gunnerMode && state.runStats && (site.kind === 'guard' || site.kind === 'elite') && !site.badgeAwarded) {
    const full = !(site.resolvedWaves && site.resolvedWaves.length) && !(site.brokenWaves && site.brokenWaves.length) && (site.wavesCleared || 0) >= (site.waveTotal || 1);
    if (full) { site.badgeAwarded = true; state.runStats.fullClear = (state.runStats.fullClear || 0) + 1; state.runStats.badges = state.runStats.badges || {}; state.runStats.badges.fullClear = (state.runStats.badges.fullClear || 0) + 1; addText(site.x, site.y - 58, '满潮击溃', '#ffe6a8', 15); }
  }
  site.rewardX = clamp(x, DIVE_WORLD.pad, DIVE_WORLD.w - DIVE_WORLD.pad);
  site.rewardY = clamp(y, DIVE_WORLD.pad, DIVE_WORLD.h - DIVE_WORLD.pad);
  if (gunnerMode) {
    ripple(site.rewardX, site.rewardY, '#ffe4a3', 14, 180, .55, 2);
    state.battles = (state.battles || 0) + 1;
    openReward({ type:'battle', kind, nodeId:null, diveSiteId:site.id });
    return;
  }
  spawnPickup(site.rewardX, site.rewardY - 10, 0, 'boon', { diveSiteId: site.id, elite: kind === 'elite' });
  ripple(site.rewardX, site.rewardY - 10, '#ffe4a3', 14, 180, .55, 2);
  saveRun('dive');
}

function collectDiveReward(p) {
  const d = state.dive;
  if (!d || state.scene !== 'dive' || state.mode !== 'dive' || !p || p.dead) return false;
  const site = d.sites.find(s => s.id === p.meta?.diveSiteId);
  if (!site || site.cleared || site.kind === 'relic' || site.kind === 'boss') { p.dead = true; return false; }
  p.dead = true;
  const kind = site.rewardKind || 'battle';
  // 击退整处沉影才算一场胜利：战潮成长、声呐回气，都随这枚光球被接住时落定。
  // 奖励页刷新后不会再经过这里，因此不会重复叠战潮或重复回气。
  const beforeHeat = battleHeat(state.battles);
  state.battles += 1;
  const afterHeat = battleHeat(state.battles);
  const hpRatio = afterHeat.hpScale / beforeHeat.hpScale, dmgRatio = afterHeat.damageScale / beforeHeat.damageScale;
  if (hpRatio !== 1 || dmgRatio !== 1) for (const e of enemies) {
    if (e.dead || e.isBoss || (e.diveSiteId == null && e.v6FreeGroup == null)) continue;
    e.maxHp = Math.round(e.maxHp * hpRatio); e.hp = Math.max(1, Math.round(e.hp * hpRatio)); e.damage *= dmgRatio;
  }
  state.dive.sonar = Math.min(sonarCap(), (state.dive.sonar || 0) + 1);
  Sound.pickup();
  burst(p.x, p.y, kind === 'elite' ? '#ffe3a4' : '#a9f8ff', 16, 170, .55, 3, 'spark');
  ripple(p.x, p.y, kind === 'elite' ? '#ffe3a4' : '#9df6ff', 12, 150, .42, 2);
  openReward({ type: kind === 'elite' ? 'relic' : 'battle', kind, nodeId: null, diveSiteId: site.id });
  return true;
}

function restoreDiveRewardPickups() {
  const d = state.dive; if (!d) return;
  for (const s of d.sites) {
    if (!s.rewardReady || s.cleared || !['guard', 'elite'].includes(s.kind)) continue;
    if (pickups.some(p => !p.dead && p.kind === 'boon' && p.meta?.diveSiteId === s.id)) continue;
    pickups.push({
      x: Number.isFinite(s.rewardX) ? s.rewardX : s.x, y: Number.isFinite(s.rewardY) ? s.rewardY : s.y,
      vx: 0, vy: 0, r: 13, value: 0, kind: 'boon', meta: { diveSiteId: s.id, elite: (s.rewardKind || 'battle') === 'elite' }, age: 0, dead: false,
    });
  }
}

function saveDiveRun(scene) {
  if (state.mode !== 'dive' || !state.dive || !['dive', 'combat', 'reward'].includes(scene)) return false;
  if ((scene === 'dive' && state.scene !== 'dive') || (scene === 'reward' && state.scene !== 'reward') || (scene === 'combat' && state.scene !== 'playing')) return false;
  const c = state.rewardContext;
  // 活着的守卫（位置、血量、是否已醒、技能冷却）属于海床本身；奖励页与暂停页打开时也要把它们写进去。
  // 只存普通 JSON 字段，恢复后仍由同一套敌人 AI 继续跑；濒死的被击倒者已经移除。
  state.dive.foes = enemies.filter(e => e && !e.dead && (e.diveSiteId != null || e.v6FreeGroup != null)).map(e => JSON.parse(JSON.stringify(e)));
  const data = {
    version: DIVE_VERSION, gunner: !!gunnerMode, savedAt: Date.now(), scene, depth: state.depth, seed: state.seed >>> 0, difficulty: state.tideDifficulty || 1,
    runTime: round2(state.runTime), kills: state.kills, battles: state.battles, battleKind: state.battleKind,
    rewardContext: c ? { type: c.type, kind: c.kind, nodeId: null, diveSiteId: c.diveSiteId ?? null } : null,
    rewardChoices: scene === 'reward' ? state.rewardChoices.map(b => b.id) : [],
    player: { upgrades: { ...player.upgrades }, hp: round2(player.hp), weapon: player.weapon, freeDashUsed: !!(player.v5 && player.v5.freeDashUsed) },
    dive: JSON.parse(JSON.stringify(state.dive)),
    runBeans: state.runBeans || 0, scoreItems: state.scoreItems || 0, scoreEnemies: state.scoreEnemies || 0, scoreResolved: state.scoreResolved || 0,
    runStats: state.runStats || {}, activeRunId: state.activeRunId || '', shop: state.shop || null, shopSiteId: state.shopSiteId ?? null,
  };
  writeJSON(DIVE_KEY, data);
  return true;
}

function loadDiveSave() {
  const raw = readJSON(DIVE_KEY, null);
  if (!raw || raw.version !== DIVE_VERSION || !['dive', 'combat', 'reward'].includes(raw.scene)) return null;
  const oldDive = raw.version === 1;
  if (!Number.isInteger(raw.depth) || raw.depth < 1 || raw.depth > 12) return null;
  if (!Number.isFinite(raw.seed) || !Number.isFinite(raw.runTime) || raw.runTime < 0 || !Number.isFinite(raw.kills) || raw.kills < 0 || !Number.isInteger(raw.battles) || raw.battles < 0) return null;
  if (!raw.player || !Number.isFinite(raw.player.hp) || raw.player.hp <= 0) return null;
  const d = raw.dive;
  if (!d || d.depth !== raw.depth || !Number.isFinite(d.x) || !Number.isFinite(d.y) || !Number.isFinite(d.facing)
    || d.x < 0 || d.x > DIVE_WORLD.w || d.y < 0 || d.y > DIVE_WORLD.h) return null;
  if (!Number.isInteger(d.sonar) || d.sonar < 0 || d.sonar > DIVE_SONAR_MAX + 2) return null;
  if (!V5_ROUTES[d.route || 'calm']) d.route = 'calm';
  if (!Array.isArray(d.sites) || d.sites.length < 3 || d.sites.length > 28 || !Array.isArray(d.log) || d.log.length > 8 || !d.log.every(x => typeof x === 'string')) return null;
  for (let i = 0; i < d.sites.length; i++) {
    const s = d.sites[i];
    if (!s || s.id !== i || !DIVE_SITE_META[s.kind] || !Number.isFinite(s.x) || !Number.isFinite(s.y)
      || s.x < 0 || s.x > DIVE_WORLD.w || s.y < 0 || s.y > DIVE_WORLD.h
      || typeof s.revealed !== 'boolean' || typeof s.cleared !== 'boolean') return null;
    const waveSite = s.kind === 'guard' || s.kind === 'elite';
    if (oldDive) {
      // 上一版是一群守卫一次打完。把它接成多波活海床：保留地点与通关状态，波次从第一波重新涌。
      s.alerted = false; s.alertT = 0;
      s.waveTotal = waveSite ? DIVE_WAVE_MIN + (s.id * 3 + d.depth) % (DIVE_WAVE_MAX - DIVE_WAVE_MIN + 1) : 0;
      s.wavesCleared = 0; s.reinforceT = 0;
    } else if (waveSite) {
      if (!Number.isInteger(s.waveTotal) || s.waveTotal < DIVE_WAVE_MIN || s.waveTotal > DIVE_WAVE_MAX
        || !Number.isInteger(s.wavesCleared) || s.wavesCleared < 0 || s.wavesCleared > s.waveTotal
        || typeof s.alerted !== 'boolean' || !Number.isFinite(s.alertT) || s.alertT < 0 || s.alertT > 5
        || !Number.isFinite(s.reinforceT) || s.reinforceT < 0 || s.reinforceT > 5) return null;
    }
    if (s.rewardReady !== undefined) {
      if (typeof s.rewardReady !== 'boolean') return null;
      if (s.rewardReady && (!['guard', 'elite'].includes(s.kind) || !Number.isFinite(s.rewardX) || !Number.isFinite(s.rewardY)
        || s.rewardX < 0 || s.rewardX > DIVE_WORLD.w || s.rewardY < 0 || s.rewardY > DIVE_WORLD.h
        || (s.rewardKind !== undefined && !['battle', 'elite'].includes(s.rewardKind)))) return null;
      if (!oldDive && s.rewardReady && waveSite && s.wavesCleared !== s.waveTotal) return null;
    }
  }
  if (oldDive || d.foes === undefined) { d.foes = []; raw.legacyDive = true; } else raw.legacyDive = false; // 旧版潜游存档：续档时在海床上从潮涌第一波重建守卫。
  if (!Array.isArray(d.foes) || d.foes.length > 160) return null;
  for (const f of d.foes) {
    if (!f) return null;
    if (f.v6Den) {
      // 营地潮穴是存档里的静态波次源：位置、波次范围、剩余血量都要能读回。
      if (!Number.isFinite(f.x) || !Number.isFinite(f.y) || f.x < 0 || f.x > DIVE_WORLD.w || f.y < 0 || f.y > DIVE_WORLD.h
        || !Number.isFinite(f.hp) || f.hp <= 0 || !Number.isFinite(f.maxHp) || f.maxHp <= 0 || f.hp > f.maxHp + .01
        || !Number.isFinite(f.r) || f.r <= 0 || !Number.isInteger(f.diveSiteId) || !d.sites[f.diveSiteId]
        || !Number.isInteger(f.waveFrom) || !Number.isInteger(f.waveTo) || f.waveFrom > f.waveTo) return null;
      f.type = 'den'; f.diveRole = 'den'; f.aggro = f.aggro === true; f.dead = false; f.spawnT = Number.isFinite(f.spawnT) ? f.spawnT : 999;
      continue;
    }
    const isFreePack = Number.isInteger(f.v6FreeGroup) && f.v6FreeGroup > 0 && f.v6FreeGroup <= 4;
    if (!ENEMY_SPECS[f.type] || !Number.isFinite(f.x) || !Number.isFinite(f.y) || f.x < 0 || f.x > DIVE_WORLD.w || f.y < 0 || f.y > DIVE_WORLD.h
      || !Number.isFinite(f.hp) || f.hp <= 0 || !Number.isFinite(f.maxHp) || f.maxHp <= 0 || f.hp > f.maxHp + .01
      || !Number.isFinite(f.r) || f.r <= 0 || !Number.isFinite(f.speed) || f.speed < 0 || !Number.isFinite(f.damage) || f.damage < 0
      || (isFreePack ? f.diveSiteId !== null : (!Number.isInteger(f.diveSiteId) || !d.sites[f.diveSiteId]))
      || !['guard', 'elite', 'minion', 'boss'].includes(f.diveRole)) return null;
    if ((f.type === 'crab') !== (f.isBoss === true)) return null;
    f.aggro = f.aggro === true;
    if (f.alertT !== undefined && (!Number.isFinite(f.alertT) || f.alertT < 0 || f.alertT > 5)) return null;
    f.alertT = Number.isFinite(f.alertT) && f.alertT > 0 ? f.alertT : 0;
    if (f.type === 'shrimp') {
      // 旧存档/经典档的小虾没有突进字段：补上默认值，让它从当前点开始下一次折返。
      if (!['lungeTele', 'lungeOut', 'lungeHold', 'lungeBack', 'lungeRest', 'idle'].includes(f.mode)) f.mode = 'idle';
      if (f.mode === 'idle' && !Number.isFinite(f.lungeCd)) f.lungeCd = rand(.65, 1.35);
      const safeCd = Number.isFinite(f.lungeCd) && f.lungeCd >= 0 ? Math.min(f.lungeCd, 8) : rand(.65, 1.35);
      f.lungeCd = safeCd;
      f.lungeDirX = Number.isFinite(f.lungeDirX) ? f.lungeDirX : 1; f.lungeDirY = Number.isFinite(f.lungeDirY) ? f.lungeDirY : 0;
      f.lungeOriginX = Number.isFinite(f.lungeOriginX) ? f.lungeOriginX : f.x; f.lungeOriginY = Number.isFinite(f.lungeOriginY) ? f.lungeOriginY : f.y;
      f.lungeEndX = Number.isFinite(f.lungeEndX) ? f.lungeEndX : f.x; f.lungeEndY = Number.isFinite(f.lungeEndY) ? f.lungeEndY : f.y;
      f.lungeHitOut = f.lungeHitOut === true; f.lungeHitBack = f.lungeHitBack === true;
      if (['lungeTele', 'lungeOut', 'lungeHold', 'lungeBack', 'lungeRest'].includes(f.mode)) f.stateT = Number.isFinite(f.stateT) && f.stateT > 0 ? Math.min(f.stateT, 3) : .01;
    }
    if (f.type === 'crab') {
      // 旧档里的巨螯没有古纹/岩盾/砸地字段：从可读的站立态接着打，不把未知状态带进新AI。
      const modes = ['idle', 'roar', 'slamWarn', 'slamHit', 'gripWarn', 'gripHold', 'shieldUp', 'rest'];
      const guard = (v, lo, hi, fallback) => Number.isFinite(v) ? clamp(v, lo, hi) : fallback;
      f.mode = modes.includes(f.mode) ? f.mode : 'idle';
      f.stateT = f.mode === 'idle' ? 0 : guard(f.stateT, .01, 2);
      f.introDone = typeof f.introDone === 'boolean' ? f.introDone : true;
      f.roarMax = CRAB_KIT.roar.duration;
      f.roarT = guard(f.roarT, 0, f.roarMax, 0);
      f.roarMouth = guard(f.roarMouth, 0, 1, 0);
      if (f.mode === 'roar' && f.roarT <= 0) { f.mode = 'idle'; f.stateT = 0; }
      f.wardLockT = guard(f.wardLockT, 0, CRAB_KIT.ward.lock, 0);
      f.ward = guard(f.ward, 0, CRAB_KIT.ward.cap, 0);
      f.wardFlash = guard(f.wardFlash, 0, CRAB_KIT.ward.duration * 3, 0);
      f.wardPulseT = guard(f.wardPulseT, 0, CRAB_KIT.ward.duration, 0);
      f.shieldT = guard(f.shieldT, 0, CRAB_KIT.shield.duration * 2, 0);
      f.shieldCd = guard(f.shieldCd, 0, CRAB_KIT.shield.cooldown * 2, CRAB_KIT.shield.first);
      f.slamCd = guard(f.slamCd, 0, CRAB_KIT.slam.cooldown * 2, CRAB_KIT.slam.first);
      f.gripCd = guard(f.gripCd, 0, CRAB_KIT.grip.cooldown * 2, CRAB_KIT.grip.first);
      f.slamDirX = Number.isFinite(f.slamDirX) ? f.slamDirX : Math.cos(f.facing || 0);
      f.slamDirY = Number.isFinite(f.slamDirY) ? f.slamDirY : Math.sin(f.facing || 0);
      f.slamResolved = f.slamResolved === true; f.grabResolved = f.grabResolved === true;
      if (!['gripHold'].includes(f.mode)) f.stateT = Math.min(f.stateT, 1.1);
    }
  }
  if (d.bossDownT === undefined) d.bossDownT = 0;
  if (!Number.isFinite(d.bossDownT) || d.bossDownT < 0 || d.bossDownT > 5) return null;
  if (d.bossDefeated !== undefined && typeof d.bossDefeated !== 'boolean') return null;
  if (d.rewardReady !== undefined && typeof d.rewardReady !== 'boolean') return null;
  // 海床布景是纯视觉的随层随机层；旧档没有这个字段，按它原本的种子与深度补生，不影响战斗存档。
  ensureDiveDecor(d, raw.seed >>> 0);
  if (!d.sites.some(s => s.kind === 'guard' || s.kind === 'boss')) return null;
  const bossLayer = raw.gunner === true ? raw.depth % 3 === 0 : raw.depth === 8;
  if (bossLayer ? (d.sites.some(s => s.kind === 'exit') || !d.sites.some(s => s.kind === 'boss')) : !d.sites.some(s => s.kind === 'exit')) return null;
  if (d.currentSiteId === undefined) d.currentSiteId = null;
  else if (d.currentSiteId !== null && (!Number.isInteger(d.currentSiteId) || !d.sites[d.currentSiteId])) return null;
  const gunnerSave = raw.gunner === true || raw.version === 4 || gunnerMode;
  const upgrades = {};
  for (const b of (gunnerSave ? GUNNER_CARDS : ALL_BOONS)) {
    const n = raw.player.upgrades?.[b.id];
    if (Number.isInteger(n) && n > 0) upgrades[b.id] = gunnerSave ? n : Math.min(b.max, n);
  }
  raw.player.upgrades = upgrades;
  raw.player.weapon = raw.player.weapon === 1 ? 1 : 0;
  raw.battleKind = ['battle', 'elite', 'boss'].includes(raw.battleKind) ? raw.battleKind : 'battle';
  if (raw.rewardContext) {
    const c = raw.rewardContext;
    if (c.type === 'start') { raw.rewardContext = { type:'start', kind:'battle', nodeId:null, diveSiteId:null }; }
    else { if (!['battle', 'relic'].includes(c.type) || !['battle', 'elite', 'boss'].includes(c.kind) || !Number.isInteger(c.diveSiteId) || !d.sites[c.diveSiteId]) return null;
    raw.rewardContext = { type: c.type, kind: c.kind, nodeId: null, diveSiteId: c.diveSiteId };
    }
  } else raw.rewardContext = null;
  const pool = gunnerSave ? GUNNER_BY_ID : raw.rewardContext?.type === 'relic' ? RELIC_BY_ID : NORMAL_BY_ID;
  const validChoices = Array.isArray(raw.rewardChoices) && raw.rewardChoices.length === 3
    && new Set(raw.rewardChoices).size === 3 && raw.rewardChoices.every(id => typeof id === 'string' && pool[id]);
  if (raw.scene === 'reward' && (!validChoices || !raw.rewardContext)) return null;
  raw.rewardChoices = validChoices ? raw.rewardChoices : [];
  return raw;
}

function snapDiveCamera() {
  cam.x = VW >= DIVE_WORLD.w ? (DIVE_WORLD.w - VW) / 2 : clamp(player.x - VW / 2, 0, DIVE_WORLD.w - VW);
  cam.y = VH >= DIVE_WORLD.h ? (DIVE_WORLD.h - VH) / 2 : clamp(player.y - VH / 2, 0, DIVE_WORLD.h - VH);
}
function resetDiveFx() {
  diveFx.sonarT = 0; diveFx.originX = player.x; diveFx.originY = player.y; diveFx.bubbleT = 0; diveFx.near = null; diveFx.saveT = 0; diveFx.transition = null;
}
function showDiveUi() { const el = $('diveUi'); if (el) el.classList.remove('hidden'); }
function hideDiveUi() { const el = $('diveUi'); if (el) el.classList.add('hidden'); }
function auditSideFx() { const fx = $('diveLog'); if (fx) fx.textContent = ''; }

function startDiveRun() {
  Sound.init();
  state.mode = 'dive'; state.scene = 'dive'; state.paused = false; state.divePaused = false;
  state.runTime = 0; state.kills = 0; state.battles = 0; state.depth = 1; state.battleKind = 'battle';
  state.runBeans = 0; state.scoreItems = 0; state.scoreEnemies = 0; state.scoreResolved = 0; state.settled = false; state.lastGlow = 0;
  state.activeRunId = Date.now().toString(36) + '-' + Math.floor(Math.random()*1e8).toString(36);
  state.runStats = { beansIn:0, beansOut:0, damageDealt:0, damageTaken:0, healed:0, crits:0, dodges:0, horners:0, dens:0, fullClear:0, badges:{} };
  state.shop = null; state.shopSiteId = null; state.metaUI = null; state.codexPage = null; state.historyView = null;
  state.rewardContext = null; state.confirmNew = false; state.confirmDive = false; state.sonarMode = false;
  enemies.length = 0; pBullets.length = 0; eBullets.length = 0; particles.length = 0; floatTexts.length = 0; slashes.length = 0; pickups.length = 0; boss = null;
  state.clearing = false; state.clearTimer = 0; state.flash = 0; state.shake = 0; state.hitStop = 0; state.hurtOverlay = 0;
  input.mouseDown = false; input.keyAttack = false; input.touchAttack = false; input.keys.clear(); resetJoy();
  state.seed = (Date.now() ^ ((Math.random() * 0x7fffffff) | 0)) >>> 0;
  if (state.menuDifficulty) state.tideDifficulty = clamp(state.menuDifficulty, 1, 10);
  gunnerMode = true; resetPlayer();
  player.hp = player.maxHp; player.weapon = 1; player.x = DIVE_WORLD.w * .13; player.y = DIVE_WORLD.h * .74; player.facing = 0; player.moving = false; player.invuln = 0;
  state.map = null;
    state.dive = createDive(1, DIVE_START_SONAR + 1, state.tideRoute || 'calm');
  populateDiveFoes(state.dive);
  player.x = state.dive.x; player.y = state.dive.y;
  hud.classList.add('hidden'); bossHud.classList.add('hidden'); overlay.innerHTML = '';
  pauseBtn.textContent = 'Ⅱ'; hurtEl.style.opacity = '0';
  buildBackground();
  resetDiveFx(); snapDiveCamera(); refreshTouchUI();
  addBeans(6 * metaLevel('t_beans'), { noBonus:true });
  if (gunN('merchantmark') > 0) addBeans(8 * gunN('merchantmark'), { noBonus:true });
  showDiveUi(); updateDiveUi();
  saveRun('dive');
  showToast('潜入活海床 · 沉睡巡卫绕着据点洄游 · F 声呐惊动潮群，珠光铳先手也能惊醒它们');
  if (metaLevel('g_start') > 0) openReward({ type:'start', kind:'battle', nodeId:null, diveSiteId:null });
}

function continueDive() {
  const save = loadDiveSave();
  if (!save) { renderMenu(); return false; }
  Sound.init();
  state.confirmNew = false; state.confirmDive = false;
  enemies.length = 0; pBullets.length = 0; eBullets.length = 0; particles.length = 0; floatTexts.length = 0; slashes.length = 0; pickups.length = 0; boss = null;
  gunnerMode = true; resetPlayer();
  if (Number.isInteger(save.difficulty)) state.tideDifficulty = clamp(save.difficulty,1,10);
  player.upgrades = { ...save.player.upgrades };
  recomputeStats();
  player.hp = clamp(save.player.hp, 1, player.maxHp);
  player.weapon = 1;
  if (player.v5) player.v5.freeDashUsed = !!save.player.freeDashUsed;
  Object.assign(state, {
    mode: 'dive', scene: 'dive', dive: save.dive, depth: save.depth, seed: save.seed >>> 0, kills: save.kills, battles: save.battles,
    runTime: save.runTime, battleKind: save.battleKind, rewardContext: save.rewardContext, rewardChoices: [], map: null,
    paused: false, divePaused: false, clearing: false, clearTimer: 0, flash: 0, shake: 0, hitStop: 0, hurtOverlay: 0, sonarMode: false,
  });
  state.runBeans = ceilCurrency(save.runBeans);
  state.scoreItems = Math.max(0, Number(save.scoreItems) || 0); state.scoreEnemies = Math.max(0, Number(save.scoreEnemies) || 0); state.scoreResolved = Math.max(0, Number(save.scoreResolved) || 0);
  state.runStats = (save.runStats && typeof save.runStats === 'object') ? { ...save.runStats } : { beansIn:0, beansOut:0, damageDealt:0, damageTaken:0, healed:0, crits:0, dodges:0, horners:0, dens:0, fullClear:0, badges:{} };
  state.runStats.beansIn = ceilCurrency(state.runStats.beansIn); state.runStats.beansOut = ceilCurrency(state.runStats.beansOut);
  state.activeRunId = save.activeRunId || (Date.now().toString(36) + '-resume'); state.shop = save.shop || null; state.shopSiteId = save.shopSiteId ?? null; state.settled = false;
  input.mouseDown = false; input.keyAttack = false; input.touchAttack = false; input.keys.clear(); resetJoy();
  pauseBtn.textContent = 'Ⅱ'; hurtEl.style.opacity = '0';
  hideDiveUi(); hud.classList.add('hidden'); bossHud.classList.add('hidden'); overlay.innerHTML = '';
  buildBackground();
  player.x = clamp(save.dive.x, DIVE_WORLD.pad, DIVE_WORLD.w - DIVE_WORLD.pad);
  player.y = clamp(save.dive.y, DIVE_WORLD.pad, DIVE_WORLD.h - DIVE_WORLD.pad);
  player.facing = save.dive.facing || 0;
  snapDiveCamera();
  const legacy = save.legacyDive === true;
  if (legacy) {
    // 旧版存档看到的是「切场作战/奖励」：续档时在原位置重建守卫，直接变成同一片活海床。
    if (save.scene === 'reward' && save.rewardContext?.diveSiteId != null) {
      const s = save.dive.sites[save.rewardContext.diveSiteId];
      if (s) { s.cleared = true; s.revealed = true; }
    }
    populateDiveFoes(save.dive);
  } else {
    enemies = save.dive.foes.map(e => JSON.parse(JSON.stringify(e)));
    boss = enemies.find(e => e.isBoss && !e.dead) || null;
  }
  if (save.scene === 'reward') {
    state.scene = 'reward';
    state.rewardChoices = save.rewardChoices.map(id => GUNNER_BY_ID[id] || BOON_BY_ID[id]).filter(Boolean);
    if (!state.rewardChoices.length) return false;
    refreshTouchUI(); Sound.reward(); renderReward(); updateDiveUi(); saveRun('reward');
    return true;
  }
  restoreDiveRewardPickups();
  resumeDive();
  showToast(legacy ? `已读取旧版潜游存档 · 第${CN_NUM[save.depth]}层，守卫回到了同一片活海床` : `已读取潜游存档 · 第${CN_NUM[save.depth]}层，鲸灵和沉睡的巡卫都还在原处`);
  return true;
}

function resumeDive() {
  const d = state.dive; if (!d) return false;
  state.scene = 'dive'; state.paused = false; state.divePaused = false; state.clearing = false; state.clearTimer = 0;
  state.mode = 'dive'; state.battleKind = 'battle'; state.rewardContext = null; state.sonarMode = false;
  // 只用原始字段恢复玩家位置；不重建/清空任何守卫、弹幕、掉落或己方子弹。海床在你选潮印时仍活着。
  player.weapon = 1; player.hurtFlash = 0; player.hitFlash = 0; player.trail = []; player.dashTime = 0; player.moving = false; player.dashHit.clear();
  player.invuln = Math.max(player.invuln || 0, .32);
  input.mouseDown = false; input.keyAttack = false; input.touchAttack = false; input.keys.clear(); resetJoy();
  overlay.innerHTML = ''; hud.classList.add('hidden'); bossHud.classList.add('hidden'); hurtEl.style.opacity = '0';
  if (diveFx.sonarT <= 0) diveFx.sonarT = 0;
  diveFx.saveT = 0;
  showDiveUi(); refreshTouchUI(); updateDiveUi(); saveRun('dive');
  return true;
}

function openChapterChoice() {
  input.mouseDown = false; input.keyAttack = false; input.touchAttack = false; input.keys.clear(); refreshTouchUI();
  state.scene = 'routePick'; state.pendingChapter = true; hideDiveUi();
  const cards = ['calm','wreck','surge'].map(id => { const r = V5_ROUTES[id]; return `<button class="route-pick-card" data-chapter-route="${id}" type="button"><b>${r.name}</b><small>${r.desc}</small></button>`; }).join('');
  overlay.innerHTML = `<section class="screen reward-screen chapter-pick"><div class="end-kicker">第${CN_NUM[state.depth + 1]}层之前 · 选一条潮路</div><h2 class="reward-title">潮心换路</h2><p class="reward-sub">每到章末可以重选下一章的潮路；当前潮贝、潮印和生命都会保留。</p><div class="cards route-cards">${cards}</div></section>`;
}
function chooseChapterRoute(route) {
  if (!['calm','wreck','surge'].includes(route)) return;
  state.tideRoute = route; state.pendingChapter = false; state.scene = 'dive'; overlay.innerHTML = ''; showDiveUi(); descendDive({ force:true, nextRoute:route });
}
function descendDive(opts = {}) {
  const d = state.dive;
  if (!d || state.depth >= 12) return false;
  if (!opts.force) {
    if (state.scene !== 'dive' || !diveExitOpen(d)) return false;
    if (gunnerMode && state.depth % 3 === 0) { openChapterChoice(); return true; }
  }
  if (opts.nextRoute) state.tideRoute = opts.nextRoute;
  const oldDepth = state.depth, vortex = d.sites.find(s => s.kind === 'exit');
  const ox = vortex ? vortex.x - cam.x : VW / 2, oy = vortex ? vortex.y - cam.y : VH / 2;
  state.depth += 1;
  state.dive = createDive(state.depth, d.sonar, opts.nextRoute || d.route || state.tideRoute || 'calm');
  player.x = state.dive.x; player.y = state.dive.y; player.facing = 0; player.moving = false; player.invuln = 0;
  state.battleKind = 'battle'; state.rewardContext = null; state.clearing = false; state.clearTimer = 0; state.roomTime = 0;
  clearPlayerDebuffs(); bossFx.length = 0;
  enemies.length = 0; pBullets.length = 0; eBullets.length = 0; particles.length = 0; floatTexts.length = 0; slashes.length = 0; pickups.length = 0; boss = null;
  state.bossDead = false;
  populateDiveFoes(state.dive);
  if (gunN('moist') > 0) healPlayer(10 * gunN('moist'), true);
  if (gunN('merchantmark') > 0) addBeans(8 * gunN('merchantmark'), { noBonus:true });
  if (metaLevel('s_layer') > 0) healPlayer(Math.round(player.maxHp * .06 * metaLevel('s_layer')), true);
  if (player.v5) player.v5.freeDashUsed = false;
  buildBackground(); resetDiveFx(); snapDiveCamera(); updateDiveUi(); saveRun('dive');
  diveFx.transition = { t: 0, dur: 1.5, ox, oy, fromDepth: oldDepth, toDepth: state.depth };
  const meta = depthMetaAt(state.depth);
  Sound.init();
  // 一圈往下沉的潮汐琶音：从明亮的出口落进更深的调子，越往下越宽、越蓝。
  [[659.25, .09, .025, -150, 0], [523.25, .1, .03, -140, .07], [392, .12, .032, -130, .15], [293.66, .16, .026, -105, .25], [196, .3, .034, -78, .34]]
    .forEach(([hz, gap, vol, drop, delay]) => Sound.tone(hz, .26 + gap * 2, 'sine', vol, drop, delay));
  Sound.tone(783.99, .34, 'triangle', .018, 210, .02); Sound.tone(261.63, .48, 'sine', .027, 60, .38);
  burst(player.x, player.y, '#a9f4ff', 18, 170, .85, 3.2, 'bubble');
  ripple(player.x, player.y, '#ffc2df', 20, 190, .75, 2.4);
  ripple(player.x, player.y, '#8befff', 32, 290, .95, 1.8);
  showToast(`穿过涡流 · 第${CN_NUM[state.depth]}层「${meta.name}」`);
  return true;
}

function useDiveSonar() {
  if (state.scene !== 'dive' || state.divePaused || !state.dive) return false;
  const d = state.dive;
  if (d.sonar <= 0) {
    showToast('声呐还在回气 · 打赢一场守卫会恢复 1 枚');
    Sound.tone(170, .14, 'sine', .028, -35);
    return false;
  }
  d.sonar -= 1;
  // 观潮：声呐响过后的 5 秒内提高武器伤害，从实际使用声呐的这一刻起算。
  if (gunN('watchtide') > 0 && player.v5) player.v5.watchUntil = state.runTime + 5;
  diveFx.sonarT = diveFx.sonarDur; diveFx.originX = player.x; diveFx.originY = player.y;
  const found = [], alarmed = [];
  for (const s of d.sites) {
    if (s.cleared || Math.hypot(s.x - player.x, s.y - player.y) > DIVE_SONAR_RADIUS) continue;
    const wasRevealed = s.revealed;
    const combatSite = s.kind === 'guard' || s.kind === 'elite' || s.kind === 'boss';
    if (combatSite && !s.alerted) {
      // 声呐不只照出轮廓：回波会惊醒回声所及的整片潮群，它们从各自的据点主动追来。
      const target = enemies.find(e => !e.dead && e.diveSiteId === s.id && e.diveRole !== 'minion');
      if (target) { wakeDiveEnemy(target, { sonar: true, quiet: true }); alarmed.push(s); }
    }
    if (!wasRevealed) {
      s.revealed = true; found.push(s);
      ripple(s.x, s.y, DIVE_SITE_META[s.kind].color, 16, 110, .55, 2);
      burst(s.x, s.y, DIVE_SITE_META[s.kind].color, 7, 70, .7, 2.6);
    }
  }
  // 自由游群也吃声呐：回波范围内只要有一名成员被照到，整支游群一起醒来并留下声纹。
  let freeAlarmed = 0;
  if (gunnerMode) for (const o of enemies) {
    if (o.dead || o.v6FreeGroup == null || o.aggro || o.spawnT > .28) continue;
    if (Math.hypot(o.x - player.x, o.y - player.y) <= DIVE_SONAR_RADIUS) { wakeDiveEnemy(o, { sonar: true, quiet: true }); freeAlarmed += 1; }
  }
  // 白鲸 · 回声定位：被声呐照到的醒敌留下 8 秒声纹，武器命中额外积累 15% 失衡。
  for (const o of enemies) if (!o.dead && !o.v6Den && o.spawnT <= .28 && Math.hypot(o.x - player.x, o.y - player.y) <= DIVE_SONAR_RADIUS) { v5Enemy(o).sonarMarkUntil = state.runTime + 8; }
  for (const s of alarmed) {
    const m = DIVE_SITE_META[s.kind];
    ripple(s.x, s.y, '#ffd28a', 24, 250, .78, 2.8);
    burst(s.x, s.y, '#ffd6a2', 14, 170, .7, 3.4, 'bubble');
  }
  let message;
  if (alarmed.length) {
    const wakeNames = alarmed.slice(0, 2).map(s => `「${DIVE_SITE_META[s.kind].label}」`).join('、');
    message = `声呐回波 · 惊醒 ${wakeNames}${alarmed.length > 2 ? ` 等 ${alarmed.length} 处` : ''}的巡卫，潮群循声追来了！`;
    if (found.length && found.length > alarmed.length) message = `声呐回波 · 探明 ${found.length} 处，并惊醒 ${wakeNames}的巡卫！`;
  } else if (found.length) {
    const names = found.slice(0, 2).map(s => `「${DIVE_SITE_META[s.kind].label}」`).join('、');
    message = `声呐回波 · 探明 ${names}${found.length > 2 ? ` 等 ${found.length} 处` : ''}`;
  } else if (freeAlarmed) message = `声呐回波 · 惊醒 ${freeAlarmed} 支自由游群，它们循声追来了！`;
  else message = '声呐回荡 · 附近没有新的回响，换个地方再听听';
  if (alarmed.length && freeAlarmed) message = `${message.replace(/的巡卫.*$/, '的巡卫')}，另有 ${freeAlarmed} 支自由游群循声而来！`;
  d.log.unshift(message); if (d.log.length > 6) d.log.length = 6;
  Sound.init(); Sound.tone(880, .24, 'sine', .036, -250); Sound.tone(1318.5, .34, 'sine', .022, -360, .085);
  if (alarmed.length || freeAlarmed) { Sound.tone(196, .34, 'triangle', .035, 86, .05); Sound.tone(146.83, .42, 'triangle', .028, 64, .11); }
  showToast(message);
  updateDiveUi(); saveRun('dive');
  return true;
}

function triggerDiveSite(site) {
  const d = state.dive;
  if (!d || state.scene !== 'dive' || state.divePaused || site.cleared) return false;
  const meta = DIVE_SITE_META[site.kind];
  if (site.kind === 'guard' || site.kind === 'elite' || site.kind === 'boss') return false;
  if (site.kind === 'relic') {
    d.x = player.x; d.y = player.y; d.facing = player.facing; d.currentSiteId = site.id;
    d.log.unshift('潮底遗珍轻轻张开壳，暖金色的潮光涌了出来。'); if (d.log.length > 6) d.log.length = 6;
    openReward({ type: 'relic', kind: 'battle', nodeId: null, diveSiteId: site.id });
    return true;
  }
  if (site.kind === 'spring') {
    const before = player.hp;
    const springPct = diveDepthPlan(d.depth).springHealPct;
    healPlayer(Math.round(player.maxHp * springPct), true);
    const got = Math.round(player.hp - before);
    site.revealed = true; site.cleared = true;
    const msg = got > 0 ? `珊瑚泉温热的潮光涌入身体，回复 ${got} 点生命（${Math.round(springPct * 100)}% 最大生命）。` : '珊瑚泉的暖光拂过，潮灵之息已经是满的。';
    d.log.unshift(msg); if (d.log.length > 6) d.log.length = 6;
    burst(site.x, site.y - 10, '#7df3dc', 16, 130, .85, 3, 'bubble');
    Sound.init(); Sound.tone(523.25, .25, 'sine', .032, 180); Sound.tone(783.99, .3, 'sine', .022, 140, .09);
    showToast(msg); updateDiveUi(); saveRun('dive');
    return true;
  }
  if (site.kind === 'wreck') {
    d.x = player.x; d.y = player.y; d.facing = player.facing; d.currentSiteId = site.id;
    const cost = Math.max(1, Math.round(player.maxHp * .18));
    player.hp = Math.max(1, player.hp - cost);
    addText(player.x, player.y - 38, '撬开沉船 · 生命 -' + cost, '#ffb99e', 17);
    if (gunN('salvage') > 0) {
      healPlayer(cost, true);
      addBeans(15 * gunN('salvage'), { noBonus:true });
      addText(player.x, player.y - 58, `打捞 · 返血 ${cost} / 潮贝 +${15 * gunN('salvage')}`, '#ffe0a1', 15);
    }
    d.log.unshift('沉船的铁锁松动，三枚金印在暗舱里醒来。'); if (d.log.length > 6) d.log.length = 6;
    updateDiveUi();
    openReward({ type:'relic', kind:'battle', nodeId:null, diveSiteId:site.id });
    return true;
  }
  if (site.kind === 'tablet') {
    for (const o of d.sites) if (o.kind !== 'exit' && o.kind !== 'boss') o.revealed = true;
    d.sonar = Math.min(sonarCap(), (d.sonar || 0) + 1);
    site.revealed = true; site.cleared = true;
    const msg = '观潮碑映出整层暗礁，声呐回气 +1 枚。';
    d.log.unshift(msg); if (d.log.length > 6) d.log.length = 6;
    ripple(site.x, site.y, '#b8baff', 26, 380, .9, 2.6); showToast(msg); updateDiveUi(); saveRun('dive');
    return true;
  }
  if (site.kind === 'shop') {
    d.x = player.x; d.y = player.y; d.facing = player.facing; d.currentSiteId = site.id;
    openShop(site); return true;
  }
  if (site.kind === 'exit') {
    if (!diveExitOpen(d)) {
      showToast('涡流仍沉睡着 · 先攻克任意一处守卫或精锐据点取得潮钥');
      Sound.tone(170, .16, 'sine', .026, -25);
      return false;
    }
    return descendDive();
  }
  return false;
}

function updateDive(dt) {
  const d = state.dive;
  if (!d || state.scene !== 'dive' || state.mode !== 'dive') return;
  if (state.divePaused) { updateEffects(dt * .3); return; }
  state.runTime += dt;
  if (diveFx.transition) {
    diveFx.transition.t += dt;
    if (diveFx.transition.t >= diveFx.transition.dur) diveFx.transition = null;
  }
  // 和经典战斗共用同一套小鲸灵行动、全部守卫 AI、弹幕、掉落与相机；
  // 区别只在世界边界与「活海床」规则：这里的守卫有沉睡/巡游态，不靠切场景开战。
  updatePlayer(dt);
  if (state.scene !== 'dive') return;
  updateEnemies(dt);
  if (state.scene !== 'dive') return;
  updatePBullets(dt); updateEBullets(dt); updatePickups(dt); updateBossFx(dt);
  updateV6Hazards(dt);
  if (state.scene !== 'dive') return;
  updateDiveReinforcements(d, dt);
  updateEffects(dt);
  d.x = player.x; d.y = player.y; d.facing = player.facing;
  d.threat = enemies.reduce((n, e) => n + (!e.dead && e.aggro ? 1 : 0), 0);
  // 潜游时位置、守卫和掉落状态都会自动落盘：刷新后仍在这片活海床，而不是回到切场前的起点。
  diveFx.saveT += dt;
  if (diveFx.saveT >= .35) { diveFx.saveT = 0; saveRun('dive'); }
  if (diveFx.sonarT > 0) diveFx.sonarT = Math.max(0, diveFx.sonarT - dt);
  updateCamera(dt);
  if (d.bossDefeated) {
    d.bossDownT = Math.max(0, d.bossDownT - dt);
    if (d.bossDownT <= 0) { if (state.depth >= 12) finishRun(true); else openChapterChoice(); return; }
    updateDiveUi();
    return;
  }
  let reached = null, near = null, best = DIVE_DISCOVER, nearShop = null;
  for (const s of d.sites) {
    if (s.cleared) continue;
    const meta = DIVE_SITE_META[s.kind];
    const dist = Math.hypot(player.x - s.x, player.y - s.y);
    if (!s.revealed && dist <= DIVE_DISCOVER) {
      s.revealed = true;
      const msg = `近处有暗光流动 · 发现「${meta.label}」`;
      d.log.unshift(msg); if (d.log.length > 6) d.log.length = 6;
      ripple(s.x, s.y, meta.color, 14, 100, .6, 2); Sound.tone(660, .18, 'sine', .022, 160);
      showToast(msg); saveRun('dive');
    }
    // 潮汐商船改为主动登船：触手可及的触发圈里只亮出「按 Enter 登船」提示，不自动弹入商店。
    if (s.kind === 'shop') {
      if (s.revealed && dist <= DIVE_TRIGGER) { nearShop = s; near = { site: s, dist, locked: false, shop: true }; }
      continue;
    }
    // 守卫不靠触碰格子开战；只有遗珍、泉眼、沉船、观潮碑与涡流需要靠近触发。巡卫沉睡时擦肩不醒，声呐回波或先手命中才惊动整群。
    const interactive = s.kind === 'relic' || s.kind === 'spring' || s.kind === 'exit' || s.kind === 'wreck' || s.kind === 'tablet';
    if (interactive && s.revealed && dist < best) { best = dist; near = { site: s, dist, locked: s.kind === 'exit' && !diveExitOpen(d) }; }
    if (interactive && s.revealed && dist <= DIVE_TRIGGER && !reached && !(s.kind === 'exit' && !diveExitOpen(d))) reached = s;
  }
  diveFx.near = near; diveFx.nearShopId = nearShop ? nearShop.id : null;
  if (reached) { triggerDiveSite(reached); return; }
  updateDiveUi();
}

function statusChipsHtml(includeAngler) {
  const chips = [];
  if (player.grabT > 0) chips.push(`<span class="debuff bite"><i>擒拿</i>巨钳拖拽 ${Math.max(0, player.grabT).toFixed(1)}s 后重摔 · 连点空格挣脱 ${Math.min(player.grabNeed || CRAB_KIT.grip.mash, player.grabMash || 0)}/${player.grabNeed || CRAB_KIT.grip.mash}</span>`);
  if (player.stunT > 0) chips.push(`<span class="debuff stun"><i>眩晕</i>岩刺震击 · 剩 ${Math.max(0, player.stunT).toFixed(1)}s · 无法移动/闪避/开火</span>`);
  if (includeAngler && player.biteT > 0) chips.push(`<span class="debuff bite"><i>咬合</i>被钳住 ${Math.max(0, player.biteT).toFixed(1)}s · 连点空格挣脱 ${Math.min(player.biteNeed, player.biteMash || 0)}/${player.biteNeed}</span>`);
  if (includeAngler && player.bleedT > 0) chips.push(`<span class="debuff bleed"><i>流血</i>每 ${ANGLER_KIT.bleedTick}s 受伤 · 剩 ${Math.max(0, player.bleedT).toFixed(1)}s</span>`);
  if (includeAngler && player.confusionT > 0) chips.push(`<span class="debuff confuse"><i>灯惑</i>珠光弹偏离且无伤害 · 剩 ${Math.max(0, player.confusionT).toFixed(1)}s</span>`);
  if (state.scene === 'dive' || state.scene === 'playing') {
    const field = crabFieldAt(player.x, player.y);
    if (field.pressure) chips.push(`<span class="debuff pressure"><i>深压</i>铳与闪避回速 ×${CRAB_KIT.pressure.skillSlow.toFixed(2)}</span>`);
    if (field.gravity) chips.push(`<span class="debuff gravity"><i>重力场</i>移速 ×${CRAB_KIT.shield.slow.toFixed(2)} · 向巨螯下压牵引 · 珠光弹偏转减速</span>`);
  }
  const sig = chips.join('|');
  return { chips, sig };
}

function paintStatus(id, includeAngler) {
  const el = $(id); if (!el) return;
  const { chips, sig } = statusChipsHtml(includeAngler);
  if (el.dataset.sig !== sig) { el.innerHTML = sig; el.dataset.sig = sig; el.classList.toggle('has', chips.length > 0); }
}

function updateDiveUi() {
  const d = state.dive; if (!d) return;
  const set = (id, text) => { const el = $(id); if (el && el.textContent !== text) el.textContent = text; };
  const meta = depthMetaAt(state.depth);
  set('diveDepthName', `第${CN_NUM[state.depth]}层 · ${meta.name}`);
  set('diveHpText', `${Math.ceil(Math.max(0, player.hp))} / ${player.maxHp}`);
  set('diveBeansText', `${ceilCurrency(state.runBeans)} 枚`);
  const hp = $('diveHpFill');
  if (hp) { hp.style.width = clamp(player.hp / player.maxHp * 100, 0, 100).toFixed(1) + '%'; hp.classList.toggle('low', player.hp / player.maxHp <= .3); }
  const heat = battleHeat(state.battles);
  set('diveHeatText', `潮阶 ${state.tideDifficulty}·${v5Difficulty().name}${gunnerMode ? ' · ' + (V5_ROUTES[d.route||'calm']?.name||'') : ''}${heat.stacks > 0 ? ` · 战潮 +${heat.hpPct}%血 / +${heat.damagePct}%伤` : ''}`);
  paintStatus('diveStatus', true);
  refreshDiveDashTouch();
  const nodeCount = ` · 本层节点 ${d.sites.length} 处`;
  if (isBossDepth(state.depth)) {
    const bossAlive = enemies.find(e => e.isBoss && !e.dead);
    boss = bossAlive || null;
    set('diveObjective', (d.bossDefeated ? '巨螯已伏 · 潮心归位' : bossAlive && bossAlive.aggro ? '讨伐渊底巨螯 · 它醒了！' : '渊底巨螯沉睡着 · 讨伐它，带回潮心') + nodeCount);
  } else {
    const rests = d.sites.filter(s => !s.cleared && (s.kind === 'guard' || s.kind === 'elite'));
    const awake = rests.filter(s => s.alerted).length;
    set('diveObjective', `潮印据点 ${rests.length} 处 · 已惊醒 ${awake} · 涡流${diveExitOpen(d) ? '潮钥已得 · 已开启' : '待潮钥'}${nodeCount}`);
  }
  // Boss 血条沿用原 HUD；潜游时也挂在屏幕上，不再等到下一场切场房才出现。
  const showBoss = !!boss && !boss.dead && isBossDepth(state.depth);
  bossHud.classList.toggle('hidden', !showBoss);
  if (showBoss) {
    const bf = $('bossFill'); if (bf) bf.style.width = clamp(boss.hp / boss.maxHp * 100, 0, 100).toFixed(1) + '%';
    const bp = $('bossPhase'); if (bp) bp.textContent = boss.phaseTwo ? '第二阶段 · 潮压失控' : boss.aggro ? '潮压 · 已惊醒' : '潮压 · 沉睡中';
  }
  const btn = $('btnDiveSonar');
  if (btn) {
    btn.classList.toggle('empty', d.sonar <= 0);
    btn.classList.toggle('pulsing', diveFx.sonarT > 0);
    btn.setAttribute('aria-disabled', String(d.sonar <= 0));
    const tip = d.sonar > 0 ? `发出回声，探明 ${DIVE_SONAR_RADIUS / 10} 米内的据点；回波也会惊醒巡卫，让它们主动追来` : '声呐正在回气，清退一处守卫会恢复 1 枚';
    if (btn.title !== tip) btn.title = tip;
    const em = btn.querySelector('em');
    if (em) { const k = `${keyDisplay(v6Bindings.sonar)} · 轻触发声`; if (em.textContent !== k) em.textContent = k; }
  }
  set('diveSonarText', `${d.sonar} / ${sonarCap()} 枚`);
  const prompt = $('divePrompt');
  if (prompt) {
    const near = diveFx.near;
    if (near) {
      const m = DIVE_SITE_META[near.site.kind];
      const text = near.site.kind === 'shop'
        ? (document.body.classList.contains('touch-device') ? '点按登船 · 潮汐商船' : '按 Enter 登船 · 潮汐商船')
        : near.locked ? '涡流沉眠 · 攻克任意一处守卫或精锐据点取潮钥' : near.site.kind === 'relic' ? '靠近即触发 · 潮底遗珍（可选）' : near.site.kind === 'exit' ? '漂入涡流 · 下潜更深的海床' : `靠近即触发 · ${m.label}`;
      if (prompt.textContent !== text) prompt.textContent = text;
      prompt.classList.add('show');
      prompt.classList.toggle('shop', near.site.kind === 'shop');
      prompt.style.setProperty('--prompt-color', near.locked ? '#9bb6c5' : m.color);
    } else prompt.classList.remove('show', 'shop');
  }
}

function drawDiveKelp(x, gy, i, t, pal) {
  const h = 58 + diveHash(i, 12) * 94;
  const col = i % 3 === 0 ? '#55d6cb' : i % 3 === 1 ? '#6fb6ff' : '#7b92db';
  ctx.save(); ctx.lineCap = 'round';
  for (let s = 0; s < 3; s++) {
    const sway = Math.sin(t * .95 + i * 1.4 + s * 1.2) * (10 + s * 2);
    const ox = (s - 1) * 8, top = gy - h - s * 10;
    ctx.strokeStyle = hexToRgba(col, .42 + s * .08); ctx.lineWidth = s === 1 ? 4.4 : 3.2;
    ctx.beginPath(); ctx.moveTo(x + ox, gy + 5);
    ctx.bezierCurveTo(x + ox + sway * .35, gy - h * .3, x + ox - sway * .55, gy - h * .65, x + ox + sway, top);
    ctx.stroke();
    ctx.fillStyle = hexToRgba(pal.glow, .34); ctx.beginPath(); ctx.arc(x + ox + sway, top, 2.2, 0, TAU); ctx.fill();
  }
  ctx.restore();
}
function drawDiveCoral(x, gy, i, t, pal) {
  const h = 34 + diveHash(i, 18) * 56;
  const cols = ['#ff8fa7', pal.accent, '#ffbf8d', '#9b8bff'];
  const col = cols[i % cols.length];
  const sway = Math.sin(t * .72 + i * 1.1) * 3.2;
  ctx.save(); ctx.globalAlpha = .68; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (let s = -2; s <= 2; s++) {
    const len = h * (.58 + (2 - Math.abs(s)) * .11) * (.85 + diveHash(i + s * 7, 3) * .25);
    const ang = -Math.PI / 2 + s * .3 + sway * .012;
    const mx = x + Math.cos(ang) * len * .55 + s * 3, my = gy + Math.sin(ang) * len * .55;
    const ex = x + Math.cos(ang) * len + s * 7 + sway, ey = gy + Math.sin(ang) * len;
    ctx.strokeStyle = col; ctx.lineWidth = 4.4 - Math.abs(s) * .55;
    ctx.beginPath(); ctx.moveTo(x + s * 2, gy + 3); ctx.quadraticCurveTo(mx, my, ex, ey); ctx.stroke();
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(ex, ey, 3.2 - Math.abs(s) * .35, 0, TAU); ctx.fill();
    const bx = lerp(mx, ex, .35) + 7 * (s >= 0 ? 1 : -1), by = lerp(my, ey, .35) - 4;
    ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(bx, by); ctx.stroke();
    ctx.fillStyle = 'rgba(255,240,230,.55)'; ctx.beginPath(); ctx.arc(bx, by, 1.7, 0, TAU); ctx.fill();
  }
  ctx.restore();
}
function drawDiveRock(x, gy, i, pal) {
  const w = 26 + diveHash(i, 21) * 38, h = 16 + diveHash(i, 22) * 28;
  ctx.save(); ctx.translate(x, gy + 8);
  ctx.fillStyle = 'rgba(4,20,33,.82)'; ctx.strokeStyle = 'rgba(84,171,194,.24)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(-w, 0); ctx.quadraticCurveTo(-w * .86, -h * .78, -w * .3, -h);
  ctx.quadraticCurveTo(w * .18, -h * 1.12, w * .53, -h * .6); ctx.quadraticCurveTo(w * .84, -h * .3, w, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(143,228,244,.22)';
  for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(-w * .35 + k * w * .34, -h * (.35 + (k % 2) * .22), 1.8, 0, TAU); ctx.fill(); }
  ctx.restore();
}
function abyssMapImage(depth = state.depth) {
  if (!ABYSS_MAP_ART || !Array.isArray(ABYSS_MAP_ART.depths)) return null;
  const index = clamp(Math.round(Number(depth) || 1), 1, ABYSS_MAP_ART.depths.length);
  const img = amap.frames[index];
  return img && img.complete && img.naturalWidth ? img : null;
}
/**
 * 把拆件从原画本色涂成「这一层的海床」：收饱和、压住中间调，再乘上该层底图的
 * 环境色与深浅。结果按深度缓存成小画布，只着色一次；不是加色发光，也没有第二层滤镜。
 */
function decorLayer(depth = state.depth) {
  const art = ABYSS_DECOR_ART, maps = ABYSS_MAP_ART;
  if (!art || !maps || !Array.isArray(art.items) || !Array.isArray(maps.grades) || !adecor.ready) return null;
  const di = clamp(Math.round(Number(depth) || 1), 1, maps.grades.length);
  if (adecor.layers[di]) return adecor.layers[di];
  const grade = maps.grades[di - 1], paint = art.painting || {};
  if (!grade || !Array.isArray(grade.tint)) return null;
  const layer = new Array(art.items.length).fill(null);
  for (let i = 0; i < art.items.length; i++) {
    const def = art.items[i], src = adecor.images[i];
    if (!src || !src.complete || !src.naturalWidth) continue;
    const cv = document.createElement('canvas');
    cv.width = def.w; cv.height = def.h;
    const cx = cv.getContext('2d', { willReadFrequently: true });
    cx.imageSmoothingEnabled = false;
    cx.drawImage(src, 0, 0, def.w, def.h);
    const img = cx.getImageData(0, 0, def.w, def.h), data = img.data;
    const look = paint[def.key] || paint[def.kind] || { sat: 1, gain: 1 };
    const sat = look.sat == null ? 1 : look.sat, gain = (look.gain == null ? 1 : look.gain) * grade.tone;
    for (let p = 0; p < data.length; p += 4) {
      if (!data[p + 3]) continue;
      const r = data[p] / 255, g = data[p + 1] / 255, b = data[p + 2] / 255;
      const luma = r * .299 + g * .587 + b * .114;
      data[p] = Math.round(clamp((luma + (r - luma) * sat) * gain * grade.tint[0], 0, 1) * 255);
      data[p + 1] = Math.round(clamp((luma + (g - luma) * sat) * gain * grade.tint[1], 0, 1) * 255);
      data[p + 2] = Math.round(clamp((luma + (b - luma) * sat) * gain * grade.tint[2], 0, 1) * 255);
    }
    cx.putImageData(img, 0, 0);
    layer[i] = cv;
  }
  adecor.layers[di] = layer;
  return layer;
}
/** 环境着色后的像素布景：先在根脚铺柔和接地影，再让小物贴地生长；没有霓虹叠光。 */
function drawAbyssDecor(t) {
  const d = state.dive, art = ABYSS_DECOR_ART;
  if (!d || !art || !Array.isArray(art.items) || !Array.isArray(d.decor)) return;
  const layer = decorLayer(state.depth);
  if (!layer) return;
  const ordered = d.decor.slice().sort((a, b) => a.y - b.y);
  // 一、接地：根脚下方一小块柔暗，不描边、不整图投影。
  ctx.save();
  for (const o of ordered) {
    const def = art.items[o.i], img = layer[o.i];
    if (!def || !img) continue;
    const w = def.w * def.scale, h = def.h * def.scale, kind = def.kind;
    const spread = kind === 'landmark' ? .43 : kind === 'pearl' ? .50 : kind === 'coral' ? .49 : .50;
    const drop = kind === 'landmark' ? Math.max(8, h * .078) : kind === 'pearl' ? Math.max(5, h * .115) : kind === 'coral' ? Math.max(4, h * .095) : Math.max(3, h * .068);
    const strength = (kind === 'landmark' ? .36 : kind === 'pearl' ? .42 : .37) * (.94 + .06 * Math.sin(o.phase * TAU));
    ctx.save();
    ctx.translate(o.x, o.y - Math.max(1.5, h * .028));
    ctx.scale(w * spread, drop);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, `rgba(4,10,19,${strength})`);
    g.addColorStop(.52, `rgba(4,10,19,${(strength * .66).toFixed(3)})`);
    g.addColorStop(1, 'rgba(4,10,19,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, 1, 0, TAU); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  // 二、把已着色的布景画上去；珠贝只留一丝呼吸，不再额外提亮。
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  for (const o of ordered) {
    const def = art.items[o.i], img = layer[o.i];
    if (!def || !img) continue;
    const w = def.w * def.scale, h = def.h * def.scale, kind = def.kind;
    ctx.save();
    ctx.translate(o.x, o.y);
    if (kind === 'weed') ctx.rotate(Math.sin(t * 1.05 + o.phase * TAU) * .043 + Math.sin(t * .38 + o.x * .004) * .018);
    else if (kind === 'coral') ctx.rotate(Math.sin(t * .62 + o.phase * TAU) * .012);
    if (o.flip) ctx.scale(-1, 1);
    ctx.globalAlpha = kind === 'landmark' ? .96 : kind === 'pearl' ? .93 + .025 * Math.sin(t * 1.55 + o.phase * TAU)
      : kind === 'coral' ? .95 : .95;
    ctx.drawImage(img, -w / 2, -h, w, h);
    ctx.restore();
  }
  ctx.restore();
}
function drawDiveTerrain(t, pal) {
  const W = DIVE_WORLD.w, H = DIVE_WORLD.h;
  const bed = abyssMapImage(state.depth);
  if (bed) {
    ctx.save(); ctx.imageSmoothingEnabled = false;
    ctx.drawImage(bed, 0, 0, W, H);
    ctx.restore();
    drawAbyssDecor(t);
    return;
  }
  // 沉没的石柱与断拱：只是远景的呼吸，不挡路。
  ctx.save();
  for (let i = 0; i < 6; i++) {
    const bx = 110 + i * 400 + (diveHash(i, 1) - .5) * 95;
    const bh = 195 + diveHash(i, 2) * 180, by = H - 112 + Math.sin(bx * .006) * 10, bw = 46 + diveHash(i, 3) * 22;
    if (i % 2 === 0) {
      ctx.strokeStyle = 'rgba(23,80,104,.36)'; ctx.lineWidth = 22; ctx.lineCap = 'butt';
      ctx.beginPath(); ctx.arc(bx + 198, by - bh + 20, 202, Math.PI * 1.04, Math.PI * 1.68); ctx.stroke();
    }
    const g = ctx.createLinearGradient(0, by - bh, 0, by);
    g.addColorStop(0, 'rgba(21,82,108,.4)'); g.addColorStop(1, 'rgba(3,18,31,.84)');
    ctx.fillStyle = g; ctx.beginPath();
    ctx.moveTo(bx - bw / 2, by); ctx.lineTo(bx - bw / 2, by - bh + 16); ctx.lineTo(bx - bw / 2 + 9, by - bh);
    ctx.lineTo(bx + bw / 2 - 8, by - bh); ctx.lineTo(bx + bw / 2, by - bh + 16); ctx.lineTo(bx + bw / 2, by); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(36,110,137,.38)'; ctx.fillRect(bx - bw / 2 - 9, by - bh - 9, bw + 18, 12); ctx.fillRect(bx - bw / 2 + 3, by - bh + 12, bw - 4, 3);
    ctx.strokeStyle = 'rgba(117,236,255,.17)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(bx - 4, by - bh + 33); ctx.lineTo(bx + 4, by - bh + 47); ctx.lineTo(bx - 5, by - bh + 63); ctx.lineTo(bx + 3, by - bh + 78); ctx.stroke();
    ctx.beginPath(); ctx.arc(bx + 4, by - bh + 93, 5, 0, TAU); ctx.stroke();
  }
  ctx.restore();
  const groundAt = x => H - 114 + Math.sin(x * .006 + state.depth * .9) * 15 + Math.sin(x * .013 + 1) * 6;
  ctx.save();
  ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(0, groundAt(0));
  for (let x = 32; x <= W; x += 32) ctx.lineTo(x, groundAt(x));
  ctx.lineTo(W, H); ctx.closePath();
  const gg = ctx.createLinearGradient(0, H - 260, 0, H);
  gg.addColorStop(0, state.depth >= 5 ? 'rgba(31,26,68,.32)' : 'rgba(9,63,79,.28)'); gg.addColorStop(.42, state.depth >= 5 ? 'rgba(20,20,51,.91)' : 'rgba(6,40,55,.93)'); gg.addColorStop(1, '#020912');
  ctx.fillStyle = gg; ctx.fill();
  ctx.strokeStyle = hexToRgba(pal.glow, .24); ctx.lineWidth = 2; ctx.beginPath();
  for (let x = 0; x <= W; x += 32) { const y = groundAt(x); if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); } ctx.stroke();
  ctx.strokeStyle = 'rgba(141,232,248,.08)'; ctx.lineWidth = 1.1;
  for (let i = 0; i < 24; i++) {
    const x = 40 + i * 94 + diveHash(i, 5) * 55, y = groundAt(x) + 20 + diveHash(i, 6) * 65;
    ctx.beginPath(); ctx.ellipse(x, y, 20 + diveHash(i, 8) * 26, 4 + diveHash(i, 9) * 3, -.06, 0, Math.PI * 1.3); ctx.stroke();
  }
  // 一只沉在海底的古老罗盘盘面，潮光像还在为它计时。
  const haloX = 380, haloY = groundAt(haloX) - 30;
  ctx.save(); ctx.translate(haloX, haloY); ctx.scale(1, .42); ctx.globalAlpha = .36;
  ctx.strokeStyle = hexToRgba(pal.glow, .6); ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(0, 0, 112, 0, TAU); ctx.stroke();
  ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 86, 0, TAU); ctx.stroke();
  ctx.rotate(t * .035); ctx.setLineDash([12, 10]); ctx.beginPath(); ctx.arc(0, 0, 99, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
  for (let i = 0; i < 8; i++) { ctx.rotate(Math.PI / 4); ctx.beginPath(); ctx.moveTo(0, -82); ctx.lineTo(0, -96); ctx.stroke(); }
  ctx.restore();
  for (let i = 0; i < 30; i++) {
    const x = 34 + (i + .5) * W / 30 + (diveHash(i, 7) - .5) * 48, gy = groundAt(x) + 4;
    const kind = Math.floor(diveHash(i, 11) * 3);
    if (kind === 0) drawDiveKelp(x, gy, i, t, pal); else if (kind === 1) drawDiveCoral(x, gy, i, t, pal); else drawDiveRock(x, gy, i, pal);
  }
  ctx.restore();
}

function drawDiveSite(t, s, d) {
  const m = DIVE_SITE_META[s.kind];
  if (s.cleared) return;
  ctx.save(); ctx.translate(s.x, s.y);
  if (!s.revealed) {
    const p = .5 + .5 * Math.sin(t * 1.45 + s.id * 2.3);
    ctx.globalAlpha = .18 + p * .08; ctx.strokeStyle = '#a8e6f4'; ctx.lineWidth = 1.4; ctx.setLineDash([3, 8]);
    ctx.beginPath(); ctx.arc(0, 0, 27 + p * 3, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(143,230,247,.52)'; ctx.font = '600 18px "Microsoft YaHei UI","Microsoft YaHei",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('?', 0, 1);
    ctx.restore(); return;
  }
  const locked = s.kind === 'exit' && !diveExitOpen(d);
  const col = locked ? '#8aa9b7' : m.color;
  const pulse = .5 + .5 * Math.sin(t * 2.1 + s.id * 1.8);
  const big = s.kind === 'boss' || s.kind === 'elite';
  const R = s.kind === 'boss' ? 52 : big ? 42 : 35;
  // 脚下/身周的潮光
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, R + 38 + pulse * 7);
  glow.addColorStop(0, hexToRgba(col, locked ? .12 : .33)); glow.addColorStop(.55, hexToRgba(col, .1)); glow.addColorStop(1, hexToRgba(col, 0));
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, R + 45, 0, TAU); ctx.fill(); ctx.restore();
  // 外环：像海床上的发光印记
  ctx.strokeStyle = hexToRgba(col, locked ? .32 : .72 - pulse * .15); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, R + pulse * 2.2, 0, TAU); ctx.stroke();
  ctx.save(); ctx.rotate(t * (s.kind === 'exit' ? .75 : .3) * (s.id % 2 ? -1 : 1)); ctx.strokeStyle = hexToRgba(col, .42); ctx.lineWidth = 1.3; ctx.setLineDash([5, 7]); ctx.beginPath(); ctx.arc(0, 0, R + 9, 0, TAU); ctx.stroke(); ctx.restore(); ctx.setLineDash([]);
  if ((s.kind === 'guard' || s.kind === 'elite') && s.alertT > 0) {
    // 惊醒瞬间：潮印外环被掀起一圈暖色冲击波，和守卫竖鳍的动作对得上。
    const k = 1 - s.alertT / 1.15;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = `rgba(255,205,135,${.7 * (1 - k)})`; ctx.lineWidth = 3 - k * 1.6;
    ctx.beginPath(); ctx.arc(0, 0, R + 13 + k * 46, 0, TAU); ctx.stroke();
    ctx.restore();
  }
  // 深色内盘 + 纹章
  const disc = ctx.createRadialGradient(-R * .28, -R * .32, 2, 0, 0, R);
  disc.addColorStop(0, s.kind === 'relic' ? 'rgba(93,73,37,.94)' : s.kind === 'boss' ? 'rgba(66,20,34,.94)' : 'rgba(13,52,69,.94)'); disc.addColorStop(1, 'rgba(3,15,26,.96)');
  ctx.fillStyle = disc; ctx.beginPath(); ctx.arc(0, 0, R - 2, 0, TAU); ctx.fill();
  ctx.strokeStyle = hexToRgba(col, locked ? .3 : .52); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, R - 2, 0, TAU); ctx.stroke();
  if (s.kind === 'relic') {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 6; i++) { ctx.rotate(Math.PI / 3 + t * .18); ctx.strokeStyle = hexToRgba('#ffe4a3', .25 + pulse * .2); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(0, -R - 2); ctx.lineTo(0, -R - 14 - pulse * 5); ctx.stroke(); }
    ctx.restore();
  }
  if (s.kind === 'spring') {
    for (let i = 0; i < 4; i++) {
      const yy = -R - ((t * 23 + i * 17) % 38);
      ctx.fillStyle = hexToRgba('#8df5e1', .35 * (1 - (-yy - R) / 42)); ctx.beginPath(); ctx.arc(Math.sin(t + i * 2) * 9, yy, 2.1 + i * .3, 0, TAU); ctx.fill();
    }
  }
  ctx.fillStyle = locked ? 'rgba(161,190,202,.72)' : col;
  ctx.shadowColor = col; ctx.shadowBlur = locked ? 0 : 13;
  ctx.font = `700 ${largeGlyphSize(s.kind)}px "STKaiti","KaiTi","Microsoft YaHei",serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(m.glyph, 0, 2);
  ctx.shadowBlur = 0;
  // 名字牌
  const label = locked ? `${m.label} · 锁` : m.label;
  ctx.font = `600 ${s.kind === 'boss' ? 15 : 13.5}px "Microsoft YaHei UI","Microsoft YaHei",sans-serif`;
  const tw = ctx.measureText(label).width, pw = tw + 22, py = R + 16;
  ctx.fillStyle = 'rgba(3,16,28,.78)'; ctx.strokeStyle = hexToRgba(col, locked ? .26 : .46); ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(-pw / 2, py, pw, 25, 12.5); ctx.fill(); ctx.stroke();
  ctx.fillStyle = locked ? '#a3bdc9' : '#ecfbff'; ctx.fillText(label, 0, py + 13);
  if ((s.kind === 'guard' || s.kind === 'elite') && s.waveTotal > 1) {
    const total = s.waveTotal, done = Math.min(total, (s.wavesCleared || 0) + 1);
    const waveText = s.reinforceT > 0 ? `下一波 ${done}/${total}` : `潮涌 ${done}/${total}${s.alerted ? ' · 惊醒' : ' · 沉睡'}`;
    ctx.font = '600 11px "Microsoft YaHei UI","Microsoft YaHei",sans-serif';
    const ww = ctx.measureText(waveText).width + 18;
    ctx.fillStyle = s.alerted ? 'rgba(58,35,18,.88)' : 'rgba(3,16,28,.78)';
    ctx.strokeStyle = s.alerted ? 'rgba(255,204,132,.5)' : 'rgba(143,224,242,.3)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(-ww / 2, py + 29, ww, 20, 10); ctx.fill(); ctx.stroke();
    ctx.fillStyle = s.alerted ? '#ffe0ae' : '#b9dce8'; ctx.fillText(waveText, 0, py + 39.5);
  }
  ctx.restore();
}
function largeGlyphSize(kind) { return kind === 'boss' ? 32 : kind === 'elite' ? 27 : 24; }
function drawDiveSites(t, d) {
  for (const s of d.sites) drawDiveSite(t, s, d);
}

function drawDiveSonar(t) {
  if (diveFx.sonarT <= 0) return;
  const p = clamp(1 - diveFx.sonarT / diveFx.sonarDur, 0, 1);
  const e = 1 - Math.pow(1 - p, 2.4);
  const R = 38 + (DIVE_SONAR_RADIUS - 38) * e, a = (1 - p) * (1 - p);
  ctx.save(); ctx.translate(diveFx.originX, diveFx.originY); ctx.globalCompositeOperation = 'lighter';
  // 声呐波最大半径 820px，不能给这三道逐渐变大的圆描边用 Canvas shadowBlur：
  // 那会让整片大圆每帧重算模糊，声呐持续期间帧率骤降。
  // 改用几层预混的细描边叠出辉光，不触发模糊滤镜，视觉相近也保持轻快。
  for (let i = 0; i < 3; i++) {
    const r = R - i * 23; if (r <= 2) continue;
    const alpha = a * (.72 - i * .2);
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU);
    ctx.strokeStyle = `rgba(67,220,255,${alpha * .13})`; ctx.lineWidth = 11 - i * 2.6; ctx.stroke();
    ctx.strokeStyle = `rgba(119,242,255,${alpha * .28})`; ctx.lineWidth = 5.2 - i * 1.1; ctx.stroke();
    ctx.strokeStyle = `rgba(207,252,255,${alpha * .86})`; ctx.lineWidth = 1.55 - i * .28; ctx.stroke();
  }
  // 沿波前游动的光点：光晕和亮芯各批量填一次，不再逐个开启阴影。
  const dots = [];
  for (let i = 0; i < 14; i++) {
    const ang = i / 14 * TAU + t * .25;
    dots.push([Math.cos(ang) * R, Math.sin(ang) * R, 1.7 + (i % 3) * .55]);
  }
  ctx.fillStyle = `rgba(73,222,255,${a * .16})`;
  ctx.beginPath();
  for (const [x, y, rr] of dots) { ctx.moveTo(x + rr * 2.8, y); ctx.arc(x, y, rr * 2.8, 0, TAU); }
  ctx.fill();
  ctx.fillStyle = `rgba(214,253,255,${a * .92})`;
  ctx.beginPath();
  for (const [x, y, rr] of dots) { ctx.moveTo(x + rr, y); ctx.arc(x, y, rr, 0, TAU); }
  ctx.fill();
  ctx.restore();
}

/** 穿过涡流：旧涡心的位置卷起潮汐隧道，珍珠般的潮泡被吸向深处，随后隧道从中心破开、露出新一层。 */
function drawDiveVortexTransition(t) {
  const tr = diveFx.transition; if (!tr) return;
  const p = clamp(tr.t / tr.dur, 0, 1);
  const out = 1 - Math.pow(clamp((p - .06) / .94, 0, 1), 1.42);
  const open = clamp((p - .3) / .7, 0, 1), ease = open * open * (3 - 2 * open);
  const cx = lerp(tr.ox, VW / 2, clamp(p * 1.35, 0, 1) * .45);
  const cy = lerp(tr.oy, VH / 2, clamp(p * 1.35, 0, 1) * .45);
  const maxR = Math.hypot(VW, VH) * .72;
  ctx.save();
  // 先压暗整片旧海，像从水面一下被卷进深蓝的喉口；中段开始从中心放大露出新海床。
  const dark = ctx.createRadialGradient(cx, cy, 10, cx, cy, Math.max(VW, VH) * .9);
  dark.addColorStop(0, p < .42 ? 'rgba(55,177,199,.95)' : 'rgba(22,91,122,.95)');
  dark.addColorStop(.23, 'rgba(16,91,132,.97)');
  dark.addColorStop(.52, 'rgba(7,35,69,.985)');
  dark.addColorStop(1, 'rgba(1,5,18,.998)');
  ctx.globalAlpha = out;
  ctx.fillStyle = dark; ctx.fillRect(0, 0, VW, VH);
  if (ease > .02) {
    // 破开的圆形水窗：边缘是一圈薄薄的发光水膜，里面新层的色彩透出来。
    const hole = ease * maxR * 1.22;
    ctx.save(); ctx.globalCompositeOperation = 'destination-out'; ctx.globalAlpha = ease * .96;
    const iris = ctx.createRadialGradient(cx, cy, hole * .58, cx, cy, hole);
    iris.addColorStop(0, 'rgba(0,0,0,1)'); iris.addColorStop(.76, 'rgba(0,0,0,.94)'); iris.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = iris; ctx.beginPath(); ctx.arc(cx, cy, hole, 0, TAU); ctx.fill(); ctx.restore();
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = out * (1 - ease * .72);
    ctx.strokeStyle = 'rgba(176,248,255,.9)'; ctx.lineWidth = 5 - ease * 3.2;
    ctx.beginPath(); ctx.arc(cx, cy, hole, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,187,222,.62)'; ctx.lineWidth = 1.6; ctx.setLineDash([10, 15]); ctx.lineDashOffset = -t * 130;
    ctx.beginPath(); ctx.arc(cx, cy, hole + 10, 0, TAU); ctx.stroke(); ctx.restore();
  }
  ctx.save(); ctx.translate(cx, cy); ctx.scale(1, .78);
  ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = out * (1 - ease * .86); ctx.lineCap = 'round';
  // 九条向中心卷的对数螺旋臂：冰蓝为主，夹两条立绘裙边的樱粉。
  for (let arm = 0; arm < 9; arm++) {
    const base = arm / 9 * TAU + tr.t * (1.3 + (arm % 2) * .22) - tr.t * tr.t * .6;
    const col = arm % 4 === 1 ? '255,177,214' : arm % 4 === 3 ? '255,224,168' : '119,235,255';
    for (let pass = 0; pass < 2; pass++) {
      ctx.strokeStyle = `rgba(${col},${pass ? .64 : .2})`; ctx.lineWidth = pass ? 1.65 : 7.5;
      ctx.beginPath();
      for (let j = 0; j <= 30; j++) {
        const rr = 11 + j / 30 * (maxR - 10) * (1 - ease * .65);
        const ang = base + Math.log(1 + rr / 46) * 2.35 + Math.sin(j * .5 + arm) * .05;
        const x = Math.cos(ang) * rr, y = Math.sin(ang) * rr;
        if (j === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }
  // 向深处坠落的潮泡与贝光：从外圈旋进中心，速度和大小各异。
  for (let i = 0; i < 34; i++) {
    const h = (Math.sin(i * 127.1 + 9.4) * 43758.5453) % 1 + 1, rnd = h - Math.floor(h);
    const fall = ((tr.t * (1.9 + rnd * 1.7) + rnd * 3.1) % 1);
    const rr = 24 + (1 - fall) * maxR * .86;
    const ang = i * 2.399 + tr.t * (1.9 + rnd * 1.3) + Math.log(rr / 45) * 1.9;
    const x = Math.cos(ang) * rr, y = Math.sin(ang) * rr, sz = (1.1 + rnd * 2.5) * (.45 + fall * .75);
    ctx.strokeStyle = i % 5 === 0 ? `rgba(255,204,229,${.66 * out})` : `rgba(206,251,255,${.65 * out})`; ctx.lineWidth = 1.15;
    ctx.beginPath(); ctx.arc(x, y, sz, 0, TAU); ctx.stroke();
    if (i % 4 === 0) { ctx.fillStyle = `rgba(255,244,218,${.62 * out})`; ctx.beginPath(); ctx.arc(x, y, sz * .42, 0, TAU); ctx.fill(); }
  }
  // 潮心底光。
  const core = ctx.createRadialGradient(0, 0, 1, 0, 0, 98 + Math.sin(t * 8) * 9);
  core.addColorStop(0, `rgba(255,255,255,${.98 * out})`); core.addColorStop(.18, `rgba(175,247,255,${.84 * out})`);
  core.addColorStop(.48, `rgba(80,205,244,${.36 * out})`); core.addColorStop(1, 'rgba(70,170,255,0)');
  ctx.fillStyle = core; ctx.beginPath(); ctx.arc(0, 0, 108, 0, TAU); ctx.fill();
  ctx.restore();
  ctx.restore();
  // 层名题签：像从水底浮上来的一行字，在隧道打开前淡出。
  const ta = clamp((p - .06) / .14, 0, 1) * (1 - clamp((p - .55) / .3, 0, 1));
  if (ta > 0) {
    const meta = depthMetaAt(tr.toDepth);
    ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.globalAlpha = ta;
    ctx.fillStyle = '#ffe7b8'; ctx.font = '700 31px "STKaiti","KaiTi","Microsoft YaHei",serif';
    ctx.shadowColor = 'rgba(255,185,127,.55)'; ctx.shadowBlur = 18;
    ctx.fillText(`潜入 · 第${CN_NUM[tr.toDepth]}层`, VW / 2, VH * .74);
    ctx.shadowBlur = 0; ctx.fillStyle = '#b9edf8'; ctx.font = '600 13px "Microsoft YaHei UI","Microsoft YaHei",sans-serif';
    ctx.fillText(`${meta.name} · 更深的海床在涡心另一侧展开`, VW / 2, VH * .74 + 30);
    ctx.restore();
  }
}

function drawDiveCompass(t, d) {
  const narrow = VW < 700, mx = narrow ? 34 : 64, top = narrow ? 90 : 102, bottom = narrow ? 90 : 88;
  for (const s of d.sites) {
    if (s.cleared || !s.revealed) continue;
    const sx = s.x - cam.x, sy = s.y - cam.y;
    if (sx >= mx && sx <= VW - mx && sy >= top && sy <= VH - bottom) continue;
    const m = DIVE_SITE_META[s.kind], locked = s.kind === 'exit' && !diveExitOpen(d);
    const cx = VW / 2, cy = (top + VH - bottom) / 2, dx = sx - cx, dy = sy - cy;
    const hw = Math.max(36, VW / 2 - mx), hh = Math.max(36, (VH - top - bottom) / 2);
    const k = Math.min(hw / Math.max(1, Math.abs(dx)), hh / Math.max(1, Math.abs(dy)));
    const ax = clamp(cx + dx * k, mx, VW - mx), ay = clamp(cy + dy * k, top, VH - bottom), ang = Math.atan2(dy, dx);
    const col = locked ? '#8ca9b7' : m.color;
    ctx.save(); ctx.translate(ax, ay);
    ctx.fillStyle = 'rgba(4,20,33,.86)'; ctx.strokeStyle = hexToRgba(col, locked ? .4 : .68); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(0, 0, 17, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.save(); ctx.rotate(ang); ctx.fillStyle = col; ctx.globalAlpha = locked ? .55 : .9; ctx.beginPath(); ctx.moveTo(26, 0); ctx.lineTo(17, -5.5); ctx.lineTo(17, 5.5); ctx.closePath(); ctx.fill(); ctx.restore();
    ctx.fillStyle = col; ctx.font = '700 15px "STKaiti","KaiTi","Microsoft YaHei",serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(m.glyph, 0, 1);
    ctx.fillStyle = 'rgba(213,242,250,.86)'; ctx.font = '600 10px "Microsoft YaHei UI",sans-serif'; ctx.fillText(`${Math.round(Math.hypot(player.x - s.x, player.y - s.y) / 10) * 10}m`, 0, 29);
    ctx.restore();
  }
}

function drawPlayerDebuffAura(t) {
  if ((state.scene !== 'dive' && state.scene !== 'playing') || player.hp <= 0) return;
  if (state.mode === 'dive' && player.confusionT > 0) {
    // 灯惑：身边浮着解不开的金绿旋纹，提示现在开火只会打出穿过敌人的空泡。
    ctx.save(); ctx.translate(player.x, player.y); ctx.globalCompositeOperation = 'lighter';
    const pulse = .55 + .45 * Math.sin(t * 10);
    ctx.strokeStyle = `rgba(223,255,137,${.38 + .24 * pulse})`; ctx.lineWidth = 2.2; ctx.setLineDash([8, 8]); ctx.lineDashOffset = t * 34;
    ctx.beginPath(); ctx.arc(0, 0, 38 + Math.sin(t * 7) * 2.5, 0, TAU); ctx.stroke();
    ctx.setLineDash([2, 6]); ctx.strokeStyle = `rgba(255,246,169,${.44 + .25 * pulse})`;
    ctx.beginPath(); ctx.arc(0, 0, 49, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    for (let i = 0; i < 5; i++) {
      const a = t * 2.9 + i * TAU / 5, rad = 31 + Math.sin(t * 5 + i * 1.8) * 5;
      ctx.fillStyle = i % 2 ? 'rgba(236,255,162,.8)' : 'rgba(255,239,162,.7)';
      ctx.beginPath(); ctx.arc(Math.cos(a) * rad, Math.sin(a) * rad * .82, 2.3 + .8 * pulse, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  if (state.mode === 'dive' && player.biteT > 0) {
    const K = ANGLER_KIT, mash = Math.min(player.biteNeed, player.biteMash || 0), frac = mash / player.biteNeed;
    const pulse = .5 + .5 * Math.sin(t * 16);
    ctx.save(); ctx.translate(player.x, player.y);
    // 被钳住的提示：金红收缩圈 + 头顶醒目连点横幅 + 十颗挣脱进度珠。
    ctx.strokeStyle = `rgba(255,200,125,${.58 + .34 * pulse})`; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.arc(0, 4, 35 + pulse * 4, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,240,200,.92)'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(0, 4, 42, -Math.PI / 2, -Math.PI / 2 + TAU * frac); ctx.stroke();
    const by = -64 - pulse * 3;
    ctx.font = '800 17px "Microsoft YaHei UI","Microsoft YaHei",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const msg = '连续点按  空格 / 闪避键  挣脱！', tw = ctx.measureText(msg).width, bw = tw + 36;
    ctx.fillStyle = 'rgba(63,17,13,.94)'; ctx.strokeStyle = '#ffd086'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.roundRect(-bw / 2, by - 20, bw, 42, 14); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff1d0'; ctx.fillText(msg, 0, by + .5);
    const pipW = 13, gap = 4, totalW = player.biteNeed * pipW + (player.biteNeed - 1) * gap;
    for (let i = 0; i < player.biteNeed; i++) {
      const x = -totalW / 2 + i * (pipW + gap);
      ctx.fillStyle = i < mash ? '#ffe98f' : 'rgba(255,222,172,.2)'; ctx.strokeStyle = i < mash ? '#fff5bd' : 'rgba(255,214,155,.6)'; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.roundRect(x, by + 27, pipW, 7, 3.5); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,230,185,.92)'; ctx.font = '600 11px "Microsoft YaHei UI","Microsoft YaHei",sans-serif';
    ctx.fillText(`${Math.max(0, player.biteT).toFixed(1)} 秒后挣脱 · 之后仍会流血`, 0, by + 52);
    ctx.restore();
  }
  if (player.grabT > 0) {
    const mash = Math.min(player.grabNeed || CRAB_KIT.grip.mash, player.grabMash || 0), need = player.grabNeed || CRAB_KIT.grip.mash, frac = mash / need;
    const pulse = .5 + .5 * Math.sin(t * 20);
    ctx.save(); ctx.translate(player.x, player.y);
    // 巨钳咬合：矿石金与暗红的紧箍、向后绷的受力线，和头顶十二格挣脱进度。
    ctx.strokeStyle = `rgba(255,183,104,${.68 + .24 * pulse})`; ctx.lineWidth = 3.4; ctx.setLineDash([10, 5]); ctx.lineDashOffset = t * 44;
    ctx.beginPath(); ctx.arc(0, 2, 37 + pulse * 2.2, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(255,244,205,.96)'; ctx.lineWidth = 3.2; ctx.beginPath(); ctx.arc(0, 2, 45, -Math.PI / 2, -Math.PI / 2 + TAU * frac); ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const a = i * TAU / 6 + .2, r0 = 46, r1 = 52 + pulse * 6;
      ctx.strokeStyle = `rgba(255,192,116,${.34 + .28 * pulse})`; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); ctx.stroke();
    }
    const by = -70 - pulse * 3;
    ctx.font = '800 17px "Microsoft YaHei UI","Microsoft YaHei",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const msg = '连续点按  空格 / 闪避键  挣脱巨钳！', tw = ctx.measureText(msg).width, bw = tw + 38;
    ctx.fillStyle = 'rgba(50,22,15,.96)'; ctx.strokeStyle = '#ffd086'; ctx.lineWidth = 2.3;
    ctx.beginPath(); ctx.roundRect(-bw / 2, by - 21, bw, 44, 14); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff1d0'; ctx.fillText(msg, 0, by + .5);
    const pipW = 11, gap = 4, totalW = need * pipW + (need - 1) * gap;
    for (let i = 0; i < need; i++) {
      const x = -totalW / 2 + i * (pipW + gap);
      ctx.fillStyle = i < mash ? '#ffe98f' : 'rgba(255,222,172,.2)'; ctx.strokeStyle = i < mash ? '#fff5bd' : 'rgba(255,214,155,.6)'; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.roundRect(x, by + 28, pipW, 7, 3.3); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,230,185,.94)'; ctx.font = '600 11.5px "Microsoft YaHei UI","Microsoft YaHei",sans-serif';
    ctx.fillText(`${Math.max(0, player.grabT).toFixed(1)} 秒后被甩出重摔 · 已挣扎 ${mash} / ${need}`, 0, by + 54);
    ctx.restore();
  } else if (player.stunT > 0) {
    // 眩晕：头顶缓缓绕圈的三枚石金星屑，和足边被岩刺震出的波纹。
    ctx.save(); ctx.translate(player.x, player.y - 5); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 3; i++) {
      const a = t * 4.2 + i * TAU / 3, x = Math.cos(a) * 23, y = -37 + Math.sin(a) * 5;
      ctx.fillStyle = `rgba(255,225,159,${.52 + .32 * Math.sin(a)})`; ctx.save(); ctx.translate(x, y); ctx.rotate(a * .7 + i); ctx.beginPath(); ctx.moveTo(0, -4.6); ctx.lineTo(2.3, 0); ctx.lineTo(0, 4.6); ctx.lineTo(-2.3, 0); ctx.closePath(); ctx.fill(); ctx.restore();
    }
    ctx.strokeStyle = 'rgba(255,212,136,.32)'; ctx.lineWidth = 1.6; ctx.setLineDash([4, 8]); ctx.lineDashOffset = t * 18;
    ctx.beginPath(); ctx.ellipse(0, 31, 40, 14, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]); ctx.restore();
  }
}

function renderDive(t) {
  const d = state.dive;
  if (!d) { drawMenuBackdrop(t); return; }
  const pal = paletteFor(state.depth);
  const deep = state.depth >= 6 ? ['#231844', '#0e0d2c', '#03050f'] : state.depth >= 4 ? ['#072b4d', '#051a36', '#020914'] : ['#07344e', '#041b2c', '#020b15'];
  const water = ctx.createLinearGradient(0, 0, 0, VH);
  water.addColorStop(0, deep[0]); water.addColorStop(.55, deep[1]); water.addColorStop(1, deep[2]);
  ctx.fillStyle = water; ctx.fillRect(0, 0, VW, VH);
  if (bgCanvas && !abyssMapImage(state.depth)) {
    ctx.save(); ctx.globalAlpha = .34; ctx.drawImage(bgCanvas, -cam.x * .1 - 90, -cam.y * .08 - 70, WORLD.w * 1.14, WORLD.h * 1.14); ctx.restore();
  }
  // 从水面落下来的光柱，呼吸着轻轻摆。
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 5; i++) {
    const sway = Math.sin(t * .19 + i * 1.6) * 62;
    const x = VW * (.05 + i * .21) + sway - cam.x * .08, w = 58 + i * 16;
    const gr = ctx.createLinearGradient(x, 0, x + w + 170, VH);
    gr.addColorStop(0, 'rgba(126,239,247,.085)'); gr.addColorStop(.48, 'rgba(90,206,235,.032)'); gr.addColorStop(1, 'rgba(64,180,220,0)');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(x, -20); ctx.lineTo(x + w, -20); ctx.lineTo(x + w * 3.4 + 220, VH + 20); ctx.lineTo(x + w * 1.2 + 150, VH + 20); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  beginWorldView();
  drawDiveTerrain(t, pal);
  const sorted = [...d.sites].sort((a, b) => a.y - b.y);
  for (const s of sorted) drawDiveSite(t, s, d);
  drawDiveSonar(t);
  drawPickups(t);
  drawCrabArena(t);
  drawCrabSlamFx(t);
  drawV6Hazards(t);
  // 活海床：守卫和小鲸灵就在同一套世界坐标里，按 y 排序绘制，和经典战斗同一画面手感。
  for (const e of [...enemies].sort((a, b) => a.y - b.y)) {
    if (e.dead) continue;
    // 潮穴用自己带礁石、潮膜与血条的实体图，不再借用普通敌人的「生成光圈」。
    if (e.v6Den) { drawDiveDen(e, t); continue; }
    const sleeping = (e.diveSiteId != null || e.v6FreeGroup != null) && !e.aggro;
    ctx.save();
    if (sleeping) ctx.globalAlpha = .72;
    drawEnemy(e, t);
    ctx.restore();
    const alarmed = (e.diveSiteId != null || e.v6FreeGroup != null) && e.aggro && (e.alertT || 0) > 0;
    if (alarmed) {
      const k = 1 - clamp(e.alertT / 1.05, 0, 1);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = `rgba(255,207,141,${(1 - k) * .85})`; ctx.lineWidth = 3.2 - k * 1.8;
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 12 + k * 34, 0, TAU); ctx.stroke();
      ctx.restore();
    }
    if (sleeping && e.spawnT <= 0) {
      ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      // 沉睡时缓慢呼吸的暗青轮廓，提醒这里可以绕开，也可以先手打醒。
      ctx.strokeStyle = `rgba(139,222,241,${.18 + .08 * Math.sin(t * 1.6 + e.id)})`; ctx.lineWidth = 1.4; ctx.setLineDash([3, 7]);
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 15, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      const zy = e.y - e.r - (e.type === 'oyster' ? 36 : 22) + Math.sin(t * 1.8 + e.id) * 2.5;
      ctx.font = '700 12px "Microsoft YaHei UI","Microsoft YaHei",sans-serif';
      ctx.fillStyle = 'rgba(3,17,30,.72)'; ctx.beginPath(); ctx.roundRect(e.x - 20, zy - 10, 40, 20, 10); ctx.fill();
      ctx.fillStyle = 'rgba(173,224,239,.88)'; ctx.fillText(e.elite ? 'zZ 精' : 'zZ 巡', e.x, zy + .5);
      ctx.restore();
    } else if (alarmed && e.spawnT <= 0) {
      const bounce = Math.sin(clamp(e.alertT / 1.05, 0, 1) * Math.PI) * 10;
      ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const ay = e.y - e.r - (e.type === 'oyster' ? 40 : 26) - bounce;
      ctx.fillStyle = 'rgba(55,28,8,.88)'; ctx.strokeStyle = '#ffd28a'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(e.x, ay, 12, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffe7b5'; ctx.font = '900 17px "Microsoft YaHei UI",sans-serif'; ctx.fillText('!', e.x, ay + .7);
      ctx.restore();
    }
  }
  drawPlayer(t);
  if (gunnerMode) drawGunnerLanterns(t);
  drawPlayerDebuffAura(t);
  for (const s of slashes) drawSlash(s);
  drawPBullets(t); drawEBullets(t);
  drawParticles();
  drawFloatTexts();
  drawCrabFx(t);
  ctx.restore();
  drawDiveCompass(t, d);
  const veil = ctx.createRadialGradient(VW / 2, VH * .46, Math.min(VW, VH) * .23, VW / 2, VH * .5, Math.max(VW, VH) * .74);
  veil.addColorStop(0, 'rgba(0,8,20,0)'); veil.addColorStop(.72, 'rgba(0,6,15,.2)'); veil.addColorStop(1, 'rgba(0,4,12,.67)');
  ctx.fillStyle = veil; ctx.fillRect(0, 0, VW, VH);
  drawPlankton(t);
  if (diveFx.sonarT > 0) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(103,224,250,${.035 * diveFx.sonarT / diveFx.sonarDur})`; ctx.fillRect(0, 0, VW, VH); ctx.restore();
  }
  drawDiveVortexTransition(t);
}

function openDivePause() {
  if (state.scene !== 'dive' || state.divePaused) return;
  saveRun('dive');
  state.divePaused = true; input.keys.clear(); resetJoy(); input.mouseDown = false; input.keyAttack = false; input.touchAttack = false;
  overlay.innerHTML = `<section class="screen pause-screen">
    <div class="end-emblem">≈</div><div class="end-kicker">潮声暂歇 · DIVE PAUSED</div>
    <h2 class="pause-title">歇 一 口 气</h2>
    <p class="pause-sub">泡泡慢慢浮上去。这片海会停在原处，等你回来。</p>
    <p class="pause-save-note">潜游探海 · 第${CN_NUM[state.depth]}层 · 已自动存档</p>
    <div class="end-actions">
      <button class="btn-primary" id="btnDiveResume" type="button">继续潜游</button>
      <button class="btn-ghost" id="btnTouchLayout" type="button">调整手机按键布局</button>
      <button class="btn-ghost" id="btnDiveHome" type="button">返回灯塔</button>
    </div>
  </section>`;
}
function closeDivePause() {
  if (state.scene !== 'dive') return;
  state.divePaused = false; overlay.innerHTML = ''; state.lastTime = performance.now();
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
    if (p.kind === 'boon') {
      // 潮印光球：金边、冰蓝心，会自己追着小鲸灵游过来；不要画成治疗十字。
      const r = (p.meta && p.meta.elite ? 38 : 32) * pulse;
      const gr = ctx.createRadialGradient(0, 0, 1, 0, 0, r);
      gr.addColorStop(0, 'rgba(255,248,218,.95)'); gr.addColorStop(.3, 'rgba(255,210,132,.58)'); gr.addColorStop(.62, 'rgba(117,231,255,.2)'); gr.addColorStop(1, 'rgba(90,210,255,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
      ctx.save(); ctx.rotate(t * 1.4 + p.age);
      ctx.strokeStyle = 'rgba(255,231,176,.88)'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(10, 0); ctx.lineTo(0, 13); ctx.lineTo(-10, 0); ctx.closePath(); ctx.stroke();
      ctx.fillStyle = 'rgba(149,242,255,.9)'; ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(5, 0); ctx.lineTo(0, 6); ctx.lineTo(-5, 0); ctx.closePath(); ctx.fill();
      ctx.restore();
    } else {
      const gr = ctx.createRadialGradient(0, 0, 1, 0, 0, 27 * pulse);
      gr.addColorStop(0, 'rgba(190,255,238,.7)'); gr.addColorStop(.35, 'rgba(91,255,208,.36)'); gr.addColorStop(1, 'rgba(70,255,200,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, 27 * pulse, 0, TAU); ctx.fill();
      ctx.fillStyle = '#a9ffe6'; ctx.beginPath(); ctx.arc(0, 0, 7.5 * pulse, 0, TAU); ctx.fill();
      ctx.fillStyle = '#f5fffc'; ctx.beginPath(); ctx.arc(-2, -2, 2.5, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
  // 治疗球的十字更清楚，画在普通层
  for (const p of pickups) {
    if (p.kind === 'boon') continue;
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
  if (player.weapon === 0 && state.mode !== 'dive') {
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
function drawPlayerArt(t, bare = false) {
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
  if (!bare) drawWeaponRig();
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
  if (player.weapon === 0 && state.mode !== 'dive') {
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
  // 珠光铳的弹丸不再是单调光点：每颗都是一粒拖着水袖般长尾的珠贝，
  // 白蓝与樱粉交替，尾端的两片小鳍和环身珠光借了立绘的裙摆/鱼尾配色。
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  for (const b of pBullets) {
    const seed = b.seed || 0, pink = b.tint === 1;
    const ang = Math.atan2(b.vy, b.vx), sp = Math.hypot(b.vx, b.vy) || 890;
    const lifeK = clamp(b.life / .13, 0, 1);
    if (b.harmless) {
      // 失准的珠光只剩余乱的灯色：没有尾鳍、珠贝晕和星芒，而是一枚空心、摇晃的黄绿泡，穿过敌群也不炸开。
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(ang + Math.sin(t * 24 + seed) * .32); ctx.globalAlpha = lifeK * .76;
      const tail = ctx.createLinearGradient(6, 0, -48, 0);
      tail.addColorStop(0, 'rgba(242,255,170,.6)'); tail.addColorStop(.5, 'rgba(194,255,148,.28)'); tail.addColorStop(1, 'rgba(168,239,176,0)');
      ctx.strokeStyle = tail; ctx.lineWidth = 3.2; ctx.beginPath(); ctx.moveTo(-3, 0);
      ctx.bezierCurveTo(-13, Math.sin(t * 18 + seed) * 9, -30, -Math.sin(t * 15 + seed) * 8, -48, Math.sin(t * 12 + seed) * 5); ctx.stroke();
      const rg = ctx.createRadialGradient(-2, -2, .5, 0, 0, b.r * 2.6);
      rg.addColorStop(0, 'rgba(255,255,221,.8)'); rg.addColorStop(.26, 'rgba(229,255,143,.55)'); rg.addColorStop(.58, 'rgba(170,239,127,.2)'); rg.addColorStop(1, 'rgba(126,217,147,0)');
      ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(0, 0, b.r * 2.6, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(239,255,169,.92)'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 2.4]); ctx.lineDashOffset = t * 22;
      ctx.beginPath(); ctx.arc(0, 0, b.r * 1.22, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(255,247,203,.88)'; ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.arc(0, 0, b.r * 1.2, -.7, .5); ctx.stroke();
      ctx.restore(); continue;
    }
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(ang); ctx.globalAlpha = lifeK;
    const L = 50 + sp * .052, wave = Math.sin(t * 22 + seed) * 6.4;
    // 拖在身后的两层水袖：外层是淡粉的薄纱，内层是亮白到冰蓝的潮光。
    const veil = ctx.createLinearGradient(4, 0, -L, 0);
    veil.addColorStop(0, pink ? 'rgba(255,225,241,.92)' : 'rgba(218,254,255,.92)');
    veil.addColorStop(.28, pink ? 'rgba(255,163,211,.6)' : 'rgba(125,240,255,.62)');
    veil.addColorStop(.68, pink ? 'rgba(207,185,255,.3)' : 'rgba(112,194,255,.32)');
    veil.addColorStop(1, 'rgba(95,190,255,0)');
    ctx.fillStyle = veil;
    ctx.beginPath(); ctx.moveTo(10, 0);
    ctx.bezierCurveTo(-7, -8.2, -27, -5.6 + wave * .45, -L, wave);
    ctx.bezierCurveTo(-31, 9.1 + wave * .55, -8, 8.2, 10, 0); ctx.fill();
    ctx.strokeStyle = pink ? 'rgba(255,208,231,.78)' : 'rgba(196,251,255,.78)'; ctx.lineWidth = 1.55;
    ctx.beginPath(); ctx.moveTo(-4, -2); ctx.quadraticCurveTo(-L * .35, -6 + wave * .32, -L * .86, wave * .72); ctx.stroke();
    // 尾端两片随帧轻扇的小尾鳍，像一颗游动的珍珠有了自己的尾。
    const flap = 2.4 + Math.sin(t * 29 + seed) * 2.1;
    ctx.fillStyle = pink ? 'rgba(255,198,228,.82)' : 'rgba(174,247,255,.84)';
    ctx.beginPath(); ctx.moveTo(-8, 0); ctx.quadraticCurveTo(-22, -13 - flap, -39, -15 + flap * .22); ctx.quadraticCurveTo(-27, -3.2 - flap * .18, -11, 0); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-8, 0); ctx.quadraticCurveTo(-22, 13 + flap, -39, 15 - flap * .22); ctx.quadraticCurveTo(-27, 3.2 + flap * .18, -11, 0); ctx.fill();
    // 珠母贝的虹彩光环：白芯、冰蓝/樱粉中层、透明外晕。
    const gr = ctx.createRadialGradient(1, -1, 1, 0, 0, b.r * 4.25);
    gr.addColorStop(0, '#ffffff');
    gr.addColorStop(.24, pink ? 'rgba(255,230,244,.99)' : 'rgba(213,252,255,.99)');
    gr.addColorStop(.5, pink ? 'rgba(255,151,207,.78)' : 'rgba(84,225,255,.82)');
    gr.addColorStop(1, 'rgba(70,177,255,0)');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, b.r * 4.25, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.92)'; ctx.lineWidth = 1.9;
    ctx.beginPath(); ctx.arc(0, 0, b.r * 1.04, -1.22, .82); ctx.stroke();
    ctx.strokeStyle = pink ? 'rgba(255,201,232,.95)' : 'rgba(188,250,255,.92)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(0, 0, b.r * 1.72, .38, 2.22); ctx.stroke();
    // 环身另一侧的细虹彩弧，像一枚正在发光的珠贝。
    ctx.strokeStyle = pink ? 'rgba(209,191,255,.56)' : 'rgba(132,214,255,.56)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(0, 0, b.r * 2.35, -2.45, -.9); ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, 0, b.r * .52, 0, TAU); ctx.fill();
    // 珠光十字星芒：轻轻转向、明灭，在深水里一望就知是自己的弹道。
    ctx.save(); ctx.rotate(t * 3.6 + seed);
    ctx.fillStyle = `rgba(255,255,255,${.48 + .3 * Math.sin(t * 19 + seed)})`;
    for (let k = 0; k < 2; k++) {
      ctx.beginPath(); ctx.moveTo(-b.r * 2.1, 0); ctx.lineTo(0, -1.65); ctx.lineTo(b.r * 2.1, 0); ctx.lineTo(0, 1.65); ctx.closePath(); ctx.fill(); ctx.rotate(Math.PI / 2);
    }
    ctx.restore();
    // 沿尾迹追着游的小气泡环。
    ctx.strokeStyle = 'rgba(216,252,255,.44)'; ctx.lineWidth = .95;
    for (let k = 0; k < 3; k++) {
      const rr = 12 + k * 12 + (t * 64 + seed * 11 + k * 17) % 13;
      ctx.beginPath(); ctx.arc(-rr, Math.sin(seed + k * 2.4 + t * 6) * (2 + k * 2), 1.2 + k * .32, 0, TAU); ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

function drawEBullets(t) {
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const b of eBullets) {
    if (b.type === 'ink' && jart.ready && jart.bubbles.big && drawJellyBubble(b, t)) continue;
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

function drawShrimpSprite(e, key, offX = 0, offY = 0, alpha = 1) {
  if (!sart[key] || !SHRIMP_ART || !SHRIMP_ART.sprites[key]) return false;
  const spec = SHRIMP_ART.sprites[key], sc = SHRIMP_ART.display.scale || 1.2;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(e.x + offX, e.y + offY);
  ctx.rotate(e.facing);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sart[key], -spec.anchor[0] * sc, -spec.anchor[1] * sc, spec.w * sc, spec.h * sc);
  ctx.restore();
  return true;
}

function drawShrimpArt(e, t) {
  const L = SHRIMP_LUNGE, mode = e.mode || 'idle';
  const look = enemyGaitLook(e);
  const rushing = mode === 'lungeOut' || mode === 'lungeBack';
  const dashing = rushing || mode === 'lungeHold';
  const dx = Math.cos(e.facing), dy = Math.sin(e.facing), nx = -dy, ny = dx;
  ctx.save();
  // 身体下的软影留给水体；真正的疾游亮流画在精灵背后。
  ctx.fillStyle = 'rgba(5,13,27,.32)';
  ctx.beginPath(); ctx.ellipse(e.x + 3, e.y + 9, 35, 18, e.facing, 0, TAU); ctx.fill();
  if (dashing) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const tailX = e.x - dx * 20, tailY = e.y - dy * 20;
    const grad = ctx.createLinearGradient(tailX, tailY, e.x - dx * 110, e.y - dy * 110);
    grad.addColorStop(0, 'rgba(184,244,255,.68)'); grad.addColorStop(.46, 'rgba(159,225,255,.34)'); grad.addColorStop(1, 'rgba(120,210,255,0)');
    ctx.strokeStyle = grad; ctx.lineCap = 'round';
    for (let i = -1; i <= 1; i++) {
      const jitter = Math.sin(e.age * 36 + i * 2.3 + e.id) * 3;
      ctx.lineWidth = i === 0 ? 4.4 : 2.3;
      ctx.beginPath();
      ctx.moveTo(tailX + nx * i * 12 + dx * 8, tailY + ny * i * 12 + dy * 8);
      ctx.quadraticCurveTo(e.x - dx * (55 + i * 5) + nx * (i * 15 + jitter), e.y - dy * (55 + i * 5) + ny * (i * 15 + jitter),
        e.x - dx * (98 + Math.abs(i) * 12) + nx * i * 17, e.y - dy * (98 + Math.abs(i) * 12) + ny * i * 17);
      ctx.stroke();
    }
    // 水压纹：向后掠过的几粒短光。
    for (let i = 0; i < 3; i++) {
      const travel = ((e.age * 260 + i * 31) % 68);
      ctx.strokeStyle = `rgba(220,249,255,${.36 * (1 - travel / 68)})`; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(e.x - dx * (25 + travel) + nx * (i - 1) * 24, e.y - dy * (25 + travel) + ny * (i - 1) * 24);
      ctx.lineTo(e.x - dx * (37 + travel) + nx * (i - 1) * 24, e.y - dy * (37 + travel) + ny * (i - 1) * 24); ctx.stroke();
    }
    ctx.restore();
    // 三枚淡去的冲刺残像，全用同一张冲刺姿态，颜色来自虾身本身。
    [54, 37, 19].forEach((dist, i) => drawShrimpSprite(e, 'dash', -dx * dist, -dy * dist, .045 + i * .038));
  }
  const sway = dashing ? 0 : look.rock * .55;
  const bob = dashing ? 0 : Math.sin(e.age * 3 + e.id) * 1.0 + look.hop * .4;
  const winding = mode === 'lungeTele' ? 1 - clamp((e.stateT || 0) / L.tele, 0, 1) : 0;
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.translate(e.x - dx * winding * 5, e.y + bob - dy * winding * 5);
  ctx.rotate(e.facing + sway + (winding ? Math.sin(e.age * 47) * .022 * winding : 0));
  if (!dashing) ctx.scale(1 + look.wave * .02 * look.blend, 1 - look.wave * .025 * look.blend);
  const key = dashing ? 'dash' : 'move', spec = SHRIMP_ART.sprites[key], sc = SHRIMP_ART.display.scale || 1.2;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sart[key], -spec.anchor[0] * sc, -spec.anchor[1] * sc, spec.w * sc, spec.h * sc);
  ctx.restore();
  // 蓄势时枪尖的晶石闪两下，和地上的折返路呼应。
  if (mode === 'lungeTele') {
    const flashK = .35 + .35 * Math.sin(e.age * 26 + e.id);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.translate(e.x + dx * 82, e.y + dy * 82);
    const sg = ctx.createRadialGradient(0, 0, 0, 0, 0, 22);
    sg.addColorStop(0, `rgba(182,240,255,${Math.max(0, flashK)})`); sg.addColorStop(.38, `rgba(124,210,255,${Math.max(0, flashK) * .42})`); sg.addColorStop(1, 'rgba(90,184,255,0)');
    ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(0, 0, 22, 0, TAU); ctx.fill(); ctx.restore();
  }
  ctx.restore();
  return true;
}

function drawAnglerSprite(e, key, offX = 0, offY = 0, alpha = 1, sx = 1, sy = 1, tilt = 0) {
  const frame = aart.frames[key];
  if (!frame || !ANGLER_ART) return false;
  const spec = ANGLER_ART.sprites[key] || ANGLER_ART.sprites.swim0, sc = ANGLER_ART.display.scale || 1.8;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(e.x + offX, e.y + offY);
  ctx.rotate(e.facing + tilt);
  ctx.scale(sx, sy);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(frame, -spec.anchor[0] * sc, -spec.anchor[1] * sc, spec.w * sc, spec.h * sc);
  ctx.restore();
  return true;
}
function drawAnglerArt(e, t) {
  const K = ANGLER_KIT, look = enemyGaitLook(e);
  const dashing = e.artKey === 'angler-dash', sx = Math.cos(e.facing), sy = Math.sin(e.facing);
  const frameKeys = ['swim0', 'swim1', 'swim2', 'swim3'];
  const frameIdx = ((Math.floor(((look.phase || 0) / TAU) * 4) % 4) + 4) % 4;
  const key = dashing ? 'swim3' : frameKeys[frameIdx];
  // 软影在身体下方；低分辨率硬边贴图跟随朝向翻转。
  ctx.save(); ctx.fillStyle = 'rgba(2,12,22,.34)'; ctx.beginPath();
  ctx.ellipse(e.x + 3, e.y + 10, dashing ? 46 : 36, 20, e.facing, 0, TAU); ctx.fill(); ctx.restore();
  if (dashing) {
    // 冲刺态：把灯鮟鱇压成前倾的流线形，拖出几层草绿残影与水压线；没有额外立绘也能和游姿明显区分。
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const tailX = e.x - sx * 24, tailY = e.y - sy * 24;
    const gr = ctx.createLinearGradient(tailX, tailY, e.x - sx * 132, e.y - sy * 132);
    gr.addColorStop(0, 'rgba(224,255,155,.72)'); gr.addColorStop(.45, 'rgba(157,247,203,.34)'); gr.addColorStop(1, 'rgba(120,232,205,0)');
    ctx.strokeStyle = gr; ctx.lineCap = 'round';
    ctx.lineWidth = 5.2; ctx.beginPath(); ctx.moveTo(tailX, tailY); ctx.lineTo(e.x - sx * 118, e.y - sy * 118); ctx.stroke();
    for (let i = -1; i <= 1; i += 2) {
      ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(tailX - sy * i * 16, tailY + sx * i * 16);
      ctx.quadraticCurveTo(e.x - sx * 58 - sy * i * 26, e.y - sy * 58 + sx * i * 26, e.x - sx * (112 + i * 10) - sy * i * 31, e.y - sy * (112 + i * 10) + sx * i * 31); ctx.stroke();
    }
    ctx.restore();
    [58, 42, 26].forEach((dist, i) => drawAnglerSprite(e, 'swim3', -sx * dist, -sy * dist, .045 + i * .045, 1.25 - i * .045, .81, 0));
  }
  const winding = e.mode === 'biteWarn' ? 1 - clamp(e.biteWarnT / K.biteWarn, 0, 1) : 0;
  const lampWarn = e.lampWarnT > 0 ? 1 - clamp(e.lampWarnT / K.lampWarn, 0, 1) : 0;
  const bob = dashing ? 0 : Math.sin(e.age * 3.1 + e.id) * 1.1 + look.hop * .35;
  const recoilX = winding * 7, lampScaleX = winding ? .92 : 1, lampScaleY = winding ? 1.055 : 1;
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.translate(-sx * recoilX + sx * Math.sin(e.age * 3 + e.id) * .7, bob - sy * recoilX);
  ctx.rotate(e.facing + (dashing ? 0 : look.rock * .38 + Math.sin(e.age * 2.4 + e.id) * .016));
  let scaleX = dashing ? 1.25 : lampScaleX, scaleY = dashing ? .81 : lampScaleY;
  if (!dashing && look.blend > 0) { scaleX *= 1 + look.wave * .022 * look.blend; scaleY *= 1 - look.wave * .028 * look.blend; }
  if (lampWarn > 0) { scaleX *= 1 + lampWarn * .065; scaleY *= 1 - lampWarn * .035; }
  const spec = ANGLER_ART.sprites[key] || ANGLER_ART.sprites.swim0, sc = ANGLER_ART.display.scale || 1.8;
  ctx.scale(scaleX, scaleY);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(aart.frames[key], -spec.anchor[0] * sc, -spec.anchor[1] * sc, spec.w * sc, spec.h * sc);
  ctx.restore();
  // 灯晕：平时是呼吸一样的淡绿小灯；蓄力时急闪，闪光后骤然炸开。
  const flashK = e.lampFlashT > 0 ? e.lampFlashT / K.lampFlash : 0;
  const blink = e.lampWarnT > 0 ? .45 + .55 * Math.abs(Math.sin(e.age * (12 + lampWarn * 24))) : 1;
  const radius = (dashing ? 24 : e.lampWarnT > 0 ? 18 + lampWarn * 44 : 15) + flashK * 144;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const lg = ctx.createRadialGradient(e.lampX, e.lampY, 0, e.lampX, e.lampY, radius);
  lg.addColorStop(0, `rgba(244,255,173,${ClampColor((.38 + flashK * .55) * blink, 0, .96)})`);
  lg.addColorStop(.34, `rgba(190,255,138,${ClampColor((.2 + flashK * .38) * blink, 0, .76)})`);
  lg.addColorStop(1, 'rgba(127,230,130,0)');
  ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(e.lampX, e.lampY, radius, 0, TAU); ctx.fill();
  ctx.restore();
  if (e.lampWarnT > 0) {
    // 混乱领域预告：灯饵为圆心逐渐合拢的金绿虚线圈，边缘标出真正会生效的半径。
    ctx.save(); ctx.translate(e.lampX, e.lampY);
    const R = K.chaosRadius, ring = R * (.32 + lampWarn * .62), pulse = .55 + .45 * Math.sin(e.age * 18);
    ctx.fillStyle = `rgba(207,255,128,${.035 + .055 * lampWarn})`; ctx.beginPath(); ctx.arc(0, 0, R * lampWarn, 0, TAU); ctx.fill();
    ctx.strokeStyle = `rgba(232,255,147,${.4 + .45 * pulse})`; ctx.lineWidth = 2.2; ctx.setLineDash([9, 8]); ctx.lineDashOffset = -e.age * 36;
    ctx.beginPath(); ctx.arc(0, 0, ring, 0, TAU); ctx.stroke();
    ctx.setLineDash([2, 7]); ctx.strokeStyle = `rgba(232,255,147,${.48 + .34 * lampWarn})`;
    ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    for (let i = 0; i < 4; i++) { const a = e.age * 2.8 + i * TAU / 4; ctx.fillStyle = '#f5ffc4'; ctx.beginPath(); ctx.arc(Math.cos(a) * ring, Math.sin(a) * ring, 2.9, 0, TAU); ctx.fill(); }
    ctx.restore();
  }
  if (e.biteWarnT > 0) {
    // 咬合预告：嘴前一片金红扇形，外加一个正在缩紧的圆，提醒这里再待着就会被咬住。
    const R = K.biteTrigger + K.bitePad, k = 1 - clamp(e.biteWarnT / K.biteWarn, 0, 1);
    ctx.save(); ctx.translate(e.x, e.y);
    ctx.strokeStyle = `rgba(255,190,118,${.55 + .32 * Math.sin(e.age * 25)})`; ctx.lineWidth = 2.4; ctx.setLineDash([7, 6]); ctx.lineDashOffset = e.age * 24;
    ctx.beginPath(); ctx.arc(0, 0, R * (.38 + k * .62), 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = `rgba(255,169,111,${.08 + k * .11})`; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R, e.facing - .24 - k * .1, e.facing + .24 + k * .1); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  if (e.biteWarnT > 0 || e.lampWarnT > 0 || dashing) {
    ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const str = e.biteWarnT > 0 ? '蓄咬 · 快离开!' : e.lampWarnT > 0 ? '灯饵蓄闪' : '咬住!';
    const yy = e.y - e.r - (e.biteWarnT > 0 ? 45 : 38) + Math.sin(e.age * 18) * 2;
    ctx.font = '800 15px "Microsoft YaHei UI","Microsoft YaHei",sans-serif';
    const w = ctx.measureText(str).width + 24;
    ctx.fillStyle = e.biteWarnT > 0 ? 'rgba(73,25,12,.9)' : 'rgba(42,54,10,.9)';
    ctx.strokeStyle = e.biteWarnT > 0 ? '#ffbe83' : '#e9ff9d'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.roundRect(e.x - w / 2, yy - 13, w, 26, 13); ctx.fill(); ctx.stroke();
    ctx.fillStyle = e.biteWarnT > 0 ? '#ffe2bd' : '#f2ffd0'; ctx.fillText(str, e.x, yy + 1);
    ctx.restore();
  }
  return true;
}
/** 小工具：颜色数值夹在 0..1，避免 alpha 为负导致 Canvas 报错。 */
function ClampColor(v, a, b) { return v < a ? a : v > b ? b : v; }

/** 潮盈水母 · 四帧水色游姿：伞盖随真实步态膨缩，触须在帧间摆成一道向下的行波。 */
function jellySwimKey(e) {
  const keys = ['swim0', 'swim1', 'swim2', 'swim3'];
  const idx = ((Math.floor((((e.gaitPhase || 0) / TAU) * 4) % 4) + 4) % 4);
  return keys[idx];
}
function drawJellyArt(e, t) {
  if (!JELLY_ART || !jart.ready || !jart.frames.swim0) return false;
  const look = enemyGaitLook(e);
  const castK = clamp((e.jellyCastT || 0) / .36, 0, 1);
  const key = castK > 0 && jart.frames.cast ? 'cast' : jellySwimKey(e);
  const spec = JELLY_ART.sprites[key] || JELLY_ART.sprites.swim0, sc = JELLY_ART.display.scale || 1.8;
  const frame = jart.frames[key] || jart.frames.swim0;
  const pulse = .5 + .5 * Math.sin(e.age * 3.4 + e.id);
  // 白底插画里的水色已经带亮边；深海里再垫一层很淡的蓝紫水光，让它像自己会亮。
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const glowR = (e.elite ? 74 : 63) + castK * 22;
  const gr = ctx.createRadialGradient(e.x - 3, e.y - 3, 2, e.x, e.y, glowR);
  gr.addColorStop(0, `rgba(132,226,255,${.13 + pulse * .045 + castK * .16})`);
  gr.addColorStop(.48, `rgba(116,151,255,${.075 + pulse * .025 + castK * .09})`);
  gr.addColorStop(1, 'rgba(75,111,255,0)');
  ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(e.x, e.y, glowR, 0, TAU); ctx.fill();
  ctx.restore();
  const bob = Math.sin(e.age * 3.1 + e.id) * 1.35 + look.hop * .45;
  ctx.save();
  ctx.translate(e.x, e.y + bob);
  ctx.rotate(e.facing + Math.PI / 2 + look.rock * .55 + Math.sin(e.age * 2.15 + e.id) * .032 + castK * .035);
  // 尾后几枚很淡的水珠自己向上漂，随速度更明显；吐泡瞬间泛成亮青。
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 3; i++) {
    const rise = ((e.age * (.30 + i * .045) + i * .37 + e.id * .13) % 1 + 1) % 1;
    const side = Math.sin(e.age * 1.6 + i * 2.4 + e.id * .7) * (15 + i * 5);
    const bx = side + Math.cos(e.id + i) * 4, by = 18 + rise * (38 + i * 6);
    const rr = 1.5 + rise * (1.7 + (i === 1 ? .5 : 0));
    const aa = (1 - rise) * (.20 + .17 * look.blend + castK * .32);
    ctx.strokeStyle = `rgba(180,239,255,${aa})`; ctx.lineWidth = 1.05;
    ctx.beginPath(); ctx.arc(bx, by, rr, 0, TAU); ctx.stroke();
    ctx.fillStyle = `rgba(216,249,255,${aa * .62})`; ctx.beginPath(); ctx.arc(bx - rr * .28, by - rr * .28, rr * .3, 0, TAU); ctx.fill();
  }
  ctx.restore();
  const pump = look.wave * (look.blend || 0);
  ctx.scale(1 + pump * .030 + castK * .065, 1 - pump * .022 + castK * .055);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(frame, -spec.anchor[0] * sc, -spec.anchor[1] * sc, spec.w * sc, spec.h * sc);
  // 吐泡的一瞬，伞心亮一圈；仍画的是同一只水母，不改任何攻击判定。
  if (castK > 0) {
    ctx.globalCompositeOperation = 'lighter';
    const flashR = 21 + (1 - castK) * 12;
    const fg = ctx.createRadialGradient(0, 1, 0, 0, 1, flashR);
    fg.addColorStop(0, `rgba(225,250,255,${.42 * castK})`); fg.addColorStop(.52, `rgba(137,223,255,${.18 * castK})`); fg.addColorStop(1, 'rgba(116,179,255,0)');
    ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(0, 1, flashR, 0, TAU); ctx.fill();
  }
  ctx.restore();
  return true;
}

/** 潮盈水母 · 潮泡弹：直接贴图三抠出的三枚水珠；尾迹随真实速度方向拖在身后。 */
function drawJellyBubble(b, t) {
  const variant = jart.bubbles[b.variant] ? b.variant : 'big';
  const spec = JELLY_ART.bubbles[variant], img = jart.bubbles[variant];
  if (!spec || !img) return false;
  const squeeze = 1 + .045 * Math.sin((b.age || 0) * 9 + (b.spin || 0));
  ctx.save(); ctx.translate(b.x, b.y);
  // 外层柔光与一小段向上散开的水尾：全部较轻地叠在底下，不遮住水珠的实色轮廓。
  ctx.globalCompositeOperation = 'lighter';
  const haloR = variant === 'big' ? 25 : 18;
  const hg = ctx.createRadialGradient(-2, -2, 1, 0, 0, haloR);
  hg.addColorStop(0, 'rgba(191,247,255,.30)'); hg.addColorStop(.45, 'rgba(96,220,255,.18)'); hg.addColorStop(1, 'rgba(66,176,255,0)');
  ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(0, 0, haloR, 0, TAU); ctx.fill();
  const len = Math.hypot(b.vx, b.vy) || 1, dx = b.vx / len, dy = b.vy / len, tail = variant === 'big' ? 17 : 12;
  const tailGrad = ctx.createLinearGradient(0, 0, -dx * tail, -dy * tail);
  tailGrad.addColorStop(0, 'rgba(162,241,255,.42)'); tailGrad.addColorStop(1, 'rgba(110,223,255,0)');
  ctx.strokeStyle = tailGrad; ctx.lineWidth = variant === 'big' ? 3.0 : 2.1; ctx.lineCap = 'round';
  for (let i = -1; i <= 1; i++) {
    const side = i * (variant === 'big' ? 4.1 : 2.8);
    ctx.beginPath(); ctx.moveTo(-dx * 4 - dy * side, -dy * 4 + dx * side);
    ctx.quadraticCurveTo(-dx * tail * .55 - dy * side * 1.5 + Math.sin((b.age || 0) * 11 + i + b.spin) * 1.5,
      -dy * tail * .55 + dx * side * 1.5 + Math.cos((b.age || 0) * 9 + i) * 1.5, -dx * tail - dy * side * 1.8, -dy * tail + dx * side * 1.8);
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.rotate(Math.sin((b.age || 0) * 4.2 + (b.spin || 0)) * .085);
  ctx.scale(squeeze, 1 / squeeze);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, -spec.w / 2, -spec.h / 2, spec.w, spec.h);
  ctx.restore();
  return true;
}

/** 潮号手 / 暗潮旗手：程序化矢量立绘（号螺与旗幡一眼可辨），不依赖额外贴图。 */
function drawHeraldEnemy(e, t) {
  const isVice = e.type === 'vice';
  const light = isVice ? '#a8edff' : '#ffe1a6', main = isVice ? '#2d78b0' : '#c56f45', dark = isVice ? '#14375f' : '#6b2c24';
  const sway = Math.sin(e.age * 3.1 + e.id) * .07;
  ctx.save();
  ctx.translate(e.x, e.y + Math.sin(e.age * 2.6 + e.id) * 1.4);
  ctx.scale(1.3, 1.3);
  ctx.fillStyle = 'rgba(2,8,20,.34)';
  ctx.beginPath(); ctx.ellipse(0, e.r * .62, e.r * 1.05, e.r * .56, 0, 0, TAU); ctx.fill();
  ctx.rotate(e.facing + Math.PI / 2 + sway);
  // 尾鳍披风
  ctx.fillStyle = dark; ctx.strokeStyle = light; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.moveTo(-13, 9); ctx.quadraticCurveTo(-24, 24, -8, 31); ctx.quadraticCurveTo(-1, 24, 0, 14); ctx.quadraticCurveTo(8, 25, 19, 29); ctx.quadraticCurveTo(22, 18, 13, 9); ctx.closePath(); ctx.fill(); ctx.stroke();
  // 披风/袍身
  const body = ctx.createLinearGradient(0, -22, 0, 22);
  body.addColorStop(0, isVice ? '#4ba3d7' : '#e3a05c'); body.addColorStop(1, dark);
  ctx.fillStyle = body; ctx.strokeStyle = light; ctx.lineWidth = 2.1;
  ctx.beginPath(); ctx.moveTo(-17, 15); ctx.quadraticCurveTo(-22, -2, -14, -16); ctx.quadraticCurveTo(0, -25, 14, -16); ctx.quadraticCurveTo(22, -2, 17, 15); ctx.quadraticCurveTo(9, 24, 0, 19); ctx.quadraticCurveTo(-9, 24, -17, 15); ctx.closePath(); ctx.fill(); ctx.stroke();
  // 胸腹
  ctx.fillStyle = isVice ? '#d7f3ff' : '#ffd9a4';
  ctx.beginPath(); ctx.ellipse(0, 4, 8, 11, 0, 0, TAU); ctx.fill();
  // 头与冠
  ctx.fillStyle = isVice ? '#c4e9f4' : '#ffd4a0'; ctx.strokeStyle = dark; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, -22, 11, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.fillStyle = light; ctx.beginPath(); ctx.moveTo(-12, -25); ctx.lineTo(-8, -37); ctx.lineTo(-2, -28); ctx.lineTo(2, -39); ctx.lineTo(7, -28); ctx.lineTo(12, -35); ctx.lineTo(12, -23); ctx.quadraticCurveTo(0, -30, -12, -25); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#17324a'; ctx.beginPath(); ctx.arc(-4, -22, 1.5, 0, TAU); ctx.arc(4, -22, 1.5, 0, TAU); ctx.fill();
  if (isVice) {
    // 暗潮旗幡：高杆、飘带，颜色随呼吸轻摆
    const wave = Math.sin(e.age * 4.6) * 4;
    ctx.strokeStyle = '#d9f7ff'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(18, 15); ctx.lineTo(18, -46); ctx.stroke();
    ctx.fillStyle = '#55b8ec'; ctx.strokeStyle = '#d9f7ff'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(18, -44); ctx.quadraticCurveTo(28 + wave, -38, 39, -42); ctx.lineTo(37, -23); ctx.quadraticCurveTo(28 + wave, -19, 18, -26); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#eafcff'; ctx.beginPath(); ctx.moveTo(28, -36); ctx.lineTo(31, -31); ctx.lineTo(28, -26); ctx.lineTo(25, -31); ctx.closePath(); ctx.fill();
  } else {
    // 大号金色号螺与螺旋纹
    ctx.save(); ctx.translate(15, -3); ctx.rotate(.36 + Math.sin(e.age * 3.6) * .06);
    const hg = ctx.createLinearGradient(-8, -11, 8, 11); hg.addColorStop(0, '#fff3c4'); hg.addColorStop(.45, '#ffd26e'); hg.addColorStop(1, '#b66b2c');
    ctx.fillStyle = hg; ctx.strokeStyle = '#fff0b8'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, 0, 8.5, 13.5, 0, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(112,55,23,.75)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(0, -2, 5.2, .4, 4.6); ctx.stroke();
    ctx.fillStyle = '#5f2e16'; ctx.beginPath(); ctx.ellipse(0, 7.2, 4.1, 4.6, 0, 0, TAU); ctx.fill();
    ctx.restore();
  }
  // 蓄力预警：号口/旗杆前的扇弧
  if ((e.heraldWindT || 0) > 0) {
    const p = clamp(1 - e.heraldWindT / .32, 0, 1);
    ctx.save();
    ctx.strokeStyle = isVice ? 'rgba(143,229,255,.85)' : 'rgba(255,213,142,.9)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(0, 0, e.r + 12 + p * 8, -Math.PI / 2 - .55, -Math.PI / 2 + .55); ctx.stroke();
    ctx.globalAlpha = .5 + .3 * Math.sin(t * 18);
    ctx.beginPath(); ctx.ellipse(0, -e.r * .8, 13 + p * 3, 10 + p * 4, 0, 0, TAU); ctx.stroke();
    ctx.restore();
  }
  if (e.hitFlash > 0) {
    ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.arc(0, -2, e.r * 1.05, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

function drawEnemyBody(e, t) {
  const flash = e.hitFlash > 0;
  if (e.type === 'horner' || e.type === 'vice') { drawHeraldEnemy(e, t); return; }
  if (e.elite) {
    ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(t * .6);
    ctx.strokeStyle = 'rgba(255,216,139,.62)'; ctx.lineWidth = 2; ctx.setLineDash([8, 7]);
    ctx.shadowColor = '#ffd88b'; ctx.shadowBlur = 10;
    ctx.beginPath(); ctx.arc(0, 0, e.r + (e.type === 'oyster' ? 20 : e.type === 'shrimp' ? 25 : e.type === 'angler' ? 23 : e.type === 'jelly' ? 34 : 8), 0, TAU); ctx.stroke();
    ctx.setLineDash([]); ctx.restore();
  }
  if (e.type === 'oyster' && oart.ready && drawOysterArt(e, t)) return;
  if (e.type === 'shrimp' && sart.ready && drawShrimpArt(e, t)) return;
  if (e.type === 'angler' && aart.ready && drawAnglerArt(e, t)) return;
  if (e.type === 'jelly' && jart.ready && drawJellyArt(e, t)) return;
  if (e.type === 'crab' && cart.ready && drawCrabArt(e, t)) return;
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

/* ───────────────────────────── 渊底巨螯：九件拼装、技能场与重击 ───────────────────────────── */
function drawCrabArt(e, t) {
  if (!cart.ready || !CRAB_ART || !clegs.ready || !CRAB_LEGS_ART) return false;
  const P = cart.parts, meta = CRAB_ART.parts, sc = CRAB_ART.display.scale * .86;
  const K = CRAB_KIT, look = enemyGaitLook(e), phase = look.phase || 0, wave = look.wave || 0, blend = look.blend || 0;
  const mode = e.mode || 'idle';
  // 两臂都用同一套“右臂局部坐标”绘制，左臂在肩点水平镜像；正角内合、负角外张。
  // 这样两只钳爪都能独立转腕、张合，不再是一边只跟着肩转、一边静止。
  const heavyStep = clamp(blend, 0, 1);
  const stroll = mode === 'idle' ? 1 : mode === 'rest' ? clamp((e.stateT || 0) / .38, 0, 1) * .28 : .06;
  const crest = Math.sin(phase * 2 + .35);
  const idleL = -.125 + Math.sin(t * 1.75 + e.id) * .075 + wave * .14 * heavyStep;
  const idleR = -.205 + Math.sin(t * 1.6 + e.id + 1.3) * .07 - wave * .14 * heavyStep;
  let armL = idleL, armR = idleR, jaw = .055 + Math.sin(t * 2.1) * .065 + Math.abs(wave) * .085 * heavyStep, headTilt = Math.sin(t * 1.4) * .035;
  // 行走不是整张贴图平移：先沉身、再侧倾与前后俯仰；巨大步幅一拍压下去，另一拍被甲壳带起来。
  let rock = wave * .112 * heavyStep + Math.sin(phase * 2) * .026 * heavyStep + Math.sin(t * 1.5) * .012;
  let bob = Math.abs(wave) * 4.1 * heavyStep + crest * 2.3 * heavyStep + Math.sin(t * 2.25) * 1.2;
  let sway = Math.sin(phase + .58) * 3.4 * heavyStep;
  let maw = 0, headY = 30 + Math.sin(t * 2 + e.id) * .55, headSlam = 0, roarArt = 0;
  if (mode === 'roar') {
    const p = clamp(1 - (e.roarT || 0) / (e.roarMax || K.roar.duration), 0, 1);
    // 下颌像重甲活门一样从原头甲下面缓缓放下，停一拍蓄吼，最后自己升回去。
    const rise = clamp(p / .25, 0, 1), fall = 1 - clamp((p - .84) / .16, 0, 1);
    const open = (rise * rise * (3 - 2 * rise)) * (fall * fall * (3 - 2 * fall));
    const growl = .5 + .5 * Math.sin(t * 26);
    roarArt = open;
    maw = clamp(open * (.84 + .16 * growl), 0, 1);
    armL = lerp(idleL, -K.roar.spread - .16 + Math.sin(t * 27) * .023, open);
    armR = lerp(idleR, -K.roar.spread - .08 - Math.sin(t * 27) * .023, open);
    jaw = .06 + open * (.38 + .12 * Math.sin(t * 22));
    // 原头甲仍是唯一的脸：只是略抬头、压低重心，让下颌自己落下；震颤只留在颌与眼火。
    headTilt = -.024 * open + Math.sin(t * 17) * .011 * open; headY += maw * 2.15;
    rock = -.075 * open + Math.sin(t * 20) * .009 * open; bob = -6.4 * open + Math.sin(t * 20) * .95 * open + Math.sin(t * 2.2) * 1.2;
    sway = Math.sin(t * 19) * .55 * open;
  } else if (mode === 'slamWarn') {
    const p = clamp(1 - e.stateT / K.slam.warn, 0, 1), lift = 1 - (1 - p) * (1 - p);
    armL = lerp(idleL, -1.72, lift) + Math.sin(t * 34) * .022 * lift; armR = lerp(idleR, -.53, lift * .82); jaw = .1 + .35 * lift;
    rock -= .12 * lift; bob -= 6 * lift; sway -= 3 * lift; headTilt = -.09 * lift;
  } else if (mode === 'slamHit') {
    const p = clamp(1 - e.stateT / .52, 0, 1);
    armL = p < .12 ? lerp(-1.72, .87, p / .12) : lerp(.87, idleL, clamp((p - .46) / .54, 0, 1));
    armR = lerp(-.53, idleR, clamp(p * 1.25, 0, 1)); rock += .14 * (1 - p); bob += 5 * (1 - p); sway += 4 * (1 - p); jaw = .35 * (1 - p); headTilt = .06 * (1 - p);
  } else if (mode === 'gripWarn') {
    const p = clamp(1 - e.stateT / K.grip.warn, 0, 1), urge = p * p * (3 - 2 * p), jitter = Math.sin(t * 38) * .025 * p;
    armL = lerp(idleL, .54, urge) + jitter; armR = lerp(idleR, .64, urge) - jitter; jaw = -.05 - .34 * urge;
    rock += Math.sin(t * 23) * .016 * p; bob -= 3.5 * urge; headTilt = .055 * urge;
  } else if (mode === 'gripHold') {
    const flex = Math.sin(t * 13) * .035; armL = .6 + flex; armR = .68 - flex; jaw = .24 + Math.sin(t * 16) * .11;
    rock += Math.sin(t * 27) * .014; bob += Math.sin(t * 19) * 1.8; headTilt = .04;
  } else if (mode === 'rest') {
    const p = clamp(1 - e.stateT / .7, 0, 1); armL = lerp(.82, idleL, p); armR = lerp(.68, idleR, p); bob += Math.sin(p * Math.PI) * 2.5;
  } else if (e.shieldT > 0) {
    const tuck = clamp((e.shieldT + (mode === 'shieldUp' ? 0 : .5)) / .5, 0, 1), beat = Math.sin(t * 3.1) * .025;
    armL = lerp(idleL, .34 + beat, tuck); armR = lerp(idleR, .41 - beat, tuck); jaw = -.07 - .14 * tuck; rock *= .35;
  }
  const ward = e.wardPulseT > 0 ? 1 : 0;
  const runeGlow = clamp((e.shieldT > 0 ? .76 + .2 * Math.sin(t * 3.4) : 0) + (e.wardFlash > 0 ? .68 + e.wardFlash * 1.6 : 0) + (e.wardPulseT > 0 ? .68 : 0) + (maw > .02 ? .34 + .14 * maw : 0) + (e.phaseTwo ? .19 : 0) + .07, 0, 1);
  const roarReady = mode === 'roar' && croar.ready && CRAB_ROAR_ART && CRAB_ROAR_ART.sprite;
  const roarArtDrawn = !!(roarReady && roarArt > .004);
  const baseAlpha = ctx.globalAlpha;
  ctx.save();
  ctx.translate(e.x, e.y);
  // 贴地软影：像压在水底礁石下面，而不是漂浮的贴图。
  ctx.save(); ctx.rotate(.08); ctx.fillStyle = `rgba(0,5,12,${.46 + (ward ? .1 : 0)})`;
  ctx.beginPath(); ctx.ellipse(0, 54, 112 + (ward ? 5 : 0), 42, 0, 0, TAU); ctx.fill(); ctx.restore();
  // 美术朝画布下方；facing=0 向右，因此减 π/2 才让脸、张开的钳口与爪向都朝玩家。
  ctx.translate(sway, bob); ctx.rotate(e.facing - Math.PI / 2 + rock); ctx.scale(sc, sc);
  ctx.imageSmoothingEnabled = false;
  const part = (name, x, y, rot = 0, sx = 1, sy = 1) => {
    ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot); ctx.scale(sx, sy); ctx.drawImage(P[name], -meta[name].w / 2, -meta[name].h / 2, meta[name].w, meta[name].h); ctx.restore();
  };
  // 尾甲与八只重足在背甲后面。每侧四条，每条都是三枚独立部件串成的骨链：
  // 上段甲骨 → 膝部金铰链 → 中段腿骨 → 肘部金铰链 → 弯钩尖端。左右镜像、彼此错相。
  part('tail', Math.sin(phase * .5) * 2.2, -52 + Math.abs(wave) * blend * 1.4, Math.sin(phase + .6) * .085);
  const crabLegProbe = [];
  if (clegs.ready && CRAB_LEGS_ART) {
    const legMeta = CRAB_LEGS_ART.sprites;
    const rig = CRAB_LEGS_ART.rig || { upper: .70, lower: .70, tip: .80 };
    const planted = (mode === 'roar' ? maw * .24 : ['slamWarn', 'slamHit', 'gripWarn', 'gripHold', 'shieldUp'].includes(mode) ? .17 : 0);
    const fan = [.42, .22, -.16, -.40];
    // q1 是上段相对身体的角度；q2/q3 是膝、肘两处关节相对上一节的弯曲。
    const kneeRest = [-.60, -.39, -.21, -.20];
    const tipRest = [1.02, .84, .76, .82];
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const front = i >= 2, j = i - 2, pair = ((front ? j : i) + (side > 0 ? 1 : 0)) % 2;
        const upperKey = 'armor' + ((i + (side > 0 ? 1 : 0)) % 4);
        const lowerKey = 'shin' + pair, tipKey = 'tip' + pair;
        const upper = legMeta[upperKey], lower = legMeta[lowerKey], tip = legMeta[tipKey];
        const upperImg = clegs.parts[upperKey], lowerImg = clegs.parts[lowerKey], tipImg = clegs.parts[tipKey];
        if (!upper || !lower || !tip || !upperImg || !lowerImg || !tipImg) continue;
        // 四个球窝彼此留出重甲的呼吸空隙：后两足撑在甲背两侧，前两足屈起扣向口器前方。
        const socketX = front ? [44, 35][j] : [42, 47][i];
        const socketY = front ? [19, 43][j] : [-43, -19][i];
        const cycle = phase * 1.14 + i * 1.42 + (side > 0 ? Math.PI : 0);
        const swing = Math.sin(cycle), lift = Math.max(0, Math.cos(cycle));
        // 所有腿在镜像前的统一坐标里向左伸，side>0 时整体 scale(-1,1) 镜像并相差半拍。
        const strideAmp = (front ? .29 : .25) * stroll, liftAmp = (front ? .17 : .14) * stroll;
        let ang = fan[i] - swing * strideAmp + lift * liftAmp;
        ang += Math.sin(t * (1.55 + i * .045) + i * .83 + side * .9) * .030 * (1 - stroll);
        ang += (front ? -1 : 1) * planted;
        // 膝盖回摆时折起、落足时展开；末端钩爪有滞后半拍的屈伸，让重步逐节传到尖端。
        const knee = kneeRest[i] + lift * stroll * (front ? .22 : .16) - swing * stroll * .08;
        const tipBend = tipRest[i] + lift * stroll * .23 + swing * stroll * .065;
        // 前腿略短、末节更钩，后两足更长更厚；八足同为三节，加粗的骨片让间隙也显得有分量。
        const su = rig.upper * (front ? .86 : 1), sl = rig.lower * (front ? 1.03 : .97), st = rig.tip * (front ? 1.09 : .95);
        crabLegProbe.push({ side, i, ang, knee, tip: tipBend, parts: 3, bones: [upperKey, lowerKey, tipKey] });
        ctx.save();
        ctx.translate(side > 0 ? socketX : -socketX, socketY + Math.abs(swing) * .95 * stroll);
        if (side > 0) ctx.scale(-1, 1);
        ctx.globalAlpha = baseAlpha * .97;
        ctx.rotate(ang);
        // 1) 上段甲骨：右端金球窝是根关节；向左延伸至金色甲口。
        ctx.drawImage(upperImg, -upper.anchor[0] * su, -upper.anchor[1] * su, upper.w * su, upper.h * su);
        // 2) 中段腿骨：接到上段甲口；只把 anchor→end 的向量带过来，关节自身绕膝、肘旋转。
        ctx.translate(upper.end[0] * su, upper.end[1] * su);
        ctx.rotate(knee);
        ctx.drawImage(lowerImg, -lower.anchor[0] * sl, -lower.anchor[1] * sl, lower.w * sl, lower.h * sl);
        // 3) 弯钩尖端：与中段共用肘部金铰链，但作为第三枚独立骨片旋转、蜷钩。
        ctx.translate(lower.end[0] * sl, lower.end[1] * sl);
        ctx.rotate(tipBend);
        ctx.drawImage(tipImg, -tip.anchor[0] * st, -tip.anchor[1] * st, tip.w * st, tip.h * st);
        ctx.restore();
      }
    }
  }
  // 右臂由圆岩肩节、前臂与可转腕的巨钳拼成；左臂在下方镜像复用。
  ctx.save(); ctx.translate(51, 4); ctx.rotate(armR);
  ctx.drawImage(P.limbR, -26, -9); ctx.translate(-2, 49); ctx.rotate(jaw); ctx.drawImage(P.clawR, -31.5, -4);
  ctx.restore();
  // 中央背甲与脸：受击/护盾时古老纹路从暗处被点亮。
  part('core', 0, 0);
  if (runeGlow > .01) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    // 只叠一层克制的暖金纹路，不再用高斯大半径 shadowBlur；高频受击也能稳住帧。
    ctx.globalAlpha = baseAlpha * runeGlow * .94;
    ctx.drawImage(P.runes, -67.5, -62, 135, 124);
    if (ward) { ctx.globalAlpha = baseAlpha * (.1 + .06 * Math.sin(t * 25)); ctx.drawImage(P.runes, -68.5, -63, 137, 126); }
    ctx.restore();
  }
  // 面甲仍是原来那颗圆岩头。怒吼只把主人给的小下颚覆在原下巴前，向下撑开：
  // 整张紫脸不再替换、放大或倒转；素材缺失才回退到程序口腔。
  let roarJaw = { drawn: false, alpha: 0, scale: 0, scaleX: 0, scaleY: 0, drop: 0, x: 0, y: 0, rotation: headTilt, attachedTo: 'original-head', eyesLit: false, eyeGlow: 0 };
  const jawMountY = (CRAB_ROAR_ART.display && CRAB_ROAR_ART.display.mountY) ?? 37;
  const jawJitter = Math.sin(t * 21) * .24 * maw;
  part('head', 0, headY, headTilt);
  if (roarArtDrawn) {
    const D = CRAB_ROAR_ART.display || {}, sp = CRAB_ROAR_ART.sprite;
    const relativeScale = D.scale || .56, spScale = relativeScale, spAnchor = sp.anchor || [sp.w / 2, 0];
    // 合嘴时下颚收成下巴前一条窄缝，随着 roarArt 向下撑开；没有额外胀大。
    const drop = .10 + .90 * clamp(roarArt, 0, 1);
    const jawY = jawMountY + (headY - 30) + maw * .2;
    const jawAlpha = baseAlpha * clamp(roarArt * 8, 0, 1);
    ctx.save();
    ctx.globalAlpha = jawAlpha;
    ctx.translate(jawJitter, jawY); ctx.rotate(headTilt);
    ctx.scale(spScale, spScale * drop);
    ctx.drawImage(croar.img, -spAnchor[0], -spAnchor[1], sp.w, sp.h);
    ctx.restore();
    roarJaw = { drawn: true, alpha: jawAlpha, scale: spScale, scaleX: spScale, scaleY: spScale * drop, drop, x: jawJitter, y: jawY, rotation: headTilt, attachedTo: 'original-head', eyesLit: maw > .01, eyeGlow: 0 };
  }
  if (maw > .015 && !roarArtDrawn) {
    const throb = .5 + .5 * Math.sin(t * 29);
    ctx.save(); ctx.translate(0, headY + 10.6 + maw * 1.6); ctx.rotate(headTilt);
    const rx = 12.4 + 4.6 * maw, ry = 2.6 + 10.4 * maw;
    const cavity = ctx.createRadialGradient(0, ry * .16, .6, 0, 0, Math.max(rx, ry));
    cavity.addColorStop(0, '#ffc06c'); cavity.addColorStop(.34, '#d34d3d'); cavity.addColorStop(.67, '#6d1b2a'); cavity.addColorStop(1, '#160812');
    ctx.fillStyle = cavity; ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#221019'; ctx.lineWidth = 2.1; ctx.stroke();
    ctx.strokeStyle = 'rgba(170,102,77,.92)'; ctx.lineWidth = 1.15; ctx.beginPath(); ctx.ellipse(0, 0, rx + 1.8, ry + 1.25, 0, 0, TAU); ctx.stroke();
    // 上下两排岩牙顺着椭圆口缘反向咬合，舌根与咽喉用火光提亮。
    ctx.fillStyle = '#f5e2b6';
    for (const row of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const tx = lerp(-rx * .79, rx * .79, (i + .5) / 6), taper = Math.sqrt(Math.max(.2, 1 - (tx / (rx * 1.03)) ** 2));
        const edge = row * ry * .86 * taper, fang = (4.2 + 1.4 * Math.abs(Math.sin(i * 1.9 + row))) * maw;
        ctx.beginPath(); ctx.moveTo(tx - 1.85, edge); ctx.lineTo(tx + 1.85, edge); ctx.lineTo(tx + Math.sin(i * 1.7 + row) * .7, edge - row * fang); ctx.closePath(); ctx.fill();
      }
    }
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(255,139,84,${(.12 + throb * .15) * maw})`;
    ctx.beginPath(); ctx.ellipse(0, ry * .34, rx * .52, ry * .31, 0, 0, TAU); ctx.fill();
    ctx.restore();
  }
  if (roarArtDrawn && maw > .01) {
    // 不换眼睛：只在原头甲固有的两处眼窝里点亮暗金眼火，随吼声低鸣明灭。
    const heat = clamp(maw * 1.1, 0, 1) * (.78 + .22 * Math.sin(t * 23));
    ctx.save(); ctx.translate(0, headY); ctx.rotate(headTilt);
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = baseAlpha;
    for (const ex of [-6.6, 6.9]) {
      const eye = ctx.createRadialGradient(ex, 1.6, .15, ex, 1.6, 7.3);
      eye.addColorStop(0, `rgba(255,190,98,${.78 * heat})`);
      eye.addColorStop(.27, `rgba(255,132,44,${.62 * heat})`);
      eye.addColorStop(.67, `rgba(225,79,24,${.22 * heat})`);
      eye.addColorStop(1, 'rgba(180,42,16,0)');
      ctx.fillStyle = eye; ctx.beginPath(); ctx.arc(ex, 1.6, 7.3, 0, TAU); ctx.fill();
    }
    ctx.restore();
    roarJaw.eyeGlow = heat;
  }
  // 左臂镜像复用右臂骨架，同样有肩、肘腕与钳指的独立动画。
  ctx.save(); ctx.translate(-51, 4); ctx.scale(-1, 1); ctx.rotate(armL);
  ctx.drawImage(P.limbR, -26, -9); ctx.translate(-2, 49); ctx.rotate(jaw); ctx.drawImage(P.clawR, -31.5, -4);
  ctx.restore();
  if (mode === 'gripWarn' || mode === 'gripHold' || mode === 'slamWarn') {
    // 发力的钳口上扫过一道暖光，让“要抓实 / 要砸下”的姿态比普通巡游更醒目。
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = baseAlpha * (.11 + .06 * Math.sin(t * 13)); ctx.strokeStyle = '#ffd596'; ctx.lineWidth = 2;
    for (const side of [-1, 1]) {
      const a = side > 0 ? armR : armL, rr = side > 0 ? 51 : -51;
      ctx.save(); ctx.translate(rr, 4); ctx.scale(side, 1); ctx.rotate(a); ctx.beginPath(); ctx.moveTo(-10, 2); ctx.quadraticCurveTo(3, 24, -9, 62); ctx.stroke(); ctx.restore();
    }
    ctx.restore();
  }
  if (e.hitFlash > .01 || ward) {
    // 命中泛光只染甲壳边缘，不涂成一团白球遮住刚做好的细节。
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = baseAlpha * (ward ? .24 + .1 * Math.sin(t * 26) : clamp(e.hitFlash * .8, 0, .3));
    ctx.drawImage(P.core, -67.5, -62, 135, 124); ctx.restore();
  }
  crabPoseProbe = { mode, armL, armR, jaw, maw, rock, bob, sway, legs: crabLegProbe, roarJaw };
  ctx.restore();
  // 盾用世界坐标独立绘制；不能继承本体俯仰/缩放，否则会转歪甚至被挪出视野。
  crabPoseProbe.shield = drawCrabShield(e, t);
  return true;
}

/* 环盾的精灵坐标保持屏幕正置，不跟着巨螯转身旋转；只有很轻的呼吸、侧摆与消隐。 */
function drawCrabShield(e, t) {
  if (!e || e.shieldT <= 0 || !cshield.ready || !CRAB_SHIELD_ART || !CRAB_SHIELD_ART.parts || !CRAB_SHIELD_ART.parts.ring) return { drawn: false, alpha: 0 };
  const D = CRAB_SHIELD_ART.display, sp = CRAB_SHIELD_ART.parts.ring;
  const total = CRAB_KIT.shield.duration / (e.phaseTwo ? 1.24 : 1);
  const rise = clamp((total - e.shieldT) / .28, 0, 1), settle = clamp(e.shieldT / .42, 0, 1);
  const alpha = D.opacity * rise * settle * (.975 + .025 * Math.sin(t * 2.4));
  if (alpha <= .002) return { drawn: false, alpha: 0 };
  const breathe = 1 + .013 * Math.sin(t * 3.1);
  ctx.save();
  // 低透明度用滤色叠出霜纹和古金的光泽；暗部不盖黑甲，盾下仍看得清本体。
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = (ctx.globalAlpha || 1) * alpha;
  ctx.translate(e.x, e.y - 2 + Math.sin(t * 2.15) * 1.2);
  ctx.rotate(Math.sin(t * .9) * .018);
  ctx.scale(D.scale * breathe, D.scale * breathe);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(cshield.img, -sp.w / 2, -sp.h / 2, sp.w, sp.h);
  ctx.restore();
  return { drawn: true, alpha, scale: D.scale * breathe };
}

/* 压力漩涡和重力场画在角色脚下；预警同时亮出边界/落点，让玩家有路可读。 */
function drawCrabArena(t) {
  for (const e of enemies) {
    if (!e.isBoss || e.type !== 'crab' || !crabActive(e)) continue;
    const K = CRAB_KIT, R = K.pressure.radius;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const pg = ctx.createRadialGradient(e.x, e.y, 52, e.x, e.y, R);
    pg.addColorStop(0, 'rgba(92,197,238,.015)'); pg.addColorStop(.48, 'rgba(82,165,218,.05)'); pg.addColorStop(.84, 'rgba(126,207,242,.085)'); pg.addColorStop(1, 'rgba(126,207,242,0)');
    ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(e.x, e.y, R, 0, TAU); ctx.fill();
    ctx.lineWidth = 1.25; ctx.setLineDash([2, 19]);
    for (let i = 0; i < 4; i++) {
      const rr = R * (.34 + i * .2) + Math.sin(t * .9 + i) * 8;
      ctx.strokeStyle = `rgba(155,226,250,${.13 + i * .022})`; ctx.lineDashOffset = t * (18 + i * 6) * (i % 2 ? -1 : 1);
      ctx.beginPath(); ctx.arc(e.x, e.y, rr, 0, TAU); ctx.stroke();
    }
    // 被卷动的海流指纹：不是满屏粒子，只保留几笔可辨的深水涡线。
    ctx.setLineDash([]); ctx.lineWidth = 1.5;
    for (let i = 0; i < 7; i++) {
      const a = t * .24 * (i % 2 ? 1 : -1) + i * TAU / 7, rr = R * (.48 + (i % 3) * .14);
      const x = e.x + Math.cos(a) * rr, y = e.y + Math.sin(a) * rr * .74;
      ctx.strokeStyle = `rgba(164,231,253,${.1 + .05 * Math.sin(t + i)})`;
      ctx.beginPath(); ctx.ellipse(x, y, 22 + i * 2, 8 + i, a + Math.PI / 2, 0, Math.PI * 1.35); ctx.stroke();
    }
    if (e.shieldT > 0) {
      const G = K.shield.radius;
      const fg = ctx.createRadialGradient(e.x, e.y, 68, e.x, e.y, G);
      fg.addColorStop(0, 'rgba(255,205,122,.09)'); fg.addColorStop(.55, 'rgba(174,146,132,.06)'); fg.addColorStop(.9, 'rgba(255,184,110,.1)'); fg.addColorStop(1, 'rgba(255,184,110,0)');
      ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(e.x, e.y, G, 0, TAU); ctx.fill();
      // 从外向内收束的金石色环与下压楔纹。
      for (let i = 0; i < 5; i++) {
        const rr = G - ((t * 88 + i * G / 5) % G), a = clamp(rr / G, 0, 1) * .3;
        ctx.strokeStyle = `rgba(255,205,139,${a})`; ctx.lineWidth = i % 2 ? 2.2 : 1.3; ctx.setLineDash([13 + i * 3, 11]); ctx.lineDashOffset = -t * 14;
        ctx.beginPath(); ctx.arc(e.x, e.y, rr, 0, TAU); ctx.stroke();
      }
      ctx.setLineDash([]);
      for (let i = 0; i < 12; i++) {
        const a = i * TAU / 12 + t * .1, rr = G - ((t * 72 + i * 23) % 120) - 8, x = e.x + Math.cos(a) * rr, y = e.y + Math.sin(a) * rr;
        ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.strokeStyle = `rgba(255,225,167,${.24 * (rr / G)})`; ctx.lineWidth = 2; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(6, -6); ctx.lineTo(-3, 0); ctx.lineTo(6, 6); ctx.stroke(); ctx.restore();
      }
    }
    ctx.restore();
    if (e.mode === 'slamWarn') {
      const S = K.slam, p = clamp(1 - e.stateT / S.warn, 0, 1), reach = S.range + e.r * .55;
      ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(Math.atan2(e.slamDirY, e.slamDirX));
      const sg = ctx.createLinearGradient(0, 0, reach, 0); sg.addColorStop(0, `rgba(255,190,126,${.08 + .09 * p})`); sg.addColorStop(.7, `rgba(255,154,103,${.06 + .1 * p})`); sg.addColorStop(1, `rgba(255,111,94,${.08 + .14 * p})`);
      ctx.fillStyle = sg; ctx.beginPath(); ctx.moveTo(e.r * .15, 0); ctx.arc(0, 0, reach, -S.half, S.half); ctx.closePath(); ctx.fill();
      ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = `rgba(255,211,159,${.36 + .42 * p})`; ctx.lineWidth = 2.2; ctx.setLineDash([14, 9]); ctx.lineDashOffset = -t * 80;
      for (const side of [-1, 1]) { ctx.beginPath(); ctx.moveTo(e.r * .25, 0); ctx.lineTo(Math.cos(side * S.half) * reach, Math.sin(side * S.half) * reach); ctx.stroke(); }
      ctx.setLineDash([]); ctx.strokeStyle = `rgba(255,174,122,${.25 + .38 * p})`; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(0, 0, e.r * .8 + 8, -S.half, S.half); ctx.stroke();
      // 岩刺钻出地面前先冒出的暗红小尖，越高越接近爆发。
      for (let i = 0; i < 6; i++) {
        const dist = reach * (.26 + i * .146), lat = (i % 2 ? -1 : 1) * (12 + (i % 3) * 13), h = (17 + (i % 3) * 10) * (.25 + p * .75);
        ctx.fillStyle = `rgba(88,51,48,${.44 + .3 * p})`; ctx.strokeStyle = `rgba(255,167,119,${.42 + .38 * p})`; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(dist - 10 - h * .3, lat + h * .25); ctx.lineTo(dist + 2, lat - h); ctx.lineTo(dist + 12 + h * .25, lat + h * .25); ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      ctx.restore();
      if (p > .03) drawBossShout(e.x, e.y - 128, '巨钳砸地', p, '#ffe0aa');
    } else if (e.mode === 'gripWarn') {
      const G = K.grip, p = clamp(1 - e.stateT / G.warn, 0, 1), path = crabGrabPath(e);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = `rgba(255,208,132,${.22 + .34 * p})`; ctx.lineWidth = 8 + p * 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(path[0].x, path[0].y);
      for (let i = 1; i <= 34; i++) { const q = crabBezier(path, i / 34); ctx.lineTo(q.x, q.y); }
      ctx.stroke(); ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = `rgba(255,235,190,${.6 + .32 * p})`; ctx.lineWidth = 2.2; ctx.setLineDash([11, 9]); ctx.lineDashOffset = -t * 110;
      ctx.beginPath(); ctx.moveTo(path[0].x, path[0].y);
      for (let i = 1; i <= 34; i++) { const q = crabBezier(path, i / 34); ctx.lineTo(q.x, q.y); }
      ctx.stroke(); ctx.setLineDash([]);
      const end = path[3], prev = crabBezier(path, .975), ea = Math.atan2(end.y - prev.y, end.x - prev.x);
      ctx.save(); ctx.translate(end.x, end.y); ctx.rotate(ea); ctx.strokeStyle = `rgba(255,189,125,${.72 + .24 * Math.sin(t * 20)})`; ctx.lineWidth = 3.2; ctx.lineJoin = 'round';
      for (const k of [0, .39]) { ctx.beginPath(); ctx.moveTo(-19 + k * 22, -12); ctx.lineTo(-5 + k * 22, 0); ctx.lineTo(-19 + k * 22, 12); ctx.stroke(); }
      ctx.strokeStyle = `rgba(255,136,110,${.42 + .35 * p})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 20 + p * 8 + Math.sin(t * 18) * 2, 0, TAU); ctx.stroke(); ctx.restore();
      ctx.strokeStyle = `rgba(255,220,159,${.48 + .38 * p})`; ctx.lineWidth = 2.4; ctx.setLineDash([6, 6]); ctx.lineDashOffset = t * 32;
      ctx.beginPath(); ctx.arc(path[0].x, path[0].y, player.r + 16 + p * 5, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      ctx.restore();
      if (p > .03) drawBossShout(e.x, e.y - 128, '巨钳擒拿', p, '#ffd9a4');
    }
  }
}
function drawBossShout(x, y, text, p, color) {
  ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '800 13px "Microsoft YaHei UI","Microsoft YaHei",sans-serif';
  const w = ctx.measureText(text).width + 30, yy = y - p * 8;
  ctx.globalAlpha = clamp(p * 2.4, 0, 1); ctx.fillStyle = 'rgba(33,20,17,.9)'; ctx.strokeStyle = 'rgba(255,194,124,.72)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.roundRect(x - w / 2, yy - 14, w, 28, 14); ctx.fill(); ctx.stroke(); ctx.fillStyle = color; ctx.fillText(text, x, yy + .8); ctx.restore();
}

const smooth01 = x => { const c = clamp(x, 0, 1); return c * c * (3 - 2 * c); };
/** 在钳前地面先划开一道向前奔跑的符裂。它和岩爆一起在角色之前绘制，只作托底的衔接，不叠在巨螯身上。 */
function drawCrabSlamSeam(f) {
  const first = CRAB_SLAM_BURSTS[0], last = CRAB_SLAM_BURSTS[CRAB_SLAM_BURSTS.length - 1];
  const up = smooth01(clamp(f.age / .13, 0, 1));
  const out = smooth01(clamp((f.age - CRAB_SLAM_HOLD - .16) / .30, 0, 1));
  const alpha = up * (1 - out);
  const travel = 1 - Math.pow(1 - clamp(f.age / CRAB_SLAM_SEAM_GROW, 0, 1), 3);
  const frontU = CRAB_SLAM_SEAM_START + (last.u - CRAB_SLAM_SEAM_START) * travel;
  if (alpha <= .002 || frontU <= CRAB_SLAM_SEAM_START + .002) return { alpha: 0, startU: CRAB_SLAM_SEAM_START, frontU };
  ctx.save();
  ctx.translate(f.x, f.y);
  ctx.rotate(Math.atan2(f.dy, f.dx));
  ctx.globalAlpha = alpha;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const seam = stretch => {
    ctx.beginPath();
    const steps = 28, span = Math.max(.012, frontU - CRAB_SLAM_SEAM_START);
    for (let i = 0; i <= steps; i++) {
      const u = CRAB_SLAM_SEAM_START + span * i / steps * stretch, x = u * f.range;
      const y = 2.4 * Math.sin(u * 71 + .8) + .85 * Math.sin(u * 167 - .4) + 2.2;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  };
  // 暗裂压在沙面上，青蓝细线像正被巨钳一路踩亮；尾部在钳影下起笔，被巨螯本体自然盖住。
  ctx.strokeStyle = 'rgba(5,18,30,.86)'; ctx.lineWidth = 10; seam(1);
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = 'rgba(61,139,165,.48)'; ctx.lineWidth = 5.2; seam(1);
  ctx.strokeStyle = 'rgba(166,235,244,.92)'; ctx.lineWidth = 1.9; seam(.97);
  ctx.strokeStyle = 'rgba(255,201,137,.74)'; ctx.lineWidth = 1.35; ctx.setLineDash([3, 19, 7, 27]); ctx.lineDashOffset = -f.age * 92; seam(1);
  ctx.setLineDash([]);
  ctx.restore();
  return { alpha, startU: CRAB_SLAM_SEAM_START, frontU };
}

/** 把同一张“单段砸地”像素画沿钳前的受击带错落拱起：先抽芽、再撑开、回弹、沉降。
    这不是逐帧硬切；每一段都从几乎贴地的细芽连续长出，四段共享一道前进的符裂才接成岩浪。 */
function drawCrabSlamBursts(f) {
  const art = CRAB_SLAM_ART, sp = art && art.sprite;
  if (!cslam.ready || !sp) return false;
  const base = (art.display && art.display.scale) || .90;
  const poses = [];
  ctx.imageSmoothingEnabled = false;
  const seam = drawCrabSlamSeam(f);
  // 先摆远处的，再让近处的压在上面；时间顺序仍由近及远（delay 递增），相邻段有宽幅重叠。
  for (let i = CRAB_SLAM_BURSTS.length - 1; i >= 0; i--) {
    const b = CRAB_SLAM_BURSTS[i], p = f.age - b.delay;
    if (p <= 0) continue;
    const lead = clamp(p / CRAB_SLAM_RISE, 0, 1);
    const grow = 1 - Math.pow(1 - lead, 3);
    const rebound = 1 + .05 * Math.sin(Math.PI * clamp((p - .08) / .32, 0, 1));
    const sink = smooth01(clamp((p - CRAB_SLAM_HOLD) / CRAB_SLAM_FALL, 0, 1));
    const alpha = smooth01(clamp(p / .12, 0, 1)) * (1 - sink);
    if (alpha <= .004) continue;
    const sx = base * b.scale * (.36 + .64 * grow) * (1 - .10 * sink);
    const sy = base * b.scale * (.05 + .95 * grow) * rebound * (1 - .28 * sink);
    const wx = Math.round(f.x + f.dx * (b.u * f.range - f.dy * b.lat * f.range));
    const wy = Math.round(f.y + f.dy * (b.u * f.range + f.dx * b.lat * f.range) + sink * 2.2);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(wx, wy);
    ctx.scale(b.flip * sx, sy);
    ctx.drawImage(cslam.img, -(sp.anchor ? sp.anchor[0] : sp.w / 2), -(sp.anchor ? sp.anchor[1] : sp.h), sp.w, sp.h);
    ctx.restore();
    poses.push({ index: i, u: b.u, drawn: true, alpha, x: wx, y: wy, scaleX: sx, scaleY: sy, halfWidth: sp.w * sx * .5, flip: b.flip, delay: b.delay, age: p, grow, rebound, sink });
  }
  poses.sort((a, b) => a.index - b.index);
  crabSlamProbe = { drawn: poses.length > 0, count: poses.length, bursts: poses, seam, layer: 'pre-actor-ground', age: f.age, life: f.life, reach: f.range, dx: f.dx, dy: f.dy };
  return poses.length > 0;
}

/** 所有砸击图层都在敌人、小鲸灵、弹幕与文字之前落笔。
    这片地面可以替巨螯打出向前的势，但绝不能有一枚像素压在主人的模型上。 */
function drawCrabSlamFx(t) {
  crabSlamProbe = null;
  for (const f of bossFx) {
    if (f.kind !== 'crabSlam') continue;
    ctx.save();
    if (!drawCrabSlamBursts(f)) crabSlamProbe = { drawn: false, count: 0, bursts: [], seam: { alpha: 0 }, layer: 'pre-actor-ground', age: f.age, life: f.life, reach: f.range, dx: f.dx, dy: f.dy };
    ctx.restore();
  }
}

function drawCrabFx(t) {
  for (const f of bossFx) {
    if (f.kind === 'crabSlam') continue;
    const k = clamp(f.age / f.life, 0, 1), fade = 1 - k;
    ctx.save();
    if (f.kind === 'crabWard' || f.kind === 'crabPhase') {
      const gold = f.kind === 'crabWard', R = (f.radius || 120) * (gold ? (.2 + .8 * (1 - Math.pow(1 - k, 3))) : (.35 + k * 2.6));
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = fade * (gold ? .86 : .7);
      ctx.strokeStyle = gold ? '#ffd98e' : '#ff9f82'; ctx.lineWidth = gold ? 4.2 * fade + 1.2 : 3.2 * fade + 1; ctx.shadowColor = ctx.strokeStyle; ctx.shadowBlur = 16 * fade;
      ctx.beginPath(); ctx.arc(f.x, f.y, R, 0, TAU); ctx.stroke();
      ctx.shadowBlur = 0; ctx.strokeStyle = gold ? '#fff2c5' : '#ffd1a4'; ctx.lineWidth = gold ? 1.8 : 1.2; ctx.setLineDash(gold ? [10, 15] : [18, 10]); ctx.lineDashOffset = t * 24;
      ctx.beginPath(); ctx.arc(f.x, f.y, R * .89, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      if (gold) { ctx.strokeStyle = `rgba(255,185,117,${fade * .52})`; ctx.lineWidth = 1.5; ctx.setLineDash([3, 17]); ctx.lineDashOffset = -t * 16; ctx.beginPath(); ctx.arc(f.x, f.y, R * .94, 0, TAU); ctx.stroke(); ctx.setLineDash([]); }
    } else if (f.kind === 'crabRock') {
      ctx.globalAlpha = clamp(fade * 2.2, 0, 1); ctx.translate(f.x, f.y); ctx.rotate(f.rot || 0);
      ctx.fillStyle = 'rgba(2,8,13,.3)'; ctx.beginPath(); ctx.ellipse(3, 8, f.size * 1.1, f.size * .45, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = f.hot ? '#c58a62' : '#526678'; ctx.strokeStyle = f.hot ? '#ffe0a0' : '#97b2c1'; ctx.lineWidth = Math.max(.7, f.size * .15);
      ctx.beginPath(); ctx.moveTo(-f.size, f.size * .32); ctx.lineTo(-f.size * .42, -f.size * .72); ctx.lineTo(f.size * .42, -f.size); ctx.lineTo(f.size, f.size * .12); ctx.lineTo(f.size * .25, f.size * .78); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = f.hot ? 'rgba(255,217,143,.8)' : 'rgba(197,224,238,.34)'; ctx.lineWidth = Math.max(.6, f.size * .1); ctx.beginPath(); ctx.moveTo(-f.size * .3, -f.size * .35); ctx.lineTo(f.size * .12, f.size * .22); ctx.lineTo(f.size * .54, -f.size * .2); ctx.stroke();
    }
    ctx.restore();
  }
}

function drawDiveDen(e, t) {
  const r = e.r || 28;
  const sleeping = !e.aggro;
  const opening = e.aggro ? (e.spawnT > 0 ? clamp(1 - e.spawnT / 1.45, 0, 1) : 1) : 0;
  const pulse = .5 + .5 * Math.sin(t * 2.2 + (e.id || 0) * .9);
  ctx.save();
  ctx.translate(e.x, e.y);
  // 礁盘与投影：一眼能认出这是「潮穴」，而不是一个漂浮的生成环。
  ctx.fillStyle = 'rgba(0,4,10,.42)';
  ctx.beginPath(); ctx.ellipse(0, r * .42, r * 1.38, r * .58, 0, 0, TAU); ctx.fill();
  const rim = ctx.createRadialGradient(-r * .28, -r * .35, 2, 0, 0, r * 1.5);
  rim.addColorStop(0, sleeping ? '#4b7b88' : '#8b6a6d');
  rim.addColorStop(.5, sleeping ? '#294856' : '#52313c');
  rim.addColorStop(1, '#151325');
  ctx.fillStyle = rim; ctx.strokeStyle = sleeping ? 'rgba(132,226,239,.48)' : 'rgba(255,186,124,.66)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(0, 0, r * 1.22, r * .92, 0, 0, TAU); ctx.fill(); ctx.stroke();
  // 几枝小珊瑚像洞口的触角，颜色随沉睡/苏醒变化。
  ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI * .93 + i * Math.PI * .465;
    const bx = Math.cos(a) * r * 1.06, by = Math.sin(a) * r * .76;
    const h = 9 + (i % 2) * 5 + (i === 2 ? 6 : 0);
    const tx = bx + Math.cos(a) * h + Math.sin(i) * 2, ty = by - h;
    ctx.strokeStyle = sleeping ? 'rgba(120,186,197,.62)' : 'rgba(255,190,137,.72)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.quadraticCurveTo(bx + Math.cos(a) * h * .7 + Math.sin(i) * 3, by - h * .55, tx, ty); ctx.stroke();
    ctx.fillStyle = sleeping ? 'rgba(152,236,244,.82)' : 'rgba(255,224,168,.95)';
    ctx.beginPath(); ctx.arc(tx, ty, 2.1 + (i === 2 ? 1 : 0), 0, TAU); ctx.fill();
  }
  // 洞穴深喉
  const hole = ctx.createRadialGradient(0, 2, 2, 0, 2, r * .92);
  hole.addColorStop(0, sleeping ? 'rgba(3,13,24,.95)' : 'rgba(52,16,20,.95)');
  hole.addColorStop(.72, 'rgba(9,8,22,.98)'); hole.addColorStop(1, 'rgba(16,14,32,.98)');
  ctx.fillStyle = hole; ctx.beginPath(); ctx.ellipse(0, 2, r * .82, r * .60, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = sleeping ? 'rgba(132,226,239,.30)' : 'rgba(255,184,119,.42)'; ctx.lineWidth = 1.5; ctx.stroke();
  if (opening > 0) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(0, 5, 1, 0, 5, r * .72);
    g.addColorStop(0, `rgba(255,205,134,${(.55 + .2 * pulse) * opening})`);
    g.addColorStop(.45, `rgba(255,137,88,${.34 * opening})`); g.addColorStop(1, 'rgba(255,92,60,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 5, r * .82, r * .58, 0, 0, TAU); ctx.fill();
    ctx.restore();
  }
  // 潮膜：沉睡时封住洞口，惊醒后的 1.45 秒内向上退开。
  const closed = 1 - opening;
  if (closed > .02) {
    ctx.save(); ctx.globalAlpha = .62 * closed;
    ctx.fillStyle = sleeping ? '#2c6c7c' : '#4e8797';
    ctx.beginPath(); ctx.ellipse(0, 3, r * .76, Math.max(2, r * .50 * closed), 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = `rgba(170,244,255,${.5 + .3 * pulse})`; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.ellipse(0, 3, r * .64, Math.max(1.2, r * .36 * closed), 0, 0, TAU); ctx.stroke();
    ctx.restore();
  }
  if (sleeping) {
    ctx.save(); ctx.globalAlpha = .7 + .25 * pulse;
    ctx.strokeStyle = '#9be8f2'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 3, 4.2, .25, Math.PI - .25); ctx.stroke();
    ctx.restore();
  } else {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(255,226,166,${.72 + .22 * pulse})`;
    ctx.beginPath(); ctx.arc(0, 5, 3.4 + pulse * 1.6, 0, TAU); ctx.fill();
    ctx.restore();
  }
  // 苏醒涟漪只在 alertT 有效时出现；它属于洞口，不会残留成独立个体。
  if (e.aggro && (e.alertT || 0) > 0) {
    const q = clamp((e.alertT || 0) / .6, 0, 1);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = `rgba(255,213,146,${q * .65})`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, 2, r * (1.34 + (1 - q) * .34), r * (.98 + (1 - q) * .26), 0, 0, TAU); ctx.stroke();
    ctx.restore();
  }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '700 11.5px "Microsoft YaHei UI","Microsoft YaHei",sans-serif';
  ctx.fillStyle = sleeping ? 'rgba(158,223,235,.72)' : 'rgba(255,230,184,.96)';
  ctx.fillText(sleeping ? '潮穴 · 沉睡' : '潮穴', 0, -r * 1.2 - 19);
  if (e.aggro || e.hp < e.maxHp) {
    const bw = 66, bh = 6, bx = -bw / 2, by = -r * 1.2 - 11;
    ctx.fillStyle = 'rgba(3,12,22,.86)'; ctx.beginPath(); ctx.roundRect(bx - 1, by - 1, bw + 2, bh + 2, 3.5); ctx.fill();
    const pct = clamp(e.hp / Math.max(1, e.maxHp), 0, 1);
    const hg = ctx.createLinearGradient(bx, 0, bx + bw, 0); hg.addColorStop(0, '#ff8a66'); hg.addColorStop(1, '#ffd38a');
    ctx.fillStyle = hg; ctx.beginPath(); ctx.roundRect(bx, by, Math.max(2, bw * pct), bh, 3); ctx.fill();
    ctx.strokeStyle = 'rgba(255,225,180,.42)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 3); ctx.stroke();
  }
  ctx.restore();
}

function drawEnemy(e, t) {
  if (e.dead || e.v6Den) return;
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
  if (e.type === 'shrimp' && e.mode === 'lungeTele') {
    // 折返预警：从起跳到最远端的整条走廊都先亮出来，回程沿原路。
    const k = 1 - clamp((e.stateT || 0) / SHRIMP_LUNGE.tele, 0, 1);
    const ox = e.lungeOriginX, oy = e.lungeOriginY, ex = e.lungeEndX, ey = e.lungeEndY;
    const dx = e.lungeDirX, dy = e.lungeDirY, nx = -dy, ny = dx;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const lane = ctx.createLinearGradient(ox, oy, ex, ey);
    const a = .17 + .14 * k;
    lane.addColorStop(0, `rgba(255,157,126,${a})`); lane.addColorStop(.55, `rgba(255,194,146,${a * .72})`); lane.addColorStop(1, `rgba(143,224,255,${a * .58})`);
    ctx.strokeStyle = lane; ctx.lineCap = 'round'; ctx.lineWidth = 13;
    ctx.beginPath(); ctx.moveTo(ox + dx * (e.r + 5), oy + dy * (e.r + 5)); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = `rgba(255,221,186,${.35 + .45 * k})`; ctx.lineWidth = 2; ctx.setLineDash([10, 8]); ctx.lineDashOffset = -(t * 95);
    ctx.beginPath(); ctx.moveTo(ox + dx * (e.r + 5), oy + dy * (e.r + 5)); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.setLineDash([4, 8]); ctx.strokeStyle = `rgba(174,238,255,${.34 + .34 * k})`; ctx.lineWidth = 1.6;
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(ox + dx * (e.r + 3) + nx * side * 13, oy + dy * (e.r + 3) + ny * side * 13); ctx.lineTo(ex + nx * side * 13, ey + ny * side * 13); ctx.stroke();
    }
    ctx.setLineDash([]);
    // 尖端：一枚朝外的回旋箭头，到点后会沿原路折返。
    ctx.save(); ctx.translate(ex, ey); ctx.rotate(Math.atan2(dy, dx));
    ctx.strokeStyle = `rgba(190,240,255,${.62 + .27 * k})`; ctx.lineWidth = 2.6; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(-9, -8); ctx.lineTo(2, 0); ctx.lineTo(-9, 8); ctx.stroke();
    ctx.beginPath(); ctx.arc(2, 0, 11 + Math.sin(t * 12) * 1.5, -.95, .95); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = `rgba(255,183,135,${.52 + Math.sin(t * 18) * .2})`; ctx.lineWidth = 2.4; ctx.setLineDash([6, 6]); ctx.lineDashOffset = t * 38;
    ctx.beginPath(); ctx.arc(ox, oy, e.r + 14 + Math.sin(t * 16) * 2, 0, TAU); ctx.stroke();
    ctx.restore();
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
    const chunky = e.type === 'oyster', spiky = e.type === 'shrimp';
    const w = chunky ? (e.elite ? 76 : 60) : spiky ? (e.elite ? 64 : 48) : (e.elite ? 58 : 42);
    const x = e.x - w / 2, y = e.y - (chunky ? 68 : spiky ? (e.elite ? 48 : 41) : e.r) - (chunky ? (e.elite ? 18 : 10) : (e.elite ? 27 : 20));
    ctx.save();
    ctx.fillStyle = 'rgba(2,12,22,.75)'; ctx.beginPath(); ctx.roundRect(x - 1, y - 1, w + 2, 6, 3); ctx.fill();
    const gr = ctx.createLinearGradient(x, 0, x + w, 0); gr.addColorStop(0, e.elite ? '#ffd483' : '#ff8d8c'); gr.addColorStop(1, '#ffe8c7');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.roundRect(x, y, Math.max(1, w * clamp(e.hp / e.maxHp, 0, 1)), 4, 2); ctx.fill();
    ctx.restore();
  }
  if (gunnerMode) drawGunnerEnemyUi(e, t);
}

function drawGunnerEnemyUi(e, t) {
  if (e.dead || (e.spawnT > 0)) return;
  if (!e.aggro && e.hp >= e.maxHp) return;
  const ev = v5Enemy(e), x = e.x, y = e.y, r = e.r;
  ctx.save();
  // 破绽：沿敌周身游动的金纹；子弹朝向落在它附近时增伤并加倍削韧。
  const wx = x + Math.cos(ev.weakAngle) * r * .92, wy = y + Math.sin(ev.weakAngle) * r * .92;
  ctx.save(); ctx.translate(wx, wy); ctx.rotate(t * 1.8);
  ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = '#ffd77e'; ctx.fillStyle = '#fff1b0'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0,-6); ctx.lineTo(6,0); ctx.lineTo(0,6); ctx.lineTo(-6,0); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.rotate(Math.PI/4); ctx.strokeStyle = 'rgba(255,245,210,.75)'; ctx.beginPath(); ctx.arc(0,0,10+Math.sin(t*6)*1.5,0,TAU); ctx.stroke();
  ctx.restore();
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  const labelY = y - r - (e.type === 'crab' ? 66 : 34);
  // 场上只放紧凑的「图标 + 单字」小徽章，完整效果留给悬停/长按时在侧边栏展开。
  if (e.affixes && e.affixes.length) {
    const bw = 18, gap = 3, total = e.affixes.length * bw + (e.affixes.length - 1) * gap;
    let bx0 = x - total / 2; const by0 = labelY - 33;
    for (const a of e.affixes) {
      const meta = V6_AFFIX_DEFS[a] || { glyph: a.slice(-1), color: '#ffdba1' };
      ctx.fillStyle = 'rgba(3,14,25,.82)'; ctx.strokeStyle = meta.color; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.roundRect(bx0, by0, bw, 16, 4); ctx.fill(); ctx.stroke();
      ctx.fillStyle = meta.color; ctx.font = '700 10px "Microsoft YaHei UI",sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(meta.glyph, bx0 + bw / 2, by0 + 8);
      bx0 += bw + gap;
    }
    ctx.textBaseline = 'alphabetic';
  }
  const w = e.isBoss ? 150 : Math.max(52, r * 2.15), bx = x - w/2, by = y - r - 28;
  ctx.fillStyle = 'rgba(2,12,22,.86)'; ctx.beginPath(); ctx.roundRect(bx-1,by-1,w+2,7,3); ctx.fill();
  ctx.fillStyle = ev.broken > 0 ? '#ffe08a' : '#76deef'; ctx.beginPath(); ctx.roundRect(bx,by,Math.max(1,w*clamp(ev.daze/ev.dazeMax,0,1)),5,2); ctx.fill();
  if (ev.broken > 0) { ctx.fillStyle = '#ffe7a3'; ctx.font = '700 12px "Microsoft YaHei UI",sans-serif'; ctx.fillText((e.isBoss ? '巨螯失衡！乘胜输出 ' : '失衡 ') + ev.broken.toFixed(1) + 's', x, by - 5); }
  else if (e.isBoss) { ctx.fillStyle = '#ffdca6'; ctx.font = '700 12px "Microsoft YaHei UI",sans-serif'; ctx.fillText('金色破绽 · 打空失衡', x, by - 5); }
  ctx.restore();
}

function drawGunnerLanterns(t) {
  const n = gunnerMode && player.v5 ? (player.stats.lanterns || 0) : 0;
  if (!n) return;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i=0;i<n;i++) {
    const a = t * 1.9 + i / n * TAU, x = player.x + Math.cos(a) * 72, y = player.y + Math.sin(a) * 72;
    const g = ctx.createRadialGradient(x,y,1,x,y,22); g.addColorStop(0,'rgba(255,245,185,.95)'); g.addColorStop(.32,'rgba(255,201,112,.62)'); g.addColorStop(1,'rgba(255,160,80,0)');
    ctx.fillStyle=g; ctx.beginPath(); ctx.arc(x,y,22,0,TAU); ctx.fill();
    ctx.fillStyle='#fff4c8'; ctx.beginPath(); ctx.ellipse(x,y-1,4.2+Math.sin(t*8+i)*.6,6.2,0,0,TAU); ctx.fill();
    ctx.strokeStyle='rgba(255,215,150,.65)'; ctx.lineWidth=1.2; ctx.beginPath(); ctx.arc(x,y,13+Math.sin(t*5+i)*2,0,TAU); ctx.stroke();
  }
  ctx.restore();
}

function render() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.shadowBlur = 0; ctx.setLineDash([]);
  ctx.clearRect(0, 0, VW, VH);
  const t = state.time;
  if (state.scene === 'menu' || state.scene === 'map') { drawMenuBackdrop(t); return; }
  if (state.scene === 'dive') { renderDive(t); return; }
  drawBackgroundView();
  beginWorldView();
  drawPickups(t);
  drawCrabArena(t);
  drawCrabSlamFx(t);
  for (const e of [...enemies].sort((a, b) => a.y - b.y)) drawEnemy(e, t);
  drawPlayer(t);
  drawPlayerDebuffAura(t);
  for (const s of slashes) drawSlash(s);
  drawPBullets(t); drawEBullets(t); drawParticles(); drawFloatTexts(); drawCrabFx(t);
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
const CN_NUM = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];
function formatTime(sec) {
  sec = Math.max(0, Math.round(sec));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

function updateHud() {
  if (state.scene === 'menu' || state.scene === 'map' || state.scene === 'dive') return;
  const pct = clamp(player.hp / player.maxHp * 100, 0, 100);
  const hpFill = $('hpFill');
  if (hpFill) { hpFill.style.width = pct.toFixed(1) + '%'; hpFill.classList.toggle('low', pct <= 30); }
  const hpText = $('hpText'); if (hpText) hpText.textContent = Math.ceil(Math.max(0, player.hp)) + ' / ' + player.maxHp;
  const w0 = $('weapon0'), w1 = $('weapon1');
  if (w0) w0.classList.toggle('active', player.weapon === 0);
  if (w1) w1.classList.toggle('active', player.weapon === 1);
  const meta = depthMetaAt(state.depth);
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
  const showBoss = !!boss && !boss.dead && isBossDepth(state.depth);
  bossHud.classList.toggle('hidden', !showBoss);
  if (showBoss) {
    const bf = $('bossFill'); if (bf) bf.style.width = clamp(boss.hp / boss.maxHp * 100, 0, 100).toFixed(1) + '%';
    const bp = $('bossPhase'); if (bp) bp.textContent = boss.phaseTwo ? '第二阶段 · 潮压失控' : '潮压 · 一阶段';
  }
  paintStatus('classicStatus', false);
  refreshDiveDashTouch();
}

function refreshTouchUI() {
  const ar = $('btnAttack'), sw = $('btnSwitch');
  if (ar) ar.innerHTML = state.mode === 'dive' || player.weapon === 1 ? '珠光铳<small>按住连射</small>' : '珊瑚刃<small>按住挥砍</small>';
  if (sw) sw.innerHTML = '换武<small>' + (player.weapon === 0 ? '→ 珠光铳' : '→ 珊瑚刃') + '</small>';
  refreshDiveDashTouch();
}
function refreshDiveDashTouch() {
  const ds = $('btnDash'); if (!ds) return;
  const grabbed = (state.scene === 'dive' || state.scene === 'playing') && player.grabT > 0;
  const bitten = state.mode === 'dive' && state.scene === 'dive' && player.biteT > 0;
  const urgent = grabbed || bitten;
  const need = grabbed ? (player.grabNeed || CRAB_KIT.grip.mash) : player.biteNeed;
  const mash = grabbed ? (player.grabMash || 0) : (player.biteMash || 0);
  const cd = Math.max(0, Number(player.dashCd) || 0);
  const cdMax = Math.max(.05, Number(player.dashMax) || 1.05);
  const freeDashReady = metaLevel('a_free') > 0 && player.v5 && !player.v5.freeDashUsed;
  const cdText = cd > 0 ? Math.max(.1, cd).toFixed(1) : '0.0';
  const html = urgent ? `挣脱！<small>连点·还剩 ${Math.max(0, need - Math.min(need, mash))} 次</small>` : cd > 0 ? `闪避<small>冷却 ${cdText}s</small>` : (freeDashReady ? '闪避<small>踏浪无痕</small>' : '闪避<small>无敌帧</small>');
  if (ds.dataset.label !== html) { ds.innerHTML = html; ds.dataset.label = html; }
  ds.style.setProperty('--cd', cd > 0 ? clamp(cd / cdMax, 0, 1).toFixed(3) : '0');
  ds.classList.toggle('urgent', urgent);
  ds.classList.toggle('cooling', !urgent && cd > 0);
  const rd = $('raceDashCd');
  if (rd) { const txt = cd > 0 ? `闪避冷却 ${Math.max(.1, cd).toFixed(1)}s` : (freeDashReady ? '闪避就绪 · 踏浪无痕' : '闪避就绪'); if (rd.textContent !== txt) rd.textContent = txt; rd.classList.toggle('ready', cd <= 0); }
  const rc = (player.v5 && player.v5.raceCd) || { song:0, spout:0 };
  const setTxt = (id, txt, ready) => { const el = $(id); if (!el) return; if (el.textContent !== txt) el.textContent = txt; el.classList.toggle('ready', !!ready); };
  // 白鲸之歌 / 喷潮：与闪避同口径的真实冷却。桌面 HUD 显示读秒与底边进度条，手机按钮走环形余量。
  const cdMaxOf = id => Math.max(.05, Number((V6_RACE.skills.find(s => s.id === id) || {}).cd) || 1);
  const songCd = Math.max(0, Number(rc.song) || 0), spoutCd = Math.max(0, Number(rc.spout) || 0);
  const songMax = cdMaxOf('song'), spoutMax = cdMaxOf('spout');
  setTxt('raceSongCd', songCd > 0 ? `${Math.max(.1, songCd).toFixed(1)}s` : '就绪', !(songCd > 0));
  setTxt('raceSpoutCd', spoutCd > 0 ? `${Math.max(.1, spoutCd).toFixed(1)}s` : '就绪', !(spoutCd > 0));
  setTxt('raceSongKey', `〔${keyDisplay(v6Bindings.song)}〕`, true);
  setTxt('raceSpoutKey', `〔${keyDisplay(v6Bindings.spout)}〕`, true);
  const setSkillVisual = (btn, cd, max) => {
    if (!btn) return;
    btn.style.setProperty('--cd', cd > 0 ? clamp(cd / max, 0, 1).toFixed(3) : '0');
    btn.classList.toggle('cooling', cd > 0);
    btn.classList.toggle('ready', cd <= 0);
  };
  setSkillVisual($('raceSongBtn'), songCd, songMax);
  setSkillVisual($('raceSpoutBtn'), spoutCd, spoutMax);
  const sb = $('btnSong'), sp = $('btnSpout');
  if (sb) {
    const h = songCd > 0 ? `鲸歌<small>冷却 ${Math.max(.1, songCd).toFixed(1)}s</small>` : '鲸歌<small>控场 · 就绪</small>';
    if (sb.dataset.label2 !== h) { sb.innerHTML = h; sb.dataset.label2 = h; }
    setSkillVisual(sb, songCd, songMax);
  }
  if (sp) {
    const h = spoutCd > 0 ? `喷潮<small>冷却 ${Math.max(.1, spoutCd).toFixed(1)}s</small>` : '喷潮<small>清弹 · 就绪</small>';
    if (sp.dataset.label2 !== h) { sp.innerHTML = h; sp.dataset.label2 = h; }
    setSkillVisual(sp, spoutCd, spoutMax);
  }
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

function renderMenuMain() {
  const b = state.best;
  const save = loadSave(), diveSave = loadDiveSave();
  const bestLine = b
    ? `最深抵达 <b>第${CN_NUM[b.depth] || b.depth}层</b>${b.victory ? ' · 已讨伐渊底巨螯' : ''}　最佳战绩 <b>击败 ${b.kills} 名守卫</b>`
    : save ? '这次潜入还在继续 · 灯塔会一直替你留着位置' : '还没有留下足迹 · 第一局，由你来点亮潮汐';
  let diveActions, classicActions;
  if (diveSave) {
    const place = diveSave.scene === 'combat' ? '作战起点' : diveSave.scene === 'reward' ? '潮印待择' : diveSave.dive.sites.some(s => s.kind === 'guard' && !s.cleared) ? '静海寻路' : diveSave.dive.sites.some(s => s.kind === 'boss' && !s.cleared) ? '渊底深处' : '涡流待启';
    diveActions = `<div class="menu-actions dive-actions has-save">
      <button class="start-btn dive-start-btn" id="btnContinueDive" type="button">继续潜游 <i>›</i></button>
      <button class="btn-menu-new${state.confirmDive ? ' confirm' : ''}" id="btnDiveNew" type="button">${state.confirmDive ? '再点一次 · 覆盖潜游存档' : '重新潜入'}</button>
    </div>
    <div class="save-line dive-save-line"><span class="save-dot"></span><b>潜游存档</b><span>第${CN_NUM[diveSave.depth]}层 · ${place} · ${savedMoment(diveSave.savedAt)}</span></div>`;
  } else {
    diveActions = `<div class="menu-actions dive-actions"><button class="start-btn dive-start-btn" id="btnStartDive" type="button">潜入静海 <i>›</i></button></div>`;
  }
  if (save) {
    const place = save.scene === 'combat' ? '作战起点' : save.scene === 'reward' ? '潮印待择' : save.map.pending ? '奇遇停泊' : '航图探索';
    classicActions = `<div class="menu-actions classic-actions has-save">
      <button class="btn-classic" id="btnContinue" type="button">${diveSave ? '继续经典潮图' : '继续上次'} <i>›</i></button>
      <button class="btn-menu-new${state.confirmNew ? ' confirm' : ''}" id="btnNewRun" type="button">${state.confirmNew ? '再点一次 · 覆盖旧存档' : '重新开始'}</button>
    </div>
    <div class="save-line"><span class="save-dot"></span><b>本机存档</b><span>第${CN_NUM[save.depth]}层 · ${place} · ${savedMoment(save.savedAt)}</span></div>
    <div class="best-line compact">${bestLine}</div>`;
  } else {
    classicActions = `<div class="menu-actions classic-actions"><button class="btn-classic" id="btnStart" type="button">展开轻雾潮图 <i>›</i></button></div>
    ${diveSave ? '' : `<div class="best-line">${bestLine}</div>`}`;
  }
  const curDiff = clamp(state.menuDifficulty || 1, 1, 10), curRoute = V5_ROUTES[state.tideRoute] ? state.tideRoute : 'calm';
  const curRec = state.tideRecords && state.tideRecords[curDiff];
  const recText = curRec ? `本档最高：${curRec.victory ? '已讨伐巨螯' : `抵达第${curRec.depth}层`} · 击败 ${curRec.kills}` : '本档尚无战绩';
  const savedBeans = diveSave ? Number(diveSave.runBeans || 0) : 0;
  const vb = (id, label, hint, on) => `<button type="button" data-${id.replace(/[^a-z]/g,'')}="${id}" title="${hint}" style="padding:5px 9px;border-radius:10px;border:1px solid ${on ? '#ffd687' : 'rgba(133,164,175,.3)'};background:${on ? 'rgba(255,199,115,.17)' : 'transparent'};color:inherit;font:inherit;cursor:pointer;opacity:${on ? 1 : .68};white-space:nowrap">${label}</button>`;
  const diffBtns = V5_DIFFICULTY.slice(1).map((x,i) => `<button type="button" data-difficulty="${i+1}" title="${x.name}：敌血×${x.hp} 敌伤×${x.dmg}" style="padding:5px 9px;border-radius:10px;border:1px solid ${i+1 === curDiff ? '#ffd687' : 'rgba(133,164,175,.3)'};background:${i+1 === curDiff ? 'rgba(255,199,115,.17)' : 'transparent'};color:inherit;font:inherit;cursor:pointer;opacity:${i+1 === curDiff ? 1 : .68};white-space:nowrap">${i+1}·${x.name}</button>`).join('');
  const routeBtns = Object.entries(V5_ROUTES).map(([id,x]) => `<button type="button" data-route="${id}" title="${x.desc}" style="padding:5px 12px;border-radius:11px;border:1px solid ${id === curRoute ? x.color : 'rgba(133,164,175,.3)'};background:${id === curRoute ? 'rgba(255,255,255,.08)' : 'transparent'};color:${id === curRoute ? x.color : '#a6c4ce'};font:inherit;cursor:pointer">${x.glyph} ${x.name}</button>`).join('');
  const rankPanel = `<div class="tide-v5-panel" style="display:flex;flex-direction:column;align-items:center;gap:7px;margin:6px auto 3px;padding:8px 12px;max-width:900px;border:1px solid rgba(255,211,138,.28);border-radius:14px;background:rgba(5,22,36,.74);color:#ffecbe;font:12px 'Microsoft YaHei UI',sans-serif">
    <div style="display:flex;align-items:center;justify-content:center;gap:5px;flex-wrap:wrap"><b style="color:#9ff1ed;letter-spacing:.04em">局外潮阶 ${curDiff}/10 · ${v5Difficulty().name}</b>${diffBtns}</div>
    <div style="opacity:.86;text-align:center">敌血 ×${v5Difficulty().hp} · 敌伤 ×${v5Difficulty().dmg} · 词条随潮阶增多（寂渊：普通 3 / 精锐 5–6 / 首领 5）<br><span style="color:#ffd687">${recText}</span>　<span style="opacity:.78">只加敌压，不改节点、领牌次数与掉落。</span></div>
    <div style="display:flex;align-items:center;justify-content:center;gap:6px;flex-wrap:wrap"><b style="color:#9ff1ed">本次潮路</b>${routeBtns}<span style="opacity:.76">${V5_ROUTES[curRoute].desc}</span></div>
  </div>`;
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
<p class="menu-desc">潮声退去，沉没的遗迹在生物光里醒来。<br><b>白鲸 · 逐潮铳士 · 85 张潮印，把每一枪打成自己的流派。</b><br>绕到金色破绽后齐射、打空失衡让强敌踉跄；潮群营地、号手与暗潮旗手、潮穴唤潮；十八种敌怪词条、三套卡框、四章十二层、潮贝商船与潮辉技能树。十档潮阶与三条潮路由你选：越深越险，但领牌、泉水与涡流从不缩水。</p>
<div class="menu-tags"><span class="tag">白鲸 · 逐潮铳士 · 85 张潮印</span><span class="tag">18 敌怪词条 · 号手与旗手</span><span class="tag">四章十二层 · 潮贝与潮辉</span></div>
        <div class="menu-wallet" role="status" aria-label="货币">
          <span class="wallet-chip glow" title="潮辉：潜海结算获得，用于局外技能树">潮辉 <b>${ceilCurrency(state.metaGlow)}</b></span>
          ${diveSave ? `<span class="wallet-chip beans" title="本局潮贝：正在进行的潜游中可用，结算后清空">本局潮贝 <b>${ceilCurrency(savedBeans)}</b></span>` : `<span class="wallet-chip beans dim" title="潮贝：潜入后通过击败、化解与商船获得，结算后清空">潮贝 <b>潜入中获取</b></span>`}
        </div>
        ${rankPanel}
        <div class="v6-tabs" aria-label="局外功能">
          <button data-menu-ui="skills" type="button">潮辉技能树</button>
          <button data-codex-open="1" type="button">局外图鉴</button>
          <button data-history-open="1" type="button">潜海战绩</button>
          <button data-menu-ui="settings" type="button">键位与操控</button>
        </div>
        <div class="dive-entry">${diveActions}</div>
        <div class="classic-entry"><span class="classic-label">经典航路</span>${classicActions}</div>
        <div class="menu-controls">
          <div class="ctrl-card"><span class="ctrl-icon">≈</span><div><h4>潜游 · 键盘 / 鼠标</h4><p><kbd>${keyDisplay(v6Bindings.moveUp)}</kbd><kbd>${keyDisplay(v6Bindings.moveLeft)}</kbd><kbd>${keyDisplay(v6Bindings.moveDown)}</kbd><kbd>${keyDisplay(v6Bindings.moveRight)}</kbd> 游动，鼠标瞄准、<kbd>${keyDisplay(v6Bindings.attack)}</kbd> 按住珠光铳连射；<kbd>${keyDisplay(v6Bindings.dash)}</kbd> 闪避，<kbd>${keyDisplay(v6Bindings.sonar)}</kbd> 声呐，<kbd>${keyDisplay(v6Bindings.song)}</kbd> 白鲸之歌，<kbd>${keyDisplay(v6Bindings.spout)}</kbd> 喷潮，<kbd>${keyDisplay(v6Bindings.pause)}</kbd> 暂歇。闪避后 0.8 秒内首次开火有回身强化。键位可在「键位与操控」里重绑。<br>经典潮图：点相邻格或方向键走格；<kbd>F</kbd> 声呐，数字键选奇遇，<kbd>Q</kbd> 换武，<kbd>Space</kbd> 闪避。</p></div></div>
          <div class="ctrl-card"><span class="ctrl-icon">◉</span><div><h4>手机 · 触屏</h4><p>左摇杆游动，右侧按住连射、闪避——就在海床上打，不切场。擦肩不会惊醒巡卫；声呐回波或先手命中会惊动整群，打退一波还有下一波。潮印光球会自己追来。「潮汐声呐」在键群上方，靠近遗珍、泉眼与涡流即可交互。<br>经典潮图：轻点相邻节点或选项；点右上声呐再点墨雾格远探。建议横屏。</p></div></div>
        </div>
        <div class="menu-foot">离线可玩 · 无需安装 · 玩法纯属原创 · 自动存档、最佳战绩与音效仅保存在本机</div>
      </div>
    </div>
  </section>`;
}

function v6ClosePanel() {
  state.metaUI = null; state.codexPage = null; state.historyView = null; state.historyDetail = null; state.rebindAction = null; state.touchEditing = false;
  goMenu();
}
function v6BackFab() { return '<button class="v6-back-fab" id="v6TopBack" type="button" data-v6-close="1" aria-label="返回灯塔">← 返回灯塔</button>'; }
function renderSkillsPanel() {
  const branches = Object.values(V6_TREE).map(br => `<div class="tree-branch"><h3>${br.glyph} ${br.name}</h3><small>${br.desc}</small>${br.nodes.map(node => {
    const lv = metaLevel(node.id), max = lv >= node.max, unlocked = metaUnlocked(node.id), cost = metaCost(node.id);
    return `<button class="tree-node ${!unlocked ? 'locked' : ''} ${max ? 'max' : ''}" data-meta-buy="${node.id}" type="button"><b>${node.name}</b> <span>${lv}/${node.max}</span><br><small>${node.desc}</small><br><small>${max ? '已满级' : unlocked ? `下级 ${cost} 潮辉` : '先点亮上一节点'}</small></button>`;
  }).join('')}</div>`).join('');
  overlay.innerHTML = `<section class="screen reward-screen">${v6BackFab()}<div class="end-kicker">局外成长 · 潮辉技能树</div><h2 class="reward-title">潮辉训练</h2><p class="reward-sub">现有潮辉 <b>${ceilCurrency(state.metaGlow)}</b> · 下一局生效；局内不能修改。重置免费，已花潮辉全部退还。</p>
    <div class="v6-panel"><div class="tree-grid">${branches}</div><div class="shop-bar"><button class="btn-mini" id="metaReset" type="button">免费重置技能树</button><button class="btn-mini" id="v6Close" type="button">返回灯塔</button></div></div></section>`;
}
function renderSettingsPanel() {
  const rows = V6_ACTIONS.map(a => `<button class="btn-mini" data-rebind="${a.id}" type="button">${a.name}：<b>${keyDisplay(v6Bindings[a.id])}</b></button>`).join('');
  overlay.innerHTML = `<section class="screen reward-screen">${v6BackFab()}<div class="end-kicker">设置 · 输入与触屏布局</div><h2 class="reward-title">潮路操控台</h2><p class="reward-sub">点击动作后按下新按键或鼠标键；冲突时会把原动作交换到旧键位。鼠标左键瞄准/攻击也属于可改动作。触屏布局编辑只能在局内暂停或潜入时使用。</p>
    <div class="v6-panel"><h3>桌面键位</h3><div class="shop-bar" style="justify-content:flex-start">${rows}</div><div class="shop-bar" style="justify-content:flex-start"><button class="btn-mini" id="bindReset" type="button">恢复默认键位</button><button class="btn-mini" id="v6Close" type="button">返回灯塔</button></div></div></section>`;
}
function renderCodexPanel() {
  const tab = state.codexPage || 'enemy';
  const tabs = [['enemy','敌怪'],['boss','Boss'],['card','卡牌'],['affix','词条'],['weapon','武器'],['race','白鲸与规则'],['guide','攻略']];
  let body = '';
  if (tab === 'enemy' || tab === 'boss') {
    const list = V6_ENEMY_CODEX.filter(e => tab === 'boss' ? e.id === 'crab' : true);
    body = list.map(e => `<div class="v6-row"><b>${e.name}</b> <small>${e.role}</small><br>${e.desc}<br><small>应对：${e.counter}</small></div>`).join('');
    if (tab === 'boss') body += `<div class="v6-row"><b>首领词条：</b>${Object.entries(V6_AFFIX_DEFS).filter(([,v])=>v.kind==='王冠').map(([k,v])=>`${k}（${v.desc}）`).join('；')}</div><div class="v6-row"><small>重力场与珠弹偏移只在巨螯护盾存在时生效；护盾消失即停场。</small></div>`;
  } else if (tab === 'card') {
    const tier = state.codexTier ?? -1;
    const cards = GUNNER_CARDS.filter(c => tier < 0 || c.tier === tier);
    body = `<div class="v6-tabs"><button data-codex-tier="-1" class="${tier<0?'on':''}">全部 85</button><button data-codex-tier="0" class="${tier===0?'on':''}">白 30</button><button data-codex-tier="1" class="${tier===1?'on':''}">蓝 30</button><button data-codex-tier="2" class="${tier===2?'on':''}">金 25</button></div>` + cards.map(c => `<div class="v6-row"><b>${c.name}</b> <small>${GUNNER_SUIT_LABEL[c.tier]} · ${c.glyph} · 层数无上限${c.dir ? ' · '+c.dir : ''}${state.codexSeen[c.id] ? ' · 已见' : ''}</small><br>${c.desc}<br><small>已持有 ${gunN(c.id)} 层${c.forms ? ' · 形态：'+c.forms.join('、') : ''}</small></div>`).join('');
  } else if (tab === 'affix') {
    body = Object.entries(V6_AFFIX_DEFS).map(([k,v]) => `<div class="v6-row"><span class="badge-dot" style="--bc:${v.color}">${v.glyph}</span><b>${k}</b> <small>${v.kind}</small><br>${v.desc}<br><small>对策：${v.counter}</small></div>`).join('');
  } else if (tab === 'weapon') {
    body = V6_WEAPON_CODEX.map(w => `<div class="v6-row"><b>${w.name}</b> <small>${w.type}</small><br>${w.desc}<br><small>${w.stats}</small><br><small>形态：${w.forms.join('、')} · ${w.note}</small></div>`).join('') + `<div class="v6-row"><b>统一伤害口径</b>：武器伤害＝当前装备武器直接伤害；弹丸/近战/重击/持续是形态标签；技能伤害＝白鲸之声等主动技能；派生伤害＝回声/溅射/星火/反击/回马珠，不再触发命中类；持续/环境不暴击、不触发命中类。</div>`;
  } else if (tab === 'race') {
    body = `<div class="v6-row"><b>小鲸灵 · 种族 ${V6_RACE.name} · 职业 ${V6_RACE.role}</b><br><b>被动 · ${V6_RACE.passive}</b>：${V6_RACE.passiveDesc}</div>` + V6_RACE.skills.map(s => `<div class="v6-row"><b>主动 · ${s.name}</b>（冷却 ${s.cd}s · 默认 ${s.defaultKey}）<br>${s.desc}</div>`).join('') + `<div class="v6-row"><b>潮汐评分/潮辉</b>：白印+6、蓝印+14、金印+35；击杀普通+1、精锐+4、巨螯+20；未出场但化解的营地波次同样计满。潮辉＝评分×[1+5%×(难度-1)]÷10×通关系数（通关1.00，未通关0.01），有小数的货币一律向上取整为整数。难度每档评分+5%，局内潮贝不受难度影响。</div>`;
  } else {
    body = `<div class="v6-row"><b>章节</b>：四章十二层——微光浅海（1–3）、沉船暗流（4–6）、热泉裂谷（7–9）、潮心王座（10–12）。第3、6、9、12层是章末/终局巨螯；每3层结束可选下一条潮路。</div><div class="v6-row"><b>潮群营地</b>：首波是预置巡游队，后续波次从2–4个可见潮穴游出。号手与暗潮旗手是独立敌怪：潮号手用金色号螺、旗手用暗蓝旗杆蓄力扇射潮音弹；主号手倒下后旗手会接过号角补位，失衡/眩晕可打断吹号。号手/潮穴在首波前有潮膜保护；首波后无论斩首、拆巢或误杀，未出场波次全额化解潮贝与评分；击破潮穴还会额外爆出整数潮贝与生命珠（精锐营地更多）。想拿「满潮击溃」徽章：清掉每波普通潮群时留下号手/副旗手一命，让号手继续吹号唤出全部波次，最后再击倒号手；奖励与误杀化解完全相同，只多这枚徽章。</div><div class="v6-row"><b>自由游群</b>：每层另有 1–2 支独立巡游群（每群 2–3 只），没有号手与潮穴；它们绕着海床巡游，不会因为擦肩而醒，声呐照到或先手命中会整群追来。击败只给正常击杀分与潮贝，不影响据点清场或满潮徽章。</div><div class="v6-row"><b>潮印与商店</b>：逐潮铳士的全部潮印层数无上限，满层后仍会出现在三选一、金印奖励与商船货单，也可继续淬炼；图鉴里的旧层数只作历史记录，不再限制叠层。每个货栈均陈列至少一枚金印（白 14 / 蓝 30 / 金 30 潮贝，受折扣影响），沉船支路另多一枚黑市寄售金印（95 潮贝，受折扣影响）。<br><b>商船与淬炼</b>：每层一艘可选商船；靠近触发圈只亮出提示，按 Enter 或点按提示主动登船，关闭后原地不会自动重开。用局内潮贝购买白蓝金潮印、刷新货单（刷新后仍至少有一枚金印）、淬炼任意已持有潮印；潮贝共鸣每持有 100 潮贝使武器伤害 +4%×层，不再限定 800 潮贝，层数也无上限。潮贝、潮辉与所有价格只保留整数，小数一律向上进位；潮贝结算清空，货单存档防重进重抽。</div><div class="v6-row"><b>操作</b>：默认 WASD 移动、鼠标瞄准/左键连射、Space 闪避、F 声呐、Q 切武器、E 白鲸之歌、R 喷潮；全部可在设置中重绑，鼠标键重绑不会误触界面；主菜单与各子面板左上角均有返回灯塔按钮。手机可拖动布局。闪避按钮/面板显示真实冷却余量。</div>`;
  }
  overlay.innerHTML = `<section class="screen reward-screen">${v6BackFab()}<div class="end-kicker">局外图鉴 · 全量开放 · 随时查阅</div><h2 class="reward-title">潮汐图鉴与攻略</h2>
    <div class="v6-tabs" style="justify-content:center">${tabs.map(([k,n]) => `<button data-codex-tab="${k}" class="${tab===k?'on':''}" type="button">${n}</button>`).join('')}</div>
    <div class="v6-panel">${body}<div class="shop-bar"><button class="btn-mini" id="v6Close" type="button">返回灯塔</button></div></div></section>`;
}
function renderHistoryPanel() {
  if (state.historyDetail) {
    const r = state.historyDetail;
    const build = (r.build||[]).map(b => `${b.name}×${b.count}`).join('、') || '未获得潮印';
    const sc = r.score || {}, bt = r.beans || {}, st = r.stats || {};
    overlay.innerHTML = `<section class="screen reward-screen">${v6BackFab()}<div class="end-kicker">潜海战绩 · 单局快照</div><h2 class="reward-title">${r.victory ? '潮心归位' : '潮声渐远'} · 第${r.depth}层</h2><div class="v6-panel"><div class="v6-row">${new Date(r.date).toLocaleString('zh-CN')} · 难度 ${r.difficulty} · 潮路 ${V5_ROUTES[r.route]?.name || r.route} · 用时 ${formatTime(r.time||0)}</div><div class="v6-row"><b>构筑</b>：${build}</div><div class="v6-row"><b>评分</b>：物品 ${sc.items||0} + 击杀 ${sc.enemies||0} + 化解 ${sc.resolved||0} = ${sc.total||0}；获得潮辉 ${ceilCurrency(r.glow)}</div><div class="v6-row"><b>潮贝</b>：收入 ${ceilCurrency(bt.earned)} / 支出 ${ceilCurrency(bt.spent)} / 剩余 ${ceilCurrency(bt.left)}</div><div class="v6-row"><b>战斗</b>：造成伤害 ${Math.round(st.damageDealt||0)} · 承受伤害 ${Math.round(st.damageTaken||0)} · 治疗 ${Math.round(st.healed||0)} · 暴击 ${st.crits||0} · 闪避 ${st.dodges||0}</div><div class="v6-row"><b>徽章</b>：号手击杀 ${st.horners||0} · 潮穴击破 ${st.dens||0} · 满潮击溃 ${st.fullClear? '✓':'—'}</div><div class="shop-bar"><button class="btn-mini" data-history-back="1" type="button">返回战绩列表</button><button class="btn-mini" id="v6Close" type="button">返回灯塔</button></div></div></section>`;
    return;
  }
  const h = state.history || [];
  const rows = h.map((r,i) => `<button class="tree-node" data-history-view="${i}" type="button"><b>第${r.depth}层 · ${r.victory ? '通关' : '未通关'}</b> · 难度${r.difficulty ?? '?'} · ${V5_ROUTES[r.route]?.name || r.route || '静潮支路'} · ${new Date(r.date).toLocaleString('zh-CN')} · 潮辉 ${ceilCurrency(r.glow)}</button>`).join('');
  overlay.innerHTML = `<section class="screen reward-screen">${v6BackFab()}<div class="end-kicker">潜海战绩 · 本地保留最近 80 局</div><h2 class="reward-title">潮汐留痕</h2><div class="v6-panel">${rows || '<div class="v6-row">还没有战绩。完成一局潜海（通关或战败）后，这里会留下快照。</div>'}<div class="shop-bar"><button class="btn-mini" id="v6Close" type="button">返回灯塔</button></div></div></section>`;
}
function renderMenu() {
  if (state.metaUI === 'skills') { renderSkillsPanel(); return; }
  if (state.metaUI === 'settings') { renderSettingsPanel(); return; }
  if (state.codexPage) { renderCodexPanel(); return; }
  if (state.historyView) { renderHistoryPanel(); return; }
  return renderMenuMain();
}
function v6ShopCardHtml(b) {
  const tierName = b.tier === 2 ? 'gold' : b.tier === 1 ? 'blue' : 'white';
  return `<div class="boon-card frame-card ${tierName}" style="background-image:url('${cardFrameUrl(b.tier)}');cursor:default">
    <div class="boon-top"><span class="boon-icon">${b.glyph}</span><span class="boon-rarity">${GUNNER_SUIT_LABEL[b.tier]}<span class="card-dir">${b.dir || '通用'}</span></span></div>
    <h3>${b.name}</h3><p class="boon-desc">${b.desc}</p><div class="boon-foot"><span>${b.tier === 2 ? '金印' : '潮印'} · 层数无上限</span></div></div>`;
}
/** 所有潮汐商船都至少陈列一枚金印；可排除已有黑市金印避免同单重复。 */
function v6ShopGoldCard(excludeIds = []) {
  const all = GUNNER_CARDS.filter(c => c.tier === 2);
  const pool = all.filter(c => !excludeIds.includes(c.id));
  const arr = pool.length ? pool : all;
  return arr[Math.floor(Math.random() * arr.length)];
}
function v6EnsureShopGold(site) {
  if (!site || !Array.isArray(site.shopStock)) return false;
  if (site.shopStock.some(it => GUNNER_BY_ID[it.id]?.tier === 2)) return false;
  const g = v6ShopGoldCard(site.shopStock.filter(it => it.black).map(it => it.id));
  site.shopStock.push({ id: g.id, sold: false, black: false });
  return true;
}
function genShopStock(site, d) {
  const base = rollBoons(3 + Math.min(2, gunN('caravan')));
  const stock = base.map(c => ({ id:c.id, sold:false, black:false }));
  const gold = v6ShopGoldCard();
  stock.push({ id: gold.id, sold:false, black:false });
  if ((d.route || state.tideRoute) === 'wreck') {
    const blackGold = v6ShopGoldCard([gold.id]);
    stock.push({ id: blackGold.id, sold:false, black:true });
  }
  site.shopStock = stock; site.shopFreeUsed = false; site.shopVisits = (site.shopVisits || 0) + 1;
  return stock;
}
function openShop(site) {
  const d = state.dive; if (!d || !site) return;
  if (!site.shopStock) genShopStock(site, d);
  else v6EnsureShopGold(site);
  state.shopSiteId = site.id; state.shop = { siteId:site.id }; state.scene = 'shop';
  input.mouseDown = false; input.keyAttack = false; input.touchAttack = false; input.keys.clear(); refreshTouchUI();
  hideDiveUi(); renderShop(); saveRunDiveFromShop();
}
function saveRunDiveFromShop() {
  if (!state.dive) return;
  const prev = state.scene; state.scene = 'dive'; saveRun('dive'); state.scene = prev;
}
function closeShop() {
  state.scene = 'dive'; state.shop = null; state.shopSiteId = null;
  hideOverlayAndResume();
}
function hideOverlayAndResume() {
  overlay.innerHTML = ''; state.divePaused = false; state.paused = false; showDiveUi(); resumeDive(); updateDiveUi(); saveRun('dive');
}
function renderShop() {
  const d = state.dive, site = d && d.sites.find(s => s.id === state.shopSiteId);
  if (!d || !site) { closeShop(); return; }
  const items = site.shopStock || [];
  const cards = items.map((it, i) => {
    const b = GUNNER_BY_ID[it.id]; if (!b) return '';
    const price = ceilCurrency((it.black ? 95 : (b.tier === 0 ? 14 : 30)) * shopPriceMod());
    return `<div class="shop-item">${v6ShopCardHtml(b)}<button class="btn-mini shop-buy" data-shop-buy="${i}" type="button" ${it.sold ? 'disabled' : ''}>${it.sold ? '已售出' : `${it.black ? '黑市寄售 · ' : ''}${price} 潮贝`}</button></div>`;
  }).join('');
  const forgeCards = Object.entries(player.upgrades).filter(([id,v]) => v > 0 && !!GUNNER_BY_ID[id]).map(([id,v]) => {
    const b = GUNNER_BY_ID[id]; if (!b) return '';
    return `<button class="btn-mini" data-shop-forge="${id}" type="button">${b.name} +1层（${forgePrice(b.tier, v)} 潮贝）</button>`;
  }).join('');
  const freeLeft = metaLevel('t_free') > 0 && !site.shopFreeUsed;
  const rp = freeLeft ? 0 : refreshPrice();
  overlay.innerHTML = `<section class="screen reward-screen shop-screen">
    <div class="end-kicker">第${CN_NUM[state.depth]}层「${depthMetaAt(state.depth).name}」· 潮汐商船</div>
    <h2 class="reward-title">浅滩货栈</h2>
    <div class="shop-wallet" role="status">◈ 当前持有潮贝 <b>${ceilCurrency(state.runBeans)}</b> 枚 <small>· 只在本局使用，结算后清空</small></div>
    <p class="reward-sub">每个货栈都陈列至少一枚金印${d.route === 'wreck' ? '，沉船支路另多一枚黑市溢价金印' : ''}。潮印层数无上限，货单随存档保存，不能刷新页面重抽。</p>
    <div class="shop-grid">${cards || '<p>潮印已被买尽。</p>'}</div>
    <div class="shop-bar"><button class="btn-mini" id="shopReroll" type="button">刷新货单 · ${rp ? rp + ' 潮贝' : '免费'}</button><button class="btn-mini" id="shopClose" type="button">离开商船 · 返回海床</button></div>
    <div class="v6-panel"><b>潮印淬炼</b> · 给已持有的潮印升一层（层数无上限），价格随品阶与已升层数上涨；每次仍计入物品评分。<div class="shop-bar" style="justify-content:flex-start">${forgeCards || '<span>还没有可淬炼的潮印。</span>'}</div></div>
  </section>`;
}

function cardFrameUrl(tier) {
  const f = window.TIDE_ART_CARD_FRAMES || {};
  return tier === 2 ? (f.gold || window.TIDE_ART_CARD_GOLD || '') : tier === 1 ? (f.blue || window.TIDE_ART_CARD_BLUE || '') : (f.white || window.TIDE_ART_CARD_WHITE || '');
}
function renderReward() {
  const meta = depthMetaAt(state.depth);
  const ctx = state.rewardContext || { type: 'battle', kind: state.battleKind };
  let kicker;
  const isRelic = ctx.type === 'relic';
  if (isRelic) kicker = `第${CN_NUM[state.depth]}层「${meta.name}」· 潮底遗珍醒来 · 大潮印现世`;
  else if (ctx.type === 'treasure') kicker = `第${CN_NUM[state.depth]}层「${meta.name}」· 沉匣轻响 · 遗珍馈赠`;
  else if (ctx.type === 'restBoon') kicker = `珊瑚泉的泉心 · 一缕暖光凝成潮印`;
  else if (ctx.type === 'start') kicker = '白鲸启程 · 局外「启程潮印」· 从三枚白印中选一枚';
  else if (ctx.kind === 'elite') kicker = `第${CN_NUM[state.depth]}层「${meta.name}」· 精锐沉影已消散 · 潮汐馈赠`;
  else kicker = `第${CN_NUM[state.depth]}层「${meta.name}」· 守卫已击退 · 潮汐馈赠`;
  const cards = state.rewardChoices.map((b, i) => {
    const owned = player.upgrades[b.id] || 0;
    if (gunnerMode) {
      const tierName = b.tier === 2 ? 'gold' : b.tier === 1 ? 'blue' : 'white';
      return `<button class="boon-card frame-card ${tierName}" data-index="${i}" type="button" style="background-image:url('${cardFrameUrl(b.tier)}')" aria-label="${b.name}：${b.desc}">
        <div class="boon-top"><span class="boon-icon">${b.glyph}</span><span class="boon-rarity">${GUNNER_SUIT_LABEL[b.tier]}<span class="card-dir">${b.dir || '通用'}</span></span></div>
        <h3>${b.name}</h3><p class="boon-desc">${b.desc}</p>
        <div class="boon-foot"><span class="boon-stack">已持有 ${owned} 层 · 无上限</span><span class="boon-key">按 ${i + 1} 选择</span></div>
      </button>`;
    }
    return `<button class="boon-card ${RARITY_CLASS[b.rarity]}" data-index="${i}" type="button" aria-label="${b.name}：${b.desc}">
      <div class="boon-top"><span class="boon-icon">${b.glyph}</span><span class="boon-rarity">${gunnerMode ? GUNNER_SUIT_LABEL[b.tier] : RARITY_LABEL[b.rarity]}</span></div>
      <h3>${b.name}</h3><p class="boon-desc">${b.desc}</p>
      <div class="boon-foot"><span class="boon-stack">已持有 ${owned} / ${b.max}</span><span class="boon-key">按 ${i + 1} 选择</span></div>
    </button>`;
  }).join('');
  overlay.innerHTML = `<section class="screen reward-screen">
    <div class="reward-kicker">${gunnerMode ? '逐潮铳士 · ' : ''}${kicker}</div>
    <h2 class="reward-title">${ctx.type === 'start' ? '启程潮印 · 白印三选一' : gunnerMode && state.dive && state.dive.sites.find(x=>x.id===ctx.diveSiteId)?.kind==='wreck' ? '撬开沉船 · 金印三选一' : isRelic ? (gunnerMode ? '拾起金印' : '拾起大潮印') : gunnerMode ? '择一潮印 · 成一条流派' : '择一潮印'}</h2>
    <p class="reward-sub">${ctx.type === 'start' ? '启程潮印免费赠予：在下一层备战前先挑一枚白印打底。' : isRelic ? '潮底遗珍把三枚金印推到你面前，只能带走其中一枚。' : gunnerMode ? '白印打底，蓝印成派，金印定轴；方向标签帮你找到同路。' : '潮光在掌心凝成三枚印记，选一枚带进更深的黑暗。'}</p>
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
  const kicker = victory ? (gunnerMode ? '潮心王座已归位 · RUN COMPLETE' : '渊底巨螯已被讨伐 · RUN COMPLETE') : '一场潜入，到此为止';
  const line = victory ? '你带回了失落的潮心。深渊不会忘记今晚的光。' : '遗迹还在呼吸。下一次，潮水会带你去更深的地方。';
  const emblem = victory ? '✦' : '❖';
  const diff = state.mode === 'dive' ? clamp(state.tideDifficulty || 1, 1, 10) : null;
  const bestRec = gunnerMode && diff ? state.tideRecords[diff] : null;
  const bestText = bestRec ? `${bestRec.victory ? '已讨伐巨螯' : `抵达第${bestRec.depth}层`} · 击败 ${bestRec.kills}` : '尚无，下一次由你写下';
  const last = gunnerMode ? (state.history || [])[0] : null;
  const glow = last ? Number(last.glow || 0) : Number(state.lastGlow || 0);
  const st = state.runStats || {};
  const buildText = Object.entries(player.upgrades).filter(([, v]) => v > 0).map(([id, v]) => `${GUNNER_BY_ID[id]?.name || id}×${v}`).join('、') || '尚未获得潮印';
  const scoreTotal = (state.scoreItems || 0) + (state.scoreEnemies || 0) + (state.scoreResolved || 0);
  const v6Summary = gunnerMode ? `
    <div class="v6-panel" style="margin-top:12px;text-align:left">
      <div class="v6-row"><b>本局构筑</b>：${buildText}</div>
      <div class="v6-row"><b>潮汐评分</b> ${scoreTotal} ＝ 物品 ${state.scoreItems || 0} ＋ 击杀 ${state.scoreEnemies || 0} ＋ 化解 ${state.scoreResolved || 0}（难度 ${diff}）</div>
      <div class="v6-row"><b>潮辉结算</b>：${ceilCurrency(glow)} ${victory ? '· 通关全额' : '· 未通关按通关的 1%'}（已存入局外）</div>
      <div class="v6-row"><b>本局潮贝</b>：收入 ${ceilCurrency(st.beansIn)} · 支出 ${ceilCurrency(st.beansOut)} · 结算留存 ${ceilCurrency(last?.beans?.left)}（余额已清空）</div>
      <div class="v6-row"><b>战斗</b>：造成 ${Math.round(st.damageDealt || 0)} · 承受 ${Math.round(st.damageTaken || 0)} · 治疗 ${Math.round(st.healed || 0)} · 暴击 ${st.crits || 0} · 闪避 ${st.dodges || 0}</div>
      <div class="v6-row"><b>徽章</b>：号手击杀 ${st.horners || 0} · 潮穴击破 ${st.dens || 0} · 满潮击溃 ${st.fullClear ? '✓' : '—'}</div>
    </div>` : '';
  overlay.innerHTML = `<section class="screen end-screen">
    <div class="end-emblem">${emblem}</div>
    <div class="end-kicker">${kicker}</div>
    <h2 class="end-title ${victory ? 'victory' : 'defeat'}">${title}</h2>
    <p class="end-line">${line}</p>
    <div class="stats-grid">
      <div class="stat-box"><span>抵达深度</span><b>${state.depth} / ${gunnerMode ? 12 : 8}</b></div>
      <div class="stat-box"><span>击败守卫</span><b>${state.kills}</b></div>
      <div class="stat-box"><span>潜行用时</span><b>${formatTime(state.runTime)}</b></div>
      <div class="stat-box"><span>潮印收集</span><b>${boonCount} 枚</b></div>
      ${gunnerMode ? `<div class="stat-box"><span>潮阶</span><b>${diff} · ${V5_DIFFICULTY[diff].name}</b></div><div class="stat-box"><span>本档最高纪录</span><b>${bestText}</b></div>` : ''}
    </div>
    ${v6Summary}
    <div class="end-actions">
      <button class="btn-primary" id="btnAgain" type="button">${victory ? '再潜一次' : '再次潜入'}</button>
      ${gunnerMode ? '<button class="btn-ghost" type="button" data-history-open="1">潜海战绩</button>' : ''}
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
  input.mouseDown = false; input.keyAttack = false; input.touchAttack = false; input.keys.clear(); refreshTouchUI();
  if (state.paused) { pauseBtn.textContent = '▶'; renderPause(); }
  else { pauseBtn.textContent = 'Ⅱ'; overlay.innerHTML = ''; state.lastTime = performance.now(); }
}

function goMenu() {
  gunnerMode = false; state.tideDifficulty = state.menuDifficulty || state.tideDifficulty || 1;
  state.scene = 'menu'; state.paused = false; state.clearing = false; state.flash = 0; state.shake = 0; state.hitStop = 0; state.confirmNew = false; state.confirmDive = false;
  state.mode = 'chart'; state.dive = null; state.divePaused = false;
  state.map = null; state.battleKind = 'battle'; state.rewardContext = null; state.sonarMode = false;
  state.rewardChoices = []; state.rng = null;
  state.depth = 1; state.seed = 20261225;
  input.keys.clear(); input.mouseDown = false; input.keyAttack = false; input.touchAttack = false; input.touchMoveX = 0; input.touchMoveY = 0;
  if (input.joyId !== null) { input.joyId = null; $('joyThumb').style.transform = 'translate(0px,0px)'; }
  hud.classList.add('hidden'); bossHud.classList.add('hidden'); hideDiveUi(); overlay.innerHTML = '';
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
function requestFreshDive() {
  if (state.confirmDive) { startDiveRun(); return; }
  if (loadDiveSave()) { state.confirmDive = true; renderMenu(); return; }
  startDiveRun();
}

function bindOverlayClicks() {
  overlay.addEventListener('click', e => {
    const target = e.target.closest('button');
    if (!target) return;
    if (target.dataset.menuUi) { state.metaUI = target.dataset.menuUi; state.codexPage = null; state.historyView = null; state.historyDetail = null; state.rebindAction = null; renderMenu(); return; }
    if (target.dataset.codexOpen !== undefined) { state.metaUI = null; state.historyView = null; state.codexPage = 'enemy'; state.codexTier = -1; renderMenu(); return; }
    if (target.dataset.historyOpen !== undefined) { state.metaUI = null; state.codexPage = null; state.historyView = 'list'; state.historyDetail = null; renderMenu(); return; }
    if (target.id === 'v6Close' || target.dataset.v6Close !== undefined) { v6ClosePanel(); return; }
    if (target.id === 'metaReset') { resetMetaTree(); return; }
    if (target.dataset.metaBuy) { if (buyMetaNode(target.dataset.metaBuy)) renderMenu(); return; }
    if (target.id === 'bindReset') { resetBindings(); return; }
    if (target.dataset.rebind) { state.rebindAction = target.dataset.rebind; target.textContent = '请按下新按键或鼠标键…'; showToast(`正在重绑「${actionName(state.rebindAction)}」 · Esc 取消`); return; }
    if (target.dataset.codexTab) { state.codexPage = target.dataset.codexTab; if (state.codexPage !== 'card') state.codexTier = -1; renderMenu(); return; }
    if (target.dataset.codexTier !== undefined) { state.codexTier = Number(target.dataset.codexTier); renderMenu(); return; }
    if (target.dataset.historyView !== undefined) { state.historyDetail = state.history[Number(target.dataset.historyView)] || null; renderMenu(); return; }
    if (target.dataset.historyBack !== undefined) { state.historyDetail = null; renderMenu(); return; }
    if (target.dataset.difficulty !== undefined) { setTideDifficulty(Number(target.dataset.difficulty)); return; }
    if (target.dataset.route !== undefined) { setTideRoute(target.dataset.route); return; }
    if (target.dataset.chapterRoute !== undefined) { chooseChapterRoute(target.dataset.chapterRoute); return; }
    if (target.id === 'shopClose') { closeShop(); return; }
    if (target.id === 'shopReroll') {
      const d = state.dive, site = d && d.sites.find(s => s.id === state.shopSiteId); if (!site) return;
      const free = metaLevel('t_free') > 0 && !site.shopFreeUsed;
      const cost = free ? 0 : refreshPrice();
      if (!free && !spendBeans(cost)) { showToast(`潮贝不足 · 刷新需要 ${cost}`); return; }
      if (free) site.shopFreeUsed = true;
      const fresh = rollBoons(3).map(c => ({ id:c.id, sold:false, black:false }));
      const black = (site.shopStock || []).filter(x => x.black);
      const gold = v6ShopGoldCard(black.map(x => x.id));
      fresh.push({ id:gold.id, sold:false, black:false });
      site.shopStock = fresh.concat(black);
      Sound.reward(); renderShop(); saveRunDiveFromShop(); return;
    }
    if (target.dataset.shopBuy !== undefined) {
      const d = state.dive, site = d && d.sites.find(s => s.id === state.shopSiteId); if (!site) return;
      const it = (site.shopStock || [])[Number(target.dataset.shopBuy)]; if (!it || it.sold) return;
      const b = GUNNER_BY_ID[it.id]; if (!b) return;
      const price = ceilCurrency((it.black ? 95 : (b.tier === 0 ? 14 : 30)) * shopPriceMod());
      if (!spendBeans(price)) { showToast(`潮贝不足 · 需要 ${price}`); return; }
      const shellsongBefore = gunN('shellsong');
      applyBoon(b.id); it.sold = true;
      // 返还是按“购买前”已持有的共鸣层数结算：买下第一张潮贝共鸣本身不返自己这一笔。
      if (shellsongBefore > 0) addBeans(price * .08 * shellsongBefore, { noBonus:true });
      Sound.pickup(); showToast(`购得潮印 · ${b.name}${it.black ? '（黑市寄售）' : ''}`); renderShop(); saveRunDiveFromShop(); return;
    }
    if (target.dataset.shopForge !== undefined) {
      const id = target.dataset.shopForge, b = GUNNER_BY_ID[id]; if (!b) return;
      const lv = gunN(id); if (lv <= 0) return;
      const price = forgePrice(b.tier, lv);
      if (!spendBeans(price)) { showToast(`潮贝不足 · 淬炼需要 ${price}`); return; }
      applyBoon(id); Sound.tone(880, .16, 'sine', .03, 200); showToast(`淬炼成功 · ${b.name} 升至 ${lv + 1} 层`); renderShop(); saveRunDiveFromShop(); return;
    }
    if (target.id === 'btnStart') { startRun(); return; }
    if (target.id === 'btnStartDive') { startDiveRun(); return; }
    if (target.id === 'btnContinueDive') { continueDive(); return; }
    if (target.id === 'btnDiveNew') { requestFreshDive(); return; }
    if (target.id === 'btnDiveResume') { closeDivePause(); return; }
    if (target.id === 'btnTouchLayout') { openTouchLayoutEditor(); return; }
    if (target.id === 'btnDiveHome') { goMenu(); return; }
    if (target.id === 'btnContinue') { continueRun(); return; }
    if (target.id === 'btnNewRun') { requestFreshRun(); return; }
    if (target.id === 'btnSonar') { toggleSonar(); return; }
    if (target.dataset.mapNode !== undefined) { handleMapNodeClick(Number(target.dataset.mapNode)); return; }
    if (target.dataset.mapChoice !== undefined) { applyMapOption(Number(target.dataset.mapChoice)); return; }
    if (target.id === 'btnMapAbandon') { goMenu(); return; }
    if (target.classList.contains('boon-card')) { chooseReward(Number(target.dataset.index)); return; }
    if (target.id === 'btnResume') { togglePause(false); return; }
    if (target.id === 'btnRestartPause') { requestFreshRun(); return; }
    if (target.id === 'btnAgain') { if (state.mode === 'dive') startDiveRun(); else requestFreshRun(); return; }
    if (target.id === 'btnMenuPause' || target.id === 'btnBack') { goMenu(); return; }
  });
}

window.addEventListener('keydown', e => {
  Sound.init();
  const code = e.code;
  if (state.rebindAction) {
    e.preventDefault();
    if (code !== 'Escape') rebindAction(state.rebindAction, code);
    else { state.rebindAction = null; renderMenu(); showToast('已取消改绑'); }
    return;
  }
  if (e.repeat) { if (actionForCode(code)) e.preventDefault(); return; }
  let act = actionForCode(code);
  // 经典潮图仍保留方向键别名；逐潮模式只认当前动作映射，重绑后旧键立即失效。
  if (state.scene === 'playing' && !act) act = ({ ArrowUp:'moveUp', ArrowDown:'moveDown', ArrowLeft:'moveLeft', ArrowRight:'moveRight' })[code] || null;
  if (state.scene === 'menu') {
    if (code === 'Enter' || code === 'Space') { e.preventDefault(); if (state.confirmDive || !loadDiveSave()) startDiveRun(); else continueDive(); }
    else if (code === 'Escape' && (state.confirmNew || state.confirmDive || state.metaUI || state.codexPage || state.historyView || state.rebindAction)) { state.confirmNew = false; state.confirmDive = false; state.metaUI = null; state.codexPage = null; state.historyView = null; state.historyDetail = null; state.rebindAction = null; renderMenu(); }
    return;
  }
  if (state.scene === 'dive') {
    if (state.divePaused) { if (code === 'Escape' || code === 'KeyP' || act === 'pause') { e.preventDefault(); closeDivePause(); } return; }
    // 商船主动登船：只有站在潮汐商船的触发圈里，Enter 才会打开货栈。
    if (code === 'Enter' || code === 'NumpadEnter') {
      const ns = diveFx.near && diveFx.near.site && diveFx.near.site.kind === 'shop' && diveFx.near.site.id === diveFx.nearShopId ? diveFx.near.site : null;
      if (ns && !ns.cleared) { e.preventDefault(); if (triggerDiveSite(ns)) return; }
    }
    if (act || ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(code)) e.preventDefault();
    if (code === 'Escape' || code === 'KeyP' || act === 'pause') { openDivePause(); return; }
    if (act === 'sonar') { useDiveSonar(); return; }
    if (act === 'dash') { tryDash(); return; }
    if (act === 'switchWeapon') { switchWeapon(); return; }
    if (act === 'song') { useWhaleSong(); return; }
    if (act === 'spout') { useWhaleSpout(); return; }
    if (act === 'attack') { input.keyAttack = true; return; }
    if (['moveUp','moveDown','moveLeft','moveRight'].includes(act)) { input.keys.add(act); return; }
    if (code === 'Digit1' || code === 'Numpad1') { switchWeapon(0); return; }
    if (code === 'Digit2' || code === 'Numpad2') { switchWeapon(1); return; }
    return;
  }
  if (state.scene === 'map') {
    const m = state.map; if (!m) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) e.preventDefault();
    if (m.pending) { if (/^(Digit|Numpad)[12]$/.test(code)) applyMapOption(Number(code.slice(-1)) - 1); return; }
    if (code === 'KeyF') { e.preventDefault(); toggleSonar(); return; }
    if (state.sonarMode) { if (code === 'Escape') { e.preventDefault(); state.sonarMode = false; renderMap(); } return; }
    const dir = { KeyW: [-1, 0], ArrowUp: [-1, 0], KeyS: [1, 0], ArrowDown: [1, 0], KeyA: [0, -1], ArrowLeft: [0, -1], KeyD: [0, 1], ArrowRight: [0, 1] }[code];
    if (!dir) return;
    const cur = m.nodes[m.current];
    const next = m.nodes.find(n => n.row === cur.row + dir[0] && n.col === cur.col + dir[1]);
    if (next && mapAdjacent(m, cur.id, next.id)) handleMapNodeClick(next.id);
    return;
  }
  if (state.scene === 'reward') {
    if (['Digit1', 'Digit2', 'Digit3', 'Numpad1', 'Numpad2', 'Numpad3'].includes(code)) { e.preventDefault(); chooseReward(Number(code.slice(-1)) - 1); }
    return;
  }
  if (state.scene === 'victory' || state.scene === 'gameover') {
    if (code === 'Enter') { e.preventDefault(); if (state.mode === 'dive') startDiveRun(); else startRun(); }
    else if (code === 'Escape') goMenu();
    return;
  }
  if (state.scene !== 'playing') return;
  if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(code)) e.preventDefault();
  if (state.paused) { if (code === 'Escape' || code === 'KeyP') { e.preventDefault(); togglePause(false); } return; }
  if (code === 'Escape' || code === 'KeyP' || act === 'pause') { e.preventDefault(); togglePause(true); return; }
  if (act === 'dash') { e.preventDefault(); if (player.weapon === 0) { tryDash(); } else { tryDash(); } return; }
  if (code === 'Space') return;
  if (act === 'sonar') { e.preventDefault(); useSonar(); return; }
  if (act === 'switchWeapon') { e.preventDefault(); switchWeapon(); return; }
  if (act === 'attack') { input.keyAttack = true; return; }
  if (['moveUp','moveDown','moveLeft','moveRight'].includes(act)) { input.keys.add(act); return; }
});
window.addEventListener('keyup', e => { const act = actionForCode(e.code); if (act) input.keys.delete(act); input.keys.delete(e.code); if (act === 'attack') input.keyAttack = false; });
window.addEventListener('blur', () => {
  input.keys.clear(); input.mouseDown = false; input.keyAttack = false; input.touchAttack = false; refreshTouchUI();
});
document.addEventListener('visibilitychange', () => {
  Sound.syncMusic(document.hidden ? 0.22 : 1.2);
  if (!document.hidden) return;
  if (state.scene === 'playing' && !state.paused) togglePause(true);
  if (state.scene === 'dive' && !state.divePaused) openDivePause();
});

canvas.addEventListener('pointermove', e => {
  if (e.pointerType === 'touch') return;
  input.mouseX = e.clientX; input.mouseY = e.clientY; input.usingTouch = false;
});
canvas.addEventListener('pointerdown', e => {
  if (e.pointerType === 'touch') return;
  if (state.rebindAction) { e.preventDefault(); rebindAction(state.rebindAction, 'Mouse' + e.button); return; }
  const act = actionForCode('Mouse' + e.button);
  input.mouseX = e.clientX; input.mouseY = e.clientY; input.usingTouch = false;
  if (act === 'attack') {
    if ((state.scene === 'playing' && !state.paused) || (state.scene === 'dive' && !state.divePaused)) input.mouseDown = true;
    Sound.init(); e.preventDefault(); return;
  }
  if (act && (state.scene === 'dive' || state.scene === 'playing')) {
    if (act === 'dash') tryDash(); else if (act === 'sonar') state.scene === 'dive' ? useDiveSonar() : useSonar(); else if (act === 'switchWeapon') switchWeapon();
    else if (act === 'song') useWhaleSong(); else if (act === 'spout') useWhaleSpout(); else if (act === 'pause') state.scene === 'dive' ? openDivePause() : togglePause(true);
    else if (['moveUp','moveDown','moveLeft','moveRight'].includes(act)) input.keys.add(act);
    Sound.init(); e.preventDefault();
  }
});
window.addEventListener('pointerup', e => { if (e.pointerType !== 'touch') input.mouseDown = false; input.keyAttack = false; });
window.addEventListener('pointercancel', e => { if (e.pointerType !== 'touch') input.mouseDown = false; input.keyAttack = false; });
canvas.addEventListener('contextmenu', e => e.preventDefault());

// 敌怪词条详情栏：桌面悬停 / 手机长按才展开，平时场上只有小徽章，不遮住战斗视野。
const v6AffixTip = document.createElement('div');
v6AffixTip.id = 'v6AffixTip';
v6AffixTip.style.cssText = 'position:fixed;right:12px;top:98px;z-index:30;max-width:270px;padding:8px 10px;border:1px solid rgba(145,224,245,.42);border-radius:9px;background:rgba(4,18,32,.84);color:#e8f8ff;font:12px/1.5 "Microsoft YaHei UI",sans-serif;pointer-events:none;display:none;white-space:normal;box-shadow:0 4px 16px rgba(0,0,0,.35)';
document.body.appendChild(v6AffixTip);
function v6EnemyAtClient(clientX, clientY) {
  if (!gunnerMode || state.scene !== 'dive' || !state.dive) return null;
  const r = canvas.getBoundingClientRect();
  const wx = cam.x + (clientX - r.left) / Math.max(1, r.width) * VW;
  const wy = cam.y + (clientY - r.top) / Math.max(1, r.height) * VH;
  return enemies.filter(e => !e.dead && e.aggro && e.spawnT <= .28 && Math.hypot(e.x - wx, e.y - wy) <= Math.max(34, e.r + 12))
    .sort((a, b) => Math.hypot(a.x - wx, a.y - wy) - Math.hypot(b.x - wx, b.y - wy))[0] || null;
}
function v6ShowAffixTip(e) {
  if (!e) { v6AffixTip.style.display = 'none'; return; }
  const lines = [`<b style="color:#ffe3aa">${e.v5Role || V5_ROLE_NAMES[e.type] || '沉影'} · ${e.affixes && e.affixes.length ? '' : '无词条'}</b>`];
  for (const a of (e.affixes || [])) {
    const m = V6_AFFIX_DEFS[a] || { glyph:'·', color:'#ffdba1', desc:'', counter:'' };
    lines.push(`<div style="margin-top:5px"><b style="color:${m.color}">${m.glyph} ${a}</b><br><span style="color:#bfe6f5">${m.desc}</span><br><span style="color:#9cceb4">应对：${m.counter}</span></div>`);
  }
  v6AffixTip.innerHTML = lines.join('');
  v6AffixTip.style.display = 'block';
}
canvas.addEventListener('pointermove', e => {
  if (e.pointerType === 'touch' || state.touchEditing) return;
  v6ShowAffixTip(v6EnemyAtClient(e.clientX, e.clientY));
});
canvas.addEventListener('pointerleave', () => { if (!('ontouchstart' in window)) v6ShowAffixTip(null); });
let v6TipPressTimer = null, v6TipPressAt = null;
canvas.addEventListener('pointerdown', e => {
  if (e.pointerType !== 'touch' || state.touchEditing) return;
  v6TipPressAt = { x:e.clientX, y:e.clientY };
  clearTimeout(v6TipPressTimer);
  v6TipPressTimer = setTimeout(() => { if (v6TipPressAt) v6ShowAffixTip(v6EnemyAtClient(v6TipPressAt.x, v6TipPressAt.y)); }, 430);
});
window.addEventListener('pointerup', e => {
  if (e.pointerType !== 'touch') return;
  clearTimeout(v6TipPressTimer); v6TipPressTimer = null; v6TipPressAt = null;
  setTimeout(() => v6ShowAffixTip(null), 1800);
});

// 首次真实触摸即启用触控界面（混合设备也能用）
window.addEventListener('pointerdown', e => {
  Sound.init();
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
bindTouchButton(btnAttack, () => { if ((state.scene === 'playing' && !state.paused) || (state.scene === 'dive' && !state.divePaused)) input.touchAttack = true; }, () => { input.touchAttack = false; });
bindTouchButton(btnDash, () => { tryDash(); }, null);
bindTouchButton(btnSwitch, () => { switchWeapon(); }, null);
bindTouchButton($('btnSong'), () => { if (!state.touchEditing) useWhaleSong(); }, null);
bindTouchButton($('btnSpout'), () => { if (!state.touchEditing) useWhaleSpout(); }, null);
for (const [id, fn] of [['raceSongBtn', useWhaleSong], ['raceSpoutBtn', useWhaleSpout]]) { const el = $(id); if (el) el.addEventListener('click', () => { Sound.init(); fn(); }); }

soundBtn.addEventListener('click', () => {
  Sound.muted = !Sound.muted; writeJSON(SAVE_SOUND_KEY, Sound.muted);
  soundBtn.classList.toggle('muted', Sound.muted); soundBtn.textContent = Sound.muted ? '×♪' : '♪';
  soundBtn.setAttribute('aria-pressed', String(!Sound.muted));
  if (!Sound.muted) { Sound.init(); Sound.pickup(); }
  Sound.syncMusic(Sound.muted ? 0.18 : 0.42);
});
pauseBtn.addEventListener('click', () => togglePause());
const diveSonarBtn = $('btnDiveSonar'), diveLeaveBtn = $('btnDiveLeave');
if (diveSonarBtn) diveSonarBtn.addEventListener('click', () => { Sound.init(); useDiveSonar(); });
if (diveLeaveBtn) diveLeaveBtn.addEventListener('click', () => { Sound.init(); openDivePause(); });
const divePromptBtn = $('divePrompt');
if (divePromptBtn) divePromptBtn.addEventListener('click', () => {
  const near = diveFx.near;
  if (state.scene !== 'dive' || state.divePaused) return;
  if (near && near.site.kind === 'shop' && near.site.id === diveFx.nearShopId) { Sound.init(); triggerDiveSite(near.site); }
});

/* ───────────────────────────── 启动与主循环 ───────────────────────────── */
bindOverlayClicks();
let lastFrame = performance.now();
function frame(now) {
  let dt = (now - lastFrame) / 1000; lastFrame = now;
  if (!Number.isFinite(dt) || dt < 0) dt = 0;
  dt = Math.min(dt, 0.033);
  const inCombat = state.scene === 'playing' && !state.paused;
  const inDive = state.scene === 'dive' && state.mode === 'dive' && (!state.divePaused || state.touchEditing);
  if (document.body.classList.contains('touch-playing') !== inCombat) document.body.classList.toggle('touch-playing', inCombat);
  if (document.body.classList.contains('touch-diving') !== inDive) document.body.classList.toggle('touch-diving', inDive);
  update(dt);
  if (inCombat) updateHud();
  render();
  requestAnimationFrame(frame);
}


/* ───────────────────────────── v6：局外技能树、输入设置、潮贝与战绩 ───────────────────────────── */
const V6_INPUT_KEY = 'tideRuins.input.v2', V6_LAYOUT_KEY = 'tideRuins.layout.v2';
const V6_ACTIONS = [
  {id:'moveUp',name:'向上移动',def:'KeyW'}, {id:'moveDown',name:'向下移动',def:'KeyS'},
  {id:'moveLeft',name:'向左移动',def:'KeyA'}, {id:'moveRight',name:'向右移动',def:'KeyD'},
  {id:'attack',name:'瞄准 / 普通攻击',def:'Mouse0'}, {id:'dash',name:'闪避',def:'Space'},
  {id:'sonar',name:'潮汐声呐',def:'KeyF'}, {id:'switchWeapon',name:'切换武器',def:'KeyQ'},
  {id:'song',name:'白鲸之歌',def:'KeyE'}, {id:'spout',name:'喷潮',def:'KeyR'},
  {id:'pause',name:'暂停',def:'Escape'},
];
const V6_DEFAULT_BINDINGS = Object.fromEntries(V6_ACTIONS.map(a=>[a.id,a.def]));
let v6Bindings = { ...V6_DEFAULT_BINDINGS };
let v6TouchLayout = {};
try { const b = readJSON(V6_INPUT_KEY, null); if (b && typeof b === 'object') for (const a of V6_ACTIONS) if (typeof b[a.id] === 'string') v6Bindings[a.id] = b[a.id]; } catch (_) {}
try { const t = readJSON(V6_LAYOUT_KEY, null); if (t && typeof t === 'object') v6TouchLayout = t; } catch (_) {}
function saveBindings() { writeJSON(V6_INPUT_KEY, v6Bindings); }
function keyDisplay(code) {
  if (!code) return '—';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Mouse')) return ['左键','中键','右键','侧键1','侧键2'][Number(code.slice(5))] || code;
  return ({ Space:'空格', Escape:'Esc', Enter:'Enter', ShiftLeft:'左Shift', ShiftRight:'右Shift', ControlLeft:'左Ctrl', ControlRight:'右Ctrl', AltLeft:'左Alt', AltRight:'右Alt', Tab:'Tab', Backspace:'退格', ArrowUp:'↑', ArrowDown:'↓', ArrowLeft:'←', ArrowRight:'→', Comma:'，', Period:'。', Slash:'/', Semicolon:'；', Quote:"'", BracketLeft:'[', BracketRight:']', Minus:'-', Equal:'=', Backquote:'`' })[code] || code.replace(/^Numpad/, '小键盘');
}
function actionName(id) { return V6_ACTIONS.find(a=>a.id===id)?.name || id; }
function actionForCode(code) { for (const a of V6_ACTIONS) if (v6Bindings[a.id] === code) return a.id; return null; }
function rebindAction(actionId, code) {
  if (!(actionId in v6Bindings) || !code) return false;
  const other = actionForCode(code);
  if (other && other !== actionId) { v6Bindings[other] = v6Bindings[actionId]; showToast(`「${actionName(other)}」改绑到 ${keyDisplay(v6Bindings[actionId])}`); }
  v6Bindings[actionId] = code; saveBindings(); state.rebindAction = null;
  renderMenu(); return true;
}
function resetBindings() { v6Bindings = { ...V6_DEFAULT_BINDINGS }; saveBindings(); state.rebindAction = null; renderMenu(); showToast('键位已恢复默认'); }
// 主动重绑：点击绑定按钮后，下一次鼠标按下（无论落在面板、按钮还是画布上）都先由捕获阶段接住。
// 这样鼠标键也能被绑定，而且不会在松手时误触发「请按新按键」按钮或其他菜单按钮。
let v6RebindSwallowClick = 0, v6RebindSwallowAux = 0, v6RebindContextUntil = 0;
window.addEventListener('pointerdown', e => {
  if (!state.rebindAction || e.pointerType === 'touch') return;
  const act = state.rebindAction, code = 'Mouse' + e.button;
  const now = performance.now();
  // 只有左键才会补发 click、中键才会补发 auxclick；右键仅抑制随后的 contextmenu。
  if (e.button === 0) v6RebindSwallowClick = now + 450;
  else if (e.button === 1) v6RebindSwallowAux = now + 450;
  else v6RebindContextUntil = now + 600;
  e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
  rebindAction(act, code);
  showToast(`「${actionName(act)}」已改绑为 ${keyDisplay(code)}`);
}, { capture: true, passive: false });
window.addEventListener('click', e => {
  if (!(v6RebindSwallowClick && performance.now() <= v6RebindSwallowClick)) return;
  v6RebindSwallowClick = 0;
  e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
}, true);
window.addEventListener('auxclick', e => {
  if (!(v6RebindSwallowAux && performance.now() <= v6RebindSwallowAux)) return;
  v6RebindSwallowAux = 0;
  e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
}, true);
window.addEventListener('contextmenu', e => {
  if ((v6RebindContextUntil && performance.now() <= v6RebindContextUntil) || state.rebindAction) { e.preventDefault(); e.stopPropagation(); }
}, true);
function saveTouchLayout() { writeJSON(V6_LAYOUT_KEY, v6TouchLayout); }
function resetTouchLayout() { v6TouchLayout = {}; saveTouchLayout(); applyTouchLayout(); if (state.metaUI) renderMenu(); showToast('触屏布局已恢复默认'); }
const V6_TOUCH_KEYS = ['joyZone','touchActions','btnAttack','btnDash','btnSwitch','btnDiveSonar','btnSong','btnSpout'];
function applyTouchLayout() {
  for (const id of V6_TOUCH_KEYS) { const el = $(id); if (!el) continue; const v = v6TouchLayout[id]; if (v && Number.isFinite(v.x) && Number.isFinite(v.y)) { el.style.position = 'fixed'; el.style.left = v.x + 'px'; el.style.top = v.y + 'px'; el.style.right = 'auto'; el.style.bottom = 'auto'; el.style.transform = 'none'; } else { el.style.position = ''; el.style.left = el.style.top = el.style.right = el.style.bottom = el.style.transform = ''; } }
}
let v6TouchEditBar = null, v6TouchBackup = null, v6TouchDrag = null;
function openTouchLayoutEditor() {
  if (state.scene !== 'dive' || state.mode !== 'dive') { showToast('布局编辑在潜游途中暂停时使用'); return; }
  v6TouchBackup = JSON.parse(JSON.stringify(v6TouchLayout));
  state.divePaused = true; state.touchEditing = true; overlay.innerHTML = '';
  document.body.classList.add('touch-device', 'touch-diving', 'touch-editing');
  showDiveUi(); applyTouchLayout();
  if (v6TouchEditBar) v6TouchEditBar.remove();
  v6TouchEditBar = document.createElement('div'); v6TouchEditBar.id = 'touchEditBar';
  v6TouchEditBar.innerHTML = '<span>拖动按钮到想要的位置</span><button type="button" data-touch-edit="done">完成</button><button type="button" data-touch-edit="reset">恢复默认</button><button type="button" data-touch-edit="cancel">取消</button>';
  document.body.appendChild(v6TouchEditBar);
  v6TouchEditBar.addEventListener('pointerdown', e => e.stopPropagation());
  v6TouchEditBar.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.touchEdit === 'reset') { v6TouchLayout = {}; saveTouchLayout(); applyTouchLayout(); return; }
    if (b.dataset.touchEdit === 'cancel') { v6TouchLayout = v6TouchBackup || {}; saveTouchLayout(); applyTouchLayout(); }
    else saveTouchLayout();
    state.touchEditing = false; document.body.classList.remove('touch-editing');
    if (v6TouchEditBar) { v6TouchEditBar.remove(); v6TouchEditBar = null; }
    state.divePaused = false; openDivePause();
  });
}
window.addEventListener('pointerdown', e => {
  if (!state.touchEditing) return;
  if (e.target.closest('#touchEditBar')) return;
  const el = e.target.closest('#joyZone,.touch-btn');
  if (!el || !el.id || !V6_TOUCH_KEYS.includes(el.id)) return;
  e.preventDefault(); e.stopPropagation();
  const r = el.getBoundingClientRect(); v6TouchDrag = { id: el.id, el, dx: e.clientX - r.left, dy: e.clientY - r.top, w: r.width, h: r.height, pointerId: e.pointerId };
  el.style.position = 'fixed'; el.style.right = 'auto'; el.style.bottom = 'auto'; el.style.transform = 'none';
  try { el.setPointerCapture(e.pointerId); } catch (_) {}
}, true);
window.addEventListener('pointermove', e => {
  if (!state.touchEditing || !v6TouchDrag || e.pointerId !== v6TouchDrag.pointerId) return;
  e.preventDefault(); e.stopPropagation();
  const d = v6TouchDrag, pad = 6;
  const x = clamp(e.clientX - d.dx, pad, Math.max(pad, innerWidth - d.w - pad));
  const y = clamp(e.clientY - d.dy, pad, Math.max(pad, innerHeight - d.h - pad));
  d.el.style.left = x + 'px'; d.el.style.top = y + 'px';
  v6TouchLayout[d.id] = { x: Math.round(x), y: Math.round(y) };
}, true);
window.addEventListener('pointerup', e => { if (state.touchEditing && v6TouchDrag && e.pointerId === v6TouchDrag.pointerId) { v6TouchDrag = null; saveTouchLayout(); } }, true);
window.addEventListener('pointercancel', e => { if (state.touchEditing && v6TouchDrag && e.pointerId === v6TouchDrag.pointerId) { v6TouchDrag = null; saveTouchLayout(); } }, true);
function metaLevel(id) {
  for (const br of Object.values(V6_TREE)) { const node = br.nodes.find(n=>n.id===id); if (node) return clamp(Number(state.metaTree?.[id]) || 0, 0, node.max); }
  return 0;
}
function metaNode(id) { for (const [branch, br] of Object.entries(V6_TREE)) { const i = br.nodes.findIndex(n=>n.id===id); if (i >= 0) return { branch, br, node:br.nodes[i], i }; } return null; }
function metaCost(id) { const m = metaNode(id); if (!m) return 0; return Math.round(m.node.cost * (1 + metaLevel(id) * .75)); }
function metaUnlocked(id) { const m = metaNode(id); if (!m) return false; return m.i === 0 || metaLevel(m.br.nodes[m.i-1].id) > 0; }
function buyMetaNode(id) {
  const m = metaNode(id); if (!m) return false;
  if (modeIsActive()) { showToast('潜入途中不能改动技能树'); return false; }
  if (!metaUnlocked(id)) { showToast('先点亮同一枝的前一个节点'); return false; }
  if (metaLevel(id) >= m.node.max) { showToast('这个节点已满级'); return false; }
  const cost = metaCost(id); if (ceilCurrency(state.metaGlow) < cost) { showToast(`潮辉不足 · 需要 ${cost}，现有 ${ceilCurrency(state.metaGlow)}`); return false; }
  state.metaGlow = Math.max(0, ceilCurrency(state.metaGlow) - cost); state.metaTree[id] = metaLevel(id) + 1;
  saveTideMeta(); recomputeGunner(); renderMenu(); return true;
}
function resetMetaTree() {
  if (modeIsActive()) return false;
  let refund = 0;
  for (const br of Object.values(V6_TREE)) for (const node of br.nodes) {
    const lv = metaLevel(node.id);
    for (let i = 0; i < lv; i++) refund += Math.round(node.cost * (1 + i * .75));
  }
  state.metaTree = {};
  state.metaGlow = ceilCurrency(state.metaGlow) + refund;
  saveTideMeta(); recomputeGunner(); renderMenu(); showToast(`技能树已免费重置，退还 ${refund} 潮辉`); return true;
}
function modeIsActive() { return ['dive','playing','reward','shop','pause','routePick'].includes(state.scene); }
function glowForRun(victory) {
  const score = (state.scoreItems || 0) + (state.scoreEnemies || 0) + (state.scoreResolved || 0);
  const diff = clamp(Math.round(state.tideDifficulty || 1), 1, 10);
  return ceilCurrency((score / 10) * (1 + .05 * (diff - 1)) * (victory ? 1 : .01));
}
function saveHistory(record) {
  if (record && record.id != null) state.history = (state.history || []).filter(x => x && x.id !== record.id);
  state.history.unshift(record); if (state.history.length > 80) state.history.length = 80;
  writeJSON(V6_HISTORY_KEY, state.history);
}
function addBeans(amount, opts = {}) {
  if (!gunnerMode || !Number.isFinite(amount) || amount <= 0) return 0;
  let value = amount;
  if (!opts.noBonus) value *= 1 + .15 * gunN('merchantmark');
  value = ceilCurrency(value);
  state.runBeans = ceilCurrency(state.runBeans) + value;
  state.runStats = state.runStats || {}; state.runStats.beansIn = ceilCurrency(state.runStats.beansIn) + value;
  return value;
}
function ceilCurrency(value) { return Math.max(0, Math.ceil((Number(value) || 0) - 1e-9)); }
function spendBeans(amount) { amount = ceilCurrency(amount); if (ceilCurrency(state.runBeans) < amount) return false; state.runBeans = ceilCurrency(state.runBeans) - amount; state.runStats = state.runStats || {}; state.runStats.beansOut = ceilCurrency(state.runStats.beansOut) + amount; return true; }
function cardTierValue(tier) { return tier === 2 ? 35 : tier === 1 ? 14 : 6; }
function grantGunnerCard(id, opts = {}) {
  const c = GUNNER_BY_ID[id]; if (!c) return false;
  const cur = gunN(id);
  player.upgrades[id] = cur + 1;
  state.scoreItems = (state.scoreItems || 0) + cardTierValue(c.tier);
  if (opts.recompute !== false) recomputeStats();
  return true;
}
function shopPriceMod() {
  const n = gunN, m = metaLevel('t_price');
  return Math.max(.35, 1 - .07 * n('merchantmark') - .03 * n('haggle') - .10 * n('caravan') - .03 * m);
}
function refreshPriceMod() { const m = metaLevel('t_refresh'); return Math.max(.3, 1 - .07 * gunN('merchantmark') - .03 * gunN('haggle') - .10 * gunN('caravan') - .10 * m); }
function forgePrice(tier, level) { return ceilCurrency((tier === 0 ? 9 : tier === 1 ? 17 : 28) * (level + 1) * shopPriceMod()); }
function refreshPrice() { return Math.max(1, ceilCurrency(4 * refreshPriceMod())); }

// 调试接口：仅用于本地自动化试玩 / 数值核对
window.__tide = {
  get state() { return state; }, get player() { return player; }, get enemies() { return enemies; }, get boss() { return boss; }, get sound() { return Sound; },
  get eBullets() { return eBullets; }, get pBullets() { return pBullets; }, get particles() { return particles; }, get pickups() { return pickups; },
  get slashes() { return slashes; },
  get input() { return input; }, get cam() { return cam; }, get bgReady() { return !!bgCanvas; },
  get artReady() { return art.ready; }, get art() { return art; }, ART_FRAME,
  get oysterArtReady() { return !!oart.ready; }, get oysterArt() { return OYSTER_ART; }, get oysterImages() { return oart; },
  oysterPoseAt, oysterPose, oysterDrive, OYSTER_LASH, ENEMY_SPECS,
  get shrimpArtReady() { return sart.ready; }, get shrimpArt() { return SHRIMP_ART; }, get shrimpImages() { return sart; }, SHRIMP_LUNGE, shrimpLungeHit,
  startRun, goMenu, startRoom, chooseReward, finishRun, tryDash, switchWeapon, doMelee, fireRanged,
  createChart, renderMap, handleMapNodeClick, applyMapOption, resumeMap, continueRun, saveRun, loadSave, clearSavedRun, requestFreshRun,
  toggleSonar, useSonar, revealNear, refreshEchoHints, rollRelics, RELIC_BOONS, ALL_BOONS, BOONS, RARITY_LABEL,
  SONAR_START, SONAR_MAX, FOG_META, ECHO_META,
  SAVE_KEY,
  MAP_EVENTS, MAP_NODE_META,
  battleHeat, encounterCount, enemyGaitLook, updateEnemies,
  makeEnemy, damageEnemy, killEnemy, applyBoon, rollBoons, openReward, togglePause, refreshTouchUI, renderMenu, renderReward,
  get anglerArtReady() { return !!aart.ready; }, get anglerArt() { return ANGLER_ART; }, get anglerImages() { return aart; }, ANGLER_KIT,
  attemptPlayerStruggle, triggerAnglerChaos, startAnglerBite, syncAnglerLamp, updatePlayerStatus,
  get jellyArtReady() { return !!jart.ready; }, get jellyArt() { return JELLY_ART; }, get jellyImages() { return jart; }, spawnEnemyBullet, jellySwimKey,
  get crabArtReady() { return !!cart.ready; }, get crabArt() { return CRAB_ART; }, get crabImages() { return cart; }, get bossFx() { return bossFx; },
  get crabLegsArtReady() { return !!clegs.ready; }, get crabLegsArt() { return CRAB_LEGS_ART; }, get crabLegImages() { return clegs; },
  get crabShieldArtReady() { return !!cshield.ready; }, get crabShieldArt() { return CRAB_SHIELD_ART; }, get crabShieldImage() { return cshield.img; },
  get crabRoarArtReady() { return !!croar.ready; }, get crabRoarArt() { return CRAB_ROAR_ART; }, get crabRoarImage() { return croar.img; },
  get crabSlamArtReady() { return !!cslam.ready; }, get crabSlamArt() { return CRAB_SLAM_ART; }, get crabSlamImage() { return cslam.img; }, get crabSlamPose() { return crabSlamProbe; },
  get crabPose() { return crabPoseProbe; }, get crabLegCount() { return crabPoseProbe ? crabPoseProbe.legs.length : 0; },
  get abyssMapArtReady() { return !!amap.ready; }, get abyssMapArt() { return ABYSS_MAP_ART; }, get abyssMapImages() { return amap; },
  get abyssDecorArtReady() { return !!adecor.ready; }, get abyssDecorArt() { return ABYSS_DECOR_ART; }, get abyssDecorImages() { return adecor; },
  abyssMapImage, decorLayer, generateDiveDecor, ensureDiveDecor,
  get abyssDecorLayers() { return adecor.layers; },
  get abyssBgmArt() { return ABYSS_BGM_ART; }, get abyssBgm() { return Sound.music; },
  DIVE_COMBAT_TUNING, diveEnemyScales, DIVE_DEPTH_PLANS, diveDepthPlan, DIVE_LAYOUT_ANCHORS, DIVE_BOSS_ANCHOR_GAP,
  CRAB_KIT, crabActive, crabFieldAt, crabStartSlam, crabSlamImpact, crabGrabPath, crabBezier, startCrabGrip, crabEndGrab, attemptCrabStruggle,
  get cameraFx() { return cameraFx; },
  startDiveRun, continueDive, saveDiveRun, loadDiveSave, createDive, useDiveSonar, triggerDiveSite, descendDive, resumeDive, requestFreshDive,
  openDivePause, closeDivePause, updateDive, renderDive, get diveFx() { return diveFx; },
  spawnDiveWave, populateDiveFoes, wakeDiveEnemy, updateDiveReinforcements, drawDiveVortexTransition,
  GUNNER_CARDS, GUNNER_BY_ID, V5_DIFFICULTY, V5_ENEMY_BASE, V5_AFFIXES, V5_ROUTES, v5Difficulty, v5Enemy, hasAffix,
  setTideDifficulty, setTideRoute, saveTideMeta, recomputeStats, gunCritChance, gunCritMultiplier, gunFireInterval, gunBaseDamage, gunDamageMul, gunDashCooldownMax,
  fireGunner, updateGunExtras, updateGunnerBullets, updatePlayer, healPlayer, hurtPlayer, openReward, collectDiveReward, createDive, descendDive,
  DIVE_KEY, DIVE_VERSION, DIVE_WORLD, DIVE_SITE_META, DIVE_SONAR_MAX, DIVE_START_SONAR, DIVE_SONAR_RADIUS, DIVE_DISCOVER, DIVE_TRIGGER,
  DIVE_WAVE_MIN, DIVE_WAVE_MAX, DIVE_BATCH_MIN, DIVE_BATCH_MAX,
  V6_CHAPTERS, V6_AFFIX_DEFS, V6_TREE, V6_ENEMY_CODEX, V6_WEAPON_CODEX, V6_RACE, V6_ACTIONS,
  get v6Hazards() { return v6Hazards; }, glowForRun, settleGunnerRun, addBeans, spendBeans, metaLevel, buyMetaNode, resetMetaTree, metaCost, metaUnlocked,
  openShop, closeShop, genShopStock, refreshPrice, forgePrice, shopPriceMod, v6SetupCamp, v6CampResolve, v6CampAfterWaveCleared, v6DenBroken,
  v6PromoteVice, useWhaleSong, useWhaleSpout, saveHistory, renderShop, renderHistoryPanel,
  rebindAction, resetBindings, actionForCode, actionName, openTouchLayoutEditor, applyTouchLayout,
  gunHitEnemy, v6ChainDamage, v6ApplyBurn, v6WarbannerBlast, updateV6Hazards, refreshDiveDashTouch,
  chooseChapterRoute, openChapterChoice, rollV5Affixes, v5AffixWeight, v5AffixCounts, metaNode, closeDivePause,
  gunN, grantGunnerCard, updateDiveUi, renderEnd, v6CampWaveCombatAlive,
};

resetPlayer();
state.depth = 1; state.seed = 20261225;
buildBackground();
refreshTouchUI();
applyTouchLayout();
renderMenu();
requestAnimationFrame(frame);

//__END__
})();

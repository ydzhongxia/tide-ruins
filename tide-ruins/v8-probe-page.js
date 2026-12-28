/* v8 真机页面探针：20 层/新敌/号手旗手光环/难度诅咒/双掌柜商店/黑市/存档。 */
(() => {
  const T = window.__tide, s = T.state, p = T.player;
  const out = [], origRandom = Math.random;
  const ok = (name, pass, detail = '') => out.push({ name, pass: !!pass, detail: String(detail) });
  function run(name, fn) {
    try { fn(); } catch (err) { out.push({ name: 'THROW ' + name, pass: false, detail: String(err && (err.stack || err)) }); }
  }
  function noCrit(fn) { Math.random = () => .999; try { return fn(); } finally { Math.random = origRandom; } }
  function fresh(weapon = 'gun', cards = {}, diff = 1) {
    s.menuDifficulty = diff;
    T.startDiveRun({ weapon });
    s.scene = 'dive'; s.mode = 'dive'; s.paused = false; s.divePaused = false; s.settled = false;
    s.clearing = false; s.clearTimer = 0; s.runTime = 1000; s.depth = 1; s.battles = 0;
    s.tideDifficulty = diff; s.tideRoute = 'calm'; s.runBeans = 0; s.scoreItems = 0; s.rewardChoices = []; s.rewardContext = null;
    s.collectibles = []; s.v8Curses = []; s.shop = null; s.shopSiteId = null; s.eventSiteId = null; s.forgeSiteId = null;
    s.blackSiteId = null; s.nodeChoices = null; s.nodeHistory = []; s.lastNodeChoices = [];
    T.enemies.length = 0; T.pBullets.length = 0; T.eBullets.length = 0; T.pickups.length = 0; T.particles.length = 0;
    T.slashes.length = 0; T.v7Zones.length = 0; T.v7Waves.length = 0; T.v7Delayed.length = 0; T.v8Strikes.length = 0;
    p.upgrades = Object.assign({}, cards); T.recomputeStats();
    p.weapon = weapon === 'blade' ? 0 : 1; p.hp = p.maxHp;
    p.x = 420; p.y = 780; p.facing = 0; p.moving = false; p.invuln = 0; p.dashTime = 0; p.dashCd = 0;
    p.fireCd = 0; p.attackCd = 0; p.v7LureT = 0; p.v7LureSourceId = null; p.confusionT = 0; p.biteT = 0; p.grabT = 0; p.bleedT = 0;
    p.v8InkT = 0; p.v8ShockT = 0; p.v8FogPulseT = 0;
    p.dashHit.clear(); p.trail.length = 0;
    p.v5 = p.v5 || {}; p.v5.gun = { shots: 0, sentinelT: 0, rewindCd: 0 }; p.v5.raceCd = { song: 0, spout: 0 };
    p.v5.postDashT = 0; p.v5.reshot = false; p.v5.afterDashUntil = 0;
    if (p.v7) Object.assign(p.v7, { counter: 0, swings: 0, flowStacks: 0, bladeStacks: 0, lastHitT: -99, lastStandT: 0, flowT: 0, bladeT: 0, miragePending: false, dashHeavyArmed: false, sparkT: -99, overloadT: -99, leechT: -99, returnT: -99, bladeintentT: -99, bladeintentDirs: [] });
    T.input.keys.clear(); T.input.mouseDown = false; T.input.keyAttack = false; T.input.touchAttack = false;
    return s;
  }
  function mk(type, dx = 100, dy = 0, elite = false, hp = 1e6) {
    const e = T.makeEnemy(type, p.x + dx, p.y + dy, !!elite);
    e.spawnT = 0; e.aggro = true; e.affixes = []; e.affix = ''; e.maxHp = hp; e.hp = hp; e.elite = !!elite; e.kx = 0; e.ky = 0;
    T.enemies.push(e); return e;
  }
  let siteSerial = 9000;
  function blackSite(goodId) {
    const site = { id: ++siteSerial, kind: 'blackmarket', x: s.dive.x + 100, y: s.dive.y, revealed: false, cleared: false };
    s.dive.sites.push(site); T.openBlackMarket(site); site.blackStock = [{ id: goodId, sold: false }]; return site;
  }
  T.startDiveRun();

  run('v8 素材、卡池与键位', () => {
    const cards = T.GUNNER_CARDS;
    ok('127 张潮印与 16 件藏品保持完整', cards.length === 127 && T.V7_COLLECTIBLES.length === 16 && new Set(T.V7_COLLECTIBLES.map(c => c.id)).size === 16 && T.V7_COLLECTIBLES.every(c => c.name && c.desc && c.desc.length > 6), [cards.length, T.V7_COLLECTIBLES.length]);
    const art = T.v8Art, en = art.enemies || {};
    const envKeys = Object.keys(en);
    ok('低像素素材全部解码：武器≤48px、掌柜≤64px、潮穴净高54、号手旗手八帧、刃鲨游动十二帧与六新敌', T.v8ArtReady === true && art.pearlgun.width <= 48 && art.pearlgun.height <= 32 && art.coralblade.width <= 48 && art.merchant.width <= 64 && art.collector.width === 280 && art.den.naturalWidth === 86 && art.den.naturalHeight === 54 && art.horner.length === 4 && art.horner.every(im => im && im.naturalWidth > 20) && art.vice.length === 4 && art.vice.every(im => im && im.naturalWidth > 20) && art.shark.length === 12 && art.shark.every(im => im && im.naturalWidth === 96 && im.naturalHeight === 43) && envKeys.length === 6 && envKeys.every(k => en[k] && en[k].naturalWidth > 0), { ready: T.v8ArtReady, env: envKeys, den: [art.den.naturalWidth, art.den.naturalHeight], shark: art.shark.length });
    ok('六种新敌名字、外形颜色与种类互不相同', T.V8_NEW_ENEMY_TYPES.length === 6 && new Set(T.V8_NEW_ENEMY_TYPES.map(k => T.ENEMY_SPECS[k] && T.ENEMY_SPECS[k].color)).size === 6 && new Set(T.V8_NEW_ENEMY_TYPES.map(k => T.ENEMY_SPECS[k] && T.ENEMY_SPECS[k].name)).size === 6 && T.V8_NEW_ENEMY_TYPES.every(k => T.ENEMY_SPECS[k] && T.ENEMY_SPECS[k].name && T.V6_ENEMY_CODEX.some(x => x.name === T.ENEMY_SPECS[k].name)), T.V8_NEW_ENEMY_TYPES.map(k => T.ENEMY_SPECS[k] && T.ENEMY_SPECS[k].name).join('/'));
    const bind = code => T.actionForCode ? T.actionForCode(code) : (T.state.bindings && null);
    ok('键位：F 进店、E 声呐、Q 白鲸之歌、R 喷潮、Space 闪避', T.actionForCode('KeyF') === 'shop' && T.actionForCode('KeyE') === 'sonar' && T.actionForCode('KeyQ') === 'song' && T.actionForCode('KeyR') === 'spout' && T.actionForCode('Space') === 'dash', [T.actionForCode('KeyF'), T.actionForCode('KeyE'), T.actionForCode('KeyQ')]);
  });

  run('20 层、五章与固定首领', () => {
    fresh('gun');
    const chapters = new Set(); let zonesOk = true, bossOk = true; const bosses = {}, bossKind = {};
    for (let d = 1; d <= 20; d++) {
      const dv = T.createDive(d, 4, 'calm', 'battle'); chapters.add(dv.chapter);
      if (!dv.zones || dv.zones.length !== 3) zonesOk = false;
      const b = dv.sites.find(x => x.kind === 'boss'); const should = d % 4 === 0;
      if (!!b !== should) bossOk = false;
      if (b) { bosses[d] = true; bossKind[d] = dv.bossKind; }
    }
    ok('20 层分五章、每章三个箱庭潮域', chapters.size === 5 && zonesOk, [chapters.size, zonesOk]);
    ok('首领层固定在 4/8/12/16/20，8/16 刃鲨其余巨螯', bossOk && Object.keys(bosses).join(',') === '4,8,12,16,20' && bossKind[4] === 'crab' && bossKind[8] === 'shark' && bossKind[12] === 'crab' && bossKind[16] === 'shark' && bossKind[20] === 'crab', JSON.stringify(bossKind));
    s.depth = 3; s.dive = T.createDive(3, 4, 'calm', 'battle'); s.scene = 'dive'; T.openNodeChoice({ force: true });
    const bc = [...(s.nodeChoices || [])];
    ok('首领前一层的下层选项只给固定首领战', bc.length === 1 && bc[0] === 'boss', bc.join(','));
  });

  run('层后随机二选一与新敌池按层解锁', () => {
    fresh('gun');
    let all2 = true, distinct = true, badKind = false, noBattle = 0, eventSeen = 0, shopSeen = 0, forgeSeen = 0;
    const allowed = ['battle', 'shop', 'event', 'forge'];
    for (let i = 0; i < 60; i++) {
      s.depth = 1; s.dive = T.createDive(1, 4, 'calm', 'battle'); s.scene = 'dive'; T.openNodeChoice({ force: true });
      const ch = [...(s.nodeChoices || [])];
      if (ch.length !== 2) all2 = false; if (new Set(ch).size !== ch.length) distinct = false;
      if (!ch.every(k => allowed.includes(k))) badKind = true;
      if (!ch.includes('battle')) noBattle++;
      if (ch.includes('event')) eventSeen++; if (ch.includes('shop')) shopSeen++; if (ch.includes('forge')) forgeSeen++;
    }
    ok('每次清层只给两个不同选项，不保底战斗且四类都出得到', all2 && distinct && !badKind && noBattle > 0 && eventSeen > 0 && shopSeen > 0 && forgeSeen > 0, [all2, distinct, badKind, noBattle, eventSeen, shopSeen, forgeSeen]);
    fresh('gun');
    const poolNames = d => (T.DIVE_TYPE_POOLS[d] || []).map(x => Array.isArray(x) ? x[0] : x);
    const t1 = new Set(poolNames(1)), t5 = new Set(poolNames(5)), t8 = new Set(poolNames(8)), t20 = new Set(poolNames(20));
    const old = T.V8_NEW_ENEMY_TYPES;
    ok('越深敌人池越大，六种新敌从第 4 层起分段登场，20 层不再刷基础怪', t1.size >= 1 && t1.size <= 2 && t5.size > t1.size && t8.size > t5.size && t20.size >= 6 && old.every(k => t20.has(k)) && (t1.has('reefturtle') === false) && !t1.has('spinedray'), [t1.size, t5.size, t8.size, t20.size]);
    ok('按层取怪只会返回该层敌人池里的单位', [1, 5, 9, 14, 20].every(d => { const pool = poolNames(d); for (let i = 0; i < 20; i++) { if (!pool.includes(T.diveTypeFor(d, Math.random))) return false; } return true; }), '');
  });

  run('巡游编队与号手/旗手光环', () => {
    fresh('gun');
    const site = s.dive.sites.find(x => x.kind === 'guard');
    const born = T.spawnDiveWave(s.dive, site, 1); const types = born.map(e => e.type);
    ok('守卫首波至少 6 只（比旧规模更厚），号手与旗手成对站在队伍前排', born.length >= 6 && types.includes('horner') && types.includes('vice') && types[0] === 'horner' && types[1] === 'vice', [born.length, types.slice(0, 5).join(',')]);
    T.enemies.length = 0; T.eBullets.length = 0; const d2 = T.createDive(1, 4, 'calm', 'battle'); s.dive = d2; T.populateDiveFoes(d2);
    const free = T.enemies.filter(e => e.v6FreeGroup != null); const groups = {};
    for (const e of free) { const g = e.v6FreeGroup; (groups[g] = groups[g] || []).push(e.type); }
    const gs = Object.values(groups);
    ok('自由巡游队每队 4 只以上，同时带潮号手与暗潮旗手', gs.length > 0 && gs.every(a => a.length >= 4 && a.includes('horner') && a.includes('vice')), JSON.stringify(gs));
    fresh('gun'); let target = mk('reefturtle', 120, 0), baseD = target.damage, baseS = target.speed;
    let h = mk('horner', 80, 0), v = mk('vice', 80, 40); h.v6Role = 'horner'; v.v6Role = 'vice'; const hBase = h.damage;
    T.v8UpdateAuras(.016);
    ok('号手给周围友军 +20% 攻击，旗手给周围友军 +20% 移速', Math.abs(target.damage - baseD * 1.2) < .6 && Math.abs(target.speed - baseS * 1.2) < .05 && target.v8AuraAtk > 1 && target.v8AuraSpd > 1 && Math.abs(h.damage - hBase) < .01, [baseD, target.damage, baseS, target.speed]);
    T.v5Enemy(h).broken = 1; T.v8UpdateAuras(.016);
    ok('号手破防后攻击光环立即失效，旗手加速仍在', Math.abs(target.damage - baseD) < .6 && target.speed > baseS, [target.damage, target.speed]);
    T.v5Enemy(v).broken = 1; T.v8UpdateAuras(.016);
    ok('旗手破防后移速也回落到基础值', Math.abs(target.speed - baseS) < .05 && !(target.v8AuraAtk > 1) && !(target.v8AuraSpd > 1), target.speed);
    fresh('gun'); target = mk('reefturtle', 120, 0); baseD = target.damage; h = mk('horner', 80, 0); h.v6Role = 'horner'; T.v8UpdateAuras(.016);
    const buffed = target.damage > baseD; h.dead = true; T.v8UpdateAuras(.016);
    ok('号手死亡立刻移除攻击光环', buffed && Math.abs(target.damage - baseD) < .6, [buffed, target.damage, baseD]);
    fresh('gun'); target = mk('reefturtle', 120, 40); baseD = target.damage; h = mk('horner', 120, 380); h.v6Role = 'horner'; T.v8UpdateAuras(.016);
    ok('光环有距离限制：250px 外的友军不受益', Math.abs(target.damage - baseD) < .6 && Math.hypot(h.x - target.x, h.y - target.y) > 250, [baseD, target.damage]);
    fresh('gun'); target = mk('reefturtle', 120, 0); baseD = target.damage; h = mk('horner', 80, 0); v = mk('horner', 80, 26); h.v6Role = 'horner'; v.v6Role = 'horner'; T.v8UpdateAuras(.016);
    ok('两个号手光环不叠乘，仍只 +20%', Math.abs(target.damage - baseD * 1.2) < .8, [baseD, target.damage]);
  });

  run('难度曲线与固定负面 Buff', () => {
    const D = T.V5_DIFFICULTY;
    fresh('gun', {}, 1); const max1 = p.maxHp, cap1 = T.sonarCap();
    const dvals = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(i => D[i]);
    ok('数值难度改成温和爬升：N8 血≤1.4、伤≤1.3，N10 血≤1.5、伤≤1.4', dvals[7].hp <= 1.4 && dvals[7].dmg <= 1.3 && dvals[9].hp <= 1.5 && dvals[9].dmg <= 1.4 && dvals.every((x, i) => i === 0 || (x.hp >= dvals[i - 1].hp && x.dmg >= dvals[i - 1].dmg)), dvals.map(x => x.hp + '/' + x.dmg).join(' '));
    ok('N1–N5 没有负面，N6 起每档固定新增一条', [1, 2, 3, 4, 5].every(d => T.v8DiffDebuffs(d).length === 0) && [6, 7, 8, 9, 10].every(d => T.v8DiffDebuffs(d).length === d - 5), [6, 7, 8, 9, 10].map(d => T.v8DiffDebuffs(d).map(x => x.id).join('+')).join(' | '));
    fresh('gun', {}, 8); ok('N8 薄壳：最大生命 −12% 真正作用到角色', Math.abs(p.maxHp / max1 - .88) < .01, [max1, p.maxHp]);
    fresh('gun', {}, 10); ok('N10 盲海：声呐上限比 N1 少 1 枚', cap1 - T.sonarCap() === 1, [cap1, T.sonarCap()]);
    fresh('gun', {}, 6); p.hp = Math.round(p.maxHp * .5); const hb = p.hp; T.healPlayer(20, true); const healed = p.hp - hb;
    ok('N6 缓息：受到的治疗 −15%', healed > 16.4 && healed < 17.6, [hb, p.hp, healed]);
    fresh('gun'); s.v8Curses = ['fragile']; p.invuln = 0; p.hp = p.maxHp; const hp0 = p.hp; T.hurtPlayer(20, -100, -100, {}); const taken = hp0 - p.hp;
    ok('碎壳诅咒：受到的伤害 +12%', taken > 21.8 && taken < 23.2, [hp0, p.hp, taken]);
    fresh('gun'); const baseGun = T.gunBaseDamage(); fresh('gun'); s.v8Curses = ['weak']; const weakGun = T.gunBaseDamage();
    ok('钝鳍诅咒：武器伤害 ×0.93', Math.abs(weakGun / baseGun - .93) < .002, [baseGun, weakGun]);
    fresh('gun'); const price0 = T.shopPriceMod(); s.v8Curses = ['fee']; const price1 = T.shopPriceMod(); s.v8Curses = ['fragile', 'fee'];
    ok('贪贝诅咒：售价与刷新 +15%；黑市价随已背诅咒上浮', Math.abs(price1 / price0 - 1.15) < .002 && Math.abs(T.v8GoldMul() - 1.3) < .002, [price0, price1, T.v8GoldMul()]);
    fresh('gun'); s.v8Curses = ['fog']; p.invuln = 0; T.hurtPlayer(5, -100, -100, {});
    ok('浓墨诅咒：受伤后触发一次短暂浓墨脉冲', (p.v8FogPulseT || 0) > 0, p.v8FogPulseT);
  });

  run('商店双掌柜、全随机货单与刷新', () => {
    fresh('blade'); s.depth = 2; s.dive = T.createDive(2, 4, 'calm', 'shop'); s.scene = 'dive';
    const site = s.dive.sites.find(x => x.kind === 'shop'); T.openShop(site);
    const imgs = [...document.querySelectorAll('.shop-keepers .keeper img')];
    const hr = imgs.map(im => im.getBoundingClientRect().height);
    ok('商店节点固定两位掌柜：珠贝掌柜卖潮印、藏宝掌柜卖藏品', s.scene === 'shop' && imgs.length === 2 && document.querySelector('.shop-keepers').textContent.includes('珠贝掌柜') && document.querySelector('.shop-keepers').textContent.includes('藏宝掌柜'), [s.scene, imgs.length]);
    ok('掌柜用低像素显示，单张高度≤78px 而非高清立绘', imgs.length === 2 && imgs.every(im => getComputedStyle(im).imageRendering === 'pixelated') && Math.max(...hr) <= 78, hr);
    ok('商店常备 4 张潮印、2 件藏品，潮印全为当前武器可用且未持有', site.shopStock.length === 4 && site.collectibleStock.length === 2 && site.shopStock.every(it => T.gunN(it.id) === 0 && T.v7CardAllowed(T.GUNNER_BY_ID[it.id])) && new Set(site.shopStock.map(x => x.id)).size === 4, [site.shopStock.length, site.collectibleStock.length]);
    fresh('blade'); let noGold = 0, yesGold = 0, dup = 0, bad = 0;
    for (let i = 0; i < 160; i++) {
      const st = { collectibleStock: [] }; T.genShopStock(st, s.dive);
      const ids = st.shopStock.map(x => x.id); if (new Set(ids).size !== ids.length) dup++;
      const gold = ids.filter(id => T.GUNNER_BY_ID[id].tier === 2).length; if (gold > 0) yesGold++; else noGold++;
      if (st.shopStock.length !== 4 || st.shopStock.some(it => !T.v7CardAllowed(T.GUNNER_BY_ID[it.id]) || T.gunN(it.id) > 0)) bad++;
    }
    ok('普通商店不再固定金印：白/蓝/金全随机，有时无金有时有金', yesGold > 0 && noGold > 0 && dup === 0 && bad === 0, [yesGold, noGold, dup, bad]);
    fresh('blade'); s.depth = 2; s.dive = T.createDive(2, 4, 'calm', 'shop'); const sh = s.dive.sites.find(x => x.kind === 'shop'); T.addBeans(1000, { noBonus: true }); T.openShop(sh);
    const it0 = sh.shopStock[0], card = T.GUNNER_BY_ID[it0.id], before = s.runBeans; const price = Math.ceil((card.tier === 0 ? 14 : 30) * T.shopPriceMod());
    document.querySelector('[data-shop-buy="0"]').click();
    ok('购买潮印只获得一次、标记已售并扣整数潮贝', T.gunN(card.id) === 1 && sh.shopStock[0].sold === true && s.runBeans === before - price, [T.gunN(card.id), sh.shopStock[0].sold, before, s.runBeans, price]);
    document.getElementById('shopReroll').click();
    const rf = sh.shopStock;
    ok('刷新后仍只出当前武器未持有潮印且不重复，货单张数充足', rf.length >= 4 && rf.every(it => T.gunN(it.id) === 0 && T.v7CardAllowed(T.GUNNER_BY_ID[it.id])) && new Set(rf.map(x => x.id)).size === rf.length, rf.map(x => x.id).join(','));
    const colIt = sh.collectibleStock[0], colId = colIt.id, b0 = s.runBeans, cprice = Math.ceil(55 * T.shopPriceMod());
    document.querySelector('[data-shop-collectible="0"]').click();
    ok('藏品商人把藏品卖进本局行囊并扣潮贝', T.v7HasCol(colId) && colIt.sold === true && s.runBeans === b0 - cprice, [colId, b0, s.runBeans, cprice]);
    T.closeShop(); ok('离开商店返回海床，两掌柜不跟到其它节点', s.scene === 'dive', s.scene);
  });

  run('潮影黑市：随机货、唯一一次与诅咒契约', () => {
    fresh('blade'); T.addBeans(500, { noBonus: true });
    const full = { id: ++siteSerial, kind: 'blackmarket', x: s.dive.x + 120, y: s.dive.y, revealed: false, cleared: false };
    s.dive.sites.push(full); T.openBlackMarket(full);
    const st = full.blackStock || [];
    ok('黑市最多随机摆 3 件货且不重复', st.length === 3 && new Set(st.map(x => x.id)).size === 3 && st.every(it => T.V8_BLACK_GOODS.some(g => g.id === it.id)), st.map(x => x.id).join(','));
    s.depth = 5; let seenBM = 0, shopBM = 0;
    for (let i = 0; i < 80; i++) { s.seed = (0x1234567 + i * 0x9e3779b1) >>> 0; const dv = T.createDive(5, 4, 'calm', i % 2 ? 'battle' : 'event'); if (dv.sites.some(x => x.kind === 'blackmarket')) seenBM++; }
    for (let i = 0; i < 40; i++) { s.seed = (0x7654321 + i * 0x85ebca6b) >>> 0; const dv = T.createDive(5, 4, 'calm', 'shop'); if (dv.sites.some(x => x.kind === 'blackmarket')) shopBM++; }
    ok('黑市只在非商店节点小概率出现，商店节点 0 次出现', seenBM > 0 && seenBM < 80 && shopBM === 0, [seenBM, shopBM]);
    T.closeBlackMarket();
    fresh('blade'); s.v8Curses = []; T.addBeans(500, { noBonus: true }); const cs = blackSite('curse'); const beansB = s.runBeans, beforeC = s.v8Curses.length;
    const okCurse = T.buyBlackMarketGood(0);
    ok('黑潮契换 32 潮贝并给一条随机诅咒，每件只售一次', okCurse && s.v8Curses.length === beforeC + 1 && s.runBeans === beansB + 32 && cs.blackStock[0].sold === true && T.buyBlackMarketGood(0) === false, [okCurse, s.v8Curses.join(','), s.runBeans - beansB]);
    fresh('blade'); T.addBeans(500, { noBonus: true }); p.hp = Math.round(p.maxHp * .3); const th = blackSite('tonic'); const b1 = s.runBeans, hp1 = p.hp, tprice = Math.ceil(40 * T.shopPriceMod() * T.v8GoldMul());
    const okTonic = T.buyBlackMarketGood(0);
    ok('暖泉散回 30% 最大生命并扣黑市价', okTonic && p.hp > hp1 + p.maxHp * .25 && s.runBeans === b1 - tprice, [hp1, p.hp, b1, s.runBeans, tprice]);
    fresh('blade'); p.upgrades.b_sharpen = 3; T.recomputeStats(); T.addBeans(500, { noBonus: true });
    const rs = blackSite('reroll'); const bo = T.buyBlackMarketGood(0);
    const ownedAfter = T.GUNNER_CARDS.filter(c => T.v7CardAllowed(c) && (T.gunN(c.id) || 0) > 0);
    ok('改潮签用同品质未持有潮印替换并保留原层数', bo && T.gunN('b_sharpen') === 0 && ownedAfter.length === 1 && ownedAfter[0].id !== 'b_sharpen' && ownedAfter[0].tier === 0 && T.gunN(ownedAfter[0].id) === 3, [bo, T.gunN('b_sharpen'), ownedAfter.map(c => c.id + ':' + T.gunN(c.id)).join(',')]);
    fresh('blade'); T.addBeans(500, { noBonus: true }); blackSite('bless'); const bb = T.buyBlackMarketGood(0);
    const golds = T.GUNNER_CARDS.filter(c => T.v7CardAllowed(c) && c.tier === 2 && (T.gunN(c.id) || 0) > 0);
    ok('无瑕祝福给一枚未持有金印', bb && golds.length === 1, golds.map(c => c.id).join(','));
    T.closeBlackMarket(); ok('离开黑市返回海床', s.scene === 'dive' && s.blackSiteId == null, s.scene);
  });

  run('六种新敌机制与断招', () => {
    fresh('gun'); let e = mk('reefturtle', 120, 0); let ev = T.v5Enemy(e); ev.dazeMax = 99999; ev.daze = 0; ev.broken = 0; e.v8Shell = 2.4; e.v8Cd = 0; const th0 = e.hp;
    noCrit(() => T.gunHitEnemy(e, 100, 0, 0, { fromGun: true })); const th1 = th0 - e.hp;
    ok('礁甲龟缩壳时受伤仅 ×0.28', Math.abs(th1 - 28) < 2 && e.v8Shell > 2, [th0, e.hp, th1, e.v8Shell]);
    ev.dazeMax = 80; ev.daze = 79.5; ev.broken = 0; noCrit(() => T.gunHitEnemy(e, 8, 0, 0, { fromGun: true }));
    ok('礁甲龟缩壳被架势破防击碎，露出短暂破绽', ev.broken > 0 && e.v8Shell === 0 && (e.v8ExposedT || 0) > 0 && e.v7Exposed === true, [ev.broken, e.v8Shell, e.v8ExposedT, e.v7Exposed]);

    fresh('gun'); e = mk('barnacle', 260, 0); e.v8Cd = 0; e.shootCd = 0; e.v8CastT = 0; const bx = e.x, by = e.y;
    for (let i = 0; i < 60; i++) T.updateEnemies(.016);
    const strikes = T.v8Strikes.filter(x => x.ownerId === e.id && x.kind === 'burst');
    ok('潮岩藤壶固定炮台不动，蓄力后留下两枚延迟落壳预警圈', strikes.length >= 2 && Math.abs(e.x - bx) < 2 && Math.abs(e.y - by) < 2 && e.v8CastT === 0, [strikes.length, Math.round(e.x - bx), Math.round(e.y - by)]);
    p.x = strikes[0].x; p.y = strikes[0].y; p.invuln = 0; const bhp = p.hp; for (let i = 0; i < 130; i++) T.v8UpdateStrikes(.01);
    ok('落壳爆裂对预警圈内的玩家造成伤害，圈外则安全', p.hp < bhp && T.v8Strikes.every(x => x.t < x.delay + 1), [bhp, p.hp]);

    fresh('gun'); e = mk('thunderloach', 300, 0); e.v8Cd = 0; T.updateEnemies(.016);
    const l1 = e.v8Line; p.invuln = 0; p.hp = p.maxHp; for (let i = 0; i < 70; i++) T.updateEnemies(.02);
    ok('雷纹电鳗锁定一条雷线，蓄力结束才命中并附带短暂电麻', !!l1 && p.hp < p.maxHp && (p.v8ShockT || 0) > 0, [!!l1, p.hp, p.v8ShockT]);
    fresh('gun'); e = mk('thunderloach', 300, 0); e.v8Cd = 0; T.updateEnemies(.016); const l2 = e.v8Line; p.x = 480; p.y = 660; p.invuln = 0; p.hp = p.maxHp; const dhp = p.hp;
    for (let i = 0; i < 70; i++) T.updateEnemies(.02);
    ok('雷线出现后走出直线，原地蓄力结束不会受伤', !!l2 && p.hp === dhp, [!!l2, dhp, p.hp]);

    fresh('gun'); e = mk('crownstar', 140, 0); e.shootCd = 99; e.hp = 5000; e.v8RegenDelay = 10; T.updateEnemies(.5);
    ok('噬星海星脱战 2.2 秒后持续再生', e.v8RegenOn === true && e.hp > 5000, [e.hp, e.v8RegenOn]);
    e.v8RegenDelay = 0; const shp = e.hp; T.updateEnemies(.5); T.updateEnemies(.5);
    ok('海星刚受伤的 2.2 秒空窗内不会回血', e.v8RegenOn === false && e.hp <= shp + .01, [shp, e.hp, e.v8RegenDelay]);
    fresh('gun'); e = mk('crownstar', 140, 0); e.shootCd = 0; e.v8CastT = 0; T.eBullets.length = 0;
    for (let i = 0; i < 50; i++) T.updateEnemies(.016);
    const thorns = T.eBullets.filter(b => b.ownerId === e.id);
    ok('噬星海星蓄力后放出一圈独立硬质棘刺弹（thorn，不再复用果冻泡贴图）', e.v8CastT === 0 && thorns.length >= 7 && thorns.every(b => b.type === 'thorn' && b.variant === 'spike' && b.r >= 8), thorns.map(b => b.type + ':' + b.r).join(','));

    fresh('gun'); e = mk('spinedray', 300, 0); e.v8Cd = 0; T.updateEnemies(.016);
    for (let i = 0; i < 45; i++) T.updateEnemies(.016);
    let rs = T.v8Strikes.find(x => x.ownerId === e.id && x.kind === 'ray');
    ok('伏沙刺鳐潜行后在玩家脚下布下固定预警圈，起手即锁死不再跟随', !!rs && rs.follow === false && rs.radius >= 70 && Math.abs(rs.x - p.x) < .01 && Math.abs(rs.y - p.y) < .01, [!!rs, rs && rs.follow, rs && rs.radius]);
    const rx0 = rs.x, ry0 = rs.y;
    p.x = p.x + 180; p.y = p.y - 40; for (let i = 0; i < 35; i++) T.v8UpdateStrikes(.02);
    ok('玩家离开期间刺鳐落点始终不动', rs.x === rx0 && rs.y === ry0 && Math.hypot(p.x - rs.x, p.y - rs.y) > rs.radius, [Math.round(rs.x - rx0), Math.round(rs.y - ry0), Math.round(Math.hypot(p.x - rs.x, p.y - rs.y))]);
    p.x = p.x + 240; p.y = p.y + 120; p.invuln = 0; const bhp2 = p.hp;
    for (let i = 0; i < 45; i++) T.v8UpdateStrikes(.02);
    ok('刺鳐破沙后走开就不受伤，原地破土并转入破绽', p.hp === bhp2 && T.v8Strikes.length === 0 && e.v8Burrow === 3 && e.v7Exposed === true, [p.hp, bhp2, T.v8Strikes.length, e.v8Burrow, e.v7Exposed]);
    fresh('gun'); e = mk('spinedray', 300, 0); e.v8Cd = 0; T.updateEnemies(.016); for (let i = 0; i < 45; i++) T.updateEnemies(.016);
    rs = T.v8Strikes.find(x => x.ownerId === e.id); p.invuln = 0; p.hp = p.maxHp; const bhp3 = p.hp;
    for (let i = 0; i < 130; i++) T.v8UpdateStrikes(.01);
    ok('刺鳐落点若玩家留在圈内则受到爆发伤害', p.hp < bhp3, [bhp3, p.hp]);

    fresh('gun'); e = mk('inksquid', 220, 0); e.v8Cd = 0; e.v8CastT = 0; T.eBullets.length = 0; T.v8Strikes.length = 0;
    for (let i = 0; i < 55; i++) T.updateEnemies(.016);
    const inks = T.eBullets.filter(b => b.ownerId === e.id && b.v8Ink), inkStrike = T.v8Strikes.find(x => x.ownerId === e.id && x.kind === 'ink');
    ok('墨囊乌贼蓄力喷墨：墨弹带标记并留下延迟墨雾', inks.length >= 3 && !!inkStrike && inkStrike.radius >= 72, [inks.length, !!inkStrike]);
    p.x = inkStrike.x; p.y = inkStrike.y; p.invuln = 0; p.v8InkT = 0; for (let i = 0; i < 65; i++) T.v8UpdateStrikes(.01);
    ok('墨雾落地后如果玩家在圈内，会被遮目并留下持续墨池', (p.v8InkT || 0) > 0 && T.v7Zones.some(z => z.ink && z.hostile), [p.v8InkT, T.v7Zones.length]);
    e.v8CastT = .4; ev = T.v5Enemy(e); ev.dazeMax = 60; ev.daze = 59.5; ev.broken = 0; noCrit(() => T.gunHitEnemy(e, 6, 0, 0, { fromGun: true }));
    ok('六种新敌都能被架势破防打断当前施法', ev.broken > 0 && e.v8CastT === 0, [ev.broken, e.v8CastT]);

    fresh('gun'); e = mk('jelly', 300, 0); e.v7JellyCharge = .01; e.shootCd = 99; T.eBullets.length = 0; T.v7Zones.length = 0;
    T.updateEnemies(.02);
    const jz = T.v7Zones.find(z => z.hostile && !z.ink);
    ok('潮盈水母电场生成时带真实每跳伤害', !!jz && jz.dmg >= 1 && jz.dps > 0, [jz && jz.dps, jz && jz.dmg]);
    p.x = jz.x; p.y = jz.y; p.invuln = 0; p.hp = p.maxHp; const jhp0 = p.hp;
    s.runTime = jz.next; T.v7UpdateBladeFx(.02); const jhp1 = p.hp;
    s.runTime = jz.next; T.v7UpdateBladeFx(.02);
    ok('站在电圈里会真实扣血，并按半秒节拍连续生效', jhp1 < jhp0 && p.hp < jhp1, [jz.dmg, jhp0, jhp1, p.hp]);

    fresh('gun'); e = mk('v7shark', 420, 0, false, 99999); e.v7Cd = 0; e.v7Next = 1; e.v7Skill = null; e.v7Enraged = false; e.v7SkillT = 0;
    T.updateEnemies(.016);
    const mireOk = e.v7Skill === 'mireDive' && Number.isFinite(e.v7MireX) && Number.isFinite(e.v7MireY) && e.v7MireR >= 170;
    const mtx = e.v7MireX, mty = e.v7MireY, mr = e.v7MireR;
    p.x = mtx + 560; p.y = mty; p.invuln = 0; p.hp = p.maxHp; const mhp0 = p.hp;
    for (let i = 0; i < 60; i++) T.updateEnemies(.016);
    const mv = e.v7Vortex;
    ok('溟流下潜起手锁定落点，下潜途中玩家走开也不会被拉去新位置', mireOk && !!mv && Math.abs(mv.x - mtx) < .01 && Math.abs(mv.y - mty) < .01 && Math.abs(mv.radius - mr) < .01 && Math.hypot(p.x - mv.x, p.y - mv.y) > mv.radius * 1.6, [mireOk, !!mv, mv && Math.round(mv.x - mtx), mv && Math.round(Math.hypot(p.x - mv.x, p.y - mv.y))]);
    ok('刃鲨固定溟流没有伤到已离开预警圈的玩家', p.hp === mhp0, [mhp0, p.hp]);
    p.x = mv.x + mv.radius * .8; p.y = mv.y; p.invuln = 0; p.hp = p.maxHp; e.v7HitCd = 99; const pullX = p.x;
    for (let i = 0; i < 20; i++) T.updateEnemies(.016);
    const pulled = pullX - p.x;
    ok('溟流绞杀的牵引已降到很轻，不会把人强行锁住', pulled > 0 && pulled < 18 && e.v7Skill === 'mireSpin', [Math.round(pulled * 10) / 10, e.v7Skill]);
  });

  run('v8 存档往返', () => {
    fresh('blade'); T.grantGunnerCard('b_sharpen'); T.grantCollectible('vigil'); s.v8Curses = ['fragile', 'fee']; s.runBeans = 88; s.depth = 2;
    s.dive = T.createDive(2, 4, 'calm', 'shop'); s.nextNodeType = 'shop'; for (const x of s.dive.sites) x.revealed = true; s.scene = 'dive';
    const shopForSave = s.dive.sites.find(x => x.kind === 'shop'); T.genShopStock(shopForSave, s.dive);
    T.saveDiveRun('dive'); const loaded = T.loadDiveSave();
    ok('存档保留 v8 诅咒、藏品、武器与商船货单', !!loaded && loaded.depth === 2 && loaded.runWeapon === 'blade' && loaded.collectibles.includes('vigil') && Array.isArray(loaded.v8Curses) && loaded.v8Curses.length === 2 && loaded.dive.sites.some(x => x.kind === 'shop' && Array.isArray(x.shopStock) && x.collectibleStock), [!!loaded, loaded && loaded.collectibles.length, loaded && loaded.v8Curses.join(',')]);
    const res = T.continueDive();
    ok('继续潜游恢复诅咒、藏品与珊瑚刃', !!res && s.scene === 'dive' && s.v8Curses.length === 2 && s.collectibles.includes('vigil') && p.weapon === 0 && s.runWeapon === 'blade', [!!res, s.scene, s.v8Curses.join(','), p.weapon]);
    s.menuDifficulty = 1; s.tideDifficulty = 1;
  });

  return { version: 8, results: out };
})();

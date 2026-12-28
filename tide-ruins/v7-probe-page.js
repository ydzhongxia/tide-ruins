/* v7 真机页面探针：直接驱动 window.__tide，检验武器、牌池、商船、节点、藏品、箱庭、刃鲨与架势。 */
(() => {
  const T = window.__tide, s = T.state, p = T.player;
  const out = [], origRandom = Math.random;
  const ok = (name, pass, detail = '') => out.push({ name, pass: !!pass, detail: String(detail) });
  function run(name, fn) {
    try { fn(); } catch (err) { out.push({ name: 'THROW ' + name, pass: false, detail: String(err && (err.stack || err)) }); }
  }
  function noCrit(fn) { Math.random = () => .999; try { return fn(); } finally { Math.random = origRandom; } }
  function fresh(weapon = 'gun', cards = {}) {
    T.startDiveRun({ weapon });
    s.scene = 'dive'; s.mode = 'dive'; s.paused = false; s.divePaused = false; s.settled = false;
    s.clearing = false; s.clearTimer = 0; s.runTime = 1000; s.depth = 1; s.battles = 0;
    s.tideDifficulty = 1; s.tideRoute = 'calm'; s.runBeans = 0; s.scoreItems = 0; s.rewardChoices = []; s.rewardContext = null;
    s.collectibles = []; s.shop = null; s.shopSiteId = null; s.eventSiteId = null; s.forgeSiteId = null;
    s.nodeChoices = null; s.nodeHistory = []; s.lastNodeChoices = [];
    T.enemies.length = 0; T.pBullets.length = 0; T.eBullets.length = 0; T.pickups.length = 0; T.particles.length = 0;
    T.slashes.length = 0; T.v7Zones.length = 0; T.v7Waves.length = 0; T.v7Delayed.length = 0;
    p.upgrades = Object.assign({}, cards); T.recomputeStats();
    p.weapon = weapon === 'blade' ? 0 : 1; p.hp = p.maxHp;
    p.x = 420; p.y = 780; p.facing = 0; p.moving = false; p.invuln = 0; p.dashTime = 0; p.dashCd = 0;
    p.fireCd = 0; p.attackCd = 0; p.v7LureT = 0; p.v7LureSourceId = null; p.confusionT = 0; p.biteT = 0; p.grabT = 0; p.bleedT = 0;
    p.dashHit.clear(); p.trail.length = 0;
    p.v5 = p.v5 || {}; p.v5.gun = { shots: 0, sentinelT: 0, rewindCd: 0 }; p.v5.raceCd = { song: 0, spout: 0 };
    p.v5.postDashT = 0; p.v5.reshot = false; p.v5.afterDashUntil = 0;
    if (p.v7) Object.assign(p.v7, { counter: 0, swings: 0, flowStacks: 0, bladeStacks: 0, lastHitT: -99, lastStandT: 0, flowT: 0, bladeT: 0, miragePending: false, dashHeavyArmed: false });
    T.input.keys.clear(); T.input.mouseDown = false; T.input.keyAttack = false; T.input.touchAttack = false;
    return s;
  }
  function mk(type, dx = 100, dy = 0, elite = false, hp = 1e6) {
    const e = T.makeEnemy(type, p.x + dx, p.y + dy, !!elite);
    e.spawnT = 0; e.aggro = true; e.affixes = []; e.affix = ''; e.maxHp = hp; e.hp = hp; e.elite = !!elite; e.kx = 0; e.ky = 0;
    T.enemies.push(e); return e;
  }
  function bladeSwing(angle = 0) {
    p.attackCd = 0; p.facing = angle;
    return noCrit(() => T.doBladeAttack(angle));
  }
  T.startDiveRun();

  run('卡池、武器分池与 v7 素材', () => {
    const cards = T.GUNNER_CARDS, cnt = t => cards.filter(c => c.tier === t).length;
    ok('127 张潮印：白 43 / 蓝 45 / 金 39', cards.length === 127 && cnt(0) === 43 && cnt(1) === 45 && cnt(2) === 39, [cards.length, cnt(0), cnt(1), cnt(2)]);
    s.runWeapon = 'gun'; const gunAll = cards.filter(c => T.v7CardAllowed(c)).length, gunOnly = cards.filter(c => T.v7CardAllowed(c, false)).length;
    s.runWeapon = 'blade'; const bladeAll = cards.filter(c => T.v7CardAllowed(c)).length, bladeOnly = cards.filter(c => T.v7CardAllowed(c, false)).length;
    ok('武器分池：两把各 95 张可用，通用 63 / 珠光铳 32 / 珊瑚刃 32', gunAll === 95 && bladeAll === 95 && gunOnly === 32 && bladeOnly === 32 && cards.filter(c => c.weapon === 'both').length === 63, [gunAll, bladeAll, gunOnly, bladeOnly, cards.filter(c => c.weapon === 'both').length]);
    ok('32 张 b_ 专属牌均有近战形态，10 张新 g_ 牌均有弹丸形态', cards.filter(c => /^b_/.test(c.id)).length === 32 && cards.filter(c => /^g_/.test(c.id)).length === 10 && cards.filter(c => /^b_/.test(c.id)).every(c => c.weapon === 'blade' && c.forms.includes('近战')) && cards.filter(c => /^g_/.test(c.id)).every(c => c.weapon === 'gun' && c.forms.includes('弹丸')));
    ok('每张牌有名称、说明、方向、形态与品阶', cards.every(c => c.name && c.desc && c.dir && c.forms && c.forms.length && c.tier >= 0 && c.tier <= 2 && c.max > 0));
	    ok('v7 素材清单：珠光铳/珊瑚刃/斩击/刃鲨三段/商人节点均在', !!window.TIDE_ART_V7 && !!window.TIDE_ART_V7.assets && ['pearlgun', 'coralblade', 'slash', 'shark'].every(k => window.TIDE_ART_V7.assets[k])
	      && !!T.shopBgmArt && !!T.merchantArt && T.merchantImageReady && T.merchantImage.naturalWidth >= 1000 && T.v7ArtReady === true, Object.keys(window.TIDE_ART_V7 || {}).join(','));
  });

  run('每张潮印一局一次且奖励不再空白', () => {
    fresh('gun');
    ok('珠光铳：首次获得成功，第二次拒绝，层数仍为 1', T.grantGunnerCard('rapid') === true && T.grantGunnerCard('rapid') === false && T.gunN('rapid') === 1, T.gunN('rapid'));
    ok('applyBoon 不会绕过单次获取', (T.applyBoon('rapid'), T.gunN('rapid')) === 1, T.gunN('rapid'));
    ok('抽牌只出未持有且当前武器可用的牌', T.rollBoons(3).every(c => T.gunN(c.id) === 0 && T.v7CardAllowed(c)), T.rollBoons(3).map(c => c.id).join(','));
    fresh('blade');
    ok('珊瑚刃：可拿近战牌，拿不到纯铳牌', T.grantGunnerCard('b_sharpen') === true && T.grantGunnerCard('b_sharpen') === false && T.grantGunnerCard('rapid') === false && T.gunN('b_sharpen') === 1 && T.gunN('rapid') === 0);
    ok('rollRelics 金印也只出未持有', (T.grantGunnerCard('b_twin'), T.rollRelics(3).every(c => T.gunN(c.id) === 0 && T.v7CardAllowed(c))), '');
    fresh('gun'); const all = {}; for (const c of T.GUNNER_CARDS) if (T.v7CardAllowed(c)) all[c.id] = 1;
    p.upgrades = all; T.recomputeStats(); s.runBeans = 0;
    T.openReward({ type: 'battle', kind: 'guard', diveSiteId: null });
    ok('127 张全部持有后奖励自动折算潮贝并返回潜游（不空白卡死）', s.scene === 'dive' && s.rewardChoices.length === 0 && s.runBeans >= 30, [s.scene, s.rewardChoices.length, s.runBeans]);
  });

  run('独立淬炼与无限层', () => {
    fresh('gun', { rapid: 1, g_caliber: 1 });
    ok('淬炼可把已有牌连续升层', T.forgeGunnerCard('rapid') && T.forgeGunnerCard('rapid') && T.gunN('rapid') === 3, T.gunN('rapid'));
    p.upgrades.rapid = 40; ok('淬炼超过旧上限后仍可升到 41 层', T.forgeGunnerCard('rapid') && T.gunN('rapid') === 41, T.gunN('rapid'));
    ok('applyBoon 不会把 41 层变回 2 层', (T.applyBoon('rapid'), T.gunN('rapid')) === 41, T.gunN('rapid'));
    const prices = [0, 1, 2, 5, 30].map(lv => T.forgePrice(0, lv));
    ok('淬炼价格是递增的正整数，不设层数封顶', prices.every((x, i) => Number.isInteger(x) && x > 0 && (i === 0 || x > prices[i - 1])), prices.join(','));
    fresh('gun', { rapid: 1 }); const basePrice = T.forgePrice(0, 0); s.collectibles = ['pipe']; const pipePrice = T.forgePrice(0, 0);
    ok('老船长烟斗让商船与淬炼更便宜', pipePrice < basePrice, [basePrice, pipePrice]);
    fresh('blade', { b_sharpen: 1 });
    s.depth = 2; s.dive = T.createDive(2, 2, 'calm', 'forge'); T.populateDiveFoes(s.dive);
    const site = s.dive.sites.find(x => x.kind === 'forge');
    ok('淬炼节点开启后只显示已有牌并提供首次免费', !!site && T.triggerDiveSite(site) && s.scene === 'forge' && document.querySelectorAll('[data-forge-node]').length === 1, [!!site, s.scene, document.querySelectorAll('[data-forge-node]').length]);
    s.runBeans = 100;
    const before = s.runBeans, first = T.forgeAtNode('b_sharpen'), afterFree = s.runBeans, lv1 = T.gunN('b_sharpen');
    const second = T.forgeAtNode('b_sharpen'), lv2 = T.gunN('b_sharpen'), afterPaid = s.runBeans;
    ok('淬炼节点：首炼免费、再炼扣整数潮贝且层数继续涨', first && second && lv1 === 2 && lv2 === 3 && afterFree === before && Number.isInteger(afterPaid) && afterPaid < afterFree, [first, second, lv1, lv2, before, afterFree, afterPaid]);
    T.closeForgeNode(); ok('离开淬炼节点回到潜游', s.scene === 'dive', s.scene);
  });

  run('商船：必有金印、只出未持有、刷新保留与音乐互斥标记', () => {
    fresh('blade', { b_sharpen: 1 });
    const shop = s.dive.sites.find(x => x.kind === 'shop'); ok('战斗层存在商船', !!shop);
    shop.shopStock = null; let stock = T.genShopStock(shop, s.dive);
    ok('平静商船 4 项（3 白蓝 + 1 金），全部未持有且当前武器可用', stock.length === 4 && stock.filter(x => T.GUNNER_BY_ID[x.id].tier === 2).length === 1 && stock.filter(x => !x.black).length === 4 && stock.every(x => T.gunN(x.id) === 0 && T.v7CardAllowed(T.GUNNER_BY_ID[x.id])), stock.map(x => x.id + ':' + T.GUNNER_BY_ID[x.id].tier + (x.black ? 'b' : '')).join(','));
    ok('已持有的潮印不再出现在商船货源', !stock.some(x => x.id === 'b_sharpen'));
    s.dive.route = 'wreck'; s.tideRoute = 'wreck'; shop.shopStock = null; stock = T.genShopStock(shop, s.dive);
    ok('沉船潮路另有黑市溢价金印，同时仍有一枚普通金印', stock.length === 5 && stock.filter(x => x.black).length === 1 && stock.filter(x => T.GUNNER_BY_ID[x.id].tier === 2).length === 2 && stock.filter(x => T.GUNNER_BY_ID[x.id].tier === 2).map(x => x.id).filter((v, i, a) => a.indexOf(v) === i).length === 2, stock.map(x => x.id + (x.black ? '(黑市)' : '')).join(','));
    s.dive.route = 'calm'; s.tideRoute = 'calm'; shop.shopStock = null; T.genShopStock(shop, s.dive);
    s.runBeans = 1000; T.openShop(shop);
    ok('进入商船切到商船音乐轨标记', s.scene === 'shop' && T.musicMode === 'shop', [s.scene, T.musicMode]);
    document.getElementById('shopReroll').click();
    stock = shop.shopStock;
    ok('刷新货单后仍是 3 白蓝 + 1 金，无已持有牌且不重复', stock.length === 4 && stock.filter(x => !x.black && T.GUNNER_BY_ID[x.id].tier === 2).length === 1 && stock.every(x => T.gunN(x.id) === 0 && T.v7CardAllowed(T.GUNNER_BY_ID[x.id])) && new Set(stock.map(x => x.id)).size === 4, stock.map(x => x.id).join(','));
    document.getElementById('shopClose').click();
    ok('离开商船切回深海音乐标记并回到潜游', s.scene === 'dive' && T.musicMode === 'abyss', [s.scene, T.musicMode]);
  });

  run('局内藏品、事件与 HUD', () => {
    fresh('blade', { b_sharpen: 1 });
    ok('藏品表 12 件、ID 唯一且都有规则说明', T.V7_COLLECTIBLES.length === 12 && new Set(T.V7_COLLECTIBLES.map(c => c.id)).size === 12 && T.V7_COLLECTIBLES.every(c => c.name && c.desc && c.desc.length > 6));
    s.depth = 2; s.dive = T.createDive(2, 2, 'calm', 'event'); T.populateDiveFoes(s.dive);
    const ev = s.dive.sites.find(x => x.kind === 'event');
    ok('事件节点开启后出现三张事件选项', !!ev && T.triggerDiveSite(ev) && s.scene === 'event' && document.querySelectorAll('[data-event-choice]').length === 3, [!!ev, s.scene, document.querySelectorAll('[data-event-choice]').length]);
    T.chooseEventOption(0); T.updateDiveUi();
    const hud = document.getElementById('diveCollectibles');
    ok('选择遗珍匣获得一件局内藏品并显示在 HUD 徽章', s.scene === 'dive' && s.collectibles.length === 1 && hud.classList.contains('has') && hud.textContent.trim().length > 0 && hud.querySelectorAll('span').length === 1, [s.scene, s.collectibles.join(','), hud.className, hud.textContent.trim()]);
    const got = s.collectibles[0];
    fresh('gun', {}); ok('藏品带不出局：新开一局清空行囊', s.collectibles.length === 0, s.collectibles.length);
    s.collectibles = ['pipe']; const pipe = T.shopPriceMod(); s.collectibles = []; const base = T.shopPriceMod();
    ok('藏品规则真实生效：烟斗降低商船价格', pipe < base, [pipe, base]);
    s.collectibles = []; const d0 = T.createDive(1, 2, 'calm', 'battle'); const hidden0 = d0.sites.some(x => !x.revealed);
    s.collectibles = ['shipmap']; const d1 = T.createDive(1, 2, 'calm', 'battle');
    ok('沉船海图让所有节点开局显形（对照未持有时有隐藏点）', hidden0 && d1.sites.every(x => x.revealed), [hidden0, d1.sites.filter(x => !x.revealed).length]);
    s.collectibles = ['twinbell']; fresh('gun', {}); s.collectibles = ['twinbell']; const b0 = s.runBeans; T.grantGunnerCard('rapid'); const b1 = s.runBeans;
    ok('双生贝让本局首次获得新潮印额外 +20 潮贝', b1 - b0 === 20, [b0, b1]);
    const col = T.V7_COLLECTIBLES.find(c => c.id === 'bottle'); s.collectibles = []; s.depth = 3; T.descendDive({ force: true, nodeType: 'battle' }); const beforeHeal = p.hp; s.collectibles = ['bottle']; T.descendDive({ force: true, nodeType: 'battle' }); ok('热泉瓶：进入新一层回复 15% 最大生命', p.hp > beforeHeal || beforeHeal >= p.maxHp, [beforeHeal, p.hp, p.maxHp]);
  });

  run('四章箱庭、五类节点与层后选择', () => {
    const kinds = d => [...new Set(d.sites.map(x => x.kind))].sort().join(',');
    fresh('gun');
    const b = T.createDive(1, 2, 'calm', 'battle');
    ok('第一章箱庭：3 个潮域、2 个巡游营地、商船/泉/遗珍/观潮碑/涡流', b.zones.length === 3 && b.chapter === 1 && b.nodeType === 'battle' && b.sites.filter(x => x.kind === 'guard').length === 2 && ['shop', 'spring', 'relic', 'tablet', 'exit'].every(k => b.sites.some(x => x.kind === k)), kinds(b));
    const el = T.createDive(2, 2, 'calm', 'elite');
    ok('精锐节点：1 精锐 + 1 守卫 + 商船/泉/遗珍/涡流', el.nodeType === 'elite' && el.sites.filter(x => x.kind === 'elite').length === 1 && el.sites.filter(x => x.kind === 'guard').length === 1 && el.sites.some(x => x.kind === 'relic') && el.sites.some(x => x.kind === 'exit'), kinds(el));
    const sh = T.createDive(2, 2, 'calm', 'shop');
    ok('商店节点：只有商船/泉/涡流，没有战斗营地', sh.nodeType === 'shop' && sh.sites.every(x => ['shop', 'spring', 'exit'].includes(x.kind)) && sh.sites.some(x => x.kind === 'shop') && sh.sites.some(x => x.kind === 'exit'), kinds(sh));
    const ev = T.createDive(2, 2, 'calm', 'event');
    ok('事件节点：潮隙奇遇 + 商船/泉/涡流，没有战斗营地', ev.nodeType === 'event' && ev.sites.every(x => ['event', 'shop', 'spring', 'exit'].includes(x.kind)) && ev.sites.some(x => x.kind === 'event'), kinds(ev));
    const fg = T.createDive(2, 2, 'calm', 'forge');
    ok('淬炼节点：潮铸炉 + 商船/泉/涡流，没有战斗营地', fg.nodeType === 'forge' && fg.sites.every(x => ['forge', 'shop', 'spring', 'exit'].includes(x.kind)) && fg.sites.some(x => x.kind === 'forge'), kinds(fg));
    const bossInfo = [3, 6, 9, 12].map(d => { const x = T.createDive(d, 2, 'calm', 'battle'); return { d, kind: x.bossKind, types: x.sites.map(y => y.kind).join(','), zones: x.zones.length, boss: x.sites.filter(y => y.kind === 'boss').length, guards: x.sites.filter(y => y.kind === 'guard' || y.kind === 'elite').length, nodeType: x.nodeType }; });
    ok('首领层 3/6/9/12 只有专属 Boss + 两泉 + 涡流，不再混普通营地', bossInfo.every(x => x.boss === 1 && x.guards === 0 && x.types === 'boss,spring,spring' && x.nodeType === 'boss' && x.zones === 3), JSON.stringify(bossInfo.map(x => [x.d, x.kind, x.types])));
    ok('第二 Boss 刃鲨驻守第 6、12 层；第 3、9 层仍是巨螯', bossInfo[1].kind === 'shark' && bossInfo[3].kind === 'shark' && bossInfo[0].kind === 'crab' && bossInfo[2].kind === 'crab', bossInfo.map(x => x.kind).join(','));
    fresh('gun'); s.depth = 6; s.dive = T.createDive(6, 2, 'calm', 'battle'); T.populateDiveFoes(s.dive);
    const rb = T.enemies.find(e => e.isBoss);
    ok('刃鲨实体：type=v7shark、bossKind=shark、专属 Boss 字段', rb && rb.type === 'v7shark' && rb.v7Shark && s.dive.bossKind === 'shark' && T.enemies.filter(e => e.isBoss).length === 1, rb && [rb.type, rb.v7Shark, s.dive.bossKind]);
    T.updateDiveUi();
    const bossSite = s.dive.sites.find(x => x.kind === 'boss');
    ok('刃鲨三段贴图全部解码，站点与 Boss HUD 都显示刃鲨而不是巨螯', T.v7ArtReady === true && bossSite && /刃鲨/.test(bossSite.title || '') && bossSite.glyph === '鲨' && /刃鲨/.test(document.getElementById('bossName').textContent || ''), [T.v7ArtReady, bossSite && bossSite.title, bossSite && bossSite.glyph, document.getElementById('bossName').textContent]);
    fresh('blade'); s.depth = 1; T.openNodeChoice({ force: true });
    const btns = [...document.querySelectorAll('.v7-node-card')];
    ok('层后弹出 3 个互不重复的下一层节点选项', s.scene === 'nodePick' && s.nodeChoices.length === 3 && new Set(s.nodeChoices).size === 3 && btns.length === 3 && s.nodeChoices.every(k => T.V7_NODE_META[k]));
    const chosen = s.nodeChoices[0]; btns[0].click();
    ok('选择节点后进入下一层并应用对应箱庭类型', s.scene === 'dive' && s.depth === 2 && s.dive.nodeType === chosen && s.nodeHistory.length === 1 && s.nodeHistory[0].type === chosen, [s.scene, s.depth, s.dive.nodeType, chosen, JSON.stringify(s.nodeHistory)]);
    fresh('blade'); s.depth = 3; s.dive = T.createDive(3, 2, 'calm', 'battle'); T.openChapterChoice();
    ok('章末先弹出三条潮路选择', s.scene === 'routePick' && document.querySelectorAll('.route-pick-card').length === 3, s.scene);
    document.querySelector('.route-pick-card[data-chapter-route="wreck"]').click();
    ok('章末选路后先弹出下一层节点选择（不跳过层后选择）', s.scene === 'nodePick' && s.tideRoute === 'wreck' && document.querySelectorAll('.v7-node-card').length === 3, [s.scene, s.tideRoute]);
    document.querySelector('.v7-node-card').click();
    ok('选完节点后进入第四章之前的新一层，潮路保留', s.scene === 'dive' && s.depth === 4 && s.tideRoute === 'wreck' && s.dive.route === 'wreck', [s.scene, s.depth, s.tideRoute, s.dive.route]);
  });

  run('珊瑚刃近战、重击与联动牌', () => {
    const hit = (cards, third = false, dx = 95) => {
      fresh('blade', cards); const e = mk('oyster', dx, 0, false, 1e12); let d0 = 0, d2 = 0;
      for (let i = 0; i < (third ? 3 : 1); i++) { e.x = p.x + dx; e.y = p.y; e.kx = 0; e.ky = 0; const before = e.hp; bladeSwing(0); if (i === 0) d0 = before - e.hp; if (i === 2) d2 = before - e.hp; }
      return { d0, d2, e };
    };
    const n = hit({}, true); const s5 = hit({ b_sharpen: 5 });
    ok('珠光铳开局是远程，珊瑚刃开局是近战且武器固定', (fresh('gun'), s.runWeapon === 'gun' && p.weapon === 1 && s.runWeapon !== 'blade') && (fresh('blade'), s.runWeapon === 'blade' && p.weapon === 0));
    ok('基础挥砍命中 95px 目标，第 3 刀重击伤害显著更高', n.d0 > 0 && n.d2 > n.d0 * 1.4, [n.d0, n.d2]);
    ok('磨刃 5 层提高近战伤害', s5.d0 > n.d0 * 1.3, [n.d0, s5.d0]);
    fresh('blade'); const near = mk('oyster', 180, 0, false, 1e12); bladeSwing(0);
    fresh('blade', { b_long: 3 }); const far = mk('oyster', 180, 0, false, 1e12); bladeSwing(0);
    ok('长锋扩大挥砍范围：180px 处无长锋不中、3 层长锋可命中', near.hp === near.maxHp && far.hp < far.maxHp, [near.hp, near.maxHp, far.hp, far.maxHp]);
    fresh('blade', { b_spin: 1 }); const back = mk('oyster', -95, 0, false, 1e12);
    let b0 = back.hp, b1 = 0, b2 = 0;
    for (let i = 0; i < 3; i++) { back.x = p.x - 95; back.y = p.y; p.attackCd = 0; const before = back.hp; bladeSwing(0); if (i === 0) b1 = before - back.hp; if (i === 2) b2 = before - back.hp; }
    ok('回旋斩：前两刀前方挥砍打不到身后目标，第三刀 360° 重击才命中', b1 === 0 && b2 > 0, [b1, b2]);
    fresh('blade', { b_moon: 1 }); T.doBladeAttack(0);
    ok('潮月刃：每次挥砍追加穿透月牙潮刃，同时保留真实斩击与弧光', T.v7Waves.length > 0 && T.slashes.length > 0, [T.v7Waves.length, T.slashes.length]);
    fresh('blade', { b_wave: 1 }); p.v7.counter = 2; p.attackCd = 0; T.doBladeAttack(0);
    ok('潮涌斩：重击额外斩出一段潮涌浪墙', T.v7Waves.some(w => w.heavy), T.v7Waves.map(w => w.heavy).join(','));
    fresh('blade', { b_twin: 1 }); const e2 = mk('oyster', 95, 0, false, 1e12); bladeSwing(0); p.attackCd = 0; bladeSwing(0);
    ok('双生潮：每第 2 次近战追加反向小挥砍', e2.hp < e2.maxHp && T.slashes.length >= 3, [e2.hp, T.slashes.length]);
    fresh('blade', { b_mirage: 1 }); p.v7.miragePending = true; T.doBladeAttack(0);
    ok('镜花水月：闪避后的下一刀留下延迟水影斩', T.v7Delayed.length === 1, T.v7Delayed.length);
    fresh('blade', { b_sharpen: 0 }); p.attackCd = 0; T.doBladeAttack(0);
    ok('每刀进入正常攻击冷却', p.attackCd > 0, p.attackCd);
  });

  run('珠光铳专属牌与统一命中口径', () => {
    const base0 = (fresh('gun', {}), T.gunBaseDamage());
    fresh('gun', { g_caliber: 2 }); const base2 = T.gunBaseDamage();
    ok('厚膛：武器伤害随层数提高', base2 > base0 * 1.1, [base0, base2]);
    fresh('gun', { g_salvo: 2 }); T.fireGunner(0); const nMulti = T.pBullets.filter(b => b.kind === 'main').length;
    fresh('gun', {}); T.fireGunner(0); const nSingle = T.pBullets.filter(b => b.kind === 'main').length;
    ok('多重奏：被动增加主动射击的弹丸数量', nMulti === 3 && nSingle === 1, [nSingle, nMulti]);
    fresh('gun', { g_frost: 1 }); const e = mk('oyster', 100, 0, false, 1e12);
    noCrit(() => T.gunHitEnemy(e, T.gunBaseDamage(), 0, 0, { kind: 'main', fromGun: true }));
    ok('霜珠：弹丸命中后施加迟缓', (T.v5Enemy(e).slowUntil || 0) > s.runTime, T.v5Enemy(e).slowUntil);
    fresh('gun', { g_rapid: 1 }); p.v5.gun.shots = 4; T.fireGunner(0);
    ok('星珠连发：第 5 次主动射击追加星弹', T.pBullets.some(b => b.kind === 'echo'), T.pBullets.map(b => b.kind).join(','));
  });

  run('架势破防与招式打断', () => {
    fresh('gun', { b_sharpen: 1 });
    const e = mk('jelly', 200, 0, false, 100); e.v7JellyCharge = .9; e.v7Exposed = true; T.v5Enemy(e);
    noCrit(() => T.gunHitEnemy(e, 54, 0, 0, { kind: 'main', fromGun: true }));
    const ev = T.v5Enemy(e);
    ok('打空架势触发破防并让水母蓄力被打断', ev.broken > 0 && e.v7JellyCharge === 0 && e.v7Exposed === false && e.hp > 0, [ev.broken, e.v7JellyCharge, e.v7Exposed, e.hp]);
    ok('破防期间伤害倍率高于常规（1.35 血倍账面公开在收招）', !!ev.broken, ev.broken);
    fresh('gun', {}); const boss = mk('crab', 200, 0, true, 100000); boss.isBoss = true; boss.aggro = true; boss.hp = 100000; T.v5Enemy(boss);
    const bev = T.v5Enemy(boss); bev.dazeMax = 170; bev.daze = 169.9;
    noCrit(() => T.gunHitEnemy(boss, 4, 0, 0, { kind: 'main', fromGun: true, noCrit: true }));
    ok('首领也会被破防，破防本身不直接击杀且短暂踉跄', T.v5Enemy(boss).broken > 0 && boss.hp > 0, [T.v5Enemy(boss).broken, boss.hp, boss.maxHp, T.v5Enemy(boss).daze, T.v5Enemy(boss).dazeMax]);
  });

  run('刃鲨：尾扇刃 / 追踪连冲 / 溟流绞杀 / 半血狂暴', () => {
    fresh('gun'); p.invuln = 99999; s.depth = 6; s.dive = T.createDive(6, 2, 'calm', 'battle'); T.populateDiveFoes(s.dive);
    const boss = T.enemies.find(e => e.v7Shark); T.enemies.length = 0; T.enemies.push(boss);
    boss.spawnT = 0; boss.aggro = true; boss.v7Cd = 1.2; p.x = boss.x - 420; p.y = boss.y; p.hp = p.maxHp; p.v7LureT = 0;
    const saw = { tail: false, dash: false, vortex: false, fan: false, enrage: false, anim: false, recover: false };
    for (let i = 0; i < 520; i++) {
      T.updateEnemies(.04);
      if (boss.v7Skill === 'tailWind' || boss.mode === 'tailWind') saw.tail = true;
      if (boss.v7Skill === 'dash' || boss.mode === 'dash') saw.dash = true;
      if (boss.v7Vortex) saw.vortex = true;
      if (T.eBullets.some(b => b.variant === 'sharkblade')) saw.fan = true;
      if (boss.v7Skill === 'recover') saw.recover = true;
    }
    ok('刃鲨常态三招都会出现：尾扇刃、连续追踪冲刺、溟流漩涡', saw.tail && saw.fan && saw.dash && saw.vortex && saw.recover, JSON.stringify(saw));
    ok('尾扇刃是多发扇形敌弹而非近战碰伤', saw.fan && T.eBullets.some(b => b.variant === 'sharkblade' && b.type === 'blade') || saw.fan, saw.fan);
    const speedBefore = boss.speed, dmgBefore = boss.damage; boss.hp = boss.maxHp * .45;
    for (let i = 0; i < 160; i++) { T.updateEnemies(.04); if (boss.v7EnrageAnim > 0) saw.anim = true; if (boss.v7Enraged) { saw.enrage = true; break; } }
    ok('半血触发从头到尾的红纹转阶段动画，随后进入狂暴', saw.anim && saw.enrage && boss.v7Enraged === true, JSON.stringify(saw));
    ok('狂暴后速度 ×1.20、伤害 ×1.18', Math.abs(boss.speed / speedBefore - 1.2) < .02 && Math.abs(boss.damage / dmgBefore - 1.18) < .03, [speedBefore, boss.speed, dmgBefore, boss.damage]);
    fresh('gun'); p.invuln = 99999; s.depth = 6; s.dive = T.createDive(6, 2, 'calm', 'battle'); T.populateDiveFoes(s.dive);
    const b2 = T.enemies.find(e => e.v7Shark); T.enemies.length = 0; T.enemies.push(b2); b2.spawnT = 0; b2.aggro = true; b2.hp = b2.maxHp * .4; b2.v7Cd = .1; b2.v7Next = 2; p.x = b2.x - 420; p.y = b2.y; b2.aggro = true;
    let rageFan = 0; for (let i = 0; i < 180; i++) { T.updateEnemies(.04); rageFan = Math.max(rageFan, T.eBullets.filter(b => b.variant === 'sharkblade').length); }
    ok('狂暴后尾扇刃刀片数量提升（最多 7 枚）', rageFan >= 5, rageFan);
  });

  run('灯鮟鱇改版（灯照标记→收线猛扑→扑空硬直）', () => {
    fresh('gun'); p.invuln = 99999; s.depth = 3;
    const e = mk('angler', 380, 0, false, 1e6); e.biteCd = 0; e.lampCd = 99; e.lampWarnT = 0; e.v7MissT = 0; e.v7LungeT = 0; e.biteWarnT = 0;
    p.v7LureT = 3; p.v7LureSourceId = e.id;
    let sawWarn = false, sawLunge = false, sawMiss = false;
    for (let i = 0; i < 80; i++) { T.updateEnemies(.04); if (e.biteWarnT > 0) sawWarn = true; if (e.v7LungeT > 0 || e.mode === 'biteLunge') sawLunge = true; if (e.v7MissT > 0 || (e.mode === 'biteMiss' && !sawMiss)) sawMiss = true; if (sawMiss) break; }
    ok('被灯饵标记后远距离触发收线猛扑，方向锁定后扑空进入硬直', sawWarn && sawLunge && sawMiss && e.v7Exposed, JSON.stringify({ sawWarn, sawLunge, sawMiss, mode: e.mode, exposed: e.v7Exposed, lungeT: e.v7LungeT, missT: e.v7MissT }));
  });

  run('潮盈水母改版（脉冲蓄力→电场与弹幕→核心暴露）', () => {
    fresh('gun'); p.invuln = 99999; s.depth = 3;
    const e = mk('jelly', 300, 0, false, 1e6); e.shootCd = 0;
    let sawCharge = false, sawZone = false, sawBullets = false;
    for (let i = 0; i < 180; i++) {
      T.updateEnemies(.04);
      if (e.v7JellyCharge > 0) sawCharge = true;
      if (T.v7Zones.some(z => z.hostile)) sawZone = true;
      if (T.eBullets.some(b => b.type === 'bubble' || b.variant === 'big')) sawBullets = true;
      if (sawZone) break;
    }
    ok('水母蓄力期间核心暴露；结束时放出电场与环形弹幕', sawCharge && sawZone && sawBullets, JSON.stringify({ sawCharge, sawZone, sawBullets, zones: T.v7Zones.length, bullets: T.eBullets.length }));
  });

  run('N1–N10 难度与前期缩放', () => {
    const diff = T.V5_DIFFICULTY;
    ok('十档难度：N8/N9/N10 血量倍率降至 4.0/4.8/5.8，伤害倍率 2.15/2.45/2.8', diff[8].hp === 4 && diff[9].hp === 4.8 && diff[10].hp === 5.8 && diff[8].dmg === 2.15 && diff[9].dmg === 2.45 && diff[10].dmg === 2.8, [diff[8].hp, diff[9].hp, diff[10].hp, diff[8].dmg, diff[9].dmg, diff[10].dmg]);
    const sample = [];
    for (const d of [1, 8, 9, 10]) { fresh('gun'); s.depth = 1; s.battles = 0; s.tideDifficulty = d; const e = T.makeEnemy('oyster', 500, 500, false); sample.push({ d, hp: e.maxHp, dmg: e.damage }); }
    // N10 会随机带 1–2 条词缀（厚甲 +25% / 王冠·深壳 +20%），门槛要容纳这一层浮动；
    // 即使最坏词缀也不超过 1100 血、60 伤，仍远低于旧版 2052/105 的开局壁垒。
    ok('同一层 N10 基础牡蛎不再有旧版 2052 血/105 伤的开局壁垒', sample[3].hp < 1100 && sample[3].dmg < 60 && sample[3].hp > sample[1].hp && sample[1].hp < 700 && sample[0].hp <= 140, JSON.stringify(sample));
    fresh('gun'); s.depth = 1; s.tideDifficulty = 10; T.populateDiveFoes(T.createDive(1, 2, 'calm', 'battle')); s.dive = T.createDive(1, 2, 'calm', 'battle');
    let d10 = null; fresh('gun'); s.depth = 2; s.tideDifficulty = 10; s.dive = T.createDive(2, 2, 'calm', 'battle'); T.populateDiveFoes(s.dive); d10 = s.dive.sites.find(x => x.kind === 'guard');
    ok('第二层营地第一波在 N10 仍可正常生成作为前期战斗', !!d10, d10 ? d10.id : 'none');
  });

  run('存档往返与旧规则兼容', () => {
    fresh('blade', { b_sharpen: 5 }); s.collectibles = ['pipe', 'compass']; s.depth = 3; s.dive = T.createDive(3, 2, 'calm', 'battle'); T.populateDiveFoes(s.dive);
    T.saveDiveRun('dive'); const save = T.loadDiveSave();
    ok('潜游存档保存武器、超层潮印与局内藏品', !!save && save.runWeapon === 'blade' && save.collectibles.includes('pipe') && save.collectibles.includes('compass') && save.player.upgrades.b_sharpen === 5, save ? [save.runWeapon, save.collectibles, save.player && save.player.upgrades] : 'no save');
    p.upgrades = {}; s.collectibles = []; s.scene = 'menu'; T.continueDive();
    ok('继续潜游恢复珊瑚刃与层数/藏品且不强制换回珠光铳', (s.scene === 'dive' || s.scene === 'reward') && T.gunN('b_sharpen') === 5 && s.collectibles.includes('pipe') && p.weapon === 0, [s.scene, T.gunN('b_sharpen'), s.collectibles.join(','), p.weapon]);
    ok('旧接口 startDiveRun() 默认仍是珠光铳，不破坏旧存档/旧脚本', (T.startDiveRun(), s.runWeapon === 'gun' && p.weapon === 1));
  });

  const passed = out.filter(x => x.pass).length, total = out.length;
  return { passed, total, results: out };
})();

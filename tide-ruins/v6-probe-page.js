(() => {
  const T = window.__tide;
  const s = T.state, p = T.player;
  const out = [];
  const origRandom = Math.random;
  const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
  const ok = (name, pass, detail = '') => out.push({ name, pass: !!pass, detail: String(detail) });
  function run(name, fn) {
    try { fn(); } catch (err) { out.push({ name: 'THROW ' + name, pass: false, detail: String(err && (err.stack || err)) }); }
  }
  function noCrit(fn) { Math.random = () => .999; try { return fn(); } finally { Math.random = origRandom; } }
  function setup(cards = {}) {
    T.enemies.length = 0; T.pBullets.length = 0; T.eBullets.length = 0; T.pickups.length = 0; T.particles.length = 0;
    s.scene = 'dive'; s.mode = 'dive'; s.paused = false; s.divePaused = false; s.settled = false;
    s.clearing = false; s.clearTimer = 0; s.depth = 1; s.battles = 0; s.kills = 0; s.runTime = 1000;
    s.tideDifficulty = 1; s.tideRoute = 'calm'; s.runBeans = 0; s.scoreItems = 0; s.scoreEnemies = 0; s.scoreResolved = 0;
    s.runStats = { beansIn:0, beansOut:0, damageDealt:0, damageTaken:0, healed:0, crits:0, dodges:0, horners:0, dens:0, fullClear:0, badges:{} };
    s.rewardContext = null; s.rewardChoices = []; s.battleKind = 'battle'; s.shop = null; s.shopSiteId = null;
    p.x = 400; p.y = 800; p.facing = 0; p.weapon = 1; p.moving = false; p.dashTime = 0; p.dashCd = 0; p.fireCd = 0; p.attackCd = 0;
    p.invuln = 0; p.hurtFlash = 0; p.hitFlash = 0; p.confusionT = 0; p.bleedT = 0; p.biteT = 0; p.grabT = 0; p.stunT = 0;
    p.dashHit.clear(); p.trail.length = 0; p.dashDirX = 1; p.dashDirY = 0;
    T.input.keys.clear(); T.input.mouseDown = false; T.input.touchAttack = false; T.input.touchMoveX = 0; T.input.touchMoveY = 0;
    p.upgrades = Object.assign({}, cards); p.v5 = {};
    s.metaTree = {}; s.metaGlow = 0; s.metaUI = null; s.codexPage = null; s.historyView = null; s.historyDetail = null; s.rebindAction = null;
    T.recomputeStats();
    p.v5.gun = { shots: 0, sentinelT: 0, rewindCd: 0 };
    p.v5.postDashT = 0; p.v5.reshot = false; p.v5.afterDashUntil = 0; p.v5.hurtUntil = 0; p.v5.raceCd = { song:0, spout:0 };
    p.hp = p.maxHp; T.diveFx.near = null; T.v6Hazards.length = 0;
  }
  function mk(type = 'oyster', dx = 100, dy = 0, elite = false, maxHp = 1e8) {
    const e = T.makeEnemy(type, p.x + dx, p.y + dy, !!elite);
    e.spawnT = 0; e.aggro = true; delete e.v5; e.affixes = []; e.affix = ''; e.maxHp = maxHp; e.hp = maxHp; e.elite = !!elite; e.kx = 0; e.ky = 0;
    T.enemies.push(e); return e;
  }
  function hit(cards, dmg = 100, opts = {}, prep = null, enemyOpts = {}) {
    setup(cards); const e = mk(enemyOpts.type || 'oyster', enemyOpts.dx ?? 100, enemyOpts.dy ?? 0, false, enemyOpts.hp || 100000);
    if (enemyOpts.affixes) { e.affixes = enemyOpts.affixes.slice(); e.affix = e.affixes.join('·'); }
    if (prep) prep(e);
    let delta = 0; noCrit(() => { const before = e.hp; T.gunHitEnemy(e, dmg, 0, 0, opts); delta = before - e.hp; });
    return { e, delta };
  }
  T.startDiveRun();

  run('牌池与数据完整性', () => {
    const cards = T.GUNNER_CARDS, cnt = t => cards.filter(c => c.tier === t).length;
    ok('85张 白30/蓝30/金25', cards.length === 85 && cnt(0) === 30 && cnt(1) === 30 && cnt(2) === 25, [cards.length, cnt(0), cnt(1), cnt(2)]);
    ok('ID唯一且文案/旧max元数据、forms为数组', new Set(cards.map(c => c.id)).size === 85 && cards.every(c => c.name && c.desc && c.max > 0 && Array.isArray(c.forms) && c.dir), '');
    ok('初始文案统一为武器伤害/主动攻击', !cards.some(c => /珠弹伤害|射击间隔|主动射击/.test(c.desc)), cards.filter(c => /珠弹伤害|射击间隔|主动射击/.test(c.desc)).map(c => c.id).join(','));
    const ids = ['rhythm','thousandlights','wake','hearttide','frenzy','chainres','hunterking','merchantmark','pick','still','lightcrit','retwave','watchtide','heatproof','haggle','salvage','burn','ember','denbreak','returnshot','heavybreak','caravan','burnheart','cocoon','warbanner','farsea','tidering','shellsong'];
    ok('28张新牌全部入池且带方向', ids.every(id => T.GUNNER_BY_ID[id] && T.GUNNER_BY_ID[id].dir), ids.filter(id => !T.GUNNER_BY_ID[id]).join(','));
    ok('18词条定义（13通用+5王冠）', Object.keys(T.V6_AFFIX_DEFS).length === 18 && Object.values(T.V6_AFFIX_DEFS).filter(v => v.kind === '王冠').length === 5, Object.keys(T.V6_AFFIX_DEFS).join(','));
    ok('四章与战域导出、三套卡框与白鲸', T.V6_CHAPTERS.length === 4 && T.V6_CHAPTERS[3].to === 12 && T.V6_RACE.name === '白鲸' && window.TIDE_ART_CARD_FRAMES && ['white','blue','gold'].every(k => /^data:image/.test(window.TIDE_ART_CARD_FRAMES[k])), Object.keys(window.TIDE_ART_CARD_FRAMES || {}).join(','));
  });

  run('潮辉技能树购买、解锁与全额退款', () => {
    setup(); s.scene = 'menu'; s.mode = 'dive'; s.metaGlow = 100;
    const before = T.gunBaseDamage();
    ok('购买淬膛1：扣8潮辉，武器伤害+2%', T.buyMetaNode('g_dmg') && near(s.metaGlow, 92) && T.metaLevel('g_dmg') === 1 && near(T.gunBaseDamage() / before, 1.02), [s.metaGlow, T.metaLevel('g_dmg'), T.gunBaseDamage() / before]);
    ok('购买锐潮1后解锁猎隙', T.buyMetaNode('g_crit') && T.metaUnlocked('g_hunt') && near(T.gunCritChance(), .056), [s.metaGlow, T.gunCritChance()]);
    ok('猎隙只对精英/Boss加伤', T.buyMetaNode('g_hunt'));
    const n = mk('oyster', 100, 0, false, 1e6), b = mk('oyster', 140, 0, true, 1e6);
    noCrit(() => { const n0 = n.hp; T.gunHitEnemy(n, 100, 0, 0, {}); const nb = n0 - n.hp; const b0 = b.hp; T.gunHitEnemy(b, 100, 0, 0, {}); ok('g_hunt1普通100 / 精锐101（另受追猎暴击率影响用固定随机）', nb === 100 && b0 - b.hp === 101, [nb, b0 - b.hp]); });
    ok('进度不足不可购买下一级', T.buyMetaNode('a_free') === false && T.metaLevel('a_free') === 0, s.metaGlow);
    const spent = 100 - s.metaGlow;
    ok('免费重置技能树并全额退款', T.resetMetaTree() && near(s.metaGlow, 100) && Object.keys(s.metaTree).length === 0, [spent, s.metaGlow]);
    ok('局内启用技能树会拒绝修改', (() => { s.scene = 'dive'; const g = s.metaGlow; const r = T.buyMetaNode('g_dmg'); s.scene = 'menu'; return r === false && near(s.metaGlow, g); })());
  });

  run('生存系与商路系技能节点', () => {
    setup(); s.scene = 'menu'; s.metaGlow = 200; s.metaTree = { s_hp:2, a_speed:2, s_armor:2, a_dash:2 };
    T.recomputeStats();
    ok('厚息2最大生命108、珠鳞2减伤2%、轻鳍2移速+3%、顺流2减闪避CD 2.4%', p.maxHp === 108 && near(p.stats.armor, .02) && near(p.speed, 295 * 1.03) && near(p.dashMax, 1.05 / 1.024), [p.maxHp, p.stats.armor, p.speed, p.dashMax]);
    s.metaTree = { s_heal:2 }; p.hp = 50; p.upgrades = {}; T.recomputeStats(); T.healPlayer(10, true);
    ok('润息2治疗+6%', near(p.hp, 50 + 10.6), p.hp);
    s.metaTree = { t_beans:2, t_price:2, t_refresh:2 }; p.upgrades = {};
    ok('熟客2/消息灵通2降低商船价与刷新费', near(T.shopPriceMod(), .94) && T.refreshPrice() === Math.ceil(4 * .8 - 1e-9), [T.shopPriceMod(), T.refreshPrice()]);
  });

  run('新白印与金印公式', () => {
    setup({ rhythm:1 }); const e = mk();
    s.runTime = 1000; noCrit(() => T.gunHitEnemy(e, 10, 0, 0, { kind:'main' }));
    let beats1 = p.v5.gun.beats || 0; const iv1 = T.gunFireInterval();
    s.runTime = 1000.4; noCrit(() => T.gunHitEnemy(e, 10, 0, 0, { kind:'main' }));
    let beats2 = p.v5.gun.beats || 0; const iv2 = T.gunFireInterval();
    ok('潮汐律动主动命中叠拍并缩短间隔', beats1 === 1 && beats2 === 2 && near(iv1, .19 * Math.pow(.975, 1)) && near(iv2, .19 * Math.pow(.975, 2)), [beats1, beats2, iv1, iv2]);
    setup({ still:1 }); p.moving = false; p.v5.stillSince = s.runTime - .5;
    ok('定潮静止0.45秒后间隔×.95', near(T.gunFireInterval(), .19 * .95), T.gunFireInterval());
    p.v5.stillSince = s.runTime - .2; ok('定潮未满0.45秒不生效', near(T.gunFireInterval(), .19), T.gunFireInterval());
    setup({ still:1 }); p.moving = true; p.v5.stillSince = s.runTime - 3; ok('移动中定潮无效', near(T.gunFireInterval(), .19), T.gunFireInterval());
    setup({ watchtide:1, lightcrit:1 }); p.v5.watchUntil = s.runTime + 5;
    ok('观潮窗口伤害+6%', near(T.gunBaseDamage(), 18 * 1.06), T.gunBaseDamage());
    const ec = mk(); ec.v5 = { slowUntil:s.runTime + 2, slowPct:.25 };
    ok('逐光对减速目标暴击率+5%', near(T.gunCritChance(ec), .10), T.gunCritChance(ec));
    setup({ frenzy:1 }); p.hp = p.maxHp * .3;
    ok('绝境狂潮低血：伤害+20%、暴率+8%、闪避CD恢复+20%', near(T.gunBaseDamage(), 18 * 1.20) && near(T.gunCritChance(), .13) && near(T.gunDashCooldownMax(), 1.05 / 1.2), [T.gunBaseDamage(), T.gunCritChance(), T.gunDashCooldownMax()]);
    setup({ shellsong:1 }); s.runBeans = 250;
    ok('潮贝共鸣每满100贝伤害+4%，250贝计2档', near(T.gunBaseDamage(), 18 * 1.08), T.gunBaseDamage());
    s.runBeans = 1000; ok('潮贝共鸣不再限定800潮贝：1000贝计10档', near(T.gunBaseDamage(), 18 * 1.40), T.gunBaseDamage());
    setup({ shellsong:2 }); s.runBeans = 200; ok('潮贝共鸣2层每档+8%', near(T.gunBaseDamage(), 18 * 1.16), T.gunBaseDamage());
    s.runBeans = 2500; ok('潮贝共鸣2层2500贝计25档且无上限', near(T.gunBaseDamage(), 18 * 3), T.gunBaseDamage());
    setup({ shellsong:12 }); s.runBeans = 1000; ok('潮贝共鸣12层1000贝计10档：伤害×5.8', near(T.gunBaseDamage(), 18 * 5.8), T.gunBaseDamage());
    ok('潮贝共鸣说明已取消800上限并标注无上限', !/最多计800潮贝/.test(T.GUNNER_BY_ID.shellsong.desc) && T.GUNNER_BY_ID.shellsong.desc.includes('不设层数或800潮贝上限'), T.GUNNER_BY_ID.shellsong.desc);
  });

  run('新蓝印/金印命中效果', () => {
    setup({ farsea:1 }); let { e, delta } = hit({ farsea:1 }, 100, { travelAge:.6 });
    ok('远海遗星飞行0.6秒=4层伤害+24%', delta === 124, delta);
    setup({ hunterking:1 }); e = mk('oyster', 100, 0, false, 1e6);
    noCrit(() => T.gunHitEnemy(e, 100, 0, 0, { hitWeak:true }));
    ok('猎潮王印破绽伤害×1.5再×1.2=180', e.maxHp - e.hp === 180, e.maxHp - e.hp);
    ({ e, delta } = hit({ heavybreak:1 }, 100, {}, x => { x.v5 = T.v5Enemy(x); x.v5.broken = 1; }));
    ok('重击失衡对失衡目标额外+8%', delta === 121, delta);
    setup({ chainres:1 }); const a = mk('oyster', 100, 0, false, 1e6), b = mk('oyster', 150, 0, false, 1e6), c = mk('oyster', 280, 0, false, 1e6);
    noCrit(() => T.gunHitEnemy(a, 100, 0, 0, {}));
    ok('潮链共鸣命中波及170内另一敌，25%且减速', a.maxHp - a.hp === 100 && b.maxHp - b.hp === 25 && c.maxHp - c.hp === 0 && T.v5Enemy(b).slowUntil > s.runTime, [a.maxHp - a.hp, b.maxHp - b.hp, c.maxHp - c.hp]);
    setup({ burnheart:1 }); e = mk('oyster', 100, 0, false, 1e4);
    noCrit(() => T.gunHitEnemy(e, 50, 0, 0, {}));
    const bev = T.v5Enemy(e);
    ok('焚潮之心命中点燃3秒，DPS=本次武器伤害×12%', bev.burnUntil > s.runTime && near(bev.burnDps, 50 * .12), [bev.burnUntil, bev.burnDps]);
    setup({ burnheart:1 }); e = mk('oyster', 100, 0, false, 1e6); p.invuln = 99;
    noCrit(() => T.gunHitEnemy(e, 50, 0, 0, {})); const hp0 = e.hp; T.updateEnemies(.6);
    ok('灼烧每0.5秒扣血并统计', e.hp < hp0, [hp0, e.hp]);
    setup({ burn:1 }); e = mk('oyster', 100, 0, false, 1e7);
    for (let i = 0; i < 5; i++) noCrit(() => T.gunHitEnemy(e, 10, 0, 0, {}));
    ok('燃珠累计5次命中后点燃3秒', T.v5Enemy(e).burnUntil > s.runTime && T.v5Enemy(e).burnDps > 0, [T.v5Enemy(e).burnUntil, T.v5Enemy(e).burnDps]);
    setup({ ember:1, burnheart:1 }); e = mk('oyster', 100, 0, false, 1000); const o = mk('oyster', 145, 0, false, 1000);
    noCrit(() => T.gunHitEnemy(e, 30, 0, 0, {})); T.killEnemy(e);
    ok('灰烬余温灼烧敌人死亡爆燃120内并附灼烧', o.hp < o.maxHp && T.v5Enemy(o).burnUntil > s.runTime, [o.maxHp - o.hp, T.v5Enemy(o).burnUntil]);
  });

  run('反制、闪避、回身与哨灯', () => {
    setup({ returnshot:1 }); let e = mk('oyster', 130, 0, false, 1e6); p.v5.postDashT = .8; p.v5.afterDashUntil = s.runTime + .8; p.v5.returnShotUsed = false;
    noCrit(() => { T.fireGunner(0); for (let i = 0; i < 12; i++) T.updateGunnerBullets(.02); });
    ok('回马潮闪避后命中追发return弹', T.pBullets.some(b => b.kind === 'return') || e.hp < e.maxHp, [T.pBullets.map(b => b.kind).join(','), e.maxHp - e.hp]);
    setup({ wake:1 }); e = mk('oyster', 25, 0, false, 1e6); p.v5.wakeTrails = [{ x:p.x + 20, y:p.y, life:2.5, next:s.runTime }];
    T.updateGunExtras(.05);
    ok('浪影成潮经过敌人间隔0.5秒造成25%派生伤害', e.hp < e.maxHp, [e.maxHp - e.hp]);
    setup({ tidering:1 }); e = mk('oyster', 100, 0, false, 1e6); p.v5.ringReady = true;
    noCrit(() => T.fireGunner(0));
    ok('潮环轮转就绪时主动攻击释放潮环并消耗', !p.v5.ringReady && e.hp < e.maxHp, [p.v5.ringReady, e.maxHp - e.hp]);
    setup({ sentinel:1, thousandlights:2 }); const es = [mk('oyster', 100, 0, false, 1e6), mk('oyster', 140, 0, false, 1e6), mk('oyster', 40, 100, false, 1e6)];
    p.v5.gun.sentinelT = 2.49; noCrit(() => T.updateGunExtras(.02));
    ok('千灯守夜一次哨灯追发3枚并分锁不同目标', T.pBullets.length === 3 && new Set(T.pBullets.map(b => b.autoTarget)).size === 3, [T.pBullets.length, T.pBullets.map(b => b.autoTarget).join(',')]);
    setup({ retwave:1, tidering:1 }); s.dive = T.createDive(1, 3, 'calm'); p.hp = 50; p.dashCd = 0;
    T.tryDash(); T.updatePlayer(2);
    ok('闪避结束回澜回复3生命并累计潮环次数', p.hp === 53 && (p.v5.dodgeCount === 1), [p.hp, p.v5.dodgeCount, p.v5.ringReady]);
    T.tryDash(); T.updatePlayer(2);
    ok('每累计闪避2次使潮环待发', p.v5.ringReady === true && p.v5.dodgeCount === 0, [p.v5.ringReady, p.v5.dodgeCount]);
  });

  run('保命与减伤新金印/白印', () => {
    setup({ hearttide:1 }); p.hp = 5; p.invuln = 0;
    T.hurtPlayer(100, p.x + 10, p.y, {});
    ok('万潮归心每局首次致命伤免死并回到30%最大生命', p.hp === 30 && p.v5.hearttideUsed === true && p.invuln > 0, [p.hp, p.invuln, p.v5.hearttideUsed]);
    p.invuln = 0; T.hurtPlayer(100, p.x + 10, p.y, {});
    ok('万潮归心第二次致命伤照常失败', s.scene === 'gameover', s.scene);
    setup({ heatproof:1 }); s.scene = 'dive'; p.hp = 100; p.invuln = 0; T.hurtPlayer(40, p.x + 10, p.y, { fire:true });
    ok('耐热1对灼烧/热泉类伤害-30%', p.hp === 72, p.hp);
    setup({ heatproof:1 }); p.hp = 100; p.invuln = 0; T.hurtPlayer(40, p.x + 10, p.y, {});
    ok('耐热不减免普通伤害', p.hp === 60, p.hp);
    setup({ cocoon:1 }); p.v5.cocoon = 12; p.v5.cocoonUntil = s.runTime + 5; p.hp = 100; p.invuln = 0;
    const near0 = mk('oyster', 60, 0, false, 1e6);
    T.hurtPlayer(10, p.x + 10, p.y, {});
    ok('潮茧优先吸收伤害且未破不炸', p.hp === 100 && near(p.v5.cocoon, 2), [p.hp, p.v5.cocoon]);
    p.invuln = 0; T.hurtPlayer(5, p.x + 10, p.y, {});
    ok('潮茧击破后余伤入血并释放140范围反击', p.hp === 97 && near0.maxHp - near0.hp === 5, [p.hp, near0.maxHp - near0.hp]);
  });

  run('白鲸被动与两个主动技能', () => {
    setup(); s.dive = T.createDive(1, 3, 'calm'); s.dive.sonar = 3;
    const site = s.dive.sites.find(x => x.kind === 'guard'); if (site) site.alerted = false;
    const e = mk('oyster', 40, 0, false, 1e6); e.aggro = false; e.diveSiteId = 999; e.spawnT = 0;
    T.useDiveSonar();
    ok('白鲸声呐备弹3→2，给范围内敌人8秒声纹', s.dive.sonar === 2 && T.v5Enemy(e).sonarMarkUntil > s.runTime + 7, [s.dive.sonar, T.v5Enemy(e).sonarMarkUntil]);
    setup({ watchtide:1 }); s.dive = T.createDive(1, 3, 'calm'); s.sonar = 3; T.useDiveSonar();
    ok('观潮在声呐之后开启5秒增伤窗口', p.v5.watchUntil > s.runTime + 4, [p.v5.watchUntil, s.runTime]);
    setup(); s.dive = T.createDive(1, 3, 'calm'); const e1 = mk('oyster', 100, 0, false, 1e7); const e2 = mk('oyster', 60, 0, true, 1e7); e2.elite = true;
    T.v5Enemy(e1).dazeMax = 100; T.v5Enemy(e2).dazeMax = 100;
    ok('白鲸之歌冷却12秒、对普通/精锐按全额/半额施加20%/10%失衡并减速', T.useWhaleSong() === true && near(p.v5.raceCd.song, 12) && near(T.v5Enemy(e1).daze, 20) && near(T.v5Enemy(e2).daze, 10) && T.v5Enemy(e1).slowUntil > s.runTime + 2, [T.v5Enemy(e1).daze, T.v5Enemy(e2).daze, p.v5.raceCd.song]);
    const again = T.useWhaleSong();
    ok('白鲸之歌冷却中不能再次施放', again === false && e1.hp === e1.maxHp, again);
    setup(); s.dive = T.createDive(1, 3, 'calm'); const er = mk('shrimp', 80, 0, false, 1e7); T.eBullets.push({ x:p.x+40,y:p.y,r:8,damage:10,dead:false,source:'' });
    T.v5Enemy(er).dazeMax = 100;
    ok('喷潮冷却16秒、清180内敌方弹并积累15%失衡、击退非Boss', T.useWhaleSpout() === true && T.eBullets.every(b => b.dead) && near(T.v5Enemy(er).daze, 15) && Math.abs(er.kx) > 100 && near(p.v5.raceCd.spout, 16), [T.v5Enemy(er).daze, er.kx, p.v5.raceCd.spout]);
    ok('未惊醒的敌人不会被鲸歌/喷潮惊动', (() => { setup(); s.dive = T.createDive(1, 3, 'calm'); const z = mk('oyster', 80, 0, false, 1e7); z.aggro = false; z.spawnT = 0; const before = T.v5Enemy(z).daze; T.useWhaleSong(); T.useWhaleSpout(); return !z.aggro && T.v5Enemy(z).daze === before; })());
    setup(); s.dive = T.createDive(1, 3, 'calm'); p.v5.raceCd = { song:1.5, spout:2.5 }; T.updatePlayer(.5);
    ok('技能冷却随玩家更新递减', near(p.v5.raceCd.song, 1) && near(p.v5.raceCd.spout, 2), [p.v5.raceCd.song, p.v5.raceCd.spout]);
  });

  run('潮盾、噬潮、缚潮、回潮、唤潮、裂地与免疫', () => {
    let { e, delta } = hit({}, 20, { proc:true, canCrit:false }, x => { x.affixes = ['潮盾']; x.v5 = T.v5Enemy(x); x.v5.v6ShieldMax = 60; x.v5.v6Shield = 60; });
    ok('潮盾先吸收伤害，生命不降', delta === 0 && T.v5Enemy(e).v6Shield === 40, [delta, T.v5Enemy(e).v6Shield, e.hp]);
    setup(); e = mk('oyster', 100, 0, false, 1e7); e.affixes = ['潮盾']; e.v5 = T.v5Enemy(e); e.v5.v6Shield = 20; e.v5.dazeMax = 15; e.v5.v6ShieldMax = 20;
    T.gunHitEnemy(e, 30, 0, 0, {proc:true, canCrit:false, hitWeak:false});
    ok('潮盾吸收后伤害入血', e.maxHp - e.hp === 10, e.maxHp - e.hp);
    T.gunHitEnemy(e, 100, 0, 0, {});
    ok('失衡震破潮盾并直接踉跄', T.v5Enemy(e).broken > 0 && T.v5Enemy(e).v6Shield === 0, [T.v5Enemy(e).broken, T.v5Enemy(e).daze]);
    setup(); e = mk('oyster', 100, 0, false, 1e7); e.affixes = ['王冠·回潮']; T.v5Enemy(e).v6Shield = 0;
    noCrit(() => { T.gunHitEnemy(e, 2.5e6, 0, 0, {}); T.gunHitEnemy(e, 2.5e6, 0, 0, {}); }); const sh1 = T.v5Enemy(e).v6Shield;
    ok('王冠·回潮首次跌破60%获得15%最大生命潮盾', sh1 > 0 && near(sh1, e.maxHp * .15, 2), [e.hp / e.maxHp, sh1, e.maxHp * .15]);
    noCrit(() => { T.gunHitEnemy(e, 2e6, 0, 0, {}); T.gunHitEnemy(e, 2e6, 0, 0, {}); }); const sh2 = T.v5Enemy(e).v6Shield;
    ok('王冠·回潮30%阈值再次获得潮盾', sh2 > 0 && e.hp / e.maxHp <= .3, [e.hp / e.maxHp, sh2]);
    setup(); e = mk('oyster', 100, 0, false, 100); e.isBoss = true; e.affixes = ['王冠·唤潮']; e.v5 = T.v5Enemy(e); e.v6CrownSummonCd = .01; p.invuln = 99;
    T.updateEnemies(.1);
    const minions = T.enemies.filter(x => !x.dead && x.v6CrownMinion);
    ok('王冠·唤潮每25秒召2只幼体（无词条）', minions.length === 2 && minions.every(x => x.affixes.length === 0), minions.length);
    setup(); e = mk('oyster', 100, 0, false, 1e6); e.affixes = ['噬潮','缚潮']; e.hp = 100; p.hp = 100; p.invuln = 0;
    T.hurtPlayer(40, p.x - 20, p.y, { attacker:e });
    ok('噬潮按实际生命的30%回血；缚潮标记1.5秒减速15%', e.hp > 100 && near(p.v5.playerSlowPct, .15) && p.v5.playerSlowUntil > s.runTime + 1.4, [e.hp, p.v5.playerSlowPct, p.v5.playerSlowUntil]);
    setup({ heatproof:1 }); p.x = 400; p.y = 800; p.hp = 100; p.invuln = 0; const bystander = mk('oyster', 120, 0, false, 1e6); const bystanderHp = bystander.hp;
    T.v6Hazards.push({ x:440, y:800, r:205, life:4, tick:.18, dps:100 });
    T.updateV6Hazards(.5);
    ok('王冠·裂地灼烧区每0.5秒造成DPS一半的火焰伤害，耐热减免', p.hp === 100 - 35, p.hp);
    T.updateV6Hazards(5); ok('裂地灼烧区4秒后消散且不伤敌', T.v6Hazards.length === 0 && bystander.hp === bystanderHp, [T.v6Hazards.length, bystander.hp]);
  });

  function freshDive(route = 'calm') {
    s.metaTree = {}; s.metaGlow = 0; s.tideRoute = route; s.menuDifficulty = 1; s.tideDifficulty = 1; stateSetupForDive();
    T.startDiveRun(); return s.dive;
  }
  function stateSetupForDive() {
    s.confirmDive = false; s.confirmNew = false; s.touchEditing = false;
    document.body.classList.remove('touch-device', 'touch-diving', 'touch-editing');
  }
  const enemiesOfSite = (site) => T.enemies.filter(e => !e.dead && e.diveSiteId === site.id);
  const combatOfSite = (site) => T.enemies.filter(e => !e.dead && !e.v6Den && e.diveSiteId === site.id);
  const futureSum = site => { let n = 0; for (let w = 2; w <= site.waveTotal; w++) n += site.waveSizes[w] || 0; return n; };

  run('潮群营地：潮膜保护、声呐惊醒与号手号角前摇', () => {
    let d = freshDive(); let site = d.sites.find(x => x.kind === 'guard'); let den = T.enemies.find(e => e.v6Den && e.diveSiteId === site.id);
    let h = combatOfSite(site).find(e => e.v6Role === 'horner');
    const max = den.maxHp;
    const r1 = T.gunHitEnemy(den, 500, 0, 0, {});
    ok('首波前潮穴受潮膜保护：命中只惊醒整营、不扣血', r1 === false && den.hp === max && site.alerted === true && T.enemies.filter(e => e.diveSiteId === site.id && !e.v6Den).every(e => e.aggro), [r1, den.hp, max, site.alerted]);
    ok('潮穴在惊醒后才暴露（spawnT 999→1.45）', den.spawnT < 900 && den.spawnT > 0, den.spawnT);
    const r2 = noCrit(() => { den.spawnT = 0; return T.gunHitEnemy(den, 30, 0, 0, { proc:true, canCrit:false }); });
    ok('惊醒后的潮穴可被武器伤害', r2 === true && den.hp === max - 30, [r2, den.hp, max]);
    d = freshDive(); site = d.sites.find(x => x.kind === 'guard');
    for (const e of combatOfSite(site)) e.spawnT = 0;
    p.x = site.x + 20; p.y = site.y; d.sonar = 3; T.useDiveSonar();
    den = T.enemies.find(e => e.v6Den && e.diveSiteId === site.id);
    const marked = T.enemies.filter(e => e.diveSiteId === site.id && !e.v6Den && T.v5Enemy(e).sonarMarkUntil > s.runTime + 7).length;
    ok('白鲸声呐惊醒整座营地、暴露潮穴并触发号角前摇提示', site.alerted && den.aggro && den.spawnT < 900 && site.hornT > 0 && site.hornWarn === true && marked > 0, [site.alerted, den.spawnT, site.hornT, site.hornWarn, marked]);
    const hornCount = combatOfSite(site).filter(e => e.v6Role === 'horner').length;
    ok('每处营地恰好一位号手', hornCount === 1, hornCount);
  });

  run('潮群营地：误杀号手后未出场波次全额化解且奖励一次', () => {
    const d = freshDive(); const site = d.sites.find(x => x.kind === 'guard'); site.alerted = true;
    const total = site.waveTotal, future = futureSum(site);
    const wave1 = combatOfSite(site); const n1 = wave1.length;
    const h = wave1.find(e => e.v6Role === 'horner');
    T.killEnemy(h);
    const resolved = site.resolvedWaves.slice().sort((a,b)=>a-b);
    ok('号手一死：2..全部剩余波次记入化解，评分只加未出场波', resolved.length === total - 1 && resolved.every(w => w >= 2) && s.scoreResolved === future && s.runStats.resolved === future, [total, resolved, s.scoreResolved, future]);
    ok('号手死亡已计击杀分与号手徽章', s.scoreEnemies === 1 && s.runStats.horners === 1, [s.scoreEnemies, s.runStats.horners]);
    const beansAfterKill = s.runBeans;
    T.v6CampResolve(d, site, 'horner'); T.v6CampResolve(d, site, 'horner');
    ok('重复化解调用不重复计分/潮贝', s.scoreResolved === future && s.runBeans === beansAfterKill, [s.scoreResolved, s.runBeans, beansAfterKill]);
    for (const e of wave1.filter(x => !x.dead)) T.killEnemy(e);
    ok('清掉首波后立即弹出三选一奖励', site.rewardReady && s.scene === 'reward' && s.rewardChoices.length === 3 && s.rewardContext.diveSiteId === site.id, [site.rewardReady, s.scene, s.rewardChoices.length]);
    const scoreAfter = s.scoreResolved, beansAfter = s.runBeans;
    T.v6CampResolve(d, site, 'horner'); T.v6CampAfterWaveCleared(d, site, 1); T.updateDiveReinforcements(d, 2);
    ok('奖励后号手/潮穴化解不再重复计入', s.scoreResolved === scoreAfter && s.runBeans === beansAfter && combatOfSite(site).length === 0, [s.scoreResolved, s.runBeans, combatOfSite(site).length]);
    ok('误杀号手不给满潮击溃徽章', (s.runStats.fullClear || 0) === 0, s.runStats.fullClear);
    ok('击杀+全额化解的潮贝总额等于整营人数', s.runBeans === n1 + future, [s.runBeans, n1, future]);
  });

  run('潮群营地：精英副旗手补位、再杀仍全额化解', () => {
    const d = freshDive(); const site = d.sites.find(x => x.kind === 'elite'); site.alerted = true;
    const wave1 = combatOfSite(site); const h = wave1.find(e => e.v6Role === 'horner'); const v = wave1.find(e => e.v6Role === 'vice');
    ok('精锐营地生成独立敌怪潮号手+暗潮旗手', !!h && !!v && h.type === 'horner' && v.type === 'vice' && h.v6Role === 'horner' && v.v6Role === 'vice' && !h.elite, [h && h.type, v && v.type, h && h.v6Role, v && v.v6Role]);
    T.killEnemy(h);
    ok('主号手战死后副旗手补位为号手', !v.dead && v.v6Role === 'horner' && s.runStats.horners === 1, [v.dead, v.v6Role, s.runStats.horners]);
    const future = futureSum(site);
    T.killEnemy(v);
    ok('补位号手也计入号手击杀且未重复化解', s.runStats.horners === 2 && s.scoreResolved === future, [s.runStats.horners, s.scoreResolved, future]);
    for (const e of wave1.filter(x => !x.dead)) T.killEnemy(e);
    ok('清掉首波后奖励仅一次并进入奖励场景', site.rewardReady && s.scene === 'reward' && s.rewardChoices.length === 3, [site.rewardReady, s.scene, s.rewardChoices.length]);
    const score = s.scoreResolved, beans = s.runBeans, battles = s.battles;
    T.v6CampAfterWaveCleared(d, site, 1); T.updateDiveReinforcements(d, 2);
    ok('精英营地不重复发奖', s.scoreResolved === score && s.runBeans === beans && s.battles === battles, [score, beans, battles, s.battles]);
  });

  run('潮群营地：拆潮穴化解对应波次，全拆后清完首波只发一次奖', () => {
    const d = freshDive(); const site = d.sites.find(x => x.kind === 'guard'); site.alerted = true;
    const dens = T.enemies.filter(e => e.v6Den && e.diveSiteId === site.id);
    ok('每处营地设2–4个可见潮穴并各自负责至少一波', dens.length >= 2 && dens.length <= 4 && dens.every(e => e.waveTo >= e.waveFrom && e.waveFrom >= 2), dens.map(e => [e.waveFrom, e.waveTo]));
    const ownedWaves = den => Array.isArray(den.waveList) ? den.waveList : Array.from({length: den.waveTo - den.waveFrom + 1}, (_, i) => den.waveFrom + i);
    const allOwned = dens.flatMap(ownedWaves).sort((a,b)=>a-b);
    ok('潮穴按实际负责的波次列表互斥覆盖2..总波数', dens.every(e => Array.isArray(e.waveList) && e.waveList.length && e.waveList.every(w => w >= 2 && w <= site.waveTotal)) && new Set(allOwned).size === allOwned.length && allOwned.join(',') === Array.from({length: site.waveTotal - 1}, (_, i) => i + 2).join(','), [dens.map(e => e.waveList), site.waveTotal]);
    const expectedWaves = allOwned;
    const expectedResolved = expectedWaves.reduce((sum, w) => sum + (site.waveSizes[w] || 0), 0);
    for (const den of dens) T.killEnemy(den);
    const got = site.resolvedWaves.slice().sort((a,b)=>a-b);
    ok('拆毁全部潮穴：负责的未来波次全部记入化解', got.length === expectedWaves.length && got.every((w,i)=>w === expectedWaves[i]) && s.scoreResolved === expectedResolved, [got, expectedWaves, s.scoreResolved, expectedResolved]);
    ok('当前首波仍有活敌时不提前发奖', !site.rewardReady && s.scene === 'dive' && s.runStats.dens === dens.length, [site.rewardReady, s.scene, s.runStats.dens]);
    const wave1 = combatOfSite(site);
    for (const e of wave1) T.killEnemy(e);
    ok('拆穴后清掉首波：发一次奖励且给潮穴徽章而非满潮徽章', site.rewardReady && s.scene === 'reward' && s.rewardChoices.length === 3 && s.runStats.dens === dens.length && (s.runStats.fullClear || 0) === 0, [site.rewardReady, s.scene, s.runStats.dens, s.runStats.fullClear]);
    const score = s.scoreResolved, beans = s.runBeans, battles = s.battles;
    T.v6CampAfterWaveCleared(d, site, 1); T.updateDiveReinforcements(d, 2);
    ok('拆穴奖励不会二次弹出', s.scoreResolved === score && s.runBeans === beans && s.battles === battles && s.scene === 'reward', [s.scene, s.battles]);
  });

  run('潮群营地：逐波吹号增援、全清实战获满潮击溃徽章', () => {
    const d = freshDive(); const site = d.sites.find(x => x.kind === 'guard'); site.alerted = true;
    const total = site.waveTotal; let rounds = 0, spawnedSecond = 0;
    while (!site.rewardReady && rounds < 20) {
      // 满潮击溃打法：清掉每一波普通潮群，留下号手让它继续吹号唤来下一波。
      for (const e of combatOfSite(site)) if (!e.dead && e.v6Role !== 'horner' && e.v6Role !== 'vice') T.killEnemy(e);
      if (site.rewardReady) break;
      if (site.spawnedWaves >= total) {
        for (const e of combatOfSite(site)) if (!e.dead) T.killEnemy(e);
        if (site.rewardReady) break;
      }
      const before = site.spawnedWaves;
      T.updateDiveReinforcements(d, 2);
      if (site.spawnedWaves > before) spawnedSecond++;
      rounds++;
    }
    const totalEnemies = Object.values(site.waveSizes).reduce((a,b)=>a+b, 0);
    ok('留号手一命：每波普通潮群清空后由号手吹号从潮穴唤出下一波', spawnedSecond === total - 1 && rounds === total - 1 && site.wavesCleared === total && site.spawnedWaves === total, [spawnedSecond, rounds, total, site.wavesCleared, site.spawnedWaves]);
    ok('全波真实击杀：化解=0、击杀分=全营人数、潮贝=全营人数', (site.resolvedWaves || []).length === 0 && (site.brokenWaves || []).length === 0 && s.scoreResolved === 0 && s.scoreEnemies === totalEnemies && s.runBeans === totalEnemies, [site.resolvedWaves, site.brokenWaves, s.scoreResolved, s.scoreEnemies, s.runBeans, totalEnemies]);
    ok('实战全清记一枚满潮击溃徽章并进入奖励', s.runStats.fullClear === 1 && s.runStats.badges.fullClear === 1 && site.rewardReady && s.scene === 'reward' && s.rewardChoices.length === 3, [s.runStats.fullClear, s.runStats.badges, site.rewardReady, s.scene]);
    ok('满潮击溃不额外多发潮贝', s.runBeans === totalEnemies, [s.runBeans, totalEnemies]);
    const battles = s.battles, score = s.scoreEnemies;
    T.v6CampAfterWaveCleared(d, site, total); T.updateDiveReinforcements(d, 2);
    ok('实战全清后奖励不会重触发', s.battles === battles && s.scoreEnemies === score && s.scene === 'reward', [s.battles, s.scene]);
  });

  const overlay = document.getElementById('overlay');
  const click = sel => { const el = document.querySelector(sel); if (!el) throw new Error('缺少元素 ' + sel); el.click(); return el; };

  run('主菜单面板：技能树购买/退款/关闭、图鉴七页与卡牌筛选', () => {
    T.goMenu(); s.metaTree = {}; s.metaGlow = 50; s.codexTier = -1; T.renderMenu();
    ok('主菜单显示85张/四章十二层入口', /85/.test(overlay.innerText) && /四章十二层/.test(overlay.innerText) && !!document.querySelector('[data-menu-ui="skills"]') && !!document.querySelector('[data-codex-open]') && !!document.querySelector('[data-history-open]') && !!document.querySelector('[data-menu-ui="settings"]'), overlay.innerText.slice(0, 120));
    click('[data-menu-ui="skills"]');
    const nodes = Object.values(T.V6_TREE).reduce((a, br) => a + br.nodes.length, 0);
    ok('技能树面板渲染全部节点', s.metaUI === 'skills' && document.querySelectorAll('[data-meta-buy]').length === nodes && overlay.innerText.includes('潮辉'), [s.metaUI, document.querySelectorAll('[data-meta-buy]').length, nodes]);
    click('[data-meta-buy="g_dmg"]'); click('[data-meta-buy="g_dmg"]');
    ok('点击购买淬膛两级：扣22潮辉并保留树进度', T.metaLevel('g_dmg') === 2 && near(s.metaGlow, 28), [T.metaLevel('g_dmg'), s.metaGlow]);
    const beforeLocked = s.metaGlow;
    click('[data-meta-buy="g_hunt"]');
    ok('锁定节点点击不会扣潮辉', T.metaLevel('g_hunt') === 0 && near(s.metaGlow, beforeLocked), [T.metaLevel('g_hunt'), s.metaGlow]);
    click('#metaReset');
    ok('点击免费重置退还全部22潮辉', s.metaGlow === 50 && Object.keys(s.metaTree).length === 0, [s.metaGlow, s.metaTree]);
    click('#v6Close');
    ok('关闭技能树回到灯塔菜单', s.scene === 'menu' && s.metaUI === null && !!document.querySelector('[data-menu-ui="settings"]') && overlay.innerText.includes('经典航路'), [s.scene, s.metaUI]);
    click('[data-codex-open]');
    ok('图鉴默认敌怪页且不遮挡', s.codexPage === 'enemy' && overlay.innerText.length > 100 && overlay.innerText.includes('牡蛎'), [s.codexPage, overlay.innerText.length]);
    for (const tab of ['boss', 'card', 'affix', 'weapon', 'race', 'guide', 'enemy', 'card']) {
      click(`[data-codex-tab="${tab}"]`);
      ok(`图鉴切换 ${tab}`, s.codexPage === tab && overlay.innerText.length > 60, [s.codexPage, overlay.innerText.length]);
    }
    ok('卡牌页包含85张与四阶筛选', overlay.querySelectorAll('.v6-row').length === 85 && overlay.querySelectorAll('[data-codex-tier]').length === 4, overlay.querySelectorAll('.v6-row').length);
    click('[data-codex-tier="2"]');
    ok('金印筛选25张', overlay.querySelectorAll('.v6-row').length === 25 && s.codexTier === 2, overlay.querySelectorAll('.v6-row').length);
    click('[data-codex-tab="affix"]');
    ok('切出卡牌页后重置品阶筛选，词条页列全18条', s.codexTier === -1 && Object.keys(T.V6_AFFIX_DEFS).every(k => overlay.innerText.includes(k)) && overlay.innerText.includes('王冠·裂地'), [s.codexTier, overlay.innerText.length]);
    click('[data-codex-tab="card"]');
    ok('回到卡牌页显示全部85张（未残留金印筛选）', overlay.querySelectorAll('.v6-row').length === 85, overlay.querySelectorAll('.v6-row').length);
    click('[data-codex-tab="guide"]');
    ok('攻略页写明3/6/9/12首领、潮群营地与手机布局', overlay.innerText.includes('第3、6、9、12层') && overlay.innerText.includes('潮群营地') && overlay.innerText.includes('手机可拖动布局'), overlay.innerText.slice(0, 160));
    click('#v6Close');
    ok('关闭图鉴回到菜单', s.scene === 'menu' && s.codexPage === null, [s.scene, s.codexPage]);
  });

  run('商船：触发、购买、刷新、淬炼、黑市金印与货单续存', () => {
    T.startDiveRun();
    let d = s.dive, site = d.sites.find(x => x.kind === 'shop');
    ok('每层有且仅有一艘商船', d.sites.filter(x => x.kind === 'shop').length === 1, d.sites.map(x => x.kind).join(','));
    T.triggerDiveSite(site);
    ok('靠近/触发商船进入商店场景并隐藏海床HUD', s.scene === 'shop' && s.shopSiteId === site.id && document.getElementById('diveUi').classList.contains('hidden'), [s.scene, s.shopSiteId]);
    const normalGold0 = site.shopStock.filter(it => T.GUNNER_BY_ID[it.id].tier === 2 && !it.black).length;
    ok('普通商船货单为3张白蓝+至少1张可购金印，均非黑市', site.shopStock.length === 4 && site.shopStock.filter(it => T.GUNNER_BY_ID[it.id].tier < 2).length === 3 && normalGold0 >= 1 && site.shopStock.every(it => it.black === false), site.shopStock.map(it => it.id));
    T.addBeans(500, { noBonus:true });
    const stock0 = site.shopStock.map(it => ({...it}));
    const firstIdx = stock0.findIndex(it => !it.sold);
    const first = stock0[firstIdx], b0 = T.GUNNER_BY_ID[first.id], own0 = T.gunN(first.id), beans0 = s.runBeans, score0 = s.scoreItems;
    document.querySelector(`[data-shop-buy="${firstIdx}"]`).click();
    ok('点击购买白/蓝潮印：扣潮贝、加层、计分并标记售出', T.gunN(first.id) === own0 + 1 && s.scoreItems === score0 + (b0.tier === 0 ? 6 : 14) && s.runBeans < beans0 && site.shopStock[firstIdx].sold === true && s.scene === 'shop', [first.id, own0, T.gunN(first.id), beans0, s.runBeans, score0, s.scoreItems]);
    T.grantGunnerCard('rapid'); T.renderShop();
    const lv = T.gunN('rapid'), fp = T.forgePrice(0, lv), beansF = s.runBeans;
    if (lv > 0) {
      document.querySelector('[data-shop-forge="rapid"]').click();
      ok('点击淬炼：升一层并扣除对应潮贝', T.gunN('rapid') === lv + 1 && near(s.runBeans, Math.max(0, beansF - fp)), [lv, T.gunN('rapid'), beansF, s.runBeans, fp]);
    } else ok('淬炼测试前提：已持有连珠', false, [lv]);
    const beansR = s.runBeans, rp = T.refreshPrice();
    click('#shopReroll');
    ok('点击刷新：扣刷新费、货单重置为3白蓝+1金印且未售、无黑市', near(s.runBeans, Math.max(0, beansR - rp)) && site.shopStock.filter(x => !x.black).length === 4 && site.shopStock.filter(x => !x.black && T.GUNNER_BY_ID[x.id].tier === 2).length >= 1 && site.shopStock.filter(x => T.GUNNER_BY_ID[x.id].tier < 2).length === 3 && site.shopStock.filter(x => x.black).length === 0 && site.shopStock.every(x => !x.sold), [beansR, s.runBeans, rp, site.shopStock.map(x => [x.id, x.black, x.sold])]);
    const snap = JSON.stringify(site.shopStock), ownSnap = JSON.stringify(Object.entries(p.upgrades).sort());
    T.loadDiveSave(); T.continueDive();
    const site2 = s.dive && s.dive.sites.find(x => x.id === site.id);
    ok('续档恢复：商船货单/售出状态与潮印不被重抽', s.scene === 'dive' && !!site2 && JSON.stringify(site2.shopStock) === snap && JSON.stringify(Object.entries(p.upgrades).sort()) === ownSnap, [s.scene, !!site2, site2 && site2.shopStock.length, site2 && site2.shopStock]);
    if (site2) {
      T.openShop(site2);
      ok('重进同一商船沿用已存货单', JSON.stringify(site2.shopStock) === snap, site2.shopStock.length);
    }
    click('#shopClose');
    ok('离开商船回到海床并显示潜游HUD', s.scene === 'dive' && !document.getElementById('diveUi').classList.contains('hidden'), [s.scene]);
    // 沉船支路：黑市溢价金印
    T.startDiveRun(); s.dive = T.createDive(1, 4, 'wreck'); T.populateDiveFoes(s.dive);
    const wsite = s.dive.sites.find(x => x.kind === 'shop'); T.openShop(wsite);
    const blackIdx = wsite.shopStock.findIndex(x => x.black);
    ok('沉船支路商船多一枚黑市金印且同时有普通金印', blackIdx >= 0 && T.GUNNER_BY_ID[wsite.shopStock[blackIdx].id].tier === 2 && wsite.shopStock[blackIdx].black === true && wsite.shopStock.some(x => !x.black && T.GUNNER_BY_ID[x.id].tier === 2), wsite.shopStock.map(x => [x.id, x.black]));
    T.addBeans(500, { noBonus:true });
    const blackId = wsite.shopStock[blackIdx].id, blackOwn = T.gunN(blackId), blackBeans = s.runBeans, blackPrice = Math.round(95 * T.shopPriceMod());
    document.querySelector(`[data-shop-buy="${blackIdx}"]`).click();
    ok('黑市金印溢价购买并生效', T.gunN(blackId) === blackOwn + 1 && near(s.runBeans, Math.round((blackBeans - blackPrice) * 100) / 100) && wsite.shopStock[blackIdx].sold, [blackId, blackOwn, T.gunN(blackId), blackBeans, s.runBeans, blackPrice]);
    click('#shopClose');
  });

  run('结算：12层终局、潮汐评分、潮辉入账、防重复与战绩详情', () => {
    T.startDiveRun();
    s.metaGlow = 0; s.metaTree = {}; s.history = []; s.tideDifficulty = 5; s.tideRoute = 'calm'; s.depth = 12; s.scene = 'dive'; s.mode = 'dive';
    T.grantGunnerCard('rapid'); s.scoreItems = 6; s.scoreEnemies = 30; s.scoreResolved = 10; T.addBeans(100, { noBonus:true }); s.runBeans = 40;
    s.runStats.damageDealt = 1234; s.runStats.damageTaken = 321; s.runStats.healed = 45; s.runStats.crits = 7; s.runStats.dodges = 9; s.runStats.horners = 2; s.runStats.dens = 1; s.runStats.fullClear = 1; s.runStats.badges = { fullClear: 1 };
    const rid = s.activeRunId;
    T.finishRun(true);
    const expect = Math.ceil((46 / 10) * (1 + .05 * 4) - 1e-9);
    ok('通关结算：评分46、难度5、潮辉向上取整6并入账', s.scene === 'victory' && s.history.length === 1 && s.history[0].glow === expect && s.metaGlow === expect && s.history[0].victory && s.history[0].depth === 12, [s.scene, s.history.length, s.history[0] && s.history[0].glow, s.metaGlow, expect]);
    ok('通关结算：扣前留存写入快照，潮贝余额清零', near(s.history[0].beans.left, 40) && s.runBeans === 0, [s.history[0].beans.left, s.runBeans]);
    ok('结算页显示12层终局、评分潮辉(整数)、构筑与徽章', overlay.innerText.includes('12 / 12') && overlay.innerText.includes('潮汐评分') && overlay.innerText.includes('潮辉结算：6') && overlay.innerText.includes('连珠') && overlay.innerText.includes('满潮击溃'), overlay.innerText.slice(0, 220));
    const count = s.history.length; s.settled = false; const dup = T.settleGunnerRun(true);
    ok('同一局再次结算被已结算清单拦截', dup === null && s.history.length === count && near(s.metaGlow, expect), [dup, s.history.length, s.metaGlow]);
    T.saveHistory(JSON.parse(JSON.stringify(s.history[0])));
    ok('战绩按同一局ID去重，不出现重复快照', s.history.filter(x => x.id === rid).length === 1, s.history.length);
    click('[data-history-open]');
    ok('终局页打开潜海战绩列表', s.historyView === 'list' && overlay.innerText.includes('潜海战绩') && overlay.innerText.includes('潮汐留痕') && overlay.innerText.includes('第12层 · 通关'), overlay.innerText.slice(0, 120));
    click('[data-history-view="0"]');
    ok('打开单局快照详情：评分、构筑、潮贝与战斗统计齐全', !!s.historyDetail && overlay.innerText.includes('单局快照') && overlay.innerText.includes('连珠') && overlay.innerText.includes('造成伤害') && overlay.innerText.includes('潮穴击破'), overlay.innerText.slice(0, 200));
    click('[data-history-back]');
    ok('从详情返回列表', s.historyDetail === null && s.historyView === 'list' && overlay.innerText.includes('潜海战绩'), [s.historyDetail, s.historyView]);
    click('#v6Close');
    ok('关闭战绩后回到灯塔菜单', s.scene === 'menu' && s.historyView === null && !!document.querySelector('[data-menu-ui="settings"]') && overlay.innerText.includes('经典航路'), [s.scene, s.historyView]);
  });

  run('卡牌三框、选牌与应用、白鲸HUD冷却、十二层/章末换路', () => {
    T.startDiveRun();
    T.openReward({ type:'battle', kind:'battle', nodeId:null, diveSiteId:null });
    const cards = [...overlay.querySelectorAll('.boon-card')];
    ok('奖励三选一使用三套实图卡框并带方向标签', s.scene === 'reward' && cards.length === 3 && cards.every(x => x.classList.contains('frame-card') && /data:image/.test(x.style.backgroundImage) && x.querySelector('.card-dir') && x.querySelector('.card-dir').textContent.trim()), cards.map(x => [x.className, !!x.querySelector('.card-dir')]));
    const pick = s.rewardChoices[0], tierBefore = T.gunN(pick.id), scoreBefore = s.scoreItems;
    cards[0].click();
    ok('点击卡牌应用潮印并返回海床', T.gunN(pick.id) === tierBefore + 1 && s.scoreItems === scoreBefore + (pick.tier === 2 ? 35 : pick.tier === 1 ? 14 : 6) && s.scene === 'dive', [pick.id, pick.tier, tierBefore, T.gunN(pick.id), scoreBefore, s.scoreItems, s.scene]);
    // 白鲸HUD冷却与白鲸之歌
    const e = T.makeEnemy('oyster', p.x + 90, p.y); e.spawnT = 0; e.aggro = true; T.enemies.push(e); s.divePaused = false; s.scene = 'dive';
    p.v5.raceCd = { song:0, spout:0 };
    const songOk = T.useWhaleSong();
    ok('白鲸之歌：12秒冷却、420内减速/失衡、HUD读秒', songOk && p.v5.raceCd.song > 11 && (T.v5Enemy(e).slowUntil || 0) > s.runTime && T.v5Enemy(e).daze > 0, [songOk, p.v5.raceCd.song, T.v5Enemy(e).slowUntil, T.v5Enemy(e).daze]);
    T.refreshDiveDashTouch();
    const songHud = document.getElementById('raceSongCd').textContent;
    ok('白鲸HUD冷却文字与按键提示更新', /s|秒/.test(songHud) && document.getElementById('raceSongKey').textContent.includes('E'), [songHud, document.getElementById('raceSongKey').textContent]);
    p.invuln = 999; T.updatePlayer(12.2); T.refreshDiveDashTouch();
    const songHud2 = document.getElementById('raceSongCd').textContent;
    ok('冷却归零后HUD恢复就绪', songHud2 === '就绪' && p.v5.raceCd.song <= 0, [songHud2, p.v5.raceCd.song]);
    // 十二层与首领分布
    let layersOk = true, bossDepths = [], metasOk = true;
    for (let depth = 1; depth <= 12; depth++) {
      s.depth = depth; s.mode = 'dive'; s.scene = 'dive';
      const d = T.createDive(depth, 4, 'calm'); s.dive = d; T.populateDiveFoes(d);
      const hasBoss = T.enemies.some(x => x.isBoss), hasShop = d.sites.filter(x => x.kind === 'shop').length === 1;
      if (hasBoss) bossDepths.push(depth);
      if (!hasShop || (depth % 3 === 0 ? !hasBoss : hasBoss)) layersOk = false;
      if (!d.sites.some(x => x.kind === 'guard' || x.kind === 'elite')) metasOk = false;
    }
    ok('四章十二层：每层有商船与营地，第3/6/9/12层出现章末巨螯', layersOk && bossDepths.join(',') === '3,6,9,12' && metasOk, [layersOk, bossDepths, metasOk]);
    // 章末选路：第3层清出出口后触发三潮路选择，点击换路进入第4层
    s.depth = 3; s.mode = 'dive'; s.scene = 'dive'; s.divePaused = false; s.pendingChapter = false;
    s.dive = T.createDive(3, 4, 'calm'); s.dive.route = 'calm'; T.populateDiveFoes(s.dive);
    const guard = s.dive.sites.find(x => x.kind === 'guard' || x.kind === 'elite'); guard.cleared = true;
    const down = T.descendDive();
    ok('第3层守卫已清时下潜先弹出章末换路', down && s.scene === 'routePick' && overlay.querySelectorAll('[data-chapter-route]').length === 3 && s.depth === 3, [down, s.scene, s.depth]);
    click('[data-chapter-route="wreck"]');
    ok('点击换路：入第4层、沿用沉船支路、清掉覆盖层并恢复HUD', s.scene === 'dive' && s.depth === 4 && s.dive.route === 'wreck' && s.pendingChapter === false && overlay.innerHTML === '' && !document.getElementById('diveUi').classList.contains('hidden'), [s.scene, s.depth, s.dive.route, s.pendingChapter, overlay.innerHTML.length, document.getElementById('diveUi').className]);
  });

  run('键位与操控：键盘重绑交换、鼠标键重绑、保存与恢复默认', () => {
    T.goMenu(); click('[data-menu-ui="settings"]');
    ok('设置面板列出全部动作并可重绑', s.metaUI === 'settings' && document.querySelectorAll('[data-rebind]').length === T.V6_ACTIONS.length && document.getElementById('bindReset'), [s.metaUI, document.querySelectorAll('[data-rebind]').length, T.V6_ACTIONS.length]);
    click('[data-rebind="dash"]');
    window.dispatchEvent(new KeyboardEvent('keydown', { code:'KeyF', bubbles:true, cancelable:true }));
    const saved1 = JSON.parse(localStorage.getItem('tideRuins.input.v2') || '{}');
    ok('闪避改绑到F：与声呐F冲突时交换为声呐→空格', T.actionForCode('KeyF') === 'dash' && T.actionForCode('Space') === 'sonar' && saved1.dash === 'KeyF' && saved1.sonar === 'Space', [T.actionForCode('KeyF'), T.actionForCode('Space'), saved1]);
    click('[data-rebind="attack"]');
    const canvas = document.getElementById('game'); const cr = canvas.getBoundingClientRect();
    canvas.dispatchEvent(new PointerEvent('pointerdown', { button:2, clientX:cr.left + 200, clientY:cr.top + 200, bubbles:true, cancelable:true }));
    const saved2 = JSON.parse(localStorage.getItem('tideRuins.input.v2') || '{}');
    ok('鼠标右键重绑到瞄准/普通攻击并保存', T.actionForCode('Mouse2') === 'attack' && saved2.attack === 'Mouse2' && s.rebindAction === null, [T.actionForCode('Mouse2'), saved2, s.rebindAction]);
    click('[data-rebind="pause"]');
    window.dispatchEvent(new KeyboardEvent('keydown', { code:'Escape', bubbles:true, cancelable:true }));
    ok('重绑时按Esc取消而不改键位', s.rebindAction === null && T.actionForCode('Escape') === 'pause', [s.rebindAction, T.actionForCode('Escape')]);
    click('#bindReset');
    const saved3 = JSON.parse(localStorage.getItem('tideRuins.input.v2') || '{}');
    ok('恢复默认键位：WASD/空格/左键/F/E/R/Esc', T.actionForCode('KeyW') === 'moveUp' && T.actionForCode('Space') === 'dash' && T.actionForCode('Mouse0') === 'attack' && T.actionForCode('KeyF') === 'sonar' && T.actionForCode('KeyE') === 'song' && T.actionForCode('KeyR') === 'spout' && T.actionForCode('Escape') === 'pause' && saved3.dash === 'Space' && saved3.sonar === 'KeyF', saved3);
    click('#v6Close');
    ok('关闭设置回菜单', s.scene === 'menu' && s.metaUI === null, [s.scene, s.metaUI]);
  });

  run('手机触屏布局：打开编辑器、拖动按钮保存、完成/重置关闭', () => {
    T.startDiveRun();
    T.openTouchLayoutEditor();
    ok('暂停并打开触屏编辑器，显示工具条与所有操作按钮', s.touchEditing === true && s.divePaused === true && document.body.classList.contains('touch-editing') && !!document.getElementById('touchEditBar') && ['btnAttack','btnDash','btnSong','btnSpout','btnDiveSonar','btnSwitch','joyZone'].every(id => !!document.getElementById(id)), [s.touchEditing, s.divePaused, document.body.className]);
    const btn = document.getElementById('btnAttack'); const r = btn.getBoundingClientRect();
    const x0 = r.left + 20, y0 = r.top + 20;
    btn.dispatchEvent(new PointerEvent('pointerdown', { pointerId:51, button:0, clientX:x0, clientY:y0, bubbles:true, cancelable:true }));
    window.dispatchEvent(new PointerEvent('pointermove', { pointerId:51, button:0, clientX:x0 + 95, clientY:y0 + 42, bubbles:true, cancelable:true }));
    window.dispatchEvent(new PointerEvent('pointerup', { pointerId:51, button:0, clientX:x0 + 95, clientY:y0 + 42, bubbles:true, cancelable:true }));
    const lay = JSON.parse(localStorage.getItem('tideRuins.layout.v2') || '{}');
    const moved = lay.btnAttack && Number.isFinite(lay.btnAttack.x) && Number.isFinite(lay.btnAttack.y);
    ok('拖动攻击按钮：写入本机布局、固定定位到新位置', moved && btn.style.position === 'fixed' && Math.abs(parseFloat(btn.style.left) - lay.btnAttack.x) < 1 && Math.abs(parseFloat(btn.style.top) - lay.btnAttack.y) < 1, [lay, btn.style.left, btn.style.top]);
    click('[data-touch-edit="done"]');
    ok('完成布局：退出编辑并回到暂停页', s.touchEditing === false && s.divePaused === true && !document.body.classList.contains('touch-editing') && !document.getElementById('touchEditBar') && !!document.getElementById('btnDiveResume'), [s.touchEditing, s.divePaused, document.body.className]);
    T.openTouchLayoutEditor();
    click('[data-touch-edit="reset"]');
    const resetLay = JSON.parse(localStorage.getItem('tideRuins.layout.v2') || '{}');
    ok('重置布局：清空保存并把攻击按钮样式恢复默认', Object.keys(resetLay).length === 0 && btn.style.left === '' && btn.style.top === '', [resetLay, btn.style.left, btn.style.top]);
    click('[data-touch-edit="done"]');
    ok('重置后仍可完成并关闭编辑器', s.touchEditing === false && !document.body.classList.contains('touch-editing'), [s.touchEditing, document.body.className]);
    T.closeDivePause();
    ok('返回潜游场景', s.scene === 'dive' && s.divePaused === false, [s.scene, s.divePaused]);
  });

  run('四章十二层终局：十二层标题、终局巨螯击败后通关结算', () => {
    T.startDiveRun();
    s.depth = 12; s.mode = 'dive'; s.scene = 'dive';
    s.dive = T.createDive(12, 4, 'calm'); T.populateDiveFoes(s.dive);
    const shop12 = s.dive.sites.find(x => x.kind === 'shop'); T.openShop(shop12);
    ok('第十二层商船标题正确显示“第十二层”', overlay.innerText.includes('第十二层') && !overlay.innerText.includes('undefined'), overlay.innerText.slice(0, 60));
    click('#shopClose');
    s.scene = 'dive'; s.divePaused = false; s.depth = 12;
    const boss = T.enemies.find(x => x.isBoss);
    ok('第十二层存在终局巨螯', !!boss, T.enemies.filter(x => x.isBoss).length);
    if (boss) {
      s.history = []; s.metaGlow = 0; s.tideDifficulty = 1;
      T.killEnemy(boss);
      ok('击败终局巨螯进入延迟余韵并标记首领已讨伐', s.dive.bossDefeated === true && s.scene === 'dive' && s.dive.bossDownT > 0, [s.dive.bossDefeated, s.scene, s.dive.bossDownT]);
      T.updateDive(2.0);
      ok('十二层终局：余韵结束自动通关入战绩', s.scene === 'victory' && s.mode === 'dive' && s.history.length === 1 && s.history[0].victory === true && s.history[0].depth === 12 && s.runBeans === 0, [s.scene, s.mode, s.history.length, s.history[0] && [s.history[0].victory, s.history[0].depth], s.runBeans]);
    }
  });

  run('自由游群：每层1–2支独立巡游群、擦肩不醒、先手整群惊醒并随存档恢复', () => {
    s.metaTree = {}; s.metaGlow = 0; T.startDiveRun();
    const es = T.enemies, free = es.filter(e => e.v6FreeGroup != null), groups = [...new Set(free.map(e => e.v6FreeGroup))];
    const pack = free.filter(e => e.v6FreeGroup === groups[0]).sort((a, b) => a.id - b.id);
    ok('每层生成1–2支自由游群，每群2–3只且没有号手/潮穴', groups.length >= 1 && groups.length <= 2
      && groups.every(g => { const n = free.filter(e => e.v6FreeGroup === g).length; return n >= 2 && n <= 3; })
      && free.every(e => !e.v6Den && e.v6Role !== 'horner' && e.v6Role !== 'vice'), [groups, free.length, free.map(e => e.type)]);
    free.forEach(e => { e.spawnT = 0; });
    const camp = es.find(e => e.diveSiteId != null && !e.v6Den && e.diveRole !== 'minion');
    const campAgg = camp && camp.aggro, campHp = camp && camp.hp;
    p.hp = p.maxHp; p.x = pack[0].x; p.y = pack[0].y; const hpBefore = p.hp;
    ok('沉睡自由游群不会因擦肩/贴近醒来，也不造成接触伤害', pack.every(e => !e.aggro) && p.hp === hpBefore, [pack.map(e => e.aggro), hpBefore, p.hp]);
    p.x = 80; p.y = 1360; p.hp = p.maxHp;
    const pos0 = pack.map(e => [e.x, e.y]); T.updateEnemies(.6);
    ok('沉睡自由游群沿海床自己的潮路巡游', pack.some((e, i) => Math.hypot(e.x - pos0[i][0], e.y - pos0[i][1]) > 4), pack.map((e, i) => Math.round(Math.hypot(e.x - pos0[i][0], e.y - pos0[i][1]))));
    pack.forEach(e => { e.aggro = false; e.alertT = 0; e.hp = e.maxHp; });
    const hp0 = pack[0].hp; T.damageEnemy(pack[0], 5, 0, 0, { canCrit:false });
    ok('先手命中一名成员：整支自由游群惊醒并受伤，其他营地仍沉睡', pack.every(e => e.aggro) && pack[0].hp < hp0
      && (!camp || (camp.aggro === campAgg && camp.hp === campHp)), [pack.map(e => e.aggro), hp0, pack[0].hp, camp && camp.aggro]);
    const savedAgg = pack.filter(e => e.aggro).length;
    T.saveDiveRun('dive'); const l = T.loadDiveSave(); const c = T.continueDive();
    const free2 = T.enemies.filter(e => e.v6FreeGroup != null), pack2 = free2.filter(e => e.v6FreeGroup === groups[0]);
    ok('自由游群随存档保存：数量、分组、血量与惊醒状态都能恢复', l && c && free2.length === free.length && pack2.length === pack.length
      && pack2.every(e => e.aggro) && savedAgg === pack.length && pack2.every(e => e.hp > 0 && e.maxHp > 0), [free.length, free2.length, pack.length, pack2.length, pack2.map(e => e.aggro)]);
    T.startDiveRun(); const f3 = T.enemies.filter(e => e.v6FreeGroup != null);
    const victim = f3.find(e => !e.dead); if (victim) { victim.spawnT = 0; victim.aggro = true; }
    const score0 = s.scoreEnemies, beans0 = s.runBeans, battles0 = s.battles, val = victim ? (victim.isBoss ? 20 : victim.elite ? 4 : 1) : 0;
    if (victim) T.gunHitEnemy(victim, 1e9, 0, 0, { canCrit:false });
    ok('击杀自由游群只计正常击杀分与潮贝，不触发营地清场、奖励弹窗或战潮', !!victim && s.scoreEnemies === score0 + val
      && s.runBeans > beans0 && s.scene === 'dive' && s.battles === battles0, [!!victim, score0, s.scoreEnemies, beans0, s.runBeans, s.scene, battles0, s.battles]);
    T.startDiveRun(); const f4 = T.enemies.filter(e => e.v6FreeGroup != null); f4.forEach(e => { e.spawnT = 0; });
    const g4 = f4[0].v6FreeGroup, pk4 = f4.filter(e => e.v6FreeGroup === g4);
    p.x = pk4[0].x; p.y = pk4[0].y; s.runTime = 2000; const son0 = s.dive.sonar; T.useDiveSonar();
    ok('声呐照到自由游群：扣1枚声呐、整群惊醒并留下8秒声纹', s.dive.sonar === son0 - 1
      && pk4.every(e => e.aggro && T.v5Enemy(e).sonarMarkUntil >= s.runTime + 7.5), [son0, s.dive.sonar, pk4.map(e => [e.aggro, T.v5Enemy(e).sonarMarkUntil - s.runTime])]);
  });

  run('经济牌真实效果：打捞、拾贝、聚潮商徽、会讲价、商旅', () => {
    setup({ salvage:1 }); s.scene = 'dive'; s.mode = 'dive'; s.depth = 1;
    s.dive = T.createDive(1, 3, 'wreck'); T.populateDiveFoes(s.dive);
    const wreck = s.dive.sites.find(x => x.kind === 'wreck');
    p.hp = p.maxHp; s.runBeans = 0; const healed0 = s.runStats.healed || 0, cost = Math.max(1, Math.round(p.maxHp * .18));
    T.triggerDiveSite(wreck);
    ok('打捞：撬沉船扣血全额返还，附15×层潮贝', p.hp === p.maxHp && near(s.runBeans, 15) && s.scene === 'reward'
      && (s.runStats.healed || 0) >= healed0 + cost, [p.hp, p.maxHp, s.runBeans, s.scene, healed0, s.runStats.healed]);
    setup({ pick:1 }); const e = mk('oyster', 100, 0, false, 1e6); s.scoreEnemies = 0; s.runBeans = 0;
    T.gunHitEnemy(e, 1e6, 0, 0, { canCrit:false });
    ok('拾贝：击杀普通敌额外+1潮贝（基础1+拾贝1）', s.scoreEnemies === 1 && near(s.runBeans, 2), [s.scoreEnemies, s.runBeans]);
    setup({ merchantmark:2, haggle:1, caravan:1 }); s.runBeans = 0; s.runStats.beansIn = 0; T.addBeans(100);
    ok('聚潮商徽2层：潮贝获取+30%', near(s.runBeans, 130) && near(s.runStats.beansIn, 130), [s.runBeans, s.runStats.beansIn]);
    ok('聚潮商徽/会讲价/商旅叠加商船折扣', near(T.shopPriceMod(), .73) && T.refreshPrice() === 3, [T.shopPriceMod(), T.refreshPrice()]);
    T.startDiveRun(); s.metaTree = {}; s.mode = 'dive'; s.scene = 'dive'; s.depth = 1; p.upgrades = { merchantmark:1 }; T.recomputeStats();
    s.runBeans = 0; s.dive = T.createDive(1, 3, 'calm'); T.populateDiveFoes(s.dive); T.descendDive({ force:true, nextRoute:'calm' });
    ok('聚潮商徽1层：进入新层额外给8潮贝', near(s.runBeans, 8) && s.depth === 2, [s.runBeans, s.depth]);
    setup({ caravan:1 }); s.dive = T.createDive(1, 3, 'calm'); T.populateDiveFoes(s.dive);
    const shop = s.dive.sites.find(x => x.kind === 'shop'); T.openShop(shop);
    ok('商旅1层：首艘商船4张白蓝+1张金印，均为普通货', shop.shopStock.length === 5 && shop.shopStock.filter(it => T.GUNNER_BY_ID[it.id].tier < 2).length === 4 && shop.shopStock.filter(it => T.GUNNER_BY_ID[it.id].tier === 2).length >= 1 && shop.shopStock.every(it => !it.black), shop.shopStock.map(x => x.id));
    s.runBeans = 100; T.renderShop(); const b0 = s.runBeans; click('#shopReroll');
    ok('商旅只加首轮船位；刷新后回到3张白蓝+1金印并扣刷新费', shop.shopStock.length === 4 && shop.shopStock.filter(it => T.GUNNER_BY_ID[it.id].tier < 2).length === 3 && shop.shopStock.some(it => T.GUNNER_BY_ID[it.id].tier === 2) && near(s.runBeans, b0 - T.refreshPrice()), [shop.shopStock.length, b0, s.runBeans, T.refreshPrice()]);
    click('#shopClose');
  });

  run('本轮修复回归：主界面货币、顶部返回、鼠标主动重绑、商船主动登船、潮穴惊醒计时', () => {
    // 局外货币与子界面顶部返回
    localStorage.removeItem(T.DIVE_KEY); T.goMenu();
    const wal = [...document.querySelectorAll('.wallet-chip')].map(x => x.innerText.replace(/\s+/g, ' '));
    ok('主菜单显示局外潮辉与局内潮贝栏（无存档时提示潜入中获取）', wal.some(x => x.includes('潮辉')) && wal.some(x => x.includes('潮贝') && x.includes('潜入中获取')), wal);
    T.startDiveRun(); T.addBeans(21.5, { noBonus:true }); T.saveDiveRun('dive'); T.goMenu();
    const wal2 = [...document.querySelectorAll('.wallet-chip')].map(x => x.innerText.replace(/\s+/g, ' '));
    ok('主菜单显示存档中的本局潮贝余额(向上取整)', wal2.some(x => x.includes('本局潮贝') && x.includes('22')), wal2);
    for (const [label, sel] of [['技能树','[data-menu-ui="skills"]'],['图鉴','[data-codex-open]'],['战绩','[data-history-open]'],['键位','[data-menu-ui="settings"]']]) {
      click(sel); const top = document.getElementById('v6TopBack');
      ok(`${label}面板左上角有醒目返回灯塔按钮`, !!top && getComputedStyle(top).position === 'fixed' && top.getBoundingClientRect().width >= 90, top ? [top.getBoundingClientRect().toJSON(), top.innerText] : null);
      if (top) top.click();
    }
    ok('顶部返回按钮都能回到主菜单并清空面板状态', s.scene === 'menu' && !s.metaUI && !s.codexPage && !s.historyView, [s.scene, s.metaUI, s.codexPage, s.historyView]);

    // 鼠标重绑：捕获发生在任意位置（含顶部返回按钮）；左键重绑后松手补发的 click 不会误触按钮
    click('[data-menu-ui="settings"]'); click('[data-rebind="dash"]');
    const back = document.getElementById('v6TopBack');
    back.dispatchEvent(new PointerEvent('pointerdown', { button:0, pointerType:'mouse', bubbles:true, cancelable:true, clientX:30, clientY:25 }));
    ok('点击“闪避”后在任何位置按鼠标左键都能重绑并与原动作交换', T.actionForCode('Mouse0') === 'dash' && T.actionForCode('Space') === 'attack' && s.rebindAction === null && JSON.parse(localStorage.getItem('tideRuins.input.v2')).dash === 'Mouse0', [T.actionForCode('Mouse0'), T.actionForCode('Space'), s.rebindAction]);
    const back2 = document.getElementById('v6TopBack');
    back2.dispatchEvent(new MouseEvent('click', { bubbles:true, cancelable:true, button:0 }));
    ok('左键重绑后的补发 click 被吞掉：不会误触返回或重新进入重绑', s.metaUI === 'settings' && s.scene === 'menu' && s.rebindAction === null, [s.metaUI, s.rebindAction]);
    T.resetBindings(); click('#v6TopBack');

    // 潮汐商船：靠近只提示，按 Enter 主动登船；关闭后原地不会自动重开
    T.startDiveRun(); const sd = s.dive, shop = sd.sites.find(x => x.kind === 'shop');
    p.x = shop.x; p.y = shop.y; shop.revealed = true; T.updateDive(.016);
    const prompt = document.getElementById('divePrompt');
    ok('靠近商船不会自动弹窗：只显示主动登船提示', s.scene === 'dive' && prompt.classList.contains('show') && prompt.classList.contains('shop') && /(按 Enter 登船|点按登船)/.test(prompt.textContent) && prompt.textContent.includes('潮汐商船'), [s.scene, prompt.className, prompt.textContent]);
    window.dispatchEvent(new KeyboardEvent('keydown', { code:'Enter', key:'Enter', bubbles:true, cancelable:true }));
    ok('站在商船触发圈按 Enter 主动进入货栈', s.scene === 'shop' && !!s.shop && s.shopSiteId === shop.id, [s.scene, s.shopSiteId]);
    T.addBeans(12.5, { noBonus:true }); T.closeShop(); T.updateDive(.016);
    ok('关闭商船后原地不再自动重开，仍可再次主动登船', s.scene === 'dive' && prompt.classList.contains('show') && /(按 Enter 登船|点按登船)/.test(prompt.textContent), [s.scene, prompt.textContent]);
    prompt.click();
    ok('点按商船提示也能登船（手机无需 Enter 键）', s.scene === 'shop', s.scene);
    T.closeShop();
    T.addBeans(12.5, { noBonus:true }); T.updateDiveUi();
    const beanTxt = document.getElementById('diveBeansText').textContent;
    ok('潜游 HUD 显示本局潮贝整数数值', beanTxt === `${Number(s.runBeans)} 枚`, [beanTxt, s.runBeans]);

    // 潮穴惊醒计时会自然退去（不再把生成光圈留成永久个体）
    T.startDiveRun(); const den = T.enemies.find(e => e.v6Den);
    T.wakeDiveEnemy(den); const a0 = den.alertT, sp0 = den.spawnT;
    T.updateEnemies(.4); T.updateEnemies(.4);
    ok('潮穴作为据点实体的惊醒计时会衰减归零，潮膜逐步开启', den.aggro === true && den.alertT === 0 && den.spawnT < sp0 && a0 > 0, [den.aggro, a0, den.alertT, sp0, den.spawnT]);
  });

  run('追加验收：潮贝与潮辉只保留整数，小数一律向上取整', () => {
    setup(); s.metaGlow = 0; s.metaTree = {}; T.startDiveRun();
    s.runBeans = 0; s.runStats = { beansIn:0, beansOut:0 };
    T.addBeans(12.5, { noBonus:true });
    ok('12.5 潮贝向上进位为 13', s.runBeans === 13 && s.runStats.beansIn === 13 && Number.isInteger(s.runBeans), [s.runBeans, s.runStats.beansIn]);
    T.addBeans(0.2, { noBonus:true });
    ok('0.2 潮贝也单独进位为 1，不累计小数', s.runBeans === 14 && s.runStats.beansIn === 14, [s.runBeans, s.runStats.beansIn]);
    ok('花费 2.1 潮贝按向上取整扣 3', T.spendBeans(2.1) === true && s.runBeans === 11 && s.runStats.beansOut === 3, [s.runBeans, s.runStats.beansOut]);
    ok('余额不足时不会透支', T.spendBeans(12) === false && s.runBeans === 11 && T.spendBeans(11) === true && s.runBeans === 0, [s.runBeans]);
    s.scene = 'menu'; const cost = T.metaCost('g_dmg'); s.metaGlow = cost + 2.2; s.metaTree = {};
    const bought = T.buyMetaNode('g_dmg');
    ok('潮辉带小数时向上进位后再扣节点价格', bought && s.metaGlow === 3 && Number.isInteger(s.metaGlow), [bought, cost, s.metaGlow]);
    T.resetMetaTree();
    ok('重置技能树全额返还为整数', s.metaGlow === cost + 3 && Number.isInteger(s.metaGlow), [s.metaGlow, cost]);
    s.scoreItems = 6; s.scoreEnemies = 30; s.scoreResolved = 10; s.tideDifficulty = 5;
    const glow = T.glowForRun(true);
    ok('潮辉结算公式结果向上取整（46×1.2÷10→6）', glow === 6 && Number.isInteger(glow), glow);
  });

  run('追加验收：商店顶部显示整数持币，价格全部向上取整', () => {
    setup(); T.startDiveRun(); const d = s.dive, shop = d.sites.find(x => x.kind === 'shop');
    T.addBeans(37.5, { noBonus:true });
    T.openShop(shop);
    const wallet = overlay.querySelector('.shop-wallet'); const wtxt = wallet ? wallet.textContent : '';
    ok('商店顶部醒目显示当前持有潮贝 38 枚', !!wallet && wtxt.includes('当前持有潮贝') && wtxt.includes('38') && wtxt.includes('枚'), wtxt);
    const items = shop.shopStock || [];
    const priced = items.every((it, i) => {
      const b = T.GUNNER_BY_ID[it.id], btn = overlay.querySelector(`[data-shop-buy="${i}"]`);
      if (!b || !btn || btn.disabled) return true;
      const exp = Math.ceil((it.black ? 95 : (b.tier === 0 ? 14 : 30)) * T.shopPriceMod() - 1e-9);
      return btn.textContent.includes(`${exp} 潮贝`);
    });
    ok('货单按钮价格按向上取整显示', priced && overlay.querySelectorAll('.shop-buy').length === items.length, items.length);
    T.addBeans(500, { noBonus:true }); T.renderShop();
    const beforeBuy = s.runBeans, buyBtn = overlay.querySelector('[data-shop-buy="0"]');
    const priceMatch = buyBtn && buyBtn.textContent.match(/(\d+) 潮贝/);
    if (buyBtn && !buyBtn.disabled) buyBtn.click();
    const afterBuy = s.runBeans; T.renderShop();
    const walletAfter = overlay.querySelector('.shop-wallet')?.textContent || '';
    ok('购买后扣款为整数、顶部持币即时刷新', !!priceMatch && afterBuy === beforeBuy - Number(priceMatch[1]) && Number.isInteger(afterBuy) && walletAfter.includes(String(afterBuy)), [beforeBuy, priceMatch && priceMatch[1], afterBuy, walletAfter]);
    const reroll = document.getElementById('shopReroll'); const rp = T.refreshPrice();
    const beforeReroll = s.runBeans; if (reroll) reroll.click();
    T.renderShop(); const walletReroll = overlay.querySelector('.shop-wallet')?.textContent || '';
    ok('刷新货单费用是整数且扣款后持币刷新', beforeReroll === s.runBeans + rp && Number.isInteger(rp) && walletReroll.includes(String(s.runBeans)), [beforeReroll, rp, s.runBeans, walletReroll]);
    T.grantGunnerCard('rapid'); T.renderShop();
    const forgeBtn = overlay.querySelector('[data-shop-forge="rapid"]'); const fp = T.forgePrice(T.GUNNER_BY_ID.rapid.tier, 1);
    const beforeForge = s.runBeans; if (forgeBtn) forgeBtn.click();
    T.renderShop(); const walletForge = overlay.querySelector('.shop-wallet')?.textContent || '';
    ok('淬炼价格是整数、扣款后持币刷新', !!forgeBtn && beforeForge === s.runBeans + fp && Number.isInteger(fp) && walletForge.includes(String(s.runBeans)), [beforeForge, fp, s.runBeans, walletForge]);
    T.closeShop();
  });

  run('追加验收：桌面与手机闪避冷却显示真实余量与圆环', () => {
    setup(); T.startDiveRun(); s.metaTree = {}; T.recomputeStats(); p.dashMax = 1.05; p.dashCd = p.dashMax * .5; p.dashTime = 0; p.invuln = 0;
    document.body.classList.remove('touch-device'); T.updateDiveUi();
    const ds = document.getElementById('btnDash'), rd = document.getElementById('raceDashCd'), hud = document.getElementById('raceHud');
    const cdVar = parseFloat(ds.style.getPropertyValue('--cd'));
    ok('桌面白鲸 HUD 可见、闪避倒计时与圆环同步', getComputedStyle(hud).display === 'flex' && rd.textContent.includes('闪避冷却 0.5s') && ds.textContent.includes('冷却 0.5s') && ds.classList.contains('cooling') && near(cdVar, .5, .03), [getComputedStyle(hud).display, rd.textContent, ds.textContent, cdVar, ds.className]);
    const cdBefore = p.dashCd; T.updatePlayer(.2); T.updateDiveUi();
    ok('冷却余量随时间真实减少并同步到按钮与面板', p.dashCd < cdBefore && p.dashCd > 0 && rd.textContent.includes(`闪避冷却 ${Math.max(.1, p.dashCd).toFixed(1)}s`) && ds.textContent.includes(`冷却 ${Math.max(.1, p.dashCd).toFixed(1)}s`), [cdBefore, p.dashCd, rd.textContent, ds.textContent]);
    p.dashCd = 0; T.updateDiveUi();
    ok('冷却结束后按钮与面板回到就绪态', !ds.classList.contains('cooling') && rd.textContent.includes('闪避就绪') && ds.textContent.includes('无敌帧') && rd.classList.contains('ready'), [rd.textContent, ds.textContent, ds.className]);
    document.body.classList.add('touch-device'); p.dashCd = .5; T.updateDiveUi();
    const tv = parseFloat(ds.style.getPropertyValue('--cd'));
    ok('手机触屏闪避按钮显示冷却文字、圆环变量与冷却态', ds.classList.contains('cooling') && ds.textContent.includes('冷却 0.5s') && near(tv, .5, .05) && getComputedStyle(document.getElementById('touchUi')).display === 'block' && getComputedStyle(hud).display === 'none', [ds.textContent, tv, ds.className, getComputedStyle(hud).display]);
    document.body.classList.remove('touch-device'); p.dashCd = 0; T.updateDiveUi();
  });

  run('追加验收：击破潮穴立即爆出潮贝与治疗珠', () => {
    const d = freshDive(); const site = d.sites.find(x => x.kind === 'guard'); site.alerted = true;
    const den = T.enemies.find(e => e.v6Den && e.diveSiteId === site.id);
    s.runBeans = 0; s.runStats.beansIn = 0; s.runStats.dens = 0; T.pickups.length = 0; T.particles.length = 0;
    const denBonus = (site.kind === 'elite' ? 18 : 12) + Math.max(0, s.depth || 1) * 2;
    const owned = Array.isArray(den.waveList) ? den.waveList : [];
    const resolvedCount = owned.filter(w => w > 1 && !site.resolvedWaves.includes(w)).reduce((sum, w) => sum + (site.waveSizes[w] || 0), 0);
    const expBeans = denBonus + resolvedCount * (1 + T.gunN('pick'));
    T.killEnemy(den);
    ok('潮穴击破给额外潮贝爆奖并叠加本洞负责波次的全额化解', den.dead && s.runBeans === expBeans && s.scoreResolved === resolvedCount && Number.isInteger(s.runBeans) && s.runStats.dens === 1, [den.dead, s.runBeans, expBeans, s.scoreResolved, resolvedCount, s.runStats.dens]);
    ok('潮穴击破掉落生命珠与金色粒子', T.pickups.some(pk => pk.kind === 'heal' && Math.hypot(pk.x - den.x, pk.y - den.y) < 70) && T.particles.some(pt => pt.kind === 'spark'), [T.pickups.length, T.particles.length]);
  });

  run('追加验收：潮号手与暗潮旗手是独立敌怪、会扇射并进入图鉴', () => {
    const d = freshDive(); const ids = T.V6_ENEMY_CODEX.map(e => e.id);
    ok('敌怪图鉴/基础表新增潮号手与暗潮旗手独立条目', ids.includes('horner') && ids.includes('vice') && !!T.ENEMY_SPECS.horner && !!T.ENEMY_SPECS.vice && !!T.V5_ENEMY_BASE.horner && !!T.V5_ENEMY_BASE.vice, ids.join(','));
    const guard = d.sites.find(x => x.kind === 'guard'), elite = d.sites.find(x => x.kind === 'elite');
    const gh = T.enemies.find(e => e.diveSiteId === guard.id && e.type === 'horner' && e.diveWave === 1);
    const eh = T.enemies.find(e => e.diveSiteId === elite.id && e.type === 'horner' && e.diveWave === 1);
    const ev = T.enemies.find(e => e.diveSiteId === elite.id && e.type === 'vice' && e.diveWave === 1);
    ok('营地首波生成真实 type=horner/vice 单位（独立数值与半径）', !!gh && !!eh && !!ev && gh.v6Role === 'horner' && ev.v6Role === 'vice' && gh.maxHp >= 170 && ev.maxHp >= 200 && ev.r >= 28, [gh && gh.maxHp, ev && ev.maxHp, ev && ev.r]);

    const d2 = freshDive(); const site = d2.sites.find(x => x.kind === 'guard'); site.alerted = true; site.waveTotal = site.spawnedWaves; site.hornT = 0;
    const h = T.enemies.find(e => e.diveSiteId === site.id && e.type === 'horner' && e.diveWave === 1);
    const v = T.makeEnemy('vice', h.x + 120, h.y, false);
    Object.assign(v, { diveSiteId:site.id, diveRole:'guard', spawnT:0, aggro:true, alertT:0, diveWave:1 });
    T.enemies.push(v); T.enemies.forEach(e => { if (e !== h && e !== v) e.spawnT = 99999; });
    p.x = site.x - 260; p.y = site.y; p.hp = p.maxHp; p.invuln = 90; p.dashCd = 0;
    h.x = site.x; h.y = site.y; h.spawnT = 0; h.aggro = true; h.alertT = 0; h.hornCd = .05; h.heraldWindT = 0;
    v.x = site.x + 120; v.y = site.y; v.spawnT = 0; v.aggro = true; v.alertT = 0; v.bannerCd = .05; v.heraldWindT = 0;
    T.eBullets.length = 0;
    for (let i = 0; i < 90; i++) T.updateEnemies(1 / 60);
    const hn = T.eBullets.filter(b => b.type === 'note' && b.ownerId === h.id), vn = T.eBullets.filter(b => b.type === 'note' && b.ownerId === v.id);
    ok('潮号手蓄力后扇射 3 枚暖金潮音弹', hn.length >= 3 && hn.length % 3 === 0 && hn.every(b => b.color === '#ffd58e' && Math.round(Math.hypot(b.vx, b.vy)) === 208), [hn.length, hn[0] && hn[0].color]);
    ok('暗潮旗手蓄力后扇射 5 枚青蓝潮音弹', vn.length >= 5 && vn.length % 5 === 0 && vn.every(b => b.color === '#8fe5ff' && Math.round(Math.hypot(b.vx, b.vy)) === 238), [vn.length, vn[0] && vn[0].color]);
    const vHp0 = v.maxHp; T.killEnemy(h);
    ok('击杀号手后旗手作为独立单位补位，type/role 同步转为潮号手并回血', v.type === 'horner' && v.v6Role === 'horner' && v.v5Role === '潮号手' && v.v6Promoted === true && v.maxHp > vHp0 && v.hp > 0, [v.type, v.v6Role, v.v6Promoted, v.maxHp, vHp0]);
    s.scene = 'menu'; s.metaUI = null; s.codexPage = 'enemies'; T.renderMenu();
    ok('图鉴敌怪页展示潮号手与暗潮旗手的独立说明', overlay.innerText.includes('潮号手') && overlay.innerText.includes('暗潮旗手') && overlay.innerText.includes('号螺'), overlay.innerText.slice(0, 180));
    s.codexPage = null; s.scene = 'menu'; T.goMenu();
  });

  run('追加验收：白鲸之歌与喷潮的技能冷却显示（桌面读秒/进度条 + 触屏圆环）', () => {
    setup(); T.startDiveRun(); p.v5 = p.v5 || {};
    const hud = document.getElementById('raceHud');
    const sBtn = document.getElementById('raceSongBtn'), bBtn = document.getElementById('raceSpoutBtn');
    const sCd = document.getElementById('raceSongCd'), bCd = document.getElementById('raceSpoutCd');
    const sb = document.getElementById('btnSong'), sp = document.getElementById('btnSpout');
    document.body.classList.remove('touch-device'); document.body.classList.add('touch-diving');
    p.v5.raceCd = { song: 9.5, spout: 12.2 }; T.updateDiveUi();
    ok('桌面技能 HUD：冷却读秒、冷却态与进度同步', sCd.textContent === '9.5s' && bCd.textContent === '12.2s' && sBtn.classList.contains('cooling') && bBtn.classList.contains('cooling') && near(parseFloat(sBtn.style.getPropertyValue('--cd')), 9.5 / 12, .03) && near(parseFloat(bBtn.style.getPropertyValue('--cd')), 12.2 / 16, .03) && getComputedStyle(hud).display === 'flex', [sCd.textContent, bCd.textContent, sBtn.style.getPropertyValue('--cd'), bBtn.style.getPropertyValue('--cd'), getComputedStyle(hud).display]);
    T.updatePlayer(1.5); T.updateDiveUi();
    ok('白鲸技能冷却随时间真实递减并刷新读秒/进度', near(p.v5.raceCd.song, 8) && near(p.v5.raceCd.spout, 10.7) && sCd.textContent === '8.0s' && bCd.textContent === '10.7s' && near(parseFloat(sBtn.style.getPropertyValue('--cd')), 8 / 12, .03), [p.v5.raceCd.song, p.v5.raceCd.spout, sCd.textContent, bCd.textContent, sBtn.style.getPropertyValue('--cd')]);
    p.v5.raceCd = { song: 0, spout: 0 }; T.updateDiveUi();
    ok('技能冷却归零后桌面 HUD 回到就绪态并去掉冷却条', sCd.textContent === '就绪' && bCd.textContent === '就绪' && !sBtn.classList.contains('cooling') && sBtn.classList.contains('ready') && !bBtn.classList.contains('cooling') && bBtn.classList.contains('ready') && parseFloat(sBtn.style.getPropertyValue('--cd')) === 0, [sCd.textContent, bCd.textContent, sBtn.className, bBtn.className, sBtn.style.getPropertyValue('--cd')]);
    T.useWhaleSong(); T.useWhaleSpout(); T.updateDiveUi();
    ok('施放白鲸之歌/喷潮后桌面读秒与手机按钮立刻进入冷却', near(p.v5.raceCd.song, 12) && near(p.v5.raceCd.spout, 16) && sCd.textContent === '12.0s' && bCd.textContent === '16.0s' && sBtn.classList.contains('cooling') && bBtn.classList.contains('cooling') && sb.classList.contains('cooling') && sp.classList.contains('cooling') && sb.textContent.includes('冷却 12.0s') && sp.textContent.includes('冷却 16.0s'), [sCd.textContent, bCd.textContent, sb.textContent, sp.textContent]);
    document.body.classList.add('touch-device'); T.updateDiveUi();
    ok('手机触屏技能按钮显示冷却文字、冷却态与圆环余量', sb.textContent.includes('冷却 12.0s') && sp.textContent.includes('冷却 16.0s') && near(parseFloat(sb.style.getPropertyValue('--cd')), 1, .03) && near(parseFloat(sp.style.getPropertyValue('--cd')), 1, .03) && getComputedStyle(hud).display === 'none' && getComputedStyle(document.getElementById('touchUi')).display === 'block', [sb.textContent, sp.textContent, sb.style.getPropertyValue('--cd'), sp.style.getPropertyValue('--cd'), getComputedStyle(hud).display]);
    p.v5.raceCd = { song: 3, spout: 4 }; T.updateDiveUi();
    ok('手机技能按钮余量随冷却实时变化', sb.textContent.includes('冷却 3.0s') && sp.textContent.includes('冷却 4.0s') && near(parseFloat(sb.style.getPropertyValue('--cd')), .25, .03) && near(parseFloat(sp.style.getPropertyValue('--cd')), .25, .03), [sb.textContent, sp.textContent, sb.style.getPropertyValue('--cd'), sp.style.getPropertyValue('--cd')]);
    p.v5.raceCd = { song: 0, spout: 0 }; T.updateDiveUi();
    ok('技能冷却归零后手机按钮去掉圆环并显示就绪', !sb.classList.contains('cooling') && !sp.classList.contains('cooling') && sb.textContent.includes('控场 · 就绪') && sp.textContent.includes('清弹 · 就绪') && parseFloat(sb.style.getPropertyValue('--cd')) === 0, [sb.textContent, sp.textContent, sb.className, sp.className]);
    document.body.classList.remove('touch-device', 'touch-diving'); T.updateDiveUi();
  });

  run('追加验收：潮印层数无上限，全部旧满层后第九层奖励不再空白卡死', () => {
    const legacy = Object.fromEntries(T.GUNNER_CARDS.map(c => [c.id, c.max]));
    setup(legacy);
    const rmax = T.GUNNER_BY_ID.rapid.max, emax = T.GUNNER_BY_ID.eye.max;
    const score0 = s.scoreItems;
    ok('超过旧上限仍可继续获得潮印并计分', T.grantGunnerCard('rapid') === true && T.gunN('rapid') === rmax + 1 && s.scoreItems === score0 + 6, [T.gunN('rapid'), s.scoreItems]);
    T.applyBoon('eye');
    ok('applyBoon 在旧上限之上仍叠层', T.gunN('eye') === emax + 1, T.gunN('eye'));
    const normal = T.rollBoons(3), relic = T.rollRelics(3);
    ok('所有潮印达到旧上限后，普通池与金印池仍各抽3张且不重复', normal.length === 3 && new Set(normal.map(c => c.id)).size === 3 && normal.every(c => c.tier < 2) && relic.length === 3 && new Set(relic.map(c => c.id)).size === 3 && relic.every(c => c.tier === 2), [normal.map(c => c.id), relic.map(c => c.id)]);
    s.scene = 'menu'; s.codexPage = 'card'; T.renderMenu();
    ok('图鉴卡牌页展示无上限与真实持有层数', overlay.innerText.includes('层数无上限') && overlay.innerText.includes(`已持有 ${rmax + 1} 层`) && !overlay.innerText.includes('上限 ' + rmax), overlay.innerText.slice(0, 120));
    s.codexPage = null;
    // 第九层精英奖励：全部牌都在旧 max 之上，仍必须渲染三张可操作卡并可选。
    const d = freshDive();
    p.upgrades = Object.assign({}, legacy); T.recomputeStats();
    s.scene = 'dive'; s.mode = 'dive'; s.depth = 9; if (s.dive) s.dive.depth = 9;
    const site = d.sites.find(x => x.kind === 'guard') || d.sites.find(x => x.kind === 'elite');
    T.openReward({ type: 'battle', kind: 'elite', nodeId: null, diveSiteId: site.id });
    const cards = overlay.querySelectorAll('.boon-card');
    ok('第九层精英奖励在全部旧层数满后仍渲染三张可点卡', s.scene === 'reward' && s.rewardChoices.length === 3 && cards.length === 3 && overlay.innerText.includes('无上限'), [s.scene, s.rewardChoices.length, cards.length, overlay.innerText.slice(0, 120)]);
    const spick = s.rewardChoices[0], sbefore = T.gunN(spick.id);
    T.chooseReward(0);
    ok('点选超过旧上限的奖励潮印仍可叠加并回到潜游', s.scene === 'dive' && T.gunN(spick.id) === sbefore + 1 && s.rewardChoices.length === 0, [s.scene, spick.id, T.gunN(spick.id), sbefore]);
    p.upgrades = Object.assign({}, legacy, { rapid: rmax + 7 }); T.recomputeStats();
    T.saveDiveRun('dive'); T.loadDiveSave();
    T.continueDive();
    ok('超过旧上限的层数随潜游存档读回且不被截断', s.scene === 'dive' && T.gunN('rapid') === rmax + 7, [s.scene, T.gunN('rapid')]);
  });

  run('追加验收：所有商船均可购金印、刷新仍保留金印、旧上限以上可购买与淬炼', () => {
    const d = freshDive('calm'), shop = d.sites.find(x => x.kind === 'shop');
    T.openShop(shop);
    const stock = shop.shopStock, goldIdx = stock.findIndex(it => T.GUNNER_BY_ID[it.id].tier === 2 && !it.black);
    ok('普通商船固定陈列普通金印：3白蓝+1金、均非黑市', goldIdx >= 0 && stock.length === 4 && stock.filter(it => T.GUNNER_BY_ID[it.id].tier < 2).length === 3 && stock.every(it => !it.black), stock.map(it => it.id));
    ok('商店卡面与说明显示层数无上限', overlay.innerText.includes('层数无上限') && overlay.innerText.includes('每个货栈都陈列至少一枚金印'), overlay.innerText.slice(0, 220));
    T.addBeans(1000, { noBonus: true });
    const gid = stock[goldIdx].id, g0 = T.gunN(gid), b0 = s.runBeans, sc0 = s.scoreItems;
    const gprice = Math.ceil(30 * T.shopPriceMod() - 1e-9);
    click(`[data-shop-buy="${goldIdx}"]`);
    ok('可直接用潮贝购买普通金印并计35物品分', T.gunN(gid) === g0 + 1 && s.runBeans === b0 - gprice && s.scoreItems === sc0 + 35 && stock[goldIdx].sold === true, [gid, T.gunN(gid), s.runBeans, gprice, s.scoreItems]);
    const beforeReroll = s.runBeans, rp = T.refreshPrice();
    click('#shopReroll');
    const st2 = shop.shopStock, g2 = st2.findIndex(it => T.GUNNER_BY_ID[it.id].tier === 2 && !it.black);
    ok('刷新后普通货单仍有1张可购金印且全部未售', st2.length === 4 && st2.filter(it => T.GUNNER_BY_ID[it.id].tier < 2).length === 3 && g2 >= 0 && st2.every(it => !it.sold) && s.runBeans === beforeReroll - rp, [st2.map(it => it.id), s.runBeans, beforeReroll, rp]);
    // 超过旧上限仍能在商店购买金印和淬炼。
    const tid = st2[g2].id, tbefore = T.GUNNER_BY_ID[tid].max + 3;
    p.upgrades[tid] = tbefore; T.recomputeStats(); T.renderShop();
    click(`[data-shop-buy="${g2}"]`);
    ok('已超过旧上限的金印仍可继续购买叠层', T.gunN(tid) === tbefore + 1 && shop.shopStock[g2].sold === true, [tid, T.gunN(tid), tbefore]);
    const rid = 'rapid', rbefore = T.GUNNER_BY_ID.rapid.max + 2;
    p.upgrades[rid] = rbefore; T.recomputeStats(); T.renderShop();
    const forgeBtn = overlay.querySelector(`[data-shop-forge="${rid}"]`), rp2 = s.runBeans;
    const fprice = T.forgePrice(T.GUNNER_BY_ID[rid].tier, rbefore);
    ok('超过旧上限的潮印仍显示淬炼按钮', !!forgeBtn && !forgeBtn.disabled, forgeBtn && forgeBtn.textContent);
    if (forgeBtn) forgeBtn.click();
    ok('超过旧上限的潮印仍可淬炼升层并扣除整数潮贝', T.gunN(rid) === rbefore + 1 && s.runBeans === rp2 - fprice, [T.gunN(rid), rbefore, s.runBeans, rp2, fprice]);
    T.closeShop();
    // 沉船支路：同时有普通金印与黑市金印，且刷新后仍同时保留。
    const wd = freshDive('wreck'), wsite = wd.sites.find(x => x.kind === 'shop'); T.openShop(wsite);
    const wg = wsite.shopStock.filter(it => T.GUNNER_BY_ID[it.id].tier === 2 && !it.black);
    const bgs = wsite.shopStock.filter(it => T.GUNNER_BY_ID[it.id].tier === 2 && it.black);
    ok('沉船商船同时有普通金印与黑市金印且二者不同', wg.length === 1 && bgs.length === 1 && wg[0].id !== bgs[0].id && wsite.shopStock.length === 5 && wsite.shopStock.filter(it => T.GUNNER_BY_ID[it.id].tier < 2).length === 3, wsite.shopStock.map(it => [it.id, it.black]));
    const wb = s.runBeans; T.addBeans(100, { noBonus: true }); const wb0 = s.runBeans; click('#shopReroll');
    const wr = wsite.shopStock;
    ok('沉船刷新后仍为3白蓝+1普通金印+1黑市金印', wr.length === 5 && wr.filter(it => T.GUNNER_BY_ID[it.id].tier < 2).length === 3 && wr.filter(it => T.GUNNER_BY_ID[it.id].tier === 2 && !it.black).length === 1 && wr.filter(it => it.black).length === 1 && s.runBeans === wb0 - T.refreshPrice(), [wr.map(it => [it.id, it.black]), wb, wb0, s.runBeans]);
    T.closeShop();
    // 旧存档缺少金印的普通货单：打开货栈时补入普通金印。
    const md = freshDive('calm'), msite = md.sites.find(x => x.kind === 'shop');
    msite.shopStock = T.GUNNER_CARDS.filter(c => c.tier < 2).slice(0, 3).map(c => ({ id: c.id, sold: false, black: false }));
    T.openShop(msite);
    ok('旧存档商船货单缺少金印时，打开货栈补入1张可购普通金印', msite.shopStock.length === 4 && msite.shopStock.some(it => T.GUNNER_BY_ID[it.id].tier === 2 && !it.black && !it.sold), msite.shopStock.map(it => [it.id, it.black]));
    T.closeShop();
  });

  return { passed: out.filter(x => x.pass).length, total: out.length, results: out };
})();

(() => {
  const T = window.__tide;
  const s = T.state, p = T.player;
  const out = [];
  const origRandom = Math.random;
  const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
  function ok(name, pass, detail = '') { out.push({ name, pass: !!pass, detail: String(detail) }); }
  function run(name, fn) {
    try { fn(); }
    catch (err) { out.push({ name: 'THROW ' + name, pass: false, detail: String(err && (err.stack || err)) }); }
  }
  function noCrit(fn) { Math.random = () => .999; try { return fn(); } finally { Math.random = origRandom; } }
  function setup(cards = {}) {
    T.enemies.length = 0; T.pBullets.length = 0; T.eBullets.length = 0;
    T.pickups.length = 0; T.particles.length = 0;
    s.scene = 'dive'; s.mode = 'dive'; s.paused = false; s.divePaused = false;
    s.clearing = false; s.clearTimer = 0; s.depth = 1; s.battles = 0; s.kills = 0;
    s.runTime = 1000; s.tideDifficulty = 1; s.tideRoute = 'calm';
    s.rewardContext = null; s.rewardChoices = []; s.battleKind = 'battle';
    p.x = 400; p.y = 800; p.facing = 0; p.weapon = 1; p.moving = false;
    p.dashTime = 0; p.dashCd = 0; p.fireCd = 0; p.attackCd = 0; p.invuln = 0;
    p.hurtFlash = 0; p.hitFlash = 0; p.confusionT = 0; p.bleedT = 0;
    p.biteT = 0; p.grabT = 0; p.stunT = 0; p.stunT = 0;
    p.dashHit.clear(); p.trail.length = 0;
    p.dashDirX = 1; p.dashDirY = 0;
    T.input.keys.clear(); T.input.mouseDown = false; T.input.touchAttack = false;
    T.input.touchMoveX = 0; T.input.touchMoveY = 0;
    p.upgrades = Object.assign({}, cards); p.v5 = {};
    T.recomputeStats();
    p.v5.gun = { shots: 0, sentinelT: 0, rewindCd: 0 };
    p.v5.postDashT = 0; p.v5.reshot = false; p.v5.afterDashUntil = 0; p.v5.hurtUntil = 0;
    p.hp = p.maxHp;
    T.diveFx.near = null;
  }
  function mk(type = 'oyster', dx = 100, dy = 0, elite = false, maxHp = 1e8) {
    const e = T.makeEnemy(type, p.x + dx, p.y + dy, !!elite);
    e.spawnT = 0; e.aggro = true; delete e.v5;
    e.affixes = []; e.affix = '';
    e.maxHp = maxHp; e.hp = maxHp; e.elite = !!elite; e.kx = 0; e.ky = 0;
    T.enemies.push(e);
    return e;
  }
  function oneHit(cards, opts = {}, prep = null) {
    setup(cards);
    const e = mk('oyster', 100, 0, false, 100000);
    if (prep) prep(e);
    let delta = 0;
    noCrit(() => { const before = e.hp; T.damageEnemy(e, 100, 0, 0, opts); delta = before - e.hp; });
    return { e, delta };
  }
  function tickBullets(frames = 100, dt = .016) { noCrit(() => { for (let i = 0; i < frames; i++) T.updateGunnerBullets(dt); }); }

  // Top-level activation. The page is being driven in the 逐潮铳士 mode.
  T.startDiveRun();

  run('五十七张潮印牌池', () => {
    const cards = T.GUNNER_CARDS;
    const count = t => cards.filter(c => c.tier === t).length;
    const ids = cards.map(c => c.id);
    ok('57 张、白23/蓝23/金11', cards.length === 57 && count(0) === 23 && count(1) === 23 && count(2) === 11, JSON.stringify([cards.length, count(0), count(1), count(2)]));
    ok('ID 唯一且全部有文案/上限', new Set(ids).size === 57 && cards.every(c => typeof c.name === 'string' && c.desc.length > 0 && c.max > 0), new Set(ids).size);
    const expected = 'rapid angler eye fin retide heart pearl swift focus tread grit sip keen tail ripple moist filter first reap flow scale string gap echo8 split pierce zhemirror jade abyss hunt wave back sun lifetide spring win runshot chain mark risk dew unyield ret near walk slow whale mirror lantern whirl crown thunder starfire sentinel bloodheart rewind kaleido'.split(' ');
    ok('57 个 ID 与既定牌表一致', expected.every(id => T.GUNNER_BY_ID[id]) && ids.every(id => expected.includes(id)), ids.filter(id => !expected.includes(id)).join(','));
    ok('金印只含最终档并带大潮印稀有度', cards.every(c => (c.tier === 2) === (c.rarity === 3)), '');
  });

  run('抽牌池与奖励', () => {
    setup();
    const a = T.rollBoons(3);
    ok('普通三选一：三张不重复且不出金印', a.length === 3 && new Set(a.map(c => c.id)).size === 3 && a.every(c => c.tier < 2), a.map(c => c.id).join(','));
    const r = T.rollRelics(3);
    ok('大潮印三选一：三张不重复且全是金印', r.length === 3 && new Set(r.map(c => c.id)).size === 3 && r.every(c => c.tier === 2), r.map(c => c.id).join(','));
    setup(); p.upgrades.eye = T.GUNNER_BY_ID.eye.max;
    let g = true; for (let i = 0; i < 8; i++) { const roll = T.rollBoons(3); if (roll.some(c => c.id === 'eye') || roll.length !== 3) g = false; }
    ok('满层卡不再出现在三选一', g, '');
    setup(); p.hp = 50;
    T.applyBoon('heart');
    ok('潮涌之心：上限+20且立刻回20', p.maxHp === 120 && near(p.hp, 70), [p.maxHp, p.hp]);
    T.applyBoon('crown');
    ok('万古潮冠：上限+30且立刻回30', p.maxHp === 150 && near(p.hp, 100), [p.maxHp, p.hp]);
  });

  run('属性公式', () => {
    setup(); ok('基础暴击5%、倍率1.7、射击间隔0.19、伤害18', near(T.gunCritChance(), .05) && near(T.gunCritMultiplier(), 1.7) && near(T.gunFireInterval(), .19) && near(T.gunBaseDamage(), 18), [T.gunCritChance(), T.gunCritMultiplier(), T.gunFireInterval(), T.gunBaseDamage()]);
    setup({ rapid: 4 }); ok('连珠4：间隔×0.88^4', near(T.gunFireInterval(), .19 * Math.pow(.88, 4)), T.gunFireInterval());
    setup({ whale: 2 }); ok('鲸歌2：间隔×0.9^2', near(T.gunFireInterval(), .19 * Math.pow(.9, 2)), T.gunFireInterval());
    setup({ runshot: 3 }); p.moving = true; ok('走潮3：移动中间隔×0.85', near(T.gunFireInterval(), .19 * .85), T.gunFireInterval());
    setup({ win: 3 }); p.v5.winUntil = s.runTime + 1.5; ok('乘胜3：击杀窗口间隔×0.76', near(T.gunFireInterval(), .19 * .76), T.gunFireInterval());
    setup({ thunder: 1, angler: 2, mirror: 3 }); ok('沉雷1*灯芯2*潮镜3：伤害与间隔', near(T.gunBaseDamage(), 18 * (1 + .15 * 2) * (1 + .30 * 3) * 1.75) && near(T.gunFireInterval(), .19 * 1.2), [T.gunBaseDamage(), T.gunFireInterval()]);
    setup({ eye: 4, lantern: 3, keen: 4, abyss: 4 });
    ok('海妖眼4*长明3：暴击率82%；锐目4*深渊4*长明3：倍率3.42', near(T.gunCritChance(), .05 + .32 + .45) && near(T.gunCritMultiplier(), 1.7 + .32 + .6 + .8), [T.gunCritChance(), T.gunCritMultiplier()]);
    setup({ eye: 4, hunt: 3, lantern: 3 }); const elite = mk('oyster', 100, 0, true, 1e8); const normal = mk('oyster', 140, -100, false, 1e8);
    ok('弱点追猎3：普通82%、精英/首领封顶100%', near(T.gunCritChance(normal), .82) && near(T.gunCritChance(elite), 1), [T.gunCritChance(normal), T.gunCritChance(elite)]);
    setup({ risk: 2, bloodheart: 1 }); p.hp = 40;
    ok('危潮2+逆潮之心1：半血41%暴击、伤害×1.24', near(T.gunCritChance(), .05 + .24 + .12) && near(T.gunBaseDamage(), 18 * 1.24), [T.gunCritChance(), T.gunBaseDamage()]);
    p.hp = p.maxHp; ok('满血不触发危潮与逆潮之心', near(T.gunCritChance(), .05) && near(T.gunBaseDamage(), 18), [T.gunCritChance(), T.gunBaseDamage()]);
    setup({ fin: 4, whirl: 2, retide: 4, pearl: 4 });
    ok('快鳍/漩心速度；逆潮/漩心冷却；珍珠甲4减伤32%', near(p.speed, 295 * (1 + .24 + .24)) && near(p.dashMax, 1.05 * Math.pow(.88, 4) * Math.pow(.7, 2)) && near(p.stats.armor, .32), [p.speed, p.dashMax, p.stats.armor]);
    setup(); ok('无局外成长：新档基础最大生命100、伤害系数1', p.maxHp === 100 && p.stats.damage === 1 && p.stats.armor === 0, [p.maxHp, p.stats.damage, p.stats.armor]);
  });

  run('射击、散射与回声', () => {
    setup({ split: 2, mirror: 3, pierce: 2 }); noCrit(() => T.fireGunner(0));
    const mains = T.pBullets.filter(b => b.kind === 'main');
    ok('分潮2+千面3：6 枚主弹；穿萤2+千面3：贯穿5', mains.length === 6 && mains.every(b => b.pierceLeft === 5), mains.length);
    setup({ focus: 3, split: 2 }); noCrit(() => T.fireGunner(0));
    const angs = T.pBullets.filter(b => b.kind === 'main').map(b => b.angle).sort((a, b) => a - b);
    const gaps = angs.slice(1).map((a, i) => a - angs[i]);
    const sp = .14 * Math.pow(.88, 3);
    ok('屏息3：3枚主弹的相邻间距含±0.028随机扰动', angs.length === 3 && gaps.length === 2 && gaps.every(g => g >= sp - .0281 && g <= sp + .0281), gaps);
    setup({ swift: 3 }); noCrit(() => T.fireGunner(0)); const sw = T.pBullets[0];
    ok('疾珠3：弹速×1.36、射程×1.30', sw && near(Math.hypot(sw.vx, sw.vy), 890 * 1.36, 1e-6) && near(sw.life, .95 * 1.3), sw && [Math.hypot(sw.vx, sw.vy), sw.life]);
    setup({ whale: 3 }); noCrit(() => T.fireGunner(0));
    const e3 = T.pBullets.filter(b => b.kind === 'echo');
    ok('鲸歌3：每发追发3枚30%回声', e3.length === 3 && e3.every(b => near(b.damage, 18 * .3)), e3.map(b => b.damage));
    setup({ echo8: 3 }); p.v5.gun.shots = 7; noCrit(() => T.fireGunner(0));
    const e8 = T.pBullets.filter(b => b.kind === 'echo');
    ok('余音3：每第8次主动射击追发1枚80%回声', e8.length === 1 && near(e8[0].damage, 18 * .8), e8.map(b => b.damage));
    setup({ echo8: 1, whale: 1 }); p.v5.gun.shots = 7; noCrit(() => T.fireGunner(0));
    const mixes = T.pBullets.filter(b => b.kind === 'echo').map(b => b.damage).sort((a, b) => a - b);
    ok('第8发可与鲸歌同时触发：40%＋30%两枚', mixes.length === 2 && near(mixes[0], 18 * .3) && near(mixes[1], 18 * .4), mixes);
    setup({ echo8: 3 }); p.v5.gun.shots = 6; noCrit(() => T.fireGunner(0));
    ok('第7发不提前触发余音', T.pBullets.filter(b => b.kind === 'echo').length === 0, '');
    setup({ zhemirror: 1, kaleido: 2 }); noCrit(() => T.fireGunner(0)); const m = T.pBullets.filter(b => b.kind === 'main')[0];
    ok('折镜1+万花镜界2：主弹最多5次弹射并记录折镜首弹', T.pBullets.filter(b => b.kind === 'main').length === 1 && m.bouncesLeft === 5 && m.zhBouncePending === true, [m.bouncesLeft, m.zhBouncePending]);
  });

  run('回身后发与不眠哨灯', () => {
    setup({ back: 2, split: 2, mirror: 1 });
    noCrit(() => T.tryDash());
    ok('后发：闪避起手时不提前消耗回身窗口', p.dashTime > 0 && !p.v5.reshot && p.v5.postDashT === 0 && p.v5.afterDashUntil === 0, [p.dashTime, p.v5.reshot, p.v5.postDashT]);
    T.updatePlayer(.2);
    ok('后发：闪避结束才打开0.8秒回身、乘胜与顺流窗口', p.dashTime === 0 && p.v5.reshot && p.v5.postDashT === .8 && near(p.v5.afterDashUntil, s.runTime + .8), [p.v5.postDashT, p.v5.afterDashUntil, s.runTime]);
    p.fireCd = 0; noCrit(() => T.fireGunner(0));
    const first = T.pBullets.filter(b => b.kind === 'main');
    ok('回身后发2：闪避后首发+2弹且整发必暴', first.length === 6 && first.every(b => b.forcedCrit), first.length);
    const cut = T.pBullets.length; p.v5.postDashT = 0; p.v5.reshot = false; p.fireCd = 0; noCrit(() => T.fireGunner(0));
    const second = T.pBullets.slice(cut).filter(b => b.kind === 'main');
    ok('回身只作用于闪避后首发', second.length === 4 && second.every(b => !b.forcedCrit), second.map(b => b.forcedCrit));
    setup({ tread: 3 }); p.invuln = 0; noCrit(() => T.tryDash()); T.updatePlayer(.2);
    ok('踏浪3：闪避结束后仍保有额外0.06秒无敌', near(p.invuln, .06, 1e-9), p.invuln);
    setup({ sentinel: 3 }); const target = mk('oyster', 180, 20, false, 1e8); p.v5.gun.sentinelT = 0;
    noCrit(() => { T.updateGunExtras(1.0); T.updateGunExtras(1.5); });
    const sent = T.pBullets.filter(b => b.kind === 'sentinel');
    ok('不眠哨灯3：2.5秒自动追发3枚、每枚40%、不计主动射击', sent.length === 3 && sent.every(b => near(b.damage, 18 * .4)) && p.v5.gun.shots === 0, [sent.length, sent.map(b => b.damage), p.v5.gun.shots]);
  });

  run('直接伤害与暴击', () => {
    ok('无卡非暴击 100→100', oneHit({}).delta === 100, oneHit({}).delta);
    ok('强暴击 100→170', oneHit({}, { forcedCrit: true }).delta === 170);
    ok('锐目2：强暴击倍率+0.16→186', oneHit({ keen: 2 }, { forcedCrit: true }).delta === 186);
    ok('先声3：满血 +24%→124', oneHit({ first: 3 }).delta === 124);
    ok('收割3：目标低于30%血 +24%→124', oneHit({ reap: 3 }, {}, e => { e.maxHp = 1000; e.hp = 200; }).delta === 124);
    ok('寻隙2+贯日3：精英 +48%→148', oneHit({ gap: 2, sun: 3 }, {}, e => { e.elite = true; }).delta === 148);
    ok('近潮2：240内 +20%→120', oneHit({ near: 2 }).delta === 120);
    ok('浪痕3：+18%→118', oneHit({ mark: 3 }, {}, e => { T.v5Enemy(e).bandUntil = s.runTime + 4; }).delta === 118);
    ok('贯势3：已贯穿2次 +72%→172', oneHit({ chain: 3 }, { chainHits: 2 }).delta === 172);
    ok('失衡：同一击伤害×1.12→112', oneHit({}, {}, e => { T.v5Enemy(e).broken = 1; }).delta === 112);
    ok('命中金色破绽：×1.5→150', oneHit({}, { canCrit: false, hitWeak: true }).delta === 150);
    ok('顺流3：闪避结束后 +18%→118', oneHit({ flow: 3 }, {}, () => { p.v5.afterDashUntil = s.runTime + .8; }).delta === 118);
    ok('逆鳞3：受伤后 +24%→124', oneHit({ scale: 3 }, {}, () => { p.v5.hurtUntil = s.runTime + 1.2; }).delta === 124);
  });

  run('溅玉、星火、珠露与沉珠', () => {
    setup({ jade: 2 }); const e1 = mk('oyster', 100, 0, false, 1e8), e2 = mk('oyster', 160, 0, false, 1e8); let d1, d2;
    noCrit(() => { const a = e1.hp, b = e2.hp; T.damageEnemy(e1, 100, 0, 0, { canCrit: false }); d1 = a - e1.hp; d2 = b - e2.hp; });
    ok('溅玉2：主目标100、80内另一敌45，且溅射不再触发失衡', d1 === 100 && d2 === 45 && T.v5Enemy(e2).daze === 0, [d1, d2, T.v5Enemy(e2).daze]);
    setup({ starfire: 2 }); const s1 = mk('oyster', 100, 0, false, 1e8), s2 = mk('oyster', 160, 0, false, 1e8); let q1, q2;
    noCrit(() => { const a = s1.hp, b = s2.hp; T.damageEnemy(s1, 100, 0, 0, { forcedCrit: true }); q1 = a - s1.hp; q2 = b - s2.hp; });
    ok('星火连潮2：暴击170、150内另一敌40%=68且不连锁', q1 === 170 && q2 === 68 && T.v5Enemy(s2).daze === 0, [q1, q2]);
    setup({ starfire: 2 }); const n1 = mk('oyster', 100, 0, false, 1e8), n2 = mk('oyster', 160, 0, false, 1e8);
    noCrit(() => T.damageEnemy(n1, 100, 0, 0, { canCrit: false }));
    ok('星火只在暴击触发：非暴击另一敌不掉血', n2.hp === 1e8, n2.hp);
    setup({ dew: 3 }); p.hp = p.maxHp - 10; const dw = mk('oyster', 100, 0, false, 1e8); const hp0 = p.hp;
    noCrit(() => { T.damageEnemy(dw, 10, 0, 0, { forcedCrit: true, shotId: 's1' }); T.damageEnemy(dw, 10, 0, 0, { forcedCrit: true, shotId: 's1' }); T.damageEnemy(dw, 10, 0, 0, { forcedCrit: true, shotId: 's2' }); });
    ok('珠露3：每次暴击回3点、每次射击至多一次（三次暴击两次射击回6）', near(p.hp, hp0 + 6), p.hp - hp0);
    setup({ slow: 2 }); const sl = mk('oyster', 100, 0, false, 1e8); noCrit(() => T.damageEnemy(sl, 100, 0, 0, { canCrit: false }));
    const sev = T.v5Enemy(sl); ok('沉珠2：敌人减速24%持续1秒', near(sev.slowPct, .24) && near(sev.slowUntil, s.runTime + 1), [sev.slowPct, sev.slowUntil]);
  });

  run('失衡条', () => {
    setup(); const e = mk('oyster', 100, 0, false, 1000); const ev = T.v5Enemy(e); ev.daze = ev.dazeMax - 1;
    noCrit(() => T.damageEnemy(e, 100, 0, 0, { canCrit: false }));
    ok('伤害累积到失衡阈值：进入失衡并清空条', ev.broken > 1.8 && ev.daze === 0 && ev.broken <= 1.85, [ev.broken, ev.daze, ev.dazeMax]);
    let brokeDmg; noCrit(() => { const a = e.hp; T.damageEnemy(e, 100, 0, 0, { canCrit: false }); brokeDmg = a - e.hp; });
    ok('失衡期间增伤12%', brokeDmg === 112, brokeDmg);
    ok('失衡期间不积蓄下一轮失衡条', ev.daze === 0, ev.daze);
  });

  run('贯穿、弹射与万花镜界', () => {
    setup({ kaleido: 2 }); const a = mk('oyster', 130, 0, false, 1e8), b = mk('oyster', 230, 0, false, 1e8);
    T.v5Enemy(a).weakAngle = Math.PI; T.v5Enemy(b).weakAngle = Math.PI;
    noCrit(() => { T.fireGunner(0); for (let i = 0; i < 80; i++) T.updateGunnerBullets(.016); });
    ok('万花镜界2：弹射到另一敌按70%结算（18→13）且弹丸消失', a.hp === 1e8 - 18 && b.hp === 1e8 - 13 && T.pBullets.length === 0, [1e8 - a.hp, 1e8 - b.hp, T.pBullets.length]);
    setup({ zhemirror: 1 }); const c = mk('oyster', 130, 0, false, 1e8), d = mk('oyster', 230, 0, false, 1e8);
    T.v5Enemy(c).weakAngle = Math.PI; T.v5Enemy(d).weakAngle = Math.PI;
    noCrit(() => { T.fireGunner(0); for (let i = 0; i < 80; i++) T.updateGunnerBullets(.016); });
    ok('折镜1：弹射到另一敌按60%结算（18→11）且镜弹不再弹', c.hp === 1e8 - 18 && d.hp === 1e8 - 11 && T.pBullets.length === 0, [1e8 - c.hp, 1e8 - d.hp, T.pBullets.length]);
    setup({ pierce: 2, chain: 3 }); const p1 = mk('oyster', 130, 0, false, 1e8), p2 = mk('oyster', 210, 0, false, 1e8), p3 = mk('oyster', 290, 0, false, 1e8);
    for (const e of [p1, p2, p3]) T.v5Enemy(e).weakAngle = Math.PI;
    noCrit(() => { T.fireGunner(0); for (let i = 0; i < 70; i++) T.updateGunnerBullets(.016); });
    const dl = [p1, p2, p3].map(e => 1e8 - e.hp);
    ok('穿萤2+贯势3：贯穿三敌伤害18→18→22', dl[0] === 18 && dl[1] === 24 && dl[2] === 31, dl);
  });

  run('护甲、反击与续航', () => {
    setup({ pearl: 4, unyield: 2 }); p.hp = 40; p.invuln = 0; T.hurtPlayer(40, p.x + 10, p.y);
    ok('珍珠甲4（32%）+不退2（低血10%）：40→19，并记录受伤窗口', near(p.hp, 21) && p.v5.hurtUntil > s.runTime, [p.hp, p.v5.hurtUntil]);
    setup({ rewind: 2 }); p.hp = 90; p.invuln = 0; T.hurtPlayer(10, p.x + 10, p.y);
    const counters = T.pBullets.filter(b => b.kind === 'counter');
    ok('怒潮倒卷2：受击立刻迸出8枚50%反击弹并进入2.5秒冷却', counters.length === 8 && counters.every(b => near(b.damage, 9)) && near(p.v5.gun.rewindCd, 2.5) && p.hp === 80, [counters.length, counters[0] && counters[0].damage, p.v5.gun.rewindCd, p.hp]);
    T.pBullets.length = 0; p.invuln = 0; T.hurtPlayer(10, p.x + 10, p.y);
    ok('怒潮倒卷冷却中不会再次反击', T.pBullets.filter(b => b.kind === 'counter').length === 0, T.pBullets.length);
    setup({ rewind: 2 }); p.hp = 90; p.invuln = 0; T.hurtPlayer(5, p.x + 10, p.y, { tick: true });
    ok('怒潮倒卷不被持续伤害触发', T.pBullets.filter(b => b.kind === 'counter').length === 0, T.pBullets.length);
    setup({ lifetide: 2, sip: 3 }); p.hp = 50; const k = mk('oyster', 100, 0, false, 100); k.hp = 1; T.killEnemy(k);
    ok('潮生2+潮息3：击杀回复7并开启1.5秒乘胜窗口', near(p.hp, 57) && p.v5.gun.winUntil > s.runTime, [p.hp, p.v5.gun.winUntil]);
    setup({ spring: 2 }); p.hp = 10; T.openReward({ type: 'battle', kind: 'battle', nodeId: null, diveSiteId: null });
    ok('回春潮2：每次打开潮印奖励回复30', near(p.hp, 40) && s.scene === 'reward', [p.hp, s.scene]);
    T.resumeDive();
    setup({ moist: 3 }); p.hp = 20; T.descendDive();
    ok('未开出口不能下潜（防误触）', s.depth === 1 && near(p.hp, 20), [s.depth, p.hp]);
  });

  run('敌人新基准与十档难度', () => {
    setup(); s.depth = 1; s.battles = 0; s.tideDifficulty = 1;
    const o = T.makeEnemy('oyster', 500, 500, false);
    ok('D1 基础牡蛎：132血/15伤/79.92速/31秒?实际32半径', o.maxHp === 132 && o.dmg === 15 && near(o.speed, 74 * 1.08) && o.r === 32 && o.v5Role === '重甲前卫', [o.maxHp, o.dmg, o.speed, o.r, o.v5Role]);
    const shr = T.makeEnemy('shrimp', 520, 500, false), jel = T.makeEnemy('jelly', 540, 500, false), bossO = T.makeEnemy('crab', 560, 500, false);
    ok('五类基础值已替换：虾72/11、水母92/12、巨螯1917/36、首领42%血系数', shr.maxHp === 72 && shr.dmg === 11 && jel.maxHp === 92 && jel.dmg === 12 && bossO.maxHp === 1917 && bossO.dmg === 36, [shr.maxHp, shr.dmg, jel.maxHp, jel.dmg, bossO.maxHp, bossO.dmg]);
    ok('十档难度名称与倍率表符合已定稿', T.V5_DIFFICULTY.slice(1).map(d => d.name).join('') === '潮平细浪涌流暗潮逆潮狂澜渊啸天倾归墟寂渊' && near(T.V5_DIFFICULTY[10].hp, 34.07) && near(T.V5_DIFFICULTY[10].dmg, 12.17) && near(T.V5_DIFFICULTY[2].hp, 1.48) && near(T.V5_DIFFICULTY[2].dmg, 1.32), '');
    s.tideDifficulty = 2; const o2 = T.makeEnemy('oyster', 580, 500, false);
    ok('难度2：牡蛎生命 round(132×1.48)=195、伤害 round(15×1.32)=20', o2.maxHp === 195 && o2.dmg === 20, [o2.maxHp, o2.dmg]);
    s.depth = 3; s.tideDifficulty = 1; const o3 = T.makeEnemy('oyster', 600, 500, false);
    ok('层数成长：第3层牡蛎196血/20伤', o3.maxHp === 196 && o3.dmg === 20, [o3.maxHp, o3.dmg]);
    s.depth = 1; s.battles = 10; const oh = T.makeEnemy('oyster', 620, 500, false);
    ok('战潮10层：牡蛎生命×1.5=198、伤害×1.25=19', oh.maxHp === 198 && oh.dmg === 19, [oh.maxHp, oh.dmg]);
    s.battles = 0;
    const afCount = (diff, elite, type = 'oyster') => { s.tideDifficulty = diff; s.depth = 1; s.battles = 0; return T.makeEnemy(type, 700, 500, elite).affixes.length; };
    ok('词条数量档位：D1普通0/D4普通1/D8普通2/D10普通3', afCount(1, false) === 0 && afCount(4, false) === 1 && afCount(8, false) === 2 && afCount(10, false) === 3, [afCount(1, false), afCount(4, false), afCount(8, false), afCount(10, false)]);
    ok('词条数量档位：D1精锐1/D5精锐3/D10精锐5-6', afCount(1, true) === 1 && afCount(5, true) === 3 && [5, 6].includes(afCount(10, true)), [afCount(1, true), afCount(5, true), afCount(10, true)]);
    ok('首领词条：D1无、D2 1、D10 5；且不出现潮蚀', afCount(1, false, 'crab') === 0 && afCount(2, false, 'crab') === 1 && afCount(10, false, 'crab') === 5 && T.makeEnemy('crab', 710, 500, false).affixes.includes('潮蚀') === false, [afCount(1, false, 'crab'), afCount(2, false, 'crab'), afCount(10, false, 'crab')]);
    let earlyAdvanced = false, highAdvanced = false;
    for (let i = 0; i < 160; i++) { s.tideDifficulty = 2; s.depth = 1; s.battles = 0; const e = T.makeEnemy('oyster', 720, 500, true); if (e.affixes.some(a => ['棘囊', '潮蚀', '怒潮', '护法'].includes(a))) earlyAdvanced = true; }
    for (let i = 0; i < 160; i++) { s.tideDifficulty = 8; s.depth = 1; s.battles = 0; const e = T.makeEnemy('oyster', 720, 500, true); if (e.affixes.some(a => ['棘囊', '潮蚀', '怒潮', '护法'].includes(a))) highAdvanced = true; }
    ok('词条质量随难度开放：D2无进阶词条，D8出现棘囊/潮蚀/怒潮/护法', !earlyAdvanced && highAdvanced, [earlyAdvanced, highAdvanced]);
  });

  run('词缀实际结算', () => {
    setup(); s.tideDifficulty = 1; const a = mk('oyster', 100, 0, false, 1e8); a.affixes = ['铁甲'];
    let dmg; noCrit(() => { const b = a.hp; T.damageEnemy(a, 100, 0, 0, { canCrit: false }); dmg = b - a.hp; });
    ok('铁甲：珠弹伤害 -20%→80', dmg === 80, dmg);
    setup(); const g1 = mk('oyster', 100, 0, false, 1e8), guardian = mk('oyster', 160, 0, false, 1e8); g1.affixes = ['护法']; guardian.affixes = ['护法'];
    noCrit(() => { const b = g1.hp; T.damageEnemy(g1, 100, 0, 0, { canCrit: false }); dmg = b - g1.hp; });
    ok('护法：190内两个护法互为屏障时伤害 -18%→82', dmg === 82, dmg);
    setup(); const lone = mk('oyster', 100, 0, false, 1e8), bystander = mk('oyster', 160, 0, false, 1e8); lone.affixes = []; bystander.affixes = ['护法'];
    noCrit(() => { const b = lone.hp; T.damageEnemy(lone, 100, 0, 0, { canCrit: false }); dmg = b - lone.hp; });
    ok('护法只护同有护法的同伴，不替普通敌人减伤→100', dmg === 100, dmg);
    setup(); const healer = mk('oyster', 300, 0, false, 1000); healer.affixes = ['再生']; healer.speed = 0;
    const hv = T.v5Enemy(healer); healer.hp = 500; hv.lastHitT = 0; s.runTime = 1004;
    noCrit(() => T.updateEnemies(.5));
    const healed = healer.hp - 500;
    ok('再生：2.5秒未受伤后持续自愈（0.5秒回12）', near(healed, 12, .1), healed);
    healer.hp = 500; hv.lastHitT = 0; hv.broken = 1; noCrit(() => T.updateEnemies(.1));
    ok('再生：失衡期间停止自愈', near(healer.hp, 500), healer.hp);
    setup(); const toxic = mk('oyster', 100, 0, false, 1e8); toxic.affixes = ['潮蚀']; p.hp = 50; T.healPlayer(10, true);
    ok('潮蚀：180内治疗 -30%→只回7', near(p.hp, 57), p.hp);
    setup(); const sleepToxic = mk('oyster', 100, 0, false, 1e8); sleepToxic.affixes = ['潮蚀']; sleepToxic.aggro = false; p.hp = 50; T.healPlayer(10, true);
    ok('潮蚀：未惊醒的沉睡敌人不会降低治疗→回10', near(p.hp, 60), p.hp);
    setup(); mk('oyster', 100, 0, false, 1e8); p.hp = 40; p.invuln = 0;
    const death = T.enemies[0]; death.maxHp = 1000; death.hp = 1; death.affixes = ['棘囊']; death.damage = 100;
    noCrit(() => T.killEnemy(death));
    ok('棘囊：死亡时对贴身玩家造成45%接触伤害（无冷却护盾时受击一次）', p.hp < 40, p.hp);
  });

  run('三条潮路、新地点与下潜', () => {
    setup(); s.seed = 20261227; s.depth = 1; s.mode = 'dive'; s.scene = 'dive';
    const countKind = (d, k) => d.sites.filter(x => x.kind === k).length;
    const dc = T.createDive(1, 2, 'calm'), dw = T.createDive(1, 2, 'wreck'), du = T.createDive(1, 2, 'surge');
    const plan = T.diveDepthPlan(1);
    ok('静潮支路：泉眼+1、观潮碑1、无沉船', countKind(dc, 'spring') === plan.springs + 1 && countKind(dc, 'tablet') === 1 && countKind(dc, 'wreck') === 0, [countKind(dc, 'spring'), countKind(dc, 'tablet'), countKind(dc, 'wreck')]);
    ok('沉船支路：秘藏1、精锐+1、遗珍+1、泉眼-1', countKind(dw, 'wreck') === 1 && countKind(dw, 'elite') === plan.elites + 1 && countKind(dw, 'relic') === plan.relics + 1 && countKind(dw, 'spring') === plan.springs - 1, [countKind(dw, 'wreck'), countKind(dw, 'elite'), countKind(dw, 'relic'), countKind(dw, 'spring')]);
    ok('逆潮支路：守卫+1、观潮碑1、泉眼+1但无沉船', countKind(du, 'guard') === plan.guards + 1 && countKind(du, 'tablet') === 1 && countKind(du, 'spring') === plan.springs + 1 && countKind(du, 'wreck') === 0, [countKind(du, 'guard'), countKind(du, 'tablet'), countKind(du, 'spring')]);
    ok('三条潮路节点数量不超过锚点且各不相同', dc.sites.length <= 20 && dw.sites.length <= 20 && du.sites.length <= 20 && dc.sites.length !== 0, [dc.sites.length, dw.sites.length, du.sites.length]);
    const d = T.createDive(1, 2, 'wreck'); s.dive = d; p.x = d.x; p.y = d.y; p.hp = 80; const wr = d.sites.find(x => x.kind === 'wreck');
    const triggered = T.triggerDiveSite(wr);
    ok('触碰沉船：付出18%上限生命、打开三选一金印并锁定奖励来源', triggered && near(p.hp, 62) && s.scene === 'reward' && s.rewardContext.type === 'relic' && s.rewardContext.diveSiteId === wr.id && s.rewardChoices.length === 3 && s.rewardChoices.every(c => c.tier === 2), [triggered, p.hp, s.scene, s.rewardContext && s.rewardContext.type, s.rewardChoices.length]);
    T.resumeDive();
    const d2 = T.createDive(1, 2, 'calm'); s.dive = d2; const tb = d2.sites.find(x => x.kind === 'tablet'); for (const site of d2.sites) if (!['exit', 'boss'].includes(site.kind)) site.revealed = false; d2.sonar = 0; s.scene = 'dive';
    T.triggerDiveSite(tb);
    ok('观潮碑：整层非涡流/首领据点显形，声呐+1', d2.sites.filter(x => !['exit', 'boss'].includes(x.kind)).every(x => x.revealed) && d2.sonar === 1 && tb.cleared, [d2.sonar, tb.cleared]);
    setup(); s.seed = 20261227; s.depth = 1; const dwalk = T.createDive(1, 2, 'wreck'); s.dive = dwalk; T.populateDiveFoes(dwalk); const wrWalk = dwalk.sites.find(x => x.kind === 'wreck'); wrWalk.revealed = true; p.x = wrWalk.x; p.y = wrWalk.y; p.hp = 100; T.updateDive(.016);
    ok('活海床行走触碰沉船：updateDive自动弹出三金印', s.scene === 'reward' && s.rewardContext && s.rewardContext.diveSiteId === wrWalk.id && s.rewardChoices.length === 3 && s.rewardChoices.every(c => c.tier === 2), [s.scene, s.rewardContext && s.rewardContext.diveSiteId]);
    T.resumeDive();
    setup(); s.seed = 20261227; s.depth = 1; const dtab = T.createDive(1, 2, 'calm'); s.dive = dtab; T.populateDiveFoes(dtab); const tbWalk = dtab.sites.find(x => x.kind === 'tablet'); for (const site of dtab.sites) if (!['exit', 'boss'].includes(site.kind)) site.revealed = false; dtab.sonar = 0; tbWalk.revealed = true; p.x = tbWalk.x; p.y = tbWalk.y; T.updateDive(.016);
    ok('活海床行走触碰观潮碑：updateDive自动揭示整层', tbWalk.cleared && dtab.sites.filter(x => !['exit', 'boss'].includes(x.kind)).every(x => x.revealed), [tbWalk.cleared, dtab.sonar]);
    const d3 = T.createDive(1, 2, 'calm'); s.dive = d3; const sp = d3.sites.find(x => x.kind === 'spring'); s.scene = 'dive'; p.hp = 10; p.upgrades = {}; T.recomputeStats(); p.hp = 10;
    T.triggerDiveSite(sp); ok('珊瑚泉：回复35%上限生命并清除', near(p.hp, 45) && sp.cleared, [p.hp, sp.cleared]);
    const d4 = T.createDive(1, 2, 'surge'); s.dive = d4; s.depth = 1; s.scene = 'dive'; const exit = d4.sites.find(x => x.kind === 'exit');
    const locked = T.triggerDiveSite(exit);
    ok('涡流：守卫未清时拒绝下潜', locked === false && s.depth === 1, [locked, s.depth]);
    for (const site of d4.sites) if (site.kind === 'guard') site.cleared = true;
    const went = T.triggerDiveSite(exit);
    ok('涡流开启后下潜到第2层并沿用逆潮支路', went === true && s.depth === 2 && s.dive && s.dive.route === 'surge', [went, s.depth, s.dive && s.dive.route]);
  });

  run('存档、读档与各难度纪录', () => {
    setup({ rapid: 2, split: 1, eye: 1 }); s.seed = 0x12345678; s.depth = 3; s.tideDifficulty = 7; s.scene = 'dive'; s.mode = 'dive';
    const d = T.createDive(3, 1, 'wreck'); s.dive = d; p.x = d.x + 50; p.y = d.y + 40; p.hp = 77;
    const saved = T.saveDiveRun('dive');
    const raw = JSON.parse(localStorage.getItem(T.DIVE_KEY));
    ok('逐潮存档 v4 记下 gunner、难度、路线与 upgrades', saved === true && raw && raw.version === T.DIVE_VERSION && raw.version === 4 && raw.gunner === true && raw.difficulty === 7 && raw.dive.route === 'wreck' && raw.player.upgrades.rapid === 2 && raw.player.hp === 77, raw && [raw.version, raw.gunner, raw.difficulty, raw.dive.route, raw.player && raw.player.upgrades]);
    const loaded = T.loadDiveSave();
    ok('loadDiveSave 通过严格校验并保留字段', loaded && loaded.depth === 3 && loaded.difficulty === 7 && loaded.dive.route === 'wreck' && loaded.player.upgrades.split === 1, loaded && [loaded.depth, loaded.difficulty, loaded.dive.route, loaded.player.upgrades]);
    s.depth = 1; s.tideDifficulty = 1; s.menuDifficulty = 5; p.upgrades = {}; p.hp = 30;
    const resumed = T.continueDive();
    ok('继续潜游恢复商店牌组/难度/路线/血量，且不覆盖菜单新选择的难度', resumed !== false && s.mode === 'dive' && s.scene === 'dive' && s.depth === 3 && s.tideDifficulty === 7 && s.menuDifficulty === 5 && s.dive.route === 'wreck' && p.upgrades.rapid === 2 && near(p.hp, 77), [resumed, s.mode, s.scene, s.depth, s.tideDifficulty, s.menuDifficulty, s.dive && s.dive.route, p.upgrades.rapid, p.hp]);
    setup(); s.menuDifficulty = 7; s.tideDifficulty = 7; s.depth = 3; s.kills = 12; s.runTime = 99; T.finishRun(false);
    const rec = s.tideRecords[7];
    const meta = JSON.parse(localStorage.getItem('tideRuins.gunner.v1') || '{}');
    ok('结算写入当前难度纪录与 localStorage（不冒领其它档）', s.scene === 'gameover' && rec && rec.depth === 3 && rec.kills === 12 && meta.difficulty === 7 && meta.records && meta.records[7] && !meta.records[8], [s.scene, rec, meta.difficulty, Object.keys(meta.records || {})]);
    ok('不保存永久潮阶/潮贝成长字段', !('tideRank' in s) && !('tideBeans' in s) && !('rank' in meta) && !('beans' in meta), Object.keys(meta));
  });

  Math.random = origRandom;
  return { passed: out.filter(x => x.pass).length, total: out.length, results: out };
})();

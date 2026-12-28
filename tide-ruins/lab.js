// 潮汐遗迹 · 单位试验场运行时。
// 这里只做三件事：布置单挑场景、调用正式游戏已经存在的出招入口、把公开状态读成面板。
// 所有数值、AI、动画与渲染器仍来自同一份 game.js；本文件不另写一套战斗规则。
(() => {
  'use strict';
  const game = window.__tide;
  if (!game || !game.state || !game.player) return;
  const meta = window.__TIDE_LAB__ || {};
  const UNITS = {
    oyster: { name: '牡蛎守卫', glyph: '牡', tone: '#ffb093', role: '重甲 · 甩鞭',
      actions: [{ id: 'lash', label: '立即甩鞭' }] },
    shrimp: { name: '棘尾虾', glyph: '虾', tone: '#ffc696', role: '迅捷 · 折返突刺',
      actions: [{ id: 'lunge', label: '立即突刺' }] },
    jelly: { name: '潮盈水母', glyph: '盈', tone: '#8bddff', role: '远攻 · 电场蓄力',
      actions: [{ id: 'spit', label: '立即蓄力' }] },
    angler: { name: '灯鮟鱇', glyph: '灯', tone: '#ffe084', role: '精锐 · 灯惑扑咬', fixedElite: true,
      actions: [{ id: 'lamp', label: '灯惑心眼' }, { id: 'bite', label: '巨口噬咬', hint: '潜游' }] },
    crab: { name: '渊底巨螯', glyph: '螯', tone: '#ff958e', role: '关底首领 · 五能力', boss: true,
      actions: [{ id: 'roar', label: '怒吼开场' }, { id: 'slam', label: '巨钳砸地' }, { id: 'grip', label: '巨钳擒拿' },
        { id: 'shield', label: '岩纹护盾' }, { id: 'ward', label: '古纹反震' }, { id: 'phase', label: '二阶段' }] },
    horner: { name: '潮号手', glyph: '号', tone: '#ffe084', role: '巡游支援 · 攻击光环', diveOnly: true,
      actions: [{ id: 'horn', label: '号螺齐奏' }] },
    vice: { name: '暗潮旗手', glyph: '旗', tone: '#8fe5ff', role: '巡游支援 · 速度光环', diveOnly: true,
      actions: [{ id: 'banner', label: '展旗号令' }] },
    v7shark: { name: '溟刃 · 刃鲨', glyph: '鲨', tone: '#6fdcff', role: '第二首领 · 三式狂暴', boss: true, diveOnly: true,
      actions: [{ id: 'tail', label: '尾扇刃' }, { id: 'dash', label: '蓄力连冲' }, { id: 'mire', label: '溟流绞杀' }, { id: 'enrage', label: '半血狂暴' }] },
    reefturtle: { name: '礁甲龟', glyph: '龟', tone: '#8ff0cf', role: '重甲 · 缩壳破势', diveOnly: true,
      actions: [{ id: 'shell', label: '缩壳护甲' }] },
    barnacle: { name: '潮岩藤壶', glyph: '藤', tone: '#7ff0d0', role: '固定炮台 · 延迟爆裂', diveOnly: true,
      actions: [{ id: 'cast', label: '潮壳炮' }] },
    thunderloach: { name: '雷纹电鳗', glyph: '雷', tone: '#ffe26e', role: '蛇形远攻 · 雷线电击', diveOnly: true,
      actions: [{ id: 'zap', label: '雷线锁定' }] },
    crownstar: { name: '噬星海星', glyph: '星', tone: '#ffb0cf', role: '再生 · 棘刺放射', diveOnly: true,
      actions: [{ id: 'cast', label: '棘刺齐射' }] },
    spinedray: { name: '刺尾鳐', glyph: '鳐', tone: '#8fdcff', role: '伏沙刺客 · 追踪破沙', diveOnly: true,
      actions: [{ id: 'burrow', label: '伏沙潜行' }] },
    inksquid: { name: '墨囊乌贼', glyph: '墨', tone: '#b391ff', role: '墨雾 · 遮目减速', diveOnly: true,
      actions: [{ id: 'cast', label: '喷墨' }] },
  };
  const UNIT_ORDER = ['oyster', 'shrimp', 'jelly', 'angler', 'crab', 'horner', 'vice', 'v7shark', 'reefturtle', 'barnacle', 'thunderloach', 'crownstar', 'spinedray', 'inksquid'];
  const ui = {
    type: 'oyster', stage: 'classic', elite: false, immortal: false, collapsed: false, enemy: null,
    prefs: {}, toastTimer: 0, telemetryAt: 0, lastPanel: '', lastFacts: '', lastStatus: '', lastPlayerHp: '',
  };
  const $ = id => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const f1 = v => (Number.isFinite(v) ? v : 0).toFixed(1);
  const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

  const markup = `
    <button class="lab-tab" id="labTab" type="button" aria-label="展开单位试验场"><b>LAB</b>单位试验场</button>
    <aside id="unitLab" aria-label="单位试验场控制台">
      <header class="lab-head">
        <div class="lab-kicker"><i></i>TIDE RUINS · UNIT LAB<em>同源测试版</em></div>
        <h1 class="lab-title">单位试验场<span>只和一位对手过招</span></h1>
        <p class="lab-sub">同一套战斗源码，不复制单位逻辑。挑一个对手，所有招式、受击与动画都在真实运行。</p>
        <button class="lab-fold" id="labFold" type="button" title="收起面板（F2）" aria-label="收起面板">›</button>
      </header>
      <div class="lab-body">
        <section class="lab-sec" aria-labelledby="labH1">
          <div class="lab-sec-head"><span>01</span><h2 id="labH1">选择对手</h2><small>ENCOUNTER</small></div>
          <div class="lab-units" id="labUnits" role="listbox" aria-label="选择要测试的单位"></div>
          <div class="lab-elite">
            <div><b>精锐形态</b><small id="labEliteHint"></small></div>
            <button class="lab-switch" id="labElite" type="button" role="switch" aria-label="精锐形态" aria-checked="false"><i></i></button>
          </div>
        </section>
        <section class="lab-sec" aria-labelledby="labH2">
          <div class="lab-sec-head"><span>02</span><h2 id="labH2">选择水域</h2><small>ARENA</small></div>
          <div class="lab-stage" role="group" aria-label="测试场景">
            <button type="button" data-lab-stage="classic" aria-pressed="true"><b>经典房</b><small>干净单挑场</small></button>
            <button type="button" data-lab-stage="dive" aria-pressed="false"><b>活海床</b><small>潜游实景</small></button>
          </div>
          <p class="lab-stage-note" id="labStageNote"></p>
        </section>
        <section class="lab-sec" aria-labelledby="labH3">
          <div class="lab-sec-head"><span>03</span><h2 id="labH3">过招</h2><small>COMMANDS</small></div>
          <div class="lab-actions" id="labActions"></div>
        </section>
        <section class="lab-sec" aria-labelledby="labH4">
          <div class="lab-sec-head"><span>04</span><h2 id="labH4">实时观测</h2><small>TELEMETRY</small></div>
          <div class="lab-observer">
            <div class="lab-observer-top">
              <span class="lab-glyph" id="labObsGlyph">牡</span>
              <div class="lab-observer-name"><b><span id="labObsName">牡蛎守卫</span><em id="labObsBadge">普通</em></b><small id="labObsMode">巡游 · 观察中</small></div>
              <span class="lab-observer-hp" id="labObsHp">46 / 46</span>
            </div>
            <div class="lab-hp-track"><i class="lab-hp-fill" id="labObsBar"></i></div>
            <div class="lab-facts" id="labFacts"></div>
            <div class="lab-player">
              <div class="lab-player-head"><span id="labPlayerName">小鲸灵 · 珊瑚刃</span><b id="labPlayerHp">100 / 100</b></div>
              <div class="lab-mini-hp"><i id="labPlayerBar"></i></div>
              <div class="lab-status" id="labStatus" aria-live="polite"></div>
            </div>
          </div>
        </section>
      </div>
      <footer class="lab-foot"><i class="dot"></i><span><b>仅测试版</b> · 正式存档隔离</span><span class="hash" id="labHash"></span></footer>
    </aside>
    <div class="lab-toast" id="labToast" role="status"></div>`;

  function labToast(text) {
    const el = $('labToast'); if (!el) return;
    el.textContent = text; el.classList.add('show');
    clearTimeout(ui.toastTimer);
    ui.toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  function renderUnits() {
    const host = $('labUnits'); if (!host) return;
    host.innerHTML = UNIT_ORDER.map(type => {
      const u = UNITS[type], on = ui.type === type;
      return `<button type="button" class="lab-unit" data-lab-unit="${type}" role="option" aria-selected="${on}" title="${esc(u.name)} · ${esc(u.role)}" style="--tone:${u.tone}"><span class="lab-glyph">${u.glyph}</span><b>${esc(u.name)}</b><small>${esc(u.role)}</small></button>`;
    }).join('');
  }

  function renderMeta() {
    const u = UNITS[ui.type];
    if (u.diveOnly) ui.stage = 'dive';
    for (const button of document.querySelectorAll('[data-lab-stage]')) {
      button.disabled = !!u.diveOnly && button.dataset.labStage === 'classic';
      button.setAttribute('aria-pressed', String(button.dataset.labStage === ui.stage));
    }
    $('labStageNote').textContent = u.diveOnly
      ? '逐潮专属：该单位的 AI、光环或延迟落点只在活海床（逐潮）运行，试验场会固定在这里。数值取第一层并保留逐潮口径，单挑试招不探图。'
      : ui.stage === 'classic'
        ? '经典房：第一层基础数值，无战潮加成。对手直接苏醒，适合看动作与试招。'
        : '活海床：同样取第一层数值，潜游操作生效。灯鮟鱇的噬咬、水母电场与潮印词条只在这里可用；这里是单挑试招，不是探图。';
    const sw = $('labElite'), forced = !!(u.fixedElite || u.boss);
    sw.disabled = forced;
    sw.setAttribute('aria-checked', String(forced ? !!u.fixedElite : ui.elite));
    sw.setAttribute('aria-pressed', String(forced ? !!u.fixedElite : ui.elite));
    $('labEliteHint').textContent = u.boss ? '首领固定为原形，不使用精锐倍率' : u.fixedElite ? '灯鮟鱇两种水域都固定按精锐生态' : '生命 ×2.3 · 伤害 ×1.28 · 体型 ×1.27 · 移速 ×0.92';
    const badge = $('labObsBadge');
    const isElite = !!u.boss ? false : !!(u.fixedElite || ui.elite);
    if (badge) { badge.textContent = u.boss ? '关底首领' : isElite ? '精锐' : '普通'; badge.style.display = ''; }
    const go = $('labObsGlyph'); if (go) { go.textContent = u.glyph; go.style.setProperty('--tone', u.tone); }
    $('labObsName').textContent = u.name;
    renderActions();
    updateTelemetry(true);
  }

  function renderActions() {
    const u = UNITS[ui.type], host = $('labActions'); if (!host) return;
    const abilities = u.actions.map(a => `<button type="button" class="lab-btn ability" data-lab-act="${a.id}" title="${esc(a.label)}">${esc(a.label)}${a.hint ? `<small>${esc(a.hint)}</small>` : ''}</button>`).join('');
    host.innerHTML = `<button type="button" class="lab-btn primary" data-lab-act="reset">↻ 重新入场</button>
      <button type="button" class="lab-btn" id="labImmortal" data-lab-act="immortal" aria-pressed="${ui.immortal}">${ui.immortal ? '◆' : '◇'} 不死观察</button>
      <button type="button" class="lab-btn" data-lab-act="heal">＋ 回满潮息</button>${abilities}`;
    const imm = $('labImmortal');
    if (imm) imm.title = ui.immortal ? '已开启：每帧回满小鲸灵的生命，方便读招；再点一次关闭' : '开启后每帧回满生命，仍可被命中、擒拿与施加状态；再点一次关闭';
  }

  function arenaBounds() {
    return ui.stage === 'dive'
      ? { w: game.DIVE_WORLD.w, h: game.DIVE_WORLD.h, pad: Math.max(100, game.DIVE_WORLD.pad + 28) }
      : { w: 2320, h: 1540, pad: 104 };
  }

  // 把对手放在玩家附近、但避开屏幕右缘的面板；第一候选放左侧，因为面板在右侧。
  function pointNearPlayer(distance) {
    const p = game.player, b = arenaBounds();
    const candidates = [[p.x - distance, p.y], [p.x + distance, p.y], [p.x, p.y - distance], [p.x, p.y + distance]];
    for (const [x, y] of candidates) {
      if (x >= b.pad && x <= b.w - b.pad && y >= b.pad && y <= b.h - b.pad) return { x, y };
    }
    return { x: clamp(p.x - distance, b.pad, b.w - b.pad), y: clamp(p.y, b.pad, b.h - b.pad) };
  }

  function enterArena() {
    const type = ui.type, u = UNITS[type];
    const elite = !u.boss && !u.fixedElite && ui.elite;
    if (u.diveOnly) { ui.stage = 'dive'; renderMeta(); }
    if (ui.stage === 'dive') {
      game.startDiveRun();
      const dive = game.state.dive;
      if (dive) {
        // 试验场只留下这一个对手：清掉原生据点，避免其他巡卫、拾取或涡流插进试招。
        dive.sites.length = 0; dive.bossDefeated = false; dive.bossDownT = 0; dive.threat = 0; dive.log = [];
      }
    } else {
      game.startRun();
      game.startRoom(1, 'battle');
    }
    // startRoom('battle') 不把内部 boss 指向试验对象；面板直接读试验对象的实时数值。
    game.enemies.length = 0; game.eBullets.length = 0; game.pBullets.length = 0; game.bossFx.length = 0;
    if (game.v8Strikes) game.v8Strikes.length = 0;
    if (game.v7Zones) game.v7Zones.length = 0;
    if (game.v7Waves) game.v7Waves.length = 0;
    if (game.v7Delayed) game.v7Delayed.length = 0;
    game.player.v8InkT = 0; game.player.v8ShockT = 0;
    const distance = type === 'crab' ? 288 : type === 'v7shark' ? 310 : type === 'jelly' ? 270 : type === 'angler' ? 196 : type === 'shrimp' ? 242
      : (type === 'barnacle' || type === 'thunderloach' || type === 'inksquid' || type === 'spinedray') ? 320
      : type === 'crownstar' ? 260 : type === 'horner' || type === 'vice' ? 250 : 220;
    const pos = pointNearPlayer(distance);
    const e = game.makeEnemy(type, pos.x, pos.y, elite);
    if (ui.stage === 'dive') {
      e.aggro = true; e.alertT = 0; e.diveSiteId = undefined; e.diveRole = u.boss ? 'boss' : 'guard';
      if (type === 'crab') e.spawnT = 1.05;
      else e.spawnT = 0;
      if (e.v8Cd != null) e.v8Cd = .45;
      if (type === 'v7shark') { e.v7Cd = 1.0; e.v7Next = 0; }
    }
    game.enemies.push(e);
    ui.enemy = e;
    ui.lastPanel = ''; ui.lastFacts = ''; ui.lastStatus = ''; ui.lastPlayerHp = '';
    updateTelemetry(true);
    return e;
  }

  function enemyModeLabel(e) {
    if (!e) return '尚未布置';
    if (e.dead) return '已击倒 · 可重新入场';
    if (e.type === 'crab' && e.mode === 'roar') return '苏醒怒吼 · 双钳外张';
    if (e.spawnT > 0) return '正在浮现 · 入场中';
    const p = game.player, d = Math.hypot(p.x - e.x, p.y - e.y);
    switch (e.type) {
      case 'oyster': return e.lashT > 0 ? (e.lashT / game.OYSTER_LASH.total > .4 ? '甩鞭蓄势' : '甩鞭 · 骨鞭已挥出') : (e.lashCd <= .24 && d <= game.OYSTER_LASH.reach ? '抬臂蓄势' : '巡游 · 伺机靠近');
      case 'shrimp': return ({ lungeTele: '折返突刺 · 瞄线预警', lungeOut: '折返突刺 · 冲出', lungeHold: '突刺尽头 · 回身蓄力', lungeBack: '折返突刺 · 回扫', lungeRest: '收招喘息' }[e.mode] || '巡游 · 寻找出手角度');
      case 'jelly': return e.jellyCastT > 0 ? '吐泡 · 收伞定势' : (e.shootCd <= .28 ? '潮囊亮起 · 将要吐泡' : '浮游 · 保持距离');
      case 'angler': return ({ biteWarn: '巨口张开 · 噬咬预警', biteHold: '咬住不放 · 等玩家挣脱', lampWarn: '灯饵亮起 · 灯惑预警', biteRest: '收口休息', lampCharging: '灯饵亮起 · 灯惑预警', v7Lunge: '灯惑猛扑 · 沿灯线扑出', biteMiss: '空扑硬直 · 破绽' }[e.mode] || (e.lampFlashT > 0 ? '灯惑余波' : e.biteCd <= .18 ? '贴近 · 巨口将启' : '绕游 · 调整灯饵'));
      case 'crab': return ({ roar: '苏醒怒吼 · 双钳外张', rest: '收招余势', shieldUp: '背甲铺纹 · 岩盾升起', slamWarn: '巨钳砸地 · 前摇预警', slamHit: '岩刺破土', gripWarn: '巨钳探出 · 擒拿预警', gripHold: '钳住并拖拽玩家' }[e.mode] || (e.phaseTwo ? '二阶段 · 潮压失控' : '巡游 · 重步逼近'));
      case 'horner': case 'vice': {
        const isVice = e.type === 'vice';
        const v5 = game.v5Enemy(e);
        if (v5.broken > 0) return `${isVice ? '旗手' : '号手'}架势崩解 · 支援光环失效`;
        if ((e.heraldWindT || 0) > 0) return `${isVice ? '展旗' : '号螺'}蓄力 · 光环生效中`;
        if ((e.v8CastT || 0) > 0) return `${isVice ? '旗杆' : '号螺'}扇射 · 收势`;
        return `${isVice ? '旗手' : '号手'}游走 · 光环生效中`;
      }
      case 'v7shark': return ({ enrage: '潮血沸腾 · 半血狂暴', tailWind: '尾扇刃蓄势', dashWind: '刃脊蓄力 · 锁定连冲', dash: '刃脊连冲', mireDive: '溟流下潜', mireSpin: '溟流绞杀 · 红青漩涡', recover: '收招破绽' }[e.mode] || '环绕游弋 · 伺机出招');
      case 'reefturtle': return e.v8Shell > 0 ? '缩入礁壳 · 减伤 72%' : e.v8ExposedT > 0 ? '礁壳震裂 · 破绽暴露' : '重甲巡游 · 慢慢靠近';
      case 'thunderloach': return e.v8Line ? '雷线锁定 · 离开轨迹' : e.v8ZapT > 0 ? '雷击余波' : '蛇形绕游 · 调整射线';
      case 'crownstar': return e.v8CastT > 0 ? '棘刺蓄势 · 即将放射' : e.v8RegenOn ? '静卧再生 · 三秒未受击' : '棘皮爬行 · 缓慢靠近';
      case 'barnacle': return e.v8CastT > 0 ? '潮壳炮蓄力 · 落点圈将现' : '固定炮台 · 吸附岩面';
      case 'spinedray': return e.v8Burrow === 2 ? '沙下伏影 · 暗影圈追踪' : e.v8Burrow === 1 ? '伏沙潜行' : e.mode === 'recover' ? '破沙硬直 · 破绽' : '贴沙滑游';
      case 'inksquid': return e.v8CastT > 0 ? '墨囊鼓起 · 喷墨预警' : (e.v7Exposed ? '喷墨后摇 · 破绽' : '墨囊乌贼 · 侧游');
      default: return e.mode || '巡游';
    }
  }

  function factsFor(e, u) {
    const K = game.CRAB_KIT, p = game.player;
    if (e.dead) return [['击倒于', ui.stage === 'dive' ? '活海床' : '经典房', 'warm'], ['对手', u.name]];
    if (e.type === 'oyster') return [['攻击', f1(e.damage), 'warm'], ['移速', Math.round(e.speed).toString()], ['甩鞭CD', e.lashT > 0 ? '出招中' : `${f1(Math.max(0, e.lashCd))}s`], ['挥鞭剩余', `${f1(e.lashT)}s`]];
    if (e.type === 'shrimp') return [['攻击', f1(e.damage), 'warm'], ['移速', Math.round(e.speed).toString()], ['突进CD', e.mode === 'idle' ? `${f1(Math.max(0, e.lungeCd))}s` : '出招中'], ['姿态余时', `${f1(Math.max(0, e.stateT))}s`]];
    if (e.type === 'jelly') return [['下一泡', `${f1(Math.max(0, e.shootCd))}s`, 'warm'], ['弹型', e.elite ? '三连 · 小 / 大 / 小' : '单发 · 大泡', 'cool'], ['吐泡定势', `${f1(Math.max(0, e.jellyCastT))}s`], ['在场敌弹', (e.elite ? game.eBullets.length : game.eBullets.filter(b => b.type === 'ink').length).toString()]];
    if (e.type === 'angler') return [['灯惑CD', `${f1(Math.max(0, e.lampCd))}s`, 'warm'], ['噬咬CD', `${f1(Math.max(0, e.biteCd))}s`, 'warm'], ['灯饵预热', `${f1(Math.max(0, e.lampWarnT))}s`], ['噬咬预警', `${f1(Math.max(0, e.biteWarnT))}s`]];
    if (e.type === 'crab') {
      const tiny = Math.max(0, game.enemies.filter(o => o !== e && !o.dead).length);
      const slam = e.mode === 'slamWarn' ? `预警 ${f1(e.stateT)}s` : e.mode === 'slamHit' ? '岩刺爆发' : `CD ${f1(e.slamCd)}s`;
      const grip = e.mode === 'gripWarn' ? `预警 ${f1(e.stateT)}s` : e.mode === 'gripHold' ? '拖拽中' : `CD ${f1(e.gripCd)}s`;
      const shield = e.shieldT > 0 ? `生效 ${f1(e.shieldT)}s` : e.mode === 'shieldUp' ? `展开 ${f1(e.stateT)}s` : `CD ${f1(e.shieldCd)}s`;
      return [['阶段', e.phaseTwo ? '二 · 潮压失控' : '一 · 潮压', 'warm'],
        ['古纹', `${Math.floor(e.ward)} / ${K.ward.store}`, e.ward >= K.ward.store ? 'warm' : ''],
        ['反震', e.wardLockT > 0 ? `蓄劲锁定 ${f1(e.wardLockT)}s` : e.ward >= K.ward.store ? '满纹待放' : `转化率 ${Math.round(K.ward.ratio * 100)}%`],
        ['岩盾', shield, e.shieldT > 0 ? 'warm' : ''], ['减伤', `${Math.round(K.shield.reduce * 100)}%`, 'cool'],
        ['砸地', slam], ['擒拿', grip], ['重力场', e.shieldT > 0 ? '下压 · 移速降低' : '未展开', e.shieldT > 0 ? 'warm' : ''],
        ['在场弹', game.eBullets.length.toString()], ['小虾', tiny ? `${tiny} 只` : '无']];
    }
    if (e.type === 'horner' || e.type === 'vice') {
      const v5 = game.v5Enemy(e), isVice = e.type === 'vice';
      return [['定位', isVice ? '移速光环 +20%' : '攻击光环 +20%', 'warm'],
        ['光环半径', '250px'], ['光环状态', v5.broken > 0 ? '破防失效' : '生效中', v5.broken > 0 ? '' : 'cool'],
        ['架势', `${Math.ceil(v5.daze)} / ${Math.ceil(v5.dazeMax)}`], ['蓄力', (e.heraldWindT || 0) > 0 ? `${f1(e.heraldWindT)}s` : '待发'],
        ['下场扇射', (e.v8CastT || 0) > 0 ? '收势中' : `${f1(Math.max(0, e[isVice ? 'bannerCd' : 'hornCd'] || 0))}s`]];
    }
    if (e.type === 'v7shark') return [['招式', enemyModeLabel(e), 'warm'], ['阶段', e.v7Enraged ? '狂暴 · 红纹' : (e.v7EnrageAnim > 0 ? '半血转阶段' : '常态'), e.v7Enraged || e.v7EnrageAnim > 0 ? 'warm' : ''],
      ['下招CD', `${f1(Math.max(0, e.v7Cd || 0))}s`], ['招式余时', `${f1(Math.max(0, e.v7SkillT || 0))}s`], ['连冲剩余', `${e.v7DashLeft || 0} 段`]];
    if (e.type === 'reefturtle') return [['礁壳', e.v8Shell > 0 ? `缩壳 ${f1(e.v8Shell)}s / 减伤72%` : `CD ${f1(Math.max(0, e.v8Cd || 0))}s`, e.v8Shell > 0 ? 'warm' : ''],
      ['破绽', e.v8ExposedT > 0 ? `${f1(e.v8ExposedT)}s · 受伤+35%` : '无'], ['攻击', f1(e.damage), 'warm'], ['移速', Math.round(e.speed).toString()]];
    if (e.type === 'thunderloach') return [['雷线', e.v8Line ? `锁定 ${f1(Math.max(0, e.v8Line.delay - e.v8Line.t))}s` : e.v8ZapT > 0 ? '雷击余波' : `CD ${f1(Math.max(0, e.v8Cd || 0))}s`, 'warm'],
      ['判定', '整条雷线 · 离开轨迹'], ['电击余震', `${f1(Math.max(0, e.v8ZapT || 0))}s`], ['攻击', f1(e.damage), 'warm']];
    if (e.type === 'crownstar') return [['再生', e.v8RegenOn ? '回血中 +3.2%/s' : `停手 ${f1(Math.max(0, 2.2 - (e.v8RegenDelay || 0)))}s 后`, e.v8RegenOn ? 'warm' : ''],
      ['棘刺蓄势', e.v8CastT > 0 ? `${f1(e.v8CastT)}s` : `CD ${f1(Math.max(0, e.shootCd || 0))}s`], ['每轮棘刺', e.elite ? '10 枚' : '7 枚'], ['攻击', f1(e.damage), 'warm']];
    if (e.type === 'barnacle') return [['落点炮', e.v8CastT > 0 ? `蓄力 ${f1(e.v8CastT)}s` : `CD ${f1(Math.max(0, e.shootCd || 0))}s`, 'warm'],
      ['爆裂弹数', e.elite ? '3 枚' : '2 枚'], ['延迟', '0.95s · 离开落点圈'], ['延迟落点', game.v8Strikes.filter(s => s.ownerId === e.id).length.toString()]];
    if (e.type === 'spinedray') return [['伏沙', e.v8Burrow === 1 ? `潜行 ${f1(e.v8SkillT || 0)}s` : e.v8Burrow === 2 ? '暗影圈追踪中' : e.v8Burrow === 3 ? '破沙硬直' : `CD ${f1(Math.max(0, e.v8Cd || 0))}s`, 'warm'],
      ['落点圈', game.v8Strikes.filter(s => s.ownerId === e.id).length ? '追踪玩家 · 离开落点' : '无'], ['破绽', e.v7Exposed ? '受伤+35%' : '无'], ['攻击', f1(e.damage), 'warm']];
    if (e.type === 'inksquid') return [['喷墨', e.v8CastT > 0 ? `蓄力 ${f1(e.v8CastT)}s` : `CD ${f1(Math.max(0, e.v8Cd || 0))}s`, 'warm'],
      ['墨雾', game.v8Strikes.some(s => s.ownerId === e.id) ? '落点预警中' : (p.v8InkT > 0 ? `遮目 ${f1(p.v8InkT)}s` : '无')],
      ['墨弹', `${e.elite ? 5 : 3} 枚 · 命中遮目`], ['攻击', f1(e.damage), 'warm']];
    return [];
  }

  function updateTelemetry(force = false) {
    const now = performance.now();
    if (!force && now - ui.telemetryAt < 80) return;
    ui.telemetryAt = now;
    const e = ui.enemy, u = UNITS[ui.type]; if (!u) return;
    const p = game.player;
    if (e) {
      const max = Math.max(1, e.maxHp), hp = Math.max(0, e.hp);
      const panelSig = `${e.id}|${Math.ceil(hp)}|${max}`;
      if (force || panelSig !== ui.lastPanel) {
        ui.lastPanel = panelSig;
        $('labObsHp').textContent = `${Math.ceil(hp)} / ${max}`;
        $('labObsBar').style.width = `${clamp(hp / max * 100, 0, 100).toFixed(1)}%`;
        $('labObsMode').textContent = enemyModeLabel(e);
      }
      const label = enemyModeLabel(e);
      $('labObsMode').textContent = label;
      const facts = factsFor(e, u), factSig = JSON.stringify(facts);
      if (force || factSig !== ui.lastFacts) {
        ui.lastFacts = factSig;
        $('labFacts').innerHTML = facts.map(([k, v, tone]) => `<span class="lab-fact ${tone || ''}"><i>${esc(k)}</i><b>${esc(v)}</b></span>`).join('');
      }
    }
    const pmax = Math.max(1, p.maxHp), php = Math.max(0, p.hp);
    const weapon = p.weapon === 0 ? '珊瑚刃' : '珠光铳';
    const playerSig = `${Math.ceil(php)}|${pmax}|${weapon}`;
    if (force || playerSig !== ui.lastPlayerHp) {
      ui.lastPlayerHp = playerSig;
      $('labPlayerName').textContent = `小鲸灵 · ${weapon}`;
      $('labPlayerHp').textContent = `${Math.ceil(php)} / ${pmax}`;
      $('labPlayerBar').style.width = `${clamp(php / pmax * 100, 0, 100).toFixed(1)}%`;
    }
    const chips = [];
    if (ui.immortal) chips.push(['cool', '不死观察 ON']);
    if (php <= 0) chips.push(['', '小鲸灵倒下 · 重新入场']);
    if (p.grabT > 0) chips.push(['', `被擒拿 <b>${f1(p.grabT)}s</b> · 挣扎 <b>${p.grabMash || 0}/${p.grabNeed || game.CRAB_KIT.grip.mash}</b>`]);
    if (p.stunT > 0) chips.push(['', `岩刺眩晕 <b>${f1(p.stunT)}s</b> · 不能动`]);
    if (p.biteT > 0) chips.push(['', `被咬住 <b>${f1(p.biteT)}s</b> · 挣扎 <b>${p.biteMash || 0}/${p.biteNeed || game.ANGLER_KIT.strugglePresses}</b>`]);
    if (p.bleedT > 0) chips.push(['', `流血 <b>${f1(p.bleedT)}s</b>`]);
    if (p.confusionT > 0) chips.push(['', `灯惑 <b>${f1(p.confusionT)}s</b> · 准星偏转`]);
    if (p.v8InkT > 0) chips.push(['', `墨雾遮目 <b>${f1(p.v8InkT)}s</b> · 视野受限 · 移速 -14%`]);
    if (p.v8ShockT > 0) chips.push(['', `雷纹麻痹 <b>${f1(p.v8ShockT)}s</b> · 移速 -45%`]);
    if (ui.enemy && !ui.enemy.dead && (ui.enemy.v8BuffAtk || ui.enemy.v8BuffSpd)) chips.push(['cool', `支援光环：${ui.enemy.v8BuffAtk ? '攻击 +20%' : ''}${ui.enemy.v8BuffAtk && ui.enemy.v8BuffSpd ? ' · ' : ''}${ui.enemy.v8BuffSpd ? '移速 +20%' : ''}`]);
    const aliveCrab = game.enemies.find(o => !o.dead && o.type === 'crab' && (game.state.mode !== 'dive' || o.aggro));
    if (aliveCrab && Math.hypot(p.x - aliveCrab.x, p.y - aliveCrab.y) <= game.CRAB_KIT.pressure.radius) chips.push(['cool', '深海压力 · 技能回速 ×0.56 · 弹道偏转']);
    if (aliveCrab && aliveCrab.shieldT > 0 && Math.hypot(p.x - aliveCrab.x, p.y - aliveCrab.y) <= game.CRAB_KIT.shield.radius) chips.push(['', '重力场 · 移速 ×0.56 · 被下压牵引']);
    if (!chips.length) chips.push(['clear', p.hp > 0 ? '清醒 · 无异常状态' : '静候入场']);
    const statusHtml = chips.map(([tone, text]) => `<span class="lab-chip ${tone}">${text}</span>`).join('');
    if (force || statusHtml !== ui.lastStatus) { ui.lastStatus = statusHtml; $('labStatus').innerHTML = statusHtml; }
  }

  function prepare(e, distance, options = {}) {
    const p = game.player;
    const keepHp = !!options.keepHp;
    for (let i = game.enemies.length - 1; i >= 0; i--) if (game.enemies[i] !== e) game.enemies.splice(i, 1);
    game.eBullets.length = 0; game.bossFx.length = 0; game.particles.length = 0;
    if (game.v8Strikes) game.v8Strikes.length = 0;
    if (game.v7Zones) game.v7Zones.length = 0;
    if (game.v7Waves) game.v7Waves.length = 0;
    if (game.v7Delayed) game.v7Delayed.length = 0;
    if (p.grabT > 0 && e.type === 'crab') game.crabEndGrab(e, true);
    p.grabT = 0; p.grabMash = 0; p.stunT = 0; p.biteT = 0; p.biteMash = 0; p.confusionT = 0; p.bleedT = 0; p.bleedTick = 0;
    p.v8InkT = 0; p.v8ShockT = 0;
    p.dashTime = 0; p.invuln = 0; p.hurtFlash = 0; p.hitFlash = 0; p.kx = 0; p.ky = 0;
    if (!keepHp) p.hp = p.maxHp;
    else if (p.hp > 0) p.hp = p.maxHp;
    const pos = pointNearPlayer(distance);
    e.x = pos.x; e.y = pos.y; e.kx = 0; e.ky = 0; e.spawnT = 0;
    e.facing = Math.atan2(p.y - e.y, p.x - e.x);
    e.stateT = 0;
    e.mode = 'idle'; e.hp = e.maxHp; e.v7Exposed = false;
    e.v8Cd = 0; e.v8CastT = 0; e.v8Shell = 0; e.v8ExposedT = 0; e.v8RegenDelay = 0;
    e.v8Line = null; e.v8ZapT = 0; e.v8LastLine = null; e.v8Burrow = 0; e.v8SkillT = 0;
    e.heraldWindT = 0; e.hornCd = 0; e.bannerCd = 0;
    if (ui.immortal && p.hp > 0) p.hp = p.maxHp;
  }

  function useAbility(action) {
    if (action === 'reset') { enterArena(); return; }
    const p = game.player;
    if (action === 'heal') { if (p.hp > 0) p.hp = p.maxHp; updateTelemetry(true); labToast('已回满潮息；异常状态仍在，方便观察叠加。'); return; }
    if (action === 'immortal') { ui.immortal = !ui.immortal; if (p.hp > 0) p.hp = p.maxHp; renderActions(); updateTelemetry(true); labToast(ui.immortal ? '不死观察已开：每帧回满生命，不取消受击、擒拿或异常状态。' : '不死观察已关：重新按真实伤害结算。'); return; }
    let e = ui.enemy;
    if (!e || e.dead || game.state.scene === 'gameover' || game.state.scene === 'reward' || game.state.scene === 'victory') e = enterArena();
    if (ui.type === 'angler' && action === 'bite' && ui.stage !== 'dive') {
      ui.stage = 'dive'; renderMeta(); e = enterArena();
      labToast('已自动切到活海床：灯鮟鱇的巨口噬咬只在这片水域生效。');
    }
    e = ui.enemy;
    const K = game.CRAB_KIT;
    if (ui.type === 'oyster') {
      prepare(e, Math.min(game.OYSTER_LASH.reach * .68, 174)); e.lashT = 0; e.lashCd = 0; e.lashHit = false; e.lashWarned = false; e.lashSwingCued = false;
    } else if (ui.type === 'shrimp') {
      prepare(e, Math.min(game.SHRIMP_LUNGE.trigger * .72, 312)); e.mode = 'idle'; e.stateT = 0; e.lungeCd = 0;
    } else if (ui.type === 'jelly') {
      prepare(e, 286); e.shootCd = 0; e.jellyCastT = 0; e.mode = 'idle';
    } else if (ui.type === 'angler') {
      if (action === 'lamp') {
        prepare(e, Math.min(game.ANGLER_KIT.chaosRadius * .82, 142));
        e.mode = 'idle'; e.stateT = 0; e.lampWarnT = .4; e.lampCd = 3.2; e.biteCd = 3.2; e.biteWarnT = 0; e.lampFlashT = 0;
        game.syncAnglerLamp(e);
      } else if (action === 'bite') {
        prepare(e, Math.min(game.ANGLER_KIT.biteTrigger * .66, 98));
        e.mode = 'idle'; e.stateT = 0; e.lampCd = 3.2; e.lampWarnT = 0; e.biteCd = 0; e.biteWarnT = 0; e.biteConnected = false; e.lampFlashT = 0;
        game.syncAnglerLamp(e);
        game.startAnglerBite(e, p.x - e.x, p.y - e.y, Math.hypot(p.x - e.x, p.y - e.y));
      }
    } else if (ui.type === 'crab') {
      if (action === 'roar') {
        prepare(e, 288); e.introDone = false; e.mode = 'idle'; e.stateT = 0; e.roarT = 0; e.roarMouth = 0; e.contactCd = .24;
      } else if (action === 'slam') {
        prepare(e, 244); e.introDone = true; e.mode = 'idle'; e.stateT = 0; e.roarT = 0; e.roarMouth = 0; e.shieldT = 0; e.grabResolved = true;
        game.crabStartSlam(e);
      } else if (action === 'grip') {
        prepare(e, 230); e.introDone = true; e.mode = 'gripWarn'; e.stateT = K.grip.warn; e.roarT = 0; e.roarMouth = 0; e.shieldT = 0;
        e.facing = Math.atan2(p.y - e.y, p.x - e.x); e.gripCd = 0; e.grabResolved = false; e.slamCd = Math.max(e.slamCd, 2);
      } else if (action === 'shield') {
        prepare(e, 238); e.introDone = true; e.mode = 'idle'; e.stateT = 0; e.roarT = 0; e.roarMouth = 0; e.shieldCd = 0; e.shieldT = 0;
        e.gripCd = Math.max(e.gripCd, 2); e.slamCd = Math.max(e.slamCd, 2);
      } else if (action === 'ward') {
        prepare(e, 188); e.introDone = true; e.mode = 'idle'; e.stateT = 0; e.roarT = 0; e.roarMouth = 0; e.shieldT = 0; e.gripCd = Math.max(e.gripCd, 2); e.slamCd = Math.max(e.slamCd, 2);
        e.ward = K.ward.store - 1; e.wardLockT = 0; e.wardPulseT = 0; e.wardFlash = 0;
        game.damageEnemy(e, 10, 0, 0);
        labToast('演示受击：巨螯受到 10 点原始伤害，其中一部分折成古纹蓄能；这次命中让古纹蓄满并释放反震。');
      } else if (action === 'phase') {
        prepare(e, 254); e.introDone = true; e.mode = 'idle'; e.stateT = 0; e.roarT = 0; e.roarMouth = 0; e.shieldT = 0;
        e.hp = Math.max(1, Math.round(e.maxHp * .46)); e.phaseTwo = false; e.wardLockT = Math.max(e.wardLockT, .1);
      }
    } else if (ui.type === 'horner' || ui.type === 'vice') {
      prepare(e, 250);
      e.heraldWindT = .34; e.heraldAim = Math.atan2(p.y - e.y, p.x - e.x); e.heraldMode = ui.type;
      if (ui.type === 'vice') e.bannerCd = 99; else e.hornCd = 99;
      labToast(ui.type === 'vice' ? '暗潮旗手展旗：250 范围内友军移速 +20%，破防或死亡后立刻失效。' : '潮号手吹奏：250 范围内友军攻击 +20%，破防或死亡后立刻失效。');
    } else if (ui.type === 'v7shark') {
      if (action === 'tail') {
        prepare(e, 300); e.v7Next = 2; e.v7Cd = 99; e.v7Skill = 'tailWind'; e.v7SkillT = .58; e.mode = 'tailWind'; e.contactCd = 999; e.v7Aim = Math.atan2(p.y - e.y, p.x - e.x);
      } else if (action === 'dash') {
        prepare(e, 320); e.v7Next = 2; e.v7Cd = 99; e.v7Skill = 'dashWind'; e.v7SkillT = .44; e.v7DashLeft = e.v7Enraged ? 5 : 3; e.mode = 'dashWind'; e.contactCd = 999; e.v7Aim = Math.atan2(p.y - e.y, p.x - e.x);
      } else if (action === 'mire') {
        prepare(e, 320); e.v7Next = 2; e.v7Cd = 99; e.v7Skill = 'mireDive'; e.v7SkillT = .82; e.mode = 'mireDive'; e.contactCd = 999;
      } else if (action === 'enrage') {
        prepare(e, 300); e.hp = Math.max(1, Math.round(e.maxHp * .55)); e.v7Enraged = false; e.v7EnrageAnim = 0; e.v7Cd = .1; e.v7Next = 0; e.v7Skill = null; e.contactCd = 0;
        labToast('刃鲨已压到半血：下一帧将进入 1.65 秒狂暴转阶段，随后红青纹与招式加速。');
      }
    } else if (ui.type === 'reefturtle') {
      prepare(e, 250); e.v8Cd = 99; e.v8Shell = 2.4; e.mode = 'shell'; e.contactCd = .2;
      labToast('礁甲龟缩壳 2.4 秒：所受伤害 ×0.28。用架势破防可震碎礁壳并暴露破绽。');
    } else if (ui.type === 'barnacle') {
      prepare(e, 360); e.v8CastT = .68; e.mode = 'cast';
    } else if (ui.type === 'thunderloach') {
      prepare(e, 330); e.v8Cd = 0; e.mode = 'idle';
      labToast('雷纹电鳗正在瞄准：黄色雷线扫过整条轨迹，约 0.86 秒后沿整条雷线电击；离开轨迹即可躲开。');
    } else if (ui.type === 'crownstar') {
      prepare(e, 260); e.v8CastT = .6; e.mode = 'cast';
    } else if (ui.type === 'spinedray') {
      prepare(e, 320); e.v8Cd = 0; e.mode = 'idle';
      labToast('刺尾鳐将下潜并追踪玩家脚下生成暗影圈；约 1.15 秒后破沙，离开落点圈即可躲开。');
    } else if (ui.type === 'inksquid') {
      prepare(e, 320); e.v8CastT = .7; e.mode = 'cast';
      labToast('墨囊乌贼将喷出墨弹并在玩家脚下留下墨雾；沾到墨雾或墨弹会遮目并减速。');
    }
    updateTelemetry(true);
  }

  function setCollapsed(collapsed) {
    ui.collapsed = !!collapsed;
    document.body.classList.toggle('lab-collapsed', ui.collapsed);
    const panel = $('unitLab'); if (panel) panel.inert = ui.collapsed;
    const tab = $('labTab'); if (tab) tab.setAttribute('aria-expanded', String(!ui.collapsed));
  }

  function bind() {
    $('labUnits').addEventListener('click', ev => {
      const b = ev.target.closest('[data-lab-unit]'); if (!b) return;
      const type = b.dataset.labUnit; if (!UNITS[type] || type === ui.type) return;
      ui.type = type; ui.elite = !!ui.prefs[type];
      renderUnits(); renderMeta(); enterArena();
    });
    $('labElite').addEventListener('click', () => {
      const u = UNITS[ui.type]; if (u.fixedElite || u.boss) return;
      ui.elite = !ui.elite; ui.prefs[ui.type] = ui.elite;
      renderMeta(); enterArena(); labToast(`${u.name} · 已切换为${ui.elite ? '精锐形态' : '普通形态'}。`);
    });
    for (const b of document.querySelectorAll('[data-lab-stage]')) {
      b.addEventListener('click', () => {
        const stage = b.dataset.labStage;
        if (stage === 'classic' && UNITS[ui.type].diveOnly) { b.disabled = true; return; }
        if (stage === ui.stage || !['classic', 'dive'].includes(stage)) return;
        ui.stage = stage; renderMeta(); enterArena();
        labToast(stage === 'dive' ? '已进入活海床：潜游操作与灯鮟鱇噬咬可用。' : '已回到经典房：干净单挑场，所有对手直接苏醒。');
      });
    }
    $('labActions').addEventListener('click', ev => {
      const b = ev.target.closest('[data-lab-act]'); if (b) useAbility(b.dataset.labAct);
    });
    $('labFold').addEventListener('click', () => setCollapsed(true));
    $('labTab').addEventListener('click', () => setCollapsed(false));
    window.addEventListener('keydown', ev => {
      if (ev.key === 'F2') { ev.preventDefault(); setCollapsed(!ui.collapsed); }
    });
  }

  function frame(now) {
    const s = game.state, p = game.player;
    if (s.clearing) s.clearTimer = Math.max(s.clearTimer || 0, 1e9);
    if (ui.immortal && ui.enemy && (s.scene === 'playing' || s.scene === 'dive') && p.hp > 0) p.hp = p.maxHp;
    if (now - ui.telemetryAt >= 80) updateTelemetry();
    requestAnimationFrame(frame);
  }

  function boot() {
    document.title = '潮汐遗迹 · 单位试验场';
    document.body.insertAdjacentHTML('beforeend', markup);
    document.body.classList.add('lab-test');
    $('labHash').textContent = meta.mainHash ? `正式版同源 ${meta.mainHash.slice(0, 12)}` : '同源构建';
    renderUnits(); renderMeta(); bind();
    if (window.innerWidth < 700) setCollapsed(true);
    enterArena();
    requestAnimationFrame(frame);
    window.__tideLab = { get type() { return ui.type; }, get stage() { return ui.stage; }, get enemy() { return ui.enemy; }, get immortal() { return ui.immortal; }, enterArena, useAbility, setCollapsed };
  }

  boot();
})();

/**
 * 烬誓之旅 · v3.0「第三幕·烬海彼岸」界面与流程整合
 * - 4 角色标题 / 幕进度 / 牌组预览 / 3.0.0 更新公告 / 设置（文本速度、已读跳过）
 * - 战斗 HUD：余烬护盾条、灼痕计数、首领阶段指示、回合结束引爆提示
 * - 图鉴第 8 栏「剧情与结局」、统计幕/结局筛选与结局收集、历史结局标注
 * - 终局流程：击败无昼之王 → 终局抉择 → 结局页
 * 全部 DOM 动态注入，index.html 只加少量标签；全部本地资源，无外网请求。
 */
(function (root) {
  'use strict';
  var VERSION = '3.2.1';
  var NOTICE_VERSION = '3.2.0';   // 公告内容仍是 3.2.0 大版本更新：已读判重沿用 3.2.0，避免 v3.2.1 补丁重复弹公告
  var NOTICE_KEY = 'lastSeenVersion';
  var settings = { textSpeed: 'normal', skipReadStory: false, lastSeenVersion: '' };
  var oldTitleOverride = null;

  function byId(id) { return typeof document !== 'undefined' ? document.getElementById(id) : null; }
  function isEn() { return typeof document !== 'undefined' && document.body && document.body.classList.contains('lang-en'); }
  function tr(zh, en) { return isEn() ? en : zh; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function story() { return root.V30Story || null; }
  function rules() { return root.BattleRules || null; }
  function battleApi() { return root.__battle || null; }
  function getState() { var b = battleApi(); try { return b && b.getState ? b.getState() : null; } catch (e) { return null; } }
  function getRun() { var b = battleApi(); try { return b && b.getRun ? b.getRun() : null; } catch (e) { return null; } }
  function hasV30Attr(o) { return !!(o && (o.act3Enabled === false || o.act3 === false)); }

  /* ---------------- 设置 ---------------- */
  function getSettings() { return { textSpeed: settings.textSpeed, skipReadStory: !!settings.skipReadStory, lastSeenVersion: settings.lastSeenVersion }; }
  function collect() { return { textSpeed: settings.textSpeed, skipReadStory: !!settings.skipReadStory, lastSeenVersion: settings.lastSeenVersion || '' }; }
  function applySettings(s) {
    if (!s) return;
    settings.textSpeed = (s.textSpeed === 'fast' || s.textSpeed === 'instant') ? s.textSpeed : 'normal';
    settings.skipReadStory = !!s.skipReadStory;
    settings.lastSeenVersion = typeof s.lastSeenVersion === 'string' ? s.lastSeenVersion : '';
    syncSettingsUI();
  }
  function persistNow() {
    var b = battleApi();
    if (b && typeof b.persistSettings === 'function') { try { b.persistSettings(); return; } catch (e) { /* 回落 */ } }
    if (typeof root.persistSettings === 'function') { try { root.persistSettings(); return; } catch (e2) { /* 回落 */ } }
    try {
      var cur = {}; try { cur = JSON.parse(root.localStorage.getItem('cb.settings.v1') || '{}') || {}; } catch (e3) { cur = {}; }
      root.localStorage.setItem('cb.settings.v1', JSON.stringify(Object.assign({}, cur, collect())));
    } catch (e4) { /* 忽略 */ }
  }
  function setSettings(patch) {
    var p = patch || {};
    if (p.textSpeed === 'normal' || p.textSpeed === 'fast' || p.textSpeed === 'instant') settings.textSpeed = p.textSpeed;
    if (p.skipReadStory != null) settings.skipReadStory = !!p.skipReadStory;
    if (typeof p.lastSeenVersion === 'string') settings.lastSeenVersion = p.lastSeenVersion;
    persistNow();
    syncSettingsUI();
    return getSettings();
  }
  function ensureSettingsUI() {
    var view = byId('settings');
    if (!view || byId('v30TextSpeed')) return;
    var foot = view.querySelector('.settings-foot');
    if (!foot) return;
    var row = document.createElement('div');
    row.className = 'set-row v30-set-story';
    row.innerHTML = '<label>剧情文本速度</label>' +
      '<div class="seg-opts" id="v30TextSpeed" role="group" aria-label="剧情文本速度">' +
        '<button type="button" class="seg-opt" data-v30-speed="normal">标准</button>' +
        '<button type="button" class="seg-opt" data-v30-speed="fast">快速</button>' +
        '<button type="button" class="seg-opt" data-v30-speed="instant">瞬显</button>' +
      '</div>' +
      '<button type="button" class="set-toggle" id="v30SkipRead">已读剧情自动快进：关</button>' +
      '<span class="set-note">文本速度仅影响第三幕剧情与结局文字；已读快进不会跳过支线与终局抉择</span>';
    foot.parentNode.insertBefore(row, foot);
    row.addEventListener('click', function (ev) {
      var sp = ev.target.closest && ev.target.closest('[data-v30-speed]');
      if (sp) { setSettings({ textSpeed: sp.dataset.v30Speed }); if (root.Sound && Sound.tone) Sound.tone(640, 0.05, 'triangle', 0.02); return; }
      var sk = ev.target.closest && ev.target.closest('#v30SkipRead');
      if (sk) { setSettings({ skipReadStory: !settings.skipReadStory }); if (root.Sound && Sound.tone) Sound.tone(520, 0.05, 'triangle', 0.02); }
    });
    syncSettingsUI();
  }
  function syncSettingsUI() {
    var box = byId('v30TextSpeed');
    var row = box && box.closest ? box.closest('.v30-set-story') : null;
    if (row) {
      var lb = row.querySelector('label'); if (lb) lb.textContent = tr('剧情文本速度', 'Story Text Speed');
      box.setAttribute('aria-label', tr('剧情文本速度', 'Story Text Speed'));
      var names = { normal: ['标准', 'Normal'], fast: ['快速', 'Fast'], instant: ['瞬显', 'Instant'] };
      box.querySelectorAll('[data-v30-speed]').forEach(function (b) {
        var nm = names[b.dataset.v30Speed] || ['标准', 'Normal']; b.textContent = tr(nm[0], nm[1]);
        b.classList.toggle('on', b.dataset.v30Speed === settings.textSpeed);
      });
      var note = row.querySelector('.set-note');
      if (note) note.textContent = tr('文本速度仅影响第三幕剧情与结局文字；已读快进不会跳过支线与终局抉择', 'Text speed affects Act III story and endings only; auto-skip never skips side stories or the final choice.');
    }
    var sk = byId('v30SkipRead');
    if (sk) { sk.textContent = tr('已读剧情自动快进：', 'Auto-skip read story: ') + (settings.skipReadStory ? tr('开', 'On') : tr('关', 'Off')); sk.classList.toggle('on', !!settings.skipReadStory); }
  }

  /* ---------------- 角色解锁 ---------------- */
  /* v3.1：灰烬行者改为「首次击败第一幕首领」解锁（成就 act1_clear 持久化在 cb.ach.v1）；
     已读过幕间的老存档同样视为已解锁，避免回退锁死。 */
  function achUnlocked(id) {
    try {
      var raw = root.localStorage.getItem('cb.ach.v1');
      var doc = raw ? JSON.parse(raw) : null;
      return !!(doc && doc.unlocked && doc.unlocked[id] != null);
    } catch (e) { return false; }
  }
  function isCharUnlocked() {
    var s = story();
    if (achUnlocked('act1_clear')) return true;
    if (!s || typeof s.readPrologue !== 'function') return false;
    return !!s.readPrologue().done;
  }
  function onLockedCharClick() {
    if (root.Toast && Toast.show) Toast.show(tr('击败第一幕首领后解锁灰烬行者（通关第二幕可先读幕间）', 'Defeat the Act I boss to unlock the Ash Wanderer (clear Act II to read the Interlude first)'));
    // 幕间仍按原条件（通关第二幕）开放：仅在已解锁时才顺带打开预览
    var interlude = false;
    try {
      var rec = JSON.parse(root.localStorage.getItem('cb.records.v1') || 'null');
      interlude = !!((rec && (rec.wins || 0) >= 1) || achUnlocked('first_win') || achUnlocked('full_clear'));
    } catch (e) { interlude = false; }
    if (interlude && root.V27 && typeof root.V27.openPrologue === 'function') {
      try { root.V27.openPrologue({ replay: isCharUnlocked() }); } catch (e) { /* 回落提示 */ }
    }
  }

  /* ---------------- 3.0.0 更新公告 ---------------- */
  function openNotice(opts) {
    if (typeof document === 'undefined') return false;
    var el = byId('v30Notice');
    var lc = isEn() ? 'en' : 'zh';
    if (el && el.dataset.lang !== lc) { if (el.parentNode) el.parentNode.removeChild(el); el = null; }
    if (!el) {
      el = document.createElement('div');
      el.id = 'v30Notice';
      el.dataset.lang = lc;
      el.className = 'overlay meta-view v30-notice';
      el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', tr('3.2.0 更新内容', '3.2.0 Update Notes'));
      el.innerHTML =
        '<div class="overlay-box meta-box v30-notice-box">' +
          '<div class="meta-head"><h2>' + tr('3.2.0 · 烬海彼岸', '3.2.0 · The Ember Shore') + '</h2><span class="meta-count">' + tr('大版本更新', 'Major Update') + '</span><button type="button" class="meta-close" id="v30NoticeClose">' + tr('关闭', 'Close') + '</button></div>' +
          '<p class="overlay-sub">' + tr('第三幕正式开放：七层烬海、三阶段最终首领无昼之王、第四角色灰烬行者、四条角色支线与四个结局；v3.2 同步界面精修、纯单机收口与三主题 / 英文排版。', 'Act III is open: seven layers of the Ember Shore, the three-phase Sunless King, the Ash Wanderer, four side stories and four endings; v3.2 adds the UI pass, offline-only cleanup and theme / English polish.') + '</p>' +
          '<div class="v30-notice-grid">' +
            '<button type="button" class="v30-ncard" data-v30-go="act"><b>🌊 ' + tr('第三幕 · 烬海彼岸', 'Act III · The Ember Shore') + '</b><span>' + tr('7 层 17 节点 · 6 名新敌 · 无昼之王三阶段（66% 逆日 / 33% 无昼）', '7 rows, 17 nodes · 6 new foes · 3-phase Sunless King (66% / 33%)') + '</span></button>' +
            '<button type="button" class="v30-ncard" data-v30-go="story"><b>📖 ' + tr('剧情与四个结局', 'Story & Four Endings') + '</b><span>' + tr('幕间归潮、四条角色支线、终局抉择；重燃 / 断誓 / 承冠 / 隐藏「彼岸无王」', 'Interlude, four side stories, final choice; Rekindle / Break / Crown / hidden Shore') + '</span></button>' +
            '<button type="button" class="v30-ncard" data-v30-go="ash"><b>✹ ' + tr('第四角色 · 灰烬行者', 'New Character · Ash Wanderer') + '</b><span>' + tr('70 生命 · 24 张牌 · 余烬护盾 / 灼痕 / 引爆；击败第一幕首领解锁', '70 HP · 24 cards · Ember Shield / Scorch / Detonate; defeat the Act I boss to unlock') + '</span></button>' +
            '<button type="button" class="v30-ncard" data-v30-go="codex"><b>🗂 ' + tr('图鉴与界面升级', 'Codex & UI Upgrade') + '</b><span>' + tr('16 张新卡、4 遗物、3 药水、8 成就、余烬试炼；HUD 护盾条与灼痕提示', '16 cards, 4 relics, 3 potions, 8 achievements, Ember Trial; HUD shield bar and Scorch hints') + '</span></button>' +
          '</div>' +
          '<div class="v30-notice-foot"><span class="v30-notice-note">' + tr('可随时在图鉴「剧情与结局」回看已解锁内容；本版本不包含第四幕或进阶 6–10。', 'Replay unlocked content anytime in Codex → Story & Endings. This version has no Act IV or Ascension 6–10.') + '</span>' +
          '<div class="v30-notice-acts"><button type="button" class="v30-sbtn" id="v30NoticeReplay">' + tr('进入演练场', 'Enter Trial Hall') + '</button><button type="button" class="v30-sbtn primary" id="v30NoticeOk">' + tr('开始旅程', 'Begin Journey') + '</button></div></div>' +
        '</div>';
      document.body.appendChild(el);
      el.addEventListener('click', function (ev) {
        if (ev.target === el || ev.target.closest('#v30NoticeClose') || ev.target.closest('#v30NoticeOk')) { closeNotice(true); return; }
        if (ev.target.closest('#v30NoticeReplay')) {
          closeNotice(true);
          if (root.V25 && typeof root.V25.openTrialHall === 'function') root.V25.openTrialHall();
          return;
        }
        var go = ev.target.closest && ev.target.closest('[data-v30-go]');
        if (go) handleNoticeGo(go.dataset.v30Go, el);
      });
    }
    el.classList.add('show');
    document.body.classList.add('v30-notice-open');
    if (opts && opts.force) el.dataset.force = '1';
    return true;
  }
  function closeNotice(mark) {
    var el = byId('v30Notice');
    if (el) el.classList.remove('show');
    document.body.classList.remove('v30-notice-open');
    if (mark !== false) {
      settings.lastSeenVersion = NOTICE_VERSION;
      persistNow();
    }
  }
  function handleNoticeGo(dest, host) {
    if (dest === 'story') {
      closeNotice();
      var c = byId('titleCodex');
      if (c) c.click();
      setTimeout(function () { if (root.__battle && root.__battle.setCodexTab) root.__battle.setCodexTab('act3'); }, 40);
      return;
    }
    if (dest === 'codex') { closeNotice(); var c2 = byId('titleCodex'); if (c2) c2.click(); return; }
    if (dest === 'ash') {
      closeNotice();
      var tab = document.querySelector('#charOpts .char-opt[data-char="ash_wanderer"]');
      if (tab) { tab.scrollIntoView({ block: 'nearest' }); tab.classList.add('v30-pulse'); setTimeout(function () { tab.classList.remove('v30-pulse'); }, 900); }
      return;
    }
    if (dest === 'act') {
      closeNotice();
      if (root.V25 && root.V25.openTrialHall) root.V25.openTrialHall();
      return;
    }
  }
  function markSeenNoticeIfNeeded() {
    if (settings.lastSeenVersion === NOTICE_VERSION) return false;
    openNotice({});
    return true;
  }

  /* ---------------- 标题扩展：三幕进度 / 牌组预览 ---------------- */
  function selectedCharId() {
    var on = document.querySelector('#charOpts .char-opt.on');
    return (on && on.dataset.char) || 'knight';
  }
  function decorateTitle() {
    if (typeof document === 'undefined') return;
    var screen = byId('titleScreen');
    if (!screen) return;
    // 隐藏 2.7 的第三幕预告 / 角色预热文案，保留可点击入口但改由 3.0 接管
    screen.classList.add('v30-title');
    var cr = byId('charOpts');
    if (cr && !byId('v30TitleProgress')) {
      var box = document.createElement('div');
      box.id = 'v30TitleProgress';
      box.className = 'v30-act-progress';
      cr.parentNode.insertBefore(box, cr);
    }
    refreshTitleExtras();
    ensureEmberButton();
    ensureTitleMore();
    // 第 8 栏图鉴
    var tabs = byId('codexTabs');
    if (tabs) {
      var tabEl = tabs.querySelector('[data-tab="act3"]');
      if (!tabEl) {
        tabEl = document.createElement('button');
        tabEl.type = 'button'; tabEl.className = 'codex-tab'; tabEl.dataset.tab = 'act3';
        tabs.appendChild(tabEl);
      }
      tabEl.dataset.v30 = '1';
      tabEl.textContent = tr('剧情与结局', 'Story & Endings');
    }
  }
  function refreshTitleExtras() {
    if (typeof document === 'undefined') return;
    var box = byId('v30TitleProgress');
    var s = story(); var R = rules();
    if (!box) return;
    var arch = s ? s.loadArchive() : { seen: {}, side: {}, endings: { seen: {} } };
    var proDone = isCharUnlocked();
    var endCnt = s ? s.endingCount(arch) : 0;
    var sideCnt = s ? s.SIDE_IDS.filter(function (k) { return !!arch.side[k]; }).length : 0;
    var hasRuns = false; try { hasRuns = !!(root.CardSave && root.CardSave.latestSaveSlot && root.CardSave.latestSaveSlot()); } catch (e) { hasRuns = false; }
    box.innerHTML =
      '<div class="v30-ap-head"><span class="v30-ap-cap">' + tr('三幕征程', 'Three-Act Journey') + '</span><span class="v30-ap-note">' + (proDone ? tr('灰烬行者已解锁 · 幕间可回看', 'Ash Wanderer unlocked · Interlude replayable') : tr('击败第一幕首领解锁灰烬行者；通关第二幕可读幕间', 'Defeat the Act I boss to unlock the Ash Wanderer; clear Act II to read the Interlude')) + '</span></div>' +
      '<ol class="v30-ap-track">' +
        '<li class="on"><i>I</i><b>' + tr('余烬回廊', 'Ember Cloister') + '</b><em>' + tr('骸骨魔王', 'Bone Sovereign') + '</em></li>' +
        '<li class="on"><i>II</i><b>' + tr('永夜王庭', 'Evernight Court') + '</b><em>' + tr('阿撒兹', 'Azaz') + '</em></li>' +
        '<li class="on"><i>III</i><b>' + tr('烬海彼岸', 'The Ember Shore') + '</b><em>' + tr('无昼之王', 'The Sunless King') + '</em></li>' +
      '</ol>' +
      '<div class="v30-ap-meta"><span>' + tr('结局', 'Endings') + ' <b>' + endCnt + '/4</b></span><span>' + tr('支线', 'Side Stories') + ' <b>' + sideCnt + '/4</b></span>' + (hasRuns ? '<span class="v30-ap-save">' + tr('可继续未完成征程', 'Unfinished run available') + '</span>' : '') + '</div>' +
      '<div class="v30-deck-prev" id="v30DeckPrev"></div>';
    var chId = selectedCharId();
    var CH = (R && R.CHARACTERS) ? R.CHARACTERS : {};
    var c = CH[chId];
    var prev = byId('v30DeckPrev');
    if (prev && c) {
      var locked = chId === 'ash_wanderer' && !proDone;
      var counts = {}; (c.deck || []).forEach(function (id) { counts[id] = (counts[id] || 0) + 1; });
      var chips = Object.keys(counts).map(function (id) {
        var cd = R.CARDS[id] || { name: id };
        return '<span class="v30-dchip">' + esc(cd.name) + (counts[id] > 1 ? ' ×' + counts[id] : '') + '</span>';
      }).join('');
      prev.innerHTML = '<div class="v30-dp-head"><b>' + esc(tr(c.short, c.shortEn || c.nameEn || c.short)) + ' · ' + tr('起始牌组', 'Starter Deck') + '</b><span>' + (c.deck || []).length + tr(' 张 · ', ' cards · ') + c.maxHp + tr(' 生命', ' HP') + '</span></div>' +
        (locked ? '<p class="v30-dp-lock">' + tr('击败第一幕首领后解锁；通关第二幕可先读幕间。', 'Unlocks after defeating the Act I boss; clear Act II to read the Interlude first.') + '</p>' : '<div class="v30-dp-chips">' + chips + '</div>');
    }
    syncAscDesc();
  }

  /* ---------------- 战斗 HUD 扩展 ---------------- */
  function ensureEndHint() {
    var btn = byId('endTurn');
    if (!btn || !btn.parentNode) return null;
    var hint = byId('v30EndHint');
    if (!hint) {
      hint = document.createElement('div');
      hint.id = 'v30EndHint';
      hint.className = 'v30-end-hint';
      hint.hidden = true;
      btn.parentNode.insertBefore(hint, btn);
      hint.addEventListener('click', function (ev) { ev.stopPropagation(); });
    }
    return hint;
  }
  function decorateBattle() {
    if (typeof document === 'undefined') return;
    var S = getState(); var R = rules();
    if (!S || !R) return;
    var Run = getRun();
    var chId = (S.player && S.player.charId) || (Run && Run.charId) || 'knight';
    var chapter = Run ? (R.runChapter ? R.runChapter(Run) : (Run.chapter || 1)) : 1;
    document.body.classList.toggle('v30-ash', chId === 'ash_wanderer');
    document.body.classList.toggle('v30-act3', chapter >= 3);
    document.body.dataset.act = String(chapter);
    // 玩家余烬护盾条（无护盾不占位）
    var pp = byId('playerPanel');
    if (pp) {
      var oldEs = pp.querySelector('.v30-ember-bar');
      if (oldEs) oldEs.remove();
      var es = Math.max(0, (S.player && S.player.emberShield) || 0);
      if (es > 0) {
        var pips = '';
        for (var i = 1; i <= 12; i++) pips += '<i class="' + (i <= es ? 'on' : '') + '"></i>';
        var bar = document.createElement('div');
        bar.className = 'v30-ember-bar' + (es >= 12 ? ' full' : '');
        bar.id = 'v30EmberBar';
        bar.title = tr('余烬护盾：受击顺序 护甲 → 余烬护盾 → 生命；归零触发碎盾', 'Ember Shield: Armor → Ember Shield → HP; shatters at zero');
        bar.innerHTML = '<span class="v30-es-label">⬡ ' + tr('余烬护盾', 'Ember Shield') + ' <b>' + es + '</b>/12</span><span class="v30-es-pips" aria-hidden="true">' + pips + '</span>';
        pp.appendChild(bar);
      }
    }
    // 敌人：灼痕计数 / 首领阶段
    var panels = [];
    var multi = document.querySelectorAll('.enemy-panel-item[data-uid]');
    if (multi && multi.length) multi.forEach(function (el) { panels.push({ el: el, uid: el.dataset.uid }); });
    else if (byId('enemyPanel')) panels.push({ el: byId('enemyPanel'), uid: null });
    panels.forEach(function (p) {
      var u = null;
      if (p.uid && Array.isArray(S.enemies)) u = S.enemies.filter(function (x) { return x && x.uid === p.uid; })[0];
      if (!u) u = (S.enemies && S.enemies.length > 1 ? (S.enemy || null) : (S.enemy || (S.enemies && S.enemies[0])));
      if (!u) return;
      var old = p.el.querySelector('.v30-enemy-extras');
      if (old) old.remove();
      var sc = Math.max(0, (u.status && u.status.scorch) || 0);
      var extra = document.createElement('div');
      extra.className = 'v30-enemy-extras';
      var html = '';
      if (sc > 0) html += '<span class="v30-scorch-chip" title="' + esc(tr('灼痕：敌方回合结束自动引爆，每层 2 点无视护甲伤害', 'Scorch: detonates at end of enemy turn, 2 unblockable damage per stack')) + '">✹ ' + tr('灼痕', 'Scorch') + ' <b>' + sc + '</b>/5</span>';
      if (Array.isArray(u.phases) && u.phases.length) {
        var ph = u.phase || 1;
        var dots = u.phases.map(function (x) { return '<i class="' + (x.id <= ph ? 'on' : '') + '"></i>'; }).join('');
        var cur = u.phases[ph - 1] || u.phases[0];
        html += '<span class="v30-boss-phase" data-phase="' + ph + '" title="' + esc(tr('阶段阈值：66% 逆日 / 33% 无昼', 'Phase thresholds: 66% Reversed Sun / 33% Sunless')) + '"><em>' + tr('阶段 ', 'Phase ') + ph + '/3</em>' + tr(cur.name, cur.nameEn || cur.name) + '<span class="v30-bp-dots">' + dots + '</span></span>';
      }
      if (!html) return;
      extra.innerHTML = html;
      p.el.classList.add('v30-has-extras');
      p.el.appendChild(extra);
    });
    // 回合结束提示
    var hint = ensureEndHint();
    if (hint) {
      var alive = R.aliveEnemies ? R.aliveEnemies(S) : [];
      var total = 0; alive.forEach(function (e) { total += Math.max(0, (e.status && e.status.scorch) || 0); });
      if (total > 0) {
        hint.hidden = false;
        hint.innerHTML = '✹ ' + tr('结束回合将引爆 ', 'End turn detonates ') + '<b>' + total + '</b>' + tr(' 层灼痕 → ', ' Scorch → ') + '<b>' + (total * 2) + '</b>' + tr(' 点无视护甲伤害', ' unblockable damage');
      } else hint.hidden = true;
    }
    // 4 敌以上 / 5 敌布局时的窄屏阶段名压缩已由 CSS 处理
  }

  /* ---------------- 地图装饰 ---------------- */
  function decorateMap() {
    if (typeof document === 'undefined') return;
    var Run = getRun(); var R = rules();
    var ch = Run && R ? (R.runChapter ? R.runChapter(Run) : (Run.chapter || 1)) : 1;
    document.body.classList.toggle('v30-act3', ch >= 3);
    var map = byId('map') || byId('mapView');
    if (!map) return;
    map.classList.toggle('v30-act3-map', ch >= 3);
    if (ch < 3) return;
    var legend = map.querySelector('.v30-map-legend');
    var lc = isEn() ? 'en' : 'zh';
    if (legend && legend.dataset.lang !== lc) { legend.remove(); legend = null; }
    if (!legend) {
      legend = document.createElement('div');
      legend.className = 'v30-map-legend';
      legend.dataset.lang = lc;
      legend.innerHTML = '<span><i class="dot side"></i>' + tr('支线节点层：第 2 / 3 / 5 / 6 层入口', 'Side-story rows: entry on rows 2 / 3 / 5 / 6') + '</span><span><i class="dot boss"></i>' + tr('终点：无昼之王·奥瑞克', 'Final boss: Aureck, the Sunless King') + '</span><span><i class="dot tide"></i>' + tr('烬海彼岸：7 层 17 节点', 'The Ember Shore: 7 rows, 17 nodes') + '</span>';
      var grid = map.querySelector('.map-box') || map.querySelector('.map-grid') || map.querySelector('.map-track') || map.querySelector('.overlay-box') || map;
      grid.appendChild(legend);
    }
    // 为对应层节点添加支线小标记
    try {
      var rm = R.getRunMap(Run);
      var nodes = rm.nodes || [];
      nodes.forEach(function (n) {
        var el = map.querySelector('[data-node="' + n.id + '"]') || map.querySelector('[data-pos="' + n.id + '"]');
        if (el && n.row >= 0 && n.row <= 6) {
          var side = n.row === 1 ? tr('薇拉', 'Vera') : n.row === 2 ? tr('伊瑟兰', 'Iseran') : n.row === 4 ? tr('莫恩', 'Morn') : n.row === 5 ? tr('灰烬行者', 'Ash Wanderer') : '';
          if (side && !el.dataset.v30Side) { el.dataset.v30Side = side; el.classList.add('v30-side-row'); el.title = (el.title ? el.title + ' · ' : '') + tr('入口支线：', 'Side story: ') + side; }
        }
      });
    } catch (e) { /* 忽略 */ }
  }

  /* ---------------- 图鉴「剧情与结局」 ---------------- */
  function act3CodexEntries() {
    var s = story(); var R = rules();
    if (!s) return [];
    var arch = s.loadArchive();
    var pro = s.readPrologue();
    var out = [];
    var proChoicesZh = pro.choices.length ? pro.choices.map(function (c) { return c === 'remember' ? '记住约定' : c === 'forget' ? '忘掉约定' : c; }).join(' / ') : '已跳过选择';
    var proChoicesEn = pro.choices.length ? pro.choices.map(function (c) { return c === 'remember' ? 'Kept the promise' : c === 'forget' ? 'Forgot the promise' : c; }).join(' / ') : 'Choices skipped';
    out.push({ glyph: '✦', key: 'prologue', title: '序章 · 余烬彼岸', titleEn: 'Interlude · The Ember Shore', sub: pro.done ? '已收录 · 可回看（' + proChoicesZh + '）' : '通关第二幕并完成序章解锁', subEn: pro.done ? 'Archived · click to replay (' + proChoicesEn + ')' : 'Clear Act II and finish the Interlude to unlock' });
    var seenInter = arch.seen.interlude, seenLand = arch.seen.landing;
    out.push({ glyph: 'I', title: '第一幕 · 余烬回廊', titleEn: 'Act I · Ember Cloister', sub: '七层分支 · 首领骸骨魔王 · 余烬王城的旧路', subEn: 'Seven-floor branch · Boss: Bone Sovereign · old road of the Ember Court' });
    out.push({ glyph: 'II', title: '第二幕 · 永夜王庭', titleEn: 'Act II · Eternal Night Court', sub: '七层分支 · 首领阿撒兹 · 长夜与血月下的王庭', subEn: 'Seven-floor branch · Boss: Azaz · the court beneath endless night and the blood moon' });
    out.push({ glyph: '🌊', key: seenInter ? 'narration:interlude' : '', locked: !seenInter, title: seenInter ? '幕间 · 归潮' : '幕间 · 未解锁', titleEn: seenInter ? s.NARRATION.interlude.titleEn : 'Interlude · Locked', sub: seenInter ? '击败阿撒兹后潮水漫上王座，通往烬海的门开启 · 点击回看' : '击败阿撒兹后解锁', subEn: seenInter ? 'After Azaz falls, the tide rises over the throne and the gate to the Ember Shore opens · click to replay' : 'Unlock after defeating Azaz' });
    out.push({ glyph: 'III', key: seenLand ? 'narration:landing' : '', locked: !seenLand, title: seenLand ? '第三幕 · 登陆烬滩' : '第三幕 · 未抵达', titleEn: seenLand ? s.NARRATION.landing.titleEn : 'Act III · Not Yet Reached', sub: seenLand ? '纸灰烬滩、灰潮溺者与第一簇青蓝余火 · 点击回看' : '进入第三幕第 1 层解锁', subEn: seenLand ? 'Paper-ash shore, Tide Husks and the first blue-green ember · click to replay' : 'Unlock by entering Floor 1 of Act III' });
    out.push({ glyph: '🔔', key: arch.seen.belltower ? 'narration:belltower' : '', locked: !arch.seen.belltower, title: arch.seen.belltower ? '钟楼崩解 · 无昼之名' : '钟楼 · 未解锁', titleEn: arch.seen.belltower ? s.NARRATION.belltower.titleEn : 'Belltower · Locked', sub: arch.seen.belltower ? '第 4 层清理后解锁：奥瑞克曾经的名字 · 点击回看' : '清理第三幕第 4 层节点后解锁', subEn: arch.seen.belltower ? 'Cleared on Floor 4: the name Aureck once bore · click to replay' : 'Unlock by clearing Floor 4 of Act III' });
    out.push({ glyph: '🔥', key: arch.seen.campfire ? 'narration:campfire' : '', locked: !arch.seen.campfire, title: arch.seen.campfire ? '篝火余谈 · 最后的岸' : '篝火余谈 · 未解锁', titleEn: arch.seen.campfire ? s.NARRATION.campfire.titleEn : 'Campfire Talk · Locked', sub: arch.seen.campfire ? '第 6 层清理后解锁：四人的最后一夜 · 点击回看' : '清理第三幕第 6 层节点后解锁', subEn: arch.seen.campfire ? "Cleared on Floor 6: the four companions' last night · click to replay" : 'Unlock by clearing Floor 6 of Act III' });
    var sideLockedEn = {
      vera: 'Floor 2 entrance: Vera — "The Nameburn Library"',
      knight: 'Floor 3 entrance: Iseran — "The Broken Sword Oath"',
      morn: 'Floor 4 entrance: Morn — "The Nameless Stones"',
      wanderer: 'Floor 6 entrance: Ash Wanderer — "The Oath Beneath the Tide"'
    };
    var charEn = { vera: 'Vera', knight: 'Iseran', morn: 'Morn', wanderer: 'Ash Wanderer' };
    s.SIDE_IDS.forEach(function (id) {
      var def = s.SIDE_DEFS[id];
      var ch = arch.side[id];
      if (!ch) out.push({ glyph: '📖', locked: true, title: '支线 · 未解锁', titleEn: 'Side Story · Locked', sub: id === 'vera' ? '第 2 层入口：薇拉「焚名书库」' : id === 'knight' ? '第 3 层入口：伊瑟兰「断剑之约」' : id === 'morn' ? '第 4 层入口：莫恩「无名碑林」' : '第 6 层入口：灰烬行者「潮下遗誓」', subEn: sideLockedEn[id] });
      else {
        var opt = def.choice.options.filter(function (o) { return o.id === ch; })[0];
        var prefZh = '支线 ST-0' + (s.SIDE_IDS.indexOf(id) + 1) + ' · ';
        var prefEn = 'Side Story ST-0' + (s.SIDE_IDS.indexOf(id) + 1) + ' · ';
        out.push({ glyph: '📖', key: 'side:' + id, title: def.title.replace(prefZh, ''), titleEn: def.titleEn.replace(prefEn, ''), sub: def.char + ' · 已选：' + (opt ? opt.zh : ch) + ' · 点击回看', subEn: (charEn[id] || def.char) + ' · Chose: ' + (opt ? opt.en : ch) + ' · click to replay' });
      }
    });
    var endingReqEn = {
      ending_rekindle: 'Choose "Rekindle the Embers" after defeating the Sunless King',
      ending_break: 'Choose "Shatter the Throne" after defeating the Sunless King',
      ending_crown: 'Choose "Wear the Broken Crown" after defeating the Sunless King',
      ending_shore: 'Remember the promise under the belltower + complete all four side stories + Remembrance ≥ 2'
    };
    s.ENDING_IDS.forEach(function (id) {
      var def = s.ENDINGS[id];
      var seen = !!arch.endings.seen[id];
      if (seen) out.push({ glyph: id === 'ending_shore' ? '🕊' : '🌅', key: 'ending:' + id, title: '结局 · ' + def.title, titleEn: 'Ending · ' + def.titleEn, sub: def.tone + ' · ' + def.req + ' · 点击回放', subEn: def.toneEn + ' · ' + endingReqEn[id] + ' · click to replay' });
      else out.push({ glyph: '🔒', locked: true, title: id === 'ending_shore' ? '隐藏结局 · ？？？' : '结局 · 未解锁', titleEn: id === 'ending_shore' ? 'Hidden Ending · ???' : 'Ending · Locked', sub: id === 'ending_shore' ? '提示：完成四条支线，并在序章选择「记住这份约定」' : def.req, subEn: id === 'ending_shore' ? 'Hint: complete all four side stories and choose "Keep this promise" in the Interlude' : endingReqEn[id] });
    });
    // v3.1：第一幕 3 张余烬残页（纯内容收集，不给数值）+ 集齐解锁图鉴短篇
    var vs = root.V31Story;
    if (vs && vs.PAGES) {
      var arch31 = vs.loadArchive();
      var pageLocZh = { iseran: '守誓者战后（可选拾取）', vera: '第 2 层第一堆篝火旁（可选拾取）', morn: '第 5 层内门旁壁画（自动收录）' };
      var pageLocEn = { iseran: 'after the Oathkeeper elite (optional)', vera: 'Floor 2 first campfire (optional)', morn: 'Floor 5 inner-gate mural (automatic)' };
      vs.PAGE_IDS.forEach(function (id) {
        var pg = vs.PAGES[id];
        if (!pg) return;
        var owned = !!(arch31.pages && arch31.pages[id]);
        if (owned) out.push({ glyph: '📜', key: 'emberpage:' + id, title: pg.title, titleEn: pg.titleEn, sub: '已收录 · 点击回看', subEn: 'Archived · click to read' });
        else out.push({ glyph: '🔒', locked: true, title: '余烬残页 · 未收录', titleEn: 'Ember Page · Locked', sub: '第一幕 · ' + pageLocZh[id] + '（或用余烬残忆补录）', subEn: 'Act I · ' + pageLocEn[id] + ' (or backfill with Ember Memory)' });
      });
      var pageCnt = vs.pageCount(arch31);
      if (pageCnt >= 3 && vs.SHORT_STORY) out.push({ glyph: '📖', key: 'embershort', title: vs.SHORT_STORY.title, titleEn: vs.SHORT_STORY.titleEn, sub: '三张残页已集齐 · 点击阅读短篇', subEn: 'All three pages collected · click to read' });
      else out.push({ glyph: '🔒', locked: true, title: '余烬短篇 · 未解锁', titleEn: 'Ember Short · Locked', sub: '集齐第一幕 3 张余烬残页解锁（当前 ' + pageCnt + '/3）', subEn: 'Collect all 3 Act I Ember Pages to unlock (' + pageCnt + '/3)' });
    }
    return out;
  }
  function openCodexDetail(key) {
    var s = story(); if (!s || !key) return;
    if (key.indexOf('emberpage:') === 0) {
      var vs2 = root.V31Story; var pid = key.slice(10);
      if (vs2 && vs2.PAGES && vs2.PAGES[pid]) {
        var pg2 = vs2.PAGES[pid];
        showDetail(tr(pg2.title, pg2.titleEn), pg2.lines.map(function (l) { return tr(l.zh, l.en); }));
      }
      return;
    }
    if (key === 'embershort') {
      var vs3 = root.V31Story;
      if (vs3 && vs3.SHORT_STORY && vs3.pageCount() >= 3) {
        showDetail(tr(vs3.SHORT_STORY.title, vs3.SHORT_STORY.titleEn), vs3.SHORT_STORY.lines.map(function (l) { return tr(l.zh, l.en); }));
      }
      return;
    }
    if (key === 'prologue') {
      if (root.__battle && root.__battle.closeCodex) root.__battle.closeCodex();
      if (root.V27 && root.V27.openPrologue) root.V27.openPrologue({ replay: true });
      return;
    }
    if (key.indexOf('narration:') === 0) {
      var nm = key.slice(10);
      if (s.NARRATION[nm]) s.playNarration(nm, null);
      return;
    }
    if (key.indexOf('side:') === 0) {
      var sid = key.slice(5);
      var def = s.SIDE_DEFS[sid]; var arch = s.loadArchive();
      if (!def || !arch.side[sid]) return;
      var opt = def.choice.options.filter(function (o) { return o.id === arch.side[sid]; })[0];
      showDetail(tr(def.title, def.titleEn), def.intro.map(function (l) { return tr(l.zh, l.en); }).concat([tr('你的选择：', 'Your choice: ') + (opt ? tr(opt.zh, opt.en) : arch.side[sid])]), def.art);
      return;
    }
    if (key.indexOf('ending:') === 0) {
      var eid = key.slice(7); var arch2 = s.loadArchive();
      if (arch2.endings.seen[eid]) s.playEnding(eid, null, null);
    }
  }
  function showDetail(title, lines, art) {
    var el = byId('v30Detail');
    if (!el) {
      el = document.createElement('div'); el.id = 'v30Detail'; el.className = 'overlay meta-view v30-detail';
      el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
      document.body.appendChild(el);
    }
    el.innerHTML = '<div class="overlay-box meta-box v30-detail-box' + (art ? ' has-art' : '') + '"' + (art ? ' style="--art:url(\'' + (function (a) { try { return new URL(a, document.baseURI).href; } catch (e) { return a; } })(art).replace(/'/g, '%27') + '\')"' : '') + '>' +
      '<div class="meta-head"><h2>' + esc(title) + '</h2><span class="meta-count">剧情档案</span><button type="button" class="meta-close" id="v30DetailClose">关闭</button></div>' +
      '<div class="v30-detail-lines">' + lines.map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('') + '</div></div>';
    el.classList.add('show');
    el.onclick = function (ev) { if (ev.target === el || ev.target.closest('#v30DetailClose')) el.classList.remove('show'); };
  }

  /* ---------------- 结算与终局流程 ---------------- */
  function onFinalBossVictory(Run, S, callback) {
    var s = story();
    if (!s) { if (callback) callback(); return; }
    function finishChoice() {
      if (callback) callback();
    }
    try {
      var started = s.chooseEnding(Run, function (endingId) {
        if (!endingId) {
          // 极端情况下未选择：默认重燃之誓，保证流程不锁死
          if (rules() && rules().applyEndingChoice) rules().applyEndingChoice(Run, 'rekindle', {});
          if (Run.act3) Run.act3.endChoice = 'rekindle';
          s.recordEnding('ending_rekindle');
        }
        finishChoice();
      });
      if (!started) finishChoice();
    } catch (e) { finishChoice(); }
  }
  function onRunResult(Run, result) {
    if (!Run || result !== 'win') return false;
    var R = rules();
    if (!R || !R.isRunFinalBoss || !R.isRunFinalBoss(Run)) return false;
    var ch = Run.act3 && Run.act3.endChoice;
    if (!ch) return false;
    var map = { rekindle: 'ending_rekindle', break: 'ending_break', crown: 'ending_crown', shore: 'ending_shore' };
    var eid = map[ch];
    var s = story();
    if (s && eid) { try { s.recordEnding(eid); s.playEnding(eid, Run, function () { }); } catch (e) { /* 忽略 */ } }
    return true;
  }
  function endingCount() { var s = story(); return s ? s.endingCount() : 0; }

  /* v3.1：结算页余烬残忆 / 祝福提示（按当前语言渲染，追加到 #resultExtra） */
  function onRunSettled(settle, blessed) {
    var host = byId('resultExtra');
    if (!host) return false;
    var html = '';
    if (settle) {
      var b = settle.breakdown || {};
      html += '<div class="result-ember" id="resultEmber">🔥 ' + tr('余烬残忆', 'Ember Memory') + ' <b>+' + settle.gain + '</b>' +
        tr('（到达 ', ' (floors ') + b.floors + tr(' 层 ×2 · 精英 ', ' ×2 · elites ') + b.elites + tr(' ×3 · 首领 ', ' ×3 · bosses ') + b.bosses + tr(' ×5', ' ×5') +
        (b.win ? tr(' · 通关 +20', ' · win +20') : '') + tr('）· 可用 ', ') · available ') + settle.state.memory + '</div>';
    }
    if (blessed) {
      html += '<div class="result-bless" id="resultBless">' + tr('守誓者的祝福局：本局不计入成就、最佳记录与评级。', "Oathkeeper's Blessing run: not counted for achievements, records or rating.") + '</div>';
      var rb = byId('resultRating');
      var lb = rb && rb.querySelector ? rb.querySelector('.rating-label') : null;
      if (lb) lb.textContent = tr('祝福局不计评级', 'Blessing run: no rating');
    }
    if (!html) return false;
    var share = byId('resultShare');
    var wrap = document.createElement('div');
    wrap.id = 'v30ResultEmber';
    wrap.innerHTML = html;
    if (share && share.parentNode === host) host.insertBefore(wrap, share);
    else host.appendChild(wrap);
    return true;
  }
  function loadoutToast(note) {
    if (!note) return '';
    var parts = [];
    if (note.swapped) parts.push(tr('起始备选牌已替换', 'Starter sidegrade applied'));
    if (note.potions && note.potions.length) parts.push(tr('启程药水 +', 'Departure potion +') + note.potions.length);
    if (note.blessing === 'hp') parts.push(tr('守誓者的祝福：最大生命 +10%', "Oathkeeper's Blessing: max HP +10%"));
    if (note.blessing === 'potion') parts.push(tr('守誓者的祝福：额外 1 瓶药水', "Oathkeeper's Blessing: +1 potion"));
    if (!parts.length) return '';
    return parts.join(' · ') + (note.blessing ? tr('（本局不计成就与评级）', ' (not counted for achievements or rating)') : '');
  }

  /* ---------------- v3.1 余烬残忆 / 守誓者的祝福 ---------------- */
  function ember() { return root.EmberRules || null; }
  function emberState() { var e = ember(); return e ? e.loadState() : null; }
  function saveEmber(st) { var e = ember(); return e ? e.saveState(st) : null; }
  function pageOwned(id) {
    var s = root.V31Story;
    if (s && typeof s.loadArchive === 'function') {
      try { return !!((s.loadArchive().pages || {})[id]); } catch (e) { return false; }
    }
    return false;
  }
  function pageTitle(id) {
    var s = root.V31Story;
    var pg = s && s.PAGES ? s.PAGES[id] : null;
    if (!pg) return id;
    return tr(pg.title, pg.titleEn || pg.title);
  }
  function charShort(cid) {
    var R = rules();
    var c = (R && R.CHARACTERS) ? R.CHARACTERS[cid] : null;
    return c ? tr(c.short, c.shortEn || c.short) : cid;
  }
  function emberButtonLabel() {
    var st = emberState();
    if (!st) return '';
    return tr('可用 ' + st.memory, st.memory + ' available');
  }
  function ensureEmberButton() {
    if (typeof document === 'undefined') return null;
    var anchor = byId('titleDaily');
    if (!anchor || !anchor.parentNode) return null;
    var b = byId('v30EmberBtn');
    if (!b) {
      b = document.createElement('button');
      b.type = 'button'; b.id = 'v30EmberBtn'; b.className = 'aux-btn';
      b.innerHTML = '<span class="aux-label">' + tr('余烬残忆', 'Ember Memory') + '</span><span class="daily-date" id="v30EmberCount"></span>';
      b.addEventListener('click', function (ev) { ev.preventDefault(); ev.stopPropagation(); openEmber(); });
      anchor.parentNode.insertBefore(b, anchor.nextSibling);
    }
    var cnt = byId('v30EmberCount');
    if (cnt) cnt.textContent = emberButtonLabel();
    return b;
  }
  function renderEmber() {
    var host = byId('v30EmberBody');
    var e = ember();
    var st = emberState();
    if (!host || !e || !st) return false;
    var C = e.COSTS;
    var rows = '';
    e.STARTER_CHARS.forEach(function (cid) {
      var owned = st.starters[cid];
      var opts = (e.STARTER_SWAPS[cid] || []).map(function (o) {
        if (owned) {
          var on = owned === o.id;
          return '<span class="v30-em-opt' + (on ? ' on' : '') + '">' + esc(tr(o.zh, o.en)) + (on ? ' · ' + tr('已启用', 'active') : '') + '</span>';
        }
        var poor = st.memory < C.starter;
        return '<button type="button" class="v30-em-btn" data-v30-em="starter" data-char="' + esc(cid) + '" data-opt="' + esc(o.id) + '"' + (poor ? ' disabled' : '') + '>' + esc(tr(o.zh, o.en)) + '</button>';
      }).join('');
      rows += '<div class="v30-em-row"><b>' + esc(charShort(cid)) + '</b><span class="v30-em-opts">' + opts + '</span></div>';
    });
    var potionRow = st.potion
      ? '<span class="v30-em-opt on">' + tr('已启用：每局开局随机 1 瓶药水', 'Active: 1 random potion at run start') + '</span>'
      : '<button type="button" class="v30-em-btn" data-v30-em="potion"' + (st.memory < C.potion ? ' disabled' : '') + '>' + tr('启程药水 · 每局开局随机 1 瓶', 'Departure potion · 1 random potion at run start') + '（' + C.potion + '）</button>';
    var pageRows = e.PAGE_IDS.map(function (id) {
      var owned = pageOwned(id) || !!st.pages[id];
      if (owned) return '<span class="v30-em-opt on">' + esc(pageTitle(id)) + ' · ' + tr('已收录', 'archived') + '</span>';
      return '<button type="button" class="v30-em-btn" data-v30-em="page" data-page="' + esc(id) + '"' + (st.memory < C.page ? ' disabled' : '') + '>' + esc(pageTitle(id)) + '（' + C.page + '）</button>';
    }).join('');
    var slotRow = st.extraSlot
      ? '<span class="v30-em-opt on">' + tr('第 4 存档槽', 'Save Slot 4') + ' · ' + tr('已解锁', 'unlocked') + '</span>'
      : '<button type="button" class="v30-em-btn" data-v30-em="slot"' + (st.memory < C.slot ? ' disabled' : '') + '>' + tr('解锁第 4 存档槽', 'Unlock Save Slot 4') + '（' + C.slot + '）</button>';
    var backRow = st.cardBack
      ? '<span class="v30-em-opt on">' + tr('牌背 · 余烬残页', 'Card Back · Ember Page') + ' · ' + tr('已解锁', 'unlocked') + '</span>'
      : '<button type="button" class="v30-em-btn" data-v30-em="back"' + (st.memory < C.back ? ' disabled' : '') + '>' + tr('解锁牌背 · 余烬残页', 'Unlock Card Back · Ember Page') + '（' + C.back + '）</button>';
    var extraRow = '<div class="v30-em-sec"><h3>' + tr('额外存档槽与牌背', 'Extra Save Slot & Card Back') + '</h3>' +
      '<p class="v30-em-note">' + tr('纯便利 / 外观解锁，不影响数值与成就；解锁后可在标题「存档槽」与收藏馆使用。', 'Convenience and cosmetic unlocks only; no stat or achievement changes. Use them from Save Slots and the Gallery.') + '</p>' +
      '<div class="v30-em-opts">' + slotRow + backRow + '</div></div>';
    var bl = st.blessing;
    var blessRow;
    if (!e.blessingEligible(st)) {
      blessRow = '<p class="v30-em-note">' + tr('连续 2 局在第一幕第 3 层前失败后可选（当前 ' + Math.min(bl.losses, e.BLESSING_LOSS_NEED) + '/' + e.BLESSING_LOSS_NEED + '）。', 'Available after 2 consecutive losses before Act I row 3 (now ' + Math.min(bl.losses, e.BLESSING_LOSS_NEED) + '/' + e.BLESSING_LOSS_NEED + ').') + '</p>';
    } else {
      var mk = function (kind, label) {
        var on = bl.enabled && bl.kind === kind;
        return '<button type="button" class="v30-em-btn' + (on ? ' on' : '') + '" data-v30-em="bless" data-kind="' + kind + '">' + label + (on ? ' · ' + tr('已开启', 'on') : '') + '</button>';
      };
      blessRow = '<div class="v30-em-opts">' +
        mk('hp', tr('最大生命 +10%', 'Max HP +10%')) +
        mk('potion', tr('开局额外 1 瓶药水', '+1 potion at start')) +
        (bl.enabled ? '<button type="button" class="v30-em-btn" data-v30-em="bless" data-kind="">' + tr('关闭祝福', 'Turn off') + '</button>' : '') +
        '</div><p class="v30-em-note">' + tr('开启后本局不计入成就、最佳记录与评级；可随时关闭。', 'While on, the run does not count for achievements, records or rating; turn it off anytime.') + '</p>';
    }
    host.innerHTML =
      '<div class="v30-em-sec"><h3>' + tr('起始备选牌', 'Starter Sidegrade') + '（' + C.starter + '）</h3>' +
        '<p class="v30-em-note">' + tr('每角色 2 选 1，用 1 张基础牌横向替换 1 张同定位卡（非纯上位），开局自动生效。', 'Pick 1 of 2 per character: swaps one basic card for a sidegrade of the same role (not a strict upgrade), applied at run start.') + '</p>' + rows + '</div>' +
      '<div class="v30-em-sec"><h3>' + tr('启程药水', 'Departure Potion') + '（' + C.potion + '）</h3>' + potionRow + '</div>' +
      '<div class="v30-em-sec"><h3>' + tr('余烬残页补录', 'Ember Page Backfill') + '（' + C.page + ' / ' + tr('张', 'page') + '）</h3>' +
        '<p class="v30-em-note">' + tr('剧情中已拾取的残页免费收录；错过的可用残忆补录，仅解锁图鉴短篇，不给数值。', 'Pages found in story are archived for free; missed ones can be backfilled with memory. Codex text only, no stats.') + '</p>' +
        '<div class="v30-em-opts">' + pageRows + '</div></div>' +
      extraRow +
      '<div class="v30-em-sec"><h3>' + tr('守誓者的祝福', "Oathkeeper's Blessing") + '</h3>' + blessRow + '</div>';
    var head = byId('v30EmberCountHead');
    if (head) head.textContent = tr('可用 ' + st.memory + ' · 累计 ' + st.total, st.memory + ' available · ' + st.total + ' earned');
    return true;
  }
  function openEmber() {
    if (typeof document === 'undefined') return false;
    if (!ember()) return false;
    var el = byId('v30EmberView');
    if (!el) {
      el = document.createElement('div');
      el.id = 'v30EmberView';
      el.className = 'overlay meta-view v30-ember-view';
      el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
      el.setAttribute('aria-label', tr('余烬残忆', 'Ember Memory'));
      el.innerHTML =
        '<div class="overlay-box meta-box v30-ember-box">' +
          '<div class="meta-head"><h2>' + tr('余烬残忆', 'Ember Memory') + '</h2><span class="meta-count" id="v30EmberCountHead"></span>' +
          '<button type="button" class="meta-close" id="v30EmberClose">' + tr('关闭', 'Close') + '</button></div>' +
          '<p class="overlay-sub">' + tr('每局结算：到达层数 × 2 + 击败精英 × 3 + 击败首领 × 5，通关另加 20。失败同样结算；不出售任何永久属性。', 'Settled every run: floors reached × 2 + elites × 3 + bosses × 5, plus 20 on a win. Losses pay out too; no permanent stats are sold.') + '</p>' +
          '<div id="v30EmberBody" class="v30-em-body"></div>' +
        '</div>';
      document.body.appendChild(el);
      el.addEventListener('click', function (ev) {
        if (ev.target === el || ev.target.closest('#v30EmberClose')) { closeEmber(); return; }
        var b = ev.target.closest && ev.target.closest('[data-v30-em]');
        if (b && !b.disabled) { emberAct(b.dataset.v30Em, b.dataset); }
      });
    }
    renderEmber();
    el.classList.add('show');
    return true;
  }
  function closeEmber() {
    var el = byId('v30EmberView');
    if (el) el.classList.remove('show');
  }
  function emberAct(kind, data) {
    var e = ember();
    if (!e) return false;
    var st = emberState();
    var res = null;
    if (kind === 'starter') res = e.buyStarter(st, data.char, data.opt);
    else if (kind === 'potion') res = e.buyPotion(st);
    else if (kind === 'page') {
      res = e.buyPage(st, data.page);
      if (res && res.ok && root.V31Story && typeof root.V31Story.collectPage === 'function') {
        try { root.V31Story.collectPage(data.page); } catch (err) { /* 忽略 */ }
      }
    } else if (kind === 'slot') res = e.buyExtraSlot(st);
    else if (kind === 'back') res = e.buyCardBack(st);
    else if (kind === 'bless') res = e.setBlessing(st, data.kind || '');
    if (res && res.ok) {
      saveEmber(res.state);
      if (kind === 'back' && root.V25 && typeof root.V25.syncProfile === 'function') {
        try { root.V25.syncProfile(); } catch (err) { /* 忽略 */ }
      }
      renderEmber(); ensureEmberButton();
      if (kind === 'slot' && root.V27 && typeof root.V27.showToast === 'function') {
        try { root.V27.showToast(tr('已解锁第 4 存档槽（标题 → 存档槽）', 'Save Slot 4 unlocked (Title → Save Slots)'), 'locked', false); } catch (err) { /* 忽略 */ }
      }
      if (kind === 'back' && root.V27 && typeof root.V27.showToast === 'function') {
        try { root.V27.showToast(tr('已解锁牌背「余烬残页」（收藏馆可装备）', 'Card Back "Ember Page" unlocked (equip in Gallery)'), 'locked', false); } catch (err) { /* 忽略 */ }
      }
      return true;
    }
    if (res && res.reason === 'poor' && root.Toast && Toast.show) Toast.show(tr('余烬残忆不足', 'Not enough Ember Memory'));
    return false;
  }

  /* ---------------- 包装 UI / 全局事件 ---------------- */
  function wrapUI() {
    var ui = root.BattleUI;
    if (!ui || ui.__v30Wrapped) return;
    ui.__v30Wrapped = true;
    function wrap(name, after) {
      if (typeof ui[name] !== 'function' || ui[name].__v30) return;
      var orig = ui[name];
      var fn = function () {
        var r = orig.apply(this, arguments);
        try { after(); } catch (e) { /* 装饰失败不影响主渲染 */ }
        return r;
      };
      fn.__v30 = true; fn.__orig = orig;
      ui[name] = fn;
    }
    wrap('renderPanels', decorateBattle);
    wrap('renderIntent', decorateBattle);
    wrap('renderHand', decorateBattle);
    wrap('renderButton', decorateBattle);
    wrap('renderTitle', decorateTitle);
    wrap('renderCodex', function () {
      var t = byId('codexTabs'); if (!t) return;
      var tabEl = t.querySelector('[data-tab="act3"]');
      if (!tabEl) {
        tabEl = document.createElement('button'); tabEl.type = 'button'; tabEl.className = 'codex-tab'; tabEl.dataset.tab = 'act3';
        t.appendChild(tabEl);
      }
      tabEl.dataset.v30 = '1'; tabEl.textContent = tr('剧情与结局', 'Story & Endings');
      // #17（P2-03①）：图鉴两栏抽屉（左列表 + 右大图详情）
      try { decorateCodex(); } catch (eCx) { /* 忽略 */ }
    });
    wrap('renderStats', decorateStats);
    if (typeof ui.renderMap === 'function') wrap('renderMap', decorateMap);
  }
  function bindEvents() {
    if (typeof document === 'undefined' || document.__v30Bound) return;
    document.__v30Bound = true;
    // #17：图表放大弹层在最外层（window capture）先接管 Esc，避免被统计页/全局取消键提前关闭统计页
    root.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Escape' && ev.code !== 'Escape') return;
      var zm = byId('v31ChartZoom');
      if (zm && zm.classList.contains('show')) { ev.preventDefault(); ev.stopImmediatePropagation(); closeChartZoom(); }
    }, true);
    document.addEventListener('click', function (ev) {
      var t = ev.target;
      if (!t || !t.closest) return;
      // 标题公告按钮：接管 2.7 旧公告
      if (t.closest('#titleNotice')) { ev.preventDefault(); ev.stopImmediatePropagation(); openNotice({ force: true }); return; }
      if (t.closest('#v27CharTeaser') || t.closest('#v27ActProgress') || t.closest('#v27TrialEntry')) { /* 由 3.0 新板接管显示，点击穿透到原入口 */ }
      // 标题角色选择
      var co = t.closest('#charOpts .char-opt');
      if (co) { setTimeout(refreshTitleExtras, 0); return; }
      // #17（P2-03①）：图鉴条目选中 → 右侧大图详情
      var cCard = t.closest('#codexGrid .codex-card');
      if (cCard) {
        var cg = byId('codexGrid');
        var cIdx = cg ? Array.prototype.indexOf.call(cg.children, cCard) : -1;
        if (cIdx >= 0) selectCodexCard(cIdx, false);
      }
      var cOpen = t.closest('#v31CodexOpenBtn');
      if (cOpen) {
        ev.preventDefault(); ev.stopPropagation();
        var ck = cOpen.dataset.v31Key;
        if (ck) openCodexDetail(ck);
        return;
      }
      var cClear = t.closest('#v32CodexClear');
      if (cClear) {
        var cInput = byId('v32CodexSearch');
        if (cInput) { cInput.value = ''; try { cInput.focus(); } catch (eC) {} }
        applyCodexSearch();
        return;
      }
      // 统计图表放大
      var czb = t.closest('#statsBody .v31-chart-zoom-btn');
      if (czb) { ev.preventDefault(); ev.stopPropagation(); openChartZoom(czb.dataset.v31Chart, czb); return; }
      if (t.closest('#v31ChartZoom')) return;
      // 图鉴剧情条目（保留点击直接打开完整档案）
      var ci = t.closest('#codexGrid [data-v27-key]');
      if (ci && ci.dataset.v27Key && ci.dataset.v27Key.indexOf('v30') !== 0) {
        var k = ci.dataset.v27Key;
        if (k.indexOf('prologue') === 0 || k.indexOf('narration:') === 0 || k.indexOf('side:') === 0 || k.indexOf('ending:') === 0 || k.indexOf('emberpage:') === 0 || k === 'embershort') { openCodexDetail(k); return; }
      }
      // 统计筛选（V30 新增 select）
      if (t.closest('#v30Notice')) return;
    }, true);
    document.addEventListener('input', function (ev) {
      var t = ev.target;
      if (t && t.id === 'v32CodexSearch') applyCodexSearch();
    }, true);
    document.addEventListener('change', function (ev) {
      var t = ev.target;
      if (!t || !t.dataset || !t.dataset.v30Stat) return;
      var b = root.__battle;
      if (b && typeof b.setStatsFilter === 'function') {
        var patch = {}; patch[t.dataset.v30Stat] = t.value;
        b.setStatsFilter(patch);
      }
    }, true);
    document.addEventListener('keydown', function (ev) {
      var row = ev.target && ev.target.closest ? ev.target.closest('#codexGrid .v31-codex-row') : null;
      if (row && (ev.key === 'ArrowDown' || ev.key === 'ArrowUp' || ev.key === 'Home' || ev.key === 'End')) {
        ev.preventDefault();
        var grid = byId('codexGrid');
        var cards = grid ? Array.prototype.slice.call(grid.children) : [];
        var cur = cards.indexOf(row); var next = cur;
        if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
          var step = ev.key === 'ArrowDown' ? 1 : -1;
          next = cur + step;
          while (next >= 0 && next < cards.length && cards[next].classList.contains('v32-codex-hidden')) next += step;
        } else if (ev.key === 'Home') {
          next = 0; while (next < cards.length && cards[next].classList.contains('v32-codex-hidden')) next++;
        } else if (ev.key === 'End') {
          next = cards.length - 1; while (next >= 0 && cards[next].classList.contains('v32-codex-hidden')) next--;
        }
        if (next >= 0 && next < cards.length && !cards[next].classList.contains('v32-codex-hidden')) selectCodexCard(next, true);
        return;
      }
      if (ev.key !== 'Enter' && ev.key !== ' ') return;
      var ci = ev.target && ev.target.closest ? ev.target.closest('#codexGrid [data-v27-key]') : null;
      if (ci && ci.dataset.v27Key) {
        ev.preventDefault();
        var gi = byId('codexGrid');
        if (gi) selectCodexCard(Array.prototype.indexOf.call(gi.children, ci), false);
        openCodexDetail(ci.dataset.v27Key);
        return;
      }
      if (row) {
        ev.preventDefault();
        var g2 = byId('codexGrid');
        if (g2) selectCodexCard(Array.prototype.indexOf.call(g2.children, row), false);
      }
    });
  }
  function scheduleNotice() {
    if (typeof setInterval !== 'function') return;
    try {
      if (root.__V30_SKIP_NOTICE__ || /[?&]skipNotice=1(?:&|$)/.test(String((root.location && root.location.search) || ''))) return;
    } catch (e) { /* 忽略 */ }
    var tries = 0;
    var timer = setInterval(function () {
      tries++;
      var title = byId('titleScreen');
      if (title && title.classList.contains('show')) {
        if (settings.lastSeenVersion !== NOTICE_VERSION && !byId('v30Notice')?.classList.contains('show') && !document.body.classList.contains('v30-story-open')) {
          if (!(root.V27 && byId('v27Prologue') && byId('v27Prologue').classList.contains('show'))) {
            clearInterval(timer);
            setTimeout(function () { if (settings.lastSeenVersion !== NOTICE_VERSION) openNotice({}); }, 520);
          }
        } else if (settings.lastSeenVersion === NOTICE_VERSION) clearInterval(timer);
      }
      if (tries > 120) clearInterval(timer);
    }, 500);
  }
  /* ================= v3.1 #17（P2-03）：图鉴两栏全屏抽屉 / 统计全屏页 / 图表放大 ================= */
  var codexSel = {};
  var codexTabCache = '';
  var czPrevFocus = null;

  function codexTabId() {
    var on = document.querySelector('#codexTabs .codex-tab.on');
    return on ? (on.dataset.tab || 'cards') : 'cards';
  }
  function codexTabLabel(tab) {
    var map = { cards: ['卡牌', 'Cards'], relics: ['遗物', 'Relics'], potions: ['药水', 'Potions'], enemies: ['敌人', 'Enemies'], keywords: ['关键词', 'Keywords'], characters: ['角色', 'Characters'], collection: ['收藏 / 外观', 'Collection'], act3: ['剧情与结局', 'Story & Endings'] };
    var m = map[tab] || map.cards;
    return tr(m[0], m[1]);
  }
  function ensureCodexDrawer() {
    var view = byId('codexView');
    if (!view) return null;
    var box = view.querySelector('.codex-box');
    var grid = byId('codexGrid');
    if (!box || !grid) return null;
    box.classList.add('v31-codex-box');
    var split = box.querySelector('.v31-codex-split');
    if (!split) {
      split = document.createElement('div');
      split.className = 'v31-codex-split';
      grid.parentNode.insertBefore(split, grid);
      split.appendChild(grid);
      var detail = document.createElement('aside');
      detail.id = 'v31CodexDetail';
      detail.className = 'v31-codex-detail';
      detail.setAttribute('aria-label', tr('图鉴条目详情', 'Codex entry detail'));
      detail.innerHTML =
        '<div class="v31-cd-art" id="v31CdArt" aria-hidden="true"></div>' +
        '<div class="v31-cd-meta"><span class="v31-cd-tag" id="v31CdTag"></span><span class="v31-cd-count" id="v31CdCount"></span></div>' +
        '<h3 class="v31-cd-title" id="v31CdTitle"></h3>' +
        '<p class="v31-cd-sub" id="v31CdSub"></p>' +
        '<div class="v31-cd-actions"><button type="button" class="v31-cd-open" id="v31CodexOpenBtn" hidden></button></div>';
      split.appendChild(detail);
    }
    var tb = box.querySelector('.v32-codex-toolbar');
    if (!tb) {
      tb = document.createElement('div');
      tb.className = 'v32-codex-toolbar';
      tb.innerHTML = '<input type="search" id="v32CodexSearch" class="v32-codex-search" autocomplete="off" aria-label="' + tr('搜索图鉴', 'Search codex') + '">' +
        '<span class="v32-codex-count" id="v32CodexCount" role="status" aria-live="polite"></span>' +
        '<button type="button" class="v32-codex-clear" id="v32CodexClear" hidden>' + tr('清空搜索', 'Clear') + '</button>';
      box.insertBefore(tb, split);
    }
    return split;
  }
  function codexSubText(card) {
    if (!card) return '';
    var cands = card.querySelectorAll('span:not(.ach-glyph):not(.v27-sil-thumb)');
    var best = '';
    Array.prototype.forEach.call(cands, function (s) {
      var tx = String(s.textContent || '').replace(/\s+/g, ' ').trim();
      if (tx.length > best.length) best = tx;
    });
    if (!best) {
      var sp = card.querySelector('div > span');
      if (sp) best = String(sp.textContent || '').trim();
    }
    return best;
  }
  function renderCodexDetail(idx, card) {
    var art = byId('v31CdArt'), tag = byId('v31CdTag'), cnt = byId('v31CdCount'), title = byId('v31CdTitle'), sub = byId('v31CdSub'), openBtn = byId('v31CodexOpenBtn');
    var grid = byId('codexGrid');
    var total = grid ? grid.children.length : 0;
    if (!card || idx < 0) {
      if (art) art.innerHTML = '';
      if (title) title.textContent = tr('暂无条目', 'No entries');
      if (sub) sub.textContent = '';
      if (tag) tag.textContent = codexTabLabel(codexTabId());
      if (cnt) cnt.textContent = '0 / 0';
      if (openBtn) { openBtn.hidden = true; delete openBtn.dataset.v31Key; }
      return;
    }
    var img = card.querySelector('img');
    var glyphEl = card.querySelector('.ach-glyph');
    if (art) {
      if (img) {
        art.innerHTML = '<img src="' + esc(img.getAttribute('src') || '') + '" alt="">';
        art.classList.remove('is-glyph');
      } else {
        art.innerHTML = '<span class="v31-cd-glyph">' + esc(glyphEl ? glyphEl.textContent : '✦') + '</span>';
        art.classList.add('is-glyph');
      }
    }
    var b = card.querySelector('b');
    var subText = codexSubText(card);
    if (title) title.textContent = b ? b.textContent : '';
    if (sub) sub.textContent = subText;
    if (tag) tag.textContent = codexTabLabel(codexTabId());
    if (cnt) cnt.textContent = (idx + 1) + ' / ' + total;
    var key = card.dataset.v27Key || '';
    if (openBtn) {
      if (key && key.indexOf('v30') !== 0) {
        openBtn.hidden = false;
        openBtn.dataset.v31Key = key;
        openBtn.textContent = tr('查看完整档案 · 点击回放', 'Open full archive · Replay');
      } else {
        openBtn.hidden = true;
        openBtn.textContent = '';
        delete openBtn.dataset.v31Key;
      }
    }
  }
  function selectCodexCard(idx, focus) {
    var grid = byId('codexGrid');
    if (!grid) return false;
    var cards = Array.prototype.slice.call(grid.children);
    if (!cards.length) { renderCodexDetail(-1, null); return false; }
    idx = Math.max(0, Math.min(cards.length - 1, idx));
    var tab = codexTabId();
    codexSel[tab] = idx;
    cards.forEach(function (el, i) {
      el.classList.toggle('on', i === idx);
      if (i === idx) el.setAttribute('aria-current', 'true'); else el.removeAttribute('aria-current');
    });
    if (focus) {
      try { cards[idx].focus({ preventScroll: true }); } catch (e) { try { cards[idx].focus(); } catch (e2) {} }
      try { cards[idx].scrollIntoView({ block: 'nearest' }); } catch (e3) {}
    }
    renderCodexDetail(idx, cards[idx]);
    return true;
  }
  /* v3.2 P1-09：图鉴搜索（按当前页签条目名称/说明即时过滤；空查询显示全部） */
  function applyCodexSearch() {
    var grid = byId('codexGrid');
    if (!grid) return;
    var input = byId('v32CodexSearch'), count = byId('v32CodexCount'), clear = byId('v32CodexClear');
    if (input) {
      input.placeholder = tr('搜索图鉴名称或说明…', 'Search codex names or text…');
      input.setAttribute('aria-label', tr('搜索图鉴', 'Search codex'));
    }
    if (clear) { clear.textContent = tr('清空搜索', 'Clear'); clear.setAttribute('aria-label', tr('清空图鉴搜索', 'Clear codex search')); }
    var q = input ? String(input.value || '').trim().toLowerCase() : '';
    var cards = Array.prototype.slice.call(grid.children);
    var shown = 0, firstIdx = -1;
    cards.forEach(function (el, i) {
      var hay = String(el.textContent || '').replace(/\s+/g, ' ').toLowerCase();
      var hit = !q || hay.indexOf(q) >= 0;
      el.classList.toggle('v32-codex-hidden', !hit);
      if (hit) { shown++; if (firstIdx < 0) firstIdx = i; }
    });
    if (count) count.textContent = tr('显示 ', 'Showing ') + shown + ' / ' + cards.length;
    if (clear) clear.hidden = !q;
    if (!shown) {
      renderCodexDetail(-1, null);
      var t = byId('v31CdTitle'); if (t) t.textContent = q ? tr('无匹配条目', 'No matching entries') : tr('暂无条目', 'No entries');
      return;
    }
    var sel = -1;
    cards.forEach(function (el, i) { if (sel < 0 && el.classList.contains('on') && !el.classList.contains('v32-codex-hidden')) sel = i; });
    if (sel < 0) selectCodexCard(firstIdx, false);
    else renderCodexDetail(sel, cards[sel]);
  }

  function decorateCodex() {
    var split = ensureCodexDrawer();
    if (!split) return;
    var grid = byId('codexGrid');
    if (!grid) return;
    var tab = codexTabId();
    var cards = Array.prototype.slice.call(grid.children);
    cards.forEach(function (el, i) {
      el.classList.add('v31-codex-row');
      if (!el.hasAttribute('role')) { el.setAttribute('role', 'button'); el.tabIndex = 0; }
      var b = el.querySelector('b'); var subTx = codexSubText(el);
      el.setAttribute('aria-label', (b ? b.textContent : '') + ' · ' + subTx);
      el.dataset.v31Idx = String(i);
    });
    codexTabCache = tab;
    var sel = codexSel[tab];
    if (sel == null || sel < 0 || sel >= cards.length) sel = 0;
    if (!cards.length) { renderCodexDetail(-1, null); applyCodexSearch(); return; }
    selectCodexCard(sel, false);
    applyCodexSearch();
  }

  function ensureStatsPage() {
    var view = byId('statsView');
    if (!view) return null;
    view.classList.add('v31-stats-view');
    var box = view.querySelector('.stats-box');
    if (box) box.classList.add('v31-stats-box');
    return view;
  }
  function chartKeyOf(sec) {
    if (!sec || !sec.classList) return '';
    if (sec.classList.contains('stats-heat')) return 'heat';
    if (sec.classList.contains('stats-endings')) return 'endings';
    if (sec.classList.contains('stats-deaths')) return 'deaths';
    if (sec.classList.contains('stats-picks')) return 'picks';
    if (sec.classList.contains('stats-tl')) return 'timeline';
    return '';
  }
  function decorateStats() {
    var view = ensureStatsPage();
    if (!view) return;
    var body = byId('statsBody');
    if (!body) return;
    if (view.classList.contains('v26-show-data')) return;
    var sections = body.querySelectorAll('.stats-heat,.stats-endings,.stats-deaths,.stats-picks,.stats-tl');
    Array.prototype.forEach.call(sections, function (sec) {
      sec.classList.add('v31-chart-sec');
      if (sec.querySelector('.v31-chart-zoom-btn')) return;
      var key = chartKeyOf(sec);
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'v31-chart-zoom-btn';
      btn.dataset.v31Chart = key;
      btn.setAttribute('aria-label', tr('放大查看图表', 'Zoom chart'));
      btn.textContent = tr('放大', 'Zoom');
      sec.insertBefore(btn, sec.firstChild);
    });
  }
  function openChartZoom(key, trigger) {
    var body = byId('statsBody');
    if (!body || !key) return false;
    var sec = body.querySelector('.stats-' + key);
    if (!sec) return false;
    var modal = byId('v31ChartZoom');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'v31ChartZoom';
      modal.className = 'overlay meta-view v31-chart-zoom';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('aria-labelledby', 'v31CzTitle');
      modal.innerHTML = '<div class="overlay-box meta-box v31-cz-box">' +
        '<div class="meta-head"><h2 id="v31CzTitle"></h2><button type="button" class="meta-close" id="v31CzClose"></button></div>' +
        '<div class="v31-cz-body" id="v31CzBody"></div></div>';
      document.body.appendChild(modal);
      modal.addEventListener('click', function (ev) {
        if (ev.target === modal || (ev.target.closest && ev.target.closest('#v31CzClose'))) closeChartZoom();
      });
      modal.addEventListener('keydown', function (ev) {
        if (ev.key === 'Escape' || ev.code === 'Escape') { ev.preventDefault(); ev.stopPropagation(); closeChartZoom(); }
      });
    }
    var h3 = sec.querySelector('h3');
    var ttl = '';
    if (h3) {
      Array.prototype.some.call(h3.childNodes, function (n) { if (n.nodeType === 3 && String(n.textContent || '').trim()) { ttl = String(n.textContent).trim(); return true; } return false; });
      if (!ttl) ttl = h3.textContent || '';
    }
    var tEl = byId('v31CzTitle'); if (tEl) tEl.textContent = ttl || tr('图表', 'Chart');
    var cBtn = byId('v31CzClose'); if (cBtn) cBtn.textContent = tr('关闭', 'Close');
    var clone = sec.cloneNode(true);
    clone.classList.add('v31-cz-clone');
    Array.prototype.forEach.call(clone.querySelectorAll('.v31-chart-zoom-btn'), function (n) { n.remove(); });
    var host = byId('v31CzBody');
    if (host) { host.innerHTML = ''; host.appendChild(clone); host.scrollTop = 0; }
    czPrevFocus = (trigger && trigger.isConnected) ? trigger : (document.activeElement && document.activeElement !== document.body ? document.activeElement : null);
    modal.dataset.chart = key;
    modal.classList.add('show');
    if (cBtn) setTimeout(function () { try { cBtn.focus({ preventScroll: true }); } catch (e) { try { cBtn.focus(); } catch (e2) {} } }, 0);
    return true;
  }
  function closeChartZoom() {
    var modal = byId('v31ChartZoom');
    if (!modal || !modal.classList.contains('show')) return false;
    modal.classList.remove('show');
    var pf = czPrevFocus; czPrevFocus = null;
    if (pf && pf.isConnected) setTimeout(function () { try { pf.focus({ preventScroll: true }); } catch (e) {} }, 0);
    return true;
  }

  function init() {
    ensureSettingsUI();
    ensureSettingsLayout();
    syncSettingsTabs();
    observeSettingsUI();
    wrapUI();
    bindEvents();
    // 首帧即完成标题两层装饰（首屏加载早于 V30 init 时不会再次 renderTitle）
    try {
      var ts0 = byId('titleScreen');
      if (ts0 && ts0.classList.contains('show')) decorateTitle();
    } catch (eTs) { /* 忽略 */ }
    var s = story();
    if (s && s.readPrologue && s.readPrologue().done) {
      // 已完成序章：自动把标题卷宗提示刷新（不自动改 lastSeenVersion）
    }
    scheduleNotice();
    if (typeof setInterval === 'function') setInterval(scanTips, 500);   // v3.1 P1-04①：首次遭遇微教学轮询
  }

  /* ================= v3.1 #16（P1-06①② / U-06 / U-07）：标题两层 + 设置四页签 ================= */
  var SET_TABS = [
    { id: 'graphics', zh: '画面', en: 'Display' },
    { id: 'audio', zh: '音频', en: 'Audio' },
    { id: 'aux', zh: '辅助', en: 'Accessibility' },
    { id: 'adv', zh: '高级', en: 'Advanced' }
  ];
  var settingsTab = 'graphics';

  function focusQuiet(el) {
    if (!el || typeof el.focus !== 'function') return;
    try { el.focus({ preventScroll: true }); } catch (e) { try { el.focus(); } catch (e2) { /* 忽略 */ } }
  }
  function syncV31Text() {
    if (typeof document === 'undefined') return;
    var en = isEn();
    var tabs = document.getElementById('v31SetTabs');
    if (tabs) tabs.setAttribute('aria-label', tr('设置分类', 'Settings categories'));
    var more = document.getElementById('titleMoreBtn');
    if (more) more.setAttribute('aria-label', tr('更多内容与进度', 'More content and progress'));
    Array.prototype.forEach.call(document.querySelectorAll('[data-v31-zh]'), function (el) {
      var txt = en ? (el.dataset.v31En || el.dataset.v31Zh) : el.dataset.v31Zh;
      if (txt != null && el.textContent !== txt) el.textContent = txt;
    });
  }
  function resetTitleMoreUI() {
    var panel = byId('titleMorePanel'); var btn = byId('titleMoreBtn'); var screen = byId('titleScreen');
    if (panel) panel.hidden = true;
    if (screen) screen.classList.remove('more-open');
    if (btn) btn.setAttribute('aria-expanded', 'false');
    var lab = btn && btn.querySelector('.aux-label');
    if (lab) lab.textContent = tr('更 多', 'MORE');
  }
  function openTitleMore(open) {
    var screen = byId('titleScreen'), btn = byId('titleMoreBtn'), panel = byId('titleMorePanel');
    if (!screen || !btn || !panel) return false;
    if (open == null) open = panel.hidden;
    panel.hidden = !open;
    screen.classList.toggle('more-open', !!open);
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    var lab = btn.querySelector('.aux-label');
    if (lab) lab.textContent = open ? tr('收 起', 'CLOSE') : tr('更 多', 'MORE');
    if (open) { focusQuiet(panel.querySelector('.tmp-grid .aux-btn') || panel.querySelector('.tmp-close')); }
    else if (panel.contains(document.activeElement)) focusQuiet(btn);
    return true;
  }
  function ensureTitleMore() {
    if (typeof document === 'undefined') return;
    var screen = byId('titleScreen'); if (!screen) return;
    var bar = screen.querySelector('.title-aux-bar');
    if (!bar) return;
    // 1) 首屏辅助栏只保留：每日 chip / 设置 / 更多
    var btn = byId('titleMoreBtn');
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button'; btn.id = 'titleMoreBtn'; btn.className = 'aux-btn title-more-btn';
      btn.setAttribute('aria-haspopup', 'dialog'); btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-controls', 'titleMorePanel');
      btn.innerHTML = '<span class="tmp-dots" aria-hidden="true">⋯</span><span class="aux-label" data-v31-zh="更 多" data-v31-en="MORE">' + tr('更 多', 'MORE') + '</span>';
      bar.appendChild(btn);
    }
    // 2) 第二层抽屉：三幕进度 / 统计 / 今日词缀 / 牌组预览 / 常驻入口
    var panel = byId('titleMorePanel');
    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'titleMorePanel'; panel.className = 'title-more-panel'; panel.hidden = true;
      panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'false'); panel.setAttribute('aria-labelledby', 'titleMoreHeading');
      panel.innerHTML =
        '<div class="tmp-sheet" role="document">' +
          '<div class="tmp-head"><div class="tmp-head-copy"><b class="tmp-title" id="titleMoreHeading" data-v31-zh="更多内容" data-v31-en="More">' + tr('更多内容', 'More') + '</b>' +
            '<span class="tmp-sub" data-v31-zh="三幕进度、每日词缀、牌组预览与常驻入口" data-v31-en="Act progress, daily affixes, deck preview and more entries">' + tr('三幕进度、每日词缀、牌组预览与常驻入口', 'Act progress, daily affixes, deck preview and more entries') + '</span></div>' +
            '<button type="button" class="tmp-close" id="titleMoreClose" data-v31-zh="收起" data-v31-en="Close">' + tr('收起', 'Close') + '</button></div>' +
          '<div class="tmp-body"><div class="tmp-extra" id="titleMoreExtra"></div><div class="tmp-grid" id="titleMoreGrid"></div></div>' +
        '</div>';
      screen.appendChild(panel);
      panel.addEventListener('click', function (ev) {
        if (ev.target === panel || (ev.target.closest && ev.target.closest('#titleMoreClose'))) openTitleMore(false);
      });
      panel.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') { ev.stopPropagation(); ev.preventDefault(); openTitleMore(false); } });
    }
    // 3) 分拣节点（只移动一次；ID 与事件监听全部保留；JS click 在折叠态仍可触发）
    var extra = byId('titleMoreExtra'), grid = byId('titleMoreGrid');
    if (extra) {
      ['titleStats', 'dailyAffixBar', 'v30TitleProgress'].forEach(function (id) {
        var n = byId(id); if (n && n.parentNode !== extra) extra.appendChild(n);
      });
    }
    if (grid) {
      ['titleTutorial', 'titleAch', 'titleCodex', 'titleGallery', 'titleTrials', 'titleHistory', 'statsBtn', 'titleSeed', 'v30EmberBtn', 'v27TitlePrologue', 'titleNotice'].forEach(function (id) {
        var n = byId(id); if (n && n.parentNode !== grid) grid.appendChild(n);
      });
    }
    var sepList = bar.querySelectorAll('.aux-sep');
    Array.prototype.forEach.call(sepList, function (s) { s.hidden = true; });
    // 4) 每次回到标题从首屏开始
    resetTitleMoreUI();
    if (!btn.dataset.v31Bound) {
      btn.dataset.v31Bound = '1';
      btn.addEventListener('click', function () { openTitleMore(byId('titleMorePanel').hidden); });
    }
    syncV31Text();
  }
  function syncAscDesc() {
    var asc = byId('ascOpts'); if (!asc || !asc.parentNode) return;
    var desc = byId('v31AscDesc');
    if (!desc) {
      desc = document.createElement('p');
      desc.id = 'v31AscDesc'; desc.className = 'v31-asc-desc';
      asc.parentNode.insertBefore(desc, asc.nextSibling);
    }
    var on = asc.querySelector('.asc-opt.on');
    var a = on ? +(on.dataset.asc || 0) : 0;
    var R = rules();
    var text;
    if (a <= 0) text = tr('标准：无额外压力，推荐首次游玩', 'Standard: no extra pressure — recommended');
    else {
      var m = R && R.ASCENSION_LADDER ? R.ASCENSION_LADDER[a] : null;
      if (!m) text = tr('进阶 ' + a, 'Ascension ' + a);
      else {
        var parts = [];
        if (m.hp > 0) parts.push(tr('敌血 +', 'Enemy HP +') + Math.round(m.hp * 100) + '%');
        if (m.atkAll > 0) parts.push(tr('全攻 +', 'All ATK +') + m.atkAll);
        if (m.atkElite > m.atkAll) parts.push(tr('精英攻 +', 'Elite ATK +') + m.atkElite);
        if (m.atkBoss > 0) parts.push(tr('首领攻 +', 'Boss ATK +') + m.atkBoss);
        if (m.campHeal < 1) parts.push(tr('篝火回复 -', 'Camp heal -') + Math.round((1 - m.campHeal) * 100) + '%');
        if (m.eliteRate > 0) parts.push(tr('精英更常见', 'More elites'));
        text = tr('进阶 ' + a + '：', 'Asc ' + a + ': ') + parts.join(' · ');
      }
    }
    desc.textContent = text;
  }

  /* ---------- 设置四页签（P1-06② / U-07） ---------- */
  function setTabActive(tabId) {
    var view = byId('settings'); if (!view) return;
    var tabs = view.querySelectorAll('#v31SetTabs .v31-set-tab');
    var ok = false;
    Array.prototype.forEach.call(tabs, function (b) { if (b.dataset.setTab === tabId) ok = true; });
    if (!ok) tabId = 'graphics';
    settingsTab = tabId;
    Array.prototype.forEach.call(tabs, function (b) {
      var on = b.dataset.setTab === tabId;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1;
    });
    Array.prototype.forEach.call(view.querySelectorAll('#v31SetPanes .v31-set-pane'), function (p) {
      if (p.dataset.pane === tabId) p.removeAttribute('hidden'); else p.setAttribute('hidden', '');
    });
    view.dataset.v31Tab = tabId;
  }
  function syncSettingsTabs() {
    if (typeof document === 'undefined') return;
    syncV31Text();
    var view = byId('settings'); if (!view) return;
    if (!byId('v31SetTabs')) return;
    var tabs = view.querySelectorAll('#v31SetTabs .v31-set-tab');
    Array.prototype.forEach.call(tabs, function (b) {
      var def = null;
      for (var i = 0; i < SET_TABS.length; i++) if (SET_TABS[i].id === b.dataset.setTab) def = SET_TABS[i];
      if (def) b.textContent = tr(def.zh, def.en);
    });
    setTabActive(settingsTab);
    try { syncAscDesc(); } catch (e0) { /* 忽略 */ }
  }
  function ensureSettingsLayout() {
    if (typeof document === 'undefined') return;
    var view = byId('settings'); if (!view) return;
    var box = view.querySelector('.settings-box');
    var rows = view.querySelector('.set-rows');
    if (!box || !rows) return;
    if (byId('v31SetTabs')) { syncSettingsTabs(); return; }
    var host = byId('v26SetBlock');
    if (!host) {
      ensureSettingsLayout._n = (ensureSettingsLayout._n || 0) + 1;
      if (ensureSettingsLayout._n < 25) setTimeout(ensureSettingsLayout, 80);
      return;
    }
    // 1) 页签条
    var tabs = document.createElement('div');
    tabs.id = 'v31SetTabs'; tabs.className = 'v31-set-tabs'; tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', tr('设置分类', 'Settings categories'));
    tabs.innerHTML = SET_TABS.map(function (t) {
      return '<button type="button" role="tab" class="v31-set-tab" data-set-tab="' + t.id + '" id="v31SetTab-' + t.id + '" aria-controls="v31SetPane-' + t.id + '" aria-selected="false" tabindex="-1">' + tr(t.zh, t.en) + '</button>';
    }).join('');
    var sub = box.querySelector('.overlay-sub');
    if (sub && sub.parentNode === box) box.insertBefore(tabs, sub.nextSibling);
    else box.insertBefore(tabs, rows);
    tabs.addEventListener('click', function (ev) {
      var t = ev.target.closest && ev.target.closest('[data-set-tab]');
      if (!t) return;
      setTabActive(t.dataset.setTab);
      if (root.Sound && typeof root.Sound.tone === 'function') { try { root.Sound.tone(620, 0.04, 'triangle', 0.02); } catch (e) { /* 忽略 */ } }
    });
    tabs.addEventListener('keydown', function (ev) {
      if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight') return;
      var list = Array.prototype.slice.call(tabs.querySelectorAll('.v31-set-tab'));
      var cur = list.indexOf(document.activeElement);
      if (cur < 0) return;
      ev.preventDefault();
      var nxt = list[(cur + (ev.key === 'ArrowRight' ? 1 : list.length - 1)) % list.length];
      if (nxt) { focusQuiet(nxt); setTabActive(nxt.dataset.setTab); }
    });

    // 2) 四面板留在 #v26SetBlock 内，保留其点击委托
    var v26Rows = Array.prototype.slice.call(host.querySelectorAll(':scope > .v26-row'));
    host.innerHTML = '';
    var panesWrap = document.createElement('div'); panesWrap.id = 'v31SetPanes';
    var panes = {};
    SET_TABS.forEach(function (t) {
      var p = document.createElement('div');
      p.className = 'v31-set-pane'; p.dataset.pane = t.id; p.id = 'v31SetPane-' + t.id;
      p.setAttribute('role', 'tabpanel'); p.setAttribute('aria-labelledby', 'v31SetTab-' + t.id);
      p.hidden = true;
      panesWrap.appendChild(p); panes[t.id] = p;
    });
    host.appendChild(panesWrap);
    var g = panes.graphics, a = panes.audio, x = panes.aux, d = panes.adv;

    function note(textZh, textEn) {
      var n = document.createElement('p'); n.className = 'v31-set-desc';
      n.setAttribute('data-v31-zh', textZh); n.setAttribute('data-v31-en', textEn);
      n.textContent = tr(textZh, textEn);
      return n;
    }
    function fold(id, zh, en) {
      var f = document.createElement('details'); f.className = 'v31-fold'; f.id = id;
      var s = document.createElement('summary'); s.setAttribute('data-v31-zh', zh); s.setAttribute('data-v31-en', en);
      s.textContent = tr(zh, en);
      f.appendChild(s);
      return f;
    }

    // 3) 分拣 v26 行
    var rowTheme = null, rowVisual = null, rowFont = null, rowToggles = null, rowKeys = null;
    v26Rows.forEach(function (r) {
      if (r.querySelector('.v26-theme-grid')) rowTheme = r;
      else if (r.querySelector('[data-visual-id]')) rowVisual = r;
      else if (r.querySelector('[data-font-scale]')) rowFont = r;
      else if (r.classList.contains('v26-toggles')) rowToggles = r;
      else if (r.classList.contains('v26-keys-row')) rowKeys = r;
    });
    if (rowTheme) g.appendChild(rowTheme);
    if (rowFont) g.appendChild(rowFont);

    // 高对比（画面，常驻）：从原开关行拆出（注意：原行已随 host.innerHTML 脱离文档，必须从行内查找）
    var btnHC = rowToggles ? rowToggles.querySelector('#v26HC') : null;
    if (btnHC) {
      var hcRow = document.createElement('div'); hcRow.className = 'v26-row v31-row-inline';
      hcRow.appendChild(btnHC);
      var hcNote = document.createElement('span'); hcNote.className = 'v26-note';
      hcNote.setAttribute('data-v31-zh', '提高文字与边框对比度，弱光环境更清晰');
      hcNote.setAttribute('data-v31-en', 'Increases text and border contrast for dim environments');
      hcNote.textContent = tr('提高文字与边框对比度，弱光环境更清晰', 'Increases text and border contrast for dim environments');
      hcRow.appendChild(hcNote);
      g.appendChild(hcRow);
    }
    var fxFold = fold('v31FxFold', '视觉预设与特效（动画 / 粒子 / 闪烁）', 'Visual preset & effects (animation / particles / flashes)');
    g.appendChild(fxFold);
    if (rowVisual) fxFold.appendChild(rowVisual);

    // 特效开关：只留 5 个画面特效按钮；音景按钮去音频页
    var btnAmb = rowToggles ? rowToggles.querySelector('#v26Ambience') : null;
    if (rowToggles) {
      var fxRow = document.createElement('div'); fxRow.className = 'v26-row v26-toggles v31-fx-row';
      var fxLab = document.createElement('label'); fxLab.className = 'v26-label';
      fxLab.setAttribute('data-v31-zh', '特效开关'); fxLab.setAttribute('data-v31-en', 'Effect Toggles');
      fxLab.textContent = tr('特效开关', 'Effect Toggles');
      fxRow.appendChild(fxLab);
      ['v26FxLowHp', 'v26FxLethal', 'v26FxVignette', 'v26FxFlash', 'v26Transition'].forEach(function (id) {
        var b = rowToggles.querySelector('#' + id); if (b) fxRow.appendChild(b);
      });
      var fxNote = document.createElement('span'); fxNote.className = 'v26-note';
      fxNote.setAttribute('data-v31-zh', '可分别关闭低血脉冲、致命脉冲、暗角、闪白与主题过渡，立即生效');
      fxNote.setAttribute('data-v31-en', 'Toggle low-HP pulse, lethal pulse, vignette, hit flash and theme transition independently');
      fxNote.textContent = tr('可分别关闭低血脉冲、致命脉冲、暗角、闪白与主题过渡，立即生效', 'Toggle low-HP pulse, lethal pulse, vignette, hit flash and theme transition independently');
      fxRow.appendChild(fxNote);
      fxFold.appendChild(fxRow);
    }
    if (btnAmb) {
      var ambRow = document.createElement('div'); ambRow.className = 'v26-row v31-row-inline';
      ambRow.appendChild(btnAmb);
      var ambNote = document.createElement('span'); ambNote.className = 'v26-note';
      ambNote.setAttribute('data-v31-zh', '篝火、地图、战斗等场景的环境音景，可单独关闭');
      ambNote.setAttribute('data-v31-en', 'Scene ambience for camp, map and battle; can be turned off separately');
      ambNote.textContent = tr('篝火、地图、战斗等场景的环境音景，可单独关闭', 'Scene ambience for camp, map and battle; can be turned off separately');
      ambRow.appendChild(ambNote);
      a.appendChild(ambRow);
    }
    var storyRow = view.querySelector('.v30-set-story');   // ensureSettingsUI 把它插在 .settings-box 底部（.set-rows 之外）
    if (rowKeys) {
      var keyFold = fold('v31KeyFold', '键位重绑（点击展开）', 'Key Bindings (click to expand)');
      var kl = rowKeys.querySelector('.v26-label'); if (kl) kl.hidden = true;
      keyFold.appendChild(rowKeys);
      x.appendChild(keyFold);
    }
    if (storyRow) {
      if (byId('v31KeyFold') && byId('v31KeyFold').parentNode === x) x.insertBefore(storyRow, byId('v31KeyFold'));
      else x.appendChild(storyRow);
    }

    // 4) 分拣旧设置行（保留各自直接监听）
    var origRows = Array.prototype.slice.call(rows.querySelectorAll(':scope > .set-row'));
    origRows.forEach(function (row) {
      if (row.querySelector('#setSfx') || row.querySelector('#setBgm') || row.querySelector('#setAmb') || row.querySelector('#setMute')) a.appendChild(row);
      else if (row.querySelector('#animOpts') || row.querySelector('#quickAnimOpts')) fxFold.appendChild(row);
      else if (row.classList.contains('v24-set-row') || row.querySelector('#v24MergeDmg')) fxFold.appendChild(row);
      else if (row.querySelector('#langOpts')) d.appendChild(row);
      else if (row.querySelector('#setColorblind')) x.appendChild(row);
      else if (row.querySelector('#setConfirmReward')) x.appendChild(row);
      else if (row.querySelector('#scaleOpts')) d.appendChild(row);
      else if (row.classList.contains('v30-set-story')) x.appendChild(row);
      else a.appendChild(row);
    });

    // 5) 各页说明与底部恢复默认
    a.appendChild(note('拖动滑块调节音效 / 音乐 / 环境音量，或一键静音；修改立即生效。', 'Drag sliders for SFX / music / ambience volume, or mute; changes apply immediately.'));
    x.insertBefore(note('色盲友好配色、剧情文本速度与已读快进；键位重绑可展开自定义。', 'Colorblind-safe palette, story text speed and skip-read; expand to rebind keys.'), x.firstChild);
    d.insertBefore(note('纯单机离线运行：无账号、云存档或在线排行榜，全部数据保存在本机。', 'Offline single-player: no account, cloud saves or online leaderboards; all data stays on this device.'), d.firstChild);
    d.appendChild(note('恢复默认会重置画面、音频、辅助选项与键位，不会删除存档、成就与战绩。', 'Reset restores display, audio, accessibility options and key bindings without deleting saves, achievements or records.'));
    var foot = view.querySelector('.settings-foot');
    if (foot && !byId('v31SetReset')) {
      var resetBtn = document.createElement('button');
      resetBtn.type = 'button'; resetBtn.id = 'v31SetReset'; resetBtn.className = 'v31-set-reset';
      resetBtn.setAttribute('data-v31-zh', '恢复默认设置'); resetBtn.setAttribute('data-v31-en', 'Reset to Defaults');
      resetBtn.textContent = tr('恢复默认设置', 'Reset to Defaults');
      resetBtn.addEventListener('click', resetAllSettings);
      foot.insertBefore(resetBtn, foot.firstChild);
    }
    setTabActive(settingsTab);
    syncV31Text();
  }
  function resetAllSettings() {
    // 1) v2.6 主题 / 字号 / 预设 / 特效 / 键位
    try { if (root.V26 && root.V26.applySettings && root.V26.defaultState) root.V26.applySettings(root.V26.defaultState()); } catch (e) { /* 忽略 */ }
    // 2) v3.0 剧情文本设置
    try { setSettings({ textSpeed: 'normal', skipReadStory: false }); } catch (e) { /* 忽略 */ }
    // 3) 经典设置：走控件自身监听，保证全局变量与 localStorage 同步
    function setRange(id, val) {
      var el = byId(id); if (!el) return;
      el.value = String(val);
      try { el.dispatchEvent(new Event('input', { bubbles: true })); } catch (e2) { /* 忽略 */ }
    }
    setRange('setSfx', 0.9); setRange('setBgm', 0.8); setRange('setAmb', 0.55);
    var mute = byId('setMute'); if (mute && mute.classList.contains('on')) mute.click();
    var animFull = document.querySelector('#animOpts [data-anim="full"]'); if (animFull) animFull.click();
    var zh = document.querySelector('#langOpts [data-lang="zh"]'); if (zh) zh.click();
    var cbBtn = byId('setColorblind'); if (cbBtn && cbBtn.classList.contains('on')) cbBtn.click();
    var crBtn = byId('setConfirmReward'); if (crBtn && !crBtn.classList.contains('on')) crBtn.click();
    var scaleStd = document.querySelector('#scaleOpts [data-scale="1"]'); if (scaleStd) scaleStd.click();
    try { if (typeof root.persistSettings === 'function') root.persistSettings(); } catch (e3) { /* 忽略 */ }
    if (root.V26 && root.V26.syncUI) { try { root.V26.syncUI(); } catch (e4) { /* 忽略 */ } }
    syncSettingsTabs();
    if (root.Toast && Toast.show) Toast.show(tr('已恢复默认设置（存档与战绩保留）', 'Settings reset to defaults (saves and records kept)'));
    if (root.Sound && typeof root.Sound.tone === 'function') { try { root.Sound.tone(560, 0.05, 'triangle', 0.02); } catch (e5) { /* 忽略 */ } }
    return true;
  }
  function observeSettingsUI() {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined' || !document.body) return;
    if (observeSettingsUI._mo) return;
    try {
      var mo = new MutationObserver(function () { syncSettingsTabs(); });
      mo.observe(document.body, { attributes: true, attributeFilter: ['class'] });
      observeSettingsUI._mo = mo;
    } catch (e) { /* 忽略 */ }
    var view = byId('settings');
    if (view) {
      try {
        var mo2 = new MutationObserver(function () {
          if (view.classList.contains('show')) { ensureSettingsLayout(); syncSettingsTabs(); }
        });
        mo2.observe(view, { attributes: true, attributeFilter: ['class'] });
      } catch (e2) { /* 忽略 */ }
    }
  }

  function hooks() {
    return {
      v30OpenNotice: openNotice, v30CloseNotice: closeNotice, v30Act3CodexEntries: act3CodexEntries,
      v30RefreshTitle: refreshTitleExtras, v30IsCharUnlocked: isCharUnlocked, v30Settings: getSettings,
      v30EndingCount: endingCount, v30PlayNarration: function (k) { var s = story(); if (s) s.playNarration(k, null); }
    };
  }

  /* ================= v3.1 P1-04① 首次遭遇微教学（不打断操作、可关闭、不重复） ================= */
  var TIPS_KEY = 'cb.tips.v1';
  var TIP_DEFS = {
    guard: {
      zh: '守护：带「守护」的护卫存活时，其他敌人受到的攻击牌伤害降低 25%（向下取整）；护卫自身不受影响。先解决它，或用无视守护的牌、灼痕等非攻击伤害绕过。',
      en: 'Guard: while a guarding warden lives, other enemies take 25% less attack damage (rounded down); the warden itself is unaffected. Take it down first, or bypass it with guard-piercing cards or non-attack damage like Scorch.'
    },
    thorns: {
      zh: '荆棘：你每次用攻击牌打它，都会受到等同层数的反伤。先叠护甲，或改用技能牌。',
      en: 'Thorns: every attack you land on it deals that many damage back to you. Stack Block first, or use skill cards.'
    },
    emberShield: {
      zh: '余烬护盾：独立于护甲的护盾层，回合开始不会清零；被击碎时还会触发余烬效果。',
      en: 'Ember Shield: a shield layer separate from Block that does not expire at the start of your turn.'
    },
    scorch: {
      zh: '灼痕：最多 5 层；敌方回合结束时自动引爆——每层造成 2 点无视护甲的余烬伤害，随后清零。',
      en: 'Scorch: up to 5 stacks; at the end of the enemy turn it auto-detonates — each stack deals 2 Ember damage that ignores Block, then all stacks reset to 0.'
    },
    detonate: {
      zh: '引爆：把敌人身上的灼痕一次性结算成伤害，层数越高越痛。',
      en: 'Detonate: cashes all Scorch stacks on a foe into burst damage — the more stacks, the harder it hits.'
    },
    summon: {
      zh: '召唤：敌人会叫来随从（意图徽章已显示数量与血量），场上最多 5 个敌人。',
      en: 'Summon: the foe calls minions (count and HP are shown on the intent badge). At most 5 enemies on the field.'
    }
  };
  var tipTimer = null, tipQueue = [];

  function tipsState() {
    var raw = null;
    try { raw = JSON.parse(localStorage.getItem(TIPS_KEY) || 'null'); } catch (e) { raw = null; }
    var st = (raw && typeof raw === 'object') ? raw : {};
    if (!st.seen || typeof st.seen !== 'object') st.seen = {};
    if (typeof st.off !== 'boolean') st.off = false;
    return st;
  }
  function saveTips(st) { try { localStorage.setItem(TIPS_KEY, JSON.stringify(st)); } catch (e) { /* 忽略 */ } }
  function resetTips() {
    try { localStorage.removeItem(TIPS_KEY); } catch (e) { /* 忽略 */ }
    tipQueue.length = 0;
    if (tipTimer) { clearTimeout(tipTimer); tipTimer = null; }
    var el = document.getElementById('v31Tip');
    if (el) el.hidden = true;
  }

  function tipEl() {
    var el = document.getElementById('v31Tip');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'v31Tip';
    el.className = 'v31-tip';
    el.hidden = true;
    el.innerHTML = '<span class="v31-tip-k"></span><span class="v31-tip-t"></span>' +
      '<button type="button" class="v31-tip-off" id="v31TipOff"></button>' +
      '<button type="button" class="v31-tip-x" id="v31TipClose" aria-label="关闭">×</button>';
    document.body.appendChild(el);
    document.getElementById('v31TipClose').addEventListener('click', function () { hideTip(); });
    document.getElementById('v31TipOff').addEventListener('click', function () {
      var st = tipsState(); st.off = true; saveTips(st); tipQueue.length = 0; hideTip();
    });
    return el;
  }
  function hideTip() {
    var el = document.getElementById('v31Tip');
    if (el) el.hidden = true;
    if (tipTimer) { clearTimeout(tipTimer); tipTimer = null; }
    if (tipQueue.length) setTimeout(function () { showTip(tipQueue.shift()); }, 600);
  }
  function showTip(key) {
    var st = tipsState();
    var def = TIP_DEFS[key];
    if (st.off || st.seen[key] || !def) return false;
    st.seen[key] = 1; saveTips(st);
    var el = tipEl();
    var en = document.body.classList.contains('lang-en');
    el.querySelector('.v31-tip-k').textContent = en ? 'NEW MECHANIC' : '新机制';
    el.querySelector('.v31-tip-t').textContent = en ? def.en : def.zh;
    el.querySelector('.v31-tip-off').textContent = en ? 'No more tips' : '不再提示';
    el.hidden = false;
    if (tipTimer) clearTimeout(tipTimer);
    tipTimer = setTimeout(hideTip, 9000);
    return true;
  }
  function fireTip(key) {
    var st = tipsState();
    if (st.off || st.seen[key] || !TIP_DEFS[key]) return false;
    var el = document.getElementById('v31Tip');
    if (el && !el.hidden) { if (tipQueue.indexOf(key) < 0) tipQueue.push(key); return true; }
    return showTip(key);
  }
  function scanTips() {
    var api = battleApi();
    var S = api && api.getState ? api.getState() : null;
    if (!S || S.over) return;
    var list = (S.enemies && S.enemies.length) ? S.enemies : (S.enemy ? [S.enemy] : []);
    var alive = list.filter(function (u) { return u && u.hp > 0; });
    if (!alive.length) return;
    if (alive.some(function (u) { return u.passive && u.passive.guard; })) fireTip('guard');
    if (alive.some(function (u) { return (u.status && u.status.thorns > 0) || (u.passive && u.passive.thorns > 0); })) fireTip('thorns');
    if (alive.some(function (u) { return u.status && u.status.scorch > 0; })) fireTip('scorch');
    if (alive.some(function (u) { return u.isMinion || (u.intent && u.intent.type === 'summon'); })) fireTip('summon');
    if (S.player && S.player.emberShield > 0) fireTip('emberShield');
    if (S.stats && S.stats.maxScorchDetonate > 0) fireTip('detonate');
  }

  var V30 = {
    VERSION: VERSION,
    collect: collect, applySettings: applySettings, getSettings: getSettings, setSettings: setSettings,
    isCharUnlocked: isCharUnlocked, onLockedCharClick: onLockedCharClick,
    openNotice: openNotice, closeNotice: closeNotice, refreshTitleExtras: refreshTitleExtras,
    onFinalBossVictory: onFinalBossVictory, onRunResult: onRunResult, endingCount: endingCount,
    openEmber: openEmber, closeEmber: closeEmber, emberState: emberState,
    onRunSettled: onRunSettled, loadoutToast: loadoutToast,
    act3CodexEntries: act3CodexEntries, decorateBattle: decorateBattle,
    fireTip: fireTip, scanTips: scanTips, tipsState: tipsState, resetTips: resetTips,
    /* v3.1 #17（P2-03）：图鉴两栏 / 统计全屏 / 图表放大 */
    decorateCodex: decorateCodex, selectCodexCard: selectCodexCard, ensureCodexDrawer: ensureCodexDrawer,
    decorateStats: decorateStats, ensureStatsPage: ensureStatsPage,
    openChartZoom: openChartZoom, closeChartZoom: closeChartZoom,
    hooks: hooks, init: init
  };
  root.V30 = V30;
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else setTimeout(init, 0);
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = V30;
})(typeof globalThis !== 'undefined' ? globalThis : this);
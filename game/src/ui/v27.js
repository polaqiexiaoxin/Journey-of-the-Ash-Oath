/**
 * 烬誓之旅 · v2.7 第三幕前置与系统预演
 * ---------------------------------------------------------------
 * 严格遵守 02 附录 A.8：只做 3.0 前哨——
 *   1. 幕间短事件「幕间·余烬彼岸」（通关第二幕解锁，可跳过 / 回看，独立记录 cb.story.v1）
 *   2. 第 4 角色预告卡（锁定剪影 → 完成幕间后显示占位立绘 + 机制静态说明，不进入正式选角）
 *   3. 试炼大厅「角色试用」入口（带「试用」徽标；3.0-alpha 未就绪时打开机制静态页）
 *   4. 第三幕接口与系统预适配（默认关闭；开发开关仅预演三幕进度条 / 4 角色 HUD）
 *   5. 标题「预告 / 更新」入口弹层（首次进入 v2.7 自动弹一次，lastSeenVersion 持久化）
 *   6. 图鉴「第三幕预告」页签（剪影 + 即将来临，不计入完成度 / 成就；幕间回看入口）
 *   7. 幕间 / 预告 / 角色预告特效；压测场景与低 fps 非阻塞 toast（不自动改设置）
 * 约束：不改标准双幕流程、平衡数值、A0–A5、3 角色选角契约；全部本地资源，无外网请求。
 * 加载顺序：位于 v26.js 之后、index.html 内联启动脚本之前；index 末尾挂 window.__battle。
 */
(function (root) {
  'use strict';

  var VERSION = '2.7.0';
  var STORY_KEY = 'cb.story.v1';
  var STORY_VERSION = 1;
  var NOTICE_VERSION = '2.7.0';
  var PROLOGUE_MAX_MS = 15000;
  var AUTO_STEP_MS = 900;
  var R = root.BattleRules || (typeof require === 'function' ? require('../core/rules.js') : null);

  function winObj() { return (typeof window !== 'undefined' && window) ? window : root; }
  function docObj() { return (typeof document !== 'undefined') ? document : null; }
  function byId(id) { var d = docObj(); return d ? d.getElementById(id) : null; }
  function clone(o) { try { return JSON.parse(JSON.stringify(o)); } catch (e) { return o; } }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function isEn() {
    var d = docObj();
    return !!(d && d.body && (d.body.classList.contains('lang-en') || d.body.dataset.lang === 'en'));
  }
  function tr(zh, en) { return isEn() ? en : zh; }
  function prefersReduced() {
    try { return !!(winObj().matchMedia && winObj().matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
  }
  function curAnimLevel() {
    try {
      var b = docObj() && docObj().body;
      if (b && b.dataset && (b.dataset.anim === 'off' || b.dataset.anim === 'lite')) return b.dataset.anim;
      return (typeof animLevel === 'string') ? animLevel : 'full';
    } catch (e) { return 'full'; }
  }
  function staticMode() { return curAnimLevel() === 'off' || prefersReduced(); }
  function sound(name) {
    try {
      var A = root.BattleAudio;
      if (A && A.Sound && typeof A.Sound[name] === 'function') A.Sound[name]();
    } catch (e) { /* 忽略 */ }
  }
  function persist() { try { if (typeof persistSettings === 'function') persistSettings(); } catch (e) { /* 忽略 */ } }

  /* =========================================================
     1. 幕间数据（7 段文字 + 2 个无战斗选项 + 3 张本地插画）
     ========================================================= */
  var ILLOS = [
    { id: 'gate', img: 'assets/story/prologue_gate.webp' },
    { id: 'wanderer', img: 'assets/story/prologue_wanderer.webp' },
    { id: 'throne', img: 'assets/story/prologue_throne.webp' }
  ];
  var PROLOGUE_TITLE = { zh: '幕间 · 余烬彼岸', en: 'Interlude · The Ember Shore' };
  var PROLOGUE_LINES = [
    { img: 0, zh: '第二幕的钟声沉入永夜，王庭的余烬却没有熄灭。', en: 'The bells of Act II sink into endless night, yet the court\'s embers refuse to die.' },
    { img: 0, zh: '你踏过碎裂的王座阶梯，听见海潮在城墙之外低语。', en: 'You cross the shattered throne steps and hear the tide whispering beyond the walls.' },
    { img: 1, zh: '传说余烬彼岸没有日出，只有一条由誓言照亮的归途。', en: 'They say the Ember Shore has no sunrise, only a way home lit by oaths.' },
    { img: 1, zh: '海风把你的名字吹散在灰烬里。', en: 'The sea wind scatters your name among the ashes.' },
    {
      img: 1, choice: { key: 'c1', zhPrompt: '你选择——', enPrompt: 'You choose —', opts: [
        { id: 'touch', zh: '伸手触碰余烬', en: 'Reach out and touch the embers' },
        { id: 'guard', zh: '握紧剑柄继续前行', en: 'Grip your blade and press on' }
      ] }
    },
    { img: 2, zh: '余烬在掌心凝成一枚微光，映出陌生而熟悉的背影。', en: 'The embers gather into a faint light in your palm, mirroring a familiar stranger\'s back.' },
    { img: 2, zh: '那背影披着暗红斗篷，立于崖岸，剑尖指向海尽头的残破王座。', en: 'Cloaked in dark red, the figure stands on the cliff, sword pointing toward the broken throne.' },
    {
      img: 2, choice: { key: 'c2', zhPrompt: '潮声渐近，幕间即将合上。你决定——', enPrompt: 'The tide draws near and the interlude closes. You decide —', opts: [
        { id: 'remember', zh: '记住这份约定', en: 'Keep this oath in memory' },
        { id: 'question', zh: '将疑问留给明日', en: 'Leave the question for tomorrow' }
      ] }
    }
  ];

  function emptyStory() {
    return { version: STORY_VERSION, prologue: { seen: false, done: false, doneAt: 0, choices: [], ending: '' } };
  }
  function normalizeStory(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) || raw.version !== STORY_VERSION) return emptyStory();
    var p = (raw.prologue && typeof raw.prologue === 'object' && !Array.isArray(raw.prologue)) ? raw.prologue : {};
    var choices = [];
    if (Array.isArray(p.choices)) {
      p.choices.forEach(function (c) { if (typeof c === 'string' && c && c.length <= 24 && choices.length < 4) choices.push(c); });
    }
    return {
      version: STORY_VERSION,
      prologue: {
        seen: p.seen === true,
        done: p.done === true,
        doneAt: (p.done === true && typeof p.doneAt === 'number' && isFinite(p.doneAt) && p.doneAt > 0) ? Math.floor(p.doneAt) : 0,
        choices: p.done === true ? choices : [],
        ending: (p.done === true && typeof p.ending === 'string') ? p.ending.slice(0, 24) : ''
      }
    };
  }
  function isPrologueUnlocked(records, ach) {
    var wins = (records && typeof records.wins === 'number' && isFinite(records.wins)) ? records.wins : 0;
    var un = (ach && ach.unlocked && typeof ach.unlocked === 'object') ? ach.unlocked : {};
    return wins >= 1 || un.first_win != null || un.full_clear != null;
  }
  /** 幕间完成写入（纯函数）：重复调用不重复写完成标记 / 不覆盖首次完成时间 */
  function applyPrologueDone(raw, choices, at, replay) {
    var cur = normalizeStory(raw);
    if (cur.prologue.done || replay === true) return { story: cur, changed: false };
    var ts = (typeof at === 'number' && isFinite(at) && at > 0) ? Math.floor(at) : Date.now();
    var picked = Array.isArray(choices) ? choices.filter(function (x) { return typeof x === 'string' && x; }).slice(0, 2) : [];
    cur.prologue = { seen: true, done: true, doneAt: ts, choices: picked, ending: picked[picked.length - 1] || '' };
    return { story: cur, changed: true };
  }
  function shouldShowNotice(lastSeen, query) {
    if (lastSeen === NOTICE_VERSION) return false;
    var q = (query && typeof query === 'object') ? query : {};
    if (q.skipNotice === '1' || q.skipNotice === 1 || q.skipNotice === true) return false;
    return true;
  }
  function chapterProgress(chapter, total, act3Enabled) {
    var defMax = (R && R.getActMax) ? R.getActMax() : 3;
    var max = 3;
    if (total === 2) max = 2;
    else if (total === 3) max = 3;
    else if (act3Enabled === false) max = 2;
    else if (act3Enabled === true) max = 3;
    else max = defMax;
    var c = Math.min(max, Math.max(1, (chapter | 0) || 1));
    return { current: c, max: max, label: c + '/' + max, stages: max === 3 ? ['1/3', '2/3', '3/3'] : ['1/2', '2/2'] };
  }

  /* =========================================================
     2. 本地存储与设置（lastSeenVersion 写入 cb.settings.v1）
     ========================================================= */
  var storageOverride = null;
  function store() {
    if (storageOverride) return storageOverride;
    try { return root.localStorage; } catch (e) { return null; }
  }
  function safeGet(key) {
    try { var s = store(); var raw = s ? s.getItem(key) : null; return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
  }
  function safeSet(key, val) {
    try { var s = store(); if (s) s.setItem(key, JSON.stringify(val)); return true; } catch (e) { return false; }
  }
  function safeRemove(key) { try { var s = store(); if (s) s.removeItem(key); } catch (e) { /* 忽略 */ } }
  function loadStory() { return normalizeStory(safeGet(STORY_KEY)); }
  function saveStory(data) { var n = normalizeStory(data); safeSet(STORY_KEY, n); return n; }
  function resetStory() { safeRemove(STORY_KEY); return true; }

  var lastSeenVersion = '';
  function collect() { return { lastSeenVersion: lastSeenVersion }; }
  function applySettings(s) {
    var v = (s && typeof s.lastSeenVersion === 'string') ? s.lastSeenVersion.trim().slice(0, 24) : '';
    if (v !== lastSeenVersion) lastSeenVersion = v;
    return lastSeenVersion;
  }
  function loadSettingsSeen() {
    try {
      if (typeof readStoredSettings === 'function') {
        var s = readStoredSettings();
        if (s && typeof s.lastSeenVersion === 'string') lastSeenVersion = s.lastSeenVersion;
        return lastSeenVersion;
      }
    } catch (e) { /* 忽略 */ }
    var raw = safeGet('cb.settings.v1');
    if (raw && typeof raw.lastSeenVersion === 'string') lastSeenVersion = raw.lastSeenVersion.slice(0, 24);
    return lastSeenVersion;
  }
  function setLastSeenVersion(v) {
    lastSeenVersion = (typeof v === 'string') ? v.trim().slice(0, 24) : '';
    persist();
    return lastSeenVersion;
  }
  function queryObj() {
    try {
      var q = {}, s = String((winObj().location && winObj().location.search) || '').replace(/^\?/, '');
      if (!s) return q;
      s.split('&').forEach(function (kv) {
        var p = kv.split('=');
        q[decodeURIComponent(p[0] || '')] = decodeURIComponent(p[1] || '');
      });
      return q;
    } catch (e) { return {}; }
  }
  function isHeadless() {
    try { return /HeadlessChrome/i.test(String(navigator.userAgent || '')); } catch (e) { return false; }
  }

  /* =========================================================
     3. 运行时状态与 DOM
     ========================================================= */
  var ready = false, inited = false;
  var noticeOpen = false, noticeAutoAttempted = false, noticeTimer = null;
  var proState = { active: false, replay: false, idx: 0, visible: 1, full: false, choices: {}, completed: false, timer: null, anim: true };
  var charViewMode = '';
  var devAct3 = false;
  var toastState = { shown: false, text: '', acted: false, timer: null };
  var lowFpsNotified = false;
  var stress = { active: false, raf: 0, frames: 0, start: 0, lastReport: 0, lowSince: 0, noMonitor: false };
  var observersBound = false;
  var syncingTitle = false;

  function ensureBaseDom() {
    var d = docObj();
    if (!d || !d.body) return false;
    if (!byId('v27NoticeView')) {
      var wrap = d.createElement('div');
      wrap.innerHTML =
        '<div class="overlay v27-notice-view" id="v27NoticeView" role="dialog" aria-modal="true" aria-labelledby="v27NoticeTitle">' +
          '<div class="v27-notice-box" role="document">' +
            '<div class="v27-notice-head"><span class="v27-ver" id="v27NoticeVer"></span><h2 id="v27NoticeTitle"></h2>' +
              '<button type="button" class="v27-x" id="v27NoticeClose" data-v27-notice-close="1" aria-label="关闭更新说明">✕</button></div>' +
            '<div class="v27-notice-body" id="v27NoticeBody"></div>' +
            '<div class="v27-notice-foot"><span class="v27-notice-hint" id="v27NoticeHint"></span>' +
              '<button type="button" class="v27-btn primary" data-v27-notice-close="1" id="v27NoticeOk"></button></div>' +
          '</div>' +
        '</div>' +
        '<div class="v27-pro-view" id="v27PrologueView" role="dialog" aria-modal="true" aria-labelledby="v27ProTitle">' +
          '<div class="v27-pro-stage" id="v27ProStage">' +
            '<div class="v27-pro-bg" id="v27ProBg">' +
              ILLOS.map(function (il, i) { return '<img class="v27-pro-img" data-layer="' + i + '" src="' + il.img + '" alt="" draggable="false">'; }).join('') +
              '<div class="v27-pro-vignette" aria-hidden="true"></div>' +
              '<div class="v27-pro-embers" id="v27ProEmbers" aria-hidden="true"></div>' +
            '</div>' +
            '<div class="v27-pro-panel">' +
              '<header class="v27-pro-head"><span class="v27-pro-kicker">PROLOGUE</span><h2 id="v27ProTitle"></h2>' +
                '<span class="v27-pro-step" id="v27ProStep"></span></header>' +
              '<div class="v27-pro-text" id="v27ProText" aria-live="polite"></div>' +
              '<div class="v27-pro-foot"><span class="v27-pro-hint" id="v27ProHint"></span>' +
                '<div class="v27-pro-btns"><button type="button" class="v27-btn" id="v27ProSkip"></button>' +
                '<button type="button" class="v27-btn primary" id="v27ProClose"></button></div></div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="overlay v27-char-view" id="v27CharView" role="dialog" aria-modal="true" aria-labelledby="v27CharTitle">' +
          '<div class="v27-char-box" role="document">' +
            '<div class="v27-notice-head"><span class="v27-ver" id="v27CharBadge"></span><h2 id="v27CharTitle"></h2>' +
              '<button type="button" class="v27-x" id="v27CharClose" aria-label="关闭">✕</button></div>' +
            '<div class="v27-char-body" id="v27CharBody"></div>' +
            '<div class="v27-notice-foot"><span class="v27-notice-hint" id="v27CharHint"></span>' +
              '<button type="button" class="v27-btn primary" id="v27CharOk"></button></div>' +
          '</div>' +
        '</div>' +
        '<div class="overlay v27-stress-view" id="v27StressView" role="dialog" aria-modal="true" aria-labelledby="v27StressTitle">' +
          '<div class="v27-stress-box" role="document">' +
            '<div class="v27-notice-head"><span class="v27-ver">STRESS</span><h2 id="v27StressTitle"></h2>' +
              '<span class="v27-fps" id="v27StressFps">-- FPS</span>' +
              '<button type="button" class="v27-x" id="v27StressClose" aria-label="关闭压测">✕</button></div>' +
            '<div class="v27-stress-scene" id="v27StressScene"></div>' +
            '<p class="v27-stress-note" id="v27StressNote"></p>' +
          '</div>' +
        '</div>' +
        '<div class="v27-hud-mock" id="v27HudMock" aria-hidden="true"></div>' +
        '<div class="v27-toast" id="v27Toast" role="status" aria-live="polite"></div>';
      while (wrap.firstChild) d.body.appendChild(wrap.firstChild);
    }
    bindDomEvents();
    syncBaseA11y();
    return true;
  }
  /* 语言切换时刷新 V27 静态浮层按钮的无障碍标题（中英切换无中文残留） */
  function syncBaseA11y() {
    var n = byId('v27NoticeClose');
    if (n) n.setAttribute('aria-label', tr('关闭更新说明', 'Close update notes'));
    var c = byId('v27CharClose');
    if (c) c.setAttribute('aria-label', tr('关闭', 'Close'));
    var s = byId('v27StressClose');
    if (s) s.setAttribute('aria-label', tr('关闭压测', 'Close stress test'));
  }
  function syncLang() {
    syncBaseA11y();
    try { syncTitleExtras(); } catch (e) { /* 忽略 */ }
  }
  function bindDomEvents() {
    var d = docObj();
    if (!d || d.__v27Bound) return;
    d.__v27Bound = true;
    d.addEventListener('click', onDocClick, false);
    d.addEventListener('pointermove', onPointerMove, { passive: true });
    d.addEventListener('keydown', onKeydown, true);
  }

  /* =========================================================
     4. 幕间：「幕间·余烬彼岸」
     ========================================================= */
  function spawnProEmbers() {
    var box = byId('v27ProEmbers');
    if (!box) return;
    box.innerHTML = '';
    if (!proState.anim) return;
    var n = curAnimLevel() === 'lite' ? 8 : 16;
    var html = '';
    for (var i = 0; i < n; i++) {
      var x = Math.round((i * 37 + 11) % 100), d = 4.2 + ((i * 7) % 40) / 10, dl = ((i * 13) % 30) / 10, s = 2 + (i % 3);
      html += '<i style="--x:' + x + '%;--d:' + d + 's;--dl:' + dl + 's;--s:' + s + 'px"></i>';
    }
    box.innerHTML = html;
  }
  function clearProTimer() { if (proState.timer) { clearTimeout(proState.timer); proState.timer = null; } }
  function scheduleProStep() {
    clearProTimer();
    if (!proState.active || proState.full || staticMode()) return;
    var cur = PROLOGUE_LINES[proState.idx];
    if (!cur || cur.choice) return;
    proState.timer = setTimeout(function () {
      proState.timer = null;
      if (!proState.active || proState.full) return;
      if (proState.idx + 1 < PROLOGUE_LINES.length) {
        proState.idx += 1;
        proState.visible = proState.idx + 1;
        renderPrologue();
        scheduleProStep();
      } else {
        proState.full = true;
        proState.visible = PROLOGUE_LINES.length;
        renderPrologue();
      }
    }, AUTO_STEP_MS);
  }
  function revealPrologueAll() {
    clearProTimer();
    proState.full = true;
    proState.visible = PROLOGUE_LINES.length;
    renderPrologue();
  }
  function proDoneHTML() {
    var doneText = proState.replay
      ? tr('回看结束 · 幕间已收录于图鉴', 'Replay finished · archived in the Codex')
      : tr('幕间已收录 · 可在图鉴回看文本与插画', 'Interlude archived · replay text and art in the Codex');
    return '<div class="v27-pro-done" id="v27ProDone"><span class="v27-pro-done-ico" aria-hidden="true">✦</span>' +
      '<b>' + esc(doneText) + '</b><span>' + esc(tr('第三幕的引子已埋下，完整篇章仍待 v3.0。', 'The seed of Act III is set; the full chapter awaits v3.0.')) + '</span></div>';
  }
  function renderPrologue() {
    var d = docObj();
    if (!d) return;
    var view = byId('v27PrologueView');
    if (!view) return;
    var titleEl = byId('v27ProTitle');
    if (titleEl) titleEl.textContent = tr(PROLOGUE_TITLE.zh, PROLOGUE_TITLE.en);
    view.setAttribute('aria-label', tr('幕间·余烬彼岸', 'Interlude · The Ember Shore'));
    var imgIdx = PROLOGUE_LINES[Math.min(proState.idx, PROLOGUE_LINES.length - 1)].img;
    var layers = view.querySelectorAll('.v27-pro-img');
    Array.prototype.forEach.call(layers, function (img) {
      img.classList.toggle('on', +img.dataset.layer === imgIdx);
      img.alt = tr(PROLOGUE_TITLE.zh + '插画', 'Interlude illustration');
    });
    var step = byId('v27ProStep');
    if (step) step.textContent = (Math.min(proState.visible, PROLOGUE_LINES.length)) + ' / ' + PROLOGUE_LINES.length;
    var textBox = byId('v27ProText');
    if (textBox) {
      textBox.classList.toggle('full', proState.full);
      var html = '';
      var upto = proState.full ? PROLOGUE_LINES.length : proState.visible;
      for (var i = 0; i < upto; i++) {
        var line = PROLOGUE_LINES[i];
        var cur = (!proState.full && i === proState.idx);
        html += '<p class="v27-pro-line' + (cur ? ' on' : ' past') + '" data-v27-line="' + i + '">' + esc(tr(line.zh, line.en)) + '</p>';
        if (line.choice) {
          var picked = proState.choices[line.choice.key] || '';
          html += '<div class="v27-pro-choice' + (cur || proState.full ? ' on' : '') + '" data-v27-choice-group="' + line.choice.key + '">' +
            '<span class="v27-pro-prompt">' + esc(tr(line.choice.zhPrompt, line.choice.enPrompt)) + '</span>' +
            '<div class="v27-pro-opts">' + line.choice.opts.map(function (o) {
              return '<button type="button" class="v27-pro-opt' + (picked === o.id ? ' on' : '') + '" data-v27-choice="' + line.choice.key + '" data-v27-opt="' + o.id + '" aria-pressed="' + (picked === o.id ? 'true' : 'false') + '"' + (proState.completed ? ' disabled' : '') + '>' + esc(tr(o.zh, o.en)) + '</button>';
            }).join('') + '</div></div>';
        }
      }
      if (proState.completed) html += proDoneHTML();
      textBox.innerHTML = html;
    }
    var skipBtn = byId('v27ProSkip');
    if (skipBtn) {
      skipBtn.textContent = proState.full ? tr('显示全文', 'Full text') : tr('跳过演出', 'Skip animation');
      skipBtn.disabled = proState.full;
    }
    var closeBtn = byId('v27ProClose');
    if (closeBtn) closeBtn.textContent = tr('关闭', 'Close');
    var hint = byId('v27ProHint');
    if (hint) {
      hint.textContent = proState.completed
        ? tr('幕间已收录 · 可在图鉴回看 · Esc 关闭', 'Interlude archived · replay in the Codex · Esc closes')
        : proState.full
        ? tr('全文已展开 · 点击选项继续 · Esc 关闭', 'Full text shown · choose an option · Esc closes')
        : tr('自动播放（约 7 秒）· 点击画面或 Esc 跳过演出', 'Auto-playing (~7s) · click or Esc to skip');
    }
    if (proState.completed) clearProTimer();
  }
  function finishPrologue() {
    if (proState.completed) return false;
    proState.completed = true;
    proState.full = true;
    proState.visible = PROLOGUE_LINES.length;
    clearProTimer();
    if (!proState.replay) {
      var cur = loadStory();
      var res = applyPrologueDone(cur, [proState.choices.c1 || '', proState.choices.c2 || ''], Date.now(), false);
      if (res.changed) { saveStory(res.story); sound('collectUnlock'); }
    }
    renderPrologue();
    syncTitleExtras();
    return true;
  }
  function choosePrologue(key, opt) {
    if (proState.completed) return false;
    if (key !== 'c1' && key !== 'c2') return false;
    if (key === 'c1') proState.choices.c1 = opt;
    else proState.choices.c2 = opt;
    sound('selectCard');
    var both = !!(proState.choices.c1 && proState.choices.c2);
    if (!proState.full) {
      var cur = PROLOGUE_LINES[proState.idx];
      if (cur && cur.choice && cur.choice.key === key) {
        if (!both) {
          proState.idx += 1;
          proState.visible = proState.idx + 1;
          renderPrologue();
          if (proState.idx >= PROLOGUE_LINES.length) { proState.full = true; renderPrologue(); }
          else scheduleProStep();
          return true;
        }
      }
    }
    if (both) { finishPrologue(); return true; }
    renderPrologue();
    return true;
  }
  function openPrologue(opts) {
    if (!ensureBaseDom()) return false;
    var o = (opts && typeof opts === 'object') ? opts : {};
    var story = loadStory();
    var unlocked = isPrologueUnlocked(typeof Records !== 'undefined' ? Records : null, typeof Achievements !== 'undefined' ? Achievements : null);
    if (!unlocked && !o.force) {
      showToast(tr('通关第二幕·永夜王庭后解锁「幕间·余烬彼岸」。', 'Clear Act II to unlock "Interlude · The Ember Shore".'), 'locked', false);
      return false;
    }
    closeNotice(false);
    clearProTimer();
    proState.active = true;
    proState.replay = o.replay === true || story.prologue.done;
    proState.idx = 0;
    proState.visible = 1;
    proState.choices = {};
    proState.completed = false;
    var canAnim = !staticMode() && o.static !== true;
    proState.full = !canAnim;
    proState.anim = canAnim;
    if (proState.full) proState.visible = PROLOGUE_LINES.length;
    var view = byId('v27PrologueView');
    if (view) {
      view.classList.toggle('v27-pro-static', !canAnim);
      view.classList.toggle('v27-pro-replay', proState.replay);
      view.classList.add('show');
      view.setAttribute('aria-hidden', 'false');
    }
    spawnProEmbers();
    renderPrologue();
    if (canAnim) scheduleProStep();
    sound('selectCard');
    return true;
  }
  function closePrologue(markDone) {
    clearProTimer();
    proState.active = false;
    var view = byId('v27PrologueView');
    if (view) { view.classList.remove('show'); view.setAttribute('aria-hidden', 'true'); }
    if (markDone === true) return finishPrologue();
    return true;
  }

  /* =========================================================
     5. 预告 / 更新弹层（本地静态；首次自动弹一次）
     ========================================================= */
  function noticeHTML() {
    var en = isEn();
    var story = loadStory();
    var unlocked = isPrologueUnlocked(typeof Records !== 'undefined' ? Records : null, typeof Achievements !== 'undefined' ? Achievements : null);
    var proStatus = story.prologue.done ? tr('已收录 · 可回看', 'Archived · replayable') : (unlocked ? tr('已解锁 · 可进入', 'Unlocked · open') : tr('通关第二幕解锁', 'Clear Act II to unlock'));
    var cards = [
      { glyph: '✦', zhT: '幕间 · 余烬彼岸', enT: 'Interlude · The Ember Shore', zhD: '通关第二幕后解锁的短事件：7 段文字、3 张本地插画与 2 个无战斗选项。', enD: 'A short event unlocked after clearing Act II: 7 passages, 3 local illustrations and 2 non-combat choices.', status: proStatus, go: 'prologue', zhB: '进入幕间', enB: 'Open Interlude' },
      { glyph: '☾', zhT: '第四位旅人 · 灰烬行者', enT: 'Fourth Traveler · Ash Wanderer', zhD: '标题角色栏预告卡与试炼「角色试用」徽标；3.0-alpha 正式实装前仅展示机制静态页，不进入选角。', enD: 'A teaser card on the title roster and a Trial "Trial Play" badge; before 3.0-alpha only a static mechanic page is shown.', status: tr('预告 · 不参与开局', 'Preview · not playable'), go: 'char', zhB: '查看预告', enB: 'View Teaser' },
      { glyph: '♛', zhT: '第三幕 · 烬海彼岸', enT: 'Act III · The Ember Shore', zhD: '图鉴新增第三幕剪影预告区；未开放内容不计入完成度与成就，完整篇章留给 v3.0。', enD: 'A new Act III silhouette area in the Codex; unreleased content is excluded from completion and achievements.', status: tr('即将来临 · 剪影预告', 'Coming Soon · Silhouette'), go: 'codex', zhB: '查看剪影', enB: 'View Silhouette' }
    ];
    var entries = [
      { go: 'trials', zh: '试炼大厅', en: 'Trial Hall' },
      { go: 'gallery', zh: '收藏馆', en: 'Gallery' },
      { go: 'settings', zh: '主题 / 设置', en: 'Theme & Settings' },
      { go: 'stress', zh: '运行性能压测', en: 'Run Stress Test' }
    ];
    return '<div class="v27-notice-lead">' + esc(en
      ? 'Embers of Act II still drift beyond the court. This update adds a prologue, a fourth-traveler teaser and Act III previews — all local and offline.'
      : '第二幕的余烬仍在王庭之外飘散。本次更新带来幕间、第四位旅人预告与第三幕剪影——全部本地离线，不提前开放完整第三幕。') + '</div>' +
      '<div class="v27-notice-grid">' + cards.map(function (c) {
        return '<article class="v27-notice-card"><div class="v27-notice-card-head"><span class="v27-nc-glyph" aria-hidden="true">' + c.glyph + '</span>' +
          '<div><b>' + esc(en ? c.enT : c.zhT) + '</b><span class="v27-nc-status">' + esc(c.status) + '</span></div></div>' +
          '<p>' + esc(en ? c.enD : c.zhD) + '</p>' +
          '<button type="button" class="v27-btn v27-nc-btn" data-v27-notice-go="' + c.go + '">' + esc(en ? c.enB : c.zhB) + '</button></article>';
      }).join('') + '</div>' +
      '<div class="v27-notice-entries"><span class="v27-ne-cap">' + esc(en ? 'Quick entries' : '快捷入口') + '</span>' +
        entries.map(function (e) { return '<button type="button" class="v27-chip-btn" data-v27-notice-go="' + e.go + '">' + esc(en ? e.en : e.zh) + '</button>'; }).join('') +
      '</div>';
  }
  function renderNotice() {
    var titleEl = byId('v27NoticeTitle');
    if (titleEl) titleEl.textContent = tr('预告 · 更新说明', 'Preview · Update Notes');
    var ver = byId('v27NoticeVer'); if (ver) ver.textContent = 'v' + VERSION;
    var body = byId('v27NoticeBody'); if (body) body.innerHTML = noticeHTML();
    var ok = byId('v27NoticeOk'); if (ok) ok.textContent = tr('关闭并不再提示', 'Close and don\'t auto-show again');
    var hint = byId('v27NoticeHint'); if (hint) hint.textContent = tr('仅首次进入 v2.7 自动出现 · 可随时从标题栏「预告 / 更新」再次打开', 'Auto-shows once on v2.7 first launch · reopen anytime from title "Preview / Updates"');
    var view = byId('v27NoticeView');
    if (view) view.setAttribute('aria-label', tr('预告与更新说明', 'Preview and Update Notes'));
  }
  function openNotice(opts) {
    if (!ensureBaseDom()) return false;
    var o = (opts && typeof opts === 'object') ? opts : {};
    noticeOpen = true;
    renderNotice();
    var view = byId('v27NoticeView');
    if (view) {
      view.classList.remove('v27-enter');
      view.classList.add('show');
      if (!staticMode()) {
        /* 重新触发 240ms 暗金光扫入场 */
        void view.offsetWidth;
        view.classList.add('v27-enter');
        if (noticeTimer) clearTimeout(noticeTimer);
        noticeTimer = setTimeout(function () { var v = byId('v27NoticeView'); if (v) v.classList.remove('v27-enter'); noticeTimer = null; }, 260);
      }
      var btn = byId('v27NoticeOk'); if (btn && btn.focus) { try { btn.focus({ preventScroll: true }); } catch (e) { /* 忽略 */ } }
    }
    sound('themeSwitch');
    return true;
  }
  function closeNotice(markSeen) {
    noticeOpen = false;
    if (noticeTimer) { clearTimeout(noticeTimer); noticeTimer = null; }
    var view = byId('v27NoticeView');
    if (view) view.classList.remove('show', 'v27-enter');
    if (markSeen !== false) setLastSeenVersion(NOTICE_VERSION);
    return true;
  }
  function maybeShowNotice(opts) {
    var o = (opts && typeof opts === 'object') ? opts : {};
    if (noticeOpen) return false;
    var q = queryObj();
    if (!o.force && root.V30) return false;   // v3.0 起由 3.0.0 更新公告接管，2.7 旧公告仅保留手动回看
    if (!o.force && !shouldShowNotice(lastSeenVersion, q)) return false;
    if (!o.force && winObj().__skipV27Notice) return false;
    if (!o.ignoreHeadless && isHeadless() && !winObj().__allowV27AutoNotice && q.autoNotice !== '1' && !o.force) return false;
    if (o.force === true) { /* 测试钩子强制弹出 */ }
    if (noticeAutoAttempted && !o.force) return false;
    noticeAutoAttempted = true;
    return openNotice({ auto: !o.force });
  }

  /* =========================================================
     6. 第 4 角色预告卡与试炼「角色试用」入口（仅静态机制页）
     ========================================================= */
  function isFourthReady() {
    if (root.V30 && typeof root.V30.isCharUnlocked === 'function') return !!root.V30.isCharUnlocked();
    try { var s = JSON.parse(root.localStorage.getItem(STORY_KEY) || 'null'); return !!(s && s.prologue && s.prologue.done); } catch (e) { return false; }
  }
  var FOURTH = {
    name: { zh: '灰烬行者', en: 'Ash Wanderer' },
    nameFull: { zh: '第四位旅人 · 灰烬行者', en: 'Fourth Traveler · Ash Wanderer' },
    img: 'assets/story/prologue_wanderer.webp',
    status: { zh: '3.0-alpha 正式实装 · 当前仅预告', en: 'Coming in 3.0-alpha · teaser only' },
    mechanics: [
      { glyph: '✦', zh: '灼痕标记：攻击为敌人烙下灼痕，层数在敌方回合结束时结算。', en: 'Scorch Marks: attacks brand enemies; stacks detonate at end of the enemy turn.' },
      { glyph: '◈', zh: '余烬护盾：消耗灼痕层数转化为护盾，守住下一轮攻势。', en: 'Ember Ward: consume Scorch stacks to gain Block before the next assault.' },
      { glyph: '☄', zh: '回合末引爆：蓄力后引燃全部灼痕，换取决胜一击。', en: 'End-turn Detonation: build up and ignite every mark for a finishing blow.' }
    ]
  };
  function buildCharBody(mode) {
    var en = isEn();
    var trial = mode === 'trial';
    return '<div class="v27-char-hero">' +
        '<div class="v27-char-art"><img src="' + FOURTH.img + '" alt="' + esc(tr('第四位旅人预告立绘占位', 'Fourth traveler teaser art placeholder')) + '"></div>' +
        '<div class="v27-char-copy"><span class="v27-char-badge">' + esc(trial ? tr('试用 · 预告', 'TRIAL · PREVIEW') : tr('第四位旅人 · 预告', 'FOURTH TRAVELER · TEASER')) + '</span>' +
          '<h3>' + esc(tr(FOURTH.nameFull.zh, FOURTH.nameFull.en)) + '</h3>' +
          '<p class="v27-char-status">' + esc(tr(trial ? '试炼大厅「角色试用」入口：3.0-alpha 机制与起始牌组就绪后在此开放试炼试玩；当前仅展示机制静态页，不写 cb.trials.v1、标准胜场、历史或成就。' : '标题角色栏第 4 张预告卡：不进入正式选角流程，不改变 3 角色开局契约（#charOpts .char-opt 保持 3 个）。', trial ? 'Trial Hall "Trial Play" entry: full trial play opens once 3.0-alpha mechanics and starting deck are ready; this is a static mechanic page only and writes no trials, wins, history or achievements.' : 'The fourth teaser card on the title roster: excluded from formal character selection and does not alter the 3-character contract.')) + '</p></div></div>' +
      '<ul class="v27-char-mechs">' + FOURTH.mechanics.map(function (m) {
        return '<li><span class="v27-mech-glyph" aria-hidden="true">' + m.glyph + '</span><div><b>' + esc(en ? m.en.split('：')[0].split(':')[0] : m.zh.split('：')[0]) + '</b><em>' + esc(tr(m.zh, m.en)) + '</em></div></li>';
      }).join('') + '</ul>' +
      '<p class="v27-char-footnote">' + esc(tr('正式立绘、起始牌组与专属卡池将在 v3.0-alpha 合入；本页不产生任何奖励或记录。', 'Final art, starting deck and cards arrive in v3.0-alpha; this page grants no rewards or records.')) + '</p>';
  }
  function openCharView(mode) {
    if (!ensureBaseDom()) return false;
    charViewMode = mode === 'trial' ? 'trial' : 'char';
    var unlocked = isPrologueUnlocked(typeof Records !== 'undefined' ? Records : null, typeof Achievements !== 'undefined' ? Achievements : null);
    if (!unlocked) {
      showToast(tr('完成幕间「余烬彼岸」后揭晓第四位旅人预告。', 'Finish the Interlude to reveal the fourth traveler teaser.'), 'locked', false);
      return false;
    }
    closeNotice(false);
    var title = byId('v27CharTitle');
    if (title) title.textContent = charViewMode === 'trial' ? tr('角色试用 · 机制预告', 'Trial Play · Mechanic Preview') : tr('第四位旅人 · 预告', 'Fourth Traveler · Teaser');
    var badge = byId('v27CharBadge'); if (badge) badge.textContent = charViewMode === 'trial' ? tr('试用', 'TRIAL') : tr('预告', 'TEASER');
    var body = byId('v27CharBody'); if (body) body.innerHTML = buildCharBody(charViewMode);
    var ok = byId('v27CharOk'); if (ok) ok.textContent = tr('关闭', 'Close');
    var hint = byId('v27CharHint'); if (hint) hint.textContent = tr('静态说明页 · 不改动存档与战绩', 'Static info page · no save or record changes');
    var view = byId('v27CharView');
    if (view) { view.classList.add('show'); view.setAttribute('aria-hidden', 'false'); }
    return true;
  }
  function closeCharView() {
    var view = byId('v27CharView');
    if (view) { view.classList.remove('show'); view.setAttribute('aria-hidden', 'true'); }
    charViewMode = '';
    return true;
  }

  /* =========================================================
     7. 第三幕系统预演：开发开关 / 进度条 / 4 角色 HUD / 迁移预演
     ========================================================= */
  function setDevAct3(on) {
    devAct3 = !!on;
    if (!ensureBaseDom()) return devAct3;
    if (docObj() && docObj().body) docObj().body.classList.toggle('v27-dev-act3', devAct3);
    syncTitleExtras();
    renderHudMock();
    return devAct3;
  }
  function getAct3Config(flag) {
    var defOn = R && typeof R.ACT3_ENABLED_DEFAULT === 'boolean' ? R.ACT3_ENABLED_DEFAULT : true;
    var en = flag === true || (flag !== false && defOn) || devAct3;
    return {
      version: VERSION, actMax: R ? R.ACT_MAX : 3, plannedActs: R ? R.ACT_MAX_PLANNED : 3,
      defaultEnabled: defOn, act3Enabled: en, maxWithFlag: R ? R.getActMax({ act3Enabled: en }) : (en ? 3 : 2),
      chapters: R ? clone(R.CHAPTERS) : {}, mapRowKindsAct3: R ? clone(R.MAP_ROW_KINDS_ACT3) : [],
      chapterOffset: R ? R.ACT3_CHAPTER_OFFSET : 0, difficulty: R ? clone(R.ACT3_DIFFICULTY_SCALING) : null,
      chapter3: R ? R.getChapterConfig(3, { act3Enabled: en }) : null
    };
  }
  function previewAct3Migration(raw, opts) {
    if (!R || typeof R.previewAct3Migration !== 'function') return { ok: false, save: null, reason: 'rules' };
    return R.previewAct3Migration(raw, opts || {});
  }
  function renderActProgress() {
    var top = docObj() && docObj().querySelector('#titleScreen .title-top');
    if (!top) return;
    var el = byId('v27ActProgress');
    if (!el) {
      el = docObj().createElement('div');
      el.id = 'v27ActProgress';
      el.className = 'v27-act-progress';
      el.setAttribute('role', 'group');
      top.appendChild(el);
    }
    var p = chapterProgress(devAct3 ? 3 : 1, 3, true);
    el.setAttribute('aria-label', tr('第三幕进度条（开发预演）', 'Act III progress bar (dev preview)'));
    el.innerHTML = '<span class="v27-ap-cap">' + esc(tr('章节进度 · 预演', 'Act progress · preview')) + '</span>' +
      '<div class="v27-ap-steps">' +
        '<span class="v27-ap-step done"><i>1/3</i><b>' + esc(tr('余烬回廊', 'Ember Cloister')) + '</b></span>' +
        '<span class="v27-ap-step active"><i>2/3</i><b>' + esc(tr('永夜王庭', 'Night Court')) + '</b></span>' +
        '<span class="v27-ap-step preview"><i>3/3</i><b>' + esc(tr('烬海彼岸 · 预演', 'Ember Shore · preview')) + '</b></span>' +
      '</div>';
  }
  function renderHudMock() {
    var el = byId('v27HudMock');
    if (!el) return;
    var chs = [
      { zh: '烬誓骑士', en: 'Ember Knight', img: 'assets/knight.png' },
      { zh: '灰烬法师', en: 'Ash Mage', img: 'assets/pyromancer.png' },
      { zh: '骸骨使徒', en: 'Bone Apostle', img: 'assets/bonewalker.png' },
      { zh: '灰烬行者', en: 'Ash Wanderer', img: FOURTH.img }
    ];
    el.innerHTML = '<span class="v27-hud-cap">' + esc(tr('开发预演 · 4 角色 HUD', 'Dev preview · 4-char HUD')) + '</span>' +
      '<div class="v27-hud-chars">' + chs.map(function (c, i) {
        return '<span class="v27-hud-char' + (i === 3 ? ' v27-hud-char4' : '') + '"><img src="' + c.img + '" alt=""><b>' + esc(isEn() ? c.en : c.zh) + '</b></span>';
      }).join('') + '</div>';
  }

  /* =========================================================
     8. 标题 / 图鉴 / 试炼大厅 / 结算页联动
     ========================================================= */
  function ensureTitleAuxButtons() {
    var bar = docObj() && docObj().querySelector('#titleScreen .title-aux-bar');
    if (!bar) return;
    if (!byId('v27TitlePrologue')) {
      var pb = docObj().createElement('button');
      pb.type = 'button'; pb.id = 'v27TitlePrologue'; pb.className = 'aux-btn v27-aux-prologue';
      pb.dataset.v27Click = 'prologue';
      bar.appendChild(pb);
    }
    if (!byId('titleNotice')) {
      var nb = docObj().createElement('button');
      nb.type = 'button'; nb.id = 'titleNotice'; nb.className = 'aux-btn v27-aux-notice';
      nb.dataset.v27Click = 'notice';
      bar.appendChild(nb);
    }
  }
  function syncTitleExtras() {
    if (syncingTitle) return;
    var d = docObj();
    if (!d || !d.body) return;
    syncingTitle = true;
    try {
      var title = byId('titleScreen');
      ensureTitleAuxButtons();
      renderActProgress();
      renderHudMock();
      var unlocked = isPrologueUnlocked(typeof Records !== 'undefined' ? Records : null, typeof Achievements !== 'undefined' ? Achievements : null);
      var story = loadStory();
      var pBtn = byId('v27TitlePrologue');
      if (pBtn) {
        pBtn.classList.toggle('locked', !unlocked);
        pBtn.classList.toggle('done', story.prologue.done);
        pBtn.innerHTML = '<span class="v27-aux-ico" aria-hidden="true">' + (unlocked ? '✦' : '🔒') + '</span><span class="aux-label">' + esc(tr('幕间', 'Interlude')) + '</span>' +
          (unlocked && !story.prologue.done ? '<span class="v27-new-dot">' + esc(tr('新', 'NEW')) + '</span>' : '');
        pBtn.setAttribute('aria-label', !unlocked ? tr('幕间·余烬彼岸（通关第二幕解锁）', 'Interlude · The Ember Shore (clear Act II to unlock)') : story.prologue.done ? tr('幕间·余烬彼岸（回看）', 'Interlude · The Ember Shore (replay)') : tr('幕间·余烬彼岸（已解锁）', 'Interlude · The Ember Shore (unlocked)'));
        pBtn.title = pBtn.getAttribute('aria-label');
      }
      var nBtn = byId('titleNotice');
      if (nBtn) {
        nBtn.innerHTML = '<span class="v27-aux-ico" aria-hidden="true">✧</span><span class="aux-label">' + esc(tr('预告 / 更新', 'Preview / Updates')) + '</span>';
        nBtn.setAttribute('aria-label', tr('预告与更新说明', 'Preview and update notes'));
        nBtn.title = nBtn.getAttribute('aria-label');
      }
      var charBox = byId('charOpts');
      if (charBox) {
        var teaser = byId('v27CharTeaser');
        if (!teaser) {
          teaser = d.createElement('button');
          teaser.type = 'button';
          teaser.id = 'v27CharTeaser';
          teaser.className = 'v27-char-teaser';
          teaser.dataset.v27Click = 'char';
          charBox.appendChild(teaser);
        }
        teaser.classList.toggle('locked', !unlocked);
        teaser.classList.toggle('unlocked', unlocked);
        teaser.setAttribute('aria-label', !unlocked ? tr('第四位旅人预告卡（未解锁）：完成幕间后揭晓', 'Fourth traveler teaser (locked): finish the Prologue to reveal') : tr('第四位旅人 · 灰烬行者预告卡：查看机制静态说明', 'Fourth traveler · Ash Wanderer teaser: view static mechanics'));
        if (!unlocked) {
          teaser.innerHTML = '<span class="char-art v27-teaser-art" aria-hidden="true"><img src="' + FOURTH.img + '" alt="" loading="lazy"><span class="char-art-fade"></span><span class="v27-teaser-q">？</span></span>' +
            '<span class="char-copy"><b class="char-name">' + esc(tr('第四位旅人', 'Fourth Traveler')) + '</b><span class="char-tags"><span class="ctag ctag-misc">' + esc(tr('完成幕间后揭晓', 'Finish Prologue')) + '</span></span></span>';
        } else {
          teaser.innerHTML = '<span class="char-art v27-teaser-art" aria-hidden="true"><img src="' + FOURTH.img + '" alt="" loading="lazy"><span class="char-art-fade"></span><span class="v27-teaser-tag">' + esc(tr('预告', 'TEASER')) + '</span></span>' +
            '<span class="char-copy"><b class="char-name">' + esc(tr(FOURTH.name.zh, FOURTH.name.en)) + '</b><span class="char-tags"><span class="ctag ctag-style">' + esc(tr('灼痕 · 余烬护盾', 'Scorch · Ember Ward')) + '</span></span></span>';
        }
      }
      var codexTab = d.querySelector('#codexTabs .codex-tab[data-tab="act3"]');
      if (!codexTab && byId('codexTabs')) {
        codexTab = d.createElement('button');
        codexTab.type = 'button'; codexTab.className = 'codex-tab'; codexTab.dataset.tab = 'act3';
        byId('codexTabs').appendChild(codexTab);
      }
      if (codexTab) codexTab.textContent = tr('第三幕预告', 'Act III Preview');
      var trialEntry = byId('v27TrialEntry');
      if (trialEntry) syncTrialEntry(trialEntry);
      if (title && !title.classList.contains('show')) {
        /* 离开标题时收起只属于标题的浮层（保留战斗内压测 / 结算提示） */
        if (noticeOpen) closeNotice(false);
        if (proState.active) closePrologue(false);
        if (charViewMode) closeCharView();
      }
    } finally { syncingTitle = false; }
  }
  function injectTrialEntry() {
    var body = byId('trialHallBody');
    if (!body) return;
    var entry = byId('v27TrialEntry');
    if (entry) { syncTrialEntry(entry); return; }
    entry = docObj().createElement('section');
    entry.id = 'v27TrialEntry';
    entry.className = 'v27-trial-entry';
    body.appendChild(entry);
    syncTrialEntry(entry);
  }
  function syncTrialEntry(entry) {
    var unlocked = isPrologueUnlocked(typeof Records !== 'undefined' ? Records : null, typeof Achievements !== 'undefined' ? Achievements : null);
    var ready = isFourthReady();
    entry.classList.toggle('locked', !unlocked);
    entry.innerHTML = '<div class="v27-te-group">' + esc(tr('角色试用 · 第四位旅人', 'Trial Play · Fourth Traveler')) + '</div>' +
      '<article class="v25-trial-card v27-trial-card ' + (unlocked ? 'unlocked' : 'locked') + '">' +
        '<span class="v27-trial-badge">' + esc(tr('试用', 'TRIAL')) + '</span>' +
        '<div class="v25-trial-head"><span class="v25-trial-sigil" aria-hidden="true">☾</span>' +
          '<div class="v25-trial-title"><b>' + esc(tr(unlocked ? FOURTH.nameFull.zh : '第四位旅人 · ？', unlocked ? FOURTH.nameFull.en : 'Fourth Traveler · ?')) + '</b>' +
          '<small>' + esc(tr('固定规则 · 3.0-alpha 资源就绪后开放试炼试玩', 'Fixed rules · trial play opens when 3.0-alpha assets are ready')) + '</small></div>' +
          '<span class="v25-trial-diff">' + esc(tr('试用', 'TRIAL')) + '</span></div>' +
        '<ul class="v25-trial-rules"><li><span class="mod-glyph" aria-hidden="true">✦</span><span><b>' + esc(tr('当前状态', 'Current state')) + '</b><em>' + esc(ready ? tr('机制与起始牌组已就绪', 'Mechanics and starter deck ready') : tr('机制静态页 · 不写入试炼记录', 'Static mechanic page · writes no trial records')) + '</em></span></li></ul>' +
        '<div class="v25-trial-foot"><span class="v25-trial-best">' + esc(unlocked ? tr('完成幕间后揭晓 · 不计标准胜场与成就', 'Revealed after Interlude · no standard wins or achievements') : tr('完成幕间「余烬彼岸」后解锁预告', 'Finish the Prologue to unlock this teaser')) + '</span>' +
          '<button type="button" class="v25-trial-btn" data-v27-trial-tease="1">' + esc(unlocked ? tr('查看机制', 'View Mechanics') : tr('未解锁', 'Locked')) + '</button></div>' +
      '</article>';
  }
  function ensureCodexExtras() {
    var grid = byId('codexGrid');
    if (!grid) return;
    var active = docObj().querySelector('#codexTabs .codex-tab.on');
    if (!active || active.dataset.tab !== 'act3') return;
    var items = grid.querySelectorAll('.codex-card');
    var story = loadStory();
    Array.prototype.forEach.call(items, function (el, i) {
      var key = el.dataset.v27Key || '';
      if (key.indexOf('act3_sil') === 0) {
        el.classList.add('v27-codex-sil');
        if (!el.querySelector('.v27-sil-thumb')) {
          var thumb = docObj().createElement('span');
          thumb.className = 'v27-sil-thumb';
          thumb.setAttribute('aria-hidden', 'true');
          thumb.textContent = '♛';
          el.insertBefore(thumb, el.firstChild);
        }
      }
      if (key === 'prologue_replay') {
        el.classList.add('v27-codex-replay');
        el.setAttribute('role', 'button');
        el.tabIndex = 0;
        el.setAttribute('aria-label', tr('回看幕间·余烬彼岸', 'Replay Interlude · The Ember Shore'));
        if (!el.querySelector('.v27-replay-btn')) {
          var b = docObj().createElement('button');
          b.type = 'button'; b.className = 'v27-btn v27-replay-btn'; b.dataset.v27ReplayPrologue = '1';
          b.textContent = story.prologue.done ? tr('回看幕间', 'Replay Interlude') : tr('阅读幕间', 'Read Prologue');
          el.appendChild(b);
        }
      }
    });
  }
  function ensureResultTip() {
    var res = byId('result');
    if (!res || !res.classList.contains('show')) return;
    var rt = byId('resultTitle');
    var txt = rt ? rt.textContent : '';
    if (!(txt.indexOf('胜') >= 0 || /victory|win/i.test(txt))) return;
    if (Run && Run.trial) return;
    var story = loadStory();
    var unlocked = isPrologueUnlocked(typeof Records !== 'undefined' ? Records : null, typeof Achievements !== 'undefined' ? Achievements : null);
    if (!unlocked || story.prologue.done) return;
    var extra = byId('resultExtra');
    if (!extra || byId('v27ResultPrologueTip')) return;
    var tip = docObj().createElement('div');
    tip.id = 'v27ResultPrologueTip';
    tip.className = 'v27-result-tip';
    tip.textContent = tr('新篇章解锁：幕间·余烬彼岸 — 返回标题后可进入（可在图鉴回看）。', 'New chapter unlocked: Interlude · The Ember Shore — available from the title screen (replayable in the Codex).');
    extra.appendChild(tip);
  }

  /* =========================================================
     9. 压测场景、FPS 监控与低帧 toast（不自动修改用户设置）
     ========================================================= */
  var STRESS_ENEMIES = ['eclipse', 'priestess', 'shade', 'guard', 'wraith'];
  var STRESS_CARDS = ['anying', 'chongzhan', 'chudun', 'duanshi', 'eyun', 'fanjia', 'fenxin', 'heiyao', 'huijin', 'huixiang'];
  function renderStressScene() {
    var scene = byId('v27StressScene');
    if (!scene) return;
    scene.innerHTML =
      '<div class="v27-stress-fx" aria-hidden="true">' + (function () { var s = ''; for (var i = 0; i < 24; i++) s += '<i style="--i:' + i + '"></i>'; return s; })() + '</div>' +
      '<div class="v27-stress-enemies">' + STRESS_ENEMIES.map(function (id, i) { return '<figure class="v27-st-enemy" style="--i:' + i + '"><img src="assets/enemies/' + id + '.png" alt=""><figcaption>' + id + '</figcaption></figure>'; }).join('') + '</div>' +
      '<div class="v27-stress-chars">' +
        '<figure><img src="assets/knight.png" alt=""><figcaption>' + esc(tr('骑士', 'Knight')) + '</figcaption></figure>' +
        '<figure><img src="assets/pyromancer.png" alt=""><figcaption>' + esc(tr('法师', 'Mage')) + '</figcaption></figure>' +
        '<figure><img src="assets/bonewalker.png" alt=""><figcaption>' + esc(tr('使徒', 'Apostle')) + '</figcaption></figure>' +
        '<figure class="fourth"><img src="' + FOURTH.img + '" alt=""><figcaption>' + esc(tr('行者（预告）', 'Wanderer (teaser)')) + '</figcaption></figure>' +
      '</div>' +
      '<div class="v27-stress-hand">' + STRESS_CARDS.map(function (id) { return '<img src="assets/cards/' + id + '.webp" alt="">'; }).join('') + '</div>';
  }
  function stopPerfMonitor() {
    if (stress.raf) { try { cancelAnimationFrame(stress.raf); } catch (e) { /* 忽略 */ } stress.raf = 0; }
  }
  function perfTick(ts) {
    if (!stress.active || stress.noMonitor) return;
    if (!stress.start) { stress.start = ts; stress.lastReport = ts; stress.frames = 0; stress.lowSince = 0; }
    stress.frames += 1;
    if (ts - stress.lastReport >= 500) {
      var fps = Math.round(stress.frames * 1000 / (ts - stress.lastReport));
      stress.frames = 0; stress.lastReport = ts;
      var fEl = byId('v27StressFps'); if (fEl) fEl.textContent = fps + ' FPS';
      if (fps < 45) {
        if (!stress.lowSince) stress.lowSince = ts;
        else if (ts - stress.lowSince >= 2000) triggerLowFps('auto');
      } else stress.lowSince = 0;
    }
    stress.raf = requestAnimationFrame(perfTick);
  }
  function openStressScene(opts) {
    if (!ensureBaseDom()) return false;
    var o = (opts && typeof opts === 'object') ? opts : {};
    closeNotice(false);
    stress.active = true; stress.noMonitor = o.noMonitor === true;
    stress.start = 0; stress.frames = 0; stress.lastReport = 0; stress.lowSince = 0;
    var title = byId('v27StressTitle'); if (title) title.textContent = tr('性能压测 · 5 敌 + 全特效 + 4 角色 + 满手牌', 'Stress Test · 5 Enemies + FX + 4 Portraits + Full Hand');
    var note = byId('v27StressNote');
    if (note) note.textContent = tr('仅压测场景，不改战局与存档；桌面目标 60fps，连续 2 秒低于 45fps 时顶部提示一次切换「轻盈」预设（不自动修改设置）。',
      'Test scene only; battle and save are untouched. Desktop target 60fps; sustained below 45fps for 2s shows a one-time top toast suggesting the Lite preset without changing settings automatically.');
    renderStressScene();
    var fps = byId('v27StressFps'); if (fps) fps.textContent = o.noMonitor ? tr('监控关闭', 'Monitor off') : '-- FPS';
    var view = byId('v27StressView');
    if (view) { view.classList.add('show'); view.classList.toggle('v27-anim-off', staticMode()); view.setAttribute('aria-hidden', 'false'); }
    stopPerfMonitor();
    if (!o.noMonitor) stress.raf = requestAnimationFrame(perfTick);
    return true;
  }
  function closeStressScene() {
    stress.active = false;
    stopPerfMonitor();
    var view = byId('v27StressView'); if (view) { view.classList.remove('show'); view.setAttribute('aria-hidden', 'true'); }
    return true;
  }
  function triggerLowFps(reason) {
    if (lowFpsNotified) return false;
    lowFpsNotified = true;
    showToast(tr('帧率持续偏低，可切换「轻盈」视觉预设以提升流畅度（不会自动修改设置）。', 'Sustained low FPS detected. You may switch to the Lite visual preset for smoother play (settings are not changed automatically).'), 'lowfps', true);
    return true;
  }
  function showToast(text, kind, withAction) {
    var d = docObj();
    if (!d || !d.body) return false;
    var el = byId('v27Toast');
    if (!el) { ensureBaseDom(); el = byId('v27Toast'); }
    if (!el) return false;
    toastState.shown = true; toastState.text = text; toastState.acted = false;
    el.className = 'v27-toast show' + (kind ? ' kind-' + kind : '');
    el.innerHTML = '<span class="v27-toast-ico" aria-hidden="true">' + (kind === 'lowfps' ? '⚡' : '✦') + '</span><span class="v27-toast-txt">' + esc(text) + '</span>' +
      (withAction ? '<button type="button" class="v27-toast-btn" id="v27ToastLite">' + esc(tr('切换轻盈', 'Use Lite')) + '</button>' : '') +
      '<button type="button" class="v27-toast-x" id="v27ToastClose" aria-label="' + esc(tr('关闭提示', 'Dismiss')) + '">✕</button>';
    if (toastState.timer) clearTimeout(toastState.timer);
    if (!withAction) toastState.timer = setTimeout(hideToast, kind === 'locked' ? 3200 : 4000);
    return true;
  }
  function hideToast() {
    if (toastState.timer) { clearTimeout(toastState.timer); toastState.timer = null; }
    toastState.shown = false;
    var el = byId('v27Toast'); if (el) el.classList.remove('show');
  }
  function applyLiteFromToast() {
    if (!toastState.shown) return false;
    if (root.V26 && typeof root.V26.setVisualPreset === 'function') root.V26.setVisualPreset('lite');
    toastState.acted = true;
    persist();
    var el = byId('v27Toast');
    if (el) {
      el.className = 'v27-toast show kind-lowfps acted';
      el.innerHTML = '<span class="v27-toast-ico" aria-hidden="true">✓</span><span class="v27-toast-txt">' + esc(tr('已切换为「轻盈」视觉预设。', 'Switched to the Lite visual preset.')) + '</span>' +
        '<button type="button" class="v27-toast-x" id="v27ToastClose" aria-label="' + esc(tr('关闭提示', 'Dismiss')) + '">✕</button>';
      toastState.text = tr('已切换为「轻盈」视觉预设。', 'Switched to the Lite visual preset.');
      if (toastState.timer) clearTimeout(toastState.timer);
      toastState.timer = setTimeout(hideToast, 2200);
    }
    return true;
  }

  /* =========================================================
     10. 全局事件（点击 / 键盘 / 指针视差）
     ========================================================= */
  function onDocClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var aux = t.closest('[data-v27-click]');
    if (aux) {
      var act = aux.dataset.v27Click;
      if (act === 'notice') { openNotice(); return; }
      if (act === 'prologue') {
        var unlocked = isPrologueUnlocked(typeof Records !== 'undefined' ? Records : null, typeof Achievements !== 'undefined' ? Achievements : null);
        if (!unlocked) { showToast(tr('通关第二幕·永夜王庭后解锁「幕间·余烬彼岸」。', 'Clear Act II to unlock "Interlude · The Ember Shore".'), 'locked', false); return; }
        openPrologue({ replay: loadStory().prologue.done });
        return;
      }
      if (act === 'char') { openCharView('char'); return; }
    }
    if (t.closest('[data-v27-notice-close]')) {
      var okBtn = t.closest('#v27NoticeOk');
      closeNotice(true);
      return;
    }
    var go = t.closest('[data-v27-notice-go]');
    if (go) {
      var dest = go.dataset.v27NoticeGo;
      closeNotice(true);
      if (dest === 'prologue') openPrologue({ replay: loadStory().prologue.done });
      else if (dest === 'trials') { if (root.V25 && root.V25.openTrialHall) root.V25.openTrialHall(); }
      else if (dest === 'gallery') { if (root.V25 && root.V25.openGallery) root.V25.openGallery(); }
      else if (dest === 'settings') { if (typeof openSettings === 'function') openSettings(); }
      else if (dest === 'codex') { if (typeof openCodex === 'function') openCodex('act3'); }
      else if (dest === 'stress') openStressScene();
      else if (dest === 'char') openCharView('char');
      return;
    }
    if (t.closest('#v27NoticeView') && t.id === 'v27NoticeView') { closeNotice(true); return; }
    if (t.closest('[data-v27-trial-tease]')) { openCharView('trial'); return; }
    if (t.closest('#v27CharClose') || t.closest('#v27CharOk')) { closeCharView(); return; }
    if (t.closest('#v27CharView') && t.id === 'v27CharView') { closeCharView(); return; }
    if (t.closest('#v27StressClose')) { closeStressScene(); return; }
    if (t.closest('#v27ProClose')) { closePrologue(false); return; }
    if (t.closest('#v27ProSkip')) { if (!proState.full) revealPrologueAll(); return; }
    var opt = t.closest('[data-v27-choice]');
    if (opt) { choosePrologue(opt.dataset.v27Choice, opt.dataset.v27Opt); return; }
    if (t.closest('#v27ProStage') && proState.active && !proState.full) { revealPrologueAll(); return; }
    if (t.closest('[data-v27-replay-prologue]')) {
      var st = loadStory();
      openPrologue({ replay: st.prologue.done, force: true });
      return;
    }
    if (t.closest('#v27ToastLite')) { applyLiteFromToast(); return; }
    if (t.closest('#v27ToastClose')) { hideToast(); return; }
  }
  function onKeydown(e) {
    if (!e) return;
    if (e.code === 'Escape') {
      if (stress.active) { e.preventDefault(); e.stopPropagation(); closeStressScene(); return; }
      if (charViewMode) { e.preventDefault(); e.stopPropagation(); closeCharView(); return; }
      if (noticeOpen) { e.preventDefault(); e.stopPropagation(); closeNotice(true); return; }
      if (proState.active) {
        e.preventDefault(); e.stopPropagation();
        if (!proState.full && !staticMode()) revealPrologueAll();
        else closePrologue(false);
        return;
      }
    }
    if (proState.active) {
      if (e.code === 'Space' || e.code === 'Enter') {
        if (e.target && e.target.closest && e.target.closest('button')) return;
        e.preventDefault(); e.stopPropagation();
        if (!proState.full) revealPrologueAll();
      } else if (e.code !== 'Tab') {
        /* 幕间打开时阻断战斗快捷键 */
        e.stopPropagation();
      }
    } else if (noticeOpen || charViewMode || stress.active) {
      if (e.code !== 'Tab' && e.code !== 'Enter' && e.code !== 'Space') e.stopPropagation();
    }
  }
  function onPointerMove(e) {
    if (!proState.active || !proState.anim || staticMode()) return;
    var stage = byId('v27ProStage');
    if (!stage) return;
    try {
      if (winObj().matchMedia && winObj().matchMedia('(hover: none)').matches) return;
    } catch (err) { /* 忽略 */ }
    var rect = stage.getBoundingClientRect();
    if (!rect || !rect.width || !rect.height) return;
    var px = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width - 0.5) * 2));
    var py = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height - 0.5) * 2));
    stage.style.setProperty('--v27px', px.toFixed(3));
    stage.style.setProperty('--v27py', py.toFixed(3));
  }

  /* =========================================================
     11. 图鉴页签内容（第三幕剪影 + 幕间回看入口）
     ========================================================= */
  function act3CodexEntries() {
    var en = isEn();
    var story = loadStory();
    var unlocked = isPrologueUnlocked(typeof Records !== 'undefined' ? Records : null, typeof Achievements !== 'undefined' ? Achievements : null);
    var replay = story.prologue.done ? (en ? 'Archived · click to replay' : '已收录 · 点击回看')
      : unlocked ? (en ? 'Unlocked · click to read' : '已解锁 · 点击阅读') : (en ? 'Clear Act II to unlock' : '通关第二幕解锁');
    return [
      { key: 'act3_sil_1', glyph: '♛', title: en ? 'Act III · The Ember Shore (Silhouette)' : '第三幕 · 烬海彼岸（剪影）', sub: en ? 'Coming Soon · unreleased content excluded from completion and achievements' : '即将来临 · 未开放内容，不计入完成度与成就' },
      { key: 'act3_sil_2', glyph: '☠', title: en ? 'Final Boss · Silhouette' : '最终首领 · 剪影', sub: en ? 'Coming Soon · Act III final encounter' : '即将来临 · 第三幕最终首领' },
      { key: 'act3_sil_3', glyph: '✦', title: en ? 'Act III Scene · Broken Throne' : '第三幕场景 · 残破王座', sub: en ? 'Coming Soon · new scene theme & prologue seeds' : '即将来临 · 新场景主题与幕间伏笔' },
      { key: 'prologue_replay', glyph: '📖', title: en ? 'Interlude · The Ember Shore' : '幕间 · 余烬彼岸', sub: replay, replay: true }
    ];
  }

  /* =========================================================
     12. 事件绑定、语言同步与初始化
     ========================================================= */
  function bindObservers() {
    if (observersBound || !docObj()) return;
    observersBound = true;
    var MO = root.MutationObserver;
    if (!MO) return;
    var title = byId('titleScreen');
    if (title) new MO(function () { syncTitleExtras(); }).observe(title, { attributes: true, attributeFilter: ['class'] });
    var charOpts = byId('charOpts');
    if (charOpts) new MO(function () { syncTitleExtras(); }).observe(charOpts, { childList: true });
    var trialBody = byId('trialHallBody');
    if (trialBody) new MO(function () { injectTrialEntry(); }).observe(trialBody, { childList: true });
    var codexGrid = byId('codexGrid');
    if (codexGrid) new MO(function () { ensureCodexExtras(); }).observe(codexGrid, { childList: true });
    var result = byId('result');
    if (result) new MO(function () { ensureResultTip(); }).observe(result, { attributes: true, attributeFilter: ['class'] });
    if (docObj().body) {
      new MO(function () { syncAllDynamic(); }).observe(docObj().body, { attributes: true, attributeFilter: ['class', 'data-lang'] });
    }
  }
  function syncAllDynamic() {
    syncTitleExtras();
    renderActProgress();
    renderHudMock();
    if (noticeOpen) renderNotice();
    if (charViewMode) {
      var title = byId('v27CharTitle');
      if (title) title.textContent = charViewMode === 'trial' ? tr('角色试用 · 机制预告', 'Trial Play · Mechanic Preview') : tr('第四位旅人 · 预告', 'Fourth Traveler · Teaser');
      var badge = byId('v27CharBadge'); if (badge) badge.textContent = charViewMode === 'trial' ? tr('试用', 'TRIAL') : tr('预告', 'TEASER');
      var body = byId('v27CharBody'); if (body) body.innerHTML = buildCharBody(charViewMode);
      var ok = byId('v27CharOk'); if (ok) ok.textContent = tr('关闭', 'Close');
    }
    if (proState.active) renderPrologue();
    if (stress.active) renderStressScene();
  }
  function preloadAssets() {
    try {
      ILLOS.forEach(function (il) { var img = new Image(); img.src = il.img; });
    } catch (e) { /* 忽略 */ }
  }
  function init() {
    if (inited) return true;
    var d = docObj();
    if (!d || !d.body) return false;
    inited = true;
    loadSettingsSeen();
    ensureBaseDom();
    bindObservers();
    syncTitleExtras();
    preloadAssets();
    var kick = function () { setTimeout(function () { syncTitleExtras(); var title = byId('titleScreen'); if (title && title.classList.contains('show')) maybeShowNotice(); }, 480); };
    if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', kick);
    else kick();
    return true;
  }
  if (typeof document !== 'undefined' && document && document.body) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
  }

  function hooks() {
    return {
      v27OpenPrologue: openPrologue,
      v27ClosePrologue: closePrologue,
      v27OpenNotice: openNotice,
      v27CloseNotice: closeNotice,
      v27MaybeShowNotice: maybeShowNotice,
      v27OpenCharView: openCharView,
      v27CloseCharView: closeCharView,
      v27SetDevAct3: setDevAct3,
      v27GetAct3Config: getAct3Config,
      v27PreviewAct3Migration: previewAct3Migration,
      v27OpenStress: openStressScene,
      v27CloseStress: closeStressScene,
      v27TriggerLowFps: triggerLowFps,
      v27GetNoticeState: function () { return { open: noticeOpen, lastSeenVersion: lastSeenVersion, autoAttempted: noticeAutoAttempted }; },
      v27GetStory: function () { return loadStory(); },
      v27ResetStory: resetStory,
      v27GetToastState: function () { return { shown: toastState.shown, text: toastState.text, acted: toastState.acted }; },
      v27HideToast: hideToast,
      v27Sync: syncAllDynamic
    };
  }

  var V27 = {
    VERSION: VERSION, STORY_KEY: STORY_KEY, NOTICE_VERSION: NOTICE_VERSION, PROLOGUE_MAX_MS: PROLOGUE_MAX_MS, AUTO_STEP_MS: AUTO_STEP_MS,
    ILLOS: ILLOS, PROLOGUE_LINES: PROLOGUE_LINES, FOURTH: FOURTH,
    emptyStory: emptyStory, normalizeStory: normalizeStory, isPrologueUnlocked: isPrologueUnlocked, applyPrologueDone: applyPrologueDone,
    shouldShowNotice: shouldShowNotice, chapterProgress: chapterProgress, isFourthReady: isFourthReady,
    loadStory: loadStory, saveStory: saveStory, resetStory: resetStory,
    collect: collect, applySettings: applySettings, getLastSeenVersion: function () { return lastSeenVersion; }, setLastSeenVersion: setLastSeenVersion,
    openPrologue: openPrologue, closePrologue: closePrologue, choosePrologue: choosePrologue, revealPrologueAll: revealPrologueAll,
    openNotice: openNotice, closeNotice: closeNotice, maybeShowNotice: maybeShowNotice,
    openCharView: openCharView, closeCharView: closeCharView,
    setDevAct3: setDevAct3, getAct3Config: getAct3Config, previewAct3Migration: previewAct3Migration, v27PreviewAct3Migration: previewAct3Migration,
    openStressScene: openStressScene, closeStressScene: closeStressScene, triggerLowFps: triggerLowFps, hideToast: hideToast, showToast: showToast,
    act3CodexEntries: act3CodexEntries, syncTitleExtras: syncTitleExtras, syncLang: syncLang, hooks: hooks, init: init,
    getToastState: function () { return { shown: toastState.shown, text: toastState.text, acted: toastState.acted }; },
    getNoticeState: function () { return { open: noticeOpen, lastSeenVersion: lastSeenVersion, autoAttempted: noticeAutoAttempted }; },
    isNoticeOpen: function () { return noticeOpen; },
    _setStorage: function (s) { storageOverride = s || null; },
    _resetForTest: function () {
      noticeOpen = false; noticeAutoAttempted = false; lastSeenVersion = ''; lowFpsNotified = false;
      if (noticeTimer) { clearTimeout(noticeTimer); noticeTimer = null; }
      if (toastState.timer) { clearTimeout(toastState.timer); toastState.timer = null; }
      toastState = { shown: false, text: '', acted: false, timer: null };
      proState.active = false; proState.replay = false; proState.idx = 0; proState.visible = 1; proState.full = false; proState.choices = {}; proState.completed = false;
      clearProTimer(); stopPerfMonitor(); stress.active = false;
      devAct3 = false; charViewMode = '';
      if (docObj() && docObj().body) docObj().body.classList.remove('v27-dev-act3');
    }
  };
  root.V27 = V27;
  if (typeof module !== 'undefined' && module.exports) { module.exports = V27; module.exports.V27 = V27; }
})(typeof window !== 'undefined' ? window : this);
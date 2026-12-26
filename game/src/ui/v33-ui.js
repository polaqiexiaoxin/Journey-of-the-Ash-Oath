/* ==========================================================================
   烬誓之旅 · v3.3.0 视觉升级交互层（v33-ui.js）
   职责：
   1) 战斗舞台接入无字祭坛背景；
   2) 设置弹窗四标签结构精修（不重建、不删除既有控件与事件：
      调整视觉分组 / 主题卡 / 音频滑块 / 辅助双列 / 高级维护卡 / 右上角关闭与返回）
   3) 保持既有 DOM id、data 属性、测试契约与中英切换。
   ========================================================================== */
(function () {
  'use strict';
  var root = typeof globalThis !== 'undefined' ? globalThis : this;
  var doc = document;
  var body = doc.body;

  function byId(id) { return doc.getElementById(id); }
  function isEn() { return !!(body && body.classList.contains('lang-en')); }
  function tr(zh, en) { return isEn() ? en : zh; }
  function on(el, ev, fn) { if (el) el.addEventListener(ev, fn); }

  /* ===================== 1. 战斗舞台新背景 ===================== */
  function applyBattleStageBg() {
    var img = doc.querySelector('#stage .bg');
    if (!img) return;
    var want = 'assets/bg_altar_ruins.webp';
    if (img.getAttribute('src') !== want) img.setAttribute('src', want);
  }

  /* ===================== 2. 设置弹窗结构精修 ===================== */
  function ensureHeadActions() {
    var box = doc.querySelector('#settings .settings-box');
    if (!box) return null;
    var actions = box.querySelector('.v33-set-head-actions');
    if (!actions) {
      actions = doc.createElement('div');
      actions.className = 'v33-set-head-actions';
      actions.id = 'v33SetHeadActions';
      var x = doc.createElement('button');
      x.type = 'button';
      x.id = 'v33SetX';
      x.className = 'v33-set-x';
      x.setAttribute('aria-label', tr('关闭设置', 'Close settings'));
      x.title = tr('关闭设置', 'Close settings');
      x.textContent = '×';
      on(x, 'click', function () {
        var close = byId('settingsClose');
        if (close) close.click();
      });
      actions.appendChild(x);
      box.appendChild(actions);
    }
    var exitBtn = byId('settingsExit');
    if (exitBtn && exitBtn.parentNode !== actions) actions.insertBefore(exitBtn, actions.firstChild);
    return actions;
  }

  function applyLangTexts() {
    var tvEl = byId('titleVersion');
    if (tvEl) tvEl.setAttribute('aria-label', tr('游戏版本', 'Game version'));
    var sub = doc.querySelector('#settings .overlay-sub');
    if (sub) sub.textContent = tr('更改会自动保存并立即生效', 'Changes are saved automatically and take effect immediately');
    var x = byId('v33SetX');
    if (x) { x.setAttribute('aria-label', tr('关闭设置', 'Close settings')); x.title = tr('关闭设置', 'Close settings'); }
    var ex = byId('settingsExit');
    if (ex) { ex.textContent = tr('返回主界面', 'Main Menu'); ex.title = tr('返回主界面', 'Main Menu'); }
    var lbl = byId('v24PresetLabel');
    if (lbl) lbl.textContent = tr('演出预设', 'Show Preset');
    var fold = byId('v31FxFold');
    if (fold) {
      var s = fold.querySelector('summary');
      if (s) {
        s.setAttribute('data-v31-zh', '自定义细节：动画 / 粒子强度 / 伤害数字 / 减少动态效果');
        s.setAttribute('data-v31-en', 'Custom details: animation / particle level / damage numbers / reduced motion');
        s.textContent = tr('自定义细节：动画 / 粒子强度 / 伤害数字 / 减少动态效果', 'Custom details: animation / particle level / damage numbers / reduced motion');
      }
    }
    var adesc = doc.querySelector('#v31SetPane-audio > .v31-set-desc');
    if (adesc) {
      adesc.setAttribute('data-v31-zh', '拖动即时生效');
      adesc.setAttribute('data-v31-en', 'Drag to adjust in real time');
      adesc.textContent = tr('拖动即时生效', 'Drag to adjust in real time');
    }
    var advFirst = doc.querySelector('#v31SetPane-adv > .v31-set-desc');
    if (advFirst) {
      advFirst.setAttribute('data-v31-zh', '纯单机离线运行：无账号、云存档或在线排行榜，全部数据保存在本机。');
      advFirst.setAttribute('data-v31-en', 'Offline single-player: no account, cloud saves or online leaderboards; all data is stored on this device.');
      advFirst.textContent = tr('纯单机离线运行：无账号、云存档或在线排行榜，全部数据保存在本机。', 'Offline single-player: no account, cloud saves or online leaderboards; all data is stored on this device.');
    }
    applyCustomTexts();
    updateKeyCount();
    syncSliderFill();
  }

  function applyCustomTexts() {
    var map = {
      v33SeedBtn: ['自定义种子', 'Custom Seed'],
      v33ExportBtn: ['导出诊断日志', 'Export Diagnostics'],
      v33ClearBtn: ['清除页面缓存', 'Clear Page Cache'],
      v33AdvTitle: ['维护与调试', 'Maintenance & Diagnostics']
    };
    Object.keys(map).forEach(function (id) {
      var el = byId(id);
      if (!el) return;
      if (el.dataset && el.dataset.v33Confirm === '1') return;
      el.textContent = tr(map[id][0], map[id][1]);
    });
    var dbg = byId('v33DebugBtn');
    if (dbg) {
      var onState = dbg.getAttribute('aria-pressed') === 'true';
      dbg.textContent = tr('调试信息：', 'Debug Info: ') + (onState ? tr('开', 'On') : tr('关', 'Off'));
    }
    var msg = byId('v33AdvMsg');
    if (msg && msg.dataset && msg.dataset.v33Key) {
      var mk = msg.dataset.v33Key;
      var texts = {
        exported: ['已导出诊断日志（ember-oath-diagnostics.json）', 'Diagnostics exported (ember-oath-diagnostics.json)'],
        cacheCleared: ['已清除页面缓存，存档与设置不受影响', 'Page cache cleared; saves and settings are untouched'],
        cacheUnsupported: ['当前环境不支持清理页面缓存', 'Page cache API is not available here'],
        cacheConfirm: ['再次点击「清除页面缓存」确认清除（只清缓存，不动存档）', 'Click “Clear Page Cache” again to confirm (cache only, saves untouched)'],
        seedUnavailable: ['未找到自定义种子入口', 'Custom seed entry is unavailable']
      };
      if (texts[mk]) msg.textContent = tr(texts[mk][0], texts[mk][1]);
    }
  }

  function markRows() {
    var g = byId('v31SetPane-graphics');
    if (g) {
      var themeRow = g.querySelector('.v26-theme-grid') && g.querySelector('.v26-theme-grid').closest('.v26-row');
      if (themeRow) themeRow.classList.add('v33-theme-row');
      var fontRow = g.querySelector('[data-font-scale]') && g.querySelector('[data-font-scale]').closest('.v26-row');
      if (fontRow) fontRow.classList.add('v33-hide-note');
      var presetRow = byId('v24PresetRow');
      if (presetRow) presetRow.classList.add('v33-preset-main');
    }
  }

  function rearrangeGraphics() {
    var g = byId('v31SetPane-graphics');
    var fold = byId('v31FxFold');
    if (!g || !fold) return;
    var presetRow = byId('v24PresetRow');
    var fxRow = byId('v31FxRow') || g.querySelector('.v31-fx-row');
    // 5 个体验芯片常驻画面页，顺序：主题 → 字号/高对比 → 演出预设 → 体验芯片 → 自定义细节
    if (fxRow && fxRow.parentNode !== g) g.insertBefore(fxRow, fold);
    if (presetRow) {
      var anchor = fxRow || fold;
      if (presetRow.parentNode !== g || presetRow.nextElementSibling !== anchor) g.insertBefore(presetRow, anchor);
      // 伤害数字合并移入「自定义细节」
      var mergeBtn = byId('v24MergeDmg');
      var mergeWrap = mergeBtn && mergeBtn.parentNode;
      if (mergeBtn && mergeWrap && !mergeWrap.classList.contains('v33-merge-wrap')) {
        mergeWrap.classList.add('v33-merge-wrap');
        var mrow = doc.createElement('div');
        mrow.className = 'v26-row v33-merge-row';
        mrow.id = 'v33MergeRow';
        var mlab = doc.createElement('label');
        mlab.className = 'v26-label';
        mlab.setAttribute('data-v31-zh', '伤害数字');
        mlab.setAttribute('data-v31-en', 'Damage Numbers');
        mlab.textContent = tr('伤害数字', 'Damage Numbers');
        mrow.appendChild(mlab);
        mrow.appendChild(mergeWrap);
        var anchor = byId('animOpts') && byId('animOpts').closest('.set-row');
        if (anchor) fold.insertBefore(mrow, anchor);
        else fold.appendChild(mrow);
      }
      // 主行只保留「演出预设」三段，说明保留供状态同步但视觉收起
    }
    // 折叠内重复的视觉预设行隐藏（保留节点与事件，便于旧回归与联动）
    if (fold) {
      var dupRow = fold.querySelector('.v26-seg-row [data-visual-id]');
      if (dupRow && dupRow.closest('.v26-row')) dupRow.closest('.v26-row').classList.add('v33-hidden-dup');
    }
    // 主行样式：三段左对齐
    if (presetRow && !presetRow.classList.contains('v33-preset-main')) presetRow.classList.add('v33-preset-main');
  }

  function rearrangeAudio() {
    var a = byId('v31SetPane-audio');
    if (!a) return;
    var sfx = byId('setSfx');
    var bgm = byId('setBgm');
    var amb = byId('setAmb');
    var mute = byId('setMute');
    var ambBtn = byId('v26Ambience');
    var ambRow = ambBtn && ambBtn.closest('.v26-row');
    var muteRow = mute && mute.closest('.set-row');
    if (ambRow) ambRow.classList.add('v33-audio-toggle');
    if (muteRow) muteRow.classList.add('v33-audio-toggle');
    if (ambRow && muteRow && ambRow.parentNode === a && muteRow.parentNode === a) {
      a.insertBefore(muteRow, ambRow.nextSibling);
    }
    [sfx, bgm, amb].forEach(function (inp) {
      if (!inp) return;
      var row = inp.closest('.set-row');
      if (row) row.classList.add('v33-audio-slider');
    });
    var desc = a.querySelector(':scope > .v31-set-desc');
    if (desc) {
      desc.classList.add('v33-audio-desc');
      desc.setAttribute('data-v31-zh', '拖动即时生效');
      desc.setAttribute('data-v31-en', 'Drag to adjust in real time');
      desc.textContent = tr('拖动即时生效', 'Drag to adjust in real time');
      if (desc.parentNode === a) a.appendChild(desc);
    }
  }

  function syncSliderFill() {
    ['setSfx', 'setBgm', 'setAmb'].forEach(function (id) {
      var inp = byId(id);
      if (!inp) return;
      var min = parseFloat(inp.min || '0');
      var max = parseFloat(inp.max || '1');
      var v = parseFloat(inp.value || '0');
      var pct = max > min ? Math.max(0, Math.min(100, ((v - min) / (max - min)) * 100)) : 0;
      inp.style.setProperty('--p', pct.toFixed(1) + '%');
    });
  }

  function defaultKeys() {
    try {
      if (root.V26 && typeof root.V26.defaultState === 'function') return root.V26.defaultState().keys || {};
      if (root.BattleRules && root.BattleRules.DEFAULT_KEYS) return root.BattleRules.DEFAULT_KEYS;
    } catch (e) { /* 忽略 */ }
    return {};
  }
  function currentKeys() {
    try {
      if (root.V26 && typeof root.V26.getState === 'function') return root.V26.getState().keys || {};
    } catch (e2) { /* 忽略 */ }
    return {};
  }
  function updateKeyCount() {
    var fold = byId('v31KeyFold');
    if (!fold) return;
    var sum = fold.querySelector('summary');
    if (!sum) return;
    var defs = defaultKeys();
    var cur = currentKeys();
    var n = 0;
    Object.keys(defs).forEach(function (k) { if (cur[k] && cur[k] !== defs[k]) n++; });
    if (n > 0) {
      sum.textContent = tr('键位重绑 · 已自定义 ' + n + ' 项', 'Key Bindings · ' + n + ' customized');
    } else {
      sum.textContent = tr('键位重绑 · 默认键位', 'Key Bindings · Defaults');
    }
  }

  function rearrangeAux() {
    var x = byId('v31SetPane-aux');
    var kf = byId('v31KeyFold');
    if (x && kf && kf.parentNode === x) x.appendChild(kf);
    updateKeyCount();
  }

  function ensureAdvTools() {
    var d = byId('v31SetPane-adv');
    if (!d || byId('v33AdvTools')) return;
    var box = doc.createElement('div');
    box.className = 'v33-adv-tools';
    box.id = 'v33AdvTools';
    box.innerHTML =
      '<h3 id="v33AdvTitle">维护与调试</h3>' +
      '<div class="v33-adv-actions">' +
        '<button type="button" class="v33-adv-btn" id="v33SeedBtn">自定义种子</button>' +
        '<button type="button" class="v33-adv-btn" id="v33ExportBtn">导出诊断日志</button>' +
        '<button type="button" class="v33-adv-btn danger" id="v33ClearBtn">清除页面缓存</button>' +
        '<button type="button" class="v33-adv-btn" id="v33DebugBtn" aria-pressed="false">调试信息：关</button>' +
      '</div>' +
      '<p class="v33-adv-msg" id="v33AdvMsg"></p>' +
      '<div class="v33-debug-info" id="v33DebugInfo" hidden></div>';
    d.appendChild(box);

    function setMsg(key, warn) {
      var m = byId('v33AdvMsg');
      if (!m) return;
      if (key) m.dataset.v33Key = key; else delete m.dataset.v33Key;
      m.classList.toggle('warn', !!warn);
      applyCustomTexts();
    }

    on(byId('v33SeedBtn'), 'click', function () {
      var close = byId('settingsClose');
      if (typeof root.openSeedDialog === 'function') {
        if (close) close.click();
        root.openSeedDialog();
      } else {
        setMsg('seedUnavailable', true);
      }
    });

    on(byId('v33ExportBtn'), 'click', function () {
      var info = {
        exportedAt: new Date().toISOString(),
        version: (root.V30 && root.V30.VERSION) || '3.5',
        language: isEn() ? 'en' : 'zh',
        theme: body && body.dataset ? body.dataset.theme : '',
        visual: body && body.dataset ? body.dataset.visual : '',
        anim: body && body.dataset ? body.dataset.anim : '',
        fontScale: (root.V26 && root.V26.getState) ? root.V26.getState().fontScale : null,
        userAgent: navigator.userAgent,
        settings: null,
        battle: null
      };
      try { info.settings = JSON.parse(localStorage.getItem('cb.settings.v1') || 'null'); } catch (e) { info.settings = null; }
      try {
        var S = root.__battle && root.__battle.getState ? root.__battle.getState() : (root.S || null);
        if (S) info.battle = { act: S.act, floor: S.floor, turn: S.turn, playerHp: S.player && S.player.hp, enemyId: S.enemy && S.enemy.id };
      } catch (e2) { /* 忽略 */ }
      try {
        var json = JSON.stringify(info, null, 2);
        var blob = new Blob([json], { type: 'application/json' });
        var url = URL.createObjectURL(blob);
        var a = doc.createElement('a');
        a.href = url;
        a.download = 'ember-oath-diagnostics.json';
        doc.body.appendChild(a);
        a.click();
        setTimeout(function () { try { doc.body.removeChild(a); URL.revokeObjectURL(url); } catch (e3) { /* 忽略 */ } }, 80);
        setMsg('exported', false);
      } catch (e4) { setMsg('exported', false); }
    });

    var clearTimer = 0;
    on(byId('v33ClearBtn'), 'click', function () {
      var btn = byId('v33ClearBtn');
      if (!btn) return;
      if (btn.dataset.v33Confirm !== '1') {
        btn.dataset.v33Confirm = '1';
        btn.classList.add('confirm');
        btn.textContent = tr('再次点击确认清除', 'Click Again to Confirm');
        setMsg('cacheConfirm', true);
        clearTimeout(clearTimer);
        clearTimer = setTimeout(function () {
          if (btn.dataset.v33Confirm !== '1') return;
          btn.dataset.v33Confirm = '';
          btn.classList.remove('confirm');
          applyCustomTexts();
          var m = byId('v33AdvMsg'); if (m) { delete m.dataset.v33Key; m.textContent = ''; m.classList.remove('warn'); }
        }, 4500);
        return;
      }
      btn.dataset.v33Confirm = '';
      btn.classList.remove('confirm');
      applyCustomTexts();
      if (root.caches && typeof root.caches.keys === 'function') {
        root.caches.keys().then(function (keys) {
          return Promise.all(keys.map(function (k) { return root.caches.delete(k); }));
        }).then(function () { setMsg('cacheCleared', false); })
          .catch(function () { setMsg('cacheUnsupported', true); });
      } else {
        setMsg('cacheUnsupported', true);
      }
    });

    on(byId('v33DebugBtn'), 'click', function () {
      var btn = byId('v33DebugBtn');
      var inf = byId('v33DebugInfo');
      if (!btn || !inf) return;
      var next = btn.getAttribute('aria-pressed') !== 'true';
      btn.setAttribute('aria-pressed', next ? 'true' : 'false');
      inf.hidden = !next;
      if (next) {
        var seed = '—', floor = '—', act = '—';
        try {
          var S = root.__battle && root.__battle.getState ? root.__battle.getState() : (root.S || null);
          if (S) {
            seed = (S.seed != null ? S.seed : (S.run && S.run.seed != null ? S.run.seed : '—'));
            floor = (S.floor != null ? S.floor : '—');
            act = (S.act != null ? S.act : '—');
          }
        } catch (e) { /* 忽略 */ }
        inf.textContent =
          tr('版本：', 'Version: ') + ((root.V30 && root.V30.VERSION) || '3.5') + '\n' +
          tr('语言：', 'Language: ') + (isEn() ? 'English' : '中文') + '\n' +
          tr('主题：', 'Theme: ') + ((body && body.dataset && body.dataset.theme) || 'gothic') + '\n' +
          tr('视觉预设：', 'Visual preset: ') + ((body && body.dataset && body.dataset.visual) || 'full') + '\n' +
          tr('种子：', 'Seed: ') + seed + '\n' +
          tr('幕 / 层：', 'Act / Floor: ') + act + ' / ' + floor;
      }
      applyCustomTexts();
    });
  }

  function enhanceSettings() {
    if (!byId('settings')) return;
    ensureHeadActions();
    markRows();
    rearrangeGraphics();
    rearrangeAudio();
    rearrangeAux();
    ensureAdvTools();
    applyLangTexts();
    syncSliderFill();
  }

  /* 监听设置开关 / 页签，确保首次打开前完成增强 */
  function watchSettings() {
    var view = byId('settings');
    if (!view) return;
    var run = function () { try { enhanceSettings(); } catch (e) { /* 忽略 */ } };
    var mo = null;
    if (typeof MutationObserver !== 'undefined') {
      mo = new MutationObserver(function () {
        if (view.classList.contains('show')) { ensureHeadActions(); }
      });
      mo.observe(view, { attributes: true, attributeFilter: ['class', 'style'] });
    }
    doc.addEventListener('click', function (ev) {
      var t = ev.target;
      if (!t || !t.closest) return;
      if (t.closest('#settingsBtn, #titleSettings')) setTimeout(run, 0);
      if (t.closest('#v31SetTabs .v31-set-tab')) setTimeout(function () { syncSliderFill(); updateKeyCount(); }, 0);
      if (t.closest('.v26-key-btn, #v26KeyReset')) setTimeout(updateKeyCount, 60);
      if (t.closest('#setMute')) setTimeout(function () { applyLangTexts(); }, 20);
    }, true);
    ['setSfx', 'setBgm', 'setAmb'].forEach(function (id) {
      var inp = byId(id);
      if (!inp) return;
      on(inp, 'input', syncSliderFill);
      on(inp, 'change', syncSliderFill);
    });
  }

  /* 语言切换后重刷自定义文案（观察 body.lang-en 类变化） */
  function watchLang() {
    if (!body || typeof MutationObserver === 'undefined') return;
    var mo = new MutationObserver(function () {
      if (byId('v31SetPanes')) applyLangTexts();
    });
    mo.observe(body, { attributes: true, attributeFilter: ['class'] });
  }

  /* 战斗开始后若背景 img 被重建则补挂新底图 */
  function watchStage() {
    var stage = byId('stage');
    if (stage && typeof MutationObserver !== 'undefined') {
      var mo = new MutationObserver(function () { applyBattleStageBg(); });
      mo.observe(stage, { childList: true });
    }
  }

  function boot() {
    applyBattleStageBg();
    watchStage();
    watchSettings();
    watchLang();
    setTimeout(function () { try { enhanceSettings(); } catch (e) { /* 忽略 */ } }, 30);
    setTimeout(function () { try { enhanceSettings(); } catch (e2) { /* 忽略 */ } }, 250);
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot);
  else setTimeout(boot, 0);

  root.V33UI = {
    VERSION: '3.5',
    enhanceSettings: enhanceSettings,
    applyBattleStageBg: applyBattleStageBg,
    updateKeyCount: updateKeyCount
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);

/* ==========================================================================
   v3.3.0 纯 UI 构造器（由 render.js 调用，v3.4.0 工程体积预算统一上调 50%：render.js ≤180KB）
   只负责字符串 / 节点构建，所有 DOM id、data 属性、事件与数值保持不变。
   ========================================================================== */
(function (root) {
  'use strict';
  function isEnDoc() { return document.body.classList.contains('lang-en'); }

  function pNameEnLookup(name, bi) {
    if (!name) return '';
    if (bi && typeof bi.t === 'function') { const t = bi.t(name); if (t && t !== name) return t; }
    return '';
  }

  function eNameEnLookup(unit, bi) {
    if (!unit) return '';
    if (unit.nameEn) return unit.nameEn;
    if (unit.id && root.ENEMIES && root.ENEMIES[unit.id] && root.ENEMIES[unit.id].nameEn) return root.ENEMIES[unit.id].nameEn;
    if (unit.name) return pNameEnLookup(unit.name, bi);
    return '';
  }

  const CARD_FRAME_SVG = `<svg class="card-frame-svg" viewBox="0 0 240 350" preserveAspectRatio="none" aria-hidden="true" focusable="false">` +
    `<defs>` +
      `<linearGradient id="v33cfBody" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#322928"/><stop offset=".48" stop-color="#201b20"/><stop offset=".6" stop-color="#121217"/><stop offset="1" stop-color="#131115"/></linearGradient>` +
      `<linearGradient id="v33cfRim" x1=".16" y1="0" x2=".75" y2="1"><stop stop-color="#fff2d5"/><stop offset=".09" stop-color="#955f3d"/><stop offset=".23" stop-color="#ffda9e"/><stop offset=".35" stop-color="#5d3f30"/><stop offset=".48" stop-color="#ab8561"/><stop offset=".8" stop-color="#493334"/><stop offset="1" stop-color="#a17455"/></linearGradient>` +
      `<linearGradient id="v33cfMetal" x1="0" y1="0" x2="1" y2=".22"><stop stop-color="#473634"/><stop offset=".2" stop-color="#b48963"/><stop offset=".47" stop-color="#463131"/><stop offset=".73" stop-color="#89634c"/><stop offset="1" stop-color="#352529"/></linearGradient>` +
      `<linearGradient id="v33cfSide" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#fffff3"/><stop offset=".4" stop-color="#745348"/><stop offset=".76" stop-color="#f3cc97"/><stop offset="1" stop-color="#64402c"/></linearGradient>` +
      `<radialGradient id="v33cfAura" cx=".5" cy="1.05" r=".66"><stop stop-color="var(--hand-accent)" stop-opacity=".25"/><stop offset="1" stop-color="var(--hand-accent)" stop-opacity="0"/></radialGradient>` +
      `<path id="v33cfEdge" d="M5 21 L31 22 Q81 22 120 6 Q159 22 209 22 L235 21 L232 49 V315 L235 343 L208 341 H32 L5 343 L8 315 V49 Z"/>` +
      `<path id="v33cfPane" d="M15 31 H34 Q83 30 120 14 Q157 30 206 31 H225 V152 Q225 163 213 163 H27 Q15 163 15 152Z"/>` +
      `<g id="v33cfWing" stroke-width=".8" stroke-linejoin="round"><path d="M4 19 L37 22 L22 27 L8 49 Z M8 87 L16 101 L9 119 L2 101 Z M6 142 L17 159 L28 164 L8 173 Z M8 311 L17 330 L32 340 L4 344Z" fill="url(#v33cfMetal)" stroke="url(#v33cfSide)"/><path d="M5 20 L16 30 L8 49 M2 101 H9 L9 119 M8 173 L16 162 L6 142 M4 344 L15 334 L8 311" fill="#392424" stroke="#ffeecc" stroke-opacity=".48"/></g>` +
    `</defs>` +
    `<use href="#v33cfEdge" fill="none" stroke="#0a080a" stroke-width="5"/>` +
    `<path fill="url(#v33cfMetal)" fill-rule="evenodd" d="M5 21 L31 22 Q81 22 120 6 Q159 22 209 22 L235 21 L232 49 V315 L235 343 L208 341 H32 L5 343 L8 315 V49 Z M15 31 H34 Q83 30 120 14 Q157 30 206 31 H225 V152 Q225 163 213 163 H27 Q15 163 15 152Z"/>` +
    `<use href="#v33cfEdge" fill="none" stroke="url(#v33cfRim)" stroke-width="2.1"/>` +
    `<use href="#v33cfPane" fill="none" stroke="#1d151a" stroke-width="4"/><use href="#v33cfPane" fill="none" stroke="url(#v33cfRim)" stroke-width="1.25"/>` +
    `<rect class="cf-body" x="14" y="164" width="212" height="171" rx="9" fill="url(#v33cfBody)" stroke="url(#v33cfRim)"/>` +
    `<rect x="15" y="201" width="210" height="133" rx="8" fill="url(#v33cfAura)" stroke="#ffe3c4" stroke-opacity=".15"/>` +
    `<path d="M16 280 L69 334 M16 297 L54 334 M224 280 L171 334 M224 297 L186 334 M20 301 H220 M22 204 H218" fill="none" stroke="url(#v33cfSide)" stroke-width=".65" opacity=".31"/>` +
    `<use href="#v33cfWing"/><use href="#v33cfWing" transform="translate(240 0) scale(-1 1)"/>` +
    `<path d="M98 11 L110 10 L120 1 L130 10 L142 11 Q129 15 120 30 Q111 15 98 11Z" stroke="url(#v33cfSide)" fill="url(#v33cfMetal)" stroke-width="1.1"/>` +
    `<path d="M110 10 H130 L120 26Z" fill="#241619"/><path d="M120 2 L110 10 L120 13Z" fill="#ffdfac"/><path d="M120 2 L130 10 L120 13Z" fill="#69432d"/>` +
    `<path class="cf-gem" d="M120 5 L125 11 L120 19 L115 11Z" stroke="#ffedce" stroke-width=".7" fill="#8e6034"/><path d="M120 5 L115 11 L120 12Z" fill="#fff5d9" opacity=".7"/>` +
    `<path d="M102 340 L112 338 L120 331 L128 338 L138 340 L127 342 L120 349 L113 342Z" fill="url(#v33cfMetal)" stroke="url(#v33cfSide)" stroke-width=".9"/><path d="M120 334 L125 339 L120 346 L115 339Z" fill="#342324" stroke="#d6b794" stroke-width=".8"/>` +
    `<use class="cf-select-ring" href="#v33cfEdge" fill="none" stroke="#ffda8a" stroke-width="2.6" opacity="0"/>` +
  `</svg>`;

  function cardEmblemFor(card) {
    if (card.emberShield || card.block) return { icon: 'i-shield', cls: card.emberShield ? 'em-cyan' : 'em-steel' };
    if (card.draw || card.killDraw || card.drawIfAnyScorch || card.drawIfAttackPlayed || card.retainDraw) return { icon: 'i-drop', cls: 'em-cyan' };
    if (card.energy || card.energyNext || card.energyGain) return { icon: 'i-bolt', cls: 'em-gold' };
    if (card.burn || card.burnAll || card.scorch || card.scorchAll || card.detonate) return { icon: 'i-flame', cls: 'em-fire' };
    if (card.dmg) return { icon: 'i-claw', cls: 'em-red' };
    if (card.weak || card.vuln) return { icon: 'i-moon', cls: 'em-moon' };
    return { icon: card.type === 'skill' ? 'i-shield' : 'i-claw', cls: card.type === 'skill' ? 'em-cyan' : 'em-red' };
  }

  /* 只在进入战斗时显示；每场只播放一次，与结算、输入独立。 */
  var VS_ENTER_MS = 250;
  var VS_HOLD_MS = 1200;
  var VS_FADE_MS = 420;
  var vsBattleRef = null;
  var vsEnter = null;
  var vsHideTimer = 0;
  var vsCleanupTimer = 0;

  function clearVsTitleTimers() {
    if (vsEnter) { vsEnter.cancel(); vsEnter = null; }
    if (vsHideTimer) { clearTimeout(vsHideTimer); vsHideTimer = 0; }
    if (vsCleanupTimer) { clearTimeout(vsCleanupTimer); vsCleanupTimer = 0; }
  }

  function renderVsTitle(S) {
    const stage = document.getElementById('stage');
    if (!stage) return;
    let box = document.getElementById('battleVsTitle');
    if (!box) {
      box = document.createElement('div');
      box.id = 'battleVsTitle';
      box.className = 'battle-vs-title';
      stage.appendChild(box);
    }
    const inBattle = !!(S && S.player && S.enemy && !S.over);
    if (!inBattle) {
      clearVsTitleTimers();
      vsBattleRef = null;
      box.classList.remove('show', 'leaving');
      return;
    }
    // 同场出牌、选目标或面板重绘不重新启动计时器。
    if (S !== vsBattleRef) {
      clearVsTitleTimers();
      vsBattleRef = S;
      box.classList.remove('leaving');
      box.classList.add('show');
      const still = document.body.dataset.anim === 'off' || document.body.classList.contains('v26-reduce-motion') ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      // 首次解码立绘较慢时，仍从淡入真正完成的帧开始计算停留时间。
      const hold = function () {
        if (vsBattleRef !== S) return;
        vsEnter = null;
        vsHideTimer = setTimeout(function () {
          vsHideTimer = 0;
          box.classList.add('leaving');
          vsCleanupTimer = setTimeout(function () {
            vsCleanupTimer = 0;
            box.classList.remove('show', 'leaving');
          }, still ? 0 : VS_FADE_MS);
        }, VS_HOLD_MS);
      };
      if (still || !box.animate) hold();
      else {
        vsEnter = box.animate([{ opacity: 0 }, { opacity: 1 }], { duration: VS_ENTER_MS, easing: 'ease-out' });
        vsEnter.finished.then(hold, function () { /* 切换战斗时取消旧标题 */ });
      }
    }
    const en = isEnDoc();
    const bi = root.BattleI18n;
    const pName = S.player.name || '';
    const eList = (Array.isArray(S.enemies) && S.enemies.length) ? S.enemies : [S.enemy];
    const firstFoe = eList.find((u) => u && u.hp > 0) || S.enemy;
    const eRaw = (firstFoe && firstFoe.name) || '';
    const pTxt = en ? (pNameEnLookup(pName, bi) || pName) : pName;
    const eTxt = en ? (eNameEnLookup(firstFoe, bi) || eRaw) : eRaw;
    const html = `<span class="vs-rule top" aria-hidden="true"></span><div class="vs-row"><span class="vs-name p">${pTxt}</span><span class="vs-mid">vs</span><span class="vs-name e">${eTxt}</span></div><span class="vs-rule bot" aria-hidden="true"></span>`;
    if (box.innerHTML !== html) box.innerHTML = html;
    // 英文长名自适应：按整行字符数分级缩小字号，避免 VS 金标题压住两侧立绘
    const vsLen = (pTxt + ' vs ' + eTxt).length;
    box.style.setProperty('--vs-size', Math.min(en ? 2.12 : 2.78, (en ? 51 : 29) / (pTxt.length + eTxt.length + 2.4)) + 'cqw');
    box.classList.toggle('vs-long', en && vsLen > 30 && vsLen <= 40);
    box.classList.toggle('vs-xlong', en && vsLen > 40);
  }

  function buildRunHudHTML(S, Run, deps) {
    const curEnemy = deps.curEnemy || ((S && S.enemy) ? S.enemy : null);
    const total = (S && S.floorTotal) || 7;
    const floor = (S && S.floor) || (Run && Run.floor) || 0;
    let pips = '';
    for (let i = 0; i < total; i++) {
      pips += '<i class="run-pip' + (i < floor ? ' done' : i === floor ? ' on' : '') + '"></i>';
    }
    const deckN = Run ? Run.deck.length : '-';
    const tier = (curEnemy && curEnemy.tier) ? ' · ' + curEnemy.tier : '';
    const totalFoes = (S && S.enemies && S.enemies.length) ? S.enemies.length : 1;
    const aliveFoes = (S && S.enemies && S.enemies.length) ? S.enemies.filter((u) => u && u.hp > 0).length : (curEnemy && curEnemy.hp > 0 ? 1 : 0);
    const foeCount = aliveFoes || 1;
    const foeName = totalFoes > 1 ? (curEnemy ? curEnemy.name : '') + ' 等 ' + totalFoes + ' 名敌人' : (curEnemy ? curEnemy.name : '');
    const remainTxt = totalFoes > 1 ? '<span class="run-remain-suffix"> · 剩余 <b>' + foeCount + '</b> 敌</span>' : '';
    const gold = Run ? '<span class="run-gold"' + (Run.gold ? '' : ' data-empty') + ' title="金币：商店购买用">◆ <b>' + (Run.gold || 0) + '</b></span>' : '';
    const asc = (Run && Run.ascension) ? '<span class="run-asc" title="进阶难度：敌人生命 +7%/级、每 3 级攻击 +1">进阶 <b>' + Run.ascension + '</b></span>' : '';
    const R0 = root.BattleRules;
    const dMods = (Run && Run.daily && R0) ? R0.dailyModifiers(Run.daily).map((id) => R0.DAILY_MODS[id]).filter(Boolean) : [];
    const daily = (Run && Run.daily) ? '<span class="run-asc run-daily" title="每日挑战：固定种子与进阶 3 · 词缀：' + dMods.map((m) => m.name + '（' + m.desc + '）').join('；') + '">每日 <b>' + Run.daily.slice(5) + '</b>' + dMods.map((m) => '<i class="run-mod" data-mod="' + m.id + '">' + m.glyph + '</i>').join('') + '</span>' : '';
    let potions = '';
    if (Run && deps.getPotion) {
      const slots = deps.getPotionSlots ? deps.getPotionSlots() : 3;
      const list = Array.isArray(Run.potions) ? Run.potions : [];
      let inner = '';
      for (let i = 0; i < slots; i++) {
        const pid = list[i];
        const p = pid ? deps.getPotion(pid) : null;
        if (p) {
          inner += '<button type="button" class="run-potion" data-potion-idx="' + i + '" title="' + p.name + '：' + p.desc + '（点击使用）" aria-label="使用药水：' + p.name + '，' + p.desc + '"><img class="hud-art" src="assets/potions/' + pid + '.jpg" alt=""><span class="sr-only">' + p.glyph + '</span></button>';
        } else {
          inner += '<span class="run-potion empty" data-potion-empty="' + i + '" title="空药水栏" aria-label="空药水栏">·</span>';
        }
      }
      potions = '<span class="run-potions" title="药水栏（战斗中点击使用，' + slots + ' 格）">' + inner + '</span>';
    }
    let relics = '';
    if (Run && Run.relics && Run.relics.length && deps.getRelic) {
      relics = '<span class="run-relics">' + Run.relics.map((id) => {
        const rl = deps.getRelic(id);
        return rl ? '<span class="run-relic' + (rl.boss ? ' boss' : '') + '" data-relic="' + id + '" title="' + rl.name + '：' + rl.desc + '"><img class="hud-art" src="assets/relics/' + id + '.jpg" alt=""><span class="sr-only">' + rl.glyph + '</span></span>' : '';
      }).join('') + '</span>';
    }
    const act = Run ? Math.min((root.BattleRules && root.BattleRules.ACT_MAX) || 2, Math.max(1, (Run.chapter | 0) || 1)) : 1;
    const actMax = (root.BattleRules && root.BattleRules.ACT_MAX) || 3;
    const en = isEnDoc();
    const actTag = en
      ? '<span class="run-act" title="Act ' + act + ' / ' + actMax + '">Act ' + act + '/' + actMax + '</span>'
      : '<span class="run-act" title="当前幕：' + act + ' / ' + actMax + '">第 ' + act + '/' + actMax + ' 幕</span>';
    const foeTxtEn = totalFoes > 1 ? (curEnemy ? curEnemy.name : '') + ' +' + (totalFoes - 1) + ' · ' + foeCount + ' foes left' : ((curEnemy ? curEnemy.name : '') + tier);
    const foeTxtZhPlain = totalFoes > 1 ? (foeName + ' · 剩余 ' + foeCount + ' 敌') : ((curEnemy ? curEnemy.name : '') + tier);
    const foeHtmlZh = totalFoes > 1 ? (foeName + remainTxt) : ((curEnemy ? curEnemy.name : '') + tier);
    const runTxt = en
      ? '<span class="run-txt" title="Floor progress & encounter: ' + foeTxtEn + '">Floor ' + (floor + 1) + '/' + total + '<span class="run-encounter">' + (foeTxtEn ? ' · ' + foeTxtEn : '') + '</span></span>'
      : '<span class="run-txt" title="层数进度与当前遭遇：' + foeTxtZhPlain + '">第 <b>' + (floor + 1) + '</b>/' + total + ' 层<span class="run-encounter">' + (foeHtmlZh ? ' · ' + foeHtmlZh : '') + '</span></span>';
    // turnNo 是从零开始的回合索引，stats.turns 是战斗中实际进入的玩家回合数。
    const turnNo = S?.stats?.turns ?? ((S?.turnNo ?? 0) + 1);
    const turnHtml = '<span class="run-turn" title="' + (en ? 'Current turn' : '当前回合') + '">' + (en ? ('Turn ' + turnNo) : ('第 ' + turnNo + ' 回合')) + '</span>';
    // 辅助栏仍是 #runHud 的子级，保留原药水和牌组的事件委托与键盘操作。
    const items = asc + daily + gold + potions + relics;
    const supplies = items ? '<span class="run-supplies" style="display:contents">' + items + '</span>' : '';
    return actTag + '<span class="run-pips">' + pips + '</span>' + runTxt + turnHtml + supplies +
      '<button type="button" class="run-deck" id="runDeckBtn" title="' + (en ? 'View Deck (D)' : '查看牌组（D）') + '">' + (en ? 'Deck' : '牌组') + ' ' + deckN + '</button>';
  }

  root.V33UI = Object.assign(root.V33UI || {}, {
    CARD_FRAME_SVG: CARD_FRAME_SVG,
    cardEmblemFor: cardEmblemFor,
    renderVsTitle: renderVsTitle,
    buildRunHudHTML: buildRunHudHTML
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);

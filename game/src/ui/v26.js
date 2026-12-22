/**
 * 卡牌战斗 · v2.6 界面主题 / 视觉预设 / 可访问性 / 键位重绑 / 场景音景 / 读屏战报
 * ---------------------------------------------------------------
 * 仅本地资源与 WebAudio 实时合成，不改卡牌规则数值与卡面信息。
 * 经典脚本：浏览器挂 window.V26；Node 下导出 { V26 } 供定向白盒测试。
 */
(function (root) {
  'use strict';

  var R = root.BattleRules || root.RULES || (typeof require === 'function' ? require('../core/rules.js') : null);
  var THEME_DEFS = [
    { id: 'gothic', name: '暗黑哥特·鎏金', nameEn: 'Gothic · Gilded', glyph: '✦', swatch: '#d5a34a,#251d4e', desc: '默认 · 深靛暗曜与鎏金描边', descEn: 'Default · deep indigo with gilded trim', unlockZh: '默认可用', unlockEn: 'Default' },
    { id: 'frost', name: '永夜王庭·霜蓝', nameEn: 'Eternal Night · Frost', glyph: '❄', swatch: '#8db9e6,#12233f', desc: '魂火青与霜银描边', descEn: 'Soul-cyan accents with frost-silver trim', unlockZh: '任意一局胜利解锁', unlockEn: 'Win 1 run' },
    { id: 'emberdusk', name: '余烬黄昏·炽金', nameEn: 'Ember Dusk · Molten Gold', glyph: '☀', swatch: '#f0a84a,#3a2412', desc: '暖褐与炽金余烬', descEn: 'Warm umber with molten-gold embers', unlockZh: '通关第一幕（或累计 3 胜）解锁', unlockEn: 'Clear Act 1 (or 3 wins)' }
  ];
  var VISUAL_DEFS = [
    { id: 'full', name: '完整', nameEn: 'Full', desc: '全粒子 / 全屏震 / 全转场', descEn: 'Full particles / shake / transitions' },
    { id: 'lite', name: '轻盈', nameEn: 'Lite', desc: '粒子 ≤30 / 屏震 ×0.4 / 关暗角', descEn: 'Particles ≤30 / shake ×0.4 / no vignette' },
    { id: 'minimal', name: '极简', nameEn: 'Minimal', desc: '0 循环粒子 / 无屏震 / 无闪白暗角 / 瞬切', descEn: 'No looping particles / no shake / no flash or vignette / instant' }
  ];
  var PRESET_MAP = {
    full: { anim: 'full', fxLowHp: true, fxLethal: true, fxVignette: true, fxFlash: true },
    lite: { anim: 'lite', fxLowHp: true, fxLethal: true, fxVignette: false, fxFlash: true },
    minimal: { anim: 'off', fxLowHp: false, fxLethal: false, fxVignette: false, fxFlash: false }
  };
  var KEY_DEFS = [
    { action: 'endTurn', zh: '结束回合', en: 'End Turn' },
    { action: 'drawPile', zh: '查看抽牌堆', en: 'Draw Pile' },
    { action: 'discardPile', zh: '查看弃牌堆', en: 'Discard Pile' },
    { action: 'cancel', zh: '取消 / 返回', en: 'Cancel / Back' },
    { action: 'cycleTarget', zh: '切换目标', en: 'Cycle Target' },
    { action: 'confirm', zh: '确认', en: 'Confirm' },
    { action: 'prev', zh: '上一个（目标 / 选牌）', en: 'Previous' },
    { action: 'next', zh: '下一个（目标 / 选牌）', en: 'Next' },
    { action: 'deck', zh: '查看牌组', en: 'Deck' }
  ];
  var FONT_OPTS = [100, 110, 120];
  var KEY_RE = R && R.normalizeKeys ? null : /^(Key[A-Z]|Digit[0-9]|F[1-9]|Space|Enter|Escape|Tab|Arrow(Left|Right|Up|Down)|Backspace|Delete|Home|End|PageUp|PageDown|Comma|Period|Slash|Semicolon|Quote|BracketLeft|BracketRight|Minus|Equal)$/;

  function defaultKeys() {
    var out = {};
    if (R && R.DEFAULT_KEYS) Object.keys(R.DEFAULT_KEYS).forEach(function (k) { out[k] = R.DEFAULT_KEYS[k]; });
    else { out.endTurn = 'Space'; out.drawPile = 'KeyQ'; out.discardPile = 'KeyE'; out.cancel = 'Escape'; out.cycleTarget = 'Tab'; out.confirm = 'Enter'; out.prev = 'ArrowLeft'; out.next = 'ArrowRight'; out.deck = 'KeyD'; }
    return out;
  }
  function defaultState() {
    return {
      themeId: 'gothic', fontScale: 100, highContrast: false, visualPreset: 'full', ambience: true,
      fxLowHp: true, fxLethal: true, fxVignette: true, fxFlash: true, themeTransition: true, keys: defaultKeys()
    };
  }
  function normalizeState(raw) {
    if (R && R.normalizeSettings) {
      var s = R.normalizeSettings(raw || {});
      return {
        themeId: s.themeId, fontScale: s.fontScale, highContrast: s.highContrast, visualPreset: s.visualPreset,
        ambience: s.ambience, fxLowHp: s.fxLowHp, fxLethal: s.fxLethal, fxVignette: s.fxVignette, fxFlash: s.fxFlash,
        themeTransition: s.themeTransition, keys: s.keys
      };
    }
    var d = defaultState(), o = (raw && typeof raw === 'object') ? raw : {};
    ['gothic', 'frost', 'emberdusk'].indexOf(o.themeId) >= 0 && (d.themeId = o.themeId);
    FONT_OPTS.indexOf(+o.fontScale) >= 0 && (d.fontScale = +o.fontScale);
    ['full', 'lite', 'minimal'].indexOf(o.visualPreset) >= 0 && (d.visualPreset = o.visualPreset);
    ['highContrast', 'ambience', 'fxLowHp', 'fxLethal', 'fxVignette', 'fxFlash', 'themeTransition'].forEach(function (k) {
      if (o[k] !== undefined) d[k] = o[k] === true || o[k] === 'true' || o[k] === 1;
    });
    if (o.keys && typeof o.keys === 'object') Object.keys(d.keys).forEach(function (k) {
      if (typeof o.keys[k] === 'string' && KEY_RE.test(o.keys[k])) d.keys[k] = o.keys[k];
    });
    return d;
  }
  function isThemeUnlocked(id, records, ach) {
    if (id === 'gothic') return true;
    var wins = (records && isFinite(records.wins)) ? Math.max(0, records.wins | 0) : 0;
    var un = (ach && ach.unlocked && typeof ach.unlocked === 'object') ? ach.unlocked : {};
    if (id === 'frost') return wins >= 1 || !!un.first_win;
    if (id === 'emberdusk') return !!un.act1_clear || wins >= 3;
    return false;
  }
  function keyLabel(code, en) {
    if (!code) return '';
    if (en) {
      if (code === 'Space') return 'Space';
      if (code === 'Escape') return 'Esc';
      if (code === 'Enter') return 'Enter';
      if (code === 'Tab') return 'Tab';
      if (code.indexOf('Arrow') === 0) return code.slice(5);
      if (code.indexOf('Key') === 0) return code.slice(3);
      if (code.indexOf('Digit') === 0) return code.slice(5);
      return code;
    }
    if (code === 'Space') return '空格';
    if (code === 'Escape') return 'Esc';
    if (code === 'Enter') return '回车';
    if (code === 'Tab') return 'Tab';
    if (code === 'ArrowLeft') return '←';
    if (code === 'ArrowRight') return '→';
    if (code === 'ArrowUp') return '↑';
    if (code === 'ArrowDown') return '↓';
    if (code.indexOf('Key') === 0) return code.slice(3);
    if (code.indexOf('Digit') === 0) return code.slice(5);
    return code;
  }
  function mergeAnnouncements(prev, queue) {
    if (!queue || !queue.length) return { text: prev || '', consumed: 0 };
    var take = queue.slice(-2);
    var txt = take.join('；');
    return { text: txt, consumed: queue.length };
  }
  function eventCode(e) {
    if (!e) return '';
    if (e.code) return e.code;
    var k = e.key;
    if (!k) return '';
    if (k === ' ') return 'Space';
    if (k === 'Escape') return 'Escape';
    if (k === 'Enter') return 'Enter';
    if (k === 'Tab') return 'Tab';
    if (k.length === 1 && /[a-zA-Z]/.test(k)) return 'Key' + k.toUpperCase();
    if (k.length === 1 && /[0-9]/.test(k)) return 'Digit' + k;
    return k;
  }

  var state = defaultState();
  var captureAction = '';
  var sceneTimer = null;
  var currentScene = '';
  var lastLive = '';
  var liveQueue = [];
  var liveFlushTimer = null;
  var ariaTimer = null;
  var statsObserver = null;
  var inited = false;
  var DOM = (typeof document !== 'undefined' && document && document.body) ? document : null;

  function isEn() { return !!(DOM && DOM.body && DOM.body.classList.contains('lang-en')); }
  function t(zh, en) { return isEn() ? en : zh; }
  function $(id) { return DOM ? DOM.getElementById(id) : null; }
  function persist() { try { if (typeof persistSettings === 'function') persistSettings(); } catch (e) { /* 忽略 */ } }
  function sound(name) { try { if (root.BattleAudio && root.BattleAudio.Sound && root.BattleAudio.Sound[name]) root.BattleAudio.Sound[name](); } catch (e) { /* 忽略 */ } }
  function animLvl() { try { return (typeof animLevel !== 'undefined') ? animLevel : (DOM && DOM.body.dataset.anim) || 'full'; } catch (e) { return 'full'; } }

  function applyEffectAttrs() {
    if (!DOM || !DOM.body) return;
    var b = DOM.body;
    b.dataset.visual = state.visualPreset;
    b.dataset.fxLowhp = state.fxLowHp ? '1' : '0';
    b.dataset.fxLethal = state.fxLethal ? '1' : '0';
    b.dataset.fxVignette = state.fxVignette ? '1' : '0';
    b.dataset.fxFlash = state.fxFlash ? '1' : '0';
    b.dataset.themeTransition = state.themeTransition ? '1' : '0';
    b.dataset.ambience = state.ambience ? '1' : '0';
    b.dataset.fontScale = String(state.fontScale);
    b.classList.toggle('v26-hc', !!state.highContrast);
    b.dataset.contrast = state.highContrast ? 'high' : 'normal';
    b.dataset.highContrast = state.highContrast ? 'on' : 'off';
    b.dataset.theme = state.themeId;
    if (DOM.documentElement) DOM.documentElement.dataset.theme = state.themeId;
  }
  function effectiveFontFor(n, width, portrait) {
    return (portrait || (width && width < 720)) ? Math.min(n, 110) : n;
  }
  function effectiveFont() {
    return effectiveFontFor(state.fontScale, root.innerWidth || 1600, !!(DOM && DOM.body && DOM.body.classList.contains('portrait')));
  }
  function applyFont() {
    if (!DOM) return;
    var n = effectiveFont();
    var f = n / 100;
    DOM.documentElement.style.fontSize = (16 * f).toFixed(2) + 'px';
    DOM.documentElement.style.setProperty('--v26-fs', String(f));
    if (DOM.body) DOM.body.dataset.fontScale = String(state.fontScale);
  }
  function showThemeMask(themeId) {
    if (!DOM || !DOM.body) return;
    var old = DOM.querySelector('.v26-theme-mask');
    if (old && old.parentNode) old.parentNode.removeChild(old);
    var m = DOM.createElement('div');
    m.className = 'v26-theme-mask';
    m.dataset.theme = themeId;
    m.setAttribute('aria-hidden', 'true');
    DOM.body.appendChild(m);
    setTimeout(function () { if (m.parentNode) m.parentNode.removeChild(m); }, 430);
  }
  function applyTheme(id, opts) {
    var o = opts || {};
    if (THEME_DEFS.every(function (x) { return x.id !== id; })) id = 'gothic';
    var prev = state.themeId;
    state.themeId = id;
    if (!DOM || !DOM.body) return id;
    var animate = !o.instant && prev !== id && state.themeTransition && animLvl() !== 'off';
    applyEffectAttrs();
    if (animate) {
      showThemeMask(id);
      DOM.body.classList.add('v26-theme-transition');
      clearTimeout(applyTheme._t);
      applyTheme._t = setTimeout(function () { DOM.body.classList.remove('v26-theme-transition'); }, 260);
    }
    if (prev !== id && o.sound !== false) sound('themeSwitch');
    syncUI();
    return id;
  }
  function applyFontScale(n, opts) {
    var v = FONT_OPTS.indexOf(+n) >= 0 ? +n : 100;
    state.fontScale = v;
    applyFont();
    if (!opts || opts.persist !== false) persist();
    syncUI();
    return v;
  }
  function setHighContrast(v) {
    state.highContrast = !!v;
    applyEffectAttrs();
    if (DOM) { DOM.body.classList.toggle('v26-hc', state.highContrast); }
    persist(); syncUI();
    return state.highContrast;
  }
  function setVisualPreset(p) {
    if (!PRESET_MAP[p]) p = 'full';
    state.visualPreset = p;
    var m = PRESET_MAP[p];
    state.fxLowHp = m.fxLowHp; state.fxLethal = m.fxLethal; state.fxVignette = m.fxVignette; state.fxFlash = m.fxFlash;
    applyEffectAttrs();
    try { if (typeof setAnimLevel === 'function') setAnimLevel(m.anim); } catch (e) { /* 忽略 */ }
    if (DOM && DOM.body) {
      DOM.body.dataset.visual = p;
      try { if (typeof v21SyncAmbient === 'function') v21SyncAmbient(true); } catch (e2) { /* 忽略 */ }
    }
    persist(); syncUI();
    return p;
  }
  function setFxFlag(name, v) {
    var map = { lowHp: 'fxLowHp', lethal: 'fxLethal', vignette: 'fxVignette', flash: 'fxFlash', transition: 'themeTransition' };
    var key = map[name];
    if (!key) return null;
    state[key] = !!v;
    applyEffectAttrs();
    persist(); syncUI();
    return state[key];
  }
  function fxAllowed(name) {
    if (name === 'flash') return !!state.fxFlash && animLvl() !== 'off';
    if (name === 'lowHp') return !!state.fxLowHp;
    if (name === 'lethal') return !!state.fxLethal;
    if (name === 'vignette') return !!state.fxVignette;
    return true;
  }
  function setAmbience(v) {
    state.ambience = !!v;
    applyEffectAttrs();
    updateScene(true);
    persist(); syncUI();
    return state.ambience;
  }
  function applySettings(raw) {
    var explicitAnim = raw && typeof raw === 'object' && (raw.anim === 'full' || raw.anim === 'lite' || raw.anim === 'off') ? raw.anim : null;
    var s = normalizeState(raw);
    state = s;
    applyEffectAttrs();
    applyFont();
    try { if (typeof setAnimLevel === 'function') setAnimLevel(explicitAnim || PRESET_MAP[state.visualPreset].anim); } catch (e) { /* 忽略 */ }
    persistSceneNow();
    syncUI();
    if (state.visualPreset === 'minimal' && DOM) DOM.body.dataset.visual = 'minimal';
    return state;
  }

  /* ---------- 键位重绑 ---------- */
  function getKey(action) { return state.keys[action] || (R && R.DEFAULT_KEYS && R.DEFAULT_KEYS[action]) || ''; }
  function validCode(code) {
    if (R && R.normalizeKeys) {
      var test = {}; test[KEY_DEFS[0].action] = code;
      return R.normalizeKeys(test).endTurn === code;
    }
    return typeof code === 'string' && KEY_RE.test(code);
  }
  function keyConflict(action, code) {
    for (var i = 0; i < KEY_DEFS.length; i++) {
      var a = KEY_DEFS[i].action;
      if (a !== action && getKey(a) === code) return KEY_DEFS[i];
    }
    return null;
  }
  function setKey(action, code) {
    if (!state.keys.hasOwnProperty(action)) return { ok: false, reason: 'unknown-action' };
    if (!validCode(code)) return { ok: false, reason: 'invalid-key' };
    var conflict = keyConflict(action, code);
    if (conflict) return { ok: false, reason: 'conflict', conflict: conflict.action, conflictLabelZh: conflict.zh, conflictLabelEn: conflict.en };
    state.keys[action] = code;
    persist(); syncUI();
    return { ok: true, action: action, code: code };
  }
  function resetKeys() {
    state.keys = defaultKeys();
    persist(); syncUI();
    return state.keys;
  }
  function match(e, action) {
    if (!e) return false;
    var code = eventCode(e);
    var bind = getKey(action);
    if (action === 'cancel' && code === 'Escape') return true;
    if (action === 'confirm' && bind === 'Enter' && code === 'NumpadEnter') return true;
    if (action === 'endTurn' && bind === 'Space' && (code === 'KeyT' || code === 'NumpadEnter' && false)) return true;
    return code === bind;
  }
  function keyNote(msg, ok) {
    var n = $('v26KeyNote');
    if (!n) return;
    n.textContent = msg;
    n.classList.toggle('ok', !!ok);
  }
  function beginCapture(action) {
    var def = KEY_DEFS.filter(function (k) { return k.action === action; })[0];
    if (!def) return;
    captureAction = action;
    var btns = DOM ? DOM.querySelectorAll('.v26-key-btn') : [];
    Array.prototype.forEach.call(btns, function (b) { b.classList.toggle('capturing', b.dataset.keyAction === action); });
    keyNote(t('请按下新键位（Esc 取消）', 'Press a new key (Esc to cancel)'), true);
  }
  function endCapture() {
    captureAction = '';
    if (!DOM) return;
    Array.prototype.forEach.call(DOM.querySelectorAll('.v26-key-btn'), function (b) { b.classList.remove('capturing'); });
  }
  function handleCapture(e) {
    if (!captureAction) return false;
    e.preventDefault(); e.stopPropagation();
    if (e.repeat) return true;
    var code = eventCode(e);
    if (code === 'Escape') { endCapture(); keyNote(t('已取消键位修改', 'Key rebind cancelled'), true); return true; }
    var action = captureAction;
    var r = setKey(action, code);
    endCapture();
    if (r.ok) { keyNote(t('已绑定：', 'Bound: ') + keyLabel(r.code, isEn()), true); sound('selectCard'); }
    else if (r.reason === 'conflict') {
      var other = KEY_DEFS.filter(function (k) { return k.action === r.conflict; })[0];
      var otherName = other ? t(other.zh, other.en) : r.conflict;
      keyNote(t('键位冲突：', 'Key conflict: ') + keyLabel(code, isEn()) + t(' 已被「', ' is used by "') + otherName + t('」占用', '"'), false);
      sound('cancel');
    } else { keyNote(t('该按键不可绑定', 'This key cannot be bound'), false); sound('cancel'); }
    return true;
  }
  function movePicker(dir) {
    if (!DOM) return false;
    var cards = Array.prototype.slice.call(DOM.querySelectorAll('#pickView .pick-card:not(.done)'));
    if (!cards.length) return false;
    var idx = cards.indexOf(DOM.activeElement);
    if (idx < 0) idx = 0; else idx = (idx + dir + cards.length) % cards.length;
    try { cards[idx].focus({ preventScroll: true }); } catch (e) { cards[idx].focus(); }
    return true;
  }
  function confirmPicker() {
    if (!DOM) return false;
    var el = DOM.activeElement;
    if (el && el.classList && el.classList.contains('pick-card')) { el.click(); return true; }
    var first = DOM.querySelector('#pickView .pick-card');
    if (first) { first.click(); return true; }
    return false;
  }
  function isModalOpen() {
    return !!(DOM && DOM.querySelector('.overlay.show, .deck-view.show, .picker-view.show, .result.show, .reward.show, .intro.show'));
  }
  function handleMappedKeys(e) {
    if (!DOM || e.ctrlKey || e.metaKey || e.altKey) return;
    if (captureAction) { handleCapture(e); return; }
    var tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    var pick = $('pickView');
    if (pick && pick.classList.contains('show')) {
      if (match(e, 'prev') || match(e, 'next')) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) movePicker(match(e, 'next') ? 1 : -1); return; }
      if (match(e, 'confirm')) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) confirmPicker(); return; }
      if (match(e, 'cancel')) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) { sound('cancel'); try { closePicker(); } catch (err) { /* 忽略 */ } } return; }
    }
    if (match(e, 'cancel') && !e.repeat) {
      var exitEl = $('exitView');
      if (exitEl && exitEl.classList.contains('show')) { e.preventDefault(); e.stopPropagation(); try { closeExitConfirm(); } catch (err0) { /* 忽略 */ } return; }
      var tut = $('tutorial');
      if (tut && tut.classList.contains('show')) { e.preventDefault(); e.stopPropagation(); try { closeTutorial(true); } catch (err1) { /* 忽略 */ } return; }
      var setEl = $('settings');
      if (setEl && setEl.classList.contains('show')) { e.preventDefault(); e.stopPropagation(); try { closeSettings(); } catch (err2) { /* 忽略 */ } return; }
      var deckEl = $('deckView');
      if (deckEl && deckEl.classList.contains('show')) { e.preventDefault(); e.stopPropagation(); try { closeDeckView(); } catch (err3) { /* 忽略 */ } return; }
      var pileEl = $('pileView');
      if (pileEl && pileEl.classList.contains('show')) { e.preventDefault(); e.stopPropagation(); try { closePileView(); } catch (err4) { /* 忽略 */ } return; }
      try {
        if (typeof saveIOOpen !== 'undefined' && saveIOOpen) { e.preventDefault(); e.stopPropagation(); closeSaveIO(); return; }
        if (typeof slotsOpen !== 'undefined' && slotsOpen) { e.preventDefault(); e.stopPropagation(); closeSlots(); return; }
        if (typeof statsOpen !== 'undefined' && statsOpen) { e.preventDefault(); e.stopPropagation(); closeStats(); return; }
        if (typeof cloudBoardOpen !== 'undefined' && cloudBoardOpen) { e.preventDefault(); e.stopPropagation(); closeCloudBoard(); return; }
      } catch (err5) { /* 忽略 */ }
    }
    if (isModalOpen()) return;
    if (DOM.body.classList.contains('v24-battle')) {
      if (match(e, 'drawPile') && !e.repeat) { e.preventDefault(); var dp = $('drawPile'); if (dp) dp.click(); return; }
      if (match(e, 'discardPile') && !e.repeat) { e.preventDefault(); var disc = $('discardPile'); if (disc) disc.click(); return; }
    }
  }

  /* ---------- 读屏战报 aria-live（节流合并，不刷屏） ---------- */
  function ensureLiveRegion() {
    if (!DOM || !DOM.body) return null;
    var el = $('v26Live');
    if (!el) {
      el = DOM.createElement('div');
      el.id = 'v26Live';
      el.className = 'v26-sr-only';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      el.setAttribute('aria-atomic', 'true');
      DOM.body.appendChild(el);
    }
    return el;
  }
  /* 语言切换：清空旧语种读屏战报与待播队列，避免隐藏 live 区域残留中文，并刷新 aria */
  function syncLang() {
    lastLive = ''; liveQueue = []; lastQueuedLog = '';
    if (liveFlushTimer) { clearTimeout(liveFlushTimer); liveFlushTimer = null; }
    var el = $('v26Live');
    if (el) el.textContent = '';
    try { syncAria(); } catch (e) { /* 忽略 */ }
  }
  function queueAnnounce(text) {
    if (!text) return;
    text = String(text).replace(/\s+/g, ' ').trim();
    if (!text || text === lastLive) return;
    liveQueue.push(text);
    if (liveQueue.length > 8) liveQueue.splice(0, liveQueue.length - 8);
    if (liveFlushTimer) return;
    liveFlushTimer = setTimeout(function () {
      liveFlushTimer = null;
      if (!liveQueue.length) return;
      var m = mergeAnnouncements(lastLive, liveQueue);
      liveQueue.splice(0, m.consumed);
      lastLive = m.text;
      var el = ensureLiveRegion();
      if (el) el.textContent = m.text;
    }, 650);
  }
  var logWatched = false;
  var lastQueuedLog = '';
  function watchBattleLog() {
    var list = $('battleLogList');
    if (!list || logWatched) return;
    logWatched = true;
    var obs = new MutationObserver(function (muts) {
      if (!DOM.body.classList.contains('v24-battle')) return;
      muts.forEach(function (m) {
        var row = null;
        var added = m.addedNodes || [];
        for (var i = 0; i < added.length; i++) {
          var n = added[i];
          if (!n || n.nodeType !== 1) continue;
          if (n.classList && n.classList.contains('v24-log-row')) { row = n; break; }
          if (n.querySelector) { var r = n.querySelector('.v24-log-row'); if (r) { row = r; break; } }
        }
        if (!row) return;
        var txt = (row.querySelector('.lg-txt') || row).textContent || '';
        var kind = row.dataset.kind || '';
        if (!txt) return;
        if (txt !== lastQueuedLog) { lastQueuedLog = txt; queueAnnounce(txt); }
        if (kind === 'block' || kind === 'status' || kind === 'shuffle' || kind === 'death') sound(kind === 'status' ? 'status' : kind === 'block' ? 'block' : kind === 'shuffle' ? 'shuffle' : 'kill');
      });
    });
    obs.observe(list, { childList: true, subtree: true });
  }

  /* ---------- 中英 aria-label 同步 ---------- */
  function syncAria() {
    if (!DOM || !DOM.body) return;
    var en = isEn();
    var S = null;
    try { S = root.__battle && root.__battle.getState ? root.__battle.getState() : (typeof window !== 'undefined' && window.S ? window.S : null); } catch (e) { S = null; }
    var units = [];
    try {
      if (S && Array.isArray(S.enemies)) units = S.enemies;
      else if (S && S.enemy) units = [S.enemy];
    } catch (e2) { units = []; }
    if (!units.length && root.__battle && root.__battle.getBattleEnemies) { try { units = root.__battle.getBattleEnemies() || []; } catch (e3) { units = []; } }
    var unitByUid = {};
    units.forEach(function (u, i) { if (u) unitByUid[u.uid || ('e' + i)] = u; });
    var handCards = DOM.querySelectorAll('#handArea .card');
    Array.prototype.forEach.call(handCards, function (el) {
      var nameEl = el.querySelector('.name'), costEl = el.querySelector('.cost');
      var name = nameEl ? nameEl.textContent.trim() : '';
      var cost = costEl ? costEl.textContent.trim() : '';
      var sel = el.classList.contains('selected');
      if (!name) return;
      var label = en
        ? (name + ', Cost ' + cost + (sel ? ', Selected' : ''))
        : (name + '，费用 ' + cost + (sel ? '，已选中' : ''));
      if (el.getAttribute('aria-label') !== label) el.setAttribute('aria-label', label);
    });
    Array.prototype.forEach.call(DOM.querySelectorAll('#stage .actor.enemy'), function (el) {
      var uid = el.dataset.uid || '';
      var u = unitByUid[uid];
      var img = el.querySelector('img');
      var name = u ? (en ? (u.nameEn || translateNameByI18n(u.name)) : u.name) : ((img && img.alt) || '');
      if (!name) return;
      var tier = u && u.tier ? (en ? (u.tier === '首领' ? 'Boss' : u.tier === '精英' ? 'Elite' : 'Enemy') : u.tier) : '';
      var hp = u ? (u.hp + '/' + u.maxHp) : '';
      var dead = el.classList.contains('dead');
      var targeted = el.classList.contains('targeted') || !!(S && S.targetUid && uid && uid === S.targetUid && u && u.hp > 0);
      var label = en
        ? (name + (tier ? ' (' + tier + ')' : '') + (hp ? ' ' + hp : '') + (dead ? ' Defeated' : '') + (targeted ? ' · Current target' : ''))
        : (name + (tier ? '（' + tier + '）' : '') + (hp ? ' ' + hp : '') + (dead ? ' 已击败' : '') + (targeted ? ' · 当前目标' : ''));
      if (el.getAttribute('aria-label') !== label) el.setAttribute('aria-label', label);
      if (img && u && u.name) img.alt = en ? (u.nameEn || translateNameByI18n(u.name)) : u.name;
    });
    var dp = $('drawPile'), disc = $('discardPile');
    var dN = (S && Array.isArray(S.drawPile)) ? S.drawPile.length : null;
    var cN = (S && Array.isArray(S.discardPile)) ? S.discardPile.length : null;
    if (dp && dN != null) dp.setAttribute('aria-label', en ? ('View draw pile (' + dN + ' cards)') : ('查看抽牌堆（' + dN + ' 张）'));
    if (disc && cN != null) disc.setAttribute('aria-label', en ? ('View discard pile (' + cN + ' cards)') : ('查看弃牌堆（' + cN + ' 张）'));
  }
  function translateNameByI18n(name) {
    if (!name) return '';
    try {
      if (root.BattleI18n && root.BattleI18n.t) return root.BattleI18n.t(name);
      var els = DOM.querySelectorAll('#stage .actor.enemy img');
      for (var i = 0; i < els.length; i++) if (els[i].alt && !/[\u4e00-\u9fff]/.test(els[i].alt)) return els[i].alt;
    } catch (e) { /* 忽略 */ }
    return name;
  }
  function scheduleAria() {
    if (ariaTimer) return;
    ariaTimer = setTimeout(function () { ariaTimer = null; syncAria(); }, 90);
  }

  /* ---------- 统计面板：数据表文本替代视图 ---------- */
  function buildStatsTable() {
    var view = $('statsView');
    if (!DOM || !view) return '';
    var body = $('statsBody');
    var rows = [];
    var cards = view.querySelectorAll('.stat-card');
    Array.prototype.forEach.call(cards, function (c) {
      var txt = c.textContent.replace(/\s+/g, ' ').trim();
      if (txt) rows.push([t('概览', 'Overview'), txt]);
    });
    Array.prototype.forEach.call(view.querySelectorAll('.hm-cell'), function (c) {
      var tip = c.getAttribute('aria-label') || c.getAttribute('data-tip') || c.textContent;
      rows.push([t('角色 × 进阶', 'Character × Ascension'), tip.replace(/\s+/g, ' ').trim()]);
    });
    Array.prototype.forEach.call(view.querySelectorAll('.sb-row'), function (r) {
      var sec = r.closest('.stats-sec');
      var h = sec && sec.querySelector('h3');
      var label = h ? h.textContent.trim() : t('分布', 'Distribution');
      rows.push([label, (r.getAttribute('aria-label') || r.textContent).replace(/\s+/g, ' ').trim()]);
    });
    Array.prototype.forEach.call(view.querySelectorAll('.stl-row'), function (r) {
      rows.push([t('最近对局', 'Recent Runs'), (r.getAttribute('aria-label') || r.textContent).replace(/\s+/g, ' ').trim()]);
    });
    var html = '<table class="v26-data-table"><caption>' + t('统计图表数据表', 'Statistics Data Tables') + '</caption><thead><tr><th scope="col">' + t('分组', 'Section') + '</th><th scope="col">' + t('数据', 'Data') + '</th></tr></thead><tbody>';
    if (!rows.length) html += '<tr><td colspan="2">' + t('暂无可展示的统计数据', 'No statistics available yet') + '</td></tr>';
    rows.slice(0, 140).forEach(function (r) {
      html += '<tr><td>' + escHtml(r[0]) + '</td><td>' + escHtml(r[1]) + '</td></tr>';
    });
    html += '</tbody></table>';
    return html;
  }
  function escHtml(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ensureStatsEnhance() {
    var view = $('statsView');
    if (!DOM || !view) return;
    var head = view.querySelector('.meta-head');
    var box = view.querySelector('.stats-box');
    if (!head || !box) return;
    if (!$('v26StatsTableBtn')) {
      var btn = DOM.createElement('button');
      btn.type = 'button';
      btn.id = 'v26StatsTableBtn';
      btn.className = 'meta-close v26-stats-toggle';
      btn.setAttribute('aria-pressed', 'false');
      btn.setAttribute('aria-controls', 'v26StatsTable');
      btn.textContent = t('数据表', 'Data Table');
      var closeBtn = head.querySelector('.meta-close');
      if (closeBtn && closeBtn.parentNode === head) head.insertBefore(btn, closeBtn); else head.appendChild(btn);
      btn.addEventListener('click', function () {
        var on = !view.classList.contains('v26-show-data');
        view.classList.toggle('v26-show-data', on);
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
        btn.textContent = on ? t('返回图表', 'Show Charts') : t('数据表', 'Data Table');
        renderStatsTable();
      });
    }
    var tbl = $('v26StatsTable');
    if (!tbl) {
      tbl = DOM.createElement('div');
      tbl.id = 'v26StatsTable';
      tbl.className = 'v26-stats-table';
      tbl.setAttribute('role', 'region');
      tbl.setAttribute('aria-label', t('统计图表数据表替代视图', 'Statistics data table alternative'));
      box.appendChild(tbl);
    }
    if (view.classList.contains('v26-show-data')) renderStatsTable();
  }
  function renderStatsTable() {
    var tbl = $('v26StatsTable'), body = $('statsBody');
    if (!tbl) return;
    tbl.innerHTML = buildStatsTable();
  }
  function observeStats() {
    var view = $('statsView');
    if (!view || statsObserver) return;
    statsObserver = new MutationObserver(function () {
      if (!view.classList.contains('show')) return;
      ensureStatsEnhance();
      if (view.classList.contains('v26-show-data')) renderStatsTable();
    });
    statsObserver.observe(view, { attributes: true, attributeFilter: ['class'] });
    var body = $('statsBody');
    if (body) statsObserver.observe(body, { childList: true, subtree: true });
  }

  /* ---------- 设置面板 v2.6 区块 ---------- */
  function themeUnlockedNow(id) {
    var rec = null, ach = null;
    try { rec = root.__battle && root.__battle.getRecords ? root.__battle.getRecords() : (typeof Records !== 'undefined' ? Records : null); } catch (e) { rec = null; }
    try { ach = root.__battle && root.__battle.getAchievements ? root.__battle.getAchievements() : (typeof Achievements !== 'undefined' ? Achievements : null); } catch (e2) { ach = null; }
    return isThemeUnlocked(id, rec, ach);
  }
  function buildSettingsBlock() {
    if (!DOM) return null;
    var rowsWrap = DOM.querySelector('#settings .set-rows');
    if (!rowsWrap) return null;
    if ($('v26SetBlock')) return $('v26SetBlock');
    var block = DOM.createElement('div');
    block.id = 'v26SetBlock';
    block.className = 'v26-set-block';
    var themesHtml = THEME_DEFS.map(function (th) {
      return '<button type="button" class="v26-theme-opt" data-theme-id="' + th.id + '" aria-pressed="false">' +
        '<span class="v26-theme-swatch" style="background:linear-gradient(145deg,' + th.swatch + ')" aria-hidden="true">' + th.glyph + '</span>' +
        '<span class="v26-theme-copy"><b>' + t(th.name, th.nameEn) + '</b><em>' + t(th.desc, th.descEn) + '</em><i class="v26-theme-lock"></i></span></button>';
    }).join('');
    var visualHtml = VISUAL_DEFS.map(function (v) {
      return '<button type="button" class="v26-seg" data-visual-id="' + v.id + '" aria-pressed="false">' + t(v.name, v.nameEn) + '</button>';
    }).join('');
    var fontHtml = FONT_OPTS.map(function (n) {
      return '<button type="button" class="v26-seg" data-font-scale="' + n + '" aria-pressed="false">' + n + '%</button>';
    }).join('');
    var keysHtml = KEY_DEFS.map(function (k) {
      return '<button type="button" class="v26-key-btn" data-key-action="' + k.action + '"><span>' + t(k.zh, k.en) + '</span><kbd></kbd></button>';
    }).join('');
    block.innerHTML =
      '<div class="v26-set-title">' + t('主题与可访问性（v2.6）', 'Theme & Accessibility (v2.6)') + '</div>' +
      '<div class="v26-row"><label class="v26-label">' + t('界面主题', 'UI Theme') + '</label><div class="v26-theme-grid" role="group" aria-label="' + t('界面主题', 'UI Theme') + '">' + themesHtml + '</div></div>' +
      '<div class="v26-row"><label class="v26-label">' + t('视觉预设', 'Visual Preset') + '</label><div class="v26-seg-row" role="group" aria-label="' + t('视觉预设', 'Visual Preset') + '">' + visualHtml + '</div><span class="v26-note" id="v26VisualNote"></span></div>' +
      '<div class="v26-row"><label class="v26-label">' + t('字号缩放', 'Font Scale') + '</label><div class="v26-seg-row" role="group" aria-label="' + t('字号缩放', 'Font Scale') + '">' + fontHtml + '</div><span class="v26-note">' + t('手牌 / 面板 / tooltip 不溢出，超小屏自动封顶 110%', 'Cards / panels / tooltips stay contained; capped at 110% on tiny screens') + '</span></div>' +
      '<div class="v26-row v26-toggles">' +
        '<button type="button" class="set-toggle v26-toggle" id="v26HC">' + t('高对比模式', 'High Contrast') + ': ' + t('关闭', 'Off') + '</button>' +
        '<button type="button" class="set-toggle v26-toggle" id="v26Ambience">' + t('场景音景', 'Scene Ambience') + ': ' + t('开启', 'On') + '</button>' +
        '<button type="button" class="set-toggle v26-toggle" id="v26FxLowHp">' + t('低血脉冲', 'Low-HP Pulse') + '</button>' +
        '<button type="button" class="set-toggle v26-toggle" id="v26FxLethal">' + t('致命意图脉冲', 'Lethal Intent Pulse') + '</button>' +
        '<button type="button" class="set-toggle v26-toggle" id="v26FxVignette">' + t('暗角聚焦', 'Vignette') + '</button>' +
        '<button type="button" class="set-toggle v26-toggle" id="v26FxFlash">' + t('闪白反馈', 'Hit Flash') + '</button>' +
        '<button type="button" class="set-toggle v26-toggle" id="v26Transition">' + t('主题切换过渡', 'Theme Transition') + '</button>' +
      '</div>' +
      '<div class="v26-row v26-keys-row"><label class="v26-label">' + t('键位重绑', 'Key Bindings') + '</label><div class="v26-key-grid">' + keysHtml + '</div>' +
        '<div class="v26-key-foot"><span class="v26-note" id="v26KeyNote">' + t('点击按键后按下新键位；冲突会提示并保持原绑定', 'Click a key then press a new one; conflicts are reported and keep the old binding') + '</span>' +
        '<button type="button" class="v26-reset-btn" id="v26KeyReset">' + t('恢复默认键位', 'Reset Keys') + '</button></div></div>';
    rowsWrap.insertBefore(block, rowsWrap.firstChild);
    block.addEventListener('click', function (e) {
      var target = e.target.closest ? e.target.closest('button') : null;
      if (!target) return;
      if (target.dataset.themeId) {
        if (!themeUnlockedNow(target.dataset.themeId)) { sound('cancel'); keyNote(t('该主题尚未解锁', 'This theme is locked'), false); return; }
        applyTheme(target.dataset.themeId);
        persist();
        return;
      }
      if (target.dataset.visualId) { setVisualPreset(target.dataset.visualId); return; }
      if (target.dataset.fontScale) { applyFontScale(+target.dataset.fontScale); return; }
      if (target.dataset.keyAction) { beginCapture(target.dataset.keyAction); return; }
      switch (target.id) {
        case 'v26HC': setHighContrast(!state.highContrast); break;
        case 'v26Ambience': setAmbience(!state.ambience); break;
        case 'v26FxLowHp': setFxFlag('lowHp', !state.fxLowHp); break;
        case 'v26FxLethal': setFxFlag('lethal', !state.fxLethal); break;
        case 'v26FxVignette': setFxFlag('vignette', !state.fxVignette); break;
        case 'v26FxFlash': setFxFlag('flash', !state.fxFlash); break;
        case 'v26Transition': setFxFlag('transition', !state.themeTransition); break;
        case 'v26KeyReset': resetKeys(); keyNote(t('已恢复默认键位', 'Key bindings reset to defaults'), true); sound('selectCard'); break;
      }
    });
    return block;
  }
  function setToggle(el, on, labelZh, labelEn) {
    if (!el) return;
    el.classList.toggle('on', !!on);
    el.setAttribute('aria-pressed', on ? 'true' : 'false');
    if (labelZh) el.textContent = t(labelZh, labelEn) + ': ' + (on ? t('开启', 'On') : t('关闭', 'Off'));
  }
  function syncUI() {
    if (!DOM) return;
    var en = isEn();
    buildSettingsBlock();
    var block = $('v26SetBlock');
    if (block) {
      Array.prototype.forEach.call(block.querySelectorAll('.v26-theme-opt'), function (b) {
        var id = b.dataset.themeId;
        var def = THEME_DEFS.filter(function (x) { return x.id === id; })[0];
        var unlocked = themeUnlockedNow(id);
        var on = state.themeId === id;
        b.classList.toggle('on', on);
        b.classList.toggle('locked', !unlocked);
        b.disabled = !unlocked;
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
        var copy = b.querySelector('.v26-theme-copy b');
        if (copy && def) copy.textContent = t(def.name, def.nameEn);
        var desc = b.querySelector('.v26-theme-copy em');
        if (desc && def) desc.textContent = t(def.desc, def.descEn);
        var lock = b.querySelector('.v26-theme-lock');
        if (lock) lock.textContent = unlocked ? t('已解锁', 'Unlocked') : t('锁定 · ' + def.unlockZh, 'Locked · ' + def.unlockEn);
      });
      Array.prototype.forEach.call(block.querySelectorAll('.v26-seg[data-visual-id]'), function (b) {
        var on = state.visualPreset === b.dataset.visualId;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
        var def = VISUAL_DEFS.filter(function (x) { return x.id === b.dataset.visualId; })[0];
        if (def) b.textContent = t(def.name, def.nameEn);
      });
      Array.prototype.forEach.call(block.querySelectorAll('.v26-seg[data-font-scale]'), function (b) {
        var on = +b.dataset.fontScale === state.fontScale;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      var vn = $('v26VisualNote');
      if (vn) {
        var vd = VISUAL_DEFS.filter(function (x) { return x.id === state.visualPreset; })[0];
        vn.textContent = vd ? t(vd.desc, vd.descEn) : '';
      }
      var hc = $('v26HC'); if (hc) { hc.textContent = ''; setToggle(hc, state.highContrast, '高对比模式', 'High Contrast'); }
      var am = $('v26Ambience'); if (am) { am.textContent = ''; setToggle(am, state.ambience, '场景音景', 'Scene Ambience'); }
      var toggles = [
        ['v26FxLowHp', state.fxLowHp, '低血脉冲', 'Low-HP Pulse', 'fxLowHp'],
        ['v26FxLethal', state.fxLethal, '致命意图脉冲', 'Lethal Intent Pulse', 'fxLethal'],
        ['v26FxVignette', state.fxVignette, '暗角聚焦', 'Vignette', 'fxVignette'],
        ['v26FxFlash', state.fxFlash, '闪白反馈', 'Hit Flash', 'fxFlash'],
        ['v26Transition', state.themeTransition, '主题切换过渡', 'Theme Transition', 'themeTransition']
      ];
      toggles.forEach(function (row) {
        var el = $(row[0]); if (!el) return;
        el.textContent = t(row[2], row[3]) + ': ' + (row[1] ? t('开启', 'On') : t('关闭', 'Off'));
        el.classList.toggle('on', !!row[1]);
        el.setAttribute('aria-pressed', row[1] ? 'true' : 'false');
      });
      Array.prototype.forEach.call(block.querySelectorAll('.v26-key-btn'), function (b) {
        var act = b.dataset.keyAction;
        var def = KEY_DEFS.filter(function (k) { return k.action === act; })[0];
        var sp = b.querySelector('span');
        if (sp && def) sp.textContent = t(def.zh, def.en);
        var kb = b.querySelector('kbd');
        if (kb) kb.textContent = keyLabel(getKey(act), en);
        b.classList.toggle('capturing', captureAction === act);
      });
    }
    var stBtn = $('v26StatsTableBtn');
    if (stBtn) {
      var view = $('statsView');
      var showing = !!(view && view.classList.contains('v26-show-data'));
      stBtn.textContent = showing ? t('返回图表', 'Show Charts') : t('数据表', 'Data Table');
      try { ensureStatsEnhance(); } catch (e) { /* 忽略 */ }
    }
    refreshPanelAria();
  }
  function refreshPanelAria() {
    if (!DOM) return;
    var ids = ['settings', 'statsView', 'deckView', 'pileView', 'pickView', 'exitView', 'saveIOView', 'shop', 'camp'];
    ids.forEach(function (id) {
      var el = $(id);
      if (!el) return;
      var h = el.querySelector('h2, h1, [id$="Title"]');
      if (!h) return;
      var already = el.getAttribute('aria-modal') === 'true';
      if (already && !el.getAttribute('aria-labelledby') && !el.getAttribute('aria-label')) {
        if (!h.id) h.id = 'v26Title_' + id;
        el.setAttribute('aria-labelledby', h.id);
      }
      if (id === 'pickView' || id === 'deckView' || id === 'pileView') {
        if (!el.getAttribute('role')) el.setAttribute('role', 'dialog');
        if (!el.getAttribute('aria-modal')) el.setAttribute('aria-modal', 'true');
        var hh = el.querySelector('h2');
        if (hh) { if (!hh.id) hh.id = 'v26Title_' + id; el.setAttribute('aria-labelledby', hh.id); removeSelfLabel(el); }
      }
    });
    var pick = $('pickView');
    if (pick && !pick.getAttribute('aria-label')) {
      var pt = pick.querySelector('.pick-title, h2, .deck-title');
      if (pt) { if (!pt.id) pt.id = 'v26Title_pickView'; pick.setAttribute('aria-labelledby', pt.id); }
    }
  }
  function removeSelfLabel(el) { if (el.hasAttribute('aria-label') && el.getAttribute('aria-labelledby')) el.removeAttribute('aria-label'); }

  /* ---------- 场景音景调度 ---------- */
  function sceneNow() {
    if (!DOM || !DOM.body || !state.ambience) return '';
    var sa = root.BattleAudio && root.BattleAudio.Sound;
    if (!sa || !sa.ctx || sa.muted) return '';
    if (audioUnlockedByGesture === false) return '';
    var open = function (id) { var el = $(id); return !!(el && el.classList.contains('show')); };
    if (open('exitView') || open('settings') || open('achView') || open('codexView') || open('historyView') || open('statsView') || open('slotView') || open('saveIOView')) return currentScene || 'title';
    var title = $('titleScreen');
    if (title && title.classList.contains('show')) return 'title';
    var camp = $('camp');
    if (camp && camp.classList.contains('show')) return 'camp';
    if (DOM.body.classList.contains('v24-battle')) {
      var S = null;
      try { S = root.__battle && root.__battle.getState ? root.__battle.getState() : null; } catch (e) { S = null; }
      if (S && !S.over) {
        var enemies = Array.isArray(S.enemies) ? S.enemies : (S.enemy ? [S.enemy] : []);
        var boss = enemies.some(function (u) { return u && (u.tier === '首领' || u.isBoss); });
        return boss ? 'boss' : 'battle';
      }
    }
    var map = $('mapView');
    if (map && map.classList.contains('show')) return 'map';
    if (DOM.body.classList.contains('v24-battle')) {
      if (open('shop') || open('reward') || open('result')) return 'map';
    }
    return '';
  }
  function persistSceneNow() {
    var scene = sceneNow();
    currentScene = scene;
    var sa = root.BattleAudio && root.BattleAudio.Sound;
    if (sa && typeof sa.setScene === 'function') {
      try { sa.setScene(scene); } catch (e) { /* 忽略 */ }
    }
  }
  function updateScene(force) {
    if (!DOM) return;
    if (!force && !state.ambience) { currentScene = ''; var sa0 = root.BattleAudio && root.BattleAudio.Sound; if (sa0 && sa0.setScene) try { sa0.setScene(''); } catch (e0) { /* 忽略 */ } return; }
    persistSceneNow();
  }
  var audioUnlockedByGesture = false;
  function markGesture() { audioUnlockedByGesture = true; if (state.ambience) updateScene(true); }

  /* ---------- 初始化 / 事件 ---------- */
  function firstRunRecommendation(reduced) {
    if (!reduced) return null;
    return { visualPreset: 'lite', fxFlash: false, fxVignette: false };
  }
  function loadState() {
    var raw = null;
    try { if (typeof readStoredSettings === 'function') raw = readStoredSettings(); } catch (e) { raw = null; }
    if (!raw) { try { var txt = root.localStorage && root.localStorage.getItem('cb.settings.v1'); raw = txt ? JSON.parse(txt) : null; } catch (e2) { raw = null; } }
    var hadSaved = !!(raw && typeof raw === 'object' && Object.keys(raw).length);
    state = normalizeState(raw || {});
    if (!hadSaved) {
      var rec = firstRunRecommendation(!!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches));
      if (rec) Object.assign(state, rec);
    }
    return state;
  }
  function bindEvents() {
    if (!DOM || DOM.__v26Bound) return;
    DOM.__v26Bound = true;
    DOM.addEventListener('keydown', handleMappedKeys, true);
    DOM.addEventListener('pointerdown', markGesture, { passive: true });
    DOM.addEventListener('keydown', markGesture, { once: true });
    window.addEventListener('resize', function () { applyFont(); scheduleAria(); });
    // 写屏变化：手牌 / 敌人 / 牌堆刷新后同步中英 aria-label
    var bindAriaObs = function () {
      ['handArea', 'stage', 'drawPile', 'discardPile'].forEach(function (id) {
        var el = $(id);
        if (el && root.MutationObserver) {
          new MutationObserver(scheduleAria).observe(el, { childList: true, subtree: true });
        }
      });
      if (root.MutationObserver && DOM.body) {
        new MutationObserver(function () { scheduleAria(); refreshPanelAria(); }).observe(DOM.body, { attributes: true, attributeFilter: ['class'] });
      }
    };
    bindAriaObs();
    ensureLiveRegion();
    watchBattleLog();
    observeStats();
    ensureStatsEnhance();
    if (!logWatched) setTimeout(watchBattleLog, 300);
    if (sceneTimer) clearInterval(sceneTimer);
    sceneTimer = setInterval(function () {
      if (DOM.hidden) return;
      if (state.ambience) updateScene(false);
      if (DOM.body.classList.contains('v24-battle')) syncAria();
    }, 700);
  }
  function init() {
    if (!DOM) return state;
    if (inited) { syncUI(); return state; }
    inited = true;
    loadState();
    applyEffectAttrs();
    applyFont();
    bindEvents();
    setTimeout(function () { markGesture(); }, 60);
    syncUI();
    return state;
  }
  function collect() {
    return {
      themeId: state.themeId, fontScale: state.fontScale, highContrast: state.highContrast,
      visualPreset: state.visualPreset, ambience: state.ambience,
      fxLowHp: state.fxLowHp, fxLethal: state.fxLethal, fxVignette: state.fxVignette, fxFlash: state.fxFlash,
      themeTransition: state.themeTransition, keys: Object.assign({}, state.keys)
    };
  }

  var V26 = {
    THEMES: THEME_DEFS, VISUAL_DEFS: VISUAL_DEFS, PRESET_MAP: PRESET_MAP, KEY_DEFS: KEY_DEFS, FONT_OPTS: FONT_OPTS,
    defaultState: defaultState, normalizeState: normalizeState, isThemeUnlocked: isThemeUnlocked,
    keyLabel: keyLabel, mergeAnnouncements: mergeAnnouncements, eventCode: eventCode,
    firstRunRecommendation: firstRunRecommendation, effectiveFontFor: effectiveFontFor,
    getState: function () { return JSON.parse(JSON.stringify(state)); },
    collect: collect, applySettings: applySettings, init: init, syncUI: syncUI,
    applyTheme: applyTheme, applyFontScale: applyFontScale, setHighContrast: setHighContrast,
    setVisualPreset: setVisualPreset, setFxFlag: setFxFlag, fxAllowed: fxAllowed, setAmbience: setAmbience,
    getKey: getKey, setKey: setKey, resetKeys: resetKeys, match: match,
    queueAnnounce: queueAnnounce, syncAria: syncAria, syncLang: syncLang, ensureStatsEnhance: ensureStatsEnhance, buildStatsTable: buildStatsTable,
    themeUnlockedNow: themeUnlockedNow, updateScene: function () { updateScene(true); },
    _reset: function () { captureAction = ''; lastLive = ''; liveQueue = []; lastQueuedLog = ''; if (liveFlushTimer) { clearTimeout(liveFlushTimer); liveFlushTimer = null; } }
  };
  root.V26 = V26;
  if (typeof module !== 'undefined' && module.exports) module.exports.V26 = V26;
  if (DOM) {
    if (DOM.readyState === 'loading') DOM.addEventListener('DOMContentLoaded', init);
    else init();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
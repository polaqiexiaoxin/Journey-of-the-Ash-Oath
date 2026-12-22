/**
 * 烬誓之旅 · v3.1 余烬残忆（失败软货币）与守誓者的祝福（可选动态难度）
 * ------------------------------------------------------------------
 * 纯规则模块：无 DOM、无外网、无计时器；本地存储键 cb.ember.v1。
 * - 余烬残忆：每局结算「到达层数 × 2 + 击败精英 × 3 + 击败首领 × 5，通关另加 20」，失败也给。
 * - 用途：每角色 1 张起始备选牌（横移替换，非上位）、启程药水（每局 1 瓶随机）、补录未收集的余烬残页、
 *   解锁第 4 个额外存档槽与 1 款「余烬残页」牌背（纯便利 / 外观，不卖永久属性）。
 * - 守誓者的祝福：连续 2 局在第一幕第 3 层前失败后可选「最大生命 +10%」或「开局额外 1 瓶药水」；
 *   开启后本局不计入成就 / 最佳记录 / 历史评级 / 云端排行，可随时关闭。
 * 不出售任何永久属性；祝福只影响当局。
 */
(function (root) {
  'use strict';

  var VERSION = 1;
  var KEY = 'cb.ember.v1';
  var COSTS = { starter: 30, potion: 25, page: 15, slot: 35, back: 20 };
  var BLESSING_LOSS_NEED = 2;      // 连续 2 局
  var BLESSING_EARLY_ROW = 3;      // 第一幕第 3 层（row 2）之前
  var BLESSING_HP_BONUS = 0.10;
  var PAGE_IDS = ['iseran', 'vera', 'morn'];
  var STARTER_CHARS = ['knight', 'pyromancer', 'bonewalker', 'ash_wanderer'];

  /* 起始备选牌：每角色 2 选 1，用 1 张基础牌横向替换 1 张同定位卡（非纯上位） */
  var STARTER_SWAPS = {
    knight: [
      { id: 'duanshi', from: 'anying', to: 'duanshi', zh: '断誓斩 替换 1 张 暗影重击', en: 'Oathbreak Slash replaces 1 Shadow Smash' },
      { id: 'chongzhan', from: 'liekong', to: 'chongzhan', zh: '蓄力重斩 替换 1 张 裂空双斩', en: 'Charged Cleave replaces 1 Riftslash' }
    ],
    pyromancer: [
      { id: 'yuhuo', from: 'yujin', to: 'yuhuo', zh: '狱火烙印 替换 1 张 余烬飞弹', en: 'Hellfire Brand replaces 1 Ember Bolt' },
      { id: 'huobi', from: 'heiyao', to: 'huobi', zh: '余火壁垒 替换 1 张 黑曜壁垒', en: 'Ember Wall replaces 1 Obsidian Wall' }
    ],
    bonewalker: [
      { id: 'jiren', from: 'zhanhun', to: 'jiren', zh: '棘刃 替换 1 张 斩魂', en: 'Thornblade replaces 1 Soulcut' },
      { id: 'jingwang', from: 'tiebi', to: 'jingwang', zh: '荆棘王庭 替换 1 张 铁壁反震', en: 'Thorn Court replaces 1 Ironwall Counter' }
    ],
    ash_wanderer: [
      { id: 'poye_zhiren', from: 'zhanhun', to: 'poye_zhiren', zh: '破夜之刃 替换 1 张 斩魂', en: 'Nightbreaker Blade replaces 1 Soulcut' },
      { id: 'nichaobu', from: 'heiyao', to: 'nichaobu', zh: '逆潮步 替换 1 张 黑曜壁垒', en: 'Countertide Step replaces 1 Obsidian Wall' }
    ]
  };

  function rules() {
    if (root && root.BattleRules) return root.BattleRules;
    if (typeof require === 'function') { try { return require('./rules.js'); } catch (e) { return null; } }
    return null;
  }
  function storage() {
    try { return (root && root.localStorage) || null; } catch (e) { return null; }
  }

  function emptyState() {
    return {
      version: VERSION,
      memory: 0,          // 当前可用余烬残忆
      total: 0,           // 累计获得
      starters: {},       // charId → optionId（每角色 1 张起始备选牌）
      potion: false,      // 启程药水（每局 1 瓶随机）
      pages: {},          // 已用残忆补录的残页 id
      extraSlot: false,   // 额外第 4 存档槽（§6.3）
      cardBack: false,    // 「余烬残页」牌背（§6.3）
      blessing: { losses: 0, enabled: false, kind: '' }
    };
  }
  function normalizeState(raw) {
    var cur = emptyState();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) || raw.version !== VERSION) return cur;
    var num = function (v) { return (typeof v === 'number' && isFinite(v) && v >= 0) ? Math.floor(v) : 0; };
    cur.memory = num(raw.memory);
    cur.total = Math.max(cur.memory, num(raw.total));
    var st = (raw.starters && typeof raw.starters === 'object' && !Array.isArray(raw.starters)) ? raw.starters : {};
    STARTER_CHARS.forEach(function (cid) {
      var optId = st[cid];
      if (typeof optId !== 'string') return;
      var ok = (STARTER_SWAPS[cid] || []).some(function (o) { return o.id === optId; });
      if (ok) cur.starters[cid] = optId;
    });
    cur.potion = raw.potion === true;
    var pg = (raw.pages && typeof raw.pages === 'object' && !Array.isArray(raw.pages)) ? raw.pages : {};
    PAGE_IDS.forEach(function (id) { if (pg[id] === true) cur.pages[id] = true; });
    cur.extraSlot = raw.extraSlot === true;
    cur.cardBack = raw.cardBack === true;
    var bl = (raw.blessing && typeof raw.blessing === 'object' && !Array.isArray(raw.blessing)) ? raw.blessing : {};
    cur.blessing.losses = Math.min(99, num(bl.losses));
    cur.blessing.kind = (bl.kind === 'hp' || bl.kind === 'potion') ? bl.kind : '';
    cur.blessing.enabled = bl.enabled === true && !!cur.blessing.kind && cur.blessing.losses >= BLESSING_LOSS_NEED;
    if (!cur.blessing.enabled) cur.blessing.kind = '';
    return cur;
  }
  function loadState() {
    var st = storage();
    if (!st) return emptyState();
    try { return normalizeState(JSON.parse(st.getItem(KEY) || 'null')); } catch (e) { return emptyState(); }
  }
  function saveState(state) {
    var n = normalizeState(state);
    var st = storage();
    if (st) { try { st.setItem(KEY, JSON.stringify(n)); } catch (e) { /* 隐私模式写入失败：仅会话内生效 */ } }
    return n;
  }

  /** 到达层数（跨幕累计）：(幕 - 1) × 每幕层数 + 当前层 + 1 */
  function floorsReached(run) {
    var r = run || {};
    var R = rules();
    var rows = (R && R.MAP_ROWS) || 7;
    var chapter = Math.max(1, (r.chapter | 0) || 1);
    var floor = Math.max(0, (r.floor | 0) || 0);
    return Math.max(1, (chapter - 1) * rows + floor + 1);
  }

  /** 局末结算：返回新状态与明细（失败同样结算） */
  function settle(state, run, result) {
    var s = normalizeState(state);
    var r = run || {};
    var win = result === 'win';
    var floors = floorsReached(r);
    var elites = Math.max(0, (r.elitesWon | 0) || 0);
    var bosses = Math.max(0, (r.bossesWon | 0) || 0);
    var gain = floors * 2 + elites * 3 + bosses * 5 + (win ? 20 : 0);
    s.memory += gain;
    s.total += gain;
    // 祝福资格：连续 2 局在第一幕第 3 层前失败；一旦中断（通关 / 走得更远）即清零并自动关闭
    var earlyFail = !win && ((r.chapter | 0) || 1) <= 1 && ((r.floor | 0) || 0) < BLESSING_EARLY_ROW;
    if (earlyFail) s.blessing.losses = Math.min(99, (s.blessing.losses | 0) + 1);
    else { s.blessing.losses = 0; s.blessing.enabled = false; s.blessing.kind = ''; }
    return { state: s, gain: gain, breakdown: { floors: floors, elites: elites, bosses: bosses, win: win ? 20 : 0 } };
  }

  function blessingEligible(state) { return normalizeState(state).blessing.losses >= BLESSING_LOSS_NEED; }
  /** kind: 'hp' | 'potion' | ''（关闭） */
  function setBlessing(state, kind) {
    var s = normalizeState(state);
    if (kind === 'hp' || kind === 'potion') {
      if (!blessingEligible(s)) return { state: s, ok: false, reason: 'ineligible' };
      s.blessing.enabled = true; s.blessing.kind = kind;
      return { state: s, ok: true };
    }
    s.blessing.enabled = false; s.blessing.kind = '';
    return { state: s, ok: true };
  }

  function buyStarter(state, charId, optId) {
    var s = normalizeState(state);
    var opt = (STARTER_SWAPS[charId] || []).filter(function (o) { return o.id === optId; })[0];
    if (!opt) return { state: s, ok: false, reason: 'unknown' };
    if (s.starters[charId]) return { state: s, ok: false, reason: 'owned' };
    if (s.memory < COSTS.starter) return { state: s, ok: false, reason: 'poor' };
    s.memory -= COSTS.starter;
    s.starters[charId] = opt.id;
    return { state: s, ok: true, option: opt };
  }
  function buyPotion(state) {
    var s = normalizeState(state);
    if (s.potion) return { state: s, ok: false, reason: 'owned' };
    if (s.memory < COSTS.potion) return { state: s, ok: false, reason: 'poor' };
    s.memory -= COSTS.potion;
    s.potion = true;
    return { state: s, ok: true };
  }
  function buyPage(state, pageId) {
    var s = normalizeState(state);
    if (PAGE_IDS.indexOf(pageId) < 0) return { state: s, ok: false, reason: 'unknown' };
    if (s.pages[pageId]) return { state: s, ok: false, reason: 'owned' };
    if (s.memory < COSTS.page) return { state: s, ok: false, reason: 'poor' };
    s.memory -= COSTS.page;
    s.pages[pageId] = true;
    return { state: s, ok: true };
  }
  function buyExtraSlot(state) {
    var s = normalizeState(state);
    if (s.extraSlot) return { state: s, ok: false, reason: 'owned' };
    if (s.memory < COSTS.slot) return { state: s, ok: false, reason: 'poor' };
    s.memory -= COSTS.slot;
    s.extraSlot = true;
    return { state: s, ok: true };
  }
  function buyCardBack(state) {
    var s = normalizeState(state);
    if (s.cardBack) return { state: s, ok: false, reason: 'owned' };
    if (s.memory < COSTS.back) return { state: s, ok: false, reason: 'poor' };
    s.memory -= COSTS.back;
    s.cardBack = true;
    return { state: s, ok: true };
  }
  /** 读取当前是否已解锁额外存档槽 / 牌背（供存档 / 收藏模块查询） */
  function hasExtraSlot(state) { return normalizeState(state == null ? loadState() : state).extraSlot === true; }
  function hasCardBack(state) { return normalizeState(state == null ? loadState() : state).cardBack === true; }

  /** 开局装载：起始备选牌 / 启程药水 / 祝福（每日挑战固定配置，不吃装载） */
  function loadout(state, charId) {
    var s = normalizeState(state);
    var out = { starter: null, blessing: '', potion: false };
    var optId = s.starters[charId];
    if (optId) out.starter = (STARTER_SWAPS[charId] || []).filter(function (o) { return o.id === optId; })[0] || null;
    if (s.blessing.enabled) out.blessing = s.blessing.kind;
    out.potion = !!s.potion;
    return out;
  }

  /**
   * 把装载应用到新开局对象上（原地修改）。
   * 返回 { swapped, potions: [id], blessing }，供 UI 提示。
   */
  function applyLoadout(run, ld, rng) {
    var out = { swapped: false, potions: [], blessing: '' };
    if (!run || !ld) return out;
    var R = rules();
    var random = (typeof rng === 'function') ? rng : Math.random;
    // 1) 起始备选牌：把牌组里 1 张 from 换成 to（找不到 from 就不换）
    if (ld.starter && Array.isArray(run.deck)) {
      var cards = (R && R.CARDS) || null;
      var fromOk = !cards || !!cards[ld.starter.from];
      var toOk = !cards || !!cards[ld.starter.to];
      if (fromOk && toOk) {
        var idx = -1;
        for (var i = 0; i < run.deck.length; i++) { if (run.deck[i] && run.deck[i].id === ld.starter.from) { idx = i; break; } }
        if (idx >= 0) {
          run.deck[idx] = { uid: ld.starter.to + '_run_swap', id: ld.starter.to };
          out.swapped = true;
          run.starterSwap = ld.starter.id;
        }
      }
    }
    // 2) 药水：启程药水 1 瓶 + 祝福药水 1 瓶（随机，不超过药水栏上限）
    var wantPotions = (ld.potion ? 1 : 0) + (ld.blessing === 'potion' ? 1 : 0);
    if (wantPotions > 0) {
      if (!Array.isArray(run.potions)) run.potions = [];
      var ids = (R && R.POTIONS) ? Object.keys(R.POTIONS) : [];
      var slots = (R && R.POTION_SLOTS) || 3;
      for (var n = 0; n < wantPotions && ids.length && run.potions.length < slots; n++) {
        var pid = ids[Math.min(ids.length - 1, Math.floor(random() * ids.length))];
        run.potions.push(pid);
        out.potions.push(pid);
      }
    }
    // 3) 祝福：最大生命 +10%（向上取整）
    if (ld.blessing === 'hp') {
      var bonus = Math.max(1, Math.ceil((run.maxHp || 0) * BLESSING_HP_BONUS));
      run.maxHp = (run.maxHp || 0) + bonus;
      run.hp = Math.min(run.maxHp, (run.hp || 0) + bonus);
    }
    if (ld.blessing) { run.blessing = ld.blessing; out.blessing = ld.blessing; }
    return out;
  }

  var EmberRules = {
    VERSION: VERSION, KEY: KEY, COSTS: COSTS,
    PAGE_IDS: PAGE_IDS, STARTER_CHARS: STARTER_CHARS, STARTER_SWAPS: STARTER_SWAPS,
    BLESSING_LOSS_NEED: BLESSING_LOSS_NEED, BLESSING_EARLY_ROW: BLESSING_EARLY_ROW, BLESSING_HP_BONUS: BLESSING_HP_BONUS,
    emptyState: emptyState, normalizeState: normalizeState, loadState: loadState, saveState: saveState,
    floorsReached: floorsReached, settle: settle,
    blessingEligible: blessingEligible, setBlessing: setBlessing,
    buyStarter: buyStarter, buyPotion: buyPotion, buyPage: buyPage,
    buyExtraSlot: buyExtraSlot, buyCardBack: buyCardBack,
    hasExtraSlot: hasExtraSlot, hasCardBack: hasCardBack,
    loadout: loadout, applyLoadout: applyLoadout
  };

  root.EmberRules = EmberRules;
  if (typeof module !== 'undefined' && module.exports) module.exports = EmberRules;
})(typeof globalThis !== 'undefined' ? globalThis : this);

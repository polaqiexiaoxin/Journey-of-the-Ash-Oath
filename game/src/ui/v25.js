/**
 * 烬誓之旅 · v2.5 收藏馆 / 外观自定义 / 试炼大厅
 * ---------------------------------------------------------------
 * 本地独立存储：
 *   cb.profile.v1 —— 已解锁外观、已装备牌背 / 头像框 / 称号、一次性殿堂演出标记
 *   cb.trials.v1  —— 4 个固定规则试炼的独立最佳记录（回合 / 用时 / 最高伤害 / 通关次数）
 * 约束：
 *   - 不改 cb.save.v1 / cb.ach.v1 的规则语义；试炼不写标准胜场、不解锁 A0–A5、不进标准历史 / 成就；
 *   - 收藏与试炼全部本地资源（CSS 渐变 + 内联字形），无外网请求；
 *   - 所有战斗仍复用现有 newBattle / endBattle / showResult 引擎，不复制战斗逻辑。
 * 加载顺序：位于 battle.js 之后、index.html 内联启动脚本之前。
 */
(function (root) {
  'use strict';

  var PROFILE_KEY = 'cb.profile.v1';
  var TRIALS_KEY = 'cb.trials.v1';
  var PROFILE_VERSION = 1;
  var TRIALS_VERSION = 1;
  var SERIES = ['back', 'badge', 'title', 'frame'];
  var CHARACTER_EN = { knight: 'Ember Knight', pyromancer: 'Ash Mage', bonewalker: 'Bone Apostle', ash_wanderer: 'Ash Wanderer' };

  /* =========================================================
     1. 静态目录：5 牌背 / 6 徽章 / 3 称号 / 3 头像框
     ========================================================= */
  var COLLECT = {
    back: [
      { id: 'default', glyph: '✦', name: '默认金线角花', nameEn: 'Default Gold Filigree', short: '金线角花', shortEn: 'Gold Filigree', sourceZh: '默认外观', sourceEn: 'Default look', req: null },
      { id: 'ember', glyph: '🔥', name: '余烬', nameEn: 'Ember', short: '余烬', shortEn: 'Ember', sourceZh: '解锁成就「初尝胜果」', sourceEn: 'Unlock achievement "First Victory"', req: 'first_win' },
      { id: 'bone', glyph: '🦴', name: '骸骨', nameEn: 'Bone', short: '骸骨', shortEn: 'Bone', sourceZh: '解锁成就「白骨荆棘」', sourceEn: 'Unlock achievement "Bone & Thorns"', req: 'win_bonewalker' },
      { id: 'soul', glyph: '🕯', name: '魂火', nameEn: 'Soulfire', short: '魂火', shortEn: 'Soulfire', sourceZh: '解锁成就「余烬行者」', sourceEn: 'Unlock achievement "Ember Walker"', req: 'act1_clear' },
      { id: 'court', glyph: '♛', name: '永夜王庭', nameEn: 'Eternal Night Court', short: '永夜王庭', shortEn: 'Night Court', sourceZh: '解锁成就「进阶勇者」', sourceEn: 'Unlock achievement "Ascendant"', req: 'asc1_clear' },
      { id: 'page', glyph: '📜', name: '余烬残页', nameEn: 'Ember Page', short: '残页', shortEn: 'Ember Page', sourceZh: '余烬残忆解锁（20 残忆）', sourceEn: 'Unlock with Ember Memory (20)', req: 'ember_back' }
    ],
    badge: [
      { id: 'badge_first_win', glyph: '🏆', name: '初尝胜果', nameEn: 'First Victory', sourceZh: '解锁成就「初尝胜果」', sourceEn: 'Unlock achievement "First Victory"', req: 'first_win' },
      { id: 'badge_act1', glyph: '🌒', name: '余烬行者', nameEn: 'Ember Walker', sourceZh: '解锁成就「余烬行者」', sourceEn: 'Unlock achievement "Ember Walker"', req: 'act1_clear' },
      { id: 'badge_flawless', glyph: '🛡', name: '毫发无伤', nameEn: 'Flawless', sourceZh: '解锁成就「毫发无伤」', sourceEn: 'Unlock achievement "Flawless"', req: 'flawless' },
      { id: 'badge_burst', glyph: '💥', name: '一击三十', nameEn: 'Thirty Strike', sourceZh: '解锁成就「一击三十」', sourceEn: 'Unlock achievement "Thirty Strike"', req: 'burst_30' },
      { id: 'badge_no_relic', glyph: '✋', name: '赤手空拳', nameEn: 'Bare-Handed', sourceZh: '解锁成就「赤手空拳」', sourceEn: 'Unlock achievement "Bare-Handed"', req: 'no_relic_win' },
      { id: 'badge_trinity', glyph: '🌗', name: '三相归一', nameEn: 'Trinity', sourceZh: '解锁成就「三相归一」', sourceEn: 'Unlock achievement "Trinity"', req: 'all_chars_win' }
    ],
    title: [
      { id: 'title_ember', glyph: '✦', name: '余烬行者', nameEn: 'Ember Walker', sourceZh: '解锁成就「余烬行者」', sourceEn: 'Unlock achievement "Ember Walker"', req: 'act1_clear' },
      { id: 'title_bone', glyph: '🦴', name: '骸骨克星', nameEn: 'Bonebane', sourceZh: '解锁成就「横扫千军」', sourceEn: 'Unlock achievement "Sweeping Army"', req: 'full_clear' },
      { id: 'title_night', glyph: '🌒', name: '永夜见证者', nameEn: 'Night Witness', sourceZh: '解锁成就「初尝胜果」', sourceEn: 'Unlock achievement "First Victory"', req: 'first_win' }
    ],
    frame: [
      { id: 'frame_ember', glyph: '🔥', name: '余烬之环', nameEn: 'Ember Ring', sourceZh: '解锁成就「初尝胜果」', sourceEn: 'Unlock achievement "First Victory"', req: 'first_win' },
      { id: 'frame_bone', glyph: '🦴', name: '骸骨之环', nameEn: 'Bone Ring', sourceZh: '解锁成就「白骨荆棘」', sourceEn: 'Unlock achievement "Bone & Thorns"', req: 'win_bonewalker' },
      { id: 'frame_night', glyph: '🌙', name: '永夜之环', nameEn: 'Night Ring', sourceZh: '解锁成就「进阶勇者」', sourceEn: 'Unlock achievement "Ascendant"', req: 'asc1_clear' }
    ]
  };
  var SERIES_META = {
    back: { zh: '牌背', en: 'Card Backs' },
    badge: { zh: '徽章', en: 'Badges' },
    title: { zh: '称号', en: 'Titles' },
    frame: { zh: '头像框', en: 'Avatar Frames' }
  };
  var SERIES_LABEL_INLINE = {
    back: { zh: '牌背', en: 'Card Back' },
    title: { zh: '称号', en: 'Title' },
    frame: { zh: '头像框', en: 'Avatar Frame' }
  };

  /* =========================================================
     2. 试炼静态配置：首版 4 关 + 2 个后续占位
     ========================================================= */
  var TRIAL_MODS = {
    no_relics: { glyph: '✋', name: '赤手空拳', nameEn: 'Bare-Handed', desc: '不携带、也无法获得任何遗物', descEn: 'No relics carried and none gained' },
    no_potions: { glyph: '🚫', name: '禁用消耗品', nameEn: 'No Potions', desc: '不携带、也无法获得药水', descEn: 'No potions carried and none gained' },
    opening_blessing: { glyph: '🔥', name: '余烬庇佑', nameEn: 'Ember Blessing', desc: '每场战斗开局获得 2 点力量与 6 点护甲', descEn: 'Start each battle with 2 Strength and 6 Block' },
    heal_6: { glyph: '✚', name: '短暂喘息', nameEn: 'Brief Respite', desc: '每场胜利后回复 6 点生命', descEn: 'Heal 6 HP after each victory' },
    heal_8: { glyph: '✚', name: '余烬回响', nameEn: 'Ember Echo', desc: '每场胜利后回复 8 点生命', descEn: 'Heal 8 HP after each victory' },
    fixed_char: { glyph: '⚔', name: '单角色限定', nameEn: 'Fixed Character', desc: '仅限指定角色与专属牌组出战，无法更换', descEn: 'Locked to the listed character and starter deck' },
    elite_chain: { glyph: '☠', name: '精英连战', nameEn: 'Elite Chain', desc: '连续三场精英战，无途中卡牌 / 遗物补给', descEn: 'Three elite battles in a row with no card or relic rewards' },
    boss_rush: { glyph: '♛', name: '首领速通', nameEn: 'Boss Rush', desc: '连续迎战两名首领，以总回合与用时评定最佳记录', descEn: 'Two bosses back-to-back; total turns and time set the record' },
    no_heal: { glyph: '✖', name: '无喘息', nameEn: 'No Respite', desc: '两场战斗之间不回复生命', descEn: 'No healing between battles' }
  };
  var TRIAL_GROUPS = [
    { key: 'novice', zh: '入门试炼', en: 'Novice Trials' },
    { key: 'hard', zh: '进阶试炼', en: 'Advanced Trials' },
    { key: 'extreme', zh: '极限试炼', en: 'Extreme Trials' },
    { key: 'future', zh: '后续试炼', en: 'Coming Later' }
  ];
  var TRIALS = [
    {
      id: 'trial_relicless', order: 1, group: 'novice', diff: '入门', diffEn: 'Novice', diffKey: 'novice',
      glyph: '✋', name: '无遗物试炼', nameEn: 'Relicless Trial',
      subtitle: '卸下一切依仗，以血肉直面余烬。', subtitleEn: 'No relics. No potions. Only steel and will.',
      charId: 'knight', seed: 250101, hp: 0, heal: 6,
      mods: ['no_relics', 'no_potions', 'opening_blessing', 'heal_6'],
      battles: [
        { enemyId: 'guard', hpMult: 0.62, atkBonus: 0, kind: 'elite' },
        { enemyId: 'shade', hpMult: 0.58, atkBonus: 0, kind: 'elite' }
      ]
    },
    {
      id: 'trial_solo', order: 2, group: 'hard', diff: '进阶', diffEn: 'Advanced', diffKey: 'hard',
      glyph: '🦴', name: '单角色限定', nameEn: 'Solo Character',
      subtitle: '只有骸骨使徒与白骨荆棘，没有第二种答案。', subtitleEn: 'Only the Bone Apostle and a wall of thorns.',
      charId: 'bonewalker', seed: 250202, hp: 0, heal: 6,
      mods: ['fixed_char', 'no_potions', 'opening_blessing', 'heal_6'],
      battles: [
        { enemyId: 'cultist', hpMult: 0.68, atkBonus: 0, kind: 'normal' },
        { enemyId: 'duskblade', hpMult: 0.78, atkBonus: 0, kind: 'elite' },
        { enemyId: 'priestess', hpMult: 0.52, atkBonus: 0, kind: 'elite' }
      ]
    },
    {
      id: 'trial_elite_chain', order: 3, group: 'hard', diff: '进阶', diffEn: 'Advanced', diffKey: 'hard',
      glyph: '☠', name: '精英连战', nameEn: 'Elite Chain',
      subtitle: '三场精英，一气呵成；余烬只够短暂的喘息。', subtitleEn: 'Three elites in one breath; only embers to mend you.',
      charId: 'pyromancer', seed: 250303, hp: 0, heal: 8,
      mods: ['elite_chain', 'no_potions', 'opening_blessing', 'heal_8'],
      battles: [
        { enemyId: 'guard', hpMult: 0.5, atkBonus: 0, kind: 'elite' },
        { enemyId: 'shade', hpMult: 0.55, atkBonus: 0, kind: 'elite' },
        { enemyId: 'priestess', hpMult: 0.5, atkBonus: 0, kind: 'elite' }
      ]
    },
    {
      id: 'trial_boss_rush', order: 4, group: 'extreme', diff: '极限', diffEn: 'Extreme', diffKey: 'extreme',
      glyph: '♛', name: '首领速通', nameEn: 'Boss Rush',
      subtitle: '两名首领接连挡路，没有喘息，只有前进。', subtitleEn: 'Two bosses back-to-back. No respite. Only forward.',
      charId: 'knight', seed: 250404, hp: 0, heal: 0, upgrades: ['zhanhun', 'anying', 'heiyao'],
      mods: ['boss_rush', 'no_heal', 'fixed_char', 'opening_blessing'],
      battles: [
        { enemyId: 'molge', hpMult: 0.46, atkBonus: 0, kind: 'boss' },
        { enemyId: 'veil', hpMult: 0.42, atkBonus: 0, kind: 'boss' }
      ]
    }
  ];
  // v3.0：追加第五项「余烬试炼」（灰烬行者 / 两战 / 禁药水 / 独立记录）
  if (root.V30_DATA && root.V30_DATA.TRIAL && typeof root.V30_DATA.TRIAL === 'object') TRIALS.push(root.V30_DATA.TRIAL);
  var FUTURE_TRIALS = [
    { id: 'future_mirror', glyph: '🪞', name: '双生镜像', nameEn: 'Twin Mirror', desc: '镜像敌群与对称牌组对局', descEn: 'Mirrored foes against a mirrored deck' },
    { id: 'future_thin', glyph: '🗡', name: '精简牌组', nameEn: 'Thin Deck', desc: '极限压缩牌组，只留关键牌', descEn: 'Compress the deck down to its sharpest cards' }
  ];

  /* =========================================================
     3. 基础工具 / 存储
     ========================================================= */
  var storageOverride = null;
  var profileCache = null;
  var lastEn = null;
  var ready = false;

  function winObj() { return (typeof window !== 'undefined' && window) ? window : root; }
  function store() {
    if (storageOverride) return storageOverride;
    var w = winObj();
    try { return w && w.localStorage ? w.localStorage : null; } catch (e) { return null; }
  }
  function safeGet(key) {
    var s = store();
    if (!s) return null;
    try {
      var raw = s.getItem(key);
      if (raw == null || raw === '') return null;
      return JSON.parse(raw);
    } catch (e) { return null; }
  }
  function safeSet(key, val) {
    var s = store();
    if (!s) return false;
    try { s.setItem(key, JSON.stringify(val)); return true; } catch (e) { return false; }
  }
  function safeRemove(key) {
    var s = store();
    if (!s) return false;
    try { s.removeItem(key); return true; } catch (e) { return false; }
  }
  function clone(o) { try { return JSON.parse(JSON.stringify(o)); } catch (e) { return o; } }
  function isEn() {
    return typeof document !== 'undefined' && document && document.body && document.body.classList &&
      document.body.classList.contains('lang-en');
  }
  function tr(zh, en) { return isEn() ? en : zh; }
  function byId(id) { return (typeof document !== 'undefined' && document) ? document.getElementById(id) : null; }
  function prefersStatic() {
    if (typeof animLevel !== 'undefined' && animLevel === 'off') return true;
    if (typeof reducedMotion === 'function') { try { return !!reducedMotion(); } catch (e) { /* ignore */ } }
    return !!(typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function itemById(series, id) {
    var list = COLLECT[series] || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function seriesIndex(series, id) {
    var list = COLLECT[series] || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return i;
    return -1;
  }

  /* =========================================================
     4. cb.profile.v1 规范化 / 解锁派生 / 装备
     ========================================================= */
  function defaultProfile() {
    return {
      version: PROFILE_VERSION,
      unlocked: { back: ['default'], badge: [], title: [], frame: [] },
      equipped: { back: 'default', frame: '', title: '' },
      hallSeen: { back: false, badge: false, title: false, frame: false }
    };
  }

  /** 坏档 / 未知字段 / 版本不符 → 回落默认；合法字段清洗并按目录顺序去重 */
  function normalizeProfile(raw) {
    var base = defaultProfile();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) || raw.version !== PROFILE_VERSION) return base;
    var rawUnlocked = (raw.unlocked && typeof raw.unlocked === 'object' && !Array.isArray(raw.unlocked)) ? raw.unlocked : {};
    SERIES.forEach(function (s) {
      var list = Array.isArray(rawUnlocked[s]) ? rawUnlocked[s] : [];
      var kept = [];
      (COLLECT[s] || []).forEach(function (it) {
        if (list.indexOf(it.id) >= 0) kept.push(it.id);
      });
      base.unlocked[s] = kept;
    });
    if (base.unlocked.back.indexOf('default') < 0) base.unlocked.back.unshift('default');
    var rawEq = (raw.equipped && typeof raw.equipped === 'object' && !Array.isArray(raw.equipped)) ? raw.equipped : {};
    base.equipped.back = (typeof rawEq.back === 'string' && itemById('back', rawEq.back) && base.unlocked.back.indexOf(rawEq.back) >= 0) ? rawEq.back : 'default';
    base.equipped.frame = (typeof rawEq.frame === 'string' && itemById('frame', rawEq.frame) && base.unlocked.frame.indexOf(rawEq.frame) >= 0) ? rawEq.frame : '';
    base.equipped.title = (typeof rawEq.title === 'string' && itemById('title', rawEq.title) && base.unlocked.title.indexOf(rawEq.title) >= 0) ? rawEq.title : '';
    var rawHall = (raw.hallSeen && typeof raw.hallSeen === 'object' && !Array.isArray(raw.hallSeen)) ? raw.hallSeen : {};
    SERIES.forEach(function (s) { base.hallSeen[s] = rawHall[s] === true; });
    return base;
  }

  function loadProfile() {
    var raw = safeGet(PROFILE_KEY);
    return normalizeProfile(raw);
  }
  function saveProfile(p) {
    var n = normalizeProfile(p);
    if (safeSet(PROFILE_KEY, n)) profileCache = n;
    return n;
  }

  /** 成就 / 通关记录 → 外观解锁派生（纯函数；ach/records 可注入用于白盒测试） */
  function hasAchievement(id, ach, records) {
    var curAch = ach !== undefined ? ach : (typeof Achievements !== 'undefined' ? Achievements : null);
    var curRec = records !== undefined ? records : (typeof Records !== 'undefined' ? Records : null);
    if (curAch && curAch.unlocked && curAch.unlocked[id] != null) return true;
    // 旧档成就尚未补写时的记录兜底：有胜场即视为初尝胜果
    if (id === 'first_win' && curRec && (curRec.wins || 0) >= 1) return true;
    return false;
  }
  /** v3.1 §6.3：余烬残忆购买态（额外存档槽 / 牌背） */
  function emberFlag(field) {
    try {
      var g = (typeof globalThis !== 'undefined') ? globalThis : root;
      var ER = (root && root.EmberRules) || (g && g.EmberRules);
      if (ER && typeof ER.loadState === 'function') return ER.loadState()[field] === true;
      var ls = (root && root.localStorage) || (g && g.localStorage);
      if (!ls) return false;
      var raw = JSON.parse(ls.getItem('cb.ember.v1') || 'null');
      return !!(raw && raw[field] === true);
    } catch (e) { return false; }
  }
  function computeDerivedUnlocks(ach, records) {
    var out = {};
    SERIES.forEach(function (s) {
      out[s] = [];
      (COLLECT[s] || []).forEach(function (it) {
        var ok = !it.req || hasAchievement(it.req, ach, records);
        if (!ok && it.req === 'ember_back' && emberFlag('cardBack')) ok = true;
        if (ok) out[s].push(it.id);
      });
    });
    if (out.back.indexOf('default') < 0) out.back.unshift('default');
    return out;
  }
  /** 合并持久化解锁与成就派生解锁；返回 {profile, changed, added} */
  function syncUnlocks(raw, ach, records) {
    var p = normalizeProfile(raw);
    var derived = computeDerivedUnlocks(ach, records);
    var added = { back: [], badge: [], title: [], frame: [] };
    SERIES.forEach(function (s) {
      derived[s].forEach(function (id) {
        if (p.unlocked[s].indexOf(id) < 0) { p.unlocked[s].push(id); added[s].push(id); }
      });
      p.unlocked[s].sort(function (a, b) { return seriesIndex(s, a) - seriesIndex(s, b); });
    });
    var changed = JSON.stringify(p) !== JSON.stringify(normalizeProfile(raw));
    return { profile: p, changed: changed, added: added };
  }
  function allSeriesUnlocked(series, p) {
    var list = COLLECT[series] || [];
    if (!list.length || !p || !p.unlocked || !Array.isArray(p.unlocked[series])) return false;
    return list.every(function (it) { return p.unlocked[series].indexOf(it.id) >= 0; });
  }
  function totalCollectibles() {
    return SERIES.reduce(function (n, s) { return n + (COLLECT[s] || []).length; }, 0);
  }
  function unlockedCount(p) {
    return SERIES.reduce(function (n, s) {
      var ids = (p && p.unlocked && p.unlocked[s]) ? p.unlocked[s] : [];
      return n + ids.filter(function (id) { return !!itemById(s, id); }).length;
    }, 0);
  }
  function syncProfile() {
    var hadRaw = !!safeGet(PROFILE_KEY);
    var prev = profileCache || loadProfile();
    var res = syncUnlocks(prev);
    profileCache = res.profile;
    if (res.changed || !hadRaw) safeSet(PROFILE_KEY, profileCache);
    applyProfileToDOM();
    return profileCache;
  }
  function getProfile() {
    if (!profileCache) profileCache = loadProfile();
    return profileCache;
  }

  /** 一次性殿堂演出检测：集齐某系列且 hallSeen 未标记时返回该系列并立即写入标记 */
  function consumeCeremony() {
    var p = profileCache || syncProfile();
    var hit = null;
    SERIES.forEach(function (s) {
      if (allSeriesUnlocked(s, p) && !p.hallSeen[s]) {
        p.hallSeen[s] = true;
        if (!hit) hit = s;
      }
    });
    if (hit) safeSet(PROFILE_KEY, p);
    return hit;
  }

  function applyProfileToDOM() {
    if (typeof document === 'undefined' || !document.body) return;
    var p = profileCache || loadProfile();
    document.body.dataset.cardBack = p.equipped.back || 'default';
    document.body.dataset.avatarFrame = p.equipped.frame ? p.equipped.frame.replace(/^frame_/, '') : '';
    document.body.dataset.v25Title = p.equipped.title || '';
    syncTitleChipsDOM();
  }

  /** 供 render.js 在标题摘要 / 战斗顶栏玩家名内插入已装备称号 */
  function titleChipHTML(mode) {
    var p = getProfile();
    var id = p && p.equipped ? p.equipped.title : '';
    if (!id) return '';
    var it = itemById('title', id);
    if (!it) return '';
    var key = id.replace(/^title_/, '');
    var cls = 'v25-title-chip t-' + key + (mode === 'inline' ? ' v25-title-inline' : '');
    var name = tr(it.name, it.nameEn);
    return '<span class="' + cls + '" title="' + esc(tr('称号：', 'Title: ') + name) + '"><i>' + it.glyph + '</i>' + esc(name) + '</span>';
  }

  function syncTitleChipsDOM() {
    if (typeof document === 'undefined' || !document.body) return;
    var sum = byId('titleSummary');
    if (sum) {
      Array.prototype.slice.call(sum.querySelectorAll('.v25-title-chip')).forEach(function (n) { n.remove(); });
      var h = titleChipHTML();
      if (h) sum.insertAdjacentHTML('beforeend', h);
    }
    var pname = document.querySelector('#playerPanel .pname');
    if (pname) {
      Array.prototype.slice.call(pname.querySelectorAll('.v25-title-inline')).forEach(function (n) { n.remove(); });
      var hi = titleChipHTML('inline');
      if (hi) pname.insertAdjacentHTML('beforeend', hi);
    }
  }

  /* =========================================================
     5. cb.trials.v1 规范化 / 记录 / 解锁链
     ========================================================= */
  function getTrial(id) {
    for (var i = 0; i < TRIALS.length; i++) if (TRIALS[i].id === id) return TRIALS[i];
    return null;
  }
  function trialIndex(id) {
    for (var i = 0; i < TRIALS.length; i++) if (TRIALS[i].id === id) return i;
    return -1;
  }
  function previousTrial(id) {
    var idx = trialIndex(id);
    return idx > 0 ? TRIALS[idx - 1] : null;
  }
  function emptyTrialRecord() {
    return { cleared: false, bestTurns: null, bestTimeMs: null, bestDmg: 0, clears: 0, attempts: 0, lastResult: null, lastAt: 0 };
  }
  function intField(v, lo, hi) {
    var n = (typeof v === 'number' && isFinite(v)) ? Math.floor(v) : 0;
    if (n < lo) n = lo;
    if (hi != null && n > hi) n = hi;
    return n;
  }
  function normalizeTrialRecord(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    var rec = emptyTrialRecord();
    rec.cleared = raw.cleared === true;
    rec.bestTurns = (typeof raw.bestTurns === 'number' && isFinite(raw.bestTurns) && raw.bestTurns > 0) ? Math.min(999999, Math.floor(raw.bestTurns)) : null;
    rec.bestTimeMs = (typeof raw.bestTimeMs === 'number' && isFinite(raw.bestTimeMs) && raw.bestTimeMs >= 0) ? Math.min(86400000, Math.floor(raw.bestTimeMs)) : null;
    rec.bestDmg = intField(raw.bestDmg, 0, 99999999);
    rec.clears = intField(raw.clears, 0, 999999);
    rec.attempts = intField(raw.attempts, 0, 999999);
    rec.lastResult = (raw.lastResult === 'win' || raw.lastResult === 'lose') ? raw.lastResult : null;
    rec.lastAt = intField(raw.lastAt, 0, 9999999999999);
    return rec;
  }
  function emptyTrials() { return { version: TRIALS_VERSION, records: {} }; }
  function normalizeTrials(raw) {
    var base = emptyTrials();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) || raw.version !== TRIALS_VERSION) return base;
    var recs = (raw.records && typeof raw.records === 'object' && !Array.isArray(raw.records)) ? raw.records : {};
    TRIALS.forEach(function (def) {
      var rec = normalizeTrialRecord(recs[def.id]);
      if (rec) base.records[def.id] = rec;
    });
    return base;
  }
  function loadTrials() { return normalizeTrials(safeGet(TRIALS_KEY)); }
  function saveTrials(data) {
    var n = normalizeTrials(data);
    safeSet(TRIALS_KEY, n);
    return n;
  }
  /** 解锁链：首关始终开放；后续关卡需上一关已通关（已有通关记录时也视为开放） */
  function isTrialUnlocked(id, data) {
    var idx = trialIndex(id);
    if (idx < 0) return false;
    var d = data || loadTrials();
    if (idx === 0) return true;
    if (d.records[id] && d.records[id].cleared) return true;
    // v3.0：余烬试炼解锁条件改为完成序章（不要求通关前一试炼）
    if (id === 'trial_ash_trial') return !!(typeof root !== 'undefined' && root.V30 && typeof root.V30.isCharUnlocked === 'function' && root.V30.isCharUnlocked());
    var prev = TRIALS[idx - 1];
    return !!(prev && d.records[prev.id] && d.records[prev.id].cleared);
  }
  function formatTime(ms) {
    if (ms == null || typeof ms !== 'number' || !isFinite(ms) || ms < 0) return '—';
    var total = Math.floor(ms / 1000);
    var m = Math.floor(total / 60);
    var s = total % 60;
    return m + ':' + String(s).padStart(2, '0');
  }
  /** 纯函数：合并一次试炼胜利记录（传入旧 data，返回 {data, record, newRecord}；不改入参） */
  function applyTrialWin(rawData, trialId, stats) {
    var data = normalizeTrials(rawData);
    var prev = data.records[trialId] ? normalizeTrialRecord(data.records[trialId]) : emptyTrialRecord();
    var wasCleared = !!(data.records[trialId] && data.records[trialId].cleared);
    var st = stats || {};
    var turns = intField(st.turns, 0, 999999);
    var dmg = intField(st.dmg, 0, 99999999);
    var timeMs = intField(st.timeMs, 0, 86400000);
    var nr = { first: !wasCleared, turns: false, time: false, dmg: false };
    var rec = Object.assign({}, prev);
    if (!wasCleared) {
      nr.turns = turns > 0;
      nr.time = true;
      nr.dmg = dmg > 0;
      rec.bestTurns = turns > 0 ? turns : null;
      rec.bestTimeMs = timeMs;
      rec.bestDmg = dmg;
    } else {
      if (turns > 0 && (rec.bestTurns == null || turns < rec.bestTurns)) { rec.bestTurns = turns; nr.turns = true; }
      if (rec.bestTimeMs == null || timeMs < rec.bestTimeMs) { rec.bestTimeMs = timeMs; nr.time = true; }
      if (dmg > rec.bestDmg) { rec.bestDmg = dmg; nr.dmg = true; }
    }
    rec.cleared = true;
    rec.clears = (rec.clears || 0) + 1;
    rec.attempts = (rec.attempts || 0) + 1;
    rec.lastResult = 'win';
    rec.lastAt = intField(st.at != null ? st.at : Date.now(), 0, 9999999999999);
    data.records[trialId] = rec;
    return { data: data, record: rec, newRecord: nr };
  }
  /** 纯函数：合并一次试炼失败（保留最佳记录，仅累计尝试次数） */
  function applyTrialLose(rawData, trialId, stats) {
    var data = normalizeTrials(rawData);
    var rec = data.records[trialId] ? normalizeTrialRecord(data.records[trialId]) : emptyTrialRecord();
    rec.attempts = (rec.attempts || 0) + 1;
    rec.lastResult = 'lose';
    rec.lastAt = intField(stats && stats.at != null ? stats.at : Date.now(), 0, 9999999999999);
    data.records[trialId] = rec;
    return { data: data, record: rec, newRecord: { first: false, turns: false, time: false, dmg: false } };
  }

  /* =========================================================
     6. DOM：构建收藏馆 / 试炼大厅 / 题字 / 殿堂礼赞
     ========================================================= */
  var galleryOpen = false, galleryTab = 'back';
  var hallOpen = false, trialIntroOpen = false, introTrialId = null, introFromHall = true;
  var introTimer = null, ceremonyTimer = null, ceremonyOpen = false;
  var trialResultActive = false, trialResultState = null;
  var domReady = false;

  function ensureDOM() {
    if (domReady || typeof document === 'undefined' || !document.body) return domReady;
    var frag = document.createElement('div');
    frag.innerHTML =
      '<div class="overlay meta-view v25-gallery-view" id="galleryView" role="dialog" aria-modal="true" aria-labelledby="galleryTitle">' +
        '<div class="overlay-box meta-box v25-gallery-box">' +
          '<div class="meta-head"><h2 id="galleryTitle"></h2><span class="meta-count" id="galleryCount"></span><button type="button" class="meta-close" id="galleryClose"></button></div>' +
          '<div class="v25-gallery-tabs" id="galleryTabs" role="tablist"></div>' +
          '<div class="v25-gallery-toolbar"><span id="galleryEquipped"></span><button type="button" class="v25-ghost-btn" id="galleryReset"></button></div>' +
          '<div class="v25-gallery-grid" id="galleryGrid"></div>' +
        '</div>' +
      '</div>' +
      '<div class="overlay meta-view v25-trial-view" id="trialHallView" role="dialog" aria-modal="true" aria-labelledby="trialHallTitle">' +
        '<div class="overlay-box meta-box v25-trial-box">' +
          '<div class="meta-head"><h2 id="trialHallTitle"></h2><span class="meta-count" id="trialHallCount"></span><button type="button" class="meta-close" id="trialHallClose"></button></div>' +
          '<p class="v25-trial-sub" id="trialHallSub"></p>' +
          '<div id="trialHallBody"></div>' +
        '</div>' +
      '</div>' +
      '<div class="v25-trial-intro" id="trialIntroView" role="dialog" aria-modal="true" aria-labelledby="v25IntroTitle"></div>' +
      '<div class="v25-ceremony" id="v25Ceremony" role="dialog" aria-modal="true" aria-labelledby="v25CeremonyTitle">' +
        '<div class="v25-ceremony-bg" id="v25CeremonyBg" aria-hidden="true"></div>' +
        '<div class="v25-ceremony-card" id="v25CeremonyCard"></div>' +
      '</div>';
    var nodes = Array.prototype.slice.call(frag.children);
    nodes.forEach(function (n) { document.body.appendChild(n); });
    domReady = true;
    bindUI();
    if (byId('galleryView') && window.__v21Modal && window.__v21Modal.register) window.__v21Modal.register(byId('galleryView'));
    if (byId('trialHallView') && window.__v21Modal && window.__v21Modal.register) window.__v21Modal.register(byId('trialHallView'));
    if (byId('trialIntroView') && window.__v21Modal && window.__v21Modal.register) window.__v21Modal.register(byId('trialIntroView'));
    if (byId('v25Ceremony') && window.__v21Modal && window.__v21Modal.register) window.__v21Modal.register(byId('v25Ceremony'));
    return true;
  }

  function bindUI() {
    var gv = byId('galleryView');
    if (gv) {
      gv.addEventListener('click', function (e) {
        if (e.target === gv) { closeGallery(); return; }
        var tabBtn = e.target.closest && e.target.closest('[data-v25-gtab]');
        if (tabBtn) { galleryTab = tabBtn.dataset.v25Gtab; renderGallery(); return; }
        if (e.target.closest && e.target.closest('#galleryClose')) { closeGallery(); return; }
        if (e.target.closest && e.target.closest('#galleryReset')) { resetEquipped(); return; }
        var eqBtn = e.target.closest && e.target.closest('.v25-equip-btn[data-v25-equip]');
        if (eqBtn) { equipItem(eqBtn.dataset.v25Equip, eqBtn.dataset.id); return; }
        var card = e.target.closest && e.target.closest('.v25-collect-card');
        if (card && card.classList.contains('unlocked') && !card.classList.contains('equipped') && card.dataset.series !== 'badge') equipItem(card.dataset.series, card.dataset.id);
      });
    }
    var hv = byId('trialHallView');
    if (hv) {
      hv.addEventListener('click', function (e) {
        if (e.target === hv) { closeTrialHall(); return; }
        if (e.target.closest && e.target.closest('#trialHallClose')) { closeTrialHall(); return; }
        var startBtn = e.target.closest && e.target.closest('[data-trial-start]');
        if (startBtn && !startBtn.disabled) { openTrialIntro(startBtn.dataset.trialStart); return; }
        var card = e.target.closest && e.target.closest('.v25-trial-card.unlocked');
        if (card && card.dataset.trialId && !card.classList.contains('future')) openTrialIntro(card.dataset.trialId);
      });
    }
    var iv = byId('trialIntroView');
    if (iv) {
      iv.addEventListener('click', function (e) {
        if (!trialIntroOpen) return;
        if (e.target.closest && e.target.closest('#v25TrialIntroBack')) { e.stopPropagation(); closeTrialIntro(); return; }
        if (introTrialId) startTrial(introTrialId, { skipIntro: true });
      });
    }
    var cv = byId('v25Ceremony');
    if (cv) {
      cv.addEventListener('click', function (e) {
        if (e.target === cv || (e.target.closest && e.target.closest('#v25HallDismiss'))) dismissCeremony();
      });
    }
    document.addEventListener('keydown', onKeydownCapture, true);
    document.addEventListener('click', onGlobalClickCapture, true);
    // 语言切换时重绘动态内容（V25 动态节点直接输出双语，不依赖 observer 二次翻译）
    if (typeof MutationObserver !== 'undefined') {
      var obs = new MutationObserver(function () {
        var en = isEn();
        if (en === lastEn) return;
        lastEn = en;
        if (galleryOpen) renderGallery();
        if (hallOpen) renderTrialHall();
        if (trialIntroOpen && introTrialId) renderTrialIntro();
        if (trialResultActive && byId('result') && byId('result').classList.contains('show')) renderTrialResult();
        syncTitleChipsDOM();
      });
      obs.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    }
  }

  function onKeydownCapture(e) {
    var key = e.key;
    var isEsc = key === 'Escape' || key === 'Esc';
    var isActivate = key === 'Enter' || key === ' ' || e.code === 'Space' || e.code === 'Enter';
    if (ceremonyOpen) {
      if (isEsc || isActivate) { e.preventDefault(); e.stopPropagation(); dismissCeremony(); }
      return;
    }
    if (trialIntroOpen) {
      if (isEsc) { e.preventDefault(); e.stopPropagation(); closeTrialIntro(); }
      else if (isActivate) { e.preventDefault(); e.stopPropagation(); if (introTrialId) startTrial(introTrialId, { skipIntro: true }); }
      return;
    }
    if (galleryOpen) {
      if (isEsc) { e.preventDefault(); e.stopPropagation(); closeGallery(); }
      return;
    }
    if (hallOpen) {
      if (isEsc) { e.preventDefault(); e.stopPropagation(); closeTrialHall(); }
    }
  }

  function onGlobalClickCapture(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    if (trialResultActive && t.closest('#restart')) {
      e.preventDefault(); e.stopImmediatePropagation();
      returnToTrialHallFromResult();
      return;
    }
    if (trialResultActive && t.closest('#v25TrialRetry')) {
      e.preventDefault(); e.stopImmediatePropagation();
      var id = trialResultState ? trialResultState.id : null;
      trialResultActive = false; trialResultState = null;
      if (id) startTrial(id, { skipIntro: true });
    }
  }

  /* ---------- 收藏馆渲染 ---------- */
  function collectIconSvg(series, id) {
    var art = root.V32IconArt;
    return (art && typeof art.collect === 'function') ? art.collect(series, id) : '';
  }
  function previewHTML(series, it, locked) {
    if (series === 'back') {
      var bIcon = collectIconSvg('back', it.id);
      return '<span class="v25-back" data-skin="' + it.id + '" aria-hidden="true"><span class="v25-back-emblem' + (bIcon ? ' v32-art-icon' : '') + '">' + (bIcon || it.glyph) + '</span></span>';
    }
    if (series === 'badge') {
      var mIcon = collectIconSvg('badge', it.id);
      return '<span class="v25-badge-medal' + (mIcon ? ' v32-art-icon' : '') + '" aria-hidden="true">' + (mIcon || it.glyph) + '</span>';
    }
    if (series === 'title') {
      var tk = it.id.replace(/^title_/, '');
      return '<span class="v25-title-sample t-' + tk + '" aria-hidden="true">' + esc(tr(it.name, it.nameEn)) + '</span>';
    }
    var fk = it.id.replace(/^frame_/, '');
    return '<span class="v25-frame-sample" data-frame="' + fk + '" aria-hidden="true"><img src="assets/knight.png" alt=""></span>';
  }

  function renderGallery() {
    if (!ensureDOM()) return;
    syncProfile();
    var p = profileCache;
    var total = totalCollectibles(), n = unlockedCount(p);
    var titleEl = byId('galleryTitle'); if (titleEl) titleEl.textContent = tr('收 藏 馆', 'GALLERY');
    var gv = byId('galleryView'); if (gv) gv.setAttribute('aria-label', tr('收藏馆', 'Gallery'));
    var cnt = byId('galleryCount'); if (cnt) cnt.textContent = tr('已解锁 ' + n + ' / ' + total, 'Unlocked ' + n + ' / ' + total);
    var closeBtn = byId('galleryClose'); if (closeBtn) { closeBtn.textContent = tr('关闭', 'Close'); closeBtn.setAttribute('aria-label', tr('关闭收藏馆', 'Close Gallery')); }
    var tabsEl = byId('galleryTabs');
    if (tabsEl) {
      tabsEl.setAttribute('aria-label', tr('收藏分类', 'Collection Categories'));
      tabsEl.innerHTML = SERIES.map(function (s) {
        var meta = SERIES_META[s];
        var list = COLLECT[s];
        var got = list.filter(function (it) { return p.unlocked[s].indexOf(it.id) >= 0; }).length;
        var on = galleryTab === s;
        return '<button type="button" role="tab" aria-selected="' + (on ? 'true' : 'false') + '" class="v25-gtab' + (on ? ' on' : '') + '" data-v25-gtab="' + s + '">' +
          esc(tr(meta.zh, meta.en)) + ' <span class="v25-gtab-count">' + got + '/' + list.length + '</span></button>';
      }).join('');
    }
    var eqEl = byId('galleryEquipped');
    if (eqEl) {
      var b = itemById('back', p.equipped.back) || COLLECT.back[0];
      var f = p.equipped.frame ? itemById('frame', p.equipped.frame) : null;
      var ti = p.equipped.title ? itemById('title', p.equipped.title) : null;
      eqEl.innerHTML = tr('当前外观：', 'Equipped: ') +
        '<b>' + esc(tr('牌背·' + b.short, 'Card Back · ' + b.shortEn)) + '</b> · ' +
        '<b>' + esc(f ? tr('头像框·' + f.name, 'Frame · ' + f.nameEn) : tr('头像框·无', 'Frame · None')) + '</b> · ' +
        '<b>' + esc(ti ? tr('称号·' + ti.name, 'Title · ' + ti.nameEn) : tr('称号·无', 'Title · None')) + '</b>';
    }
    var resetBtn = byId('galleryReset');
    if (resetBtn) { resetBtn.textContent = tr('恢复默认外观', 'Restore Default Look'); resetBtn.setAttribute('aria-label', tr('恢复默认外观（默认牌背，卸下头像框与称号）', 'Restore default look (default card back, no frame or title)')); }
    var grid = byId('galleryGrid');
    if (!grid) return;
    grid.setAttribute('role', 'tabpanel');
    grid.setAttribute('aria-label', tr(SERIES_META[galleryTab].zh, SERIES_META[galleryTab].en));
    var list = COLLECT[galleryTab] || [];
    grid.innerHTML = list.map(function (it, i) {
      var unlocked = p.unlocked[galleryTab].indexOf(it.id) >= 0;
      var canEquip = (galleryTab === 'back' || galleryTab === 'frame' || galleryTab === 'title') && unlocked;
      var equipped = canEquip && p.equipped[galleryTab] === it.id;
      var name = tr(it.name, it.nameEn);
      var src = tr(it.sourceZh, it.sourceEn);
      var cls = 'v25-collect-card ' + (unlocked ? 'unlocked' : 'locked') + (equipped ? ' equipped' : '');
      var btn;
      if (galleryTab === 'badge') {
        btn = '<span class="v25-equip-btn' + (unlocked ? ' is-on' : '') + '" style="text-align:center">' + esc(unlocked ? tr('已收集', 'Collected') : tr('未解锁', 'Locked')) + '</span>';
      } else if (!unlocked) {
        btn = '<button type="button" class="v25-equip-btn" disabled aria-label="' + esc(name + ' · ' + tr('未解锁', 'Locked')) + '">' + esc(tr('未解锁', 'Locked')) + '</button>';
      } else if (equipped) {
        btn = '<button type="button" class="v25-equip-btn is-on" disabled aria-pressed="true" aria-label="' + esc(name + ' · ' + tr('已装备', 'Equipped')) + '">' + esc(tr('已装备', 'Equipped')) + '</button>';
      } else {
        btn = '<button type="button" class="v25-equip-btn" data-v25-equip="' + galleryTab + '" data-id="' + it.id + '" aria-label="' + esc(tr('装备', 'Equip') + ' ' + name) + '">' + esc(tr('装备', 'Equip')) + '</button>';
      }
      return '<article class="' + cls + '" data-series="' + galleryTab + '" data-id="' + it.id + '" style="--i:' + i + '">' +
        '<div class="v25-preview">' + previewHTML(galleryTab, it, !unlocked) + '</div>' +
        '<div class="v25-collect-info"><b class="v25-collect-name">' + esc(name) + '</b>' +
        '<span class="v25-collect-src">' + esc((unlocked ? tr('来源：', 'Source: ') : tr('解锁条件：', 'Unlock: ')) + src) + '</span></div>' +
        btn + '</article>';
    }).join('');
  }

  function openGallery(tab) {
    if (!ensureDOM()) return false;
    syncProfile();
    galleryTab = (tab && COLLECT[tab]) ? tab : (galleryTab || 'back');
    var ceremony = consumeCeremony();
    galleryOpen = true;
    renderGallery();
    var el = byId('galleryView');
    if (el) el.classList.add('show');
    if (ceremony) showCeremony(ceremony);
    return true;
  }
  function closeGallery() {
    galleryOpen = false;
    var el = byId('galleryView'); if (el) el.classList.remove('show');
    return true;
  }
  function equipItem(series, id) {
    if (series !== 'back' && series !== 'frame' && series !== 'title') return false;
    syncProfile();
    if (profileCache.unlocked[series].indexOf(id) < 0) return false;
    profileCache.equipped[series] = id;
    saveProfile(profileCache);
    applyProfileToDOM();
    renderGallery();
    if (galleryOpen && !prefersStatic()) {
      var backEl = document.querySelector('#galleryGrid .v25-collect-card[data-id="' + id + '"] .v25-back');
      if (backEl) { backEl.classList.remove('v25-flip'); void backEl.offsetWidth; backEl.classList.add('v25-flip'); }
    }
    if (typeof Sound !== 'undefined' && Sound.tone && typeof animLevel !== 'undefined' && animLevel !== 'off') { try { Sound.tone(680, 0.06, 'triangle', 0.025); } catch (e) { /* ignore */ } }
    return true;
  }
  function resetEquipped() {
    syncProfile();
    profileCache.equipped = { back: 'default', frame: '', title: '' };
    saveProfile(profileCache);
    applyProfileToDOM();
    if (galleryOpen) renderGallery();
    if (typeof Sound !== 'undefined' && Sound.tone && typeof animLevel !== 'undefined' && animLevel !== 'off') { try { Sound.tone(420, 0.07, 'triangle', 0.025); } catch (e) { /* ignore */ } }
    return true;
  }

  /* ---------- 殿堂礼赞 ---------- */
  function ceremonyText(series) {
    if (series === 'back') return { glyph: '♛', title: tr('殿堂礼赞 · 牌背集齐', 'HALL SALUTE · ALL CARD BACKS'), line: tr('五款牌背已全部收入收藏馆。余烬为你点亮殿堂光柱。', 'All five card backs are now in your gallery. The embers raise a pillar of light in your honor.') };
    if (series === 'badge') return { glyph: '🏆', title: tr('殿堂礼赞 · 徽章集齐', 'HALL SALUTE · ALL BADGES'), line: tr('六枚徽章已全部收入收藏馆。你的征程被永久铭记。', 'All six badges are now in your gallery. Your journey is remembered.') };
    if (series === 'title') return { glyph: '✦', title: tr('殿堂礼赞 · 称号集齐', 'HALL SALUTE · ALL TITLES'), line: tr('三款称号已全部收入收藏馆。永夜将传颂你的名字。', 'All three titles are now in your gallery. The night will speak your name.') };
    return { glyph: '🌙', title: tr('殿堂礼赞 · 头像框集齐', 'HALL SALUTE · ALL AVATAR FRAMES'), line: tr('三款头像框已全部收入收藏馆。余烬围绕你的肖像。', 'All three avatar frames are now in your gallery. Embers crown your portrait.') };
  }
  function showCeremony(series) {
    if (!ensureDOM()) return false;
    if (SERIES.indexOf(series) < 0) series = 'back';
    var txt = ceremonyText(series);
    var bg = byId('v25CeremonyBg'), card = byId('v25CeremonyCard'), el = byId('v25Ceremony');
    if (!bg || !card || !el) return false;
    var staticMode = prefersStatic();
    var pillars = '', parts = '';
    var lefts = [8, 20, 32, 44, 56, 68, 80, 92];
    if (!staticMode) {
      pillars = lefts.map(function (x, i) { return '<span class="v25-pillar" style="left:' + x + '%;animation-delay:' + (i * 70) + 'ms"></span>'; }).join('');
      for (var i = 0; i < 18; i++) {
        var l = (i * 37 + 11) % 100;
        var d = (i * 137) % 900;
        var dur = 1250 + ((i * 173) % 700);
        parts += '<span class="v25-particle" style="left:' + l + '%;animation-delay:' + d + 'ms;animation-duration:' + dur + 'ms"></span>';
      }
    }
    bg.innerHTML = pillars + parts;
    card.innerHTML = '<div class="v25-ceremony-glyph" aria-hidden="true">' + txt.glyph + '</div>' +
      '<h2 id="v25CeremonyTitle">' + esc(txt.title) + '</h2>' +
      '<p>' + esc(txt.line) + '</p>' +
      '<button type="button" class="v25-intro-btn" id="v25HallDismiss">' + esc(tr('继续', 'Continue')) + '</button>';
    el.classList.toggle('is-static', staticMode);
    el.classList.add('show');
    el.setAttribute('aria-label', tr('殿堂礼赞', 'Hall Salute'));
    ceremonyOpen = true;
    clearTimeout(ceremonyTimer);
    if (!staticMode) ceremonyTimer = setTimeout(dismissCeremony, 2300);
    return true;
  }
  function dismissCeremony() {
    clearTimeout(ceremonyTimer); ceremonyTimer = null;
    ceremonyOpen = false;
    var el = byId('v25Ceremony'); if (el) el.classList.remove('show');
    return true;
  }

  /* ---------- 试炼大厅渲染 ---------- */
  function modListHTML(def, cls) {
    return '<ul class="' + cls + '">' + def.mods.map(function (id) {
      var m = TRIAL_MODS[id];
      if (!m) return '';
      return '<li><span class="mod-glyph" aria-hidden="true">' + m.glyph + '</span><span><b>' + esc(tr(m.name, m.nameEn)) + '</b><em>' + esc(tr(m.desc, m.descEn)) + '</em></span></li>';
    }).join('') + '</ul>';
  }
  function charName(def) {
    var c = RULES.getCharacter(def.charId);
    return tr(c.short, CHARACTER_EN[def.charId] || c.short);
  }
  function trialCardHTML(def, tdata, idx) {
    var rec = tdata.records[def.id] || null;
    var cleared = !!(rec && rec.cleared);
    var unlocked = isTrialUnlocked(def.id, tdata);
    var prev = previousTrial(def.id);
    var bestHtml;
    if (!unlocked && prev) {
      bestHtml = '<span class="v25-lock-txt">' + esc(tr('通关「' + prev.name + '」后解锁', 'Clear "' + prev.nameEn + '" to unlock')) + '</span>';
    } else if (cleared) {
      bestHtml = esc(tr('最佳：', 'Best: ')) + '<b>' + (rec.bestTurns != null ? rec.bestTurns : '—') + '</b> ' + esc(tr('回合', 'turns')) +
        ' · <b>' + formatTime(rec.bestTimeMs) + '</b> · ' + esc(tr('最高伤害', 'Best DMG')) + ' <b>' + (rec.bestDmg || 0) + '</b>' +
        ' · ' + esc(tr('通关', 'clears')) + ' <b>' + (rec.clears || 0) + '</b>';
    } else {
      bestHtml = esc(tr('尚未通关 · 固定种子 #' + def.seed, 'Not cleared yet · Seed #' + def.seed));
    }
    var btn = unlocked
      ? '<button type="button" class="v25-trial-btn" data-trial-start="' + def.id + '" aria-label="' + esc((cleared ? tr('再次挑战', 'Retry') : tr('进入试炼', 'Enter Trial')) + ' ' + tr(def.name, def.nameEn)) + '">' + esc(cleared ? tr('再次挑战', 'Retry') : tr('进入试炼', 'Enter Trial')) + '</button>'
      : '<button type="button" class="v25-trial-btn" disabled>' + esc(tr('未解锁', 'Locked')) + '</button>';
    return '<article class="v25-trial-card ' + (unlocked ? 'unlocked' : 'locked') + (cleared ? ' cleared' : '') + '" data-trial-id="' + def.id + '" style="--i:' + idx + '">' +
      (cleared ? '<span class="v25-trial-seal">' + esc(tr('已通关', 'CLEARED')) + '</span>' : '') +
      '<div class="v25-trial-head">' +
        '<span class="v25-trial-sigil" aria-hidden="true">' + def.glyph + '</span>' +
        '<div class="v25-trial-title"><b>' + esc(tr(def.name, def.nameEn)) + '</b>' +
          '<small>' + esc(charName(def)) + ' · ' + esc(tr('固定种子 #' + def.seed + ' · 共 ' + def.battles.length + ' 战', 'Seed #' + def.seed + ' · ' + def.battles.length + ' battles')) + '</small></div>' +
        '<span class="v25-trial-diff" data-diff="' + def.diffKey + '">' + esc(tr(def.diff, def.diffEn)) + '</span>' +
      '</div>' +
      '<div class="v25-trial-title"><small>' + esc(tr(def.subtitle, def.subtitleEn)) + '</small></div>' +
      modListHTML(def, 'v25-trial-rules') +
      '<div class="v25-trial-foot"><span class="v25-trial-best">' + bestHtml + '</span>' + btn + '</div>' +
      '</article>';
  }
  function futureCardHTML(f, idx) {
    return '<article class="v25-trial-card future locked" style="--i:' + idx + '">' +
      '<div class="v25-trial-head"><span class="v25-trial-sigil" aria-hidden="true">' + f.glyph + '</span>' +
        '<div class="v25-trial-title"><b>' + esc(tr(f.name, f.nameEn)) + '</b><small>' + esc(tr(f.desc, f.descEn)) + '</small></div>' +
        '<span class="v25-trial-diff">' + esc(tr('后续', 'Later')) + '</span></div>' +
      '<div class="v25-trial-foot"><span class="v25-trial-best"><span class="v25-lock-txt">' + esc(tr('后续版本开放 · 当前开放 5 关', 'Coming in a later version · Five trials available now')) + '</span></span>' +
        '<button type="button" class="v25-trial-btn" disabled>' + esc(tr('后续开启', 'Coming Soon')) + '</button></div>' +
      '</article>';
  }
  function renderTrialHall() {
    if (!ensureDOM()) return;
    var tdata = loadTrials();
    var clearedN = TRIALS.filter(function (d) { return tdata.records[d.id] && tdata.records[d.id].cleared; }).length;
    var titleEl = byId('trialHallTitle'); if (titleEl) titleEl.textContent = tr('试 炼 大 厅', 'TRIAL HALL');
    var hv = byId('trialHallView'); if (hv) hv.setAttribute('aria-label', tr('试炼大厅', 'Trial Hall'));
    var cnt = byId('trialHallCount'); if (cnt) cnt.textContent = tr('已通关 ' + clearedN + ' / ' + TRIALS.length, 'Cleared ' + clearedN + ' / ' + TRIALS.length);
    var closeBtn = byId('trialHallClose'); if (closeBtn) { closeBtn.textContent = tr('关闭', 'Close'); closeBtn.setAttribute('aria-label', tr('关闭试炼大厅', 'Close Trial Hall')); }
    var sub = byId('trialHallSub');
    if (sub) sub.textContent = tr('固定种子与固定规则组合的独立挑战。试炼不写入标准胜场，不解锁 A0–A5 进阶，也不进入标准历史与成就；最佳回合、用时与最高伤害单独记录。',
      'Standalone challenges with fixed seeds and rule modifiers. Trials never write standard wins, never unlock Ascension A0–A5, and stay out of standard history and achievements; best turns, time and damage are tracked separately.');
    var body = byId('trialHallBody');
    if (!body) return;
    var html = '', idx = 0;
    var futureGroup = TRIAL_GROUPS.filter(function (g) { return g.key === 'future'; })[0] || { zh: '后续试炼', en: 'Coming Later' };
    // v3.1 #17（P2-03③）：5 关正式试炼统一横排一屏（不再按难度分组各占一行）；后续占位折叠在底部
    html += '<div class="v25-trial-group v25-trial-group-main">' + esc(tr('正式试炼 · 固定种子 5 关', 'Official Trials · 5 fixed-seed challenges')) + '</div>' +
      '<div class="v25-trial-grid v25-trial-grid-main">' + TRIALS.map(function (d) { return trialCardHTML(d, tdata, idx++); }).join('') + '</div>';
    html += '<details class="v25-trial-more"><summary class="v25-trial-more-sum"><span>' + esc(tr(futureGroup.zh, futureGroup.en)) + '</span><em>' + FUTURE_TRIALS.length + '</em></summary><div class="v25-trial-future-grid">' +
      FUTURE_TRIALS.map(function (f) { return futureCardHTML(f, idx++); }).join('') + '</div></details>';
    body.innerHTML = html;
  }
  function openTrialHall() {
    if (!ensureDOM()) return false;
    hallOpen = true;
    renderTrialHall();
    var el = byId('trialHallView'); if (el) el.classList.add('show');
    return true;
  }
  function closeTrialHall() {
    hallOpen = false;
    var el = byId('trialHallView'); if (el) el.classList.remove('show');
    return true;
  }

  /* ---------- 开局题字 ---------- */
  function clearIntroTimer() { clearTimeout(introTimer); introTimer = null; }
  function renderTrialIntro() {
    if (!introTrialId) return;
    var def = getTrial(introTrialId); if (!def) return;
    var tdata = loadTrials();
    var rec = tdata.records[def.id] || null;
    var el = byId('trialIntroView'); if (!el) return;
    el.setAttribute('aria-label', tr('试炼开局题字：' + def.name, 'Trial intro: ' + def.nameEn));
    var best = rec && rec.cleared
      ? esc(tr('最佳记录：', 'Best record: ')) + '<b>' + (rec.bestTurns != null ? rec.bestTurns : '—') + '</b> ' + esc(tr('回合', 'turns')) + ' · <b>' + formatTime(rec.bestTimeMs) + '</b> · ' + esc(tr('最高伤害', 'Best DMG')) + ' <b>' + (rec.bestDmg || 0) + '</b>'
      : esc(tr('尚无通关记录 · 首通将记录最佳回合 / 用时 / 最高伤害', 'No clear yet · first clear sets best turns, time and damage'));
    var hint = prefersStatic()
      ? esc(tr('动画已关闭：点击「开始试炼」或按 Enter / 空格开始 · Esc 返回', 'Animations off: press Start Trial or Enter / Space to begin · Esc to go back'))
      : esc(tr('1.2 秒后自动开始 · 点击任意处 / 按 Enter 立即开始 · Esc 返回', 'Auto-starts in 1.2s · click anywhere / press Enter to start now · Esc to go back'));
    el.innerHTML = '<div class="v25-intro-card" id="v25IntroCard">' +
      '<div class="v25-intro-sigil" aria-hidden="true">' + def.glyph + '</div>' +
      '<h2 id="v25IntroTitle">' + esc(tr(def.name, def.nameEn)) + '</h2>' +
      '<p class="v25-intro-sub">' + esc(tr(def.subtitle, def.subtitleEn)) + ' · ' + esc(charName(def)) + '</p>' +
      modListHTML(def, 'v25-intro-rules') +
      '<p class="v25-intro-best">' + esc(tr('固定种子 #' + def.seed + ' · 共 ' + def.battles.length + ' 战', 'Fixed seed #' + def.seed + ' · ' + def.battles.length + ' battles')) + ' · ' + best + '</p>' +
      '<div class="v25-intro-btns"><button type="button" class="v25-intro-btn" id="v25TrialIntroStart">' + esc(tr('开始试炼', 'Start Trial')) + '</button>' +
      '<button type="button" class="v25-intro-btn secondary" id="v25TrialIntroBack">' + esc(tr('返回大厅', 'Back to Hall')) + '</button></div>' +
      '<p class="v25-intro-hint">' + hint + '</p></div>';
  }
  function openTrialIntro(id, opts) {
    if (!ensureDOM()) return false;
    var def = getTrial(id); if (!def) return false;
    var tdata = loadTrials();
    if (!isTrialUnlocked(id, tdata)) return false;
    var o = (opts && typeof opts === 'object') ? opts : { hold: !!opts };
    clearIntroTimer();
    introTrialId = id; trialIntroOpen = true; introFromHall = hallOpen;
    renderTrialIntro();
    var el = byId('trialIntroView'); if (el) el.classList.add('show');
    if (!o.hold && !prefersStatic()) {
      introTimer = setTimeout(function () {
        if (trialIntroOpen && introTrialId === id) startTrial(id, { skipIntro: true });
      }, 1200);
    }
    return true;
  }
  function closeTrialIntro() {
    clearIntroTimer();
    trialIntroOpen = false;
    var el = byId('trialIntroView'); if (el) el.classList.remove('show');
    var id = introTrialId; introTrialId = null;
    if (!introFromHall && id) openTrialHall();
    else if (hallOpen) renderTrialHall();
    return true;
  }

  /* =========================================================
     7. 试炼流程：复用 newBattle / endBattle / showResult
     ========================================================= */
  function buildTrialDeck(def) {
    var ch = RULES.getCharacter(def.charId);
    var list = (Array.isArray(def.deck) && def.deck.length ? def.deck : ch.deck).slice();
    var ups = {};
    (def.upgrades || []).forEach(function (id) { ups[id] = (ups[id] || 0) + 1; });
    return list.map(function (id, i) {
      var inst = { uid: id + '_trial' + i, id: id };
      if (ups[id] > 0) { inst.upgraded = true; ups[id] -= 1; }
      return inst;
    });
  }
  function clearTrialViewFlags() {
    clearIntroTimer();
    trialIntroOpen = false; introTrialId = null;
    galleryOpen = false; hallOpen = false; ceremonyOpen = false; clearTimeout(ceremonyTimer);
    ['galleryView', 'trialHallView', 'trialIntroView', 'v25Ceremony'].forEach(function (id) { var el = byId(id); if (el) el.classList.remove('show'); });
  }
  function startTrial(id, opts) {
    var def = getTrial(id); if (!def) return false;
    var tdata = loadTrials();
    if (!isTrialUnlocked(id, tdata)) return false;
    clearTrialViewFlags();
    var run = RULES.makeRun(def.seed, def.charId, 0);
    run.deck = buildTrialDeck(def);
    run.relics = [];
    run.potions = [];
    run.gold = 0;
    run.chapter = 1; run.floor = 0; run.ascension = 0;
    if (def.hp > 0) { run.maxHp = def.hp; run.hp = def.hp; } else { run.hp = run.maxHp; }
    run.startedAt = Date.now();
    run.picks = [];
    run.stats = { turns: 0, dmgDealt: 0, maxHit: 0, kills: 0, maxBattleKills: 0, guardKills: 0, potionsUsed: 0 };
    run.battlesWon = 0;
    run.trial = {
      id: def.id, name: def.name, nameEn: def.nameEn,
      index: 0, battleCount: def.battles.length,
      startedAt: Date.now(), elapsedMs: 0, healBetween: def.heal || 0,
      mods: def.mods.slice(), blessing: def.mods.indexOf('opening_blessing') >= 0,
      lastResult: '', newRecord: {}, best: null, failedBattle: 0
    };
    Run = run;
    if (typeof S !== 'undefined') S = null;
    if (document.body) document.body.dataset.trial = '1';
    trialResultActive = false; trialResultState = null;
    restoreRestartLabel();
    if (window.V24 && typeof window.V24.beginRun === 'function') window.V24.beginRun(Run);
    if (typeof hideTitleScreen === 'function') hideTitleScreen();
    if (typeof hideSavePrompt === 'function') hideSavePrompt();
    if (typeof closeAllMetaViews === 'function') closeAllMetaViews();
    if (typeof v21ScreenTransition === 'function') v21ScreenTransition('battle');
    return launchTrialBattle();
  }
  function launchTrialBattle() {
    if (typeof Run === 'undefined' || !Run || !Run.trial) return false;
    var def = getTrial(Run.trial.id); if (!def) return false;
    var t = Run.trial;
    var b = def.battles[t.index];
    if (!b) return false;
    var enc = { enemyId: b.enemyId, floor: 0, hpMult: b.hpMult, atkBonus: b.atkBonus || 0, kind: b.kind || 'normal' };
    if (b.pack) enc.pack = b.pack;
    if (b.summon) enc.summon = b.summon;
    var seed = (def.seed + 7919 * (t.index + 1)) >>> 0;
    newBattle({ seed: seed, enemyId: b.enemyId, encounter: enc, run: Run, ascension: 0 });
    if (t.blessing && typeof S !== 'undefined' && S && S.player) {
      S.player.status.strength += 2;
      S.player.block = (S.player.block || 0) + 6;
      if (typeof UI !== 'undefined' && UI.renderPanels) UI.renderPanels();
    }
    return true;
  }
  /** endBattle 钩子：返回 true 表示试炼已接管本场结算（不进入标准奖励 / 金币 / 幕间流程） */
  function onBattleEnd(runArg, stateArg, result) {
    if (!runArg || !runArg.trial) return false;
    var t = runArg.trial;
    var def = getTrial(t.id);
    if (!def || !stateArg) return false;
    var sst = stateArg.stats || {};
    var rs = runArg.stats || (runArg.stats = { turns: 0, dmgDealt: 0, maxHit: 0 });
    rs.turns = (rs.turns || 0) + (sst.turns || 0);
    rs.dmgDealt = (rs.dmgDealt || 0) + (sst.dmgDealt || 0);
    rs.maxHit = Math.max(rs.maxHit || 0, sst.maxHit || 0);
    rs.kills = (rs.kills || 0) + (sst.kills || 0);
    rs.maxBattleKills = Math.max(rs.maxBattleKills || 0, sst.maxBattleKills || sst.kills || 0);
    rs.guardKills = (rs.guardKills || 0) + (sst.guardKills || 0);
    rs.potionsUsed = (rs.potionsUsed || 0) + (sst.potionsUsed || 0);
    runArg.hp = Math.max(0, (stateArg.player && stateArg.player.hp) || 0);
    if (result === 'win') {
      runArg.battlesWon = (runArg.battlesWon || 0) + 1;
      if (t.index + 1 < t.battleCount) {
        if (t.healBetween > 0) runArg.hp = Math.min(runArg.maxHp, runArg.hp + t.healBetween);
        t.index += 1;
        if (typeof UI !== 'undefined' && UI.renderRunHud) UI.renderRunHud();
        var runRef = runArg, ep = (typeof battleEpoch !== 'undefined') ? battleEpoch : 0, targetIdx = t.index, tid = t.id;
        setTimeout(function () {
          if (typeof Run === 'undefined' || Run !== runRef || !Run.trial || Run.trial.id !== tid || Run.trial.index !== targetIdx) return;
          if (typeof battleEpoch !== 'undefined' && battleEpoch !== ep) return;
          launchTrialBattle();
        }, prefersStatic() ? 0 : 430);
        return true;
      }
      t.lastResult = 'win';
      t.elapsedMs = Math.max(0, Date.now() - t.startedAt);
      var rw = applyTrialWin(loadTrials(), def.id, { turns: rs.turns, dmg: rs.dmgDealt, timeMs: t.elapsedMs, at: Date.now() });
      saveTrials(rw.data);
      t.best = clone(rw.record);
      t.newRecord = rw.newRecord;
      if (typeof UI !== 'undefined' && UI.renderRunHud) UI.renderRunHud();
      showResult('win');
      return true;
    }
    t.lastResult = 'lose';
    t.failedBattle = (t.index | 0) + 1;
    t.elapsedMs = Math.max(0, Date.now() - t.startedAt);
    var rl = applyTrialLose(loadTrials(), def.id, { at: Date.now() });
    saveTrials(rl.data);
    t.best = clone(rl.record);
    t.newRecord = rl.newRecord;
    if (typeof UI !== 'undefined' && UI.renderRunHud) UI.renderRunHud();
    showResult('lose');
    return true;
  }

  /** showResult 钩子：试炼专属结算（不写 Records / Daily / Achievements / History，也不 clearSave） */
  function onResult(runArg, result, stArg) {
    if (!runArg || !runArg.trial) return false;
    var def = getTrial(runArg.trial.id);
    if (!def) return false;
    var tdata = loadTrials();
    var rec = tdata.records[def.id] || runArg.trial.best || null;
    trialResultState = {
      id: def.id, result: result === 'win' ? 'win' : 'lose',
      newRecord: clone(runArg.trial.newRecord || {}),
      best: rec ? clone(rec) : null,
      turns: (runArg.stats && runArg.stats.turns) || 0,
      dmg: (runArg.stats && runArg.stats.dmgDealt) || 0,
      timeMs: runArg.trial.elapsedMs || 0,
      failedBattle: runArg.trial.failedBattle || (runArg.trial.index | 0) + 1,
      totalBattles: def.battles.length,
      seed: def.seed
    };
    trialResultActive = true;
    renderTrialResult();
    return true;
  }
  function recItemHTML(label, value, isNew) {
    return '<span class="v25-result-record-item">' + esc(label) + ' <b>' + esc(String(value)) + '</b>' + (isNew ? '<span class="v25-new-badge">' + esc(tr('NEW', 'NEW')) + '</span>' : '') + '</span>';
  }
  function renderTrialResult() {
    if (!trialResultState) return;
    var s = trialResultState;
    var def = getTrial(s.id); if (!def) return;
    var win = s.result === 'win';
    var nr = s.newRecord || {};
    var rec = s.best || null;
    var titleEl = byId('resultTitle');
    if (titleEl) titleEl.textContent = win ? tr('试 炼 通 关', 'TRIAL CLEARED') : tr('试 炼 失 败', 'TRIAL FAILED');
    var textEl = byId('resultText');
    if (textEl) {
      textEl.textContent = win
        ? tr('你以 ' + s.turns + ' 回合通过「' + def.name + '」，最高伤害 ' + s.dmg + '。试炼不计入标准胜场、进阶解锁与标准历史。',
          'Cleared "' + def.nameEn + '" in ' + s.turns + ' turns with ' + s.dmg + ' damage. Trials never affect standard wins, Ascension unlocks or standard history.')
        : tr('止步于「' + def.name + '」第 ' + s.failedBattle + ' / ' + s.totalBattles + ' 战。可重试本试炼或返回大厅；试炼不会写入标准战绩。',
          'Fell in battle ' + s.failedBattle + ' / ' + s.totalBattles + ' of "' + def.nameEn + '". Retry or return to the hall; standard records stay untouched.');
    }
    var cardBox = byId('resultCard'); if (cardBox) cardBox.classList.toggle('lose', !win);
    var res = byId('result'); if (res) { res.classList.toggle('win', win); res.classList.toggle('lose', !win); }
    var ratingBox = byId('resultRating');
    if (ratingBox) {
      ratingBox.className = 'result-rating v25-trial-crest rating-' + (win ? 'S' : 'C') + (win ? ' crest-stamp' : ' lose');
      ratingBox.innerHTML = '<span class="rating-ring" aria-hidden="true"></span><b class="rating-letter">' + (win ? '✦' : '✧') + '</b><span class="rating-label">' + esc(win ? tr('试炼完成', 'Trial Cleared') : tr('试炼未竟', 'Trial Failed')) + '</span>';
      ratingBox.setAttribute('aria-label', win ? tr('试炼通关纹章', 'Trial clear crest') : tr('试炼失败纹章', 'Trial failed crest'));
    }
    var dailyBox = byId('resultDaily');
    if (dailyBox) {
      dailyBox.hidden = false;
      dailyBox.innerHTML = '<span class="v25-result-badge-row"><span class="v25-result-badge">' + esc(tr('试炼', 'TRIAL')) + '</span><span>' + esc(tr(def.name, def.nameEn)) + ' · ' + esc(charName(def)) + '</span></span>';
    }
    var recEl = byId('resultRecords');
    if (recEl) {
      if (win) {
        recEl.innerHTML = '<div class="v25-result-record"><div class="v25-result-record-head"><span>' + esc(tr('试炼最佳记录', 'Trial Best Record')) + '</span>' +
          (nr.first ? '<span class="v25-new-badge">' + esc(tr('首次通关', 'FIRST CLEAR')) + '</span>' : '') + '</div>' +
          '<div class="v25-result-record-grid">' +
            recItemHTML(tr('最佳回合', 'Best Turns'), rec && rec.bestTurns != null ? rec.bestTurns : '—', !!nr.turns) +
            recItemHTML(tr('最佳用时', 'Best Time'), rec ? formatTime(rec.bestTimeMs) : '—', !!nr.time) +
            recItemHTML(tr('最高伤害', 'Best DMG'), rec ? (rec.bestDmg || 0) : 0, !!nr.dmg) +
          '</div>' +
          '<div class="v25-result-best-note">' + esc(tr('本场：' + s.turns + ' 回合 · ' + formatTime(s.timeMs) + ' · 伤害 ' + s.dmg + '。试炼记录独立保存于 cb.trials.v1。', 'This run: ' + s.turns + ' turns · ' + formatTime(s.timeMs) + ' · ' + s.dmg + ' damage. Trial records live separately in cb.trials.v1.')) + '</div></div>';
      } else if (rec && rec.cleared) {
        recEl.innerHTML = '<div class="v25-result-record"><div class="v25-result-record-head"><span>' + esc(tr('试炼最佳记录', 'Trial Best Record')) + '</span></div>' +
          '<div class="v25-result-record-grid">' +
            recItemHTML(tr('最佳回合', 'Best Turns'), rec.bestTurns != null ? rec.bestTurns : '—', false) +
            recItemHTML(tr('最佳用时', 'Best Time'), formatTime(rec.bestTimeMs), false) +
            recItemHTML(tr('最高伤害', 'Best DMG'), rec.bestDmg || 0, false) +
          '</div><div class="v25-result-best-note">' + esc(tr('本次未能通关，最佳记录保持不变。', 'No clear this time; best records are unchanged.')) + '</div></div>';
      } else {
        recEl.innerHTML = '<div class="v25-result-record"><div class="v25-result-record-head"><span>' + esc(tr('试炼最佳记录', 'Trial Best Record')) + '</span></div>' +
          '<div class="v25-result-best-note">' + esc(tr('尚无通关记录。重试本试炼，首次通关将记录最佳回合、用时与最高伤害。', 'No clear yet. Retry this trial; your first clear sets best turns, time and damage.')) + '</div></div>';
      }
    }
    var extraEl = byId('resultExtra');
    if (extraEl) {
      var mods = def.mods.map(function (id) {
        var m = TRIAL_MODS[id]; if (!m) return '';
        return '<span class="v25-result-mod">' + m.glyph + '<b>' + esc(tr(m.name, m.nameEn)) + '</b></span>';
      }).join('');
      extraEl.innerHTML = '<div class="v25-result-mods">' + mods + '</div>' +
        '<div class="v25-result-actions"><button type="button" class="v25-result-btn" id="v25TrialRetry">' + esc(tr('重试本试炼', 'Retry Trial')) + '</button></div>' +
        '<div class="v25-result-hint">' + esc(tr('固定种子 #' + def.seed + ' · 不会写入标准存档 / 历史 / 成就', 'Fixed seed #' + def.seed + ' · Never writes to standard saves, history or achievements')) + '</div>';
    }
    var rb = byId('restart');
    if (rb) { rb.textContent = tr('返回试炼大厅', 'Back to Trial Hall'); rb.dataset.v25Trial = '1'; }
  }
  function restoreRestartLabel() {
    var rb = byId('restart');
    if (rb && rb.dataset && rb.dataset.v25Trial === '1') {
      rb.textContent = tr('开启新征程', 'New Run');
      delete rb.dataset.v25Trial;
    }
  }
  function returnToTrialHallFromResult() {
    var id = trialResultState ? trialResultState.id : null;
    trialResultActive = false; trialResultState = null;
    var res = byId('result'); if (res) res.classList.remove('show');
    if (typeof S !== 'undefined') S = null;
    Run = null;
    if (typeof battleEpoch !== 'undefined') battleEpoch++;
    restoreRestartLabel();
    if (document.body) delete document.body.dataset.trial;
    if (typeof showTitleScreen === 'function') showTitleScreen();
    openTrialHall();
    return true;
  }
  function trialFinishBattle(result) {
    if (typeof S === 'undefined' || !S || S.over) return false;
    if (typeof Run === 'undefined' || !Run || !Run.trial) return false;
    if (result === 'lose') {
      S.player.hp = 0;
    } else {
      var foes = Array.isArray(S.enemies) && S.enemies.length ? S.enemies : (S.enemy ? [S.enemy] : []);
      foes.forEach(function (u) { if (u) u.hp = 0; });
    }
    if (typeof checkEnd === 'function') checkEnd();
    return true;
  }
  function onTrialExited() {
    clearTrialViewFlags();
    clearTimeout(ceremonyTimer); ceremonyOpen = false;
    trialResultActive = false; trialResultState = null;
    restoreRestartLabel();
    if (document.body) delete document.body.dataset.trial;
    applyProfileToDOM();
  }
  function closeAll() {
    closeGallery(); closeTrialHall(); closeTrialIntro(); dismissCeremony();
  }

  /* ---------- 图鉴「收藏 / 外观」扩展页签 ---------- */
  function collectionCodexEntries() {
    syncProfile();
    var p = profileCache, out = [];
    SERIES.forEach(function (s) {
      (COLLECT[s] || []).forEach(function (it) {
        var un = p.unlocked[s].indexOf(it.id) >= 0;
        var desc = tr(it.sourceZh, it.sourceEn);
        out.push({
          glyph: it.glyph,
          svg: collectIconSvg(s, it.id),
          title: tr(it.name, it.nameEn),
          sub: (un ? tr('已解锁', 'Unlocked') : tr('未解锁', 'Locked')) + ' · ' + (un ? tr('来源：', 'Source: ') : tr('解锁条件：', 'Unlock: ')) + desc
        });
      });
    });
    return out;
  }

  /* =========================================================
     8. 初始化 / 测试钩子 / 导出
     ========================================================= */
  function resetProfile() {
    safeRemove(PROFILE_KEY);
    profileCache = null;
    applyProfileToDOM();
    if (galleryOpen) renderGallery();
    return true;
  }
  function resetTrials() {
    safeRemove(TRIALS_KEY);
    if (hallOpen) renderTrialHall();
    return true;
  }
  function hooks() {
    return {
      v25OpenGallery: openGallery,
      v25CloseGallery: closeGallery,
      v25OpenTrialHall: openTrialHall,
      v25CloseTrialHall: closeTrialHall,
      v25OpenTrialIntro: openTrialIntro,
      v25StartTrial: startTrial,
      v25TrialFinishBattle: trialFinishBattle,
      v25GetProfile: function () { return clone(syncProfile()); },
      v25GetTrials: function () { return loadTrials(); },
      v25GetTrial: getTrial,
      v25TrialDefs: function () { return clone(TRIALS); },
      v25ResetProfile: resetProfile,
      v25ResetTrials: resetTrials,
      v25Equip: equipItem,
      v25ResetEquipped: resetEquipped,
      v25SyncProfile: syncProfile,
      v25ApplyProfile: applyProfileToDOM
    };
  }
  function init() {
    if (ready || typeof document === 'undefined' || !document.body) return false;
    ready = true;
    lastEn = isEn();
    ensureDOM();
    syncProfile();
    var rb = byId('restart');
    if (rb && rb.dataset && !rb.dataset.v25Trial) { /* 记录默认文案由 restoreRestartLabel 直接按语言输出 */ }
    return true;
  }

  if (typeof document !== 'undefined' && document && document.body) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
  }
  // 即使 Node 白盒测试未进入 init，也保持 titleChipHTML 可用（root 作为最小 window 兜底）
  root.V25 = {
    PROFILE_KEY: PROFILE_KEY, TRIALS_KEY: TRIALS_KEY,
    SERIES: SERIES, COLLECT: COLLECT, TRIAL_MODS: TRIAL_MODS, TRIALS: TRIALS, FUTURE_TRIALS: FUTURE_TRIALS,
    defaultProfile: defaultProfile, normalizeProfile: normalizeProfile,
    computeDerivedUnlocks: computeDerivedUnlocks, syncUnlocks: syncUnlocks,
    allSeriesUnlocked: allSeriesUnlocked, totalCollectibles: totalCollectibles, unlockedCount: unlockedCount,
    emptyTrialRecord: emptyTrialRecord, normalizeTrialRecord: normalizeTrialRecord,
    emptyTrials: emptyTrials, normalizeTrials: normalizeTrials, isTrialUnlocked: isTrialUnlocked,
    getTrial: getTrial, previousTrial: previousTrial, formatTime: formatTime,
    applyTrialWin: applyTrialWin, applyTrialLose: applyTrialLose,
    loadProfile: loadProfile, getProfile: getProfile, saveProfile: saveProfile, syncProfile: syncProfile, consumeCeremony: consumeCeremony,
    equipItem: equipItem, resetEquipped: resetEquipped, loadTrials: loadTrials, saveTrials: saveTrials,
    titleChipHTML: titleChipHTML, collectionCodexEntries: collectionCodexEntries,
    hooks: hooks, init: init,
    onBattleEnd: onBattleEnd, onResult: onResult, onTrialExited: onTrialExited, closeAll: closeAll,
    openGallery: openGallery, closeGallery: closeGallery, openTrialHall: openTrialHall, closeTrialHall: closeTrialHall,
    openTrialIntro: openTrialIntro, closeTrialIntro: closeTrialIntro, showCeremony: showCeremony, dismissCeremony: dismissCeremony,
    startTrial: startTrial, trialFinishBattle: trialFinishBattle,
    // 测试辅助：注入内存存储（Node 白盒用）
    _setStorage: function (s) { storageOverride = s || null; profileCache = null; },
    _resetCache: function () { profileCache = null; }
  };
  if (typeof module !== 'undefined' && module.exports) { module.exports = root.V25; module.exports.V25 = root.V25; }
})(typeof window !== 'undefined' ? window : this);
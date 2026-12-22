/**
 * 烬誓之旅 · 流程脚本 1/3：状态、工具、元进度、标题、退出、引导、云端与设置
 * v2.1 从 index.html 内联主脚本拆出（经典脚本，file:// 可运行）；加载顺序：meta.js → battle.js → index.html 内联启动脚本。
 */
/* =========================================================
   0. 配置与数据来源（v0.9 P4-1 拆分后入口）
   ---------------------------------------------------------
   规则、数值、敌人、卡牌、牌库、Run、奖励池：src/core/rules.js（BattleRules）
   音频合成（WebAudio，无音频文件）：      src/audio/audio.js（BattleAudio.Sound）
   面板 / 手牌 / 意图 / 奖励卡渲染：       src/ui/render.js（BattleUI）
   这里只负责：战斗状态、流程、特效、交互与输入。
   ========================================================= */
const RULES = window.BattleRules;
const Sound = window.BattleAudio.Sound;
const UI = window.BattleUI;
const CONFIG = Object.assign({}, RULES.DEFAULT_CONFIG, {
  blockClearOnTurnStart: true,
  statusDecayOnTurnEnd: true,
  customCursor: true          // 金色菱形指针，TBD-16
});
let presetKey = 'A';          // 卡牌数值预设：A（默认）/ B，TBD-05
let CARDS = RULES.buildCards(presetKey);
const DECK_LIST = RULES.DECK;

/* =========================================================
   1. 工具
   ========================================================= */
const $ = (id) => document.getElementById(id);
let battleEpoch = 0;   // v2.2：战斗代际（新开局 / 退出主界面时 +1，用于作废旧回合协程）
let exitOpen = false;  // v2.2：退出确认弹层打开时暂停战斗协程（见 sleep）
const sleep = (ms) => new Promise((resolve) => {
  // v2.4：战斗演出预设（完整 1.0× / 快速 0.6× / 极简 0）统一缩放所有演出等待
  const delay = (window.V24 && typeof window.V24.timeScale === 'function') ? window.V24.timeScale(ms) : ms;
  const tick = () => {
    if (exitOpen) { setTimeout(tick, 80); return; }
    resolve();
  };
  setTimeout(tick, delay);
});
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mulberry32 = RULES.mulberry32;

/* ---------- v2.0 R3：多敌人战斗辅助（单敌时全部等价旧逻辑） ---------- */
function enemyList(st) { return RULES.enemiesOf(st || S); }
function aliveEnemyList(st) { return RULES.aliveEnemies(st || S); }
function pickTargetEnemy(st) { return RULES.targetEnemy(st || S); }
function actorElForEnemy(unitOrUid) {
  const uid = (unitOrUid && typeof unitOrUid === 'object') ? unitOrUid.uid : unitOrUid;
  const list = S ? enemyList(S) : [];
  if (list.length <= 1) return $('enemyActor');
  const el = uid ? document.querySelector(`#stage .actor.enemy[data-uid="${uid}"]`) : null;
  return el || $('enemyActor');
}
function syncEnemyAliases() {
  if (!S) return null;
  if (!Array.isArray(S.enemies) || !S.enemies.length) S.enemies = enemyList(S).slice();
  const list = S.enemies;
  if (!list.length) return null;
  list.forEach((u, i) => {
    if (!u.uid) u.uid = 'e' + i;
    if (!u.counter) u.counter = { attack: 0, block: 0, weak: 0, summon: 0 };
  });
  let t = list.find((u) => u.uid === S.targetUid && u.hp > 0);
  if (!t) t = list.find((u) => u.hp > 0) || list[0];
  if (!t) return null;
  S.targetUid = t.uid;
  S.targetIdx = list.indexOf(t);
  S.enemy = t;
  S.enemyId = t.id;
  S.intent = t.intent || null;
  S.intentCfg = t.intentCfg || null;
  return t;
}
function setTargetEnemy(uidOrIdx) {
  if (!S || S.over) return false;
  const list = enemyList(S);
  if (!list.length) return false;
  let t = null;
  if (typeof uidOrIdx === 'number') t = list[uidOrIdx];
  else t = list.find((u) => u.uid === uidOrIdx);
  if (!t || t.hp <= 0) return false;
  S.targetUid = t.uid;
  S.targetIdx = list.indexOf(t);
  syncEnemyAliases();
  if (UI && UI.syncEnemyActors) UI.syncEnemyActors(S);
  UI.renderPanels();
  UI.renderIntent();
  UI.renderHand();
  updateDmgPreview();
  if (selectedUid) {
    const inst = S.hand.find((c) => c.uid === selectedUid);
    if (inst) updateTargetTrail(cardOf(inst));
  }
  return true;
}
/* v2.2：多敌目标循环切换（Tab / ←→；跳过已击败单位） */
function cycleTargetEnemy(dir) {
  if (!S || S.over) return false;
  const list = enemyList(S).filter((u) => u && u.hp > 0);
  if (list.length <= 1) return false;
  let i = list.findIndex((u) => u.uid === S.targetUid);
  if (i < 0) i = 0;
  const step = (dir || 1) >= 0 ? 1 : -1;
  const next = list[(i + step + list.length) % list.length];
  if (!next || next.uid === S.targetUid) return false;
  return setTargetEnemy(next.uid);
}
function syncUnitIntentValue(unit) {
  if (!unit || !unit.intent || !S) return;
  const it = unit.intent;
  const base = it.base != null ? it.base : it.value;
  it.value = it.type === 'attack' ? attackValue(base, unit, S.player) : base;
}
function initEnemyIntent(unit) {
  if (!unit) return null;
  if (!unit.intentCfg) return null;
  if (!unit.counter) unit.counter = { attack: 0, block: 0, weak: 0, summon: 0 };
  const r = RULES.nextIntent(unit.intentCfg, unit.intentStep || 0, unit.counter, rand);
  unit.intentStep = r.step;
  unit.counter = r.counters;
  r.intent.base = r.intent.value;
  unit.intent = r.intent;
  syncUnitIntentValue(unit);
  return unit.intent;
}
function advanceEnemyIntent(unit) {
  return initEnemyIntent(unit);
}

/* =========================================================
   2. 战斗与单局状态（v0.9 P2-1：Run 单局多战）
   ========================================================= */
let S = null;        // 当前战斗状态
let Run = null;      // 当前这一局：{ seed, floor, hp, maxHp, deck, gold, relics, stats, ... }
let rewards = null;  // 战后三选一候选卡 id 数组（null = 当前不在选牌）
let rand = Math.random;
const flyInSet = new Set();
let selectedUid = null;   // 点击选中的手牌（点击选牌 → 点击目标）
let resolving = false;
let deckOpen = false;     // v1.0 P2-4：牌组一览弹层是否打开
/* ---------- v1.1：P2-5 遗物 / P2-6 商店·篝火 / P2-4 删牌升级 ---------- */
let routeOpen = false;    // 兼容旧钩子：v1.3 起由 mapOpen 取代（分支地图导航）
let shop = null;          // 当前商店库存（RULES.rollShop 生成；null = 未在商店）
let camp = null;          // 当前篝火状态 { used, msg, healAmt }
let picker = null;        // 删牌 / 升级选牌弹窗 { mode: 'remove' | 'upgrade' }
let pendingRelic = null;  // 奖励页展示用（v1.3：精英胜利选完首领遗物后指向它）
let eventState = null;    // v1.2：文本事件 { id, def, done, msg, result }（null = 未在事件中）
/* ---------- v1.3：P2-7 标题 / P3-1 分支地图 / 首领遗物 / 设置面板 ---------- */
let mapOpen = false;          // 分支地图弹层是否打开
let titleOpen = false;        // 标题界面是否打开
let titleSelectedAsc = 0;     // 标题界面当前选中的难度（0..5）
let titleSelectedChar = 'knight'; // v1.4 P3-2：标题界面当前选中的角色
let titleDailyMode = false;   // v1.4 P3-4：标题界面是否处于每日挑战模式（固定种子 + 进阶 3 + 骑士）
let tutorialOpen = false;     // v1.4 P3-5：新手引导是否打开
let tutorialStep = 0;
const TUTORIAL_KEY = 'cb.tutorial.v1';
const DAILY_KEY = 'cb.daily.v1';
const TUTORIAL_STEPS = [
  { t: '欢迎来到烬誓之旅！', d: '每回合有 3 点能量，点击手牌选中（牌会抬起发金光），再点敌人或舞台即可打出。', p: '快捷键：1–9 选牌，空格 / T 结束回合，Esc 取消。' },
  { t: '看懂敌人意图', d: '敌人头顶的徽章预告它下一步行动：攻击、护甲、虚弱、召唤、治疗、影护都会直接显示数值（例如「召 2（誓影 30HP）」）。悬停或点击徽章可看完整说明。', p: '攻击牌选中时，敌人下方会显示预计伤害（含力量、虚弱、易伤与护甲吸收）。' },
  { t: '守住生命，慢慢变强', d: '护甲在回合开始时清零，敌人的护甲会累积。击败敌人后休整、拿三选一奖励，再在分支地图上选下一站。', p: '商店买卡与遗物、篝火休息或升级牌、奇遇以风险换回报——右上角随时可看牌组。' },
  { t: '药水与首领遗物', d: '战斗中点 HUD 的药水槽即可使用，药水效果各异（伤害、治疗、能量、护甲、灼痕、潮息、破夜等），以实际持有的图标与说明为准。击败首领后可从三件首领遗物中选一件，强力但带代价。', p: '设置（右上齿轮）可调三条音量、静音与动画强度；祝你在三幕征程的尽头击败无昼之王！' }
];
let settingsOpen = false;     // 设置面板是否打开
let animLevel = 'full';       // 动画强度：full / lite / off（写入 settings.anim）
let dmgMergeOn = true;        // v2.4：同目标短时间伤害数字合并（写入 settings.mergeDmg）
let langMode = 'zh';          // v1.7 R6：界面语言 zh / en（写入 settings.lang）
let colorblindMode = false;   // v1.7 R6：色盲友好配色（写入 settings.colorblind）
let uiScaleVal = 1;           // v1.7 R6：界面缩放 0.85 / 1 / 1.15（写入 settings.uiScale）
let pendingActAdvance = false; // v1.6：第一幕首领已击败，领完幕间奖励后晋级第二幕
let pendingBossRelics = null; // 待三选一的首领遗物候选 id 数组
let pendingPotion = null;     // 本场胜利掉落的药水 id（奖励页展示）
/* v2.0 R7：可选云端战绩 / 云存档 / 排行榜（默认关闭，file:// 单机自动禁用；失败静默回落本地） */
let cloudEnabled = false;
let cloudNickname = '';
let cloudBoardOpen = false;
let cloudStatusMsg = '';
let cloudDaily = null;
let launchParams = { daily: false, seed: false, applied: false };
/* v2.3：统计 / 存档槽 / 导入导出 / 成就高亮 / 余烬横幅队列 */
let statsOpen = false;
let slotsOpen = false;
let saveIOOpen = false;
let statsFilter = { mode: 'all', charId: 'all', ascension: 'all', chapter: 'all', endingId: 'all' };
let recentUnlockedAch = [];
let slotDeleteArm = 0;
let slotDeleteTimer = null;
let saveIOBackToSlots = false;
let bannerQueue = [];
let bannerActive = null;
let bannerTimer = null;
let bannerNextTimer = null;
let lastBannerClosedAt = 0;

/** 取一张牌实例实际生效的数据：未升级 = 原始卡；已升级 = upgradeCard 结果（v1.1） */
function cardOf(inst) {
  return RULES.effectiveCard(CARDS[inst.id], inst.upgraded);
}

/* ---------- v1.0 P1-4：最佳记录（localStorage 持久化，规则计算在 rules.js） ---------- */
const RECORD_KEY = 'cb.records.v1';
function loadRecords() {
  try {
    const raw = localStorage.getItem(RECORD_KEY);
    return RULES.normalizeRecords(raw ? JSON.parse(raw) : null);
  } catch (e) {
    return RULES.emptyRecords();   // 无痕模式 / 存储被禁用 / 坏 JSON：会话内仍可玩
  }
}
function saveRecords() {
  try { localStorage.setItem(RECORD_KEY, JSON.stringify(Records)); } catch (e) { /* 仅会话内生效 */ }
}
let Records = loadRecords();
/* v1.4 P3-4：每日挑战成绩（独立于 cb.records.v1，避免改动既有最佳记录结构） */
function loadDaily() {
  try { const raw = localStorage.getItem(DAILY_KEY); return raw ? RULES.normalizeDaily(JSON.parse(raw)) : RULES.normalizeDaily(null); }
  catch (e) { return RULES.normalizeDaily(null); }
}
function saveDaily() {
  try { localStorage.setItem(DAILY_KEY, JSON.stringify(Daily)); } catch (e) { /* 忽略 */ }
}
let Daily = loadDaily();
/* v1.4 P3-5：新手引导是否已读 */
function tutorialSeen() { try { return localStorage.getItem(TUTORIAL_KEY) === '1'; } catch (e) { return false; } }
function markTutorialSeen() { try { localStorage.setItem(TUTORIAL_KEY, '1'); } catch (e) { /* 忽略 */ } }

/* ---------- v1.6 R4：成就 / 历史对局（独立存储键 + 规则层清洗） ---------- */
const ACH_KEY = 'cb.ach.v1';
const HISTORY_KEY = 'cb.history.v1';
function loadAchievements() {
  try { const raw = localStorage.getItem(ACH_KEY); return raw ? RULES.normalizeAchievements(JSON.parse(raw)) : RULES.emptyAchievements(); }
  catch (e) { return RULES.emptyAchievements(); }
}
function saveAchievements() {
  try { localStorage.setItem(ACH_KEY, JSON.stringify(Achievements)); } catch (e) { /* 忽略 */ }
}
let Achievements = loadAchievements();
function loadHistory() {
  try { const raw = localStorage.getItem(HISTORY_KEY); return raw ? RULES.normalizeHistory(JSON.parse(raw)) : RULES.emptyHistory(); }
  catch (e) { return RULES.emptyHistory(); }
}
function saveHistory() {
  try { localStorage.setItem(HISTORY_KEY, JSON.stringify(History)); } catch (e) { /* 忽略 */ }
}
let History = loadHistory();
let achOpen = false, codexOpen = false, historyOpen = false, seedOpen = false, codexTab = 'cards';
function openAchievements() {
  achOpen = true; closeTitleOnlyForMeta();
  UI.renderAchievements(Achievements, Records, History, recentUnlockedAch);
  recentUnlockedAch = [];
  $('achView').classList.add('show');
  return true;
}
function closeAchievements() { achOpen = false; const el = $('achView'); if (el) el.classList.remove('show'); }
function openCodex(tab) {
  codexOpen = true; closeTitleOnlyForMeta();
  codexTab = tab || codexTab || 'cards';
  renderCodex();
  $('codexView').classList.add('show');
  return true;
}
function closeCodex() { codexOpen = false; const el = $('codexView'); if (el) el.classList.remove('show'); }
function setCodexTab(tab) {
  if (!codexOpen) return false;
  codexTab = tab;
  renderCodex();
  if (animLevel !== 'off') Sound.tone(620, 0.05, 'triangle', 0.02);
  return true;
}
function codexEntries(tab) {
  if (tab === 'cards') {
    return Object.keys(RULES.CARDS).map(function (id) {
      var c = RULES.CARDS[id];
      var item = { img: 'assets/cards/' + id + '.webp', title: c.name, sub: (c.type === 'attack' ? '攻击' : '技能') + ' · ' + c.cost + ' 费 · ' + c.tag + '｜' + c.flavor };
      if (c.nameEn && c.flavorEn) {
        item.titleEn = c.nameEn;
        item.subEn = (c.type === 'attack' ? 'Attack' : 'Skill') + ' · ' + c.cost + ' cost · ' + (c.tagEn || c.tag) + ' | ' + c.flavorEn;
      }
      return item;
    });
  }
  if (tab === 'relics') {
    var out = [];
    Object.keys(RULES.RELICS).forEach(function (id) {
      var r = RULES.RELICS[id];
      var it = { glyph: r.glyph, title: r.name, sub: '普通遗物｜' + r.desc };
      if (r.nameEn && r.descEn) { it.titleEn = r.nameEn; it.subEn = 'Common Relic | ' + r.descEn; }
      out.push(it);
    });
    Object.keys(RULES.BOSS_RELICS).forEach(function (id) {
      var rb = RULES.BOSS_RELICS[id];
      var ib = { glyph: rb.glyph, title: rb.name, sub: '首领遗物｜' + rb.desc };
      if (rb.nameEn && rb.descEn) { ib.titleEn = rb.nameEn; ib.subEn = 'Boss Relic | ' + rb.descEn; }
      out.push(ib);
    });
    return out;
  }
  if (tab === 'potions') {
    return Object.keys(RULES.POTIONS).map(function (id) {
      var p = RULES.POTIONS[id];
      var it = { glyph: p.glyph, title: p.name, sub: p.desc };
      if (p.nameEn && p.descEn) { it.titleEn = p.nameEn; it.subEn = p.descEn; }
      return it;
    });
  }
  if (tab === 'enemies') {
    return Object.keys(RULES.ENEMIES).map(function (id) {
      var e = RULES.ENEMIES[id];
      var atk = e.intent && e.intent.attack ? '攻击 ' + e.intent.attack.join('/') : (e.intent && e.intent.steps ? '循环 ' + e.intent.steps.map(function (s) { return s.name || s.type; }).join(' → ') : '');
      var kws = [];
      if (e.passive && e.passive.guard) kws.push('守护');
      if (e.link && e.link.tag) kws.push('连携 +' + (e.link.bonus || 2));
      if (e.phases) kws.push(e.phases.length + ' 阶段首领');
      var it = { img: e.portrait, title: e.name, sub: e.tier + ' · 生命 ' + e.maxHp + (atk ? ' · ' + atk : '') + (e.phase2 ? ' · 半血狂怒' : '') + (kws.length ? ' · ' + kws.join(' / ') : '') };
      if (e.nameEn) {
        var stepsEn = [];
        var srcSteps = (e.intent && e.intent.steps) || (e.phases && e.phases[0] && e.phases[0].intents && e.phases[0].intents.steps) || [];
        srcSteps.forEach(function (st) { stepsEn.push(st.nameEn || st.name || st.type); });
        var subEn = (e.tierEn || e.tier) + ' · HP ' + e.maxHp + (stepsEn.length ? ' · Loop ' + stepsEn.join(' → ') : '');
        if (e.phase2) subEn += ' · Half-HP Enrage';
        if (e.phases) subEn += ' · ' + e.phases.length + '-phase Boss';
        it.titleEn = e.nameEn; it.subEn = subEn;
      }
      return it;
    });
  }
  if (tab === 'keywords') {
    return Object.keys(RULES.KEYWORDS || {}).map(function (id) {
      var k = RULES.KEYWORDS[id];
      var val = id === 'guard' ? Math.round((RULES.GUARD_REDUCTION || 0.25) * 100) + '%' : ('+' + (k.value != null ? k.value : (RULES.LINK_BONUS || 2)));
      var it = { glyph: k.glyph, title: k.name + '（' + val + '）', sub: k.desc };
      if (k.nameEn && k.descEn) { it.titleEn = k.nameEn + ' (' + val + ')'; it.subEn = k.descEn; }
      return it;
    });
  }
  if (tab === 'collection') {
    return (window.V25 && window.V25.collectionCodexEntries) ? window.V25.collectionCodexEntries() : [];
  }
  if (tab === 'act3') {
    if (window.V30 && window.V30.act3CodexEntries) return window.V30.act3CodexEntries();
    return (window.V27 && window.V27.act3CodexEntries) ? window.V27.act3CodexEntries() : [];
  }
  return Object.keys(RULES.CHARACTERS).map(function (id) {
    var c = RULES.CHARACTERS[id];
    var it = { img: c.portrait, title: c.name, sub: '生命 ' + c.maxHp + ' · ' + c.desc };
    if (c.nameEn && c.descEn) { it.titleEn = c.nameEn; it.subEn = 'HP ' + c.maxHp + ' · ' + c.descEn; }
    return it;
  });
}
function renderCodex() {
  var items = codexEntries(codexTab);
  $('codexTabs').querySelectorAll('.codex-tab').forEach(function (b) { b.classList.toggle('on', b.dataset.tab === codexTab); });
  UI.renderCodex(items, codexTab);
}
function openHistory() {
  historyOpen = true; closeTitleOnlyForMeta();
  UI.renderHistory(History);
  $('historyView').classList.add('show');
  return true;
}
function closeHistory() { historyOpen = false; const el = $('historyView'); if (el) el.classList.remove('show'); }
function openSeedDialog() {
  seedOpen = true; closeTitleOnlyForMeta();
  $('seedMsg').textContent = ''; $('seedMsg').classList.remove('ok');
  var inp = $('seedInput'); if (inp) inp.value = '';
  var sh = $('seedLastShare');
  if (sh) {
    if (Run) sh.textContent = '当前征程分享码：' + RULES.makeShareCode(Run);
    else if (History.list.length) { var e = History.list[0]; sh.textContent = '最近一局分享码：' + RULES.encodeShareCode(e.seed, e.charId, e.ascension); }
    else sh.textContent = '还没有历史对局：完成一局后会在这里显示可分享的分享码。';
  }
  $('seedView').classList.add('show');
  if (inp) { try { inp.focus(); } catch (e) {} }
  return true;
}
function closeSeedDialog() { seedOpen = false; const el = $('seedView'); if (el) el.classList.remove('show'); }
/* ---------------- v2.3：统计面板 ---------------- */
function openStats() {
  statsOpen = true; closeTitleOnlyForMeta();
  refreshStatsView();
  $('statsView').classList.add('show');
  if (typeof animateStatsCharts === 'function') animateStatsCharts();
  return true;
}
function closeStats() {
  statsOpen = false;
  const el = $('statsView');
  if (el && el.classList.contains('show') && typeof v21PanelExit === 'function') v21PanelExit(el);
  if (el) el.classList.remove('show');
}
function refreshStatsView() {
  if (!UI || !UI.renderStats) return null;
  const stats = RULES.computeHistoryStats(History, statsFilter);
  const total = RULES.computeHistoryStats(History);
  UI.renderStats(stats, statsFilter, total, History);
  return stats;
}
function setStatsFilter(patch) {
  const p = patch || {};
  if (p.mode === 'all' || p.mode === 'daily' || p.mode === 'standard') statsFilter.mode = p.mode;
  if (p.charId === 'all' || RULES.CHARACTERS[p.charId]) statsFilter.charId = p.charId;
  if (p.ascension === 'all') statsFilter.ascension = 'all';
  else if (p.ascension != null && p.ascension !== '' && isFinite(+p.ascension)) statsFilter.ascension = Math.min(RULES.ASCENSION_MAX, Math.max(0, (+p.ascension) | 0));
  if (p.chapter === 'all') statsFilter.chapter = 'all';
  else if (p.chapter != null && p.chapter !== '' && isFinite(+p.chapter)) statsFilter.chapter = Math.min(3, Math.max(1, (+p.chapter) | 0));
  if (p.endingId === 'all') statsFilter.endingId = 'all';
  else if (p.endingId && RULES.HISTORY_ENDINGS.indexOf(p.endingId) >= 0) statsFilter.endingId = p.endingId;
  refreshStatsView();
  if (typeof animateStatsCharts === 'function') animateStatsCharts();
  return Object.assign({}, statsFilter);
}
function resetStatsFilter() { statsFilter = { mode: 'all', charId: 'all', ascension: 'all', chapter: 'all', endingId: 'all' }; refreshStatsView(); return Object.assign({}, statsFilter); }
/* ---------------- v2.3：3 存档槽 + JSON 导入导出 ---------------- */
function slotSavedLabel(at) {
  if (!at) return '未知时间';
  try {
    const d = new Date(at);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  } catch (e) { return '未知时间'; }
}
function slotCardHTML(s) {
  const activeTag = s.active ? '<span class="slot-active-tag">主用</span>' : '';
  if (s.corrupt) {
    return `<div class="slot-card corrupt${s.active ? ' active' : ''}" data-slot="${s.slot}">` +
      `<div class="slot-head"><b>存档槽 ${s.slot}</b>${activeTag}<span class="slot-corrupt-tag">数据损坏</span></div>` +
      `<div class="slot-corrupt-msg">该槽位存档无法读取（JSON 损坏或版本不兼容），可单独删除或重新导入。</div>` +
      `<div class="slot-actions"><button type="button" class="slot-btn danger slot-delete${slotDeleteArm === s.slot ? ' arm' : ''}" data-act="delete" data-slot="${s.slot}">${slotDeleteArm === s.slot ? '确认删除？' : '删除损坏槽'}</button>` +
      `<button type="button" class="slot-btn" data-act="import" data-slot="${s.slot}">导入存档</button></div></div>`;
  }
  if (!s.valid || !s.summary) {
    return `<div class="slot-card empty${s.active ? ' active' : ''}" data-slot="${s.slot}">` +
      `<div class="slot-head"><b>存档槽 ${s.slot}</b>${activeTag}<span class="slot-empty-tag">空槽位</span></div>` +
      `<div class="slot-empty-art" aria-hidden="true">＋</div>` +
      `<div class="slot-empty-msg">空存档槽 · 设为当前槽后新开局将写入此槽</div>` +
      `<div class="slot-actions"><button type="button" class="slot-btn primary" data-act="use" data-slot="${s.slot}">设为当前槽</button>` +
      `<button type="button" class="slot-btn" data-act="import" data-slot="${s.slot}">导入存档</button></div></div>`;
  }
  const sm = s.summary;
  const ascTxt = sm.ascension ? '进阶 ' + sm.ascension : '标准';
  const dailyTxt = sm.daily ? '每日挑战 ' + sm.daily : '';
  return `<div class="slot-card${s.active ? ' active' : ''}${s.active && animLevel !== 'off' ? ' breathe' : ''}" data-slot="${s.slot}">` +
    `<div class="slot-head"><b>存档槽 ${s.slot}</b>${activeTag}<span class="slot-time">${slotSavedLabel(sm.savedAt)}</span></div>` +
    `<div class="slot-body"><div class="slot-art"><img src="${sm.portrait || ''}" alt="${sm.charName || ''}" loading="lazy"></div>` +
    `<div class="slot-meta"><b class="slot-char">${sm.charShort || sm.charName || ''}</b>` +
    `<span>第 ${sm.chapter} / ${RULES.ACT_MAX} 幕 · 第 ${(sm.floor | 0) + 1} / ${RULES.MAP_ROWS} 层</span>` +
    `<span>生命 ${sm.hp}/${sm.maxHp} · 金币 ${sm.gold} · 牌组 ${sm.deckSize} 张</span>` +
    `<span>${ascTxt}${dailyTxt ? ' · ' + dailyTxt : ''}</span></div></div>` +
    `<div class="slot-actions"><button type="button" class="slot-btn primary" data-act="use" data-slot="${s.slot}">继续征程</button>` +
    `<button type="button" class="slot-btn" data-act="export" data-slot="${s.slot}">导出</button>` +
    `<button type="button" class="slot-btn danger slot-delete${slotDeleteArm === s.slot ? ' arm' : ''}" data-act="delete" data-slot="${s.slot}">${slotDeleteArm === s.slot ? '确认删除？' : '删除'}</button></div></div>`;
}
function renderSlots() {
  const box = $('slotList');
  if (!box) return;
  const slots = CardSave.listSaveSlots();
  box.innerHTML = slots.map(slotCardHTML).join('');
  const tip = $('slotTip');
  const maxSlots = CardSave.maxSaveSlots ? CardSave.maxSaveSlots() : CardSave.SAVE_SLOT_COUNT;
  const cnt = $('slotCount');
  if (cnt) cnt.textContent = maxSlots + ' 槽';
  if (tip) {
    const active = CardSave.getActiveSlot();
    const hasAny = slots.some(function (s) { return s.valid; });
    const extraHint = maxSlots < 4 ? ' · 余烬残忆可解锁第 4 存档槽' : '';
    tip.textContent = (hasAny ? `当前主用槽：存档槽 ${active} · 最近使用的有效存档会自动出现在主菜单「继续征程」` : '当前没有可用存档 · 选择空槽「设为当前槽」后开始新征程，或导入 JSON 存档') + extraHint;
  }
}
function openSlots() {
  slotsOpen = true; closeTitleOnlyForMeta();
  slotDeleteArm = 0; clearTimeout(slotDeleteTimer);
  renderSlots();
  $('slotView').classList.add('show');
  return true;
}
function closeSlots() {
  slotsOpen = false;
  slotDeleteArm = 0; clearTimeout(slotDeleteTimer);
  const el = $('slotView');
  if (el && el.classList.contains('show') && typeof v21PanelExit === 'function') v21PanelExit(el);
  if (el) el.classList.remove('show');
}
function armSlotDelete(slot) {
  slotDeleteArm = slot;
  clearTimeout(slotDeleteTimer);
  slotDeleteTimer = setTimeout(function () { if (slotDeleteArm === slot) { slotDeleteArm = 0; if (slotsOpen) renderSlots(); } }, 3500);
  renderSlots();
}
function doSlotDelete(slot) {
  const n = ClockClampSlot(slot);
  const beforeActive = CardSave.getActiveSlot();
  if (!CardSave.deleteSlot(n)) return false;
  if (beforeActive === n) {
    const latest = CardSave.latestSaveSlot();
    CardSave.setActiveSlot(latest || n);
  }
  slotDeleteArm = 0; clearTimeout(slotDeleteTimer);
  if (slotsOpen) renderSlots();
  if (titleOpen) syncTitleResume();
  if (animLevel !== 'off') Sound.tone(420, 0.06, 'triangle', 0.025);
  return true;
}
function ClockClampSlot(n) { const v = Math.floor(Number(n) || 0); const max = CardSave.maxSaveSlots ? CardSave.maxSaveSlots() : CardSave.SAVE_SLOT_COUNT; return (v >= 1 && v <= max) ? v : 1; }
function useSlot(slot) {
  const n = ClockClampSlot(slot);
  const inf = CardSave.inspectSlot(n);
  if (inf.corrupt) return false;
  CardSave.setActiveSlot(n);
  closeSlots();
  if (inf.valid && inf.save) {
    continueSavedRun(n);
    return true;
  }
  // 空槽：设为当前槽，回到标题；下一次开始征程写入该槽
  if (!titleOpen) showTitleScreen(); else syncTitleResume();
  renderSlotsIfOpen();
  return true;
}
function renderSlotsIfOpen() { if (slotsOpen) renderSlots(); }
let saveIOMsgState = '';
function setSaveIOMessage(state, text) {
  saveIOMsgState = state || '';
  const el = $('saveIOMsg');
  if (!el) return;
  el.textContent = text || '';
  el.className = 'saveio-msg' + (state ? ' ' + state : '');
}
function openSaveIO(slot, mode, backToSlots) {
  const n = ClockClampSlot(slot == null ? CardSave.getActiveSlot() : slot);
  saveIOBackToSlots = backToSlots !== false;
  saveIOOpen = true;
  saveIOSlot = n;
  const ioView = $('saveIOView');
  if (ioView) ioView.dataset.slot = String(n);
  const title = $('saveIOTitle'), sub = $('saveIOSub'), ta = $('saveIOText'), date = $('saveIOExport'), imp = $('saveIOImport');
  const isExport = mode !== 'import';
  if (title) title.textContent = isExport ? '导 出 存 档' : '导 入 存 档';
  if (sub) sub.textContent = `目标：存档槽 ${n} / ${CardSave.maxSaveSlots ? CardSave.maxSaveSlots() : CardSave.SAVE_SLOT_COUNT} · ` + (isExport ? '复制下方 JSON 文本即可备份或分享' : '粘贴存档 JSON 文本后点击「导入此槽」');
  if (ta) ta.value = '';
  if (date) date.hidden = !isExport;
  if (imp) imp.hidden = isExport;
  setSaveIOMessage('', '');
  if (isExport) {
    const text = CardSave.exportSlotText(n);
    if (!text) setSaveIOMessage('err', '该槽位暂无可导出的有效存档');
    else { if (ta) ta.value = text; setSaveIOMessage('ok', '已生成存档 JSON，可点击「复制文本」或手动全选复制'); }
  }
  $('saveIOView').classList.add('show');
  if (ta) { try { ta.focus(); if (isExport) ta.select(); } catch (e) {} }
  return true;
}
function closeSaveIO() {
  saveIOOpen = false;
  const el = $('saveIOView');
  if (el) el.classList.remove('show');
  if (titleOpen) syncTitleResume();
  return true;
}
function doSaveIOExport() {
  const n = ClockClampSlot($('saveIOView').dataset.slot || saveIOSlot || CardSave.getActiveSlot());
  const text = CardSave.exportSlotText(n);
  const ta = $('saveIOText');
  if (!text) { setSaveIOMessage('err', '该槽位暂无可导出的有效存档'); return false; }
  if (ta) ta.value = text;
  setSaveIOMessage('ok', '已生成存档 JSON，可点击「复制文本」或手动全选复制');
  return true;
}
function copySaveIOText() {
  const ta = $('saveIOText');
  if (!ta || !ta.value) { setSaveIOMessage('err', '没有可复制的存档文本'); return false; }
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(ta.value).then(function () { setSaveIOMessage('ok', '已复制到剪贴板'); }, function () { fallback(); });
      return true;
    }
  } catch (e) { /* fallthrough */ }
  fallback();
  return true;
  function fallback() {
    try { ta.focus(); ta.select(); document.execCommand('copy'); setSaveIOMessage('ok', '已复制到剪贴板'); }
    catch (e) { setSaveIOMessage('err', '复制失败：请手动全选文本并按 Ctrl+C'); }
  }
}
function pasteSaveIOText() {
  const ta = $('saveIOText');
  if (!ta) return false;
  try {
    if (navigator.clipboard && navigator.clipboard.readText) {
      navigator.clipboard.readText().then(function (txt) {
        if (txt) { ta.value = txt; setSaveIOMessage('', '已从剪贴板粘贴文本，点击「导入此槽」校验并写入'); }
        else setSaveIOMessage('err', '剪贴板为空，请先复制存档 JSON 或直接粘贴到文本框');
      }, function () { setSaveIOMessage('err', '浏览器未允许读取剪贴板，请手动粘贴到文本框'); });
      return true;
    }
  } catch (e) { /* fallthrough */ }
  setSaveIOMessage('err', '当前环境不支持读取剪贴板，请手动粘贴到文本框');
  return false;
}
function doSaveIOImport() {
  const ta = $('saveIOText');
  const slot = ClockClampSlot($('saveIOView').dataset.slot || saveIOSlot || CardSave.getActiveSlot());
  const r = CardSave.importSaveToSlot(ta ? ta.value : '', slot);
  if (r.ok) {
    setSaveIOMessage('ok', `导入成功：存档已写入存档槽 ${r.slot}`);
    const card = $('saveIOView');
    if (card && animLevel !== 'off') { card.classList.remove('flash'); void card.offsetWidth; card.classList.add('flash'); }
    if (slotsOpen) renderSlots();
    if (titleOpen) syncTitleResume();
    return true;
  }
  const msg = r.reason === 'format' ? '导入失败：格式错误（不是有效的 JSON 存档文本）'
    : r.reason === 'version' ? '导入失败：版本不兼容（仅支持当前存档版本 schemaVersion 2）'
    : r.reason === 'storage' ? '导入失败：本地存储写入失败，已保留原存档'
    : '导入失败：存档内容损坏或字段不完整';
  setSaveIOMessage('err', msg);
  if (animLevel !== 'off') {
    const box = $('saveIOView').querySelector('.overlay-box');
    if (box) { box.classList.remove('shake'); void box.offsetWidth; box.classList.add('shake'); }
  }
  return false;
}
/* ---------------- v2.3：顶部余烬横幅队列（成就解锁 / 每日首胜 / 每日开局词缀；同帧最多 1 条） ---------------- */
function normalizeBannerItem(item) {
  const it = item || {};
  return { kind: it.kind || 'ach', glyph: it.glyph || '🏆', title: it.title || '', text: it.text || '', desc: it.desc || '', duration: (typeof it.duration === 'number' && it.duration > 0) ? it.duration : 3200 };
}
function queueEmberBanner(item) {
  const it = normalizeBannerItem(item);
  if (!it.title && !it.text) return false;
  bannerQueue.push(it);
  pumpEmberBanner();
  return true;
}
function pumpEmberBanner() {
  if (bannerActive || !bannerQueue.length) return;
  const el = $('emberBanner');
  if (!el) { bannerQueue.length = 0; return; }
  const it = bannerQueue.shift();
  bannerActive = it;
  clearTimeout(bannerTimer); clearTimeout(bannerNextTimer);
  el.className = 'ember-banner show kind-' + it.kind;
  el.innerHTML = `<span class="eb-glyph" aria-hidden="true">${it.glyph}</span>` +
    `<span class="eb-copy"><b class="eb-title">${it.title}</b><span class="eb-text">${it.text}</span>${it.desc ? `<em class="eb-desc">${it.desc}</em>` : ''}</span>` +
    `<button type="button" class="eb-close" id="emberBannerClose" aria-label="关闭横幅">×</button>`;
  const btn = $('emberBannerClose');
  if (btn) btn.addEventListener('click', function (e) { e.stopPropagation(); dismissEmberBanner(); });
  el.onclick = function () { dismissEmberBanner(); };
  bannerTimer = setTimeout(function () { dismissEmberBanner(); }, it.duration);
}
function dismissEmberBanner() {
  if (!bannerActive) { const el0 = $('emberBanner'); if (el0) el0.classList.remove('show'); return false; }
  clearTimeout(bannerTimer);
  const el = $('emberBanner');
  if (el) el.classList.remove('show');
  bannerActive = null;
  bannerNextTimer = setTimeout(function () { pumpEmberBanner(); }, 180);
  return true;
}
function getBannerState() {
  return { active: bannerActive ? Object.assign({}, bannerActive) : null, queued: bannerQueue.length };
}
function showDailyStartBanner(challenge) {
  const dc = challenge || currentDailyChallenge();
  const mods = (dc.mods || []).map(function (id) { return RULES.DAILY_MODS[id]; }).filter(Boolean);
  const best = (Daily && Daily.date === dc.date && Daily.cleared)
    ? ('已通关' + (Daily.bestTurns ? ' · ' + Daily.bestTurns + ' 回合' : ''))
    : (Daily && Daily.date === dc.date && Daily.lastResult === 'lose' ? '挑战失败' : '未挑战');
  queueEmberBanner({
    kind: 'daily', glyph: '📅', title: '每日挑战', text: dc.date + ' · ' + mods.map(function (m) { return m.short; }).join(' · '),
    desc: '今日最佳：' + best, duration: 3600
  });
}
function closeAllMetaViews() { closeAchievements(); closeCodex(); closeHistory(); closeSeedDialog(); closeStats(); closeSaveIO(); closeSlots(); if (window.V25 && window.V25.closeAll) window.V25.closeAll(); }
function closeTitleOnlyForMeta() { /* 标题仍留作背景，不隐藏 titleOpen，避免返回时丢状态 */ }
/** 用自定义种子/分享码开局：纯数字沿用标题当前角色与进阶；分享码同时指定角色与进阶（进阶按胜场解锁上限夹取） */
function startCustomSeed(text) {
  var inp = $('seedInput');
  var raw = text == null ? (inp ? inp.value : '') : text;
  var parsed = RULES.parseSeedInput(raw);
  if (!parsed) {
    $('seedMsg').textContent = '无效输入：请输入 1–4294967295 的种子数字，或粘贴 CB1.9ix.k0 形式的分享码。';
    $('seedMsg').classList.remove('ok');
    return false;
  }
  var maxU = RULES.unlockedAscension(Records.wins || 0);
  var charId = parsed.charId && RULES.CHARACTERS[parsed.charId] ? parsed.charId : (titleSelectedChar || 'knight');
  var wantAsc = parsed.ascension == null ? titleSelectedAsc : parsed.ascension;
  var asc = Math.min(maxU, Math.max(0, wantAsc | 0));
  var clamped = wantAsc > maxU;
  titleDailyMode = false;
  titleSelectedChar = charId;
  titleSelectedAsc = asc;
  $('seedMsg').textContent = '使用种子 ' + parsed.seed + ' · ' + RULES.getCharacter(charId).short + ' · ' + (asc ? '进阶 ' + asc : '标准') + (clamped ? '（分享码进阶 ' + wantAsc + ' 尚未解锁，已按当前上限 ' + maxU + ' 开局）' : '') + '…';
  $('seedMsg').classList.add('ok');
  closeSeedDialog();
  hideTitleScreen();
  startRun(parsed.seed, asc, { charId: charId });
  return true;
}


/* =========================================================
   2.5 v1.3：标题界面（P2-7）与设置面板（P4-3）
   ========================================================= */
function showTitleScreen() {
  titleOpen = true;
  closeMap();
  const maxU = RULES.unlockedAscension(Records.wins || 0);
  if (titleSelectedAsc > maxU) titleSelectedAsc = maxU;
  if (titleSelectedAsc < 0) titleSelectedAsc = 0;
  if (!RULES.CHARACTERS[titleSelectedChar]) titleSelectedChar = 'knight';
  UI.renderTitle(Records, titleSelectedAsc, maxU, RULES.ASCENSION_MAX, titleSelectedChar, titleDailyMode, Daily, currentDailyChallenge());
  $('titleScreen').classList.add('show');
  $('titleScreen').classList.toggle('daily-on', !!titleDailyMode);
  const achBadge = $('titleAchCount');
  if (achBadge) achBadge.textContent = '(' + RULES.countAchievements(Achievements) + '/' + Object.keys(RULES.ACHIEVEMENTS).length + ')';
  const slotCount = $('titleSlotCount');
  if (slotCount) slotCount.textContent = CardSave.getActiveSlot() + ' / ' + (CardSave.maxSaveSlots ? CardSave.maxSaveSlots() : CardSave.SAVE_SLOT_COUNT);
  $('titleScreen').classList.toggle('daily-on', !!titleDailyMode);
  syncTitleResume();
  syncSettingsUI();
}
/** v2.2：有未完成存档时，在「开始征程」上方显示「继续征程」入口（含角色 / 层数 / 生命）；v2.3：显示最近使用的有效存档槽 */
function syncTitleResume() {
  const btn = $('titleResume'), meta = $('titleResumeMeta'), screen = $('titleScreen');
  const n = CardSave.latestSaveSlot();
  const sv = n ? readSlot(n) : null;
  const has = !!(sv && sv.run);
  if (screen) screen.classList.toggle('has-save', has);
  if (btn) btn.dataset.slot = n ? String(n) : '';
  if (!btn) return;
  if (!has) { btn.hidden = true; return; }
  const r = sv.run;
  const ch = RULES.getCharacter(r.charId);
  if (meta) meta.textContent = `存档槽 ${n} · ${ch.short} · 第 ${(r.floor | 0) + 1}/${RULES.MAP_ROWS} 层 · 生命 ${r.hp}/${r.maxHp}`;
  btn.hidden = false;
}
function hideTitleScreen() {
  titleOpen = false;
  const el = $('titleScreen');
  if (el) el.classList.remove('show');
}
function titlePickAsc(a) {
  if (!titleOpen || titleDailyMode) return false;
  const asc = a | 0;
  if (!RULES.isAscensionUnlocked(Records.wins || 0, asc)) return false;
  titleSelectedAsc = asc;
  UI.renderTitle(Records, titleSelectedAsc, RULES.unlockedAscension(Records.wins || 0), RULES.ASCENSION_MAX, titleSelectedChar, titleDailyMode, Daily, currentDailyChallenge());
  if (animLevel !== 'off') Sound.tone(660, 0.06, 'triangle', 0.025);
  return true;
}
function titlePickChar(charId) {
  if (!titleOpen || titleDailyMode) return false;
  if (!RULES.CHARACTERS[charId]) return false;
  // v3.0：灰烬行者需先完成序章才可选择；未解锁时打开序章入口
  if (charId === 'ash_wanderer' && window.V30 && typeof window.V30.isCharUnlocked === 'function' && !window.V30.isCharUnlocked()) {
    if (typeof window.V30.onLockedCharClick === 'function') window.V30.onLockedCharClick();
    return false;
  }
  titleSelectedChar = charId;
  UI.renderTitle(Records, titleSelectedAsc, RULES.unlockedAscension(Records.wins || 0), RULES.ASCENSION_MAX, titleSelectedChar, titleDailyMode, Daily, currentDailyChallenge());
  if (animLevel !== 'off') Sound.tone(520, 0.06, 'triangle', 0.025);
  return true;
}
/** 切换每日挑战模式：固定当日种子 + 进阶 3 + 烬誓骑士，禁用难度/角色选择 */
function titleToggleDaily() {
  if (!titleOpen) return false;
  titleDailyMode = !titleDailyMode;
  showTitleScreen();
  if (titleDailyMode) syncCloudDaily();
  if (animLevel !== 'off') Sound.tone(titleDailyMode ? 760 : 520, 0.08, 'triangle', 0.03);
  return true;
}
function startFromTitle() {
  if (!titleOpen) return false;
  if (titleDailyMode) {
    const dc = currentDailyChallenge();
    hideTitleScreen();
    titleDailyMode = false;
    startRun(dc.seed, dc.ascension, { charId: dc.charId, dailyDate: dc.date });
    showDailyStartBanner(dc);
    return true;
  }
  const maxU = RULES.unlockedAscension(Records.wins || 0);
  if (titleSelectedAsc > maxU) titleSelectedAsc = maxU;
  const asc = titleSelectedAsc;
  const ch = titleSelectedChar;
  hideTitleScreen();
  startRun(null, asc, { charId: ch });
  return true;
}

/* ---------- v2.2：局内退出回主界面（保存并返回 / 放弃本局 / 继续游戏） ---------- */
function openExitConfirm() {
  if (titleOpen || exitOpen) return false;
  if (!Run) return false;
  const inBattle = !!(S && !S.over);
  if (!inBattle && !mapOpen) return false;   // 仅进行中的战斗 / 分支地图可退出
  closeSettings();                           // 从设置面板进入时收起设置（退出弹层 1070 仍盖在设置 1060 之上）
  exitOpen = true;
  const el = $('exitView');
  if (el) el.classList.add('show');
  if (animLevel !== 'off') Sound.tone(420, 0.06, 'triangle', 0.03);
  return true;
}
function closeExitConfirm() {
  exitOpen = false;
  const el = $('exitView');
  if (el && el.classList.contains('show') && typeof v21PanelExit === 'function') v21PanelExit(el);
  if (el) el.classList.remove('show');
  return true;
}
function exitRunToTitle(save) {
  if (titleOpen) { closeExitConfirm(); return false; }
  exitOpen = false;
  const view = $('exitView');
  if (view && view.classList.contains('show') && typeof v21PanelExit === 'function') v21PanelExit(view);
  if (view) view.classList.remove('show');
  // 保存：仅当仍是进行中的同一局（战斗若在本弹层打开期间结束，showResult 已清档，不再写回）
  // v2.5：试炼局不读写标准存档（退出试炼既不保存，也不清空标准槽位）
  const isTrialRun = !!(Run && Run.trial);
  if (isTrialRun) {
    // 试炼独立记录于 cb.trials.v1，退出中途不写任何标准存档
  } else if (save) {
    if (Run && mapOpen) saveRun();
    else if (Run && S && !S.over) saveRun();
  } else {
    clearSave();
  }
  battleEpoch++;                              // 作废进行中的出牌 / 回合协程
  if (S && !S.over) { S.turn = 'exited'; S.over = true; }
  try { Sound.stopBgm(0.35); Sound.setDuck(false); Sound.setTension(false); Sound.setPhase2(false); } catch (e) { /* 忽略 */ }
  closeSettings(); closeMap(); closeShop(); closeCamp(); closeEvent(); closePicker(); closeBossRelicPick(); closeDeckView(); closePileView();
  try { UI.hideReward(); } catch (e) { /* 忽略 */ }
  const resEl = $('result'); if (resEl) resEl.classList.remove('show');
  const introEl = $('intro'); if (introEl) introEl.classList.remove('show', 'out');
  const se = $('settingsExit'); if (se) se.hidden = true;
  rewards = null; pendingRelic = null; pendingPotion = null; pendingBossRelics = null; pendingActAdvance = false;
  resolving = false;
  S = null;
  Run = null;
  if (isTrialRun && window.V25 && window.V25.onTrialExited) window.V25.onTrialExited();
  persistSettings();
  showTitleScreen();
  if (animLevel !== 'off') Sound.tone(520, 0.08, 'triangle', 0.03);
  return true;
}

/* ---------- v1.4 P3-5：新手引导（首局分步气泡 / 可跳过 / 可重看） ---------- */
function renderTutorial() {
  const st = TUTORIAL_STEPS[tutorialStep] || TUTORIAL_STEPS[0];
  const titleEl = $('tutTitle'), textEl = $('tutText'), tipEl = $('tutTip'), dots = $('tutDots');
  if (titleEl) titleEl.textContent = st.t;
  if (textEl) textEl.textContent = st.d;
  if (tipEl) tipEl.textContent = st.p;
  if (dots) dots.innerHTML = TUTORIAL_STEPS.map((_, i) => `<i class="${i === tutorialStep ? 'on' : ''}"></i>`).join('');
  const prev = $('tutPrev'), next = $('tutNext');
  if (prev) prev.disabled = tutorialStep <= 0;
  if (next) next.textContent = tutorialStep >= TUTORIAL_STEPS.length - 1 ? '开始征程' : '下一步';
}
function openTutorial(force) {
  if (force !== true && tutorialSeen()) return false;
  tutorialOpen = true;
  tutorialStep = 0;
  renderTutorial();
  $('tutorial').classList.add('show');
  return true;
}
function closeTutorial(markSeen) {
  tutorialOpen = false;
  const el = $('tutorial');
  if (el) el.classList.remove('show');
  if (markSeen !== false) markTutorialSeen();
  // v2.1 a11y：引导关闭后归还焦点到地图上的可达节点（首个可操作节点），避免焦点落回文档根
  setTimeout(() => {
    if (tutorialOpen) return;
    const mv = $('mapView');
    if (!mv || !mv.classList.contains('show')) return;
    const otherOverlays = Array.prototype.slice.call(document.querySelectorAll('.overlay.show')).filter((n) => n.id !== 'mapView');
    if (otherOverlays.length || document.querySelector('.title-screen.show, .deck-view.show, .picker-view.show, .result.show, .reward.show')) return;
    const target = mv.querySelector('.map-node:not([disabled])') || mv.querySelector('button:not([disabled])');
    if (target) { try { target.focus({ preventScroll: true }); } catch (e) { target.focus(); } }
  }, 0);
  return true;
}
function tutorialGo(delta) {
  if (!tutorialOpen) return false;
  const n = tutorialStep + delta;
  if (n < 0) return false;
  if (n >= TUTORIAL_STEPS.length) { closeTutorial(true); return true; }
  tutorialStep = n;
  renderTutorial();
  if (animLevel !== 'off') Sound.tone(600, 0.05, 'triangle', 0.02);
  return true;
}

/* ---------- v2.0 R7：云端模块（BattleApi 渐进增强；失败/离线回落本地） ---------- */
function cloudProtocolOk() {
  return location.protocol === 'http:' || location.protocol === 'https:';
}
function cloudActive() {
  return !!(window.BattleApi && cloudEnabled && cloudNickname && cloudProtocolOk());
}
function setCloudStatus(msg) {
  cloudStatusMsg = msg || '';
  const el = $('cloudStatus');
  if (el) el.textContent = cloudStatusMsg;
}
function applyCloudSettings(s) {
  cloudEnabled = !!(s && s.cloudEnabled);
  cloudNickname = (s && typeof s.cloudNickname === 'string') ? s.cloudNickname.trim().slice(0, 32) : '';
  if (window.BattleApi) window.BattleApi.configure({ enabled: cloudActive(), nickname: cloudNickname });
  syncSettingsUI();
}
function setCloudEnabled(v) {
  cloudEnabled = !!v;
  persistSettings();
  if (window.BattleApi) window.BattleApi.configure({ enabled: cloudActive(), nickname: cloudNickname });
  syncSettingsUI();
  return cloudEnabled;
}
function setCloudNickname(v) {
  cloudNickname = String(v == null ? '' : v).trim().slice(0, 32);
  persistSettings();
  if (window.BattleApi) window.BattleApi.configure({ enabled: cloudActive(), nickname: cloudNickname });
  syncSettingsUI();
  return cloudNickname;
}
function currentDailyChallenge() {
  const local = RULES.dailyChallenge(null);
  if (cloudDaily && cloudDaily.date === local.date && typeof cloudDaily.seed === 'number' && isFinite(cloudDaily.seed)) {
    return Object.assign({}, local, {
      seed: cloudDaily.seed,
      ascension: (typeof cloudDaily.ascension === 'number' && isFinite(cloudDaily.ascension)) ? Math.min(RULES.ASCENSION_MAX, Math.max(0, cloudDaily.ascension | 0)) : local.ascension,
      charId: RULES.CHARACTERS[cloudDaily.charId] ? cloudDaily.charId : local.charId
    });
  }
  return local;
}
async function syncCloudDaily() {
  if (!cloudActive() || !window.BattleApi) return null;
  const local = RULES.dailyChallenge(null);
  try {
    const r = await window.BattleApi.fetchDaily(local.date);
    if (r && r.date === local.date && typeof r.seed === 'number' && isFinite(r.seed)) {
      cloudDaily = r;
      setCloudStatus('每日挑战已与服务器同步');
      if (titleOpen) UI.renderTitle(Records, titleSelectedAsc, RULES.unlockedAscension(Records.wins || 0), RULES.ASCENSION_MAX, titleSelectedChar, titleDailyMode, Daily, currentDailyChallenge());
      return r;
    }
  } catch (e) { /* 静默回落本地每日挑战 */ }
  setCloudStatus('服务器不可用，已回落本地每日挑战');
  return null;
}
function submitCloudRun(result, st) {
  if (!cloudActive() || !Run || !window.BattleApi) return false;
  const payload = {
    nickname: cloudNickname,
    charId: Run.charId || 'knight',
    result: result === 'win' ? 'win' : 'lose',
    turns: (st && st.turns) || 0,
    dmgDealt: (st && st.dmgDealt) || 0,
    maxHit: (st && st.maxHit) || 0,
    ascension: Run.ascension || 0,
    seed: Run.seed || 0,
    dailyDate: Run.daily || null
  };
  try {
    Promise.resolve(window.BattleApi.submitRun(payload)).then((ok) => {
      if (ok) setCloudStatus('战绩已同步');
    }).catch(() => {});
  } catch (e) { /* 离线回落 */ }
  return true;
}
async function cloudPushSaveNow() {
  if (!cloudActive() || !window.BattleApi) { setCloudStatus('云端同步未启用（默认离线）'); return false; }
  const save = readSave();
  if (!save) { setCloudStatus('暂无本地存档可上传'); return false; }
  try {
    const ok = await window.BattleApi.pushSave(cloudNickname, save);
    setCloudStatus(ok ? '存档已上传云端' : '上传失败，已回落本地存档');
    return !!ok;
  } catch (e) { setCloudStatus('上传失败，已回落本地存档'); return false; }
}
async function cloudPullSaveNow() {
  if (!cloudActive() || !window.BattleApi) { setCloudStatus('云端同步未启用（默认离线）'); return false; }
  try {
    const remote = await window.BattleApi.pullSave(cloudNickname);
    if (!remote) { setCloudStatus('云端无存档或读取失败'); return false; }
    const norm = RULES.normalizeSave(remote);
    if (!norm) { setCloudStatus('云端存档损坏，已忽略'); return false; }
    const slot = CardSave.getActiveSlot();
    const imp = CardSave.importSaveToSlot(JSON.stringify(norm), slot);
    if (!imp.ok) { setCloudStatus('云端存档写入失败，已保留本地存档'); return false; }
    setCloudStatus(`已读取云存档到存档槽 ${slot}，下次启动/续局生效`);
    return true;
  } catch (e) { setCloudStatus('读取失败，已保留本地存档'); return false; }
}
function closeCloudBoard() {
  cloudBoardOpen = false;
  const el = $('cloudBoardView');
  if (el) el.classList.remove('show');
}
async function openCloudBoard(scope) {
  const box = $('cloudBoardView');
  if (!box) return false;
  cloudBoardOpen = true;
  box.classList.add('show');
  const listEl = $('cloudBoardList');
  const subEl = $('cloudBoardSub');
  const isDaily = scope === 'daily';
  if (subEl) subEl.textContent = cloudActive() ? (isDaily ? '每日挑战榜 · 前 20 名' : '全服总榜 · 前 20 名') : '云端同步未启用（默认离线，可回退本地游玩）';
  if (!cloudActive() || !window.BattleApi) {
    if (listEl) listEl.innerHTML = '<div class="cloud-board-empty">未开启云端战绩：设置 → 云端战绩（可选）开启并填写昵称后可用；单机/离线不受影响。</div>';
    return false;
  }
  if (listEl) listEl.innerHTML = '<div class="cloud-board-empty">读取中…</div>';
  try {
    const items = await window.BattleApi.getLeaderboard(isDaily ? { daily: currentDailyChallenge().date } : { all: true });
    if (!Array.isArray(items)) throw new Error('bad');
    if (!items.length) {
      if (listEl) listEl.innerHTML = '<div class="cloud-board-empty">暂无上榜记录。</div>';
      return true;
    }
    if (listEl) {
      listEl.innerHTML = items.map((it, i) => {
        const nm = String((it && it.nickname) || '匿名').slice(0, 32);
        const ch = RULES.CHARACTERS[it && it.charId] ? RULES.CHARACTERS[it.charId].short : '骑士';
        return `<div class="cloud-board-row"><span class="cb-rank">#${i + 1}</span><span class="cb-nick">${nm.replace(/[<>&]/g, '')}</span><span class="cb-meta">${ch} · 进阶 ${(+it.ascension || 0)} · ${(+it.turns || 0)} 回合 · ${(+it.dmgDealt || 0)} 伤害</span></div>`;
      }).join('');
    }
    return true;
  } catch (e) {
    if (listEl) listEl.innerHTML = '<div class="cloud-board-empty">排行榜读取失败，已保留本地游玩。</div>';
    return false;
  }
}

function readLaunchQuery() {
  try {
    const q = new URLSearchParams(location.search || '');
    return { daily: q.get('daily') === '1', seed: q.get('seed') === '1' };
  } catch (e) { return { daily: false, seed: false }; }
}
function applyLaunchParams() {
  const q = readLaunchQuery();
  launchParams = Object.assign({}, q, { applied: true });
  if ($('savePrompt').classList.contains('show')) return launchParams;
  if (q.daily) {
    if (!titleOpen) showTitleScreen();
    if (!titleDailyMode) titleToggleDaily();
    syncCloudDaily();
  } else if (q.seed) {
    if (!titleOpen) showTitleScreen();
    openSeedDialog();
  }
  return launchParams;
}

/** 打开设置面板并同步控件到当前音量 / 静音 / 动画强度 */
function syncSettingsUI() {
  const mix = Sound.getMix();
  const setVal = (id, v) => { const el = $(id); if (el) el.value = String(v); };
  const setTxt = (id, v) => { const el = $(id); if (el) el.textContent = Math.round(v * 100) + '%'; };
  setVal('setSfx', mix.sfxVol); setVal('setBgm', mix.bgmVol); setVal('setAmb', mix.ambVol);
  setTxt('setSfxVal', mix.sfxVol); setTxt('setBgmVal', mix.bgmVol); setTxt('setAmbVal', mix.ambVol);
  const mb = $('setMute');
  if (mb) { mb.textContent = mix.muted ? (langMode === 'en' ? 'Muted' : '已静音') : (langMode === 'en' ? 'Off' : '关闭'); mb.classList.toggle('on', !!mix.muted); mb.setAttribute('aria-label', (langMode === 'en' ? 'Mute: ' : '静音：') + (mix.muted ? (langMode === 'en' ? 'On' : '开启') : (langMode === 'en' ? 'Off' : '关闭'))); }
  const opts = $('animOpts');
  if (opts) opts.querySelectorAll('.anim-opt').forEach((b) => {
    b.classList.toggle('on', b.dataset.anim === animLevel);
    if (langMode === 'en') b.textContent = b.dataset.anim === 'full' ? 'Full' : b.dataset.anim === 'lite' ? 'Lite' : 'Off';
    else b.textContent = b.dataset.anim === 'full' ? '全开' : b.dataset.anim === 'lite' ? '精简' : '关闭';
    b.setAttribute('aria-label', (langMode === 'en' ? 'Animation intensity: ' : '动画强度：') + b.textContent);
  });
  const note = $('animNote');
  if (note) note.textContent = animLevel === 'full' ? '全开：完整演出、环境灰烬、粒子与屏震'
    : animLevel === 'lite' ? '精简：关闭长时雾气/光束等环境动效，粒子与屏震减半，保留标题 ≤24 粒子与出牌基础演出'
    : '关闭：无动画、无粒子、无屏震、无入场标题卡';
  /* v2.1：体验快捷项（与 animLevel 三档打通） */
  const rmb = $('setReduceMotion');
  if (rmb) {
    const on = animLevel !== 'full';
    rmb.textContent = langMode === 'en' ? ('Reduce Motion: ' + (on ? 'On' : 'Off')) : ('减少动态效果：' + (on ? '开' : '关'));
    rmb.classList.toggle('on', on);
    rmb.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  const plb = $('setParticleLevel');
  if (plb) {
    const txt = animLevel === 'full' ? (langMode === 'en' ? 'Full' : '全开') : animLevel === 'lite' ? (langMode === 'en' ? 'Lite' : '精简') : (langMode === 'en' ? 'Off' : '关闭');
    plb.textContent = langMode === 'en' ? ('Particles: ' + txt) : ('粒子强度：' + txt);
    plb.classList.toggle('on', animLevel === 'full');
    plb.setAttribute('aria-pressed', animLevel === 'full' ? 'true' : 'false');
  }
  const langBox = $('langOpts');
  if (langBox) langBox.querySelectorAll('.seg-opt').forEach((b) => {
    b.classList.toggle('on', b.dataset.lang === langMode);
    b.textContent = b.dataset.lang === 'zh' ? (langMode === 'en' ? 'Chinese' : '中文') : 'English';
  });
  const cbBtn = $('setColorblind');
  if (cbBtn) { cbBtn.textContent = langMode === 'en' ? (colorblindMode ? 'On' : 'Off') : (colorblindMode ? '开启' : '关闭'); cbBtn.classList.toggle('on', colorblindMode); cbBtn.setAttribute('aria-label', (langMode === 'en' ? 'Colorblind palette: ' : '色盲友好配色：') + (colorblindMode ? (langMode === 'en' ? 'On' : '开启') : (langMode === 'en' ? 'Off' : '关闭'))); }
  const scaleBox = $('scaleOpts');
  if (scaleBox) scaleBox.querySelectorAll('.seg-opt').forEach((b) => {
    b.classList.toggle('on', +b.dataset.scale === uiScaleVal);
    if (langMode === 'en') b.textContent = b.dataset.scale === '0.85' ? 'Compact' : b.dataset.scale === '1' ? 'Standard' : 'Large';
    else b.textContent = b.dataset.scale === '0.85' ? '紧凑' : b.dataset.scale === '1' ? '标准' : '放大';
  });
  const cloudBtn = $('setCloud');
  if (cloudBtn) {
    cloudBtn.textContent = langMode === 'en' ? (cloudEnabled ? 'On' : 'Off') : (cloudEnabled ? '开启' : '关闭');
    cloudBtn.classList.toggle('on', !!cloudEnabled);
    cloudBtn.setAttribute('aria-label', (langMode === 'en' ? 'Cloud records: ' : '云端战绩：') + (cloudEnabled ? (langMode === 'en' ? 'On' : '开启') : (langMode === 'en' ? 'Off' : '关闭')));
  }
  const nickEl = $('setCloudNick');
  if (nickEl && document.activeElement !== nickEl && nickEl.value !== cloudNickname) nickEl.value = cloudNickname;
  const noteEl = $('cloudNote');
  if (noteEl) {
    noteEl.textContent = cloudActive() ? '已开启：战绩 / 排行榜 / 云存档走可选 Servlet 后端，失败自动回落本地'
      : (!cloudProtocolOk() ? '本地单机模式：file:// 下自动禁用云端，全部数据保存在本机'
      : '默认关闭：仅 http/https 部署且开启并填写昵称后启用；离线或失败自动回落本地');
  }
  const statusEl = $('cloudStatus');
  if (statusEl) statusEl.textContent = cloudStatusMsg;
  if (window.V24 && typeof window.V24.syncUI === 'function') window.V24.syncUI();
  if (window.V26 && typeof window.V26.syncUI === 'function') window.V26.syncUI();
}
/** v1.7 R6：切换语言（DOM 翻译由 src/ui/i18n.js 的 BattleI18n 负责，规则数据保持中文源） */
function applyLang(v) {
  langMode = v === 'en' ? 'en' : 'zh';
  document.documentElement.lang = langMode === 'en' ? 'en' : 'zh-CN';
  document.body.classList.toggle('lang-en', langMode === 'en');
  document.body.dataset.lang = langMode;
  if (window.BattleI18n) window.BattleI18n.setLang(langMode);
  // 切语言时重绘战斗动态文案（阶段/半血提示、意图、手牌与 HUD），避免动态拼接句只被逐词替换成中英混杂
  try { if (typeof S !== 'undefined' && S && !S.over && UI && UI.renderAll) UI.renderAll(); } catch (e) { /* 忽略 */ }
  try { if (Run && typeof S !== 'undefined' && S && UI && UI.renderRunHud) UI.renderRunHud(); } catch (e) { /* 忽略 */ }
  try { if (window.V24 && typeof window.V24.syncUI === 'function') window.V24.syncUI(); } catch (e) { /* 忽略 */ }
  try { if (window.V26 && typeof window.V26.syncLang === 'function') window.V26.syncLang(); } catch (e) { /* 忽略 */ }
  try { if (window.V27 && typeof window.V27.syncLang === 'function') window.V27.syncLang(); } catch (e) { /* 忽略 */ }
  syncSettingsUI();
  // 战斗重绘会写回中文静态标签（如 #endTurn）；重绘后让 BattleI18n 再同步翻译一遍当前 DOM
  try { if (window.BattleI18n) window.BattleI18n.setLang(langMode); } catch (e) { /* 忽略 */ }
  return langMode;
}
/** v1.7 R6：色盲友好配色（蓝橙色盲安全调色板，见 CSS body.colorblind） */
function applyColorblind(v) {
  colorblindMode = !!v;
  document.body.classList.toggle('colorblind', colorblindMode);
  document.body.dataset.colorblind = colorblindMode ? 'on' : 'off';
  syncSettingsUI();
  return colorblindMode;
}
/** v1.7 R6：界面缩放（0.85 / 1 / 1.15） */
function applyUiScale(v) {
  const n = RULES.UI_SCALES.indexOf(+v) >= 0 ? +v : 1;
  uiScaleVal = n;
  document.body.style.zoom = n === 1 ? '' : String(n);
  document.body.dataset.scale = String(n);
  try { window.dispatchEvent(new Event('resize')); } catch (e) { /* 忽略 */ }
  syncSettingsUI();
  return uiScaleVal;
}
function openSettings() {
  settingsOpen = true;
  syncSettingsUI();
  const se = $('settingsExit');
  if (se) se.hidden = !(Run && S && !S.over && !titleOpen);   // v2.2：仅局内战斗打开设置时显示「返回主界面」
  $('settings').classList.add('show');
}
function closeSettings() {
  settingsOpen = false;
  const el = $('settings');
  if (el && el.classList.contains('show') && typeof v21PanelExit === 'function') v21PanelExit(el);
  if (el) el.classList.remove('show');
}
/** v2.1：系统 prefers-reduced-motion 建议默认值（lite），未明确偏好时用 full */
function defaultAnimLevel() {
  try { return (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) ? 'lite' : 'full'; }
  catch (e) { return 'full'; }
}
/** 设置动画强度：写入 body[data-anim]（CSS 控制）+ JS 特效函数读取 animLevel；v2.1 重建粒子并同步 rAF 调度 */
function setAnimLevel(level) {
  const v = (level === 'lite' || level === 'off') ? level : 'full';
  animLevel = v;
  document.body.dataset.anim = v;
  if (typeof v21SyncAmbient === 'function') v21SyncAmbient(true);
  else if (v === 'full') { const box = $('embers'); if (box && !box.children.length) spawnEmbers(); if (typeof spawnTitleParticles === 'function') spawnTitleParticles(); }
  syncSettingsUI();
  return animLevel;
}
function animOn() { return animLevel !== 'off'; }
/** v2.4：伤害数字合并开关（与设置面板 #v24MergeDmg 共用数据源） */
function setDmgMerge(v) {
  dmgMergeOn = !!v;
  if (window.V24 && typeof window.V24.syncUI === 'function') window.V24.syncUI();
  return dmgMergeOn;
}
function reducedMotion() {
  return animLevel === 'off' || !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}
function isBusyOverlay() {
  return exitOpen || mapOpen || titleOpen || settingsOpen || tutorialOpen || achOpen || codexOpen || historyOpen || seedOpen || cloudBoardOpen || statsOpen || slotsOpen || saveIOOpen || !!shop || !!camp || !!eventState || !!picker || rewards || (typeof pileOpen !== 'undefined' && pileOpen) ||
    $('reward').classList.contains('show') || $('savePrompt').classList.contains('show') || $('bossRelic').classList.contains('show');
}

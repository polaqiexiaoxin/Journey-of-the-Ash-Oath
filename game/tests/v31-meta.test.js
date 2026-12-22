/**
 * v3.1 长线系统与文案一致性白盒（Node 内置 test runner）
 * 覆盖：余烬残忆 / 守誓者的祝福 / 灰烬行者解锁 / 每日轮换 / 中期成就 / 文案与 i18n 快照
 * 运行：node --test tests/v31-meta.test.js（已并入 npm test）
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const R = require('../src/core/rules.js');
const E = require('../src/core/ember.js');

// ---- localStorage 桩（与 v31-story.test.js 同口径） ----
const store = new Map();
global.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => { store.set(k, String(v)); },
  removeItem: (k) => { store.delete(k); },
  clear: () => { store.clear(); }
};

function readSrc(rel) { return fs.readFileSync(path.join(ROOT, rel), 'utf8'); }

/* ===================== 余烬残忆：状态与结算 ===================== */
test('V31M-01 余烬残忆：空状态 / 清洗非法字段 / 存取往返', () => {
  const s = E.emptyState();
  assert.deepStrictEqual(s, { version: 1, memory: 0, total: 0, starters: {}, potion: false, pages: {}, extraSlot: false, cardBack: false, blessing: { losses: 0, enabled: false, kind: '' } });
  assert.deepStrictEqual(E.normalizeState(null), E.emptyState());
  assert.deepStrictEqual(E.normalizeState({ version: 2, memory: 99 }), E.emptyState(), '版本不符整体回落');
  const dirty = E.normalizeState({
    version: 1, memory: 12.9, total: 3, starters: { knight: 'nope', pyromancer: 'yuhuo' },
    potion: 'yes', pages: { vera: true, bogus: true }, blessing: { losses: -4, enabled: true, kind: 'hp' }
  });
  assert.strictEqual(dirty.memory, 12);
  assert.strictEqual(dirty.total, 12, '累计不小于可用');
  assert.deepStrictEqual(dirty.starters, { pyromancer: 'yuhuo' }, '非法备选牌 id 被丢弃');
  assert.strictEqual(dirty.potion, false, 'potion 只认布尔 true');
  assert.deepStrictEqual(dirty.pages, { vera: true });
  assert.strictEqual(dirty.blessing.losses, 0);
  assert.strictEqual(dirty.blessing.enabled, false, '未达连败门槛不得开启祝福');
  store.clear();
  E.saveState(Object.assign(E.emptyState(), { memory: 40, total: 60 }));
  assert.strictEqual(store.get('cb.ember.v1') !== undefined, true, '写入 cb.ember.v1');
  assert.strictEqual(E.loadState().memory, 40);
});

test('V31M-02 余烬残忆：结算公式（层数 ×2 + 精英 ×3 + 首领 ×5，通关 +20），失败也结算', () => {
  const lose = E.settle(E.emptyState(), { chapter: 1, floor: 2, elitesWon: 1, bossesWon: 0 }, 'lose');
  assert.strictEqual(lose.gain, (2 + 1) * 2 + 1 * 3, '第一幕第 3 层 + 1 精英');
  assert.deepStrictEqual(lose.breakdown, { floors: 3, elites: 1, bosses: 0, win: 0 });
  const win = E.settle(E.emptyState(), { chapter: 3, floor: 6, elitesWon: 2, bossesWon: 3 }, 'win');
  assert.strictEqual(win.breakdown.floors, 2 * R.MAP_ROWS + 7, '跨幕累计层数');
  assert.strictEqual(win.gain, win.breakdown.floors * 2 + 2 * 3 + 3 * 5 + 20);
  assert.strictEqual(win.state.memory, win.gain);
  assert.strictEqual(win.state.total, win.gain);
  const twice = E.settle(win.state, { chapter: 1, floor: 0 }, 'lose');
  assert.strictEqual(twice.state.memory, win.gain + 2, '累计叠加');
});

test('V31M-03 守誓者的祝福：连续 2 局第一幕第 3 层前失败后可选；中断即清零并自动关闭', () => {
  let st = E.emptyState();
  const early = { chapter: 1, floor: 1 };   // 第 2 层（< 3）
  st = E.settle(st, early, 'lose').state;
  assert.strictEqual(E.blessingEligible(st), false, '1 局不足');
  st = E.settle(st, early, 'lose').state;
  assert.strictEqual(E.blessingEligible(st), true, '2 局达成');
  assert.strictEqual(E.setBlessing(st, 'hp').ok, true);
  st = E.setBlessing(st, 'hp').state;
  assert.strictEqual(st.blessing.enabled, true);
  assert.strictEqual(st.blessing.kind, 'hp');
  // 关闭
  st = E.setBlessing(st, '').state;
  assert.strictEqual(st.blessing.enabled, false);
  // 再次开启
  st = E.setBlessing(st, 'potion').state;
  assert.strictEqual(st.blessing.kind, 'potion');
  // 走到更远 → 连败中断，祝福自动关闭
  st = E.settle(st, { chapter: 1, floor: 4 }, 'lose').state;
  assert.strictEqual(st.blessing.losses, 0);
  assert.strictEqual(st.blessing.enabled, false, '中断后自动关闭');
  assert.strictEqual(E.setBlessing(st, 'hp').ok, false, '未达门槛不可开启');
  // 通关同样清零
  st = E.settle(E.settle(E.emptyState(), early, 'lose').state, early, 'lose').state;
  st = E.settle(st, { chapter: 3, floor: 6 }, 'win').state;
  assert.strictEqual(E.blessingEligible(st), false);
});

test('V31M-04 兑换：起始备选牌 / 启程药水 / 残页补录（不足、已拥有、未知 id 均拒绝）', () => {
  const poor = E.emptyState();
  assert.strictEqual(E.buyStarter(poor, 'knight', 'duanshi').reason, 'poor');
  assert.strictEqual(E.buyPotion(poor).reason, 'poor');
  assert.strictEqual(E.buyPage(poor, 'vera').reason, 'poor');
  const rich = Object.assign(E.emptyState(), { memory: 100, total: 100 });
  assert.strictEqual(E.buyStarter(rich, 'knight', 'nope').reason, 'unknown');
  assert.strictEqual(E.buyPage(rich, 'nope').reason, 'unknown');
  const a = E.buyStarter(rich, 'knight', 'duanshi');
  assert.strictEqual(a.ok, true);
  assert.strictEqual(a.state.memory, 100 - E.COSTS.starter);
  assert.strictEqual(E.buyStarter(a.state, 'knight', 'chongzhan').reason, 'owned', '每角色仅 1 张');
  const b = E.buyPotion(a.state);
  assert.strictEqual(b.ok, true);
  assert.strictEqual(E.buyPotion(b.state).reason, 'owned');
  const c = E.buyPage(b.state, 'morn');
  assert.strictEqual(c.ok, true);
  assert.strictEqual(E.buyPage(c.state, 'morn').reason, 'owned');
  assert.strictEqual(c.state.memory, 100 - E.COSTS.starter - E.COSTS.potion - E.COSTS.page);
  assert.deepStrictEqual(E.PAGE_IDS, ['iseran', 'vera', 'morn']);
});

test('V31M-05 开局装载：备选牌替换 1 张基础牌 / 药水不超过栏位 / 祝福生命 +10%', () => {
  const run = R.makeRun(12345, 'knight', 0);
  const before = run.deck.filter((c) => c.id === 'anying').length;
  assert.ok(before >= 1, '骑士初始牌组含暗影重击');
  const out = E.applyLoadout(run, { starter: E.STARTER_SWAPS.knight[0], blessing: 'hp', potion: true }, () => 0);
  assert.strictEqual(out.swapped, true);
  assert.strictEqual(run.deck.filter((c) => c.id === 'anying').length, before - 1, '只替换 1 张');
  assert.strictEqual(run.deck.filter((c) => c.id === 'duanshi').length, 1);
  assert.strictEqual(run.deck.length, 24, '牌组张数不变');
  assert.strictEqual(run.blessing, 'hp');
  assert.strictEqual(out.potions.length, 1, '启程药水 1 瓶');
  assert.ok(run.maxHp > 78, '最大生命提升');
  assert.strictEqual(run.hp, run.maxHp);
  // 祝福药水 + 启程药水 = 2 瓶，且不超过药水栏
  const run2 = R.makeRun(12345, 'pyromancer', 0);
  const out2 = E.applyLoadout(run2, { starter: null, blessing: 'potion', potion: true }, () => 0.99);
  assert.strictEqual(out2.potions.length, 2);
  assert.ok(run2.potions.length <= R.POTION_SLOTS);
  // 找不到 from 时不替换
  const run3 = R.makeRun(12345, 'knight', 0);
  run3.deck = run3.deck.filter((c) => c.id !== 'anying');
  assert.strictEqual(E.applyLoadout(run3, { starter: E.STARTER_SWAPS.knight[0] }, () => 0).swapped, false);
  // 每日挑战不吃装载（由 battle.js 判定；此处校验装载函数本身无副作用）
  const run4 = R.makeRun(12345, 'knight', 0);
  assert.deepStrictEqual(E.applyLoadout(run4, null, () => 0), { swapped: false, potions: [], blessing: '' });
});

test('V31M-06 装载读取：loadout 只在已购买 / 已开启时返回内容', () => {
  const st = Object.assign(E.emptyState(), { memory: 0, starters: { bonewalker: 'jiren' }, potion: true });
  assert.deepStrictEqual(E.loadout(st, 'knight'), { starter: null, blessing: '', potion: true });
  assert.strictEqual(E.loadout(st, 'bonewalker').starter.id, 'jiren');
  const blessed = E.setBlessing(Object.assign(E.emptyState(), { blessing: { losses: 2, enabled: false, kind: '' } }), 'potion').state;
  assert.strictEqual(E.loadout(blessed, 'knight').blessing, 'potion');
});

/* ===================== 规则侧：祝福局不计成就 ===================== */
test('V31M-07 祝福局：evaluateAchievements 不解锁任何成就（含第一幕定向解锁）', () => {
  const run = R.makeRun(7, 'knight', 0);
  run.chapter = 2; run.elitesWon = 2; run.bossesWon = 1; run.upgradesDone = 5; run.skippedRewards = 3;
  run.blessing = 'hp';
  const out = R.evaluateAchievements(R.emptyAchievements(), 'win', run, { at: 1, clearedAct1: true });
  assert.deepStrictEqual(out.newlyUnlocked, []);
  assert.strictEqual(R.countAchievements(out.achievements), 0);
  run.blessing = '';
  const out2 = R.evaluateAchievements(R.emptyAchievements(), 'win', run, { at: 1 });
  assert.ok(out2.newlyUnlocked.includes('first_elite') && out2.newlyUnlocked.includes('forge_3') && out2.newlyUnlocked.includes('skip_reward'));
});

test('V31M-08 中期成就：解锁条件与进度口径', () => {
  const base = { charId: 'knight', ascension: 0, hp: 10, maxHp: 78, gold: 0, relics: [], stats: { turns: 50, maxHit: 1 }, chapter: 1 };
  const mk = (patch) => Object.assign({}, base, patch);
  assert.ok(!R.evaluateAchievements(R.emptyAchievements(), 'lose', mk({}), { at: 1 }).newlyUnlocked.includes('first_elite'));
  assert.ok(R.evaluateAchievements(R.emptyAchievements(), 'lose', mk({ elitesWon: 1 }), { at: 1 }).newlyUnlocked.includes('first_elite'), '精英首杀不要求通关');
  assert.ok(R.evaluateAchievements(R.emptyAchievements(), 'lose', mk({ chapter: 3 }), { at: 1 }).newlyUnlocked.includes('reach_act3'), '踏入烬海不要求通关');
  assert.ok(R.evaluateAchievements(R.emptyAchievements(), 'lose', mk({ skippedRewards: 1 }), { at: 1 }).newlyUnlocked.includes('skip_reward'));
  assert.ok(!R.evaluateAchievements(R.emptyAchievements(), 'lose', mk({ upgradesDone: 2 }), { at: 1 }).newlyUnlocked.includes('forge_3'));
  assert.ok(R.evaluateAchievements(R.emptyAchievements(), 'lose', mk({ upgradesDone: 3 }), { at: 1 }).newlyUnlocked.includes('forge_3'));
  assert.ok(!R.evaluateAchievements(R.emptyAchievements(), 'lose', mk({ deck: new Array(20).fill({}) }), { at: 1 }).newlyUnlocked.includes('deck_thin'), '精简之刃要求通关');
  assert.ok(R.evaluateAchievements(R.emptyAchievements(), 'win', mk({ chapter: 2, deck: new Array(20).fill({}) }), { at: 1 }).newlyUnlocked.includes('deck_thin'));
  assert.ok(!R.evaluateAchievements(R.emptyAchievements(), 'win', mk({ chapter: 2, deck: new Array(21).fill({}) }), { at: 1 }).newlyUnlocked.includes('deck_thin'));
  assert.ok(R.evaluateAchievements(R.emptyAchievements(), 'lose', mk({ daily: '2026-12-21' }), { at: 1 }).newlyUnlocked.includes('daily_try'), '每日一试不论胜负');
  // 进度口径：历史条目驱动（achievementProgress(id, ach, records, history) → { current, target }）
  const hist = R.normalizeHistory({ version: R.HISTORY_VERSION, list: [{ result: 'lose', charId: 'knight', seed: 1, ascension: 0, chapter: 1, turns: 9, dmgDealt: 1, maxHit: 1, battlesWon: 1, deckSize: 12, gold: 0, relics: 0, hp: 0, maxHp: 78, at: 1, elitesWon: 2, upgradesDone: 2 }] });
  const prog = (id) => R.achievementProgress(id, R.emptyAchievements(), null, hist).current;
  assert.strictEqual(prog('first_elite'), 1);
  assert.strictEqual(prog('forge_3'), 2);
  assert.strictEqual(prog('reach_act3'), 0);
  assert.strictEqual(prog('daily_try'), 0);
  assert.strictEqual(prog('skip_reward'), 0);
  assert.strictEqual(prog('deck_thin'), 0, '未通关不计精简之刃进度');
});

/* ===================== 灰烬行者解锁 / 每日轮换 ===================== */
test('V31M-09 灰烬行者：解锁条件改为「击败第一幕首领」，幕间预览不再作为唯一入口', () => {
  const v30 = readSrc('src/ui/v30.js');
  assert.ok(v30.includes("achUnlocked('act1_clear')"), '读取 act1_clear 成就作为解锁依据');
  assert.ok(v30.includes("cb.ach.v1"), '从持久化成就库读取');
  assert.ok(!v30.includes('完成序章后解锁灰烬行者'), '旧解锁文案已移除');
  assert.ok(v30.includes('击败第一幕首领后解锁灰烬行者'), '新解锁提示存在');
  const render = readSrc('src/ui/render.js');
  assert.ok(render.includes('击败第一幕首领解锁') && !render.includes('完成序章解锁'), '角色卡标签同步');
  const battle = readSrc('src/flow/battle.js');
  assert.ok(battle.includes("queueEmberBanner({ kind: 'ach', glyph: '✹', title: '新角色解锁'"), '击败第一幕首领后提示解锁');
});

test('V31M-10 每日挑战：进阶 0–2 + 三名初始角色轮换，确定性且不涉及灰烬行者', () => {
  for (let d = 1; d <= 40; d++) {
    const k = '2026-11-' + String(d).padStart(2, '0');
    const dc = R.dailyChallenge(k);
    assert.ok(dc.ascension >= 0 && dc.ascension <= 2, '进阶 0–2：' + k);
    assert.ok(['knight', 'pyromancer', 'bonewalker'].includes(dc.charId), '角色轮换池：' + k);
    assert.notStrictEqual(dc.charId, 'ash_wanderer', '未解锁角色不进每日');
    assert.deepStrictEqual(R.dailyChallenge(k), dc, '同日同结果');
  }
  assert.notStrictEqual(R.dailyRotation('2026-11-01').charId + R.dailyRotation('2026-11-01').ascension,
    R.dailyRotation('2026-11-02').charId + R.dailyRotation('2026-11-02').ascension, '异日不同（40 天内至少一次变化）');
  const render = readSrc('src/ui/render.js');
  assert.ok(render.includes('dailyCharId') && render.includes('challenge.ascension'), '标题每日信息读取当日配置');
  assert.ok(!render.includes("dailyMode ? 3 : selectedAsc"), '旧的固定进阶 3 已移除');
});

/* ===================== 文案一致性扫描（P2-01） ===================== */
const SCAN_FILES = [
  'index.html', 'sw.js',
  'src/core/rules.js', 'src/core/v30-data.js', 'src/core/ember.js', 'src/core/save.js',
  'src/flow/battle.js', 'src/flow/meta.js', 'src/flow/combat.js', 'src/flow/map.js',
  'src/ui/render.js', 'src/ui/v30.js', 'src/ui/v30-story.js', 'src/ui/v31-story.js', 'src/ui/v27.js'
];
const FORBIDDEN = [
  ['无名墓碑', '旧支线名'],
  ['潮下回声', '旧支线名'],
  ['七层尽头', '旧引导口径（七层 / 骸骨魔王在尽头）'],
  ['七层分支征程，直抵骸骨魔王', '旧标题副文案（ACT_MAX≥3 已改三幕）'],
  ['使用全部三名角色', '旧成就文案（应为三名初始角色）'],
  ['15 回合内通关每日挑战', '旧每日疾行口径（应为 45 回合）'],
  ['three characters', '旧英文口径'],
  ['within 15 turns', '旧英文口径']
];

test('V31M-11 文案扫描：运行期源码不含旧口径字符串', () => {
  SCAN_FILES.forEach((rel) => {
    if (!fs.existsSync(path.join(ROOT, rel))) return;
    const text = readSrc(rel);
    FORBIDDEN.forEach(([needle, why]) => {
      assert.ok(!text.includes(needle), `${rel} 仍含「${needle}」（${why}）`);
    });
  });
});

test('V31M-12 文案扫描：支线名与 id 在数据、剧情、提示词文档三处一致', () => {
  const data = readSrc('src/core/v30-data.js');
  const story = readSrc('src/ui/v30-story.js');
  [['vera', '焚名书库'], ['knight', '断剑之约'], ['morn', '无名碑林'], ['wanderer', '潮下遗誓']].forEach(([id, title]) => {
    assert.ok(story.includes(title), 'v30-story 支线标题 ' + title);
    assert.ok(story.includes(id), 'v30-story 支线 id ' + id);
    assert.ok(data.includes(id), 'v30-data 支线 id ' + id);
  });
  // 旧支线名不得回潮（同时由 V31M-11 扫描覆盖）
  ['无名墓碑', '潮下回声'].forEach((old) => {
    assert.ok(!story.includes(old) && !data.includes(old), '旧支线名回潮：' + old);
  });
});

test('V31M-13 i18n 快照：全部成就名称 / 描述与余烬面板关键文案均有英文词条', () => {
  const i18n = readSrc('src/ui/i18n.js');
  const dict = {};
  const re = /(['"])((?:[^\\]|\\.)*?)\1\s*:\s*(['"])((?:[^\\]|\\.)*?)\3/g;
  let m;
  while ((m = re.exec(i18n))) { dict[m[2]] = m[4]; }
  const missing = [];
  Object.keys(R.ACHIEVEMENTS).forEach((id) => {
    const a = R.ACHIEVEMENTS[id];
    if (!a.nameEn && dict[a.name] === undefined) missing.push('name:' + a.name);
    if (!a.descEn && dict[a.desc] === undefined) missing.push('desc:' + a.desc);
  });
  ['余烬残忆', '守誓者的祝福', '起始备选牌', '启程药水', '余烬残页补录', '击败第一幕首领解锁', '标准难度 · 无额外压力'].forEach((s) => {
    if (dict[s] === undefined) missing.push('ui:' + s);
  });
  assert.deepStrictEqual(missing, [], '缺英文词条：' + missing.join(' / '));
});

test('V31M-14 工程静态：ember.js 挂载顺序、预缓存与体积预算', () => {
  const html = readSrc('index.html');
  assert.ok(html.indexOf('src/core/rules.js') < html.indexOf('src/core/ember.js'), 'ember.js 在 rules.js 之后');
  const sw = readSrc('sw.js');
  assert.ok(sw.includes("'./src/core/ember.js'"), 'sw.js 预缓存包含 ember.js');
  const size = fs.statSync(path.join(ROOT, 'src/core/ember.js')).size;
  assert.ok(size < 20 * 1024, 'ember.js < 20KB，实际 ' + size);
  assert.strictEqual(JSON.parse(JSON.stringify(E)).KEY, 'cb.ember.v1');
  // 结算侧接线
  const battle = readSrc('src/flow/battle.js');
  assert.ok(battle.includes('window.EmberRules.settle') && battle.includes('onRunSettled'), '局末结算接线');
  assert.ok(battle.includes('!o.dailyDate && window.EmberRules'), '每日挑战不吃装载');
  assert.ok(battle.includes('Run.skippedRewards') && battle.includes('Run.elitesWon') && battle.includes('Run.bossesWon'), '局内计数接线');
});

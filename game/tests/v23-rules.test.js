/**
 * 烬誓之旅 · v2.3「长线目标、重玩性与记录」规则层测试
 * 覆盖：每日词缀（5 选 3 确定性 / 奖励偏移 / 精英强化 / 开局效果数据）/ 成就 24 项与分组进度 /
 *      历史 v3 兼容清洗 / 评级 S·A·B·C / 统计派生与筛选 / 存档导入校验 / Run 新字段。
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../src/core/rules.js');

test('v2.3 每日词缀池：5 条定义完整（id/name/short/glyph/kind/desc），DAILY_MOD_COUNT=3', () => {
  assert.deepStrictEqual(R.DAILY_MODIFIER_IDS, ['elite_guard', 'reward_shift', 'opening_surge', 'opening_thorns', 'opening_armor']);
  R.DAILY_MODIFIER_IDS.forEach((id) => {
    const m = R.DAILY_MODS[id];
    assert.ok(m && m.id === id && m.name && m.short && m.glyph && m.kind && m.desc, '词缀字段完整 ' + id);
    assert.ok(['挑战', '机遇', '增益'].includes(m.kind), '词缀类型合法 ' + id);
  });
  assert.equal(R.DAILY_MOD_COUNT, 3);
});

test('v2.3 每日词缀：按日期确定性 5 选 3（按池序返回、无重复），跨日轮换且同日一致', () => {
  const a1 = R.dailyModifiers('2026-12-20');
  const a2 = R.dailyModifiers('2026-12-20');
  assert.deepStrictEqual(a1, a2);
  assert.equal(a1.length, 3);
  assert.equal(new Set(a1).size, 3);
  assert.deepStrictEqual(a1, R.DAILY_MODIFIER_IDS.filter((id) => a1.includes(id)), '按池序返回');
  assert.deepStrictEqual(a1, ['reward_shift', 'opening_thorns', 'opening_armor']);
  const seen = new Set();
  for (let d = 1; d <= 14; d++) {
    const key = '2026-12-' + String(d).padStart(2, '0');
    const mods = R.dailyModifiers(key);
    assert.equal(mods.length, 3);
    assert.equal(new Set(mods).size, 3);
    seen.add(mods.join(','));
  }
  assert.ok(seen.size >= 5, '连续 14 天应出现多种组合，实际 ' + seen.size);
  assert.equal(R.dateKeyOf('2026-02-30'), R.dateKeyOf(new Date()), '非法日期回退为今天');
  assert.equal(R.dateKeyOf('2026-12-20'), '2026-12-20');
});

test('v2.3 每日挑战与进度：dailyChallenge 带 mods；normalizeDaily 兼容旧档并自动补词缀；updateDaily 换日重置保留 mods', () => {
  const dc = R.dailyChallenge('2026-12-20');
  assert.equal(dc.date, '2026-12-20');
  assert.ok(R.DAILY_CHAR_POOL.includes(dc.charId), 'v3.1 每日角色轮换');
  assert.ok(R.DAILY_ASCENSION_POOL.includes(dc.ascension), 'v3.1 每日进阶 0–2 轮换');
  assert.deepStrictEqual(dc.mods, R.dailyModifiers('2026-12-20'));
  // 旧 version:1 数据无 mods 字段：空日期保持 []，有日期自动按当日补齐
  const oldEmpty = R.normalizeDaily({ version: 1, date: '', cleared: false, bestTurns: null, lastResult: null });
  assert.deepStrictEqual(oldEmpty.mods, []);
  const oldDay = R.normalizeDaily({ version: 1, date: '2026-12-19', cleared: true, bestTurns: 18, lastResult: 'win' });
  assert.deepStrictEqual(oldDay.mods, R.dailyModifiers('2026-12-19'));
  assert.deepStrictEqual(R.normalizeDaily({ version: 1, date: '2026-12-19', mods: ['bogus', 'opening_armor', 'opening_surge', 'opening_armor'] }).mods, ['opening_surge', 'opening_armor']);
  let d = R.updateDaily(null, '2026-12-20', 'win', { turns: 20 });
  assert.equal(d.date, '2026-12-20');
  assert.equal(d.cleared, true);
  assert.equal(d.bestTurns, 20);
  assert.deepStrictEqual(d.mods, R.dailyModifiers('2026-12-20'));
  d = R.updateDaily(d, '2026-12-20', 'win', { turns: 17 });
  assert.equal(d.bestTurns, 17);
  d = R.updateDaily(d, '2026-12-20', 'lose', { turns: 5 });
  assert.equal(d.cleared, true);
  assert.equal(d.bestTurns, 17);
  d = R.updateDaily(d, '2026-12-21', 'lose', { turns: 4 });
  assert.equal(d.date, '2026-12-21');
  assert.equal(d.cleared, false);
  assert.equal(d.bestTurns, null);
  assert.deepStrictEqual(d.mods, R.dailyModifiers('2026-12-21'));
});

test('v2.3 奖励偏移：rewardWeights 基础与偏移权重正确，rollRewards 接受 {mods} 且不改变基础池', () => {
  assert.deepStrictEqual(R.rewardWeights(0, false), { common: 0.70, uncommon: 0.25, rare: 0.05 });
  assert.deepStrictEqual(R.rewardWeights(0, true), { common: 0.55, uncommon: 0.30, rare: 0.15 });
  assert.deepStrictEqual(R.rewardWeights(1, false), { common: 0.45, uncommon: 0.40, rare: 0.15 });
  assert.deepStrictEqual(R.rewardWeights(1, true), { common: 0.30, uncommon: 0.45, rare: 0.25 });
  assert.deepStrictEqual(R.rewardWeights(9, true), { common: 0.30, uncommon: 0.45, rare: 0.25 }, 'floor 越界夹取');
  const ids = new Set(Object.values(R.REWARD_POOL).flat());
  const base = R.rollRewards(R.mulberry32(42), 0);
  const shift = R.rollRewards(R.mulberry32(42), 0, { mods: ['reward_shift'] });
  const optBool = R.rollRewards(R.mulberry32(42), 0, true);
  assert.equal(base.length, 3);
  assert.equal(shift.length, 3);
  assert.ok(shift.every((id) => ids.has(id)));
  assert.ok(optBool.every((id) => ids.has(id)));
  // 「奖励偏移」下稀有/罕见出现率提升：固定种子抽样 400 次，偏移组非普通比例应更高
  let baseSpecial = 0, shiftSpecial = 0;
  const common = new Set(R.REWARD_POOL.common);
  for (let i = 0; i < 400; i++) {
    R.rollRewards(R.mulberry32(1000 + i), 0).forEach((id) => { if (!common.has(id)) baseSpecial++; });
    R.rollRewards(R.mulberry32(1000 + i), 0, { mods: ['reward_shift'] }).forEach((id) => { if (!common.has(id)) shiftSpecial++; });
  }
  assert.ok(shiftSpecial > baseSpecial + 15, `偏移组非普通牌应明显更多（${shiftSpecial} vs ${baseSpecial}）`);
});

test('v2.3 精英强化：applyDailyEncounterMods 仅对精英节点生效（HP ×1.15、攻击意图 +1），不改入参', () => {
  const enc = { enemyId: 'warden', floor: 2, hpMult: 1.2, atkBonus: 2, kind: 'elite' };
  const out = R.applyDailyEncounterMods(enc, ['elite_guard', 'opening_armor']);
  assert.notEqual(out, enc);
  assert.equal(enc.hpMult, 1.2);
  assert.equal(enc.atkBonus, 2);
  assert.ok(Math.abs(out.hpMult - 1.2 * 1.15) < 1e-9);
  assert.equal(out.atkBonus, 3);
  assert.equal(R.applyDailyEncounterMods({ enemyId: 'guard', hpMult: 1, atkBonus: 0, kind: 'normal' }, ['elite_guard']).kind, 'normal');
  assert.equal(R.applyDailyEncounterMods({ enemyId: 'guard', hpMult: 1, atkBonus: 0, kind: 'normal' }, ['elite_guard']).hpMult, 1);
  assert.equal(R.applyDailyEncounterMods(enc, ['opening_surge']), enc, '无精英强化时原样返回');
  const plain = R.applyDailyEncounterMods({ kind: 'elite' }, ['elite_guard']);
  assert.equal(plain.hpMult, 1.15);
  assert.equal(plain.atkBonus, 1);
  const run = R.makeRun(12345, 'knight', 0); run.daily = '2026-12-20';
  assert.deepStrictEqual(R.runDailyModifiers(run), R.dailyModifiers('2026-12-20'));
  assert.equal(R.hasDailyModifier(run, 'reward_shift'), true);
  assert.deepStrictEqual(R.runDailyModifiers({ daily: '' }), []);
});

test('v2.3/v3.0/v3.1 成就 38 项：4 分组（战斗 11 / 构筑 9 / 收集 7 / 挑战 11），3 项隐藏成就带提示', () => {
  assert.equal(Object.keys(R.ACHIEVEMENTS).length, 38);
  assert.deepStrictEqual(R.ACH_CATEGORIES.map((c) => c.id), ['combat', 'build', 'collect', 'challenge']);
  const counts = {};
  Object.values(R.ACHIEVEMENTS).forEach((a) => {
    assert.ok(['combat', 'build', 'collect', 'challenge'].includes(a.cat), '分组合法 ' + a.id);
    assert.ok(a.target >= 1, 'target 合法 ' + a.id);
    counts[a.cat] = (counts[a.cat] || 0) + 1;
  });
  assert.deepStrictEqual(counts, { combat: 11, build: 9, collect: 7, challenge: 11 });
  const hidden = Object.values(R.ACHIEVEMENTS).filter((a) => a.hidden).map((a) => a.id).sort();
  assert.deepStrictEqual(hidden, ['guard_3', 'no_relic_win', 'true_shore']);
  hidden.forEach((id) => assert.ok(R.ACHIEVEMENTS[id].hint, id + ' 有待解锁条件提示'));
});

test('v2.3 新成就解锁（v3.0 阈值适配）：full_clear / guard_3 / big_deck_40 / potion_8 / all_chars_win / daily_fast(≤45) / no_relic_win 边界', () => {
  const baseRun = () => { const r = R.makeRun(7, 'bonewalker', 0); r.chapter = 2; r.hp = 10; r.maxHp = 63; r.gold = 1; r.deck = new Array(41).fill({ id: 'zhanhun' }); r.relics = []; return r; };
  const eval0 = (run, result) => R.evaluateAchievements(R.emptyAchievements(), result || 'win', run, { at: 10 }).newlyUnlocked;
  // 满血 + 5 击杀 + 3 护卫 + 8 药水 + 40 张 + 无遗物 + 15 回合每日
  let r = baseRun(); r.daily = '2026-12-20'; r.stats = { turns: 15, dmgDealt: 500, maxHit: 40, maxBattleKills: 5, guardKills: 3, potionsUsed: 8 };
  let got = eval0(r);
  ['full_clear', 'guard_3', 'big_deck_40', 'potion_8', 'daily_fast', 'no_relic_win', 'win_bonewalker'].forEach((id) => assert.ok(got.includes(id), '应解锁 ' + id + '，实际 ' + got.join(',')));
  assert.ok(!got.includes('outnumbered') === false, '单场 5 杀同样满足以寡敌众');
  // 边界：4 杀 / 2 护卫 / 39 张 / 7 药水 / 16 回合每日 / 有遗物
  r = baseRun(); r.daily = '2026-12-20'; r.deck = new Array(39).fill({ id: 'zhanhun' }); r.relics = ['a']; r.stats = { turns: 46, dmgDealt: 100, maxHit: 5, maxBattleKills: 4, guardKills: 2, potionsUsed: 7 };
  got = eval0(r);
  ['full_clear', 'guard_3', 'big_deck_40', 'potion_8', 'daily_fast', 'no_relic_win'].forEach((id) => assert.ok(!got.includes(id), '不应解锁 ' + id));
  // 败北不触发胜利类新成就（potion_8 仍可累计）
  r = baseRun(); r.stats = { turns: 5, dmgDealt: 50, maxHit: 5, maxBattleKills: 5, guardKills: 3, potionsUsed: 8 };
  got = eval0(r, 'lose');
  assert.ok(!got.includes('no_relic_win') && !got.includes('big_deck_40') && !got.includes('daily_fast'));
  assert.ok(got.includes('full_clear') && got.includes('guard_3') && got.includes('potion_8'));
  // 三相归一：需三角色全部通关（同一次调用需读到刚解锁的角色成就）
  r = baseRun(); r.stats = { turns: 40, dmgDealt: 100, maxHit: 5 };
  const pre = R.normalizeAchievements({ version: 1, unlocked: { win_knight: 1, win_pyromancer: 1 } });
  const out = R.evaluateAchievements(pre, 'win', r, { at: 20 }).newlyUnlocked;
  assert.ok(out.includes('win_bonewalker') && out.includes('all_chars_win'), out.join(','));
  const pre2 = R.normalizeAchievements({ version: 1, unlocked: { win_knight: 1 } });
  assert.ok(!R.evaluateAchievements(pre2, 'win', baseRun(), { at: 20 }).newlyUnlocked.includes('all_chars_win'));
});

test('v2.3 成就进度：解锁即满；累计型取历史最佳；all_chars_win 按三角色成就计数；空历史安全', () => {
  assert.deepStrictEqual(R.achievementProgress('big_deck_40', R.emptyAchievements(), null, R.emptyHistory()), { current: 0, target: 40 });
  assert.deepStrictEqual(R.achievementProgress('unknown_x', null, null, null), { current: 0, target: 1 });
  const hist = R.normalizeHistory({ version: 3, list: [
    { result: 'win', charId: 'knight', deckSize: 32, gold: 280, relics: 4, maxHit: 25, maxBattleKills: 4, guardKills: 2, potionsUsed: 6 },
    { result: 'win', charId: 'pyromancer', daily: '2026-12-20', turns: 14, relics: 0, deckSize: 25, maxBattleKills: 5, guardKills: 3, potionsUsed: 9 }
  ] });
  const ach = R.normalizeAchievements({ version: 1, unlocked: { win_knight: 1, win_pyromancer: 1 } });
  assert.deepStrictEqual(R.achievementProgress('full_clear', ach, null, hist), { current: 5, target: 5 });
  assert.deepStrictEqual(R.achievementProgress('guard_3', ach, null, hist), { current: 3, target: 3 });
  assert.deepStrictEqual(R.achievementProgress('big_deck_40', ach, null, hist), { current: 32, target: 40 });
  assert.deepStrictEqual(R.achievementProgress('potion_8', ach, null, hist), { current: 8, target: 8 }, '进度夹取到 target');
  assert.deepStrictEqual(R.achievementProgress('all_chars_win', ach, null, hist), { current: 2, target: 3 });
  assert.deepStrictEqual(R.achievementProgress('daily_fast', ach, null, hist), { current: 1, target: 1 });
  assert.deepStrictEqual(R.achievementProgress('no_relic_win', ach, null, hist), { current: 1, target: 1 });
  assert.deepStrictEqual(R.achievementProgress('full_clear', R.normalizeAchievements({ version: 1, unlocked: { full_clear: 1 } }), null, null), { current: 5, target: 5 });
  assert.deepStrictEqual(R.achievementProgress('first_win', R.emptyAchievements(), { wins: 3, bestTurns: 18 }, R.emptyHistory()), { current: 1, target: 1 });
});

test('v2.3 结算评级：败北 C；S=满血且 1–35 回合；A=≥55% 生命或 ≤32 回合；其余 B', () => {
  const mk = (hp, maxHp, turns) => ({ hp, maxHp, stats: { turns } });
  assert.equal(R.resultRating('win', mk(78, 78, 20)), 'S');
  assert.equal(R.resultRating('win', mk(78, 78, 35)), 'S');
  assert.equal(R.resultRating('win', mk(78, 78, 36)), 'A', '满血但超过 35 回合 → A（≤32? 36 否，但 100% 生命 ≥55%）');
  assert.equal(R.resultRating('win', mk(78, 78, 0)), 'A', '0 回合不计 S');
  assert.equal(R.resultRating('win', mk(50, 78, 40)), 'A');
  assert.equal(R.resultRating('win', mk(43, 78, 40)), 'A', '43/78≈55.1% ≥55% → A');
  assert.equal(R.resultRating('win', mk(42, 78, 40)), 'B', '42/78≈53.8% 且 >32 回合 → B');
  assert.equal(R.resultRating('win', mk(20, 78, 32)), 'A');
  assert.equal(R.resultRating('win', mk(20, 78, 33)), 'B');
  assert.equal(R.resultRating('lose', mk(78, 78, 10)), 'C');
  assert.equal(R.resultRating('lose', mk(0, 78, 99)), 'C');
  assert.equal(R.resultRating('win', { hp: 10, maxHp: 0, stats: { turns: 10 } }), 'A');
});

test('v2.3 历史 v3：兼容 v1/v2 旧档；新字段清洗（durationMs / diedTo / rating / picks / dailyMods / 统计）；未知敌人丢弃', () => {
  const v1 = R.normalizeHistory({ version: 1, list: [{ result: 'win', seed: 12345, charId: 'knight' }] });
  assert.equal(v1.version, 3);
  assert.equal(v1.list.length, 1);
  assert.equal(v1.list[0].rating, '');
  assert.deepStrictEqual(v1.list[0].picks, []);
  const v2 = R.normalizeHistory({ version: 2, list: [{ result: 'win', daily: '2026-12-19', charId: 'pyromancer' }] });
  assert.equal(v2.list[0].daily, '2026-12-19');
  assert.deepStrictEqual(v2.list[0].dailyMods, R.dailyModifiers('2026-12-19'), 'v2 每日旧档自动补词缀');
  assert.deepStrictEqual(R.normalizeHistory({ version: 4, list: [{ result: 'win' }] }), { version: 3, list: [] }, '未知版本整档丢弃');
  const dirty = R.normalizeHistory({ version: 3, list: [{
    result: 'lose', charId: 'hacker', seed: -5, ascension: 99, diedTo: 'not_an_enemy', rating: 'Z',
    durationMs: -9, picks: ['zhanhun', 'not_a_card', 'zhanhun', 123], dailyMods: ['bogus', 'opening_armor'], maxBattleKills: 9, guardKills: -1, potionsUsed: 99.8
  }] }).list[0];
  assert.equal(dirty.charId, 'knight');
  assert.equal(dirty.seed, 1);
  assert.equal(dirty.ascension, 5);
  assert.equal(dirty.diedTo, '', '未知阵亡敌人丢弃');
  assert.equal(dirty.rating, '', '非法评级丢弃');
  assert.equal(dirty.durationMs, 0);
  assert.deepStrictEqual(dirty.picks, ['zhanhun', 'zhanhun'], '仅保留合法卡牌 id（最多 120）');
  assert.deepStrictEqual(dirty.dailyMods, ['opening_armor']);
  assert.equal(dirty.maxBattleKills, 5, '单场击杀夹取到 5');
  assert.equal(dirty.guardKills, 0);
  assert.equal(dirty.potionsUsed, 99);
  const legal = R.normalizeHistory({ version: 3, list: [{ result: 'lose', diedTo: 'warden', rating: 'C', picks: new Array(130).fill('zhanhun') }] });
  assert.equal(legal.list[0].diedTo, 'warden');
  assert.equal(legal.list[0].rating, 'C');
  assert.equal(legal.list[0].picks.length, 120);
});

test('v2.3 makeHistoryEntry：写入用时 / 败于 / 评级 / 选牌 / 词缀 / 战斗统计', () => {
  const run = R.makeRun(12345, 'pyromancer', 2);
  run.startedAt = 100000; run.daily = '2026-12-20'; run.hp = 10; run.maxHp = 76; run.picks = ['zhanhun', 'liekong'];
  run.stats = { turns: 18, dmgDealt: 200, maxHit: 30, maxBattleKills: 5, guardKills: 2, potionsUsed: 3 };
  const win = R.makeHistoryEntry('win', run, { at: 220000 });
  assert.equal(win.durationMs, 120000);
  assert.equal(win.diedTo, '');
  assert.equal(win.rating, 'A', '10/76 且 18 回合 ≤32 → A');
  assert.deepStrictEqual(win.picks, ['zhanhun', 'liekong']);
  assert.deepStrictEqual(win.dailyMods, R.dailyModifiers('2026-12-20'));
  assert.equal(win.maxBattleKills, 5);
  assert.equal(win.guardKills, 2);
  assert.equal(win.potionsUsed, 3);
  const runL = R.makeRun(12345, 'knight', 0); runL.diedTo = 'warden'; runL.stats = { turns: 10 };
  const lose = R.makeHistoryEntry('lose', runL, { at: 5000 });
  assert.equal(lose.rating, 'C');
  assert.equal(lose.diedTo, 'warden');
  const badDied = R.makeRun(12345, 'knight', 0); badDied.diedTo = '<script>';
  assert.equal(R.makeHistoryEntry('lose', badDied, { at: 5000 }).diedTo, '');
});

test('v2.3 统计派生：空历史安全 0 态；筛选（全部/每日/标准/角色/进阶）与指标、热力、阵亡、选牌、时间线一致', () => {
  const empty = R.computeHistoryStats(R.emptyHistory());
  assert.equal(empty.runs, 0); assert.equal(empty.wins, 0); assert.equal(empty.winRate, 0); assert.equal(empty.avgTurns, 0);
  assert.deepStrictEqual(empty.deaths, []); assert.deepStrictEqual(empty.picks, []); assert.deepStrictEqual(empty.timeline, []);
  assert.equal(empty.heatmap.length, 4);
  assert.equal(empty.heatmap[0].length, R.ASCENSION_MAX + 1);
  const hist = R.normalizeHistory({ version: 3, list: [
    { result: 'win', charId: 'knight', ascension: 0, turns: 20, dmgDealt: 200, maxHit: 30, durationMs: 600000, at: 5000, daily: '2026-12-20', picks: ['zhanhun', 'chudun'] },
    { result: 'lose', charId: 'knight', ascension: 0, turns: 10, dmgDealt: 100, maxHit: 18, durationMs: 200000, at: 4000, diedTo: 'warden', picks: ['zhanhun'] },
    { result: 'win', charId: 'pyromancer', ascension: 3, turns: 30, dmgDealt: 300, maxHit: 40, durationMs: 800000, at: 3000, daily: '2026-12-19', picks: ['liekong'] },
    { result: 'lose', charId: 'bonewalker', ascension: 1, turns: 12, dmgDealt: 80, maxHit: 15, durationMs: 0, at: 2000, diedTo: 'unknown_x' }
  ] });
  const st = R.computeHistoryStats(hist);
  assert.equal(st.runs, 4); assert.equal(st.wins, 2); assert.equal(st.losses, 2); assert.equal(st.winRate, 50);
  assert.equal(st.avgTurns, 18);
  assert.equal(st.avgDurationMs, 533333.3333333334, '仅统计 durationMs>0 的 3 局');
  assert.equal(st.maxHit, 40); assert.equal(st.totalDamage, 680); assert.equal(st.bestTurns, 20);
  assert.equal(st.byChar.knight.runs, 2); assert.equal(st.byChar.knight.wins, 1); assert.equal(st.byChar.knight.winRate, 50);
  assert.equal(st.byChar.pyromancer.wins, 1); assert.equal(st.byChar.bonewalker.runs, 1);
  assert.equal(st.heatmap[0][0].runs, 2); assert.equal(st.heatmap[0][0].wins, 1); assert.equal(st.heatmap[0][0].winRate, 50);
  assert.equal(st.heatmap[1][3].runs, 1); assert.equal(st.heatmap[2][1].runs, 1);
  assert.equal(st.deaths.find((d) => d.id === 'warden').count, 1);
  assert.equal(st.deaths.find((d) => d.name === '未知敌人').count, 1);
  assert.equal(st.picks.find((p) => p.id === 'zhanhun').count, 2);
  assert.equal(st.picks.find((p) => p.id === 'zhanhun').pct, 50);
  assert.equal(st.timeline.length, 4); assert.equal(st.timeline[0].at, 5000);
  // 筛选
  assert.equal(R.filterHistory(hist, { mode: 'daily' }).length, 2);
  assert.equal(R.filterHistory(hist, { mode: 'standard' }).length, 2);
  assert.equal(R.filterHistory(hist, { charId: 'knight' }).length, 2);
  assert.equal(R.filterHistory(hist, { ascension: 3 }).length, 1);
  assert.equal(R.filterHistory(hist, { mode: 'daily', charId: 'pyromancer', ascension: 3 }).length, 1);
  assert.equal(R.filterHistory(hist, { mode: 'daily', charId: 'pyromancer', ascension: 0 }).length, 0);
  const daily = R.computeHistoryStats(hist, { mode: 'daily' });
  assert.equal(daily.runs, 2); assert.equal(daily.wins, 2); assert.equal(daily.winRate, 100);
  assert.equal(daily.avgTurns, 25);
  const f = R.computeHistoryStats(hist, { charId: 'knight', ascension: 0 });
  assert.equal(f.runs, 2); assert.equal(f.winRate, 50); assert.equal(f.deaths.length, 1);
  assert.equal(R.computeHistoryStats(hist, { charId: 'bonewalker', ascension: 5 }).runs, 0);
});

test('v2.3 存档导入校验：合法导出往返；格式错误 / 版本不兼容 / 结构损坏分别返回 format / version / corrupt', () => {
  const run = R.makeRun(12345, 'knight', 1);
  run.picks = ['zhanhun']; run.startedAt = 1700000000000; run.stats.potionsUsed = 2;
  const save = R.makeSave(run, { savedAt: 1700000005000, settings: { lang: 'en' }, records: { version: 1, runs: 5, wins: 2, bestTurns: 18, bestDmg: 300, bestHit: 40 } });
  assert.ok(save && save.schemaVersion === 2);
  const text = R.exportSaveText(save);
  assert.ok(text.indexOf('\n  "schemaVersion": 2') >= 0, '2 空格缩进导出');
  const ok = R.validateSaveImport(text);
  assert.equal(ok.ok, true);
  assert.equal(ok.save.run.seed, 12345);
  assert.deepStrictEqual(ok.save.run.picks, ['zhanhun']);
  assert.equal(ok.save.run.startedAt, 1700000000000);
  assert.equal(ok.save.run.stats.potionsUsed, 2);
  assert.equal(ok.save.settings.lang, 'en');
  assert.equal(ok.save.records.wins, 2);
  assert.equal(R.exportSaveText(null), '');
  assert.equal(R.exportSaveText({ schemaVersion: 1, run }), '');
  assert.deepStrictEqual(R.validateSaveImport(''), { ok: false, reason: 'format' });
  assert.deepStrictEqual(R.validateSaveImport('{broken'), { ok: false, reason: 'format' });
  assert.deepStrictEqual(R.validateSaveImport('[]'), { ok: false, reason: 'format' });
  assert.deepStrictEqual(R.validateSaveImport('null'), { ok: false, reason: 'format' });
  assert.deepStrictEqual(R.validateSaveImport('{"schemaVersion":1,"run":{}}'), { ok: false, reason: 'version' });
  assert.deepStrictEqual(R.validateSaveImport(JSON.stringify({ schemaVersion: 2, run: null })), { ok: false, reason: 'corrupt' });
  assert.deepStrictEqual(R.validateSaveImport(JSON.stringify({ schemaVersion: 2, run: { deck: [] } })), { ok: false, reason: 'corrupt' });
});

test('v2.3 normalizeRun：保留 picks（合法卡 / 最多 120）/ startedAt / diedTo / stats 扩展；makeRun 初始化 picks=[] 且基线 stats 不变', () => {
  const run = R.makeRun(12345, 'knight', 0);
  assert.deepStrictEqual(run.picks, []);
  assert.deepStrictEqual(run.stats, { turns: 0, dmgDealt: 0, maxHit: 0, maxScorchDetonate: 0, maxEmberShield: 0 });
  const raw = JSON.parse(JSON.stringify(run));
  raw.picks = ['zhanhun', 'bogus', 999, 'huixuan'];
  raw.startedAt = 1700000000123;
  raw.diedTo = 'warden';
  raw.stats.potionsUsed = 4;
  raw.stats.maxBattleKills = 3;
  raw.stats.guardKills = 2;
  const nr = R.normalizeRun(raw);
  assert.deepStrictEqual(nr.picks, ['zhanhun', 'huixuan']);
  assert.equal(nr.startedAt, 1700000000123);
  assert.equal(nr.diedTo, 'warden');
  assert.equal(nr.stats.potionsUsed, 4);
  assert.equal(nr.stats.maxBattleKills, 3);
  assert.equal(nr.stats.guardKills, 2);
  raw.picks = new Array(150).fill('zhanhun');
  assert.equal(R.normalizeRun(raw).picks.length, 120);
  raw.startedAt = -5; raw.diedTo = '';
  const nr2 = R.normalizeRun(raw);
  assert.equal(nr2.startedAt, undefined);
  assert.equal(nr2.diedTo, undefined);
});
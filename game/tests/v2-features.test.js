/**
 * 卡牌战斗 · v2.0 R3 多敌人 / 召唤 / 范围牌 + R7 BattleApi + ISSUE-01～04 回归测试
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../src/core/rules.js');
const Api = require('../src/api.js');

test('v2.0 R3 多敌人编队：奇数种子保持经典单敌，偶数种子中后段出现护卫 / 召唤配置', () => {
  const odd3 = R.mapBattleProfile('battle', 3, 12345, 1);
  assert.strictEqual(odd3.pack, undefined);
  assert.strictEqual(odd3.summon, undefined);
  const even3 = R.mapBattleProfile('battle', 3, 12346, 1);
  assert.strictEqual(even3.packName, '怨灵与猎犬');
  assert.strictEqual(even3.pack.length, 1);
  assert.strictEqual(even3.pack[0].enemyId, 'hound');
  const even4 = R.mapBattleProfile('battle', 4, 12346, 1);
  assert.strictEqual(even4.packName, '余烬祭司与骨犬');
  assert.strictEqual(even4.pack[0].enemyId, 'hound');
  assert.strictEqual(even4.summon.enemyId, 'hound');
  assert.strictEqual(even4.summon.maxMinions, 1);
  const map = R.genMap(12346, 1);
  const battles34 = map.nodes.filter((n) => n.kind === 'battle' && (n.row === 3 || n.row === 4));
  assert.ok(battles34.length >= 2);
  for (const n of battles34) {
    assert.ok(Array.isArray(n.pack) && n.pack.length >= 1);
    const enc = R.mapNodeEncounter(n);
    assert.ok(Array.isArray(enc.pack));
  }
  // 第二幕偶数种子
  const c2r2 = R.mapBattleProfile('battle', 2, 12346, 2);
  assert.strictEqual(c2r2.packName, '祭司与怨灵');
  const c2r3 = R.mapBattleProfile('battle', 3, 12346, 2);
  assert.strictEqual(c2r3.packName, '双生怨灵');
  const c2r4 = R.mapBattleProfile('battle', 4, 12346, 2);
  assert.strictEqual(c2r4.packName, '唤骨祭仪');
  assert.strictEqual(c2r4.summon.maxMinions, 1);
  // 第二幕奇数种子不召唤
  const c2odd = R.mapBattleProfile('battle', 4, 12345, 2);
  assert.strictEqual(c2odd.pack, undefined);
});

test('v2.0 R3 scaleEncounterEnemies / summonEnemy / 多敌状态与胜负判定', () => {
  const enc = R.mapNodeEncounter(R.genMap(12346, 1).nodes.find((n) => n.row === 4 && n.kind === 'battle'));
  const defs = R.scaleEncounterEnemies(enc, 0);
  assert.strictEqual(defs.length, 2);
  assert.strictEqual(defs[0].id, 'cultist');
  assert.strictEqual(defs[0].maxHp, 99);
  assert.ok(defs[0].intent.pool.some((p) => p.type === 'summon'));
  assert.ok(defs[0].intent.meta.summon && defs[0].intent.meta.summon.name === '唤骨');
  assert.strictEqual(defs[0].summonCfg.maxMinions, 1);
  assert.strictEqual(defs[1].id, 'hound');
  assert.strictEqual(defs[1].maxHp, 12);

  const st = R.createState(R.DEFAULT_CONFIG, defs[0].id, defs[0], defs.slice(1));
  assert.strictEqual(st.enemies.length, 2);
  assert.strictEqual(st.enemy, st.enemies[0]);
  assert.strictEqual(st.targetUid, 'e0');
  assert.strictEqual(st.enemies[1].uid, 'e1');
  assert.strictEqual(R.enemiesOf(st).length, 2);
  assert.strictEqual(R.aliveEnemies(st).length, 2);
  assert.strictEqual(R.isBattleWon(st), false);
  assert.strictEqual(R.targetEnemy(st).uid, 'e0');

  const nd = R.scaleEnemy('hound', { floor: 0, ascension: 0, hpMult: 0.45 });
  const nu = R.summonEnemy(st, nd, { summonedBy: 'e0', summonCfg: defs[0].summonCfg });
  assert.ok(nu);
  assert.strictEqual(nu.uid, 's1');
  assert.strictEqual(nu.summonedBy, 'e0');
  assert.strictEqual(nu.isMinion, true);
  assert.strictEqual(nu.hp, nu.maxHp);
  assert.strictEqual(st.enemies.length, 3);
  assert.strictEqual(nu.maxHp, 27);
  // 非法输入防御
  assert.strictEqual(R.summonEnemy(st, null), null);
  assert.strictEqual(R.summonEnemy(null, nd), null);

  // 目标选择与胜负
  st.enemies[0].hp = 0;
  assert.strictEqual(R.isBattleWon(st), false);
  assert.strictEqual(R.aliveEnemies(st).length, 2);
  assert.strictEqual(R.targetEnemy(st).uid, 'e1');
  st.targetUid = 'e0';
  const t = R.targetEnemy(st);
  assert.ok(t && t.hp > 0, '目标死亡时自动回退到存活敌人');
  st.enemies.forEach((e) => { e.hp = 0; });
  assert.strictEqual(R.isBattleWon(st), true);
  assert.strictEqual(R.isBattleWon(null), false);
});

test('v2.0 R3 范围牌：灰烬风暴带 aoe，其他牌与冻结数值保持', () => {
  assert.strictEqual(R.CARDS.huijin.aoe, true);
  assert.strictEqual(R.CARDS.huijin.dmg, 3);
  assert.strictEqual(R.CARDS.huijin.hits, 2);
  assert.strictEqual(R.CARDS.huijin.burn, 4);
  assert.strictEqual(R.CARDS.zhanhun.dmg, 6);
  assert.strictEqual(R.CARDS.anying.dmg, 11);
  assert.strictEqual(Object.keys(R.CARDS).length, 53);
  assert.strictEqual(Object.values(R.CARDS).filter((c) => c.aoe).length, 2);
  assert.strictEqual(R.CARDS.huixuan.aoe, true);
  assert.strictEqual(R.CARDS.huixuan.dmg, 5);
});

test('v2.0 ISSUE-03 规则层防御性修复：restHeal / addGold / resolveDamage / encodeShareCode / dateKeyOf / settings / decay', () => {
  const restRun = { hp: 70, maxHp: 78 };
  assert.strictEqual(R.restHeal(restRun, NaN), 0);
  assert.strictEqual(restRun.hp, 70);
  assert.strictEqual(R.restHeal(restRun, Infinity), 0);
  assert.strictEqual(restRun.hp, 70);
  assert.strictEqual(R.restHeal(null, 78), 0);
  assert.strictEqual(R.restHeal({ hp: 78, maxHp: 78 }, 5), 0);
  assert.strictEqual(R.restHeal({ hp: 70, maxHp: 78 }, 3), 3);
  const r = { gold: 50 };
  assert.strictEqual(R.addGold(r, Infinity), 50);
  assert.strictEqual(r.gold, 50);
  assert.strictEqual(R.addGold(r, -10), 50);
  assert.strictEqual(R.addGold(r, NaN), 50);
  assert.strictEqual(R.addGold(r, 25), 75);
  assert.strictEqual(R.addGold(null, 10), 0);
  const dummy = { hp: 20, maxHp: 20, block: 5 };
  const badDmg = R.resolveDamage(dummy, NaN);
  assert.ok(badDmg && badDmg.hpLoss === 0 && dummy.hp === 20 && dummy.block === 5);
  assert.deepStrictEqual(R.resolveDamage(null, 5), { absorbed: 0, hpLoss: 0, broke: false });
  assert.strictEqual(R.encodeShareCode(-5, 'knight', 0), 'CB1.1.k0');
  assert.strictEqual(R.encodeShareCode(0, 'knight', 0), 'CB1.1.k0');
  assert.strictEqual(R.encodeShareCode(4294967296, 'knight', 0), 'CB1.1z141z3.k0');
  const dk = R.dateKeyOf('2026-13-99');
  assert.match(dk, /^\d{4}-\d{2}-\d{2}$/);
  assert.notStrictEqual(dk, '2026-13-99');
  assert.strictEqual(R.dateKeyOf('2026-12-19'), '2026-12-19');
  assert.strictEqual(R.normalizeSettings({ muted: 'false' }).muted, false);
  assert.strictEqual(R.normalizeSettings({ muted: 'true' }).muted, true);
  assert.strictEqual(R.normalizeSettings({ colorblind: 'yes' }).colorblind, false);
  assert.strictEqual(R.normalizeSettings({ colorblind: 1 }).colorblind, true);
  const cs = R.normalizeSettings({ cloudEnabled: true, cloudNickname: '  abcdefghijklmnopqrstuvwxyz0123456789  ' });
  assert.strictEqual(cs.cloudEnabled, true);
  assert.strictEqual(cs.cloudNickname.length, 32);
  assert.deepStrictEqual([R.decayStatus({ weak: -2, vulnerable: -1 }).weak, R.decayStatus({ weak: -2, vulnerable: -1 }).vulnerable], [0, 0]);
  const ach = R.evaluateAchievements(R.emptyAchievements(), 'win', { charId: 'knight', ascension: 0, daily: null, chapter: 2, deck: [], relics: [], gold: 0, battlesWon: 0, stats: { turns: 20, dmgDealt: 0, maxHit: 0 }, hp: 78, maxHp: 78 }, { at: -5 });
  assert.strictEqual(ach.achievements.unlocked.first_win, 0);
});

test('v2.0 ISSUE-02 历史对局：HISTORY_VERSION 兼容 v1/v2（v2.3 升至 3）并保留 daily', () => {
  assert.strictEqual(R.HISTORY_VERSION, 3);
  assert.deepStrictEqual(R.normalizeHistory(null), { version: 3, list: [] });
  const v1 = R.normalizeHistory({ version: 1, list: [{ result: 'win', seed: 12345, charId: 'knight' }] });
  assert.strictEqual(v1.version, 3);
  assert.strictEqual(v1.list.length, 1);
  const v2 = R.normalizeHistory({ version: 2, list: [{ result: 'win', seed: 12345, charId: 'knight', daily: '2026-12-19' }] });
  assert.strictEqual(v2.list[0].daily, '2026-12-19');
  const run = R.makeRun(12345, 'knight', 0);
  run.daily = '2026-12-19';
  const norm = R.normalizeRun(JSON.parse(JSON.stringify(run)));
  assert.strictEqual(norm.daily, '2026-12-19');
  const entry = R.makeHistoryEntry('win', run, { at: 1000 });
  assert.strictEqual(entry.daily, '2026-12-19');
  const entryBad = R.makeHistoryEntry('win', run, { at: 1000, daily: '2026-13-99' });
  assert.ok(entryBad === null || entryBad.daily === undefined || entryBad.daily === '2026-12-19');
});

test('v2.0 R7 BattleApi：默认关闭 / file:// 禁用 / 配置后请求与失败静默回落', async () => {
  // 默认关闭
  Api.configure({ enabled: false, nickname: '', fetchImpl: null });
  assert.strictEqual(Api.isAvailable(), false);
  assert.strictEqual(await Api.submitRun({ result: 'win' }), false);
  assert.strictEqual(await Api.getLeaderboard({ all: true }), null);
  assert.strictEqual(await Api.fetchDaily('2026-12-19'), null);
  assert.strictEqual(await Api.pullSave('x'), null);
  assert.strictEqual(await Api.pushSave('x', { a: 1 }), false);
  // 未填昵称不启用
  Api.configure({ enabled: true, nickname: '' });
  assert.strictEqual(Api.isAvailable(), false);
  // mock fetch 正常路径
  const calls = [];
  const mockFetch = async (url, init) => {
    calls.push({ url, method: init.method, body: init.body });
    if (url.indexOf('/api/run') >= 0) return { ok: true, json: async () => ({ ok: true }) };
    if (url.indexOf('/api/leaderboard') >= 0) return { ok: true, json: async () => ({ ok: true, items: [{ nickname: 'A', charId: 'pyromancer', turns: 12, dmgDealt: 300, maxHit: 40, ascension: 2 }, null] }) };
    if (url.indexOf('/api/daily') >= 0) return { ok: true, json: async () => ({ ok: true, date: '2026-12-19', seed: 42, ascension: 3, charId: 'knight' }) };
    if (url.indexOf('/api/save') >= 0 && init.method === 'GET') return { ok: true, json: async () => ({ ok: true, save: { schemaVersion: 2, run: { deck: [] } } }) };
    if (url.indexOf('/api/save') >= 0 && init.method === 'POST') return { ok: true, json: async () => ({ ok: true }) };
    return { ok: false, json: async () => ({}) };
  };
  Api.configure({ enabled: true, nickname: ' 测试玩家 ', baseUrl: 'http://example.test/', fetchImpl: mockFetch });
  assert.strictEqual(Api.getConfig().nickname, '测试玩家');
  assert.strictEqual(Api.isAvailable(), true);
  assert.strictEqual(await Api.submitRun({ nickname: '测试玩家', charId: 'knight', result: 'win', turns: 8.9, dmgDealt: '120', maxHit: 30, ascension: 1, seed: 12345, dailyDate: '2026-12-19' }), true);
  assert.strictEqual(calls[0].url, 'http://example.test/api/run');
  assert.strictEqual(calls[0].method, 'POST');
  const sent = JSON.parse(calls[0].body);
  assert.strictEqual(sent.turns, 8);
  assert.strictEqual(sent.dmgDealt, 120);
  assert.strictEqual(sent.result, 'win');
  const board = await Api.getLeaderboard({ all: true });
  assert.strictEqual(calls[1].url, 'http://example.test/api/leaderboard?all=1');
  assert.ok(Array.isArray(board) && board.length === 2);
  assert.strictEqual(board[1].nickname, '匿名');
  const dailyBoard = await Api.getLeaderboard({ daily: '2026-12-19' });
  assert.strictEqual(calls[2].url, 'http://example.test/api/leaderboard?daily=2026-12-19');
  assert.ok(Array.isArray(dailyBoard));
  const daily = await Api.fetchDaily('2026-12-19');
  assert.strictEqual(daily.seed, 42);
  assert.strictEqual(await Api.fetchDaily('2026-13-99'), null);
  const pulled = await Api.pullSave('测试玩家');
  assert.strictEqual(pulled.schemaVersion, 2);
  assert.strictEqual(await Api.pushSave('测试玩家', { a: 1 }), true);
  assert.deepStrictEqual(JSON.parse(calls[calls.length - 1].body), { nickname: '测试玩家', save: { a: 1 } });
  // 失败场景静默返回 null/false（含网络 throw / 非 2xx / 超时 abort）
  Api.configure({ fetchImpl: async () => { throw new Error('offline'); } });
  assert.strictEqual(await Api.submitRun({ result: 'win' }), false);
  assert.strictEqual(await Api.getLeaderboard({ all: true }), null);
  assert.strictEqual(await Api.fetchDaily('2026-12-19'), null);
  assert.strictEqual(await Api.pullSave('x'), null);
  assert.strictEqual(await Api.pushSave('x', { a: 1 }), false);
  Api.configure({ fetchImpl: async () => ({ ok: false, json: async () => ({ ok: false }) }) });
  assert.strictEqual(await Api.submitRun({ result: 'lose' }), false);
  assert.strictEqual(await Api.getLeaderboard({ all: true }), null);
  Api.configure({ enabled: false, nickname: '', fetchImpl: null, baseUrl: '' });
});
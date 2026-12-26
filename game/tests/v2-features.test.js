/**
 * 卡牌战斗 · v2.0 R3 多敌人 / 召唤 / 范围牌 + R7 单机收口 + ISSUE-01～04 回归测试
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const R = require('../src/core/rules.js');

test('v2.0 R3 多敌人编队（v3.4 BUG-12）：奇数种子第一幕无多敌；偶数种子按 s%4 在 row3/row4 只出一场；每幕最多 1 场多敌', () => {
  const odd3 = R.mapBattleProfile('battle', 3, 12345, 1);
  assert.strictEqual(odd3.pack, undefined);
  assert.strictEqual(odd3.summon, undefined);
  const even3 = R.mapBattleProfile('battle', 3, 12346, 1);
  assert.strictEqual(even3.packName, '怨灵与猎犬');
  assert.strictEqual(even3.pack.length, 1);
  assert.strictEqual(even3.pack[0].enemyId, 'hound');
  assert.strictEqual(even3.pack[0].hpMult, 0.25);
  assert.strictEqual(even3.pack[0].atkMult, 0.6);
  assert.strictEqual(even3.pack[0].phase2Strength, 1);
  assert.strictEqual(even3.hpMult, 1.15);
  assert.strictEqual(even3.atkBonus, 0);
  // 12346（s%4=2）row4 回落普通单敌，不再连续双怪
  const even4 = R.mapBattleProfile('battle', 4, 12346, 1);
  assert.strictEqual(even4.pack, undefined);
  assert.strictEqual(even4.summon, undefined);
  assert.strictEqual(even4.enemyId, 'cultist');
  assert.strictEqual(even4.hpMult, 1.45);
  // 12348（s%4=0）row4 双敌编队（仅一个战斗节点挂载；见下）
  const even124 = R.mapBattleProfile('battle', 4, 12348, 1);
  assert.strictEqual(even124.packName, '余烬祭司与骨犬');
  assert.strictEqual(even124.hpMult, 1.25);
  assert.strictEqual(even124.atkBonus, 0);
  assert.strictEqual(even124.phase2Strength, 2);
  assert.strictEqual(even124.pack[0].enemyId, 'hound');
  assert.strictEqual(even124.summon.enemyId, 'hound');
  assert.strictEqual(even124.summon.maxMinions, 1);
  assert.strictEqual(even124.summon.hpMult, 0.25);
  assert.strictEqual(even124.summon.atkMult, 0.6);
  assert.strictEqual(even124.summon.once, true);
  const map46 = R.genMap(12346, 1);
  const multi46 = map46.nodes.filter((n) => n.pack || n.summon || n.packName);
  assert.strictEqual(multi46.length, 1, '12346 第一幕仅 1 场多敌');
  assert.strictEqual(multi46[0].id, 'r3c1');
  const map48 = R.genMap(12348, 1);
  const multi48 = map48.nodes.filter((n) => n.pack || n.summon || n.packName);
  assert.strictEqual(multi48.length, 1, '12348 第一幕仅 1 场多敌');
  assert.strictEqual(multi48[0].id, 'r4c0');
  // 硬约束：任意种子每幕最多 1 场多敌
  for (let s = 1; s <= 40; s++) {
    for (const ch of [1, 2]) {
      const mm = R.genMap(s, ch);
      const cnt = mm.nodes.filter((n) => n.pack || n.summon || n.packName).length;
      assert.ok(cnt <= 1, `seed ${s} 第${ch}幕多敌场数 ${cnt} <= 1`);
    }
  }
  // 第二幕奇数种子按 s%6 分配；偶数种子保持精英护卫
  const c2r2 = R.mapBattleProfile('battle', 2, 12349, 2);
  assert.strictEqual(c2r2.packName, '祭司与怨灵');
  const c2r3 = R.mapBattleProfile('battle', 3, 12351, 2);
  assert.strictEqual(c2r3.packName, '双生怨灵');
  const c2r4 = R.mapBattleProfile('battle', 4, 12347, 2);
  assert.strictEqual(c2r4.packName, '唤骨祭仪');
  assert.strictEqual(c2r4.summon.maxMinions, 1);
  const map47c2 = R.genMap(12347, 2);
  const m47 = map47c2.nodes.filter((n) => n.pack || n.summon || n.packName);
  assert.strictEqual(m47.length, 1, '12347 第二幕仅 1 场多敌');
  assert.ok(m47[0].packName === '唤骨祭仪');
  // 第二幕偶数种子不出 pack（row4 精英带护卫）
  const c2even = R.mapBattleProfile('battle', 4, 12346, 2);
  assert.strictEqual(c2even.pack, undefined);
  const map46c2 = R.genMap(12346, 2);
  const m46c2 = map46c2.nodes.filter((n) => n.pack || n.summon || n.packName);
  assert.strictEqual(m46c2.length, 1);
  assert.strictEqual(m46c2[0].packName, '铁誓护卫编队');
});

test('v2.0 R3 scaleEncounterEnemies / summonEnemy / 多敌状态与胜负判定', () => {
  const enc = R.mapNodeEncounter(R.genMap(12348, 1).nodes.find((n) => n.id === 'r4c0'));
  const defs = R.scaleEncounterEnemies(enc, 0);
  assert.strictEqual(defs.length, 2, '余烬祭司与骨犬：主怪 + 1 编队随从');
  assert.strictEqual(defs[0].id, 'cultist');
  assert.strictEqual(defs[0].maxHp, 85, 'v3.4 BUG-12：68×1.25=85');
  assert.deepStrictEqual(defs[0].intent.attack, [12, 15, 18], '主怪攻击不再 +1');
  assert.strictEqual(defs[0].phase2.strength, 2, '主怪半血狂怒 +2');
  assert.ok(defs[0].intent.pool.some((p) => p.type === 'summon'));
  assert.ok(defs[0].intent.meta.summon && defs[0].intent.meta.summon.name === '唤骨');
  assert.strictEqual(defs[0].summonCfg.maxMinions, 1);
  assert.strictEqual(defs[0].summonCfg.once, true, '每场最多召唤 1 次');
  assert.strictEqual(defs[1].id, 'hound');
  assert.strictEqual(defs[1].maxHp, 15, '随从 60×0.25=15 血');
  assert.deepStrictEqual(defs[1].intent.attack, [8, 11, 13], '随从攻击 ×0.6：14/18/22 → 8/11/13');
  assert.strictEqual(defs[1].phase2.strength, 1, '随从半血狂怒 +1');

  const st = R.createState(R.DEFAULT_CONFIG, defs[0].id, defs[0], defs.slice(1));
  assert.strictEqual(st.enemies.length, 2);
  assert.strictEqual(st.enemy, st.enemies[0]);
  assert.strictEqual(st.targetUid, 'e0');
  assert.strictEqual(st.enemies[1].uid, 'e1');
  assert.strictEqual(R.enemiesOf(st).length, 2);
  assert.strictEqual(R.aliveEnemies(st).length, 2);
  assert.strictEqual(R.isBattleWon(st), false);
  assert.strictEqual(R.targetEnemy(st).uid, 'e0');

  const nd = R.scaleEnemy('hound', { floor: 0, ascension: 0, hpMult: 0.25, atkMult: 0.6 });
  const nu = R.summonEnemy(st, nd, { summonedBy: 'e0', summonCfg: defs[0].summonCfg });
  assert.ok(nu);
  assert.strictEqual(nu.uid, 's1');
  assert.strictEqual(nu.summonedBy, 'e0');
  assert.strictEqual(nu.isMinion, true);
  assert.strictEqual(nu.hp, nu.maxHp);
  assert.strictEqual(st.enemies.length, 3);
  assert.strictEqual(nu.maxHp, 15, '召唤骨犬同为 15 血（v3.4）');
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
  assert.strictEqual(R.CARDS.huijin.dmg, 4, 'v3.4 BUG-13：灰烬风暴 3→4');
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
  assert.strictEqual(cs.cloudEnabled, undefined);
  assert.strictEqual(cs.cloudNickname, undefined);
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

test('v2.0 R7 单机收口：云端适配脚本与后端已移除，设置忽略旧 cloud 字段', () => {
  const ROOT = path.resolve(__dirname, '..');
  assert.strictEqual(fs.existsSync(path.join(ROOT, 'src/api.js')), false, 'src/api.js 应已删除');
  assert.strictEqual(fs.existsSync(path.join(ROOT, 'server')), false, 'server/ 应已删除');
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(!/src\/api\.js/.test(html), 'index 不应再加载 api.js');
  assert.ok(!/cloudBoardView|setCloudRow|setCloudNick|cloudPushSave|cloudPullSave/.test(html), 'index 不应残留云端 UI');
  const cs = R.normalizeSettings({ cloudEnabled: true, cloudNickname: '旧昵称', preset: 'B' });
  assert.strictEqual(cs.preset, 'B');
  assert.strictEqual(cs.cloudEnabled, undefined);
  assert.strictEqual(cs.cloudNickname, undefined);
});
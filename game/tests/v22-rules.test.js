/**
 * 烬誓之旅 · v2.2「多敌与构筑纵深」规则层测试
 * 覆盖：守护 / 连携关键词、5 张新卡数据、3 名新敌人、3 件新遗物、精英护卫编队、5 敌上限与统计清洗
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../src/core/rules.js');

function mkUnit(uid, extra) {
  return Object.assign({
    uid, id: 'duskblade', name: '测试单位', tier: '普通', hp: 40, maxHp: 40, block: 0,
    passive: null, link: null, status: R.makeStatus(), intent: { type: 'attack', value: 10, base: 10, hits: 1 }
  }, extra || {});
}
function mkState(units) {
  return { enemies: units, targetUid: units[0] && units[0].uid, player: { hp: 70, maxHp: 78, block: 0, status: R.makeStatus() } };
}

test('v2.2 关键词：KEYWORDS 定义与常量导出', () => {
  assert.deepStrictEqual(Object.keys(R.KEYWORDS).sort(), ['emberShield', 'guard', 'link', 'scorch', 'detonate'].sort());
  assert.strictEqual(R.KEYWORDS.guard.name, '守护');
  assert.strictEqual(R.KEYWORDS.link.name, '连携');
  assert.strictEqual(R.GUARD_REDUCTION, 0.25);
  assert.strictEqual(R.LINK_BONUS, 2);
  assert.ok(R.KEYWORDS.guard.desc.includes('25%') && R.KEYWORDS.link.desc.includes('+2'));
  assert.strictEqual(typeof R.applyGuardReduction, 'function');
  assert.strictEqual(typeof R.guardReductionFor, 'function');
  assert.strictEqual(typeof R.linkBonusFor, 'function');
});

test('v2.2 守护：减伤 25% 向下取整 / 护卫自身不受影响 / 护卫阵亡解除 / 穿透牌无视', () => {
  const warden = mkUnit('e0', { id: 'warden', name: '铁誓护卫', passive: { guard: { reduction: 0.25 } } });
  const ally = mkUnit('e1', { id: 'duskblade', name: '暮刃刺客' });
  const st = mkState([warden, ally]);
  assert.strictEqual(R.isGuardUnit(warden), true);
  assert.strictEqual(R.isGuardUnit(ally), false);
  assert.strictEqual(R.isGuardUnit(null), false);
  assert.strictEqual(R.guardReductionFor(st, ally), 0.25);
  assert.strictEqual(R.guardReductionFor(st, warden), 0, '护卫自身不受守护保护');
  assert.strictEqual(R.isGuarded(st, ally), true);
  assert.strictEqual(R.isGuarded(st, warden), false);
  assert.strictEqual(R.applyGuardReduction(st, ally, 7), 5, 'floor(7*0.75)=5');
  assert.strictEqual(R.applyGuardReduction(st, ally, 11), 8, 'floor(11*0.75)=8');
  assert.strictEqual(R.applyGuardReduction(st, ally, 7, { pierceGuard: true }), 7, '穿透无视减伤');
  // 护卫阵亡后不再减伤
  warden.hp = 0;
  assert.strictEqual(R.guardReductionFor(st, ally), 0);
  assert.strictEqual(R.applyGuardReduction(st, ally, 7), 7);
  // 多护卫取最高而非叠加
  const w1 = mkUnit('e0', { id: 'warden', passive: { guard: { reduction: 0.25 } } });
  const w2 = mkUnit('e1', { id: 'warden', passive: { guard: { reduction: 0.25 } } });
  const a2 = mkUnit('e2', { id: 'duskblade' });
  assert.strictEqual(R.guardReductionFor(mkState([w1, w2, a2]), a2), 0.25);
});

test('v2.2 连携：同系存活时该系 +2；独存 / 不同系为 0；同系友军列表正确', () => {
  const a = mkUnit('e0', { link: { tag: 'oath', bonus: 2 } });
  const b = mkUnit('e1', { link: { tag: 'oath', bonus: 2 } });
  const c = mkUnit('e2', { link: { tag: 'other', bonus: 2 } });
  const st = mkState([a, b, c]);
  assert.strictEqual(R.linkTagOf(a), 'oath');
  assert.strictEqual(R.linkTagOf(mkUnit('x')), null);
  assert.strictEqual(R.linkBonusFor(st, a), 2);
  assert.strictEqual(R.linkBonusFor(st, b), 2);
  assert.strictEqual(R.linkBonusFor(st, c), 0, '不同系不连携');
  assert.strictEqual(R.linkAlliesOf(st, a).length, 1);
  b.hp = 0;
  assert.strictEqual(R.linkBonusFor(st, a), 0, '同系友军阵亡后失效');
  assert.deepStrictEqual(R.linkAlliesOf(st, a), []);
  assert.strictEqual(R.linkBonusFor(st, null), 0);
});

test('v2.2 新卡 5 张：字段与效果数值完整，升级/描述可用', () => {
  const c = R.CARDS;
  assert.deepStrictEqual(c.huixuan, Object.assign({}, c.huixuan));
  assert.strictEqual(c.huixuan.cost, 1);
  assert.strictEqual(c.huixuan.type, 'attack');
  assert.strictEqual(c.huixuan.aoe, true);
  assert.strictEqual(c.huixuan.dmg, 5);
  assert.strictEqual(c.huixuan.tag, '横扫');

  assert.strictEqual(c.duanshi.cost, 1);
  assert.strictEqual(c.duanshi.dmg, 7);
  assert.strictEqual(c.duanshi.guardedBonus, 3);
  assert.strictEqual(c.duanshi.pierceGuard, true);
  assert.strictEqual(c.duanshi.tag, '破誓');

  assert.strictEqual(c.poying.cost, 1);
  assert.strictEqual(c.poying.dmg, 6);
  assert.strictEqual(c.poying.sunder, 4);   // v3.1：破甲 6 → 4（升级 6）
  assert.strictEqual(c.poying.tag, '破甲');

  assert.strictEqual(c.zhanshou.cost, 1);
  assert.strictEqual(c.zhanshou.dmg, 7);   // v3.1：8 → 7
  assert.deepStrictEqual(c.zhanshou.slayGuard, { energy: 1 });   // v3.1：击杀护卫奖励去掉抽牌
  assert.strictEqual(c.zhanshou.tag, '猎卫');

  assert.strictEqual(c.qiehuan.cost, 1);
  assert.strictEqual(c.qiehuan.dmg, 6);
  assert.strictEqual(c.qiehuan.swapAfter, true);
  assert.strictEqual(c.qiehuan.multiDraw, 1);
  assert.strictEqual(c.qiehuan.tag, '换位');

  for (const id of ['huixuan', 'duanshi', 'poying', 'zhanshou', 'qiehuan']) {
    const up = R.upgradeCard(c[id]);
    assert.strictEqual(up.name, c[id].name + '+');
    if (c[id].up) {
      // v3.1：逐卡升级覆盖——破甲重刺升级破甲 4 → 6（不减费）
      Object.keys(c[id].up).forEach((k) => assert.strictEqual(up[k], c[id].up[k], id + ' 逐卡升级覆盖 ' + k));
    } else {
      assert.strictEqual(up.cost, 0, id + ' 1 费升 0 费');
    }
    assert.ok(R.effectiveCard(c[id], true).name.endsWith('+'));
  }
});

test('v2.2 新敌人 3 名：暮刃刺客 / 铁誓护卫 / 墓誓祭司 字段、意图池与狂怒完整', () => {
  const d = R.ENEMIES.duskblade;
  assert.strictEqual(d.name, '暮刃刺客');
  assert.strictEqual(d.tier, '普通');
  assert.strictEqual(d.maxHp, 58);
  assert.deepStrictEqual(d.intent.attack, [11, 14, 17]);
  assert.deepStrictEqual(d.intent.block, [6, 8, 10]);
  assert.strictEqual(d.link.tag, 'oath');
  assert.strictEqual(d.phase2.strength, 2);
  assert.strictEqual(d.portrait, 'assets/enemies/duskblade.png');

  const w = R.ENEMIES.warden;
  assert.strictEqual(w.name, '铁誓护卫');
  assert.strictEqual(w.maxHp, 40);
  assert.deepStrictEqual(w.intent.attack, [9, 11, 13]);
  assert.deepStrictEqual(w.intent.block, [7, 9, 11]);
  assert.strictEqual(w.passive.guard.reduction, 0.25);
  assert.strictEqual(w.link.tag, 'oath');
  assert.strictEqual(w.phase2.strength, 2);

  const p = R.ENEMIES.cryptpriest;
  assert.strictEqual(p.name, '墓誓祭司');
  assert.strictEqual(p.tier, '精英');
  assert.strictEqual(p.maxHp, 108);
  assert.deepStrictEqual(p.intent.attack, [13, 16, 19]);
  assert.ok(p.intent.pool.some((x) => x.type === 'summon'));
  assert.strictEqual(p.intent.meta.summon.name, '唤刃');
  assert.strictEqual(p.intent.meta.summon.summonId, 'duskblade');
  assert.strictEqual(p.intent.meta.summon.maxMinions, 1);
  assert.strictEqual(p.intent.meta.summon.hpMult, 0.5);
  assert.strictEqual(p.phase2.strength, 2);
  assert.strictEqual(p.phase2.thorns, 2);

  const st = R.createState(null, 'cryptpriest', R.scaleEnemy('cryptpriest', { floor: 1, ascension: 0 }));
  assert.ok(st.enemy.intentCfg.pool.some((x) => x.type === 'summon'));
  assert.strictEqual(st.enemy.intentCfg.meta.summon.name, '唤刃');
  assert.strictEqual(st.enemy.intentCfg.meta.summon.summonId, 'duskblade');
  assert.strictEqual(st.enemy.intentCfg.meta.summon.maxMinions, 1);
  assert.strictEqual(st.enemy.intentCfg.meta.summon.hpMult, 0.5);
});

test('v2.2 新遗物 3 件：守誓铃 / 连契指环 / 猎卫徽章 钩子', () => {
  const run = R.makeRun(7, 'knight', 0);
  assert.strictEqual(R.relicPackBlock(run), 0);
  assert.strictEqual(R.relicAoeBonus(run), 0);
  assert.strictEqual(R.relicHealOnKill(run), 0);
  for (const id of ['warden_bell', 'oath_ring', 'hunter_medal']) assert.strictEqual(R.addRelicToRun(run, id), true);
  assert.strictEqual(R.relicPackBlock(run), 8);
  assert.strictEqual(R.relicAoeBonus(run), 2);
  assert.strictEqual(R.relicHealOnKill(run), 3);
  assert.strictEqual(R.getRelic('warden_bell').name, '守誓铃');
  assert.strictEqual(R.getRelic('oath_ring').name, '连契指环');
  assert.strictEqual(R.getRelic('hunter_medal').name, '猎卫徽章');
});

test('v2.2 精英护卫编队（v3.4 BUG-12 调整）：第一幕偶数种子多敌名额由 row3/row4 编队占用，精英不再带护卫；第二幕偶数种子第 5 层精英带铁誓护卫', () => {
  const odd = R.genMap(12345, 1);
  odd.nodes.filter((n) => n.kind === 'elite').forEach((n) => {
    assert.ok(!Array.isArray(n.pack) || !n.pack.some((p) => p.enemyId === 'warden'), '奇数种子无精英护卫编队');
  });
  for (const seed of [12346, 12348]) {
    for (const chap of [1, 2]) {
      const map = R.genMap(seed, chap);
      const elites = map.nodes.filter((n) => n.kind === 'elite');
      assert.ok(elites.length > 0);
      if (chap === 1) {
        elites.forEach((n) => {
          assert.ok(!(Array.isArray(n.pack) && n.pack.some((p) => p.enemyId === 'warden')), `${seed}/1/${n.id} 第一幕不带铁誓护卫（保证同幕最多 1 场多敌）`);
        });
        const multis = map.nodes.filter((n) => n.pack || n.summon || n.packName);
        assert.strictEqual(multis.length, 1, `${seed} 第一幕恰好 1 场多敌编队`);
        continue;
      }
      elites.forEach((n) => {
        const escort = Array.isArray(n.pack) && n.pack.find((p) => p.enemyId === 'warden');
        if (n.enemyId === 'veil_bound' || n.row < 4) {
          assert.ok(!escort, `${seed}/${chap}/${n.id} 不带铁誓护卫（v3.1）`);
          return;
        }
        assert.ok(escort, `${seed}/${chap}/${n.id} 带铁誓护卫`);
        assert.strictEqual(n.packName, '铁誓护卫编队');
      });
    }
  }
  const enc = R.mapNodeEncounter(R.genMap(12346, 2).nodes.find((n) => n.kind === 'elite' && n.row >= 4));
  const defs = R.scaleEncounterEnemies(enc, 0);
  assert.strictEqual(defs.length, 2);
  assert.strictEqual(defs[1].id, 'warden');
  assert.ok(defs[1].passive && defs[1].passive.guard);
});

test('v2.2 第二幕 12348 精英墓誓祭司编队可含 2 护卫 + 召唤；场上敌人上限 5 名', () => {
  const map = R.genMap(12348, 2);
  const elite = map.nodes.find((n) => n.kind === 'elite' && n.row >= 4);
  assert.strictEqual(elite.enemyId, 'cryptpriest');
  const enc = R.mapNodeEncounter(elite);
  const defs = R.scaleEncounterEnemies(enc, 0);
  assert.deepStrictEqual(defs.map((d) => d.id), ['cryptpriest', 'warden']);
  assert.strictEqual(defs[0].intent.pool.some((x) => x.type === 'summon'), true);
  // 5 敌上限：已满 5 名时 summonEnemy 返回 null
  const st = { enemies: [] };
  const nd = R.scaleEnemy('duskblade', { floor: 0, ascension: 0 });
  for (let i = 0; i < 5; i++) assert.ok(R.summonEnemy(st, nd, { summonedBy: 'e0' }));
  assert.strictEqual(st.enemies.length, 5);
  assert.strictEqual(R.summonEnemy(st, nd, { summonedBy: 'e0' }), null, '第 6 名拒绝');
  assert.strictEqual(st.enemies.length, 5);
});

test('v2.2 normalizeRun：击杀统计仅在 >0 时保留，零值不污染 makeRun 基线', () => {
  const run = R.makeRun(7, 'knight', 0);
  assert.deepStrictEqual(run.stats, { turns: 0, dmgDealt: 0, maxHit: 0, maxScorchDetonate: 0, maxEmberShield: 0 });
  run.stats = { turns: 5, dmgDealt: 120, maxHit: 24, kills: 6, maxBattleKills: 4, guardKills: 2 };
  const kept = R.normalizeRun(run);
  assert.strictEqual(kept.stats.kills, 6);
  assert.strictEqual(kept.stats.maxBattleKills, 4);
  assert.strictEqual(kept.stats.guardKills, 2);
  const zero = R.makeRun(7, 'knight', 0);
  zero.stats = { turns: 5, dmgDealt: 120, maxHit: 24, kills: 0, maxBattleKills: 0, guardKills: 0 };
  const clean = R.normalizeRun(zero);
  assert.deepStrictEqual(clean.stats, { turns: 5, dmgDealt: 120, maxHit: 24, maxScorchDetonate: 0, maxEmberShield: 0 });
});
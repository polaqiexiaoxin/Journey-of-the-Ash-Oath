/**
 * 烬誓之旅 · v3.1 #18「敌人机制下放」（P1-09）白盒测试
 * 覆盖：
 *  ① 第一幕余烬祭司·熄灼变体；第二幕墓誓祭司步进仪轨（清灼痕）与血月女祭司「血月祭仪」变体（治疗 + 血纱护友）
 *  ② 4 个池敌独有规则（泣血 / 偷袭 / 噬魂 / 熄灼），旧 pool 字段保持兼容
 *  ③ 每幕 ≥2 组小队组合（packName 去重）
 *  ④ 首次 10 场战斗 ≥6 种不同意图模式（含独有规则与意图形状签名）
 *  ⑤ 泣血对药水治疗的 -50% 生效
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../src/core/rules.js');

function walkRouteNodes(seed, chapter) {
  const map = R.genMap(seed, chapter);
  let cur = R.getMapNode(map, map.startId);
  const out = [];
  const guard = new Set();
  while (cur && !guard.has(cur.id)) {
    guard.add(cur.id);
    if (cur.enemyId) out.push(cur);
    if (!Array.isArray(cur.next) || !cur.next.length) break;
    cur = R.getMapNode(map, cur.next[0]);
  }
  return out;
}

function intentSignature(def) {
  const it = def.intent || {};
  let shape;
  if (Array.isArray(it.steps) && it.steps.length) shape = 'steps:' + it.steps.map((s) => s.type).join('>');
  else if (Array.isArray(it.pool) && it.pool.length) shape = 'pool:' + it.pool.map((p) => p.type).sort().join('+');
  else shape = 'pattern:' + ((it.pattern || []).join('>'));
  return (def.trait ? 'trait:' + def.trait.id : 'plain') + '|' + shape;
}

test('V31-21 池敌独有规则：4 名共用 pool 敌人各有 1 条独有规则且旧 pool 字段不被破坏', () => {
  const want = { wraith: 'bloodwail', cultist: 'waneBurn', duskblade: 'ambush', shade: 'soulEater' };
  Object.keys(want).forEach((id) => {
    const e = R.ENEMIES[id];
    assert.ok(e.trait && e.trait.id === want[id], id + ' 独有规则 trait=' + (e.trait && e.trait.id));
    assert.ok(e.trait.name && e.trait.desc && e.trait.nameEn && e.trait.descEn, id + ' 规则有中英文名称与说明');
    assert.ok(Array.isArray(e.intent.pool) && e.intent.pool.length >= 3, id + ' 保留原 pool');
    const st = R.createState(null, id);
    assert.equal(st.enemy.trait.id, want[id], id + ' 状态单位携带 trait');
  });
  assert.equal(R.ENEMIES.cultist.trait.every, 3, '余烬祭司每 3 回合熄灼 1 层');
  assert.equal(R.ENEMIES.wraith.trait.healMult, 0.5, '泣血治疗 -50%');
  assert.equal(R.ENEMIES.duskblade.trait.bonus, 2, '暮刃刺客偷袭 +2');
  assert.equal(R.ENEMIES.shade.trait.blockBonus, 2, '噬魂幽影有护甲时 +2');
  // 系统关键词仍为 5（独有规则以 trait chip 呈现，不新增关键词条目）
  assert.equal(Object.keys(R.KEYWORDS).length, 5, 'KEYWORDS 仍为 5 项');
});

test('V31-22 墓誓祭司步进仪轨：护甲→攻击(附虚弱)→净焰清灼痕→诅咒→唤刃；旧 pool/meta 兼容', () => {
  const cfg = R.ENEMIES.cryptpriest.intent;
  assert.ok(Array.isArray(cfg.steps) && cfg.steps.length === 5);
  assert.ok(Array.isArray(cfg.pool) && cfg.pool.some((p) => p.type === 'summon'), '旧 pool 保留（兼容历史接口与测试）');
  assert.equal(cfg.meta.summon.name, '唤刃');
  assert.equal(R.ENEMIES.cryptpriest.trait.name, '净誓');
  let step = 0, counters = {};
  const seq = [];
  for (let i = 0; i < 10; i++) {
    const r = R.nextIntent(cfg, step, counters);
    step = r.step; counters = r.counters;
    seq.push(r.intent);
  }
  assert.deepEqual(seq.slice(0, 5).map((x) => x.type), ['block', 'attack', 'block', 'weak', 'summon']);
  assert.deepEqual(seq.slice(5, 10).map((x) => x.type), ['block', 'attack', 'block', 'weak', 'summon'], '5 步循环');
  assert.equal(seq[0].name, '骨帷');
  assert.equal(seq[1].alsoWeak, 1, '墓誓斩附虚弱');
  assert.equal(seq[2].clearScorch, true, '净焰祷清灼痕');
  assert.equal(seq[3].alsoVuln, 1, '镇魂祷附易伤');
  assert.equal(seq[4].summonId, 'duskblade');
  assert.equal(seq[4].maxMinions, 1);
  assert.equal(seq[4].maxSummons, 2);
  // 缩放：攻击步随 atkBonus 增长，其余步骤数值不变
  const sc = R.scaleEnemy('cryptpriest', { floor: 1, ascension: 0, hpMult: 1, atkBonus: 1 });
  assert.equal(sc.intent.steps[1].value, 17, 'atkBonus +1 → 墓誓斩 16→17');
  assert.equal(sc.intent.steps[0].value, 12);
  assert.equal(R.ENEMIES.cryptpriest.intent.steps[1].value, 16, '缩放不污染原表');
});

test('V31-23 第二幕血月女祭司变体「血月祭仪」：地图节点携带 variant，步进含治疗+血纱护友；基础形态不变', () => {
  assert.equal(R.ENEMIES.priestess.intent.steps, undefined, '基础血月女祭司仍为旧 pool（兼容旧测试与第一幕）');
  const map = R.genMap(12346, 2);
  const eliteNodes = map.nodes.filter((n) => n.kind === 'elite' && n.enemyId === 'priestess');
  assert.ok(eliteNodes.length > 0, '第二幕偶数种子存在血月女祭司精英节点');
  eliteNodes.forEach((n) => {
    assert.equal(n.variant, 'bloodRitual', '节点带 variant=bloodRitual');
    assert.ok(Array.isArray(n.pack) && n.pack.some((p) => p.enemyId === 'warden'), '血月祭仪编队带铁誓护卫（治疗+坦克）');
  });
  const enc = R.mapNodeEncounter(eliteNodes[0]);
  assert.equal(enc.variant, 'bloodRitual');
  const defs = R.scaleEncounterEnemies(enc, 0);
  const lead = defs[0];
  assert.equal(lead.id, 'priestess');
  assert.equal(lead.trait.name, '血月祭仪');
  assert.equal(lead.trait.blockAllyPick, 'lowest');
  assert.deepEqual(lead.intent.steps.map((s) => s.type), ['block', 'attack', 'heal', 'blockAlly', 'weak']);
  const healStep = lead.intent.steps[2];
  const veilStep = lead.intent.steps[3];
  assert.equal(healStep.value, 10);
  assert.equal(healStep.block, 6);
  assert.equal(veilStep.value, 8);
  assert.equal(lead.intent.steps[1].value, 15, '血月斩 14 + 节点 atkBonus 1');
  assert.equal(defs[1].id, 'warden');
  // 第一幕血月女祭司（s%4===0）不带第二幕变体
  const m1 = R.genMap(12348, 1);
  const p1 = m1.nodes.find((n) => n.kind === 'elite' && n.enemyId === 'priestess');
  assert.ok(p1 && !p1.variant, '第一幕血月女祭司保持基础形态');
  const d1 = R.scaleEncounterEnemies(R.mapNodeEncounter(p1), 0)[0];
  assert.equal(d1.intent.steps, undefined);
  assert.equal(d1.trait, null);
});

test('V31-24 每幕至少 2 组小队组合（packName 去重）', () => {
  const squads = { 1: new Set(), 2: new Set(), 3: new Set() };
  [12346, 12347, 12348, 12349, 12350, 12351, 12352].forEach((seed) => {
    [1, 2].forEach((ch) => {
      ['battle', 'elite'].forEach((kind) => {
        for (let row = 0; row <= 6; row++) {
          const p = R.mapBattleProfile(kind, row, seed, ch);
          if (p && p.packName && Array.isArray(p.pack) && p.pack.length) squads[ch].add(p.packName);
        }
      });
    });
  });
  // 第三幕编队由 act3BattleProfile 固定给出
  const a3e1 = R.mapBattleProfile('elite', 1, 12346, 3);
  const a3e3 = R.mapBattleProfile('elite', 3, 12346, 3);
  [a3e1, a3e3].forEach((p) => { if (p && p.packName && p.pack) squads[3].add(p.packName); });
  [1, 2, 3].forEach((ch) => {
    assert.ok(squads[ch].size >= 2, '第 ' + ch + ' 幕小队组合数=' + squads[ch].size + '：' + Array.from(squads[ch]).join(' / '));
  });
  assert.ok(squads[1].has('怨灵与猎犬') && squads[1].has('余烬祭司与骨犬'), '第一幕含召唤/护卫小队');
  assert.ok(squads[2].has('祭司与怨灵') && squads[2].has('铁誓护卫编队'), '第二幕含治疗+坦克编队');
  assert.ok(squads[3].has('焚名书吏与誓翼') && squads[3].has('逆潮祭司与溺者'), '第三幕两套固定编队');
});

test('V31-25 首次 10 场战斗出现 ≥6 种不同意图模式（含池敌独有规则与步进仪轨）', () => {
  [12346, 12348].forEach((seed) => {
    const battles = [];
    for (let ch = 1; ch <= 3 && battles.length < 10; ch++) {
      walkRouteNodes(seed, ch).forEach((node) => {
        if (battles.length >= 10) return;
        battles.push({ ch, node });
      });
    }
    assert.equal(battles.length, 10, 'seed ' + seed + ' 前三幕路线可取到 10 场战斗');
    const sigs = battles.map((b) => {
      const enc = R.mapNodeEncounter(b.node);
      const def = R.scaleEncounterEnemies(enc, 0)[0];
      return intentSignature(def);
    });
    const distinct = new Set(sigs);
    assert.ok(distinct.size >= 6, 'seed ' + seed + ' 前 10 场意图模式仅 ' + distinct.size + ' 种：' + Array.from(distinct).join(' || '));
  });
});

test('V31-26 泣血治疗减半：药水 / 状态字段生效，未中泣血时不变', () => {
  const run = R.makeRun(7, 'knight', 0);
  run.potions = ['heal_brew'];
  const st = R.createState(null, 'wraith');
  st.player.hp = 40;
  st.player.healDown = 1;
  const res = R.usePotion(run, st, 0);
  assert.equal(res.healed, 10, '治疗药剂 20 → 10');
  assert.equal(st.player.hp, 50);
  assert.equal(res.healDown, true);
  assert.ok(res.text.indexOf('泣血') >= 0, '文本标注泣血减半');
  run.potions = ['heal_brew'];
  st.player.healDown = 0;
  const res2 = R.usePotion(run, st, 0);
  assert.equal(res2.healed, 20, '无泣血时回复 20');
  assert.equal(res2.healDown, false);
  // 卡片吸血 / 遗物击杀回复使用同一倍率 helper（源码静态断言）
  const fs = require('fs');
  const path = require('path');
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'flow', 'battle.js'), 'utf8');
  assert.ok(src.indexOf('function playerHealMult()') >= 0 && src.indexOf('playerHealMult()') >= 0, 'battle.js 存在玩家治疗倍率 helper');
  assert.ok(src.indexOf('r.hpLoss * ratio * playerHealMult()') >= 0, '吸血受泣血影响');
  assert.ok(src.indexOf('RULES.relicHealOnKill(Run) * playerHealMult()') >= 0, '遗物击杀回复受泣血影响');
});
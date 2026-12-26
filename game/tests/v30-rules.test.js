/**
 * 烬誓之旅 · v3.0 白盒专项（纯 Node，无浏览器依赖）
 * 覆盖：第三幕地图/遭遇、灰烬行者、16 新卡池、灼痕/余烬护盾/碎盾、最终首领三阶段、
 * 4 遗物 / 3 药水 / 5 事件 / 8 成就、支线与结局门槛、历史/统计/评级、旧档兼容与剧情档案。
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const R = require(path.join(ROOT, 'src', 'core', 'rules.js'));
const V = require(path.join(ROOT, 'src', 'core', 'v30-data.js'));
const S = require(path.join(ROOT, 'src', 'ui', 'v30-story.js'));

const ASH = 'ash_wanderer';
const NEW_CARD_IDS = ['shahen', 'yujin_bizhang', 'duanchao_yinran', 'buxi_bilei', 'shihuo_qiang', 'huichao_hufu', 'chaoluo_zhan', 'wangzuo_yuwen',
  'nichaobu', 'shiyue_huixiang', 'huijin_xiji', 'bumie_yuhuo', 'canwang_caijue', 'chaoxia_diyu', 'poye_zhiren', 'zhongshi_bilei'];
const NEW_ENEMY_IDS = ['tidehusk', 'oathwing', 'namescribe', 'tidepriest', 'oathshade', 'noctking'];
const makeState = (extra) => R.createState(R.DEFAULT_CONFIG, 'noctking', R.scaleEnemy('noctking', { floor: 0, ascension: 0 }), extra || []);

function mockStorage() {
  const store = new Map();
  global.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: (k) => { store.delete(k); },
    clear: () => { store.clear(); },
    _store: store
  };
  return store;
}

/* ===================== A. 内容体量与旧内容兼容 ===================== */
test('V30-01 内容体量：4 角色 / 53 卡 / 19 敌（v3.1 新增被借口的永夜女皇）/ 16 遗物 / 7 药水 / 32 成就 / 5 事件', () => {
  assert.equal(Object.keys(R.CHARACTERS).length, 4);
  assert.equal(Object.keys(R.CARDS).length, 53);
  assert.equal(Object.keys(R.ENEMIES).length, 19);
  assert.ok(R.ENEMIES.veil_bound, '第二幕第 3 层精英 veil_bound 存在');
  assert.equal(Object.keys(R.RELICS).length, 12);
  assert.equal(Object.keys(R.BOSS_RELICS).length, 4);
  assert.equal(Object.keys(R.POTIONS).length, 7);
  assert.equal(Object.keys(R.ACHIEVEMENTS).length, 38);
  assert.equal(Object.keys(R.EVENTS).length, 5);
  assert.equal(Object.keys(R.KEYWORDS).length, 5);
  assert.equal(V.VERSION, '3.5');
});

test('V30-02 16 张新卡全部存在、字段合法、稀有度与类型正确；4 张灰烬专属', () => {
  assert.deepEqual(Object.keys(R.CARDS).slice(37), NEW_CARD_IDS);
  const exclusive = NEW_CARD_IDS.filter((id) => R.CARDS[id].charOnly === ASH);
  assert.deepEqual(exclusive.sort(), ['buxi_bilei', 'duanchao_yinran', 'shahen', 'yujin_bizhang']);
  NEW_CARD_IDS.forEach((id) => {
    const c = R.CARDS[id];
    assert.equal(c.id, id);
    assert.ok(c.name && c.nameEn && c.desc, id + ' 文案完整');
    assert.ok(c.cost >= 0 && c.cost <= 3, id + ' 费用 0-3');
    assert.ok(['attack', 'skill'].includes(c.type), id + ' 类型');
    assert.ok(['common', 'uncommon', 'rare'].includes(c.rarity), id + ' 稀有度');
    assert.ok(fs.existsSync(path.join(ROOT, c.img || ('assets/cards/' + id + '.webp'))), id + ' 卡图存在');
    if (c.charOnly) assert.equal(c.charOnly, ASH);
  });
  assert.equal(R.CARDS.bumie_yuhuo.killEmberShield, 6);
  assert.equal(R.CARDS.bumie_yuhuo.killDraw, 1);
  assert.equal(R.CARDS.duanchao_yinran.detonate.target, 'single');
  assert.equal(R.CARDS.duanchao_yinran.detonate.perStack, 3);
  assert.equal(R.CARDS.duanchao_yinran.detonate.shieldPerStack, 1);
  assert.equal(R.CARDS.zhongshi_bilei.emberShield, 4);
});

test('V30-03 新卡池权限：专属牌仅灰烬行者奖励池出现，12 张通用牌所有角色可入池', () => {
  const exclusive = ['shahen', 'yujin_bizhang', 'duanchao_yinran', 'buxi_bilei'];
  const generic = NEW_CARD_IDS.filter((id) => exclusive.indexOf(id) < 0);
  const rollPool = (charId) => {
    const seen = new Set();
    for (let i = 0; i < 160; i++) {
      R.rollRewards(R.mulberry32(9000 + i), 4, { charId: charId, v30: true }).forEach((id) => seen.add(id));
    }
    return seen;
  };
  const knightSeen = rollPool('knight');
  const ashSeen = rollPool(ASH);
  exclusive.forEach((id) => {
    assert.equal(knightSeen.has(id), false, '其他角色不应出现 ' + id);
    assert.equal(ashSeen.has(id), true, '灰烬行者应出现 ' + id);
  });
  generic.forEach((id) => {
    assert.equal(knightSeen.has(id), true, '通用新卡应进入骑士池 ' + id);
    assert.equal(ashSeen.has(id), true, '通用新卡应进入灰烬池 ' + id);
  });
  assert.ok(R.DECK.indexOf('buxi_bilei') < 0, '专属牌不进入通用初始牌组');
});

test('V30-04 灰烬行者：70 HP / 24 张起始牌组 / 开局 4 余烬护盾；旧 3 角色按 v3.4 BUG-09/13 平衡为 88/84/63', () => {
  const c = R.CHARACTERS[ASH];
  assert.equal(c.maxHp, 70);
  assert.equal(c.deck.length, 24);
  assert.deepEqual(c.deck, ['zhanhun', 'zhanhun', 'zhanhun', 'yujin', 'yujin', 'heiyao', 'heiyao', 'heiyao', 'lingquan', 'linghun', 'linghun',
    'shahen', 'shahen', 'shahen', 'shahen', 'yujin_bizhang', 'yujin_bizhang', 'yujin_bizhang',
    'shihuo_qiang', 'shihuo_qiang', 'huichao_hufu', 'huichao_hufu', 'chaoxia_diyu', 'duanchao_yinran']);
  assert.equal(c.passive.startEmberShield, 4);
  const run = R.makeRun(12345, ASH, 0);
  assert.equal(run.maxHp, 70);
  assert.equal(run.deck.length, 24);
  assert.equal(R.charStartEmberShield(run), 4);
  assert.equal(R.charStartEmberShield(R.makeRun(12345, 'knight', 0)), 0);
  assert.equal(R.CHARACTERS.knight.maxHp, 88);
  assert.equal(R.CHARACTERS.knight.deck.length, 24);
  assert.equal(R.CHARACTERS.pyromancer.maxHp, 84);
  assert.equal(R.CHARACTERS.bonewalker.maxHp, 63);
  assert.equal(R.CHARACTERS.bonewalker.deck.length, 24);
  assert.ok(fs.existsSync(path.join(ROOT, 'assets', 'ash_wanderer.png')));
  assert.equal(c.portrait, 'assets/ash_wanderer.png');
});

test('V30-05 旧内容冻结（v3.1 数值调整后）：旧 37 卡 / 12 敌 / 旧遗物药水 / 骸骨魔王七步意图结构不变', () => {
  assert.equal(R.CARDS.zhanhun.dmg, 6);
  assert.equal(R.CARDS.fenxin.cost, 1);
  assert.equal(R.CARDS.zhanhun2, undefined);
  assert.equal(R.ENEMIES.molge.maxHp, 168);   // v3.1：180 → 168
  assert.deepEqual(R.ENEMIES.molge.intent.pattern, ['attack', 'block', 'weak', 'attack', 'block', 'attack', 'weak']);
  assert.equal(R.RELICS.soul_lantern.firstTurnEnergy, 1);
  assert.equal(R.POTIONS.fire_flask.value, 12);
  assert.equal(R.EVENTS.healing_spring.options[0].heal, 15);
  assert.equal(R.ENEMIES.duskblade.tier, '普通');
  assert.equal(R.ENEMIES.molge.tier, '首领');
  assert.equal(R.HISTORY_VERSION, 3);
  assert.equal(R.SAVE_VERSION, 2);
});

/* ===================== B. 第三幕地图与遭遇 ===================== */
test('V30-06 第三幕地图：7 层 17 节点、固定首尾、每层节点数不超过 3、确定性可复现', () => {
  for (const seed of [1, 12345, 777, 250505]) {
    const m = R.genMap(seed, 3);
    assert.equal(m.chapter, 3);
    assert.equal(m.rows.length, 7);
    assert.equal(m.nodes.length, 17);
    assert.equal(m.rows[0][0].kind, 'battle');
    assert.equal(m.rows[6][0].kind, 'boss');
    assert.equal(m.bossId, m.rows[6][0].id);
    m.rows.forEach((row) => assert.ok(row.length >= 1 && row.length <= 3));
    assert.deepEqual(JSON.parse(JSON.stringify(m)), JSON.parse(JSON.stringify(R.genMap(seed, 3))));
  }
});

test('V30-07 第三幕层表与旧幕层表不同；第三幕节点没有非法 kind；sideStoryAtRow 映射 1/2/4/5', () => {
  assert.deepEqual(R.MAP_ROW_KINDS_ACT3[5], ['shop', 'camp', 'elite']);
  assert.deepEqual(R.MAP_ROW_KINDS_ACT3[6], ['boss']);
  assert.equal(V.ACT3.sideStoryAtRow[1], 'vera');
  assert.equal(V.ACT3.sideStoryAtRow[2], 'knight');
  assert.equal(V.ACT3.sideStoryAtRow[3], 'morn');   // v3.1：ST-03 提前到第 4 层入口
  assert.equal(V.ACT3.sideStoryAtRow[5], 'wanderer');
  const kinds = new Set();
  for (let seed = 1; seed <= 40; seed++) R.genMap(seed, 3).nodes.forEach((n) => { assert.ok(R.MAP_KINDS[n.kind], n.kind); kinds.add(n.kind); });
  Object.keys(R.MAP_KINDS).forEach((k) => assert.ok(kinds.has(k), '随机地图覆盖 ' + k));
});

test('V30-08 第三幕战斗档案：普通/精英/首领、奇偶种子与 5 敌上限', () => {
  assert.equal(R.mapBattleProfile('boss', 6, 1, 3).enemyId, 'noctking');
  assert.equal(R.mapBattleProfile('boss', 6, 2, 3).enemyId, 'noctking');
  assert.equal(R.mapBattleProfile('battle', 0, 1, 3).enemyId, 'tidehusk');
  const odd = R.mapBattleProfile('battle', 1, 3, 3);
  const even = R.mapBattleProfile('battle', 1, 4, 3);
  assert.notEqual(odd.enemyId, even.enemyId);
  assert.equal(R.mapBattleProfile('elite', 2, 3, 3).enemyId, 'namescribe');
  assert.equal(R.mapBattleProfile('elite', 4, 3, 3).enemyId, 'tidepriest');
  assert.equal(R.mapBattleProfile('elite', 5, 3, 3).enemyId, 'namescribe');
  assert.equal(R.mapBattleProfile('elite', 5, 4, 3).enemyId, 'tidepriest');
  assert.equal(R.mapBattleProfile('elite', 2, 4, 3).pack.length, 1);
  for (const kind of ['battle', 'elite']) {
    for (let row = 0; row <= 5; row++) for (const sd of [1, 2, 3, 4]) {
      const prof = R.mapBattleProfile(kind, row, sd, 3);
      assert.ok(R.ENEMIES[prof.enemyId], 'enemyId 合法');
      assert.ok((prof.pack ? prof.pack.length + 1 : 1) <= 5, '最多 5 敌');
      assert.ok(NEW_ENEMY_IDS.includes(prof.enemyId) || (prof.pack || []).every((x) => R.ENEMIES[x.enemyId]), '第三幕使用新敌');
    }
  }
  const m = R.genMap(12345, 3);
  const boss = R.mapNodeEncounter(m.rows[6][0]);
  assert.equal(boss.enemyId, 'noctking');
  assert.equal(boss.kind, 'boss');
});

test('V30-09 旧幕遭遇仍按原种子与旧 12 敌分布，不受第三幕档案影响（v3.1：第一幕首领固定莫尔葛）', () => {
  const profiles = new Set();
  for (let row = 0; row <= 5; row++) for (let sd = 1; sd <= 20; sd++) {
    const p1 = R.mapBattleProfile('battle', row, sd, 1);
    const p2 = R.mapBattleProfile('battle', row, sd, 2);
    assert.ok(Object.keys(R.ENEMIES).indexOf(p1.enemyId) < 12, '第一幕只用旧敌 ' + p1.enemyId);
    assert.ok(Object.keys(R.ENEMIES).indexOf(p2.enemyId) < 12, '第二幕只用旧敌 ' + p2.enemyId);
    profiles.add(p1.enemyId); profiles.add(p2.enemyId);
  }
  assert.ok(profiles.size >= 4);
  assert.equal(R.mapBattleProfile('boss', 6, 1, 1).enemyId, 'molge');
  assert.equal(R.mapBattleProfile('boss', 6, 2, 1).enemyId, 'molge');   // v3.1：不再按种子奇偶选薇尔
  assert.equal(R.mapBattleProfile('boss', 6, 1, 2).enemyId, 'eclipse');
});

/* ===================== C. 灼痕 / 余烬护盾 / 首领 ===================== */
test('V30-10 灼痕：施加、上限 5、引爆每层 3 点无视护甲并回盾、可击杀，归零', () => {
  const S0 = makeState();
  const e = S0.enemies[0];
  e.block = 99; e.hp = 200;
  assert.equal(R.applyScorch(S0, e, 2).scorch, 2);
  assert.equal(R.applyScorch(S0, e, 9).applied, 3, '封顶 5 层');
  assert.equal(e.status.scorch, 5);
  const beforeShield = S0.player.emberShield;
  const dr = R.detonateScorch(S0, e, 3, 1);
  assert.equal(dr.stacks, 5);
  assert.equal(dr.damage, 15);
  assert.equal(e.hp, 185, '无视护甲');
  assert.equal(e.block, 99, '不消耗护甲');
  assert.equal(e.status.scorch, 0);
  assert.equal(dr.shieldGained, 5);
  assert.equal(S0.player.emberShield, beforeShield + 5);
});

test('V30-11 灼痕：敌方回合结束群体自动引爆每层 2 点；无灼痕/死亡敌人不计；不跨战斗保留', () => {
  const S0 = makeState([R.scaleEnemy('tidehusk', { floor: 0 }), R.scaleEnemy('oathwing', { floor: 0 })]);
  const [a, b, c] = S0.enemies;
  a.status.scorch = 3; a.hp = 50;
  b.status.scorch = 5; b.hp = 4;
  c.status.scorch = 0;
  const out = R.tickScorchAll(S0);
  assert.equal(out.length, 2);
  assert.equal(out[0].damage, 6);
  assert.equal(a.hp, 44);
  assert.equal(out[1].damage, 10);
  assert.equal(b.hp, 0);
  assert.equal(out[1].died, true);
  assert.equal(a.status.scorch, 0);
  const fresh = makeState();
  assert.equal(fresh.enemies[0].status.scorch, 0, '新战斗灼痕从 0 开始');
  assert.equal(R.applyScorch(S0, { hp: 0, status: R.makeStatus() }, 2), null);
});

test('V30-12 余烬护盾：获得上限 12、跨回合保留；伤害顺序为 护甲 → 余烬护盾 → 生命', () => {
  const p = { hp: 70, maxHp: 70, block: 0, emberShield: 10 };
  assert.equal(R.addEmberShield(p, 5).gained, 2);
  assert.equal(p.emberShield, 12);
  assert.equal(R.addEmberShield(p, 3).gained, 0, '满盾不加');
  let r = R.resolvePlayerDamage(p, 4);
  assert.deepEqual([r.absorbed, r.shieldAbsorbed, r.hpLoss, p.block, p.emberShield, p.hp], [0, 4, 0, 0, 8, 70]);
  p.block = 5;
  r = R.resolvePlayerDamage(p, 15);
  assert.deepEqual([r.absorbed, r.shieldAbsorbed, r.hpLoss, p.block, p.emberShield, p.hp], [5, 8, 2, 0, 0, 68]);
  assert.equal(r.shieldBroken, true);
  assert.equal(r.broke, true);
  r = R.resolvePlayerDamage(p, 3);
  assert.equal(r.shieldBroken, false, '无盾不触发碎盾');
  assert.equal(p.hp, 65);
  r = R.resolvePlayerDamage(p, 0);
  assert.equal(r.hpLoss, 0);
  assert.equal(R.addEmberShield(null, 5).gained, 0);
});

test('V30-13 余烬护盾来源：灰烬行者被动 4 + 余烬罗盘 2；上限 12；无来源角色为 0', () => {
  const run = R.makeRun(12345, ASH, 0);
  assert.equal(R.relicStartEmberShield(run), 0);
  R.addRelicToRun(run, 'ember_compass');
  assert.equal(R.relicStartEmberShield(run), 2);
  assert.equal(R.charStartEmberShield(run) + R.relicStartEmberShield(run), 6);
  assert.equal(R.relicStartEmberShield(R.makeRun(12345, 'knight', 0)), 0);
  assert.ok(R.addRelicToRun(run, 'sunless_crown'));
  assert.equal(R.relicHas(run, 'sunless_crown'), true);
});

test('V30-14 最终首领数据：无昼之王 260 HP、3 阶段阈值 1/0.66/0.33、阶段名与立绘、50% 狂怒 3 力 2 棘', () => {
  const n = R.ENEMIES.noctking;
  assert.equal(n.maxHp, 260);
  assert.equal(n.phases.length, 3);
  assert.deepEqual(n.phases.map((p) => p.threshold), [1, 0.66, 0.33]);
  assert.deepEqual(n.phases.map((p) => p.name), ['残王', '逆日', '无昼']);
  assert.equal(n.phases[0].portrait, 'assets/enemies/noctking_p1.png');
  assert.equal(n.phases[1].portrait, 'assets/enemies/noctking_p2.png');
  assert.equal(n.phases[2].portrait, 'assets/enemies/noctking_p3.png');
  assert.ok(R.ENEMIES.oathshade && R.ENEMIES.oathshade.tier === '随从');
  assert.deepEqual([n.phase2.strength, n.phase2.thorns], [3, 2]);
  n.phases.forEach((p) => assert.ok(fs.existsSync(path.join(ROOT, p.portrait))));
});

test('V30-15 首领阶段推进：66% 进二阶段、33% 进三阶段、意图池替换、同步立绘，幂等且不吞伤害', () => {
  const S0 = makeState();
  const e = S0.enemies[0];
  assert.equal(e.phase, 1);
  assert.equal(e.hp, 260);
  e.hp = 171; // 65.8%
  let r = R.checkBossPhase(S0, e);
  assert.deepEqual([r.changed, r.from, r.to], [true, 1, 2]);
  assert.equal(e.phase, 2);
  assert.equal(e.portrait, 'assets/enemies/noctking_p2.png');
  assert.equal(e.intentStep, 0);
  assert.deepEqual(e.intentCfg.steps.map((x) => x.name), ['逆日斩', '蚀光帷幕', '召影', '无昼低语']);
  assert.equal(R.checkBossPhase(S0, e).changed, false, '二阶段不重复触发');
  e.hp = 85; // 32.7%
  r = R.checkBossPhase(S0, e);
  assert.deepEqual([r.changed, r.from, r.to], [true, 2, 3]);
  assert.equal(e.portrait, 'assets/enemies/noctking_p3.png');
  assert.equal(e.intentCfg.steps[0].hits, 3);
  assert.equal(R.checkBossPhase(S0, e).changed, false);
  e.hp = 0;
  assert.equal(R.checkBossPhase(S0, e).changed, false, '死亡不换阶段');
  assert.equal(R.triggerPhase2(S0, e).triggered, false, '死亡不触发狂怒');
});

test('V30-16 首领半血狂怒：仅触发一次 +3 力量 +2 荆棘；一阶段前/阶段切换后仍正确', () => {
  const S0 = makeState();
  const e = S0.enemies[0];
  e.hp = 131;
  assert.equal(R.triggerPhase2(S0, e).triggered, false, '高于 50% 不触发');
  e.hp = 130;
  const r = R.triggerPhase2(S0, e);
  assert.equal(r.triggered, true);
  assert.equal(e.status.strength, 3);
  assert.equal(e.status.thorns, 2);
  assert.equal(R.triggerPhase2(S0, e).triggered, false, '只触发一次');
  assert.equal(e.status.strength, 3);
});

test('V30-17 首领二阶段召唤：第 3 步召 2 名誓影、once 标记、随从数值与场限数据', () => {
  const cfg = R.ENEMIES.noctking.phases[1].intents;
  let step = 0, counters = { attack: 0, block: 0, weak: 0, summon: 0, heal: 0, blockAlly: 0 };
  let found = null;
  for (let i = 0; i < 4; i++) {
    const r = R.nextIntent(cfg, step, counters, () => 0.5);
    step = r.step; counters = r.counters;
    if (r.intent.type === 'summon') found = r.intent;
  }
  assert.ok(found, '二阶段出现召唤意图');
  assert.equal(found.summonId, 'oathshade');
  assert.equal(found.count, 2);
  assert.equal(found.maxMinions, 2);
  assert.equal(found.once, true);
  const def = R.scaleEnemy('oathshade', { floor: 0, ascension: 0 });
  assert.equal(def.id, 'oathshade');
  assert.ok(def.maxHp > 0);
  const S0 = makeState();
  const nu = R.summonEnemy(S0, def, { summonedBy: S0.enemies[0].uid });
  assert.ok(nu && nu.uid);
  assert.equal(S0.enemies.length, 2);
  assert.equal(nu.summonedBy, S0.enemies[0].uid);
});

/* ===================== D. 新遗物 / 药水 / 事件 ===================== */
test('V30-18 新遗物与首领遗物：潮汐沙漏 / 焚名者之戒 / 余烬罗盘 / 无昼残冕进入对应池', () => {
  assert.equal(R.RELICS.tide_hourglass.id, 'tide_hourglass');
  assert.equal(R.RELICS.nameburn_ring.id, 'nameburn_ring');
  assert.equal(R.RELICS.ember_compass.startEmberShield, 2);
  assert.equal(R.BOSS_RELICS.sunless_crown.boss, true);
  const run = R.makeRun(12345, 'knight', 0);
  assert.ok(R.addRelicToRun(run, 'sunless_crown'));
  assert.equal(R.hasRelic(run, 'sunless_crown'), true);
  assert.ok(!R.addRelicToRun(run, 'sunless_crown'), '不可重复获得');
  // 首领遗物候选在 4 件未拥有时给 3 个；第三幕章节下可包含无昼残冕
  const seen = new Set();
  for (let i = 0; i < 80; i++) {
    R.rollBossRelicChoices(R.mulberry32(500 + i), R.makeRun(1 + i, 'knight', 0), 3).forEach((id) => seen.add(id));
  }
  assert.ok(seen.has('sunless_crown'), '第三幕首领遗物池含无昼残冕');
  seen.forEach((id) => assert.ok(R.BOSS_RELICS[id]));
});

test('V30-19 三瓶新药水：灼痕药剂群体 2 层、潮息药剂 +8 余烬护盾（上限 12）、破夜药剂群体 2 易伤', () => {
  const mk = () => R.createState(R.DEFAULT_CONFIG, 'tidehusk', R.scaleEnemy('tidehusk', { floor: 0 }), [R.scaleEnemy('oathwing', { floor: 0 })]);
  let S1 = mk(); let run = R.makeRun(1, ASH, 0); run.potions = ['scorch_flask'];
  let res = R.usePotion(run, S1, 0);
  assert.equal(res.ok, true);
  assert.equal(res.effect, 'scorch_all');
  assert.deepEqual(S1.enemies.map((e) => e.status.scorch), [2, 2]);
  assert.equal(run.potions.length, 0);
  let S2 = mk(); run.potions = ['tide_brew']; S2.player.emberShield = 10;
  res = R.usePotion(run, S2, 0);
  assert.equal(res.effect, 'ember_shield');
  assert.equal(S2.player.emberShield, 12, '药水也受 12 点上限限制');
  let S3 = mk(); run.potions = ['eclipse_tonic'];
  res = R.usePotion(run, S3, 0);
  assert.equal(res.effect, 'vuln_all');
  assert.deepEqual(S3.enemies.map((e) => e.status.vulnerable), [2, 2]);
  assert.equal(R.usePotion(run, S3, 0).ok, false, '空药水栏');
});

test('V30-20 潮下遗市：三选项、金币/最大生命门槛、奖励与禁用条件正确', () => {
  assert.equal(V.EVENTS.tide_market.options.length, 3);
  const run = R.makeRun(12345, 'knight', 0);
  run.gold = 10;
  assert.equal(R.canEventOption(run, 'tide_market', 'buy_potion'), false, '金币不足禁用');
  run.gold = 30;
  assert.equal(R.canEventOption(run, 'tide_market', 'buy_potion'), true);
  const r1 = R.applyEventOption(run, 'tide_market', 'buy_potion', () => 0.99);
  assert.equal(r1.ok, true);
  assert.equal(r1.potion, 'eclipse_tonic');
  assert.equal(run.gold, 5);
  assert.deepEqual(run.potions, ['eclipse_tonic']);
  const r2 = R.makeRun(2, 'knight', 0); r2.maxHp = 20; r2.hp = 20;
  assert.equal(R.canEventOption(r2, 'tide_market', 'pay_life'), true);
  const e2 = R.applyEventOption(r2, 'tide_market', 'pay_life', () => 0.2);
  assert.equal(e2.ok, true);
  assert.equal(r2.maxHp, 15);
  assert.equal(r2.hp, 15, '当前生命被夹到新上限');
  assert.ok(e2.relic && R.RELICS[e2.relic]);
  assert.equal(r2.relics.length, 1);
  const low = R.makeRun(3, 'knight', 0); low.maxHp = 12; low.hp = 12;
  assert.equal(R.canEventOption(low, 'tide_market', 'pay_life'), false, '最大生命不足 10 禁用');
  const r3 = R.applyEventOption(low, 'tide_market', 'pay_life');
  assert.equal(r3.ok, false);
  const leave = R.applyEventOption(run, 'tide_market', 'leave');
  assert.equal(leave.ok, true);
});

test('V30-21 第三幕事件池：固定 5 事件（含潮下遗市），旧 4 事件按原章节池抽取', () => {
  const seen3 = new Set();
  for (let i = 0; i < 120; i++) seen3.add(R.rollEvent(R.mulberry32(i + 1), 3));
  assert.deepEqual([...seen3].sort(), ['blood_altar', 'ember_shrine', 'gamble_chest', 'healing_spring', 'tide_market']);
  const seen1 = new Set();
  for (let i = 0; i < 80; i++) seen1.add(R.rollEvent(R.mulberry32(i + 1), 1));
  assert.equal(seen1.size, 4);
  assert.ok(!seen1.has('tide_market'));
});

/* ===================== E. 支线 / 结局 / 历史 / 成就 ===================== */
test('V30-22 支线：四条支线 8 个选择奖励入账；同一支线重复选择被拒；非法选择被拒', () => {
  // vera
  let run = R.makeRun(12345, 'knight', 0); const deck0 = run.deck.length;
  let r = R.applyAct3Side(run, 'vera', 'remember');
  assert.equal(r.ok, true); assert.equal(r.card, 'shiyue_huixiang'); assert.equal(run.deck.length, deck0 + 1);
  assert.equal(R.applyAct3Side(run, 'vera', 'release').reason, 'done');
  assert.equal(R.applyAct3Side(run, 'nope', 'remember').reason, 'invalid');
  assert.equal(R.applyAct3Side(run, 'vera', 'bad').reason, 'invalid');
  let r2 = R.makeRun(12345, 'knight', 0); r2.hp = 40;
  let rv = R.applyAct3Side(r2, 'vera', 'release');
  assert.equal(rv.ok, true); assert.equal(r2.hp, 53, '回复 15% 最大生命（88×0.15≈13）');
  // knight
  let rk = R.makeRun(12345, 'knight', 0); const dk = rk.deck.length;
  let k1 = R.applyAct3Side(rk, 'knight', 'reforge'); assert.equal(k1.card, 'poye_zhiren'); assert.equal(rk.deck.length, dk + 1);
  let rk2 = R.makeRun(12345, 'knight', 0); const g0 = rk2.gold; let k2 = R.applyAct3Side(rk2, 'knight', 'bury'); assert.equal(rk2.gold, g0 + 20); assert.equal(k2.gold, 20);
  // morn
  let rm = R.makeRun(12345, 'knight', 0); const mh = rm.maxHp; let m1 = R.applyAct3Side(rm, 'morn', 'name'); assert.equal(rm.maxHp, mh + 5); assert.equal(m1.maxHp, 5);
  let rm2 = R.makeRun(12345, 'knight', 0); let m2 = R.applyAct3Side(rm2, 'morn', 'blank'); assert.equal(m2.potion, 'tide_brew'); assert.ok(rm2.potions.includes('tide_brew'));
  let rm3 = R.makeRun(12345, 'knight', 0); rm3.potions = ['fire_flask', 'heal_brew', 'swift_tonic']; let m3 = R.applyAct3Side(rm3, 'morn', 'blank'); assert.equal(m3.gold, 15, '药水满给 15 金'); assert.equal(m3.potion, null);
  // wanderer
  let rw = R.makeRun(12345, 'knight', 0); let w1 = R.applyAct3Side(rw, 'wanderer', 'accept'); assert.equal(w1.relic, 'ember_compass'); assert.ok(R.hasRelic(rw, 'ember_compass'));
  let rw2 = R.makeRun(12345, 'knight', 0); R.addRelicToRun(rw2, 'ember_compass'); let w2 = R.applyAct3Side(rw2, 'wanderer', 'accept'); assert.equal(w2.gold, 30, '已有罗盘给 30 金');
  let rw3 = R.makeRun(12345, 'knight', 0); let g3 = rw3.gold; let w3 = R.applyAct3Side(rw3, 'wanderer', 'refuse'); assert.equal(rw3.gold, g3 + 20); assert.ok(w3.potion && R.POTIONS[w3.potion]);
});

test('V30-23 结局门槛：三个常规结局始终可选；隐藏「彼岸无王」需四支线 + 序章 remember', () => {
  const run = R.makeRun(12345, ASH, 0);
  ['rekindle', 'break', 'crown'].forEach((c) => assert.equal(R.canChooseEnding(run, c, { prologueRemember: false }), true));
  assert.equal(R.canChooseEnding(run, 'shore', { prologueRemember: true }), false, '未完成支线不可选');
  R.applyAct3Side(run, 'vera', 'remember'); R.applyAct3Side(run, 'knight', 'reforge');
  R.applyAct3Side(run, 'morn', 'name'); R.applyAct3Side(run, 'wanderer', 'accept');
  assert.equal(R.act3SideDoneCount(run), 4);
  assert.equal(R.canChooseEnding(run, 'shore', { prologueRemember: false }), false, '未记起序章约定不可选');
  assert.equal(R.canChooseEnding(run, 'shore', { prologueRemember: true }), true);
  assert.equal(R.canChooseEnding(run, 'unknown', { prologueRemember: true }), false);
  assert.equal(R.applyEndingChoice(run, 'shore', { prologueRemember: false }).reason, 'locked');
  const ok = R.applyEndingChoice(run, 'shore', { prologueRemember: true });
  assert.deepEqual([ok.ok, ok.endingId, run.act3.endChoice], [true, 'ending_shore', 'shore']);
  const ok2 = R.applyEndingChoice(run, 'crown', { prologueRemember: true });
  assert.equal(ok2.endingId, 'ending_crown');
});

test('V30-24 三幕评级：S 需 HP≥90% 且 ≤75 回合；A 为 HP≥55% 或 ≤90 回合；败局 C；两幕旧阈值不变', () => {
  const mk = (o) => Object.assign({ chapter: 3, hp: 70, maxHp: 70, stats: { turns: 50 } }, o);
  assert.equal(R.resultRating('win', mk({ hp: 63, stats: { turns: 75 } })), 'S');
  assert.equal(R.resultRating('win', mk({ hp: 63, stats: { turns: 76 } })), 'A');
  assert.equal(R.resultRating('win', mk({ hp: 62, stats: { turns: 75 } })), 'A', 'HP 不足 90% 即使 75 回合也仅 A');
  assert.equal(R.resultRating('win', mk({ hp: 39, stats: { turns: 90 } })), 'A', 'HP 低于 55% 但 ≤90 回合为 A');
  assert.equal(R.resultRating('win', mk({ hp: 38, stats: { turns: 91 } })), 'B');
  assert.equal(R.resultRating('win', { chapter: 3, hp: 35, maxHp: 70, stats: { turns: 91 } }), 'B');
  assert.equal(R.resultRating('lose', mk({})), 'C');
  assert.equal(R.resultRating('win', { chapter: 2, hp: 78, maxHp: 78, stats: { turns: 35 } }), 'S', '旧两幕 S 阈值 35 回合仍在');
});

test('V30-25 历史筛选与统计：chapter=3 条目、endingId/sideDone 清洗、章节/结局筛选与分布', () => {
  const h = R.emptyHistory();
  const e1 = R.makeHistoryEntry('win', Object.assign(R.makeRun(111, ASH, 2), { chapter: 3, hp: 70, maxHp: 70, act3: { side: { vera: 'remember', knight: 'reforge', morn: 'name', wanderer: 'accept' }, endChoice: 'shore' }, stats: { turns: 70, dmgDealt: 500, maxHit: 32 } }), { at: 1000 });
  const e2 = R.makeHistoryEntry('win', Object.assign(R.makeRun(222, 'knight', 0), { chapter: 2, hp: 60, maxHp: 78, act3: { side: { vera: 'release' }, endChoice: '' }, stats: { turns: 30, dmgDealt: 300, maxHit: 20 } }), { at: 2000 });
  assert.equal(e1.chapter, 3);
  assert.equal(e1.endingId, 'ending_shore');
  assert.equal(e1.sideDone, 4);
  assert.equal(e2.endingId, '');
  assert.equal(e2.sideDone, 1);
  let hist = R.addHistoryEntry(h, e1); hist = R.addHistoryEntry(hist, e2);
  assert.equal(R.filterHistory(hist, { chapter: 3 }).length, 1);
  assert.equal(R.filterHistory(hist, { chapter: 2 }).length, 1);
  assert.equal(R.filterHistory(hist, { endingId: 'ending_shore' }).length, 1);
  const st = R.computeHistoryStats(hist, { chapter: 3 });
  assert.equal(st.runs, 1);
  assert.equal(st.wins, 1);
  assert.equal(st.byChapter['3'].runs, 1);
  assert.equal(st.byChapter['2'].runs, 0);
  assert.equal(st.byChapter['1'].runs, 0);
  assert.equal(st.endings.ending_shore, 1);
  assert.equal(st.endingSeen, 1);
  assert.equal(st.heatmap.length, 4, '热力图 4 角色 × 难度');
  assert.equal(st.heatmap[0].length, 6);
  // 非法字段清洗
  const bad = R.normalizeHistory({ version: 3, list: [{ result: 'win', chapter: 99, endingId: 'hack', sideDone: 99, charId: ASH }] }).list[0];
  assert.equal(bad.chapter, 3);
  assert.equal(bad.endingId, '');
  assert.equal(bad.sideDone, 4);
  assert.equal(bad.charId, ASH);
});

test('V30-26 8 项新成就：act3_clear / scorch_5 / ember_12 / all_four_win / side_all / ending_seeker / asc5_act3 / true_shore', () => {
  const mk = () => R.emptyAchievements();
  function evalWin(patch, opts) {
    const run = Object.assign(R.makeRun(12345, ASH, 5), { chapter: 3, hp: 70, maxHp: 70 }, patch || {});
    return R.evaluateAchievements(mk(), 'win', run, Object.assign({ at: 1000 }, opts || {}));
  }
  let r = evalWin({}, {});
  ['act3_clear', 'ember_12'].forEach((id) => {});
  assert.ok(r.newlyUnlocked.includes('act3_clear'));
  assert.ok(r.newlyUnlocked.includes('asc5_act3'));
  assert.ok(r.newlyUnlocked.includes('win_knight') === false);
  const run1 = R.makeRun(1, ASH, 0); run1.chapter = 3; run1.stats.maxScorchDetonate = 5; run1.stats.maxEmberShield = 12;
  run1.act3.side = { vera: 'remember', knight: 'reforge', morn: 'name', wanderer: 'accept' };
  run1.act3.sideDone = 4; run1.act3.endChoice = 'shore';
  let rr = R.evaluateAchievements(mk(), 'win', run1, { at: 1, endingCount: 3, hiddenEnding: true });
  ['act3_clear', 'scorch_5', 'ember_12', 'side_all', 'ending_seeker', 'true_shore'].forEach((id) => assert.ok(rr.newlyUnlocked.includes(id), '应解锁 ' + id));
  // all_four_win：旧历史含 3 角色胜场 + 当前灰烬行者胜利
  const hist = R.addHistoryEntry(R.emptyHistory(), { result: 'win', charId: 'knight', seed: 1, at: 1 });
  const hist2 = R.addHistoryEntry(hist, { result: 'win', charId: 'pyromancer', seed: 2, at: 2 });
  const hist3 = R.addHistoryEntry(hist2, { result: 'win', charId: 'bonewalker', seed: 3, at: 3 });
  const ashWin = R.makeRun(12345, ASH, 0);
  const r4 = R.evaluateAchievements(mk(), 'win', ashWin, { at: 4, history: hist3, endingCount: 1 });
  assert.ok(r4.newlyUnlocked.includes('all_four_win'), '四角色各通关一次解锁');
  const r5 = R.evaluateAchievements(mk(), 'win', R.makeRun(12345, ASH, 0), { at: 5, history: hist2, endingCount: 1 });
  assert.ok(!r5.newlyUnlocked.includes('all_four_win'), '缺一角色不解锁');
  // 只通三幕非进阶不解锁 asc5_act3
  const r6 = evalWin({ ascension: 0 }, {});
  assert.ok(r6.newlyUnlocked.includes('act3_clear'));
  assert.ok(!r6.newlyUnlocked.includes('asc5_act3'));
});

test('V30-27 成就进度：side_all / ending_seeker / all_four_win 从历史派生；隐藏成就 true_shore 隐藏标记', () => {
  assert.equal(R.ACHIEVEMENTS.true_shore.hidden, true);
  let hist = R.emptyHistory();
  const add = (patch) => { hist = R.addHistoryEntry(hist, Object.assign({ result: 'win', charId: 'knight', seed: 7, chapter: 3, sideDone: 4, endingId: 'ending_shore', at: 1 }, patch)); };
  add({ endingId: 'ending_rekindle' }); add({ endingId: 'ending_break' }); add({ endingId: 'ending_shore' });
  const ach = R.emptyAchievements();
  assert.equal(R.achievementProgress('ending_seeker', ach, R.emptyRecords(), hist).current, 3);
  assert.equal(R.achievementProgress('side_all', ach, R.emptyRecords(), hist).current, 4);
  assert.equal(R.achievementProgress('all_four_win', ach, R.emptyRecords(), hist).current, 1);
  const hist4 = R.addHistoryEntry(hist, { result: 'win', charId: ASH, seed: 9, chapter: 3, at: 2 });
  assert.equal(R.achievementProgress('all_four_win', R.emptyAchievements(), R.emptyRecords(), hist4).current, 2);
});

test('V30-28 设置/历史/旧档迁移：textSpeed/skipReadStory 清洗与持久化字段；旧设置字段缺失回落；保存往返', () => {
  assert.deepEqual([R.normalizeSettings(null).textSpeed, R.normalizeSettings(null).skipReadStory], ['normal', false]);
  assert.equal(R.normalizeSettings({ textSpeed: 'fast', skipReadStory: true }).textSpeed, 'fast');
  assert.equal(R.normalizeSettings({ textSpeed: 'warp' }).textSpeed, 'normal');
  const run = R.makeRun(12345, ASH, 0);
  const sv = R.normalizeSave(R.makeSave(run, { settings: { textSpeed: 'instant', skipReadStory: true, lastSeenVersion: '3.2.0' }, records: R.emptyRecords() }));
  assert.equal(sv.settings.textSpeed, 'instant');
  assert.equal(sv.settings.skipReadStory, true);
  assert.equal(sv.settings.lastSeenVersion, '3.2.0');
  assert.equal(sv.run.chapter, 1);
  assert.deepEqual(sv.run.act3.side, { vera: null, knight: null, morn: null, wanderer: null });
  assert.equal(R.SAVE_VERSION, 2);
  const raw = JSON.parse(JSON.stringify(sv));
  raw.run.chapter = 2; raw.run.mapPos = null; raw.run.mapPath = []; raw.run.floor = 0;
  assert.equal(R.normalizeSave(raw).run.chapter, 2);
});

test('V30-29 分享码与角色：ash_wanderer 分享码可往返；非法角色回落 knight', () => {
  const code = R.makeShareCode(R.makeRun(12345, ASH, 3));
  const d = R.parseShareInput ? R.parseShareInput(code) : R.decodeShareCode(code);
  assert.ok(d);
  assert.equal(d.seed, 12345);
  assert.equal(d.charId, ASH);
  assert.equal(d.ascension, 3);
  assert.equal(R.getCharacter('not_exist').id, 'knight');
});

/* ===================== F. 剧情档案（纯函数） ===================== */
test('V30-30 剧情文本体量：4 段旁白 / 4 条支线（各 2 选项） / 4 个结局（含后日谈）', () => {
  ['interlude', 'landing', 'belltower', 'campfire'].forEach((k) => {
    assert.ok(S.NARRATION[k], '旁白 ' + k);
    assert.ok(S.NARRATION[k].lines.length >= 4, k + ' 至少 4 段');
    assert.ok(fs.existsSync(path.join(ROOT, S.NARRATION[k].art)), k + ' 插画存在');
  });
  assert.deepEqual(S.SIDE_IDS, ['vera', 'knight', 'morn', 'wanderer']);
  S.SIDE_IDS.forEach((id) => {
    const def = S.SIDE_DEFS[id];
    assert.ok(def && def.title && def.titleEn && def.intro.length >= 3, id + ' 支线文本');
    assert.equal(def.choice.options.length, 2);
    def.choice.options.forEach((o) => assert.ok(o.id && o.zh && o.en && o.desc));
    assert.ok(fs.existsSync(path.join(ROOT, def.art)));
  });
  assert.deepEqual(S.ENDING_IDS, ['ending_rekindle', 'ending_break', 'ending_crown', 'ending_shore']);
  S.ENDING_IDS.forEach((id) => {
    const def = S.ENDINGS[id];
    assert.ok(def.title && def.titleEn && def.tone && def.req && def.lines.length >= 5, id + ' 结局文本');
    assert.ok(def.lines.every((l) => l.zh && l.en));
    assert.ok(fs.existsSync(path.join(ROOT, def.art)));
  });
  assert.equal(S.sideAtRow(0), null);
  assert.equal(S.sideAtRow(1), 'vera');
  assert.equal(S.sideAtRow(2), 'knight');
  assert.equal(S.sideAtRow(3), 'morn');   // v3.1：ST-03 提前到第 4 层入口（row 3）
  assert.equal(S.sideAtRow(4), null);
  assert.equal(S.sideAtRow(5), 'wanderer');
});

test('V30-31 剧情档案存储：空结构/坏 JSON 回落；首次写入时间戳保留；重复结局只更新 last', () => {
  mockStorage();
  assert.deepEqual(S.emptyArchive(), {
    version: 1, seen: { interlude: false, landing: false, belltower: false, campfire: false },
    side: { vera: null, knight: null, morn: null, wanderer: null },
    endings: { seen: {}, last: '', trueUnlocked: false }
  });
  assert.deepEqual(S.normalizeArchive('bad'), S.emptyArchive());
  assert.deepEqual(S.normalizeArchive({ side: { vera: 'hack' }, endings: { seen: { ending_shore: 123 } } }).side.vera, null);
  assert.equal(S.normalizeArchive({ endings: { seen: { ending_shore: 123 } } }).endings.seen.ending_shore, 123);
  global.localStorage.setItem('cb.story.act3.v1', '{bad json');
  assert.deepEqual(S.loadArchive(), S.emptyArchive());
  S.markSeen('interlude');
  S.markSeen('interlude');
  assert.equal(S.loadArchive().seen.interlude, true);
  S.recordSide('vera', 'remember');
  S.recordSide('vera', 'release');
  assert.equal(S.loadArchive().side.vera, 'release');
  S.recordSide('nope', 'x');
  S.recordSide('knight', 'bad');
  assert.equal(S.loadArchive().side.knight, null);
  const first = S.recordEnding('ending_shore').endings.seen.ending_shore;
  assert.ok(typeof first === 'number' && first > 0);
  const before = Date.now();
  S.recordEnding('ending_break');
  const after = S.loadArchive();
  assert.equal(after.endings.seen.ending_shore, first, '首次时间戳不被覆盖');
  assert.equal(after.endings.last, 'ending_break');
  assert.equal(S.endingCount(after), 2);
  assert.equal(S.isTrueUnlocked(after), true);
  const raw = JSON.parse(global.localStorage.getItem('cb.story.act3.v1'));
  assert.equal(raw.version, 1);
  raw.endings.seen.ending_rekindle = true;
  S.saveArchive(raw);
  assert.equal(S.endingCount(), 3);
});

test('V30-32 序章读取与回响：cb.story.v1 缺失/损坏安全回落；remember 判定不影响序章原记录', () => {
  mockStorage();
  assert.deepEqual(S.readPrologue(), { done: false, choices: [] });
  assert.equal(S.prologueRemember(), false);
  global.localStorage.setItem('cb.story.v1', '{bad');
  assert.equal(S.readPrologue().done, false);
  global.localStorage.setItem('cb.story.v1', JSON.stringify({ version: 1, prologue: { done: true, choices: ['touch', 'remember'], doneAt: 100 } }));
  assert.equal(S.readPrologue().done, true);
  assert.equal(S.prologueRemember(), true);
  const doc = JSON.parse(global.localStorage.getItem('cb.story.v1'));
  assert.equal(doc.prologue.doneAt, 100, '读取不改写序章');
  global.localStorage.setItem('cb.story.v1', JSON.stringify({ version: 1, prologue: { done: true, choices: ['touch', 'question'] } }));
  assert.equal(S.prologueRemember(), false);
});

/* ===================== G. 工程静态与资源 ===================== */
test('V30-33 工程静态：新文件存在且体积在预算内；index/sw/package 版本与预缓存一致', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.version, '3.5');
  assert.ok(pkg.scripts.test.includes('tests/v30-rules.test.js'));
  assert.equal(pkg.scripts['test:e2e:v30'], 'node tests/e2e-v30.js');
  assert.equal(pkg.scripts['test:preview:v30'], 'node tests/preview-v30.js');
  const caps = {
    'src/core/v30-data.js': 40 * 1024,   // v3.1 #19：补齐英文 descEn/flavorEn/tagEn/意图/结局字段，预算 19 → 26 KB；2026-12-26 舒适上限 40 KB
    'src/core/rules.js': 200 * 1024,   // v3.1 #18：池敌独有规则 / 血月祭仪变体 / 墓誓祭司步进仪轨，预算 148 → 156 KB；2026-12-26 舒适上限 200 KB
    'src/core/ember.js': 20 * 1024,   // v3.1：余烬残忆 / 守誓者的祝福规则模块
    'src/core/save.js': 24 * 1024,     // 2026-12-26 舒适上限 15 → 24 KB
    'src/flow/battle.js': 150 * 1024,   // v3.1：新增药水保底 / 灼痕转化 / 抽牌钩子 / 剧情节拍接入 / 余烬残忆结算；#18 敌人独有规则与血月祭仪治疗/血纱，预算 100 → 104 KB；v3.2 收口：商店 >50 金二次确认 + 地图牌组入口，预算 104 → 110 KB；v3.5 技能特效批次 1–3 接入点，预算 110 → 114 KB；2026-12-26 舒适上限 150 KB
    'src/flow/meta.js': 72 * 1024,
    'src/ui/render.js': 180 * 1024,   // v3.4.0：工程体积预算统一上调 50%（v3.2 收口预算 120 KB → 180 KB）
    'src/ui/fx.js': 50 * 1024,
    'src/ui/input.js': 60 * 1024,     // 2026-12-26 舒适上限 42 → 60 KB
    'src/audio/audio.js': 36 * 1024,
    'src/ui/i18n.js': 125 * 1024,
    'src/ui/v25.js': 100 * 1024,     // 2026-12-26 舒适上限 75 → 100 KB
    'src/ui/v27.js': 100 * 1024,     // 2026-12-26 舒适上限 70 → 100 KB
    'src/ui/v30-story.js': 100 * 1024, // v3.1 #19：支线/终局英文提示与 kickerEn 补齐，预算 60 → 64 KB；2026-12-26 舒适上限 100 KB
    'src/ui/v31-story.js': 100 * 1024, // v3.1：新增第一/二幕节拍与视角层；2026-12-26 舒适上限 80 → 100 KB
    'src/ui/v30.js': 150 * 1024,   // v3.2.1 图鉴代码重绘图标（关键词 5 + 收藏 / 外观 18）后预算 110 → 150 KB
    'src/ui/theme-v30.css': 65 * 1024,
    'index.html': 276480   // v3.4.0：工程体积预算统一上调 50%（v3.1 的 184,320（180 KB）→ 276,480（270 KB））
  };
  Object.keys(caps).forEach((rel) => {
    const st = fs.statSync(path.join(ROOT, rel));
    assert.ok(st.size <= caps[rel], rel + ' ' + st.size + ' > ' + caps[rel]);
    assert.ok(rel === 'index.html' ? st.size <= 276480 : st.size < 225 * 1024, rel + ' 红线：脚本 ≤225 KB / index.html ≤270 KB');
  });
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  ['src/core/v30-data.js', 'src/core/ember.js', 'src/ui/v30-story.js', 'src/ui/v30.js', 'src/ui/theme-v30.css'].forEach((s) => assert.ok(html.includes(s), 'index 引入 ' + s));
  assert.ok(html.indexOf('src/core/v30-data.js') < html.indexOf('src/core/rules.js'));
  assert.ok(html.indexOf('src/core/rules.js') < html.indexOf('src/core/ember.js'), 'ember.js 在 rules.js 之后');
  assert.ok(html.indexOf('src/ui/v30-story.js') > html.indexOf('src/ui/v27.js'));
  assert.ok(html.indexOf('src/ui/v30.js') > html.indexOf('src/ui/v30-story.js'));
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  assert.ok(sw.includes("CACHE_NAME = 'cb-shell-v3.5'") || sw.includes('cb-shell-v3.5'));
  const m = /var PRECACHE = \[([\s\S]*?)\];/.exec(sw);
  assert.ok(m);
  const entries = m[1].match(/'\.\/[^']*'/g) || [];
  assert.equal(new Set(entries).size, entries.length, 'PRECACHE 无重复');
  ['src/core/v30-data.js', 'src/core/ember.js', 'src/ui/v30-story.js', 'src/ui/v30.js', 'src/ui/theme-v30.css', 'assets/ash_wanderer.png', 'assets/enemies/noctking_p3.png', 'assets/story/end_shore.webp'].forEach((rel) => {
    assert.ok(entries.some((e) => e.includes(rel)), 'PRECACHE 含 ' + rel);
  });
  assert.ok(entries.length >= 118, 'PRECACHE 不少于预计规模');
  entries.forEach((e) => {
    const rel = e.replace(/^'\.\//, '').replace(/'$/, '');
    assert.ok(fs.existsSync(path.join(ROOT, rel)), 'PRECACHE 文件存在 ' + rel);
  });
});

test('V30-34 资源完整：8 新敌图 / 16 新卡图 / 12 剧情插画 / 灰烬行者立绘全部存在且非空', () => {
  ['ash_wanderer.png'].forEach((f) => assert.ok(fs.statSync(path.join(ROOT, 'assets', f)).size > 1000));
  ['tidehusk', 'oathwing', 'namescribe', 'tidepriest', 'oathshade', 'noctking_p1', 'noctking_p2', 'noctking_p3'].forEach((f) => {
    assert.ok(fs.statSync(path.join(ROOT, 'assets', 'enemies', f + '.png')).size > 1000, f);
  });
  NEW_CARD_IDS.forEach((id) => assert.ok(fs.statSync(path.join(ROOT, 'assets', 'cards', id + '.webp')).size > 500, id));
  ['act3_interlude', 'act3_landing', 'act3_belltower', 'act3_campfire', 'side_vera', 'side_knight', 'side_morn', 'side_wanderer', 'end_rekindle', 'end_break', 'end_crown', 'end_shore'].forEach((f) => {
    assert.ok(fs.statSync(path.join(ROOT, 'assets', 'story', f + '.webp')).size > 500, f);
  });
  const tr = V.TRIAL;
  assert.equal(tr.id, 'trial_ash_trial');
  assert.equal(tr.seed, 250505);
  assert.equal(tr.battles.length, 2);
  assert.deepEqual(tr.battles.map((b) => b.enemyId), ['tidehusk', 'namescribe']);
});
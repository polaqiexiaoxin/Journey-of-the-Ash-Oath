/**
 * 规则层单元测试（Node 内置 test runner，无需装依赖）
 * 运行：node --test tests
 */
const test = require('node:test');
const assert = require('node:assert');
const R = require('../src/core/rules.js');

function fresh(seed) {
  const rng = R.mulberry32(seed || 1);
  const s = R.createState();
  s.drawPile = R.makeDeck(rng);
  return { state: s, rng };
}

test('开局状态与实测一致：78/168、能量 3、起手 4 张、牌堆剩 20', () => {
  const { state } = fresh(7);
  R.drawCards(state, R.DEFAULT_CONFIG.openingHand, R.DEFAULT_CONFIG);
  assert.strictEqual(state.player.hp, 78);
  assert.strictEqual(state.enemy.hp, 168);   // v3.1：骸骨魔王 180 → 168
  assert.strictEqual(state.energy, 3);
  assert.strictEqual(state.hand.length, 4);
  assert.strictEqual(state.drawPile.length, 20);
  assert.strictEqual(state.discardPile.length, 0);
});

test('牌库 24 张，各卡数量与文档一致', () => {
  const count = {};
  R.DECK.forEach((id) => { count[id] = (count[id] || 0) + 1; });
  assert.strictEqual(R.DECK.length, 24);
  assert.deepStrictEqual(count, {
    zhanhun: 3, liekong: 2, yujin: 3, anying: 2, shihun: 2,
    heiyao: 3, eyun: 2, xinghong: 2, xueyue: 1, lingquan: 2, linghun: 2
  });
});

test('伤害公式：基础 6，力量 +1 → 7', () => {
  assert.strictEqual(R.attackValue(6, { strength: 1 }, {}), 7);
});

test('伤害公式：虚弱 ×0.75 向下取整（7 → 5）', () => {
  assert.strictEqual(R.attackValue(7, { weak: 1 }, {}), 5);
});

test('伤害公式：易伤 ×1.5 四舍五入（6 → 9）', () => {
  assert.strictEqual(R.attackValue(6, {}, { vulnerable: 1 }), 9);
});

test('伤害公式：力量、虚弱、易伤叠加（(6+2)×0.75=6 → ×1.5=9）', () => {
  assert.strictEqual(R.attackValue(6, { strength: 2, weak: 2 }, { vulnerable: 2 }), 9);
});

test('护甲先扣：12 点护甲挡 20 点伤害，掉血 8、护甲归零', () => {
  const t = { hp: 78, block: 12 };
  const r = R.resolveDamage(t, 20);
  assert.deepStrictEqual(r, { absorbed: 12, hpLoss: 8, broke: true });
  assert.strictEqual(t.hp, 70);
  assert.strictEqual(t.block, 0);
});

test('护甲不足：4 点护甲挡 22 点伤害，掉血 18', () => {
  const t = { hp: 30, block: 4 };
  const r = R.resolveDamage(t, 22);
  assert.strictEqual(r.absorbed, 4);
  assert.strictEqual(r.hpLoss, 18);
  assert.strictEqual(t.hp, 12);
});

test('血量不会被扣成负数', () => {
  const t = { hp: 5, block: 0 };
  R.resolveDamage(t, 26);
  assert.strictEqual(t.hp, 0);
});

test('敌人意图序列 7 步与实测完全一致：18/12/2/20/14/23/2（v3.1 平衡后）', () => {
  const cfg = R.DEFAULT_CONFIG.intent;
  let step = 0;
  let counters = { attack: 0, block: 0, weak: 0 };
  const seq = [];
  for (let i = 0; i < 9; i++) {
    const r = R.nextIntent(cfg, step, counters);
    step = r.step;
    counters = r.counters;
    seq.push(r.intent.value);
  }
  assert.deepStrictEqual(seq.slice(0, 7), [18, 12, 2, 20, 14, 23, 2]);
  // 第 8、9 步：重击到第 4 档封顶 26、护甲到第 3 档封顶 16
  assert.deepStrictEqual(seq.slice(7), [26, 16]);
});

test('意图名称与类型同步', () => {
  const cfg = R.DEFAULT_CONFIG.intent;
  const a = R.nextIntent(cfg, 0, {});
  assert.strictEqual(a.intent.type, 'attack');
  assert.strictEqual(a.intent.name, '重击');
  const b = R.nextIntent(cfg, 1, a.counters);
  assert.strictEqual(b.intent.name, '护甲');
});

test('抽牌堆耗尽时自动洗回弃牌堆', () => {
  const state = R.createState();
  state.drawPile = [{ uid: 'd1', id: 'zhanhun' }];
  state.discardPile = ['a', 'b', 'c', 'd', 'e'].map((u) => ({ uid: u, id: 'yujin' }));
  const r = R.drawCards(state, 3, R.DEFAULT_CONFIG, R.mulberry32(3));
  assert.strictEqual(r.reshuffled, 5);   // 抽光 1 张后把 5 张弃牌洗回
  assert.strictEqual(state.hand.length, 3);
  assert.strictEqual(state.drawPile.length, 3);
  assert.strictEqual(state.discardPile.length, 0);
});

test('手牌上限 10：第 11 张直接进弃牌堆', () => {
  const { state, rng } = fresh(5);
  state.hand = new Array(10).fill(null).map((_, i) => ({ uid: 'h' + i, id: 'zhanhun' }));
  R.drawCards(state, 1, R.DEFAULT_CONFIG, rng);
  assert.strictEqual(state.hand.length, 10);
  assert.strictEqual(state.discardPile.length, 1);
});

test('护甲与牌堆都空时不抽牌', () => {
  const state = R.createState();
  const r = R.drawCards(state, 3, R.DEFAULT_CONFIG);
  assert.strictEqual(r.drawn.length, 0);
  assert.strictEqual(state.hand.length, 0);
});

test('状态衰减：易伤 2→1、虚弱 1→0、力量不衰减', () => {
  const out = R.decayStatus({ strength: 2, vulnerable: 2, weak: 1 });
  assert.deepStrictEqual(out, { strength: 2, vulnerable: 1, weak: 0 });
});

test('同一种子洗牌结果可复现', () => {
  const a = R.makeDeck(R.mulberry32(42)).map((c) => c.id).join(',');
  const b = R.makeDeck(R.mulberry32(42)).map((c) => c.id).join(',');
  assert.strictEqual(a, b);
});

test('卡面预览与实战结算同源：易伤下斩魂显示 9，打出去也是 9', () => {
  const enemy = { hp: 180, block: 0, status: { vulnerable: 1 } };
  const preview = R.cardDamage(R.CARDS.zhanhun, { strength: 0, weak: 0 }, enemy.status);
  assert.strictEqual(preview, 9);
  R.resolveDamage(enemy, preview);
  assert.strictEqual(enemy.hp, 171);
});

test('能量不够不能出牌', () => {
  assert.strictEqual(R.canPlay(R.CARDS.anying, 2), true);
  assert.strictEqual(R.canPlay(R.CARDS.anying, 1), false);
});

test('A 组数值与默认卡牌一致', () => {
  const a = R.buildCards('A');
  assert.strictEqual(a.zhanhun.dmg, 6);
  assert.strictEqual(a.liekong.dmg, 4);
  assert.strictEqual(a.yujin.dmg, 5);
  assert.strictEqual(a.anying.dmg, 11);
  assert.strictEqual(a.shihun.dmg, 4);
});

test('B 组数值：10 / 7×2 / 9 / 18 / 7，技能牌不变', () => {
  const b = R.buildCards('B');
  assert.strictEqual(b.zhanhun.dmg, 10);
  assert.strictEqual(b.liekong.dmg, 7);
  assert.strictEqual(b.yujin.dmg, 9);
  assert.strictEqual(b.anying.dmg, 18);
  assert.strictEqual(b.shihun.dmg, 7);
  assert.strictEqual(b.heiyao.block, 7);
  assert.strictEqual(b.xinghong.strength, 2);
});

test('切换预设不污染原始卡牌数据', () => {
  R.buildCards('B');
  assert.strictEqual(R.CARDS.zhanhun.dmg, 6);
  assert.strictEqual(R.buildCards('X').zhanhun.dmg, 6); // 未知预设回退 A
});

/* ===================== v0.9：数据驱动敌人（P1-1） ===================== */

test('ENEMIES：v3.1 扩充至 19 名敌人（新增被借口的永夜女皇·薇尔），默认仍是骸骨魔王 168，骸骨魔王意图与旧配置同源', () => {
  assert.deepStrictEqual(Object.keys(R.ENEMIES), ['hound', 'guard', 'molge', 'shade', 'wraith', 'cultist', 'priestess', 'veil', 'veil_bound', 'eclipse', 'duskblade', 'warden', 'cryptpriest', 'tidehusk', 'oathwing', 'namescribe', 'tidepriest', 'oathshade', 'noctking']);
  assert.strictEqual(R.ENEMIES.molge.intent, R.DEFAULT_CONFIG.intent);
  const boss = R.createState();
  assert.strictEqual(boss.enemy.id, 'molge');
  assert.strictEqual(boss.enemy.name, '骸骨魔王·莫尔葛');
  assert.strictEqual(boss.enemy.hp, 168);   // v3.1：180 → 168
  assert.strictEqual(boss.enemy.portrait, 'assets/demon.png');
});

test('狂乱骨犬：60 血，意图 14 → 18 → 22 → 虚弱1（封顶 22）', () => {
  const h = R.ENEMIES.hound;
  assert.strictEqual(h.maxHp, 60);
  assert.strictEqual(h.portrait, 'assets/enemies/hound.png');
  const st = R.createState(null, 'hound');
  assert.strictEqual(st.enemy.name, '狂乱骨犬');
  assert.strictEqual(st.enemy.hp, 60);
  let step = 0, counters = {}, seq = [], names = [];
  for (let i = 0; i < 5; i++) {
    const r = R.nextIntent(h.intent, step, counters);
    step = r.step; counters = r.counters;
    seq.push(r.intent.value); names.push(r.intent.name);
  }
  assert.deepStrictEqual(seq, [14, 18, 22, 1, 22]);
  assert.strictEqual(names[0], '撕咬');
  assert.strictEqual(names[3], '狂吠');
  assert.strictEqual(names[3], '狂吠');
  assert.strictEqual(R.nextIntent(h.intent, 3, { attack: 3, weak: 0 }).intent.type, 'weak');
});

test('幽铠守卫：80 血 + 被动 1 层荆棘（v3.1 平衡），护甲意图更密（7 步里 4 次护甲）', () => {
  const g = R.ENEMIES.guard;
  assert.strictEqual(g.maxHp, 80);
  assert.strictEqual(g.passive.thorns, 1);
  const st = R.createState(null, 'guard');
  assert.strictEqual(st.enemy.name, '幽铠守卫');
  assert.strictEqual(st.enemy.hp, 80);
  assert.strictEqual(st.enemy.status.thorns, 1);
  let step = 0, counters = {}, seq = [], types = [];
  for (let i = 0; i < 7; i++) {
    const r = R.nextIntent(g.intent, step, counters);
    step = r.step; counters = r.counters;
    seq.push(r.intent.value); types.push(r.intent.type);
  }
  assert.deepStrictEqual(seq, [10, 11, 12, 13, 14, 14, 15]);
  assert.strictEqual(types.filter((t) => t === 'block').length, 4);
  assert.deepStrictEqual(types, ['block', 'attack', 'block', 'attack', 'block', 'block', 'attack']);
  assert.strictEqual(R.nextIntent(g.intent, 1, { block: 1 }).intent.name, '劈砍');
});

/* ===================== v0.9：新卡与机制（P1-2） ===================== */

test('卡牌总数 53（v3.0 新增 16 张）：旧 37 张数值不变，旧新卡 B 组沿用 A 组', () => {
  assert.strictEqual(Object.keys(R.CARDS).length, 53);
  const a = R.buildCards('A');
  const b = R.buildCards('B');
  const newIds = ['yuhuo', 'huijin', 'fenxin', 'xueyin', 'shixue', 'jingji', 'tiebi', 'xushi', 'chongzhan', 'ranhun', 'pofu', 'juesha'];
  newIds.forEach((id) => {
    assert.ok(a[id], '缺少新卡 ' + id);
    assert.strictEqual(JSON.stringify(a[id]), JSON.stringify(b[id]), id + ' 应沿用 A 组数值');
  });
  // v1.5 R2 新卡 9 张：同样只存在于 A 组（B 组数值预设不覆盖新卡）
  const r2Ids = ['huixiang', 'huobi', 'jiren', 'fanjia', 'xuelian', 'xueyan', 'jingwang', 'chudun', 'tieyi'];
  r2Ids.forEach((id) => {
    assert.ok(a[id], '缺少 R2 新卡 ' + id);
    assert.strictEqual(JSON.stringify(a[id]), JSON.stringify(b[id]), id + ' 应沿用 A 组数值');
  });
  assert.strictEqual(a.huixiang.burn, 3);
  assert.strictEqual(a.huixiang.draw, 1);
  assert.strictEqual(a.huobi.block, 3);
  assert.strictEqual(a.huobi.burn, 3);
  assert.strictEqual(a.jiren.dmg, 5);
  assert.strictEqual(a.jiren.thorns, 1);
  assert.strictEqual(a.fanjia.cost, 2);
  assert.strictEqual(a.fanjia.dmg, 10);
  assert.strictEqual(a.fanjia.thorns, 2);
  assert.strictEqual(a.xuelian.cost, 2);
  assert.strictEqual(a.xuelian.dmg, 6);
  assert.strictEqual(a.xuelian.hits, 2);
  assert.strictEqual(a.xuelian.drain, 0.5);
  assert.strictEqual(a.xueyan.cost, 3);
  assert.strictEqual(a.xueyan.dmg, 9);   // v3.1：8×2 → 9×2
  assert.strictEqual(a.xueyan.hits, 2);
  assert.strictEqual(a.xueyan.drain, 0.5);
  assert.strictEqual(a.jingwang.block, 8);
  assert.strictEqual(a.jingwang.thorns, 3);
  assert.strictEqual(a.jingwang.draw, 1);
  assert.strictEqual(a.chudun.block, 3);
  assert.strictEqual(a.chudun.charge, 1);
  assert.strictEqual(a.tieyi.block, 6);
  assert.strictEqual(a.tieyi.draw, 1);
  assert.strictEqual(a.zhanhun.dmg, 6);
  assert.strictEqual(b.zhanhun.dmg, 10);
  assert.strictEqual(a.yuhuo.dmg, 4);
  assert.strictEqual(a.yuhuo.burn, 3);
  assert.strictEqual(a.pofu.exhaust, true);
  assert.strictEqual(a.xueyin.drain, 0.5);   // v1.5 平衡：吸血 50%
  assert.strictEqual(a.shixue.drain, 0.5);
  assert.strictEqual(a.xushi.cost, 0);
  assert.strictEqual(a.xushi.charge, 1);
  assert.strictEqual(a.xushi.draw, 1);
  assert.strictEqual(a.chongzhan.dmg, 9);
  assert.strictEqual(a.jingji.thorns, 1);
  assert.strictEqual(a.tiebi.thorns, 2);
});

test('新卡字段覆盖：灼烧/吸血/荆棘/蓄力/消耗 五类机制都在', () => {
  const cards = R.buildCards('A');
  const all = Object.values(cards);
  assert.ok(all.some((c) => c.burn > 0));
  assert.ok(all.some((c) => c.drain > 0));
  assert.ok(all.some((c) => c.thorns > 0));
  assert.ok(all.some((c) => c.charge > 0));
  assert.ok(all.some((c) => c.exhaust === true));
});

test('蓄力参与伤害公式：+1 层蓄力伤害 ×2，并与虚弱/易伤按序叠加', () => {
  assert.strictEqual(R.attackValue(6, { charge: 1 }, {}), 12);
  assert.strictEqual(R.attackValue(6, { charge: 0 }, {}), 6);
  // (6) → 虚弱 floor(4.5)=4 → 蓄力 ×2=8 → 易伤 round(12)=12
  assert.strictEqual(R.attackValue(6, { charge: 1, weak: 1 }, { vulnerable: 1 }), 12);
  // 卡面预览同源
  assert.strictEqual(R.cardDamage(R.CARDS.zhanhun, { strength: 0, charge: 2 }, {}), 12);
});

test('灼烧结算：无视护甲扣血、层数 -1、归零后不再掉血', () => {
  const u = { hp: 20, block: 99, status: R.makeStatus({ burn: 3 }) };
  let r = R.tickBurn(u);
  assert.strictEqual(r.damage, 3);
  assert.strictEqual(u.hp, 17);
  assert.strictEqual(u.block, 99);
  assert.strictEqual(u.status.burn, 2);
  r = R.tickBurn(u);
  assert.strictEqual(r.damage, 2);
  assert.strictEqual(u.hp, 15);
  r = R.tickBurn(u);
  assert.strictEqual(r.damage, 1);
  assert.strictEqual(u.hp, 14);
  assert.strictEqual(u.status.burn, 0);
  r = R.tickBurn(u);
  assert.strictEqual(r.damage, 0);
  assert.strictEqual(u.hp, 14);
});

test('灼烧致死：血量夹到 0 并返回 died', () => {
  const u = { hp: 2, block: 10, status: R.makeStatus({ burn: 5 }) };
  const r = R.tickBurn(u);
  assert.strictEqual(u.hp, 0);
  assert.strictEqual(r.died, true);
  assert.strictEqual(r.remaining, 4);
});

test('荆棘查询与初始状态：守卫 1 层（v3.1），普通单位 0 层，状态字段齐全', () => {
  const guard = R.createState(null, 'guard');
  const hound = R.createState(null, 'hound');
  assert.strictEqual(R.thornsOf(guard.enemy), 1);
  assert.strictEqual(R.thornsOf(hound.enemy), 0);
  assert.deepStrictEqual(Object.keys(hound.player.status).sort(),
    ['burn', 'charge', 'scorch', 'strength', 'thorns', 'vulnerable', 'weak']);
});

/* ===================== v0.9：单局多战与奖励（P2-1 / P2-3） ===================== */

test('makeRun：起始 88/88、floor 0、24 张牌组 uid 唯一、统计清零（v3.4 骑士 88 血）', () => {
  const run = R.makeRun(12345);
  assert.strictEqual(run.seed, 12345);
  assert.strictEqual(run.floor, 0);
  assert.strictEqual(run.hp, 88);
  assert.strictEqual(run.maxHp, 88);
  assert.strictEqual(run.gold, 0);
  assert.deepStrictEqual(run.relics, []);
  assert.strictEqual(run.battlesWon, 0);
  assert.deepStrictEqual(run.stats, { turns: 0, dmgDealt: 0, maxHit: 0, maxScorchDetonate: 0, maxEmberShield: 0 });
  assert.strictEqual(run.deck.length, 24);
  const uids = new Set(run.deck.map((c) => c.uid));
  assert.strictEqual(uids.size, 24);
  assert.deepStrictEqual(run.deck.map((c) => c.id), R.DECK);
});

test('RUN_FLOORS：狂乱骨犬 → 幽铠守卫 → 骸骨魔王，第 3 战为首领', () => {
  assert.deepStrictEqual(R.RUN_FLOORS, ['hound', 'guard', 'molge']);
  const run = R.makeRun(1);
  assert.strictEqual(R.runEnemyId(run), 'hound');
  assert.strictEqual(R.isFinalFloor(run), false);
  run.floor = 1;
  assert.strictEqual(R.runEnemyId(run), 'guard');
  run.floor = 2;
  assert.strictEqual(R.runEnemyId(run), 'molge');
  assert.strictEqual(R.isFinalFloor(run), true);
  run.floor = 99; // 越界夹到最后一层
  assert.strictEqual(R.runEnemyId(run), 'molge');
});

test('restHeal：回复 12 且不超过上限，返回实际回复量', () => {
  const run = R.makeRun(1);
  run.hp = 50;
  assert.strictEqual(R.restHeal(run), 12);
  assert.strictEqual(run.hp, 62);
  run.hp = 80;
  assert.strictEqual(R.restHeal(run, R.RUN_REST_HEAL), 8);
  assert.strictEqual(run.hp, 88);
  assert.strictEqual(R.restHeal(run), 0);
});

test('addCardToRun：新卡入牌组、uid 唯一、未知卡拒绝', () => {
  const run = R.makeRun(1);
  const a = R.addCardToRun(run, 'yuhuo');
  const b = R.addCardToRun(run, 'yuhuo');
  assert.strictEqual(run.deck.length, 26);
  assert.strictEqual(a.id, 'yuhuo');
  assert.notStrictEqual(a.uid, b.uid);
  assert.strictEqual(R.addCardToRun(run, 'not_a_card'), null);
  assert.strictEqual(run.deck.length, 26);
});

test('rollRewards：三张不重复且都在新卡池中，同种子可复现', () => {
  const pool = new Set([].concat(R.REWARD_POOL.common, R.REWARD_POOL.uncommon, R.REWARD_POOL.rare));
  assert.strictEqual(pool.size, 42, '奖励池含 v3.0 新增 16 张（共 42 张）');
  const a = R.rollRewards(R.mulberry32(777), 0);
  const b = R.rollRewards(R.mulberry32(777), 0);
  assert.deepStrictEqual(a, b);
  assert.strictEqual(a.length, 3);
  assert.strictEqual(new Set(a).size, 3);
  a.forEach((id) => assert.ok(pool.has(id), id));
  // 200 个种子（含第 2 次奖励 floor 1）都必须是 3 张不重复合法卡
  for (let s = 1; s <= 200; s++) {
    const r = R.rollRewards(R.mulberry32(s), s % 2);
    assert.strictEqual(r.length, 3);
    assert.strictEqual(new Set(r).size, 3);
    r.forEach((id) => assert.ok(pool.has(id), id));
  }
});

test('奖励稀有度权重：第 1 次 70/25/5，第 2 次 45/40/15，越界取最后一档', () => {
  assert.deepStrictEqual(R.rewardWeights(0), { common: 0.70, uncommon: 0.25, rare: 0.05 });
  assert.deepStrictEqual(R.rewardWeights(1), { common: 0.45, uncommon: 0.40, rare: 0.15 });
  assert.deepStrictEqual(R.rewardWeights(7), { common: 0.45, uncommon: 0.40, rare: 0.15 });
});

test('makeDeck 接受 run.deck 实例数组：洗牌不改原数组且保留 uid', () => {
  const run = R.makeRun(42);
  const before = run.deck.map((c) => c.uid).join(',');
  const pile = R.makeDeck(R.mulberry32(5), run.deck);
  assert.strictEqual(pile.length, 24);
  assert.strictEqual(run.deck.map((c) => c.uid).join(','), before);
  assert.deepStrictEqual(new Set(pile.map((c) => c.uid)), new Set(run.deck.map((c) => c.uid)));
});

/* ===================== v1.0：半血狂怒（P1-3）与最佳记录（P1-4） ===================== */

test('ENEMIES[*].phase2：三敌都有狂怒配置（力量 / 荆棘加成）', () => {
  assert.strictEqual(R.ENEMIES.hound.phase2.strength, 3);
  assert.strictEqual(R.ENEMIES.guard.phase2.strength, 2);
  assert.strictEqual(R.ENEMIES.guard.phase2.thorns, 2);
  assert.strictEqual(R.ENEMIES.molge.phase2.strength, 2);   // v3.1：3 → 2
  ['hound', 'guard', 'molge'].forEach((id) => {
    assert.ok(R.ENEMIES[id].phase2.name, id);
    assert.ok(R.ENEMIES[id].phase2.text, id);
  });
});

test('isPhase2：HP 比例 ≤50% 且存活才成立（边界 31/60 否、30/60 是）', () => {
  const s = R.createState(R.DEFAULT_CONFIG, 'hound');
  s.enemy.hp = 31;
  assert.strictEqual(R.isPhase2(s.enemy), false);
  s.enemy.hp = 30;
  assert.strictEqual(R.isPhase2(s.enemy), true);
  s.enemy.hp = 0;
  assert.strictEqual(R.isPhase2(s.enemy), false);
  assert.strictEqual(R.isPhase2(null), false);
  assert.strictEqual(R.isPhase2({ hp: 0, maxHp: 0 }), false);
  const g = R.createState(R.DEFAULT_CONFIG, 'guard');   // v3.1：守卫 80 血，半血线 40
  g.enemy.hp = 41; assert.strictEqual(R.isPhase2(g.enemy), false);
  g.enemy.hp = 40; assert.strictEqual(R.isPhase2(g.enemy), true);
});

test('triggerPhase2（狂乱骨犬）：跨半血 +3 力量、幂等、低血量不触发、攻击意图 14→17', () => {
  const s = R.createState(R.DEFAULT_CONFIG, 'hound');
  assert.strictEqual(s.enemy.phase2, false);
  s.enemy.hp = 31;
  assert.strictEqual(R.triggerPhase2(s).triggered, false);
  assert.strictEqual(s.enemy.phase2, false);
  s.enemy.hp = 30;
  const r = R.triggerPhase2(s);
  assert.strictEqual(r.triggered, true);
  assert.strictEqual(r.name, '狂怒');
  assert.strictEqual(r.strength, 3);
  assert.strictEqual(s.enemy.phase2, true);
  assert.strictEqual(s.enemy.status.strength, 3);
  assert.strictEqual(R.attackValue(14, s.enemy.status, s.player.status, R.DEFAULT_CONFIG), 17);
  const again = R.triggerPhase2(s);
  assert.strictEqual(again.triggered, false);
  assert.strictEqual(s.enemy.status.strength, 3);
});

test('triggerPhase2（幽铠守卫）：荆棘 1→3、力量 +2，劈砍 11→13（v3.1）', () => {
  const s = R.createState(R.DEFAULT_CONFIG, 'guard');
  assert.strictEqual(s.enemy.status.thorns, 1);
  s.enemy.hp = 40;
  const r = R.triggerPhase2(s);
  assert.strictEqual(r.triggered, true);
  assert.strictEqual(r.name, '铁壁狂怒');
  assert.strictEqual(s.enemy.status.thorns, 3);
  assert.strictEqual(r.thorns, 2);
  assert.strictEqual(s.enemy.status.strength, 2);
  assert.strictEqual(R.attackValue(11, s.enemy.status, s.player.status, R.DEFAULT_CONFIG), 13);
});

test('triggerPhase2（骸骨魔王）：半血 +2 力量（重击 18→20，v3.1）；死亡 / 空对象不触发', () => {
  const s = R.createState(R.DEFAULT_CONFIG, 'molge');   // v3.1：168 血，半血线 84
  s.enemy.hp = 85;
  assert.strictEqual(R.triggerPhase2(s).triggered, false);
  s.enemy.hp = 84;
  const r = R.triggerPhase2(s);
  assert.strictEqual(r.triggered, true);
  assert.strictEqual(r.name, '魔王狂怒');
  assert.strictEqual(R.attackValue(18, s.enemy.status, s.player.status, R.DEFAULT_CONFIG), 20);
  const dead = R.createState(R.DEFAULT_CONFIG, 'hound');
  dead.enemy.hp = 0;
  assert.strictEqual(R.triggerPhase2(dead).triggered, false);
  assert.strictEqual(dead.enemy.phase2, false);
  assert.strictEqual(R.triggerPhase2({}).triggered, false);
});

test('最佳记录：emptyRecords 结构 + normalizeRecords 坏数据回落 / 字段清洗', () => {
  assert.deepStrictEqual(R.emptyRecords(), { version: 1, runs: 0, wins: 0, bestTurns: null, bestDmg: 0, bestHit: 0 });
  [null, undefined, 'x', 42, {}, { version: 2, runs: 9 }].forEach((bad) => {
    assert.deepStrictEqual(R.normalizeRecords(bad), R.emptyRecords());
  });
  const cleaned = R.normalizeRecords({ version: 1, runs: 3, wins: 9, bestTurns: -2, bestDmg: 'oops', bestHit: 12.9 });
  assert.deepStrictEqual(cleaned, { version: 1, runs: 3, wins: 3, bestTurns: null, bestDmg: 0, bestHit: 12 });
  const ok = R.normalizeRecords({ version: 1, runs: 4, wins: 2, bestTurns: 7, bestDmg: 64, bestHit: 18 });
  assert.deepStrictEqual(ok, { version: 1, runs: 4, wins: 2, bestTurns: 7, bestDmg: 64, bestHit: 18 });
});

test('updateRecords：首败计场次/伤害，通关刷新三项，变差不动，不改原对象', () => {
  let rec = R.emptyRecords();
  const first = R.updateRecords(rec, 'lose', { turns: 2, dmgDealt: 10, maxHit: 6 });
  assert.deepStrictEqual(first.records, { version: 1, runs: 1, wins: 0, bestTurns: null, bestDmg: 10, bestHit: 6 });
  assert.deepStrictEqual(first.newRecords, ['bestDmg', 'bestHit']);
  assert.strictEqual(rec.runs, 0, '原记录对象不应被修改');

  const win = R.updateRecords(first.records, 'win', { turns: 8, dmgDealt: 20, maxHit: 12 });
  assert.deepStrictEqual(win.records, { version: 1, runs: 2, wins: 1, bestTurns: 8, bestDmg: 20, bestHit: 12 });
  assert.deepStrictEqual(win.newRecords, ['bestTurns', 'bestDmg', 'bestHit']);

  const worse = R.updateRecords(win.records, 'lose', { turns: 1, dmgDealt: 5, maxHit: 3 });
  assert.deepStrictEqual(worse.records, { version: 1, runs: 3, wins: 1, bestTurns: 8, bestDmg: 20, bestHit: 12 });
  assert.deepStrictEqual(worse.newRecords, []);

  const better = R.updateRecords(worse.records, 'win', { turns: 5, dmgDealt: 30, maxHit: 15 });
  assert.deepStrictEqual(better.records, { version: 1, runs: 4, wins: 2, bestTurns: 5, bestDmg: 30, bestHit: 15 });
  assert.deepStrictEqual(better.newRecords, ['bestTurns', 'bestDmg', 'bestHit']);

  // 仅有伤害刷新时 newRecords 只含对应键
  const partial = R.updateRecords(better.records, 'lose', { turns: 3, dmgDealt: 3, maxHit: 16 });
  assert.deepStrictEqual(partial.records, { version: 1, runs: 5, wins: 2, bestTurns: 5, bestDmg: 30, bestHit: 16 });
  assert.deepStrictEqual(partial.newRecords, ['bestHit']);
});
/* ================= v1.1：遗物 / 商店 / 篝火 / 删牌升级 ================= */

test('遗物表与加成汇总：12 件普通遗物（v3.0 新增 3 件）、重复添加被拒、钩子按类求和', () => {
  assert.deepStrictEqual(Object.keys(R.RELICS).sort(), ['blood_rose', 'ember_compass', 'ember_crown', 'hunter_medal', 'nameburn_ring', 'oath_ring', 'soul_lantern', 'swift_feather', 'thorn_heart', 'tide_hourglass', 'war_fang', 'warden_bell']);
  Object.keys(R.RELICS).forEach((id) => {
    const r = R.RELICS[id];
    assert.strictEqual(r.id, id);
    assert.ok(r.name && r.glyph && r.desc);
  });
  const run = R.makeRun(7);
  assert.deepStrictEqual(run.relics, []);
  assert.strictEqual(R.relicStartBlock(run), 0);
  assert.strictEqual(R.relicExtraDraw(run), 0);
  assert.strictEqual(R.relicFirstAttackBonus(run), 0);
  assert.strictEqual(R.relicFirstTurnEnergy(run), 0);
  assert.strictEqual(R.relicStartThorns(run), 0);
  assert.strictEqual(R.relicHealOnWin(run), 0);
  assert.strictEqual(R.addRelicToRun(run, 'ember_crown'), true);
  assert.strictEqual(R.addRelicToRun(run, 'ember_crown'), false, '同一遗物不可重复获得');
  assert.strictEqual(R.addRelicToRun(run, 'nope'), false);
  ['swift_feather', 'war_fang', 'soul_lantern', 'thorn_heart', 'blood_rose', 'warden_bell', 'oath_ring', 'hunter_medal'].forEach((id) => assert.strictEqual(R.addRelicToRun(run, id), true));
  assert.deepStrictEqual(run.relics, ['ember_crown', 'swift_feather', 'war_fang', 'soul_lantern', 'thorn_heart', 'blood_rose', 'warden_bell', 'oath_ring', 'hunter_medal']);
  assert.strictEqual(R.relicStartBlock(run), 2);
  assert.strictEqual(R.relicExtraDraw(run), 1);
  assert.strictEqual(R.relicFirstAttackBonus(run), 2);
  assert.strictEqual(R.relicFirstTurnEnergy(run), 1);
  assert.strictEqual(R.relicStartThorns(run), 2);
  assert.strictEqual(R.relicHealOnWin(run), 4);
  assert.strictEqual(R.relicPackBlock(run), 8);
  assert.strictEqual(R.relicAoeBonus(run), 2);
  assert.strictEqual(R.relicHealOnKill(run), 3);
  assert.strictEqual(R.getRelic('war_fang').name, '战牙');
  assert.strictEqual(R.getRelic('nope'), null);
  assert.strictEqual(R.hasRelic(run, 'war_fang'), true);
  assert.strictEqual(R.hasRelic(null, 'war_fang'), false);
  assert.deepStrictEqual([R.relicStartBlock(null), R.relicExtraDraw({})], [0, 0]);
});

test('rollRelicDrop：按 rng 掉落未拥有遗物，不重复，全拥有返回 null', () => {
  const run = R.makeRun(7);
  const drops = [];
  const totalRelics = Object.keys(R.RELICS).length;
  for (let i = 0; i < totalRelics; i++) {
    const id = R.rollRelicDrop(R.mulberry32(100 + i), run);
    assert.ok(R.RELICS[id]);
    assert.strictEqual(R.hasRelic(run, id), false, '不会掉已拥有的遗物');
    R.addRelicToRun(run, id);
    drops.push(id);
  }
  assert.strictEqual(new Set(drops).size, totalRelics);
  assert.strictEqual(R.rollRelicDrop(R.mulberry32(1), run), null);
  const a = R.rollRelicDrop(R.mulberry32(4242), R.makeRun(7));
  const b = R.rollRelicDrop(R.mulberry32(4242), R.makeRun(7));
  assert.strictEqual(a, b, '同一 rng 掉落一致');
});

test('金币：初始 0，GOLD_REWARD 逐战 35/60/70（v3.1 精英 55 → 60），addGold 不产生负数', () => {
  const run = R.makeRun(7);
  assert.strictEqual(run.gold, 0);
  assert.deepStrictEqual(R.GOLD_REWARD, [35, 60, 70]);
  assert.strictEqual(R.goldReward(0), 35);
  assert.strictEqual(R.goldReward(1), 60);
  assert.strictEqual(R.goldReward(2), 70);
  assert.strictEqual(R.goldReward(9), 70);
  assert.strictEqual(R.goldReward(-1), 35);
  assert.strictEqual(R.addGold(run, 35), 35);
  assert.strictEqual(R.addGold(run, -10), 35);
  assert.strictEqual(run.gold, 35);
});

test('rollShop：3 张不重复卡 + 按稀有度定价 + 1 件未拥有遗物，确定可复现', () => {
  const run = R.makeRun(7);
  const shop = R.rollShop(R.mulberry32(999), run, 0);
  assert.strictEqual(shop.cards.length, 3);
  assert.strictEqual(new Set(shop.cards.map((o) => o.id)).size, 3);
  shop.cards.forEach((o) => {
    assert.ok(R.CARDS[o.id] && ['common', 'uncommon', 'rare'].includes(o.rarity));
    assert.strictEqual(o.rarity, R.rarityOf(o.id));
    assert.strictEqual(o.price, R.SHOP_PRICES.card[o.rarity]);
    assert.strictEqual(o.sold, false);
  });
  assert.deepStrictEqual(R.SHOP_PRICES, { card: { common: 20, uncommon: 35, rare: 55 }, relic: 55, remove: 25 });
  assert.ok(shop.relic && R.RELICS[shop.relic.id]);
  assert.strictEqual(shop.relic.price, 55);
  assert.strictEqual(shop.relic.sold, false);
  assert.strictEqual(shop.removePrice, 25);
  assert.strictEqual(shop.removed, false);
  const again = R.rollShop(R.mulberry32(999), R.makeRun(7), 0);
  assert.deepStrictEqual(again, shop, '同 rng/同状态库存一致');
  // 拥有部分遗物后不会出现在商店里
  const owned = R.makeRun(7);
  Object.keys(R.RELICS).forEach((id) => { if (id !== 'blood_rose') R.addRelicToRun(owned, id); });
  const only = R.rollShop(R.mulberry32(55), owned, 1);
  assert.strictEqual(only.relic.id, 'blood_rose');
});

test('shopBuyCard：金币不足拒绝，购买扣款入牌组并售出，重复购买拒绝', () => {
  const run = R.makeRun(7);
  const shop = R.rollShop(R.mulberry32(999), run, 0);
  const offer = shop.cards[0];
  run.gold = offer.price - 1;
  const beforeDeck = run.deck.length;
  const poor = R.shopBuyCard(run, shop, 0);
  assert.deepStrictEqual(poor, { ok: false, reason: 'gold' });
  assert.strictEqual(run.gold, offer.price - 1);
  assert.strictEqual(run.deck.length, beforeDeck);
  assert.strictEqual(offer.sold, false);

  run.gold = offer.price + 10;
  const ok = R.shopBuyCard(run, shop, 0);
  assert.deepStrictEqual(ok, { ok: true, id: offer.id, price: offer.price });
  assert.strictEqual(run.gold, 10);
  assert.strictEqual(run.deck.length, beforeDeck + 1);
  assert.strictEqual(run.deck[run.deck.length - 1].id, offer.id);
  assert.strictEqual(offer.sold, true);
  const dup = R.shopBuyCard(run, shop, 0);
  assert.deepStrictEqual(dup, { ok: false, reason: 'sold' });
  assert.deepStrictEqual(R.shopBuyCard(run, shop, 99), { ok: false, reason: 'sold' });
});

test('shopBuyRelic：金币不足拒绝，购买扣款加遗物并售出，已拥有不扣款', () => {
  const run = R.makeRun(7);
  const shop = R.rollShop(R.mulberry32(999), run, 0);
  const rid = shop.relic.id;
  run.gold = 10;
  assert.deepStrictEqual(R.shopBuyRelic(run, shop), { ok: false, reason: 'gold' });
  assert.strictEqual(run.gold, 10);
  assert.deepStrictEqual(run.relics, []);
  run.gold = 60;
  const res = R.shopBuyRelic(run, shop);
  assert.deepStrictEqual(res, { ok: true, id: rid, price: 55 });
  assert.strictEqual(run.gold, 5);
  assert.deepStrictEqual(run.relics, [rid]);
  assert.strictEqual(shop.relic.sold, true);
  assert.deepStrictEqual(R.shopBuyRelic(run, shop), { ok: false, reason: 'sold' });

  // 已拥有该遗物（异常数据）：不扣款，直接标记售出
  const run2 = R.makeRun(7);
  R.addRelicToRun(run2, rid);
  const shop2 = R.rollShop(R.mulberry32(999), run2, 0);
  shop2.relic.id = rid; shop2.relic.sold = false;
  run2.gold = 100;
  assert.deepStrictEqual(R.shopBuyRelic(run2, shop2), { ok: false, reason: 'owned' });
  assert.strictEqual(run2.gold, 100);
  assert.strictEqual(shop2.relic.sold, true);
});

test('商店删牌：金币不足 / 每次限 1 次 / 至少保留 1 张 / 扣款移除', () => {
  const run = R.makeRun(7);
  const shop = R.rollShop(R.mulberry32(999), run, 0);
  const deckBefore = run.deck.length;
  const uid = run.deck[0].uid;
  run.gold = 24;   // v3.1：删牌 25 金
  assert.deepStrictEqual(R.shopRemoveCard(run, shop, uid), { ok: false, reason: 'gold' });
  assert.strictEqual(run.deck.length, deckBefore);
  run.gold = 25;
  const ok = R.shopRemoveCard(run, shop, uid);
  assert.deepStrictEqual(ok, { ok: true, uid: uid, id: 'zhanhun' });
  assert.strictEqual(run.gold, 0);
  assert.strictEqual(run.deck.length, deckBefore - 1);
  assert.ok(!run.deck.some((c) => c.uid === uid));
  assert.strictEqual(shop.removed, true);
  run.gold = 100;
  assert.deepStrictEqual(R.shopRemoveCard(run, shop, run.deck[0].uid), { ok: false, reason: 'used' });
  assert.strictEqual(run.gold, 100);

  // 只剩 1 张时不能删
  const solo = R.makeRun(7);
  solo.deck = [{ uid: 'only', id: 'zhanhun' }];
  solo.gold = 100;
  const shop3 = R.rollShop(R.mulberry32(1), solo, 0);
  assert.deepStrictEqual(R.shopRemoveCard(solo, shop3, 'only'), { ok: false, reason: 'card' });
  assert.strictEqual(solo.deck.length, 1);
  assert.strictEqual(solo.gold, 100);
  assert.strictEqual(R.removeCardFromRun(solo, 'missing'), null);
  assert.strictEqual(R.removeCardFromRun(null, 'x'), null);
});

test('upgradeCard：通用规则减费 / 强化数值，逐卡覆盖（card.up）优先，名称加 +，不改原卡且幂等', () => {
  const juesha = R.CARDS.juesha;   // v3.1：逐卡覆盖——升级不减费，伤害 18 → 24
  const up = R.upgradeCard(juesha);
  assert.strictEqual(up.name, '绝杀+');
  assert.strictEqual(up.cost, 2);
  assert.strictEqual(up.dmg, 24);
  assert.strictEqual(up.upgraded, true);
  assert.strictEqual(juesha.name, '绝杀');
  assert.strictEqual(juesha.cost, 2);
  assert.strictEqual(juesha.dmg, 18);
  assert.strictEqual(juesha.upgraded, undefined);

  assert.strictEqual(R.upgradeCard(R.CARDS.zhanhun).cost, 0);
  assert.strictEqual(R.upgradeCard(R.CARDS.zhanhun).dmg, 6);
  assert.strictEqual(R.upgradeCard(R.CARDS.heiyao).cost, 0);
  assert.strictEqual(R.upgradeCard(R.CARDS.heiyao).block, 7);

  // 0 费牌：噬魂之触 伤害 4→6（通用规则）；灵泉涌动 抽 2→3、灵魂汲取 → 抽 1（逐卡覆盖）；燃魂 抽 2→3
  assert.strictEqual(R.upgradeCard(R.CARDS.shihun).dmg, 6);
  assert.strictEqual(R.upgradeCard(R.CARDS.shihun).cost, 0);
  assert.strictEqual(R.upgradeCard(R.CARDS.lingquan).draw, 3);
  assert.strictEqual(R.upgradeCard(R.CARDS.linghun).draw, 1);
  assert.strictEqual(R.upgradeCard(R.CARDS.ranhun).draw, 3);
  // 其他逐卡覆盖
  assert.strictEqual(R.upgradeCard(R.CARDS.pofu).dmg, 13);
  assert.strictEqual(R.upgradeCard(R.CARDS.pofu).cost, 1);
  assert.strictEqual(R.upgradeCard(R.CARDS.poying).sunder, 6);
  assert.strictEqual(R.upgradeCard(R.CARDS.xueyan).cost, 2);   // 无覆盖：3 费 → 2 费

  // 幂等：对已升级卡再次升级不叠加
  const again = R.upgradeCard(up);
  assert.strictEqual(again.name, '绝杀+');
  assert.strictEqual(again.cost, 2);
  assert.strictEqual(again.dmg, 24);
});

test('effectiveCard / upgradeDeckCard：实例标记生效，已升级与未知 uid 返回 null', () => {
  const run = R.makeRun(7);
  const def = R.CARDS.anying; // 暗影重击 cost 2
  assert.strictEqual(R.effectiveCard(def, false), def);
  const eff = R.effectiveCard(def, true);
  assert.strictEqual(eff.name, '暗影重击+');
  assert.strictEqual(eff.cost, 1);
  assert.strictEqual(R.effectiveCard(null, true), null);
  const uid = run.deck[0].uid;
  const inst = R.upgradeDeckCard(run, uid);
  assert.strictEqual(inst.upgraded, true);
  assert.strictEqual(run.deck[0].upgraded, true);
  assert.strictEqual(R.effectiveCard(R.CARDS[run.deck[0].id], run.deck[0].upgraded).name, R.CARDS[run.deck[0].id].name + '+');
  assert.strictEqual(R.upgradeDeckCard(run, uid), null, '已升级不可重复');
  assert.strictEqual(R.campfireUpgrade(run, 'missing'), null);
  const inst2 = R.campfireUpgrade(run, run.deck[1].uid);
  assert.strictEqual(inst2.upgraded, true);
  assert.strictEqual(run.deck[0].upgraded, true);
});

test('campfireHeal：回复 25% 最大生命（v3.1，四舍五入），不超上限', () => {
  const run = R.makeRun(7);
  run.hp = 40;
  assert.strictEqual(R.CAMPFIRE_HEAL_RATIO, 0.25);
  assert.strictEqual(R.campfireHeal(run), 22);   // 88×0.25=22
  assert.strictEqual(run.hp, 62);
  run.hp = 80;
  assert.strictEqual(R.campfireHeal(run), 8);
  assert.strictEqual(run.hp, 88);
  assert.strictEqual(R.campfireHeal(run), 0);
  assert.strictEqual(run.hp, 88);
});

test('makeDeck：洗牌进战斗时保留实例 upgraded 标记（v1.1 回归）', () => {
  const run = R.makeRun(7);
  R.upgradeDeckCard(run, run.deck[0].uid);
  const shuffled = R.makeDeck(R.mulberry32(3), run.deck);
  assert.strictEqual(shuffled.length, run.deck.length);
  const up = shuffled.filter((c) => c.upgraded);
  assert.strictEqual(up.length, 1);
  assert.strictEqual(up[0].uid, run.deck[0].uid);
});

/* ===================== v1.2：遭遇表与强度缩放（P2-2）/ 文本事件（P2-6）/ 局内存档（P4-2） ===================== */

test('ENCOUNTERS：三层遭遇表（普通/精英/首领）派生 RUN_FLOORS，getEncounter 越界夹取', () => {
  assert.strictEqual(R.ENCOUNTERS.length, 3);
  assert.deepStrictEqual(R.RUN_FLOORS, ['hound', 'guard', 'molge']);
  assert.deepStrictEqual(R.getEncounter(0), { floor: 0, enemyId: 'hound', kind: 'normal', hpMult: 1, atkBonus: 0 });
  assert.strictEqual(R.getEncounter(1).enemyId, 'guard');
  assert.strictEqual(R.getEncounter(1).kind, 'elite');
  assert.strictEqual(R.getEncounter(2).enemyId, 'molge');
  assert.strictEqual(R.getEncounter(2).kind, 'boss');
  assert.strictEqual(R.getEncounter(99).enemyId, 'molge');
  assert.strictEqual(R.getEncounter(-3).enemyId, 'hound');
  assert.strictEqual(R.ASCENSION_MAX, 5);
});

test('scaleEnemy：ascension 0 与基础 ENEMIES 完全一致（HP / 攻击表），且不修改 ENEMIES 本体', () => {
  ['hound', 'guard', 'molge'].forEach((id) => {
    const base = R.ENEMIES[id];
    const s = R.scaleEnemy(id, { floor: R.RUN_FLOORS.indexOf(id), ascension: 0 });
    assert.strictEqual(s.maxHp, base.maxHp, id);
    assert.deepStrictEqual(s.intent.attack, base.intent.attack, id);
    assert.deepStrictEqual(s.scale, { enemyId: id, floor: R.RUN_FLOORS.indexOf(id), ascension: 0, hpMult: 1, atkBonus: 0, atkMult: 1, baseMaxHp: base.maxHp });
  });
  // 无 floor 参数时也按 1/0 缩放
  assert.strictEqual(R.scaleEnemy('hound').maxHp, 60);
  assert.strictEqual(R.scaleEnemy('hound').intent.attack[0], 14);
});

test('scaleEnemy：v3.1 进阶阶梯（每级只加一个压力源）；block 与 passive 不变', () => {
  // 骨犬（普通）A2：60×1.06=63.6→64；普通敌人 A2 不加攻
  const h2 = R.scaleEnemy('hound', { floor: 0, ascension: 2 });
  assert.strictEqual(h2.maxHp, 64);
  assert.deepStrictEqual(h2.intent.attack, [14, 18, 22]);
  assert.strictEqual(h2.phase2.strength, 3);
  assert.strictEqual(R.ENEMIES.hound.maxHp, 60, '不污染 ENEMIES 本体');
  assert.deepStrictEqual(R.ENEMIES.hound.intent.attack, [14, 18, 22]);
  // A3 起全敌 +1 攻：骨犬 [15,19,23]；A4 生命 +10%（60×1.10=66）；A5 生命 +12%（60×1.12=67.2→67）
  assert.deepStrictEqual(R.scaleEnemy('hound', { floor: 0, ascension: 3 }).intent.attack, [15, 19, 23]);
  assert.deepStrictEqual(R.scaleEnemy('hound', { floor: 0, ascension: 4 }).intent.attack, [15, 19, 23]);
  assert.strictEqual(R.scaleEnemy('hound', { floor: 0, ascension: 4 }).maxHp, 66);
  assert.strictEqual(R.scaleEnemy('hound', { floor: 0, ascension: 5 }).maxHp, 67);
  // 幽铠守卫（精英）A2：80×1.06=84.8→85；劈砍 [11,13,15]+1=[12,14,16]；护甲不变；荆棘被动 1 保留
  const g2 = R.scaleEnemy('guard', { floor: 1, ascension: 2 });
  assert.strictEqual(g2.maxHp, 85);
  assert.deepStrictEqual(g2.intent.attack, [12, 14, 16]);
  assert.deepStrictEqual(g2.intent.block, [10, 12, 14]);
  assert.strictEqual(g2.passive.thorns, 1);
  // 骸骨魔王（首领）A5：168×1.12=188.16→188；攻击表 +2（全敌 +1 + 首领再 +1）
  const m5 = R.scaleEnemy('molge', { floor: 2, ascension: 5 });
  assert.strictEqual(m5.maxHp, 188);
  assert.deepStrictEqual(m5.intent.attack, R.ENEMIES.molge.intent.attack.map((v) => v + 2));
  // 越界 ascension 夹到 0..ASCENSION_MAX（A5 为上限：60×1.12=67）
  assert.strictEqual(R.scaleEnemy('hound', { floor: 0, ascension: 99 }).maxHp, 67);
  assert.strictEqual(R.scaleEnemy('hound', { floor: 0, ascension: -4 }).maxHp, 60);
});

test('scaleEnemy / createState：遭遇表 hpMult / atkBonus 生效，缩放后的敌人进入战斗状态', () => {
  // 表驱动缩放：临时改 encounter 行（改完还原）
  const enc = R.getEncounter(0);
  const oldMult = enc.hpMult, oldBonus = enc.atkBonus;
  enc.hpMult = 1.5; enc.atkBonus = 3;
  const h = R.scaleEnemy('hound', { floor: 0, ascension: 1 });
  // 60 × 1.5 × 1.05 = 94.5 → 95；攻击 [14,18,22] + 3（遭遇表）+ 0（A1 普通敌人不加攻）= [17,21,25]
  assert.strictEqual(h.maxHp, 95);
  assert.deepStrictEqual(h.intent.attack, [17, 21, 25]);
  enc.hpMult = oldMult; enc.atkBonus = oldBonus;
  // createState 第三参：用缩放后的定义建战斗状态
  const s = R.createState(R.DEFAULT_CONFIG, 'hound', R.scaleEnemy('hound', { floor: 0, ascension: 2 }));
  assert.strictEqual(s.enemy.maxHp, 64);
  assert.strictEqual(s.enemy.hp, 64);
  // 意图基数也走缩放后的配置
  const first = R.nextIntent(R.scaleEnemy('hound', { floor: 0, ascension: 2 }).intent, 0, 0);
  assert.strictEqual(first.intent.value, 14);
  assert.strictEqual(first.intent.type, 'attack');
});

test('makeRun：ascension 写入并夹在 0..ASCENSION_MAX，默认 0', () => {
  assert.strictEqual(R.makeRun(9).ascension, 0);
  assert.strictEqual(R.makeRun(9, 'knight', 3).ascension, 3);
  assert.strictEqual(R.makeRun(9, 'knight', 99).ascension, 5);
  assert.strictEqual(R.makeRun(9, 'knight', -2).ascension, 0);
});

test('rollEvent：5 个文本事件表（v3.0 新增潮汐集市），旧 4 事件按 rng 确定抽取且覆盖全部旧事件', () => {
  const ids = Object.keys(R.EVENTS);
  assert.strictEqual(ids.length, 5);
  assert.ok(R.EVENTS.blood_altar && R.EVENTS.gamble_chest && R.EVENTS.ember_shrine && R.EVENTS.healing_spring && R.EVENTS.tide_market);
  assert.strictEqual(R.rollEvent(R.mulberry32(123)), R.rollEvent(R.mulberry32(123)));
  const seen = new Set();
  for (let s = 1; s <= 200; s++) {
    const id = R.rollEvent(R.mulberry32(s));
    assert.ok(ids.includes(id), id);
    seen.add(id);
  }
  assert.strictEqual(seen.size, 4, '无章节时保持旧 4 事件池');
  const seen3 = new Set();
  for (let s = 1; s <= 300; s++) seen3.add(R.rollEvent(R.mulberry32(s), 3));
  assert.strictEqual(seen3.size, 5, '第三幕事件池覆盖 5 个事件');
  // 每个事件至少 2 个选项，且必有一个离开选项
  ids.forEach((id) => {
    const ev = R.EVENTS[id];
    assert.ok(ev.name && ev.glyph && ev.text);
    assert.ok(ev.options.length >= 2);
    assert.ok(ev.options.some((o) => o.effect === 'none'), id);
  });
});

test('事件：血契石坛（扣 8 血换随机稀有卡；血量 ≤8 拒绝；离开无变化）', () => {
  const run = R.makeRun(7);
  run.hp = 20;
  const deckBefore = run.deck.length;
  assert.strictEqual(R.canEventOption(run, 'blood_altar', 'offer'), true);
  const r = R.applyEventOption(run, 'blood_altar', 'offer', () => 0);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(run.hp, 12);
  assert.strictEqual(r.hp, -8);
  assert.ok(['pofu', 'juesha'].includes(r.card));
  assert.strictEqual(run.deck.length, deckBefore + 1);
  assert.strictEqual(run.deck[run.deck.length - 1].id, r.card);
  assert.ok(r.text.indexOf(R.CARDS[r.card].name) >= 0);

  const low = R.makeRun(7); low.hp = 8;
  assert.strictEqual(R.canEventOption(low, 'blood_altar', 'offer'), false);
  assert.deepStrictEqual(R.applyEventOption(low, 'blood_altar', 'offer', () => 0), { ok: false, reason: 'hp' });
  assert.strictEqual(low.hp, 8);
  assert.strictEqual(low.deck.length, 24);

  const leave = R.applyEventOption(low, 'blood_altar', 'leave');
  assert.strictEqual(leave.ok, true);
  assert.strictEqual(low.hp, 8);
  assert.strictEqual(low.gold, 0);
  assert.strictEqual(low.deck.length, 24);
});

test('事件：赌徒的匣子（押 20 金：赢则得遗物 / 输只拿回 5 金；金币不足拒绝；全遗物折 40 金）', () => {
  const poor = R.makeRun(7); poor.gold = 19;
  assert.strictEqual(R.canEventOption(poor, 'gamble_chest', 'bet'), false);
  assert.deepStrictEqual(R.applyEventOption(poor, 'gamble_chest', 'bet', () => 0), { ok: false, reason: 'gold' });
  assert.strictEqual(poor.gold, 19);

  // 赢：第一次 rng 0.1 < 0.5，第二次用于 rollRelicDrop → 取第一件未拥有遗物
  const win = R.makeRun(7); win.gold = 20;
  const seq = [0.1, 0];
  const rw = R.applyEventOption(win, 'gamble_chest', 'bet', () => seq.shift());
  assert.strictEqual(rw.ok, true);
  assert.ok(rw.relic && R.RELICS[rw.relic]);
  assert.strictEqual(win.gold, 0);
  assert.deepStrictEqual(win.relics, [rw.relic]);
  assert.strictEqual(rw.gold, -20);

  // 输：0.9 >= 0.5 → 金币 20-20+5=5，无遗物
  const lose = R.makeRun(7); lose.gold = 25;
  const rl = R.applyEventOption(lose, 'gamble_chest', 'bet', () => 0.9);
  assert.strictEqual(rl.ok, true);
  assert.strictEqual(lose.gold, 10);
  assert.deepStrictEqual(lose.relics, []);
  assert.strictEqual(rl.relic, null);
  assert.strictEqual(rl.gold, -15);

  // 已集齐全部遗物时赢局改返 40 金：20-20+40=40
  const all = R.makeRun(7); all.gold = 20;
  Object.keys(R.RELICS).forEach((id) => R.addRelicToRun(all, id));
  const seq2 = [0.1, 0];
  const ra = R.applyEventOption(all, 'gamble_chest', 'bet', () => seq2.shift());
  assert.strictEqual(ra.ok, true);
  assert.strictEqual(ra.relic, null);
  assert.strictEqual(all.gold, 40);
  assert.strictEqual(all.relics.length, Object.keys(R.RELICS).length);
});

test('事件：余烬圣坛（白得未拥有遗物；集齐后改 +30 金）与幽泉（+15 生命不超上限）', () => {
  const run = R.makeRun(7);
  const rr = R.applyEventOption(run, 'ember_shrine', 'pray', () => 0);
  assert.strictEqual(rr.ok, true);
  assert.ok(rr.relic && run.relics.length === 1 && run.relics[0] === rr.relic);
  assert.ok(rr.text.indexOf(R.RELICS[rr.relic].name) >= 0);

  const full = R.makeRun(7);
  Object.keys(R.RELICS).forEach((id) => R.addRelicToRun(full, id));
  const rf = R.applyEventOption(full, 'ember_shrine', 'pray', () => 0);
  assert.strictEqual(rf.ok, true);
  assert.strictEqual(rf.relic, null);
  assert.strictEqual(full.gold, 30);
  assert.strictEqual(full.relics.length, Object.keys(R.RELICS).length);

  const s = R.makeRun(7); s.hp = 50;
  const rh = R.applyEventOption(s, 'healing_spring', 'drink');
  assert.strictEqual(rh.ok, true);
  assert.strictEqual(rh.hp, 15);
  assert.strictEqual(s.hp, 65);
  s.hp = 78;
  const rh2 = R.applyEventOption(s, 'healing_spring', 'drink');
  assert.strictEqual(rh2.hp, 10);
  assert.strictEqual(s.hp, 88);
  // 非法事件 / 选项
  assert.deepStrictEqual(R.applyEventOption(s, 'nope', 'drink'), { ok: false, reason: 'invalid' });
  assert.deepStrictEqual(R.applyEventOption(s, 'healing_spring', 'nope'), { ok: false, reason: 'invalid' });
  assert.deepStrictEqual(R.applyEventOption(null, 'healing_spring', 'drink'), { ok: false, reason: 'invalid' });
});

test('normalizeRun：完整保留合法字段（含升级牌 / 金币 / 遗物 / 统计 / 进阶），夹取越界值', () => {
  const run = R.makeRun(12345, 'knight', 2);
  R.addCardToRun(run, 'juesha');
  R.upgradeDeckCard(run, run.deck[0].uid);
  R.addRelicToRun(run, 'war_fang');
  run.floor = 1; run.hp = 50; run.gold = 90;
  run.battlesWon = 1; run.stats = { turns: 4, dmgDealt: 88, maxHit: 20, maxScorchDetonate: 0, maxEmberShield: 0 };
  const n = R.normalizeRun(run);
  assert.deepStrictEqual(n, run);

  // 越界/垃圾值回落
  const dirty = JSON.parse(JSON.stringify(run));
  dirty.hp = 999; dirty.maxHp = 78; dirty.floor = 9; dirty.gold = -5; dirty.ascension = 99;
  dirty.relics = ['war_fang', 'war_fang', 'not_a_relic', 123];
  dirty.deck.push({ uid: 'bad1', id: 'not_a_card' }, null, 'oops');
  dirty.stats = { turns: -1, dmgDealt: 'x', maxHit: 12.9 };
  const d = R.normalizeRun(dirty);
  assert.strictEqual(d.hp, 78);
  assert.strictEqual(d.floor, R.MAP_ROWS - 1);
  assert.strictEqual(d.gold, 0);
  assert.strictEqual(d.ascension, 5);
  assert.deepStrictEqual(d.relics, ['war_fang']);
  assert.strictEqual(d.deck.length, 25);
  assert.strictEqual(d.stats.turns, 0);
  assert.strictEqual(d.stats.dmgDealt, 0);
  assert.strictEqual(d.stats.maxHit, 12);
  assert.ok(d.deck.some((c) => c.upgraded === true));

  // 不可救 → null
  assert.strictEqual(R.normalizeRun(null), null);
  assert.strictEqual(R.normalizeRun({}), null);
  assert.strictEqual(R.normalizeRun({ deck: [] }), null);
  assert.strictEqual(R.normalizeRun({ deck: [{ uid: 'x', id: 'nope' }] }), null);
  assert.strictEqual(R.normalizeRun('str'), null);
  // 缺 uid 的牌补 uid，重复 uid 去重
  const fix = R.normalizeRun({ deck: [{ id: 'zhanhun' }, { uid: 'a', id: 'zhanhun' }, { uid: 'a', id: 'heiyan' }] });
  assert.strictEqual(fix.deck.length, 2);
  assert.ok(fix.deck[0].uid && fix.deck[0].uid !== 'a');
  assert.strictEqual(fix.deck[1].uid, 'a');
});

test('makeSave / normalizeSave：schemaVersion=2 往返一致；版本不符或损坏返回 null 丢弃', () => {
  const run = R.makeRun(555, 'knight', 1);
  run.floor = 1; run.hp = 40; run.gold = 60;
  R.addRelicToRun(run, 'swift_feather');
  R.addPotionToRun(run, 'fire_flask');
  const rec = R.updateRecords(R.emptyRecords(), 'win', { turns: 9, dmgDealt: 120, maxHit: 30 }).records;
  const sv = R.makeSave(run, {
    savedAt: 1700000000000,
    settings: { preset: 'B', sfxVol: 0.5, bgmVol: 0.6, ambVol: 0.4, muted: true, anim: 'lite' },
    records: rec,
    unlocks: { extra: true }
  });
  assert.strictEqual(R.SAVE_VERSION, 2);
  assert.strictEqual(sv.schemaVersion, 2);
  assert.strictEqual(sv.savedAt, 1700000000000);
  assert.deepStrictEqual(sv.run, R.normalizeRun(run));
  const v26Defaults = { themeId: 'gothic', fontScale: 100, highContrast: false, visualPreset: 'full', ambience: true, fxLowHp: true, fxLethal: true, fxVignette: true, fxFlash: true, themeTransition: true, keys: Object.assign({}, R.DEFAULT_KEYS) };
  assert.deepStrictEqual(sv.settings, { preset: 'B', sfxVol: 0.5, bgmVol: 0.6, ambVol: 0.4, muted: true, anim: 'lite', lang: 'zh', colorblind: false, uiScale: 1, mergeDmg: true, confirmReward: true, lastSeenVersion: '', textSpeed: 'normal', skipReadStory: false, ...v26Defaults });
  assert.strictEqual(sv.records.wins, 1);
  assert.deepStrictEqual(sv.unlocks, { extra: true });

  // JSON 往返 + 再清洗 → 完全一致
  const round = R.normalizeSave(JSON.parse(JSON.stringify(sv)));
  assert.deepStrictEqual(round, sv);

  // 缺省 extra：savedAt 为当前时间（正数），settings / records 回落默认
  const bare = R.makeSave(run);
  assert.ok(bare.savedAt > 0);
  assert.deepStrictEqual(bare.settings, { preset: 'A', sfxVol: 0.9, bgmVol: 0.8, ambVol: 0.55, muted: false, anim: 'full', lang: 'zh', colorblind: false, uiScale: 1, mergeDmg: true, confirmReward: true, lastSeenVersion: '', textSpeed: 'normal', skipReadStory: false, ...v26Defaults });
  assert.deepStrictEqual(bare.records, R.emptyRecords());
  assert.deepStrictEqual(bare.unlocks, {});

  // 版本不符 / 结构损坏 / run 不可救 → null
  assert.strictEqual(R.normalizeSave(null), null);
  assert.strictEqual(R.normalizeSave({}), null);
  assert.strictEqual(R.normalizeSave(Object.assign({}, sv, { schemaVersion: 1 })), null);
  assert.strictEqual(R.normalizeSave(Object.assign({}, sv, { schemaVersion: 3 })), null);
  assert.strictEqual(R.normalizeSave(Object.assign({}, sv, { schemaVersion: '2' })), null);
  assert.strictEqual(R.normalizeSave(Object.assign({}, sv, { run: { deck: [] } })), null);
  assert.strictEqual(R.normalizeSave({ schemaVersion: 2 }), null);
  assert.strictEqual(R.makeSave(null), null);
  assert.strictEqual(R.makeSave({ deck: [] }), null);
  // 非法 settings 回落默认并夹取音量；anim 非法回落 full
  const s2 = R.normalizeSave(Object.assign({}, sv, { settings: { preset: 'Z', sfxVol: 99, bgmVol: -1, ambVol: 'x', muted: 1, anim: 'warp' } }));
  assert.deepStrictEqual(s2.settings, { preset: 'A', sfxVol: 2, bgmVol: 0, ambVol: 0.55, muted: true, anim: 'full', lang: 'zh', colorblind: false, uiScale: 1, mergeDmg: true, confirmReward: true, lastSeenVersion: '', textSpeed: 'normal', skipReadStory: false, ...v26Defaults });
  // savedAt 非正数 / 非数字 → 0
  assert.strictEqual(R.normalizeSave(Object.assign({}, sv, { savedAt: 'x' })).savedAt, 0);
});

/* ===================== v1.3：P2-7 解锁 / P3-1 分支地图 / 药水与首领遗物 / settings.anim ===================== */

test('P2-7 解锁：进阶 N 需 N 胜；标准 0 始终可选；越界夹取', () => {
  assert.strictEqual(R.ascensionUnlockWins(0), 0);
  assert.strictEqual(R.ascensionUnlockWins(3), 3);
  assert.strictEqual(R.ascensionUnlockWins(99), R.ASCENSION_MAX);
  assert.strictEqual(R.unlockedAscension(0), 0);
  assert.strictEqual(R.unlockedAscension(2), 2);
  assert.strictEqual(R.unlockedAscension(8), R.ASCENSION_MAX);
  assert.strictEqual(R.unlockedAscension(-3), 0);
  assert.strictEqual(R.isAscensionUnlocked(0, 0), true);
  assert.strictEqual(R.isAscensionUnlocked(0, 1), false);
  assert.strictEqual(R.isAscensionUnlocked(2, 2), true);
  assert.strictEqual(R.isAscensionUnlocked(2, 3), false);
  assert.strictEqual(R.isAscensionUnlocked(5, 5), true);
  assert.strictEqual(R.isAscensionUnlocked(99, 6), false);
  assert.strictEqual(R.isAscensionUnlocked(1, -1), false);
});

test('P3-1 genMap：7 层 17 节点、起点骨犬 / 首领魔王、行类型与连线约束、同种子可复现', () => {
  const map = R.genMap(12345, 1);
  assert.strictEqual(map.rows.length, R.MAP_ROWS);
  assert.strictEqual(map.nodes.length, 17);
  assert.strictEqual(map.rows[0].length, 1);
  assert.strictEqual(map.rows[0][0].kind, 'battle');
  assert.strictEqual(map.rows[0][0].enemyId, 'hound');
  assert.strictEqual(map.rows[R.MAP_ROWS - 1].length, 1);
  assert.strictEqual(map.rows[R.MAP_ROWS - 1][0].kind, 'boss');
  assert.strictEqual(map.rows[R.MAP_ROWS - 1][0].enemyId, 'molge');
  // 第 1/5 层 3 个节点分别含 商店 / 篝火 / 奇遇
  [1, 5].forEach((r) => {
    assert.deepStrictEqual(map.rows[r].map((n) => n.kind).sort(), ['camp', 'event', 'shop']);
  });
  // 每层 3 个节点且覆盖战斗/精英/其它
  [2, 3, 4].forEach((r) => assert.strictEqual(map.rows[r].length, 3));
  assert.ok(map.nodes.some((n) => n.kind === 'elite' && n.enemyId === 'guard'));
  // 连线只去下一层且列差 ≤ 1（单节点层连全部）
  map.nodes.forEach((n) => {
    if (n.kind !== 'boss') assert.ok(n.next.length >= 1, n.id + ' 至少有出边');
    else assert.deepStrictEqual(n.next, []);
    n.next.forEach((id) => {
      const t = R.getMapNode(map, id);
      assert.ok(t, '边指向存在的节点');
      assert.strictEqual(t.row, n.row + 1);
      if (map.rows[n.row].length > 1 && map.rows[t.row].length > 1) assert.ok(Math.abs(t.col - n.col) <= 1);
    });
  });
  // 起点可达全部节点；全部节点可到首领
  const seen = new Set([map.startId]);
  const q = [R.getMapNode(map, map.startId)];
  while (q.length) {
    const n = q.shift();
    n.next.forEach((id) => { if (!seen.has(id)) { seen.add(id); q.push(R.getMapNode(map, id)); } });
  }
  assert.strictEqual(seen.size, map.nodes.length, '起点可达所有节点');
  const rev = {};
  map.nodes.forEach((n) => n.next.forEach((id) => { (rev[id] = rev[id] || []).push(n.id); }));
  const canReachBoss = new Set([map.bossId]);
  const q2 = [map.bossId];
  while (q2.length) {
    const id = q2.shift();
    (rev[id] || []).forEach((p) => { if (!canReachBoss.has(p)) { canReachBoss.add(p); q2.push(p); } });
  }
  assert.strictEqual(canReachBoss.size, map.nodes.length, '所有节点都能走到首领');
  // 同种子完全一致；不同种子布局不同
  assert.deepStrictEqual(R.genMap(12345, 1), map);
  const other = R.genMap(777, 1);
  const sig = (m) => m.rows.map((r) => r.map((n) => n.kind).join(',')).join('|');
  assert.notStrictEqual(sig(other), sig(map));
});

test('P3-1 地图节点：遭遇 / 金币 / 可达节点 / 显式 hpMult·atkBonus 缩放', () => {
  const map = R.genMap(12345, 1);
  const run = R.makeRun(12345);
  assert.deepStrictEqual(run.potions, []);
  assert.strictEqual(run.mapPos, null);
  assert.deepStrictEqual(run.mapPath, []);
  assert.deepStrictEqual(R.reachableMapNodes(map, run).map((n) => n.id), ['r0c1']);
  // 完成后 → 第 1 层 3 个节点
  run.mapPos = 'r0c1'; run.mapPath.push('r0c1'); run.floor = 0;
  const r1 = R.reachableMapNodes(map, run);
  assert.deepStrictEqual(r1.map((n) => n.kind).sort(), ['camp', 'event', 'shop']);
  // 走到第 2 层精英节点
  run.mapPos = 'r2c2'; run.floor = 2;
  const eliteNode = R.getMapNode(map, 'r2c2');
  assert.strictEqual(eliteNode.kind, 'elite');
  assert.strictEqual(eliteNode.enemyId, 'guard');
  assert.strictEqual(R.mapNodeGold(eliteNode), 60);   // v3.1：精英 55 → 60
  assert.strictEqual(R.mapNodeGold(R.getMapNode(map, 'r0c1')), 35);
  assert.strictEqual(R.mapNodeGold(R.getMapNode(map, 'r6c1')), 70);
  assert.strictEqual(R.runEnemyId(run), 'guard');
  assert.strictEqual(R.isFinalFloor(run), false);
  run.mapPos = 'r6c1';
  assert.strictEqual(R.isFinalFloor(run), true);
  assert.strictEqual(R.runEnemyId(run), 'molge');
  assert.strictEqual(R.mapNodeEncounter(R.getMapNode(map, 'r2c0')).enemyId, 'hound');
  // 第 2 层骨犬 hpMult 1.2 → 72 HP；显式 atkBonus 覆盖遭遇表
  const h = R.scaleEnemy('hound', { floor: 0, ascension: 0, hpMult: 1.2, atkBonus: 0 });
  assert.strictEqual(h.maxHp, 72);
  assert.deepStrictEqual(h.intent.attack, [14, 18, 22]);
  const h4 = R.scaleEnemy('hound', { floor: 0, ascension: 0, hpMult: 1.45, atkBonus: 1 });
  assert.strictEqual(h4.maxHp, 87);
  assert.deepStrictEqual(h4.intent.attack, [15, 19, 23]);
  // 节点缩放 + 进阶叠加：精英守卫 1.1 倍 + 进阶 2 → round(80*1.1*1.06)=93；攻击 11+1=12（v3.1）
  const g = R.scaleEnemy('guard', { floor: 1, ascension: 2, hpMult: 1.1, atkBonus: 0 });
  assert.strictEqual(g.maxHp, 93);
  assert.strictEqual(g.intent.attack[0], 12);
  assert.strictEqual(g.intent.block[0], 10);
  assert.strictEqual(R.ENEMIES.guard.maxHp, 80, '不污染基础表');
});

test('药水：入栏上限 3、未知拒绝、四种效果、消耗与非法下标', () => {
  const run = R.makeRun(7);
  assert.strictEqual(R.addPotionToRun(run, 'nope'), false);
  assert.strictEqual(R.addPotionToRun(run, 'fire_flask'), true);
  assert.strictEqual(R.addPotionToRun(run, 'heal_brew'), true);
  assert.strictEqual(R.addPotionToRun(run, 'swift_tonic'), true);
  assert.strictEqual(R.addPotionToRun(run, 'iron_skin'), false, '满 3 格拒绝');
  assert.deepStrictEqual(run.potions, ['fire_flask', 'heal_brew', 'swift_tonic']);
  const s = R.createState();
  s.enemy.hp = 60; s.enemy.maxHp = 60; s.enemy.block = 5;
  const dmg = R.usePotion(run, s, 0);
  assert.strictEqual(dmg.ok, true);
  assert.strictEqual(dmg.absorbed, 5);
  assert.strictEqual(dmg.dmg, 7);
  assert.strictEqual(s.enemy.hp, 53);
  assert.deepStrictEqual(run.potions, ['heal_brew', 'swift_tonic']);
  // 治疗：不超上限
  s.player.hp = 70;
  const heal = R.usePotion(run, s, 0);
  assert.strictEqual(heal.ok, true);
  assert.strictEqual(s.player.hp, 78);
  assert.strictEqual(heal.healed, 8);
  // 能量 +2
  const en = R.usePotion(run, s, 0);
  assert.strictEqual(en.ok, true);
  assert.strictEqual(s.energy, 5);
  assert.deepStrictEqual(run.potions, []);
  assert.deepStrictEqual(R.usePotion(run, s, 0), { ok: false, reason: 'invalid' });
  // 护甲
  R.addPotionToRun(run, 'iron_skin');
  const blk = R.usePotion(run, s, 0);
  assert.strictEqual(blk.ok, true);
  assert.strictEqual(s.player.block, 10);
  // 伤害可击杀
  R.addPotionToRun(run, 'fire_flask');
  s.enemy.hp = 10; s.enemy.block = 0;
  const kill = R.usePotion(run, s, 0);
  assert.strictEqual(kill.ok, true);
  assert.strictEqual(kill.died, true);
  assert.strictEqual(s.enemy.hp, 0);
  // 非法输入
  assert.deepStrictEqual(R.usePotion(null, s, 0), { ok: false, reason: 'invalid' });
  assert.deepStrictEqual(R.usePotion(run, null, 0), { ok: false, reason: 'invalid' });
});

test('药水掉落：确定性、概率命中/落空、栏满返回 null', () => {
  const run = R.makeRun(7);
  const a = R.rollPotionDrop(R.mulberry32(123), run, 'normal');
  const b = R.rollPotionDrop(R.mulberry32(123), run, 'normal');
  assert.strictEqual(a, b);
  // 扫描 200 个种子：结果要么 null 要么合法药水
  let drops = 0;
  for (let i = 1; i <= 200; i++) {
    const d = R.rollPotionDrop(R.mulberry32(i), run, 'normal');
    if (d) { assert.ok(R.POTIONS[d]); drops++; }
  }
  assert.ok(drops > 20 && drops < 160, '普通掉落约 35%');
  // 精英概率更高
  let eliteDrops = 0;
  for (let i = 1; i <= 200; i++) if (R.rollPotionDrop(R.mulberry32(i), run, 'elite')) eliteDrops++;
  assert.ok(eliteDrops > drops, '精英掉落率高于普通');
  // 栏满不掉
  const full = R.makeRun(7);
  full.potions = ['fire_flask', 'heal_brew', 'iron_skin'];
  for (let i = 1; i <= 50; i++) assert.strictEqual(R.rollPotionDrop(R.mulberry32(i), full, 'elite'), null);
});

test('首领遗物：4 件候选、未拥有过滤、加入遗物、钩子数值', () => {
  assert.deepStrictEqual(Object.keys(R.BOSS_RELICS).sort(), ['ashen_heart', 'blood_chalice', 'sunless_crown', 'titan_grip']);
  const run = R.makeRun(7);
  const ch = R.rollBossRelicChoices(null, run);
  assert.strictEqual(ch.length, 3);
  assert.deepStrictEqual(ch.slice().sort(), ['ashen_heart', 'blood_chalice', 'titan_grip']);
  // 普通遗物掉落池不包含首领遗物
  for (let i = 1; i <= 60; i++) {
    const d = R.rollRelicDrop(R.mulberry32(i), run);
    assert.ok(d === null || R.RELICS[d], 'rollRelicDrop 只掉普通遗物');
  }
  // 加入与去重
  assert.strictEqual(R.addRelicToRun(run, 'ashen_heart'), true);
  assert.strictEqual(R.addRelicToRun(run, 'ashen_heart'), false);
  assert.strictEqual(R.getRelic('ashen_heart').boss, true);
  assert.strictEqual(R.relicPerTurnEnergy(run), 1);
  assert.strictEqual(R.relicStartSelfDamage(run), 4);
  assert.strictEqual(R.rollBossRelicChoices(null, run).length, 3, '4 件候选仍未拥有 3 件，第三幕章节参数下可选残冕');
  // 泰坦之握 / 血契圣杯
  const r2 = R.makeRun(7);
  R.addRelicToRun(r2, 'titan_grip');
  R.addRelicToRun(r2, 'blood_chalice');
  R.addRelicToRun(r2, 'war_fang');
  assert.strictEqual(R.relicDrawPenalty(r2), 1);
  assert.strictEqual(R.relicFirstAttackBonus(r2), 2 + 5, '战牙 +2 与泰坦之握 +5（v3.1）叠加');
  assert.strictEqual(R.relicStartStrength(r2), 3);   // v3.1：血契圣杯力量 2 → 3
  assert.strictEqual(R.relicNoRestHeal(r2), false);   // v3.1：改为篝火休息回复减半
  assert.strictEqual(R.relicCampHealMult(r2), 0.5);
  // 全部拥有 → 空候选
  const r3 = R.makeRun(7);
  Object.keys(R.BOSS_RELICS).forEach((id) => R.addRelicToRun(r3, id));
  assert.deepStrictEqual(R.rollBossRelicChoices(null, r3), []);
  // 普通遗物钩子不受影响
  assert.strictEqual(R.relicStartBlock(r2), 0);
});

test('normalizeRun：保留 potions / mapPos / mapPath 与首领遗物，并清洗非法值', () => {
  const run = R.makeRun(12345, 'knight', 2);
  run.mapPos = 'r1c0'; run.mapPath = ['r0c1']; run.floor = 1;
  run.potions = ['fire_flask', 'heal_brew'];
  run.relics = ['ashen_heart', 'war_fang'];
  const n = R.normalizeRun(run);
  assert.deepStrictEqual(n, run);
  assert.strictEqual(n.floor, 1);
  // 非法 potions / mapPos / mapPath
  const dirty = JSON.parse(JSON.stringify(run));
  dirty.potions = ['fire_flask', 'nope', 'fire_flask', 'heal_brew', 'iron_skin', 'swift_tonic'];
  dirty.mapPos = 'r99c9';
  dirty.mapPath = ['r0c1', 'bad', 'r0c1', 12];
  dirty.floor = 99;
  dirty.relics = ['ashen_heart', 'nope', 'ashen_heart'];
  const d = R.normalizeRun(dirty);
  assert.deepStrictEqual(d.potions, ['fire_flask', 'fire_flask', 'heal_brew'], '过滤非法并截到 3 瓶（允许重复）');
  assert.strictEqual(d.mapPos, null);
  assert.deepStrictEqual(d.mapPath, ['r0c1']);
  assert.strictEqual(d.floor, R.MAP_ROWS - 1, 'mapPos 无效时 floor 夹到末层');
  assert.deepStrictEqual(d.relics, ['ashen_heart']);
  // mapPos 合法时 floor 以节点所在层为准
  const fix = JSON.parse(JSON.stringify(run));
  fix.floor = 0; fix.mapPos = 'r2c2';
  assert.strictEqual(R.normalizeRun(fix).floor, 2);
  // 旧档缺字段 → 默认空
  const bare = R.normalizeRun({ deck: [{ uid: 'a', id: 'zhanhun' }] });
  assert.strictEqual(bare.mapPos, null);
  assert.deepStrictEqual(bare.mapPath, []);
  assert.deepStrictEqual(bare.potions, []);
});

test('v1.7 R6 normalizeSettings：lang / colorblind / uiScale 默认值与非法回落', () => {
  const d = R.normalizeSettings();
  assert.strictEqual(d.lang, 'zh');
  assert.strictEqual(d.colorblind, false);
  assert.strictEqual(d.uiScale, 1);
  const en = R.normalizeSettings({ lang: 'en', colorblind: true, uiScale: 1.15 });
  assert.strictEqual(en.lang, 'en');
  assert.strictEqual(en.colorblind, true);
  assert.strictEqual(en.uiScale, 1.15);
  assert.strictEqual(R.normalizeSettings({ uiScale: 0.85 }).uiScale, 0.85);
  assert.strictEqual(R.normalizeSettings({ uiScale: 2 }).uiScale, 1);
  assert.strictEqual(R.normalizeSettings({ uiScale: '1.15' }).uiScale, 1);
  assert.strictEqual(R.normalizeSettings({ lang: 'fr' }).lang, 'zh');
  assert.deepStrictEqual(R.UI_SCALES, [0.85, 1, 1.15]);
});

test('normalizeSettings：anim 默认 full，保留 lite/off，非法回落 full', () => {
  assert.strictEqual(R.normalizeSettings().anim, 'full');
  assert.strictEqual(R.normalizeSettings({ anim: 'lite' }).anim, 'lite');
  assert.strictEqual(R.normalizeSettings({ anim: 'off' }).anim, 'off');
  assert.strictEqual(R.normalizeSettings({ anim: 'slow' }).anim, 'full');
  assert.strictEqual(R.normalizeSettings({ anim: 1 }).anim, 'full');
});

/* ---------------- v1.4：多角色 / 意图池 AI / 每日挑战 ---------------- */
test('P3-2 多角色：4 名角色各自生命 / 初始牌组 / 被动；knight 仍为默认且与原 24 张牌组一致', () => {
  assert.deepStrictEqual(Object.keys(R.CHARACTERS), ['knight', 'pyromancer', 'bonewalker', 'ash_wanderer']);
  const k = R.makeRun(12345);
  assert.strictEqual(k.charId, 'knight');
  assert.strictEqual(k.maxHp, 88);
  assert.strictEqual(k.deck.length, 24);
  assert.deepStrictEqual(k.deck.map(d => d.id), R.DECK);
  const p = R.makeRun(12345, 'pyromancer');
  assert.strictEqual(p.charId, 'pyromancer');
  assert.strictEqual(p.maxHp, 84);
  assert.strictEqual(p.hp, 84);
  assert.strictEqual(p.deck.length, 24);
  assert.ok(p.deck.some(d => d.id === 'yuhuo') && p.deck.some(d => d.id === 'huijin'), '灰烬法师牌组含灼烧牌');
  const b = R.makeRun(12345, 'bonewalker');
  assert.strictEqual(b.maxHp, 63);
  assert.strictEqual(b.hp, 63);
  assert.strictEqual(b.deck.length, 24, '骸骨使徒精简后仍 24 张');
  assert.ok(b.deck.some(d => d.id === 'xueyin') && b.deck.some(d => d.id === 'jingji'), '骸骨使徒牌组含吸血与荆棘牌');
  assert.strictEqual(R.getCharacter('unknown').id, 'knight');
  assert.strictEqual(R.charStartThorns(p), 0);
  assert.strictEqual(R.charStartThorns(b), 1);
  assert.strictEqual(R.charBurnBonus(p), 1);
  assert.strictEqual(R.charBurnBonus(k), 0);
  // 被动：灼烧加伤
  const u = { hp: 40, status: R.makeStatus({ burn: 5 }) };
  const r = R.tickBurn(u, R.charBurnBonus(p));
  assert.strictEqual(r.damage, 6);
  assert.strictEqual(u.hp, 34);
  assert.strictEqual(u.status.burn, 4);
});

test('P3-2 normalizeRun：保留合法 charId，未知角色回落 knight，缺 maxHp 时用角色生命', () => {
  const p = R.makeRun(12345, 'pyromancer');
  const np = R.normalizeRun(JSON.parse(JSON.stringify(p)));
  assert.strictEqual(np.charId, 'pyromancer');
  assert.strictEqual(np.maxHp, 84);
  assert.strictEqual(np.hp, 84);
  const bad = R.normalizeRun({ deck: [{ uid: 'a', id: 'zhanhun' }], charId: 'necromancer' });
  assert.strictEqual(bad.charId, 'knight');
  assert.strictEqual(bad.maxHp, 88);
});

test('P3-3 意图池 AI：shade 按权重随机抽取攻击/护甲/虚弱，计数递增、攻击递增封顶', () => {
  const cfg = R.ENEMIES.shade.intent;
  assert.ok(Array.isArray(cfg.pool) && cfg.pool.length === 3);
  const types = new Set();
  for (let i = 0; i < 200; i++) {
    const rng = R.mulberry32(1000 + i);
    const state = { step: 0, counters: {} };
    let r;
    for (let k = 0; k < 12; k++) {
      r = R.nextIntent(cfg, state.step, state.counters, rng);
      state.step = r.step; state.counters = r.counters;
      types.add(r.intent.type);
      assert.ok(r.intent.value > 0);
    }
  }
  assert.deepStrictEqual(Array.from(types).sort(), ['attack', 'block', 'weak']);
  // 无 rng 时固定取池中第一项（攻击），攻击数值按 11→14→17 递增封顶
  const a = R.nextIntent(cfg, 0, { attack: 0, block: 0, weak: 0 }, null);
  assert.strictEqual(a.intent.type, 'attack');
  assert.strictEqual(a.intent.value, 11);
  const b = R.nextIntent(cfg, 1, { attack: 1, block: 0, weak: 0 }, null);
  assert.strictEqual(b.intent.value, 14);
  const c = R.nextIntent(cfg, 2, { attack: 3, block: 0, weak: 0 }, null);
  assert.strictEqual(c.intent.value, 17);
  // 原有 pattern 敌人不受影响
  const h = R.nextIntent(R.ENEMIES.hound.intent, 0, { attack: 0, block: 0, weak: 0 });
  assert.strictEqual(h.intent.type, 'attack');
  assert.strictEqual(h.intent.value, 14);
});

test('P3-3 地图：偶数种子第 4 层精英为 shade，奇数种子（12345）保持 guard；shade 缩放正常', () => {
  const odd = R.genMap(12345, 1);
  const oddElite = odd.nodes.filter(n => n.kind === 'elite');
  assert.ok(oddElite.length > 0 && oddElite.every(n => n.enemyId === 'guard'));
  const even = R.genMap(12346, 1);
  const evenElite = even.nodes.filter(n => n.kind === 'elite');
  assert.ok(evenElite.some(n => n.row === 4 && n.enemyId === 'shade'), '偶数种子第 4 层精英替换为 shade');
  assert.ok(evenElite.some(n => n.row === 2 && n.enemyId === 'guard'));
  const sc = R.scaleEnemy('shade', { floor: 1, ascension: 0, hpMult: 1.1, atkBonus: 0 });
  assert.strictEqual(sc.id, 'shade');
  assert.strictEqual(sc.maxHp, Math.round(88 * 1.1));
  assert.strictEqual(R.ENEMIES.shade.maxHp, 88, '不污染原表');
});

test('v1.5 R2 新卡 9 张与 v3.0 新卡：全部进入奖励池（common 14 / uncommon 17 / rare 11）且稀有度正确', () => {
  assert.strictEqual(R.REWARD_POOL.common.length, 14);
  assert.strictEqual(R.REWARD_POOL.uncommon.length, 17);
  assert.strictEqual(R.REWARD_POOL.rare.length, 11);
  ['huixiang', 'jiren', 'tieyi'].forEach((id) => assert.ok(R.REWARD_POOL.common.includes(id), id));
  ['huobi', 'fanjia', 'chudun'].forEach((id) => assert.ok(R.REWARD_POOL.uncommon.includes(id), id));
  ['xueyan', 'jingwang', 'xuelian'].forEach((id) => assert.ok(R.REWARD_POOL.rare.includes(id), id));
  // v2.2 新卡 5 张进入奖励池
  ['poying', 'qiehuan'].forEach((id) => assert.ok(R.REWARD_POOL.common.includes(id), id));
  ['huixuan', 'duanshi'].forEach((id) => assert.ok(R.REWARD_POOL.uncommon.includes(id), id));
  assert.ok(R.REWARD_POOL.rare.includes('zhanshou'));
  // 血契石坛文案同步列出新稀有卡
  const altar = R.EVENTS.blood_altar;
  const note = altar.options.find((o) => o.id === 'offer').note;
  ['破釜沉舟', '绝杀', '血月盛宴', '荆棘王庭', '斩卫'].forEach((n) => assert.ok(note.includes(n), n));
});

test('v1.5 R2 新敌人：4 名意图池敌人字段/池/狂怒完整，缩放不污染原表', () => {
  const specs = {
    wraith: { name: '泣血怨灵', tier: '普通', maxHp: 66, pool: 3, phase2: { strength: 2 } },
    cultist: { name: '余烬祭司', tier: '普通', maxHp: 68, pool: 3, phase2: { strength: 3 } },
    priestess: { name: '血月女祭司', tier: '精英', maxHp: 100, pool: 3, phase2: { strength: 2, thorns: 2 } },
    veil: { name: '永夜女皇·薇尔', tier: '首领', maxHp: 190, pool: 3, phase2: { strength: 3 } }
  };
  Object.keys(specs).forEach((id) => {
    const e = R.ENEMIES[id];
    const sp = specs[id];
    assert.strictEqual(e.id, id);
    assert.strictEqual(e.name, sp.name);
    assert.strictEqual(e.tier, sp.tier);
    assert.strictEqual(e.maxHp, sp.maxHp);
    assert.strictEqual(e.portrait, 'assets/enemies/' + id + '.png');
    assert.strictEqual(e.intent.pool.length, sp.pool);
    assert.ok(e.phase2 && e.phase2.name && e.phase2.text);
    assert.deepStrictEqual(e.phase2.strength, sp.phase2.strength);
    if (sp.phase2.thorns) assert.strictEqual(e.phase2.thorns, sp.phase2.thorns);
    const st = R.createState(null, id);
    assert.strictEqual(st.enemy.name, sp.name);
    assert.strictEqual(st.enemy.hp, sp.maxHp);
    // 意图池：20 个种子 × 8 步都能抽到合法意图与正数值
    const seen = new Set();
    for (let s = 0; s < 20; s++) {
      const rng = R.mulberry32(500 + s);
      let step = 0, counters = {};
      for (let k = 0; k < 8; k++) {
        const r = R.nextIntent(e.intent, step, counters, rng);
        step = r.step; counters = r.counters;
        seen.add(r.intent.type);
        assert.ok(['attack', 'block', 'weak'].includes(r.intent.type));
        assert.ok(r.intent.value > 0);
        assert.ok(r.intent.name && r.intent.name.length > 0);
      }
    }
    assert.deepStrictEqual(Array.from(seen).sort(), ['attack', 'block', 'weak'], id + ' 意图池应覆盖三类意图');
  });
  const sc = R.scaleEnemy('veil', { floor: 2, ascension: 0, hpMult: 1, atkBonus: 0 });
  assert.strictEqual(sc.maxHp, 190);
  assert.strictEqual(sc.intent.attack[0], 18);
  assert.strictEqual(R.ENEMIES.veil.maxHp, 190, '缩放不污染原表');
  const scA = R.scaleEnemy('priestess', { floor: 1, ascension: 5, hpMult: 1.1, atkBonus: 0 });
  assert.strictEqual(scA.maxHp, Math.round(100 * 1.1 * R.ascensionHpMult(5)));
  assert.strictEqual(scA.intent.attack[0], 13 + 1, 'v3.1 阶梯：精英 A5 攻击 +1');
});

test('v1.5 R2 地图敌人分布：奇数种子 12345 完全保持旧行为；偶数种子 12346/12348 启用新敌人/精英（v3.1：首领固定莫尔葛）', () => {
  const legacy = R.genMap(12345, 1);
  legacy.nodes.filter((n) => n.kind === 'battle').forEach((n) => assert.strictEqual(n.enemyId, 'hound', n.id));
  legacy.nodes.filter((n) => n.kind === 'elite').forEach((n) => assert.strictEqual(n.enemyId, 'guard', n.id));
  assert.strictEqual(legacy.nodes.find((n) => n.kind === 'boss').enemyId, 'molge');

  const even = R.genMap(12346, 1);
  assert.strictEqual(even.nodes.find((n) => n.kind === 'boss').enemyId, 'molge', 'v3.1：第一幕首领固定为骸骨魔王·莫尔葛');
  const r3 = even.nodes.filter((n) => n.kind === 'battle' && n.row === 3);
  assert.ok(r3.length > 0 && r3.every((n) => n.enemyId === 'wraith'), '偶数种子第 3 层普通战为泣血怨灵');
  const r4b = even.nodes.filter((n) => n.kind === 'battle' && n.row === 4);
  assert.ok(r4b.length > 0 && r4b.every((n) => n.enemyId === 'cultist'), '偶数种子第 4 层普通战为余烬祭司');
  const r4e = even.nodes.find((n) => n.kind === 'elite' && n.row === 4);
  assert.strictEqual(r4e.enemyId, 'shade');
  // 12346 % 4 === 2：第 4 层精英仍为 shade；12348 % 4 === 0：第 4 层精英为 priestess
  const div4 = R.genMap(12348, 1);
  const div4Elite = div4.nodes.find((n) => n.kind === 'elite' && n.row === 4);
  assert.strictEqual(div4Elite.enemyId, 'priestess', '第一幕 s%4===0 的第 4 层精英仍为血月女祭司');
  // v3.4 BUG-12：第一幕多敌名额由 row4 编队占用，精英不再带护卫
  assert.ok(!div4Elite.pack && !div4Elite.packName, '第一幕精英护卫让位给 row4 编队（同幕最多 1 场多敌）');
  assert.strictEqual(div4.nodes.find((n) => n.kind === 'boss').enemyId, 'molge');
  const div4Act2 = R.genMap(12348, 2);
  const div4Act2Elite = div4Act2.nodes.find((n) => n.kind === 'elite' && n.row >= 4);
  assert.strictEqual(div4Act2Elite.enemyId, 'cryptpriest', 'v2.2：第二幕偶数且 s%6===0 的精英为墓誓祭司');
  assert.ok(Array.isArray(div4Act2Elite.pack) && div4Act2Elite.pack.some((p) => p.enemyId === 'warden'), '墓誓祭司编队附带铁誓护卫');
  // 偶数种子的缩放倍率与旧节点一致（第 3 层 1.3、第 4 层普通 1.45/攻+1、首领 1）
  const n3 = div4.nodes.find((n) => n.kind === 'battle' && n.row === 3);
  assert.strictEqual(n3.hpMult, 1.3);
  const n4 = div4.nodes.find((n) => n.kind === 'battle' && n.row === 4 && !n.pack);
  assert.strictEqual(n4.hpMult, 1.45, '未挂编队的单敌节点保持原倍率 1.45');
  assert.strictEqual(n4.atkBonus, 1);
  const n4pack = div4.nodes.find((n) => n.kind === 'battle' && n.packName === '余烬祭司与骨犬');
  assert.strictEqual(n4pack.hpMult, 1.25, '双敌编队主怪倍率降为 1.25');
  assert.strictEqual(n4pack.atkBonus, 0);
  assert.strictEqual(div4.nodes.filter((n) => n.pack || n.summon || n.packName).length, 1, '第一幕仅 1 场多敌');
  assert.strictEqual(R.ENEMIES.wraith.maxHp, 66, '地图生成不修改原表');
});

test('P3-4 每日挑战：日期键 → 确定性种子（6 位）；v3.1 进阶 0–2 + 三名初始角色按日期轮换；同日同结果、异日不同', () => {
  assert.deepStrictEqual(R.DAILY_ASCENSION_POOL, [0, 1, 2]);
  assert.deepStrictEqual(R.DAILY_CHAR_POOL, ['knight', 'pyromancer', 'bonewalker']);
  assert.strictEqual(R.dateKeyOf('2026-12-19'), '2026-12-19');
  assert.strictEqual(R.dateKeyOf(new Date(2026, 11, 19)), '2026-12-19');
  const a = R.dailyChallenge('2026-12-19');
  const b = R.dailyChallenge('2026-12-19');
  const c = R.dailyChallenge('2026-12-20');
  assert.deepStrictEqual(a, b);
  assert.strictEqual(a.date, '2026-12-19');
  assert.ok(R.DAILY_ASCENSION_POOL.includes(a.ascension), '进阶在 0–2 轮换池内');
  assert.ok(R.DAILY_CHAR_POOL.includes(a.charId), '角色在三名初始角色轮换池内');
  assert.deepStrictEqual(R.dailyRotation('2026-12-19'), { ascension: a.ascension, charId: a.charId });
  const seenAsc = new Set(); const seenChar = new Set();
  for (let d = 1; d <= 30; d++) { const k = '2026-12-' + String(d).padStart(2, '0'); const r = R.dailyRotation(k); seenAsc.add(r.ascension); seenChar.add(r.charId); }
  assert.strictEqual(seenAsc.size, 3, '30 天内三档进阶都出现');
  assert.strictEqual(seenChar.size, 3, '30 天内三名初始角色都出现');
  assert.ok(a.seed >= 100000 && a.seed <= 999999);
  assert.notStrictEqual(a.seed, c.seed);
  assert.notStrictEqual(R.dailySeed('2026-01-01'), R.dailySeed('2026-01-02'));
});

test('P3-4 每日成绩：updateDaily 同日取最好回合、败局不清空通关；换日重置；normalizeDaily 清洗坏档', () => {
  assert.deepStrictEqual(R.normalizeDaily(null), { version: 1, date: '', cleared: false, bestTurns: null, lastResult: null, mods: [] });
  assert.strictEqual(R.normalizeDaily({ version: 2 }).version, 1);
  let d = R.normalizeDaily(null);
  d = R.updateDaily(d, '2026-12-19', 'lose', { turns: 5 });
  assert.strictEqual(d.date, '2026-12-19');
  assert.strictEqual(d.cleared, false);
  assert.strictEqual(d.lastResult, 'lose');
  d = R.updateDaily(d, '2026-12-19', 'win', { turns: 18 });
  assert.strictEqual(d.cleared, true);
  assert.strictEqual(d.bestTurns, 18);
  assert.strictEqual(d.lastResult, 'win');
  d = R.updateDaily(d, '2026-12-19', 'win', { turns: 22 });
  assert.strictEqual(d.bestTurns, 18, '更差回合不覆盖');
  d = R.updateDaily(d, '2026-12-19', 'lose', { turns: 9 });
  assert.strictEqual(d.cleared, true, '败局不清空已通关');
  assert.strictEqual(d.bestTurns, 18);
  d = R.updateDaily(d, '2026-12-20', 'lose', { turns: 3 });
  assert.strictEqual(d.date, '2026-12-20');
  assert.strictEqual(d.cleared, false);
  assert.strictEqual(d.bestTurns, null);
});

/* ===================== v1.6：第二幕（章节化地图 + 蚀日魔君） ===================== */
test('v1.6 第二幕兼容：ACT_MAX=3 / ACT_NAMES / 独立 7 行地图模板 / genMap(seed,2) 确定性 17 节点 7 行且首领为 eclipse', () => {
  assert.strictEqual(R.ACT_MAX, 3);
  assert.strictEqual(R.ACT_NAMES[1], '第一幕·余烬回廊');
  assert.strictEqual(R.ACT_NAMES[2], '第二幕·永夜王庭');
  assert.strictEqual(R.ACT_CLEAR_HEAL_RATIO, 0.2);
  assert.strictEqual(R.MAP_ROW_KINDS_ACT2.length, 7);
  const a = R.genMap(12345, 2), b = R.genMap(12345, 2), c = R.genMap(12346, 2), d = R.genMap(12345, 1);
  assert.strictEqual(a.chapter, 2);
  assert.strictEqual(a.rows.length, 7);
  assert.strictEqual(a.nodes.length, 17);
  assert.deepStrictEqual(a, b);
  assert.notDeepStrictEqual(a, c);
  assert.notDeepStrictEqual(a, d);
  assert.strictEqual(d.chapter, 1);
  // 第二幕模板：第 1 行必含战斗；第 2 行含精英/战斗/商店；第 4 行精英+双战斗；第 6 行首领
  assert.deepStrictEqual(a.rows[0].map(n => n.kind), ['battle']);
  assert.deepStrictEqual(a.rows[1].map(n => n.kind).sort(), ['battle', 'camp', 'event']);
  assert.deepStrictEqual(a.rows[2].map(n => n.kind).sort(), ['battle', 'elite', 'shop']);
  assert.deepStrictEqual(a.rows[4].map(n => n.kind).sort(), ['battle', 'battle', 'elite']);
  assert.deepStrictEqual(a.rows[6].map(n => n.kind), ['boss']);
  assert.strictEqual(a.rows[6][0].enemyId, 'eclipse');
  assert.strictEqual(R.genMap(12345, 9).chapter, 3, '超过最大幕夹到 3');
  assert.strictEqual(R.genMap(12345, 0).chapter, 1, '非法幕回落 1');
});

test('v1.6 第二幕敌人分布：普通战 cultist/wraith 逐层强化，精英 priestess/shade 按种子轮换，首领 eclipse 210 血', () => {
  const map = R.genMap(12345, 2);
  assert.strictEqual(map.rows[0][0].enemyId, 'cultist');
  assert.strictEqual(map.rows[0][0].hpMult, 1.1);
  assert.strictEqual(map.rows[1].find(n => n.kind === 'battle').hpMult, 1.3);
  assert.strictEqual(map.rows[2].find(n => n.kind === 'battle').enemyId, 'wraith');
  assert.strictEqual(map.rows[2].find(n => n.kind === 'elite').enemyId, 'veil_bound');   // v3.1：第二幕第 3 层精英固定为被借口的永夜女皇·薇尔
  assert.strictEqual(map.rows[2].find(n => n.kind === 'elite').hpMult, 1);
  assert.strictEqual(map.rows[4].find(n => n.kind === 'elite').enemyId, 'shade');
  assert.strictEqual(map.rows[4].find(n => n.kind === 'elite').hpMult, 1.3);
  assert.strictEqual(map.rows[4].find(n => n.kind === 'elite').atkBonus, 1);
  const map2 = R.genMap(12346, 2);
  assert.strictEqual(map2.rows[1].find(n => n.kind === 'battle').enemyId, 'wraith');
  assert.strictEqual(map2.rows[2].find(n => n.kind === 'elite').enemyId, 'veil_bound');
  assert.strictEqual(map2.rows[4].find(n => n.kind === 'elite').enemyId, 'priestess');
  assert.strictEqual(map2.rows[6][0].enemyId, 'eclipse');
  const e = R.ENEMIES.eclipse;
  assert.strictEqual(e.name, '蚀日魔君·阿撒兹');
  assert.strictEqual(e.tier, '首领');
  assert.strictEqual(e.maxHp, 205);   // v3.1：210 → 205
  assert.strictEqual(e.portrait, 'assets/enemies/eclipse.png');
  assert.deepStrictEqual(e.intent.attack, [18, 21, 24, 27]);
  assert.deepStrictEqual(e.intent.block, [13, 15, 17]);
  assert.strictEqual(e.phase2.strength, 3);
  assert.strictEqual(e.phase2.thorns, 1);   // v3.1：2 → 1
  assert.strictEqual(e.phase2.name, '蚀日狂怒');
  const st = R.scaleEnemy('eclipse', { floor: 2, hpMult: 1, atkBonus: 0 });
  assert.strictEqual(st.maxHp, 205);
  const scaled = R.scaleEnemy('cultist', { floor: 0, hpMult: 1.3, atkBonus: 1 });
  assert.strictEqual(scaled.maxHp, 88);
  assert.strictEqual(scaled.intent.attack[0], 13);
});

test('v1.6/v3.0 三幕流程：makeRun.chapter=1；advanceChapter 清空地图进度；第二幕首领后晋级第三幕；第三幕首领为整局终点；存档按幕校验', () => {
  const run = R.makeRun(12345, 'knight', 0);
  assert.strictEqual(run.chapter, 1);
  const m1 = R.getRunMap(run);
  assert.deepStrictEqual(m1, R.genMap(12345, 1));
  const boss1 = m1.bossId;
  run.mapPath = ['r0c1', 'r1c0', 'r2c0', 'r3c0', 'r4c0', 'r5c0', boss1];
  run.mapPos = boss1;
  run.floor = 6;
  assert.strictEqual(R.isFinalFloor(run), true);
  assert.strictEqual(R.isRunFinalBoss(run), false, '第一幕首领不是整局终点');
  assert.strictEqual(R.advanceChapter(run), true);
  assert.strictEqual(run.chapter, 2);
  assert.strictEqual(run.mapPos, null);
  assert.deepStrictEqual(run.mapPath, []);
  assert.strictEqual(run.floor, 0);
  assert.deepStrictEqual(R.getRunMap(run), R.genMap(12345, 2));
  const m2 = R.getRunMap(run);
  const boss2 = m2.bossId;
  run.mapPos = boss2;
  run.floor = 6;
  assert.strictEqual(R.runEnemyId(run), 'eclipse');
  assert.strictEqual(R.isFinalFloor(run), true);
  assert.strictEqual(R.isRunFinalBoss(run), false, '第二幕首领在开启第三幕后不是整局终点');
  assert.strictEqual(R.advanceChapter(run), true, '第二幕首领后晋级第三幕');
  assert.strictEqual(run.chapter, 3);
  const m3 = R.getRunMap(run);
  assert.strictEqual(m3.chapter, 3);
  const boss3 = m3.bossId;
  run.mapPos = boss3;
  run.floor = 6;
  assert.strictEqual(R.runEnemyId(run), 'noctking');
  assert.strictEqual(R.isFinalFloor(run), true);
  assert.strictEqual(R.isRunFinalBoss(run), true);
  assert.strictEqual(R.advanceChapter(run), false, '第三幕之后不再晋级');
  assert.strictEqual(run.chapter, 3);
  // 存档清洗：旧档缺 chapter 默认 1；第二章 mapPath 按第二章地图校验；非法章节夹取
  const old = R.normalizeRun({ seed: 12345, charId: 'knight', floor: 0, mapPath: ['r0c1'], mapPos: null, hp: 60, maxHp: 78, gold: 10, deck: run.deck, relics: [], potions: [] });
  assert.strictEqual(old.chapter, 1);
  assert.deepStrictEqual(old.mapPath, ['r0c1']);
  const act2Node = R.genMap(12345, 2).rows[0][0].id;
  const r2 = R.normalizeRun(Object.assign({}, run, { chapter: 2, mapPos: act2Node, mapPath: [act2Node], floor: 0 }));
  assert.strictEqual(r2.chapter, 2);
  assert.deepStrictEqual(r2.mapPath, [act2Node]);
  assert.strictEqual(r2.mapPos, act2Node);
  const bad = R.normalizeRun(Object.assign({}, run, { chapter: 99, mapPos: null, mapPath: [], floor: 0 }));
  assert.strictEqual(bad.chapter, 3);
  const save = R.makeSave(run, { settings: R.normalizeSettings(null), records: R.emptyRecords() });
  assert.strictEqual(save.run.chapter, 3);
  assert.strictEqual(R.normalizeSave(JSON.parse(JSON.stringify(save))).run.chapter, 3);
});

/* ===================== v1.6 R4：成就 / 历史对局 / 自定义种子与分享码 ===================== */
test('v1.6 R4 成就：v3.1 扩至 38 项定义与清洗；evaluateAchievements 按通关/角色/进阶/每日/爆发/牌组/遗物/回合/满血/金币解锁且幂等', () => {
  assert.strictEqual(Object.keys(R.ACHIEVEMENTS).length, 38);
  assert.strictEqual(R.ACHIEVEMENTS.first_win.name, '初尝胜果');
  assert.deepStrictEqual(R.normalizeAchievements(null), { version: 1, unlocked: {} });
  assert.deepStrictEqual(R.normalizeAchievements({ version: 2, unlocked: { first_win: 1 } }), { version: 1, unlocked: {} });
  assert.deepStrictEqual(R.normalizeAchievements({ version: 1, unlocked: { first_win: 123, bogus: 5, burst_30: 'x' } }), { version: 1, unlocked: { first_win: 123 } });
  const run = {
    charId: 'knight', ascension: 5, daily: '2026-12-19', hp: 78, maxHp: 78, gold: 300,
    deck: new Array(30).fill({ id: 'zhanhun' }), relics: ['a', 'b', 'c', 'd', 'e'],
    stats: { turns: 15, dmgDealt: 500, maxHit: 35 }, chapter: 2
  };
  const out = R.evaluateAchievements(R.emptyAchievements(), 'win', run, { at: 1000 });
  assert.deepStrictEqual(out.newlyUnlocked, ['first_win', 'act1_clear', 'win_knight', 'asc1_clear', 'asc3_clear', 'asc5_clear', 'daily_clear', 'daily_fast', 'burst_30', 'deck_30', 'relic_5', 'speed_20', 'flawless', 'rich_300', 'daily_try']);
  assert.strictEqual(Object.keys(out.achievements.unlocked).length, 15);
  assert.strictEqual(out.achievements.unlocked.first_win, 1000);
  assert.strictEqual(out.achievements.unlocked.win_pyromancer, undefined);
  assert.strictEqual(R.countAchievements(out.achievements), 15);
  const again = R.evaluateAchievements(out.achievements, 'win', run, { at: 2000 });
  assert.deepStrictEqual(again.newlyUnlocked, []);
  assert.strictEqual(again.achievements.unlocked.first_win, 1000);
  const lose = R.evaluateAchievements(R.emptyAchievements(), 'lose', { charId: 'pyromancer', chapter: 2, hp: 0, maxHp: 76, gold: 10, deck: [], relics: [], stats: { turns: 9, maxHit: 30 } }, { at: 500 });
  assert.deepStrictEqual(lose.newlyUnlocked, ['act1_clear', 'burst_30']);
  const first = R.evaluateAchievements(R.emptyAchievements(), 'win', { charId: 'bonewalker', ascension: 0, hp: 10, maxHp: 60, gold: 20, deck: [{}], relics: [], stats: { turns: 40, maxHit: 5 }, chapter: 2 }, { at: 1 });
  assert.ok(first.newlyUnlocked.indexOf('win_bonewalker') >= 0);
  assert.ok(first.newlyUnlocked.indexOf('win_knight') < 0);
  assert.ok(first.newlyUnlocked.includes('speed_20'), 'v3.0 speed_20 阈值调整为 60 回合，40 回合解锁');
  // v2.2 新成就边界：单场击杀 ≥4 / 击杀守护护卫
  const killRun = R.makeRun(7, 'knight', 0);
  killRun.chapter = 2; killRun.stats = { turns: 20, dmgDealt: 100, maxHit: 10, maxBattleKills: 4, guardKills: 1 };
  const ka = R.evaluateAchievements(R.emptyAchievements(), 'win', killRun, { at: 1 });
  assert.ok(ka.newlyUnlocked.includes('outnumbered') && ka.newlyUnlocked.includes('oath_breaker'));
  const kill3 = R.makeRun(7, 'knight', 0);
  kill3.chapter = 2; kill3.stats = { turns: 20, dmgDealt: 100, maxHit: 10, maxBattleKills: 3, guardKills: 0 };
  const kb = R.evaluateAchievements(R.emptyAchievements(), 'win', kill3, { at: 1 });
  assert.ok(!kb.newlyUnlocked.includes('outnumbered') && !kb.newlyUnlocked.includes('oath_breaker'));
});

test('v1.6 R4 历史对局：normalizeHistory 清洗 / makeHistoryEntry 字段 / addHistoryEntry 最新在前且只留最近 20 局', () => {
  assert.deepStrictEqual(R.normalizeHistory(null), { version: R.HISTORY_VERSION, list: [] });
  assert.deepStrictEqual(R.normalizeHistory({ version: 99, list: [{ result: 'win' }] }), { version: R.HISTORY_VERSION, list: [] });
  assert.strictEqual(R.normalizeHistory({ version: 1, list: [{ result: 'win' }] }).list.length, 1);
  assert.strictEqual(R.normalizeHistory({ version: 2, list: [{ result: 'win' }] }).list.length, 1);
  const run = {
    charId: 'pyromancer', ascension: 2, seed: 12346, chapter: 2, hp: 30, maxHp: 76, gold: 150,
    deck: new Array(25).fill({}), relics: ['r1', 'r2'], battlesWon: 6, daily: '2026-12-19',
    stats: { turns: 31, dmgDealt: 420, maxHit: 28 }
  };
  const e = R.makeHistoryEntry('win', run, { at: 1700000000000 });
  assert.deepStrictEqual(e, {
    result: 'win', charId: 'pyromancer', ascension: 2, seed: 12346, chapter: 2, turns: 31, dmgDealt: 420, maxHit: 28,
    battlesWon: 6, deckSize: 25, gold: 150, relics: 2, hp: 30, maxHp: 76, at: 1700000000000,
    durationMs: 0, diedTo: '', rating: 'A', picks: [], dailyMods: R.dailyModifiers('2026-12-19'),
    maxBattleKills: 0, guardKills: 0, potionsUsed: 0, daily: '2026-12-19', endingId: '', sideDone: 0,
    elitesWon: 0, bossesWon: 0, skippedRewards: 0, upgradesDone: 0, blessing: ''
  });
  assert.strictEqual(R.normalizeHistory({ version: 1, list: [{ result: 'bad' }, { result: 'lose', charId: 'hacker', seed: -5, ascension: 99, turns: 'x' }] }).list.length, 1);
  const bad = R.normalizeHistory({ version: 1, list: [{ result: 'lose', charId: 'hacker', seed: -5, ascension: 99, turns: 'x' }] }).list[0];
  assert.strictEqual(bad.charId, 'knight');
  assert.strictEqual(bad.seed, 1);
  assert.strictEqual(bad.ascension, 5);
  assert.strictEqual(bad.turns, 0);
  let h = R.emptyHistory();
  for (let i = 0; i < 25; i++) h = R.addHistoryEntry(h, { result: i % 2 ? 'win' : 'lose', seed: 100 + i, charId: 'knight', at: i });
  assert.strictEqual(h.list.length, 20);
  assert.strictEqual(h.list[0].seed, 124);
  assert.strictEqual(h.list[19].seed, 105);
  assert.strictEqual(R.addHistoryEntry(h, { result: 'nope' }).list.length, 20);
});

test('v1.6 R4 自定义种子与分享码：CB1.<base36>.<角色码><进阶> 编解码往返；parseSeedInput 接受纯数字/分享码并拒绝非法', () => {
  assert.strictEqual(R.encodeShareCode(12345, 'knight', 0), 'CB1.9ix.k0');
  assert.strictEqual(R.encodeShareCode(999999, 'pyromancer', 3), 'CB1.lflr.p3');
  assert.strictEqual(R.encodeShareCode(4294967295, 'bonewalker', 5), 'CB1.1z141z3.b5');
  assert.deepStrictEqual(R.decodeShareCode('cb1.9ix.p3'), { seed: 12345, charId: 'pyromancer', ascension: 3, code: 'CB1.9ix.p3' });
  assert.deepStrictEqual(R.decodeShareCode('  CB1.LFLR.B5  '), { seed: 999999, charId: 'bonewalker', ascension: 5, code: 'CB1.lflr.b5' });
  assert.strictEqual(R.decodeShareCode('CB1.9ix.k6'), null);
  assert.strictEqual(R.decodeShareCode('CB2.9ix.k0'), null);
  assert.strictEqual(R.decodeShareCode('CB1.zzzzzzzz.k0'), null);
  assert.deepStrictEqual(R.parseSeedInput('12346'), { seed: 12346, charId: null, ascension: null, share: false });
  assert.deepStrictEqual(R.parseSeedInput(12346), { seed: 12346, charId: null, ascension: null, share: false });
  assert.deepStrictEqual(R.parseSeedInput('  CB1.9ix.k0 '), { seed: 12345, charId: 'knight', ascension: 0, share: true });
  assert.strictEqual(R.parseSeedInput('0'), null);
  assert.strictEqual(R.parseSeedInput('4294967296'), null);
  assert.strictEqual(R.parseSeedInput('abc'), null);
  assert.strictEqual(R.parseSeedInput(''), null);
  assert.strictEqual(R.makeShareCode(R.makeRun(12346, 'pyromancer', 2)), 'CB1.9iy.p2');
});

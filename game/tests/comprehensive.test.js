/**
 * 烬誓之旅 · 全面测试（白盒 / 规则与数据层）
 * 运行：node --test tests/comprehensive.test.js
 * 覆盖：数值系统、角色属性与成长、核心功能、异常场景与边界条件、静态资源与架构约束。
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const R = require('../src/core/rules.js');

const ROOT = path.join(__dirname, '..');
let checks = 0;
function ok(cond, msg) { assert.ok(cond, msg); checks++; }
function eq(a, b, msg) { assert.deepStrictEqual(a, b, msg); checks++; }
function inc() { checks++; }
function rngSeq(vals) { let i = 0; return () => vals[Math.min(i++, vals.length - 1)]; }
function rngConst(v) { return () => v; }
function clone(x) { return JSON.parse(JSON.stringify(x)); }

test('WB-NUM-01 卡牌/牌池/预设完整性与不变量', () => {
  const ids = Object.keys(R.CARDS);
  eq(ids.length, 53, 'CARDS 应为 53 张（v3.0 新增 16 张）');
  eq(new Set(ids).size, ids.length, '卡牌 id 唯一');
  for (const id of ids) {
    const c = R.CARDS[id];
    ok(c && c.name && Number.isInteger(c.cost) && c.cost >= 0 && c.cost <= 5, id + ' 费用为 0..5 整数');
    ok(c.type === 'attack' || c.type === 'skill', id + ' 类型合法');
    if (c.type === 'attack') ok(c.target === 'enemy', id + ' 攻击牌目标为敌方');
    else ok(c.target === 'enemy' || c.target === 'none', id + ' 技能牌目标合法');
    if (c.type === 'attack') ok(c.dmg > 0, id + ' 攻击牌有正伤害');
    ok(typeof c.tag === 'string' && c.tag.length > 0, id + ' 有 tag');
    ok(typeof c.flavor === 'string' && c.flavor.length > 0, id + ' 有 flavor 描述');
  }
  eq(R.DECK.length, 24, '默认牌组 24 张');
  ok(R.DECK.every((id) => !!R.CARDS[id]), '默认牌组全部为合法卡牌');
  const poolIds = [...R.REWARD_POOL.common, ...R.REWARD_POOL.uncommon, ...R.REWARD_POOL.rare];
  eq(poolIds.length, 42, '奖励池 42 张（旧 26 + v3.0 新增 16）');
  eq(new Set(poolIds).size, 42, '奖励池无重复');
  ok(poolIds.every((id) => !!R.CARDS[id]), '奖励池 id 全部合法');
  const overlap = poolIds.filter((id) => R.DECK.includes(id));
  eq(overlap, [], '初始牌组与奖励池不重叠');
  eq(new Set([...new Set(R.DECK), ...poolIds]).size, 53, '初始牌组 + 奖励池覆盖全部 53 张');
  const a = R.buildCards('A'), b = R.buildCards('B');
  for (const k of Object.keys(R.PRESETS.A.dmg)) {
    eq(a[k].dmg, R.PRESETS.A.dmg[k], 'A 组 ' + k);
    eq(b[k].dmg, R.PRESETS.B.dmg[k], 'B 组 ' + k);
  }
  ok(a.zhanhun !== R.CARDS.zhanhun && b.zhanhun !== a.zhanhun, 'buildCards 返回新对象，不污染源数据');
  eq(R.PRESETS.A.dmg.zhanhun, 6, 'A 组战魂伤害 6');
  eq(R.PRESETS.B.dmg.zhanhun, 10, 'B 组战魂伤害 10');
});

test('WB-NUM-02 全卡牌升级边界与幂等性', () => {
  for (const id of Object.keys(R.CARDS)) {
    const base = R.CARDS[id];
    const up = R.upgradeCard(base);
    ok(up && up.name === base.name + '+', id + ' 升级后名称加 +');
    if (base.up && typeof base.up === 'object') {
      // v3.1：逐卡升级覆盖（card.up），不再走「减费 / +2 伤害 / +3 护甲 / +1 抽牌」通用规则
      Object.keys(base.up).forEach((k) => eq(up[k], base.up[k], id + ' 逐卡升级覆盖 ' + k));
    } else if (base.cost > 0) {
      eq(up.cost, base.cost - 1, id + ' 升级费用 -1');
      eq(up.dmg, base.dmg, id + ' 有费牌升级不改伤害');
    } else {
      eq(up.cost, 0, id + ' 0 费仍为 0');
      if (base.dmg) eq(up.dmg, base.dmg + 2, id + ' 0 费攻击牌伤害 +2');
      else if (base.block) eq(up.block, base.block + 3, id + ' 0 费护甲牌护甲 +3');
      else if (base.draw) eq(up.draw, base.draw + 1, id + ' 0 费抽牌牌抽牌 +1');
    }
    eq(R.upgradeCard(up), up, id + ' 已升级卡再次升级原样返回');
    ok(base.name.indexOf('+') < 0, id + ' 不修改原 CARDS');
    ok(up !== base, id + ' 返回新对象');
  }
  eq(R.upgradeCard(null), null, 'upgradeCard(null) 返回 null');
  eq(R.upgradeCard(undefined), undefined, 'upgradeCard(undefined) 返回 undefined');
  const eff = R.effectiveCard(R.CARDS.zhanhun, true);
  ok(eff && eff.name === '斩魂+' && eff.cost === 0, 'effectiveCard(base, true) 返回升级卡');
  eq(R.effectiveCard(R.CARDS.zhanhun, false).name, '斩魂', 'effectiveCard(base, false) 原卡');
  eq(R.campfireUpgrade(R.makeRun(1, 'knight', 0), 'nope'), null, 'campfireUpgrade 未知 uid 返回 null');
});

test('WB-NUM-03 敌人缩放与进阶边界', () => {
  for (const id of Object.keys(R.ENEMIES)) {
    const base = R.ENEMIES[id];
    const steps = Array.isArray(base.intent.steps);
    let prevHp = -1, prevAtk = -1;
    for (let asc = 0; asc <= R.ASCENSION_MAX; asc++) {
      const e = R.scaleEnemy(id, { floor: 0, ascension: asc });
      const expHp = Math.max(1, Math.round(base.maxHp * 1 * R.ascensionHpMult(asc)));
      eq(e.maxHp, expHp, id + ' 进阶 ' + asc + ' HP 公式');
      const atkIdx = steps ? base.intent.steps.findIndex((st) => st.type === 'attack') : -1;
      const baseAtk = steps ? base.intent.steps[atkIdx].value : base.intent.attack[0];
      const eAtk = steps ? e.intent.steps[atkIdx].value : e.intent.attack[0];
      eq(eAtk, baseAtk + R.ascensionAtkBonus(base.tier, asc), id + ' 进阶 ' + asc + ' 攻击加成');
      ok(e.maxHp >= prevHp, id + ' HP 随进阶单调不降');
      ok(eAtk >= prevAtk, id + ' 攻击随进阶单调不降');
      if (!steps) ok(!e.intent.attack.includes(undefined), id + ' 攻击表无空洞');
      prevHp = e.maxHp; prevAtk = eAtk;
    }
    const atkIdx5 = steps ? base.intent.steps.findIndex((st) => st.type === 'attack') : -1;
    const baseAtk5 = steps ? base.intent.steps[atkIdx5].value : base.intent.attack[0];
    const scaled5 = R.scaleEnemy(id, { floor: 0, ascension: 5 });
    const eAtk5 = steps ? scaled5.intent.steps[atkIdx5].value : scaled5.intent.attack[0];
    eq(R.scaleEnemy(id, { floor: 0, ascension: -3 }).maxHp, base.maxHp, id + ' 负进阶按 0');
    eq(R.scaleEnemy(id, { floor: 0, ascension: 999 }).maxHp, R.scaleEnemy(id, { floor: 0, ascension: 5 }).maxHp, id + ' 进阶上限 5');
    eq(eAtk5, baseAtk5 + R.ascensionAtkBonus(base.tier, 5), id + ' 进阶 5 攻击加成（阶梯）');
    eq(base.maxHp, R.ENEMIES[id].maxHp, id + ' 原始数据未被缩放修改');
  }
  const bad = R.scaleEnemy('__nope__', { floor: 0, ascension: 0 });
  eq(bad.id, 'molge', '未知敌人回退 molge');
  eq(R.scaleEnemy('hound', { floor: 0, ascension: 2, hpMult: 0 }).maxHp, R.scaleEnemy('hound', { floor: 0, ascension: 2 }).maxHp, '非法 hpMult=0 回退遭遇倍率');
  eq(R.scaleEnemy('hound', { floor: 0, ascension: 2, atkBonus: -5 }).intent.attack[0], R.ENEMIES.hound.intent.attack[0] - 5, '负 atkBonus 与阶梯加成叠加（进阶 2 普通敌人不加攻）');
  const custom = R.scaleEnemy('hound', { floor: 0, ascension: 0, hpMult: 1.5, atkBonus: 3 });
  eq([custom.maxHp, custom.intent.attack[0], custom.scale.atkBonus], [90, R.ENEMIES.hound.intent.attack[0] + 3, 3], '显式倍率/加攻覆盖遭遇表');
});

test('WB-NUM-04 伤害公式与结算边界', () => {
  const st = (x) => Object.assign(R.makeStatus(), x || {});
  for (let base = 1; base <= 12; base++) {
    for (let str = -3; str <= 6; str++) {
      const n = Math.max(0, base + str);
      eq(R.attackValue(base, st({ strength: str }), st()), n, 'attackValue ' + base + '/' + str);
      eq(R.cardDamage({ dmg: base }, st({ strength: str }), st()), n, 'cardDamage ' + base + '/' + str);
    }
  }
  eq(R.attackValue(0, st(), st()), 0, 'attackValue 0 伤害为 0');
  eq(R.attackValue(10, st({ weak: 2 }), st()), 7, '虚弱 10→7');
  eq(R.attackValue(10, st({ strength: 2 }), st({ vulnerable: 1 })), 18, '易伤 (10+2)*1.5=18');
  eq(R.attackValue(11, st({ weak: 1 }), st({ vulnerable: 1 })), 12, '虚弱与易伤复合 floor(11*0.75)=8→round(12)');
  eq(R.attackValue(5, st({ charge: 1 }), st()), 10, '蓄力翻倍');
  eq(R.attackValue(5, st({ charge: 1, weak: 1 }), st()), 6, '蓄力与虚弱：先虚弱 floor(3.75)=3 再翻倍=6');
  eq(R.attackValue(0, st({ strength: -10 }), st()), 0, '伤害不为负');
  eq(R.cardDamage({ dmg: 0 }, st(), st()), null, '0 伤害卡不视为攻击牌');
  eq(R.cardDamage(null, st(), st()), null, '空卡返回 null');
  const r1 = { hp: 10, block: 3 };
  const a1 = R.resolveDamage(r1, 5);
  eq([a1.absorbed, a1.hpLoss, a1.broke, r1.hp, r1.block], [3, 2, true, 8, 0], '破甲后扣血');
  const r2 = { hp: 10, block: 10 };
  const a2 = R.resolveDamage(r2, 8);
  eq([a2.absorbed, a2.hpLoss, a2.broke, r2.hp, r2.block], [8, 0, false, 10, 2], '护甲未破不扣血');
  const r3 = { hp: 4, block: 0 };
  const a3 = R.resolveDamage(r3, 100);
  eq([a3.absorbed, a3.hpLoss, r3.hp, r3.hp >= 0], [0, 100, 0, true], '致死伤害 hp 归零且不为负');
  const r4 = { hp: 10, block: 0 };
  const z0 = R.resolveDamage(r4, 0), zn = R.resolveDamage(r4, -5);
  eq([z0.hpLoss, zn.hpLoss, r4.hp], [0, 0, 10], '0/负伤害无效');
});

test('WB-NUM-05 灼烧、状态衰减与荆棘边界', () => {
  const noBurn = { hp: 10, status: R.makeStatus() };
  eq(R.tickBurn(noBurn, 0), { damage: 0, remaining: 0, died: false }, '无灼烧');
  const b1u = { hp: 10, status: R.makeStatus({ burn: 3 }) };
  const b1 = R.tickBurn(b1u, 0);
  eq([b1.damage, b1.remaining, b1u.hp, b1u.status.burn], [3, 2, 7, 2], '灼烧 3 层 → 3 伤害并减 1');
  const b2u = { hp: 10, status: R.makeStatus({ burn: 3 }) };
  const b2 = R.tickBurn(b2u, 1);
  eq([b2.damage, b2.remaining, b2u.hp], [4, 2, 6], '法师 +1 灼烧伤害');
  const b3u = { hp: 2, status: R.makeStatus({ burn: 5 }) };
  const b3 = R.tickBurn(b3u, 0);
  eq([b3.damage, b3.remaining, b3.died, b3u.hp, b3u.status.burn], [5, 4, true, 0, 4], '灼烧致死：hp 归零、返回计算伤害 5、层数仍 -1');
  const b4u = { hp: 10, status: R.makeStatus({ burn: 3 }) };
  eq(R.tickBurn(b4u, NaN).damage, 3, 'NaN bonus 按 0');
  const s = { weak: 2, vulnerable: 1, strength: 3, thorns: 2, burn: 4, charge: 1 };
  const d = R.decayStatus(clone(s));
  eq([d.weak, d.vulnerable, d.strength, d.thorns, d.burn, d.charge], [1, 0, 3, 2, 4, 1], '回合结束只衰减虚弱/易伤');
  const zero = { weak: 0, vulnerable: 0 };
  eq([R.decayStatus(zero).weak, R.decayStatus(zero).vulnerable], [0, 0], '0 层状态保持 0');
  const neg = { weak: -2, vulnerable: -1 };
  eq([R.decayStatus(neg).weak, R.decayStatus(neg).vulnerable], [0, 0], '异常负状态归 0（v2.0 ISSUE-03 修复）');
  eq(R.thornsOf({ status: { thorns: 5 } }), 5, '荆棘读取');
  eq(R.thornsOf({}), 0, '缺省荆棘 0');
});

test('WB-NUM-06 抽牌、洗牌与手牌上限守恒', () => {
  const mk = (n, pre) => Array.from({ length: n }, (_, i) => ({ uid: (pre || 'c') + i, id: 'zhanhun' }));
  const cfg = { handLimit: 10 };
  const rng = rngConst(0.1);
  let st = { hand: [], drawPile: mk(3), discardPile: [] };
  let res = R.drawCards(st, 5, cfg, rng);
  eq([res.drawn.length, res.reshuffled, st.hand.length, st.drawPile.length, st.discardPile.length], [3, 0, 3, 0, 0], '抽空牌堆');
  res = R.drawCards(st, 2, cfg, rng);
  eq([res.drawn.length, st.hand.length], [0, 3], '无牌可抽不报错');
  st = { hand: mk(9), drawPile: mk(4), discardPile: [] };
  res = R.drawCards(st, 4, cfg, rng);
  eq([res.drawn.length, st.hand.length, st.drawPile.length, st.discardPile.length], [4, 10, 0, 3], '手牌上限 10：新牌进弃牌堆');
  eq(st.hand.length + st.drawPile.length + st.discardPile.length, 13, '总牌数守恒');
  st = { hand: [], drawPile: mk(2, 'd'), discardPile: mk(3, 'p') };
  res = R.drawCards(st, 4, cfg, rng);
  eq([res.drawn.length, res.reshuffled, st.hand.length, st.drawPile.length, st.discardPile.length], [4, 3, 4, 1, 0], '弃牌堆洗回继续抽');
  eq(st.hand.length + st.drawPile.length + st.discardPile.length, 5, '洗回后总牌数守恒');
  eq(new Set(st.hand.map((c) => c.uid)).size, 4, '抽到的牌 uid 不重复');
  st = { hand: [], drawPile: mk(2), discardPile: [] };
  R.drawCards(st, 0, cfg, rng); R.drawCards(st, -3, cfg, rng);
  eq(st.hand.length, 0, '0/负抽牌无效');
  st = { hand: [], drawPile: mk(5), discardPile: [] };
  R.drawCards(st, 5, { handLimit: 0 }, rng);
  eq([st.hand.length, st.drawPile.length, st.discardPile.length], [0, 0, 5], 'handLimit=0 时全部进弃牌堆');
});

test('WB-NUM-07 意图模式/意图池与计数上限', () => {
  const allowedTypes = ['attack', 'block', 'weak', 'summon', 'heal', 'blockAlly'];
  for (const id of Object.keys(R.ENEMIES)) {
    const e = R.ENEMIES[id];
    const cfg = R.scaleEnemy(id, { floor: 0, ascension: 0 }).intent;
    let step = 0, c = { attack: 0, block: 0, weak: 0, summon: 0 };
    const seq = [];
    for (let i = 0; i < 14; i++) {
      const r = R.nextIntent(cfg, step, c, e.intent.pool ? R.mulberry32(500 + i * 7) : rngConst(0.9));
      ok(allowedTypes.includes(r.intent.type), id + ' 意图类型合法：' + r.intent.type);
      ok(r.intent.value > 0, id + ' 意图数值 >0');
      step = r.step; c = r.counters; seq.push(r.intent.type);
    }
    if (e.intent.pattern) {
      for (let i = 0; i < 14; i++) eq(seq[i], e.intent.pattern[i % e.intent.pattern.length], id + ' 模式循环 ' + i);
    } else {
      ok(seq.every((x) => allowedTypes.includes(x)), id + ' 池/步骤抽取合法');
      ok(new Set(seq).size >= 2, id + ' 抽取出现多种意图');
    }
    const rFirst = R.nextIntent(cfg, 0, { attack: 0, block: 0, weak: 0, summon: 0 }, rngConst(0));
    ok(rFirst.intent.value > 0, id + ' rng=0 抽取合法');
    const rLast = R.nextIntent(cfg, 0, { attack: 0, block: 0, weak: 0, summon: 0 }, rngConst(0.999999));
    ok(rLast.intent.value > 0, id + ' rng≈1 抽取合法');
    ok(cfg.meta && (cfg.meta.attack || (cfg.steps && cfg.steps[0].name)), id + ' 意图有名称');
    // 攻击/护甲/虚弱/召唤计数封顶
    let st = 0, cc = { attack: 0, block: 0, weak: 0, summon: 0 };
    for (let i = 0; i < 40; i++) { const rr = R.nextIntent(cfg, st, cc, R.mulberry32(900 + i)); st = rr.step; cc = rr.counters; }
    const totalC = Object.keys(cc).reduce((a, k) => a + cc[k], 0);
    ok(totalC === 40, id + ' 计数累计 40 次');
  }
  eq(R.ENEMIES.guard.intent.pattern.length, 7, '守卫 7 步意图');
  eq(R.ENEMIES.eclipse.maxHp, 205, '蚀日魔君 205 HP（v3.1 平衡：210 → 205）');
});

test('WB-NUM-08 角色初始属性、牌组与被动', () => {
  const ids = Object.keys(R.CHARACTERS);
  eq(ids, ['knight', 'pyromancer', 'bonewalker', 'ash_wanderer'], '4 名角色（v3.0 新增灰烬行者）');
  eq(R.CHARACTERS.knight.maxHp, 88, '骑士 88 HP（v3.4 BUG-09 平衡增强）');
  eq(R.CHARACTERS.pyromancer.maxHp, 84, '法师 84 HP（v3.4 BUG-13 平衡增强）');
  eq(R.CHARACTERS.bonewalker.maxHp, 63, '使徒 63 HP（v2.1 平衡微调）');
  for (const id of ids) {
    const ch = R.CHARACTERS[id];
    ok(fs.existsSync(path.join(ROOT, ch.portrait)), id + ' 立绘存在');
    eq(ch.deck.length, 24, id + ' 初始牌组 24 张');
    ok(ch.deck.every((cid) => !!R.CARDS[cid]), id + ' 牌组卡牌合法');
    const run = R.makeRun(12345, id, 0);
    eq(run.deck.length, 24, id + ' makeRun 24 张');
    eq(new Set(run.deck.map((c) => c.uid)).size, 24, id + ' uid 唯一');
    eq(run.maxHp, ch.maxHp, id + ' 开局满血');
    eq(run.hp, ch.maxHp, id + ' hp=maxHp');
  }
  eq(R.charStartBlock(R.makeRun(1, 'knight', 0)), 1, '骑士开局 1 护甲（v3.4 BUG-09 模拟调平）');
  eq(R.charHealOnWin(R.makeRun(1, 'knight', 0)), 1, '骑士胜利额外回复 1 生命');
  eq(R.charStartBurn(R.makeRun(1, 'pyromancer', 0)), 2, '法师开场对当前目标施加 2 层灼烧');
  eq(R.charStartThorns(R.makeRun(1, 'knight', 0)), 0, '骑士无开局荆棘');
  eq(R.charStartThorns(R.makeRun(1, 'bonewalker', 0)), 1, '使徒开局 1 荆棘');
  eq(R.charBurnBonus(R.makeRun(1, 'pyromancer', 0)), 1, '法师灼烧 +1');
  eq(R.charBurnBonus(R.makeRun(1, 'knight', 0)), 0, '骑士无灼烧加成');
  eq(R.getCharacter('__x__').id, 'knight', '未知角色回退骑士');
});

test('WB-NUM-09 开局参数清洗、成长与双幕推进', () => {
  const r0 = R.makeRun(0, 'pyromancer', 9);
  eq([r0.seed, r0.charId, r0.ascension], [1, 'pyromancer', 5], 'seed 0→1；角色保留；进阶钳制 5');
  eq(R.makeRun(1, 'nope', -2).charId, 'knight', '未知角色回退');
  eq(R.makeRun(1, 'knight', -2).ascension, 0, '负进阶→0');
  eq(R.makeRun(1, 'knight', NaN).ascension, 0, 'NaN 进阶→0');
  const a = R.makeRun(7, 'knight', 0), b = R.makeRun(7, 'knight', 0);
  a.deck[0].deckUid = 'mutated'; a.hp = 1; a.stats.turns = 99;
  ok(!b.deck[0].deckUid && b.hp === 88 && b.stats.turns === 0, '两局状态不共享引用');
  eq(r0.chapter, 1, '开局第 1 幕');
  eq(R.runChapter({ chapter: 2 }), 2, 'runChapter 读取 chapter');
  eq(R.runChapter({ chapter: 99 }), 3, 'runChapter 上限 3');
  eq(R.runChapter(null), 1, 'runChapter(null)=1');
  eq(R.advanceChapter(null), false, 'advanceChapter(null)=false');
  eq(R.advanceChapter({ chapter: 1 }), true, 'advanceChapter(1)=true');
  const chRun = R.makeRun(12345, 'knight', 0);
  chRun.chapter = 1;
  eq(R.advanceChapter(chRun), true, '第一幕→第二幕');
  eq([chRun.chapter, chRun.floor, chRun.mapPos, chRun.battlesWon], [2, 0, null, 0], '晋级后章节/楼层/位置（battlesWon 由流程层计数）');
  ok(R.isRunFinalBoss({ chapter: 3, floor: 6, seed: 12345, mapPos: R.genMap(12345, 3).bossId }), '第三幕首领为最终章');
  ok(!R.isRunFinalBoss({ chapter: 2, floor: 6, seed: 12345, mapPos: R.genMap(12345, 2).bossId }), '开启第三幕后第二幕首领非最终章');
  ok(!R.isRunFinalBoss({ chapter: 1, floor: 6, seed: 12345, mapPos: 'r6c1' }), '第一幕首领非最终章');
  ok(!R.isRunFinalBoss({ chapter: 3, floor: 3, seed: 12345, mapPos: 'r3c0' }), '第三幕非首领节点不结算');
  eq(R.advanceChapter(chRun), true, '第二幕→第三幕');
  eq(chRun.chapter, 3, '晋级到第三幕');
  eq(R.advanceChapter(chRun), false, '第三幕不可再推进');
  const r = { hp: 30, maxHp: 78 };
  eq(R.restHeal(r, 12), 12, '休息 +12');
  eq(r.hp, 42, '休息后 hp 42');
  eq(R.restHeal(r, 999), 36, '休息不超上限');
  eq(r.hp, 78, '回满');
  eq(R.restHeal(r, 12), 0, '满血休息 +0');
  const r5 = { hp: 50, maxHp: 78, gold: 50 };
  eq(R.addGold(r5, 40), 90, 'addGold 返回余额 90');
  eq(r5.gold, 90, 'addGold 余额 50→90');
  eq(R.addGold(r5, -10), 90, '负数金币忽略，返回余额 90');
  eq(R.addGold(r5, 0), 90, '0 金币返回余额 90');
  eq(R.addGold(null, 10), 0, 'run 为空返回 0');
});

test('WB-NUM-10 药水：掉落、满栏、使用与非法索引', () => {
  eq(Object.keys(R.POTIONS).length, 7, '7 种药水（v3.0 新增 3 瓶）');
  eq(R.POTION_SLOTS, 3, '3 格药水');
  const r = { potions: [] };
  ok(R.addPotionToRun(r, 'fire_flask') === true && R.addPotionToRun(r, 'heal_brew') === true && R.addPotionToRun(r, 'swift_tonic') === true, '加 3 瓶成功');
  eq(R.addPotionToRun(r, 'iron_skin'), false, '第 4 瓶拒绝');
  eq(R.addPotionToRun(r, 'nope'), false, '未知药水拒绝');
  eq(r.potions.length, 3, '保持 3 瓶');
  const empty = () => ({ potions: [] });
  eq(R.rollPotionDrop(rngConst(0), empty(), 'normal'), 'fire_flask', 'rng=0 必掉第一种');
  eq(R.rollPotionDrop(rngConst(0.34), empty(), 'normal'), 'swift_tonic', '普通 0.34 掉落（7 池索引 2）');
  eq(R.rollPotionDrop(rngConst(0.35), empty(), 'normal'), null, '普通 0.35 临界不掉');
  ok(R.rollPotionDrop(rngConst(0.64), empty(), 'elite') !== null, '精英 0.64 掉落');
  eq(R.rollPotionDrop(rngConst(0.65), empty(), 'elite'), null, '精英 0.65 临界不掉');
  eq(R.rollPotionDrop(rngConst(0), r, 'elite'), null, '满栏不掉落');
  eq(R.rollPotionDrop(rngConst(0), null, 'normal'), null, 'run 为空不掉落');
  const st = () => ({ player: { hp: 50, maxHp: 78, block: 0, status: {} }, enemy: { hp: 30, block: 5, status: {} }, energy: 1 });
  let rp = R.makeRun(1, 'knight', 0); rp.potions = ['fire_flask'];
  let s = st(); let res = R.usePotion(rp, s, 0);
  eq([res.ok, res.dmg, res.absorbed, s.enemy.hp, s.enemy.block, rp.potions.length], [true, 7, 5, 23, 0, 0], '火焰药剂先破甲');
  rp = R.makeRun(1, 'knight', 0); rp.potions = ['fire_flask']; s = st(); s.enemy.hp = 5;
  res = R.usePotion(rp, s, 0); eq([res.died, s.enemy.hp], [true, 0], '火焰药剂致死');
  rp = R.makeRun(1, 'knight', 0); rp.potions = ['heal_brew']; s = st(); s.player.hp = 70;
  res = R.usePotion(rp, s, 0); eq([res.healed, s.player.hp], [8, 78], '治疗不超上限');
  rp = R.makeRun(1, 'knight', 0); rp.potions = ['swift_tonic']; s = st();
  res = R.usePotion(rp, s, 0); eq([res.value, s.energy], [2, 3], '迅捷 +2 能量');
  rp = R.makeRun(1, 'knight', 0); rp.potions = ['iron_skin']; s = st();
  res = R.usePotion(rp, s, 0); eq([res.value, s.player.block], [10, 10], '铁肤 +10 护甲');
  rp = R.makeRun(1, 'knight', 0); rp.potions = ['heal_brew'];
  eq([R.usePotion(rp, st(), -1).ok, R.usePotion(rp, st(), 1).ok, R.usePotion(rp, st(), 0.9).ok, rp.potions.length], [false, false, true, 0], '非法/越界/小数索引（0.9|0=0）');
  rp = { potions: ['nope', 'heal_brew'] };
  const st2 = st(); const bad = R.usePotion(rp, st2, 0);
  eq([bad.ok, rp.potions.length, rp.potions[0], st2.enemy.hp], [false, 1, 'heal_brew', 30], '损坏药水条目被移除且不生效');
  eq(R.usePotion(null, st(), 0).ok, false, 'run 为空返回 invalid');
  eq(R.usePotion(rp, null, 0).ok, false, 'state 为空返回 invalid');
});

test('WB-NUM-11 遗物、首领遗物、掉落与钩子', () => {
  eq(Object.keys(R.RELICS).length, 12, '12 件普通遗物（v3.0 新增 3 件）');
  eq(Object.keys(R.BOSS_RELICS).length, 4, '4 件首领遗物（v3.0 新增无昼残冕）');
  const run = { relics: [], potions: [] };
  eq(R.addRelicToRun(run, 'ember_crown'), true, '加入余烬王冠');
  eq(R.addRelicToRun(run, 'ember_crown'), false, '重复遗物拒绝');
  eq(R.addRelicToRun(run, 'bad'), false, '未知遗物拒绝');
  eq(run.relics, ['ember_crown'], '遗物列表不重复');
  eq([R.relicStartBlock(run), R.relicStartThorns(run), R.relicFirstTurnEnergy(run), R.relicExtraDraw(run)], [2, 0, 0, 0], '余烬王冠开局护甲 2');
  eq(R.hasRelic(run, 'ember_crown'), true, 'hasRelic 普通');
  for (const id of Object.keys(R.BOSS_RELICS)) ok(R.getRelic(id) && R.getRelic(id).boss, id + ' 可查询且 boss=true');
  const rich = { relics: [] };
  const pool = R.rollRelicDrop(rngConst(0), rich);
  ok(pool && !!R.RELICS[pool], 'rng=0 掉落第一件');
  const last = R.rollRelicDrop(rngConst(0.999999), rich);
  const allRelicKeys = Object.keys(R.RELICS);
  eq(last, allRelicKeys[allRelicKeys.length - 1], 'rng≈1 掉落最后一件');
  eq(R.rollRelicDrop(rngConst(0.5), { relics: Object.keys(R.RELICS) }), null, '已拥有全部普通遗物返回 null');
  const br = R.rollBossRelicChoices(rngConst(0.5), { relics: [] });
  eq(br.length, 3, '首领遗物三选一 3 件');
  eq(new Set(br).size, 3, '首领遗物候选无重复');
  eq(R.rollBossRelicChoices(rngConst(0.5), { relics: ['ashen_heart'] }).includes('ashen_heart'), false, '排除已拥有');
  eq(R.rollBossRelicChoices(rngConst(0.5), { relics: Object.keys(R.BOSS_RELICS) }), [], '全部拥有时返回空');
  const ah = R.makeRun(1, 'knight', 0); ah.relics = ['ashen_heart'];
  eq([R.relicPerTurnEnergy(ah), R.relicStartSelfDamage(ah), R.relicStartBlock(ah)], [1, 4, 0], '灰烬之心钩子');
  eq([R.relicEnergyBonusForTurn(ah, 1), R.relicEnergyBonusForTurn(ah, 2), R.relicEnergyBonusForTurn(ah, 3)], [1, 1, 0], '灰烬之心仅前 2 回合 +1 能量（v3.1）');
  const tg = { relics: ['titan_grip'] };
  eq([R.relicFirstAttackBonus(tg), R.relicDrawPenalty(tg)], [5, 1], '泰坦之握钩子（v3.1：首击 +5）');
  eq([R.relicDrawPenaltyForTurn(tg, 1), R.relicDrawPenaltyForTurn(tg, 2)], [1, 0], '泰坦之握仅第 1 回合少抽 1（v3.1）');
  const bc = { relics: ['blood_chalice'] };
  eq([R.relicStartStrength(bc), R.relicNoRestHeal(bc), R.relicCampHealMult(bc)], [3, false, 0.5], '血契圣杯钩子（v3.1：力量 3、篝火回复减半）');
  const br2 = { relics: ['blood_rose'] };
  eq(R.relicHealOnWin(br2), 4, '血蔷薇钩子');
  ok(R.relicFirstAttackBonus({ relics: ['war_fang'] }) === 2, '战牙首击 +2');
});

test('WB-NUM-12 商店：价格、边界金币、已售/已拥有/删牌', () => {
  eq(R.SHOP_PRICES, { card: { common: 20, uncommon: 35, rare: 55 }, relic: 55, remove: 25 }, '商店价格表（v3.1：20/35/55，删牌 25）');
  for (let i = 0; i < 30; i++) {
    const rng = R.mulberry32(1000 + i);
    const shop = R.rollShop(rng, { gold: 0, deck: [], relics: [] });
    eq(shop.cards.length, 3, '商店 3 张卡');
    eq(new Set(shop.cards.map((c) => c.id)).size, 3, '商店卡不重复');
    ok(shop.cards.every((c) => c.price === R.SHOP_PRICES.card[c.rarity] && !c.sold), '价格随稀有度');
    ok(shop.relic && !shop.relic.sold && shop.relic.price === 55, '商店遗物 55 金');
    eq([shop.removePrice, shop.removed], [25, false], '删牌 25 金未用');
  }
  const run = R.makeRun(12345, 'knight', 0);
  const shop = R.rollShop(rngConst(0), run); // 三张 common 20 金
  const c0 = shop.cards[0];
  run.gold = 19;
  let res = R.shopBuyCard(run, shop, 0);
  eq([res.ok, res.reason, run.gold, shop.cards[0].sold, run.deck.length], [false, 'gold', 19, false, 24], '金币差 1 买不了');
  run.gold = 20;
  res = R.shopBuyCard(run, shop, 0);
  eq([res.ok, run.gold, shop.cards[0].sold, run.deck.length, run.deck[24].id], [true, 0, true, 25, c0.id], '恰好 20 金可买');
  res = R.shopBuyCard(run, shop, 0);
  eq([res.ok, res.reason, run.gold, run.deck.length], [false, 'sold', 0, 25], '已售卡不重复扣钱');
  run.gold = 100;
  eq([R.shopBuyCard(run, shop, -1).ok, R.shopBuyCard(run, shop, 9).ok, run.gold], [false, false, 100], '非法卡位不扣钱');
  run.relics = [];
  run.gold = 54;
  res = R.shopBuyRelic(run, shop);
  eq([res.ok, res.reason, run.gold, shop.relic.sold], [false, 'gold', 54, false], '遗物差 1 金买不了');
  run.gold = 55;
  res = R.shopBuyRelic(run, shop);
  eq([res.ok, run.gold, shop.relic.sold, run.relics.length], [true, 0, true, 1], '恰好 55 金买遗物');
  res = R.shopBuyRelic(run, shop);
  ok(!res.ok && res.reason === 'sold', '已售遗物拒绝');
  let s2 = R.rollShop(rngConst(0), { gold: 0, deck: [], relics: Object.keys(R.RELICS) });
  eq(s2.relic, null, '已拥有全部普通遗物时商店无遗物');
  run.gold = 24;
  res = R.shopRemoveCard(run, shop, run.deck[0].uid);
  eq([res.ok, res.reason, run.gold, shop.removed, run.deck.length], [false, 'gold', 24, false, 25], '删牌差 1 金拒绝');
  run.gold = 25;
  res = R.shopRemoveCard(run, shop, run.deck[0].uid);
  eq([res.ok, run.gold, shop.removed, run.deck.length], [true, 0, true, 24], '删牌 25 金成功');
  const one = { gold: 30, deck: [{ uid: 'only', id: 'zhanhun' }] };
  const sOne = { removePrice: 30, removed: false };
  res = R.shopRemoveCard(one, sOne, 'only');
  eq([res.ok, res.reason, one.gold, one.deck.length, sOne.removed], [false, 'card', 30, 1, false], '最后一张牌不可删且不扣钱');
  const two = { gold: 100, deck: [{ uid: 'a', id: 'zhanhun' }] };
  eq(R.shopRemoveCard(two, { removePrice: 30, removed: false }, 'nope').ok, false, '未知 uid 删牌拒绝');
  eq(two.gold, 100, '未知 uid 不扣钱');
});

test('WB-NUM-13 篝火/升级/事件边界', () => {
  const r = R.makeRun(12345, 'knight', 0);
  const uid = r.deck.find((c) => c.id === 'zhanhun').uid;
  const inst = R.campfireUpgrade(r, uid);
  ok(inst && inst.upgraded === true, '锻造标记 upgraded');
  eq(R.campfireUpgrade(r, uid), null, '同一张牌不可重复升级');
  eq(R.campfireUpgrade(r, 'nope'), null, '未知牌不升级');
  const r0 = R.makeRun(12345, 'knight', 0);
  const u0 = r0.deck.find((c) => c.id === 'linghun');
  R.campfireUpgrade(r0, u0.uid);
  const upEff = R.effectiveCard(R.CARDS.linghun, r0.deck.find((c) => c.uid === u0.uid).upgraded);
  eq(upEff.cost, 0, '0 费牌升级仍 0 费');
  eq(upEff.draw, 1, '灵魂汲取升级后抽 1（v3.1：基础不抽牌，升级抽 1）');
  eq(R.CAMPFIRE_HEAL_RATIO, 0.25, '篝火回复比例 25%（v3.1）');
  const c1 = { hp: 50, maxHp: 78 };
  eq(R.campfireHeal(c1), 20, '篝火回复 round(78*0.25)=20');
  eq(c1.hp, 70, '篝火后 hp=70');
  eq(R.campfireHeal(c1), 8, '篝火不超上限');
  eq(c1.hp, 78, '回满');
  eq(R.campfireHeal(c1), 0, '满血篝火 +0');
  const r2 = R.makeRun(12345, 'knight', 0);
  r2.hp = 40;
  const uid2 = r2.deck.find((c) => c.id === 'zhanhun').uid;
  R.campfireUpgrade(r2, uid2);
  eq(r2.hp, 47, '锻造同时回复 8% 最大生命（v3.4：88*0.08≈7）');
  const E = R.EVENTS;
  eq(Object.keys(E).length, 5, '5 个事件（v3.0 新增潮下遗市）');
  let x = { hp: 40, maxHp: 78, gold: 30, deck: [], relics: [] };
  eq(R.canEventOption(x, 'healing_spring', 'drink'), true, '幽泉可饮');
  let out = R.applyEventOption(x, 'healing_spring', 'drink', rngConst(0.1));
  eq([out.ok, out.hp, x.hp], [true, 15, 55], '幽泉回复 15（返回变化量）');
  x.hp = 75; out = R.applyEventOption(x, 'healing_spring', 'drink', rngConst(0.1));
  eq([out.hp, x.hp], [3, 78], '幽泉不超上限');
  x = { hp: 40, maxHp: 78, gold: 30, deck: [], relics: [] };
  eq(R.canEventOption(x, 'blood_altar', 'offer'), true, '8 血献祭可支付（40>8）');
  x.hp = 8; eq(R.canEventOption(x, 'blood_altar', 'offer'), false, '恰好 8 血不能献祭（至少留 1）');
  x.hp = 9; out = R.applyEventOption(x, 'blood_altar', 'offer', rngConst(0)); ok(out.ok && x.hp === 1 && x.deck.length === 1, '9 血献祭剩 1 并加稀有牌');
  x.hp = 1; eq(R.canEventOption(x, 'blood_altar', 'offer'), false, '1 血不能献祭');
  x = { hp: 40, maxHp: 78, gold: 30, deck: [], relics: [] };
  eq(R.canEventOption(x, 'gamble_chest', 'bet'), true, '30 金可押注');
  x.gold = 19; eq(R.canEventOption(x, 'gamble_chest', 'bet'), false, '19 金无法押注');
  x.gold = 20; eq(R.canEventOption(x, 'gamble_chest', 'bet'), true, '恰好 20 金可押注');
  out = R.applyEventOption(x, 'gamble_chest', 'bet', rngConst(0.1));
  ok(out.ok && x.gold === 0 && out.effect === 'gamble' && x.relics.length === 1, '押注扣除 20 金并赢遗物');
  x = { hp: 40, maxHp: 78, gold: 20, deck: [], relics: [] };
  out = R.applyEventOption(x, 'gamble_chest', 'bet', rngConst(0.99));
  ok(out.ok && x.gold === 5, '押注失败返还 5 金');
  x = { hp: 40, maxHp: 78, gold: 20, deck: [], relics: Object.keys(R.RELICS) };
  out = R.applyEventOption(x, 'gamble_chest', 'bet', rngConst(0.1));
  ok(out.ok && x.gold === 40, '押注获胜但遗物全满则 +40 金');
  x = { hp: 40, maxHp: 78, gold: 0, deck: [], relics: [] };
  out = R.applyEventOption(x, 'ember_shrine', 'pray', rngConst(0));
  ok(out.ok && x.relics.length === 1 && out.relic, '圣火祈祷获得遗物');
  x = { hp: 40, maxHp: 78, gold: 0, deck: [], relics: Object.keys(R.RELICS) };
  out = R.applyEventOption(x, 'ember_shrine', 'pray', rngConst(0));
  ok(out.ok && out.gold === 30 && x.gold === 30, '遗物全满圣火改为 +30 金');
  x = { hp: 40, maxHp: 78, gold: 30, deck: [], relics: [] };
  out = R.applyEventOption(x, 'blood_altar', 'leave', rngConst(0));
  eq([out.ok, out.effect, out.hp, out.gold, out.card, out.relic, x.hp, x.gold, x.deck], [true, 'none', 0, 0, null, null, 40, 30, []], '离开选项零变化');
  out = R.applyEventOption({ hp: 3, gold: 0 }, 'blood_altar', 'offer', rngConst(0));
  eq([out.ok, out.reason], [false, 'hp'], '生命不足返回 hp 原因');
  out = R.applyEventOption({ hp: 40, gold: 5 }, 'gamble_chest', 'bet', rngConst(0));
  eq([out.ok, out.reason], [false, 'gold'], '金币不足返回 gold 原因');
  eq(R.applyEventOption(x, 'blood_altar', 'nope', rngConst(0)).ok, false, '未知选项拒绝');
  eq(R.applyEventOption(x, 'nope', 'leave', rngConst(0)).ok, false, '未知事件拒绝');
});

test('WB-MAP-01 双幕地图生成不变量（200 种子 × 2 幕）', () => {
  const finalBosses = new Set();
  for (let seed = 1; seed <= 200; seed++) {
    for (let ch = 1; ch <= 2; ch++) {
      const map = R.genMap(seed, ch);
      const again = R.genMap(seed, ch);
      eq(again.nodes.map((n) => n.id + ':' + n.kind + ':' + (n.enemyId || '')).join('|'), map.nodes.map((n) => n.id + ':' + n.kind + ':' + (n.enemyId || '')).join('|'), '同种子确定性 ' + seed + '/' + ch);
      eq(map.nodes.length, 17, '17 节点');
      eq(map.rows.map((r) => r.length).join(','), '1,3,3,3,3,3,1', '每层数量 1/3/3/3/3/3/1');
      eq(map.startId, 'r0c1', '起点 id r0c1（单节点层居中列）');
      eq(map.bossId, 'r6c1', '首领 id r6c1');
      const idset = new Set(map.nodes.map((n) => n.id));
      eq(idset.size, 17, '节点 id 唯一');
      for (const n of map.nodes) {
        ok(n.id === 'r' + n.row + 'c' + n.col, n.id + ' id 与坐标一致');
        ok(n.row >= 0 && n.row <= 6 && n.col >= 0 && n.col < R.MAP_COLS, n.id + ' 坐标合法');
        ok(n.name && typeof n.kind === 'string', n.id + ' 有名称/类型');
        if (n.kind === 'battle' || n.kind === 'elite' || n.kind === 'boss') ok(!!R.ENEMIES[n.enemyId], n.id + ' 敌人合法');
        else eq(n.enemyId || null, null, n.id + ' 非战斗节点无敌人');
        for (const nid of n.next) {
          const nx = R.getMapNode(map, nid);
          ok(nx && nx.row === n.row + 1, n.id + ' 只连下一层');
          if (map.rows[n.row].length > 1 && map.rows[n.row + 1].length > 1) ok(Math.abs(nx.col - n.col) <= 1, n.id + ' 相邻列连接');
        }
      }
      const seen = new Set([map.startId]);
      const q = [R.getMapNode(map, map.startId)];
      while (q.length) {
        const cur = q.shift();
        for (const nid of cur.next) if (!seen.has(nid)) { seen.add(nid); q.push(R.getMapNode(map, nid)); }
      }
      eq(seen.size, 17, '起点可达全部节点 seed ' + seed + ' ch ' + ch);
      const boss = map.nodes.find((n) => n.kind === 'boss');
      ok(boss && boss.row === 6, '首领在第 7 层');
      const rev = new Map(map.nodes.map((n) => [n.id, []]));
      for (const n of map.nodes) for (const nid of n.next) rev.get(nid).push(n.id);
      const back = new Set([boss.id]);
      const bq = [boss.id];
      while (bq.length) { const cur = bq.shift(); for (const p of rev.get(cur)) if (!back.has(p)) { back.add(p); bq.push(p); } }
      eq(back.size, 17, '全部节点可到首领 seed ' + seed + ' ch ' + ch);
      const start = R.getMapNode(map, map.startId);
      eq(start.next.length, 3, '起点连 3 节点');
      eq(start.row, 0, '起点在第 1 层');
      if (ch === 2) finalBosses.add(boss.enemyId);
    }
  }
  eq([...finalBosses], ['eclipse'], '第二幕首领固定 eclipse');
  eq(R.genMap(12345, 1).nodes.find((n) => n.kind === 'boss').enemyId, 'molge', '种子 12345 第一幕首领 molge');
  eq(R.genMap(12346, 1).nodes.find((n) => n.kind === 'boss').enemyId, 'molge', '种子 12346 第一幕首领仍为 molge（v3.1：第一幕首领固定，薇尔移至第二幕中段）');
  eq(R.genMap(12346, 2).nodes.find((n) => n.kind === 'boss').enemyId, 'eclipse', '种子 12346 第二幕首领 eclipse');
  eq(R.genMap(12346, 2).nodes.find((n) => n.kind === 'elite' && n.row === 2).enemyId, 'veil_bound', '第二幕第 3 层精英固定为被借口的永夜女皇·薇尔（v3.1）');
});

test('WB-MAP-02 地图节点敌人分段与可达集合边界', () => {
  const map = R.genMap(12345, 1);
  for (const n of map.nodes) {
    if (['battle', 'elite', 'boss'].includes(n.kind)) {
      const enc = R.mapNodeEncounter(n);
      ok(enc && enc.enemyId && enc.hpMult > 0 && Number.isFinite(enc.atkBonus) && enc.floor >= 0 && enc.floor <= 2, n.id + ' 遭遇元数据合法');
      const e = R.scaleEnemy(enc.enemyId, { floor: enc.floor, ascension: 0, hpMult: enc.hpMult, atkBonus: enc.atkBonus });
      ok(e.maxHp > 0 && e.intent.attack[0] > 0, n.id + ' 缩放后有效');
    } else {
      eq(R.mapNodeEncounter(n), null, n.id + ' 非战斗节点 encounter=null');
    }
    eq(typeof R.mapNodeGold(n), 'number', n.id + ' 金币返回数字');
  }
  eq(R.mapNodeEncounter(null), null, 'mapNodeEncounter(null)=null');
  const run = R.makeRun(12345, 'knight', 0);
  eq(R.reachableMapNodes(map, run).map((n) => n.id), [map.startId], '新局仅可达起点节点');
  run.mapPath = [map.startId]; run.mapPos = map.startId;
  eq(R.reachableMapNodes(map, run).map((n) => n.id), ['r1c0', 'r1c1', 'r1c2'], '起点完成后可达第 2 层 3 节点');
  run.mapPos = 'r1c0';
  eq(R.reachableMapNodes(map, run).map((n) => n.id), ['r2c0', 'r2c1'], '第 2 层 shop 节点连下一层 2 节点');
  run.mapPos = map.bossId;
  eq(R.reachableMapNodes(map, run), [], '首领后无可达节点');
  run.mapPos = 'nope';
  eq(R.reachableMapNodes(map, run).map((n) => n.id), [map.startId], '非法 mapPos 回退起点');
  eq(R.getMapNode(map, 'nope'), null, 'getMapNode 不存在的 id 返回 null');
  eq(R.reachableMapNodes(null, run), [], 'map 为空返回 []');
  eq(R.mapNodeGold({ kind: 'boss' }), 70, '首领金币 70');
  eq(R.mapNodeGold({ kind: 'elite' }), 60, '精英金币 60（v3.1：55 → 60）');
  eq(R.mapNodeGold({ kind: 'battle' }), 35, '普通战金币 35');
});

test('WB-META-01 记录、解锁与每日挑战边界', () => {
  eq(R.unlockedAscension(-5), 0, '负胜场解锁 0');
  eq([0, 1, 2, 3, 4, 5, 99].map((w) => R.unlockedAscension(w)), [0, 1, 2, 3, 4, 5, 5], '胜场解锁进阶 0..5 封顶');
  eq([[0, 0], [0, 1], [1, 1], [4, 5]].map((p) => R.isAscensionUnlocked(p[0], p[1])), [true, false, true, false], '进阶解锁判断（wins, asc）');
  const rec = R.normalizeRecords({ version: 1, runs: -3, wins: 1e9, bestTurns: 0, bestDmg: -9, bestHit: '12' });
  eq([rec.runs, rec.wins, rec.bestTurns, rec.bestDmg, rec.bestHit], [0, 0, null, 0, 0], '记录清洗：负 runs→0、wins 不超 runs、字符串 bestHit→0');
  eq(R.normalizeRecords({ version: 99, runs: 5, wins: 5 }), R.emptyRecords(), '错误版本重置记录');
  eq(R.normalizeRecords(null), R.emptyRecords(), 'null 重置记录');
  const r1 = R.updateRecords(R.emptyRecords(), 'lose', { turns: 5, dmgDealt: 30, maxHit: 12 });
  eq([r1.records.runs, r1.records.wins, r1.records.bestTurns, r1.records.bestDmg, r1.records.bestHit, r1.newRecords.slice().sort()], [1, 0, null, 30, 12, ['bestDmg', 'bestHit']], '败局也可刷新伤害/最高单次，不写最佳回合');
  const r2 = R.updateRecords(r1.records, 'win', { turns: 5, dmgDealt: 30, maxHit: 12 });
  eq([r2.records.wins, r2.records.bestTurns, r2.newRecords], [1, 5, ['bestTurns']], '首胜仅新增最佳回合');
  const r3 = R.updateRecords(r2.records, 'win', { turns: 6, dmgDealt: 31, maxHit: 8 });
  eq([r3.records.bestTurns, r3.records.bestDmg, r3.newRecords], [5, 31, ['bestDmg']], '更差回合不覆盖；更高伤害更新');
  eq(R.dateKeyOf(new Date(2026, 11, 19)), '2026-12-19', 'dateKeyOf(Date)');
  eq(R.dateKeyOf('2026-12-19'), '2026-12-19', 'dateKeyOf(字符串)');
  const d1 = R.dailySeed('2026-12-19'), d2 = R.dailySeed('2026-12-19');
  eq([d1, d2, d1 >= 100000 && d1 <= 999999], [d1, d1, true], '每日种子确定且 6 位');
  const dc = R.dailyChallenge(new Date(2026, 11, 19));
  ok(dc.seed >= 100000 && dc.seed <= 999999 && R.DAILY_ASCENSION_POOL.indexOf(dc.ascension) >= 0 && R.DAILY_CHAR_POOL.indexOf(dc.charId) >= 0 && dc.date === '2026-12-19', '每日挑战字段（v3.1：进阶 0–2 + 三名初始角色按日期轮换）');
  let daily = R.normalizeDaily(null);
  let u = R.updateDaily(daily, '2026-12-19', 'win', { turns: 10, dmgDealt: 100, maxHit: 20 });
  eq([u.date, u.cleared, u.bestTurns, u.lastResult], ['2026-12-19', true, 10, 'win'], '首次每日记录');
  u = R.updateDaily(u, '2026-12-19', 'win', { turns: 12, dmgDealt: 80, maxHit: 15 });
  eq([u.cleared, u.bestTurns], [true, 10], '每日不覆盖较差回合');
  u = R.updateDaily(u, '2026-12-20', 'lose', { turns: 3, dmgDealt: 5, maxHit: 2 });
  eq([u.date, u.cleared, u.bestTurns, u.lastResult], ['2026-12-20', false, null, 'lose'], '跨天重置每日成绩');
  eq(R.normalizeDaily({ version: 1, date: 'bad', bestTurns: -1 }).date, '', '非法日期重置');
  eq(R.normalizeDaily({ version: 1, date: '2026-12-19', bestTurns: 8, lastResult: 'win', cleared: 1 }).bestTurns, 8, '合法每日字段保留');
});

test('WB-META-02 成就 38 项与边界判定', () => {
  eq(Object.keys(R.ACHIEVEMENTS).length, 38, '38 项成就（v3.0 新增 8 项 + v3.1 中期成就 6 项）');
  eq(R.countAchievements(R.emptyAchievements()), 0, '初始 0 成就');
  const winRun = (over) => Object.assign(R.makeRun(12345, 'knight', 0), {
    hp: 40, maxHp: 78, battlesWon: 2, daily: null,
    stats: { turns: 30, dmgDealt: 200, maxHit: 20 },
    relics: [], deck: R.makeRun(12345, 'knight', 0).deck,
    charId: 'knight', ascension: 0, chapter: 1
  }, over || {});
  let ar = R.evaluateAchievements(R.emptyAchievements(), 'win', winRun(), { at: 1700000000000 });
  ok(ar.newlyUnlocked.includes('first_win') && ar.newlyUnlocked.includes('win_knight'), '首胜/骑士胜解锁');
  eq(ar.achievements.unlocked.first_win, 1700000000000, '解锁时间戳写入');
  ar = R.evaluateAchievements(ar.achievements, 'win', winRun(), { at: 1700000000001 });
  ok(!ar.newlyUnlocked.includes('first_win'), '成就不重复解锁');
  let r = R.evaluateAchievements(R.emptyAchievements(), 'lose', winRun({ stats: { turns: 5, dmgDealt: 50, maxHit: 30 } }), { at: 1 });
  ok(r.newlyUnlocked.includes('burst_30') && !r.newlyUnlocked.includes('first_win'), '败局也可解锁 burst_30，不解锁胜场类');
  r = R.evaluateAchievements(R.emptyAchievements(), 'win', winRun({ ascension: 1 }), { at: 1 });
  ok(r.newlyUnlocked.includes('asc1_clear') && !r.newlyUnlocked.includes('asc3_clear'), '进阶 1 边界');
  r = R.evaluateAchievements(R.emptyAchievements(), 'win', winRun({ ascension: 3 }), { at: 1 });
  ok(r.newlyUnlocked.includes('asc3_clear') && !r.newlyUnlocked.includes('asc5_clear'), '进阶 3 边界');
  r = R.evaluateAchievements(R.emptyAchievements(), 'win', winRun({ ascension: 5 }), { at: 1 });
  ok(r.newlyUnlocked.includes('asc5_clear'), '进阶 5 解锁');
  r = R.evaluateAchievements(R.emptyAchievements(), 'win', winRun({ stats: { turns: 20, dmgDealt: 1, maxHit: 2 } }), { at: 1 });
  ok(r.newlyUnlocked.includes('speed_20') && !r.newlyUnlocked.includes('burst_30'), '20 回合边界（含）');
  r = R.evaluateAchievements(R.emptyAchievements(), 'win', winRun({ stats: { turns: 60, dmgDealt: 1, maxHit: 2 } }), { at: 1 });
  ok(r.newlyUnlocked.includes('speed_20'), '60 回合边界（含，v3.0 阈值）');
  r = R.evaluateAchievements(R.emptyAchievements(), 'win', winRun({ stats: { turns: 61, dmgDealt: 1, maxHit: 2 } }), { at: 1 });
  ok(!r.newlyUnlocked.includes('speed_20'), '61 回合不解锁速通（v3.0 阈值 60）');
  r = R.evaluateAchievements(R.emptyAchievements(), 'win', winRun({ deck: new Array(30).fill({ id: 'zhanhun' }) }), { at: 1 });
  ok(r.newlyUnlocked.includes('deck_30'), '30 张牌解锁');
  r = R.evaluateAchievements(R.emptyAchievements(), 'win', winRun({ deck: new Array(29).fill({ id: 'zhanhun' }) }), { at: 1 });
  ok(!r.newlyUnlocked.includes('deck_30'), '29 张牌不解锁');
  r = R.evaluateAchievements(R.emptyAchievements(), 'win', winRun({ relics: ['ember_crown', 'swift_feather', 'war_fang', 'soul_lantern', 'thorn_heart'] }), { at: 1 });
  ok(r.newlyUnlocked.includes('relic_5'), '5 遗物解锁');
  r = R.evaluateAchievements(R.emptyAchievements(), 'win', winRun({ hp: 78, maxHp: 78 }), { at: 1 });
  ok(r.newlyUnlocked.includes('flawless'), '满血胜利解锁');
  r = R.evaluateAchievements(R.emptyAchievements(), 'lose', winRun({ hp: 78, maxHp: 78 }), { at: 1 });
  ok(!r.newlyUnlocked.includes('flawless'), '败局不解锁无伤');
  r = R.evaluateAchievements(R.emptyAchievements(), 'win', winRun({ daily: '2026-12-19' }), { at: 1 });
  ok(r.newlyUnlocked.includes('daily_clear'), '每日胜利解锁');
  r = R.evaluateAchievements(R.emptyAchievements(), 'win', winRun({ charId: 'pyromancer' }), { at: 1 });
  ok(r.newlyUnlocked.includes('win_pyromancer') && !r.newlyUnlocked.includes('win_knight'), '按角色解锁');
  r = R.evaluateAchievements(R.emptyAchievements(), 'win', winRun({ charId: 'bonewalker' }), { at: 1 });
  ok(r.newlyUnlocked.includes('win_bonewalker'), '使徒解锁');
  r = R.evaluateAchievements(R.emptyAchievements(), 'act1_clear', winRun(), { at: 1, only: ['act1_clear'], clearedAct1: true });
  eq(r.newlyUnlocked, ['act1_clear'], '幕间定向 only 解锁 act1_clear');
  r = R.evaluateAchievements(R.emptyAchievements(), 'win', winRun({ chapter: 2 }), { at: 1 });
  ok(r.newlyUnlocked.includes('act1_clear') && r.newlyUnlocked.includes('first_win'), '第二章通关补解锁 act1_clear');
  r = R.evaluateAchievements(R.emptyAchievements(), 'win', winRun({ gold: 300 }), { at: 1 });
  ok(r.newlyUnlocked.includes('rich_300'), '300 金币解锁');
  r = R.evaluateAchievements(R.emptyAchievements(), 'win', winRun({ gold: 299 }), { at: 1 });
  ok(!r.newlyUnlocked.includes('rich_300'), '299 金币不解锁');
  eq(R.normalizeAchievements({ version: 99, unlocked: { first_win: 1 } }), R.emptyAchievements(), '成就版本错误重置');
  const na = R.normalizeAchievements({ version: 1, unlocked: { first_win: -5, nope: 10, burst_30: 0 } });
  eq(Object.keys(na.unlocked), ['burst_30'], '成就清洗：负时间/未知 id 过滤，0 保留');
  eq(R.countAchievements(na), 1, 'countAchievements 计数');
  const atNeg = R.evaluateAchievements(R.emptyAchievements(), 'win', winRun(), { at: -5 });
  eq(atNeg.achievements.unlocked.first_win, 0, 'at=-5 夹取到 0（v2.0 ISSUE-03 修复）');
});

test('WB-META-03 历史对局清洗、截断与字段边界', () => {
  eq(R.HISTORY_MAX, 20, '历史上限 20');
  eq(R.normalizeHistory(null), R.emptyHistory(), 'null 清空历史');
  eq(R.normalizeHistory({ version: 99, list: [{}] }), R.emptyHistory(), '版本错误清空');
  const bad = R.normalizeHistory({ version: 1, list: [null, {}, { result: 'nope' }, { result: 'win', charId: 'nope', seed: 0 }, 5] });
  eq(bad.list.length, 1, '无效历史条目被过滤');
  eq([bad.list[0].result, bad.list[0].charId, bad.list[0].seed], ['win', 'knight', 1], '合法条目缺省值（seed 0 钳制到 1）');
  const entry = R.makeHistoryEntry('win', Object.assign(R.makeRun(12345, 'pyromancer', 2), { chapter: 2, battlesWon: 7, stats: { turns: 31, dmgDealt: 420, maxHit: 33 } }), { at: 1700000000000, daily: '2026-12-19' });
  eq([entry.result, entry.charId, entry.ascension, entry.seed, entry.chapter, entry.turns, entry.dmgDealt, entry.maxHit, entry.battlesWon, entry.deckSize, entry.gold, entry.relics, entry.hp, entry.maxHp, entry.at], ['win', 'pyromancer', 2, 12345, 2, 31, 420, 33, 7, 24, 0, 0, 84, 84, 1700000000000], '历史条目字段完整');
  eq(entry.daily, '2026-12-19', '历史条目保留 daily 字段（v2.0 ISSUE-02 升级 HISTORY_VERSION=2）');
  let h = R.emptyHistory();
  for (let i = 1; i <= 25; i++) h = R.addHistoryEntry(h, R.makeHistoryEntry('win', R.makeRun(i, 'knight', 0), { at: i }));
  eq([h.list.length, h.list[0].seed, h.list[19].seed], [20, 25, 6], '保留最近 20 局、最新在前');
  const before = clone(h);
  eq(R.addHistoryEntry(h, null), h, '无效条目不变');
  eq(h, before, '不修改原历史对象');
  const dailyH = R.addHistoryEntry(R.emptyHistory(), R.makeHistoryEntry('win', R.makeRun(1, 'knight', 0), { daily: '2026-12-19' }));
  eq(dailyH.list.length, 1, '带 daily 选项仍正常入库');
  const badEntry = R.makeHistoryEntry('invalid', R.makeRun(1, 'knight', 0));
  ok(badEntry === null || badEntry.result !== 'invalid', '非法 result 被拒或回退');
});

test('WB-META-04 分享码/种子解析边界与往返', () => {
  for (const seed of [1, 2, 12345, 999999, 0x7fffffff, 0xffffffff]) {
    for (const ch of ['k', 'p', 'b']) {
      for (const asc of [0, 1, 3, 5]) {
        const charId = ch === 'k' ? 'knight' : ch === 'p' ? 'pyromancer' : 'bonewalker';
        const code = R.encodeShareCode(seed, charId, asc);
        const d = R.decodeShareCode(code);
        ok(d && d.seed === seed && d.charId === charId && d.ascension === asc && d.code === code, code + ' 往返一致');
      }
    }
  }
  eq(R.encodeShareCode(12345, 'knight', 0), 'CB1.9ix.k0', '已知案例 CB1.9ix.k0');
  eq(R.decodeShareCode('cb1.9ix.k0').seed, 12345, '分享码大小写不敏感');
  eq(R.decodeShareCode('CB1.9ix.K0').charId, 'knight', '角色码大小写不敏感');
  eq(R.decodeShareCode('  CB1.9ix.k0  ').charId, 'knight', '分享码允许首尾空格');
  eq(R.encodeShareCode(0, 'nope', 99), 'CB1.1.k5', '非法参数回退：seed 0→1、角色→knight、进阶→5');
  const bads = ['', 'CB2.1.k0', 'CB1.k0', 'CB1.zzzzzzz.k0', 'CB1.0.k0', 'CB1.9ix.x0', 'CB1.9ix.k6', 'CB1.9ix.k', 'CB1..k0', null, undefined, 123];
  for (const b of bads) eq(R.decodeShareCode(b), null, '非法分享码拒绝: ' + String(b));
  eq(R.parseSeedInput('1'), { seed: 1, charId: null, ascension: null, share: false }, '最小种子 1');
  eq(R.parseSeedInput(' 42 ').seed, 42, '去空格');
  eq(R.parseSeedInput(String(0xffffffff)).seed, 0xffffffff, '最大种子 4294967295');
  eq(R.parseSeedInput(12345).seed, 12345, '数字参数');
  const sh = R.parseSeedInput('CB1.9ix.b3');
  eq([sh.seed, sh.charId, sh.ascension, sh.share], [12345, 'bonewalker', 3, true], '分享码输入解析');
  for (const b of ['0', '-1', '4294967296', '12.5', 'abc', '', ' ', 0, -2, 1.5, NaN, Infinity, null, undefined, {}]) {
    eq(R.parseSeedInput(b), null, '非法种子拒绝: ' + String(b));
  }
  eq(R.makeShareCode(R.makeRun(12345, 'bonewalker', 0)), 'CB1.9ix.b0', 'makeShareCode 一致');
  eq(R.makeShareCode(R.makeRun(0, 'knight', 9)), 'CB1.1.k5', 'makeShareCode 清洗边界');
  eq(R.makeShareCode(null), 'CB1.1.k0', 'makeShareCode(null) 回退默认');
});

test('WB-SAVE-01 normalizeSettings 兼容/非法值/边界', () => {
  const def = R.normalizeSettings(null);
  eq([def.preset, def.sfxVol, def.bgmVol, def.ambVol, def.muted, def.anim, def.lang, def.colorblind, def.uiScale], ['A', 0.9, 0.8, 0.55, false, 'full', 'zh', false, 1], '默认设置');
  const s = R.normalizeSettings({ preset: 'B', sfxVol: 2.5, bgmVol: -1, ambVol: 0, muted: 1, anim: 'lite', lang: 'en', colorblind: true, uiScale: 1.15 });
  eq([s.preset, s.sfxVol, s.bgmVol, s.ambVol, s.muted, s.anim, s.lang, s.colorblind, s.uiScale], ['B', 2, 0, 0, true, 'lite', 'en', true, 1.15], '合法值保留/音量钳制 0..2');
  const bad = R.normalizeSettings({ preset: 'C', sfxVol: 'x', bgmVol: NaN, ambVol: Infinity, muted: 0, anim: 'nope', lang: 'fr', colorblind: 'yes', uiScale: 2 });
  eq([bad.preset, bad.sfxVol, bad.bgmVol, bad.ambVol, bad.muted, bad.anim, bad.lang, bad.colorblind, bad.uiScale], ['A', 0.9, 0.8, 0.55, false, 'full', 'zh', false, 1], '非法值回退（colorblind 非布尔回退 false）');
  for (const scale of [0.85, 1, 1.15]) eq(R.normalizeSettings({ uiScale: scale }).uiScale, scale, '缩放合法值 ' + scale);
  for (const scale of [0.5, 0.849, 1.16, '1.15', null, undefined, NaN]) eq(R.normalizeSettings({ uiScale: scale }).uiScale, 1, '缩放非法值回退 1');
  eq(R.normalizeSettings({ anim: 'off' }).anim, 'off', 'anim off');
  eq(R.normalizeSettings({ muted: 'false' }).muted, false, '字符串 false 按严格布尔解析为 false（v2.0 ISSUE-03 修复）');
});

test('WB-SAVE-02 normalizeRun 边界/损坏/去重/夹取', () => {
  eq(R.normalizeRun(null), null, 'null→null');
  eq(R.normalizeRun([]), null, '数组→null');
  eq(R.normalizeRun({}), null, '无牌组→null');
  eq(R.normalizeRun({ deck: [{ id: 'nope' }] }), null, '全部非法牌→null');
  const base = clone(R.makeRun(12345, 'pyromancer', 2));
  base.floor = 4; base.hp = 50; base.mapPos = 'r4c1'; base.mapPath = ['r0c0', 'r1c0', 'r2c0', 'r3c0', 'r4c1'];
  base.chapter = 2; base.potions = ['fire_flask', 'heal_brew'];
  base.deck[0].upgraded = true;
  const n = R.normalizeRun(JSON.parse(JSON.stringify(base)));
  eq([n.seed, n.charId, n.ascension, n.chapter, n.hp, n.maxHp, n.floor, n.mapPos, n.deck.length, n.deck[0].upgraded, n.potions.length], [12345, 'pyromancer', 2, 2, 50, 84, 4, 'r4c1', 24, true, 2], '正常存档清洗后字段保持');
  const clamped = R.normalizeRun({ deck: [{ id: 'zhanhun' }, { id: 'zhanhun' }, { id: 'zhanhun' }], hp: -50, maxHp: -5, gold: -99, floor: 99, chapter: 99, ascension: 99, battlesWon: -3, potions: ['fire_flask', 'heal_brew', 'swift_tonic', 'iron_skin', 'bad'], relics: ['ember_crown', 'ember_crown', 'bad'], seed: 0, stats: { turns: -5, dmgDealt: -1, maxHit: 'x' } });
  ok(clamped, '最小合法 run 可清洗');
  eq([clamped.hp, clamped.maxHp, clamped.gold, clamped.floor, clamped.chapter, clamped.ascension, clamped.battlesWon, clamped.seed], [1, 1, 0, 6, 3, 5, 0, 1], '数值钳制（floor 上限 6 / chapter 上限 3 / 其他）');
  eq([clamped.potions.length, clamped.relics.length], [3, 1], '药水最多 3/遗物去重');
  eq([clamped.stats.turns, clamped.stats.dmgDealt, clamped.stats.maxHit], [0, 0, 0], '负统计归零');
  const dup = R.normalizeRun({ deck: [{ uid: 'same', id: 'zhanhun' }, { uid: 'same', id: 'liekong' }, { uid: 'same', id: 'yujin' }, { uid: 'x', id: 'zhanhun' }] });
  eq(new Set(dup.deck.map((c) => c.uid)).size, 4, '重复 uid 被重排');
  eq(dup.deck.length, 4, '牌组数量保持');
  const badPos = R.normalizeRun({ deck: [{ id: 'zhanhun' }], mapPos: 'r9c9', mapPath: ['r0c0', 'r0c0', 'bad', 'r1c0'] });
  eq([badPos.mapPos, badPos.floor], [null, 0], '非法 mapPos 置空且 floor 回 0');
  const mergedPath = R.normalizeRun({ deck: [{ id: 'zhanhun' }], mapPos: 'r1c0', mapPath: ['r0c0', 'r1c0', 'r1c0'] });
  eq([mergedPath.mapPos, mergedPath.floor], ['r1c0', 1], '合法 mapPos 取层数');
  const unknownChar = R.normalizeRun({ deck: [{ id: 'zhanhun' }], charId: 'nope' });
  eq(unknownChar.charId, 'knight', '未知角色回退');
});

test('WB-SAVE-03 makeSave/normalizeSave 清洗与模糊健壮性', () => {
  const run = R.makeRun(12345, 'bonewalker', 3);
  run.hp = 44; run.gold = 77; run.chapter = 2; run.mapPos = 'r2c1'; run.mapPath = ['r0c0', 'r1c2', 'r2c1'];
  const sv = R.makeSave(run, { settings: { lang: 'en', uiScale: 1.15, colorblind: true }, records: { version: 1, runs: 5, wins: 3, bestTurns: 9, bestDmg: 99, bestHit: 30 } });
  eq([sv.schemaVersion, sv.run.seed, sv.run.chapter, sv.settings.lang, sv.settings.uiScale, sv.settings.colorblind, sv.records.wins], [R.SAVE_VERSION, 12345, 2, 'en', 1.15, true, 3], 'makeSave 字段');
  ok(typeof sv.savedAt === 'number' && sv.savedAt > 0, 'savedAt 写入');
  const round = R.normalizeSave(JSON.parse(JSON.stringify(sv)));
  eq(JSON.stringify(round), JSON.stringify(sv), 'makeSave→JSON→normalizeSave 无损往返');
  eq([R.normalizeSave(null), R.normalizeSave({}), R.normalizeSave({ schemaVersion: 1, run }), R.normalizeSave({ schemaVersion: 2 }), R.normalizeSave({ schemaVersion: 2, run: { deck: [] } })], [null, null, null, null, null], '无效存档返回 null');
  const weird = R.normalizeSave({ schemaVersion: 2, savedAt: -5, run: { deck: [{ id: 'zhanhun' }], hp: 1e12, maxHp: 1e12 }, settings: null, records: 'bad', unlocks: 'bad' });
  ok(weird && weird.run && weird.settings && weird.records && weird.unlocks, '缺省块补齐');
  ok(weird.savedAt >= 0 && Number.isFinite(weird.run.hp) && Number.isFinite(weird.run.maxHp), '异常大数/负时间不产生 NaN');
  ok(weird.records.runs === 0 && typeof weird.unlocks === 'object', 'records/unlocks 清洗');
  eq(R.makeSave(null, {}), null, 'makeSave(null)=null');
  const fuzz = [undefined, true, 0, 'x', [], [1, 2], { run: 'x' }, { schemaVersion: 2, run: 7 }, { schemaVersion: 2, run: { deck: [{ id: 'zhanhun' }], stats: 'x', mapPath: 'x' } }];
  for (const f of fuzz) { const out = R.normalizeSave(f); ok(out === null || (out && out.schemaVersion === 2 && out.run && Array.isArray(out.run.deck)), '模糊输入不抛错: ' + JSON.stringify(f)); }
});

test('WB-CORE-01 战斗创建/出牌/能量边界', () => {
  const st = R.createState(R.DEFAULT_CONFIG, 'hound', R.scaleEnemy('hound', { floor: 0, ascension: 0 }));
  eq([st.player.maxHp, st.enemy.hp, st.energy, st.turn, st.player.block, st.enemy.status.thorns], [78, 60, 3, 'player', 0, 0], '初始状态');
  ok(R.canPlay({ id: 'zhanhun', cost: 2 }, 3) === true, '3 能量可出 2 费');
  eq(R.canPlay({ id: 'zhanhun', cost: 4 }, 3), false, '能量不足不可出');
  eq(R.canPlay({ id: 'zhanhun', cost: 3 }, 3), true, '能量恰好相等可出');
  eq(R.canPlay({ id: 'zhanhun', cost: 0 }, 0), true, '0 费在 0 能量可出');
  eq(R.canPlay({ id: 'zhanhun', cost: 1 }, 0), false, '1 费在 0 能量不可出');
  eq(R.canPlay(null, 3), false, 'canPlay(null) 返回 false');
  eq(R.canPlay({ cost: 0 }, -1), false, '负能量不可出 0 费');
  const deck = R.makeDeck(R.mulberry32(1), R.DECK.map((id) => ({ id })));
  eq(deck.length, 24, 'makeDeck 保留全部牌');
  eq(new Set(deck.map((c) => c.uid)).size, 24, 'makeDeck 生成唯一 uid');
  const upDeck = R.makeDeck(R.mulberry32(1), [{ uid: 'u1', id: 'zhanhun', upgraded: true }, { id: 'liekong' }]);
  ok(upDeck.find((c) => c.uid === 'u1').upgraded === true, 'makeDeck 保留 upgraded 标记');
  const run = R.makeRun(12345, 'knight', 0);
  const before = run.deck.length;
  const r = R.addCardToRun(run, 'zhanhun');
  ok(r && run.deck.length === before + 1 && run.deck[before].uid && run.deck[before].id === 'zhanhun', 'addCardToRun 新 uid');
  const rBad = R.addCardToRun(run, 'nope');
  eq(rBad, null, 'addCardToRun 未知卡返回 null');
  eq(run.deck.length, before + 1, '未知卡不加牌');
  eq(run.deck[before].upgraded, undefined, '新卡默认未升级');
  eq(R.getEncounter(99).enemyId, 'molge', 'getEncounter 越界回退首领');
  eq(R.getEncounter(-1).enemyId, 'hound', 'getEncounter 负数回退起点');
});

test('WB-CORE-02 随机数、洗牌与奖励保底', () => {
  const rng = R.mulberry32(12345);
  const a = [rng(), rng(), rng()];
  const rng2 = R.mulberry32(12345);
  eq(a, [rng2(), rng2(), rng2()], 'mulberry32 确定');
  ok(a.every((v) => v >= 0 && v < 1), '随机值 [0,1)');
  eq(R.mulberry32(0)(), R.mulberry32(0)(), 'seed 0 可用');
  const arr = [1, 2, 3, 4, 5];
  const ret = R.shuffle(arr, R.mulberry32(7));
  ok(ret === arr, 'shuffle 原地返回同一数组');
  eq(arr.slice().sort(), [1, 2, 3, 4, 5], 'shuffle 保持元素');
  eq(arr.join(','), '4,2,3,5,1', 'shuffle seed 7 可复现');
  const poolAll = new Set([...R.REWARD_POOL.common, ...R.REWARD_POOL.uncommon, ...R.REWARD_POOL.rare]);
  for (let sd = 1; sd <= 60; sd++) {
    const rw = R.rollRewards(R.mulberry32(sd), 0);
    eq(rw.length, 3, '奖励 3 张');
    eq(new Set(rw).size, 3, '奖励不重复');
    ok(rw.every((id) => poolAll.has(id)), '奖励均来自奖励池');
  }
  const rwLast = R.rollRewards(rngConst(0.999999), 0);
  eq([rwLast.length, new Set(rwLast).size], [3, 3], '极端 rng 奖励仍 3 张不重复');
  const w = R.rewardWeights(0);
  ok(w.common > w.uncommon && w.uncommon > w.rare, '0 层稀有度权重递减');
  ok(Math.abs(w.common + w.uncommon + w.rare - 1) < 1e-9, '权重和为 1');
  eq(R.rarityOf('zhanhun'), 'common', 'rarityOf common');
  eq(R.rarityOf('nope'), 'common', 'rarityOf 未知回退 common');
});

test('WB-CORE-03 遭遇/奖励金币与分支事件种子偏移', () => {
  eq(R.ENCOUNTERS.length, 3, '3 档遭遇');
  eq(R.ENCOUNTERS.map((e) => e.enemyId), ['hound', 'guard', 'molge'], '遭遇表敌人');
  eq(R.ENCOUNTERS.map((e) => e.kind), ['normal', 'elite', 'boss'], '遭遇类型');
  eq(R.runEnemyId({ floor: 0 }), 'hound', '第 1 层 hound');
  eq(R.runEnemyId({ floor: 1 }), 'guard', '第 2 层 guard');
  eq(R.runEnemyId({ floor: 6 }), 'molge', '首领层 molge');
  eq(R.runEnemyId({ floor: 999 }), 'molge', '越界首领');
  eq(R.runEnemyId({ floor: -10 }), 'hound', '负层 hound');
  eq(R.isFinalFloor({ floor: 1 }), false, '旧线性第 2 层非首领');
  eq(R.isFinalFloor({ floor: 2 }), true, '旧线性末层（RUN_FLOORS.length-1=2）首领（兼容旧档）');
  eq(R.isFinalFloor({ floor: 6 }), true, '6 层首领');
  eq(R.isFinalFloor({ floor: 5, seed: 12345, mapPos: 'r5c0' }), false, '地图模式按节点类型判定非首领');
  eq(R.isFinalFloor({ floor: 6, seed: 12345, mapPos: 'r6c1' }), true, '地图模式首领节点 r6c1');
  eq(R.goldReward(0), R.GOLD_REWARD[0], '普通战金币 35');
  eq(R.goldReward(1), R.GOLD_REWARD[1], '精英战金币 55');
  eq(R.goldReward(2), R.GOLD_REWARD[2], '首领战金币 70');
  eq(R.goldReward(99), R.GOLD_REWARD[2], '越界金币钳制到首领档 70');
  for (const seed of [1, 2, 12345, 999999]) {
    const e1 = R.rollEvent(R.mulberry32(seed)); const e2 = R.rollEvent(R.mulberry32(seed));
    eq(e1, e2, '事件抽取确定');
    ok(R.EVENTS[e1], '事件 id 合法');
    const ev1 = R.rollEvent(R.mulberry32((seed + R.EVENT_SEED_STEP * 4 + 4099 * 0) >>> 0));
    const ev2 = R.rollEvent(R.mulberry32((seed + R.EVENT_SEED_STEP * 4 + 4099 * 1) >>> 0));
    ok(ev1 && ev2, '双幕事件可抽取');
  }
  const shop = R.rollShop(R.mulberry32(3), { gold: 0, deck: [], relics: [] });
  eq([shop.cards.length, shop.cards.every((c) => !c.sold)], [3, true], 'rollShop 返回 3 张未售卡');
});

test('WB-STATIC-01 资源/脚本/PWA/约束静态核对', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  eq(pkg.version, '3.5', 'package 版本 3.5（v3.5 技能特效升级）');
  ok(pkg.scripts.test && pkg.scripts['test:e2e'] && pkg.scripts['test:e2e:fast'] && pkg.scripts.sim, 'npm scripts 完整');
  // 所有卡图/立绘/背景存在
  for (const id of Object.keys(R.CARDS)) ok(fs.existsSync(path.join(ROOT, 'assets/cards', id + '.webp')), '卡图 ' + id + '.webp 存在');
  for (const k of Object.keys(R.CHARACTERS)) ok(fs.existsSync(path.join(ROOT, R.CHARACTERS[k].portrait)), '角色立绘 ' + k + ' 存在');
  for (const k of Object.keys(R.ENEMIES)) ok(fs.existsSync(path.join(ROOT, R.ENEMIES[k].portrait)), '敌人立绘 ' + k + ' 存在');
  ok(fs.existsSync(path.join(ROOT, 'assets/bg_hall.jpg')), '背景存在');
  const cardFiles = fs.readdirSync(path.join(ROOT, 'assets/cards'));
  eq(cardFiles.filter((f) => f.endsWith('.jpg')).length, 0, '无遗留 jpg 卡图');
  eq(cardFiles.filter((f) => f.endsWith('.webp')).length, 53, '53 张 webp（旧 37 + v3.0 新增 16）');
  // 加载顺序
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const order = ['src/core/rules.js', 'src/core/save.js', 'src/audio/audio.js', 'src/ui/render.js', 'src/ui/fx.js', 'src/ui/i18n.js', 'src/ui/input.js', 'src/flow/meta.js', 'src/flow/battle.js', 'src/ui/v24.js', 'src/ui/v25.js', 'src/ui/v26.js', 'src/ui/v27.js'].map((s) => html.indexOf('src="' + s + '"'));
  eq(order.length, 13); ok(order.every((p) => p > 0), 'index.html 含全部流程脚本');
  ok(html.indexOf('src="src/core/v30-data.js"') > 0 && html.indexOf('src="src/core/v30-data.js"') < html.indexOf('src="src/core/rules.js"'), 'v30-data.js 位于 rules.js 之前');
  ok(html.indexOf('src="src/ui/v30-story.js"') > html.indexOf('src="src/ui/v27.js"') && html.indexOf('src="src/ui/v30.js"') > html.indexOf('src="src/ui/v30-story.js"'), 'v30-story/v30 位于 v27 之后');
  for (const s of ['src/core/save.js', 'src/audio/audio.js', 'src/ui/render.js', 'src/ui/fx.js', 'src/ui/i18n.js', 'src/ui/input.js', 'src/flow/meta.js', 'src/flow/battle.js', 'src/ui/v24.js', 'src/ui/v25.js', 'src/ui/v26.js', 'src/ui/v27.js']) {
    const pos = html.indexOf('src="' + s + '"');
    ok(pos > 0, 'index.html 含 ' + s);
  }
  ok(!fs.existsSync(path.join(ROOT, 'src/api.js')) && !fs.existsSync(path.join(ROOT, 'server')), '单机收口：api.js 与 server/ 已删除');
  ok(!/cloudBoardView|setCloudRow|setCloudNick|cloudPushSave|cloudPullSave/.test(html), '单机收口：index 无云端入口 / 排行榜弹层');
  ok(order.every((p, i) => i === 0 || p > order[i - 1]), 'index.html 旧脚本相对顺序保持不变');
  ok(html.lastIndexOf('<script>') > html.indexOf('src="src/flow/battle.js"'), 'index.html 内联启动脚本位于流程脚本之后');
  ok(!/https?:\/\//.test(html.replace(/http:\/\/www\.w3\.org[^"']*/g, '')), 'index.html 无外网 URL（除 SVG 命名空间）');
  const rulesSrc = fs.readFileSync(path.join(ROOT, 'src/core/rules.js'), 'utf8');
  ok(!/\b(document|window|localStorage)\b/.test(rulesSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')), 'rules.js 不依赖 DOM/window/localStorage');
  // PWA 清单与缓存
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8'));
  eq([manifest.start_url, manifest.display, manifest.theme_color], ['./index.html', 'standalone', '#16122b'], 'manifest 关键字段');
  for (const ic of manifest.icons) {
    ok(fs.existsSync(path.join(ROOT, ic.src)), 'manifest 图标存在 ' + ic.src);
    const b = fs.readFileSync(path.join(ROOT, ic.src));
    eq(b.readUInt32BE(16) + 'x' + b.readUInt32BE(20), ic.sizes, '图标实际尺寸 ' + ic.src);
  }
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  ok(sw.indexOf('cb-shell-v3.5') >= 0, 'SW 缓存名 v3.5');
  for (const s of ['src/core/rules.js', 'src/core/save.js', 'src/audio/audio.js', 'src/ui/render.js', 'src/ui/fx.js', 'src/ui/i18n.js', 'src/ui/input.js', 'src/flow/meta.js', 'src/flow/battle.js', 'src/ui/theme.css', 'src/ui/theme-v21.css', 'src/ui/theme-v22.css', 'src/ui/theme-v23.css', 'src/ui/theme-v24.css', 'src/ui/theme-v25.css', 'src/ui/theme-v26.css', 'src/ui/theme-v27.css', 'src/ui/theme-v30.css', 'src/ui/v24.js', 'src/ui/v25.js', 'src/ui/v26.js', 'src/ui/v27.js', 'src/ui/v30.js', 'src/ui/v30-story.js', 'src/core/v30-data.js', 'assets/story/prologue_gate.webp', 'assets/story/prologue_wanderer.webp', 'assets/story/prologue_throne.webp', 'index.html', 'manifest.webmanifest']) {
    ok(sw.indexOf("'./" + s + "'") >= 0, 'SW PRECACHE 包含 ' + s);
  }
  // v2.0 界面视觉升级静态核对：样式外链存在、本地引用、无外网资源、index 仍 <200KB
  ok(html.indexOf('href="src/ui/theme.css"') >= 0, 'index.html 接入 src/ui/theme.css');
  ok(fs.existsSync(path.join(ROOT, 'src/ui/theme.css')), 'theme.css 存在');
  const themeSrc = fs.readFileSync(path.join(ROOT, 'src/ui/theme.css'), 'utf8');
  ok(themeSrc.length > 20000, 'theme.css 视觉层非空');
  ok((themeSrc.match(/url\("\.\.\/\.\.\/assets\//g) || []).length >= 4, 'theme.css 背景资源相对路径正确');
  ok(!/url\(["']?assets\//.test(themeSrc), 'theme.css 无相对错位的 assets/ 路径');
  ok(!/https?:\/\//.test(themeSrc.replace(/http:\/\/www\.w3\.org[^"']*/g, '')), 'theme.css 无外网 URL');
  ok(themeSrc.indexOf('data-rarity') >= 0 && themeSrc.indexOf('.hpghost') >= 0 && themeSrc.indexOf('.target-trail') >= 0 && themeSrc.indexOf('.map-edge-embers') >= 0, 'v2.0 视觉关键选择器存在');
  // 主菜单层级回归：图鉴/成就/历史/自定义种子/新手引导弹层须压在标题层之上（否则点了没反应、开局才一起蹦出来）
  ok(themeSrc.indexOf('#titleScreen.show ~ .overlay:not(.settings-view){z-index:1050}') >= 0, '标题界面上的弹层层级高于主菜单（z-index 1050 > 1040）');
  ok(html.indexOf('.settings-view{z-index:1060}') >= 0, '设置面板层级最高（z-index 1060）');
  // v2.2 回归：局内退出回主界面（战斗顶栏/局内设置/分支地图）+ 战斗舞台立绘与所选角色一致
  for (const id of ['exitBtn', 'mapExit', 'settingsExit', 'exitView', 'exitSave', 'exitDiscard', 'exitCancel', 'titleResume', 'titleResumeMeta']) ok(html.indexOf('id="' + id + '"') >= 0, 'index.html 含 v2.2 元素 #' + id);
  ok(html.indexOf('class="overlay exit-view" id="exitView"') >= 0 && html.indexOf('id="titleResume" class="title-resume"') >= 0 && html.indexOf('id="settingsExit" hidden') >= 0, '退出弹层 / 继续征程 / 设置内退出按钮隐藏态契约');
  ok(themeSrc.indexOf('.exit-btn{position:fixed') >= 0 && themeSrc.indexOf('calc(50% + 17.2vh)') >= 0, '战斗顶栏退出按钮定位不压住预设按钮');
  ok(themeSrc.indexOf('body #titleScreen.show ~ .overlay.exit-view') >= 0 && themeSrc.indexOf('.exit-box{width:min(92vw,760px)}') >= 0, '退出确认弹层 z-index 1070 高于设置 1060 且三按钮单行');
  ok(themeSrc.indexOf('#titleScreen .title-resume{') >= 0 && themeSrc.indexOf('body.portrait #titleScreen.has-save .title-pick{display:none}') >= 0, '主菜单「继续征程」按钮与竖屏布局样式存在');
  const renderSrc = fs.readFileSync(path.join(ROOT, 'src/ui/render.js'), 'utf8');
  ok(/syncPlayerActor\(S\)\s*\{/.test(renderSrc) && renderSrc.indexOf('playerActor') >= 0 && renderSrc.indexOf('unit.portrait') >= 0, 'render.js 按当前角色立绘同步舞台 #playerActor');
  const fxSrc = fs.readFileSync(path.join(ROOT, 'src/ui/fx.js'), 'utf8');
  ok(fxSrc.indexOf('pyromancer.png') >= 0 && fxSrc.indexOf('bonewalker.png') >= 0, 'fx.js preloadPortraits 预加载三角色立绘');
  const i18nSrc = fs.readFileSync(path.join(ROOT, 'src/ui/i18n.js'), 'utf8');
  ok(i18nSrc.indexOf("'保存并返回主界面'") >= 0 && i18nSrc.indexOf("'放弃本局并返回主界面'") >= 0 && i18nSrc.indexOf("'继续游戏'") >= 0 && i18nSrc.indexOf("'继 续 征 程'") >= 0, 'i18n.js 含退出弹层与继续征程英文词条');
  ok(fs.statSync(path.join(ROOT, 'index.html')).size <= 270 * 1024, 'v3.4.0 index.html ≤270KB');
  const flowMetaSrc = fs.readFileSync(path.join(ROOT, 'src/flow/meta.js'), 'utf8');
  const flowBattleSrc = fs.readFileSync(path.join(ROOT, 'src/flow/battle.js'), 'utf8');
  ok(flowMetaSrc.length > 20000 && flowBattleSrc.length > 20000, 'v2.1 流程脚本 meta.js / battle.js 已拆出且非空');
  ok(flowMetaSrc.indexOf('function openSettings()') >= 0 && flowMetaSrc.indexOf('function openExitConfirm()') >= 0, 'meta.js 承载标题 / 退出 / 设置流程');
  ok(flowBattleSrc.indexOf('async function playCard(') >= 0 && flowBattleSrc.indexOf('function startRun(') >= 0 && flowBattleSrc.indexOf('UI.init(') >= 0, 'battle.js 承载战斗 / 地图 / UI.init 流程');
  for (const s of ['src/flow/meta.js', 'src/flow/battle.js']) ok(fs.statSync(path.join(ROOT, s)).size <= 225 * 1024, 'v3.4.0 单脚本 ≤225KB：' + s);
  ok(html.indexOf('window.__battle = {') >= 0 && flowMetaSrc.indexOf('window.__battle') < 0 && flowBattleSrc.indexOf('window.__battle') < 0, 'window.__battle 调试钩子仍保留在 index.html 内联启动脚本');
});

test.after(() => {
  console.log('COMPREHENSIVE_ASSERTIONS=' + checks);
});

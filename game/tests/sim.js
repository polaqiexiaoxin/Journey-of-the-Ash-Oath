#!/usr/bin/env node
'use strict';
/**
 * tests/sim.js — 数值平衡模拟器（v3.0 评估器升级：三种策略 + 死亡层 / 卡牌 / 遗物归因）
 *
 * 纯 Node、零依赖：直接 require ../src/core/rules.js，在无界面环境下用同一套规则跑完整一局
 * （三幕分支地图 · 战斗 · 奖励三选一 · 商店 · 篝火 · 奇遇 · 药水 · 遗物 · 首领遗物 · 角色被动）。
 *
 * 用法：
 *   node tests/sim.js                    默认 4 角色 × 进阶 0–5 × 1000 局 × 三种策略（greedy / safe / lean）
 *   node tests/sim.js --strategy=safe    只跑一种策略（greedy / safe / lean / all）
 *   node tests/sim.js --n=200            快速档
 *   node tests/sim.js --asc=0,3,5        指定进阶
 *   node tests/sim.js --chars=knight     指定角色（knight / pyromencer / bonewalker / ash_wanderer）
 *   node tests/sim.js --json             输出 JSON（不打印报告）
 *   node tests/sim.js --relic=random     首领遗物按种子随机（默认 fixed：固定优先级，策略之间可比）
 *   node tests/sim.js --ember=on         额外模拟余烬残忆装载（每角色静态价值最高的起始备选牌 + 启程药水）
 *   node tests/sim.js --blessing=hp      额外模拟守誓者的祝福（hp / potion；默认不开启）
 *
 * v3.1 续修适配（#23）：act1Mark（刻名 -5 最大生命 + 首回合 +1 能量 / 砸门守门怨灵战 + 额外遗物）、
 * 首战策展三选一、薇尔战后处置（救 / 杀）、第 3 层精英前破甲保底赠牌（含临时牌胜利后移除）、
 * #18 敌人特质（偷袭 / 噬魂 / 泣血治疗减半 / 熄灼 / 血月祭仪血纱）与攻击附带的虚弱 / 易伤、
 * 可选余烬装载 / 祝福；turnNo 与主流程对齐为 1 起（灰烬之心 2 回合 / 泰坦之握仅首回合少抽 1 张）。
 *
 * 三种策略（同一套规则、同一批种子，只改决策）：
 *   greedy —— 历史基线：贪心价值密度出牌、固定阈值选牌、固定首领遗物优先级（与旧基线可比）。
 *   safe   —— 在 greedy 上加「致命回合先防守」「守护 / 高威胁 / 荆棘感知的目标选择」「致命回合药水」。
 *   lean   —— 在 safe 上加牌组管理：牌组越大选牌门槛越高（≥27 张只收高价值卡）、商店优先删牌、篝火更倾向升级。
 *
 * 注意：这是「启发式基线」而非人类最优解，用于横向比较角色 / 进阶 / 卡牌强度与发现异常，不应当成
 * 真实玩家胜率。所有随机均由种子确定，同一参数重复运行结果一致。
 */
const path = require('path');
const R = require(path.join(__dirname, '..', 'src', 'core', 'rules.js'));

const A = R.buildCards('A');   // 视频 A 组数值（默认，也是新卡数值）
const CFG = Object.assign({}, R.DEFAULT_CONFIG, {
  blockClearOnTurnStart: true,
  statusDecayOnTurnEnd: true
});
const CARD_IDS = Object.keys(A);
const REWARD_IDS = [].concat(R.REWARD_POOL.common, R.REWARD_POOL.uncommon, R.REWARD_POOL.rare);
const DEFAULT_CHARS = Object.keys(R.CHARACTERS);
const MAX_TURNS_PER_BATTLE = 300;   // 防死循环保险（正常对局 5–30 回合）
const MAX_ACTIONS_PER_TURN = 40;    // 防 0 费抽牌无限循环

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* =========================================================
 * 0. 三种策略（POLICY）
 * ========================================================= */
const POLICIES = {
  greedy: { name: 'greedy', label: '贪心基线', fatalDefense: false, smartTarget: false, leanDeck: false, smartPotion: false },
  safe: { name: 'safe', label: '安全（致命回合防守）', fatalDefense: true, smartTarget: true, leanDeck: false, smartPotion: true },
  lean: { name: 'lean', label: '精简（牌组管理）', fatalDefense: true, smartTarget: true, leanDeck: true, smartPotion: true }
};
const STRATEGY_ORDER = ['greedy', 'safe', 'lean'];
function getPolicy(name) { return POLICIES[name] || POLICIES.greedy; }

/** 首领遗物选取模式：fixed=历史固定优先级（策略之间可比）；random=按种子随机（用于测量各遗物胜率影响） */
let RELIC_MODE = 'fixed';
/** v3.1 #23：可选元进度装载；默认 off（纯规则基线），--ember=on / --blessing=hp|potion 时叠加 */
let EMBER_MODE = false;
let BLESSING_MODE = '';

/** 预估本回合敌方将造成的总伤害（意图 value 已按力量 / 虚弱 / 易伤换算；连携按每系首次 +bonus 估算；v3.1 #18 偷袭 / 噬魂计入） */
function incomingDamage(b) {
  const S = b.state;
  const p = S.player;
  const linkSeen = {};
  let total = 0;
  R.aliveEnemies(S).forEach((f) => {
    const it = f.intent;
    if (!it || it.type !== 'attack') return;
    const hits = Math.max(1, it.hits || 1);
    let atk = it.value;
    const tag = R.linkTagOf(f);
    if (tag && !linkSeen[tag]) {
      const lb = R.linkBonusFor(S, f);
      if (lb > 0) { atk += lb; linkSeen[tag] = true; }
    }
    if (f.trait && f.trait.id === 'ambush' && !S.playerHurtThisRound) atk += f.trait.bonus || 2;
    if (f.trait && f.trait.id === 'soulEater' && (p.block || 0) > 0) atk += f.trait.blockBonus || 2;
    total += atk * hits;
  });
  return total;
}

/** 当前已具备的防御（护甲 + 余烬护盾） */
function guardNow(b) {
  const p = b.state.player;
  return (p.block || 0) + (p.emberShield || 0);
}

/** 粗略判断：当前能量与手牌能否本回合清场（只算伤害面值，忽略护甲 / 破甲 / 增益） */
function killAllPossible(b) {
  const S = b.state;
  const foes = R.aliveEnemies(S);
  if (!foes.length) return true;
  const totalEff = foes.reduce((s, f) => s + f.hp + Math.max(0, f.block), 0);
  const list = S.hand.map(cardOf).filter((c) => c.dmg && R.canPlay(c, S.energy));
  list.sort((x, y) => {
    const vx = x.dmg * (x.hits || 1) * (x.aoe ? foes.length : 1) / Math.max(0.6, x.cost);
    const vy = y.dmg * (y.hits || 1) * (y.aoe ? foes.length : 1) / Math.max(0.6, y.cost);
    return vy - vx;
  });
  let energy = S.energy, dmg = 0;
  for (const c of list) {
    if (c.cost > energy) continue;
    energy -= c.cost;
    dmg += c.dmg * (c.hits || 1) * (c.aoe ? foes.length : 1);
    if (dmg >= totalEff) return true;
  }
  return dmg >= totalEff;
}

/* =========================================================
 * 0.1 AI 基础策略（三种策略共用；safe / lean 的差异见上方 POLICIES）
 * =========================================================
 * - 出牌：每张牌按「当前战况价值 / 有效费用」贪心打分，能斩杀（伤害 ≥ 敌方护甲+生命）直接最高分；
 *         0 费牌密度加分；循环出牌直到没有可打出的正收益牌（每回合最多 40 张保险）。
 * - 药水：治疗 ≤40% 生命时喝；伤害药只用于可斩杀；能量药只在有牌差能量才能打出时喝；
 *         护甲药仅在将受致死/重伤攻击时喝。
 * - 路线：血少优先篝火，血厚优先精英（争首领遗物），商店只在金币够时优先，其余在战斗/奇遇间按分值选。
 * - 奖励：三选一按静态卡牌价值取最高，低于阈值则跳过（牌组越大阈值略升）；不重复刷新。
 * - 商店：先买未拥有遗物，再买买得起且达标的最佳卡，剩余金币够则删一张最差的未升级牌。
 * - 篝火：HP < 62% 休息，否则升级提升最大的一张牌。
 * - 奇遇：血够则献血换稀有卡；金币 ≥20 就赌；圣坛必拿；幽泉掉血才喝。
 * - 首领遗物：默认固定优先 灰烬之心 → 血契圣杯 → 泰坦之握（`--relic=random` 时按种子随机三选一，用于测量各遗物胜率影响）。
 */

/** 静态卡牌价值：只看卡面（A 组数值 + 角色流派加成），用于奖励 / 商店 / 篝火 / 删牌决策 */
function staticValue(card, charId) {
  if (!card) return 0;
  const cost = Math.max(0, card.cost || 0);
  const hits = card.hits || 1;
  const pyro = charId === 'pyromancer';
  const bone = charId === 'bonewalker';
  let v = 0;
  if (card.dmg) {
    v += card.dmg * hits;
    if (card.aoe) v += card.dmg * hits * 0.55;          // v2.2 范围牌按多目标折算
  }
  if (card.block) v += card.block * 0.9;
  if (card.burn) v += card.burn * 1.6 * (pyro ? 1.5 : 1);
  if (card.drain) v += (card.dmg || 0) * hits * 0.35;
  if (card.thorns) v += card.thorns * (bone ? 2.4 : 1.7);
  if (card.strength) v += card.strength * 3.2;
  if (card.vuln) v += card.vuln * 2.4;
  if (card.charge) v += card.charge * 4.2;
  if (card.energy) v += card.energy * 2.6;
  if (card.draw) v += card.draw * 1.9;
  if (card.exhaust) v -= 0.5;
  // v2.2 新卡关键词：破誓 / 破甲 / 猎卫 / 换位（静态估计，按适中触发率折算）
  if (card.guardedBonus) v += card.guardedBonus * 0.5;
  if (card.sunder) v += card.sunder * 0.55;
  if (card.slayGuard) v += ((card.slayGuard.energy || 0) * 2.2 + (card.slayGuard.draw || 0) * 1.5) * 0.6;
  if (card.swapAfter) v += (card.multiDraw || 0) * 1.6 + 0.9;
  // v3.0：灼痕 / 余烬护盾 / 引爆 / 条件加成
  const ash = charId === 'ash_wanderer';
  if (card.scorch) v += card.scorch * (ash ? 3.0 : 2.4);
  if (card.scorchAll) v += card.scorchAll * (ash ? 5.2 : 4.2);
  if (card.emberShield) v += card.emberShield * (ash ? 0.95 : 0.7);
  if (card.emberShieldIfAttackPlayed) v += card.emberShieldIfAttackPlayed * 0.6;
  if (card.bonusIfShield) v += card.bonusIfShield * (ash ? 0.9 : 0.7);
  if (card.bonusIfTargetScorch) v += card.bonusIfTargetScorch * 0.75;
  if (card.detonate) v += (card.detonate.perStack || 3) * 2.4 * (ash ? 1.15 : 1);
  if (card.killEmberShield) v += card.killEmberShield * 0.35;
  if (card.killDraw) v += card.killDraw * 1.2;
  if (card.weakAll) v += card.weakAll * 2.4;
  if (card.drawIfAnyScorch) v += card.drawIfAnyScorch * 1.5;
  if (card.selfHpLoss) v -= card.selfHpLoss * 1.2;
  const per = v / Math.max(1, cost);
  return per + (cost === 0 ? 0.6 : 0);
}

/** v2.2：与实战同一套伤害公式（范围加成 / 破誓加成 / 守护减伤 / 破甲/无视守护由调用方处理护甲） */
function simCardDmg(card, b, foe, firstBonus) {
  const S = b.state, p = S.player, run = b.run;
  let base = card.dmg + (firstBonus || 0);
  if (card.aoe) base += R.relicAoeBonus(run);
  if (card.bonusIfShield && S.player.emberShield > 0) base += card.bonusIfShield;
  if (card.bonusIfTargetScorch && foe && foe.status && (foe.status.scorch || 0) > 0) base += card.bonusIfTargetScorch;
  if (card.guardedBonus && R.isGuarded(S, foe)) base += card.guardedBonus;
  let dmg = R.attackValue(base, p.status, foe.status, CFG);
  if (card.type === 'attack') dmg = R.applyGuardReduction(S, foe, dmg, { pierceGuard: !!(card.pierceGuard || card.ignoreGuard) });
  return dmg;
}

/** 手牌动态打分（v2.0：支持多敌人，取当前可选目标；范围牌按存活敌人数折算） */
function cardScore(card, b) {
  const S = b.state, p = S.player, run = b.run;
  const foes = R.aliveEnemies(S);
  const e = R.targetEnemy(S) || foes[0];
  if (!e) return 0;
  const nFoes = Math.max(1, foes.length);
  const aoeMul = card.aoe ? nFoes : 1;
  let v = 0;
  if (card.dmg) {
    const hits = card.hits || 1;
    let firstBonus = 0;
    if (card.type === 'attack' && !b.firstAttackUsed) firstBonus = R.relicFirstAttackBonus(run);
    const targets = card.aoe ? foes : [e];
    let total = 0, killAll = !!card.aoe, slayBonus = 0;
    const effOf = (f) => f.hp + Math.max(0, f.block - (card.sunder || 0));
    targets.forEach((f) => {
      const d = simCardDmg(card, b, f, firstBonus) * hits;
      total += d;
      if (d >= effOf(f)) {
        if (card.slayGuard && R.isGuardUnit(f)) slayBonus += (card.slayGuard.energy || 0) * 2.4 + (card.slayGuard.draw || 0) * 1.8;
      } else killAll = false;
    });
    v += total + slayBonus;
    if (!card.aoe && total >= effOf(e)) v += 1000;   // 可斩杀
    if (card.aoe && foes.length && killAll) v += 1200;
    if (card.swapAfter && foes.length > 1) v += (card.multiDraw || 0) * 1.8 + 1.4;
    if (card.drain) v += Math.min(p.maxHp - p.hp, total) * 0.4;
    if (!card.aoe) {
      const eth = R.thornsOf(e);
      if (eth > 0 && (total < e.hp + e.block)) v -= Math.min(eth * hits, Math.max(0, p.hp + p.block - 1)) * 0.35;
    }
  }
  if (card.block) {
    let incoming = 0;
    foes.forEach((f) => { if (f.intent && f.intent.type === 'attack') incoming += f.intent.value; });
    const need = Math.max(0, incoming - p.block);
    v += Math.min(card.block, need) + Math.max(0, card.block - need) * 0.15;
  }
  if (card.strength) v += card.strength * 3.2;
  if (card.vuln) v += card.vuln * 2.6 * (card.aoe ? nFoes : 1);
  if (card.burn) v += card.burn * 2.2 * (1 + R.charBurnBonus(run)) * (card.aoe ? nFoes : 1);
  if (card.thorns) v += card.thorns * 2.0;
  if (card.charge) v += card.charge * 5.0;
  if (card.energy) v += card.energy * 2.4;
  if (card.draw) v += card.draw * 1.8;
  if (card.exhaust) v -= 0.8;
  // v3.0 新卡打分：灼痕 / 引爆 / 余烬护盾 / 条件效果
  if (card.emberShield) v += card.emberShield * 0.8;
  if (card.emberShieldIfAttackPlayed && S.attackPlayedThisTurn) v += card.emberShieldIfAttackPlayed * 0.8;
  if (card.scorch) v += card.scorch * 2.3 * (card.aoe ? nFoes : 1);
  if (card.scorchAll) v += card.scorchAll * 2.4 * nFoes;
  if (card.weakAll) v += card.weakAll * 2.4 * nFoes;
  if (card.bonusIfShield && p.emberShield > 0) v += card.bonusIfShield * 0.9;
  if (card.bonusIfTargetScorch && e && e.status && (e.status.scorch || 0) > 0) v += card.bonusIfTargetScorch * 0.9;
  if (card.detonate) {
    const per = card.detonate.perStack == null ? 3 : card.detonate.perStack;
    const st = (e && e.status && e.status.scorch) || 0;
    if (st > 0) v += st * per + st * (card.detonate.shieldPerStack == null ? 1 : card.detonate.shieldPerStack) * 0.35;
  }
  if (card.drawIfAnyScorch && foes.some((f) => f && f.status && (f.status.scorch || 0) > 0)) v += card.drawIfAnyScorch * 1.8;
  if (card.killEmberShield) {
    const canKill = card.dmg && targets0(e).some((f) => simCardDmg(card, b, f, 0) * (card.hits || 1) >= f.hp + Math.max(0, f.block - (card.sunder || 0)));
    if (canKill) v += card.killEmberShield * 0.45;
  }
  if (card.killDraw && card.dmg && simCardDmg(card, b, e, 0) * (card.hits || 1) >= e.hp + Math.max(0, e.block - (card.sunder || 0))) v += card.killDraw * 1.8;
  if (card.selfHpLoss) v -= card.selfHpLoss * 1.9;
  return v;
}

function targets0(e) { return e ? [e] : []; }

/* =========================================================
 * 1. 单场战斗（镜像 index.html 主脚本的结算顺序）
 * ========================================================= */
function cardOf(inst) {
  return R.effectiveCard(A[inst.id], !!inst.upgraded);
}

function nextIntentForUnit(unit, rand) {
  const r = R.nextIntent(unit.intentCfg, unit.intentStep, unit.counter, rand);
  unit.intentStep = r.step;
  unit.counter = r.counters;
  unit.intent = Object.assign({}, r.intent, { base: r.intent.value });
  return unit.intent;
}

function syncUnitIntent(b, unit) {
  const it = unit && unit.intent;
  if (!it) return;
  const base = it.base != null ? it.base : it.value;
  it.value = it.type === 'attack' ? R.attackValue(base, unit, b.state.player, CFG) : base;
  if (unit === b.state.enemy || unit.uid === b.state.targetUid) {
    b.intent = it;
    b.state.intent = it;
    b.state.enemy = unit;
  }
}

function refreshAlias(b) {
  const S = b.state;
  const t = R.targetEnemy(S) || R.aliveEnemies(S)[0] || S.enemies[0] || S.enemy;
  if (t) {
    S.enemy = t;
    S.enemyId = t.id;
    S.targetUid = t.uid;
    S.intent = t.intent || null;
    b.intent = t.intent || null;
  }
}

function drawN(b, n) {
  return R.drawCards(b.state, n, CFG, b.rand);
}

function tryBossPhase(b, unit) {
  const S = b.state;
  const u = unit || R.targetEnemy(S) || R.aliveEnemies(S)[0];
  if (S.over || !u || u.hp <= 0 || !Array.isArray(u.phases)) return false;
  const r = R.checkBossPhase(S, u);
  if (!r.changed) return false;
  u.intentStep = 0;
  u.counter = { attack: 0, block: 0, weak: 0, summon: 0, heal: 0, blockAlly: 0 };
  u.intent = null;
  nextIntentForUnit(u, b.rand);
  syncUnitIntent(b, u);
  return true;
}

function tryPhase2(b, unit) {
  const S = b.state;
  const u = unit || R.targetEnemy(S) || R.aliveEnemies(S)[0];
  if (S.over || !u || u.hp <= 0) return;
  tryBossPhase(b, u);
  const r = R.triggerPhase2(S, u);
  if (r.triggered) syncUnitIntent(b, u);
}

function checkPhases(b, unit) {
  const S = b.state;
  const u = unit || R.targetEnemy(S) || R.aliveEnemies(S)[0];
  if (S.over || !u || u.hp <= 0) return;
  tryBossPhase(b, u);
  tryPhase2(b, u);
}

/** v2.2/v3.0 击杀结算：击杀统计、猎卫回血、焚名者之戒转移灼痕（幂等） */
function handleEnemyKilled(b, foe) {
  if (!foe || foe._killCounted || foe.hp > 0) return;
  foe._killCounted = true;
  const S = b.state, p = S.player, run = b.run;
  if (!S.stats) S.stats = { kills: 0, dmgDealt: 0, maxHit: 0 };
  S.stats.kills = (S.stats.kills || 0) + 1;
  if (!b.run) return;
  const heal = Math.round(R.relicHealOnKill(run) * (p.healDown > 0 ? 0.5 : 1));
  if (heal > 0 && p.hp > 0) p.hp = Math.min(p.maxHp, p.hp + heal);
  const leftScorch = (foe.status && foe.status.scorch) || 0;
  if (leftScorch > 0 && R.relicHas(run, 'nameburn_ring')) {
    const others = R.aliveEnemies(S).filter((x) => x && x !== foe && x.hp > 0 && (!x.uid || x.uid !== foe.uid));
    if (others.length) {
      const tgt = others[Math.min(others.length - 1, Math.floor(b.rand() * others.length))];
      R.applyScorch(S, tgt, leftScorch);
    }
  }
}

/** v3.0 余烬护盾击碎：全体存活敌人 3 点无视护甲伤害并施加 1 层灼痕（无昼残冕 2 层） */
function triggerShieldBreak(b) {
  const S = b.state, p = S.player, run = b.run;
  if (!S.stats) S.stats = { kills: 0, dmgDealt: 0, maxHit: 0 };
  const layers = (run && R.relicHas(run, 'sunless_crown')) ? 2 : 1;
  const foes = R.aliveEnemies(S).slice();
  foes.forEach((foe) => {
    if (!foe || foe.hp <= 0) return;
    const dealt = Math.min(foe.hp, 3);
    foe.hp = Math.max(0, foe.hp - 3);
    S.stats.dmgDealt = (S.stats.dmgDealt || 0) + dealt;
    if (dealt > (S.stats.maxHit || 0)) S.stats.maxHit = dealt;
    if (foe.hp <= 0) handleEnemyKilled(b, foe);
    else {
      R.applyScorch(S, foe, layers);
      checkPhases(b, foe);
    }
  });
}

/** 玩家受伤：护甲 → 余烬护盾 → 生命；击碎余烬护盾触发碎盾；扣到生命标记本轮已受伤（偷袭判定） */
function playerDamage(b, dmg) {
  const S = b.state, p = S.player;
  const r = R.resolvePlayerDamage(p, dmg);
  if (r.hpLoss > 0) S.playerHurtThisRound = true;   // v3.1 #18：护甲全挡不算受伤
  if (r.shieldBroken) triggerShieldBreak(b);
  return r;
}

function outcome(b) {
  if (R.isBattleWon(b.state)) return 'win';
  if (b.state.player.hp <= 0) return 'lose';
  return null;
}

/** 开始一场战斗：等价 newBattle + startPlayerTurn 前的开局钩子（角色被动/遗物/起手）；v2.0 支持多敌编队 */
function startBattle(run, enc, seed) {
  const defs = R.scaleEncounterEnemies(enc, run.ascension || 0);
  const def = defs[0];
  const ch = R.getCharacter(run.charId);
  const base = R.createState(CFG, enc.enemyId, def, defs.slice(1));
  if (def.summonCfg) base.enemies[0].summonCfg = def.summonCfg;
  base.player.name = ch.name;
  base.player.maxHp = run.maxHp;
  base.player.hp = clamp(run.hp, 0, run.maxHp);

  // 角色被动
  const cb = R.charStartBlock(run);
  if (cb) base.player.block += cb;
  const ct = R.charStartThorns(run);
  if (ct) base.player.status.thorns += ct;
  // 遗物开局钩子
  const rb = R.relicStartBlock(run);
  if (rb) base.player.block += rb;
  const rpb = (defs.length >= 2) ? R.relicPackBlock(run) : 0;   // v2.2 守誓铃：多敌开局护甲
  if (rpb) base.player.block += rpb;
  const entryBonus = R.multiEnemyEntryBonus(defs.length);   // v3.4 BUG-12：多敌入场 +4 护甲、+1 抽牌
  if (entryBonus.block) base.player.block += entryBonus.block;
  const rt = R.relicStartThorns(run);
  if (rt) base.player.status.thorns += rt;
  const rs = R.relicStartStrength(run);
  if (rs) base.player.status.strength += rs;
  const sd = R.relicStartSelfDamage(run);
  if (sd > 0 && base.player.hp > 1) base.player.hp = Math.max(1, base.player.hp - sd);
  // v3.0 余烬护盾：灰烬行者被动 + 余烬罗盘等遗物
  const startEmber = R.charStartEmberShield(run) + R.relicStartEmberShield(run);
  if (startEmber > 0) base.player.emberShield = Math.min(R.EMBER_SHIELD_MAX || 12, startEmber);
  base.attackPlayedThisTurn = false;
  base.tideDetonateDrawUsed = false;
  base.stats = { kills: 0, dmgDealt: 0, maxHit: 0 };
  run.hp = base.player.hp;

  const rand = R.mulberry32(seed >>> 0);
  const b = {
    state: base, rand, run, def,
    intentCfg: def.intent, intentStep: 0, counter: { attack: 0, block: 0, weak: 0, summon: 0 },
    intent: null, firstAttackUsed: false,
    turns: 1, dmgDealt: 0, maxHit: 0
  };
  base.turn = 'player';
  base.turnNo = 1;
  base.playerHurtThisRound = false;   // v3.1 #18：偷袭判定
  base.player.healDown = 0;           // v3.1 #18：泣血治疗减半标记
  base.energy = CFG.energyMax + R.relicFirstTurnEnergy(run) + R.relicEnergyBonusForTurn(run, 1)
    + (R.act1EnergyBonus ? R.act1EnergyBonus(run, 1) : 0);
  base.maxEnergy = CFG.energyMax;
  base.drawPile = R.makeDeck(rand, run.deck);
  base.hand = [];
  base.discardPile = [];
  base.enemies.forEach((u) => { nextIntentForUnit(u, rand); syncUnitIntent(b, u); });
  base.targetUid = base.enemies[0].uid;
  const startBurn = R.charStartBurn(run);   // v3.4 BUG-13：灰烬法师开场 2 层灼烧
  if (startBurn > 0 && base.enemies[0] && base.enemies[0].status) base.enemies[0].status.burn = (base.enemies[0].status.burn || 0) + startBurn;
  refreshAlias(b);
  drawN(b, Math.max(1, CFG.openingHand + R.relicExtraDraw(run) - R.relicDrawPenaltyForTurn(run, 1) + entryBonus.draw));
  return b;
}

function resolveCard(b, card) {
  const S = b.state, p = S.player, run = b.run;
  if (!S.stats) S.stats = { kills: 0, dmgDealt: 0, maxHit: 0 };
  const killsBefore = S.stats.kills || 0;
  // v3.0 灰烬献祭：失去生命（不致死），无视护甲与余烬护盾
  if (card.selfHpLoss && p.hp > 0) {
    const loss = Math.min(card.selfHpLoss, Math.max(0, p.hp - 1));
    if (loss > 0) p.hp -= loss;
  }
  // v2.2 破甲：先击碎目标最多 N 点护甲，再结算伤害
  if (card.sunder) {
    const prim = R.targetEnemy(S);
    if (prim && prim.hp > 0 && prim.block > 0) prim.block = Math.max(0, prim.block - card.sunder);
  }
  if (card.dmg) {
    const hits = card.hits || 1;
    let firstBonus = 0;
    if (card.type === 'attack' && !b.firstAttackUsed) {
      const bonus = R.relicFirstAttackBonus(run);
      if (bonus > 0) { firstBonus = bonus; b.firstAttackUsed = true; }
    }
    const slayCfg = card.slayGuard;
    let slayKilled = false;
    const pickFoes = () => card.aoe ? R.aliveEnemies(S) : [R.targetEnemy(S)].filter((x) => x && x.hp > 0);
    for (let i = 0; i < hits && p.hp > 0; i++) {
      for (const e of pickFoes()) {
        if (!e || e.hp <= 0) continue;
        const wasGuard = R.isGuardUnit(e), hpBefore = e.hp;
        const dmg = simCardDmg(card, b, e, firstBonus);
        const r = R.resolveDamage(e, dmg);
        b.dmgDealt += r.hpLoss;
        S.stats.dmgDealt = (S.stats.dmgDealt || 0) + r.hpLoss;
        if (r.hpLoss > b.maxHit) b.maxHit = r.hpLoss;
        if (r.hpLoss > (S.stats.maxHit || 0)) S.stats.maxHit = r.hpLoss;
        if (slayCfg && wasGuard && hpBefore > 0 && e.hp <= 0) slayKilled = true;
        if (e.hp <= 0) handleEnemyKilled(b, e);
        else checkPhases(b, e);
        if (card.drain && r.hpLoss > 0) {
          const ratio = card.drain === true ? 1 : card.drain;
          const hMult = p.healDown > 0 ? 0.5 : 1;   // v3.1 #18 泣血：吸血回复同样 -50%
          p.hp += Math.min(p.maxHp - p.hp, Math.round(r.hpLoss * ratio * hMult));
        }
        const th = R.thornsOf(e);
        if (th > 0 && e.hp > 0) {
          playerDamage(b, th);
          if (p.hp <= 0 || R.isBattleWon(S)) break;
        }
      }
      if (R.isBattleWon(S) || p.hp <= 0) break;
    }
    if (slayKilled) {
      if (slayCfg.energy) S.energy += slayCfg.energy;
      if (slayCfg.draw) drawN(b, slayCfg.draw);
    }
    if (card.swapAfter && p.hp > 0 && !R.isBattleWon(S)) {
      const alive = R.aliveEnemies(S);
      const cur = R.targetEnemy(S);
      if (alive.length > 1 && cur) {
        const idx = alive.indexOf(cur);
        const next = alive[(idx + 1) % alive.length];
        if (next) { S.targetUid = next.uid; refreshAlias(b); }
      }
      if (card.multiDraw) drawN(b, card.multiDraw);
    }
    if (p.status.charge > 0) p.status.charge -= 1;
    // v3.0 引爆：在基础伤害之后消耗目标全部灼痕（每层 3 点无视护甲伤害 + 1 余烬护盾）
    if (card.detonate) {
      const dcfg = card.detonate;
      const detList = (dcfg.target === 'all' ? R.aliveEnemies(S) : [R.targetEnemy(S)]).filter((x) => x && x.hp > 0);
      let totalStacks = 0;
      detList.forEach((foe) => {
        const dr = R.detonateScorch(S, foe, dcfg.perStack == null ? 3 : dcfg.perStack, dcfg.shieldPerStack == null ? 1 : dcfg.shieldPerStack);
        if (dr.stacks <= 0) return;
        totalStacks += dr.stacks;
        if (dr.damage > 0) {
          S.stats.dmgDealt = (S.stats.dmgDealt || 0) + dr.damage;
          b.dmgDealt += dr.damage;
          if (dr.damage > (S.stats.maxHit || 0)) S.stats.maxHit = dr.damage;
          if (dr.damage > b.maxHit) b.maxHit = dr.damage;
          if (foe.hp <= 0) handleEnemyKilled(b, foe);
          else checkPhases(b, foe);
        }
      });
      if (totalStacks > 0 && run && R.relicHas(run, 'tide_hourglass') && !S.tideDetonateDrawUsed) {
        S.tideDetonateDrawUsed = true;
        drawN(b, 1);
      }
    }
    // v3.0 不灭余火：本牌击杀至少一名敌人 → 获得余烬护盾并抽牌
    if ((S.stats.kills || 0) > killsBefore && (card.killEmberShield || card.killDraw)) {
      if (card.killEmberShield && p.hp > 0) R.addEmberShield(p, card.killEmberShield);
      if (card.killDraw) drawN(b, card.killDraw);
    }
  }
  const targets = () => card.aoe ? R.aliveEnemies(S) : [R.targetEnemy(S)].filter((x) => x && x.hp > 0);
  if (card.block) p.block += card.block;
  // v3.0 余烬护盾（含誓约回响“此前已打攻击牌”条件）
  let emberAdd = card.emberShield || 0;
  if (card.emberShieldIfAttackPlayed && S.attackPlayedThisTurn) emberAdd += card.emberShieldIfAttackPlayed;
  if (emberAdd > 0 && p.hp > 0) R.addEmberShield(p, emberAdd);
  if (card.weakAll) R.aliveEnemies(S).forEach((e) => { e.status.weak = (e.status.weak || 0) + card.weakAll; });
  if (card.strength) p.status.strength += card.strength;
  if (card.vuln) targets().forEach((e) => { e.status.vulnerable += card.vuln; });
  if (card.burn) targets().forEach((e) => {
    // v3.1 余烬回响：目标已有灼烧时额外 +N 层
    const extra = (card.burnBonusIfBurning && (e.status.burn || 0) > 0) ? card.burnBonusIfBurning : 0;
    e.status.burn += card.burn + extra;
  });
  // v3.0 灼痕：单体 / 全体（上限 5 层）
  if (card.scorch || card.scorchAll) {
    const list = card.scorchAll ? R.aliveEnemies(S) : targets();
    const amt = card.scorchAll || card.scorch;
    list.forEach((e) => { if (e && e.hp > 0) R.applyScorch(S, e, amt); });
  }
  if (card.thorns) p.status.thorns += card.thorns;
  if (card.charge) p.status.charge += card.charge;
  if (card.energy) S.energy += card.energy;
  if (card.draw) drawN(b, card.draw);
  // v3.0 王座余温：任一敌人有灼痕则抽牌
  if (card.drawIfAnyScorch && R.aliveEnemies(S).some((e) => e && e.status && (e.status.scorch || 0) > 0)) drawN(b, card.drawIfAnyScorch);
  // v3.1 王座余温：任一敌人有灼痕则对其追加灼痕
  if (card.scorchToScorched) {
    const foe = R.aliveEnemies(S).find((e) => e && e.status && (e.status.scorch || 0) > 0);
    if (foe) R.applyScorch(S, foe, card.scorchToScorched);
  }
  // v3.1 誓约回响：本回合此前已打出攻击牌则抽牌
  if (card.drawIfAttackPlayed && S.attackPlayedThisTurn) drawN(b, card.drawIfAttackPlayed);
  refreshAlias(b);
}

function playCard(b, inst) {
  const card = cardOf(inst);
  if (!R.canPlay(card, b.state.energy)) return false;
  b.state.energy -= card.cost;
  b.state.hand = b.state.hand.filter((c) => c.uid !== inst.uid);
  if (card.type === 'attack') b.state.attackPlayedThisTurn = true;
  resolveCard(b, card);
  if (!card.exhaust) b.state.discardPile.push(inst);
  return true;
}

/**
 * 多敌人目标策略：
 *  - greedy：优先击杀当前有效生命最低的存活敌人（小怪优先），避免一直打高血量主敌。
 *  - safe / lean：额外考虑守护单位（解除 25% 减伤）、当前意图伤害（致命回合优先打输出最高的）、
 *    荆棘单位（非斩杀时降低优先级）与治疗 / 援护意图。
 */
function simTarget(S, b, pol) {
  const foes = R.aliveEnemies(S);
  if (!foes.length) return null;
  const policy = pol || POLICIES.greedy;
  let lethalTurn = false;
  if (policy.fatalDefense && b) {
    const p = S.player;
    lethalTurn = Math.max(0, incomingDamage(b) - guardNow(b)) >= p.hp;
  }
  let best = foes[0];
  let bestScore = Infinity;
  for (const f of foes) {
    const eff = f.hp + f.block;
    let sc = eff - (f.isMinion ? 6 : 0) - ((f.intent && f.intent.type === 'summon') ? 4 : 0);
    if (policy.smartTarget) {
      if (R.isGuardUnit(f)) sc -= 10;                                   // 守护单位优先：解除减伤
      const it = f.intent;
      if (it && it.type === 'attack') {
        sc -= Math.min(14, it.value * Math.max(1, it.hits || 1) * 0.45); // 高威胁优先
        if (lethalTurn) sc -= 8;
      } else if (it && (it.type === 'heal' || it.type === 'blockAlly')) {
        sc -= 3;
      }
      const th = R.thornsOf(f);
      if (th > 0) sc += th * 5;                                          // 荆棘单位非斩杀时降低优先级
    }
    if (sc < bestScore) { bestScore = sc; best = f; }
  }
  return best;
}

function maybeUsePotions(b, hist, pol) {
  const run = b.run, S = b.state, p = S.player;
  const policy = pol || POLICIES.greedy;
  if (!Array.isArray(run.potions) || !run.potions.length) return;
  const st = simTarget(S, b, policy);
  if (st && S.targetUid !== st.uid) { S.targetUid = st.uid; refreshAlias(b); }
  const incoming = () => incomingDamage(b);
  const lethal = () => {
    const inc = incoming();
    return inc > 0 && (inc - guardNow(b)) >= p.hp;
  };
  for (let i = 0; i < run.potions.length;) {
    const id = run.potions[i];
    const pt = R.POTIONS[id];
    if (!pt) { i++; continue; }
    const foe = R.targetEnemy(S);
    let use = false;
    if (pt.effect === 'heal') use = p.hp < p.maxHp && (p.hp <= Math.round(p.maxHp * 0.4) || (policy.smartPotion && lethal()));
    else if (pt.effect === 'damage') use = !!foe && foe.hp + foe.block <= pt.value;
    else if (pt.effect === 'energy') {
      use = S.hand.some((inst) => {
        const c = cardOf(inst);
        return c.cost > S.energy && c.cost <= S.energy + pt.value;
      });
      if (!use && policy.smartPotion && lethal()) {
        use = S.hand.some((inst) => {
          const c = cardOf(inst);
          return (c.block || c.emberShield) && c.cost > S.energy && c.cost <= S.energy + pt.value;
        });
      }
    } else if (pt.effect === 'block') {
      const inc = incoming();
      use = inc > 0 && ((inc - guardNow(b)) >= Math.max(8, Math.round(p.hp * 0.5)) || (policy.smartPotion && lethal()));
    } else if (pt.effect === 'scorch_all') {
      use = R.aliveEnemies(S).some((e) => e && e.hp > 0 && ((e.status && e.status.scorch) || 0) < 4);
    } else if (pt.effect === 'ember_shield') {
      const inc = incoming();
      use = (p.emberShield || 0) <= 4 && inc > 0 && (inc > guardNow(b) || (policy.smartPotion && lethal()));
    } else if (pt.effect === 'vuln_all') {
      use = R.aliveEnemies(S).some((e) => e && e.hp > 20 && (e.status.vulnerable || 0) < 1)
        && S.hand.some((inst) => cardOf(inst).dmg);
    }
    if (!use) { i++; continue; }
    const r = R.usePotion(run, S, i);
    if (!r.ok) { i++; continue; }
    hist.potionsUsed += 1;
    run.hp = clamp(p.hp, 0, run.maxHp);
    if (r.effect === 'damage') {
      refreshAlias(b);
      const dead = r.targetUid ? S.enemies.find((x) => x.uid === r.targetUid) : foe;
      if (dead && dead.hp <= 0) handleEnemyKilled(b, dead);
      else if (dead) checkPhases(b, dead);
    }
    if (r.effect === 'scorch_all') {
      R.aliveEnemies(S).forEach((e) => checkPhases(b, e));
    }
    if (outcome(b)) { refreshAlias(b); return; }
  }
  refreshAlias(b);
}

function playPlayerTurn(b, hist, pol) {
  const S = b.state, p = S.player;
  const policy = pol || POLICIES.greedy;
  let actions = 0;
  while (actions < MAX_ACTIONS_PER_TURN) {
    const st = simTarget(S, b, policy);
    if (st && S.targetUid !== st.uid) { S.targetUid = st.uid; refreshAlias(b); }
    maybeUsePotions(b, hist, policy);
    if (outcome(b)) return;

    const playable = S.hand.filter((inst) => R.canPlay(cardOf(inst), S.energy));
    if (!playable.length) break;

    // safe / lean：致命回合先补防御（除非本回合能清场，或防御总量不够抵消伤害——此时优先打输出最高的敌人）
    if (policy.fatalDefense) {
      const inc = incomingDamage(b);
      const need = Math.max(0, inc - guardNow(b));
      if (need >= p.hp && !killAllPossible(b)) {
        let defBest = null, defScore = 0, totalDef = 0;
        for (const inst of playable) {
          const c = cardOf(inst);
          const gain = (c.block || 0) + (c.emberShield || 0)
            + ((c.emberShieldIfAttackPlayed && S.attackPlayedThisTurn) ? c.emberShieldIfAttackPlayed : 0);
          if (gain <= 0) continue;
          totalDef += gain;
          const s = gain / Math.max(0.6, c.cost);
          if (s > defScore) { defScore = s; defBest = inst; }
        }
        if (defBest && totalDef >= need) {
          playCard(b, defBest);
          actions += 1;
          if (outcome(b)) return;
          continue;
        }
      }
    }

    let best = null, bestDensity = 0;
    const inc = policy.fatalDefense ? incomingDamage(b) : 0;
    const need = policy.fatalDefense ? Math.max(0, inc - guardNow(b)) : 0;
    for (const inst of playable) {
      const c = cardOf(inst);
      let s = cardScore(c, b) / Math.max(0.6, c.cost);
      if (policy.fatalDefense && need > 0 && (c.block || c.emberShield)) {
        const gain = (c.block || 0) + (c.emberShield || 0);
        const urgent = need >= p.hp ? 2.2 : (need >= p.hp * 0.5 ? 1.4 : 1.0);
        s = (Math.min(gain, need) * urgent + Math.max(0, gain - need) * 0.15) / Math.max(0.6, c.cost);
      }
      if (s > bestDensity) { bestDensity = s; best = inst; }
    }
    if (!best || bestDensity <= 0.2) break;
    playCard(b, best);
    actions += 1;
    if (outcome(b)) return;
  }
  maybeUsePotions(b, hist, policy);
}

function enemyTurn(b) {
  const S = b.state, run = b.run;
  S.turn = 'enemy';
  S.player.healDown = 0;   // v3.1 #18：泣血标记只覆盖上一个敌方回合之后的玩家回合（玩家回合结束清除）
  // 弃手牌
  for (const inst of S.hand) S.discardPile.push(inst);
  S.hand = [];
  // 玩家回合结束：状态衰减 → 玩家灼烧（灼烧掉血同样算「本轮已受伤」）
  S.player.status = R.decayStatus(S.player.status);
  const pBurn = R.tickBurn(S.player, 0);
  if (pBurn && pBurn.damage > 0) S.playerHurtThisRound = true;
  if (S.player.hp <= 0) return 'lose';

  // 敌人行动（v2.0：按存活敌人顺序依次执行，可能召唤小怪；v2.2：同系连携每回合首次攻击 +2；v3.0：多段 / 治疗 / 影护 / 阶段切换；v3.1 #18：偷袭 / 噬魂 / 泣血 / 熄灼 / 血纱）
  S.linkUsed = {};
  const actors = R.aliveEnemies(S).slice();
  for (const u of actors) {
    if (u.hp <= 0) continue;
    // v3.4 BUG-10：轮到该敌人行动前，先结算其灼烧 → 灼痕（致死则跳过行动）
    if (u.trait && u.trait.id === 'waneBurn') {
      u.traitActCount = (u.traitActCount || 0) + 1;
      if (u.traitActCount % (u.trait.every || 3) === 0) {
        const burnNow = (u.status && u.status.burn) || 0;
        if (burnNow > 0) u.status.burn = Math.max(0, burnNow - 1);
      }
    }
    const ub = R.tickBurn(u, R.charBurnBonus(run));
    if (ub && ub.damage > 0) {
      S.stats.dmgDealt = (S.stats.dmgDealt || 0) + ub.damage;
      b.dmgDealt += ub.damage;
      if (ub.damage > (S.stats.maxHit || 0)) S.stats.maxHit = ub.damage;
      if (ub.damage > b.maxHit) b.maxHit = ub.damage;
    }
    if (u.hp <= 0) {
      handleEnemyKilled(b, u);
      if (R.isBattleWon(S)) { refreshAlias(b); return 'win'; }
      continue;
    }
    const us = R.tickScorchUnit(u);
    if (us && us.damage > 0) {
      S.stats.dmgDealt = (S.stats.dmgDealt || 0) + us.damage;
      b.dmgDealt += us.damage;
      if (us.damage > (S.stats.maxHit || 0)) S.stats.maxHit = us.damage;
      if (us.damage > b.maxHit) b.maxHit = us.damage;
      if (us.died) handleEnemyKilled(b, u);
      if (R.isBattleWon(S)) { refreshAlias(b); return 'win'; }
      if (u.hp <= 0) continue;
    }
    checkPhases(b, u);
    if (R.isBattleWon(S)) { refreshAlias(b); return 'win'; }
    if (u.hp <= 0) continue;
    const it = u.intent;
    if (!it) continue;
    const phaseBefore = u.phase || 0;
    if (it.type === 'attack') {
      let linkBonus = 0;
      if (u.link && u.link.tag && !S.linkUsed[u.link.tag]) {
        const lb = R.linkBonusFor(S, u);
        if (lb > 0) { linkBonus = lb; S.linkUsed[u.link.tag] = true; }
      }
      // v3.1 #18 P1-09：偷袭（玩家本轮未受伤 +2）/ 噬魂（玩家有护甲 +2），仅加在第一段
      const eTrait = u.trait || null;
      let traitBonus = 0;
      if (eTrait && eTrait.id === 'ambush' && !S.playerHurtThisRound) traitBonus += eTrait.bonus || 2;
      if (eTrait && eTrait.id === 'soulEater' && (S.player.block || 0) > 0) traitBonus += eTrait.blockBonus || 2;
      let dealtHp = 0;
      const hits = Math.max(1, it.hits || 1);
      for (let hi = 0; hi < hits; hi++) {
        if (u.hp <= 0 || S.player.hp <= 0) break;
        const atkVal = it.value + (hi === 0 ? linkBonus + traitBonus : 0);
        const r = playerDamage(b, atkVal);
        if (r.hpLoss > 0) dealtHp += r.hpLoss;
        if (R.isBattleWon(S)) return 'win';
        if (S.player.hp <= 0) return 'lose';
        const th = R.thornsOf(S.player);
        if (th > 0 && u.hp > 0) {
          const tr = R.resolveDamage(u, th);
          S.stats.dmgDealt = (S.stats.dmgDealt || 0) + tr.hpLoss;
          if (tr.hpLoss > (S.stats.maxHit || 0)) S.stats.maxHit = tr.hpLoss;
          if (u.hp <= 0) { handleEnemyKilled(b, u); break; }
          checkPhases(b, u);
        }
      }
      // v3.1 #18/#23：攻击附带虚弱 / 易伤（暮刃刺客突刺、灰潮溺者、焚名书吏、墓誓斩等）
      if (it.alsoWeak) S.player.status.weak = (S.player.status.weak || 0) + it.alsoWeak;
      if (it.alsoVuln) S.player.status.vulnerable = (S.player.status.vulnerable || 0) + it.alsoVuln;
      // 泣血：攻击造成生命伤害后，玩家下回合受到的治疗 -50%（含药水 / 吸血 / 击杀回血）
      if (dealtHp > 0 && eTrait && eTrait.id === 'bloodwail' && S.player.hp > 0) S.player.healDown = 1;
    } else if (it.type === 'block') {
      u.block += it.value;
      if (it.clearScorch && u.status) u.status.scorch = 0;
      if (it.alsoStrength) u.status.strength = (u.status.strength || 0) + it.alsoStrength;
    } else if (it.type === 'weak') {
      S.player.status.weak += it.value;
      if (it.alsoVuln) S.player.status.vulnerable = (S.player.status.vulnerable || 0) + it.alsoVuln;
    } else if (it.type === 'vulnerable') {
      S.player.status.vulnerable = (S.player.status.vulnerable || 0) + it.value;
    } else if (it.type === 'heal') {
      const allies = R.aliveEnemies(S).filter((a) => a && a.hp > 0);
      let tgt = u, low = u.hp / Math.max(1, u.maxHp);
      allies.forEach((a) => { const ratio = a.hp / Math.max(1, a.maxHp); if (ratio < low) { low = ratio; tgt = a; } });
      tgt.hp = Math.min(tgt.maxHp, tgt.hp + (it.value || 0));
      if (it.block) tgt.block = (tgt.block || 0) + it.block;
    } else if (it.type === 'blockAlly') {
      const list = R.aliveEnemies(S).filter((a) => a && a.hp > 0);
      let leader;
      if (u.trait && u.trait.blockAllyPick === 'lowest') {
        // v3.1 #18：血月祭仪「血纱」——优先为生命比例最低的其他友军加护甲，无友军则自身
        const others = list.filter((a) => a.uid !== u.uid);
        const pick = others.length ? others : [u];
        leader = pick.slice().sort((a, c) => (a.hp / Math.max(1, a.maxHp)) - (c.hp / Math.max(1, c.maxHp)))[0] || u;
      } else {
        leader = list.find((a) => a.uid === u.summonedBy && a.hp > 0) || list.find((a) => a.tier === '首领' && a.hp > 0) || u;
      }
      leader.block = (leader.block || 0) + (it.value || 0);
    } else if (it.type === 'summon') {
      const meta = it;
      if (meta.once && u.summonUsed) {
        u.block += 8;
      } else if (meta.maxSummons && (u.summonTimes || 0) >= meta.maxSummons) {
        u.block += 6;
      } else {
        const maxMinions = Math.max(0, meta.maxMinions || 0);
        const wantCount = Math.max(1, meta.count || 1);
        let spawned = null;
        for (let c = 0; c < wantCount; c++) {
          const list = S.enemies || [S.enemy];
          const owned = list.filter((x) => x && x.hp > 0 && x.summonedBy === u.uid).length;
          if (owned >= maxMinions || list.length >= 5) break;
          const ndef = R.scaleEnemy(meta.summonId || 'hound', {
            floor: meta.encFloor != null ? meta.encFloor : 0,
            ascension: run.ascension || 0,
            hpMult: meta.hpMult,
            atkBonus: meta.atkBonus,
            atkMult: meta.atkMult,
            phase2Strength: meta.phase2Strength
          });
          const nu = R.summonEnemy(S, ndef, { summonedBy: u.uid, summonCfg: u.summonCfg });
          if (!nu) break;
          if (!spawned) spawned = nu;
          nextIntentForUnit(nu, b.rand);
          syncUnitIntent(b, nu);
        }
        if (spawned) {
          u.summonTimes = (u.summonTimes || 0) + 1;
          if (meta.once) u.summonUsed = true;
        } else {
          u.block += 6;
        }
      }
    }
    if (S.player.hp <= 0) return 'lose';
    if (R.isBattleWon(S)) return 'win';
    if (u.hp > 0) {
      const phaseChanged = (u.phase || 0) !== phaseBefore;
      if (phaseChanged) {
        syncUnitIntent(b, u); // tryBossPhase 已初始化为新阶段首个意图
      } else {
        nextIntentForUnit(u, b.rand);
        syncUnitIntent(b, u);
      }
      u.status = R.decayStatus(u.status);   // v3.4 BUG-10：衰减仍在行动后、下一意图生成后
    }
  }
  refreshAlias(b);
  if (R.isBattleWon(S)) return 'win';
  if (S.player.hp <= 0) return 'lose';
  for (const u of R.aliveEnemies(S)) {
    if (u.hp > 0) checkPhases(b, u);
  }
  if (R.isBattleWon(S)) { refreshAlias(b); return 'win'; }
  refreshAlias(b);

  // 玩家新回合
  b.turns += 1;
  S.turnNo += 1;
  S.turn = 'player';
  S.playerHurtThisRound = false;   // v3.1 #18：新回合重新判定偷袭
  S.energy = CFG.energyMax + R.relicEnergyBonusForTurn(b.run, S.turnNo)
    + (R.act1EnergyBonus ? R.act1EnergyBonus(b.run, S.turnNo) : 0);
  b.firstAttackUsed = false;
  S.attackPlayedThisTurn = false;
  S.tideDetonateDrawUsed = false;
  S.player.block = 0;
  drawN(b, Math.max(1, CFG.drawPerTurn + R.relicExtraDraw(b.run) - R.relicDrawPenaltyForTurn(b.run, S.turnNo)));
  return null;
}

/** 打一场；返回 { result, turns, dmg, maxHit }，并把 Run.hp / battlesWon 写回 */
function simulateBattle(run, enc, seed, hist, pol) {
  const b = startBattle(run, enc, seed);
  const policy = pol || POLICIES.greedy;
  let result = null;
  let safety = 0;
  while (!result) {
    playPlayerTurn(b, hist, policy);
    result = outcome(b);
    if (result) break;
    result = enemyTurn(b);
    if (result) break;
    if (b.turns >= MAX_TURNS_PER_BATTLE || ++safety > MAX_TURNS_PER_BATTLE) {
      hist.timeouts = (hist.timeouts || 0) + 1;
      result = 'lose';
    }
  }
  run.hp = Math.max(0, b.state.player.hp);
  if (result === 'win') run.battlesWon = (run.battlesWon || 0) + 1;
  return { result, turns: b.turns, dmg: b.dmgDealt, maxHit: b.maxHit, hpLeft: run.hp };
}

/* =========================================================
 * 2. 局内流程策略（地图 / 奖励 / 商店 / 篝火 / 奇遇 / 首领遗物）
 * ========================================================= */
function pickNode(reach, run, pol) {
  if (reach.length === 1) return reach[0];
  const hpRatio = run.hp / run.maxHp;
  let best = reach[0], bestScore = -Infinity;
  for (const n of reach) {
    let s = 0;
    if (n.kind === 'battle') s = hpRatio > 0.35 ? 50 : 15;
    else if (n.kind === 'elite') s = hpRatio >= 0.68 ? 85 : 5;
    else if (n.kind === 'camp') s = hpRatio < 0.55 ? 95 : (hpRatio < 0.8 ? 62 : 32);
    else if (n.kind === 'shop') s = run.gold >= 55 ? 56 : (run.gold >= 25 ? 36 : 16);
    else if (n.kind === 'event') s = 44;
    else if (n.kind === 'boss') s = 999;
    s -= n.col * 0.01;
    if (s > bestScore) { bestScore = s; best = n; }
  }
  return best;
}

function pickBossRelic(choices, run) {
  if (RELIC_MODE === 'random' && run) {
    // 按种子随机三选一，用于测量各首领遗物对胜率的独立影响
    const rng = R.mulberry32((run.seed + 6101 * (run.floor + 1) + 977 * ((run.chapter || 1) - 1)) >>> 0);
    return choices[Math.min(choices.length - 1, Math.floor(rng() * choices.length))];
  }
  const pref = ['ashen_heart', 'blood_chalice', 'titan_grip', 'sunless_crown'];
  for (const id of pref) if (choices.indexOf(id) >= 0) return id;
  return choices[0];
}

function chooseReward(options, run, hist, pol) {
  const policy = pol || POLICIES.greedy;
  for (const id of options) {
    hist.appear[id] = (hist.appear[id] || 0) + 1;
    hist.appearedSet[id] = true;
  }
  let best = null, bestV = 0;
  for (const id of options) {
    const v = staticValue(A[id], run.charId);
    if (v > bestV) { bestV = v; best = id; }
  }
  let threshold = run.deck.length >= 26 ? 6.0 : 5.4;
  if (policy.leanDeck) {
    const over = Math.max(0, run.deck.length - 24);
    threshold = 5.6 + over * 0.4;                       // 牌组越大门槛越高
    if (run.deck.length >= 27 && bestV < 8.6) {          // 精简：只收高价值卡
      hist.skips += 1;
      return null;
    }
  }
  if (best && bestV >= threshold) {
    hist.taken[best] = (hist.taken[best] || 0) + 1;
    hist.picks.push(best);
    return best;
  }
  hist.skips += 1;
  return null;
}

function doShop(run, hist, pol) {
  const policy = pol || POLICIES.greedy;
  const rng = R.mulberry32((run.seed + 4241 * (run.floor + 1) + 2003 * ((run.chapter || 1) - 1)) >>> 0);
  const shop = R.rollShop(rng, run, run.floor);
  const removeWanted = !shop.removed && run.deck.length > (policy.leanDeck ? 18 : 10) && run.gold >= shop.removePrice;
  const leanFirst = policy.leanDeck && run.deck.length >= 26 && removeWanted;
  const doRemove = () => {
    if (!removeWanted || shop.removed) return;
    let worst = null, worstV = Infinity;
    for (const inst of run.deck) {
      if (inst.upgraded) continue;
      const v = staticValue(A[inst.id], run.charId);
      if (v < worstV) { worstV = v; worst = inst; }
    }
    if (worst && R.shopRemoveCard(run, shop, worst.uid).ok) hist.removed += 1;
  };
  if (leanFirst) doRemove();
  // 1) 遗物优先
  if (shop.relic && !shop.relic.sold && run.gold >= shop.relic.price) {
    if (R.shopBuyRelic(run, shop).ok) hist.relicsBought += 1;
  }
  // 2) 卡牌：买得起且静态价值最高（lean 在牌组偏大时只买高价值卡）
  let bestIdx = -1, bestV = 0;
  shop.cards.forEach((c, i) => {
    if (c.sold || run.gold < c.price) return;
    const v = staticValue(A[c.id], run.charId);
    if (v > bestV) { bestV = v; bestIdx = i; }
  });
  const buyFloor = (policy.leanDeck && run.deck.length >= 27) ? 8.6 : 5.4;
  if (bestIdx >= 0 && bestV >= buyFloor) {
    if (R.shopBuyCard(run, shop, bestIdx).ok) hist.cardsBought += 1;
  }
  // 3) 删牌：金币够就删一张最差的未升级牌
  if (!leanFirst) doRemove();
}

function doCamp(run, hist, pol) {
  const policy = pol || POLICIES.greedy;
  const ratio = run.hp / run.maxHp;
  const restBelow = policy.leanDeck ? 0.55 : 0.62;
  if (ratio < restBelow) {
    R.campfireHeal(run);
    hist.campRest += 1;
    return;
  }
  let best = null, bestDelta = 0;
  for (const inst of run.deck) {
    if (inst.upgraded) continue;
    const base = A[inst.id];
    if (!base) continue;
    const delta = staticValue(R.upgradeCard(base), run.charId) - staticValue(base, run.charId);
    if (delta > bestDelta) { bestDelta = delta; best = inst; }
  }
  if (best) { R.campfireUpgrade(run, best.uid); hist.campUpgrade += 1; }
  else { R.campfireHeal(run); hist.campRest += 1; }
}

function doEvent(run, hist, chapter) {
  const ch = chapter || run.chapter || 1;
  const rng0 = R.mulberry32((run.seed + R.EVENT_SEED_STEP * (run.floor + 1) + 4099 * (ch - 1)) >>> 0);
  const id = R.rollEvent(rng0, ch);
  let optId = null;
  if (id === 'blood_altar') optId = run.hp > 20 ? 'offer' : 'leave';
  else if (id === 'gamble_chest') optId = run.gold >= 20 ? 'bet' : 'leave';
  else if (id === 'ember_shrine') optId = 'pray';
  else if (id === 'healing_spring') optId = run.hp < run.maxHp ? 'drink' : 'leave';
  else if (id === 'tide_market') {
    if (run.gold >= 25 && (run.potions || []).length < 3) optId = 'buy_potion';
    else if ((run.maxHp || 0) - 5 >= 10 && (run.relics || []).length < 8) optId = 'pay_life';
    else optId = 'leave';
  }
  if (!optId) { hist.events++; return; }
  const rng = R.mulberry32((run.seed + R.EVENT_SEED_STEP * (run.floor + 1) + R.EVENT_OPTION_OFFSET + 4099 * (ch - 1)) >>> 0);
  const r = R.applyEventOption(run, id, optId, rng);
  if (r.ok) hist.events++;
}

function completeNode(run, node) {
  if (!Array.isArray(run.mapPath)) run.mapPath = [];
  if (run.mapPos && run.mapPath.indexOf(run.mapPos) < 0) run.mapPath.push(run.mapPos);
}

/** v3.0 第三幕支线：层入口一次性触发（第 1/2/4/5 层），按策略选择选项并领取奖励（可选支线：lean 策略在血量不足时略过） */
function maybeAct3Side(run, node, pol) {
  if ((run.chapter || 1) !== 3 || !node) return;
  const sideByRow = { 1: 'vera', 2: 'knight', 4: 'morn', 5: 'wanderer' };
  const sid = sideByRow[node.row | 0];
  if (!sid) return;
  if (run.act3 && run.act3.side && run.act3.side[sid]) return;
  let choice;
  if (sid === 'vera') choice = (run.hp / Math.max(1, run.maxHp) < 0.35) ? 'release' : 'remember';
  else if (sid === 'knight') choice = 'reforge';
  else if (sid === 'morn') choice = 'name';
  else choice = 'accept';
  R.applyAct3Side(run, sid, choice);
}

/** v3.1 #23：可选余烬残忆装载（--ember=on：每角色静态价值更高的起始备选牌 + 启程药水；--blessing=hp|potion：守誓者的祝福） */
function applyEmberLoadout(run, charId) {
  if (!EMBER_MODE && !BLESSING_MODE) return null;
  let EmberRules;
  try { EmberRules = require(path.join(__dirname, '..', 'src', 'core', 'ember.js')); } catch (e) { return null; }
  const swaps = (EmberRules.STARTER_SWAPS && EmberRules.STARTER_SWAPS[charId]) || [];
  let best = null, bestGain = -Infinity;
  swaps.forEach((o) => {
    const from = A[o.from], to = A[o.to];
    if (!from || !to) return;
    const gain = staticValue(to, charId) - staticValue(from, charId);
    if (gain > bestGain) { bestGain = gain; best = o; }
  });
  const state = EmberRules.emptyState();
  if (EMBER_MODE && best) state.starters[charId] = best.id;
  state.potion = EMBER_MODE === true;
  if (BLESSING_MODE) {
    state.blessing = { losses: EmberRules.BLESSING_LOSS_NEED || 2, enabled: true, kind: BLESSING_MODE };
  }
  const ld = EmberRules.loadout(state, charId);
  const rng = R.mulberry32((run.seed + 9901) >>> 0);
  return EmberRules.applyLoadout(run, ld, rng);
}

/**
 * v3.1 #23：第一幕入口剧情中唯一影响数值的节拍 a1_s5（失誓者与内门）：
 * 与 enterNodeStory 相同的节拍优先级；刻名（最大生命 -5、每场首回合 +1 能量）或砸门（守门怨灵战，胜后额外遗物）。
 * 返回 true 表示守门怨灵战失败（本局结束）。
 */
function maybeAct1Story(run, node, hist, pol) {
  if ((run.chapter || 1) !== 1 || !node) return false;
  if (!run.story || typeof run.story !== 'object') run.story = { seen: {} };
  if (!run.story.seen) run.story.seen = {};
  if (run.story.seen.a1_s5) return false;
  const row = node.row | 0;
  if (node.kind === 'boss') { run.story.seen.a1_s6_pre = true; return false; }
  if (node.enemyId && row === 0) { run.story.seen.a1_s1 = true; return false; }
  if (node.kind === 'elite' && node.enemyId === 'guard') { run.story.seen.a1_s4_pre = true; return false; }
  if (node.kind === 'camp') { run.story.seen.a1_s3 = true; return false; }
  if (row < 4) return false;
  run.story.seen.a1_s5 = true;
  // 启发式选择：最大生命 ≥45 选刻名（-5 最大生命换每场首回合 +1 能量）；否则砸门（额外战斗 + 遗物）
  const choice = run.maxHp >= 45 ? 'self' : 'break';
  if (!R.applyAct1Mark || !R.applyAct1Mark(run, choice).ok) return false;
  hist.act1Mark = choice;
  if (choice !== 'break') return false;
  const enc = { enemyId: 'wraith', kind: 'battle', row: 4, hpMult: 1.25, atkBonus: 1 };
  const battleSeed = (run.seed + 7919 * (run.floor + 1) + 5151) >>> 0;
  const br = simulateBattle(run, enc, battleSeed, hist, pol);
  hist.battles += 1;
  hist.turns += br.turns;
  if (br.result === 'lose') {
    hist.deathKind = 'battle';
    hist.deathEnemy = 'wraith';
    hist.deathChapter = 1;
    hist.deathRow = row;
    return true;
  }
  run.story.gateBattleDone = true;
  // 胜利：休整 + 常规三选一（与主流程 openReward 顺序一致）+ 额外 1 件遗物，然后继续原节点
  if (!R.relicNoRestHeal(run)) R.restHeal(run, R.RUN_REST_HEAL + R.relicHealOnWin(run));
  const rrng = R.mulberry32((run.seed + 7777 * (run.floor + 1) + 6161) >>> 0);
  const options = R.rollRewards(rrng, run.floor, { charId: run.charId });
  const pick = chooseReward(options, run, hist, pol);
  if (pick) R.addCardToRun(run, pick);
  if (R.rollRelicDrop) {
    const rid = R.rollRelicDrop(R.mulberry32((run.seed + 5171) >>> 0), run);
    if (rid) R.addRelicToRun(run, rid);
  }
  return false;
}

/* =========================================================
 * 3. 单局模拟
 * ========================================================= */
function simulateRun(seed, charId, ascension, policyName) {
  const pol = getPolicy(policyName);
  const run = R.makeRun(seed, charId, ascension);
  applyEmberLoadout(run, charId);
  const hist = {
    seed, charId, ascension, strategy: pol.name,
    appear: {}, taken: {}, appearedSet: {}, picks: [], takenWin: {}, appearWin: {},
    bossRelic: {}, bossRelicWin: {},
    arrive: {}, clear: {}, arriveNode: {}, clearNode: {}, arriveBoss: {}, clearBoss: {},
    skips: 0, turns: 0, battles: 0,
    potionsUsed: 0, relicsBought: 0, cardsBought: 0, removed: 0,
    campRest: 0, campUpgrade: 0, events: 0,
    eliteGift: {}, veilChoice: {}, act1Mark: '',
    deathKind: null, deathEnemy: null, deathChapter: 0, deathRow: -1,
    win: false, rows: 0, deckSize: 0, timeouts: 0
  };

  // v1.6：双幕征程——第一幕首领击败后领幕间奖励并晋级第二幕，第二幕首领击败才通关（v3.0：ACT_MAX=3）
  for (let chapter = 1; chapter <= R.ACT_MAX; chapter++) {
    run.chapter = chapter;
    run.mapPos = null;
    run.mapPath = [];
    run.floor = 0;
    const map = R.genMap(run.seed, chapter, { ascension: run.ascension });
    let actCleared = false;
    for (let step = 0; step < 40; step++) {
      const reach = R.reachableMapNodes(map, run);
      if (!reach.length) break;
      const node = pickNode(reach, run, pol);
      run.mapPos = node.id;
      run.floor = node.row;
      hist.rows = Math.max(hist.rows, node.row + 1);
      if (maybeAct1Story(run, node, hist, pol)) break;
      maybeAct3Side(run, node, pol);

      if (node.enemyId) {
        const enc = R.mapNodeEncounter(node);
        const nodeKey = 'c' + chapter + 'r' + (node.row | 0);
        hist.arrive[node.kind] = (hist.arrive[node.kind] || 0) + 1;
        hist.arriveNode[nodeKey] = (hist.arriveNode[nodeKey] || 0) + 1;
        if (node.kind === 'boss') hist.arriveBoss[chapter] = (hist.arriveBoss[chapter] || 0) + 1;
        // v3.1 #24 P1-04④：第 3 层精英前若牌组无破甲 / 破誓，赠永久牌或仅本场临时牌
        if (R.needsEliteGuardBreakGift && R.needsEliteGuardBreakGift(run, node)) {
          const vP = staticValue(A.poying, run.charId), vD = staticValue(A.duanshi, run.charId);
          let gift = vP > vD ? 'keep_poying' : 'keep_duanshi';
          if (pol.leanDeck && run.deck.length >= 26) gift = 'temp_poying';
          if (R.applyEliteGuardBreakGift && R.applyEliteGuardBreakGift(run, gift).ok) {
            hist.eliteGift[gift] = (hist.eliteGift[gift] || 0) + 1;
          }
        }
        const battleSeed = (run.seed + 7919 * (run.floor + 1) + 104729 * (chapter - 1)) >>> 0;
        const br = simulateBattle(run, enc, battleSeed, hist, pol);
        hist.battles += 1;
        hist.turns += br.turns;
        if (br.result === 'lose') {
          hist.deathKind = node.kind;
          hist.deathEnemy = enc.enemyId;
          hist.deathChapter = chapter;
          hist.deathRow = node.row | 0;
          break;
        }
        if (R.removeTempBattleCards) R.removeTempBattleCards(run);
        hist.clear[node.kind] = (hist.clear[node.kind] || 0) + 1;
        hist.clearNode[nodeKey] = (hist.clearNode[nodeKey] || 0) + 1;
        if (node.kind === 'boss') hist.clearBoss[chapter] = (hist.clearBoss[chapter] || 0) + 1;
        // v3.1：第二幕中段精英「被借口的永夜女皇·薇尔」胜利后：救（回复 20% 最大生命）或杀（+40 金币）
        if (enc.enemyId === 'veil_bound' && R.applyVeilChoice) {
          const missing = (run.maxHp || 0) - (run.hp || 0);
          const vc = missing >= Math.round((run.maxHp || 0) * 0.2) ? 'save' : 'slay';
          if (R.applyVeilChoice(run, vc).ok) hist.veilChoice[vc] = (hist.veilChoice[vc] || 0) + 1;
        }
        // 胜利奖励：金币（按节点类型）
        R.addGold(run, R.mapNodeGold(node));
        const isBoss = node.kind === 'boss';
        const isFinalBoss = isBoss && chapter >= R.ACT_MAX;
        const isElite = R.getEnemy(enc.enemyId).tier === '精英';
        if (!isBoss) {
          // 精英胜利 → 首领遗物三选一（此时尚未进奖励页，先拿遗物）
          if (isElite) {
            const brng = R.mulberry32((run.seed + 5303 * (run.floor + 1) + 1013 * (chapter - 1)) >>> 0);
            const choices = R.rollBossRelicChoices(brng, run, chapter);
            if (choices && choices.length) {
              const rid = pickBossRelic(choices, run);
              R.addRelicToRun(run, rid);
              hist.bossRelic[rid] = (hist.bossRelic[rid] || 0) + 1;
            }
          }
          // 药水掉落（确定性 rng，与主脚本同式；保底规则见 R.rollPotionDropWithGuarantee）
          const prng = R.mulberry32((run.seed + 8663 * (run.floor + 1) + 3001 * (chapter - 1) + (isElite ? 101 : 17)) >>> 0);
          const pid = R.rollPotionDropWithGuarantee
            ? R.rollPotionDropWithGuarantee(prng, run, isElite ? 'elite' : 'normal', node, chapter)
            : R.rollPotionDrop(prng, run, isElite ? 'elite' : 'normal');
          if (pid) R.addPotionToRun(run, pid);
        }
        if (isFinalBoss) { hist.win = true; actCleared = true; break; }
        // 休整 + 三选一奖励（openReward 里同顺序；第一幕首领额外回复最大生命 20%）
        const actBonus = isBoss ? Math.round(run.maxHp * R.ACT_CLEAR_HEAL_RATIO) : 0;
        if (!R.relicNoRestHeal(run)) R.restHeal(run, R.RUN_REST_HEAL + R.relicHealOnWin(run) + R.charHealOnWin(run) + actBonus);
        const rrng = R.mulberry32((run.seed + 7777 * (run.floor + 1) + 3001 * (chapter - 1)) >>> 0);
        const curated = R.curatedFirstReward ? R.curatedFirstReward(run) : null;
        const options = curated || R.rollRewards(rrng, run.floor, { charId: run.charId });
        if (curated && R.markFirstRewardDone) R.markFirstRewardDone(run);
        const pick = chooseReward(options, run, hist, pol);
        if (pick) R.addCardToRun(run, pick);
        completeNode(run, node);
        if (isBoss) { actCleared = true; break; }
      } else {
        // v3.1：下一层是精英 / 首领且药水栏为空时保底补给 1 瓶（与主脚本同规则）
        if (R.grantPotionBeforeThreat) {
          const grng = R.mulberry32((run.seed + 9311 * (run.floor + 1) + 7 * (chapter || 1)) >>> 0);
          R.grantPotionBeforeThreat(grng, run, node.row);
        }
        if (node.kind === 'shop') doShop(run, hist, pol);
        else if (node.kind === 'camp') doCamp(run, hist, pol);
        else if (node.kind === 'event') doEvent(run, hist, chapter);
        completeNode(run, node);
      }
    }
    if (hist.win || !actCleared) break;
  }
  hist.deckSize = run.deck.length;
  hist.hpEnd = run.hp;
  if (hist.win) {
    hist.picks.forEach((id) => { hist.takenWin[id] = (hist.takenWin[id] || 0) + 1; });
    Object.keys(hist.appearedSet).forEach((id) => { hist.appearWin[id] = (hist.appearWin[id] || 0) + 1; });
    Object.keys(hist.bossRelic).forEach((id) => { hist.bossRelicWin[id] = (hist.bossRelicWin[id] || 0) + 1; });
  }
  return hist;
}

/* =========================================================
 * 4. 汇总与报告
 * ========================================================= */
function seedFor(i, charIdx, asc) {
  const s = (100003 + i * 7919 + charIdx * 1000003 + asc * 15485863) >>> 0;
  return s === 0 ? 1 : s;
}

function pct(a, b) {
  if (!b) return '—';
  return (a / b * 100).toFixed(1) + '%';
}

function parseArgs(argv) {
  const out = { n: 1000, chars: DEFAULT_CHARS.slice(), asc: [0, 1, 2, 3, 4, 5], json: false, strategies: STRATEGY_ORDER.slice(), relic: 'fixed', ember: false, blessing: '' };
  for (const arg of argv) {
    if (arg === '--json') out.json = true;
    else if (arg === '--ember' || arg === '--ember=on' || arg === '--ember=1') out.ember = true;
    else if (arg === '--ember=off' || arg === '--ember=0') out.ember = false;
    else if (arg.startsWith('--blessing=')) {
      const b = arg.slice(11);
      out.blessing = (b === 'hp' || b === 'potion') ? b : '';
    }
    else if (arg.startsWith('--n=')) out.n = Math.max(1, parseInt(arg.slice(4), 10) || 1000);
    else if (arg.startsWith('--asc=')) out.asc = arg.slice(6).split(',').map((x) => parseInt(x, 10)).filter((x) => x >= 0 && x <= R.ASCENSION_MAX);
    else if (arg.startsWith('--chars=')) out.chars = arg.slice(8).split(',').filter((x) => !!R.CHARACTERS[x]);
    else if (arg.startsWith('--relic=')) out.relic = arg.slice(8) === 'random' ? 'random' : 'fixed';
    else if (arg.startsWith('--strategy=')) {
      const v = arg.slice(11).split(',').map((x) => x.trim()).filter((x) => !!POLICIES[x]);
      out.strategies = v.length ? v : STRATEGY_ORDER.slice();
    }
  }
  if (!out.chars.length) out.chars = DEFAULT_CHARS.slice();
  if (!out.asc.length) out.asc = [0];
  RELIC_MODE = out.relic;
  EMBER_MODE = !!out.ember;
  BLESSING_MODE = out.blessing || '';
  return out;
}

function newAgg() {
  return {
    runs: 0, wins: 0, winTurns: 0, battles: 0,
    byAsc: {}, appear: {}, taken: {}, takenWin: {}, appearWin: {}, skips: 0,
    bossRelic: {}, bossRelicWin: {},
    deathKind: { battle: 0, elite: 0, boss: 0 }, deathEnemy: {}, deathNode: {},
    arrive: {}, clear: {}, arriveNode: {}, clearNode: {}, arriveBoss: {}, clearBoss: {},
    potionsUsed: 0, timeouts: 0, rows: 0, deckSizeWin: 0, deckSizeAll: 0,
    campRest: 0, campUpgrade: 0, removed: 0, cardsBought: 0, relicsBought: 0
  };
}

/** 规则 + 数据 + 模拟器自身的指纹，用于判断两次基线是否可比 */
function rulesFingerprint() {
  try {
    const crypto = require('crypto');
    const fs = require('fs');
    const h = crypto.createHash('sha256');
    h.update(fs.readFileSync(path.join(__dirname, '..', 'src', 'core', 'rules.js')));
    h.update(fs.readFileSync(path.join(__dirname, '..', 'src', 'core', 'v30-data.js')));
    h.update(fs.readFileSync(path.join(__dirname, '..', 'src', 'core', 'ember.js')));
    h.update(fs.readFileSync(__filename));
    return 'sha256:' + h.digest('hex').slice(0, 16);
  } catch (e) {
    return '—';
  }
}

function runSimulation(opt) {
  const t0 = Date.now();
  const names = (opt.strategies && opt.strategies.length) ? opt.strategies : STRATEGY_ORDER.slice();
  const strategies = {};
  for (const sname of names) {
    const chars = {};
    for (let ci = 0; ci < opt.chars.length; ci++) {
      const cid = opt.chars[ci];
      const agg = newAgg();
      const charIdx = DEFAULT_CHARS.indexOf(cid);
      for (const asc of opt.asc) {
        let w = 0;
        for (let i = 0; i < opt.n; i++) {
          const seed = seedFor(i, charIdx, asc);
          const h = simulateRun(seed, cid, asc, sname);
          agg.runs += 1;
          agg.battles += h.battles;
          agg.potionsUsed += h.potionsUsed;
          agg.rows += h.rows;
          agg.timeouts += h.timeouts;
          agg.skips += h.skips;
          agg.campRest += h.campRest;
          agg.campUpgrade += h.campUpgrade;
          agg.removed += h.removed;
          agg.cardsBought += h.cardsBought;
          agg.relicsBought += h.relicsBought;
          agg.deckSizeAll += h.deckSize;
          for (const id of Object.keys(h.appear)) {
            agg.appear[id] = (agg.appear[id] || 0) + h.appear[id];
            agg.appearWin[id] = (agg.appearWin[id] || 0) + (h.appearWin[id] || 0);
          }
          for (const id of Object.keys(h.taken)) {
            agg.taken[id] = (agg.taken[id] || 0) + h.taken[id];
            agg.takenWin[id] = (agg.takenWin[id] || 0) + (h.takenWin[id] || 0);
          }
          for (const id of Object.keys(h.bossRelic)) {
            agg.bossRelic[id] = (agg.bossRelic[id] || 0) + h.bossRelic[id];
            agg.bossRelicWin[id] = (agg.bossRelicWin[id] || 0) + (h.bossRelicWin[id] || 0);
          }
          for (const k of Object.keys(h.arrive)) agg.arrive[k] = (agg.arrive[k] || 0) + h.arrive[k];
          for (const k of Object.keys(h.clear)) agg.clear[k] = (agg.clear[k] || 0) + h.clear[k];
          for (const k of Object.keys(h.arriveNode)) agg.arriveNode[k] = (agg.arriveNode[k] || 0) + h.arriveNode[k];
          for (const k of Object.keys(h.clearNode)) agg.clearNode[k] = (agg.clearNode[k] || 0) + h.clearNode[k];
          for (const k of Object.keys(h.arriveBoss)) agg.arriveBoss[k] = (agg.arriveBoss[k] || 0) + h.arriveBoss[k];
          for (const k of Object.keys(h.clearBoss)) agg.clearBoss[k] = (agg.clearBoss[k] || 0) + h.clearBoss[k];
          if (h.win) {
            agg.wins += 1; w += 1;
            agg.winTurns += h.turns;
            agg.deckSizeWin += h.deckSize;
          } else if (h.deathKind) {
            agg.deathKind[h.deathKind] = (agg.deathKind[h.deathKind] || 0) + 1;
            if (h.deathEnemy) agg.deathEnemy[h.deathEnemy] = (agg.deathEnemy[h.deathEnemy] || 0) + 1;
            const dk = 'c' + (h.deathChapter || 0) + 'r' + (h.deathRow >= 0 ? h.deathRow : '?');
            agg.deathNode[dk] = (agg.deathNode[dk] || 0) + 1;
          }
        }
        agg.byAsc[asc] = { runs: opt.n, wins: w };
      }
      chars[cid] = agg;
    }
    strategies[sname] = { chars };
  }
  return {
    opt,
    strategies,
    chars: strategies[names[0]].chars,   // 向后兼容：默认取第一种策略
    ms: Date.now() - t0,
    fingerprint: rulesFingerprint(),
    date: new Date().toISOString().slice(0, 19).replace('T', ' ')
  };
}

function fmtReport(res) {
  const { opt, strategies } = res;
  const names = Object.keys(strategies);
  const L = [];
  const totalRuns = names.reduce((s, n) => s + opt.chars.reduce((t, c) => t + strategies[n].chars[c].runs, 0), 0);
  const shortName = (cid) => R.getCharacter(cid).name.split('·')[0];
  L.push('# 数值平衡模拟报告（tests/sim.js · 三策略评估器）');
  L.push('');
  L.push(`- 规模：每角色每进阶 ${opt.n} 局 × 角色 ${opt.chars.length} × 进阶 ${opt.asc.length} × 策略 ${names.length} = 共 ${totalRuns} 局`);
  L.push(`- 角色：${opt.chars.map((c) => R.getCharacter(c).name).join(' / ')}；进阶：${opt.asc.join('、')}；A 组数值`);
  L.push(`- 耗时 ${(res.ms / 1000).toFixed(1)} 秒；规则指纹 ${res.fingerprint || '—'}；生成时间 ${res.date || '—'}`);
  L.push('- 策略：greedy=历史贪心基线；safe=致命回合先防守 + 守护/高威胁/荆棘感知目标 + 致命回合药水；lean=safe + 牌组管理（门槛随牌组变大、商店优先删牌、篝火更倾向升级）');
  L.push(`- 首领遗物模式：${opt.relic === 'random' ? 'random（按种子随机，用于测量各遗物胜率影响）' : 'fixed（历史固定优先级，策略之间可比）'}`);
  L.push(`- 元进度装载：${opt.ember ? '余烬残忆（静态价值最高的起始备选牌 + 启程药水）' : '关闭（纯规则基线）'}；守誓者的祝福：${opt.blessing === 'hp' ? '最大生命 +10%' : (opt.blessing === 'potion' ? '开局额外 1 瓶药水' : '关闭')}`);
  L.push('- 政策：第一幕门选择刻名（最大生命 ≥45 时；否则砸门挑战守门怨灵）；薇尔缺失生命 ≥20% 时救、否则杀；精英保底牌优先永久最高价值牌（lean 且牌组 ≥26 张时借临时破甲重刺）。');
  L.push('- 性质：启发式基线，用于横向比较与发现异常，不等同人类胜率。');
  L.push('');

  L.push('## 一、三策略通关率总览');
  L.push('');
  L.push('| 角色 | ' + names.map((n) => `${POLICIES[n].label}（全进阶）`).join(' | ') + ' |');
  L.push('|---|' + names.map(() => '---').join('|') + '|');
  for (const cid of opt.chars) {
    L.push('| ' + R.getCharacter(cid).name + ' | ' + names.map((n) => {
      const a = strategies[n].chars[cid];
      return pct(a.wins, a.runs);
    }).join(' | ') + ' |');
  }
  L.push('');
  L.push('| 角色（进阶 0） | ' + names.map((n) => POLICIES[n].label).join(' | ') + ' |');
  L.push('|---|' + names.map(() => '---').join('|') + '|');
  for (const cid of opt.chars) {
    L.push('| ' + R.getCharacter(cid).name + ' | ' + names.map((n) => {
      const a = strategies[n].chars[cid].byAsc[0];
      return a ? pct(a.wins, a.runs) : '—';
    }).join(' | ') + ' |');
  }
  L.push('');

  L.push('## 二、进阶矩阵（胜率）');
  L.push('');
  for (const n of names) {
    L.push(`### ${POLICIES[n].label}（${n}）`);
    L.push('');
    L.push('| 角色 | ' + opt.asc.map((a) => '进阶 ' + a).join(' | ') + ' | 合计 |');
    L.push('|---|' + opt.asc.map(() => '---').join('|') + '|---|');
    for (const cid of opt.chars) {
      const a = strategies[n].chars[cid];
      const cells = opt.asc.map((asc) => pct(a.byAsc[asc].wins, a.byAsc[asc].runs));
      L.push(`| ${R.getCharacter(cid).name} | ${cells.join(' | ')} | ${pct(a.wins, a.runs)} |`);
    }
    L.push('');
  }

  L.push('## 三、死亡层分布（阵亡局数 / 总局数）');
  L.push('');
  for (const n of names) {
    L.push(`### ${POLICIES[n].label}`);
    L.push('');
    const keySet = new Set();
    opt.chars.forEach((cid) => Object.keys(strategies[n].chars[cid].deathNode).forEach((k) => keySet.add(k)));
    const keys = Array.from(keySet).sort();
    L.push('| 角色 | ' + keys.map((k) => k.replace(/^c(\d+)r(\d+)$/, '第$1幕·层$2')).join(' | ') + ' | 普通战 | 精英 | 首领 |');
    L.push('|---|' + keys.map(() => '---').join('|') + '|---|---|---|');
    for (const cid of opt.chars) {
      const a = strategies[n].chars[cid];
      L.push('| ' + R.getCharacter(cid).name + ' | ' + keys.map((k) => pct(a.deathNode[k] || 0, a.runs)).join(' | ')
        + ` | ${pct(a.deathKind.battle, a.runs)} | ${pct(a.deathKind.elite, a.runs)} | ${pct(a.deathKind.boss, a.runs)} |`);
    }
    L.push('');
  }

  L.push('## 四、到达后通关率（清场 / 到达）');
  L.push('');
  for (const n of names) {
    L.push(`### ${POLICIES[n].label}`);
    L.push('');
    const chapters = [];
    for (let c = 1; c <= (R.ACT_MAX || 3); c++) chapters.push(c);
    L.push('| 角色 | 普通战 | 精英 | 首领 | ' + chapters.map((c) => `第${c}幕首领`).join(' | ') + ' |');
    L.push('|---|---|---|---|' + chapters.map(() => '---').join('|') + '|');
    for (const cid of opt.chars) {
      const a = strategies[n].chars[cid];
      const rate = (k) => pct(a.clear[k] || 0, a.arrive[k] || 0);
      const bossRate = (c) => pct(a.clearBoss[c] || 0, a.arriveBoss[c] || 0);
      L.push('| ' + R.getCharacter(cid).name + ` | ${rate('battle')} | ${rate('elite')} | ${rate('boss')} | `
        + chapters.map((c) => bossRate(c)).join(' | ') + ' |');
    }
    L.push('');
  }

  L.push('## 五、首领遗物：选取率 / 选取后胜率');
  L.push('');
  const relicIds = Object.keys(R.BOSS_RELICS || {});
  for (const n of names) {
    L.push(`### ${POLICIES[n].label}`);
    L.push('');
    L.push('| 遗物 | ' + opt.chars.map(shortName).join(' | ') + ' |');
    L.push('|---|' + opt.chars.map(() => '---').join('|') + '|');
    for (const rid of relicIds) {
      const cells = opt.chars.map((cid) => {
        const a = strategies[n].chars[cid];
        const got = a.bossRelic[rid] || 0, win = a.bossRelicWin[rid] || 0;
        return got ? `${pct(got, a.runs)} / ${pct(win, got)}` : '—';
      });
      L.push(`| ${(R.BOSS_RELICS[rid] && R.BOSS_RELICS[rid].name) || rid} | ${cells.join(' | ')} |`);
    }
    L.push('');
  }

  L.push('## 六、奖励卡牌：出现 → 选取率 / 选取后胜率');
  L.push('');
  for (const n of names) {
    L.push(`### ${POLICIES[n].label}`);
    L.push('');
    L.push('| 卡牌 | 费用 | 稀有度 | ' + opt.chars.map(shortName).join(' | ') + ' |');
    L.push('|---|---|---|' + opt.chars.map(() => '---').join('|') + '|');
    for (const id of REWARD_IDS) {
      const c = A[id];
      if (!c) continue;
      const cells = opt.chars.map((cid) => {
        const a = strategies[n].chars[cid];
        const ap = a.appear[id] || 0, tk = a.taken[id] || 0, tw = a.takenWin[id] || 0;
        return ap ? `${pct(tk, ap)} / ${pct(tw, tk)}（${tk}/${ap}）` : '—';
      });
      L.push(`| ${c.name} | ${c.cost} | ${R.rarityOf(id)} | ${cells.join(' | ')} |`);
    }
    L.push('');
  }

  L.push('## 七、对局概况与异常检查');
  L.push('');
  L.push('| 策略 | 角色 | 胜率 | 胜局平均回合 | 平均战斗场数 | 平均牌组 | 篝火 休息:升级 | 删牌/局 | 喝药/局 | 超时 |');
  L.push('|---|---|---|---|---|---|---|---|---|---|');
  for (const n of names) {
    for (const cid of opt.chars) {
      const a = strategies[n].chars[cid];
      const w = a.winTurns && a.wins ? (a.winTurns / a.wins).toFixed(1) : '—';
      const deck = a.runs ? (a.deckSizeAll / a.runs).toFixed(1) : '—';
      L.push(`| ${POLICIES[n].label} | ${shortName(cid)} | ${pct(a.wins, a.runs)} | ${w} | ${(a.battles / a.runs).toFixed(2)} | ${deck} | ${a.campRest}:${a.campUpgrade} | ${(a.removed / a.runs).toFixed(2)} | ${(a.potionsUsed / a.runs).toFixed(2)} | ${a.timeouts} |`);
    }
  }
  L.push('');

  // 角色强弱排序一致性
  if (names.length > 1) {
    L.push('## 八、策略一致性检查');
    L.push('');
    const order = names.map((n) => opt.chars.slice().sort((x, y) => {
      const ax = strategies[n].chars[x], ay = strategies[n].chars[y];
      return (ay.wins / Math.max(1, ay.runs)) - (ax.wins / Math.max(1, ax.runs));
    }).map(shortName).join(' > '));
    names.forEach((n, i) => L.push(`- ${POLICIES[n].label}：${order[i]}`));
    const same = order.every((o) => o === order[0]);
    L.push(`- 排序一致性：${same ? '一致' : '不一致（需人工复核）'}`);
    L.push('');
  }
  return L.join('\n');
}

function main() {
  const opt = parseArgs(process.argv.slice(2));
  const res = runSimulation(opt);
  if (opt.json) {
    process.stdout.write(JSON.stringify(res, null, 2) + '\n');
  } else {
    process.stdout.write(fmtReport(res) + '\n');
  }
}

if (require.main === module) main();

module.exports = {
  simulateRun, simulateBattle, staticValue, runSimulation, fmtReport,
  POLICIES, STRATEGY_ORDER, getPolicy, incomingDamage
};

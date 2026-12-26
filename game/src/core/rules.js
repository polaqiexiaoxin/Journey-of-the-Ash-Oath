(function (root, factory) {
 if (typeof module === 'object' && module.exports) {
  let v30 = null;
  try { v30 = require('./v30-data.js'); } catch (e) { v30 = null; }
  module.exports = factory(v30);
 } else root.BattleRules = factory(root.V30_DATA || null);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (V30) {
 'use strict';
 V30 = V30 || { KEYWORDS: {}, CARDS: {}, CHARACTERS: {}, ENEMIES: {}, RELICS: {}, BOSS_RELICS: {}, POTIONS: {}, ACHIEVEMENTS: {}, EVENTS: {}, ACT3: {}, TRIAL: null };
 const INTENT_BOSS = {
  pattern: ['attack', 'block', 'weak', 'attack', 'block', 'attack', 'weak'],
  attack: [18, 20, 23, 26],
  block: [12, 14, 16],
  weak: [2],
  meta: {
   attack: { name: '重击' },
   block: { name: '护甲' },
   weak: { name: '虚弱' }
  }
 };
 const DEFAULT_CONFIG = {
  player: { name: '烬誓骑士·伊瑟兰', portrait: 'assets/knight.png', maxHp: 78 },
  enemy: { name: '骸骨魔王·莫尔葛', maxHp: 168 },
  energyMax: 3,
  openingHand: 4,
  drawPerTurn: 5,
  handLimit: 10,
  vulnMult: 1.5,
  weakMult: 0.75,
  lowHpRatio: 0.25,
  intent: INTENT_BOSS
 };
 const GUARD_REDUCTION = 0.25;
 const LINK_BONUS = 2;
 const KEYWORDS = {
  guard: {
   id: 'guard', name: '守护', glyph: '🛡', value: Math.round(GUARD_REDUCTION * 100),
   desc: '护卫存活时，其他敌人受到攻击牌伤害降低 25%（向下取整）；护卫自身不受影响，无视守护的牌可穿透。'
  },
  link: {
   id: 'link', name: '连携', glyph: '⛓', value: LINK_BONUS,
   desc: '同系敌人同时存活时，每回合该系首次攻击额外造成 +2 伤害；每个敌人回合每系至多触发一次。'
  },
  scorch: V30.KEYWORDS.scorch || { id: 'scorch', name: '灼痕', glyph: '✹', value: 5, desc: '最多 5 层，敌方行动前自动引爆。' },
  emberShield: V30.KEYWORDS.emberShield || { id: 'emberShield', name: '余烬护盾', glyph: '⬡', value: 12, desc: '玩家专属护盾，上限 12，跨回合保留。' },
  detonate: V30.KEYWORDS.detonate || { id: 'detonate', name: '引爆', glyph: '✸', value: 3, desc: '提前消耗灼痕造成无视护甲伤害并获余烬护盾。' }
 };
 const SCORCH_MAX = 5;
 const EMBER_SHIELD_MAX = 12;
 const ENEMIES = {
  hound: {
   id: 'hound', name: '狂乱骨犬', tier: '普通', maxHp: 60,
   portrait: 'assets/enemies/hound.png', passive: null,
   phase2: { name: '狂怒', text: '半血狂怒：获得 3 层力量（攻击 +3）', strength: 3 },
   intent: {
    pattern: ['attack', 'attack', 'attack', 'weak'],
    attack: [14, 18, 22],
    weak: [1],
    meta: { attack: { name: '撕咬' }, weak: { name: '狂吠' } }
   }
  },
  guard: {
   id: 'guard', name: '幽铠守卫', tier: '精英', maxHp: 80,
   portrait: 'assets/enemies/guard.png', passive: { thorns: 1 },
   link: { tag: 'oath', bonus: LINK_BONUS },
   phase2: { name: '铁壁狂怒', text: '半血狂怒：荆棘 +2，获得 2 层力量', strength: 2, thorns: 2 },
   intent: {
    pattern: ['block', 'attack', 'block', 'attack', 'block', 'block', 'attack'],
    attack: [11, 13, 15],
    block: [10, 12, 14],
    meta: { attack: { name: '劈砍' }, block: { name: '护甲' } }
   }
  },
  molge: {
   id: 'molge', name: '骸骨魔王·莫尔葛', tier: '首领', maxHp: 168,
   portrait: 'assets/demon.png', passive: null,
   phase2: { name: '魔王狂怒', text: '半血狂怒：获得 2 层力量（攻击 +2）', strength: 2 },
   intent: INTENT_BOSS
  },
  shade: {
   id: 'shade', name: '噬魂幽影', tier: '精英', maxHp: 88,
   portrait: 'assets/enemies/shade.png', passive: null,
   // v3.1 #18 P1-09：池敌独有规则——噬魂：玩家有护甲时攻击 +2
   trait: { id: 'soulEater', name: '噬魂', nameEn: 'Soul Eater', desc: '若玩家当前有护甲，噬魂爪攻击 +2。', descEn: 'Soul Claw deals +2 damage while the player has Armor.', blockBonus: 2 },
   phase2: { name: '幽影狂怒', text: '半血狂怒：获得 2 层力量', strength: 2 },
   intent: {
    pool: [
     { type: 'attack', weight: 3 },
     { type: 'block', weight: 2 },
     { type: 'weak', weight: 1 }
    ],
    attack: [11, 14, 17],
    block: [8, 10, 12],
    weak: [1],
    meta: { attack: { name: '噬魂爪' }, block: { name: '暗影披风' }, weak: { name: '哀嚎' } }
   }
  },
  wraith: {
   id: 'wraith', name: '泣血怨灵', tier: '普通', maxHp: 66,
   portrait: 'assets/enemies/wraith.png', passive: null,
   // v3.1 #18 P1-09：池敌独有规则——泣血：攻击造成生命伤害后，玩家下回合治疗 -50%
   trait: { id: 'bloodwail', name: '泣血', nameEn: 'Blood Wail', desc: '攻击造成生命伤害后，玩家下回合受到的治疗 -50%。', descEn: 'After its attack deals HP damage, the player heals 50% less next turn.', healMult: 0.5 },
   phase2: { name: '怨灵狂怒', text: '半血狂怒：获得 2 层力量（攻击 +2）', strength: 2 },
   intent: {
    pool: [
     { type: 'attack', weight: 3 },
     { type: 'block', weight: 1 },
     { type: 'weak', weight: 1 }
    ],
    attack: [11, 14, 17],
    block: [7, 9, 11],
    weak: [1],
    meta: { attack: { name: '血泣' }, block: { name: '幽纱' }, weak: { name: '哀嚎' } }
   }
  },
  cultist: {
   id: 'cultist', name: '余烬祭司', tier: '普通', maxHp: 68,
   portrait: 'assets/enemies/cultist.png', passive: null,
   // v3.1 #18 P1-09：第一幕下放变体——熄灼：每 3 回合熄灭自身 1 层灼烧
   trait: { id: 'waneBurn', name: '熄灼', nameEn: 'Ember Wane', desc: '每 3 个回合熄灭自身 1 层灼烧。', descEn: 'Every 3 rounds, removes 1 Burn stack from itself.', every: 3 },
   phase2: { name: '献祭狂怒', text: '半血狂怒：获得 3 层力量（攻击 +3）', strength: 3 },
   intent: {
    pool: [
     { type: 'attack', weight: 3 },
     { type: 'block', weight: 1 },
     { type: 'weak', weight: 2 }
    ],
    attack: [12, 15, 18],
    block: [8, 10, 12],
    weak: [1],
    meta: { attack: { name: '灼印' }, block: { name: '灰幕' }, weak: { name: '咒缚' } }
   }
  },
  priestess: {
   id: 'priestess', name: '血月女祭司', tier: '精英', maxHp: 100,
   portrait: 'assets/enemies/priestess.png', passive: null,
   phase2: { name: '血月狂怒', text: '半血狂怒：获得 2 层力量，获得 2 层荆棘', strength: 2, thorns: 2 },
   intent: {
    pool: [
     { type: 'attack', weight: 3 },
     { type: 'block', weight: 2 },
     { type: 'weak', weight: 2 }
    ],
    attack: [13, 16, 19],
    block: [10, 12, 14],
    weak: [1],
    meta: { attack: { name: '血月斩' }, block: { name: '祭礼帷幕' }, weak: { name: '低语诅咒' } }
   },
   // v3.1 #18 P1-09：第二幕专属变体「血月祭仪」——步进循环：护甲→攻击→治疗+护甲→血纱护友→诅咒
   variants: {
    bloodRitual: {
     trait: {
      id: 'bloodRitual', name: '血月祭仪', nameEn: 'Blood Moon Rite', blockAllyPick: 'lowest',
      desc: '仪轨循环：帷幕护甲 → 血月斩 → 血月祭（治疗+护甲）→ 血纱（为生命比例最低的友军加护甲，无友军则自身）→ 低语诅咒。',
      descEn: 'Rite cycle: Veil armor → Blood Moon Slash → Blood Moon Rite (heal + Armor) → Crimson Veil (gives Armor to the lowest-HP ally, or self) → Whispered Curse.'
     },
     intent: {
      steps: [
       { type: 'block', name: '祭礼帷幕', nameEn: 'Rite Veil', value: 12 },
       { type: 'attack', name: '血月斩', nameEn: 'Blood Moon Slash', value: 14 },
       { type: 'heal', name: '血月祭', nameEn: 'Blood Moon Rite', value: 10, block: 6 },
       { type: 'blockAlly', name: '血纱庇护', nameEn: 'Crimson Veil', value: 8 },
       { type: 'weak', name: '低语诅咒', nameEn: 'Whispered Curse', value: 1, alsoVuln: 1 }
      ],
      meta: { attack: { name: '血月斩' }, block: { name: '祭礼帷幕' }, weak: { name: '低语诅咒' }, heal: { name: '血月祭' }, blockAlly: { name: '血纱庇护' } }
     }
    }
   }
  },
  veil: {
   id: 'veil', name: '永夜女皇·薇尔', tier: '首领', maxHp: 190,
   portrait: 'assets/enemies/veil.png', passive: null,
   phase2: { name: '永夜狂怒', text: '半血狂怒：获得 3 层力量（攻击 +3）', strength: 3 },
   intent: {
    pool: [
     { type: 'attack', weight: 3 },
     { type: 'block', weight: 2 },
     { type: 'weak', weight: 1 }
    ],
    attack: [18, 21, 24, 27],
    block: [12, 14, 16],
    weak: [2],
    meta: { attack: { name: '永夜斩' }, block: { name: '星幕' }, weak: { name: '梦魇' } }
   }
  },
  veil_bound: {
   id: 'veil_bound', name: '被借口的永夜女皇·薇尔', nameEn: 'Viel, the Borrowed Eternal Night Queen', tier: '精英', tierEn: 'Elite', maxHp: 124,
   portrait: 'assets/enemies/veil.png', passive: null,
   phase2: { name: '挣脱借口', nameEn: 'Shed the Borrowed Form', text: '半血：薇尔挣断王座的借口，力量 +2', textEn: 'At 50% HP: Viel breaks free of the throne\'s borrowed pretext; gains 2 Strength', strength: 2 },
   intent: {
    pool: [
     { type: 'attack', weight: 3 },
     { type: 'block', weight: 2 },
     { type: 'weak', weight: 1 }
    ],
    attack: [14, 17, 20, 23],
    block: [10, 12, 14],
    weak: [1],
    meta: { attack: { name: '永夜斩', nameEn: 'Evernight Slash' }, block: { name: '星幕', nameEn: 'Starveil' }, weak: { name: '梦魇', nameEn: 'Nightmare' } }
   }
  },
  eclipse: {
   id: 'eclipse', name: '蚀日魔君·阿撒兹', tier: '首领', maxHp: 205,
   portrait: 'assets/enemies/eclipse.png', passive: null,
   phase2: { name: '蚀日狂怒', text: '半血狂怒：获得 3 层力量，获得 1 层荆棘', strength: 3, thorns: 1 },
   intent: {
    pool: [
     { type: 'attack', weight: 3 },
     { type: 'block', weight: 2 },
     { type: 'weak', weight: 1 }
    ],
    attack: [18, 21, 24, 27],
    block: [13, 15, 17],
    weak: [2],
    meta: { attack: { name: '蚀日斩' }, block: { name: '黑曜帷幕' }, weak: { name: '日蚀诅咒' } }
   }
  },
  duskblade: {
   id: 'duskblade', name: '暮刃刺客', tier: '普通', maxHp: 58,
   portrait: 'assets/enemies/duskblade.png', passive: null,
   // v3.1 #18 P1-09：池敌独有规则——偷袭：玩家本回合尚未受伤时攻击 +2
   trait: { id: 'ambush', name: '偷袭', nameEn: 'Ambush', desc: '若玩家本回合尚未受伤，本次攻击 +2。', descEn: 'Deals +2 damage if the player has not been hurt this round.', bonus: 2 },
   link: { tag: 'oath', bonus: LINK_BONUS },
   phase2: { name: '暮刃狂怒', text: '半血狂怒：获得 2 层力量（攻击 +2）', strength: 2 },
   intent: {
    pool: [
     { type: 'attack', weight: 3 },
     { type: 'block', weight: 1 },
     { type: 'weak', weight: 1 }
    ],
    attack: [11, 14, 17],
    block: [6, 8, 10],
    weak: [1],
    meta: { attack: { name: '暮刃回斩' }, block: { name: '影步' }, weak: { name: '割筋' } }
   }
  },
  warden: {
   id: 'warden', name: '铁誓护卫', tier: '普通', maxHp: 40,
   portrait: 'assets/enemies/warden.png', passive: { guard: { reduction: GUARD_REDUCTION } },
   link: { tag: 'oath', bonus: LINK_BONUS },
   phase2: { name: '铁誓狂怒', text: '半血狂怒：获得 2 层力量（盾击 +2）', strength: 2 },
   intent: {
    pool: [
     { type: 'attack', weight: 2 },
     { type: 'block', weight: 2 }
    ],
    attack: [9, 11, 13],
    block: [7, 9, 11],
    meta: { attack: { name: '铁誓盾击' }, block: { name: '结阵' } }
   }
  },
  cryptpriest: {
   id: 'cryptpriest', name: '墓誓祭司', tier: '精英', maxHp: 108,
   portrait: 'assets/enemies/cryptpriest.png', passive: null,
 // v3.1 #18：步进仪轨（护甲→攻击→清灼痕→诅咒→唤刃），保留旧 pool 字段
   trait: { id: 'graveRite', name: '净誓', nameEn: 'Grave Rite', desc: '仪轨循环：骨帷护甲 → 墓誓斩（附虚弱）→ 净焰清灼痕 → 镇魂诅咒 → 唤刃。', descEn: 'Rite cycle: Bone Veil armor → Grave Oath slash (Weak) → Pure Flame clears Scorch → Soul Curse → Blade Call.' },
   link: { tag: 'oath', bonus: LINK_BONUS },
   phase2: { name: '墓誓狂怒', text: '半血狂怒：获得 2 层力量，获得 2 层荆棘', strength: 2, thorns: 2 },
   intent: {
    steps: [
     { type: 'block', name: '骨帷', nameEn: 'Bone Veil', value: 12 },
     { type: 'attack', name: '墓誓斩', nameEn: 'Grave Oath', value: 16, alsoWeak: 1 },
     { type: 'block', name: '净焰祷', nameEn: 'Pure Flame', value: 8, clearScorch: true },
     { type: 'weak', name: '镇魂祷', nameEn: 'Soul Curse', value: 1, alsoVuln: 1 },
     { type: 'summon', name: '唤刃', nameEn: 'Blade Call', value: 1, count: 1, summonId: 'duskblade', maxMinions: 1, maxSummons: 2, hpMult: 0.5, atkBonus: 0, encFloor: 0 }
    ],
    pool: [
     { type: 'attack', weight: 3 },
     { type: 'block', weight: 2 },
     { type: 'weak', weight: 1 },
     { type: 'summon', weight: 1 }
    ],
    attack: [13, 16, 19],
    block: [10, 12, 14],
    weak: [1],
    summon: [1],
    meta: {
     attack: { name: '墓誓斩' },
     block: { name: '骨帷' },
     weak: { name: '镇魂祷' },
     summon: { name: '唤刃', summonId: 'duskblade', maxMinions: 1, hpMult: 0.5, atkBonus: 0, encFloor: 0 }
    }
   }
  }
 };
 Object.keys(V30.ENEMIES || {}).forEach(function (id) { ENEMIES[id] = V30.ENEMIES[id]; });
 const PHASE2_RATIO = 0.5;
 const ENCOUNTERS = [
  { floor: 0, enemyId: 'hound', kind: 'normal', hpMult: 1, atkBonus: 0 },
  { floor: 1, enemyId: 'guard', kind: 'elite', hpMult: 1, atkBonus: 0 },
  { floor: 2, enemyId: 'molge', kind: 'boss', hpMult: 1, atkBonus: 0 }
 ];
 const RUN_FLOORS = ENCOUNTERS.map(function (e) { return e.enemyId; });
 const RUN_REST_HEAL = 12;
 const ASCENSION_MAX = 5;
 const ASCENSION_HP_STEP = 0.07;  // v3.1 起废弃，仅兼容旧引用
 const ASCENSION_ATK_STEP = 1;    // v3.1 起废弃，仅兼容旧引用
 // v3.1 进阶阶梯重做：每级只新增一个压力源，不再线性叠加。
 // A1 +5% 生命；A2 精英攻击 +1；A3 +10% 生命 + 全敌攻击 +1 + 精英出现率上调；
 // A4 篝火休息回复 -25%；A5 +15% 生命 + 首领攻击再 +1
 const ASCENSION_LADDER = [
  { hp: 0,    atkAll: 0, atkElite: 0, atkBoss: 0, campHeal: 1,    eliteRate: 0 },
  { hp: 0.05, atkAll: 0, atkElite: 0, atkBoss: 0, campHeal: 1,    eliteRate: 0 },
  { hp: 0.06, atkAll: 0, atkElite: 1, atkBoss: 0, campHeal: 1,    eliteRate: 0 },
  { hp: 0.08, atkAll: 1, atkElite: 1, atkBoss: 0, campHeal: 1,    eliteRate: 1 },
  { hp: 0.10, atkAll: 1, atkElite: 1, atkBoss: 0, campHeal: 0.75, eliteRate: 1 },
  { hp: 0.12, atkAll: 1, atkElite: 1, atkBoss: 1, campHeal: 0.75, eliteRate: 1 }
 ];
 function ascensionMods(ascension) {
  const a = Math.min(Math.max(0, (ascension | 0)), ASCENSION_MAX);
  return ASCENSION_LADDER[a];
 }
 function ascensionHpMult(ascension) { return 1 + ascensionMods(ascension).hp; }
 function ascensionCampHealMult(ascension) { return ascensionMods(ascension).campHeal; }
 function ascensionEliteRateUp(ascension) { return ascensionMods(ascension).eliteRate > 0; }
 function ascensionAtkBonus(enemyTier, ascension) {
  const m = ascensionMods(ascension);
  if (enemyTier === '首领') return m.atkAll + m.atkBoss;
  if (enemyTier === '精英') return Math.max(m.atkAll, m.atkElite);
  return m.atkAll;
 }
 function ascensionUnlockWins(ascension) {
  const a = Math.floor(Number(ascension) || 0);
  return Math.min(ASCENSION_MAX, Math.max(0, a));
 }
 function unlockedAscension(wins) {
  const w = Math.floor(Number(wins) || 0);
  return Math.min(ASCENSION_MAX, Math.max(0, w));
 }
 function isAscensionUnlocked(wins, ascension) {
  const a = Math.floor(Number(ascension) || 0);
  return a >= 0 && a <= ASCENSION_MAX && a <= unlockedAscension(wins);
 }
 const MAP_ROWS = 7;
 const MAP_COLS = 3;
 const MAP_ROW_HEIGHT = 80;   // SVG 坐标单位：每层高 80，7 层共 560
 const MAP_KINDS = {
  battle: { id: 'battle', name: '战斗', glyph: '⚔', desc: '普通战斗：胜利获得金币与卡牌奖励' },
  elite: { id: 'elite', name: '精英', glyph: '☠', desc: '精英战斗：胜利后三选一获得首领遗物' },
  event: { id: 'event', name: '奇遇', glyph: '✦', desc: '未知事件：以血换牌、赌运气、白得遗物或泉水疗伤' },
  shop: { id: 'shop', name: '商店', glyph: '◆', desc: '用金币购买卡牌与遗物，也可花钱删牌' },
  camp: { id: 'camp', name: '篝火', glyph: '🔥', desc: '休息回复 25% 生命，或锻造升级一张牌（同时回复 8% 生命）' },
  boss: { id: 'boss', name: '首领', glyph: '♛', desc: '本幕首领：击败后完成征程' }
 };
 const MAP_ROW_KINDS = [
  ['battle'],
  ['shop', 'camp', 'event'],
  ['battle', 'elite', 'battle'],
  ['camp', 'battle', 'event'],
  ['elite', 'battle', 'battle'],
  ['shop', 'camp', 'event'],
  ['boss']
 ];
 const ACT_MAX = 3;
 const ACT_MAX_PLANNED = 3;
 const ACT3_ENABLED_DEFAULT = true;
 const ACT_NAMES = { 1: '第一幕·余烬回廊', 2: '第二幕·永夜王庭', 3: '第三幕·烬海彼岸' };
 const ACT_CLEAR_HEAL_RATIO = 0.2;   // 击败一幕首领后的额外恢复（最大生命 20%，不超上限）
 const MAP_ROW_KINDS_ACT2 = [
  ['battle'],
  ['battle', 'event', 'camp'],
  ['elite', 'battle', 'shop'],
  ['battle', 'camp', 'event'],
  ['elite', 'battle', 'battle'],
  ['shop', 'camp', 'event'],
  ['boss']
 ];
 const CHAPTERS = {
  1: { id: 1, name: '第一幕·余烬回廊', enabled: true },
  2: { id: 2, name: '第二幕·永夜王庭', enabled: true },
  3: { id: 3, name: '第三幕·烬海彼岸', enabled: true, previewOnly: false }
 };
 const ACT3_CHAPTER_OFFSET = 0;
 const MAP_ROW_KINDS_ACT3 = [
  ['battle'],
  ['event', 'battle', 'camp'],
  ['battle', 'elite', 'shop'],
  ['camp', 'battle', 'event'],
  ['elite', 'battle', 'battle'],
  ['shop', 'camp', 'elite'],
  ['boss']
 ];
 const ACT3_DIFFICULTY_SCALING = { enabled: true, hpMult: 1, atkBonus: 0, chapterOffset: ACT3_CHAPTER_OFFSET };
 const ACT3_DEFAULT_ROW = 0.02;
 function act3Enabled(opts) {
  if (opts && (opts.act3Enabled === false || opts.act3 === false)) return false;
  return ACT3_ENABLED_DEFAULT;
 }
 function getActMax(opts) { return act3Enabled(opts) ? ACT_MAX_PLANNED : 2; }
 function getChapterConfig(chapter, opts) {
  const en = act3Enabled(opts);
  const max = getActMax(opts);
  const raw = Math.floor(Number(chapter) || 1) || 1;
  const ch = (raw === 3 && !en) ? 3 : Math.min(max, Math.max(1, raw));
  const def = CHAPTERS[ch] || CHAPTERS[1];
  return {
   id: ch, name: def.name, maxActs: max, totalPlanned: ACT_MAX_PLANNED,
   act3Enabled: en, previewOnly: ch === 3 && !en, enabled: ch <= max
  };
 }
 function normalizeChapterField(raw, opts) {
  const max = getActMax(opts);
  const n = (typeof raw === 'number' && isFinite(raw)) ? Math.floor(raw) : 1;
  return Math.min(max, Math.max(1, n));
 }
 function previewAct3Migration(raw, opts) {
  let obj = raw;
  if (typeof raw === 'string') { try { obj = JSON.parse(raw); } catch (e) { return { ok: false, save: null, reason: 'format' }; } }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { ok: false, save: null, reason: 'format' };
  const sv = normalizeSave(obj);
  if (!sv) return { ok: false, save: null, reason: 'corrupt' };
  const en = act3Enabled(opts);
  if (!en && sv.run.chapter > 2) {
   sv.run.chapter = 2;
   sv.run.mapPos = null;
   sv.run.mapPath = [];
   sv.run.floor = 0;
  }
  const fromChapter = (obj.run && typeof obj.run.chapter === 'number' && isFinite(obj.run.chapter)) ? Math.floor(obj.run.chapter) : 1;
  return {
   ok: true, previewOnly: false, act3Enabled: en,
   fromChapter: fromChapter, chapter: sv.run.chapter, toChapter: sv.run.chapter,
   clamped: fromChapter !== sv.run.chapter, migrated: false,
   mapKindsAct3: en ? MAP_ROW_KINDS_ACT3 : null,
   save: sv
  };
 }
 function getMapRowKinds(chapter) {
  const ch = chapter | 0;
  if (ch >= 3) return MAP_ROW_KINDS_ACT3;
  return (ch >= 2) ? MAP_ROW_KINDS_ACT2 : MAP_ROW_KINDS;
 }
 function act3BattleProfile(kind, row, s, even) {
  if (kind === 'boss') return { enemyId: 'noctking', encFloor: 2, hpMult: 1, atkBonus: 0 };
  if (kind === 'elite') {
   let cprof;
   if (row <= 2) {
    cprof = { enemyId: 'namescribe', encFloor: 1, hpMult: 1.15, atkBonus: 1 };
    cprof.packName = '焚名书吏与誓翼';
    cprof.pack = [{ enemyId: 'oathwing', encFloor: 0, hpMult: 0.7, atkBonus: 0 }];
   } else if (row <= 4) {
    cprof = { enemyId: 'tidepriest', encFloor: 1, hpMult: 1.25, atkBonus: 2 };
    cprof.packName = '逆潮祭司与溺者';
    cprof.pack = [{ enemyId: 'tidehusk', encFloor: 0, hpMult: 0.7, atkBonus: 0 }];
   } else {
    const id = even ? 'tidepriest' : 'namescribe';
    cprof = { enemyId: id, encFloor: 1, hpMult: 1.4, atkBonus: 2 };
   }
   return cprof;
  }
  if (row === 0) return { enemyId: 'tidehusk', encFloor: 0, hpMult: 1, atkBonus: 0 };
  if (row === 1) return even ? { enemyId: 'oathwing', encFloor: 0, hpMult: 1.1, atkBonus: 1 } : { enemyId: 'tidehusk', encFloor: 0, hpMult: 1.15, atkBonus: 1 };
  if (row === 2) return { enemyId: 'oathwing', encFloor: 0, hpMult: 1.25, atkBonus: 1 };
  if (row === 3) return even ? { enemyId: 'oathwing', encFloor: 0, hpMult: 1.3, atkBonus: 2 } : { enemyId: 'tidehusk', encFloor: 0, hpMult: 1.35, atkBonus: 1 };
  if (row === 4) return even ? { enemyId: 'oathwing', encFloor: 0, hpMult: 1.45, atkBonus: 2 } : { enemyId: 'tidehusk', encFloor: 0, hpMult: 1.45, atkBonus: 2 };
  return { enemyId: 'tidehusk', encFloor: 0, hpMult: 1.5, atkBonus: 2 };
 }
 function mapBattleProfile(kind, row, seed, chapter, allowMulti) {
  const s = (typeof seed === 'number') ? (seed >>> 0) : 0;
  const multiOK = allowMulti !== false;
  const even = s > 0 && s % 2 === 0;
  const ch = Math.min(ACT_MAX, Math.max(1, (chapter | 0) || 1));
  let prof;
  if (ch >= 3) return act3BattleProfile(kind, row, s, even);
  if (ch >= 2) {
   if (kind === 'boss') return { enemyId: 'eclipse', encFloor: 2, hpMult: 1, atkBonus: 0 };
   if (kind === 'elite') {
 // v3.1：第二幕第 3 层固定为薇尔（可救下或杀死）
    if (row <= 2) return { enemyId: 'veil_bound', encFloor: 1, hpMult: 1, atkBonus: 0 };
    const usePriestess = even;
    let cprof;
    if (even && s > 0 && s % 6 === 0) cprof = { enemyId: 'cryptpriest', encFloor: 1, hpMult: 1.3, atkBonus: 1 };
    else cprof = { enemyId: usePriestess ? 'priestess' : 'shade', encFloor: 1, hpMult: 1.3, atkBonus: 1 };
 // v3.1：第二幕血月女祭司启用变体「血月祭仪」
    if (cprof.enemyId === 'priestess') cprof.variant = 'bloodRitual';
    return withEliteEscort(cprof, kind, s, row, ch, multiOK);
   }
   const flip = even ? 1 : 0;
   let prof;
   if (row === 0) return { enemyId: 'cultist', encFloor: 0, hpMult: 1.1, atkBonus: 0 };
   if (row === 1) {
    if (even && s > 0 && s % 6 === 0) return { enemyId: 'duskblade', encFloor: 0, hpMult: 1.3, atkBonus: 1 };
    return { enemyId: flip ? 'wraith' : 'cultist', encFloor: 0, hpMult: 1.3, atkBonus: 1 };
   }
   if (row === 2) prof = { enemyId: flip ? 'cultist' : 'wraith', encFloor: 0, hpMult: 1.35, atkBonus: 1 };
   else if (row === 3) prof = { enemyId: flip ? 'wraith' : 'cultist', encFloor: 0, hpMult: 1.5, atkBonus: 1 };
   else if (row === 4) prof = { enemyId: flip ? 'cultist' : 'wraith', encFloor: 0, hpMult: 1.6, atkBonus: 2 };
   else prof = { enemyId: 'cultist', encFloor: 0, hpMult: 1.2, atkBonus: 1 };
   return withPackProfile(prof, kind, row, s, ch, multiOK);
  }
  if (kind === 'elite') {
   let eprof;
   if (row >= 4 && s > 0 && s % 4 === 0) eprof = { enemyId: 'priestess', encFloor: 1, hpMult: 1.1, atkBonus: 0 };
   else {
    const useShade = row >= 4 && even;
    eprof = { enemyId: useShade ? 'shade' : 'guard', encFloor: 1, hpMult: row >= 4 ? 1.1 : 1, atkBonus: 0 };
   }
   return withEliteEscort(eprof, kind, s, row, ch, multiOK);
  }
  if (kind === 'boss') return { enemyId: 'molge', encFloor: 2, hpMult: 1, atkBonus: 0 };
  if (row === 3 && even) prof = { enemyId: 'wraith', encFloor: 0, hpMult: 1.3, atkBonus: 0 };
  else if (row === 4 && even) prof = { enemyId: 'cultist', encFloor: 0, hpMult: 1.45, atkBonus: 1 };
  else if (row === 2 && even && s > 0 && s % 6 === 0) prof = { enemyId: 'duskblade', encFloor: 0, hpMult: 1.15, atkBonus: 0 };
  else {
   const byRow = { 0: [1, 0], 2: [1.2, 0], 3: [1.3, 0], 4: [1.45, 1] };
   const p = byRow[row] || [1, 0];
   prof = { enemyId: 'hound', encFloor: 0, hpMult: p[0], atkBonus: p[1] };
  }
  return withPackProfile(prof, kind, row, s, ch, multiOK);
 }
 function withEliteEscort(prof, kind, s, row, chapter, allowMulti) {
  if (!prof || kind !== 'elite') return prof;
  if (allowMulti === false) return prof;
  if (!(s > 0 && s % 2 === 0)) return prof;
  if (prof.enemyId === 'warden' || prof.enemyId === 'veil_bound') return prof;
  const ch = (chapter | 0) || 1;
  const r = (row | 0);
  if (ch === 1 && r < 4) return prof;
  // v3.4 BUG-12：第一幕偶数种子已由 row3/row4 编队占用唯一多敌名额，精英不再配护卫（整幕最多 1 场多敌）
  if (ch === 1) return prof;
  const out = Object.assign({}, prof);
  out.packName = '铁誓护卫编队';
 // v3.1：第一幕第 5 层精英护卫 28 血、守护减伤 15%
  out.pack = (ch === 1)
   ? [{ enemyId: 'warden', encFloor: 0, hpMult: 0.7, atkBonus: 0, guardReduction: 0.15 }]
   : [{ enemyId: 'warden', encFloor: 0, hpMult: 1, atkBonus: 0 }];
  return out;
 }
 function withPackProfile(prof, kind, row, s, ch, allowMulti) {
  if (!prof || kind !== 'battle') return prof;
  if (!(s > 0)) return prof;
  if (allowMulti === false) return prof;
  const out = Object.assign({}, prof);
  // v3.4 BUG-12：随从统一模板——血量 ×0.25、攻击 ×0.6、无攻击加成、半血狂怒 +1；每幕最多 1 场多敌编队
  const mob = { hpMult: 0.25, atkMult: 0.6, atkBonus: 0, phase2Strength: 1 };
  const summon = { enemyId: 'hound', maxMinions: 1, hpMult: 0.25, atkMult: 0.6, phase2Strength: 1, atkBonus: 0, encFloor: 0, name: '唤骨', weight: 1, once: true };
  if (ch >= 2) {
   if (s % 2 === 1) {
    const pk = s % 6;
    if (pk === 1 && row === 2) {
     out.enemyId = 'cultist'; out.hpMult = 1.25; out.atkBonus = 0;
     out.packName = '祭司与怨灵';
     out.pack = [Object.assign({ enemyId: 'wraith', encFloor: 0 }, mob)];
    } else if (pk === 3 && row === 3) {
     out.enemyId = 'wraith'; out.hpMult = 1.35; out.atkBonus = 1;
     out.packName = '双生怨灵';
     out.pack = [Object.assign({ enemyId: 'wraith', encFloor: 0 }, mob)];
    } else if (pk === 5 && row === 4) {
     out.enemyId = 'cultist'; out.hpMult = 1.4; out.atkBonus = 1;
     out.packName = '唤骨祭仪';
     out.pack = [Object.assign({ enemyId: 'wraith', encFloor: 0 }, mob)];
     if (s % 4 === 1) out.pack.push({ enemyId: 'warden', encFloor: 0, hpMult: 0.75, atkMult: 1, atkBonus: 0 });
     out.summon = Object.assign({}, summon);
    }
   }
   return out;
  }
  const pk = s % 4;
  if (pk === 2 && row === 3) {
   out.hpMult = 1.15; out.atkBonus = 0;
   out.packName = '怨灵与猎犬';
   out.pack = [Object.assign({ enemyId: 'hound', encFloor: 0 }, mob)];
  } else if (pk === 0 && row === 4) {
   out.hpMult = 1.25; out.atkBonus = 0; out.phase2Strength = 2;
   out.packName = '余烬祭司与骨犬';
   out.pack = [Object.assign({ enemyId: 'hound', encFloor: 0 }, mob)];
   out.summon = Object.assign({}, summon);
  }
  return out;
 }
 function genMap(seed, chapter, opts) {
  const s = ((seed >>> 0) || 1);
  const ch = Math.min(ACT_MAX, Math.max(1, (chapter | 0) || 1));
  const rng = mulberry32((s + 6101 * ch) >>> 0);
  const rowKinds = getMapRowKinds(ch);
  const eliteUp = ascensionEliteRateUp(opts && opts.ascension);
  const rows = [];
  // v3.4 BUG-12：同一幕最多 1 场多敌编队/精英护卫，按节点生成顺序占用唯一名额
  let multiUsed = false;
  for (let r = 0; r < MAP_ROWS; r++) {
   const base = rowKinds[r].slice();
 // v3.1：进阶 3 起每幕第 4 层一个战斗节点升格为精英
   if (eliteUp && r === 3 && base.length > 1 && base.indexOf('elite') < 0 && base.indexOf('battle') >= 0) {
    base[base.indexOf('battle')] = 'elite';
   }
   const kinds = (base.length > 1) ? shuffle(base, rng) : base;
   const rowNodes = [];
   if (kinds.length === 1) {
    const kind = kinds[0];
    const col = 1;
    const prof = (kind === 'battle' || kind === 'elite' || kind === 'boss') ? mapBattleProfile(kind, r, s, ch, !multiUsed) : null;
    if (prof && (prof.packName || (Array.isArray(prof.pack) && prof.pack.length) || prof.summon)) multiUsed = true;
    rowNodes.push(makeMapNode(r, col, kind, prof));
   } else {
    kinds.forEach(function (kind, col) {
     const prof = (kind === 'battle' || kind === 'elite' || kind === 'boss') ? mapBattleProfile(kind, r, s, ch, !multiUsed) : null;
     if (prof && (prof.packName || (Array.isArray(prof.pack) && prof.pack.length) || prof.summon)) multiUsed = true;
     rowNodes.push(makeMapNode(r, col, kind, prof));
    });
   }
   rows.push(rowNodes);
  }
  for (let r = 0; r < MAP_ROWS - 1; r++) {
   rows[r].forEach(function (node) {
    rows[r + 1].forEach(function (next) {
     if (rows[r].length === 1 || rows[r + 1].length === 1 || Math.abs(node.col - next.col) <= 1) {
      node.next.push(next.id);
     }
    });
   });
  }
  const nodes = [];
  rows.forEach(function (rowNodes) { rowNodes.forEach(function (n) { nodes.push(n); }); });
  return { seed: s, chapter: ch, rows: rows, nodes: nodes, startId: rows[0][0].id, bossId: rows[MAP_ROWS - 1][0].id };
 }
 function makeMapNode(row, col, kind, prof) {
  const info = MAP_KINDS[kind] || MAP_KINDS.battle;
  const node = {
   id: 'r' + row + 'c' + col, row: row, col: col, kind: kind,
   name: info.name, glyph: info.glyph, desc: info.desc,
   enemyId: prof ? prof.enemyId : null,
   encFloor: prof ? prof.encFloor : 0,
   hpMult: prof ? prof.hpMult : 1,
   atkBonus: prof ? prof.atkBonus : 0,
   next: []
  };
  if (prof && Array.isArray(prof.pack) && prof.pack.length) node.pack = prof.pack.map(function (x) { return Object.assign({}, x); });
  if (prof && prof.summon) node.summon = Object.assign({}, prof.summon);
  if (prof && prof.atkMult != null) node.atkMult = prof.atkMult;
  if (prof && prof.phase2Strength != null) node.phase2Strength = prof.phase2Strength;
  if (prof && prof.packName) node.packName = prof.packName;
  if (prof && prof.variant) node.variant = prof.variant;   // v3.1 #18 P1-09：敌人专属变体（如血月祭仪）
  return node;
 }
 function getMapNode(map, id) {
  if (!map || !id) return null;
  for (let i = 0; i < map.nodes.length; i++) if (map.nodes[i].id === id) return map.nodes[i];
  return null;
 }
 function getRunMap(run) {
  return genMap(run && run.seed != null ? run.seed : 1, run && run.chapter ? run.chapter : 1, { ascension: run && run.ascension });
 }
 function mapNodeEncounter(node) {
  if (!node || !node.enemyId) return null;
  const enc = { enemyId: node.enemyId, floor: node.encFloor, hpMult: node.hpMult, atkBonus: node.atkBonus, kind: node.kind };
  if (Array.isArray(node.pack) && node.pack.length) enc.pack = node.pack.map(function (x) { return Object.assign({}, x); });
  if (node.summon) enc.summon = Object.assign({}, node.summon);
  if (node.atkMult != null) enc.atkMult = node.atkMult;
  if (node.phase2Strength != null) enc.phase2Strength = node.phase2Strength;
  if (node.packName) enc.packName = node.packName;
  if (node.variant) enc.variant = node.variant;   // v3.1 #18 P1-09
  return enc;
 }
 function mapNodeGold(node) {
  const k = node && node.kind;
  if (k === 'boss') return GOLD_REWARD[2];
  if (k === 'elite') return GOLD_REWARD[1];
  return GOLD_REWARD[0];
 }
 function reachableMapNodes(map, run) {
  if (!map || !run) return [];
  if (!run.mapPos) return [getMapNode(map, map.startId)].filter(Boolean);
  const cur = getMapNode(map, run.mapPos);
  if (!cur) return [getMapNode(map, map.startId)].filter(Boolean);
  return cur.next.map(function (id) { return getMapNode(map, id); }).filter(Boolean);
 }
 const CARDS = {
  zhanhun: { name: '斩魂', cost: 1, type: 'attack', tag: '斩击', target: 'enemy', dmg: 6, hue: 0, glyph: '⚔', flavor: '断魂之刃，斩尽邪祟。' },
  liekong: { name: '裂空双斩', cost: 2, type: 'attack', tag: '连击', target: 'enemy', dmg: 4, hits: 2, hue: 350, glyph: '✕', flavor: '刀光交错，裂空成痕。' },
  yujin: { name: '余烬飞弹', cost: 1, type: 'attack', tag: '灼魂', target: 'enemy', dmg: 5, vfx: 'fireball', hue: 25, glyph: '🔥', flavor: '不灭余烬，追魂索命。' },
  anying: { name: '暗影重击', cost: 2, type: 'attack', tag: '重击', target: 'enemy', dmg: 11, hue: 270, glyph: '🗡', flavor: '暗影凝锋，一击碎骨。' },
  shihun: { name: '噬魂之触', cost: 0, type: 'attack', tag: '吸魂', target: 'enemy', dmg: 4, drain: 0.4, hue: 170, glyph: '☠', flavor: '触之魂灭，噬之身枯。' },
  heiyao: { name: '黑曜壁垒', cost: 1, type: 'skill', tag: '护盾', target: 'none', block: 7, hue: 220, glyph: '🛡', flavor: '黑曜为壁，万法不侵。' },
  eyun: { name: '厄运印记', cost: 1, type: 'skill', tag: '易伤', target: 'none', vuln: 2, hue: 330, glyph: '👁', flavor: '厄运缠身，创口难愈。' },
  xinghong: { name: '猩红契约', cost: 1, type: 'skill', tag: '力量', target: 'none', strength: 2, hue: 345, glyph: '❤', flavor: '以血立誓，力破万钧。' },
  xueyue: { name: '血月契约', cost: 1, type: 'skill', tag: '战术', target: 'none', strength: 1, vuln: 2, hue: 5, glyph: '🌙', flavor: '血月为证，攻守易势。' },
  lingquan: { name: '灵泉涌动', cost: 0, type: 'skill', tag: '涌泉', target: 'none', draw: 2, up: { draw: 3 }, hue: 205, glyph: '⛲', flavor: '灵泉自虚空涌流不息。' },
  linghun: { name: '灵魂汲取', cost: 0, type: 'skill', tag: '回能', target: 'none', energy: 1, up: { draw: 1 }, hue: 45, glyph: '⏳', flavor: '渴饮魂火，重燃余力。' },
  yuhuo: { name: '狱火烙印', cost: 1, type: 'attack', tag: '灼烧', target: 'enemy', dmg: 4, burn: 3, hue: 20, glyph: '☄', flavor: '烙入骨血的余火，久久不熄。' },
  huijin: { name: '灰烬风暴', cost: 2, type: 'attack', tag: '灼烧', target: 'enemy', aoe: true, dmg: 4, hits: 2, burn: 4, hue: 15, glyph: '✹', flavor: '灰烬卷成风暴，吞没残躯。' },
  fenxin: { name: '焚心咒印', cost: 1, type: 'skill', tag: '灼烧', target: 'none', burn: 4, hue: 30, glyph: '♨', flavor: '以心头血为引，焚尽敌魂。' },
  xueyin: { name: '血饮之刃', cost: 1, type: 'attack', tag: '吸血', target: 'enemy', dmg: 5, drain: 0.5, hue: 350, glyph: '🩸', flavor: '刃饮敌血，反哺己身。' },
  shixue: { name: '噬血狂潮', cost: 2, type: 'attack', tag: '吸血', target: 'enemy', dmg: 5, hits: 2, drain: 0.5, hue: 345, glyph: '❥', flavor: '血色潮汐之下，无人幸免。' },
  jingji: { name: '荆棘甲胄', cost: 1, type: 'skill', tag: '荆棘', target: 'none', block: 5, thorns: 1, hue: 130, glyph: '🌵', flavor: '缠身荆棘，触之即伤。' },
  tiebi: { name: '铁壁反震', cost: 2, type: 'skill', tag: '荆棘', target: 'none', block: 10, thorns: 2, hue: 150, glyph: '🧱', flavor: '铸铁为壁，以震来敌。' },
  xushi: { name: '蓄势待发', cost: 0, type: 'skill', tag: '蓄力', target: 'none', charge: 1, draw: 1, hue: 50, glyph: '⚡', flavor: '弓满未发，其势千钧。' },
  chongzhan: { name: '蓄力重斩', cost: 2, type: 'attack', tag: '蓄力', target: 'enemy', dmg: 9, charge: 1, hue: 40, glyph: '🪓', flavor: '蓄势一斩，开山裂石。' },
  ranhun: { name: '燃魂', cost: 0, type: 'skill', tag: '消耗', target: 'none', energy: 1, draw: 2, exhaust: true, hue: 35, glyph: '🕯', flavor: '焚尽一缕魂火，换取片刻锋芒。' },
  pofu: { name: '破釜沉舟', cost: 1, type: 'attack', tag: '消耗', target: 'enemy', dmg: 10, up: { dmg: 13 }, exhaust: true, hue: 0, glyph: '💥', flavor: '退路已断，唯有一战。' },
  juesha: { name: '绝杀', cost: 2, type: 'attack', tag: '消耗', target: 'enemy', dmg: 18, up: { dmg: 24 }, exhaust: true, hue: 355, glyph: '🔪', flavor: '一击定生死，再无回头。' },
  huixiang: { name: '余烬回响', cost: 1, type: 'skill', tag: '灼烧', target: 'none', burn: 3, burnBonusIfBurning: 2, draw: 1, hue: 28, glyph: '✺', flavor: '余火低鸣，在灰烬里唤回旧日的回响。' },
  huobi: { name: '余火壁垒', cost: 1, type: 'skill', tag: '灼烧', target: 'none', block: 3, burn: 3, hue: 24, glyph: '♨', flavor: '余火为壁，触者自焚。' },
  jiren: { name: '棘刃', cost: 1, type: 'attack', tag: '荆棘', target: 'enemy', dmg: 5, thorns: 1, hue: 135, glyph: '🗡', flavor: '刃上生棘，伤敌亦护己。' },
  fanjia: { name: '反甲冲锋', cost: 2, type: 'attack', tag: '荆棘', target: 'enemy', dmg: 10, thorns: 2, hue: 145, glyph: '🌵', flavor: '披棘而进，撞碎一切来敌。' },
  xuelian: { name: '血镰', cost: 2, type: 'attack', tag: '吸血', target: 'enemy', dmg: 6, hits: 2, drain: 0.5, hue: 340, glyph: '🌙', flavor: '弯镰过处，血色成潮。' },
  xueyan: { name: '血月盛宴', cost: 3, type: 'attack', tag: '吸血', target: 'enemy', dmg: 9, hits: 2, drain: 0.5, hue: 345, glyph: '❥', flavor: '血月高悬，此宴无归。' },
  jingwang: { name: '荆棘王庭', cost: 2, type: 'skill', tag: '荆棘', target: 'none', block: 8, thorns: 3, draw: 1, hue: 150, glyph: '♛', flavor: '荆棘加冕，王座之下无人幸免。' },
  chudun: { name: '蓄能壁垒', cost: 1, type: 'skill', tag: '蓄力', target: 'none', block: 3, charge: 1, hue: 55, glyph: '⚡', flavor: '守中藏势，一击待发。' },
  tieyi: { name: '铁誓', cost: 1, type: 'skill', tag: '护盾', target: 'none', block: 6, draw: 1, hue: 215, glyph: '🛡', flavor: '以铁为誓，寸步不让。' },
  huixuan: { name: '回旋斩', cost: 1, type: 'attack', tag: '横扫', target: 'enemy', aoe: true, dmg: 5, hue: 35, glyph: '🌀', flavor: '刀光回旋，遍斩阵中诸敌。' },
  duanshi: { name: '断誓斩', cost: 1, type: 'attack', tag: '破誓', target: 'enemy', dmg: 7, guardedBonus: 3, pierceGuard: true, hue: 48, glyph: '⚔', flavor: '誓约既断，守护亦成虚妄。' },
  poying: { name: '破甲重刺', cost: 1, type: 'attack', tag: '破甲', target: 'enemy', dmg: 6, sunder: 4, up: { sunder: 6 }, hue: 200, glyph: '⚒', flavor: '先碎其甲，再贯其躯。' },
  zhanshou: { name: '斩卫', cost: 1, type: 'attack', tag: '猎卫', target: 'enemy', dmg: 7, slayGuard: { energy: 1 }, hue: 160, glyph: '🎯', flavor: '护卫倒下之时，阵线随之崩解。' },
  qiehuan: { name: '转刃', cost: 1, type: 'attack', tag: '换位', target: 'enemy', dmg: 6, swapAfter: true, multiDraw: 1, hue: 305, glyph: '↻', flavor: '刃锋一转，杀意已指下一人。' }
 };
 const PRESETS = {
  A: {
   key: 'A',
   label: 'A 组',
   desc: '10.0s 无状态画面读数',
   dmg: { zhanhun: 6, liekong: 4, yujin: 5, anying: 11, shihun: 4 }
  },
  B: {
   key: 'B',
   label: 'B 组',
   desc: '23–25s / 43.6s 画面读数',
   dmg: { zhanhun: 10, liekong: 7, yujin: 9, anying: 18, shihun: 7 }
  }
 };
 function buildCards(preset) {
  const p = PRESETS[preset] || PRESETS.A;
  const out = {};
  Object.keys(CARDS).forEach(function (id) {
   const c = Object.assign({}, CARDS[id]);
   if (c.dmg && p.dmg[id] != null) c.dmg = p.dmg[id];
   out[id] = c;
  });
  return out;
 }
 const DECK = [
  'zhanhun', 'zhanhun', 'zhanhun',
  'liekong', 'liekong',
  'yujin', 'yujin', 'yujin',
  'anying', 'anying',
  'shihun', 'shihun',
  'heiyao', 'heiyao', 'heiyao',
  'eyun', 'eyun',
  'xinghong', 'xinghong',
  'xueyue',
  'lingquan', 'lingquan',
  'linghun', 'linghun'
 ];
 const CHAR_DECK_PYRO = [
  'zhanhun', 'zhanhun', 'yujin', 'yujin', 'yujin',
  'yuhuo', 'yuhuo', 'yuhuo', 'fenxin', 'fenxin', 'huijin',
  'heiyao', 'heiyao', 'heiyao', 'eyun', 'eyun',
  'xinghong', 'xinghong', 'xueyue',
  'lingquan', 'lingquan', 'linghun', 'linghun', 'xushi'
 ];
 const CHAR_DECK_BONE = [
  'zhanhun', 'zhanhun', 'zhanhun', 'liekong', 'liekong', 'liekong',
  'yujin', 'xueyin', 'xueyin', 'shixue',
  'jingji', 'jingji', 'tiebi',
  'heiyao', 'heiyao', 'heiyao', 'heiyao',
  'eyun', 'eyun', 'xinghong', 'xinghong',
  'lingquan', 'lingquan', 'linghun'
 ];
 const CHARACTERS = {
  knight: {
   id: 'knight', name: '烬誓骑士·伊瑟兰', short: '烬誓骑士', glyph: '⚔', accent: '#ffcf8a',
   portrait: 'assets/knight.png', maxHp: 88, deck: DECK, passive: { startBlock: 1, healOnWin: 1 },
   desc: '均衡：标准 24 张初始牌组；每场战斗开始获得 1 点护甲，战斗胜利后额外回复 1 点生命（v3.4 模拟调平）'
  },
  pyromancer: {
   id: 'pyromancer', name: '灰烬法师·薇拉', short: '灰烬法师', glyph: '🔥', accent: '#ff8a4a',
   portrait: 'assets/pyromancer.png', maxHp: 84, deck: CHAR_DECK_PYRO, passive: { burnBonus: 1, startBurn: 2 },
   desc: '灼烧流：初始牌组偏灼烧；每场战斗开始对当前目标施加 2 层灼烧，灼烧结算额外 +1 伤害'
  },
  bonewalker: {
   id: 'bonewalker', name: '骸骨使徒·莫恩', short: '骸骨使徒', glyph: '🦴', accent: '#9fd6d0',
   portrait: 'assets/bonewalker.png', maxHp: 63, deck: CHAR_DECK_BONE, passive: { startThorns: 1 },
   desc: '荆棘吸血流：精简吸血与荆棘牌组（24 张）；每场战斗开始获得 1 层荆棘'
  }
 };
 Object.keys(V30.CARDS || {}).forEach(function (id) { CARDS[id] = V30.CARDS[id]; });
 Object.keys(V30.CHARACTERS || {}).forEach(function (id) { CHARACTERS[id] = V30.CHARACTERS[id]; });
 function getCharacter(charId) { return CHARACTERS[charId] || CHARACTERS.knight; }
 function charStartBlock(run) { return (getCharacter(run && run.charId).passive.startBlock || 0); }
 function charStartThorns(run) { return (getCharacter(run && run.charId).passive.startThorns || 0); }
 function charBurnBonus(run) { return (getCharacter(run && run.charId).passive.burnBonus || 0); }
 function charStartEmberShield(run) { return (getCharacter(run && run.charId).passive.startEmberShield || 0); }
 function charStartBurn(run) { return (getCharacter(run && run.charId).passive.startBurn || 0); }
 function charHealOnWin(run) { return (getCharacter(run && run.charId).passive.healOnWin || 0); }
 const MULTI_ENEMY_ENTRY = { block: 4, draw: 1, minEnemies: 2 };
 function multiEnemyEntryBonus(enemyCount) { return ((enemyCount | 0) >= MULTI_ENEMY_ENTRY.minEnemies) ? { block: MULTI_ENEMY_ENTRY.block, draw: MULTI_ENEMY_ENTRY.draw } : { block: 0, draw: 0 }; }
 const DAILY_MODS = {
  elite_guard: { id: 'elite_guard', name: '精英强化', short: '精英强化', glyph: '☠', kind: '挑战', desc: '精英节点战斗的敌人生命 +15%、攻击意图 +1' },
  reward_shift: { id: 'reward_shift', name: '奖励偏移', short: '奖励偏移', glyph: '◆', kind: '机遇', desc: '战后选牌稀有度权重上调：稀有 +10%、罕见 +5%、普通 −15%' },
  opening_surge: { id: 'opening_surge', name: '启程余烬', short: '启程余烬', glyph: '🔥', kind: '增益', desc: '每场战斗首回合额外 +1 能量，起手多抽 1 张牌' },
  opening_thorns: { id: 'opening_thorns', name: '荆棘试炼', short: '荆棘试炼', glyph: '✹', kind: '增益', desc: '每场战斗开局获得 2 层荆棘' },
  opening_armor: { id: 'opening_armor', name: '铁壁开局', short: '铁壁开局', glyph: '🛡', kind: '增益', desc: '每场战斗开局获得 6 点护甲' }
 };
 const DAILY_MODIFIER_IDS = ['elite_guard', 'reward_shift', 'opening_surge', 'opening_thorns', 'opening_armor'];
 const DAILY_MOD_COUNT = 3;
 const DAILY_VERSION = 1;
 // v3.1：每日挑战按日期在「进阶 0–2 + 三名初始角色」轮换（确定性派生，可复现）
 const DAILY_ASCENSION_POOL = [0, 1, 2];
 const DAILY_CHAR_POOL = ['knight', 'pyromancer', 'bonewalker'];
 function dailyHash(tag, dateKey) {
  const s = 'ember-oath:' + tag + ':' + dateKeyOf(dateKey);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h >>> 0;
 }
 function dailyRotation(dateKey) {
  const k = dateKeyOf(dateKey);
  return {
   ascension: DAILY_ASCENSION_POOL[dailyHash('daily-asc', k) % DAILY_ASCENSION_POOL.length],
   charId: DAILY_CHAR_POOL[dailyHash('daily-char', k) % DAILY_CHAR_POOL.length]
  };
 }
 function dateKeyOf(d) {
  const p = function (n) { return (n < 10 ? '0' : '') + n; };
  const fmt = function (dt) { return dt.getFullYear() + '-' + p(dt.getMonth() + 1) + '-' + p(dt.getDate()); };
  if (typeof d === 'string') {
   const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
   if (m) {
    const y = +m[1], mo = +m[2], da = +m[3];
    const dt = new Date(y, mo - 1, da);
    if (dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === da) return d;
   }
   return fmt(new Date());
  }
  const dt = (d instanceof Date && !isNaN(d.getTime())) ? d : new Date();
  return fmt(dt);
 }
 function dailySeed(dateKey) {
  const s = 'ember-oath:' + dateKeyOf(dateKey);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return 100000 + (h % 900000);
 }
 function dailyModifiers(dateKey) {
  const k = dateKeyOf(dateKey);
  const s = 'ember-oath:daily-mods:' + k;
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  const rng = mulberry32((h >>> 0) || 1);
  const pool = DAILY_MODIFIER_IDS.slice();
  for (let i = pool.length - 1; i > 0; i--) {
   const j = Math.floor(rng() * (i + 1));
   const t = pool[i]; pool[i] = pool[j]; pool[j] = t;
  }
  const picked = pool.slice(0, DAILY_MOD_COUNT);
  return DAILY_MODIFIER_IDS.filter(function (id) { return picked.indexOf(id) >= 0; });
 }
 function isDailyModifier(id) { return DAILY_MODIFIER_IDS.indexOf(id) >= 0; }
 function runDailyModifiers(run) {
  return (run && typeof run.daily === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(run.daily)) ? dailyModifiers(run.daily) : [];
 }
 function hasDailyModifier(run, id) { return runDailyModifiers(run).indexOf(id) >= 0; }
 function applyDailyEncounterMods(enc, mods) {
  if (!enc || !Array.isArray(mods) || mods.indexOf('elite_guard') < 0 || enc.kind !== 'elite') return enc;
  const out = Object.assign({}, enc);
  out.hpMult = (typeof out.hpMult === 'number' && isFinite(out.hpMult) ? out.hpMult : 1) * 1.15;
  out.atkBonus = (typeof out.atkBonus === 'number' && isFinite(out.atkBonus) ? out.atkBonus : 0) + 1;
  return out;
 }
 function dailyChallenge(dateKey) {
  const k = dateKeyOf(dateKey);
  const rot = dailyRotation(k);
  return { date: k, seed: dailySeed(k), ascension: rot.ascension, charId: rot.charId, lockedAscension: true, lockedChar: true, mods: dailyModifiers(k) };
 }
 function normalizeDaily(raw) {
  const base = { version: DAILY_VERSION, date: '', cleared: false, bestTurns: null, lastResult: null, mods: [] };
  if (!raw || typeof raw !== 'object' || raw.version !== DAILY_VERSION) return base;
  base.date = (typeof raw.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.date)) ? raw.date : '';
  base.cleared = !!raw.cleared;
  base.bestTurns = (typeof raw.bestTurns === 'number' && isFinite(raw.bestTurns) && raw.bestTurns > 0) ? Math.floor(raw.bestTurns) : null;
  base.lastResult = raw.lastResult === 'win' || raw.lastResult === 'lose' ? raw.lastResult : null;
  if (Array.isArray(raw.mods)) {
   base.mods = DAILY_MODIFIER_IDS.filter(function (id) { return raw.mods.indexOf(id) >= 0; });
  }
  if (base.date && !base.mods.length) base.mods = dailyModifiers(base.date);
  return base;
 }
 function updateDaily(raw, dateKey, result, stats) {
  const k = dateKeyOf(dateKey);
  const rec = normalizeDaily(raw);
  if (rec.date !== k) { rec.date = k; rec.cleared = false; rec.bestTurns = null; rec.lastResult = null; rec.mods = dailyModifiers(k); }
  const turns = Math.max(0, Math.floor((stats && stats.turns) || 0));
  rec.lastResult = result === 'win' ? 'win' : 'lose';
  if (!rec.mods.length) rec.mods = dailyModifiers(k);
  if (result === 'win') {
   rec.cleared = true;
   if (rec.bestTurns == null || turns < rec.bestTurns) rec.bestTurns = turns;
  }
  return rec;
 }
 const REWARD_POOL = {
  common: ['yuhuo', 'xueyin', 'jingji', 'xushi', 'huixiang', 'jiren', 'tieyi', 'poying', 'qiehuan'],
  uncommon: ['huijin', 'fenxin', 'shixue', 'tiebi', 'chongzhan', 'ranhun', 'huobi', 'fanjia', 'chudun', 'huixuan', 'duanshi'],
  rare: ['pofu', 'juesha', 'xueyan', 'jingwang', 'xuelian', 'zhanshou']
 };
 const V30_REWARD_POOL = {
  common: ['shihuo_qiang', 'huichao_hufu', 'nichaobu', 'chaoxia_diyu', 'shahen'],
  uncommon: ['chaoluo_zhan', 'wangzuo_yuwen', 'shiyue_huixiang', 'huijin_xiji', 'poye_zhiren', 'yujin_bizhang'],
  rare: ['bumie_yuhuo', 'canwang_caijue', 'zhongshi_bilei', 'duanchao_yinran', 'buxi_bilei']
 };
 Object.keys(V30_REWARD_POOL).forEach(function (k) {
  if (!REWARD_POOL[k]) REWARD_POOL[k] = [];
  V30_REWARD_POOL[k].forEach(function (id) {
   if (REWARD_POOL[k].indexOf(id) < 0) REWARD_POOL[k].push(id);
  });
 });
 function v30CardAllowed(id, charId) {
  const c = CARDS[id];
  if (!c) return false;
  if (c.charOnly && c.charOnly !== charId) return false;
  return true;
 }
 const REWARD_WEIGHTS = [
  { common: 0.70, uncommon: 0.25, rare: 0.05 },
  { common: 0.45, uncommon: 0.40, rare: 0.15 }
 ];
 function rewardWeights(floor, shift) {
  const i = Math.min(Math.max(0, floor | 0), REWARD_WEIGHTS.length - 1);
  const base = REWARD_WEIGHTS[i];
  if (!shift) return base;
  return {
   common: Math.max(0, Math.round((base.common - 0.15) * 100) / 100),
   uncommon: Math.round((base.uncommon + 0.05) * 100) / 100,
   rare: Math.round((base.rare + 0.10) * 100) / 100
  };
 }
 function rollRewards(rng, floor, opt) {
  const shift = opt === true || !!(opt && (opt.rewardShift || (Array.isArray(opt.mods) && opt.mods.indexOf('reward_shift') >= 0)));
  const w = rewardWeights(floor, shift);
  const cid = (opt && typeof opt === 'object' && opt.charId) || '';
  const pools = {
   common: REWARD_POOL.common.filter(function (id) { return v30CardAllowed(id, cid); }),
   uncommon: REWARD_POOL.uncommon.filter(function (id) { return v30CardAllowed(id, cid); }),
   rare: REWARD_POOL.rare.filter(function (id) { return v30CardAllowed(id, cid); })
  };
  const rarities = ['common', 'uncommon', 'rare'];
  const picked = [];
  while (picked.length < 3) {
   const avail = rarities.filter(function (k) { return pools[k].length > 0; });
   if (!avail.length) break;
   let total = 0;
   avail.forEach(function (k) { total += w[k] || 0; });
   if (total <= 0) total = 1;
   let r = rng() * total;
   let chosen = avail[avail.length - 1];
   for (let i = 0; i < avail.length; i++) {
    const wt = w[avail[i]] || 0;
    r -= wt;
    if (r <= 0 && wt > 0) { chosen = avail[i]; break; }
   }
   const list = pools[chosen];
   const idx = Math.min(list.length - 1, Math.floor(rng() * list.length));
   picked.push(list.splice(idx, 1)[0]);
  }
  return picked;
 }
 function makeRun(seed, charId, ascension) {
  const ch = getCharacter(charId);
  const s = (seed >>> 0) || 1;
  const asc = Math.min(Math.max(0, (ascension || 0) | 0), ASCENSION_MAX);
  return {
   seed: s,
   charId: ch.id,
   chapter: 1,
   floor: 0,
   maxHp: ch.maxHp,
   hp: ch.maxHp,
   gold: 0,
   relics: [],
   potions: [],
   ascension: asc,
   mapPos: null,
   mapPath: [],
   battlesWon: 0,
   elitesWon: 0,           // v3.1：本局击败精英数（余烬残忆结算 / 成就）
   bossesWon: 0,           // v3.1：本局击败首领数
   skippedRewards: 0,      // v3.1：战后三选一跳过次数
   upgradesDone: 0,        // v3.1：本局升级牌数
   blessing: '',           // v3.1：守誓者的祝福（'' / 'hp' / 'potion'）；开启后本局不计成就与评级
   stats: { turns: 0, dmgDealt: 0, maxHit: 0, maxScorchDetonate: 0, maxEmberShield: 0 },
   picks: [],
   deck: ch.deck.map(function (id, i) { return { uid: id + '_run' + i, id: id }; }),
   act3: emptyAct3State(),
   act1Mark: '',          // v3.1：第一幕内门选择 self / break
   veilChoice: '',        // v3.1：第二幕薇尔处置 save / slay
   story: { seen: {} },   // v3.1：本局已播节拍
   firstRewardDone: false // v3.1：首战策展奖励是否已发
  };
 }
 function emptyAct3State() {
  return { side: { vera: null, knight: null, morn: null, wanderer: null }, endChoice: '', sideDone: 0, bossPhase: 0, sideDeferred: {} };
 }
 function normalizeAct3State(raw) {
  const base = emptyAct3State();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
  const side = (raw.side && typeof raw.side === 'object' && !Array.isArray(raw.side)) ? raw.side : {};
  const valid = { vera: ['remember', 'release'], knight: ['reforge', 'bury'], morn: ['name', 'blank'], wanderer: ['accept', 'refuse'] };
  Object.keys(valid).forEach(function (k) {
   base.side[k] = valid[k].indexOf(side[k]) >= 0 ? side[k] : null;
   if (base.side[k]) base.sideDone += 1;
  });
  const deferred = (raw.sideDeferred && typeof raw.sideDeferred === 'object' && !Array.isArray(raw.sideDeferred)) ? raw.sideDeferred : {};
  SIDE_IDS.forEach(function (k) { if (deferred[k] === true && !base.side[k]) base.sideDeferred[k] = true; });
  base.endChoice = ['rekindle', 'break', 'crown', 'shore'].indexOf(raw.endChoice) >= 0 ? raw.endChoice : '';
  base.bossPhase = Math.min(3, Math.max(0, (raw.bossPhase | 0) || 0));
  return base;
 }
 function getEncounter(floor) {
  const f = Math.min(Math.max(0, floor | 0), ENCOUNTERS.length - 1);
  return ENCOUNTERS[f];
 }
 function runChapter(run) {
  return Math.min(ACT_MAX, Math.max(1, (run && (run.chapter | 0)) || 1));
 }
 function runEnemyId(run) {
  if (run && run.mapPos && run.seed != null) {
   const node = getMapNode(genMap(run.seed, runChapter(run), { ascension: run.ascension }), run.mapPos);
   if (node && node.enemyId) return node.enemyId;
  }
  return getEncounter(run && run.floor).enemyId;
 }
 function isFinalFloor(run) {
  if (run && run.mapPos && run.seed != null) {
   const node = getMapNode(genMap(run.seed, runChapter(run), { ascension: run.ascension }), run.mapPos);
   if (node) return node.kind === 'boss';
  }
  return (run && run.floor | 0) >= RUN_FLOORS.length - 1;
 }
 function isRunFinalBoss(run) {
  if (!run || !isFinalFloor(run)) return false;
  return runChapter(run) >= ACT_MAX;
 }
 function advanceChapter(run) {
  if (!run) return false;
  const cur = runChapter(run);
  if (cur >= ACT_MAX) return false;
  run.chapter = cur + 1;
  run.mapPos = null;
  run.mapPath = [];
  run.floor = 0;
  return true;
 }
 function scaleIntentCfg(cfg, atkBonus, atkMult) {
  if (!cfg || typeof cfg !== 'object') return cfg;
  const out = Object.assign({}, cfg);
  const mul = (typeof atkMult === 'number' && isFinite(atkMult) && atkMult > 0 && atkMult !== 1) ? atkMult : 1;
  const av = function (v) { const x = (v || 0) + atkBonus; return mul === 1 ? x : Math.round(x * mul); };
  if (Array.isArray(cfg.attack)) out.attack = cfg.attack.map(av);
  if (Array.isArray(cfg.block)) out.block = cfg.block.slice();
  if (Array.isArray(cfg.weak)) out.weak = cfg.weak.slice();
  if (Array.isArray(cfg.steps)) {
   out.steps = cfg.steps.map(function (st) {
    const c = Object.assign({}, st);
    if (c.type === 'attack') c.value = av(c.value || 0);
    if (Array.isArray(c.alsoWeakList)) c.alsoWeakList = c.alsoWeakList.slice();
    return c;
   });
  }
  if (cfg.meta) out.meta = Object.assign({}, cfg.meta);
  return out;
 }
 function scaleEnemy(enemyId, opts) {
  const o = opts || {};
  const base = getEnemy(enemyId);
  const hasFloor = o.floor != null;
  const floor = hasFloor ? Math.min(Math.max(0, o.floor | 0), ENCOUNTERS.length - 1) : null;
  const enc = hasFloor ? ENCOUNTERS[floor] : null;
  const asc = Math.min(Math.max(0, (o.ascension || 0) | 0), ASCENSION_MAX);
  const hpMult = (typeof o.hpMult === 'number' && isFinite(o.hpMult) && o.hpMult > 0) ? o.hpMult
   : ((enc && typeof enc.hpMult === 'number') ? enc.hpMult : 1);
  const baseAtk = (typeof o.atkBonus === 'number' && isFinite(o.atkBonus)) ? o.atkBonus
   : ((enc && typeof enc.atkBonus === 'number') ? enc.atkBonus : 0);
  const atkBonus = baseAtk + ascensionAtkBonus(base.tier, asc);   // v3.1：按阶梯分档（普通/精英/首领）
  const atkMult = (typeof o.atkMult === 'number' && isFinite(o.atkMult) && o.atkMult > 0) ? o.atkMult : 1;   // v3.4：随从攻击系数（默认 1，单怪不受影响）
  const out = Object.assign({}, base);
  out.intent = scaleIntentCfg(base.intent, atkBonus, atkMult);
  out.trait = base.trait ? Object.assign({}, base.trait) : null;
  // v3.1 #18：敌人变体（仅显式指定遭遇启用）
  if (o.variant && base.variants && base.variants[o.variant]) {
   const vr = base.variants[o.variant];
   if (vr.intent) out.intent = scaleIntentCfg(vr.intent, atkBonus, atkMult);
   if (vr.trait) out.trait = Object.assign({}, out.trait || {}, vr.trait);
   out.variant = o.variant;
  }
  if (base.phases) {
   out.phases = base.phases.map(function (ph) {
    const cp = Object.assign({}, ph);
    cp.intents = scaleIntentCfg(ph.intents, atkBonus, atkMult);
    return cp;
   });
  }
  out.maxHp = Math.max(1, Math.round(base.maxHp * hpMult * ascensionHpMult(asc)));
  if (base.passive) {
   out.passive = Object.assign({}, base.passive);
   if (base.passive.guard) out.passive.guard = Object.assign({}, base.passive.guard);
  }
  if (base.link) out.link = Object.assign({}, base.link);
  if (base.phase2) {
   out.phase2 = Object.assign({}, base.phase2);
   if (typeof o.phase2Strength === 'number' && isFinite(o.phase2Strength)) {
    const ps = Math.max(0, Math.floor(o.phase2Strength));
    out.phase2.strength = ps;
    out.phase2.text = '半血狂怒：获得 ' + ps + ' 层力量（攻击 +' + ps + '）';
   }
  }
  out.scale = { enemyId: base.id, floor: floor, ascension: asc, hpMult: hpMult, atkBonus: atkBonus, atkMult: atkMult, baseMaxHp: base.maxHp };
  return out;
 }
 function restHeal(run, amount) {
  if (!run || typeof run !== 'object') return 0;
  const a = amount == null ? RUN_REST_HEAL : amount;
  const amt = (typeof a === 'number' && isFinite(a)) ? Math.max(0, a) : 0;
  const maxHp = (typeof run.maxHp === 'number' && isFinite(run.maxHp) && run.maxHp > 0) ? run.maxHp : 0;
  const hp = (typeof run.hp === 'number' && isFinite(run.hp)) ? Math.max(0, run.hp) : 0;
  const before = hp;
  run.hp = Math.min(maxHp, before + amt);
  return Math.max(0, run.hp - before);
 }
 let cardUidSeq = 0;   // v3.2.1 BUG-02：全局自增序号，删牌后再加牌不会复用旧 uid
 function nextCardUid(run, cardId, tag) {
  const used = {};
  ((run && run.deck) || []).forEach(function (c) { if (c && c.uid) used[c.uid] = 1; });
  let uid;
  do { cardUidSeq += 1; uid = cardId + tag + cardUidSeq; } while (used[uid]);
  return uid;
 }
 function addCardToRun(run, cardId) {
  if (!CARDS[cardId]) return null;
  const inst = { uid: nextCardUid(run, cardId, '_rw'), id: cardId };
  run.deck.push(inst);
  return inst;
 }
 const RELICS = {
  ember_crown: { id: 'ember_crown', name: '余烬王冠', glyph: '♛', desc: '每场战斗开始时获得 2 点护甲。', startBlock: 2 },
  swift_feather: { id: 'swift_feather', name: '疾风翎羽', glyph: '✦', desc: '每回合多抽 1 张牌。', extraDraw: 1 },
  war_fang: { id: 'war_fang', name: '战牙', glyph: '⚔', desc: '每回合第一张攻击牌伤害 +2。', firstAttackBonus: 2 },
  soul_lantern: { id: 'soul_lantern', name: '魂火提灯', glyph: '☼', desc: '每场战斗第一回合额外获得 1 点能量。', firstTurnEnergy: 1 },
  thorn_heart: { id: 'thorn_heart', name: '棘心护符', glyph: '✤', desc: '每场战斗开始时获得 2 层荆棘。', startThorns: 2 },
  blood_rose: { id: 'blood_rose', name: '血蔷薇', glyph: '❀', desc: '战斗胜利后的休整额外回复 4 点生命。', healOnWin: 4 },
  warden_bell: { id: 'warden_bell', name: '守誓铃', glyph: '🔔', desc: '战斗开始时若场上有 2 名或更多敌人，获得 8 点护甲。', packBlock: 8 },
  oath_ring: { id: 'oath_ring', name: '连契指环', glyph: '💍', desc: '范围攻击牌对每个目标伤害 +2。', aoeBonus: 2 },
  hunter_medal: { id: 'hunter_medal', name: '猎卫徽章', glyph: '🎖', desc: '每击杀一名敌人，回复 3 点生命（不超过上限）。', healOnKill: 3 }
 };
 Object.keys(V30.RELICS || {}).forEach(function (id) { RELICS[id] = V30.RELICS[id]; });
 const BOSS_RELICS = {
  ashen_heart: { id: 'ashen_heart', name: '灰烬之心', glyph: '🖤', boss: true, desc: '每场战斗前 2 回合额外获得 1 点能量；每场战斗开始时失去 4 点生命（不会因此致死）。', perTurnEnergy: 1, energyTurns: 2, startSelfDamage: 4 },
  titan_grip: { id: 'titan_grip', name: '泰坦之握', glyph: '✊', boss: true, desc: '每回合第一张攻击牌伤害 +5；仅第一回合少抽 1 张牌。', firstAttackBonus: 5, drawPenalty: 1, drawPenaltyFirstTurn: true },
  blood_chalice: { id: 'blood_chalice', name: '血契圣杯', glyph: '🍷', boss: true, desc: '每场战斗开始时获得 3 层力量；篝火休息的回复量减半。', startStrength: 3, campHealMult: 0.5 }
 };
 Object.keys(V30.BOSS_RELICS || {}).forEach(function (id) { BOSS_RELICS[id] = V30.BOSS_RELICS[id]; });
 function getRelic(relicId) {
  return RELICS[relicId] || BOSS_RELICS[relicId] || null;
 }
 function hasRelic(run, relicId) {
  return !!(run && Array.isArray(run.relics) && run.relics.indexOf(relicId) >= 0);
 }
 function addRelicToRun(run, relicId) {
  if (!run || !getRelic(relicId) || hasRelic(run, relicId)) return false;
  if (!Array.isArray(run.relics)) run.relics = [];
  run.relics.push(relicId);
  return true;
 }
 function relicSum(run, key) {
  if (!run || !Array.isArray(run.relics)) return 0;
  return run.relics.reduce(function (n, id) {
   const r = getRelic(id);
   return n + ((r && typeof r[key] === 'number') ? r[key] : 0);
  }, 0);
 }
 function relicStartBlock(run) { return relicSum(run, 'startBlock'); }
 function relicStartThorns(run) { return relicSum(run, 'startThorns'); }
 function relicFirstTurnEnergy(run) { return relicSum(run, 'firstTurnEnergy'); }
 function relicExtraDraw(run) { return relicSum(run, 'extraDraw'); }
 function relicFirstAttackBonus(run) { return relicSum(run, 'firstAttackBonus'); }
 function relicHealOnWin(run) { return relicSum(run, 'healOnWin'); }
 function relicPerTurnEnergy(run) { return relicSum(run, 'perTurnEnergy'); }
 function relicStartSelfDamage(run) { return relicSum(run, 'startSelfDamage'); }
 function relicDrawPenalty(run) { return relicSum(run, 'drawPenalty'); }
 function relicStartStrength(run) { return relicSum(run, 'startStrength'); }
 function relicNoRestHeal(run) { return relicSum(run, 'noRestHeal') > 0; }
 function relicPackBlock(run) { return relicSum(run, 'packBlock'); }
 function relicAoeBonus(run) { return relicSum(run, 'aoeBonus'); }
 // v3.1：灰烬之心只在每场战斗前 2 回合给能量；泰坦之握的少抽只作用于第 1 回合
 function relicEnergyBonusForTurn(run, turnNo) {
  if (!run || !Array.isArray(run.relics)) return 0;
  const t = Math.max(1, turnNo | 0);
  return run.relics.reduce(function (n, id) {
   const r = getRelic(id);
   if (!r || typeof r.perTurnEnergy !== 'number') return n;
   if (typeof r.energyTurns === 'number' && t > r.energyTurns) return n;
   return n + r.perTurnEnergy;
  }, 0);
 }
 function relicDrawPenaltyForTurn(run, turnNo) {
  if (!run || !Array.isArray(run.relics)) return 0;
  const t = Math.max(1, turnNo | 0);
  return run.relics.reduce(function (n, id) {
   const r = getRelic(id);
   if (!r || typeof r.drawPenalty !== 'number') return n;
   if (r.drawPenaltyFirstTurn && t > 1) return n;
   return n + r.drawPenalty;
  }, 0);
 }
 function relicCampHealMult(run) {
  if (!run || !Array.isArray(run.relics)) return 1;
  let m = 1;
  run.relics.forEach(function (id) {
   const r = getRelic(id);
   if (r && typeof r.campHealMult === 'number' && r.campHealMult > 0) m = Math.min(m, r.campHealMult);
  });
  return m;
 }
 function relicHealOnKill(run) { return relicSum(run, 'healOnKill'); }
 function relicStartEmberShield(run) { return relicSum(run, 'startEmberShield'); }
 function relicHas(run, id) { return hasRelic(run, id); }
 function rollRelicDrop(rng, run) {
  const pool = Object.keys(RELICS).filter(function (id) { return !hasRelic(run, id); });
  if (!pool.length) return null;
  const random = rng || Math.random;
  return pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))];
 }
 function rollBossRelicChoices(rng, run, chapter) {
  const pool = Object.keys(BOSS_RELICS).filter(function (id) { return !hasRelic(run, id); });
  if ((chapter | 0) >= 3 && pool.length > 3) {
   const random = rng || Math.random;
   for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const t = pool[i]; pool[i] = pool[j]; pool[j] = t;
   }
   if (pool.indexOf('sunless_crown') >= 3) {
    const k = pool.indexOf('sunless_crown');
    const t = pool[0]; pool[0] = pool[k]; pool[k] = t;
   }
  }
  return pool.slice(0, 3);
 }
 const POTION_SLOTS = 3;
 const POTIONS = {
  fire_flask: { id: 'fire_flask', name: '火焰药剂', glyph: '🔥', effect: 'damage', value: 12, desc: '对敌人造成 12 点伤害（先扣护甲）。' },
  heal_brew: { id: 'heal_brew', name: '治疗药剂', glyph: '❤', effect: 'heal', value: 20, desc: '回复 20 点生命（不超过上限）。' },
  swift_tonic: { id: 'swift_tonic', name: '迅捷药剂', glyph: '⚡', effect: 'energy', value: 2, desc: '本回合获得 2 点能量。' },
  iron_skin: { id: 'iron_skin', name: '铁肤药剂', glyph: '🛡', effect: 'block', value: 10, desc: '获得 10 点护甲。' }
 };
 Object.keys(V30.POTIONS || {}).forEach(function (id) { POTIONS[id] = V30.POTIONS[id]; });
 const POTION_DROP_CHANCE = { normal: 0.35, elite: 0.65 };
 function getPotion(potionId) {
  return POTIONS[potionId] || null;
 }
 function addPotionToRun(run, potionId) {
  if (!run || !POTIONS[potionId]) return false;
  if (!Array.isArray(run.potions)) run.potions = [];
  if (run.potions.length >= POTION_SLOTS) return false;
  run.potions.push(potionId);
  return true;
 }
 function rollPotionDrop(rng, run, kind) {
  if (!run) return null;
  if (!Array.isArray(run.potions)) run.potions = [];
  if (run.potions.length >= POTION_SLOTS) return null;
  const random = rng || Math.random;
  const chance = kind === 'elite' ? POTION_DROP_CHANCE.elite : POTION_DROP_CHANCE.normal;
  if (random() >= chance) return null;
  const ids = Object.keys(POTIONS);
  return ids[Math.min(ids.length - 1, Math.floor(random() * ids.length))];
 }
 // v3.1 药水保底：下层有精英 / 首领且药水栏为空时必得 1 瓶（每幕每层一次）
 function nextRowThreat(run, row) {
  if (!run || typeof row !== 'number') return false;
  const map = getRunMap(run);
  const next = map && map.rows ? map.rows[row + 1] : null;
  if (!next || !next.length) return false;
  return next.some(function (n) { return !!(n && (n.kind === 'elite' || n.kind === 'boss')); });
 }
 function pickRandomPotion(rng) {
  const random = rng || Math.random;
  const ids = Object.keys(POTIONS);
  return ids[Math.min(ids.length - 1, Math.floor(random() * ids.length))];
 }
 function rollPotionDropWithGuarantee(rng, run, kind, node) {
  const pid = rollPotionDrop(rng, run, kind);
  if (pid) return pid;
  if (!run || kind === 'elite' || kind === 'boss') return null;
  if (Array.isArray(run.potions) && run.potions.length > 0) return null;
  if (!node || !nextRowThreat(run, node.row)) return null;
  return pickRandomPotion(rng);
 }
 function grantPotionBeforeThreat(rng, run, row) {
  if (!run || !nextRowThreat(run, row)) return null;
  if (Array.isArray(run.potions) && run.potions.length > 0) return null;
  // 同一幕同一层只补给一次，避免「退出重进」反复领取
  const key = (runChapter(run) || 1) + ':' + row;
  if (!run.potionGrantLog || typeof run.potionGrantLog !== 'object') run.potionGrantLog = {};
  if (run.potionGrantLog[key]) return null;
  const id = pickRandomPotion(rng);
  if (!addPotionToRun(run, id)) return null;
  run.potionGrantLog[key] = 1;
  return id;
 }
 function grantPotionIfEmptyBeforeBoss(rng, run, row) { return grantPotionBeforeThreat(rng, run, row); }
const ELITE_OATH_GIFT = V30.ELITE_OATH_GIFT || { id:'elite_oath_gift', glyph:'⚒', name:'战前 · 石缝里的旧誓', text:'', options:[] };
function deckHasGuardBreak(run){return ((run&&run.deck)||[]).some(function(inst){const c=inst&&CARDS[inst.id];return !!(c&&(c.pierceGuard||c.sunder));});}
function needsEliteGuardBreakGift(run, node){if(!run||!node||node.kind!=='elite'||(node.row|0)!==2||!node.enemyId)return false;return !((run.eliteGiftLog&&run.eliteGiftLog[((runChapter(run)||1)+':2')])||deckHasGuardBreak(run));}
function applyEliteGuardBreakGift(run, optId) {
  if (!run || !Array.isArray(run.deck)) return { ok: false, reason: 'invalid' };
  const key = (runChapter(run) || 1) + ':2', log = run.eliteGiftLog;
  if (log && log[key]) return { ok: false, reason: 'owned' };
  let cardId = '';
  const temp = optId === 'temp_poying';
  if (optId === 'keep_poying' || temp) cardId = 'poying';
  else if (optId === 'keep_duanshi') cardId = 'duanshi';
  else return { ok: false, reason: 'unknown' };
  if (!CARDS[cardId]) return { ok: false, reason: 'invalid' };
  run.eliteGiftLog = log && typeof log === 'object' ? log : {};
  run.eliteGiftLog[key] = temp ? 'temp_poying' : cardId;
  const inst=temp? { uid: nextCardUid(run, cardId, '_tmp'), id: cardId, tempBattle: true } :addCardToRun(run,cardId);
  if(temp)run.deck.push(inst);
  return inst?{ok:true,cardId,temp,inst,name:CARDS[cardId].name,nameEn:CARDS[cardId].nameEn||CARDS[cardId].name}:{ok:false,reason:'invalid'};
}
function removeTempBattleCards(run){if(!run||!Array.isArray(run.deck))return 0;const n=run.deck.length;run.deck=run.deck.filter(function(c){return !(c&&c.tempBattle);});return n-run.deck.length;}
 function usePotion(run, state, idx) {
  if (!run || !state || !Array.isArray(run.potions)) return { ok: false, reason: 'invalid' };
  const i = idx | 0;
  if (i < 0 || i >= run.potions.length) return { ok: false, reason: 'invalid' };
  const id = run.potions[i];
  const p = POTIONS[id];
  if (!p) { run.potions.splice(i, 1); return { ok: false, reason: 'invalid' }; }
  const res = { ok: true, id: id, name: p.name, effect: p.effect, value: p.value, text: '' };
  if (p.effect === 'damage') {
   const foe = targetEnemy(state) || state.enemy || enemiesOf(state)[0];
   if (!foe) return { ok: false, reason: 'invalid' };
   const r = resolveDamage(foe, p.value);
   res.dmg = r.hpLoss;
   res.absorbed = r.absorbed;
   res.died = foe.hp <= 0;
   res.targetUid = foe.uid || null;
   res.text = `${p.name}：对敌人造成 ${p.value} 点伤害` + (r.absorbed ? `（护甲吸收 ${r.absorbed}）` : '') + '。';
  } else if (p.effect === 'heal') {
   const before = state.player.hp;
   // v3.1 #18 P1-09：泣血——玩家下回合受到的治疗 -50%（含药水）
   const down = state.player.healDown > 0;
   const amt = down ? Math.max(0, Math.round(p.value * 0.5)) : p.value;
   state.player.hp = Math.min(state.player.maxHp, state.player.hp + amt);
   res.healed = state.player.hp - before;
   res.healDown = down;
   res.text = res.healed > 0
    ? `${p.name}：` + (down ? '（泣血：治疗 -50%）' : '') + `回复 ${res.healed} 点生命（${before} → ${state.player.hp}/${state.player.maxHp}）。`
    : `${p.name}：生命已满，药水未产生回复（${before}/${state.player.maxHp}）。`;
  } else if (p.effect === 'energy') {
   state.energy = (state.energy || 0) + p.value;
   res.text = `${p.name}：本回合获得 ${p.value} 点能量。`;
  } else if (p.effect === 'block') {
   state.player.block = (state.player.block || 0) + p.value;
   res.text = `${p.name}：获得 ${p.value} 点护甲。`;
  } else if (p.effect === 'scorch_all') {
   const list = enemiesOf(state);
   list.forEach(function (e) { applyScorch(state, e, p.value); });
   res.aoe = true;
   res.list = list.map(function (e) { return { uid: e.uid || null, scorch: e.status.scorch }; });
   res.text = `${p.name}：对所有敌人施加 ${p.value} 层灼痕。`;
  } else if (p.effect === 'ember_shield') {
   const r = addEmberShield(state.player, p.value);
   res.gained = r.gained; res.shield = r.shield;
   res.text = `${p.name}：获得 ${r.gained} 点余烬护盾（${r.shield}/${EMBER_SHIELD_MAX}）。`;
  } else if (p.effect === 'vuln_all') {
   const list = enemiesOf(state);
   list.forEach(function (e) { if (e.hp > 0) e.status.vulnerable = Math.min(99, (e.status.vulnerable || 0) + p.value); });
   res.aoe = true;
   res.list = list.map(function (e) { return { uid: e.uid || null, vulnerable: e.status.vulnerable }; });
   res.text = `${p.name}：对所有敌人施加 ${p.value} 层易伤。`;
  }
  run.potions.splice(i, 1);
  return res;
 }
 const GOLD_REWARD = [35, 60, 70];
 const SHOP_PRICES = {
  card: { common: 20, uncommon: 35, rare: 55 },
  relic: 55,
  remove: 25
 };
 const CAMPFIRE_HEAL_RATIO = 0.25;
 const CAMPFIRE_UPGRADE_HEAL_RATIO = 0.08;
 function goldReward(floor) {
  const i = Math.min(Math.max(0, floor | 0), GOLD_REWARD.length - 1);
  return GOLD_REWARD[i];
 }
 function addGold(run, amount) {
  if (!run || typeof run !== 'object') return 0;
  const n = (typeof amount === 'number' && isFinite(amount)) ? Math.max(0, Math.floor(amount)) : 0;
  const cur = (typeof run.gold === 'number' && isFinite(run.gold)) ? Math.max(0, Math.floor(run.gold)) : 0;
  run.gold = Math.max(0, cur + n);
  return run.gold;
 }
 function rarityOf(cardId) {
  if (REWARD_POOL.common.indexOf(cardId) >= 0) return 'common';
  if (REWARD_POOL.uncommon.indexOf(cardId) >= 0) return 'uncommon';
  if (REWARD_POOL.rare.indexOf(cardId) >= 0) return 'rare';
  if (V30_REWARD_POOL.common.indexOf(cardId) >= 0) return 'common';
  if (V30_REWARD_POOL.uncommon.indexOf(cardId) >= 0) return 'uncommon';
  if (V30_REWARD_POOL.rare.indexOf(cardId) >= 0) return 'rare';
  return 'common';
 }
 function rollShop(rng, run, floor) {
  const ids = rollRewards(rng, floor == null ? 0 : floor, { charId: run && run.charId });
  const cards = ids.map(function (id) {
   const rarity = rarityOf(id);
   return { id: id, rarity: rarity, price: SHOP_PRICES.card[rarity], sold: false };
  });
  const relicId = rollRelicDrop(rng, run);
  const relic = relicId ? { id: relicId, price: SHOP_PRICES.relic, sold: false } : null;
  return { cards: cards, relic: relic, removePrice: SHOP_PRICES.remove, removed: false };
 }
 function shopBuyCard(run, shop, idx) {
  const o = shop && shop.cards && shop.cards[idx];
  if (!o || o.sold) return { ok: false, reason: 'sold' };
  if ((run.gold || 0) < o.price) return { ok: false, reason: 'gold' };
  run.gold -= o.price;
  addCardToRun(run, o.id);
  o.sold = true;
  return { ok: true, id: o.id, price: o.price };
 }
 function shopBuyRelic(run, shop) {
  const o = shop && shop.relic;
  if (!o || o.sold) return { ok: false, reason: 'sold' };
  if (hasRelic(run, o.id)) { o.sold = true; return { ok: false, reason: 'owned' }; }
  if ((run.gold || 0) < o.price) return { ok: false, reason: 'gold' };
  run.gold -= o.price;
  addRelicToRun(run, o.id);
  o.sold = true;
  return { ok: true, id: o.id, price: o.price };
 }
 function removeCardFromRun(run, uid) {
  if (!run || !Array.isArray(run.deck) || run.deck.length <= 1) return null;
  const i = run.deck.findIndex(function (c) { return c.uid === uid; });
  if (i < 0) return null;
  return run.deck.splice(i, 1)[0];
 }
 function shopRemoveCard(run, shop, uid) {
  if (!shop || shop.removed) return { ok: false, reason: 'used' };
  if ((run.gold || 0) < shop.removePrice) return { ok: false, reason: 'gold' };
  const removed = removeCardFromRun(run, uid);
  if (!removed) return { ok: false, reason: 'card' };
  run.gold -= shop.removePrice;
  shop.removed = true;
  return { ok: true, uid: removed.uid, id: removed.id };
 }
 function campfireHeal(run) {
  if (!run) return 0;
  // v3.1：篝火回复受进阶（A4 起 -25%）与遗物（血契圣杯减半）影响
  const mult = relicCampHealMult(run) * ascensionCampHealMult(run.ascension);
  const amt = Math.max(1, Math.round(run.maxHp * CAMPFIRE_HEAL_RATIO * mult));
  const before = run.hp;
  run.hp = Math.min(run.maxHp, run.hp + amt);
  return run.hp - before;
 }
 function upgradeCard(card) {
  if (!card) return card;
  if (card.upgraded) return card;
  const c = Object.assign({}, card);
  c.upgraded = true;
  c.name = card.name + '+';
  // v3.1：逐卡升级覆盖（card.up），用于「升级不加费而是加数值」的卡牌
  if (card.up && typeof card.up === 'object') {
   Object.keys(card.up).forEach(function (k) { c[k] = card.up[k]; });
   return c;
  }
  if (c.cost > 0) c.cost -= 1;
  else if (c.dmg) c.dmg += 2;
  else if (c.block) c.block += 3;
  else if (c.draw) c.draw += 1;
  return c;
 }
 function effectiveCard(cardDef, upgraded) {
  if (!cardDef) return cardDef;
  return upgraded ? upgradeCard(cardDef) : cardDef;
 }
 function upgradeDeckCard(run, uid) {
  if (!run || !Array.isArray(run.deck)) return null;
  const inst = run.deck.find(function (c) { return c.uid === uid; });
  if (!inst || inst.upgraded || !CARDS[inst.id]) return null;
  inst.upgraded = true;
  run.upgradesDone = (run.upgradesDone | 0) + 1;   // v3.1：统计本局升级次数（成就「百炼成钢」）
  return inst;
 }
 function campfireUpgrade(run, uid) {
  const inst = upgradeDeckCard(run, uid);
  if (!inst) return null;
  // v3.1：锻造同时回复 8% 最大生命（受进阶 A4 篝火回复修正影响），让「升级」与「休息」收益更接近
  const amt = Math.max(1, Math.round(run.maxHp * CAMPFIRE_UPGRADE_HEAL_RATIO * ascensionCampHealMult(run.ascension)));
  run.hp = Math.min(run.maxHp, run.hp + amt);
  return inst;
 }
 const EVENT_SEED_STEP = 5351;    // 事件抽取种子步长：seed + 5351 × (floor+1)
 const EVENT_OPTION_OFFSET = 101; // 选项结算 rng 偏移：+101
 const EVENTS = {
  blood_altar: {
   id: 'blood_altar', name: '血 契 石 坛', glyph: '🩸',
   text: '石坛上的裂痕渗出暗红微光，低语着以血易力的古老契约。',
   options: [
    { id: 'offer', label: '献出 8 点生命', note: '随机获得一张稀有卡牌（破釜沉舟 / 绝杀 / 血月盛宴 / 荆棘王庭 / 斩卫 / 血镰 / 不灭余火 / 残王裁决 / 终誓壁垒 / 断潮引燃 / 不熄壁垒）', effect: 'rare_card', hpCost: 8 },
    { id: 'leave', label: '转身离开', note: '什么也不会发生', effect: 'none' }
   ]
  },
  gamble_chest: {
   id: 'gamble_chest', name: '赌 徒 的 匣 子', glyph: '🎲',
   text: '一只镶着铜钉的旧匣子，锁孔里透出微弱的金光。',
   options: [
    { id: 'bet', label: '押上 20 金币', note: '五成概率赢得一件未拥有遗物（若已集齐则改得 40 金），否则只拿回 5 金', effect: 'gamble', goldCost: 20 },
    { id: 'leave', label: '收手离开', note: '不冒任何风险', effect: 'none' }
   ]
  },
  ember_shrine: {
   id: 'ember_shrine', name: '余 烬 圣 坛', glyph: '🔥',
   text: '将熄未熄的圣火仍在跳动，仿佛愿意赠予旅人最后一点馈赠。',
   options: [
    { id: 'pray', label: '俯身祈祷', note: '免费获得一件未拥有遗物（若已集齐则获得 30 金）', effect: 'free_relic' },
    { id: 'leave', label: '不予打扰', note: '转身离开', effect: 'none' }
   ]
  },
  healing_spring: {
   id: 'healing_spring', name: '幽 泉', glyph: '⛲',
   text: '石缝间淌出一泓清冷的泉水，映着不属于此处的月光。',
   options: [
    { id: 'drink', label: '掬水饮下', note: '回复 15 点生命（不超过上限）', effect: 'heal', heal: 15 },
    { id: 'leave', label: '转身离开', note: '什么也不会发生', effect: 'none' }
   ]
  }
 };
 Object.keys(V30.EVENTS || {}).forEach(function (id) {
  const ev = V30.EVENTS[id];
  if (ev) EVENTS[id] = { id: ev.id, name: ev.name, nameEn: ev.nameEn, glyph: ev.glyph, text: ev.text, textEn: ev.textEn || '', options: ev.options || [] };
 });
 const LEGACY_EVENT_IDS = ['blood_altar', 'gamble_chest', 'ember_shrine', 'healing_spring'];
 function rollEvent(rng, chapter) {
  const ids = ((chapter | 0) >= 3 && V30.ACT3 && Array.isArray(V30.ACT3.eventPool)) ? V30.ACT3.eventPool.filter(function (id) { return !!EVENTS[id]; }) : LEGACY_EVENT_IDS.filter(function (id) { return !!EVENTS[id]; });
  const random = rng || Math.random;
  const idx = Math.min(ids.length - 1, Math.floor(random() * ids.length));
  return ids[idx];
 }
 function getEventOption(eventId, optionId) {
  const ev = EVENTS[eventId];
  if (!ev) return null;
  for (let i = 0; i < ev.options.length; i++) {
   if (ev.options[i].id === optionId) return ev.options[i];
  }
  return null;
 }
 function canEventOption(run, eventId, optionId) {
  const opt = getEventOption(eventId, optionId);
  if (!run || !opt) return false;
  if (opt.hpCost) return (run.hp || 0) > opt.hpCost;
  if (opt.maxHpCost) return (run.maxHp || 0) - opt.maxHpCost >= 10;
  if (opt.goldCost) return (run.gold || 0) >= opt.goldCost;
  return true;
 }
 function applyEventOption(run, eventId, optionId, rng) {
  const ev = EVENTS[eventId];
  const opt = getEventOption(eventId, optionId);
  if (!run || !ev || !opt) return { ok: false, reason: 'invalid' };
  if (!canEventOption(run, eventId, optionId)) {
   return { ok: false, reason: opt.hpCost ? 'hp' : opt.goldCost ? 'gold' : 'invalid' };
  }
  const random = rng || Math.random;
  const res = { ok: true, effect: opt.effect, text: '', hp: 0, gold: 0, card: null, relic: null };
  if (opt.effect === 'rare_card') {
   run.hp = Math.max(1, (run.hp || 0) - opt.hpCost);
   res.hp = -opt.hpCost;
   const pool = REWARD_POOL.rare;
   const id = pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))];
   addCardToRun(run, id);
   res.card = id;
   res.text = `石坛吞下你的血，${CARDS[id].name} 化作余烬落入牌组（生命 -${opt.hpCost}）。`;
  } else if (opt.effect === 'gamble') {
   run.gold = Math.max(0, (run.gold || 0) - opt.goldCost);
   res.gold -= opt.goldCost;
   if (random() < 0.5) {
    const rid = rollRelicDrop(random, run);
    if (rid && addRelicToRun(run, rid)) {
     res.relic = rid;
     res.text = `匣子开了——你赢得了遗物「${RELICS[rid].name}」！`;
    } else {
     addGold(run, 40);
     res.gold += 40;
     res.text = '匣子里没有遗物，只有 40 金币叮当作响。';
    }
   } else {
    addGold(run, 5);
    res.gold += 5;
    res.text = '匣子弹开，只滚出 5 枚金币——这次赌输了。';
   }
  } else if (opt.effect === 'free_relic') {
   const rid = rollRelicDrop(random, run);
   if (rid && addRelicToRun(run, rid)) {
    res.relic = rid;
    res.text = `圣火化作遗物「${RELICS[rid].name}」，落入你的行囊。`;
   } else {
    addGold(run, 30);
    res.gold += 30;
    res.text = '圣坛已无更多馈赠，只留下 30 金币。';
   }
  } else if (opt.effect === 'v30_potion') {
   run.gold = Math.max(0, (run.gold || 0) - opt.goldCost);
   res.gold -= opt.goldCost;
   const pool = ['scorch_flask', 'tide_brew', 'eclipse_tonic'];
   const pid = pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))];
   if (!Array.isArray(run.potions)) run.potions = [];
   if (run.potions.length < POTION_SLOTS) {
    run.potions.push(pid);
    res.potion = pid;
    res.text = `摊贩递来一瓶「${POTIONS[pid].name}」（金币 -${opt.goldCost}）。`;
   } else {
    addGold(run, 15); res.gold += 15;
    res.text = `药水栏已满，摊贩只退回 15 金币。`;
   }
  } else if (opt.effect === 'v30_relic_maxhp') {
   run.maxHp = Math.max(10, (run.maxHp || 10) - opt.maxHpCost);
   if (run.hp > run.maxHp) run.hp = run.maxHp;
   res.maxHp = -opt.maxHpCost;
   const rid = rollRelicDrop(random, run);
   if (rid && addRelicToRun(run, rid)) {
    res.relic = rid;
    res.text = `寿命被抽走一截，遗物「${RELICS[rid].name}」落入手中（最大生命 -${opt.maxHpCost}）。`;
   } else {
    addGold(run, 20); res.gold += 20;
    res.text = `再无遗物可换，摊贩留下 20 金币（最大生命 -${opt.maxHpCost}）。`;
   }
  } else if (opt.effect === 'heal') {
   const before = run.hp;
   run.hp = Math.min(run.maxHp, (run.hp || 0) + (opt.heal || 0));
   res.hp = run.hp - before;
   if (res.hp > 0) {
    res.text = `泉水清冽，回复 ${res.hp} 点生命（${before} → ${run.hp}/${run.maxHp}）。`;
   } else {
    res.text = `生命已满，泉水清冽如常（${before}/${run.maxHp}）。`;
    res.textEn = `Your HP is already full; the spring water stays cool and clear (${before}/${run.maxHp}).`;
   }
  } else {
   res.text = '你转身离开，夜色重新合拢。';
  }
  return res;
 }
 const SAVE_VERSION = 2;
 const UI_SCALES = [0.85, 1, 1.15];
 const THEME_IDS = ['gothic', 'frost', 'emberdusk'];
 const FONT_SCALES = [100, 110, 120];
 const VISUAL_PRESETS = ['full', 'lite', 'minimal'];
 const KEY_ACTIONS = ['endTurn', 'drawPile', 'discardPile', 'cancel', 'cycleTarget', 'confirm', 'prev', 'next', 'deck'];
 const DEFAULT_KEYS = {
  endTurn: 'Space', drawPile: 'KeyQ', discardPile: 'KeyE', cancel: 'Escape',
  cycleTarget: 'Tab', confirm: 'Enter', prev: 'ArrowLeft', next: 'ArrowRight', deck: 'KeyD'
 };
 const KEY_CODE_RE = /^(Key[A-Z]|Digit[0-9]|F[1-9]|Space|Enter|Escape|Tab|Arrow(Left|Right|Up|Down)|Backspace|Delete|Home|End|PageUp|PageDown|Comma|Period|Slash|Semicolon|Quote|BracketLeft|BracketRight|Minus|Equal)$/;
 function normalizeKeys(raw) {
  const r = (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : {};
  const out = {};
  KEY_ACTIONS.forEach(function (k) {
   const v = r[k];
   out[k] = (typeof v === 'string' && KEY_CODE_RE.test(v)) ? v : DEFAULT_KEYS[k];
  });
  return out;
 }
 function normalizeSettings(raw) {
  const r = (raw && typeof raw === 'object') ? raw : {};
  const vol = function (v, d) {
   return (typeof v === 'number' && isFinite(v)) ? Math.min(2, Math.max(0, v)) : d;
  };
  const bool = function (v) { return v === true || v === 'true' || v === 1; };
  const boolDef = function (v, d) { return v === undefined ? d : bool(v); };
  const scale = (UI_SCALES.indexOf(r.uiScale) >= 0) ? r.uiScale : 1;
  return {
   preset: r.preset === 'B' ? 'B' : 'A',
   sfxVol: vol(r.sfxVol, 0.9),
   bgmVol: vol(r.bgmVol, 0.8),
   ambVol: vol(r.ambVol, 0.55),
   muted: bool(r.muted),
   anim: (r.anim === 'lite' || r.anim === 'off') ? r.anim : 'full',
   lang: r.lang === 'en' ? 'en' : 'zh',
   colorblind: bool(r.colorblind),
   uiScale: scale,
   mergeDmg: boolDef(r.mergeDmg, true),
   confirmReward: boolDef(r.confirmReward, true),
   themeId: THEME_IDS.indexOf(r.themeId) >= 0 ? r.themeId : 'gothic',
   fontScale: FONT_SCALES.indexOf(+r.fontScale) >= 0 ? +r.fontScale : 100,
   highContrast: bool(r.highContrast),
   visualPreset: VISUAL_PRESETS.indexOf(r.visualPreset) >= 0 ? r.visualPreset : 'full',
   ambience: boolDef(r.ambience, true),
   fxLowHp: boolDef(r.fxLowHp, true),
   fxLethal: boolDef(r.fxLethal, true),
   fxVignette: boolDef(r.fxVignette, true),
   fxFlash: boolDef(r.fxFlash, true),
   themeTransition: boolDef(r.themeTransition, true),
   keys: normalizeKeys(r.keys),
   lastSeenVersion: (typeof r.lastSeenVersion === 'string') ? r.lastSeenVersion.trim().slice(0, 24) : '',
   textSpeed: (r.textSpeed === 'fast' || r.textSpeed === 'instant') ? r.textSpeed : 'normal',
   skipReadStory: bool(r.skipReadStory)
  };
 }
 /** v3.1：本局剧情节拍记录（只保留布尔标记，最多 40 条） */
 function normalizeStoryState(raw) {
  const seen = {};
  if (raw && typeof raw === 'object' && !Array.isArray(raw) && raw.seen && typeof raw.seen === 'object' && !Array.isArray(raw.seen)) {
   Object.keys(raw.seen).forEach(function (k) {
    if (raw.seen[k] === true && typeof k === 'string' && k.length <= 32 && Object.keys(seen).length < 40) seen[k] = true;
   });
  }
  const out = { seen: seen };
  if (raw && typeof raw === 'object' && raw.namedMolge === true) out.namedMolge = true;
  return out;
 }
 function normalizeRun(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (!Array.isArray(raw.deck) || !raw.deck.length) return null;
  const deck = [];
  const seen = {};
  raw.deck.forEach(function (item, i) {
   if (!item || typeof item !== 'object' || !CARDS[item.id]) return;
   let uid = (typeof item.uid === 'string' && item.uid) ? item.uid : (item.id + '_save' + i);
   if (seen[uid]) { let k = 0; const base = uid; while (seen[uid]) { k += 1; uid = base + '_' + i + (k > 1 ? '_' + k : ''); } }
   seen[uid] = true;
   const inst = { uid: uid, id: item.id };
   if (item.upgraded) inst.upgraded = true;
   if (item.tempBattle === true) inst.tempBattle = true;   // v3.2.1 BUG-03：临时借牌标记随存档保留
   deck.push(inst);
  });
  if (!deck.length) return null;
  const num = function (v, def) { return (typeof v === 'number' && isFinite(v)) ? Math.floor(v) : def; };
  const seed = ((num(raw.seed, 12345)) >>> 0) || 1;
  const chapter = Math.min(Math.max(1, num(raw.chapter, 1)), ACT_MAX);
  const map = genMap(seed, chapter);
  const charId = getCharacter(raw.charId).id;
  const maxHp = Math.max(1, num(raw.maxHp, getCharacter(charId).maxHp));
  let floor = Math.min(Math.max(0, num(raw.floor, 0)), MAP_ROWS - 1);
  const ascension = Math.min(Math.max(0, num(raw.ascension, 0)), ASCENSION_MAX);
  const relics = [];
  if (Array.isArray(raw.relics)) {
   raw.relics.forEach(function (id) { if (getRelic(id) && relics.indexOf(id) < 0) relics.push(id); });
  }
  const potions = [];
  if (Array.isArray(raw.potions)) {
   raw.potions.forEach(function (id) { if (POTIONS[id] && potions.length < POTION_SLOTS) potions.push(id); });
  }
  const mapPath = [];
  if (Array.isArray(raw.mapPath)) {
   raw.mapPath.forEach(function (id) { if (typeof id === 'string' && getMapNode(map, id) && mapPath.indexOf(id) < 0) mapPath.push(id); });
  }
  let mapPos = (typeof raw.mapPos === 'string' && getMapNode(map, raw.mapPos)) ? raw.mapPos : null;
  if (mapPos) floor = getMapNode(map, mapPos).row;
  const stRaw = (raw.stats && typeof raw.stats === 'object') ? raw.stats : {};
  const out = {
   seed: seed,
   charId: charId,
   chapter: chapter,
   floor: floor,
   maxHp: maxHp,
   hp: Math.min(maxHp, Math.max(1, num(raw.hp, maxHp))),
   gold: Math.max(0, num(raw.gold, 0)),
   relics: relics,
   potions: potions,
   ascension: ascension,
   mapPos: mapPos,
   mapPath: mapPath,
   battlesWon: Math.max(0, num(raw.battlesWon, 0)),
   elitesWon: Math.max(0, num(raw.elitesWon, 0)),
   bossesWon: Math.max(0, num(raw.bossesWon, 0)),
   skippedRewards: Math.max(0, num(raw.skippedRewards, 0)),
   upgradesDone: Math.max(0, num(raw.upgradesDone, 0)),
   blessing: (raw.blessing === 'hp' || raw.blessing === 'potion') ? raw.blessing : '',
   stats: {
    turns: Math.max(0, num(stRaw.turns, 0)),
    dmgDealt: Math.max(0, num(stRaw.dmgDealt, 0)),
    maxHit: Math.max(0, num(stRaw.maxHit, 0)),
    maxScorchDetonate: Math.max(0, num(stRaw.maxScorchDetonate, 0)),
    maxEmberShield: Math.max(0, num(stRaw.maxEmberShield, 0))
   },
   picks: [],
   deck: deck,
   act3: normalizeAct3State(raw.act3),
   act1Mark: (raw.act1Mark === 'self' || raw.act1Mark === 'break') ? raw.act1Mark : '',
   veilChoice: (raw.veilChoice === 'save' || raw.veilChoice === 'slay') ? raw.veilChoice : '',
   story: normalizeStoryState(raw.story),
   firstRewardDone: raw.firstRewardDone === true
  };
  if (Array.isArray(raw.picks)) {
   raw.picks.forEach(function (id) { if (typeof id === 'string' && CARDS[id] && out.picks.length < 120) out.picks.push(id); });
  }
  if (typeof raw.startedAt === 'number' && isFinite(raw.startedAt) && raw.startedAt > 0) out.startedAt = Math.floor(raw.startedAt);
  if (typeof raw.daily === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.daily)) out.daily = raw.daily;
  if (typeof raw.diedTo === 'string' && raw.diedTo) out.diedTo = raw.diedTo.slice(0, 32);
  // v3.2.1 BUG-03：药水补给日志 / 精英保底领取记录 / 剧情战标记随存档往返保留（原先被白名单静默丢弃）
  if (raw.potionGrantLog && typeof raw.potionGrantLog === 'object' && !Array.isArray(raw.potionGrantLog)) {
   const log = {};
   Object.keys(raw.potionGrantLog).forEach(function (k) { if (/^\d+:\d+$/.test(k) && Object.keys(log).length < 24) log[k] = 1; });
   out.potionGrantLog = log;
  }
  if (raw.eliteGiftLog && typeof raw.eliteGiftLog === 'object' && !Array.isArray(raw.eliteGiftLog)) {
   const log = {};
   Object.keys(raw.eliteGiftLog).forEach(function (k) { const v = raw.eliteGiftLog[k]; if (/^\d+:\d+$/.test(k) && typeof v === 'string' && v.length <= 24 && Object.keys(log).length < 24) log[k] = v; });
   out.eliteGiftLog = log;
  }
  if (raw.storyBattle && typeof raw.storyBattle === 'object' && !Array.isArray(raw.storyBattle) && typeof raw.storyBattle.kind === 'string') {
   out.storyBattle = { kind: raw.storyBattle.kind.slice(0, 24), nodeId: typeof raw.storyBattle.nodeId === 'string' ? raw.storyBattle.nodeId.slice(0, 24) : '' };
  }
  ['kills', 'maxBattleKills', 'guardKills', 'potionsUsed'].forEach(function (k) {
   if (typeof stRaw[k] === 'number' && isFinite(stRaw[k]) && stRaw[k] > 0) out.stats[k] = Math.floor(stRaw[k]);
  });
  return out;
 }
 function makeSave(run, extra) {
  const e = extra || {};
  const nr = normalizeRun(run);
  if (!nr) return null;
  return {
   schemaVersion: SAVE_VERSION,
   savedAt: (typeof e.savedAt === 'number' && isFinite(e.savedAt)) ? Math.floor(e.savedAt) : Date.now(),
   run: nr,
   settings: normalizeSettings(e.settings),
   records: normalizeRecords(e.records),
   unlocks: (e.unlocks && typeof e.unlocks === 'object' && !Array.isArray(e.unlocks)) ? e.unlocks : {}
  };
 }
 function normalizeSave(raw) {
  if (!raw || typeof raw !== 'object' || raw.schemaVersion !== SAVE_VERSION) return null;
  const run = normalizeRun(raw.run);
  if (!run) return null;
  return {
   schemaVersion: SAVE_VERSION,
   savedAt: (typeof raw.savedAt === 'number' && isFinite(raw.savedAt) && raw.savedAt > 0) ? Math.floor(raw.savedAt) : 0,
   run: run,
   settings: normalizeSettings(raw.settings),
   records: normalizeRecords(raw.records),
   unlocks: (raw.unlocks && typeof raw.unlocks === 'object' && !Array.isArray(raw.unlocks)) ? raw.unlocks : {}
  };
 }
 function validateSaveImport(text) {
  if (typeof text !== 'string' || !text.trim()) return { ok: false, reason: 'format' };
  let raw;
  try { raw = JSON.parse(text); } catch (e) { return { ok: false, reason: 'format' }; }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, reason: 'format' };
  if (raw.schemaVersion !== SAVE_VERSION) {
   return { ok: false, reason: (typeof raw.schemaVersion === 'number' && isFinite(raw.schemaVersion)) ? 'version' : 'format' };
  }
  const sv = normalizeSave(raw);
  if (!sv) return { ok: false, reason: 'corrupt' };
  return { ok: true, save: sv };
 }
 function exportSaveText(save) {
  const sv = normalizeSave(save);
  return sv ? JSON.stringify(sv, null, 2) : '';
 }
 function getEnemy(enemyId) {
  return ENEMIES[enemyId] || ENEMIES.molge;
 }
 function isPhase2(unit) {
  return !!unit && unit.maxHp > 0 && unit.hp > 0 && unit.hp / unit.maxHp <= PHASE2_RATIO;
 }
 function checkBossPhase(state, target) {
  const e = target || (state && state.enemy) || (state && Array.isArray(state.enemies) && state.enemies[0]);
  if (!e || !Array.isArray(e.phases) || !e.phases.length || e.hp <= 0 || e.maxHp <= 0) return { changed: false, from: e ? e.phase || 0 : 0, to: e ? e.phase || 0 : 0, phase: null };
  const ratio = e.hp / e.maxHp;
  let want = 1;
  for (let i = 0; i < e.phases.length; i++) {
   if (ratio <= e.phases[i].threshold + 1e-9) want = e.phases[i].id || (i + 1);
  }
  const cur = e.phase || 1;
  if (want <= cur) return { changed: false, from: cur, to: cur, phase: e.phases[cur - 1] || null };
  e.phase = want;
  const ph = e.phases[want - 1];
  e.intentCfg = ph.intents;
  e.intentStep = 0;
  e.counter = { attack: 0, block: 0, weak: 0, summon: 0, heal: 0, blockAlly: 0 };
  if (ph.portrait) e.portrait = ph.portrait;
  return { changed: true, from: cur, to: want, phase: ph };
 }
 function triggerPhase2(state, target) {
  const e = target || (state && state.enemy) || (state && Array.isArray(state.enemies) && state.enemies[0]);
  if (!e || e.phase2 || !isPhase2(e)) return { triggered: false };
  // v3.4.1 BUG-23：优先使用 scaleEnemy 覆盖后的阶段配置（如双敌祭司 +2 力量），旧单位/无覆盖回退基础定义
  const cfg = e.phase2Cfg || (ENEMIES[e.id] && ENEMIES[e.id].phase2) || null;
  e.phase2 = true;
  if (!e.status) e.status = makeStatus();
  const res = {
   triggered: true, id: e.id,
   name: (cfg && cfg.name) || '狂怒',
   text: (cfg && cfg.text) || '半血狂怒',
   strength: 0, thorns: 0
  };
  if (cfg && cfg.strength) {
   e.status.strength = (e.status.strength || 0) + cfg.strength;
   res.strength = cfg.strength;
  }
  if (cfg && cfg.thorns) {
   e.status.thorns = (e.status.thorns || 0) + cfg.thorns;
   res.thorns = cfg.thorns;
  }
  return res;
 }
 const RECORD_VERSION = 1;
 function emptyRecords() {
  return { version: RECORD_VERSION, runs: 0, wins: 0, bestTurns: null, bestDmg: 0, bestHit: 0 };
 }
 function normalizeRecords(raw) {
  const base = emptyRecords();
  if (!raw || typeof raw !== 'object' || raw.version !== RECORD_VERSION) return base;
  const num = (v) => (typeof v === 'number' && isFinite(v) && v >= 0) ? Math.floor(v) : 0;
  base.runs = num(raw.runs);
  base.wins = Math.min(num(raw.wins), base.runs);
  base.bestTurns = (typeof raw.bestTurns === 'number' && isFinite(raw.bestTurns) && raw.bestTurns > 0) ? Math.floor(raw.bestTurns) : null;
  base.bestDmg = num(raw.bestDmg);
  base.bestHit = num(raw.bestHit);
  return base;
 }
 function updateRecords(records, result, stats) {
  const rec = normalizeRecords(records && records.version === RECORD_VERSION ? records : null);
  const st = stats || {};
  const turns = Math.max(0, Math.floor(st.turns || 0));
  const dmg = Math.max(0, Math.floor(st.dmgDealt || 0));
  const hit = Math.max(0, Math.floor(st.maxHit || 0));
  const newRecords = [];
  rec.runs += 1;
  if (result === 'win') {
   rec.wins += 1;
   if (rec.bestTurns == null || turns < rec.bestTurns) {
    rec.bestTurns = turns;
    newRecords.push('bestTurns');
   }
  }
  if (dmg > rec.bestDmg) { rec.bestDmg = dmg; newRecords.push('bestDmg'); }
  if (hit > rec.bestHit) { rec.bestHit = hit; newRecords.push('bestHit'); }
  return { records: rec, newRecords: newRecords };
 }
 function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
   a |= 0;
   a = (a + 0x6D2B79F5) | 0;
   let t = Math.imul(a ^ (a >>> 15), 1 | a);
   t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
   return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
 }
 function shuffle(arr, rng) {
  const random = rng || Math.random;
  for (let i = arr.length - 1; i > 0; i--) {
   const j = Math.floor(random() * (i + 1));
   const tmp = arr[i];
   arr[i] = arr[j];
   arr[j] = tmp;
  }
  return arr;
 }
 function attackValue(base, attackerStatus, targetStatus, cfg) {
  const c = cfg || DEFAULT_CONFIG;
  const atk = attackerStatus || {};
  const def = targetStatus || {};
  let d = base + (atk.strength || 0);
  if ((atk.weak || 0) > 0) d = Math.floor(d * c.weakMult);
  if ((atk.charge || 0) > 0) d = d * 2;
  if ((def.vulnerable || 0) > 0) d = Math.round(d * c.vulnMult);
  return Math.max(0, d);
 }
 function cardDamage(card, attackerStatus, targetStatus, cfg) {
  if (!card || !card.dmg) return null;
  return attackValue(card.dmg, attackerStatus, targetStatus, cfg);
 }
 function resolveDamage(target, dmg) {
  if (!target || typeof target !== 'object') return { absorbed: 0, hpLoss: 0, broke: false };
  let rem = (typeof dmg === 'number' && isFinite(dmg)) ? Math.max(0, dmg) : 0;
  let absorbed = 0;
  const block = (typeof target.block === 'number' && isFinite(target.block)) ? Math.max(0, target.block) : 0;
  target.block = block;
  if (block > 0) {
   absorbed = Math.min(block, rem);
   target.block = block - absorbed;
   rem -= absorbed;
  }
  const hp = (typeof target.hp === 'number' && isFinite(target.hp)) ? Math.max(0, target.hp) : 0;
  if (rem > 0) target.hp = Math.max(0, hp - rem);
  else target.hp = hp;
  return {
   absorbed,
   hpLoss: rem,
   broke: absorbed > 0 && target.block === 0
  };
 }
 function makeStatus(extra) {
  return Object.assign({ strength: 0, vulnerable: 0, weak: 0, burn: 0, thorns: 0, charge: 0, scorch: 0 }, extra || {});
 }
 function applyScorch(state, target, n) {
  if (!target || target.hp <= 0) return null;
  if (!target.status) target.status = makeStatus();
  const add = Math.max(0, Math.floor(Number(n) || 0));
  const before = Math.max(0, target.status.scorch || 0);
  target.status.scorch = Math.min(SCORCH_MAX, before + add);
  return { applied: target.status.scorch - before, scorch: target.status.scorch };
 }
 function detonateScorch(state, target, perStack, shieldPerStack) {
  const p = Math.max(0, Math.floor(perStack == null ? 3 : perStack));
  const sh = Math.max(0, Math.floor(shieldPerStack == null ? 1 : shieldPerStack));
  if (!target || !target.status) return { stacks: 0, damage: 0, died: !!(target && target.hp <= 0), shieldGained: 0, shield: (state && state.player && state.player.emberShield) || 0 };
  const stacks = Math.max(0, target.status.scorch || 0);
  target.status.scorch = 0;
  if (stacks <= 0 || target.hp <= 0) return { stacks: stacks, damage: 0, died: target.hp <= 0, shieldGained: 0, shield: (state && state.player && state.player.emberShield) || 0 };
  const dmg = stacks * p;
  target.hp = Math.max(0, target.hp - dmg);
  let gained = 0, shield = (state && state.player && state.player.emberShield) || 0;
  if (state && state.player && sh > 0) {
   const r = addEmberShield(state.player, stacks * sh);
   gained = r.gained; shield = r.shield;
  }
  return { stacks: stacks, damage: dmg, died: target.hp <= 0, shieldGained: gained, shield: shield };
 }
 function tickScorchUnit(unit) {
  if (!unit || unit.hp <= 0 || !unit.status) return null;
  const stacks = Math.max(0, unit.status.scorch || 0);
  if (stacks <= 0) return null;
  unit.status.scorch = 0;
  const dmg = stacks * 2;
  unit.hp = Math.max(0, unit.hp - dmg);
  return { uid: unit.uid || null, id: unit.id, stacks: stacks, damage: dmg, died: unit.hp <= 0 };
 }
 function tickScorchAll(state) {
  const out = [];
  enemiesOf(state).forEach(function (e) {
   const r = tickScorchUnit(e);
   if (r) out.push(r);
  });
  return out;
 }
 function addEmberShield(player, n) {
  if (!player || typeof player !== 'object') return { gained: 0, shield: 0 };
  const before = Math.max(0, Math.min(EMBER_SHIELD_MAX, Number(player.emberShield) || 0));
  const add = Math.max(0, Math.floor(Number(n) || 0));
  player.emberShield = Math.min(EMBER_SHIELD_MAX, before + add);
  return { gained: player.emberShield - before, shield: player.emberShield };
 }
 function resolvePlayerDamage(player, dmg) {
  if (!player || typeof player !== 'object') return { absorbed: 0, shieldAbsorbed: 0, shieldBroken: false, hpLoss: 0, broke: false };
  let rem = (typeof dmg === 'number' && isFinite(dmg)) ? Math.max(0, dmg) : 0;
  let absorbed = 0, shieldAbsorbed = 0;
  const block = (typeof player.block === 'number' && isFinite(player.block)) ? Math.max(0, player.block) : 0;
  player.block = block;
  if (block > 0) {
   absorbed = Math.min(block, rem);
   player.block = block - absorbed;
   rem -= absorbed;
  }
  const esBefore = Math.max(0, Math.min(EMBER_SHIELD_MAX, Number(player.emberShield) || 0));
  player.emberShield = esBefore;
  if (rem > 0 && esBefore > 0) {
   shieldAbsorbed = Math.min(esBefore, rem);
   player.emberShield = esBefore - shieldAbsorbed;
   rem -= shieldAbsorbed;
  }
  const hp = (typeof player.hp === 'number' && isFinite(player.hp)) ? Math.max(0, player.hp) : 0;
  if (rem > 0) player.hp = Math.max(0, hp - rem);
  return {
   absorbed: absorbed,
   shieldAbsorbed: shieldAbsorbed,
   shieldBroken: esBefore > 0 && player.emberShield === 0,
   hpLoss: rem,
   broke: absorbed > 0 && player.block === 0
  };
 }
 function tickBurn(unit, bonus) {
  const n = (unit && unit.status && unit.status.burn) || 0;
  if (n <= 0) return { damage: 0, remaining: 0, died: unit.hp <= 0 };
  const extra = Math.max(0, Math.floor(Number(bonus) || 0));
  const dmg = n + extra;
  unit.hp = Math.max(0, unit.hp - dmg);
  unit.status.burn = n - 1;
  return { damage: dmg, remaining: n - 1, died: unit.hp <= 0 };
 }
 function thornsOf(unit) {
  return (unit && unit.status && unit.status.thorns) || 0;
 }
 function makeDeck(rng, list) {
  const ids = list || DECK;
  return shuffle(ids.map(function (item, i) {
   if (typeof item === 'string') return { uid: item + '_' + i, id: item };
   const inst = { uid: item.uid || ((item.id || 'card') + '_' + i), id: item.id };
   if (item.upgraded) inst.upgraded = true;
   return inst;
  }), rng);
 }
 function drawCards(state, count, cfg, rng) {
  const c = cfg || DEFAULT_CONFIG;
  const drawn = [];
  let reshuffled = 0;
  for (let i = 0; i < count; i++) {
   if (state.drawPile.length === 0) {
    if (state.discardPile.length === 0) break;
    reshuffled = state.discardPile.length;
    state.drawPile = shuffle(state.discardPile, rng);
    state.discardPile = [];
   }
   const card = state.drawPile.pop();
   if (state.hand.length >= c.handLimit) state.discardPile.push(card);
   else state.hand.push(card);
   drawn.push(card);
  }
  return { drawn: drawn, reshuffled: reshuffled };
 }
 function pickPoolType(pool, rng) {
  const r = (typeof rng === 'function') ? rng() : 0;
  let total = 0;
  pool.forEach(function (p) { total += (p.weight == null ? 1 : p.weight); });
  let x = Math.max(0, r) * total;
  for (let i = 0; i < pool.length; i++) {
   x -= (pool[i].weight == null ? 1 : pool[i].weight);
   if (x < 0) return pool[i].type;
  }
  return pool[pool.length - 1].type;
 }
 function nextIntent(intentCfg, step, counters, rng) {
  if (intentCfg && Array.isArray(intentCfg.steps) && intentCfg.steps.length) {
   const st = intentCfg.steps[((step | 0) % intentCfg.steps.length + intentCfg.steps.length) % intentCfg.steps.length];
   const it = Object.assign({}, st);
   if (!it.type) it.type = 'attack';
   if (it.value == null) it.value = (it.type === 'summon') ? (it.count || 0) : 0;
   const nextCounters = Object.assign({}, counters);
   nextCounters[it.type] = (nextCounters[it.type] || 0) + 1;
   return { intent: it, step: (step | 0) + 1, counters: nextCounters };
  }
  let type;
  if (intentCfg && Array.isArray(intentCfg.pool) && intentCfg.pool.length) {
   type = pickPoolType(intentCfg.pool, rng);
  } else {
   const pattern = intentCfg.pattern;
   type = pattern[step % pattern.length];
  }
  const nextStep = step + 1;
  const nextCounters = Object.assign({}, counters);
  nextCounters[type] = (nextCounters[type] || 0) + 1;
  const table = (Array.isArray(intentCfg[type]) && intentCfg[type].length) ? intentCfg[type] : [0];
  const idx = Math.min(nextCounters[type] - 1, table.length - 1);
  return {
   intent: Object.assign({ type: type, value: table[idx] }, (intentCfg.meta && intentCfg.meta[type]) || {}),
   step: nextStep,
   counters: nextCounters
  };
 }
 function decayStatus(status) {
  const out = Object.assign({}, status);
  ['vulnerable', 'weak'].forEach(function (k) {
   if (!Object.prototype.hasOwnProperty.call(out, k)) return;
   let v = out[k];
   if (typeof v !== 'number' || !isFinite(v) || v < 0) v = 0;
   out[k] = v > 0 ? Math.max(0, Math.floor(v) - 1) : 0;
  });
  return out;
 }
 function canPlay(card, energy) {
  return !!card && energy >= card.cost;
 }
 function makeEnemyUnit(def, opts) {
  const d = def || getEnemy(null);
  const o = opts || {};
  const idx = o.index || 0;
  return {
   uid: o.uid || ('e' + idx),
   id: d.id, name: d.name, portrait: d.portrait, tier: d.tier || '',
   maxHp: d.maxHp, hp: d.maxHp, block: 0,
   status: makeStatus(d.passive && d.passive.thorns ? { thorns: d.passive.thorns } : null),
   passive: d.passive ? Object.assign({}, d.passive) : null,
   trait: d.trait ? Object.assign({}, d.trait) : null,   // v3.1 #18：敌人独有规则 / 变体仪轨
   link: d.link ? Object.assign({}, d.link) : null,
   phase2: false,
   phase2Cfg: d.phase2 ? Object.assign({}, d.phase2) : null,   // v3.4.1 BUG-23：保留缩放覆盖后的半血狂怒配置
   phase: d.phases ? 1 : 0,
   phases: d.phases ? d.phases.map(function (p) { return Object.assign({}, p); }) : null,
   intentCfg: d.intent,
   intentStep: 0,
   counter: { attack: 0, block: 0, weak: 0, summon: 0, heal: 0, blockAlly: 0 },
   intent: null,
   summonedBy: o.summonedBy || null,
   isMinion: !!o.isMinion,
   summonCfg: o.summonCfg || null,
   summonTimes: 0,
   summonUsed: false,
   traitActCount: 0
  };
 }
 function createState(cfg, enemyId, enemyDef, extraDefs) {
  const c = cfg || DEFAULT_CONFIG;
  const e = enemyDef || getEnemy(enemyId);
  const enemy = makeEnemyUnit(e, { index: 0, uid: 'e0' });
  const enemies = [enemy];
  if (Array.isArray(extraDefs)) {
   extraDefs.forEach(function (d, i) {
    if (d && d.id) enemies.push(makeEnemyUnit(d, { index: i + 1, uid: 'e' + (i + 1) }));
   });
  }
  return {
   turn: 'player',
   turnNo: 0,
   energy: c.energyMax,
   maxEnergy: c.energyMax,
   drawPile: [],
   hand: [],
   discardPile: [],
   intentStep: 0,
   counter: { attack: 0, block: 0, weak: 0 },
   intent: null,
   over: false,
   enemyId: e.id,
   targetUid: enemy.uid,
   targetIdx: 0,
   summonSeq: 0,
   enemies: enemies,
   player: {
    name: c.player.name, portrait: c.player.portrait || 'assets/knight.png',
    maxHp: c.player.maxHp, hp: c.player.maxHp, block: 0, emberShield: 0, status: makeStatus()
   },
   enemy: enemy
  };
 }
 function enemiesOf(state) {
  if (!state || typeof state !== 'object') return [];
  if (Array.isArray(state.enemies) && state.enemies.length) return state.enemies;
  return state.enemy ? [state.enemy] : [];
 }
 function aliveEnemies(state) {
  return enemiesOf(state).filter(function (e) { return e && e.hp > 0; });
 }
 function isBattleWon(state) {
  const list = enemiesOf(state);
  return list.length > 0 && list.every(function (e) { return e.hp <= 0; });
 }
 function targetEnemy(state) {
  const list = enemiesOf(state);
  if (!list.length) return null;
  if (state && state.targetUid) {
   const picked = list.find(function (e) { return e.uid === state.targetUid && e.hp > 0; });
   if (picked) return picked;
  }
  return list.find(function (e) { return e.hp > 0; }) || list[0];
 }
 function withSummonIntent(intentCfg, summon) {
  const src = intentCfg || {};
  const sm = summon || {};
  const out = Object.assign({}, src);
  if (src.attack) out.attack = src.attack.slice();
  if (src.block) out.block = src.block.slice();
  if (src.weak) out.weak = src.weak.slice();
  out.meta = Object.assign({}, src.meta || {});
  out.summon = [1];
  out.meta.summon = {
   name: sm.name || '唤骨',
   summonId: sm.enemyId || 'hound',
   maxMinions: sm.maxMinions || 1,
   hpMult: sm.hpMult || 0.5,
   atkMult: sm.atkMult || 1,
   phase2Strength: (typeof sm.phase2Strength === 'number') ? sm.phase2Strength : null,
   atkBonus: sm.atkBonus || 0,
   once: sm.once !== false,
   encFloor: sm.encFloor != null ? sm.encFloor : 0
  };
  let pool;
  if (Array.isArray(src.pool) && src.pool.length) pool = src.pool.map(function (p) { return Object.assign({}, p); });
  else if (Array.isArray(src.pattern) && src.pattern.length) {
   const seen = {};
   pool = [];
   src.pattern.forEach(function (t) { if (!seen[t]) { seen[t] = 1; pool.push({ type: t, weight: 1 }); } });
  } else pool = [{ type: 'attack', weight: 1 }];
  pool.push({ type: 'summon', weight: sm.weight || 2 });
  out.pool = pool;
  delete out.pattern;
  delete out.steps;   // v3.1 #18：若敌带有步进仪轨，追加召唤后以 pool 为准
  return out;
 }
 function scaleEncounterEnemies(enc, ascension) {
  const e = enc || {};
  const asc = Math.min(Math.max(0, (ascension || 0) | 0), ASCENSION_MAX);
  const floor = e.floor != null ? e.floor : 0;
  const lead = scaleEnemy(e.enemyId || 'hound', { floor: floor, ascension: asc, hpMult: e.hpMult, atkBonus: e.atkBonus, atkMult: e.atkMult, phase2Strength: e.phase2Strength, variant: e.variant });
  if (e.summon) {
   lead.intent = withSummonIntent(lead.intent, e.summon);
   lead.summonCfg = Object.assign({}, e.summon);
  }
  const defs = [lead];
  if (Array.isArray(e.pack)) {
   e.pack.forEach(function (spec) {
    if (!spec || !spec.enemyId) return;
    const def = scaleEnemy(spec.enemyId, {
     floor: spec.encFloor != null ? spec.encFloor : floor,
     ascension: asc,
     hpMult: spec.hpMult,
     atkBonus: spec.atkBonus,
     atkMult: spec.atkMult,
     phase2Strength: spec.phase2Strength,
     variant: spec.variant
    });
    // v3.1：编队成员可单独指定守护减伤（如第一幕第 5 层精英的小护卫 15%）
    if (typeof spec.guardReduction === 'number' && def.passive && def.passive.guard) {
     def.passive = Object.assign({}, def.passive);
     def.passive.guard = Object.assign({}, def.passive.guard, { reduction: spec.guardReduction });
    }
    defs.push(def);
   });
  }
  return defs;
 }
 function summonEnemy(state, def, opts) {
  if (!state || !def || !def.id) return null;
  if (!Array.isArray(state.enemies)) state.enemies = state.enemy ? [state.enemy] : [];
  if (state.enemies.length >= 5) return null;
  state.summonSeq = (state.summonSeq || 0) + 1;
  const o = opts || {};
  const unit = makeEnemyUnit(def, {
   uid: 's' + state.summonSeq,
   index: state.enemies.length,
   summonedBy: o.summonedBy || null,
   isMinion: true,
   summonCfg: o.summonCfg || null
  });
  state.enemies.push(unit);
  return unit;
 }
 function isGuardUnit(unit) {
  return !!(unit && unit.passive && unit.passive.guard && (unit.passive.guard.reduction == null || unit.passive.guard.reduction > 0));
 }
 function guardReductionFor(state, target) {
  if (!target || target.hp <= 0 || isGuardUnit(target)) return 0;
  const guards = aliveEnemies(state).filter(function (e) {
   return e && e !== target && (!target.uid || e.uid !== target.uid) && isGuardUnit(e);
  });
  if (!guards.length) return 0;
  return guards.reduce(function (m, e) {
   const r = Number(e.passive.guard.reduction);
   return Math.max(m, (isFinite(r) && r > 0) ? r : GUARD_REDUCTION);
  }, 0);
 }
 function isGuarded(state, target) { return guardReductionFor(state, target) > 0; }
 function applyGuardReduction(state, target, dmg, opts) {
  const base = (typeof dmg === 'number' && isFinite(dmg)) ? Math.max(0, dmg) : 0;
  if (opts && opts.pierceGuard) return base;
  const r = guardReductionFor(state, target);
  if (r <= 0) return base;
  return Math.max(0, Math.floor(base * (1 - r)));
 }
 function linkTagOf(unit) { return (unit && unit.link && unit.link.tag) ? unit.link.tag : null; }
 function linkAlliesOf(state, unit) {
  if (!unit) return [];
  const tag = linkTagOf(unit);
  if (!tag) return [];
  return aliveEnemies(state).filter(function (e) {
   return e && e !== unit && (!unit.uid || e.uid !== unit.uid) && linkTagOf(e) === tag;
  });
 }
 function linkBonusFor(state, unit) {
  if (!unit || unit.hp <= 0) return 0;
  if (!linkAlliesOf(state, unit).length) return 0;
  const b = Number(unit.link.bonus);
  return (isFinite(b) && b > 0) ? b : LINK_BONUS;
 }
 const ACH_VERSION = 1;
 const HISTORY_VERSION = 3;   // v2.3：条目补阵亡敌人 / 用时 / 选牌 / 词缀 / 评级（兼容 v1 / v2）
 const HISTORY_MAX = 20;
 const ACH_CATEGORIES = [
  { id: 'combat', name: '战斗' },
  { id: 'build', name: '构筑' },
  { id: 'collect', name: '收集' },
  { id: 'challenge', name: '挑战' }
 ];
 const ACHIEVEMENTS = {
  first_win: { id: 'first_win', name: '初尝胜果', desc: '首次通关一次征程', glyph: '🏆', cat: 'combat', target: 1 },
  act1_clear: { id: 'act1_clear', name: '余烬行者', desc: '击败第一幕首领，踏入永夜王庭', glyph: '🌒', cat: 'combat', target: 1 },
  win_knight: { id: 'win_knight', name: '誓约之剑', desc: '使用烬誓骑士通关', glyph: '⚔', cat: 'collect', target: 1 },
  win_pyromancer: { id: 'win_pyromancer', name: '不灭余烬', desc: '使用灰烬法师通关', glyph: '🔥', cat: 'collect', target: 1 },
  win_bonewalker: { id: 'win_bonewalker', name: '白骨荆棘', desc: '使用骸骨使徒通关', glyph: '🦴', cat: 'collect', target: 1 },
  asc1_clear: { id: 'asc1_clear', name: '进阶勇者', desc: '在进阶 1 或更高难度通关', glyph: '✦', cat: 'challenge', target: 1 },
  asc3_clear: { id: 'asc3_clear', name: '进阶大师', desc: '在进阶 3 或更高难度通关', glyph: '✧', cat: 'challenge', target: 1 },
  asc5_clear: { id: 'asc5_clear', name: '进阶传说', desc: '在最高进阶 5 通关', glyph: '👑', cat: 'challenge', target: 1 },
  daily_clear: { id: 'daily_clear', name: '每日征服者', desc: '完成每日挑战并通关', glyph: '📅', cat: 'challenge', target: 1 },
  burst_30: { id: 'burst_30', name: '一击三十', desc: '单次造成 30 点或更高伤害', glyph: '💥', cat: 'combat', target: 30 },
  deck_30: { id: 'deck_30', name: '牌组收藏家', desc: '通关时牌组达到 30 张', glyph: '🃏', cat: 'build', target: 30 },
  relic_5: { id: 'relic_5', name: '遗物猎人', desc: '通关时持有 5 件或更多遗物', glyph: '💎', cat: 'build', target: 5 },
  speed_20: { id: 'speed_20', name: '疾风征程', desc: '在 60 回合以内通关', glyph: '🌪', cat: 'challenge', target: 1 },
  flawless: { id: 'flawless', name: '毫发无伤', desc: '通关时保持满血', glyph: '🛡', cat: 'challenge', target: 1 },
  rich_300: { id: 'rich_300', name: '富甲一方', desc: '通关时携带 300 枚或更多金币', glyph: '💰', cat: 'build', target: 300 },
  outnumbered: { id: 'outnumbered', name: '以寡敌众', desc: '在单场战斗中击败 4 名或更多敌人', glyph: '⚔', cat: 'combat', target: 1 },
  oath_breaker: { id: 'oath_breaker', name: '破誓者', desc: '在战斗中击杀一名「守护」护卫', glyph: '⛓', cat: 'combat', target: 1 },
  full_clear: { id: 'full_clear', name: '横扫千军', desc: '在单场战斗中击败 5 名敌人', glyph: '🌀', cat: 'combat', target: 5 },
  guard_3: { id: 'guard_3', name: '破誓先锋', desc: '单局击杀 3 名或更多「守护」护卫', glyph: '⛓', cat: 'combat', hidden: true, hint: '单局击杀 3 名守护护卫', target: 3 },
  big_deck_40: { id: 'big_deck_40', name: '构筑大师', desc: '通关时牌组达到 40 张', glyph: '📚', cat: 'build', target: 40 },
  potion_8: { id: 'potion_8', name: '炼金术士', desc: '单局使用 8 瓶或更多药水', glyph: '🧪', cat: 'build', target: 8 },
  all_chars_win: { id: 'all_chars_win', name: '三相归一', desc: '使用三名初始角色各通关至少一次', glyph: '🌗', cat: 'collect', target: 3 },
  daily_fast: { id: 'daily_fast', name: '日耀疾行', desc: '在 45 回合内通关每日挑战', glyph: '🌅', cat: 'challenge', target: 1 },
  // v3.1：成就分层补中期成就
  first_elite: { id: 'first_elite', name: '精英首杀', desc: '单局击败 1 名精英敌人', glyph: '☠', cat: 'combat', target: 1 },
  reach_act3: { id: 'reach_act3', name: '踏入烬海', desc: '抵达第三幕 · 烬海彼岸', glyph: '🌊', cat: 'combat', target: 1 },
  skip_reward: { id: 'skip_reward', name: '忍痛割爱', desc: '首次在战后三选一中跳过奖励', glyph: '⏭', cat: 'build', target: 1 },
  forge_3: { id: 'forge_3', name: '百炼成钢', desc: '单局累计升级 3 张牌', glyph: '⚒', cat: 'build', target: 3 },
  deck_thin: { id: 'deck_thin', name: '精简之刃', desc: '通关时牌组不超过 20 张', glyph: '🗡', cat: 'build', target: 1 },
  daily_try: { id: 'daily_try', name: '每日一试', desc: '完成一次每日挑战（无论胜负）', glyph: '📅', cat: 'challenge', target: 1 },
  no_relic_win: { id: 'no_relic_win', name: '赤手空拳', desc: '不携带任何遗物通关一次征程', glyph: '✋', cat: 'challenge', hidden: true, hint: '通关时不持有任何遗物', target: 1 }
 };
 Object.keys(V30.ACHIEVEMENTS || {}).forEach(function (id) { ACHIEVEMENTS[id] = V30.ACHIEVEMENTS[id]; });
 function emptyAchievements() { return { version: ACH_VERSION, unlocked: {} }; }
 function normalizeAchievements(raw) {
  if (!raw || typeof raw !== 'object' || raw.version !== ACH_VERSION || !raw.unlocked || typeof raw.unlocked !== 'object') return emptyAchievements();
  const out = {};
  Object.keys(ACHIEVEMENTS).forEach(function (id) {
   const v = raw.unlocked[id];
   if (typeof v === 'number' && isFinite(v) && v >= 0) out[id] = Math.floor(v);
  });
  return { version: ACH_VERSION, unlocked: out };
 }
 function evaluateAchievements(ach, result, run, opts) {
  const cur = normalizeAchievements(ach);
  const next = { version: ACH_VERSION, unlocked: Object.assign({}, cur.unlocked) };
  const o = opts || {};
  const win = result === 'win';
  const r = run || {};
  // v3.1：守誓者的祝福局不计成就（与 battle.js 结算一致，防止任何调用方漏判）
  if (r.blessing) return { achievements: next, newlyUnlocked: [] };
  const st = r.stats || {};
  const asc = (r.ascension | 0) || 0;
  const newly = [];
  const atTs = (typeof o.at === 'number' && isFinite(o.at)) ? Math.max(0, Math.floor(o.at)) : Date.now();
  function unlock(id, cond) {
   if (Array.isArray(o.only) && o.only.indexOf(id) < 0) return;   // 幕间定向解锁（如仅 act1_clear）
   if (cond && next.unlocked[id] == null) {
    next.unlocked[id] = atTs;
    newly.push(id);
   }
  }
  const act1 = !!o.clearedAct1 || ((r.chapter | 0) >= 2);
  unlock('first_win', win);
  unlock('act1_clear', act1);
  unlock('win_knight', win && r.charId === 'knight');
  unlock('win_pyromancer', win && r.charId === 'pyromancer');
  unlock('win_bonewalker', win && r.charId === 'bonewalker');
  unlock('all_chars_win', next.unlocked.win_knight != null && next.unlocked.win_pyromancer != null && next.unlocked.win_bonewalker != null);
  unlock('asc1_clear', win && asc >= 1);
  unlock('asc3_clear', win && asc >= 3);
  unlock('asc5_clear', win && asc >= 5);
  unlock('daily_clear', win && !!r.daily);
  unlock('daily_fast', win && !!r.daily && (st.turns || 0) > 0 && (st.turns || 0) <= 45);
  unlock('burst_30', (st.maxHit || 0) >= 30);
  unlock('deck_30', win && Array.isArray(r.deck) && r.deck.length >= 30);
  unlock('big_deck_40', win && Array.isArray(r.deck) && r.deck.length >= 40);
  unlock('relic_5', win && Array.isArray(r.relics) && r.relics.length >= 5);
  unlock('speed_20', win && (st.turns || 0) > 0 && (st.turns || 0) <= 60);
  unlock('flawless', win && r.maxHp > 0 && r.hp === r.maxHp);
  unlock('rich_300', win && (r.gold || 0) >= 300);
  unlock('outnumbered', (st.maxBattleKills || 0) >= 4);
  unlock('full_clear', (st.maxBattleKills || 0) >= 5);
  unlock('oath_breaker', (st.guardKills || 0) >= 1);
  unlock('guard_3', (st.guardKills || 0) >= 3);
  unlock('potion_8', (st.potionsUsed || 0) >= 8);
  // v3.1 中期成就（不要求通关）
  unlock('first_elite', (r.elitesWon | 0) >= 1);
  unlock('reach_act3', (r.chapter | 0) >= 3);
  unlock('skip_reward', (r.skippedRewards | 0) >= 1);
  unlock('forge_3', (r.upgradesDone | 0) >= 3);
  unlock('deck_thin', win && Array.isArray(r.deck) && r.deck.length > 0 && r.deck.length <= 20);
  unlock('daily_try', !!r.daily);
  unlock('no_relic_win', win && Array.isArray(r.relics) && r.relics.length === 0);
  const act3 = win && ((r.chapter | 0) >= 3);
  const sideDone = r.act3 && r.act3.side ? Object.keys(r.act3.side).filter(function (k) { return !!r.act3.side[k]; }).length : ((r.act3SideDone | 0) || 0);
  const charsWon = {};
  ['knight', 'pyromancer', 'bonewalker', 'ash_wanderer'].forEach(function (id) { charsWon[id] = false; });
  [['win_knight', 'knight'], ['win_pyromancer', 'pyromancer'], ['win_bonewalker', 'bonewalker']].forEach(function (p) { if (next.unlocked[p[0]] != null) charsWon[p[1]] = true; });
  if (win && r.charId === 'ash_wanderer') charsWon.ash_wanderer = true;
  const hist = normalizeHistory(o.history).list;
  hist.forEach(function (e) { if (e.result === 'win' && charsWon[e.charId] != null) charsWon[e.charId] = true; });
  const fourWon = Object.keys(charsWon).every(function (id) { return charsWon[id]; });
  const endingCount = Math.max(0, (o.endingCount | 0) || 0);
  const hiddenEnding = !!o.hiddenEnding || (r.act3 && (r.act3.endChoice === 'shore' || r.act3.endChoice === 'ending_shore'));
  unlock('act3_clear', act3);
  unlock('scorch_5', (st.maxScorchDetonate || 0) >= 5);
  unlock('ember_12', (st.maxEmberShield || 0) >= 12);
  unlock('all_four_win', fourWon);
  unlock('side_all', sideDone >= 4);
  unlock('ending_seeker', endingCount >= 3);
  unlock('asc5_act3', act3 && asc >= 5);
  unlock('true_shore', hiddenEnding);
  return { achievements: next, newlyUnlocked: newly };
 }
 function countAchievements(ach) { return Object.keys(normalizeAchievements(ach).unlocked).length; }
 function achievementProgress(id, ach, records, history) {
  const def = ACHIEVEMENTS[id];
  if (!def) return { current: 0, target: 1 };
  const target = def.target || 1;
  const cur = normalizeAchievements(ach);
  if (cur.unlocked[id] != null) return { current: target, target: target };
  const list = normalizeHistory(history).list;
  const maxOf = function (fn) {
   let m = 0;
   list.forEach(function (e) { const v = fn(e); if (v > m) m = v; });
   return m;
  };
  let n = 0;
  if (id === 'burst_30') n = maxOf(function (e) { return e.maxHit; });
  else if (id === 'deck_30' || id === 'big_deck_40') n = maxOf(function (e) { return e.deckSize; });
  else if (id === 'relic_5') n = maxOf(function (e) { return e.relics; });
  else if (id === 'rich_300') n = maxOf(function (e) { return e.gold; });
  else if (id === 'full_clear') n = maxOf(function (e) { return e.maxBattleKills || 0; });
  else if (id === 'guard_3') n = maxOf(function (e) { return e.guardKills || 0; });
  else if (id === 'potion_8') n = maxOf(function (e) { return e.potionsUsed || 0; });
  else if (id === 'all_chars_win') n = ['win_knight', 'win_pyromancer', 'win_bonewalker'].filter(function (k) { return cur.unlocked[k] != null; }).length;
  else if (id === 'all_four_win') n = ['knight', 'pyromancer', 'bonewalker', 'ash_wanderer'].filter(function (cid) { return list.some(function (e) { return e.result === 'win' && e.charId === cid; }); }).length;
  else if (id === 'side_all') n = maxOf(function (e) { return e.sideDone || 0; });
  else if (id === 'ending_seeker') n = new Set(list.filter(function (e) { return e.result === 'win' && e.endingId; }).map(function (e) { return e.endingId; })).size;
  else if (id === 'daily_fast') n = list.some(function (e) { return e.result === 'win' && e.daily && e.turns > 0 && e.turns <= 45; }) ? 1 : 0;
  else if (id === 'no_relic_win') n = list.some(function (e) { return e.result === 'win' && e.relics === 0; }) ? 1 : 0;
  else if (id === 'first_elite') n = maxOf(function (e) { return e.elitesWon || 0; }) >= 1 ? 1 : 0;
  else if (id === 'reach_act3') n = list.some(function (e) { return (e.chapter | 0) >= 3; }) ? 1 : 0;
  else if (id === 'skip_reward') n = maxOf(function (e) { return e.skippedRewards || 0; }) >= 1 ? 1 : 0;
  else if (id === 'forge_3') n = maxOf(function (e) { return e.upgradesDone || 0; });
  else if (id === 'deck_thin') n = list.some(function (e) { return e.result === 'win' && e.deckSize > 0 && e.deckSize <= 20; }) ? 1 : 0;
  else if (id === 'daily_try') n = list.some(function (e) { return !!e.daily; }) ? 1 : 0;
  else if (id === 'first_win' || id === 'act1_clear' || id === 'asc1_clear' || id === 'asc3_clear' || id === 'asc5_clear' || id === 'speed_20') {
   if (records) {
    if (id === 'first_win') n = (records.wins || 0) > 0 ? 1 : 0;
    else if (id === 'speed_20' && records.bestTurns > 0) n = records.bestTurns <= 60 ? 1 : 0;
   }
  } else if (id === 'act3_clear' || id === 'asc5_act3' || id === 'true_shore') {
   n = list.some(function (e) { return e.result === 'win' && e.chapter >= 3 && (id !== 'asc5_act3' || e.ascension >= 5) && (id !== 'true_shore' || e.endingId === 'ending_shore'); }) ? 1 : 0;
  }
  n = Math.max(0, Math.min(target, Math.floor(n || 0)));
  return { current: n, target: target };
 }
 function resultRating(result, run) {
  if (result !== 'win') return 'C';
  const r = run || {};
  const st = r.stats || {};
  const turns = Math.max(0, st.turns | 0) || 0;
  const ratio = (r.maxHp > 0) ? (Math.max(0, r.hp || 0) / r.maxHp) : 0;
  if (((r.chapter | 0) || 1) >= 3) {
   if (ratio >= 0.9 && turns > 0 && turns <= 75) return 'S';
   if (ratio >= 0.55 || (turns > 0 && turns <= 90)) return 'A';
   return 'B';
  }
  if (ratio >= 0.99 && turns > 0 && turns <= 35) return 'S';
  if (ratio >= 0.55 || (turns > 0 && turns <= 32)) return 'A';
  return 'B';
 }
 function emptyHistory() { return { version: HISTORY_VERSION, list: [] }; }
 const HISTORY_CHARS = ['knight', 'pyromancer', 'bonewalker', 'ash_wanderer'];
 const HISTORY_ENDINGS = ['ending_rekindle', 'ending_break', 'ending_crown', 'ending_shore'];
 function normalizeHistoryEntry(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const result = raw.result === 'win' ? 'win' : (raw.result === 'lose' ? 'lose' : null);
  if (!result) return null;
  const int = function (v, def, lo, hi) {
   let n = (typeof v === 'number' && isFinite(v)) ? Math.floor(v) : def;
   if (lo != null && n < lo) n = lo;
   if (hi != null && n > hi) n = hi;
   return n;
  };
  const charId = HISTORY_CHARS.indexOf(raw.charId) >= 0 ? raw.charId : 'knight';
  const entry = {
   result: result,
   charId: charId,
   ascension: int(raw.ascension, 0, 0, ASCENSION_MAX),
   seed: ((int(raw.seed, 12345, 1, 4294967295)) >>> 0) || 1,
   chapter: int(raw.chapter, 1, 1, ACT_MAX),
   turns: int(raw.turns, 0, 0, 99999),
   dmgDealt: int(raw.dmgDealt, 0, 0, 99999999),
   maxHit: int(raw.maxHit, 0, 0, 99999999),
   battlesWon: int(raw.battlesWon, 0, 0, 99999),
   deckSize: int(raw.deckSize, 0, 0, 999),
   gold: int(raw.gold, 0, 0, 99999999),
   relics: int(raw.relics, 0, 0, 99),
   hp: int(raw.hp, 0, 0, 99999),
   maxHp: int(raw.maxHp, 0, 0, 99999),
   at: int(raw.at, 0, 0),
   durationMs: int(raw.durationMs, 0, 0, 86400000),
   diedTo: (typeof raw.diedTo === 'string' && ENEMIES[raw.diedTo]) ? raw.diedTo : '',
   rating: (raw.rating === 'S' || raw.rating === 'A' || raw.rating === 'B' || raw.rating === 'C') ? raw.rating : '',
   picks: [],
   dailyMods: [],
   maxBattleKills: int(raw.maxBattleKills, 0, 0, 5),
   guardKills: int(raw.guardKills, 0, 0, 99),
   potionsUsed: int(raw.potionsUsed, 0, 0, 99),
   endingId: HISTORY_ENDINGS.indexOf(raw.endingId) >= 0 ? raw.endingId : '',
   sideDone: int(raw.sideDone, 0, 0, 4),
   elitesWon: int(raw.elitesWon, 0, 0, 999),
   bossesWon: int(raw.bossesWon, 0, 0, 99),
   skippedRewards: int(raw.skippedRewards, 0, 0, 999),
   upgradesDone: int(raw.upgradesDone, 0, 0, 999),
   blessing: (raw.blessing === 'hp' || raw.blessing === 'potion') ? raw.blessing : ''
  };
  if (Array.isArray(raw.picks)) {
   raw.picks.forEach(function (id) { if (typeof id === 'string' && CARDS[id] && entry.picks.length < 120) entry.picks.push(id); });
  }
  if (Array.isArray(raw.dailyMods)) {
   entry.dailyMods = DAILY_MODIFIER_IDS.filter(function (id) { return raw.dailyMods.indexOf(id) >= 0; });
  }
  if (typeof raw.daily === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.daily)) {
   entry.daily = raw.daily;
   if (!entry.dailyMods.length) entry.dailyMods = dailyModifiers(raw.daily);
  }
  return entry;
 }
 function normalizeHistory(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.list)) return emptyHistory();
  if (raw.version !== HISTORY_VERSION && raw.version !== 2 && raw.version !== 1) return emptyHistory();
  const list = [];
  raw.list.forEach(function (e) {
   if (list.length >= HISTORY_MAX) return;
   const n = normalizeHistoryEntry(e);
   if (n) list.push(n);
  });
  return { version: HISTORY_VERSION, list: list };
 }
 function makeHistoryEntry(result, run, opts) {
  const r = run || {};
  const o = opts || {};
  const st = r.stats || {};
  const at = (typeof o.at === 'number' && isFinite(o.at)) ? Math.max(0, Math.floor(o.at)) : Date.now();
  const dailyKey = (typeof r.daily === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.daily)) ? r.daily : ((typeof o.daily === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.daily)) ? o.daily : '');
  const startedAt = (typeof r.startedAt === 'number' && isFinite(r.startedAt) && r.startedAt > 0) ? Math.floor(r.startedAt) : 0;
  return normalizeHistoryEntry({
   result: result,
   charId: r.charId || 'knight',
   ascension: r.ascension || 0,
   seed: r.seed,
   chapter: r.chapter || 1,
   turns: st.turns || 0,
   dmgDealt: st.dmgDealt || 0,
   maxHit: st.maxHit || 0,
   battlesWon: r.battlesWon || 0,
   deckSize: Array.isArray(r.deck) ? r.deck.length : 0,
   gold: r.gold || 0,
   relics: Array.isArray(r.relics) ? r.relics.length : 0,
   hp: r.hp || 0,
   maxHp: r.maxHp || 0,
   daily: dailyKey || undefined,
   at: at,
   durationMs: (startedAt > 0 && at > startedAt) ? (at - startedAt) : (o.durationMs || 0),
   diedTo: result === 'lose' ? (r.diedTo || o.diedTo || '') : '',
   rating: r.blessing ? '' : resultRating(result, r),   // 祝福局不计评级
   picks: Array.isArray(r.picks) ? r.picks : (Array.isArray(o.picks) ? o.picks : []),
   dailyMods: dailyKey ? dailyModifiers(dailyKey) : [],
   maxBattleKills: st.maxBattleKills || 0,
   guardKills: st.guardKills || 0,
   potionsUsed: st.potionsUsed || 0,
   endingId: (function () {
    const ec = (result === 'win' && r.act3) ? r.act3.endChoice : '';
    if (HISTORY_ENDINGS.indexOf(ec) >= 0) return ec;
    return ({ rekindle: 'ending_rekindle', break: 'ending_break', crown: 'ending_crown', shore: 'ending_shore' }[ec]) || undefined;
   })(),
   sideDone: r.act3 && r.act3.side ? Object.keys(r.act3.side).filter(function (k) { return !!r.act3.side[k]; }).length : 0,
   elitesWon: r.elitesWon || 0,
   bossesWon: r.bossesWon || 0,
   skippedRewards: r.skippedRewards || 0,
   upgradesDone: r.upgradesDone || 0,
   blessing: r.blessing || ''
  });
 }
 function addHistoryEntry(hist, entry) {
  const cur = normalizeHistory(hist);
  const n = normalizeHistoryEntry(entry);
  if (!n) return cur;
  return { version: HISTORY_VERSION, list: [n].concat(cur.list).slice(0, HISTORY_MAX) };
 }
 function filterHistory(hist, filter) {
  const cur = normalizeHistory(hist);
  const f = filter || {};
  const mode = (f.mode === 'daily' || f.mode === 'standard') ? f.mode : 'all';
  const charId = (f.charId && f.charId !== 'all' && CHARACTERS[f.charId]) ? f.charId : '';
  const hasAsc = f.ascension != null && f.ascension !== '' && f.ascension !== 'all';
  const asc = hasAsc ? Math.min(ASCENSION_MAX, Math.max(0, (+f.ascension) | 0)) : null;
  const hasCh = f.chapter != null && f.chapter !== '' && f.chapter !== 'all';
  const chFilter = hasCh ? Math.min(ACT_MAX, Math.max(1, (+f.chapter) | 0)) : null;
  const endingId = (f.endingId && f.endingId !== 'all' && HISTORY_ENDINGS.indexOf(f.endingId) >= 0) ? f.endingId : '';
  return cur.list.filter(function (e) {
   if (mode === 'daily' && !e.daily) return false;
   if (mode === 'standard' && e.daily) return false;
   if (charId && e.charId !== charId) return false;
   if (asc != null && e.ascension !== asc) return false;
   if (chFilter != null && e.chapter !== chFilter) return false;
   if (endingId && e.endingId !== endingId) return false;
   return true;
  });
 }
 function computeHistoryStats(hist, filter) {
  const cur = normalizeHistory(hist);
  const list = filter ? filterHistory(cur, filter) : cur.list.slice();
  const runs = list.length;
  const wins = list.filter(function (e) { return e.result === 'win'; }).length;
  const rate = function (w, n) { return n > 0 ? Math.round(w / n * 1000) / 10 : 0; };
  let sumTurns = 0, sumDur = 0, durCount = 0, maxHit = 0, totalDmg = 0, bestTurns = 0;
  const byChar = {};
  HISTORY_CHARS.forEach(function (id) { byChar[id] = { charId: id, runs: 0, wins: 0, winRate: 0 }; });
  const byAsc = [];
  for (let a = 0; a <= ASCENSION_MAX; a++) byAsc.push({ ascension: a, runs: 0, wins: 0, winRate: 0 });
  const deathsMap = {};
  const pickMap = {};
  let pickTotal = 0;
  list.forEach(function (e) {
   sumTurns += e.turns || 0;
   if (e.durationMs > 0) { sumDur += e.durationMs; durCount++; }
   if ((e.maxHit || 0) > maxHit) maxHit = e.maxHit || 0;
   totalDmg += e.dmgDealt || 0;
   if (e.result === 'win' && (e.turns || 0) > 0 && (bestTurns === 0 || e.turns < bestTurns)) bestTurns = e.turns;
   if (byChar[e.charId]) { byChar[e.charId].runs++; if (e.result === 'win') byChar[e.charId].wins++; }
   if (byAsc[e.ascension]) { byAsc[e.ascension].runs++; if (e.result === 'win') byAsc[e.ascension].wins++; }
   if (e.result === 'lose') { const k = e.diedTo || 'unknown'; deathsMap[k] = (deathsMap[k] || 0) + 1; }
   (e.picks || []).forEach(function (id) { pickMap[id] = (pickMap[id] || 0) + 1; pickTotal++; });
  });
  Object.keys(byChar).forEach(function (id) { byChar[id].winRate = rate(byChar[id].wins, byChar[id].runs); });
  byAsc.forEach(function (b) { b.winRate = rate(b.wins, b.runs); });
  const deaths = Object.keys(deathsMap).map(function (id) {
   const nm = ENEMIES[id] ? ENEMIES[id].name : '未知敌人';
   return { id: id, name: nm, count: deathsMap[id], pct: rate(deathsMap[id], runs) };
  }).sort(function (a, b) { return b.count - a.count || (a.id < b.id ? -1 : 1); });
  const picks = Object.keys(pickMap).map(function (id) {
   return { id: id, name: CARDS[id] ? CARDS[id].name : id, count: pickMap[id], pct: rate(pickMap[id], pickTotal) };
  }).sort(function (a, b) { return b.count - a.count || (a.id < b.id ? -1 : 1); });
  const heatmap = HISTORY_CHARS.map(function (cid) {
   return byAsc.map(function (b, ai) {
    const r = byChar[cid];
    let cr = 0, cw = 0;
    list.forEach(function (e) { if (e.charId === cid && e.ascension === ai) { cr++; if (e.result === 'win') cw++; } });
    return { charId: cid, name: getCharacter(cid).short, ascension: ai, runs: cr, wins: cw, winRate: rate(cw, cr) };
   });
  });
  const endingDist = {};
  HISTORY_ENDINGS.forEach(function (id) { endingDist[id] = 0; });
  const byChapter = {};
  for (let c = 1; c <= ACT_MAX; c++) byChapter[c] = { chapter: c, runs: 0, wins: 0, winRate: 0 };
  list.forEach(function (e) {
   if (e.endingId && endingDist[e.endingId] != null) endingDist[e.endingId]++;
   if (byChapter[e.chapter]) { byChapter[e.chapter].runs++; if (e.result === 'win') byChapter[e.chapter].wins++; }
  });
  Object.keys(byChapter).forEach(function (c) { byChapter[c].winRate = rate(byChapter[c].wins, byChapter[c].runs); });
  return {
   runs: runs, wins: wins, losses: runs - wins, winRate: rate(wins, runs),
   avgTurns: runs > 0 ? sumTurns / runs : 0,
   avgDurationMs: durCount > 0 ? sumDur / durCount : 0,
   maxHit: maxHit, totalDamage: totalDmg, bestTurns: bestTurns,
   byChar: byChar, byAsc: byAsc, byChapter: byChapter, endings: endingDist, endingSeen: HISTORY_ENDINGS.filter(function (id) { return endingDist[id] > 0; }).length,
   heatmap: heatmap,
   deaths: deaths, picks: picks, timeline: list.slice(0, HISTORY_MAX)
  };
 }
 const SHARE_PREFIX = 'CB1';
 const SHARE_CHAR_CODES = { knight: 'k', pyromancer: 'p', bonewalker: 'b', ash_wanderer: 'a' };
 const SHARE_CHAR_REV = { k: 'knight', p: 'pyromancer', b: 'bonewalker', a: 'ash_wanderer' };
 function encodeShareCode(seed, charId, ascension) {
  let n = (typeof seed === 'number' && isFinite(seed)) ? Math.floor(seed) : 1;
  if (n < 1) n = 1;
  if (n > 4294967295) n = 4294967295;
  const s = n >>> 0 || 1;
  const ch = CHARACTERS[charId] ? charId : 'knight';
  const a = Math.max(0, Math.min(ASCENSION_MAX, (ascension | 0) || 0));
  return SHARE_PREFIX + '.' + s.toString(36) + '.' + SHARE_CHAR_CODES[ch] + a;
 }
 function decodeShareCode(text) {
  if (typeof text !== 'string') return null;
  const m = /^CB1\.([0-9a-z]{1,7})\.([kpba])([0-5])$/i.exec(text.trim());
  if (!m) return null;
  const seed = parseInt(m[1], 36);
  if (!(seed >= 1 && seed <= 4294967295)) return null;
  const charId = SHARE_CHAR_REV[m[2].toLowerCase()];
  const ascension = parseInt(m[3], 10);
  return { seed: seed, charId: charId, ascension: ascension, code: encodeShareCode(seed, charId, ascension) };
 }
 function parseSeedInput(text) {
  if (typeof text === 'number') {
   if (!isFinite(text) || Math.floor(text) !== text || text < 1 || text > 4294967295) return null;
   return { seed: text >>> 0, charId: null, ascension: null, share: false };
  }
  const t = String(text == null ? '' : text).trim();
  if (!t) return null;
  if (/^\d{1,10}$/.test(t)) {
   const n = parseInt(t, 10);
   if (n >= 1 && n <= 4294967295) return { seed: n >>> 0, charId: null, ascension: null, share: false };
   return null;
  }
  const d = decodeShareCode(t);
  if (!d) return null;
  return { seed: d.seed, charId: d.charId, ascension: d.ascension, share: true };
 }
 function makeShareCode(run) {
  return encodeShareCode(run && run.seed, run && run.charId, run && run.ascension);
 }
 const SIDE_IDS = ['vera', 'knight', 'morn', 'wanderer'];
 const SIDE_CHOICES = {
  vera: ['remember', 'release'],
  knight: ['reforge', 'bury'],
  morn: ['name', 'blank'],
  wanderer: ['accept', 'refuse']
 };
 function normalizeSideId(sideId) {
  return SIDE_IDS.indexOf(sideId) >= 0 ? sideId : null;
 }
 function applyAct3Side(run, sideId, choiceId) {
  const sid = normalizeSideId(sideId);
  if (!run || !sid) return { ok: false, reason: 'invalid' };
  const allowed = SIDE_CHOICES[sid] || [];
  if (allowed.indexOf(choiceId) < 0) return { ok: false, reason: 'invalid' };
  if (!run.act3) run.act3 = emptyAct3State();
  if (!run.act3.side) run.act3.side = emptyAct3State().side;
  if (run.act3.side[sid]) return { ok: false, reason: 'done' };
  run.act3.side[sid] = choiceId;
  run.act3.sideDone = SIDE_IDS.filter(function (k) { return !!run.act3.side[k]; }).length;
  const res = { ok: true, side: sid, choice: choiceId, text: '', card: null, relic: null, potion: null, hp: 0, maxHp: 0, gold: 0 };
  if (sid === 'vera') {
   if (choiceId === 'remember') {
    addCardToRun(run, 'shiyue_huixiang');
    res.card = 'shiyue_huixiang';
    res.text = '薇拉把半页焚名册递给你：获得卡牌「誓约回响」。';
   } else {
    const heal = Math.round((run.maxHp || 0) * 0.15);
    const before = run.hp || 0;
    run.hp = Math.min(run.maxHp || before, before + heal);
    res.hp = run.hp - before;
    res.text = res.hp > 0
     ? `薇拉把残名投入余火：回复 ${res.hp} 点生命。`
     : '薇拉把残名投入余火：你的生命已满。';
   }
  } else if (sid === 'knight') {
   if (choiceId === 'reforge') {
    addCardToRun(run, 'poye_zhiren');
    res.card = 'poye_zhiren';
    res.text = '伊瑟兰折剑重铸：获得卡牌「破夜之刃」。';
   } else {
    addGold(run, 20); res.gold = 20;
    res.text = '伊瑟兰将断剑留在墓碑前：获得 20 金币。';
   }
  } else if (sid === 'morn') {
   if (choiceId === 'name') {
    run.maxHp = (run.maxHp || 0) + 5;
    run.hp = Math.min(run.maxHp, (run.hp || 0) + 5);
    res.maxHp = 5; res.hp = 5;
    res.text = '莫恩在碑上刻下真名：最大生命 +5，并回复 5 点生命。';
   } else {
    if (addPotionToRun(run, 'tide_brew')) { res.potion = 'tide_brew'; res.text = '莫恩留下无名之碑：获得「潮息药剂」。'; }
    else { addGold(run, 15); res.gold = 15; res.text = '药水栏已满，莫恩留下 15 金币。'; }
   }
  } else if (sid === 'wanderer') {
   if (choiceId === 'accept') {
    if (addRelicToRun(run, 'ember_compass')) { res.relic = 'ember_compass'; res.text = '灰烬行者收下余烬罗盘：获得遗物「余烬罗盘」。'; }
    else { addGold(run, 30); res.gold = 30; res.text = '罗盘已在你手中，灰烬行者改赠 30 金币。'; }
   } else {
    const rng = mulberry32(((run.seed >>> 0) + 7301 + 97 * 4) >>> 0);
    const pool = Object.keys(POTIONS);
    const pid = pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
    addGold(run, 20); res.gold = 20;
    if (addPotionToRun(run, pid)) { res.potion = pid; res.text = `你拒绝留下：获得 20 金币与「${POTIONS[pid].name}」。`; }
    else { res.text = '你拒绝留下：获得 20 金币（药水栏已满）。'; }
   }
  }
  return res;
 }
 function act3SideDoneCount(run) {
  if (!run || !run.act3 || !run.act3.side) return 0;
  return SIDE_IDS.filter(function (k) { return !!run.act3.side[k]; }).length;
 }
 function canChooseEnding(run, choiceId, opts) {
  if (['rekindle', 'break', 'crown', 'shore'].indexOf(choiceId) < 0) return false;
  if (choiceId === 'shore') return hiddenEndingProgress(run, opts).ok;
  return true;
 }
 function applyEndingChoice(run, choiceId, opts) {
  if (!run || !canChooseEnding(run, choiceId, opts)) return { ok: false, reason: 'locked' };
  if (!run.act3) run.act3 = emptyAct3State();
  run.act3.endChoice = choiceId;
  const map = { rekindle: 'ending_rekindle', break: 'ending_break', crown: 'ending_crown', shore: 'ending_shore' };
  return { ok: true, choice: choiceId, endingId: map[choiceId] };
 }

 /* =========================================================
    v3.1 叙事状态：内门选择 / 薇尔处置 / 铭记值 / 支线延后 / 首奖策展
    ========================================================= */
 const MEMORY_CHOICES = { vera: 'remember', knight: 'reforge', morn: 'name', wanderer: 'accept' };
 function memoryCount(run) {
  if (!run || !run.act3 || !run.act3.side) return 0;
  return SIDE_IDS.filter(function (k) { return run.act3.side[k] === MEMORY_CHOICES[k]; }).length;
 }
 /** 隐藏结局「彼岸无王」条件进度：序章约定 + 四支线 + 铭记值 ≥2 */
 function hiddenEndingProgress(run, opts) {
  const remember = !!(opts && opts.prologueRemember);
  const sideDone = act3SideDoneCount(run);
  const memory = memoryCount(run);
  return {
   remember: remember, sideDone: sideDone, sideNeed: 4,
   memory: memory, memoryNeed: 2,
   ok: remember && sideDone >= 4 && memory >= 2
  };
 }
 /** 第一幕内门选择：刻自己的名字（最大生命 -5，每场首回合 +1 能量）或砸门（额外精英战） */
 function applyAct1Mark(run, choice) {
  if (!run) return { ok: false, reason: 'invalid' };
  if (choice !== 'self' && choice !== 'break') return { ok: false, reason: 'invalid' };
  if (run.act1Mark) return { ok: false, reason: 'done' };
  run.act1Mark = choice;
  if (choice === 'self') {
   run.maxHp = Math.max(10, (run.maxHp || 0) - 5);
   run.hp = Math.min(Math.max(1, run.hp || 0), run.maxHp);
  }
  return { ok: true, mark: choice, maxHp: run.maxHp, needBattle: choice === 'break' };
 }
 function act1EnergyBonus(run, turn) {
  return (run && run.act1Mark === 'self' && (turn | 0) <= 1) ? 1 : 0;
 }
 /** 第二幕中段首领薇尔：可救（回复 20% 最大生命）或可杀（40 金币） */
 function applyVeilChoice(run, choice) {
  if (!run) return { ok: false, reason: 'invalid' };
  if (choice !== 'save' && choice !== 'slay') return { ok: false, reason: 'invalid' };
  if (run.veilChoice) return { ok: false, reason: 'done' };
  run.veilChoice = choice;
  if (choice === 'save') {
   const heal = Math.round((run.maxHp || 0) * 0.2);
   const before = run.hp || 0;
   run.hp = Math.min(run.maxHp || before, before + heal);
   const healed = run.hp - before;
   if (healed > 0) {
    return { ok: true, choice: choice, hp: healed, text: `你把名字还给她：回复 ${healed} 点生命。`, textEn: `You give her back her name: restore ${healed} HP.` };
   }
   return { ok: true, choice: choice, hp: 0, text: '你把名字还给她：你的生命已满。', textEn: 'You give her back her name, but your HP is already full.' };
  }
  addGold(run, 40);
  return { ok: true, choice: choice, gold: 40, text: '你让她作为女王死去：获得 40 金币。', textEn: 'You let her die as queen: gain 40 gold.' };
 }
 /** 支线「稍后再听」：记录延后，不写入 side，可在后续节点再次询问 */
 function deferAct3Side(run, sideId) {
  const sid = normalizeSideId(sideId);
  if (!run || !sid) return { ok: false, reason: 'invalid' };
  if (!run.act3) run.act3 = emptyAct3State();
  if (!run.act3.sideDeferred) run.act3.sideDeferred = {};
  if (run.act3.side && run.act3.side[sid]) return { ok: false, reason: 'done' };
  run.act3.sideDeferred[sid] = true;
  return { ok: true, side: sid };
 }
 function pendingAct3Sides(run) {
  if (!run || !run.act3) return [];
  const side = run.act3.side || {};
  const deferred = run.act3.sideDeferred || {};
  return SIDE_IDS.filter(function (k) { return !side[k] && deferred[k] === true; });
 }
 /** 第一幕首战奖励策展：破甲重刺 / 铁誓 / 狱火烙印（不随机） */
 const CURATED_FIRST_REWARD = ['poying', 'tieyi', 'yuhuo'];
 function curatedFirstReward(run) {
  if (!run || run.firstRewardDone) return null;
  if ((run.chapter | 0) !== 1) return null;
  return CURATED_FIRST_REWARD.slice();
 }
 function markFirstRewardDone(run) {
  if (!run) return false;
  run.firstRewardDone = true;
  return true;
 }

 return {
  DEFAULT_CONFIG: DEFAULT_CONFIG,
  KEYWORDS: KEYWORDS,
  GUARD_REDUCTION: GUARD_REDUCTION,
  LINK_BONUS: LINK_BONUS,
  INTENT_BOSS: INTENT_BOSS,
  ENEMIES: ENEMIES,
  PHASE2_RATIO: PHASE2_RATIO,
  ENCOUNTERS: ENCOUNTERS,
  RUN_FLOORS: RUN_FLOORS,
  ASCENSION_MAX: ASCENSION_MAX,
  ASCENSION_HP_STEP: ASCENSION_HP_STEP,
  ASCENSION_ATK_STEP: ASCENSION_ATK_STEP,
  ASCENSION_LADDER: ASCENSION_LADDER,
  ascensionMods: ascensionMods,
  ascensionHpMult: ascensionHpMult,
  ascensionCampHealMult: ascensionCampHealMult,
  ascensionEliteRateUp: ascensionEliteRateUp,
  ascensionAtkBonus: ascensionAtkBonus,
  RUN_REST_HEAL: RUN_REST_HEAL,
  MAP_ROWS: MAP_ROWS,
  MAP_COLS: MAP_COLS,
  MAP_ROW_HEIGHT: MAP_ROW_HEIGHT,
  MAP_KINDS: MAP_KINDS,
  MAP_ROW_KINDS_ACT2: MAP_ROW_KINDS_ACT2,
  ACT_MAX: ACT_MAX,
  ACT_MAX_PLANNED: ACT_MAX_PLANNED,
  ACT3_ENABLED_DEFAULT: ACT3_ENABLED_DEFAULT,
  ACT_NAMES: ACT_NAMES,
  CHAPTERS: CHAPTERS,
  ACT3_CHAPTER_OFFSET: ACT3_CHAPTER_OFFSET,
  MAP_ROW_KINDS_ACT3: MAP_ROW_KINDS_ACT3,
  ACT3_DIFFICULTY_SCALING: ACT3_DIFFICULTY_SCALING,
  act3Enabled: act3Enabled,
  getActMax: getActMax,
  getChapterConfig: getChapterConfig,
  normalizeChapterField: normalizeChapterField,
  previewAct3Migration: previewAct3Migration,
  ACT_CLEAR_HEAL_RATIO: ACT_CLEAR_HEAL_RATIO,
  ACH_VERSION: ACH_VERSION,
  HISTORY_VERSION: HISTORY_VERSION,
  HISTORY_MAX: HISTORY_MAX,
  HISTORY_CHARS: HISTORY_CHARS,
  ACH_CATEGORIES: ACH_CATEGORIES,
  ACHIEVEMENTS: ACHIEVEMENTS,
  emptyAchievements: emptyAchievements,
  normalizeAchievements: normalizeAchievements,
  evaluateAchievements: evaluateAchievements,
  achievementProgress: achievementProgress,
  countAchievements: countAchievements,
  emptyHistory: emptyHistory,
  normalizeHistory: normalizeHistory,
  makeHistoryEntry: makeHistoryEntry,
  addHistoryEntry: addHistoryEntry,
  filterHistory: filterHistory,
  computeHistoryStats: computeHistoryStats,
  resultRating: resultRating,
  encodeShareCode: encodeShareCode,
  decodeShareCode: decodeShareCode,
  parseSeedInput: parseSeedInput,
  makeShareCode: makeShareCode,
  runChapter: runChapter,
  isRunFinalBoss: isRunFinalBoss,
  advanceChapter: advanceChapter,
  RELICS: RELICS,
  BOSS_RELICS: BOSS_RELICS,
  POTIONS: POTIONS,
  POTION_SLOTS: POTION_SLOTS,
  POTION_DROP_CHANCE: POTION_DROP_CHANCE,
  GOLD_REWARD: GOLD_REWARD,
  SHOP_PRICES: SHOP_PRICES,
  CAMPFIRE_HEAL_RATIO: CAMPFIRE_HEAL_RATIO,
  EVENTS: EVENTS,
  EVENT_SEED_STEP: EVENT_SEED_STEP,
  EVENT_OPTION_OFFSET: EVENT_OPTION_OFFSET,
  SAVE_VERSION: SAVE_VERSION,
  RECORD_VERSION: RECORD_VERSION,
  CHARACTERS: CHARACTERS,
  getCharacter: getCharacter,
  charStartBlock: charStartBlock,
  charStartThorns: charStartThorns,
  charBurnBonus: charBurnBonus,
  DAILY_VERSION: DAILY_VERSION,
  DAILY_ASCENSION_POOL: DAILY_ASCENSION_POOL,
  DAILY_CHAR_POOL: DAILY_CHAR_POOL,
  dailyRotation: dailyRotation,
  DAILY_MODS: DAILY_MODS,
  DAILY_MODIFIER_IDS: DAILY_MODIFIER_IDS,
  DAILY_MOD_COUNT: DAILY_MOD_COUNT,
  dailyModifiers: dailyModifiers,
  isDailyModifier: isDailyModifier,
  runDailyModifiers: runDailyModifiers,
  hasDailyModifier: hasDailyModifier,
  applyDailyEncounterMods: applyDailyEncounterMods,
  dateKeyOf: dateKeyOf,
  dailySeed: dailySeed,
  dailyChallenge: dailyChallenge,
  normalizeDaily: normalizeDaily,
  updateDaily: updateDaily,
  CARDS: CARDS,
  PRESETS: PRESETS,
  REWARD_POOL: REWARD_POOL,
  REWARD_WEIGHTS: REWARD_WEIGHTS,
  buildCards: buildCards,
  DECK: DECK,
  getEnemy: getEnemy,
  isPhase2: isPhase2,
  triggerPhase2: triggerPhase2,
  emptyRecords: emptyRecords,
  normalizeRecords: normalizeRecords,
  updateRecords: updateRecords,
  rewardWeights: rewardWeights,
  rollRewards: rollRewards,
  makeRun: makeRun,
  getEncounter: getEncounter,
  runEnemyId: runEnemyId,
  isFinalFloor: isFinalFloor,
  scaleEnemy: scaleEnemy,
  ascensionUnlockWins: ascensionUnlockWins,
  unlockedAscension: unlockedAscension,
  isAscensionUnlocked: isAscensionUnlocked,
  genMap: genMap,
  getMapRowKinds: getMapRowKinds,
  getMapNode: getMapNode,
  getRunMap: getRunMap,
  mapNodeEncounter: mapNodeEncounter,
  mapNodeGold: mapNodeGold,
  reachableMapNodes: reachableMapNodes,
  rollEvent: rollEvent,
  getEventOption: getEventOption,
  canEventOption: canEventOption,
  applyEventOption: applyEventOption,
  normalizeSettings: normalizeSettings,
  UI_SCALES: UI_SCALES,
  THEME_IDS: THEME_IDS,
  FONT_SCALES: FONT_SCALES,
  VISUAL_PRESETS: VISUAL_PRESETS,
  KEY_ACTIONS: KEY_ACTIONS,
  DEFAULT_KEYS: DEFAULT_KEYS,
  normalizeKeys: normalizeKeys,
  normalizeRun: normalizeRun,
  makeSave: makeSave,
  normalizeSave: normalizeSave,
  validateSaveImport: validateSaveImport,
  exportSaveText: exportSaveText,
  restHeal: restHeal,
  addCardToRun: addCardToRun,
  getRelic: getRelic,
  hasRelic: hasRelic,
  addRelicToRun: addRelicToRun,
  relicStartBlock: relicStartBlock,
  relicStartThorns: relicStartThorns,
  relicFirstTurnEnergy: relicFirstTurnEnergy,
  relicExtraDraw: relicExtraDraw,
  relicFirstAttackBonus: relicFirstAttackBonus,
  relicHealOnWin: relicHealOnWin,
  relicPerTurnEnergy: relicPerTurnEnergy,
  relicStartSelfDamage: relicStartSelfDamage,
  relicDrawPenalty: relicDrawPenalty,
  relicStartStrength: relicStartStrength,
  relicNoRestHeal: relicNoRestHeal,
  relicPackBlock: relicPackBlock,
  relicAoeBonus: relicAoeBonus,
  relicHealOnKill: relicHealOnKill,
  relicEnergyBonusForTurn: relicEnergyBonusForTurn,
  relicDrawPenaltyForTurn: relicDrawPenaltyForTurn,
  relicCampHealMult: relicCampHealMult,
  rollRelicDrop: rollRelicDrop,
  rollBossRelicChoices: rollBossRelicChoices,
  getPotion: getPotion,
  addPotionToRun: addPotionToRun,
  rollPotionDrop: rollPotionDrop,
  rollPotionDropWithGuarantee: rollPotionDropWithGuarantee,
  grantPotionBeforeThreat: grantPotionBeforeThreat,
 ELITE_OATH_GIFT: ELITE_OATH_GIFT,
 deckHasGuardBreak: deckHasGuardBreak, needsEliteGuardBreakGift: needsEliteGuardBreakGift,
 applyEliteGuardBreakGift: applyEliteGuardBreakGift, removeTempBattleCards: removeTempBattleCards,
  grantPotionIfEmptyBeforeBoss: grantPotionIfEmptyBeforeBoss,
  nextRowThreat: nextRowThreat,
  usePotion: usePotion,
  goldReward: goldReward,
  addGold: addGold,
  rarityOf: rarityOf,
  rollShop: rollShop,
  shopBuyCard: shopBuyCard,
  shopBuyRelic: shopBuyRelic,
  removeCardFromRun: removeCardFromRun,
  shopRemoveCard: shopRemoveCard,
  campfireHeal: campfireHeal,
  upgradeCard: upgradeCard,
  effectiveCard: effectiveCard,
  upgradeDeckCard: upgradeDeckCard,
  campfireUpgrade: campfireUpgrade,
  mulberry32: mulberry32,
  shuffle: shuffle,
  attackValue: attackValue,
  cardDamage: cardDamage,
  resolveDamage: resolveDamage,
  makeStatus: makeStatus,
  tickBurn: tickBurn,
  thornsOf: thornsOf,
  makeDeck: makeDeck,
  drawCards: drawCards,
  nextIntent: nextIntent,
  decayStatus: decayStatus,
  canPlay: canPlay,
  createState: createState,
  makeEnemyUnit: makeEnemyUnit,
  enemiesOf: enemiesOf,
  aliveEnemies: aliveEnemies,
  isBattleWon: isBattleWon,
  targetEnemy: targetEnemy,
  withSummonIntent: withSummonIntent,
  scaleEncounterEnemies: scaleEncounterEnemies,
  summonEnemy: summonEnemy,
  isGuardUnit: isGuardUnit,
  guardReductionFor: guardReductionFor,
  isGuarded: isGuarded,
  applyGuardReduction: applyGuardReduction,
  linkTagOf: linkTagOf,
  linkAlliesOf: linkAlliesOf,
  linkBonusFor: linkBonusFor,
  mapBattleProfile: mapBattleProfile,
  SCORCH_MAX: SCORCH_MAX, EMBER_SHIELD_MAX: EMBER_SHIELD_MAX, HISTORY_ENDINGS: HISTORY_ENDINGS,
  SIDE_IDS: SIDE_IDS, SIDE_CHOICES: SIDE_CHOICES,
  charStartEmberShield: charStartEmberShield, charStartBurn: charStartBurn, charHealOnWin: charHealOnWin, multiEnemyEntryBonus: multiEnemyEntryBonus, MULTI_ENEMY_ENTRY: MULTI_ENEMY_ENTRY, relicStartEmberShield: relicStartEmberShield, relicHas: relicHas,
  applyScorch: applyScorch, detonateScorch: detonateScorch, tickScorchAll: tickScorchAll, tickScorchUnit: tickScorchUnit,
  addEmberShield: addEmberShield, resolvePlayerDamage: resolvePlayerDamage,
  checkBossPhase: checkBossPhase, scaleIntentCfg: scaleIntentCfg,
  emptyAct3State: emptyAct3State, normalizeAct3State: normalizeAct3State,
  applyAct3Side: applyAct3Side, act3SideDoneCount: act3SideDoneCount,
  canChooseEnding: canChooseEnding, applyEndingChoice: applyEndingChoice,
  memoryCount: memoryCount, hiddenEndingProgress: hiddenEndingProgress, MEMORY_CHOICES: MEMORY_CHOICES,
  applyAct1Mark: applyAct1Mark, act1EnergyBonus: act1EnergyBonus,
  applyVeilChoice: applyVeilChoice,
  deferAct3Side: deferAct3Side, pendingAct3Sides: pendingAct3Sides,
  curatedFirstReward: curatedFirstReward, markFirstRewardDone: markFirstRewardDone, CURATED_FIRST_REWARD: CURATED_FIRST_REWARD,
  normalizeStoryState: normalizeStoryState
 };
});


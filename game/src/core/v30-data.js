/**
 * 烬誓之旅 · v3.0 数据包（UMD，无构建 / 无外链）
 * 第四角色、16 张新卡、6 名新敌（含最终首领三阶段）、4 件遗物、3 瓶药水、8 项成就、潮下遗市与余烬试炼。
 * 浏览器：window.V30_DATA；Node：require('./v30-data.js')。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.V30_DATA = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var KEYWORDS = {
    scorch: { id: 'scorch', name: '灼痕', nameEn: 'Scorch', glyph: '✹', value: 5, desc: '敌方减益，最多 5 层。敌方回合结束时自动引爆：每层造成 2 点无视护甲的余烬伤害，随后清零。', descEn: "Enemy debuff, up to 5 stacks. Auto-detonates at the end of the enemy turn: each stack deals 2 Ember damage that ignores Block, then resets to 0." },
    emberShield: { id: 'emberShield', name: '余烬护盾', nameEn: 'Ember Shield', glyph: '⬡', value: 12, desc: '玩家专属护盾池，上限 12，跨回合保留。受击顺序：护甲 → 余烬护盾 → 生命；归零时击碎，对全体敌人造成 3 点伤害并施加 1 层灼痕（无昼残冕为 2 层）。', descEn: "Player-only shield pool, capped at 12, persists across turns. Damage order: Block → Ember Shield → HP. When it hits 0, it shatters, dealing 3 damage to all enemies and applying 1 Scorch (2 for the Sunless Crown)." },
    detonate: { id: 'detonate', name: '引爆', nameEn: 'Detonate', glyph: '✸', value: 3, desc: '提前消耗目标全部灼痕：每层造成 3 点无视护甲的余烬伤害，并获得 1 点余烬护盾。', descEn: "Consume all Scorch on the target early: each stack deals 3 Ember damage that ignores Block and grants 1 Ember Shield." }
  };

  var CARDS = {
    /* ---- 灰烬行者专属 4 张 ---- */
    shahen: { id: 'shahen', name: '灼痕刻印', nameEn: 'Scorch Sigil', cost: 1, type: 'skill', rarity: 'common', charOnly: 'ash_wanderer', target: 'enemy', tag: '灼痕 / 护盾', scorch: 2, emberShield: 2, hue: 18, glyph: '✥', flavor: '火痕落印，潮声亦被灼穿。', desc: '对 1 名敌人施加 2 层灼痕；获得 2 点余烬护盾。', tagEn: "Scorch / Shield", flavorEn: "The brand burns; even the tide hisses through.", descEn: "Apply 2 Scorch to 1 enemy; gain 2 Ember Shield." },
    yujin_bizhang: { id: 'yujin_bizhang', name: '余烬壁障', nameEn: 'Ember Bulwark', cost: 1, type: 'skill', rarity: 'uncommon', charOnly: 'ash_wanderer', target: 'none', tag: '护盾 / 过牌', emberShield: 6, draw: 1, hue: 20, glyph: '⬢', flavor: '以未熄之烬，筑一堵不退的墙。', desc: '获得 6 点余烬护盾；抽 1 张牌。', tagEn: "Shield / Draw", flavorEn: "Build an unyielding wall from embers that will not die.", descEn: "Gain 6 Ember Shield; draw 1 card." },
    duanchao_yinran: { id: 'duanchao_yinran', name: '断潮引燃', nameEn: 'Tidebreak Ignition', cost: 2, type: 'attack', rarity: 'rare', charOnly: 'ash_wanderer', target: 'enemy', tag: '引爆', dmg: 8, detonate: { target: 'single', perStack: 3, shieldPerStack: 1 }, hue: 12, glyph: '♨', flavor: '潮断之处，旧痕尽燃。', desc: '造成 8 点伤害；引爆目标全部灼痕（每层 3 点余烬伤害并获 1 点余烬护盾）。', tagEn: "Detonate", flavorEn: "Where the tide breaks, old scars burn.", descEn: "Deal 8 damage; detonate all Scorch on the target (3 Ember damage and 1 Ember Shield per stack)." },
    buxi_bilei: { id: 'buxi_bilei', name: '不熄壁垒', nameEn: 'Everburning Wall', cost: 1, type: 'skill', rarity: 'rare', charOnly: 'ash_wanderer', target: 'none', tag: '护盾 / 灼痕', emberShield: 6, up: { emberShield: 8 }, scorchAll: 1, hue: 16, glyph: '⛨', flavor: '墙内余火不熄，墙外潮声成灰。', desc: '获得 6 点余烬护盾；对所有敌人施加 1 层灼痕。', tagEn: "Shield / Scorch", flavorEn: "Within the wall, embers never die; beyond it, the tide turns to ash.", descEn: "Gain 6 Ember Shield; apply 1 Scorch to all enemies." },
    /* ---- 通用 12 张 ---- */
    shihuo_qiang: { id: 'shihuo_qiang', name: '誓火长枪', nameEn: 'Oathfire Lance', cost: 1, type: 'attack', rarity: 'common', target: 'enemy', tag: '护盾联动', dmg: 6, bonusIfShield: 3, hue: 30, glyph: '🗡', flavor: '枪尖燃着未说出口的誓言。', desc: '造成 6 点伤害；若你有余烬护盾，额外造成 3 点伤害。', tagEn: "Shield Synergy", flavorEn: "An oath unspoken burns at the spear's tip.", descEn: "Deal 6 damage; if you have Ember Shield, deal 3 extra damage." },
    huichao_hufu: { id: 'huichao_hufu', name: '灰潮护符', nameEn: 'Ash Tide Charm', cost: 1, type: 'skill', rarity: 'common', target: 'none', tag: '护盾', block: 4, emberShield: 3, hue: 190, glyph: '◈', flavor: '潮水退去，护符仍有余温。', desc: '获得 4 点护甲；获得 3 点余烬护盾。', tagEn: "Shield", flavorEn: "When the tide recedes, the charm still holds warmth.", descEn: "Gain 4 Block; gain 3 Ember Shield." },
    chaoluo_zhan: { id: 'chaoluo_zhan', name: '潮落斩', nameEn: 'Ebb Slash', cost: 2, type: 'attack', rarity: 'uncommon', target: 'enemy', tag: '灼痕联动', dmg: 10, bonusIfTargetScorch: 4, hue: 195, glyph: '⚔', flavor: '潮落之时，焦痕毕现。', desc: '造成 10 点伤害；若目标有灼痕，额外造成 4 点伤害。', tagEn: "Scorch Synergy", flavorEn: "As the tide falls, the scorched marks show clear.", descEn: "Deal 10 damage; if the target has Scorch, deal 4 extra damage." },
    wangzuo_yuwen: { id: 'wangzuo_yuwen', name: '王座余温', nameEn: 'Throne Warmth', cost: 1, type: 'skill', rarity: 'uncommon', target: 'none', tag: '灼痕联动 / 过牌', block: 5, drawIfAnyScorch: 1, scorchToScorched: 2, hue: 40, glyph: '♛', flavor: '残座尚温，像有人刚刚起身。', desc: '获得 5 点护甲；若任一敌人有灼痕，抽 1 张牌并对该敌人施加 2 层灼痕。', tagEn: "Scorch Synergy / Draw", flavorEn: "The empty seat is still warm, as if someone just rose.", descEn: "Gain 5 Block; if any enemy has Scorch, draw 1 card and apply 2 Scorch to that enemy." },
    nichaobu: { id: 'nichaobu', name: '逆潮步', nameEn: 'Countertide Step', cost: 1, type: 'skill', rarity: 'common', target: 'none', tag: '护盾', block: 4, emberShield: 4, hue: 185, glyph: '≈', flavor: '逆着潮声迈步，才不会被吞没。', desc: '获得 4 点护甲；获得 4 点余烬护盾。', tagEn: "Shield", flavorEn: "Step against the tide, or be swallowed by it.", descEn: "Gain 4 Block; gain 4 Ember Shield." },
    shiyue_huixiang: { id: 'shiyue_huixiang', name: '誓约回响', nameEn: 'Echo of Oaths', cost: 1, type: 'skill', rarity: 'uncommon', target: 'none', tag: '护盾联动', block: 4, emberShieldIfAttackPlayed: 4, drawIfAttackPlayed: 1, hue: 45, glyph: '✺', flavor: '说出口的誓，会在灰里回响。', desc: '获得 4 点护甲；若本回合此前已打出攻击牌，获得 4 点余烬护盾并抽 1 张牌。', tagEn: "Shield Synergy", flavorEn: "An oath spoken aloud echoes even in the ash.", descEn: "Gain 4 Block; if an Attack was played earlier this turn, gain 4 Ember Shield and draw 1 card." },
    huijin_xiji: { id: 'huijin_xiji', name: '灰烬献祭', nameEn: 'Ash Offering', cost: 0, type: 'skill', rarity: 'uncommon', target: 'none', tag: '消耗 / 献祭', selfHpLoss: 3, up: { selfHpLoss: 2 }, energy: 2, exhaust: true, hue: 15, glyph: '🕯', flavor: '以三滴血，换一瞬火。', desc: '失去 3 点生命（不致死）；获得 2 点能量；消耗。', tagEn: "Exhaust / Offering", flavorEn: "Three drops of blood for one instant of fire.", descEn: "Lose 3 HP (cannot kill you); gain 2 Energy; Exhaust." },
    bumie_yuhuo: { id: 'bumie_yuhuo', name: '不灭余火', nameEn: 'Undying Embers', cost: 2, type: 'attack', rarity: 'rare', target: 'enemy', tag: '击杀 / 护盾', dmg: 14, killEmberShield: 6, killDraw: 1, hue: 22, glyph: '🔥', flavor: '火不灭，只是换了一双手。', desc: '造成 14 点伤害；若击杀目标，获得 6 点余烬护盾并抽 1 张牌。', tagEn: "Kill / Shield", flavorEn: "Fire does not die; it only changes hands.", descEn: "Deal 14 damage; if this kills the target, gain 6 Ember Shield and draw 1 card." },
    canwang_caijue: { id: 'canwang_caijue', name: '残王裁决', nameEn: 'Broken King\'s Verdict', cost: 3, type: 'attack', rarity: 'rare', target: 'enemy', tag: '灼痕 / 消耗', dmg: 20, scorchAll: 2, exhaust: true, hue: 350, glyph: '⚖', flavor: '王座空了，裁决仍在。', desc: '造成 20 点伤害；对所有敌人施加 2 层灼痕；消耗。', tagEn: "Scorch / Exhaust", flavorEn: "The throne is empty; the verdict remains.", descEn: "Deal 20 damage; apply 2 Scorch to all enemies; Exhaust." },
    chaoxia_diyu: { id: 'chaoxia_diyu', name: '潮下低语', nameEn: 'Whispers Beneath', cost: 0, type: 'skill', rarity: 'common', target: 'none', tag: '虚弱 / 护盾', weakAll: 1, emberShield: 2, up: { emberShield: 3 }, hue: 200, glyph: '🌀', flavor: '潮下有人念着你的名字。', desc: '对所有敌人施加 1 层虚弱；获得 2 点余烬护盾。', tagEn: "Weak / Shield", flavorEn: "Someone beneath the tide whispers your name.", descEn: "Apply 1 Weak to all enemies; gain 2 Ember Shield." },
    poye_zhiren: { id: 'poye_zhiren', name: '破夜之刃', nameEn: 'Nightbreaker Blade', cost: 1, type: 'attack', rarity: 'uncommon', target: 'enemy', tag: '破誓 / 灼痕联动', dmg: 7, pierceGuard: true, bonusIfTargetScorch: 3, hue: 50, glyph: '✦', flavor: '剑为生者而出，不为旧誓而鸣。', desc: '造成 7 点伤害；无视守护减伤；若目标有灼痕，额外造成 3 点伤害。', tagEn: "Oathbreak / Scorch Synergy", flavorEn: "A blade drawn for the living, not ringing for old oaths.", descEn: "Deal 7 damage; ignore Guard reduction; if the target has Scorch, deal 3 extra damage." },
    zhongshi_bilei: { id: 'zhongshi_bilei', name: '终誓壁垒', nameEn: 'Final Oath Bulwark', cost: 2, type: 'skill', rarity: 'rare', target: 'none', tag: '防护', block: 12, emberShield: 4, hue: 210, glyph: '🛡', flavor: '最后一道墙，立在归途之前。', desc: '获得 12 点护甲；获得 4 点余烬护盾。', tagEn: "Defense", flavorEn: "The last wall stands before the road home.", descEn: "Gain 12 Block; gain 4 Ember Shield." }
  };

  var ASH_DECK = [
    'zhanhun', 'zhanhun', 'zhanhun',
    'yujin', 'yujin',
    'heiyao', 'heiyao', 'heiyao',
    'lingquan', 'linghun', 'linghun',
    'shahen', 'shahen', 'shahen', 'shahen',
    'yujin_bizhang', 'yujin_bizhang', 'yujin_bizhang',
    'shihuo_qiang', 'shihuo_qiang',
    'huichao_hufu', 'huichao_hufu',
    'chaoxia_diyu', 'duanchao_yinran'
  ];

  var CHARACTERS = {
    ash_wanderer: {
      id: 'ash_wanderer', name: '灰烬行者', nameEn: 'Ash Wanderer', short: '灰烬行者', shortEn: 'Ash Wanderer',
      glyph: '✹', accent: '#4fa8b8', portrait: 'assets/ash_wanderer.png', img: 'assets/ash_wanderer.png',
      maxHp: 70, deck: ASH_DECK, passive: { startEmberShield: 4 }, unlock: 'prologue.done',
      desc: '余烬护盾流：战斗开始获得 4 点余烬护盾；以灼痕与引爆周旋，在护盾碎裂时反震全场',
      descEn: 'Ember Shield: start each battle with 4 Ember Shield; weave Scorch and Detonate, and shatter your shield to strike all foes'
    }
  };

  /* 敌人意图统一用 steps：支持 attack / block / weak / heal / summon / blockAlly，及 alsoWeak / alsoVuln / hits / clearScorch / once 等扩展字段 */
  var ENEMIES = {
    tidehusk: {
      id: 'tidehusk', name: '灰潮溺者', nameEn: 'Tide Husk', tier: '普通', tierEn: 'Normal', maxHp: 56,
      portrait: 'assets/enemies/tidehusk.png', passive: null, phase2: null,
      intent: {
        meta: { attack: { name: '潮噬', nameEn: 'Tidebite' }, block: { name: '沉誓', nameEn: 'Sunken Oath' }, weak: { name: '拽入深潮', nameEn: 'Drag into the Deep' } },
        steps: [
          { type: 'attack', name: '潮噬', nameEn: 'Tidebite', value: 9 },
          { type: 'block', name: '沉誓', nameEn: 'Sunken Oath', value: 6 },
          { type: 'attack', name: '拽入深潮', nameEn: 'Drag into the Deep', value: 5, alsoWeak: 1 }
        ]
      }
    },
    oathwing: {
      id: 'oathwing', name: '誓翼哨兵', nameEn: 'Oathwing Sentinel', tier: '普通', tierEn: 'Normal', maxHp: 64,
      portrait: 'assets/enemies/oathwing.png', passive: null, phase2: null,
      intent: {
        meta: { attack: { name: '俯冲', nameEn: 'Dive' }, block: { name: '羽盾', nameEn: 'Feather Shield' }, vulnerable: { name: '灼羽', nameEn: 'Scorch Feather' } },
        steps: [
          { type: 'attack', name: '俯冲', nameEn: 'Dive', value: 11 },
          { type: 'block', name: '羽盾', nameEn: 'Feather Shield', value: 8 },
          { type: 'attack', name: '灼羽', nameEn: 'Scorch Feather', value: 7, alsoVuln: 1 }
        ]
      }
    },
    namescribe: {
      id: 'namescribe', name: '焚名书吏', nameEn: 'Namescribe', tier: '精英', tierEn: 'Elite', maxHp: 104,
      portrait: 'assets/enemies/namescribe.png', passive: null, phase2: null,
      intent: {
        meta: { attack: { name: '墨刃', nameEn: 'Ink Blade' }, block: { name: '焚名', nameEn: 'Nameburn' }, weak: { name: '删忆', nameEn: 'Memory Erase' } },
        steps: [
          { type: 'attack', name: '墨刃', nameEn: 'Ink Blade', value: 13 },
          { type: 'block', name: '焚名', nameEn: 'Nameburn', value: 10, clearScorch: true },
          { type: 'attack', name: '删忆', nameEn: 'Memory Erase', value: 9, alsoWeak: 2 }
        ]
      }
    },
    tidepriest: {
      id: 'tidepriest', name: '逆潮祭司', nameEn: 'Tidepriest', tier: '精英', tierEn: 'Elite', maxHp: 112,
      portrait: 'assets/enemies/tidepriest.png', passive: null, phase2: null,
      intent: {
        meta: { attack: { name: '潮葬', nameEn: 'Tide Burial' }, heal: { name: '逆潮祷', nameEn: 'Countertide Prayer' }, summon: { name: '唤潮', nameEn: 'Call Tide' } },
        steps: [
          { type: 'heal', name: '逆潮祷', nameEn: 'Countertide Prayer', value: 10, block: 6 },
          { type: 'attack', name: '潮葬', nameEn: 'Tide Burial', value: 16 },
          { type: 'summon', name: '唤潮', nameEn: 'Call Tide', count: 1, summonId: 'tidehusk', maxMinions: 2, maxSummons: 2, hpMult: 1, atkBonus: 0 },
          { type: 'attack', name: '潮葬', nameEn: 'Tide Burial', value: 16 }
        ]
      }
    },
    oathshade: {
      id: 'oathshade', name: '誓影', nameEn: 'Oathshade', tier: '随从', tierEn: 'Minion', maxHp: 30,
      portrait: 'assets/enemies/oathshade.png', passive: null, phase2: null,
      intent: {
        meta: { attack: { name: '誓刃', nameEn: 'Oathblade' }, blockAlly: { name: '影护', nameEn: 'Shade Guard' } },
        steps: [
          { type: 'attack', name: '誓刃', nameEn: 'Oathblade', value: 7 },
          { type: 'blockAlly', name: '影护', nameEn: 'Shade Guard', value: 5 }
        ]
      }
    },
    noctking: {
      id: 'noctking', name: '无昼之王·奥瑞克', nameEn: 'Aureck, the Sunless King', tier: '首领', tierEn: 'Boss', maxHp: 260,
      portrait: 'assets/enemies/noctking_p1.png', passive: null,
      phase2: { name: '无昼狂怒', nameEn: 'Sunless Rage', text: '狂怒：获得 3 层力量，获得 2 层荆棘', textEn: 'Enrage: gain 3 Strength and 2 Thorns', strength: 3, thorns: 2 },
      phases: [
        {
          id: 1, name: '残王', nameEn: 'The Broken King', threshold: 1.0, bgmStyle: 'tide',
          portrait: 'assets/enemies/noctking_p1.png',
          intents: {
            meta: { attack: { name: '王座之刃', nameEn: 'Throne Blade' }, block: { name: '誓铠', nameEn: 'Oath Armor' }, weak: { name: '焚名敕令', nameEn: 'Nameburn Edict' } },
            steps: [
              { type: 'attack', name: '王座之刃', nameEn: 'Throne Blade', value: 18 },
              { type: 'block', name: '誓铠', nameEn: 'Oath Armor', value: 14 },
              { type: 'attack', name: '王座之刃', nameEn: 'Throne Blade', value: 18 },
              { type: 'weak', name: '焚名敕令', nameEn: 'Nameburn Edict', value: 2 }
            ]
          }
        },
        {
          id: 2, name: '逆日', nameEn: 'The Reversed Sun', threshold: 0.66, bgmStyle: 'noct', portrait: 'assets/enemies/noctking_p2.png',
          intents: {
            meta: { attack: { name: '逆日斩', nameEn: 'Reversed Sun Slash' }, block: { name: '蚀光帷幕', nameEn: 'Eclipse Veil' }, summon: { name: '召影', nameEn: 'Call Shades' }, weak: { name: '无昼低语', nameEn: 'Sunless Whisper' } },
            steps: [
              { type: 'attack', name: '逆日斩', nameEn: 'Reversed Sun Slash', value: 22 },
              { type: 'block', name: '蚀光帷幕', nameEn: 'Eclipse Veil', value: 16, alsoStrength: 1 },
              { type: 'summon', name: '召影', nameEn: 'Call Shades', count: 2, summonId: 'oathshade', maxMinions: 2, once: true, hpMult: 1, atkBonus: 0 },
              { type: 'weak', name: '无昼低语', nameEn: 'Sunless Whisper', value: 2, alsoVuln: 1 }
            ]
          }
        },
        {
          id: 3, name: '无昼', nameEn: 'The Sunless', threshold: 0.33, portrait: 'assets/enemies/noctking_p3.png',
          intents: {
            meta: { attack: { name: '终焉裁决', nameEn: 'Final Verdict' }, block: { name: '空王座', nameEn: 'Empty Throne' }, weak: { name: '吞名', nameEn: 'Swallow Names' } },
            steps: [
              { type: 'attack', name: '终焉裁决', nameEn: 'Final Verdict', value: 9, hits: 3 },
              { type: 'block', name: '空王座', nameEn: 'Empty Throne', value: 18, clearScorch: true },
              { type: 'attack', name: '吞名', nameEn: 'Swallow Names', value: 24, alsoWeak: 1 }
            ]
          }
        }
      ],
      intent: null
    }
  };
  ENEMIES.noctking.intent = ENEMIES.noctking.phases[0].intents;

  var RELICS = {
    tide_hourglass: { id: 'tide_hourglass', name: '潮汐沙漏', nameEn: 'Tidal Hourglass', glyph: '⏳', desc: '每回合第一次引爆灼痕时，抽 1 张牌。', descEn: 'The first time you Detonate each turn, draw 1 card.' },
    nameburn_ring: { id: 'nameburn_ring', name: '焚名者之戒', nameEn: 'Nameburner\'s Ring', glyph: '💍', desc: '敌人死亡时，将其剩余灼痕层数转移给随机存活敌人（上限 5）。', descEn: 'When an enemy dies, transfer its remaining Scorch (up to 5) to a random living enemy.' },
    ember_compass: { id: 'ember_compass', name: '余烬罗盘', nameEn: 'Ember Compass', glyph: '🧭', startEmberShield: 2, desc: '每场战斗开始获得 2 点余烬护盾。', descEn: 'Start each battle with 2 Ember Shield.' }
  };
  var BOSS_RELICS = {
    sunless_crown: { id: 'sunless_crown', name: '无昼残冕', nameEn: 'Sunless Crown', glyph: '👑', boss: true, desc: '余烬护盾击碎时，额外对所有敌人施加 1 层灼痕（共 2 层）。', descEn: 'When Ember Shield shatters, apply 1 extra Scorch to all enemies (2 total).' }
  };

  var POTIONS = {
    scorch_flask: { id: 'scorch_flask', name: '灼痕药剂', nameEn: 'Scorch Flask', glyph: '☄', effect: 'scorch_all', value: 2, desc: '对所有敌人施加 2 层灼痕。', descEn: 'Apply 2 Scorch to all enemies.' },
    tide_brew: { id: 'tide_brew', name: '潮息药剂', nameEn: 'Tide Brew', glyph: '🌊', effect: 'ember_shield', value: 8, desc: '获得 8 点余烬护盾。', descEn: 'Gain 8 Ember Shield.' },
    eclipse_tonic: { id: 'eclipse_tonic', name: '破夜药剂', nameEn: 'Eclipse Tonic', glyph: '🌘', effect: 'vuln_all', value: 2, desc: '对所有敌人施加 2 层易伤。', descEn: 'Apply 2 Vulnerable to all enemies.' }
  };

  var ACHIEVEMENTS = {
    act3_clear: { id: 'act3_clear', name: '烬海终章', desc: '击败无昼之王，通关第三幕', nameEn: "Ember Shore Finale", descEn: "Defeat the Sunless King and clear Act III", glyph: '🌅', cat: 'combat', target: 1 },
    scorch_5: { id: 'scorch_5', name: '五痕俱燃', desc: '单次引爆 5 层灼痕', nameEn: "Five Scorches Ablaze", descEn: "Detonate 5 Scorch stacks in a single hit", glyph: '✹', cat: 'combat', target: 1 },
    ember_12: { id: 'ember_12', name: '不熄晶壁', desc: '单场战斗中余烬护盾达到 12 点', nameEn: "Unquenchable Bulwark", descEn: "Reach 12 Ember Shield in a single battle", glyph: '⬡', cat: 'build', target: 1 },
    all_four_win: { id: 'all_four_win', name: '四相归一', desc: '使用四名角色各通关至少一次', nameEn: "Four Aspects United", descEn: "Clear the game with all four characters at least once", glyph: '🌗', cat: 'collect', target: 4 },
    side_all: { id: 'side_all', name: '四誓俱全', desc: '单局完成全部四条角色支线', nameEn: "All Four Oaths", descEn: "Complete all four character side stories in one run", glyph: '📖', cat: 'collect', target: 4 },
    ending_seeker: { id: 'ending_seeker', name: '终局见证者', desc: '解锁任意 3 个结局', nameEn: "Witness of Endings", descEn: "Unlock any 3 endings", glyph: '🕯', cat: 'collect', target: 3 },
    asc5_act3: { id: 'asc5_act3', name: '终局传说', desc: '在进阶 5 击败无昼之王', nameEn: "Endgame Legend", descEn: "Defeat the Sunless King at Ascension 5", glyph: '👑', cat: 'challenge', target: 1 },
    true_shore: { id: 'true_shore', name: '彼岸无王', desc: '达成隐藏结局「彼岸无王」', nameEn: "A Shore Without Kings", descEn: "Reach the hidden ending \"A Shore Without Kings\"", hintEn: "Complete all four side stories and remember the prologue promise", glyph: '🕊', cat: 'challenge', hidden: true, hint: '集齐四条支线，并在序章记住约定', target: 1 }
  };

  var EVENTS = {
    tide_market: {
      id: 'tide_market', name: '潮 下 遗 市', nameEn: 'Market Beneath the Tide', glyph: '🌊',
      text: '退潮后的礁石间挤满无名摊贩，他们只收金币与寿命，不问你从哪来。', textEn: 'When the tide recedes, nameless vendors crowd the rocks. They take only gold and years, and never ask where you came from.',
      options: [
        { id: 'buy_potion', label: '支付 25 金币', labelEn: 'Pay 25 gold', note: '获得 1 瓶随机第三幕药水（药水栏已满则退回 15 金币）', noteEn: 'Gain 1 random Act III potion (refunds 15 gold if potion slots are full)', effect: 'v30_potion', goldCost: 25 },
        { id: 'pay_life', label: '失去 5 点最大生命', labelEn: 'Lose 5 Max HP', note: '获得 1 件未拥有的普通遗物（最大生命最低保留 10）', noteEn: 'Gain an unowned common relic (Max HP cannot drop below 10)', effect: 'v30_relic_maxhp', maxHpCost: 5 },
        { id: 'leave', label: '离开', labelEn: 'Leave', note: '不交易，也不留下名字', noteEn: 'No deal, and no name left behind', effect: 'none' }
      ]
    }
  };

  var TRIAL = {
    id: 'trial_ash_trial', order: 5, group: 'hard', diff: '进阶', diffEn: 'Advanced', diffKey: 'hard',
    glyph: '✹', name: '余烬试炼', nameEn: 'Ember Trial',
    subtitle: '灰烬行者独行潮下，以余烬护盾与灼痕连闯两战。', subtitleEn: 'The Ash Wanderer braves the tide alone with Ember Shield and Scorch.',
    charId: 'ash_wanderer', seed: 250505, hp: 0, heal: 6,
    mods: ['fixed_char', 'no_potions', 'opening_blessing', 'heal_6'],
    battles: [
      { enemyId: 'tidehusk', hpMult: 1, atkBonus: 0, kind: 'normal' },
      { enemyId: 'namescribe', hpMult: 1, atkBonus: 0, kind: 'elite' }
    ]
  };

  var ACT3 = {
    chapter: 3,
    name: '第三幕·烬海彼岸', nameEn: 'Act III · The Ember Shore',
    // v3.1 重排：ST-03 提前到第 4 层入口（row 3），ST-04 仍在第 6 层入口（row 5）
    sideStoryAtRow: { 1: 'vera', 2: 'knight', 3: 'morn', 5: 'wanderer' },
    eventPool: ['ember_shrine', 'gamble_chest', 'blood_altar', 'healing_spring', 'tide_market']
  };

  /* v3.1 P1-04④：第 3 层精英前破甲 / 破誓保底事件 */
  var ELITE_OATH_GIFT = {
    id: 'elite_oath_gift', glyph: '⚒',
    name: '战前 · 石缝里的旧誓', nameEn: 'Before the Battle · Oaths in the Cracks',
    text: '第 3 层的精英守门人披着「守护」与「荆棘」。你的牌组里没有破甲或破誓的手段——石缝里插着两柄旧誓之刃，还有一截只能借这一晚的断刃。',
    textEn: 'The Floor 3 elite gatekeeper wears Guard and Thorns. Your deck has no way to break armor or oaths — old oath-blades wait in the stone, and one broken edge can be borrowed for a single night.',
    options: [
      { id: 'keep_poying', label: '收下「破甲重刺」', labelEn: 'Take Armor Sunder', note: '永久加入牌组：1 费造成 6 伤害并先击碎 4 点护甲', noteEn: 'Permanent: 1-cost attack for 6 damage; first shatter 4 Block' },
      { id: 'keep_duanshi', label: '收下「断誓斩」', labelEn: 'Take Oathbreak Slash', note: '永久加入牌组：1 费造成 7 伤害并破誓（无视守护减伤）', noteEn: 'Permanent: 1-cost attack for 7 damage; ignores Guard reduction' },
      { id: 'temp_poying', label: '只借「破甲重刺」', labelEn: 'Borrow Armor Sunder', note: '仅本场战斗临时加入牌组，战斗胜利后移除', noteEn: 'Temporary: added only for this battle and removed after victory' }
    ]
  };

  return {
    VERSION: '3.2.1', KEYWORDS: KEYWORDS, CARDS: CARDS, ASH_DECK: ASH_DECK, CHARACTERS: CHARACTERS,
    ENEMIES: ENEMIES, RELICS: RELICS, BOSS_RELICS: BOSS_RELICS, POTIONS: POTIONS,
    ACHIEVEMENTS: ACHIEVEMENTS, EVENTS: EVENTS, TRIAL: TRIAL, ACT3: ACT3, ELITE_OATH_GIFT: ELITE_OATH_GIFT
  };
});
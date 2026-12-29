/**
 * 烬誓之旅 · 流程脚本 2/3：单局流程、战斗结算、地图、商店、篝火、奇遇、奖励、结算与 UI 初始化
 * v2.1 从 index.html 内联主脚本拆出（经典脚本，file:// 可运行）；依赖 meta.js 的全局绑定。
 */
/* ---------- 单局流程：标题选难度 → 分支地图选节点 → 战斗 / 商店 / 篝火 / 奇遇 → 下一站 → 首领结算 ---------- */
/**
 * 开始新一局。opts.autoBattle=true（调试钩子 / 兼容旧测试）：直接进入起点战斗；
 * 缺省（标题界面开始）：打开分支地图，让玩家点击起点节点出发。
 */
function startRun(seed, ascension, opts) {
  const s = seed == null ? ((Date.now() % 90000) + 1) : seed;
  const asc = ascension == null ? 0 : clamp(ascension | 0, 0, RULES.ASCENSION_MAX);
  const o = opts || {};
  const charId = o.charId && RULES.CHARACTERS[o.charId] ? o.charId : 'knight';
  Run = RULES.makeRun(s, charId, asc);
  Run.startedAt = Date.now();   // v2.3：历史对局用时统计
  Run.picks = [];              // v2.3：本局选牌倾向（奖励 / 商店购入）
  // v3.1：余烬残忆装载（起始备选牌 / 启程药水 / 守誓者的祝福）；每日挑战固定配置，不吃装载
  if (!o.dailyDate && window.EmberRules) {
    try {
      const ld = window.EmberRules.loadout(window.EmberRules.loadState(), charId);
      if (ld.starter || ld.blessing || ld.potion) {
        const applied = window.EmberRules.applyLoadout(Run, ld, Math.random);
        Run.loadoutNote = applied;
      }
    } catch (e) { /* 装载失败不影响开局 */ }
  }
  if (window.V24) window.V24.beginRun(Run);
  if (o.dailyDate) Run.daily = o.dailyDate;
  pendingBossRelics = null; pendingPotion = null; pendingRelic = null; pendingActAdvance = false;
  if (typeof v21ScreenTransition === 'function') v21ScreenTransition('map');
  hideTitleScreen();
  hideSavePrompt();
  if (o.autoBattle) {
    const map = RULES.getRunMap(Run);
    const startNode = RULES.getMapNode(map, map.startId);
    Run.mapPos = startNode.id;
    Run.floor = startNode.row;
    startBattleFromRun(RULES.mapNodeEncounter(startNode));
    return;
  }
  const afterIntro = function () {
    openMap();
    // v3.1：装载提示（起始备选牌 / 启程药水 / 守誓者的祝福）
    if (Run && Run.loadoutNote && window.V27 && typeof window.V27.showToast === 'function') {
      let msg = '';
      if (window.V30 && typeof window.V30.loadoutToast === 'function') { try { msg = window.V30.loadoutToast(Run.loadoutNote); } catch (e) { msg = ''; } }
      if (msg) { try { window.V27.showToast(msg, 'locked', false); } catch (e) { /* 忽略 */ } }
    }
    // v1.4 P3-5：首次从标题开局自动弹一次新手引导（E2E 可直接点掉 / 跳过）
    if (o.showTutorial !== false && !tutorialSeen()) openTutorial(true);
  };
  // v3.1：第一幕开场引子 S0（无火祭坛 + 钟楼下的约定）
  if (v31() && o.skipStory !== true) { playBeat('a1_s0', afterIntro); return; }
  afterIntro();
}

function startBattleFromRun(encounter) {
  if (!Run) return;
  const map = RULES.getRunMap(Run);
  const node = Run.mapPos ? RULES.getMapNode(map, Run.mapPos) : null;
  let enc = encounter;
  if (!enc) {
    if (node && node.enemyId) enc = RULES.mapNodeEncounter(node);
    else enc = RULES.mapNodeEncounter(RULES.getMapNode(map, map.startId));
  }
  const battleSeed = (Run.seed + 7919 * (Run.floor + 1) + 104729 * (RULES.runChapter(Run) - 1)) >>> 0;
  if (typeof v21ScreenTransition === 'function') v21ScreenTransition('battle');
  newBattle({ seed: battleSeed, enemyId: enc.enemyId, run: Run, ascension: Run.ascension || 0, encounter: enc });
  saveRun();   // v1.2 P4-2：每场战斗开始自动存档（续局从本场开头重开）
}

/* =========================================================
   v3.1 剧情节拍接入（V31Story）：节点入口 / 战后 / 幕间 / 剧情战
   ========================================================= */
function v31() {
  if (typeof window === 'undefined' || !window.V31Story) return null;
  if (storyOff()) return null;
  return window.V31Story;
}
/** v3.1：自动化环境（E2E 注入 #e2e-out）或显式开关时跳过剧情节拍 */
function storyOff() {
  if (typeof window === 'undefined') return true;
  if (window.__CB_STORY_FORCE__ === true) return false;   // v3.1 专项 E2E 强制开启剧情
  if (window.__CB_NO_STORY__ === true) return true;
  try { return !!document.getElementById('e2e-out'); } catch (e) { return false; }
}
function playBeat(beatId, done, opts) {
  const s = v31();
  if (!s || !Run) { if (done) done({ skipped: true }); return false; }
  return s.play(beatId, Run, Object.assign({ done: done || function () {} }, opts || {}));
}
/** 砸门后的守门怨灵战：胜利后额外 1 件遗物，然后回到原节点 */
function startGateWraithBattle(node) {
  if (!Run) return;
  Run.storyBattle = { kind: 'gate_wraith', nodeId: node ? node.id : '' };
  closeMap();
  startBattleFromRun({ enemyId: 'wraith', kind: 'battle', row: 4, hpMult: 1.25, atkBonus: 1 });
}
/** 节点入口剧情：返回 true 表示已接管流程 */
function enterNodeStory(node) {
  const s = v31();
  if (!s || !Run || !node) return false;
  const ch = RULES.runChapter(Run);
  const row = node.row | 0;
  const needGateBattle = function () {
    return ch === 1 && Run.act1Mark === 'break' && !(Run.story && Run.story.gateBattleDone) && row >= 4;
  };
  const cont = function () {
    if (needGateBattle()) { startGateWraithBattle(node); return; }
    enterMapNode(node, true, true);
  };
  if (needGateBattle()) { startGateWraithBattle(node); return true; }
  let beat = null;
  if (ch === 1) {
    if (node.kind === 'boss') beat = 'a1_s6_pre';
    else if (node.enemyId && row === 0) beat = 'a1_s1';
    else if (node.kind === 'elite' && node.enemyId === 'guard') beat = 'a1_s4_pre';
    else if (node.kind === 'camp') beat = 'a1_s3';
    else if (row >= 4) beat = 'a1_s5';
  } else if (ch === 2) {
    if (node.kind === 'boss') beat = 'a2_s5_pre';
    else if (node.enemyId === 'veil_bound') beat = 'a2_s4_pre';
    else if (row === 0) beat = 'a2_s2';
    else if (row === 1) beat = 'a2_s3';
  } else if (ch === 3) {
    if (node.kind === 'boss') beat = 'a3_preboss';
  }
  if (!beat) return false;
  closeMap();
  if (beat === 'a2_s3') { s.playBanquet(Run, { done: cont }); return true; }
  playBeat(beat, cont);
  return true;
}
/** 战后剧情：按章节 / 敌人播放，返回后继续奖励流程 */
function runPostBattleStory(next) {
  const s = v31();
  if (!s || !Run || Run.storyBattle) { next(); return; }
  const ch = RULES.runChapter(Run);
  const map = RULES.getRunMap(Run);
  const node = Run.mapPos ? RULES.getMapNode(map, Run.mapPos) : null;
  const enemyId = (S && S.enemyId) ? S.enemyId : '';
  let beat = null;
  if (ch === 1) {
    if (node && node.kind === 'boss') beat = 'a1_s6_post';
    else if (enemyId === 'guard') beat = 'a1_s4_post';
    else if ((Run.battlesWon | 0) === 1) beat = 'a1_s2';
  } else if (ch === 2) {
    if (node && node.kind === 'boss') beat = 'a2_s5_post';
    else if (enemyId === 'veil_bound') beat = 'a2_s4_post';
  }
  if (!beat) { next(); return; }
  playBeat(beat, function () {
    // v3.3.1 BUG-15：playAfter 第 4 参为 opts 对象（读取 opts.done），不能直接传 next 函数
    if (beat === 'a1_s6_post') { s.playAfter('a1_s6_post', null, Run, { done: next }); return; }
    if (beat === 'a2_s4_post') { s.playAfter('a2_s4_post', Run.veilChoice, Run, { done: next }); return; }
    next();
  });
}

/* =========================================================
   2.6 v1.3 P3-1：分支地图导航（替换线性三战 + 岔路弹层）
   ========================================================= */
function openMap() {
  if (!Run) return false;
  closeShop(); closeCamp(); closeEvent(); closePicker(); closeBossRelicPick();
  UI.hideReward();
  hideTitleScreen();
  mapOpen = true;
  routeOpen = false;
  const map = RULES.getRunMap(Run);
  const reach = RULES.reachableMapNodes(map, Run);
  UI.renderMap(map, Run, reach.map((n) => n.id));
  $('mapView').classList.add('show');
  saveRun();   // 地图待选节点也存档（此时 mapPos 已完成，记录在 mapPath）
  return true;
}
function closeMap() {
  mapOpen = false;
  routeOpen = false;
  const el = $('mapView');
  if (el) el.classList.remove('show');
}
/** 点击地图上可达节点：设当前节点 → 战斗直接开打；商店/篝火/奇遇进对应弹层（进入即存） */
function selectMapNode(nodeId) {
  if (!mapOpen || !Run) return false;
  if (tutorialOpen) closeTutorial(true);
  const map = RULES.getRunMap(Run);
  const reach = RULES.reachableMapNodes(map, Run);
  const node = reach.find((n) => n.id === nodeId);
  if (!node) return false;
  closeMap();
  Run.mapPos = node.id;
  Run.floor = node.row;
  enterMapNode(node, false);
  return true;
}
function enterMapNode(node, fromSave, skipStory) {
  if (!node || !Run) return;
  const v30s = (typeof window !== 'undefined' && window.V30Story) ? window.V30Story : null;
  if (!skipStory) {
    // v3.1：第一 / 二 / 三幕节点入口节拍（含第三幕首领前短旁白）
    if (enterNodeStory(node)) return;
    // v3.0/v3.1 第三幕：层入口支线（row 1/2/3/5，可「稍后再听」）与第 1 层登陆叙事；完成后续局重进不重复
    if (v30s && RULES.runChapter(Run) === 3) {
      const sideId = v30s.sideAtRow ? v30s.sideAtRow(node.row) : null;
      if (sideId && (!Run.act3 || !Run.act3.side || !Run.act3.side[sideId]) && typeof v30s.openSide === 'function') {
        closeMap();
        const started = v30s.openSide(sideId, Run, () => { saveRun(); enterMapNode(node, true, true); });
        if (started) return;
      }
      // v3.1：已「稍后再听」的支线在后续节点再次询问（每节点最多一条）
      const pending = RULES.pendingAct3Sides ? RULES.pendingAct3Sides(Run) : [];
      if (pending.length && typeof v30s.openSide === 'function') {
        closeMap();
        const started = v30s.openSide(pending[0], Run, () => { saveRun(); enterMapNode(node, true, true); });
        if (started) return;
      }
      if (node.enemyId && node.row === 0 && !v30s.hasSeen('landing') && typeof v30s.playLanding === 'function') {
        closeMap();
        const started = v30s.playLanding(Run, () => { v30s.markSeen('landing'); saveRun(); enterMapNode(node, true, true); });
        if (started) return;
      }
    }
  }
  if (node.enemyId) {
    // v3.1 P1-04④：第 3 层精英前，若牌组无破甲 / 破誓，先弹战前保底事件（三选一）
    if (maybeOpenEliteGift(node)) return;
    startBattleFromRun(RULES.mapNodeEncounter(node)); return;
  }
  saveRun();   // 非战斗节点：进入即存（中途退出续局重进本节点）
  // v3.1：下一层是精英 / 首领且药水栏为空时保底补给 1 瓶（每幕每层仅一次）
  if (Run && RULES.grantPotionBeforeThreat) {
    const grantPrng = RULES.mulberry32((Run.seed + 9311 * (Run.floor + 1) + 7 * (RULES.runChapter(Run) || 1)) >>> 0);
    const granted = RULES.grantPotionBeforeThreat(grantPrng, Run, node.row);
    if (granted) {
      const p = RULES.getPotion(granted);
      if (window.V27 && typeof window.V27.showToast === 'function') {
        window.V27.showToast(`行囊里多了一瓶${p ? p.name : '药剂'}——前路有强敌。`, 'locked', false);
      }
      saveRun();
    }
  }
  if (node.kind === 'shop') openShop();
  else if (node.kind === 'camp') openCamp();
  else if (node.kind === 'event') openEvent();
}
/** 完成当前节点：写入 mapPath 并回到地图选下一站（首领节点不会走这里） */
function completeCurrentNode() {
  if (!Run) return;
  if (!Array.isArray(Run.mapPath)) Run.mapPath = [];
  if (Run.mapPos && Run.mapPath.indexOf(Run.mapPos) < 0) Run.mapPath.push(Run.mapPos);
  // v3.0/v3.1 第三幕：第 4 层清理后钟楼崩解、第 5 层清理后篝火余谈（首次触发，一次性写入档案）
  const v30s = (typeof window !== 'undefined' && window.V30Story) ? window.V30Story : null;
  if (v30s && RULES.runChapter(Run) === 3 && Run.mapPos) {
    const node = RULES.getMapNode(RULES.getRunMap(Run), Run.mapPos);
    if (node && node.row === 3 && !v30s.hasSeen('belltower') && typeof v30s.playBelltower === 'function') {
      v30s.playBelltower(Run, () => openMap());
      return;
    }
    if (node && node.row === 4 && !v30s.hasSeen('campfire') && typeof v30s.playCampfire === 'function') {
      v30s.playCampfire(Run, () => openMap());
      return;
    }
  }
  openMap();
}
/** 兼容旧调试钩子：地图打开时按可达节点的 kind 选节点（shop / camp / event / battle / elite / boss） */
function chooseRoute(kind) {
  if (!mapOpen || !Run) return false;
  const map = RULES.getRunMap(Run);
  const reach = RULES.reachableMapNodes(map, Run);
  const node = reach.find((n) => n.kind === kind);
  if (!node) return false;
  return selectMapNode(node.id);
}

/**
 * 开始一场战斗。
 * opts = { seed, enemyId, run }；兼容 newBattle(seed) 旧写法。
 * run 存在时：血量、牌组上限取自 run，牌堆由 run.deck 洗出（P2-1）。
 */
function newBattle(opts) {
  battleEpoch++;
  resolving = false;
  const o = (typeof opts === 'number') ? { seed: opts } : (opts || {});
  const seed = o.seed == null ? 12345 : (o.seed >>> 0);
  let enemyId = o.enemyId || 'molge';
  const run = o.run || null;
  const ascension = run ? (run.ascension || 0) : (o.ascension || 0);
  const enc = o.encounter || null;
  // v1.2 P2-2 / v1.3 P3-1：按遭遇表（enc.floor 或 run.floor）+ 节点倍率 + 进阶难度缩放敌人 HP / 攻击意图
  // v2.0 R3：遭遇可带 pack（护卫）与 summon（召唤小怪）；无 pack/summon 时与旧单敌缩放完全一致
  const baseFloor = enc && enc.floor != null ? enc.floor : (run ? run.floor : (o.floor || 0));
  const dailyMods = run ? RULES.runDailyModifiers(run) : [];
  const hasDailyMod = function (id) { return dailyMods.indexOf(id) >= 0; };
  const encMod = enc ? RULES.applyDailyEncounterMods(enc, dailyMods) : null;
  const scaleOpts = { floor: baseFloor, ascension: ascension };
  if (encMod) { scaleOpts.hpMult = encMod.hpMult; scaleOpts.atkBonus = encMod.atkBonus; }
  if (!enc && hasDailyMod('elite_guard') && RULES.ENEMIES[enemyId] && RULES.ENEMIES[enemyId].tier === '精英') {
    scaleOpts.hpMult = (typeof scaleOpts.hpMult === 'number' ? scaleOpts.hpMult : 1) * 1.15;
    scaleOpts.atkBonus = (scaleOpts.atkBonus || 0) + 1;
  }
  let defs;
  if (Array.isArray(o.enemyIds) && o.enemyIds.length) {
    enemyId = o.enemyId || o.enemyIds[0];
    defs = o.enemyIds.map((id, i) => RULES.scaleEnemy(id, Object.assign({}, scaleOpts, i === 0 ? {} : { hpMult: 0.65, atkBonus: 0 })));
  } else if (encMod) {
    const encOpts = Object.assign({}, encMod);
    if (encOpts.floor == null) encOpts.floor = baseFloor;
    defs = RULES.scaleEncounterEnemies(encOpts, ascension);
  } else {
    defs = [RULES.scaleEnemy(enemyId, scaleOpts)];
  }
  const def = defs[0];
  rand = mulberry32(seed);
  clearSelect();
  closeDeckView();
  closeRoute();
  closeMap();
  closeBossRelicPick();
  closeShop();
  closeCamp();
  closeEvent();
  closePicker();
  rewards = null;
  pendingRelic = null;
  pendingPotion = null;
  pendingBossRelics = null;
  UI.hideReward();
  $('result').classList.remove('show');

  const ch = RULES.getCharacter(run && run.charId);
  const base = RULES.createState(CONFIG, enemyId, def, defs.slice(1));
  if (def.summonCfg) base.enemies[0].summonCfg = def.summonCfg;
  base.player.healDown = 0;   // v3.1 #18 P1-09：泣血治疗减半标记（敌方回合施加，下个玩家回合生效）
  base.player.name = ch.name;
  base.player.portrait = ch.portrait;
  base.player.charId = ch.id;
  // v3.0：战斗开始余烬护盾（灰烬行者被动 + 余烬罗盘），上限 12；无来源则保持 0
  const startEmber = run ? (RULES.charStartEmberShield(run) + RULES.relicStartEmberShield(run)) : 0;
  if (startEmber > 0) base.player.emberShield = Math.min(RULES.EMBER_SHIELD_MAX, startEmber);
  if (run) {
    base.player.hp = clamp(run.hp, 0, run.maxHp);
    base.player.maxHp = run.maxHp;
  }
  // v1.4 P3-2：角色被动开局钩子（骸骨使徒：战斗开始 +2 荆棘）
  const charBlock = run ? RULES.charStartBlock(run) : 0;
  const charThorns = run ? RULES.charStartThorns(run) : 0;
  if (charBlock) base.player.block = (base.player.block || 0) + charBlock;
  if (charThorns) base.player.status.thorns += charThorns;
  // v1.1 P2-5 / v1.3：遗物开局钩子（护甲 / 荆棘 / 首回合额外能量 / 每回合额外抽牌 / 力量 / 自伤 / 抽牌惩罚）
  const relicBlock = run ? RULES.relicStartBlock(run) : 0;
  const relicThorns = run ? RULES.relicStartThorns(run) : 0;
  const relicEnergy = run ? RULES.relicFirstTurnEnergy(run) : 0;
  const relicDraw = run ? RULES.relicExtraDraw(run) : 0;
  const relicEnergyTurn = run ? RULES.relicEnergyBonusForTurn(run, 1) : 0;
  const relicDrawPenalty = run ? RULES.relicDrawPenaltyForTurn(run, 1) : 0;
  const relicStartStr = run ? RULES.relicStartStrength(run) : 0;
  const relicSelfDmg = run ? RULES.relicStartSelfDamage(run) : 0;
  const relicPackBlock = (run && defs.length >= 2) ? RULES.relicPackBlock(run) : 0;   // v2.2 守誓铃：多敌战斗开局护甲
  const entryBonus = RULES.multiEnemyEntryBonus(defs.length);   // v3.4 BUG-12：多敌入场补偿（2+ 敌人：首回合 +4 护甲、额外抽 1 张）
  if (relicBlock) base.player.block = (base.player.block || 0) + relicBlock;
  if (relicPackBlock) base.player.block = (base.player.block || 0) + relicPackBlock;
  if (entryBonus.block) base.player.block = (base.player.block || 0) + entryBonus.block;
  if (relicThorns) base.player.status.thorns += relicThorns;
  if (relicStartStr) base.player.status.strength += relicStartStr;
  // v2.3：每日词缀开局效果（仅每日挑战局；标准模式零影响）
  if (hasDailyMod('opening_armor')) base.player.block = (base.player.block || 0) + 6;
  if (hasDailyMod('opening_thorns')) base.player.status.thorns += 2;
  if (relicSelfDmg > 0 && base.player.hp > 1) base.player.hp = Math.max(1, base.player.hp - relicSelfDmg);
  if (run) run.hp = base.player.hp;   // 自伤后的生命写回 Run（存档 / HUD 一致）
  const deckList = run ? run.deck : DECK_LIST.map(id => ({ id: id }));
  const draw = RULES.makeDeck(rand, deckList);
  S = Object.assign(base, {
    seed: seed,
    enemyId: enemyId,
    floor: run ? run.floor : 0,
    act: run ? RULES.runChapter(run) : 1,
    ascension: ascension,
    floorTotal: RULES.MAP_ROWS,
    mapKind: enc ? (enc.kind || null) : null,
    packName: enc && enc.packName ? enc.packName : null,
    trial: run && run.trial ? Object.assign({}, run.trial) : null,
    intentCfg: def.intent,
    stats: { turns: 1, dmgDealt: 0, maxHit: 0, maxScorchDetonate: 0, maxEmberShield: (base.player.emberShield || 0), fatalHit: 0, fatalTarget: '' },
    tideDetonateDrawUsed: false,
    bossPhaseBannerShown: 0,
    dailyMods: dailyMods.slice(),
    energy: CONFIG.energyMax + relicEnergy + relicEnergyTurn + (run && RULES.act1EnergyBonus ? RULES.act1EnergyBonus(run, 1) : 0) + (hasDailyMod('opening_surge') ? 1 : 0),
    maxEnergy: CONFIG.energyMax,
    firstAttackUsed: false,   // v1.1 战牙：本回合第一张攻击牌是否已结算
    playerHurtThisRound: false,   // v3.1 #18：本轮（玩家回合结束→敌方行动）玩家是否已损失生命（暮刃刺客偷袭判定）
    intentStep: 0,
    counter: { attack: 0, block: 0, weak: 0 },
    intent: null,
    drawPile: draw,
    hand: [],
    discardPile: []
  });
  // v2.0 R3：为全部敌人初始化意图（单敌时随机数消耗与旧版完全一致）
  S.enemies.forEach((u) => initEnemyIntent(u));
  S.targetUid = S.enemies[0].uid;
  S.targetIdx = 0;
  // v3.4 BUG-13：灰烬法师被动——每场战斗开始对当前目标施加 2 层灼烧
  const startBurn = run ? RULES.charStartBurn(run) : 0;
  if (startBurn > 0) {
    const bt = RULES.targetEnemy(S);
    if (bt && bt.status) {
      bt.status.burn = (bt.status.burn || 0) + startBurn;
      if (window.V24) window.V24.logEvent('status', `${ch.name} 开场灼烧：${bt.name} 获得 ${startBurn} 层灼烧`, `${ch.name} opening Burn: ${bt.name} gains ${startBurn} Burn`);
    }
  }
  syncEnemyAliases();
  if (window.V24) window.V24.beginBattle(S, run);
  // 起手（疾风翎羽等遗物追加抽牌数；泰坦之握减少抽牌，至少 1 张；灰烬之心自伤已在上面结算；多敌入场额外 +1 抽牌）
  drawCards(Math.max(1, CONFIG.openingHand + relicDraw - relicDrawPenalty + (hasDailyMod('opening_surge') ? 1 : 0) + entryBonus.draw));
  UI.renderAll();
  Sound.setBgmStyle(S.enemyId === 'eclipse' ? 'eclipse' : (S.enemyId === 'shade' ? 'shade' : 'default'));   // v1.7 R5：按敌人切换二阶段配乐变体
  Sound.startBgm();     // 首次交互前 ctx 尚不存在，会直接返回
  playIntro();          // v0.8 OPT-13：双方滑入 + 开场标题卡
}

function nextIntent(unit) {
  const u = unit || pickTargetEnemy();
  if (!u) return null;
  advanceEnemyIntent(u);
  syncEnemyAliases();
  return u.intent;
}

/* 敌人攻击意图按当前力量 / 虚弱换算成实际数值（只改显示与结算用的 value，基础值留在 base） */
function syncIntentValue(unit) {
  if (!S) return;
  if (unit) { syncUnitIntentValue(unit); return; }
  enemyList(S).forEach((u) => syncUnitIntentValue(u));
  syncEnemyAliases();
}

function drawCards(n) {
  const before = S.hand.length;
  const r = RULES.drawCards(S, n, CONFIG, rand);
  S.hand.slice(before).forEach(c => flyInSet.add(c.uid));
  if (r.drawn.length) Sound.draw();
  if (window.V24) window.V24.drawDone(r.drawn.length, r.reshuffled || 0);
  return r.drawn;
}

/* =========================================================
   3. 伤害与状态
   ========================================================= */
function attackValue(base, attacker, target) {
  return RULES.attackValue(base,
    attacker ? attacker.status : null,
    target ? target.status : null,
    CONFIG);
}

/* v2.2：单目标实际出牌伤害预演（与 resolveCard 共用：战牙首攻 / 连契指环 / 破誓 / 守护减伤） */
function cardPreview(card, foeOverride) {
  if (!card) return 0;
  if (!S) {
    // v3.4.1 BUG-21：非战斗场景（地图牌组 / 商店 / 删牌 / 锻造）按卡面基础值预览，含升级修正
    if (!card.dmg) return 0;
    const base = RULES.cardDamage(card, {}, {}, CONFIG);
    return base == null ? 0 : base;
  }
  const foe = foeOverride || pickTargetEnemy() || S.enemy;
  let base = card.dmg || 0;
  if (card.type === 'attack' && !S.firstAttackUsed && Run) {
    const bonus = RULES.relicFirstAttackBonus(Run);
    if (bonus > 0) base += bonus;
  }
  if (card.aoe && Run) base += RULES.relicAoeBonus(Run);
  if (card.bonusIfShield && S.player.emberShield > 0) base += card.bonusIfShield;
  if (card.bonusIfTargetScorch && foe && foe.status && (foe.status.scorch || 0) > 0) base += card.bonusIfTargetScorch;
  if (card.guardedBonus && foe && RULES.isGuarded(S, foe)) base += card.guardedBonus;
  const input = Object.assign({}, card, { dmg: base });
  let dmg = RULES.cardDamage(input, S.player.status, foe && foe.status ? foe.status : {}, CONFIG);
  if (card.type === 'attack' && foe) {
    dmg = RULES.applyGuardReduction(S, foe, dmg, { pierceGuard: !!(card.pierceGuard || card.ignoreGuard) });
  }
  return dmg;
}

/* v2.2：敌人首次被击败时结算（击杀统计、猎卫徽章回血、余烬爆散；幂等） */
function handleEnemyKilled(foe, eEl) {
  if (!foe || foe._killCounted) return;
  foe._killCounted = true;
  if (!S || !S.stats) return;
  S.stats.kills = (S.stats.kills || 0) + 1;
  S.stats.maxBattleKills = Math.max(S.stats.maxBattleKills || 0, S.stats.kills);
  if (RULES.isGuardUnit(foe)) S.stats.guardKills = (S.stats.guardKills || 0) + 1;
  const el = eEl || (typeof actorElForEnemy === 'function' ? actorElForEnemy(foe) : null);
  if (el && typeof killBurstFX === 'function') killBurstFX(el);
  if (window.V24) {
    window.V24.logEvent('death', `${foe.name} 被击败`, `${foe.name} defeated`);
  }
  if (animLevel !== 'off') { try { if (Sound.kill) Sound.kill(); } catch (e) { /* 忽略 */ } }
  if (window.V24 && el) window.V24.slowMo('kill', el);
  if (Run) {
    const heal = Math.round(RULES.relicHealOnKill(Run) * playerHealMult());
    if (heal > 0 && S.player && S.player.hp > 0) {
      const h = Math.min(heal, S.player.maxHp - S.player.hp);
      if (h > 0) {
        S.player.hp += h;
        floatText(`+${h}`, $('playerActor'), 'heal');
        Sound.heal();
      }
    }
    // v3.0 焚名者之戒：死亡敌人的剩余灼痕转移给随机存活敌人
    const leftScorch = (foe.status && foe.status.scorch) || 0;
    if (leftScorch > 0 && RULES.relicHas(Run, 'nameburn_ring')) {
      const others = aliveEnemyList().filter((x) => x && x !== foe && x.hp > 0 && (!x.uid || x.uid !== foe.uid));
      if (others.length) {
        const tgt = others[Math.min(others.length - 1, Math.floor(rand() * others.length))];
        const sr = RULES.applyScorch(S, tgt, leftScorch);
        if (sr && sr.applied > 0) {
          floatText(`焚名 +${sr.applied} 灼痕`, actorElForEnemy(tgt), 'burn');
          if (window.V24) window.V24.statusApplied(actorElForEnemy(tgt), 'burn', `${tgt.name} 继承 ${sr.applied} 层灼痕`, `${tgt.name} inherits ${sr.applied} Scorch`);
        }
      }
    }
  }
  syncEnemyAliases();
  if (typeof clearPreviewMarks === 'function') clearPreviewMarks();
  if (typeof UI !== 'undefined' && UI) { UI.renderPanels(); UI.renderIntent(); }
  setTimeout(() => { if (typeof refreshAllyLinks === 'function') refreshAllyLinks(); }, 360);
}

/* v3.1 #18 P1-09：泣血——玩家受到的治疗倍率（下回合有效，默认 1；被泣血怨灵命中后 0.5） */
function playerHealMult() {
  return (S && S.player && S.player.healDown > 0) ? 0.5 : 1;
}

function applyDamage(target, dmg, targetEl) {
  const isPlayer = !!(S && target === S.player);
  const r = isPlayer ? RULES.resolvePlayerDamage(target, dmg) : RULES.resolveDamage(target, dmg);
  // v3.1 #18：本轮玩家是否已损失生命（暮刃刺客「偷袭」判定：护甲全挡不算受伤）
  if (isPlayer && r.hpLoss > 0) S.playerHurtThisRound = true;
  const lines = [];
  if (r.broke) lines.push({ t: '护甲击碎', c: 'break' });
  if (r.absorbed > 0) lines.push({ t: `护甲 -${r.absorbed}`, c: 'block' });
  if (isPlayer && r.shieldAbsorbed > 0) lines.push({ t: `余烬护盾 -${r.shieldAbsorbed}`, c: 'shield' });
  if (isPlayer && r.shieldBroken) lines.push({ t: '余烬护盾击碎', c: 'break' });
  if (r.hpLoss > 0) lines.push({ t: `-${r.hpLoss}`, c: 'dmg' });
  lines.forEach((l, i) => setTimeout(() => floatText(l.t, targetEl, l.c), i * 90));
  if (r.absorbed > 0 && target && typeof target.block === 'number' && target.block === 0 && (isPlayer ? target.hp > 0 : true)) {
    if (isPlayer) armorBreakFX(targetEl);
  }
  if (isPlayer && r.shieldBroken) triggerShieldBreak(targetEl);
  if (S && target && target !== S.player && target.hp <= 0 && r.hpLoss > 0) handleEnemyKilled(target, targetEl);
  else if (S && target && target !== S.player && target.hp > 0 && Array.isArray(target.phases)) tryBossPhase(target);
  if (S && target === S.player && target.hp <= 0 && r.hpLoss > 0 && window.V24) window.V24.slowMo('death', targetEl);
  return r;
}

/* v3.0 余烬护盾归零：对所有存活敌人造成 3 点无视护甲伤害并施加灼痕（无昼残冕 2 层，否则 1 层） */
function triggerShieldBreak(el) {
  if (!S || S.over) return false;
  const foes = aliveEnemyList();
  const layers = (Run && RULES.relicHas(Run, 'sunless_crown')) ? 2 : 1;
  const pe = el || $('playerActor');
  floatText('碎盾！', pe, 'enrage');
  ringFX(pe, 'ember', 1.2);
  sparksFX(pe, '#ffb066', 16);
  screenShake(5, 220);
  if (Sound.emberShield) Sound.emberShield(); else if (Sound.block) Sound.block();
  if (typeof v30EmberBurst === 'function') v30EmberBurst(pe, true);
  if (window.V24) window.V24.logEvent('status', `余烬护盾击碎：全体 ${3} 伤害并施加 ${layers} 层灼痕`, `Ember Shield shattered: ${3} damage and ${layers} Scorch to all foes`);
  foes.forEach((foe) => {
    if (!foe || foe.hp <= 0) return;
    const eEl = actorElForEnemy(foe);
    const dealt = Math.min(foe.hp, 3);
    foe.hp = Math.max(0, foe.hp - 3);
    S.stats.dmgDealt = (S.stats.dmgDealt || 0) + dealt;
    floatText(`碎盾 -3`, eEl, 'dmg');
    const sr = RULES.applyScorch(S, foe, layers);
    if (sr && sr.applied > 0) floatText(`+${sr.applied} 灼痕`, eEl, 'burn');
    if (foe.hp <= 0) handleEnemyKilled(foe, eEl);
    else { tryBossPhase(foe); tryPhase2(foe); }
  });
  syncEnemyAliases();
  UI.renderPanels();
  return true;
}

/* v3.0 三阶段首领换阶段：更新立绘 / 意图 / 横幅 / BGM；同步 run.act3.bossPhase */
function tryBossPhase(unit) {
  const u = unit || pickTargetEnemy() || (S && S.enemy);
  if (!S || S.over || !u || u.hp <= 0 || !Array.isArray(u.phases)) return false;
  const r = RULES.checkBossPhase(S, u);
  if (!r.changed) return false;
  u._phaseReset = true;
  u.intent = null;
  initEnemyIntent(u);
  syncEnemyAliases();
  const eEl = actorElForEnemy(u);
  ringFX(eEl, 'purple', 1.25);
  sparksFX(eEl, '#b07cff', 18);
  screenShake(7, 300);
  if (Sound.phaseShift) Sound.phaseShift(); else Sound.enrage();
  if (typeof v30PhaseShift === 'function') v30PhaseShift(eEl, r.to);
  if (r.phase && r.phase.bgmStyle && Sound.setBgmStyle) Sound.setBgmStyle(r.phase.bgmStyle === 'noct' ? 'noct' : 'eclipse');
  showEnrageBanner((r.phase && r.phase.name) || '阶段变化', (r.phase && (r.phase.nameEn || r.phase.name)) ? `进入第 ${r.to} 阶段 · ${r.phase.name}` : `进入第 ${r.to} 阶段`);
  if (window.V24) window.V24.logEvent('status', `${u.name} 进入第 ${r.to} 阶段「${(r.phase && r.phase.name) || ''}」`, `${u.name} enters phase ${r.to}`);
  if (Run && Run.act3) Run.act3.bossPhase = r.to;
  UI.renderPanels();
  UI.renderIntent();
  return true;
}

/* ---------- v1.0 P1-3：敌人半血狂怒（机制化二阶段） ---------- */
function showEnrageBanner(name, text) {
  const el = $('enrageBanner');
  if (!el) return;
  el.querySelector('b').textContent = name || '狂怒';
  const sp = el.querySelector('span');
  if (sp) sp.textContent = (text || '') + ' · 点击跳过';
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
  el.setAttribute('role', 'button');
  el.setAttribute('tabindex', '0');
  // v3.1 #17③：Boss 阶段转场 ≤600ms，点击 / 空格可跳过
  let dur = 600;
  try {
    if (window.V24 && typeof window.V24.timeScale === 'function') dur = window.V24.timeScale(600);
    if (typeof animLevel !== 'undefined' && animLevel === 'off') dur = Math.min(dur, 160);
  } catch (e) { dur = 600; }
  dur = Math.max(160, Math.min(600, dur || 600));
  const hide = () => { clearTimeout(showEnrageBanner._t); el.classList.remove('show'); };
  showEnrageBanner._hide = hide;
  el.onclick = (ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); hide(); };
  clearTimeout(showEnrageBanner._t);
  showEnrageBanner._t = setTimeout(hide, dur);
}

/* 敌方 HP 首次跌到 50% 以下时调用：+力量/荆棘、意图数值同步、横幅与音效；幂等（v2.0 支持指定敌人） */
function tryPhase2(unit) {
  const u = unit || pickTargetEnemy() || (S && S.enemy);
  if (!S || S.over || !u || u.hp <= 0) return false;
  const r = RULES.triggerPhase2(S, u);   // 纯规则层判断并修改指定敌人（只触发一次）
  if (!r.triggered) return false;
  syncUnitIntentValue(u);
  syncEnemyAliases();
  const eEl = actorElForEnemy(u);
  ringFX(eEl, 'red', 1.25);
  sparksFX(eEl, '#ff7a4a', 16);
  screenShake(5, 260);
  floatText('狂怒', eEl, 'enrage');
  Sound.enrage();
  showEnrageBanner(r.name, r.text);
  UI.renderPanels();
  UI.renderIntent();
  return true;
}

/* =========================================================
   5. 出牌与卡牌效果结算（v0.9：灼烧 / 吸血 / 荆棘 / 蓄力 / 消耗）
   ========================================================= */
function canPlay(card) {
  return S.turn === 'player' && !S.over && S.energy >= card.cost;
}

function flashEnergy() {
  if (animLevel === 'off') return;
  $('energyOrb').animate([{ transform: 'scale(1)' }, { transform: 'scale(1.16)' }, { transform: 'scale(1)' }], { duration: 240 });
}

/* 出牌残影：把卡从手牌位置飞向目标并淡出 */
function spawnGhost(inst) {
  const el = $('handArea').querySelector(`.card[data-uid="${inst.uid}"]`);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const w = el.offsetWidth || r.width;
  const h = el.offsetHeight || r.height;
  const g = el.cloneNode(true);
  g.classList.remove('hover', 'no-energy');
  g.classList.add('card-ghost');
  g.style.left = r.left + 'px';
  g.style.top = r.top + 'px';
  g.style.width = w + 'px';
  g.style.height = h + 'px';
  g.style.fontSize = (w / 10) + 'px';
  g.style.setProperty('--rot', el.style.getPropertyValue('--rot') || '0deg');
  document.body.appendChild(g);
  return g;
}

function flyGhostTo(g, targetEl, card) {
  if (animLevel === 'off') { g.remove(); return; }
  // v2.4：残影飞行时长跟随卡牌分级演出（基础攻击 ≤240ms、技能 ≤350ms、稀有 ≤400ms，受预设倍速缩放）
  const dur = (window.V24 && card) ? window.V24.cardFxSpec(card).duration : ((window.V24 && window.V24.timeScale) ? window.V24.timeScale(300) : 300);
  if (dur <= 0) { g.remove(); return; }
  const tr = targetEl.getBoundingClientRect();
  const gr = g.getBoundingClientRect();
  const dx = tr.left + tr.width / 2 - (gr.left + gr.width / 2);
  const dy = tr.top + tr.height * 0.5 - (gr.top + gr.height / 2);
  const rot = g.style.getPropertyValue('--rot') || '0deg';
  const a = g.animate([
    { transform: `rotate(${rot}) scale(1)`, opacity: 1 },
    { transform: `translate(${dx}px, ${dy}px) rotate(-8deg) scale(.78)`, opacity: 0 }
  ], { duration: dur, easing: 'cubic-bezier(.3,0,.7,1)', fill: 'forwards' });
  a.finished.catch(() => {}).then(() => g.remove());
  setTimeout(() => g.remove(), dur + 420);
  return a;
}

async function playCard(inst) {
  const card = cardOf(inst);
  if (resolving || deckOpen) return false;
  if (!canPlay(card)) { flashEnergy(); return false; }
  const ep = battleEpoch, st = S;
  clearSelect();
  resolving = true;
  let settled = false;
  try {
    const ghost = spawnGhost(inst);
    S.energy -= card.cost;
    if (card.type === 'attack') S.attackPlayedThisTurn = true;
    S.hand = S.hand.filter(c => c.uid !== inst.uid);
    UI.renderHand();
    UI.renderPiles();
    if (window.V24) window.V24.cardPlayed(card, inst.id);
    Sound.play();
    const playAnimation = ghost && flyGhostTo(ghost, card.target === 'enemy' ? actorElForEnemy(pickTargetEnemy() || S.enemy) : $('stage'), card);

    await resolveCard(card, playAnimation);
    if (ep !== battleEpoch || st !== S || !S || S.over) return false;

    if (card.exhaust) {
      // v0.9：消耗——本场战斗移出牌组，不进弃牌堆
      floatText('消耗', $('playerActor'), 'gain');
      Sound.exhaust();
    } else {
      S.discardPile.push(inst);
    }
    UI.renderPiles();
    checkEnd();
    settled = true;
    return true;
  } finally {
    if (ep === battleEpoch && st === S) {
      resolving = false;
      if (st.endTurnPending) {
        st.endTurnPending = false;
        if (settled && st.turn === 'player' && !st.over) void endTurn();
        else UI.renderButton();
      }
    }
  }
}

async function resolveCard(card, playAnimation) {
  const ep = battleEpoch;
  const pEl = $('playerActor');
  const pStatus = S.player.status;
  const primary = pickTargetEnemy() || S.enemy;
  const fireball = !card.aoe && card.vfx === 'fireball';
  const missileMode = fireball ? emberMissileMode() : null;
  const nonAoeTargets = () => (primary ? [primary] : []);
  const statusTargets = () => card.aoe ? aliveEnemyList() : nonAoeTargets();
  // v3.1 #17②：出牌动画队列上限 3 并发（同回合前 3 张完整演出，第 4 张起合并压缩到 ≤35ms）；点击 / 空格可跳过余下等待
  const fast = (ms) => {
    if (typeof animLevel !== 'undefined' && animLevel === 'off') return sleep(0);
    if (window.V24 && typeof window.V24.isResolveSkipped === 'function' && window.V24.isResolveSkipped()) return sleep(0);
    if (window.V24 && typeof window.V24.isCardBurstOverBudget === 'function' && window.V24.isCardBurstOverBudget()) return sleep(Math.min(ms, 35));
    return sleep(ms);
  };
  // v3.5 批次4：ritual 灰烬献祭（血滴析出 → 化火 → 能量球回充；旧红环仅作降级兜底）
  const ritualDef = typeof skillRitualOf === 'function' ? skillRitualOf(card) : null;
  const ritualLive = !!(ritualDef && typeof playRitualFX === 'function');
  const ritualEpOk = () => ep === battleEpoch;
  const killsBefore = (S.stats.kills || 0);
  // v3.0 灰烬献祭：失去生命（不致死），无视护甲与余烬护盾
  if (card.selfHpLoss && S.player.hp > 0) {
    const loss = Math.min(card.selfHpLoss, Math.max(0, S.player.hp - 1));
    if (loss > 0) {
      S.player.hp -= loss;
      floatText(`献祭 -${loss}`, pEl, 'dmg');
      if (ritualLive) playRitualFX(card, pEl, ritualEpOk); else ringFX(pEl, 'red', 0.7);
      if (window.V24) window.V24.damageTaken('灰烬献祭', loss, 'self');
      UI.renderPanels();
      await fast(200);
      if (ep !== battleEpoch) return;
    }
  }

  // v2.2 破甲：出牌时先击碎目标最多 N 点护甲，再结算伤害
  if (card.sunder && primary && primary.hp > 0 && primary.block > 0) {
    const removed = Math.min(card.sunder, primary.block);
    if (removed > 0) {
      primary.block -= removed;
      const se = actorElForEnemy(primary);
      floatText(`破甲 -${removed}`, se, 'block');
      sparksFX(se, '#ffd8a0', 8);
      if (primary.block <= 0) armorBreakFX(se);
      if (window.V24) window.V24.logEvent('status', `破甲 ${primary.name} -${removed}`, `Sunder ${primary.name} -${removed}`);
      UI.renderPanels();
      await fast(140);
      if (ep !== battleEpoch) return;
    }
  }

  if (card.dmg) {
    const hits = card.hits || 1;
    let firstBonus = 0;
    // v1.1 战牙：每回合第一张攻击牌伤害 +2（多段牌每段都 +2）
    if (card.type === 'attack' && !S.firstAttackUsed && Run) {
      const b = RULES.relicFirstAttackBonus(Run);
      if (b > 0) {
        firstBonus = b;
        S.firstAttackUsed = true;
        floatText(`战牙 +${b}`, pEl, 'gain');
      }
    }
    const aoeBonus = (card.aoe && Run) ? RULES.relicAoeBonus(Run) : 0;
    if (aoeBonus > 0) floatText(`连契 +${aoeBonus}`, pEl, 'gain');
    if (pStatus.charge > 0) floatText('蓄力 ×2', pEl, 'charge');
    let slayKilled = false;
    for (let i = 0; i < hits && S.player.hp > 0; i++) {
      if (card.aoe ? RULES.isBattleWon(S) : (!primary || primary.hp <= 0)) break;
      const targets = card.aoe ? aliveEnemyList() : nonAoeTargets();
      const aoeMulti = card.aoe && targets.length > 1;
      const slashDef = !card.aoe && !fireball && typeof skillSlashOf === 'function' ? skillSlashOf(card) : null;
      const drainDef = !card.aoe && !fireball && !slashDef && typeof skillDrainOf === 'function' ? skillDrainOf(card) : null;
      const lanceDef = !card.aoe && !fireball && !slashDef && !drainDef && typeof skillLanceOf === 'function' ? skillLanceOf(card) : null;
      const aoeDef = card.aoe && typeof skillAoeOf === 'function' ? skillAoeOf(card) : null;
      if (i === 0) {
        if (aoeDef) {
          // v3.5 批次2：范围牌专属特效（火浪/旋涡 或 360° 回旋刀光），一次覆盖全部存活目标
          const els = targets.map((u) => actorElForEnemy(u)).filter(Boolean);
          await playAoeFX(card, pEl, els, () => ep === battleEpoch);
          if (ep !== battleEpoch) return;
          Sound.hit();
        } else if (aoeMulti) {
          // v2.2：范围牌多目标用分叉光束，总时长受控（≤约 900ms）
          const els = targets.map((u) => actorElForEnemy(u)).filter(Boolean);
          branchStrikeFX(pEl, els, { color: card.burn ? '#ff9a4a' : undefined });
          Sound.hit();
          await hitFreeze(45);
          await fast(Math.min(240, 70 + targets.length * 28));
        } else {
          const targetEl = actorElForEnemy(targets[0] || primary);
          if (fireball) {
            await fireballFX(pEl, targetEl, () => ep === battleEpoch, playAnimation, missileMode);
            if (exitOpen && ep === battleEpoch) await fast(0);
          } else if (slashDef) {
            await playSlashFX(card, pEl, targetEl, () => ep === battleEpoch);
          } else if (drainDef) {
            await playDrainFX(card, pEl, targetEl, () => ep === battleEpoch);
          } else if (lanceDef) {
            await playLanceFX(card, pEl, targetEl, () => ep === battleEpoch);
          } else {
            slashFX(pEl, targetEl);
            await fast(165);
          }
          if (ep !== battleEpoch) return;
          Sound.hit();
        }
        if (ep !== battleEpoch) return;
      } else if ((drainDef || aoeDef) && typeof playSkillEcho === 'function' && typeof fireballSegmentAllowed === 'function' && fireballSegmentAllowed()) {
        // v3.5 批次2：多段汲取/范围牌后续段轻量命中层（单时钟，不阻塞结算）
        const echoEls = targets.map((u) => actorElForEnemy(u)).filter(Boolean);
        playSkillEcho(card, echoEls, () => ep === battleEpoch);
      }
      for (let ti = 0; ti < targets.length; ti++) {
        const foe = targets[ti];
        if (!foe || foe.hp <= 0) continue;
        const eEl = actorElForEnemy(foe);
        const wasGuard = RULES.isGuardUnit(foe);
        const hpBefore = foe.hp;
        const tier = ((card.dmg >= 10) || card.cost >= 2 || foe.tier === '精英' || foe.tier === '首领') ? 'heavy' : 'normal';
        const kind = card.burn ? 'fire' : (card.thorns ? 'thorns' : 'phys');
        if (!aoeMulti && !fireball) {
          await hitFreeze(tier === 'heavy' ? 85 : 55);   // 顿帧：普通 ≤55ms，重击/精英 ≤85ms（≤90ms 上限）
          if (ep !== battleEpoch) return;
        }
        const showFireballImpact = fireball && fireballSegmentAllowed();
        const segOk = animLevel !== 'off' && !document.hidden;
        const slashLive = !!slashDef && i === 0 && segOk;
        const drainLive = !!drainDef && i === 0 && segOk;
        const lanceLive = !!lanceDef && i === 0 && segOk;
        const aoeLive = !!aoeDef && segOk;
        const echoLive = !!((drainDef || aoeDef || slashDef || lanceDef) && i > 0) && segOk;
        const skillLive = slashLive || drainLive || lanceLive || aoeLive || echoLive;
        if (showFireballImpact) emberBurstFX(eEl, missileMode);
        else if (skillLive) {
          // v3.5 重制：命中余波独立于主时钟非阻塞播放；易伤粉环保留为状态提示
          if (typeof playSkillImpactFX === 'function') playSkillImpactFX(card, eEl, { tier, kind, index: i }, () => ep === battleEpoch);
          if (foe.status.vulnerable > 0) ringFX(eEl, 'pink', 0.55);
        } else if (!fireball) {
          starBurst(eEl);
          ringFX(eEl, foe.status.vulnerable > 0 ? 'pink' : 'red', 0.55);
        }
        // v2.2：破誓加成 / 守护减伤（与 cardPreview 共用同一套规则函数）
        let baseDmg = card.dmg + firstBonus + aoeBonus;
        if (card.bonusIfShield && S.player.emberShield > 0) {
          baseDmg += card.bonusIfShield;
          if (i === 0 && ti === 0) floatText(`余烬 +${card.bonusIfShield}`, pEl, 'gain');
        }
        if (card.bonusIfTargetScorch && foe.status && (foe.status.scorch || 0) > 0) {
          baseDmg += card.bonusIfTargetScorch;
          if (i === 0 && ti === 0) floatText(`灼痕 +${card.bonusIfTargetScorch}`, eEl, 'burn');
        }
        if (card.guardedBonus && RULES.isGuarded(S, foe)) {
          baseDmg += card.guardedBonus;
          floatText(`破誓 +${card.guardedBonus}`, eEl, 'gain');
        }
        let dmg = attackValue(baseDmg, S.player, foe);
        const guardRed = RULES.guardReductionFor(S, foe);
        if (guardRed > 0 && !(card.pierceGuard || card.ignoreGuard)) {
          const beforeGuard = dmg;
          dmg = RULES.applyGuardReduction(S, foe, dmg, { pierceGuard: false });
          const reduced = beforeGuard - dmg;
          const guardUnit = aliveEnemyList().find((g) => g && RULES.isGuardUnit(g) && g.hp > 0 && (!foe.uid || g.uid !== foe.uid));
          if (guardUnit) {
            const ge = actorElForEnemy(guardUnit);
            if (typeof shieldPulseFX === 'function') shieldPulseFX(ge);
            ringFX(ge, 'blue', 0.55);
          }
          if (reduced > 0) floatText(`守护 -${reduced}`, eEl, 'block');
        }
        const r = applyDamage(foe, dmg, eEl);
        if (card.slayGuard && wasGuard && hpBefore > 0 && foe.hp <= 0) slayKilled = true;
        S.stats.dmgDealt += r.hpLoss;                  // v0.8 OPT-10：结算统计
        if (foe.hp <= 0 && hpBefore > 0) { S.stats.fatalHit = r.hpLoss; S.stats.fatalTarget = foe.name || ''; } // v3.2：致命一击记录
        if (window.V24) window.V24.damageDealt(kind, r.hpLoss, { source: card.name, target: foe.name });
        if (r.hpLoss > S.stats.maxHit) S.stats.maxHit = r.hpLoss;
        UI.renderPanels();
        hitFeedback(eEl, foe, r, 1, tier, kind, fireball ? { customSparks: true, localFlash: true, skipMotion: !showFireballImpact } : skillLive ? { customSparks: true } : undefined);
        if (!fireball && (!aoeMulti || ti === 0)) screenShake(tier === 'heavy' ? 8 : 5, tier === 'heavy' ? 240 : 180);
        if (foe.hp > 0) tryPhase2(foe);   // v1.0 P1-3：跨半血立即狂怒
        syncEnemyAliases();
        // 吸血：按实际生命伤害等量回复（不超上限）
        if (card.drain && r.hpLoss > 0) {
          const ratio = card.drain === true ? 1 : card.drain;
          const healed = Math.min(S.player.maxHp - S.player.hp, Math.round(r.hpLoss * ratio * playerHealMult()));
          if (healed > 0) {
            S.player.hp += healed;
            floatText(`+${healed}`, pEl, 'heal');
            Sound.heal();
            if (window.V24) window.V24.healDone(healed, card.name);
            UI.renderPanels();
          }
        }
        // 荆棘 / 反击：攻击牌每次命中，攻击者受到目标荆棘层数的伤害（先扣自身护甲）
        const th = RULES.thornsOf(foe);
        if (th > 0 && foe.hp > 0) {
          const thR = applyDamage(S.player, th, pEl);
          if (window.V24) window.V24.damageTaken('荆棘反伤', thR.hpLoss || 0, 'thorns');
          floatText(`荆棘 ${th}`, pEl, 'thorns');
          Sound.thorns();
          UI.renderPanels();
          if (S.player.hp <= 0) { await fast(260); if (ep !== battleEpoch) return; break; }
        }
        if (targets.length > 1) { await fast(aoeMulti ? 26 : 90); if (ep !== battleEpoch) return; }
      }
      if (S.player.hp <= 0) break;
      await fast(fireball ? 60 : aoeMulti ? 110 : 300);
      if (ep !== battleEpoch) return;
    }
    if (pStatus.charge > 0) pStatus.charge -= 1;   // 每张攻击牌消耗 1 层蓄力
    UI.renderPanels();
    // v3.0 引爆：在基础伤害之后统一消耗目标全部灼痕（每层 3 点无视护甲伤害 + 1 点余烬护盾）
    if (card.detonate) {
      const dcfg = card.detonate;
      const detList = dcfg.target === 'all' ? aliveEnemyList() : (primary ? [primary] : []);
      let totalStacks = 0;
      for (let di = 0; di < detList.length; di++) {
        const foe = detList[di];
        if (!foe) continue;
        const eEl = actorElForEnemy(foe);
        const dr = RULES.detonateScorch(S, foe, dcfg.perStack == null ? 3 : dcfg.perStack, dcfg.shieldPerStack == null ? 1 : dcfg.shieldPerStack);
        if (dr.stacks <= 0) continue;
        totalStacks += dr.stacks;
        if (dr.damage > 0) {
          S.stats.dmgDealt = (S.stats.dmgDealt || 0) + dr.damage;
          if (dr.damage > S.stats.maxHit) S.stats.maxHit = dr.damage;
          floatText(`引爆 -${dr.damage}`, eEl, 'burn');
          ringFX(eEl, 'ember', 1.0);
          sparksFX(eEl, '#ff8a3c', 12);
          if (window.V24) {
            window.V24.damageDealt('fire', dr.damage, { source: '灼痕引爆', target: foe.name });
            window.V24.statusApplied(eEl, 'burn', `${foe.name} 被引爆 ${dr.stacks} 层灼痕`, `${foe.name} detonates ${dr.stacks} Scorch`);
          }
          if (foe.hp <= 0) { S.stats.fatalHit = dr.damage; S.stats.fatalTarget = foe.name || ''; handleEnemyKilled(foe, eEl); }
          else { tryBossPhase(foe); tryPhase2(foe); }
        }
        if (dr.shieldGained > 0) {
          floatText(`余烬护盾 +${dr.shieldGained}`, pEl, 'shield');
          ringFX(pEl, 'ember', 0.8);
          if (S.stats.maxEmberShield < dr.shield) S.stats.maxEmberShield = dr.shield;
        }
        S.stats.maxScorchDetonate = Math.max(S.stats.maxScorchDetonate || 0, dr.stacks);
        if (Sound.detonate) Sound.detonate(); else Sound.burn();
        UI.renderPanels();
        await fast(180);
        if (ep !== battleEpoch) return;
      }
      if (totalStacks > 0 && Run && RULES.relicHas(Run, 'tide_hourglass') && !S.tideDetonateDrawUsed) {
        S.tideDetonateDrawUsed = true;
        floatText('潮汐沙漏 抽 1', pEl, 'gain');
        drawCards(1);
        UI.renderPiles();
        UI.renderHand();
      }
      syncEnemyAliases();
    }
    // v3.0 不灭余火：若本牌击杀至少一名敌人，获得余烬护盾并抽牌
    if ((S.stats.kills || 0) > killsBefore && (card.killEmberShield || card.killDraw)) {
      if (card.killEmberShield && S.player.hp > 0) {
        const kr = RULES.addEmberShield(S.player, card.killEmberShield);
        if (kr.gained > 0) {
          floatText(`余烬护盾 +${kr.gained}`, pEl, 'shield');
          ringFX(pEl, 'ember', 0.9);
        }
        S.stats.maxEmberShield = Math.max(S.stats.maxEmberShield || 0, kr.shield);
        UI.renderPanels();
        await fast(180);
        if (ep !== battleEpoch) return;
      }
      if (card.killDraw) {
        drawCards(card.killDraw);
        UI.renderPiles();
        UI.renderHand();
        await fast(160);
        if (ep !== battleEpoch) return;
      }
    }
    // 猎卫：击杀「守护」护卫 → 回能并抽牌
    if (slayKilled && card.slayGuard) {
      const sg = card.slayGuard;
      if (sg.energy) {
        S.energy += sg.energy;
        UI.renderPiles();
        floatText(`+${sg.energy} 能量`, $('energyOrb'), 'gain');
      }
      if (sg.draw) {
        drawCards(sg.draw);
        UI.renderPiles();
        UI.renderHand();
      }
      Sound.buff();
      await fast(180);
      if (ep !== battleEpoch) return;
    }
    // 换位：若还有其他存活敌人，攻击后切换目标并抽牌
    if (card.swapAfter) {
      const aliveNow = aliveEnemyList();
      if (aliveNow.length > 1) {
        const all = enemyList(S);
        const startIdx = Math.max(0, all.indexOf(primary));
        let next = null;
        for (let k = 1; k <= all.length; k++) {
          const cand = all[(startIdx + k) % all.length];
          if (cand && cand.hp > 0 && (!primary || cand.uid !== primary.uid)) { next = cand; break; }
        }
        if (next && typeof setTargetEnemy === 'function') {
          setTargetEnemy(next.uid);
          floatText(`换位 → ${next.name}`, pEl, 'gain');
        }
        if (card.multiDraw) {
          drawCards(card.multiDraw);
          UI.renderPiles();
          UI.renderHand();
        }
        await fast(180);
        if (ep !== battleEpoch) return;
      }
    }
  }
  // v3.5 批次3：防护 / 强化 / 咒印三族（表驱动，非阻塞，沿用既有 fast() 节奏）
  const skillEpOk = () => ep === battleEpoch;
  const wardDef = typeof skillWardOf === 'function' ? skillWardOf(card) : null;
  const buffDef = typeof skillBuffOf === 'function' ? skillBuffOf(card) : null;
  const hexDef = typeof skillHexOf === 'function' ? skillHexOf(card) : null;
  const wardLive = !!(wardDef && typeof playWardFX === 'function');
  let buffPlayed = false;
  const callBuff = () => { if (!buffDef || buffPlayed || typeof playBuffFX !== 'function') return; buffPlayed = true; playBuffFX(card, pEl, skillEpOk); };
  const callHex = (eEl, fallback) => { if (hexDef && typeof playHexFX === 'function') { playHexFX(card, eEl, skillEpOk); return; } if (!buffDef && fallback) fallback(); };
  if (wardLive) playWardFX(card, pEl, skillEpOk);
  if (card.block) {
    S.player.block += card.block;
    if (!wardLive && !buffDef) ringFX(pEl, '', 0.9);
    floatText(`护甲 +${card.block}`, pEl, 'block');
    Sound.block();
    UI.renderPanels();
    await fast(240);
    if (ep !== battleEpoch) return;
  }
  // v3.0 余烬护盾（含誓约回响的“此前已打攻击牌”条件）
  let emberAdd = card.emberShield || 0;
  if (card.emberShieldIfAttackPlayed && S.attackPlayedThisTurn) emberAdd += card.emberShieldIfAttackPlayed;
  if (emberAdd > 0 && S.player.hp > 0) {
    const er = RULES.addEmberShield(S.player, emberAdd);
    if (er.gained > 0) floatText(`余烬护盾 +${er.gained}`, pEl, 'shield');
    else floatText('余烬护盾已满', pEl, 'shield');
    if (!wardLive) ringFX(pEl, 'ember', 1.0);
    if (window.V24) window.V24.statusApplied(pEl, 'ember', `获得 +${er.gained} 余烬护盾`, `Gain +${er.gained} Ember Shield`);
    S.stats.maxEmberShield = Math.max(S.stats.maxEmberShield || 0, er.shield);
    Sound.block();
    UI.renderPanels();
    await fast(220);
    if (ep !== battleEpoch) return;
  }
  // v3.0 潮下低语：对所有敌人施加虚弱
  if (card.weakAll) {
    const list = aliveEnemyList();
    for (let i = 0; i < list.length; i++) {
      const foe = list[i];
      if (!foe || foe.hp <= 0) continue;
      foe.status.weak = (foe.status.weak || 0) + card.weakAll;
      const eEl = actorElForEnemy(foe);
      callHex(eEl, () => ringFX(eEl, 'purple', 0.9));
      floatText(`+${card.weakAll} 虚弱`, eEl, 'weak');
      if (window.V24) window.V24.statusApplied(eEl, 'weak', `${foe.name} 获得 +${card.weakAll} 虚弱`, `${foe.name} gains +${card.weakAll} Weak`);
    }
    Sound.debuff();
    UI.renderPanels();
    await fast(list.length > 1 ? 140 : 220);
    if (ep !== battleEpoch) return;
  }
  if (card.strength) {
    S.player.status.strength += card.strength;
    callBuff();
    if (!buffDef) ringFX(pEl, 'gold', 1.0);
    floatText(`+${card.strength} 力量`, pEl, 'gain');
    if (window.V24) window.V24.statusApplied(pEl, 'str', `获得 +${card.strength} 力量`, `Gain +${card.strength} Strength`);
    Sound.buff();
    UI.renderPanels();
    await fast(260);
    if (ep !== battleEpoch) return;
  }
  if (card.vuln) {
    const list = statusTargets();
    for (let i = 0; i < list.length; i++) {
      const foe = list[i];
      const eEl = actorElForEnemy(foe);
      foe.status.vulnerable += card.vuln;
      callHex(eEl, () => ringFX(eEl, 'pink', 1.0));
      floatText(`+${card.vuln} 易伤`, eEl, 'vuln');
      if (window.V24) window.V24.statusApplied(eEl, 'vuln', `${foe.name} 获得 +${card.vuln} 易伤`, `${foe.name} gains +${card.vuln} Vulnerable`);
      Sound.debuff();
      UI.renderPanels();
      await fast(list.length > 1 ? 120 : 240);
      if (ep !== battleEpoch) return;
    }
    syncEnemyAliases();
  }
  if (card.burn) {
    const list = statusTargets();
    for (let i = 0; i < list.length; i++) {
      const foe = list[i];
      const eEl = actorElForEnemy(foe);
      // v3.1 余烬回响：目标已有灼烧时额外 +N 层
      const burnAmt = card.burn + ((card.burnBonusIfBurning && (foe.status.burn || 0) > 0) ? card.burnBonusIfBurning : 0);
      foe.status.burn += burnAmt;
      callHex(eEl, () => ringFX(eEl, 'ember', 1.0));
      floatText(`+${burnAmt} 灼烧`, eEl, 'burn');
      if (window.V24) window.V24.statusApplied(eEl, 'burn', `${foe.name} 获得 +${burnAmt} 灼烧`, `${foe.name} gains +${burnAmt} Burn`);
      Sound.burn();
      UI.renderPanels();
      await fast(list.length > 1 ? 120 : 240);
      if (ep !== battleEpoch) return;
    }
    syncEnemyAliases();
  }
  // v3.0 灼痕：单体 / 全体施加（上限 5 层）
  if (card.scorch || card.scorchAll) {
    const list = card.scorchAll ? aliveEnemyList() : statusTargets();
    const amt = card.scorchAll || card.scorch;
    for (let i = 0; i < list.length; i++) {
      const foe = list[i];
      if (!foe || foe.hp <= 0) continue;
      const eEl = actorElForEnemy(foe);
      const sr = RULES.applyScorch(S, foe, amt);
      if (sr.applied > 0) floatText(`+${sr.applied} 灼痕`, eEl, 'burn');
      else floatText('灼痕已满', eEl, 'burn');
      callHex(eEl, () => ringFX(eEl, 'ember', 0.9));
      if (window.V24) window.V24.statusApplied(eEl, 'burn', `${foe.name} 获得 +${sr.applied} 灼痕（${sr.scorch}/5）`, `${foe.name} gains +${sr.applied} Scorch (${sr.scorch}/5)`);
      UI.renderPanels();
      await fast(list.length > 1 ? 120 : 220);
      if (ep !== battleEpoch) return;
    }
    if (Sound.scorch) Sound.scorch(); else Sound.burn();
    syncEnemyAliases();
  }
  if (card.thorns) {
    S.player.status.thorns += card.thorns;
    if (!wardLive) ringFX(pEl, 'green', 1.0);
    floatText(`+${card.thorns} 荆棘`, pEl, 'thorns');
    if (window.V24) window.V24.statusApplied(pEl, 'thorns', `获得 +${card.thorns} 荆棘`, `Gain +${card.thorns} Thorns`);
    Sound.buff();
    UI.renderPanels();
    await fast(240);
    if (ep !== battleEpoch) return;
  }
  if (card.charge) {
    S.player.status.charge += card.charge;
    callBuff();
    if (!buffDef) ringFX(pEl, 'gold', 1.0);
    floatText(`+${card.charge} 蓄力`, pEl, 'charge');
    if (window.V24) window.V24.statusApplied(pEl, 'charge', `获得 +${card.charge} 蓄力`, `Gain +${card.charge} Charge`);
    Sound.buff();
    UI.renderPanels();
    await fast(240);
    if (ep !== battleEpoch) return;
  }
  if (card.strength && card.vuln) {
    // v3.5 批次3：血月契约的旧 beamFX 由 buff（moon）+ hex（vuln 落印）接管，保留原等待窗口
    await fast(200);
    if (ep !== battleEpoch) return;
  }
  if (card.energy) {
    S.energy += card.energy;
    callBuff();
    UI.renderPiles();
    floatText(`+${card.energy} 能量`, $('energyOrb'), 'gain');
    await fast(160);
    if (ep !== battleEpoch) return;
  }
  if (card.draw) {
    callBuff();
    drawCards(card.draw);
    UI.renderPiles();
    UI.renderHand();
    await fast(220);
    if (ep !== battleEpoch) return;
  }
  // v3.0 王座余温：任一敌人有灼痕则抽牌
  if (card.drawIfAnyScorch) {
    const hasScorch = aliveEnemyList().some((e) => e && e.status && (e.status.scorch || 0) > 0);
    if (hasScorch) {
      drawCards(card.drawIfAnyScorch);
      UI.renderPiles();
      UI.renderHand();
      floatText(`灼痕共鸣 抽 ${card.drawIfAnyScorch}`, pEl, 'gain');
      await fast(180);
      if (ep !== battleEpoch) return;
    }
  }
  // v3.1 王座余温：任一敌人有灼痕则对其追加灼痕
  if (card.scorchToScorched) {
    const foe = aliveEnemyList().find((e) => e && e.status && (e.status.scorch || 0) > 0);
    if (foe) {
      const eEl = actorElForEnemy(foe);
      const sr = RULES.applyScorch(S, foe, card.scorchToScorched);
      if (sr.applied > 0) floatText(`+${sr.applied} 灼痕`, eEl, 'burn');
      else floatText('灼痕已满', eEl, 'burn');
      callHex(eEl, () => ringFX(eEl, 'ember', 0.9));
      if (window.V24) window.V24.statusApplied(eEl, 'burn', `${foe.name} 获得 +${sr.applied} 灼痕（${sr.scorch}/5）`, `${foe.name} gains +${sr.applied} Scorch (${sr.scorch}/5)`);
      UI.renderPanels();
      await fast(180);
      if (ep !== battleEpoch) return;
    }
  }
  // v3.1 誓约回响：本回合此前已打出攻击牌则抽牌
  if (card.drawIfAttackPlayed && S.attackPlayedThisTurn) {
    drawCards(card.drawIfAttackPlayed);
    UI.renderPiles();
    UI.renderHand();
    floatText(`誓约回响 抽 ${card.drawIfAttackPlayed}`, pEl, 'gain');
    await fast(160);
    if (ep !== battleEpoch) return;
  }
  if (buffDef && !buffPlayed) callBuff();
  syncEnemyAliases();
  UI.renderIntent();
}

/* =========================================================
   6. 回合流程
   ========================================================= */
async function endTurn() {
  if (!S || S.turn !== 'player' || S.over || deckOpen || S.endTurnPending) return;
  if (resolving) {
    S.endTurnPending = true;
    UI.renderButton();
    return;
  }
  const ep = battleEpoch;
  clearSelect();               // 收起选牌提示与伤害预览
  S.player.healDown = 0;       // v3.1 #18：泣血治疗减半只覆盖上一个敌方回合后的玩家回合
  S.turn = 'enemy';
  if (window.V24 && window.V24.refreshTurnSpeed) window.V24.refreshTurnSpeed();
  Sound.setDuck(true);         // v0.8 OPT-08：敌方回合 BGM 低通 + 压低
  UI.renderButton();
  Sound.turn();
  await discardHandFly();
  if (ep !== battleEpoch) return;

  // 玩家状态在其回合结束时 -1（易伤/虚弱），然后结算玩家身上的灼烧
  if (CONFIG.statusDecayOnTurnEnd) decay(S.player);
  await tickUnitBurn(S.player, $('playerActor'));
  if (ep !== battleEpoch) return;
  UI.renderPanels();
  if (S.player.hp <= 0) { checkEnd(); return; }

  await sleep(160);
  if (ep !== battleEpoch) return;
  await enemyAct();
  if (ep !== battleEpoch || S.over) return;
  // v3.4 BUG-10：敌方灼烧/灼痕已移至每个敌人行动前结算，此处仅做收尾
  syncEnemyAliases();
  UI.renderPanels();
  if (RULES.isBattleWon(S)) { checkEnd(); return; }

  await sleep(180);
  if (ep !== battleEpoch) return;
  startPlayerTurn();
}

/* 手牌逐张飞入弃牌堆 */
async function discardHandFly() {
  const ep = battleEpoch;
  const handArea = $('handArea');
  const els = [...handArea.querySelectorAll('.card')];
  const rest = [...S.hand];
  if (!els.length) { S.hand = []; return; }
  const v24 = window.V24 || null;
  const flyDur = v24 ? v24.timeScale(300) : 300;
  const flyStep = v24 ? v24.timeScale(55) : 55;

  const target = $('discardPile').getBoundingClientRect();
  els.forEach((el, i) => {
    const r = el.getBoundingClientRect();
    const dx = target.left + target.width / 2 - (r.left + r.width / 2);
    const dy = target.top + target.height / 2 - (r.top + r.height / 2);
    const rot = el.style.getPropertyValue('--rot') || '0deg';
    el.style.pointerEvents = 'none';
    if (animLevel === 'off' || flyDur <= 0) return;
    el.animate([
      { transform: `rotate(${rot}) scale(1)`, opacity: 1 },
      { transform: `translate(${dx}px, ${dy}px) rotate(-16deg) scale(.2)`, opacity: 0.15 }
    ], {
      duration: flyDur,
      delay: i * flyStep,
      easing: 'cubic-bezier(.45,0,.75,.5)',
      fill: 'forwards'
    });
  });

  // 逻辑上立即结算，卡面只做视觉飞行
  rest.forEach(c => S.discardPile.push(c));
  S.hand = [];

  await sleep(300 + Math.max(0, els.length - 1) * 55 + 60);
  if (ep !== battleEpoch) return;
  handArea.innerHTML = '';
  UI.renderPiles();
  Sound.draw();
  if (rest.length && Sound.discard) Sound.discard();
  if (v24) v24.discardDone(rest.length);
}

function decay(unit) {
  unit.status = RULES.decayStatus(unit.status);
}

/* 灼烧结算：回合结束时扣血（无视护甲）并飘字，然后层数 -1 */
async function tickUnitBurn(unit, el) {
  const ep = battleEpoch;
  const n = unit.status && unit.status.burn;
  if (!n || n <= 0) return { damage: 0 };
  // v1.4 P3-2：灰烬法师被动——敌人身上的灼烧结算每层额外 +1
  const bonus = (S && unit !== S.player && Run) ? RULES.charBurnBonus(Run) : 0;
  const r = RULES.tickBurn(unit, bonus);
  if (unit === S.player && r.damage > 0) S.playerHurtThisRound = true;   // v3.1 #18：玩家灼烧掉血同样算「本回合已受伤」
  if (r.damage > 0) {
    floatText(`灼烧 -${r.damage}`, el, 'burn');
    ringFX(el, 'ember', 0.7);
    sparksFX(el, '#ff8a3c', 10);
    Sound.burn();
    if (window.V24) {
      if (unit === S.player) window.V24.damageTaken('灼烧', r.damage, 'fire');
      else window.V24.damageDealt('fire', r.damage, { source: '灼烧', target: unit.name });
    }
    UI.renderPanels();
    await sleep(420);
    if (ep !== battleEpoch) return r;
  }
  return r;
}

function performEnemySummon(unit, it, eEl) {
  if (it.once && unit.summonUsed) {
    unit.block += 8;
    ringFX(eEl, '', 1.0);
    floatText('空影 +8 护甲', eEl, 'block');
    Sound.block();
    UI.renderPanels();
    return null;
  }
  if (it.maxSummons && (unit.summonTimes || 0) >= it.maxSummons) {
    unit.block += 6;
    ringFX(eEl, '', 1.0);
    floatText('护甲 +6', eEl, 'block');
    Sound.block();
    UI.renderPanels();
    return null;
  }
  const maxMinions = Math.max(0, it.maxMinions || 0);
  const wantCount = Math.max(1, it.count || 1);
  let spawned = null;
  for (let c = 0; c < wantCount; c++) {
    const list = enemyList(S);
    const owned = list.filter((x) => x && x.hp > 0 && x.summonedBy === unit.uid).length;
    if (owned >= maxMinions || list.length >= 5) break;
    const ndef = RULES.scaleEnemy(it.summonId || 'hound', {
      floor: it.encFloor != null ? it.encFloor : 0,
      ascension: S.ascension || 0,
      hpMult: it.hpMult,
      atkBonus: it.atkBonus,
      atkMult: it.atkMult,
      phase2Strength: it.phase2Strength
    });
    const nu = RULES.summonEnemy(S, ndef, { summonedBy: unit.uid, summonCfg: unit.summonCfg });
    if (!nu) break;
    if (!spawned) spawned = nu;
    if (window.V24) window.V24.logEvent('status', `${unit.name} 召唤了 ${nu.name}`, `${unit.name} summons ${nu.name}`);
    initEnemyIntent(nu);
    const newEl = actorElForEnemy(nu);
    if (newEl && typeof riftFX === 'function') riftFX(newEl);
  }
  if (!spawned) {
    unit.block += 6;
    ringFX(eEl, '', 1.0);
    floatText('护甲 +6', eEl, 'block');
    Sound.block();
    UI.renderPanels();
    return null;
  }
  unit.summonTimes = (unit.summonTimes || 0) + 1;
  if (it.once) unit.summonUsed = true;
  ringFX(eEl, 'purple', 1.15);
  sparksFX(eEl, '#b07cff', 16);
  floatText(`${it.name || '唤骨'}`, eEl, 'vuln');
  Sound.debuff();
  UI.renderAll();
  return spawned;
}

async function enemyAct() {
  const ep = battleEpoch;
  const pEl = $('playerActor');
  const actors = aliveEnemyList().slice();
  S.linkUsed = {};   // v2.2 连携：每个敌方回合每系至多触发一次

  for (let ai = 0; ai < actors.length; ai++) {
    if (ep !== battleEpoch || S.over) return;
    const unit = actors[ai];
    if (!unit || unit.hp <= 0) continue;
    const eEl = actorElForEnemy(unit);

    // ===== v3.4 BUG-10：轮到该敌人行动，先在其行动前结算自身灼烧 → 灼痕（DOT 致死则跳过本次行动） =====
    if (unit.trait && unit.trait.id === 'waneBurn') {
      unit.traitActCount = (unit.traitActCount || 0) + 1;
      if (unit.traitActCount % (unit.trait.every || 3) === 0) {
        const burnNow = (unit.status && unit.status.burn) || 0;
        if (burnNow > 0) {
          unit.status.burn = Math.max(0, burnNow - 1);
          floatText('熄灼 -1', eEl, 'burn');
          if (window.V24) window.V24.logEvent('status', `${unit.name} 熄灼：熄灭自身 1 层灼烧（剩 ${unit.status.burn} 层）`, `${unit.name} Ember Wane: removes 1 Burn stack (${unit.status.burn} left)`);
          UI.renderPanels();
        }
      }
    }
    const burnRes = await tickUnitBurn(unit, eEl);
    if (ep !== battleEpoch) return;
    if (unit.hp <= 0) {
      handleEnemyKilled(unit, eEl);
      syncEnemyAliases();
      UI.renderPanels();
      if (RULES.isBattleWon(S)) { checkEnd(); return; }
      continue;
    }
    const scorchRes = RULES.tickScorchUnit(unit);
    if (scorchRes && scorchRes.damage > 0) {
      floatText(`灼痕引爆 -${scorchRes.damage}`, eEl, 'burn');
      ringFX(eEl, 'ember', 1.0);
      sparksFX(eEl, '#ff8a3c', 12);
      S.stats.dmgDealt = (S.stats.dmgDealt || 0) + scorchRes.damage;
      if (scorchRes.damage > S.stats.maxHit) S.stats.maxHit = scorchRes.damage;
      S.stats.maxScorchDetonate = Math.max(S.stats.maxScorchDetonate || 0, scorchRes.stacks);
      if (window.V24) {
        window.V24.damageDealt('fire', scorchRes.damage, { source: '灼痕引爆', target: unit.name });
        window.V24.statusApplied(eEl, 'burn', `${unit.name} 的 ${scorchRes.stacks} 层灼痕在行动前引爆`, `${unit.name}'s ${scorchRes.stacks} Scorch detonate before acting`);
      }
      if (scorchRes.died) handleEnemyKilled(unit, eEl);
      syncEnemyAliases();
      UI.renderPanels();
      if (RULES.isBattleWon(S)) { checkEnd(); return; }
      await sleep(240);
      if (ep !== battleEpoch) return;
      if (unit.hp <= 0) continue;
    } else if (burnRes && burnRes.damage > 0) {
      syncEnemyAliases();
      UI.renderPanels();
    }
    if (unit.hp > 0) { tryBossPhase(unit); tryPhase2(unit); }   // v1.0 P1-3：灼烧 / 灼痕把敌人打进阈值也会触发

    const it = unit.intent;
    if (!it) continue;

    if (it.type === 'attack') {
      // v2.2 连携：同系友军存活时，该系本回合首次攻击 +2
      let linkBonus = 0;
      const ltag = RULES.linkTagOf(unit);
      if (ltag && !S.linkUsed[ltag]) {
        const lb = RULES.linkBonusFor(S, unit);
        if (lb > 0) {
          linkBonus = lb;
          S.linkUsed[ltag] = true;
          const ally = RULES.linkAlliesOf(S, unit)[0];
          if (ally) chainArcFX(eEl, actorElForEnemy(ally), '#ffd27a');
          floatText(`连携 +${lb}`, eEl, 'gain');
        }
      }
      // v3.1 #18 P1-09：敌人独有规则（暮刃刺客·偷袭 / 噬魂幽影·噬魂）
      const eTrait = unit.trait || null;
      let traitBonus = 0;
      let traitLabel = '';
      if (eTrait && eTrait.id === 'ambush' && !S.playerHurtThisRound) {
        traitBonus += eTrait.bonus || 2; traitLabel = eTrait.name || '偷袭';
      }
      if (eTrait && eTrait.id === 'soulEater' && (S.player.block || 0) > 0) {
        traitBonus += eTrait.blockBonus || 2; traitLabel = eTrait.name || '噬魂';
      }
      if (traitBonus > 0) {
        floatText(`${traitLabel} +${traitBonus}`, eEl, 'gain');
        if (window.V24) window.V24.logEvent('status', `${unit.name} ${traitLabel}：本次攻击 +${traitBonus}`, `${unit.name} ${traitLabel}: attack +${traitBonus}`);
      }
      let dealtHp = 0;
      const hits = Math.max(1, it.hits || 1);
      for (let h = 0; h < hits; h++) {
        if (ep !== battleEpoch || S.over || S.player.hp <= 0) return;
        const atkVal = it.value + (h === 0 ? linkBonus + traitBonus : 0);
        slashFX(eEl, pEl);
        await sleep((typeof animLevel !== 'undefined' && animLevel === 'off') ? 0 : (hits > 1 ? 110 : 165));
        if (ep !== battleEpoch) return;
        Sound.hit();
        const enemyTier = ((atkVal >= 10) || unit.tier === '精英' || unit.tier === '首领') ? 'heavy' : 'normal';
        await hitFreeze((enemyTier === 'heavy' ? 85 : 50) / (hits > 1 ? 2 : 1));
        if (ep !== battleEpoch) return;
        starBurst(pEl);
        ringFX(pEl, S.player.status.vulnerable > 0 ? 'pink' : 'red', 0.55);
        damageFlash();
        const r = applyDamage(S.player, atkVal, pEl);
        if (r.hpLoss > 0) dealtHp += r.hpLoss;
        if (window.V24) window.V24.damageTaken(unit.name || '敌人', r.hpLoss || 0, 'phys');
        UI.renderPanels();
        hitFeedback(pEl, S.player, r, -1, enemyTier, 'phys');
        screenShake(enemyTier === 'heavy' ? 10 : 7, enemyTier === 'heavy' ? 290 : 220);
        // 玩家荆棘：敌方攻击命中时反弹（先扣该敌人护甲）
        const th = RULES.thornsOf(S.player);
        if (th > 0 && unit.hp > 0) {
          if (hits > 1) await sleep(100);
          if (ep !== battleEpoch) return;
          const tr = applyDamage(unit, th, eEl);
          if (window.V24) window.V24.damageDealt('thorns', tr.hpLoss || 0, { source: '荆棘', target: unit.name });
          floatText(`荆棘 -${tr.absorbed + tr.hpLoss}`, eEl, 'thorns');
          Sound.thorns();
          UI.renderPanels();
          if (unit.hp > 0) { tryBossPhase(unit); tryPhase2(unit); }
          if (RULES.isBattleWon(S) || S.player.hp <= 0) { checkEnd(); return; }
        }
        if (hits > 1) await sleep(140);
      }
      if (it.alsoWeak) {
        S.player.status.weak += it.alsoWeak;
        floatText(`虚弱 ${it.alsoWeak} 层`, pEl, 'weak');
        if (window.V24) window.V24.statusApplied(pEl, 'weak', `被施加 ${it.alsoWeak} 层虚弱`, `Afflicted with ${it.alsoWeak} Weak`);
      }
      if (it.alsoVuln) {
        S.player.status.vulnerable += it.alsoVuln;
        floatText(`易伤 ${it.alsoVuln} 层`, pEl, 'vuln');
        if (window.V24) window.V24.statusApplied(pEl, 'vuln', `被施加 ${it.alsoVuln} 层易伤`, `Afflicted with ${it.alsoVuln} Vulnerable`);
      }
      if (it.alsoWeak || it.alsoVuln) { Sound.debuff(); UI.renderPanels(); }
      // v3.1 #18 P1-09：泣血怨灵——攻击造成生命伤害后，玩家下回合受到的治疗 -50%
      if (dealtHp > 0 && eTrait && eTrait.id === 'bloodwail' && S.player.hp > 0) {
        S.player.healDown = 1;
        floatText('泣血 · 治疗 -50%', pEl, 'vuln');
        if (window.V24) window.V24.logEvent('status', `${unit.name} 泣血：下回合玩家受到的治疗 -50%`, `${unit.name} Blood Wail: player heals 50% less next turn`);
        UI.renderPanels();
      }
      await sleep(420);
    } else if (it.type === 'block') {
      unit.block += it.value;
      ringFX(eEl, '', 1.0);
      floatText(`护甲 +${it.value}`, eEl, 'block');
      if (window.V24) window.V24.logEvent('block', `${unit.name} 获得 ${it.value} 点护甲`, `${unit.name} gains ${it.value} Armor`);
      if (it.clearScorch) {
        const had = (unit.status && unit.status.scorch) || 0;
        if (unit.status) unit.status.scorch = 0;
        if (had > 0) floatText(`焚名清痕 -${had}`, eEl, 'burn');
        if (window.V24 && had > 0) window.V24.logEvent('status', `${unit.name} 清除了 ${had} 层灼痕`, `${unit.name} clears ${had} Scorch`);
      }
      if (it.alsoStrength) {
        unit.status.strength = (unit.status.strength || 0) + it.alsoStrength;
        floatText(`+${it.alsoStrength} 力量`, eEl, 'gain');
        syncUnitIntentValue(unit);
      }
      Sound.block();
      UI.renderPanels();
      UI.renderIntent();
      await sleep(420);
    } else if (it.type === 'weak') {
      S.player.status.weak += it.value;
      ringFX(pEl, 'purple', 1.0);
      floatText(`虚弱 ${it.value} 层`, pEl, 'weak');
      if (window.V24) window.V24.statusApplied(pEl, 'weak', `被施加 ${it.value} 层虚弱`, `Afflicted with ${it.value} Weak`);
      if (it.alsoVuln) {
        S.player.status.vulnerable += it.alsoVuln;
        floatText(`易伤 ${it.alsoVuln} 层`, pEl, 'vuln');
        if (window.V24) window.V24.statusApplied(pEl, 'vuln', `被施加 ${it.alsoVuln} 层易伤`, `Afflicted with ${it.alsoVuln} Vulnerable`);
      }
      Sound.debuff();
      UI.renderPanels();
      await sleep(420);
    } else if (it.type === 'heal') {
      // v3.0 逆潮祭司：治疗生命比例最低的友方并给予护甲
      const allies = aliveEnemyList(S).filter((a) => a && a.hp > 0);
      let tgt = unit;
      let low = unit.hp / Math.max(1, unit.maxHp);
      allies.forEach((a) => { const ratio = a.hp / Math.max(1, a.maxHp); if (ratio < low) { low = ratio; tgt = a; } });
      const before = tgt.hp;
      tgt.hp = Math.min(tgt.maxHp, tgt.hp + (it.value || 0));
      const healed = tgt.hp - before;
      const tEl = actorElForEnemy(tgt);
      if (healed > 0) floatText(`+${healed}`, tEl, 'heal');
      if (it.block) { tgt.block = (tgt.block || 0) + it.block; floatText(`护甲 +${it.block}`, tEl, 'block'); }
      ringFX(tEl, 'green', 1.0);
      if (window.V24) window.V24.logEvent('status', `${unit.name} 的${it.name || '祷言'}：${tgt.name} 回复 ${healed} 生命并获得 ${it.block || 0} 护甲`, `${unit.name}'s ${it.name || 'prayer'}: ${tgt.name} heals ${healed} and gains ${it.block || 0} Armor`);
      Sound.heal();
      UI.renderPanels();
      await sleep(420);
    } else if (it.type === 'blockAlly') {
      const list = aliveEnemyList(S).filter((a) => a && a.hp > 0);
      let leader;
      if (unit.trait && unit.trait.blockAllyPick === 'lowest') {
        // v3.1 #18：血月祭仪「血纱」——优先为生命比例最低的其他友军披甲，无友军则自身
        const others = list.filter((a) => a.uid !== unit.uid);
        const pick = others.length ? others : [unit];
        leader = pick.slice().sort((a, b) => (a.hp / Math.max(1, a.maxHp)) - (b.hp / Math.max(1, b.maxHp)))[0] || unit;
      } else {
        leader = list.find((a) => a.uid === unit.summonedBy && a.hp > 0) || list.find((a) => a.tier === '首领' && a.hp > 0) || unit;
      }
      const lEl = actorElForEnemy(leader);
      const label = it.name || '影护';
      leader.block = (leader.block || 0) + (it.value || 0);
      ringFX(lEl, 'blue', 0.9);
      floatText(`${label} +${it.value || 0}`, lEl, 'block');
      if (window.V24) window.V24.logEvent('block', `${leader.name} 获得 ${it.value || 0} 点护甲（${label}）`, `${leader.name} gains ${it.value || 0} Armor (${label})`);
      Sound.block();
      UI.renderPanels();
      await sleep(420);
    } else if (it.type === 'summon') {
      performEnemySummon(unit, it, eEl);
      await sleep(420);
    }
    if (ep !== battleEpoch) return;

    if (S.player.hp <= 0 || RULES.isBattleWon(S)) { checkEnd(); return; }
    if (unit.hp > 0) {
      if (unit._phaseReset) {
        delete unit._phaseReset;
      } else {
        advanceEnemyIntent(unit);
      }
      syncEnemyAliases();
      UI.renderIntent();
      // v3.4 BUG-10：易伤/虚弱衰减仍在敌人行动与下一意图生成之后（与旧时机一致）
      if (CONFIG.statusDecayOnTurnEnd) decay(unit);
    }
  }

  syncEnemyAliases();
  UI.renderIntent();
  await sleep(220);
}

function startPlayerTurn() {
  if (S.over) return;
  S.turnNo++;
  S.stats.turns++;             // v0.8 OPT-10：回合数 = 玩家行动回合计数
  if (window.V24) window.V24.logEvent('turn', `第 ${S.turnNo} 回合开始`, `Turn ${S.turnNo} begins`);
  S.turn = 'player';
  S.playerHurtThisRound = false;   // v3.1 #18：新回合重新判定暮刃刺客偷袭（玩家回合内荆棘受伤仍会置 true）
  if (window.V24 && window.V24.refreshTurnSpeed) window.V24.refreshTurnSpeed();
  Sound.setDuck(false);        // v0.8 OPT-08：回到玩家回合恢复 BGM 明亮度
  S.energy = CONFIG.energyMax + (Run ? RULES.relicEnergyBonusForTurn(Run, S.turnNo) : 0) + (Run && RULES.act1EnergyBonus ? RULES.act1EnergyBonus(Run, S.turnNo) : 0);
  S.firstAttackUsed = false;   // v1.1 战牙：新回合重置首张攻击牌加成
  S.attackPlayedThisTurn = false;   // v3.0 誓约回响：新回合重置是否已打攻击牌
  S.tideDetonateDrawUsed = false;   // v3.0 潮汐沙漏：每回合第一次引爆抽牌
  if (CONFIG.blockClearOnTurnStart) S.player.block = 0;
  const relicDraw = Run ? RULES.relicExtraDraw(Run) : 0;
  const drawPenalty = Run ? RULES.relicDrawPenaltyForTurn(Run, S.turnNo) : 0;
  drawCards(Math.max(1, CONFIG.drawPerTurn + relicDraw - drawPenalty));
  syncEnemyAliases();
  UI.renderAll();
  Sound.turn();
}

function checkEnd() {
  if (S.over) return;
  if (RULES.isBattleWon(S)) return endBattle('win');
  if (S.player.hp <= 0) return endBattle('lose');
}

/* =========================================================
   7. 结算与战后三选一奖励（v0.9 P2-1 / P2-3）
   ========================================================= */
function endBattle(result) {
  S.endTurnPending = false;
  S.over = true;
  S.turn = 'over';
  if (window.V24) window.V24.endBattle(Run, S, result);
  UI.renderButton();
  UI.renderPanels();
  Sound.setTension(false);
  Sound.setDuck(false);
  Sound.setPhase2(false);
  Sound.stopBgm(0.6);
  if (result === 'win') Sound.win(); else Sound.lose();
  pendingRelic = null;
  pendingPotion = null;
  pendingBossRelics = null;

  // v2.5：试炼局结算（独立于标准奖励 / 金币 / 幕间 / 记录 / 成就 / 历史，直接进入试炼结果界面）
  if (Run && Run.trial && window.V25 && window.V25.onBattleEnd(Run, S, result)) return;

  // 本场统计并入整局
  if (Run) {
    Run.stats.turns += S.stats.turns;
    Run.stats.dmgDealt += S.stats.dmgDealt;
    if (S.stats.maxHit > Run.stats.maxHit) Run.stats.maxHit = S.stats.maxHit;
    if (S.stats.fatalHit > 0) { Run.stats.fatalHit = S.stats.fatalHit; Run.stats.fatalTarget = S.stats.fatalTarget || ''; }
    if (S.stats.kills > 0) Run.stats.kills = (Run.stats.kills || 0) + S.stats.kills;
    if (S.stats.maxBattleKills > 0) Run.stats.maxBattleKills = Math.max(Run.stats.maxBattleKills || 0, S.stats.maxBattleKills);
    if (S.stats.guardKills > 0) Run.stats.guardKills = (Run.stats.guardKills || 0) + S.stats.guardKills;
    Run.stats.maxScorchDetonate = Math.max(Run.stats.maxScorchDetonate || 0, S.stats.maxScorchDetonate || 0);
    Run.stats.maxEmberShield = Math.max(Run.stats.maxEmberShield || 0, S.stats.maxEmberShield || 0);
    Run.hp = Math.max(0, S.player.hp);
    if (result === 'win') {
      // v3.1 P1-04④：临时借用的战前牌在胜利后归还（不写入永久牌组）
      if (RULES.removeTempBattleCards) RULES.removeTempBattleCards(Run);
      Run.battlesWon += 1;
      const map = RULES.getRunMap(Run);
      const node = Run.mapPos ? RULES.getMapNode(map, Run.mapPos) : null;
      // v1.3：金币按节点类型：战斗 35 / 精英 55 / 首领 70；v3.0 最终首领额外 +30（合计 100）
      RULES.addGold(Run, node ? RULES.mapNodeGold(node) : RULES.goldReward(Run.floor));
      if (RULES.isRunFinalBoss(Run)) RULES.addGold(Run, 30);
      const isElite = enemyList(S).some((u) => { const d = u && u.id ? RULES.getEnemy(u.id) : null; return !!(d && d.tier === '精英'); }) || RULES.getEnemy(S.enemyId).tier === '精英';
      // v3.1：统计本局精英 / 首领击败数（余烬残忆结算与中期成就）
      if (isElite) Run.elitesWon = (Run.elitesWon | 0) + 1;
      if (RULES.isFinalFloor(Run)) Run.bossesWon = (Run.bossesWon | 0) + 1;
      // v1.6：第一幕首领击败 → 领幕间奖励后晋级第二幕；只有第二幕首领才直接整局结算
      if (RULES.isFinalFloor(Run) && !RULES.isRunFinalBoss(Run)) {
        pendingActAdvance = true;
        // v1.6 R4：击败第一幕首领即刻解锁「余烬行者」成就（定向评估，不提前触发通关类成就）
        const ashBefore = !!(window.V30 && typeof window.V30.isCharUnlocked === 'function' && window.V30.isCharUnlocked());
        const ar = RULES.evaluateAchievements(Achievements, 'win', Run, { at: Date.now(), clearedAct1: true, only: ['act1_clear'] });
        Achievements = ar.achievements; saveAchievements();
        // v3.1：灰烬行者改为「首次击败第一幕首领」解锁——此处提示玩家新角色已可用
        if (!ashBefore && ar.newlyUnlocked.indexOf('act1_clear') >= 0 && typeof queueEmberBanner === 'function') {
          queueEmberBanner({ kind: 'ach', glyph: '✹', title: '新角色解锁', text: '灰烬行者', desc: '击败第一幕首领 · 标题角色栏可选', duration: 4200 });
        }
      }
      if (!RULES.isFinalFloor(Run)) {
        // v1.3：精英战胜利 → 首领遗物三选一（不再掉普通遗物；普通遗物靠商店 / 奇遇）
        if (isElite) {
          pendingBossRelics = RULES.rollBossRelicChoices(null, Run, RULES.runChapter(Run));
        }
        // v1.3：战斗胜利概率掉落药水（普通 35% / 精英 65%；药水栏满则不判定），确定性 rng
        const prng = RULES.mulberry32((Run.seed + 8663 * (Run.floor + 1) + 3001 * (RULES.runChapter(Run) - 1) + (isElite ? 101 : 17)) >>> 0);
        const pid = RULES.rollPotionDropWithGuarantee(prng, Run, isElite ? 'elite' : 'normal', node);
        if (pid && RULES.addPotionToRun(Run, pid)) pendingPotion = pid;
      }
    }
    UI.renderRunHud();
  }

  if (result === 'win' && Run && !RULES.isRunFinalBoss(Run)) {
    // 非最终首领战胜利 → 短暂停顿后：战后剧情 → 精英先弹首领遗物三选一，其余（含第一幕首领）直接弹三选一奖励
    const overRef = S;
    setTimeout(() => {
      if (S === overRef && S.over && S.turn === 'over' && !rewards) {
        runPostBattleStory(() => {
          if (S !== overRef) return;
          if (pendingBossRelics && pendingBossRelics.length) openBossRelicPick();
          else openReward();
        });
      }
    }, 480);
    return;
  }
  if (result === 'win' && Run && RULES.isRunFinalBoss(Run) && window.V30 && typeof window.V30.onFinalBossVictory === 'function') {
    const overRef = S;
    window.V30.onFinalBossVictory(Run, overRef, () => { if (S === overRef && S.over) showResult('win'); });
    return;
  }
  showResult(result);
}

/* ---------- v1.3：首领遗物三选一（精英战胜利后、奖励前） ---------- */
function openBossRelicPick() {
  if (!Run || !pendingBossRelics || !pendingBossRelics.length) { openReward(); return; }
  UI.renderBossRelics(pendingBossRelics);
  $('bossRelic').classList.add('show');
  Sound.reward();
}
function closeBossRelicPick() {
  const el = $('bossRelic');
  if (el) el.classList.remove('show');
}
function pickBossRelic(id) {
  if (!pendingBossRelics || pendingBossRelics.indexOf(id) < 0 || !Run) return false;
  if (!RULES.addRelicToRun(Run, id)) return false;
  pendingBossRelics = null;
  pendingRelic = id;   // 奖励页展示刚获得的首领遗物
  closeBossRelicPick();
  Sound.coin();
  UI.renderRunHud();
  openReward();
  return true;
}

function openReward() {
  const rng = RULES.mulberry32((Run.seed + 7777 * (Run.floor + 1) + 3001 * (RULES.runChapter(Run) - 1)) >>> 0);
  // v3.1：第一幕首战奖励策展（破甲重刺 / 铁誓 / 狱火烙印），不随机
  const curated = RULES.curatedFirstReward ? RULES.curatedFirstReward(Run) : null;
  const options = curated || RULES.rollRewards(rng, Run.floor, { mods: RULES.runDailyModifiers(Run), charId: Run.charId, v30: true });
  if (curated) RULES.markFirstRewardDone(Run);
  rewards = options;
  // v1.1：休整 +12 与血蔷薇额外回复合并展示；v1.3：血契圣杯取消胜利后休整回复
  const noRest = RULES.relicNoRestHeal(Run);
  const actClearBonus = pendingActAdvance ? Math.round(Run.maxHp * RULES.ACT_CLEAR_HEAL_RATIO) : 0;
  const healed = noRest ? 0 : RULES.restHeal(Run, RULES.RUN_REST_HEAL + RULES.relicHealOnWin(Run) + RULES.charHealOnWin(Run) + actClearBonus);
  const relic = pendingRelic ? RULES.getRelic(pendingRelic) : null;
  const potion = pendingPotion ? RULES.getPotion(pendingPotion) : null;
  Sound.reward();
  UI.renderReward(options, { healed: healed, hp: Run.hp, maxHp: Run.maxHp, relic: relic, potion: potion, noRest: noRest, actClear: pendingActAdvance, actClearBonus: actClearBonus, nextAct: pendingActAdvance ? RULES.ACT_NAMES[RULES.runChapter(Run) + 1] : '' }, pickReward);
}

function pickReward(idx) {
  if (!rewards || idx == null || !rewards[idx]) return;
  const id = rewards[idx];
  RULES.addCardToRun(Run, id);
  if (Run) { if (!Array.isArray(Run.picks)) Run.picks = []; if (Run.picks.length < 120) Run.picks.push(id); }
  Sound.buff();
  advanceAfterReward();
}

function skipReward() {
  if (!rewards) return;
  if (Run) Run.skippedRewards = (Run.skippedRewards | 0) + 1;   // v3.1：统计跳过次数（成就「忍痛割爱」）
  advanceAfterReward();
}

function advanceAfterReward() {
  rewards = null;
  pendingRelic = null;
  pendingPotion = null;
  UI.hideReward();
  if (typeof v21ScreenTransition === 'function') v21ScreenTransition('map');
  // v3.1：剧情战（内门砸门后的守门怨灵）胜利 → 额外 1 件遗物并回到原节点
  if (Run && Run.storyBattle) {
    const sb = Run.storyBattle;
    Run.storyBattle = null;
    if (!Run.story || typeof Run.story !== 'object') Run.story = { seen: {} };
    Run.story.gateBattleDone = true;
    const rrng = RULES.mulberry32((Run.seed + 5171) >>> 0);
    const rid = RULES.rollRelicDrop(rrng, Run);
    if (rid && RULES.addRelicToRun(Run, rid)) {
      const rel = RULES.getRelic(rid);
      if (window.V27 && typeof window.V27.showToast === 'function') {
        window.V27.showToast(`门后的东西留下了一件遗物：${rel ? rel.name : rid}。`, 'locked', false);
      }
    }
    UI.renderRunHud();
    saveRun();
    const smap = RULES.getRunMap(Run);
    const snode = sb.nodeId ? RULES.getMapNode(smap, sb.nodeId) : null;
    if (snode) enterMapNode(snode, true, true); else openMap();
    return;
  }
  if (pendingActAdvance && Run) {
    // v1.6：幕间奖励领完 → 晋级下一幕，清空地图进度并回到新一幕的起点地图
    const fromCh = RULES.runChapter(Run);
    pendingActAdvance = false;
    pendingBossRelics = null;
    const afterAdvance = function () {
      RULES.advanceChapter(Run);
      // v3.0：进入第三幕先播放幕间叙事 S1，然后回到新一幕起点地图
      const v30s = (typeof window !== 'undefined' && window.V30Story) ? window.V30Story : null;
      if (RULES.runChapter(Run) === 3 && v30s && !v30s.hasSeen('interlude') && typeof v30s.playInterlude === 'function') {
        v30s.playInterlude(Run, () => { saveRun(); openMap(); });
        return;
      }
      // v3.1：第二幕幕间整备（回应第一幕内门选择）
      if (RULES.runChapter(Run) === 2 && v31()) { playBeat('a2_s1', () => { saveRun(); openMap(); }); return; }
      openMap();
    };
    // v3.1：章末剧情（第一幕「借来的王冠」/ 第二幕「王冠落地」）
    if (fromCh === 1 && v31()) { playBeat('a1_s7', afterAdvance); return; }
    if (fromCh === 2 && v31()) { playBeat('a2_s6', afterAdvance); return; }
    afterAdvance();
    return;
  }
  completeCurrentNode();   // v1.3：奖励领完 → 回分支地图选下一站
}

/* =========================================================
   7.2 v1.3：地图节点弹层（商店 / 篝火 / 奇遇）→ 完成后回地图
   ========================================================= */
function openRoute() { openMap(); }       // 兼容旧名
function closeRoute() { closeMap(); }     // 兼容旧名
function advanceFloor() { completeCurrentNode(); }   // 兼容旧名：完成当前节点并回地图

/* ---------- 商店 ---------- */
function openShop() {
  if (!Run) return;
  const rng = RULES.mulberry32((Run.seed + 4241 * (Run.floor + 1) + 2003 * (RULES.runChapter(Run) - 1)) >>> 0);
  shop = RULES.rollShop(rng, Run, Run.floor);
  UI.renderShop(shop, Run);
  $('shop').classList.add('show');
  Sound.reward();
}
function closeShop() {
  shop = null;
  shopArm = null;
  const el = $('shop');
  if (el) el.classList.remove('show');
}
function flashGold() {
  const el = $('shopGold');
  if (!el) return;
  el.classList.remove('shake');
  void el.offsetWidth;
  el.classList.add('shake');
  Sound.debuff();
}
function buyShopCard(idx) {
  if (!shop) return;
  const offer = shop.cards && shop.cards[idx];
  const key = 'card:' + idx;
  // v3.2 Q4：单价 >50 金且买得起的商品，第一次点击只进入待确认态，第二次点击同一按钮才扣款
  if (offer && !offer.sold && (Run.gold || 0) >= offer.price && offer.price > 50 && shopArm !== key) {
    shopArm = key;
    UI.renderShop(shop, Run);
    return;
  }
  shopArm = null;
  const r = RULES.shopBuyCard(Run, shop, idx);
  if (!r.ok) { if (r.reason === 'gold') flashGold(); return; }
  if (Run && r.id) { if (!Array.isArray(Run.picks)) Run.picks = []; if (Run.picks.length < 120) Run.picks.push(r.id); }
  Sound.coin();
  if (window.V27 && window.V27.showToast) {
    const cdef = (r.id && RULES.CARDS && RULES.CARDS[r.id]) || null;
    window.V27.showToast('已购入：' + (cdef ? cdef.name : '卡牌') + '（余额 ' + (Run.gold || 0) + ' 金）');
  }
  UI.renderShop(shop, Run);
  UI.renderRunHud();
}
function buyShopRelic() {
  if (!shop) return;
  const rel = shop.relic;
  if (rel && !rel.sold && (Run.gold || 0) >= rel.price && rel.price > 50 && shopArm !== 'relic') {
    shopArm = 'relic';
    UI.renderShop(shop, Run);
    return;
  }
  shopArm = null;
  const r = RULES.shopBuyRelic(Run, shop);
  if (!r.ok) { if (r.reason === 'gold') flashGold(); UI.renderShop(shop, Run); return; }
  Sound.coin();
  if (window.V27 && window.V27.showToast && shop.relic) {
    const relicDef = shop.relic.id ? RULES.getRelic(shop.relic.id) : null;
    window.V27.showToast('已购入：' + (relicDef && relicDef.name ? relicDef.name : '遗物') + '（余额 ' + (Run.gold || 0) + ' 金）');
  }
  ringFX($('shopRelic'), 'gold', 1.0);
  UI.renderShop(shop, Run);
  UI.renderRunHud();
}
function openRemovePicker() {
  if (!shop || shop.removed) return;
  shopArm = null;
  if ((Run.gold || 0) < shop.removePrice) { flashGold(); return; }
  if (Run.deck.length <= 1) { Sound.debuff(); return; }
  openPicker('remove');
}
function leaveShop() {
  if (!shop) return;
  closeShop();
  completeCurrentNode();
}

/* ---------- 篝火 ---------- */
function openCamp() {
  if (!Run) return;
  camp = { used: null, msg: '', healAmt: Math.round(Run.maxHp * RULES.CAMPFIRE_HEAL_RATIO) };
  UI.renderCamp(camp, Run);
  $('camp').classList.add('show');
  Sound.campfire();
}
function closeCamp() {
  camp = null;
  const el = $('camp');
  if (el) el.classList.remove('show');
}
function campRest() {
  if (!camp || camp.used) return;
  const before = Run.hp;
  const healed = RULES.campfireHeal(Run);
  camp.used = 'rest';
  camp.msg = healed > 0
    ? `已休息，回复 ${healed} 点生命（${before} → ${Run.hp}/${Run.maxHp}）`
    : '生命已满，休息只解除疲惫。';
  Sound.heal();
  UI.renderCamp(camp, Run);
  ringFX($('playerActor'), 'green', 0.9);
  if (healed > 0) floatText(`+${healed}`, $('playerActor'), 'heal');
}
function campContinue() {
  if (!camp || !camp.used) return;
  closeCamp();
  completeCurrentNode();
}

/* ---------- v3.1 P1-04④：第 3 层精英战前破甲 / 破誓保底事件 ---------- */
function maybeOpenEliteGift(node) {
  if (!Run || !node || !RULES.needsEliteGuardBreakGift(Run, node)) return false;
  closeMap();
  eventState = { id: 'elite_oath_gift', def: RULES.ELITE_OATH_GIFT, special: 'elite_gift', node: node, done: false, msg: '', msgEn: '', result: null };
  UI.renderEvent(eventState, Run);
  $('event').classList.add('show');
  Sound.reward();
  return true;
}

/* ---------- v1.2：文本事件（奇遇，岔路第三选项） ---------- */
function openEvent() {
  if (!Run) return;
  const rng = RULES.mulberry32((Run.seed + RULES.EVENT_SEED_STEP * (Run.floor + 1) + 4099 * (RULES.runChapter(Run) - 1)) >>> 0);
  const id = RULES.rollEvent(rng, RULES.runChapter(Run));
  eventState = { id: id, def: RULES.EVENTS[id], done: false, msg: '', result: null };
  UI.renderEvent(eventState, Run);
  $('event').classList.add('show');
  Sound.reward();
}
function closeEvent() {
  eventState = null;
  const el = $('event');
  if (el) el.classList.remove('show');
}
function eventChoose(optId) {
  if (!eventState || eventState.done) return null;
  if (eventState.special === 'elite_gift') {
    const g = RULES.applyEliteGuardBreakGift(Run, optId);
    if (!g.ok) { Sound.debuff(); return g; }
    const en = !!(document.body && document.body.classList.contains('lang-en'));
    const msgZh = g.temp ? `借来的「${g.name}」已加入本场战斗，胜利后自动归还。` : `「${g.name}」已永久加入牌组。`;
    const msgEn = g.temp ? `Borrowed "${g.nameEn}" joins this battle only and returns after victory.` : `"${g.nameEn}" joins your deck permanently.`;
    const r = { ok: true, card: g.cardId, temp: g.temp, text: en ? msgEn : msgZh };
    eventState.done = true;
    eventState.msg = msgZh;
    eventState.msgEn = msgEn;
    eventState.result = r;
    Sound.reward();
    UI.renderEvent(eventState, Run);
    return r;
  }
  const rng = RULES.mulberry32((Run.seed + RULES.EVENT_SEED_STEP * (Run.floor + 1) + RULES.EVENT_OPTION_OFFSET + 4099 * (RULES.runChapter(Run) - 1)) >>> 0);
  const r = RULES.applyEventOption(Run, eventState.id, optId, rng);
  if (!r.ok) { Sound.debuff(); return r; }
  eventState.done = true;
  eventState.msg = r.text;
  if (r.textEn) eventState.msgEn = r.textEn;
  eventState.result = r;
  if (r.relic) Sound.coin();
  else if (r.hp > 0) Sound.heal();
  else if (r.card) Sound.reward();
  else Sound.buff();
  UI.renderEvent(eventState, Run);
  UI.renderRunHud();
  return r;
}
function eventContinue() {
  if (!eventState || !eventState.done) return;
  const gift = eventState.special === 'elite_gift' ? eventState : null;
  closeEvent();
  if (gift && gift.node && Run) {
    saveRun();
    startBattleFromRun(RULES.mapNodeEncounter(gift.node));
    return;
  }
  completeCurrentNode();
}

/* ---------- v1.3：药水使用（点击 HUD 药水栏，仅玩家回合可用） ---------- */
function usePotionAt(idx) {
  if (!Run || !S || S.over || S.turn !== 'player' || resolving || isBusyOverlay() || deckOpen) return { ok: false, reason: 'invalid' };
  const r = RULES.usePotion(Run, S, idx);
  if (!r.ok) { Sound.debuff(); UI.renderRunHud(); return r; }
  Run.stats.potionsUsed = (Run.stats.potionsUsed || 0) + 1;   // v2.3：炼金术士成就进度
  const potionTarget = r.targetUid ? enemyList(S).find((u) => u.uid === r.targetUid) : (pickTargetEnemy() || S.enemy);
  const potionEl = actorElForEnemy(potionTarget || S.enemy);
  if (r.effect === 'damage') {
    slashFX($('playerActor'), potionEl);
    if (r.absorbed > 0) floatText(`护甲 -${r.absorbed}`, potionEl, 'block');
    if (r.dmg > 0) floatText(`-${r.dmg}`, potionEl, 'dmg');
    if (window.V24) window.V24.damageDealt('other', r.dmg || 0, { source: r.name || '药水', target: potionTarget ? potionTarget.name : '' });
    sparksFX(potionEl, '#ff8a3c', 12);
    if (Sound.burn) Sound.burn(); else Sound.hit();
  } else if (r.effect === 'heal') {
    floatText(`+${r.healed || 0}`, $('playerActor'), 'heal');
    ringFX($('playerActor'), 'green', 0.8);
    if (window.V24) window.V24.healDone(r.healed || 0, r.name || '药水');
    Sound.heal();
  } else if (r.effect === 'energy') {
    floatText(`+${r.value} 能量`, $('energyOrb'), 'buff');
    flashEnergy();
    Sound.buff();
  } else if (r.effect === 'block') {
    floatText(`+${r.value} 护甲`, $('playerActor'), 'block');
    ringFX($('playerActor'), 'blue', 0.8);
    Sound.block();
  } else if (r.effect === 'scorch_all') {
    aliveEnemyList().forEach((foe) => {
      const eEl = actorElForEnemy(foe);
      ringFX(eEl, 'ember', 0.9);
      floatText(`+${r.value} 灼痕`, eEl, 'burn');
      if (window.V24) window.V24.statusApplied(eEl, 'burn', `${foe.name} 获得 +${r.value} 灼痕`, `${foe.name} gains +${r.value} Scorch`);
    });
    if (Sound.burn) Sound.burn();
  } else if (r.effect === 'ember_shield') {
    floatText(`余烬护盾 +${r.gained || 0}`, $('playerActor'), 'shield');
    ringFX($('playerActor'), 'ember', 0.9);
    S.stats.maxEmberShield = Math.max(S.stats.maxEmberShield || 0, r.shield || 0);
    Sound.block();
  } else if (r.effect === 'vuln_all') {
    aliveEnemyList().forEach((foe) => {
      const eEl = actorElForEnemy(foe);
      ringFX(eEl, 'pink', 0.9);
      floatText(`+${r.value} 易伤`, eEl, 'vuln');
      if (window.V24) window.V24.statusApplied(eEl, 'vuln', `${foe.name} 获得 +${r.value} 易伤`, `${foe.name} gains +${r.value} Vulnerable`);
    });
    Sound.debuff();
  }
  // v3.2.1 BUG-04：战斗内不写回 Run.hp、不落盘——续局统一回到开战快照（startBattleFromRun 已存档），
  // 战斗中的扣血与药水消耗一并回滚，避免「未用药回滚 HP / 用药留存 HP 且扣药」两套口径。
  syncEnemyAliases();
  UI.renderAll();
  if (r.effect === 'heal' || r.effect === 'ember_shield' || r.effect === 'scorch_all' || r.effect === 'vuln_all') {
    UI.renderPanels();
    UI.renderIntent();
  }
  if (r.effect === 'damage') {
    if (potionTarget && potionTarget.hp <= 0) handleEnemyKilled(potionTarget, potionEl);
    if (RULES.isBattleWon(S)) { checkEnd(); return r; }
    if (potionTarget && potionTarget.hp > 0) { tryBossPhase(potionTarget); tryPhase2(potionTarget); }
    UI.renderPanels();
    UI.renderIntent();
  }
  return r;
}

/* ---------- 删牌 / 升级共用选牌弹窗 ---------- */
function openPicker(mode) {
  if (!Run) return;
  picker = { mode: mode };
  UI.renderPicker(mode, Run.deck);
  $('pickView').classList.add('show');
}
function closePicker() {
  picker = null;
  const el = $('pickView');
  if (el) el.classList.remove('show');
}
function pickDeckCard(uid) {
  if (!picker) return;
  if (picker.mode === 'remove') {
    if (!shop) return;
    const r = RULES.shopRemoveCard(Run, shop, uid);
    if (!r.ok) {
      closePicker();
      if (r.reason === 'gold') flashGold();
      UI.renderShop(shop, Run);
      return;
    }
    Sound.exhaust();
    closePicker();
    UI.renderShop(shop, Run);
    UI.renderRunHud();
  } else if (picker.mode === 'upgrade') {
    if (!camp) return;
    const inst = RULES.campfireUpgrade(Run, uid);
    if (!inst) return;
    const base = CARDS[inst.id];
    camp.used = 'upgrade';
    camp.msg = `已锻造：${base.name} → ${RULES.upgradeCard(base).name}`;
    Sound.buff();
    closePicker();
    UI.renderCamp(camp, Run);
  }
}

function showResult(result) {
  const box = $('result');
  const cardBox = $('resultCard');
  const st = (Run && Run.stats) ? Run.stats : (S.stats || { turns: 0, dmgDealt: 0, maxHit: 0 });
  const deckN = Run ? Run.deck.length : 0;
  const won = Run ? Run.battlesWon : 0;
  const charDef = RULES.getCharacter(Run && Run.charId);
  const cls = (result === 'win' ? 'win' : 'lose');
  // v3.4.1 BUG-25：败北页提供双入口——「开启新征程」直接开新局，「返回主界面」回标题
  const isNormalLose = result === 'lose' && !!Run && !Run.trial;
  const homeBtn = $('resultHome');
  if (homeBtn) homeBtn.hidden = !isNormalLose;
  const restartBtn = $('restart');
  if (restartBtn && restartBtn.dataset) {
    if (isNormalLose) {
      restartBtn.dataset.newRun = '1';
      restartBtn.dataset.newChar = Run.charId || 'knight';
      restartBtn.dataset.newAsc = String(Run.ascension || 0);
    } else {
      delete restartBtn.dataset.newRun; delete restartBtn.dataset.newChar; delete restartBtn.dataset.newAsc;
    }
  }
  $('resultTitle').textContent = result === 'win' ? '胜  利' : '败  北';
  const dailyTag = (Run && Run.daily) ? `（每日挑战 ${Run.daily}）` : '';
  const resultFoes = enemyList(S);
  const resultMulti = resultFoes.length > 1;
  const foeNames = resultMulti ? Array.from(new Set(resultFoes.map((u) => u.name))).join('、') : S.enemy.name;
  const actWord = RULES.ACT_MAX >= 3 ? '三幕' : '双幕';
  $('resultText').textContent = result === 'win'
    ? `${foeNames} 已被击败，${charDef.name} 的${actWord}征程完成！${dailyTag}（${won} 战全胜 · 牌组 ${deckN} 张）`
    : `${charDef.name} 倒在了 ${foeNames} 面前。${dailyTag}（已赢 ${won} 场战斗 · 牌组 ${deckN} 张）`;
  // v2.3：结算评级纹章（S/A/B/C）与每日词缀标注
  const blessed = !!(Run && Run.blessing);   // v3.1：守誓者的祝福局不计评级 / 成就 / 记录 / 云排行
  const rating = blessed ? '—' : RULES.resultRating(result, Run);
  const ratingBox = $('resultRating');
  if (ratingBox) {
    const ratingLabel = blessed ? '祝福局不计评级' : rating === 'S' ? '传奇' : rating === 'A' ? '卓越' : rating === 'B' ? '坚韧' : '败北';
    ratingBox.className = 'result-rating rating-' + (blessed ? 'C' : rating) + (result === 'lose' ? ' lose' : '');
    ratingBox.innerHTML = `<span class="rating-ring" aria-hidden="true"></span><b class="rating-letter">${rating}</b><span class="rating-label">${ratingLabel}</span>`;
    ratingBox.setAttribute('aria-label', `评级 ${rating} · ${ratingLabel}`);
  }
  const dailyBox = $('resultDaily');
  if (dailyBox) {
    const dMods = (Run && Run.daily) ? RULES.dailyModifiers(Run.daily) : [];
    dailyBox.hidden = !(Run && Run.daily);
    dailyBox.innerHTML = dMods.length
      ? `<span class="rd-date">每日挑战 ${Run.daily}</span><span class="rd-mods">词缀：${dMods.map((id) => { const m = RULES.DAILY_MODS[id]; return m ? `<span class="daily-tag" title="${m.desc}">${m.glyph} ${m.short}</span>` : ''; }).join('')}</span>`
      : '';
  }
  if (Run) Run.diedTo = (result === 'lose') ? (S.enemyId || '') : '';
  $('resultStats').innerHTML = UI.resultStatsHTML(st);
  /* v3.2 P1-08：致命一击条 —— 仅当最后一击即最高单次伤害时单列一条，替代重复统计项 */
  const oldFatal = document.getElementById('v32Fatal');
  if (oldFatal) oldFatal.remove();
  if (result === 'win' && st && st.fatalHit > 0 && st.fatalHit >= (st.maxHit || 0)) {
    const fatalBar = document.createElement('div');
    fatalBar.id = 'v32Fatal';
    fatalBar.className = 'v32-fatal';
    fatalBar.innerHTML = `致命一击：<b>${st.fatalHit}</b>${st.fatalTarget ? ` · ${st.fatalTarget}` : ''}`;
    $('resultStats').insertAdjacentElement('beforebegin', fatalBar);
  }
  if (window.V24) window.V24.onResult(Run, S, result);
  // v2.5：试炼结算早退——跳过标准 Records / Daily / Achievements / History / 云提交 / clearSave
  if (Run && Run.trial && window.V25 && window.V25.onResult(Run, result, st)) {
    if (typeof v21ScreenTransition === 'function') v21ScreenTransition('result');
    $('result').classList.add('show');
    return;
  }
  // v1.0 P1-4：整局结算写入最佳记录（同一局只记一次）
  let newRecords = [];
  let newlyAch = [];
  let dailyFirstWin = false;
  // v3.1：余烬残忆结算（失败也给；试炼局不结算）
  let emberSettle = null;
  if (Run && !Run.recorded && !Run.trial && window.EmberRules) {
    try {
      emberSettle = window.EmberRules.settle(window.EmberRules.loadState(), Run, result);
      window.EmberRules.saveState(emberSettle.state);
    } catch (e) { emberSettle = null; }
  }
  if (Run && !Run.recorded) {
    Run.recorded = true;
    const wasDailyCleared = !!(Run.daily && Daily && Daily.date === Run.daily && Daily.cleared);
    if (!blessed) {
      const upd = RULES.updateRecords(Records, result, st);
      Records = upd.records;
      newRecords = upd.newRecords;
      saveRecords();
    }
    // v1.4 P3-4：每日挑战成绩独立记录（v2.3 同步词缀）
    if (Run.daily) {
      Daily = RULES.updateDaily(Daily, Run.daily, result, st);
      saveDaily();
      dailyFirstWin = result === 'win' && !wasDailyCleared;
    }
    // v1.6 R4：成就评估 + 历史对局（最近 20 局，最新在前；v2.3 历史 v3 含阵亡敌人 / 用时 / 选牌 / 词缀 / 评级）
    if (!blessed) {
      const endingSeen = (window.V30 && typeof window.V30.endingCount === 'function') ? window.V30.endingCount() : 0;
      const ar = RULES.evaluateAchievements(Achievements, result, Run, { at: Date.now(), history: History, endingCount: endingSeen, hiddenEnding: !!(Run.act3 && Run.act3.endChoice === 'shore') });
      Achievements = ar.achievements;
      newlyAch = ar.newlyUnlocked;
      recentUnlockedAch = newlyAch.slice();
      saveAchievements();
    }
    History = RULES.addHistoryEntry(History, RULES.makeHistoryEntry(result, Run, { at: Date.now() }));
    saveHistory();
  }
  $('resultRecords').innerHTML = UI.resultRecordsHTML(Records, newRecords);
  const extraEl = $('resultExtra');
  if (extraEl) {
    extraEl.innerHTML = (newlyAch.length
      ? `<div class="result-ach" id="resultAch">🏆 新成就：<b>${newlyAch.map((id) => RULES.ACHIEVEMENTS[id].name).join('、')}</b></div>`
      : '') +
      (Run ? `<div class="result-share" id="resultShare">分享码：<code>${RULES.makeShareCode(Run)}</code>（可在标题「自定义种子」中粘贴重玩）</div>` : '');
  }
  cardBox.classList.toggle('lose', result === 'lose');
  if (typeof v21ScreenTransition === 'function') v21ScreenTransition('result');
  box.classList.add('show');
  // v3.0：结局页 / 本局剧情归档（在标准结算之上展示，不重复写记录）
  if (window.V30 && typeof window.V30.onRunResult === 'function') window.V30.onRunResult(Run, result);
  // v3.1：余烬残忆结算行 / 祝福局提示（由 V30 按当前语言渲染）
  if (window.V30 && typeof window.V30.onRunSettled === 'function') {
    try { window.V30.onRunSettled(emberSettle, blessed); } catch (e) { /* 忽略 */ }
  }
  // v2.3：结算特效（评级盖章 / 金色粒子 / 数字滚动 / NEW 徽标）与余烬横幅队列（每日首胜 + 成就解锁）
  if (typeof v23ResultFx === 'function') v23ResultFx(blessed ? 'C' : rating, newRecords, st, $('resultStats'));
  if (dailyFirstWin) {
    const mods = RULES.dailyModifiers(Run.daily).map((id) => RULES.DAILY_MODS[id].short).join(' · ');
    queueEmberBanner({ kind: 'daily', glyph: '📅', title: '每日首胜', text: Run.daily + ' · ' + mods, desc: '今日最佳成绩已记录', duration: 3400 });
  }
  newlyAch.forEach((id) => {
    const d = RULES.ACHIEVEMENTS[id];
    if (d) queueEmberBanner({ kind: 'ach', glyph: d.glyph, title: '成就解锁', text: d.name, desc: d.desc, duration: 3400 });
  });
  clearRunSave();
}

/* =========================================================
   7.5 牌组一览（v1.0 P2-4）
   ========================================================= */
function openDeckView() {
  // v3.2 Q11：正式入口 = 战斗顶栏「牌组 N」按钮 / 地图底部「查看牌组」按钮 / 快捷键 D（战斗与地图均可用）
  if (!Run || rewards || resolving || routeOpen || titleOpen || settingsOpen || exitOpen || shop || camp || eventState || picker || $('bossRelic').classList.contains('show')) return false;
  if (!mapOpen && (!S || S.over)) return false;
  deckOpen = true;
  clearSelect();
  hideTip();
  UI.renderDeckView(Run.deck);
  $('deckView').classList.add('show');
  if (S && !S.over) UI.renderHand();
  return true;
}
function closeDeckView() {
  if (!deckOpen) return;
  deckOpen = false;
  if (typeof v21PanelExit === 'function') v21PanelExit($('deckView'));
  $('deckView').classList.remove('show');
  try {
    var back = mapOpen ? $('mapDeckBtn') : $('runDeckBtn');
    if (back && back.focus) back.focus({ preventScroll: true });
  } catch (e) { /* 忽略 */ }
}
function toggleDeckView() {
  if (deckOpen) closeDeckView();
  else openDeckView();
}

/* ---------- v2.1 抽牌堆 / 弃牌堆只读查看（点击顶栏牌堆或调试钩子打开） ---------- */
let pileOpen = false;
let pileKind = 'draw';
function openPileView(kind) {
  const k = kind === 'discard' ? 'discard' : 'draw';
  if (!Run || !S || S.over) return false;
  if (rewards || resolving || routeOpen || mapOpen || titleOpen || settingsOpen || exitOpen || shop || camp || eventState || picker || deckOpen || tutorialOpen) return false;
  if ($('bossRelic') && $('bossRelic').classList.contains('show')) return false;
  closePileView();
  pileOpen = true;
  pileKind = k;
  clearSelect();
  hideTip();
  UI.renderPileView(k, k === 'discard' ? S.discardPile : S.drawPile);
  $('pileView').classList.add('show');
  return true;
}
function closePileView() {
  if (!pileOpen) return false;
  const trigger = pileKind === 'discard' ? $('discardPile') : $('drawPile');
  pileOpen = false;
  const el = $('pileView');
  if (el) {
    if (typeof v21PanelExit === 'function') v21PanelExit(el);
    el.classList.remove('show');
  }
  // v2.1 a11y：关闭后焦点归还触发牌堆（若上层没有其他弹层且牌堆仍可见）
  if (trigger) {
    setTimeout(() => {
      if (pileOpen || !trigger.isConnected || !trigger.getClientRects().length) return;
      if (document.querySelector('.overlay.show, .title-screen.show, .deck-view.show, .picker-view.show, .result.show, .reward.show')) return;
      try { trigger.focus({ preventScroll: true }); } catch (e) { trigger.focus(); }
    }, 0);
  }
  return true;
}
function isPileOpen() { return pileOpen; }
function getPileKind() { return pileKind; }

/* =========================================================
   8. 交互：悬停 / 拖拽 / 点击 / 提示
   ========================================================= */
/* =========================================================
   9. 卡牌数值预设（A / B）
   ========================================================= */
function applyPreset(key, silent) {
  presetKey = key === 'B' ? 'B' : 'A';
  CARDS = RULES.buildCards(presetKey);
  const p = RULES.PRESETS[presetKey];
  // v3.2.1 Q4：#presetBtn 已从正式 HUD 隐藏，仅调试钩子 __battle.setPreset 会走到这里
  const btn = $('presetBtn');
  if (btn) {
    btn.textContent = p.label;
    btn.classList.toggle('b', presetKey === 'B');
    btn.title = `当前 ${p.label}（调试）`;
    if (animLevel !== 'off' && !btn.hidden) {
      btn.animate(
        [{ transform: 'scale(1)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }],
        { duration: 220 }
      );
    }
  }
  clearSelect();
  if (S) UI.renderHand();
  if (!silent && S) Sound.turn();
}

/* =========================================================
   10. 启动与输入
   ========================================================= */
UI.init({
  getState: () => S,
  getCards: () => CARDS,
  getCard: (inst) => cardOf(inst),
  getRelic: (id) => RULES.getRelic(id),
  getPotion: (id) => RULES.getPotion(id),
  getPotionSlots: () => RULES.POTION_SLOTS,
  animOn: () => animOn(),
  canEventOption: (eventId, optionId) => eventId === 'elite_oath_gift' ? true : RULES.canEventOption(Run, eventId, optionId),
  getConfig: () => CONFIG,
  getRun: () => Run,
  getSound: () => Sound,
  getSelectedUid: () => selectedUid,
  isFlyIn: (uid) => flyInSet.has(uid),
  clearFlyIn: () => flyInSet.clear(),
  attachPointer: (el, inst) => attachPointer(el, inst),
  previewDamage: (card) => cardPreview(card),
  onPanelRerender: () => {
    if (tipEl && !tipEl.isConnected) hideTip();
    if ($('dmgPreview').classList.contains('show')) updateDmgPreview();
  }
});

function fitLayout() {
  const portrait = window.innerHeight > window.innerWidth;
  document.body.classList.toggle('portrait', portrait);
  document.body.classList.toggle('landscape', !portrait);
  if (S) UI.renderHand();
}

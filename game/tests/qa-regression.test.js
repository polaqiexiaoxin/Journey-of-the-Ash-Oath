/**
 * 烬誓之旅 · v3.2.1 QA 缺陷修复回归白盒
 * 覆盖 QA 报告 §10.1 的 QA-R1 / QA-R2，并补齐 BUG-02/03/05/06/07/10/11 的规则与静态文案断言；
 * QA-R8 为 QA 报告 Q4 拍板（2026-12-23 用户确认按推荐）：A/B 数值组从正式 HUD 剥离，仅 __battle.setPreset 调试钩子保留；
 * QA-R9 / QA-R10 为 v3.2.1 版本末期收口的 Q2（RG-05 Run 全字段存档往返深比较）与 Q10（四结局门槛 + 无昼之王三阶段阈值）白盒补齐。
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const R = require('../src/core/rules.js');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('QA-R1 删牌后再获得同名卡不得产生重复 uid（BUG-02）', () => {
  const run = R.makeRun(12345, 'knight', 0);
  R.addCardToRun(run, 'poying');              // 长度 25
  R.removeCardFromRun(run, run.deck[1].uid);  // 删掉另一张，长度回到 24
  R.addCardToRun(run, 'poying');              // 再次获得同名卡
  let uids = run.deck.map((c) => c.uid);
  assert.equal(new Set(uids).size, uids.length, '牌组内 uid 必须唯一');
  // 同长度下「临时借牌 + 永久同名卡」也不冲突
  const run2 = R.makeRun(12345, 'knight', 0);
  R.removeCardFromRun(run2, run2.deck[1].uid);
  assert.equal(R.applyEliteGuardBreakGift(run2, 'temp_poying').ok, true);
  R.addCardToRun(run2, 'poying');
  const uids2 = run2.deck.map((c) => c.uid);
  assert.equal(new Set(uids2).size, uids2.length, '借牌与永久牌 uid 唯一');
  // 反复删 / 加后经存档清洗仍唯一
  for (let i = 0; i < 6; i++) {
    R.addCardToRun(run, 'poying');
    R.removeCardFromRun(run, run.deck[run.deck.length - 2].uid);
  }
  const back = R.normalizeRun(run);
  const uids3 = back.deck.map((c) => c.uid);
  assert.equal(new Set(uids3).size, uids3.length, '清洗后 uid 仍唯一');
});

test('QA-R2 临时借牌标记必须经存档往返保留（BUG-03）', () => {
  const run = R.makeRun(12345, 'knight', 0);
  const g = R.applyEliteGuardBreakGift(run, 'temp_poying');
  assert.equal(g.ok, true);
  const back = R.normalizeSave(JSON.parse(JSON.stringify(R.makeSave(run, {}))));
  assert.equal(back.run.deck.filter((c) => c.tempBattle).length, 1, 'tempBattle 应在存档往返后保留');
  R.removeTempBattleCards(back.run);
  assert.equal(back.run.deck.some((c) => c.id === 'poying'), false, '胜利后临时牌应被移除');
  // 再往返一次：已移除的临时牌不会复活
  const again = R.normalizeSave(JSON.parse(JSON.stringify(R.makeSave(back.run, {}))));
  assert.equal(again.run.deck.some((c) => c.tempBattle), false);
});

test('QA-R3 存档往返保留精英保底 / 剧情战 / 药水补给日志等局内字段（BUG-03 同源）', () => {
  const run = R.makeRun(12345, 'knight', 0);
  R.applyEliteGuardBreakGift(run, 'temp_poying');
  run.potionGrantLog = { '1:2': 1 };
  run.storyBattle = { kind: 'gate_wraith', nodeId: 'r4c1' };
  run.firstRewardDone = true;
  run.act3.endChoice = 'rekindle';
  const map = R.getRunMap(run);
  const ids = [map.rows[0][0].id, map.rows[1][0].id];
  run.mapPos = ids[0];
  run.mapPath = [ids[0]];
  const back = R.normalizeSave(JSON.parse(JSON.stringify(R.makeSave(run, {}))));
  assert.deepEqual(back.run.eliteGiftLog, { '1:2': 'temp_poying' });
  assert.deepEqual(back.run.potionGrantLog, { '1:2': 1 });
  assert.deepEqual(back.run.storyBattle, { kind: 'gate_wraith', nodeId: 'r4c1' });
  assert.equal(back.run.firstRewardDone, true);
  assert.equal(back.run.act3.endChoice, 'rekindle');
  assert.equal(back.run.mapPos, ids[0]);
  assert.deepEqual(back.run.mapPath, [ids[0]]);
  // 非法值被清洗丢弃
  const dirty = R.normalizeRun({ deck: [{ id: 'zhanhun' }], potionGrantLog: { bad: 1, '1:2': 1 }, eliteGiftLog: { '2:2': 123 }, storyBattle: { kind: 7 } });
  assert.deepEqual(dirty.potionGrantLog, { '1:2': 1 });
  assert.deepEqual(dirty.eliteGiftLog, {});
  assert.equal(dirty.storyBattle, undefined);
});

test('QA-R4 斩卫 / 猎卫文案只写实际生效的能量奖励（BUG-05）', () => {
  assert.deepEqual(R.CARDS.zhanshou.slayGuard, { energy: 1 });
  const render = read('src/ui/render.js');
  const v24 = read('src/ui/v24.js');
  const input = read('src/ui/input.js');
  assert.ok(!render.includes('sg.draw || 0'), 'render.js 不得无条件渲染抽牌数');
  assert.ok(render.includes('sg.draw ? ` and draw <b>${sg.draw}</b> cards`'), 'render.js 英文仅在确有抽牌时显示');
  assert.ok(render.includes('${sg.draw ? `并抽 <b>${sg.draw}</b> 张牌` : \'\'}'), 'render.js 中文仅在确有抽牌时显示');
  assert.ok(!v24.includes('slayGuard.draw || 0'), 'v24.js 不得无条件渲染抽牌数');
  assert.ok(!v24.includes('获得能量并抽牌'), 'v24.js 关键词说明不得写抽牌');
  assert.ok(!input.includes('获得 1 点能量并抽 1 张牌'), 'input.js 猎卫提示不得写抽牌');
});

test('QA-R5 守护 / 灼痕微教学与 KEYWORDS 规则一致（BUG-06/07）', () => {
  const v30 = read('src/ui/v30.js');
  assert.ok(v30.includes('其他敌人受到的攻击牌伤害降低 25%（向下取整）'), '守护：写明攻击牌 -25%');
  assert.ok(v30.includes('25% less attack damage (rounded down)'), '守护英文说明同步');
  assert.ok(!v30.includes('挡下大部分伤害'), '移除与规则不符的旧说法');
  assert.ok(v30.includes('最多 5 层；敌方行动前自动引爆——每层造成 2 点无视护甲的余烬伤害，随后清零'), '灼痕：写明 5 层上限 / 2 点 / 清零 / 行动前引爆');
  assert.ok(v30.includes('each stack deals 2 Ember damage that ignores Block'), '灼痕英文说明同步');
  assert.ok(!v30.includes('层数会逐回合衰减'), '移除「逐回合衰减」错误说法');
  // 与关键词数据同源校对
  assert.ok(R.KEYWORDS.scorch.desc.includes('2 点') && R.KEYWORDS.scorch.desc.includes('清零'));
  assert.ok(R.KEYWORDS.guard.desc.includes('25%'));
});

test('QA-R6 奇遇选项说明覆盖全部结算分支（BUG-10）', () => {
  const rareNames = R.REWARD_POOL.rare.map((id) => R.CARDS[id].name);
  const altarNote = R.EVENTS.blood_altar.options[0].note;
  rareNames.forEach((n) => assert.ok(altarNote.includes(n), '血契石坛清单应含「' + n + '」'));
  assert.ok(R.EVENTS.gamble_chest.options[0].note.includes('40 金'), '匣子说明写明集齐改得 40 金');
  const tm = R.EVENTS.tide_market.options.find((o) => o.id === 'buy_potion');
  assert.ok(tm.note.includes('退回 15 金币') && /15 gold/.test(tm.noteEn), '遗市说明写明满栏退 15 金');
  // 分支实测：药水栏已满 → 实付 10 金（-25 +15）
  const run = R.makeRun(12345, 'knight', 0);
  run.gold = 100; run.potions = ['fire_flask', 'heal_brew', 'swift_tonic'];
  const r1 = R.applyEventOption(run, 'tide_market', 'buy_potion', () => 0);
  assert.equal(run.gold, 90);
  assert.ok(r1.text.includes('15 金币'));
  // 遗物已集齐 + 掷赢 → 改得 40 金（-20 +40）
  const run2 = R.makeRun(12345, 'knight', 0);
  run2.gold = 100; run2.relics = Object.keys(R.RELICS);
  const r2 = R.applyEventOption(run2, 'gamble_chest', 'bet', () => 0);
  assert.equal(run2.gold, 120);
  assert.ok(r2.text.includes('40 金币'));
});

test('QA-R7 调试钩子空值防护（BUG-11）', () => {
  const html = read('index.html');
  const render = read('src/ui/render.js');
  assert.ok(html.includes('playCard: (idx) => { const inst = (S && Array.isArray(S.hand)) ? S.hand[idx] : null; return inst ? playCard(inst) : false; }'), 'playCard 钩子空手牌 / 越界返回 false');
  assert.ok(render.includes('const curEnemy = (S && S.enemy) ? S.enemy : null;'), 'renderRunHud 对 S 判空');
  assert.ok(!render.includes('const tier = S.enemy.tier'), '不得直接读 S.enemy');
});

test('QA-R8 A/B 数值组已从正式 HUD 剥离，仅调试钩子保留（Q4 拍板）', () => {
  const html = read('index.html');
  const battle = read('src/flow/battle.js');
  const save = read('src/core/save.js');
  assert.ok(/id="presetBtn"[^>]*\bhidden\b/.test(html), '#presetBtn 必须带 hidden 属性');
  assert.ok(html.includes('id="presetBtn" hidden aria-hidden="true" tabindex="-1" style="display:none"'), '#presetBtn 内联隐藏，防止被 .preset-btn 样式覆盖');
  assert.ok(!html.includes("$('presetBtn').addEventListener('click'"), '不再给 #presetBtn 绑定点击切换');
  assert.ok(!html.includes("applyPreset(presetKey === 'A' ? 'B' : 'A')"), 'Tab / 点击不再切换 A/B 数值组');
  assert.ok(html.includes("v3.2.1 Q4：A/B 数值组已从正式 HUD 剥离，Tab 不再切换预设"), 'Tab 分支注释标明 Q4 口径');
  assert.ok(html.includes('setPreset: (key) => applyPreset(key)') && html.includes('getPreset: () => presetKey'), '__battle 调试钩子 setPreset / getPreset 保留');
  assert.ok(battle.includes('if (btn) {') && battle.includes('!btn.hidden'), 'applyPreset 对隐藏按钮判空并跳过动画');
  assert.ok(save.includes("if (presetKey !== 'A') applyPreset('A', true);"), '旧存档 preset=B 读档时回落 A 组');
  assert.ok(!save.includes('if (s.preset !== presetKey) applyPreset(s.preset, true);'), '读档不再应用 settings.preset');
});

test('QA-R9 Run 全字段存档往返深比较：save→JSON→normalizeSave 后与规范化快照逐字段相等且幂等（Q2 / RG-05）', () => {
  const run = R.makeRun(20261223, 'ash_wanderer', 0);
  R.addCardToRun(run, 'poying');
  run.deck[run.deck.length - 1].upgraded = true;
  R.addRelicToRun(run, 'ember_crown');
  R.addRelicToRun(run, 'tide_hourglass');
  R.addPotionToRun(run, 'fire_flask');
  R.addPotionToRun(run, 'heal_brew');
  R.addGold(run, 77);
  const map = R.getRunMap(run);
  const ids = [map.rows[0][0].id, map.rows[1][0].id];
  run.mapPos = ids[1]; run.mapPath = [ids[0], ids[1]]; run.floor = 1;
  R.applyEliteGuardBreakGift(run, 'temp_poying');
  run.potionGrantLog = { '2:1': 1 };
  run.storyBattle = { kind: 'gate_wraith', nodeId: 'r4c1' };
  R.applyAct1Mark(run, 'self');
  R.applyVeilChoice(run, 'save');
  R.applyAct3Side(run, 'vera', 'remember');
  R.applyAct3Side(run, 'knight', 'reforge');
  R.applyAct3Side(run, 'wanderer', 'accept');
  R.deferAct3Side(run, 'morn');
  R.applyEndingChoice(run, 'crown', { prologueRemember: false });
  run.act3.bossPhase = 2;
  run.story.seen = { prologue: true, interlude: true };
  run.story.namedMolge = true;
  run.stats = { turns: 12, dmgDealt: 345, maxHit: 28, maxScorchDetonate: 5, maxEmberShield: 12, kills: 9, maxBattleKills: 3, guardKills: 1, potionsUsed: 2 };
  run.picks = ['poying', 'shahen'];
  run.battlesWon = 5; run.elitesWon = 2; run.bossesWon = 1; run.skippedRewards = 1; run.upgradesDone = 1;
  run.blessing = 'potion';
  run.firstRewardDone = true;
  run.startedAt = 1798000000000;
  run.daily = '2026-12-23';
  run.diedTo = 'molge';

  const norm = R.normalizeRun(run);
  const save = R.makeSave(run, { savedAt: 1766400000000, settings: {}, records: {}, unlocks: { x: 1 } });
  const back = R.normalizeSave(JSON.parse(JSON.stringify(save)));
  assert.deepEqual(back.run, norm, '存档往返后 Run 与规范化快照逐字段深相等（无字段被白名单静默丢弃）');
  assert.deepEqual(R.normalizeRun(JSON.parse(JSON.stringify(back.run))), back.run, '再次规范化幂等');
  // 关键字段逐项点名，防止 deepEqual 漏掉整组字段
  assert.equal(back.run.deck.filter((c) => c.tempBattle).length, 1, 'tempBattle 临时牌保留');
  assert.equal(back.run.deck.filter((c) => c.upgraded).length, 1, 'upgraded 升级标记保留');
  assert.deepEqual(back.run.eliteGiftLog, { '1:2': 'temp_poying' });
  assert.deepEqual(back.run.potionGrantLog, { '2:1': 1 });
  assert.deepEqual(back.run.storyBattle, { kind: 'gate_wraith', nodeId: 'r4c1' });
  assert.deepEqual(back.run.act3.sideDeferred, { morn: true });
  assert.deepEqual([back.run.act3.endChoice, back.run.act3.bossPhase, back.run.act3.sideDone], ['crown', 2, 3]);
  assert.deepEqual([back.run.act1Mark, back.run.veilChoice, back.run.blessing], ['self', 'save', 'potion']);
  assert.deepEqual([back.run.story.seen.prologue, back.run.story.seen.interlude, back.run.story.namedMolge], [true, true, true]);
  assert.deepEqual([back.run.stats.kills, back.run.stats.maxScorchDetonate, back.run.stats.potionsUsed], [9, 5, 2]);
  assert.deepEqual([back.run.picks, back.run.startedAt, back.run.daily, back.run.diedTo], [['poying', 'shahen'], 1798000000000, '2026-12-23', 'molge']);
});

test('QA-R10 四结局门槛与无昼之王三阶段阈值白盒证据（Q10 收口）', () => {
  // 1) 常规三分支：任意状态始终可选，分别映射到 ending_rekindle / ending_break / ending_crown
  ['rekindle', 'break', 'crown'].forEach((c) => {
    const run = R.makeRun(4321, 'knight', 0);
    assert.equal(R.canChooseEnding(run, c, { prologueRemember: false }), true, c + ' 始终可选');
    const r = R.applyEndingChoice(run, c, { prologueRemember: false });
    assert.deepEqual([r.ok, r.choice, r.endingId, run.act3.endChoice], [true, c, 'ending_' + c, c]);
  });
  // 2) 隐藏结局「彼岸无王」：序章约定 + 四条支线全部完成 + 铭记选择 ≥2
  const run = R.makeRun(4321, 'knight', 0);
  [['vera', 'remember'], ['knight', 'reforge'], ['morn', 'name']].forEach(([s, c]) => R.applyAct3Side(run, s, c));
  assert.equal(R.hiddenEndingProgress(run, { prologueRemember: true }).ok, false, '仅 3/4 支线不可选');
  assert.equal(R.canChooseEnding(run, 'shore', { prologueRemember: true }), false);
  R.applyAct3Side(run, 'wanderer', 'accept');
  const p = R.hiddenEndingProgress(run, { prologueRemember: true });
  assert.deepEqual([p.remember, p.sideDone, p.sideNeed, p.memory, p.memoryNeed, p.ok], [true, 4, 4, 4, 2, true]);
  assert.equal(R.canChooseEnding(run, 'shore', { prologueRemember: false }), false, '未记起序章约定仍锁定');
  assert.equal(R.applyEndingChoice(run, 'shore', { prologueRemember: false }).reason, 'locked');
  assert.equal(run.act3.endChoice, '', '锁定失败不得写入 endChoice');
  assert.equal(R.canChooseEnding(run, 'shore', { prologueRemember: true }), true);
  const ok = R.applyEndingChoice(run, 'shore', { prologueRemember: true });
  assert.deepEqual([ok.ok, ok.endingId, run.act3.endChoice], [true, 'ending_shore', 'shore']);
  // 3) 铭记值门槛：四条支线完成，但只有 1 条铭记选择 → 仍锁定
  const r2 = R.makeRun(4321, 'knight', 0);
  R.applyAct3Side(r2, 'vera', 'remember'); R.applyAct3Side(r2, 'knight', 'bury');
  R.applyAct3Side(r2, 'morn', 'blank'); R.applyAct3Side(r2, 'wanderer', 'refuse');
  const p2 = R.hiddenEndingProgress(r2, { prologueRemember: true });
  assert.deepEqual([p2.sideDone, p2.memory, p2.ok], [4, 1, false]);
  assert.equal(R.canChooseEnding(r2, 'shore', { prologueRemember: true }), false);
  // 4) 成就 true_shore 与隐藏结局同源
  const winRun = R.makeRun(4321, 'knight', 0);
  winRun.chapter = 3; winRun.act3.endChoice = 'shore';
  const evShore = R.evaluateAchievements(R.emptyAchievements(), 'win', winRun, { at: 1, hiddenEnding: false });
  assert.notEqual(evShore.achievements.unlocked.true_shore, undefined, 'shore 结局解锁 true_shore');
  const evPlain = R.evaluateAchievements(R.emptyAchievements(), 'win', R.makeRun(4321, 'knight', 0), { at: 1 });
  assert.equal(evPlain.achievements.unlocked.true_shore, undefined, '未走隐藏结局不解锁 true_shore');
  // 5) 无昼之王三阶段阈值：260 HP，172→1 阶段、171→2 阶段（66%），86→2 阶段、85→3 阶段（33%）
  const S0 = R.createState(R.DEFAULT_CONFIG, 'noctking', R.scaleEnemy('noctking', { floor: 0, ascension: 0 }), []);
  const boss = S0.enemies[0];
  assert.deepEqual([boss.maxHp, boss.phase, boss.phases.map((x) => x.threshold)], [260, 1, [1, 0.66, 0.33]]);
  boss.hp = 172;
  assert.equal(R.checkBossPhase(S0, boss).changed, false, '172/260=66.15% 仍在 1 阶段');
  boss.hp = 171;
  let ph = R.checkBossPhase(S0, boss);
  assert.deepEqual([ph.changed, ph.from, ph.to, boss.phase, boss.portrait], [true, 1, 2, 2, 'assets/enemies/noctking_p2.png']);
  assert.deepEqual(boss.intentCfg.steps.map((x) => x.name), ['逆日斩', '蚀光帷幕', '召影', '无昼低语']);
  boss.hp = 86;
  assert.equal(R.checkBossPhase(S0, boss).changed, false, '86/260=33.08% 仍在 2 阶段');
  boss.hp = 85;
  ph = R.checkBossPhase(S0, boss);
  assert.deepEqual([ph.changed, ph.from, ph.to, boss.phase, boss.portrait], [true, 2, 3, 3, 'assets/enemies/noctking_p3.png']);
  assert.equal(boss.intentCfg.steps[0].value + 'x' + boss.intentCfg.steps[0].hits, '9x3', '三阶段意图「终焉裁决」9×3');
  assert.equal(R.checkBossPhase(S0, boss).changed, false, '阶段切换幂等');
  // 6) 战斗层换阶段同步 run.act3.bossPhase 与转场特效（静态接线）
  const battle = read('src/flow/battle.js');
  assert.ok(battle.includes('if (Run && Run.act3) Run.act3.bossPhase = r.to;'), '换阶段同步写入 run.act3.bossPhase');
  assert.ok(battle.includes('function tryBossPhase') && battle.includes('v30PhaseShift(eEl, r.to)'), '换阶段含立绘/横幅/转场接线');
});
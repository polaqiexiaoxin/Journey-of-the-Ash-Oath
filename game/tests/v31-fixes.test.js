/**
 * 烬誓之旅 · v3.1 #24 定向白盒
 * 覆盖：P1-04④ 第 3 层精英前破甲/破誓保底事件；第一幕 3 张余烬残页与图鉴短篇数据；
 *       §6.3 余烬残忆额外存档槽 / 牌背；RISK-06 窄屏微教学 CSS。
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const R = require('../src/core/rules.js');
const E = require('../src/core/ember.js');
const S = require('../src/ui/v31-story.js');
const V25 = require('../src/ui/v25.js').V25;

test('V31F-01 破甲 / 破誓检测：poying、duanshi、poye_zhiren 视为已有手段', () => {
  assert.equal(R.deckHasGuardBreak({ deck: [{ id: 'zhanhun' }, { id: 'tieyi' }] }), false);
  assert.equal(R.deckHasGuardBreak({ deck: [{ id: 'poying' }] }), true);
  assert.equal(R.deckHasGuardBreak({ deck: [{ id: 'duanshi' }] }), true);
  assert.equal(R.deckHasGuardBreak({ deck: [{ id: 'poye_zhiren' }] }), true);
});

test('V31F-02 精英保底触发条件：仅第 3 层精英且无破甲/破誓，每幕仅一次', () => {
  const run = R.makeRun(12345, 'knight', 0);
  run.deck = run.deck.filter((c) => c.id !== 'poying' && c.id !== 'duanshi' && c.id !== 'poye_zhiren');
  const eliteRow2 = { id: 'n', kind: 'elite', row: 2, enemyId: 'guard' };
  assert.equal(R.needsEliteGuardBreakGift(run, eliteRow2), true, '满足条件触发');
  assert.equal(R.needsEliteGuardBreakGift(run, Object.assign({}, eliteRow2, { row: 4 })), false, '非第 3 层不触发');
  assert.equal(R.needsEliteGuardBreakGift(run, Object.assign({}, eliteRow2, { kind: 'battle' })), false, '非精英不触发');
  assert.equal(R.needsEliteGuardBreakGift(run, Object.assign({}, eliteRow2, { enemyId: '' })), false, '无敌人不触发');
  run.eliteGiftLog = { '1:2': 'poying' };
  assert.equal(R.needsEliteGuardBreakGift(run, eliteRow2), false, '已领取后不重复触发');
  // 牌组已有破甲 / 破誓也不触发
  const run2 = R.makeRun(12345, 'knight', 0);
  run2.deck.push({ uid: 'x_poying', id: 'poying' });
  assert.equal(R.needsEliteGuardBreakGift(run2, eliteRow2), false, '已有破甲不触发');
});

test('V31F-03 保底三选一：永久破甲重刺 / 永久断誓斩 / 临时破甲重刺', () => {
  for (const [optId, expectId, expectTemp] of [['keep_poying', 'poying', false], ['keep_duanshi', 'duanshi', false], ['temp_poying', 'poying', true]]) {
    const run = R.makeRun(12345, 'knight', 0);
    const before = run.deck.length;
    const res = R.applyEliteGuardBreakGift(run, optId);
    assert.equal(res.ok, true, optId + ' 应成功');
    assert.equal(res.cardId, expectId);
    assert.equal(res.temp, expectTemp);
    assert.equal(run.deck.length, before + 1);
    const inst = run.deck[run.deck.length - 1];
    assert.equal(inst.id, expectId);
    assert.equal(!!inst.tempBattle, expectTemp);
    assert.equal(R.applyEliteGuardBreakGift(run, optId).reason, 'owned', '同幕第 3 层不可重复领取');
  }
  const bad = R.makeRun(12345, 'knight', 0);
  assert.equal(R.applyEliteGuardBreakGift(bad, 'nope').reason, 'unknown');
  assert.equal(R.applyEliteGuardBreakGift(null, 'keep_poying').reason, 'invalid');
});

test('V31F-04 临时牌胜利后移除：removeTempBattleCards 只删 tempBattle 标记牌', () => {
  const run = R.makeRun(12345, 'knight', 0);
  R.applyEliteGuardBreakGift(run, 'temp_poying');
  const before = run.deck.length;
  assert.equal(run.deck.some((c) => c.tempBattle), true);
  assert.equal(R.removeTempBattleCards(run), 1);
  assert.equal(run.deck.length, before - 1);
  assert.equal(run.deck.some((c) => c.tempBattle), false);
  assert.equal(R.removeTempBattleCards(run), 0);
});

test('V31F-05 战前事件文案：中英三选项齐全，字段无缺失', () => {
  const g = R.ELITE_OATH_GIFT;
  assert.equal(g.id, 'elite_oath_gift');
  assert.ok(g.name && g.nameEn && g.text && g.textEn && g.glyph);
  assert.deepEqual(g.options.map((o) => o.id), ['keep_poying', 'keep_duanshi', 'temp_poying']);
  g.options.forEach((o) => {
    assert.ok(o.label && o.labelEn && o.note && o.noteEn, o.id + ' 中英字段完整');
  });
  assert.ok(fs.readFileSync(path.join(ROOT, 'src/ui/render.js'), 'utf8').includes('o.labelEn'), 'renderEvent 支持英文选项');
});

test('V31F-06 余烬残页：第一幕 3 张齐全，莫恩残页在 a1_s5 自动收录', () => {
  assert.deepEqual(Array.from(S.PAGE_IDS), ['iseran', 'vera', 'morn']);
  for (const id of S.PAGE_IDS) {
    const pg = S.PAGES[id];
    const n = pg.lines.reduce((x, l) => x + S.countZh(l.zh), 0);
    assert.ok(n >= 60 && n <= 80, id + ' 残页字数 60–80：' + n);
    assert.ok(pg.title && pg.titleEn && pg.lines.every((l) => l.zh && l.en), id + ' 中英齐全');
  }
  assert.equal(S.BEATS.a1_s5.autoPage, 'morn');
  assert.equal(S.PAGES.iseran && S.PAGES.vera && S.PAGES.morn && true, true);
  // a1_s3 篝火可选拿薇拉残页；a1_s4_post 守誓者战后可选拿伊瑟兰残页
  assert.ok(S.BEATS.a1_s3.choice.options.some((o) => o.effect === 'page:vera'));
  assert.ok(S.BEATS.a1_s4_post.choice.options.some((o) => o.effect === 'page:iseran'));
});

test('V31F-07 图鉴短篇：3 张集齐解锁，数据中英齐全', () => {
  const st = S.SHORT_STORY;
  assert.ok(st && st.id === 'embershort' && st.title && st.titleEn);
  assert.ok(st.lines.length >= 3 && st.lines.some((l) => l.zh.indexOf('奥瑞克') >= 0));
  st.lines.forEach((l) => assert.ok(l.zh && l.en));
  const src = fs.readFileSync(path.join(ROOT, 'src/ui/v30.js'), 'utf8');
  assert.ok(src.includes("key: 'embershort'") && src.includes("pageCnt >= 3"), '图鉴读取 3/3 解锁短篇');
  assert.ok(src.includes("key: 'emberpage:' + id"), '图鉴可回看单张残页');
});

test('V31F-08 余烬残忆：额外存档槽 / 牌背购买、扣费与旧档清洗', () => {
  assert.ok(E.COSTS.slot > 0 && E.COSTS.back > 0);
  const rich = Object.assign(E.emptyState(), { memory: 100, total: 100 });
  const a = E.buyExtraSlot(rich);
  assert.equal(a.ok, true); assert.equal(a.state.extraSlot, true); assert.equal(a.state.memory, 100 - E.COSTS.slot);
  assert.equal(E.buyExtraSlot(a.state).reason, 'owned');
  const b = E.buyCardBack(a.state);
  assert.equal(b.ok, true); assert.equal(b.state.cardBack, true); assert.equal(b.state.memory, 100 - E.COSTS.slot - E.COSTS.back);
  assert.equal(E.buyCardBack(b.state).reason, 'owned');
  const poor = E.buyExtraSlot(E.emptyState());
  assert.equal(poor.ok, false); assert.equal(poor.reason, 'poor');
  const dirty = E.normalizeState({ version: 1, memory: 5, extraSlot: 'yes', cardBack: 1 });
  assert.equal(dirty.extraSlot, false); assert.equal(dirty.cardBack, false);
  const kept = E.normalizeState({ version: 1, memory: 5, extraSlot: true, cardBack: true });
  assert.equal(kept.extraSlot, true); assert.equal(kept.cardBack, true);
  assert.equal(E.hasExtraSlot(kept), true); assert.equal(E.hasCardBack(kept), true);
  // 旧档（无 extraSlot/cardBack 字段）回落 false
  const old = E.normalizeState({ version: 1, memory: 12, total: 20, starters: { knight: 'duanshi' }, potion: true });
  assert.equal(old.extraSlot, false); assert.equal(old.cardBack, false);
  assert.equal(old.starters.knight, 'duanshi');
});

test('V31F-09 额外存档槽与牌背接线：save.js 动态 4 槽、v25 第 6 款牌背', () => {
  const saveSrc = fs.readFileSync(path.join(ROOT, 'src/core/save.js'), 'utf8');
  assert.ok(saveSrc.includes("4: 'cb.save.slot4.v1'") && saveSrc.includes('function maxSaveSlots'));
  assert.ok(saveSrc.includes('SAVE_SLOT_MAX, ACTIVE_SLOT_KEY'));
  assert.ok(saveSrc.includes('maxSaveSlots, slotKey'));
  assert.ok(saveSrc.includes('extraSlot === true'));
  const metaSrc = fs.readFileSync(path.join(ROOT, 'src/flow/meta.js'), 'utf8');
  assert.ok(metaSrc.includes('CardSave.maxSaveSlots') && metaSrc.includes('余烬残忆可解锁第 4 存档槽'));
  const c = V25.COLLECT;
  assert.equal(c.back.length, 6);
  const page = c.back.find((x) => x.id === 'page');
  assert.ok(page && page.req === 'ember_back' && page.nameEn && page.sourceEn);
  assert.ok(fs.readFileSync(path.join(ROOT, 'src/ui/v30.js'), 'utf8').includes("buyExtraSlot") && fs.readFileSync(path.join(ROOT, 'src/ui/v30.js'), 'utf8').includes("buyCardBack"));
});

test('V31F-10 RISK-06 窄屏微教学气泡：≤520px 网格布局不挤压正文/按钮', () => {
  const css = fs.readFileSync(path.join(ROOT, 'src/ui/theme-v30.css'), 'utf8');
  assert.ok(css.indexOf('@media (max-width: 520px)') >= 0, '存在 ≤520px 窄屏媒体查询');
  assert.ok(css.includes('.v31-tip-k { grid-area: k') && css.includes('.v31-tip-off { grid-area: off') && css.includes('overflow-y: auto'));
});
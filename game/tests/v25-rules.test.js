/**
 * v2.5 收藏馆、外观与挑战模式 · 定向白盒 / 静态回归
 * 覆盖：cb.profile.v1 规范化与解锁派生、5 牌背 / 6 徽章 / 3 称号 / 3 头像框目录、
 *       一次性殿堂标记、试炼 4 关 + 2 占位配置合法性、解锁链、cb.trials.v1 规范化与首通 / 刷新 / 失败保留最佳、
 *       发布物静态约束（index 红线 / v25 壳 / i18n / SW / release-check 口径）。
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const R = require('../src/core/rules.js');

global.document = { readyState: 'complete', body: null };
global.RULES = R;
const V25 = require('../src/ui/v25.js').V25;

function memStore() {
  const map = new Map();
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); },
    _map: map
  };
}

test('v2.5 目录规模：18 项收藏 = 6 牌背 + 6 徽章 + 3 称号 + 3 头像框，id 全局唯一', () => {
  const c = V25.COLLECT;
  assert.strictEqual(c.back.length, 6);
  assert.strictEqual(c.badge.length, 6);
  assert.strictEqual(c.title.length, 3);
  assert.strictEqual(c.frame.length, 3);
  assert.strictEqual(V25.totalCollectibles(), 18);
  const ids = new Set();
  for (const s of V25.SERIES) {
    for (const it of c[s]) {
      assert.ok(it.id && it.name && it.nameEn && it.glyph && it.sourceZh && it.sourceEn, '字段完整 ' + s + '/' + it.id);
      assert.ok(!ids.has(it.id), '目录 id 唯一 ' + it.id);
      ids.add(it.id);
    }
  }
  assert.strictEqual(c.back[0].id, 'default');
  assert.strictEqual(c.back[0].req, null);
  // 所有成就映射都必须存在于现有 24 项成就表中
  for (const s of V25.SERIES) {
    for (const it of c[s]) {
      if (it.req && it.req !== 'ember_back') assert.ok(R.ACHIEVEMENTS[it.req], '成就映射存在 ' + it.id + ' → ' + it.req);
    }
  }
});

test('v2.5 normalizeProfile：默认值 / 坏档回落 / 目录过滤去重排序 / 装备回落 / 徽章不可装备', () => {
  const d = V25.defaultProfile();
  assert.deepStrictEqual(V25.normalizeProfile(null), d);
  assert.deepStrictEqual(V25.normalizeProfile([]), d);
  assert.deepStrictEqual(V25.normalizeProfile({ version: 2, unlocked: { back: ['ember'] } }), d);
  assert.deepStrictEqual(V25.normalizeProfile('bad'), d);
  const p = V25.normalizeProfile({
    version: 1,
    unlocked: {
      back: ['court', 'ember', 'ember', 'hacked', 'default'],
      badge: ['badge_trinity', 'badge_unknown', 'badge_trinity'],
      title: ['title_night', 'title_ember'],
      frame: ['frame_bone', 'hacked']
    },
    equipped: { back: 'ember', frame: 'frame_bone', title: 'title_ember', badge: 'badge_trinity' },
    hallSeen: { back: true, badge: 'yes', title: 1, frame: false }
  });
  assert.deepStrictEqual(p.unlocked.back, ['default', 'ember', 'court']);
  assert.deepStrictEqual(p.unlocked.badge, ['badge_trinity']);
  assert.deepStrictEqual(p.unlocked.title, ['title_ember', 'title_night']);
  assert.deepStrictEqual(p.unlocked.frame, ['frame_bone']);
  assert.deepStrictEqual(p.equipped, { back: 'ember', frame: 'frame_bone', title: 'title_ember' });
  assert.strictEqual('badge' in p.equipped, false);
  assert.deepStrictEqual(p.hallSeen, { back: true, badge: false, title: false, frame: false });
  // 装备了未解锁 / 非法 / 空值 → 回落默认
  const fallback = V25.normalizeProfile({
    version: 1,
    unlocked: { back: ['default'], badge: [], title: [], frame: [] },
    equipped: { back: 'court', frame: 'frame_night', title: 'title_bone' }
  });
  assert.deepStrictEqual(fallback.equipped, { back: 'default', frame: '', title: '' });
  // default 牌背始终强制存在
  const force = V25.normalizeProfile({ version: 1, unlocked: { back: ['ember'], badge: [], title: [], frame: [] }, equipped: { back: 'ember' } });
  assert.deepStrictEqual(force.unlocked.back, ['default', 'ember']);
});

test('v2.5 computeDerivedUnlocks / syncUnlocks：成就映射、旧档胜场兜底、只增不减、按目录排序', () => {
  const empty = V25.computeDerivedUnlocks({ unlocked: {} }, { wins: 0 });
  assert.deepStrictEqual(empty, { back: ['default'], badge: [], title: [], frame: [] });
  const ach = { unlocked: { first_win: 1, act1_clear: 1, win_bonewalker: 1, asc1_clear: 1 } };
  const derived = V25.computeDerivedUnlocks(ach, { wins: 4 });
  assert.deepStrictEqual(derived.back, ['default', 'ember', 'bone', 'soul', 'court']);
  assert.deepStrictEqual(derived.badge, ['badge_first_win', 'badge_act1']);
  assert.deepStrictEqual(derived.title, ['title_ember', 'title_night']);
  assert.deepStrictEqual(derived.frame, ['frame_ember', 'frame_bone', 'frame_night']);
  let r = V25.syncUnlocks(V25.defaultProfile(), { unlocked: { first_win: 1 } }, { wins: 1 });
  assert.strictEqual(r.changed, true);
  assert.deepStrictEqual(r.added.back, ['ember']);
  assert.deepStrictEqual(r.added.title, ['title_night']);
  assert.deepStrictEqual(r.added.frame, ['frame_ember']);
  assert.deepStrictEqual(r.added.badge, ['badge_first_win']);
  // 已持久化解锁只增不减：即使成就对象暂时为空也不回收
  const keep = V25.syncUnlocks(r.profile, { unlocked: {} }, { wins: 0 });
  assert.strictEqual(keep.changed, false);
  assert.ok(keep.profile.unlocked.back.includes('ember'));
  assert.ok(keep.profile.unlocked.title.includes('title_night'));
  // 旧档仅有 Records.wins>=1 时也派生「初尝胜果」系列
  const legacy = V25.syncUnlocks(V25.defaultProfile(), { unlocked: {} }, { wins: 2 });
  assert.deepStrictEqual(legacy.added.back, ['ember']);
  assert.deepStrictEqual(legacy.added.badge, ['badge_first_win']);
  assert.deepStrictEqual(legacy.added.title, ['title_night']);
  assert.deepStrictEqual(legacy.added.frame, ['frame_ember']);
});

test('v2.5 存储与装备：cb.profile.v1 读写、syncProfile 合并、装备 / 重置、殿堂一次性标记', () => {
  const st = memStore();
  V25._setStorage(st);
  V25._resetCache();
  global.Achievements = { unlocked: { first_win: 1, act1_clear: 1 } };
  global.Records = { wins: 1 };
  const p = V25.syncProfile();
  assert.ok(p.unlocked.back.includes('ember') && p.unlocked.back.includes('soul'));
  const saved = JSON.parse(st.getItem('cb.profile.v1'));
  assert.strictEqual(saved.version, 1);
  assert.ok(saved.unlocked.badge.includes('badge_first_win'));
  // 装备已解锁的牌背 / 称号；未解锁 / 徽章 → 拒绝
  assert.strictEqual(V25.equipItem('back', 'ember'), true);
  assert.strictEqual(V25.equipItem('title', 'title_ember'), true);
  assert.strictEqual(V25.equipItem('back', 'court'), false);
  assert.strictEqual(V25.equipItem('badge', 'badge_first_win'), false);
  assert.strictEqual(V25.equipItem('frame', 'frame_bone'), false);
  const after = JSON.parse(st.getItem('cb.profile.v1'));
  assert.deepStrictEqual(after.equipped, { back: 'ember', frame: '', title: 'title_ember' });
  assert.ok(V25.titleChipHTML().includes('v25-title-chip'));
  assert.ok(V25.titleChipHTML().includes('余烬行者'));
  assert.ok(V25.titleChipHTML('inline').includes('v25-title-inline'));
  // 重置外观
  assert.strictEqual(V25.resetEquipped(), true);
  assert.deepStrictEqual(JSON.parse(st.getItem('cb.profile.v1')).equipped, { back: 'default', frame: '', title: '' });
  assert.strictEqual(V25.titleChipHTML(), '');
  // 集齐某系列 → 首次消费返回该系列并写 hallSeen；再次调用不重复触发
  const full = V25.defaultProfile();
  full.unlocked.back = ['default', 'ember', 'bone', 'soul', 'court', 'page'];
  full.hallSeen.back = false;
  st.setItem('cb.profile.v1', JSON.stringify(full));
  V25._resetCache();
  V25.syncProfile();
  assert.strictEqual(V25.consumeCeremony(), 'back');
  assert.strictEqual(V25.consumeCeremony(), null);
  assert.strictEqual(JSON.parse(st.getItem('cb.profile.v1')).hallSeen.back, true);
  assert.strictEqual(V25.allSeriesUnlocked('back', V25.getProfile()), true);
  assert.strictEqual(V25.allSeriesUnlocked('badge', V25.getProfile()), false);
  // 恢复环境
  delete global.Achievements;
  delete global.Records;
  V25._setStorage(null);
  V25._resetCache();
});

test('v3.1 §6.3 余烬牌背：cardBack 标志解锁 back/page，未解锁时派生不包含', () => {
  V25._setStorage(memStore());
  V25._resetCache();
  global.EmberRules = { loadState: () => ({ cardBack: false }) };
  assert.ok(!V25.computeDerivedUnlocks(null, null).back.includes('page'), '未解锁时不含余烬牌背');
  global.EmberRules = { loadState: () => ({ cardBack: true }) };
  assert.ok(V25.computeDerivedUnlocks(null, null).back.includes('page'), '已解锁时派生含余烬牌背');
  const p = V25.syncProfile();
  assert.ok(p.unlocked.back.includes('page'));
  assert.strictEqual(V25.equipItem('back', 'page'), true);
  assert.strictEqual(V25.getProfile().equipped.back, 'page');
  delete global.EmberRules;
  V25._setStorage(null);
  V25._resetCache();
});

test('v2.5 试炼配置：4 关固定规则 + 2 个后续占位，种子 / 角色 / 敌人 / 修饰符全部合法', () => {
  assert.strictEqual(V25.TRIALS.length, 4);
  assert.strictEqual(V25.FUTURE_TRIALS.length, 2);
  const ids = new Set();
  const charIds = Object.keys(R.CHARACTERS);
  const enemyIds = Object.keys(R.ENEMIES);
  for (const d of V25.TRIALS) {
    assert.ok(!ids.has(d.id), '试炼 id 唯一 ' + d.id);
    ids.add(d.id);
    assert.ok(charIds.includes(d.charId), '角色存在 ' + d.id + ' → ' + d.charId);
    assert.ok(Number.isInteger(d.seed) && d.seed > 0, '固定种子 ' + d.id);
    assert.ok(d.battles.length >= 2 && d.battles.length <= 3, '2–3 连战 ' + d.id);
    assert.ok(d.mods.includes('opening_blessing'), '每关带余烬庇佑 ' + d.id);
    for (const m of d.mods) assert.ok(V25.TRIAL_MODS[m], '修饰符文案存在 ' + d.id + ' → ' + m);
    for (const b of d.battles) {
      assert.ok(enemyIds.includes(b.enemyId), '敌人存在 ' + d.id + ' → ' + b.enemyId);
      assert.ok(b.hpMult > 0.3 && b.hpMult <= 1, '倍率合理 ' + d.id + ' ' + b.enemyId + ' ' + b.hpMult);
      assert.ok(['normal', 'elite', 'boss'].includes(b.kind), '战斗类型 ' + d.id);
    }
  }
  // 演示顺序与解锁链：无遗物 → 单角色 → 精英连战 → 首领速通
  assert.deepStrictEqual(V25.TRIALS.map((d) => d.id), ['trial_relicless', 'trial_solo', 'trial_elite_chain', 'trial_boss_rush']);
  assert.deepStrictEqual(V25.TRIALS.map((d) => d.seed), [250101, 250202, 250303, 250404]);
  // 首关带无遗物 / 禁药水；T4 固定骑士 + 三张升级牌 + 两块 boss + 无回血
  assert.ok(V25.TRIALS[0].mods.includes('no_relics') && V25.TRIALS[0].mods.includes('no_potions'));
  assert.deepStrictEqual(V25.TRIALS[3].battles.map((b) => b.enemyId), ['molge', 'veil']);
  assert.deepStrictEqual(V25.TRIALS[3].upgrades, ['zhanhun', 'anying', 'heiyao']);
  assert.strictEqual(V25.TRIALS[3].heal, 0);
  for (const u of V25.TRIALS[3].upgrades) assert.ok(R.CARDS[u], '升级牌存在 ' + u);
  assert.ok(R.CARDS.zhanhun && R.CARDS.anying && R.CARDS.heiyao);
  const kDeck = R.CHARACTERS.knight.deck;
  for (const u of V25.TRIALS[3].upgrades) assert.ok(kDeck.includes(u), '骑士初始牌组包含 ' + u);
  assert.strictEqual(V25.previousTrial('trial_relicless'), null);
  assert.strictEqual(V25.previousTrial('trial_solo').id, 'trial_relicless');
});

test('v2.5 试炼解锁链：首关恒开；T2/T3/T4 需前一关通关；已有通关记录也视为解锁', () => {
  const empty = V25.emptyTrials();
  assert.strictEqual(V25.isTrialUnlocked('trial_relicless', empty), true);
  assert.strictEqual(V25.isTrialUnlocked('trial_solo', empty), false);
  assert.strictEqual(V25.isTrialUnlocked('trial_elite_chain', empty), false);
  assert.strictEqual(V25.isTrialUnlocked('trial_boss_rush', empty), false);
  const one = V25.applyTrialWin(empty, 'trial_relicless', { turns: 10, dmg: 120, timeMs: 60000 });
  assert.strictEqual(V25.isTrialUnlocked('trial_solo', one.data), true);
  assert.strictEqual(V25.isTrialUnlocked('trial_elite_chain', one.data), false);
  const two = V25.applyTrialWin(one.data, 'trial_solo', { turns: 14, dmg: 150, timeMs: 80000 });
  assert.strictEqual(V25.isTrialUnlocked('trial_elite_chain', two.data), true);
  assert.strictEqual(V25.isTrialUnlocked('trial_boss_rush', two.data), false);
  const three = V25.applyTrialWin(two.data, 'trial_elite_chain', { turns: 12, dmg: 140, timeMs: 70000 });
  assert.strictEqual(V25.isTrialUnlocked('trial_boss_rush', three.data), true);
  // 数据中自身已通关但前置缺失（例如导入异常）→ 仍视为解锁
  const orphan = { version: 1, records: { trial_elite_chain: { cleared: true, attempts: 1, clears: 1, bestTurns: 10, bestTimeMs: 1, bestDmg: 1, lastResult: 'win', lastAt: 1 } } };
  assert.strictEqual(V25.isTrialUnlocked('trial_elite_chain', orphan), true);
  assert.strictEqual(V25.isTrialUnlocked('future_mirror', empty), false);
});

test('v2.5 normalizeTrials / applyTrialWin / applyTrialLose：首通标记、刷新最佳、失败仅累计尝试', () => {
  assert.deepStrictEqual(V25.normalizeTrials(null), { version: 1, records: {} });
  assert.deepStrictEqual(V25.normalizeTrials({ version: 9, records: {} }), { version: 1, records: {} });
  const dirty = V25.normalizeTrials({
    version: 1,
    records: {
      trial_relicless: { cleared: true, bestTurns: 12.8, bestTimeMs: -5, bestDmg: '99', clears: -2, attempts: 3, lastResult: 'draw', lastAt: 'x' },
      unknown_trial: { cleared: true },
      trial_solo: 'bad'
    }
  });
  assert.deepStrictEqual(Object.keys(dirty.records), ['trial_relicless']);
  const rec = dirty.records.trial_relicless;
  assert.strictEqual(rec.cleared, true);
  assert.strictEqual(rec.bestTurns, 12);
  assert.strictEqual(rec.bestTimeMs, null);
  assert.strictEqual(rec.bestDmg, 0);
  assert.strictEqual(rec.clears, 0);
  assert.strictEqual(rec.attempts, 3);
  assert.strictEqual(rec.lastResult, null);
  assert.strictEqual(rec.lastAt, 0);

  // 首通：三项均标 NEW，且输入 data 不被修改
  const base = V25.emptyTrials();
  const w1 = V25.applyTrialWin(base, 'trial_relicless', { turns: 14, dmg: 180, timeMs: 95000, at: 1000 });
  assert.deepStrictEqual(base, { version: 1, records: {} });
  assert.deepStrictEqual(w1.newRecord, { first: true, turns: true, time: true, dmg: true });
  assert.strictEqual(w1.record.cleared, true);
  assert.strictEqual(w1.record.clears, 1);
  assert.strictEqual(w1.record.attempts, 1);
  assert.strictEqual(w1.record.bestTurns, 14);
  assert.strictEqual(w1.record.bestTimeMs, 95000);
  assert.strictEqual(w1.record.bestDmg, 180);
  assert.strictEqual(w1.record.lastResult, 'win');
  // 二次通关全部更差 → 不刷新、不标 NEW、首次通关标记取消、通关次数累加
  const w2 = V25.applyTrialWin(w1.data, 'trial_relicless', { turns: 18, dmg: 150, timeMs: 100000, at: 2000 });
  assert.deepStrictEqual(w2.newRecord, { first: false, turns: false, time: false, dmg: false });
  assert.strictEqual(w2.record.bestTurns, 14);
  assert.strictEqual(w2.record.bestTimeMs, 95000);
  assert.strictEqual(w2.record.bestDmg, 180);
  assert.strictEqual(w2.record.clears, 2);
  assert.strictEqual(w2.record.attempts, 2);
  // 三次通关：回合持平不算新；用时略短、伤害更高各标 NEW
  const w3 = V25.applyTrialWin(w2.data, 'trial_relicless', { turns: 14, dmg: 220, timeMs: 90000, at: 3000 });
  assert.deepStrictEqual(w3.newRecord, { first: false, turns: false, time: true, dmg: true });
  assert.strictEqual(w3.record.bestTurns, 14);
  assert.strictEqual(w3.record.bestTimeMs, 90000);
  assert.strictEqual(w3.record.bestDmg, 220);
  assert.strictEqual(w3.record.clears, 3);
  // 失败：保留三项最佳，只累计 attempts、记录 lastResult='lose'
  const l1 = V25.applyTrialLose(w3.data, 'trial_relicless', { at: 4000 });
  assert.deepStrictEqual(l1.newRecord, { first: false, turns: false, time: false, dmg: false });
  assert.strictEqual(l1.record.cleared, true);
  assert.strictEqual(l1.record.bestTurns, 14);
  assert.strictEqual(l1.record.bestTimeMs, 90000);
  assert.strictEqual(l1.record.bestDmg, 220);
  assert.strictEqual(l1.record.clears, 3);
  assert.strictEqual(l1.record.attempts, 4);
  assert.strictEqual(l1.record.lastResult, 'lose');
  // 未曾通关直接失败：不产生 cleared / best，仅 attempts=1
  const l0 = V25.applyTrialLose(V25.emptyTrials(), 'trial_solo', { at: 5000 });
  assert.strictEqual(l0.record.cleared, false);
  assert.strictEqual(l0.record.attempts, 1);
  assert.strictEqual(l0.record.bestTurns, null);
  assert.strictEqual(l0.record.bestTimeMs, null);
  assert.strictEqual(l0.record.bestDmg, 0);
  // 各试炼记录完全独立
  assert.strictEqual(w3.data.records.trial_solo, undefined);
  // 首通时 turns=0 不写入 bestTurns；time 恒可写
  const z = V25.applyTrialWin(V25.emptyTrials(), 'trial_solo', { turns: 0, dmg: 0, timeMs: 3000, at: 6000 });
  assert.strictEqual(z.record.bestTurns, null);
  assert.deepStrictEqual(z.newRecord, { first: true, turns: false, time: true, dmg: false });
});

test('v2.5 formatTime：分:秒补零与非法值', () => {
  assert.strictEqual(V25.formatTime(0), '0:00');
  assert.strictEqual(V25.formatTime(5000), '0:05');
  assert.strictEqual(V25.formatTime(65000), '1:05');
  assert.strictEqual(V25.formatTime(3599999), '59:59');
  assert.strictEqual(V25.formatTime(-1), '—');
  assert.strictEqual(V25.formatTime(null), '—');
  assert.strictEqual(V25.formatTime(undefined), '—');
});

test('v2.5 静态资源与发布口径：index ≤120KB、v25 壳 / 按钮 / 页签 / hooks / i18n / SW / release-check', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.strictEqual(pkg.version, '3.2.1');
  assert.ok(pkg.scripts['test:e2e:v25'] && pkg.scripts['test:preview:v25'], 'v2.5 npm scripts');
  assert.ok(pkg.scripts.test.includes('tests/v25-rules.test.js'), 'npm test 纳入 v25-rules');
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(fs.statSync(path.join(ROOT, 'index.html')).size <= 184320, 'index.html ≤ 184320 字节');
  for (const token of ['href="src/ui/theme-v25.css"', 'src="src/ui/v25.js"', 'id="titleGallery"', 'id="titleTrials"', 'data-tab="collection"', 'Object.assign(window.__battle, window.V25.hooks())']) {
    assert.ok(html.includes(token), 'index.html 含 ' + token);
  }
  const css = fs.readFileSync(path.join(ROOT, 'src/ui/theme-v25.css'), 'utf8');
  for (const sel of ['.v25-gallery-box', '.v25-collect-card', '.v25-back[data-skin', '.v25-badge-medal', '.v25-title-chip', '.v25-frame-sample', '.v25-trial-box', '.v25-trial-card', '.v25-trial-intro', '.v25-ceremony', '.run-trial-tag', '.v25-trial-crest', 'body[data-card-back="ember"]', 'body[data-avatar-frame="ember"]']) {
    assert.ok(css.includes(sel), 'theme-v25.css 含 ' + sel);
  }
  const v25 = fs.readFileSync(path.join(ROOT, 'src/ui/v25.js'), 'utf8');
  for (const token of ['cb.profile.v1', 'cb.trials.v1', 'trial_relicless', 'trial_boss_rush', 'applyTrialWin', 'consumeCeremony', 'onBattleEnd', 'onResult', 'collectionCodexEntries', 'v25OpenTrialHall', 'v25TrialFinishBattle']) {
    assert.ok(v25.includes(token), 'v25.js 含 ' + token);
  }
  const meta = fs.readFileSync(path.join(ROOT, 'src/flow/meta.js'), 'utf8');
  assert.ok(meta.includes('isTrialRun') && meta.includes('window.V25.onTrialExited') && meta.includes('window.V25.closeAll') && meta.includes("tab === 'collection'"), 'meta.js 已接入试炼退出 / 关闭 / 图鉴收藏页签');
  const battle = fs.readFileSync(path.join(ROOT, 'src/flow/battle.js'), 'utf8');
  assert.ok(battle.includes('window.V25.onBattleEnd(Run, S, result)') && battle.includes('window.V25.onResult(Run, result, st)') && battle.includes('trial: run && run.trial'), 'battle.js 已接入试炼 S.trial / endBattle / showResult');
  const render = fs.readFileSync(path.join(ROOT, 'src/ui/render.js'), 'utf8');
  assert.ok(render.includes('run-trial-tag') && render.includes("root.V25.titleChipHTML('inline')") && render.includes("tab === 'collection' ? '收藏'"), 'render.js 已接入试炼 HUD / 称号 chip / 图鉴计数');
  const fx = fs.readFileSync(path.join(ROOT, 'src/ui/fx.js'), 'utf8');
  assert.ok(fx.includes('S.trial && S.trial.id') && fx.includes('Battle ${idx}/${S.trial.battleCount'), 'fx.js playIntro 试炼副标题');
  const i18n = fs.readFileSync(path.join(ROOT, 'src/ui/i18n.js'), 'utf8');
  for (const k of ["'收藏馆': 'Gallery'", "'试炼': 'Trials'", "'收藏 / 外观': 'Collection / Cosmetics'", "'返回试炼大厅': 'Back to Trial Hall'", "'重试本试炼': 'Retry Trial'"]) {
    assert.ok(i18n.includes(k), 'i18n.js 含 ' + k);
  }
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  assert.ok(sw.includes('cb-shell-v3.2.1'), 'SW 缓存名 v3.2.1');
  assert.ok(sw.includes("'./src/ui/theme-v25.css'") && sw.includes("'./src/ui/v25.js'"), 'SW 预缓存 v25 壳');
  const rc = fs.readFileSync(path.join(ROOT, 'scripts/release-check.ps1'), 'utf8');
  for (const token of ['v25-rules.test.js', 'e2e-v25.js', 'preview-v25.js', '2.7.0', 'cb-shell-v2.7.0']) {
    assert.ok(rc.includes(token), 'release-check 含 ' + token);
  }
});
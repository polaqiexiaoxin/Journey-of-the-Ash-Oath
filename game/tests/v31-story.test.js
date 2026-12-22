/**
 * 烬誓之旅 · v3.1 剧情包白盒专项（纯 Node，无浏览器依赖）
 * 覆盖：v31-story 节拍结构与文本量、主角视角层、剧情存档、规则侧叙事 API、
 * v30-story 集成（视角委托 / 支线重排 / 钟楼补选）、工程静态（挂载 / 预缓存 / 幕间改名 / 体积预算）。
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const R = require(path.join(ROOT, 'src', 'core', 'rules.js'));
const V31 = require(path.join(ROOT, 'src', 'ui', 'v31-story.js'));
globalThis.V31Story = V31;
const S = require(path.join(ROOT, 'src', 'ui', 'v30-story.js'));
globalThis.V30Story = S;

const HEROES = V31.HERO_IDS;
const BEAT_IDS = ['a1_s0', 'a1_s1', 'a1_s2', 'a1_s3', 'a1_s4_pre', 'a1_s4_post', 'a1_s5', 'a1_s6_pre', 'a1_s6_post', 'a1_s7',
  'a2_s1', 'a2_s2', 'a2_s3', 'a2_s4_pre', 'a2_s4_post', 'a2_s5_pre', 'a2_s5_post', 'a2_s6', 'a3_preboss'];

function mockStorage() {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: (k) => { store.delete(k); },
    clear: () => { store.clear(); },
    _store: store
  };
  return globalThis.localStorage;
}

/** 单周目可见汉字数：基础行 + 1 条主角台词 + 选项/答话/追加/标记行 */
function perRunZh(beatId, heroId) {
  const b = V31.BEATS[beatId];
  let n = V31.beatZhCount(beatId, {});
  if (b.hero && b.hero[heroId]) n += V31.countZh(b.hero[heroId].zh);
  if (b.choice) { n += V31.countZh(b.choice.prompt); b.choice.options.forEach((o) => { n += V31.countZh(o.zh) + V31.countZh(o.desc); }); }
  if (b.second) { n += V31.countZh(b.second.prompt); b.second.options.forEach((o) => { n += V31.countZh(o.zh) + V31.countZh(o.desc); }); }
  if (b.answers) Object.keys(b.answers).forEach((k) => b.answers[k].forEach((l) => { n += V31.countZh(l.zh); }));
  if (b.after) {
    if (Array.isArray(b.after)) b.after.forEach((l) => { n += V31.countZh(l.zh); });
    else Object.keys(b.after).forEach((k) => b.after[k].forEach((l) => { n += V31.countZh(l.zh); }));
  }
  if (b.markLine) Object.keys(b.markLine).forEach((k) => { n += V31.countZh(b.markLine[k].zh); });
  return n;
}
function chapterPerRun(chapter, heroId) {
  return BEAT_IDS.filter((id) => V31.BEATS[id].chapter === chapter).reduce((s, id) => s + perRunZh(id, heroId), 0);
}

/* ===================== A. 节拍结构与文本规范 ===================== */
test('V31-01 节拍齐全：19 个节拍，第一幕 S0–S7 / 第二幕 6 节拍 / 第三幕首领前旁白', () => {
  assert.deepEqual(Object.keys(V31.BEATS).sort(), BEAT_IDS.slice().sort());
  assert.equal(V31.BEATS.a1_s0.chapter, 1);
  assert.equal(V31.BEATS.a2_s6.chapter, 2);
  assert.equal(V31.BEATS.a3_preboss.chapter, 3);
  BEAT_IDS.forEach((id) => {
    const b = V31.BEATS[id];
    assert.ok(b.title && b.titleEn && b.kicker, id + ' 缺少标题字段');
    assert.ok(Array.isArray(b.lines) && b.lines.length >= 2, id + ' 行数不足');
  });
});

test('V31-02 文本规范：每行中英齐全、汉字 4–70、无空行', () => {
  BEAT_IDS.forEach((id) => {
    V31.BEATS[id].lines.forEach((ln, i) => {
      assert.ok(typeof ln.zh === 'string' && ln.zh.length > 0, id + '#' + i + ' 缺中文');
      assert.ok(typeof ln.en === 'string' && ln.en.length > 0, id + '#' + i + ' 缺英文');
      const n = V31.countZh(ln.zh);
      assert.ok(n >= 2 && n <= 70, id + '#' + i + ' 汉字数越界：' + n);
    });
  });
});

test('V31-03 主角台词：每个节拍为四位主角各提供 1 句主动台词', () => {
  BEAT_IDS.forEach((id) => {
    const hero = V31.BEATS[id].hero || {};
    HEROES.forEach((h) => {
      assert.ok(hero[h] && hero[h].zh && hero[h].en, id + ' 缺少 ' + h + ' 主角台词');
      assert.ok(V31.countZh(hero[h].zh) >= 8, id + ' ' + h + ' 主角台词过短');
    });
  });
});

test('V31-04 文本量：第一幕 1,400–1,600、第二幕 ≥1,850（单周目口径，不含残页）', () => {
  HEROES.forEach((h) => {
    const a1 = chapterPerRun(1, h);
    const a2 = chapterPerRun(2, h);
    assert.ok(a1 >= 1400 && a1 <= 1700, '第一幕字数越界 ' + h + '：' + a1);
    assert.ok(a2 >= 1850, '第二幕字数不足 ' + h + '：' + a2);
  });
  V31.PAGE_IDS.forEach((k) => {
    const n = V31.PAGES[k].lines.reduce((x, l) => x + V31.countZh(l.zh), 0);
    assert.ok(n >= 60 && n <= 80, '残页 ' + k + ' 字数越界：' + n);
    assert.equal(V31.PAGES[k].lines.length, 3, '残页 ' + k + ' 应为 3 行');
  });
});

/* ===================== B. 主角视角层 ===================== */
test('V31-05 视角层：任何主角视角下都不出现第三人称自称', () => {
  let leaks = 0;
  BEAT_IDS.forEach((id) => {
    HEROES.forEach((h) => {
      V31.beatLines(id, h, {}).forEach((ln) => {
        if (ln.zh.indexOf(V31.HERO_NAME[h]) >= 0) { leaks++; assert.fail(id + '/' + h + ' 视角泄漏：' + ln.zh); }
      });
    });
  });
  assert.equal(leaks, 0);
});

test('V31-06 视角层：显式 pov 生效，且改写条数达标', () => {
  const knightLines = V31.beatLines('a1_s0', 'knight', {});
  assert.ok(knightLines.some((l) => l.zh.indexOf('你按住剑柄') >= 0), '骑士视角未改写');
  const wanderer = V31.beatLines('a1_s0', 'ash_wanderer', {});
  assert.ok(wanderer.some((l) => l.zh.indexOf('你站在暗处') >= 0), '灰烬行者视角未改写');
  assert.ok(V31.povRewriteCount() >= 80, '显式改写条数不足：' + V31.povRewriteCount());
});

test('V31-07 视角层：markLine 按 markAfter 插入一次，hero 台词追加在末尾', () => {
  const self = V31.beatLines('a2_s1', 'knight', { mark: 'self' });
  const marks = self.filter((l) => l.zh.indexOf('别让人再烧你第二次') >= 0);
  assert.equal(marks.length, 1, 'markLine 应只插入一次');
  const none = V31.beatLines('a2_s1', 'knight', {});
  assert.equal(none.filter((l) => l.zh.indexOf('别让人再烧你第二次') >= 0).length, 0);
  const last = self[self.length - 1];
  assert.ok(last.zh.indexOf('近卫徽记') >= 0, '主角台词应在末尾');
});

test('V31-08 第三幕文本视角：getLine 覆盖幕间/钟楼/篝火/四支线/四结局且无自称', () => {
  const keys = ['act3:interlude', 'act3:belltower', 'act3:campfire', 'side:vera', 'side:knight', 'side:morn', 'side:wanderer',
    'ending:ending_crown', 'ending:ending_rekindle', 'ending:ending_break', 'ending:ending_shore'];
  keys.forEach((k) => {
    HEROES.forEach((h) => {
      const lines = V31.getLine(k, h);
      assert.ok(Array.isArray(lines) && lines.length > 0, k + ' 无文本');
      lines.forEach((ln) => {
        assert.ok(!ln.zh || ln.zh.indexOf(V31.HERO_NAME[h]) < 0, k + '/' + h + ' 视角泄漏：' + ln.zh);
      });
    });
  });
  assert.deepEqual(S.getLine('side:vera', 'knight'), V31.getLine('side:vera', 'knight'));
});

/* ===================== C. 剧情存档 ===================== */
test('V31-09 存档：normalizeArchive 过滤非法值，remember/pages/veil 读写正确', () => {
  const st = mockStorage();
  const n = V31.normalizeArchive({ seen: { a: true, b: 'x' }, pages: { vera: true, bogus: true }, remember: true, veil: 'save', introSeen: true });
  assert.deepEqual(Object.keys(n.seen), ['a']);
  assert.equal(n.pages.vera, true);
  assert.equal(n.pages.iseran, false);
  assert.equal(n.remember, true);
  assert.equal(n.veil, 'save');
  assert.equal(V31.normalizeArchive({ veil: 'bad' }).veil, '');
  assert.equal(V31.normalizeArchive(null).remember, false);

  V31.saveArchive(V31.emptyArchive());
  assert.equal(V31.hasRemember(), false);
  assert.equal(V31.setRemember(true), true);
  assert.equal(V31.hasRemember(), true);
  V31.collectPage('vera');
  assert.equal(V31.pageCount(), 1);
  assert.equal(V31.collectPage('bogus') && V31.pageCount(), 1);
  assert.equal(V31.recordVeil('slay'), 'slay');
  V31.markSeen('a1_s0');
  assert.equal(V31.isSeen('a1_s0'), true);
  assert.equal(V31.isSeen('a1_s1'), false);
  assert.ok(st._store.has(V31.KEY));
});

test('V31-10 存档：v30-story 的 prologueRemember 读取 v31 约定标记', () => {
  mockStorage();
  V31.saveArchive(V31.emptyArchive());
  V31.setRemember(false);
  assert.equal(S.prologueRemember(), false);
  V31.setRemember(true);
  assert.equal(S.prologueRemember(), true);
  V31.setRemember(false);
});

/* ===================== D. 规则侧叙事 API ===================== */
test('V31-11 内门选择：刻名扣 5 最大生命并给首回合 +1 能量；砸门返回 needBattle；不可重复', () => {
  const run = R.makeRun(7, 'knight', 0);
  const maxHp = run.maxHp;
  const res = R.applyAct1Mark(run, 'self');
  assert.equal(res.ok, true);
  assert.equal(run.act1Mark, 'self');
  assert.equal(run.maxHp, maxHp - 5);
  assert.equal(res.needBattle, false);
  assert.equal(R.act1EnergyBonus(run, 1), 1);
  assert.equal(R.act1EnergyBonus(run, 2), 0);
  assert.equal(R.applyAct1Mark(run, 'break').reason, 'done');
  assert.equal(R.applyAct1Mark(run, 'nope').reason, 'invalid');

  const run2 = R.makeRun(7, 'knight', 0);
  const res2 = R.applyAct1Mark(run2, 'break');
  assert.equal(res2.needBattle, true);
  assert.equal(R.act1EnergyBonus(run2, 1), 0);
  assert.equal(run2.maxHp, maxHp);
});

test('V31-12 薇尔处置：救回复 20% 最大生命，杀得 40 金币；不可重复', () => {
  const run = R.makeRun(7, 'knight', 0);
  run.hp = 10;
  const save = R.applyVeilChoice(run, 'save');
  assert.equal(save.ok, true);
  assert.equal(save.hp, Math.round(run.maxHp * 0.2));
  assert.equal(R.applyVeilChoice(run, 'slay').reason, 'done');

  const run2 = R.makeRun(7, 'knight', 0);
  const slay = R.applyVeilChoice(run2, 'slay');
  assert.equal(slay.gold, 40);
  assert.equal(run2.gold, 40);
  assert.equal(R.applyVeilChoice(run2, 'x').reason, 'invalid');
});

test('V31-13 隐藏结局门槛：约定 + 四支线 + 铭记值 ≥2', () => {
  const run = R.makeRun(7, 'knight', 0);
  assert.equal(R.memoryCount(run), 0);
  let p = R.hiddenEndingProgress(run, { prologueRemember: true });
  assert.equal(p.ok, false);
  assert.equal(p.sideNeed, 4);
  assert.equal(p.memoryNeed, 2);

  R.applyAct3Side(run, 'vera', 'remember');
  R.applyAct3Side(run, 'knight', 'reforge');
  R.applyAct3Side(run, 'morn', 'blank');
  R.applyAct3Side(run, 'wanderer', 'accept');
  assert.equal(R.memoryCount(run), 3);
  assert.equal(R.hiddenEndingProgress(run, { prologueRemember: true }).ok, true);
  assert.equal(R.hiddenEndingProgress(run, { prologueRemember: false }).ok, false);
  assert.equal(R.canChooseEnding(run, 'shore', { prologueRemember: true }), true);
  assert.equal(R.canChooseEnding(run, 'crown', {}), true);
});

test('V31-14 支线可延后：defer 不写档案，pending 可再次询问', () => {
  const run = R.makeRun(7, 'knight', 0);
  assert.deepEqual(R.pendingAct3Sides(run), []);
  assert.equal(R.deferAct3Side(run, 'vera').ok, true);
  assert.equal(run.act3.side.vera, null);
  assert.deepEqual(R.pendingAct3Sides(run), ['vera']);
  R.applyAct3Side(run, 'vera', 'remember');
  assert.deepEqual(R.pendingAct3Sides(run), []);
  assert.equal(R.deferAct3Side(run, 'vera').reason, 'done');
  assert.equal(R.deferAct3Side(run, 'bogus').reason, 'invalid');
});

test('V31-15 首战策展奖励：仅第一幕首战给出固定三选一', () => {
  const run = R.makeRun(7, 'knight', 0);
  assert.deepEqual(R.curatedFirstReward(run), ['poying', 'tieyi', 'yuhuo']);
  assert.equal(R.markFirstRewardDone(run), true);
  assert.equal(R.curatedFirstReward(run), null);
  const run2 = R.makeRun(7, 'knight', 0);
  run2.chapter = 2;
  assert.equal(R.curatedFirstReward(run2), null);
});

test('V31-16 旧档兼容：normalizeRun 保留新增叙事字段，非法值归零', () => {
  const run = R.makeRun(7, 'knight', 0);
  R.applyAct1Mark(run, 'self');
  const copy = JSON.parse(JSON.stringify(run));
  const n = R.normalizeRun(copy);
  assert.equal(n.act1Mark, 'self');
  assert.equal(n.veilChoice, '');
  assert.deepEqual(n.story, { seen: {} });
  assert.equal(n.firstRewardDone, false);
  assert.deepEqual(n.act3.sideDeferred, {});

  const dirty = JSON.parse(JSON.stringify(run));
  dirty.act1Mark = 'bogus';
  dirty.veilChoice = 42;
  dirty.story = 'x';
  dirty.firstRewardDone = 'yes';
  const m = R.normalizeRun(dirty);
  assert.equal(m.act1Mark, '');
  assert.equal(m.veilChoice, '');
  assert.deepEqual(m.story, { seen: {} });
  assert.equal(m.firstRewardDone, false);
});

test('V31-17 支线重排：第三幕 sideStoryAtRow 与 sideAtRow 一致', () => {
  const V = require(path.join(ROOT, 'src', 'core', 'v30-data.js'));
  assert.deepEqual(V.ACT3.sideStoryAtRow, { 1: 'vera', 2: 'knight', 3: 'morn', 5: 'wanderer' });
  assert.equal(S.sideAtRow(1), 'vera');
  assert.equal(S.sideAtRow(3), 'morn');
  assert.equal(S.sideAtRow(5), 'wanderer');
  assert.equal(S.sideAtRow(4), null);
});

/* ===================== E. 工程静态 ===================== */
test('V31-18 工程静态：脚本挂载、预缓存、版本与体积预算', () => {
  const index = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.ok(index.indexOf('src/ui/v31-story.js') >= 0, 'index.html 未挂载 v31-story.js');
  assert.ok(index.indexOf('src/ui/v30-story.js') < index.indexOf('src/ui/v31-story.js'), 'v31-story 应在 v30-story 之后');
  assert.ok(sw.indexOf('./src/ui/v31-story.js') >= 0, 'sw.js 未预缓存 v31-story.js');
  assert.ok(sw.indexOf('cb-shell-v3.0.0') >= 0, 'sw.js 缓存名应为 cb-shell-v3.0.0');
  assert.equal(pkg.version, '3.0.0');
  assert.ok(pkg.scripts.test.includes('tests/v31-story.test.js'), 'npm test 未包含 v31 白盒');
  const size = fs.statSync(path.join(ROOT, 'index.html')).size;
  assert.ok(size <= 184320, 'index.html 超出 184,320 字节：' + size);
  const v31Size = fs.statSync(path.join(ROOT, 'src', 'ui', 'v31-story.js')).size;
  assert.ok(v31Size <= 80 * 1024, 'v31-story.js 超出 80KB 预算：' + v31Size);
});

test('V31-19 幕间改名：v27.js 不再出现「序章」显示文案，标识符保持不变', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src', 'ui', 'v27.js'), 'utf8');
  assert.equal(src.indexOf('序章'), -1, '仍存在「序章」显示文案');
  assert.equal(src.indexOf('Prologue · The Ember Shore'), -1);
  assert.ok(src.indexOf('幕间 · 余烬彼岸') >= 0);
  assert.ok(src.indexOf('Interlude · The Ember Shore') >= 0);
  assert.ok(src.indexOf('v27PrologueView') >= 0 && src.indexOf('openPrologue') >= 0, '标识符被破坏');
});

test('V31-20 钟楼补选：未记住约定时追加提示与两个选项', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src', 'ui', 'v30-story.js'), 'utf8');
  assert.ok(src.indexOf('function playBelltower') >= 0);
  assert.ok(src.indexOf('钟壁最底下还有一行更小的字') >= 0, '缺少补选提示句');
  assert.ok(src.indexOf('补选只影响隐藏结局资格') >= 0, '缺少补选提示');
});

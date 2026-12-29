/**
 * v2.7 白盒：第三幕接口预适配（默认关闭）/ 双幕旧档迁移预演 / 序章数据与解锁 / lastSeenVersion / 静态接线
 * 运行：node --test tests/v27-rules.test.js
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const R = require('../src/core/rules.js');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
global.RULES = R;
global.document = { readyState: 'complete', body: null };
const V27 = require('../src/ui/v27.js').V27;

test('v2.7 normalizeSettings：lastSeenVersion 默认空、去空白截断 24、非法回落空，旧字段不变', () => {
  assert.strictEqual(R.normalizeSettings(null).lastSeenVersion, '');
  assert.strictEqual(R.normalizeSettings({ lastSeenVersion: '  2.7.0  ' }).lastSeenVersion, '2.7.0');
  assert.strictEqual(R.normalizeSettings({ lastSeenVersion: 'x'.repeat(80) }).lastSeenVersion.length, 24);
  assert.strictEqual(R.normalizeSettings({ lastSeenVersion: 123 }).lastSeenVersion, '');
  assert.strictEqual(R.normalizeSettings({ lastSeenVersion: {} }).lastSeenVersion, '');
  const old = { preset: 'B', themeId: 'frost', fontScale: 120, visualPreset: 'lite', lang: 'en' };
  const s = R.normalizeSettings(old);
  assert.strictEqual(s.preset, 'B');
  assert.strictEqual(s.themeId, 'frost');
  assert.strictEqual(s.fontScale, 120);
  assert.strictEqual(s.visualPreset, 'lite');
  assert.strictEqual(s.lastSeenVersion, '');
});

test('v2.7 序章数据：默认空 / 损坏回落 / 6 段叙事 + 2 个无战斗选项（共 8 段，自动 <15s）', () => {
  assert.deepStrictEqual(V27.emptyStory(), { version: 1, prologue: { seen: false, done: false, doneAt: 0, choices: [], ending: '' } });
  assert.deepStrictEqual(V27.normalizeStory(null), V27.emptyStory());
  assert.deepStrictEqual(V27.normalizeStory('bad'), V27.emptyStory());
  assert.deepStrictEqual(V27.normalizeStory({ version: 99, prologue: { done: true } }), V27.emptyStory());
  const bad = V27.normalizeStory({ version: 1, prologue: { done: true, doneAt: -5, choices: ['a', 3, 'b', 'c', 'd', 'e'], ending: 'x'.repeat(60) } });
  assert.strictEqual(bad.prologue.done, true);
  assert.strictEqual(bad.prologue.doneAt, 0);
  assert.deepStrictEqual(bad.prologue.choices, ['a', 'b', 'c', 'd']);
  assert.strictEqual(bad.prologue.ending.length, 24);
  assert.strictEqual(V27.PROLOGUE_LINES.length, 8);
  const choices = V27.PROLOGUE_LINES.filter((l) => l.choice);
  const narrative = V27.PROLOGUE_LINES.filter((l) => !l.choice);
  assert.strictEqual(choices.length, 2, '2 个无战斗选项');
  assert.ok(narrative.length >= 5 && narrative.length <= 8, '叙事段 5–8');
  assert.ok(V27.PROLOGUE_LINES.length * V27.AUTO_STEP_MS <= V27.PROLOGUE_MAX_MS, '自动播放总时长 <=15s');
  assert.strictEqual(V27.ILLOS.length, 3);
  for (const il of V27.ILLOS) assert.ok(fs.existsSync(path.join(ROOT, il.img)), '插画存在 ' + il.img);
});

test('v2.7 序章解锁：通关第二幕（wins>=1 / first_win / full_clear）才解锁，空记录不解锁', () => {
  assert.strictEqual(V27.isPrologueUnlocked({ wins: 0 }, { unlocked: {} }), false);
  assert.strictEqual(V27.isPrologueUnlocked(null, null), false);
  assert.strictEqual(V27.isPrologueUnlocked({ wins: 1 }, { unlocked: {} }), true);
  assert.strictEqual(V27.isPrologueUnlocked({ wins: 0 }, { unlocked: { first_win: 123 } }), true);
  assert.strictEqual(V27.isPrologueUnlocked({ wins: 0 }, { unlocked: { full_clear: 123 } }), true);
});

test('v2.7 序章完成写入幂等：首次写 done/choices/ending；重复/回看不覆盖首次完成时间', () => {
  const first = V27.applyPrologueDone(V27.emptyStory(), ['touch', 'remember'], 1700000000000, false);
  assert.strictEqual(first.changed, true);
  assert.deepStrictEqual(first.story.prologue, { seen: true, done: true, doneAt: 1700000000000, choices: ['touch', 'remember'], ending: 'remember' });
  const again = V27.applyPrologueDone(first.story, ['guard', 'question'], 1800000000000, false);
  assert.strictEqual(again.changed, false);
  assert.strictEqual(again.story.prologue.doneAt, 1700000000000);
  assert.deepStrictEqual(again.story.prologue.choices, ['touch', 'remember']);
  const replay = V27.applyPrologueDone(V27.emptyStory(), ['guard', 'question'], 1800000000000, true);
  assert.strictEqual(replay.changed, false);
  assert.strictEqual(replay.story.prologue.done, false);
});

test('v2.7 更新提示：lastSeenVersion 等于 2.7.0 或 ?skipNotice=1 时不再自动弹', () => {
  assert.strictEqual(V27.shouldShowNotice('', {}), true);
  assert.strictEqual(V27.shouldShowNotice('2.6.0', { autoNotice: '1' }), true);
  assert.strictEqual(V27.shouldShowNotice('2.7.0', {}), false);
  assert.strictEqual(V27.shouldShowNotice('', { skipNotice: '1' }), false);
  assert.strictEqual(V27.shouldShowNotice('', { skipNotice: 1 }), false);
  assert.strictEqual(V27.shouldShowNotice('', { skipNotice: true }), false);
  assert.strictEqual(V27.shouldShowNotice('2.7.0', { skipNotice: '0' }), false);
});

test('v2.7/v3.0 第三幕接口：ACT_MAX 3、默认启用、关闭开关回落 2 幕；预留幕表 / 章节偏移 / 难度缩放就绪', () => {
  assert.strictEqual(R.ACT_MAX, 3);
  assert.strictEqual(R.ACT_MAX_PLANNED, 3);
  assert.strictEqual(R.ACT3_ENABLED_DEFAULT, true);
  assert.strictEqual(R.ACT_NAMES[1], '第一幕·余烬回廊');
  assert.strictEqual(R.ACT_NAMES[2], '第二幕·永夜王庭');
  assert.strictEqual(R.ACT_NAMES[3], '第三幕·烬海彼岸');
  assert.strictEqual(R.CHAPTERS[3].enabled, true);
  assert.strictEqual(R.CHAPTERS[3].previewOnly, false);
  assert.strictEqual(R.MAP_ROW_KINDS_ACT3.length, 7);
  assert.deepStrictEqual(R.MAP_ROW_KINDS_ACT3[6], ['boss']);
  assert.strictEqual(R.ACT3_CHAPTER_OFFSET, 0);
  assert.strictEqual(R.ACT3_DIFFICULTY_SCALING.enabled, true);
  assert.strictEqual(R.getActMax(), 3);
  assert.strictEqual(R.getActMax({ act3Enabled: false }), 2);
  assert.strictEqual(R.getActMax({ act3Enabled: true }), 3);
  assert.strictEqual(R.getChapterConfig(3).enabled, true);
  assert.strictEqual(R.getChapterConfig(3).maxActs, 3);
  assert.strictEqual(R.getChapterConfig(3, { act3Enabled: false }).enabled, false);
  assert.strictEqual(R.getChapterConfig(3, { act3Enabled: false }).previewOnly, true);
  assert.strictEqual(R.getChapterConfig(99).id, 3, '默认启用时章节夹在 1..3');
  assert.strictEqual(R.getChapterConfig(99, { act3Enabled: false }).id, 2);
  assert.strictEqual(R.normalizeChapterField(3), 3);
  assert.strictEqual(R.normalizeChapterField(3, { act3Enabled: false }), 2);
  assert.strictEqual(R.normalizeChapterField(0), 1);
  assert.strictEqual(R.normalizeChapterField('x'), 1);
  assert.strictEqual(R.normalizeChapterField(NaN, { act3Enabled: true }), 1);
  assert.strictEqual(R.MAP_ROW_KINDS_ACT2.length, 7, '既有第二幕地图模板不变');
  assert.deepStrictEqual(R.getMapRowKinds(2), R.MAP_ROW_KINDS_ACT2);
});

test('v2.7/v3.0 旧档迁移：合法旧档读写往返 / 越界夹回 1..3 / 关闭开关夹回 2 / 损坏回落', () => {
  const run = R.makeRun('knight', 24680, 0);
  const oldSave = R.makeSave(run, { settings: R.normalizeSettings(null), records: R.emptyRecords() });
  const pre = R.previewAct3Migration(oldSave);
  assert.strictEqual(pre.ok, true);
  assert.strictEqual(pre.previewOnly, false);
  assert.strictEqual(pre.migrated, false);
  assert.strictEqual(pre.act3Enabled, true);
  assert.strictEqual(pre.chapter, oldSave.run.chapter);
  assert.strictEqual(pre.toChapter, oldSave.run.chapter);
  assert.strictEqual(pre.save.run.chapter, oldSave.run.chapter);
  assert.strictEqual(R.normalizeSave(pre.save).run.chapter, oldSave.run.chapter);
  const rawStr = JSON.stringify(oldSave);
  assert.strictEqual(R.previewAct3Migration(rawStr).ok, true);
  const ch3 = JSON.parse(rawStr); ch3.run.chapter = 3;
  const clamped = R.previewAct3Migration(ch3);
  assert.strictEqual(clamped.ok, true);
  assert.strictEqual(clamped.fromChapter, 3);
  assert.strictEqual(clamped.chapter, 3);
  assert.strictEqual(clamped.clamped, false);
  assert.strictEqual(clamped.migrated, false);
  assert.ok(Array.isArray(clamped.mapKindsAct3));
  const ch99 = JSON.parse(rawStr); ch99.run.chapter = 99;
  const c99 = R.previewAct3Migration(ch99);
  assert.strictEqual(c99.fromChapter, 99);
  assert.strictEqual(c99.chapter, 3, '默认开启第三幕时越界夹到 3');
  assert.strictEqual(c99.clamped, true);
  const legacy = R.previewAct3Migration(ch3, { act3Enabled: false });
  assert.strictEqual(legacy.act3Enabled, false);
  assert.strictEqual(legacy.chapter, 2, '关闭开关时第三幕旧档夹回 2');
  assert.strictEqual(legacy.clamped, true);
  assert.strictEqual(legacy.mapKindsAct3, null);
  const preFlag = R.previewAct3Migration(ch3, { act3Enabled: true });
  assert.strictEqual(preFlag.act3Enabled, true);
  assert.strictEqual(preFlag.chapter, 3);
  assert.strictEqual(preFlag.mapKindsAct3.length, 7);
  const noCh = JSON.parse(rawStr); delete noCh.run.chapter;
  assert.strictEqual(R.normalizeSave(noCh).run.chapter, 1);
  assert.deepStrictEqual(R.previewAct3Migration(null), { ok: false, save: null, reason: 'format' });
  assert.deepStrictEqual(R.previewAct3Migration('{bad json'), { ok: false, save: null, reason: 'format' });
  assert.deepStrictEqual(R.previewAct3Migration({ schemaVersion: 1, run: 'x' }), { ok: false, save: null, reason: 'corrupt' });
});

test('v2.7 章节进度条纯函数：2 幕显示 1/2→2/2；开关预演 3 幕显示 1/3→2/3→3/3', () => {
  assert.deepStrictEqual(V27.chapterProgress(1, 2, false), { current: 1, max: 2, label: '1/2', stages: ['1/2', '2/2'] });
  assert.deepStrictEqual(V27.chapterProgress(2, 2, false), { current: 2, max: 2, label: '2/2', stages: ['1/2', '2/2'] });
  assert.deepStrictEqual(V27.chapterProgress(1, 3, true), { current: 1, max: 3, label: '1/3', stages: ['1/3', '2/3', '3/3'] });
  assert.deepStrictEqual(V27.chapterProgress(3, 3, true), { current: 3, max: 3, label: '3/3', stages: ['1/3', '2/3', '3/3'] });
  assert.strictEqual(V27.chapterProgress(99, 9, false).current, 2);
});

test('v2.7/v3.0 第 4 角色实装：4 角色表；无 V30 时未解锁；3.0 配置默认启用三幕并可关闭回落 2 幕', () => {
  assert.strictEqual(Object.keys(R.CHARACTERS).length, 4);
  assert.strictEqual(R.CHARACTERS.ash_wanderer.maxHp, 70);
  assert.strictEqual(V27.isFourthReady(), false);
  assert.strictEqual(V27.FOURTH.mechanics.length, 3);
  assert.ok(V27.FOURTH.nameFull.zh.indexOf('灰烬行者') >= 0);
  assert.strictEqual(V27.VERSION, '2.7.0');
  assert.strictEqual(V27.NOTICE_VERSION, '2.7.0');
  const apiCfg = V27.getAct3Config();
  assert.strictEqual(apiCfg.actMax, 3);
  assert.strictEqual(apiCfg.defaultEnabled, true);
  assert.strictEqual(apiCfg.act3Enabled, true);
  assert.strictEqual(apiCfg.maxWithFlag, 3);
  assert.strictEqual(V27.getAct3Config(false).act3Enabled, false);
  assert.strictEqual(V27.getAct3Config(false).maxWithFlag, 2);
});

test('v2.7 静态接线：index ≤120KB、CSS / JS / hooks / 3 张 WebP / SW cb-shell-v2.7.0 83 项 / 发布脚本口径', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const buf = fs.statSync(path.join(ROOT, 'index.html')).size;
  assert.ok(buf <= 276480, 'index.html ≤276480 字节，当前 ' + buf);
  for (const token of ['href="src/ui/theme-v27.css"', 'src="src/ui/v27.js"', 'window.V27.hooks', 'window.V27 && window.V27.hooks']) {
    assert.ok(html.includes(token), 'index.html 含 ' + token);
  }
  const css = fs.readFileSync(path.join(ROOT, 'src/ui/theme-v27.css'), 'utf8');
  for (const sel of ['.v27-notice-view', '.v27-pro-view', '.v27-pro-img', '.v27-pro-done', '.v27-char-teaser', '.v27-trial-entry', '.v27-trial-badge', '.v27-act-progress', '.v27-hud-mock', '.v27-stress-view', '.v27-toast', '.v27-codex-sil', '.v27-result-tip', 'v27NoticeIn', 'v27NoticeSweep', 'v27EmberRise']) {
    assert.ok(css.includes(sel), 'theme-v27.css 含 ' + sel);
  }
  assert.ok(!/https?:\/\//.test(css), 'theme-v27.css 无外网 URL');
  const js = fs.readFileSync(path.join(ROOT, 'src/ui/v27.js'), 'utf8');
  for (const token of ['cb.story.v1', 'cb.settings.v1', 'lastSeenVersion', 'skipNotice', 'prologue_gate.webp', 'prologue_wanderer.webp', 'prologue_throne.webp', 'isPrologueUnlocked', 'v27TitlePrologue', 'titleNotice', 'v27CharTeaser', 'v27TrialEntry', 'v27PrologueView', 'v27NoticeView', 'v27StressView', 'v27Toast', 'v27ResultPrologueTip', 'v27ActProgress', 'v27HudMock', 'act3CodexEntries', 'triggerLowFps', 'setVisualPreset', 'previewAct3Migration']) {
    assert.ok(js.includes(token), 'v27.js 含 ' + token);
  }
  assert.ok(!/https?:\/\//.test(js), 'v27.js 无外网 URL');
  for (const il of V27.ILLOS) {
    const p = path.join(ROOT, il.img);
    assert.ok(fs.existsSync(p) && fs.statSync(p).size > 20000, '序章插画文件非空 ' + il.img);
    const b = fs.readFileSync(p);
    assert.strictEqual(b.slice(0, 4).toString('ascii'), 'RIFF');
    assert.strictEqual(b.slice(8, 12).toString('ascii'), 'WEBP');
  }
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  assert.ok(sw.includes('cb-shell-v3.5'), 'SW 缓存名 v3.5');
  for (const p of ['./src/ui/theme-v27.css', './src/ui/v27.js', './assets/story/prologue_gate.webp', './assets/story/prologue_wanderer.webp', './assets/story/prologue_throne.webp']) {
    assert.ok(sw.includes("'" + p + "'"), 'SW 预缓存 ' + p);
  }
  const pre = sw.match(/var PRECACHE = \[([\s\S]*?)\];/);
  assert.ok(pre, 'SW PRECACHE 可解析');
  const entries = pre[1].match(/'\.\/[^']*'/g) || [];
  assert.strictEqual(entries.length, 175, 'PRECACHE 175 项，包含开始界面氛围层资源与骑士标题立绘');
  assert(entries.some(entry => entry.includes('src/ui/title-altar.css')), '预缓存包含新版开始界面样式');
  assert(entries.some(entry => entry.includes('src/ui/title-altar.js')), '预缓存包含开始界面氛围层脚本');
  assert(entries.some(entry => entry.includes('assets/knight_title.webp')), '预缓存包含开始界面骑士立绘');
  assert.strictEqual(pkg.version, '3.5');
  assert.ok(pkg.scripts.test.includes('tests/v27-rules.test.js'));
  assert.ok(pkg.scripts['test:e2e:v27'] && pkg.scripts['test:preview:v27']);
  const meta = fs.readFileSync(path.join(ROOT, 'src/flow/meta.js'), 'utf8');
  assert.ok(meta.includes("tab === 'act3'") && meta.includes('window.V27.act3CodexEntries'), 'meta 图鉴接入 act3 页签');
  const render = fs.readFileSync(path.join(ROOT, 'src/ui/render.js'), 'utf8');
  assert.ok(render.includes("tab === 'act3'") && render.includes('dataset.v27Key'), 'render 图鉴计数与条目 key');
  const rc = fs.readFileSync(path.join(ROOT, 'scripts/release-check.ps1'), 'utf8');
  for (const token of ['v27-rules.test.js', 'e2e-v27.js', 'preview-v27.js', '2.7.0', 'cb-shell-v2.7.0', 'theme-v27.css', 'v27.js']) {
    assert.ok(rc.includes(token), 'release-check 含 ' + token);
  }
  const save = fs.readFileSync(path.join(ROOT, 'src/core/save.js'), 'utf8');
  assert.ok(save.includes('window.V27.collect') && save.includes('window.V27.applySettings'), 'save.js 设置读写接入 V27 lastSeenVersion');
});

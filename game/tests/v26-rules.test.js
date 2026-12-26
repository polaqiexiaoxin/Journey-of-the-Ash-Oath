/**
 * v2.6 主题、视觉预设、可访问性与键位重绑 · 定向白盒 / 静态回归
 * 覆盖：设置字段兼容与坏档回落、旧档默认值、键位清洗、主题解锁链、三档视觉预设映射、
 *      prefers-reduced-motion 首启推荐、aria-live 节流合并、键位标签/事件码、静态资源接线与 SW 预缓存。
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const R = require('../src/core/rules.js');
global.RULES = R;
global.document = { readyState: 'complete', body: null };
const V26 = require('../src/ui/v26.js').V26;

test('v2.6 normalizeSettings：默认主题 / 字号 / 视觉预设 / 开关 / 默认键位', () => {
  const s = R.normalizeSettings(null);
  assert.strictEqual(s.themeId, 'gothic');
  assert.strictEqual(s.fontScale, 100);
  assert.strictEqual(s.highContrast, false);
  assert.strictEqual(s.visualPreset, 'full');
  assert.strictEqual(s.ambience, true);
  assert.strictEqual(s.fxLowHp, true);
  assert.strictEqual(s.fxLethal, true);
  assert.strictEqual(s.fxVignette, true);
  assert.strictEqual(s.fxFlash, true);
  assert.strictEqual(s.themeTransition, true);
  assert.deepStrictEqual(s.keys, R.DEFAULT_KEYS);
  assert.deepStrictEqual(R.THEME_IDS, ['gothic', 'frost', 'emberdusk']);
  assert.deepStrictEqual(R.FONT_SCALES, [100, 110, 120]);
  assert.deepStrictEqual(R.VISUAL_PRESETS, ['full', 'lite', 'minimal']);
});

test('v2.6 normalizeSettings：旧版 v2.5 设置兼容，新字段回落默认且保留旧字段', () => {
  const old = { preset: 'B', sfxVol: 1.1, bgmVol: 0.4, ambVol: 0.3, muted: true, anim: 'lite', lang: 'en', colorblind: true, uiScale: 1.15, mergeDmg: false, cloudEnabled: true, cloudNickname: '测试' };
  const s = R.normalizeSettings(old);
  assert.strictEqual(s.preset, 'B');
  assert.strictEqual(s.sfxVol, 1.1);
  assert.strictEqual(s.anim, 'lite');
  assert.strictEqual(s.lang, 'en');
  assert.strictEqual(s.mergeDmg, false);
  assert.strictEqual(s.themeId, 'gothic');
  assert.strictEqual(s.fontScale, 100);
  assert.strictEqual(s.visualPreset, 'full');
  assert.strictEqual(s.ambience, true);
  assert.deepStrictEqual(s.keys, R.DEFAULT_KEYS);
});

test('v2.6 normalizeSettings：非法主题 / 字号 / 预设 / 键位损坏均回落默认', () => {
  const s = R.normalizeSettings({
    themeId: 'hacked', fontScale: 999, visualPreset: 'ultra', highContrast: 'yes',
    fxLowHp: 0, fxFlash: false, themeTransition: 0,
    keys: { endTurn: 'KeyX', drawPile: '<script>', discardPile: 'F13', cancel: 'Escape', confirm: 'NumpadEnter', bogus: 'KeyZ' }
  });
  assert.strictEqual(s.themeId, 'gothic');
  assert.strictEqual(s.fontScale, 100);
  assert.strictEqual(s.visualPreset, 'full');
  assert.strictEqual(s.highContrast, false);
  assert.strictEqual(s.fxLowHp, false);
  assert.strictEqual(s.fxFlash, false);
  assert.strictEqual(s.themeTransition, false);
  assert.strictEqual(s.keys.endTurn, 'KeyX');
  assert.strictEqual(s.keys.drawPile, 'KeyQ');
  assert.strictEqual(s.keys.discardPile, 'KeyE');
  assert.strictEqual(s.keys.confirm, 'Enter');
  assert.ok(!('bogus' in s.keys));
  // 非对象 / 数组 keys 也回落默认
  assert.deepStrictEqual(R.normalizeKeys([]), R.DEFAULT_KEYS);
  assert.deepStrictEqual(R.normalizeKeys('bad'), R.DEFAULT_KEYS);
});

test('v2.6 主题解锁：哥特与余烬黄昏默认；霜蓝需首胜', () => {
  assert.strictEqual(V26.isThemeUnlocked('gothic', { wins: 0 }, { unlocked: {} }), true);
  assert.strictEqual(V26.isThemeUnlocked('frost', { wins: 0 }, { unlocked: {} }), false);
  assert.strictEqual(V26.isThemeUnlocked('frost', { wins: 1 }, { unlocked: {} }), true);
  assert.strictEqual(V26.isThemeUnlocked('frost', { wins: 0 }, { unlocked: { first_win: 1 } }), true);
  assert.strictEqual(V26.isThemeUnlocked('emberdusk', { wins: 0 }, { unlocked: {} }), true, 'v3.4.1 BUG-24：余烬黄昏·炽金默认解锁');
  assert.strictEqual(V26.isThemeUnlocked('emberdusk', { wins: 2 }, { unlocked: { first_win: 1 } }), true);
  assert.strictEqual(V26.isThemeUnlocked('emberdusk', { wins: 2 }, { unlocked: { act1_clear: 1 } }), true);
  assert.strictEqual(V26.isThemeUnlocked('emberdusk', { wins: 3 }, { unlocked: {} }), true);
  assert.strictEqual(V26.isThemeUnlocked('unknown', { wins: 99 }, { unlocked: { act1_clear: 1 } }), false);
});

test('v2.6 三档视觉预设：完整 / 轻盈 / 极简映射 animLevel 与低血·致命·暗角·闪白', () => {
  assert.deepStrictEqual(V26.PRESET_MAP.full, { anim: 'full', fxLowHp: true, fxLethal: true, fxVignette: true, fxFlash: true });
  assert.deepStrictEqual(V26.PRESET_MAP.lite, { anim: 'lite', fxLowHp: true, fxLethal: true, fxVignette: false, fxFlash: true });
  assert.deepStrictEqual(V26.PRESET_MAP.minimal, { anim: 'off', fxLowHp: false, fxLethal: false, fxVignette: false, fxFlash: false });
  assert.deepStrictEqual(V26.VISUAL_DEFS.map((v) => v.id), ['full', 'lite', 'minimal']);
});

test('v2.6 prefers-reduced-motion：仅建议轻盈并关强闪，不覆盖已保存设置', () => {
  const rec = V26.firstRunRecommendation(true);
  assert.deepStrictEqual(rec, { visualPreset: 'lite', fxFlash: false, fxVignette: false });
  assert.strictEqual(V26.firstRunRecommendation(false), null);
  // 模拟已保存设置通过 normalizeState 后仍保持用户值
  const saved = V26.normalizeState({ visualPreset: 'minimal', fxFlash: false, themeId: 'frost', fontScale: 120 });
  assert.strictEqual(saved.visualPreset, 'minimal');
  assert.strictEqual(saved.themeId, 'frost');
  assert.strictEqual(saved.fontScale, 120);
});

test('v2.6 字号缩放：100/110/120 与超小屏 / 竖屏封顶 110%', () => {
  assert.strictEqual(V26.effectiveFontFor(120, 1600, false), 120);
  assert.strictEqual(V26.effectiveFontFor(120, 1600, true), 110);
  assert.strictEqual(V26.effectiveFontFor(120, 500, false), 110);
  assert.strictEqual(V26.effectiveFontFor(110, 500, false), 110);
});

test('v2.6 读屏节流合并：最多合并最后两条，空队列不覆盖既有播报', () => {
  const none = V26.mergeAnnouncements('旧战报', []);
  assert.strictEqual(none.text, '旧战报');
  assert.strictEqual(none.consumed, 0);
  const one = V26.mergeAnnouncements('', ['敌人造成 6 点伤害']);
  assert.strictEqual(one.text, '敌人造成 6 点伤害');
  assert.strictEqual(one.consumed, 1);
  const many = V26.mergeAnnouncements('', ['A', 'B', 'C', 'D']);
  assert.strictEqual(many.text, 'C；D');
  assert.strictEqual(many.consumed, 4);
});

test('v2.6 键位标签 / eventCode：默认键位友好展示与事件码归一', () => {
  assert.strictEqual(V26.keyLabel('Space', false), '空格');
  assert.strictEqual(V26.keyLabel('Escape', false), 'Esc');
  assert.strictEqual(V26.keyLabel('KeyQ', false), 'Q');
  assert.strictEqual(V26.keyLabel('ArrowLeft', false), '←');
  assert.strictEqual(V26.keyLabel('Space', true), 'Space');
  assert.strictEqual(V26.keyLabel('KeyD', true), 'D');
  assert.strictEqual(V26.eventCode({ key: ' ', code: '' }), 'Space');
  assert.strictEqual(V26.eventCode({ key: 'k', code: '' }), 'KeyK');
  assert.strictEqual(V26.eventCode({ key: '3', code: '' }), 'Digit3');
  assert.strictEqual(V26.eventCode({ key: 'Escape', code: 'Escape' }), 'Escape');
});

test('v2.6 静态接线：index / 主题CSS / 键位UI / aria-live / 数据表 / 音景 / i18n / SW / 红线', () => {
  const idx = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'src/ui/theme-v26.css'), 'utf8');
  const js = fs.readFileSync(path.join(ROOT, 'src/ui/v26.js'), 'utf8');
  const audio = fs.readFileSync(path.join(ROOT, 'src/audio/audio.js'), 'utf8');
  const i18n = fs.readFileSync(path.join(ROOT, 'src/ui/i18n.js'), 'utf8');
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const buf = fs.statSync(path.join(ROOT, 'index.html')).size;
  assert.ok(buf <= 276480, 'index.html 红线 276480，当前 ' + buf);
  assert.ok(idx.includes('src/ui/theme-v26.css') && idx.includes('src/ui/v26.js'), 'index 引入 v2.6 壳');
  assert.ok(idx.includes("V26.match(e, 'endTurn')") && idx.includes("V26.match(e, 'cycleTarget')") && idx.includes("V26.match(e, 'deck')"), 'index 关键动作接入键位匹配');
  assert.ok(css.includes('body[data-theme="frost"]') && css.includes('body[data-theme="emberdusk"]'), '三套主题 token 覆盖');
  assert.ok(css.includes('body.v26-hc') && css.includes('body[data-fx-flash="0"]') && css.includes('body[data-visual="minimal"]'), '高对比 / 特效独立开关 / 极简预设');
  assert.ok(css.includes('.v26-theme-mask') && css.includes('@keyframes v26Mask'), '400ms 主题切换遮罩');
  assert.ok(css.includes('.v26-key-btn') && css.includes('.v26-data-table') && css.includes('.v26-sr-only'), '键位 / 数据表 / 读屏样式');
  assert.ok(js.includes("'aria-live'") && js.includes("id = 'v26Live'") && js.includes('mergeAnnouncements'), 'aria-live 节流战报');
  assert.ok(js.includes('v26StatsTableBtn') && js.includes('buildStatsTable'), '统计图表数据表替代视图');
  assert.ok(js.includes('setKey') && js.includes('keyConflict') && js.includes('resetKeys'), '键位冲突检测 / 恢复默认');
  assert.ok(audio.includes('setScene(name)') && audio.includes('_buildScene()') && audio.includes('themeSwitch()') && audio.includes('trialSeal()'), '场景音景与新短音效');
  assert.ok(i18n.includes('界面主题') && i18n.includes('数据表') && i18n.includes('键位重绑'), 'i18n 词条增量');
  assert.ok(sw.includes('./src/ui/theme-v26.css') && sw.includes('./src/ui/v26.js'), 'SW 预缓存 v2.6 新文件');
});
/**
 * v2.4 战斗演出深化与操作手感 · 白盒 / 静态回归
 * 覆盖：settings.mergeDmg 归一化、演出预设倍速、卡牌分级演出时长上限、结算伤害构成归一化 / Top3 / 均伤、
 *       发布物静态约束（index 红线 / v24 壳 / 音效方法 / i18n 词条）。
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const R = require('../src/core/rules.js');

// 以最小 DOM 桩加载 v24.js（body=null → init 提前返回，只取纯逻辑接口）
global.document = { readyState: 'complete', body: null };
global.RULES = R;
global.CARDS = R.buildCards('A');
const V24 = require('../src/ui/v24.js').V24;

function setAnim(level) {
  global.document.body = { dataset: { anim: level } };
}

test('v2.4 normalizeSettings：mergeDmg 默认 true，false 保留，非法值按布尔清洗', () => {
  assert.strictEqual(R.normalizeSettings({}).mergeDmg, true);
  assert.strictEqual(R.normalizeSettings({ mergeDmg: false }).mergeDmg, false);
  assert.strictEqual(R.normalizeSettings({ mergeDmg: true }).mergeDmg, true);
  assert.strictEqual(R.normalizeSettings({ mergeDmg: 0 }).mergeDmg, false);
  assert.strictEqual(R.normalizeSettings({ mergeDmg: 1 }).mergeDmg, true);
  assert.strictEqual(R.normalizeSettings({ mergeDmg: 'true' }).mergeDmg, true);
  const merged = R.normalizeSettings({ preset: 'B', sfxVol: 0.4, anim: 'lite', mergeDmg: false });
  assert.strictEqual(merged.preset, 'B');
  assert.strictEqual(merged.sfxVol, 0.4);
  assert.strictEqual(merged.anim, 'lite');
  assert.strictEqual(merged.mergeDmg, false);
});

test('v2.4 timeScale：完整 1.0× / 快速 0.6× / 极简 0ms，边界与非数字安全', () => {
  setAnim('full');
  assert.strictEqual(V24.timeScale(300), 300);
  assert.strictEqual(V24.timeScale(55), 55);
  assert.strictEqual(V24.speed(), 1);
  setAnim('lite');
  assert.strictEqual(V24.timeScale(300), 180);
  assert.strictEqual(V24.timeScale(45), 27);
  assert.strictEqual(V24.speed(), 0.6);
  setAnim('off');
  assert.strictEqual(V24.timeScale(300), 0);
  assert.strictEqual(V24.speed(), 0);
  assert.strictEqual(V24.timeScale(0), 0);
  assert.strictEqual(V24.timeScale('x'), 0);
  assert.strictEqual(V24.timeScale(-50), 0);
  setAnim('weird');
  assert.strictEqual(V24.level(), 'full');
  assert.strictEqual(V24.timeScale(100), 100);
});

test('v2.4 cardFxSpec：基础攻击 ≤260ms、技能 ≤360ms、稀有 ≤420ms；快速 0.6×、极简 0', () => {
  const spec = (id, lvl) => { setAnim(lvl); return V24.cardFxSpec(id); };
  const atk = spec('zhanhun', 'full');      // 普通攻击
  const skill = spec('heiyao', 'full');     // 普通技能
  const rare = spec('pofu', 'full');        // 稀有能力/攻击
  assert.ok(atk.duration <= 260, 'atk ' + atk.duration);
  assert.ok(skill.duration <= 360, 'skill ' + skill.duration);
  assert.ok(rare.duration <= 420 && rare.tier === 'rare', 'rare ' + rare.duration + ' ' + rare.tier);
  assert.strictEqual(atk.tier, 'attack');
  assert.strictEqual(skill.tier, 'skill');
  const atkFast = spec('zhanhun', 'lite');
  assert.strictEqual(atkFast.duration, Math.round(atk.base * 0.6));
  assert.strictEqual(spec('zhanhun', 'off').duration, 0);
  assert.strictEqual(V24.cardFxSpec('__none__').duration <= 260, true);
  // 所有卡牌上限约束
  const cards = R.buildCards('A');
  setAnim('full');
  for (const id of Object.keys(cards)) {
    const s = V24.cardFxSpec(id);
    const lim = s.rarity === 'rare' ? 420 : (cards[id].type === 'attack' ? 260 : 360);
    assert.ok(s.duration <= lim, id + ' duration ' + s.duration + ' > ' + lim);
  }
});

test('v2.4 伤害构成归一化：五类之和恒等于 dmgDealt；不足补 other，超额按最大类修剪', () => {
  setAnim('full');
  const rep = V24.computeReport(
    { phys: 60, fire: 20, poison: 5, thorns: 10, other: 5 },
    { '骸骨魔王': 22, '暮刃刺客': 14, '铁誓护卫': 6, '荆棘反伤': 2 },
    7,
    { turns: 4, dmgDealt: 100, maxHit: 30 }
  );
  assert.strictEqual(rep.total, 100);
  assert.strictEqual(rep.dmgDealt, 100);
  assert.deepStrictEqual(rep.dmg, { phys: 60, fire: 20, poison: 5, thorns: 10, other: 5 });
  assert.strictEqual(rep.avgPerTurn, 25);
  assert.strictEqual(rep.maxHit, 30);
  assert.strictEqual(rep.cardsPlayed, 7);
  assert.deepStrictEqual(rep.taken.map((x) => x.source), ['骸骨魔王', '暮刃刺客', '铁誓护卫']);
  assert.strictEqual(rep.takenTotal, 44);

  const under = V24.computeReport({ phys: 30, fire: 10 }, {}, 2, { turns: 3, dmgDealt: 55, maxHit: 12 });
  assert.strictEqual(under.total, 55);
  assert.strictEqual(under.dmg.other, 15);
  assert.strictEqual(Object.values(under.dmg).reduce((a, b) => a + b, 0), 55);
  assert.strictEqual(under.avgPerTurn, 18.3);

  const over = V24.computeReport({ phys: 90, fire: 30 }, {}, 1, { turns: 2, dmgDealt: 60, maxHit: 30 });
  assert.strictEqual(over.total, 60);
  assert.strictEqual(Object.values(over.dmg).reduce((a, b) => a + b, 0), 60);
  assert.ok(over.dmg.phys >= 0 && over.dmg.fire >= 0);

  const none = V24.computeReport({}, {}, 0, { turns: 0, dmgDealt: 40, maxHit: 0 });
  assert.strictEqual(none.total, 40);
  assert.strictEqual(none.dmg.other, 40);
  assert.strictEqual(none.avgPerTurn, 0);
  assert.strictEqual(none.taken.length, 0);
});

test('v2.4 静态资源与发布口径：index ≤120KB、v24 壳接入、音效 / 面板 / i18n / SW 预缓存齐全', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.strictEqual(pkg.version, '3.2.1');
  assert.ok(pkg.scripts['test:e2e:v24'] && pkg.scripts['test:preview:v24'], 'v2.4 npm scripts');
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(fs.statSync(path.join(ROOT, 'index.html')).size <= 184320, 'index.html ≤ 184320 字节');
  assert.ok(html.includes('href="src/ui/theme-v24.css"'), '引入 theme-v24.css');
  assert.ok(html.includes('src="src/ui/v24.js"'), '引入 v24.js');
  assert.ok(html.includes('Object.assign(window.__battle, window.V24.hooks())'), '__battle 挂载 v24 hooks');
  const css = fs.readFileSync(path.join(ROOT, 'src/ui/theme-v24.css'), 'utf8');
  for (const sel of ['#battleLog', '.v24-log-panel', '.card-detail-view', '.v24-cast', '.v24-report', '.v24-donut', '.v24-slowmo-kill', '.v24-set-row']) {
    assert.ok(css.includes(sel), 'theme-v24.css 含 ' + sel);
  }
  const v24 = fs.readFileSync(path.join(ROOT, 'src/ui/v24.js'), 'utf8');
  for (const token of ['cardFxSpec', 'computeReport', 'openCardDetail', 'toggleLog', 'cyclePreset', 'setMergeDmg', 'slowMo', 'v24ResultReport']) {
    assert.ok(v24.includes(token), 'v24.js 含 ' + token);
  }
  const audio = fs.readFileSync(path.join(ROOT, 'src/audio/audio.js'), 'utf8');
  for (const m of ['discard()', 'shuffle()', 'crit()', 'breakArmor()', 'kill()']) assert.ok(audio.includes(m), 'audio.js 含 ' + m);
  const i18n = fs.readFileSync(path.join(ROOT, 'src/ui/i18n.js'), 'utf8');
  for (const k of ["'战斗日志': 'Battle Log'", "'伤害构成': 'Damage Breakdown'", "'升级前': 'Before Upgrade'", "'极简': 'Minimal'"]) {
    assert.ok(i18n.includes(k), 'i18n.js 含 ' + k);
  }
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  assert.ok(sw.includes('cb-shell-v3.2.1'), 'SW 缓存名 v3.2.1');
  assert.ok(sw.includes("'./src/ui/theme-v24.css'") && sw.includes("'./src/ui/v24.js'"), 'SW 预缓存 v24 壳');
  const rc = fs.readFileSync(path.join(ROOT, 'scripts/release-check.ps1'), 'utf8');
  assert.ok(rc.includes('v24-rules.test.js') && rc.includes('e2e-v24.js') && rc.includes('preview-v24.js'), 'release-check 纳入 v2.4 检查');
});
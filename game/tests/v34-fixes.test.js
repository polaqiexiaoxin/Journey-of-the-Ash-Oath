/**
 * 烬誓之旅 · v3.4 人工测试 BUG-01~13 回归白盒
 * 覆盖：剧情插画映射 / 公告与字号 / 药水可达性静态契约 / DOT 行动前结算 / 双敌编队缩放与频率 /
 *       骑士与法师平衡数值 / 版本号与缓存名。
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const R = require('../src/core/rules.js');
const V31 = require('../src/ui/v31-story.js');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

test('V34-01 回归 BUG-01：全部 19 个剧情节拍都有插画映射且资源存在', () => {
  const ids = Object.keys(V31.BEATS);
  assert.ok(ids.length >= 19, '节拍数 ' + ids.length);
  for (const id of ids) {
    const art = V31.beatArt(id);
    assert.ok(typeof art === 'string' && art.endsWith('.webp'), id + ' 插画路径 ' + art);
    assert.ok(fs.existsSync(path.join(ROOT, art)), id + ' 插画文件存在：' + art);
  }
  assert.equal(V31.BEAT_ART.a1_s0, 'assets/story/prologue_wanderer.webp');
  assert.equal(V31.BEAT_ART.a2_s2, 'assets/story/side_vera.webp');
});

test('V34-02 回归 BUG-01：play / playBanquet / playAfter 均把 art 传给播放器', () => {
  const calls = [];
  const orig = globalThis.V30Story;
  globalThis.V30Story = { runSequence(cfg) { calls.push(cfg); return true; } };
  try {
    const run = R.makeRun(12345, 'knight', 0);
    V31.play('a1_s0', run, { force: true, done() {} });
    V31.play('a2_s2', run, { force: true, done() {} });
    V31.playAfter('a2_s4_post', 'save', run, { done() {} });
    assert.equal(calls.length, 3);
    assert.equal(calls[0].art, 'assets/story/prologue_wanderer.webp');
    assert.equal(calls[1].art, 'assets/story/side_vera.webp');
    assert.equal(calls[2].art, 'assets/story/act3_belltower.webp');
    assert.ok(calls.every((c) => /^assets\/story\/.+\.webp$/.test(c.art || '')), '三段均传 art');
  } finally { globalThis.V30Story = orig; }
  const src = read('src/ui/v31-story.js');
  const playBlock = src.slice(src.indexOf('function play(beatId'), src.indexOf('function playBanquet'));
  assert.ok(playBlock.includes('art: beat.art || beatArt(beatId)'));
  const banquet = src.slice(src.indexOf('function playBanquet'), src.indexOf('function playAfter'));
  assert.ok(banquet.includes('art: beatArt('), 'playBanquet 传 art');
  const after = src.slice(src.indexOf('function playAfter'));
  assert.ok(after.includes('art: beatArt(beatId)'), 'playAfter 传 art');
});

test('V34-03 回归 BUG-05/07/08：描述无原生滚动条、公告弹窗响应式、药水无障碍标签', () => {
  const css = read('src/ui/components.css');
  const idx = css.indexOf('.card .desc-in');
  assert.ok(idx >= 0);
  const tail = css.slice(idx);
  assert.ok(tail.includes('scrollbar-width: none') || tail.includes('scrollbar-width:none'), 'desc-in 隐藏原生滚动条');
  assert.ok(/::-webkit-scrollbar/.test(tail), 'WebKit 滚动条隐藏');
  const v30 = read('src/ui/theme-v30.css');
  assert.ok(v30.includes('width: min(88vw, 1400px)') && v30.includes('max-width: none'), '公告弹窗不再锁死 760px');
  const v33 = read('src/ui/v33-ui.js');
  assert.ok(v33.includes('aria-label="使用药水：'), '药水按钮悬停/无障碍标签');
});

test('V34-04 回归 BUG-06：字号缩放覆盖设置与战斗核心文本', () => {
  const css = read('src/ui/theme-v33.css');
  assert.ok(css.includes('var(--v26-fs,1)'), '主题 CSS 使用 --v26-fs 缩放核心文字');
  assert.ok(css.includes('calc(2.55vh * var(--v26-fs,1))'), '设置标题随缩放');
  assert.ok(css.includes('calc(23px * var(--v26-fs,1))'), '卡名随缩放');
});

test('V34-05 回归 BUG-09/13：四角色数值、骑士被动、法师开场灼烧与牌值', () => {
  assert.equal(R.CHARACTERS.knight.maxHp, 88);
  assert.equal(R.CHARACTERS.knight.passive.startBlock, 1);
  assert.equal(R.CHARACTERS.knight.passive.healOnWin, 1);
  assert.equal(R.CHARACTERS.pyromancer.maxHp, 84);
  assert.equal(R.CHARACTERS.pyromancer.passive.burnBonus, 1);
  assert.equal(R.CHARACTERS.pyromancer.passive.startBurn, 2);
  assert.equal(R.CHARACTERS.bonewalker.maxHp, 63);
  assert.equal(R.CHARACTERS.ash_wanderer.maxHp, 70);
  assert.equal(R.charStartBlock(R.makeRun(1, 'knight', 0)), 1);
  assert.equal(R.charHealOnWin(R.makeRun(1, 'knight', 0)), 1);
  assert.equal(R.charStartBurn(R.makeRun(1, 'pyromancer', 0)), 2);
  assert.equal(R.charStartBurn(R.makeRun(1, 'knight', 0)), 0);
  assert.equal(R.CARDS.huijin.dmg, 4);
  assert.equal(R.CARDS.huijin.hits, 2);
  assert.equal(R.CARDS.shihun.drain, 0.4);
});

test('V34-06 回归 BUG-10：tickScorchUnit 行动前引爆、致死清零且不跨单位', () => {
  const a = { hp: 10, block: 5, status: R.makeStatus({ scorch: 3 }), name: '甲' };
  const r = R.tickScorchUnit(a);
  assert.equal(r.damage, 6, '3 层灼痕 = 6');
  assert.equal(a.hp, 4, '无视护甲');
  assert.equal(a.block, 5, '护甲不吸收');
  assert.equal(a.status.scorch, 0, '引爆后清零');
  assert.equal(r.died, false);
  const b = { hp: 4, block: 0, status: R.makeStatus({ scorch: 2 }), name: '乙' };
  const r2 = R.tickScorchUnit(b);
  assert.equal(r2.died, true);
  assert.equal(b.hp, 0);
  const src = read('src/flow/battle.js');
  const enemyAct = src.slice(src.indexOf('async function enemyAct'), src.indexOf('function startPlayerTurn'));
  assert.ok(!enemyAct.includes('tickScorchAll'), 'enemyAct 不再调用旧的全体回合末引爆');
  assert.ok(enemyAct.indexOf('tickUnitBurn(unit, eEl)') < enemyAct.indexOf('const it = unit.intent;'), '灼烧在读取并执行意图之前');
  assert.ok(enemyAct.indexOf('RULES.tickScorchUnit(unit)') < enemyAct.indexOf('const it = unit.intent;'), '灼痕在读取并执行意图之前');
  const endTurn = src.slice(src.indexOf('async function endTurn'), src.indexOf('async function discardHandFly'));
  assert.ok(!/tickUnitBurn\(u/.test(endTurn) && !endTurn.includes('tickScorchAll'), 'endTurn 不再追加敌方 DOT');
});

test('V34-07 回归 BUG-12：随从缩放模板、召唤 once、多敌入场补偿', () => {
  const mob = { hpMult: 0.25, atkMult: 0.6, atkBonus: 0, phase2Strength: 1 };
  const p = R.mapBattleProfile('battle', 4, 12348, 1);
  assert.equal(p.packName, '余烬祭司与骨犬');
  assert.equal(p.hpMult, 1.25);
  assert.equal(p.atkBonus, 0);
  assert.equal(p.phase2Strength, 2);
  assert.equal(p.pack.length, 1);
  for (const k of Object.keys(mob)) assert.equal(p.pack[0][k], mob[k], '编队随从 ' + k);
  assert.equal(p.summon.once, true);
  assert.equal(p.summon.hpMult, 0.25);
  assert.equal(p.summon.atkMult, 0.6);
  const enc = R.mapNodeEncounter(R.genMap(12348, 1).nodes.find((n) => n.id === 'r4c0'));
  const defs = R.scaleEncounterEnemies(enc, 0);
  assert.deepEqual(defs.map((d) => [d.id, d.maxHp]), [['cultist', 85], ['hound', 15]]);
  assert.deepEqual(defs[1].intent.attack, [8, 11, 13]);
  assert.equal(defs[1].phase2.strength, 1);
  assert.equal(R.multiEnemyEntryBonus(1).block, 0);
  assert.equal(R.multiEnemyEntryBonus(1).draw, 0);
  assert.deepEqual(R.multiEnemyEntryBonus(2), { block: 4, draw: 1 });
  assert.deepEqual(R.multiEnemyEntryBonus(3), { block: 4, draw: 1 });
  // 单怪数值保持不动
  assert.equal(R.ENEMIES.hound.maxHp, 60);
  assert.deepEqual(R.ENEMIES.hound.intent.attack, [14, 18, 22]);
  assert.equal(R.ENEMIES.hound.phase2.strength, 3);
});

test('V34-08 回归 BUG-12：任意种子每幕最多 1 场多敌，第一幕不再连续双怪', () => {
  for (let s = 1; s <= 80; s++) {
    for (const ch of [1, 2]) {
      const map = R.genMap(s, ch);
      const multi = map.nodes.filter((n) => n.pack || n.summon || n.packName);
      assert.ok(multi.length <= 1, `seed ${s} 第${ch}幕多敌场数 ${multi.length}`);
    }
  }
  const m46 = R.genMap(12346, 1);
  assert.equal(m46.nodes.filter((n) => n.pack || n.summon || n.packName).length, 1);
  assert.equal(m46.nodes.find((n) => n.packName).id, 'r3c1');
  const m48 = R.genMap(12348, 1);
  assert.equal(m48.nodes.filter((n) => n.pack || n.summon || n.packName).length, 1);
  assert.equal(m48.nodes.find((n) => n.packName).id, 'r4c0');
});

test('V34-09 回归 BUG-02/03/11：矮屏顶栏与意图牌定位、敌人立绘可点击', () => {
  const css = read('src/ui/theme-v33.css');
  assert.ok(css.includes('@media (max-height:820px)'), '矮屏媒体查询压缩右上按钮');
  assert.ok(css.includes('left:-132px'), '单敌意图牌左移避免遮挡立绘');
  const idx = css.lastIndexOf('.stage .actor.enemy:not(.dead){');
  assert.ok(idx >= 0);
  const block = css.slice(idx, idx + 400);
  assert.ok(block.includes('pointer-events:auto'), '敌人立绘可接收点击');
  assert.ok(block.includes('cursor:pointer'));
  assert.ok(block.includes('.actor.enemy:not(.dead) img') && block.includes('pointer-events:none'), '立绘 img 不阻断事件');
});

test('V34-10 版本号 3.5 与缓存名同步', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.version, '3.5');
  const v30 = read('src/ui/v30.js');
  assert.ok(v30.includes("VERSION = '3.5'") || v30.includes("VERSION: '3.5'") || v30.includes("'3.5'"), 'V30 版本 3.5');
  const sw = read('sw.js');
  assert.ok(sw.includes('cb-shell-v3.5'), 'Service Worker 缓存名同步');
});

test('V34-11 设置缺口：体验芯片常驻画面页三列网格，高对比与字号同行', () => {
  const v30 = read('src/ui/v30.js');
  assert.ok(v30.includes("fxRow.id = 'v31FxRow'"), '体验芯片框带 #v31FxRow');
  assert.ok(v30.includes('g.insertBefore(fxRow, fxFold)'), '5 个体验芯片挂到画面页而非自定义细节内');
  assert.ok(!/fxFold\.appendChild\(fxRow\)/.test(v30), '不得再塞回折叠');
  assert.ok(v30.includes('rowFont.appendChild(btnHC)'), '高对比开关与字号缩放同行');
  const v33 = read('src/ui/v33-ui.js');
  assert.ok(v33.includes("var fxRow = byId('v31FxRow')") && v33.includes('g.insertBefore(presetRow, anchor)'), '顺序：演出预设 → 体验芯片 → 自定义细节');
  const css = read('src/ui/theme-v33.css');
  const fxIdx = css.indexOf('.v31-fx-row#v31FxRow');
  assert.ok(fxIdx > 0, '存在体验芯片样式块');
  const fxBlock = css.slice(fxIdx, fxIdx + 700);
  assert.ok(fxBlock.includes('grid-template-columns:repeat(3,minmax(0,1fr))'), '体验芯片三列网格');
  assert.ok(css.includes('.v31-fx-row#v31FxRow > .v26-toggle.on{'), '开启态点亮规则');
  assert.ok(css.includes('.v31-fx-row#v31FxRow > .v26-toggle.on::before'), '开启态菱形指示灯点亮');
});

test('V34-12 设置缺口：局内返回主界面与 × 并列、工程/同步文案清理', () => {
  const css = read('src/ui/theme-v33.css');
  assert.ok(!/body:not\(\.portrait\)[^{]*#settingsExit\{display:none/.test(css), '桌面不得再隐藏设置内返回主界面');
  assert.ok(css.includes('#settings .settings-box .v33-set-head-actions #settingsExit'), '右上操作组保留返回主界面样式');
  const v33 = read('src/ui/v33-ui.js');
  assert.ok(v33.includes("ex.textContent = tr('返回主界面', 'Main Menu')"), '返回主界面文案中英同步');
  const html = read('index.html');
  assert.ok(html.includes('id="settingsExit" hidden'), '静态 HTML 保持隐藏态契约，由局内 openSettings 显示');
  assert.ok(!html.includes('settings.lang') && !html.includes('与右上角声音按钮同步'), 'index.html 清理开发者字段与同步文案');
  assert.ok(html.includes('切换后界面文字立即生效，下次启动仍会保留'), '语言说明改为玩家短句');
  const i18n = read('src/ui/i18n.js');
  assert.ok(!i18n.includes('settings.lang') && !i18n.includes('与右上角声音按钮同步'), 'i18n 清理旧工程词条');
  const meta = read('src/flow/meta.js');
  assert.ok(meta.includes('se.hidden = !(Run && S && !S.over && !titleOpen)'), '仅局内打开设置时显示返回主界面');
});

test('V34-13 回归 BUG-18：结束回合内框覆盖旧版 width:42% 扫光样式，四边完整贴合', () => {
  const css = read('src/ui/theme-v33.css');
  const idx = css.indexOf('/* v3.4 BUG-18');
  assert.ok(idx > 0, '存在 BUG-18 修复注释');
  const block = css.slice(idx, css.indexOf('}', css.indexOf('background:', idx)) + 1);
  assert.ok(block.includes('width:auto !important') && block.includes('height:auto !important'), '重置旧版扫光 width/height 锁定');
  assert.ok(block.includes('left:5px !important') && block.includes('right:5px !important'), '左右内缩固定 5px');
  assert.ok(block.includes('top:5px !important') && block.includes('bottom:5px !important'), '上下内缩固定 5px');
  assert.ok(block.includes('transition:none !important'), '隔离旧版 hover 扫光位移过渡');
});

test('V34-14 回归 BUG-19：对阵标题淡入、停留 1.2 秒再淡出，同场重绘不再点亮', () => {
  const js = read('src/ui/v33-ui.js');
  assert.ok(js.includes('VS_ENTER_MS = 250') && js.includes('VS_HOLD_MS = 1200'), '淡入 250ms、完整停留 1200ms');
  assert.ok(js.includes('VS_FADE_MS = 420'), '淡出时长约 420ms');
  assert.ok(js.includes('S !== vsBattleRef'), '以战斗 state 引用识别新战斗');
  assert.ok(js.includes("box.classList.add('leaving')"), '到点进入淡出态');
  assert.ok(js.includes("box.classList.remove('show', 'leaving')"), '淡出后彻底隐藏');
  assert.ok(!js.includes("classList.toggle('show', visible)"), '不得再按存活状态常驻显示');
  const css = read('src/ui/theme-v33.css');
  assert.ok(css.includes('#battleVsTitle.battle-vs-title.show.leaving'), 'CSS 提供淡出态样式');
  assert.ok(css.includes('transition:opacity .42s ease, transform .42s ease'), '淡出过渡存在');
});

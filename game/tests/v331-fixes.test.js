/**
 * 烬誓之旅 · v3.4.0 人工测试 BUG-15/16/17 回归白盒
 * 覆盖：playAfter 回调兼容（函数 / { done }）；battle.js 第一/二幕战后调用签名；
 *       能量球比例变量与 0 能量 CSS 覆盖；拖拽坐标换算静态契约；版本号 3.4.0 / 缓存名。
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const R = require('../src/core/rules.js');
const V31 = require('../src/ui/v31-story.js');
const GLOBAL_STORY = globalThis.V30Story;

function withStoryStub(fn) {
  const calls = [];
  globalThis.V30Story = {
    runSequence(cfg) {
      calls.push(cfg);
      if (cfg.onFinish) cfg.onFinish();
      return true;
    }
  };
  try { return fn(calls); } finally { globalThis.V30Story = GLOBAL_STORY; }
}

test('V331-01 回归 BUG-15：playAfter 兼容 opts.done 对象与直接回调函数', () => {
  const run = R.makeRun(12345, 'knight', 0);
  withStoryStub((calls) => {
    let nObj = 0;
    assert.equal(V31.playAfter('a1_s6_post', null, run, { done: () => { nObj++; } }), true);
    assert.equal(calls.length, 1);
    assert.equal(typeof calls[0].done, 'function', 'runSequence 配置必须带 done');
    calls[0].done();
    assert.equal(nObj, 1, 'opts.done 应被调用');

    let nFn = 0;
    assert.equal(V31.playAfter('a1_s6_post', null, run, () => { nFn++; }), true);
    assert.equal(calls.length, 2);
    calls[1].done();
    assert.equal(nFn, 1, '直接传函数也必须被调用（兼容旧签名）');

    let nAfter = 0;
    assert.equal(V31.playAfter('a2_s4_post', 'save', run, { done: () => { nAfter++; } }), true);
    calls[2].done();
    assert.equal(nAfter, 1, '第二幕 a2_s4_post 追加段回调必须触发');
  });
});

test('V331-02 回归 BUG-15：第一幕 / 第二幕战后剧情调用点传 { done: next }', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/flow/battle.js'), 'utf8');
  assert.ok(src.includes("s.playAfter('a1_s6_post', null, Run, { done: next })"), 'a1_s6_post 必须传 opts 对象');
  assert.ok(src.includes("s.playAfter('a2_s4_post', Run.veilChoice, Run, { done: next })"), 'a2_s4_post 必须传 opts 对象');
  assert.ok(!/s\.playAfter\([^;]*,\s*next\)/.test(src), '不得再把 next 函数直接当 opts 传入');
});

test('V331-03 回归 BUG-16：能量球按比例写入 --e-fill，0 能量有独立暗槽覆盖', () => {
  const renderSrc = fs.readFileSync(path.join(ROOT, 'src/ui/render.js'), 'utf8');
  assert.ok(renderSrc.includes("el.energyOrb.style.setProperty('--e-fill'"), 'renderPiles 必须写入 --e-fill');
  const css = fs.readFileSync(path.join(ROOT, 'src/ui/theme-v33.css'), 'utf8');
  const baseIdx = css.indexOf('var(--e-fill, 100%)');
  assert.ok(baseIdx > 0, '能量球亮青背景需叠加 --e-fill 液面');
  const zeroIdx = css.indexOf('.energy#energyOrb.zero{');
  assert.ok(zeroIdx > baseIdx, '0 能量暗槽规则必须位于亮青背景之后以覆盖 !important');
  const zeroBlock = css.slice(zeroIdx, css.indexOf('}', zeroIdx) + 1);
  assert.ok(/radial-gradient/.test(zeroBlock) && /box-shadow/.test(zeroBlock), '0 能量需替换背景与发光');
  assert.ok(!/#9ef6ff|#2cc4ec|42,204,244/.test(zeroBlock), '0 能量暗槽不得残留亮青高光/辉光');
});

test('V331-04 回归 BUG-17：拖拽 left/top 写 #handArea 局部坐标并换算 zoom', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/ui/input.js'), 'utf8');
  const down = src.slice(src.indexOf("el.addEventListener('pointerdown'"), src.indexOf("el.addEventListener('pointermove'"));
  const move = src.slice(src.indexOf("el.addEventListener('pointermove'"), src.indexOf("el.addEventListener('pointerup'"));
  assert.ok(down.includes("hand.getBoundingClientRect()"), 'pointerdown 需取手牌容器矩形');
  assert.ok(down.includes("((r.left - hr.left) / z)") && down.includes("((r.top - hr.top) / z)"), 'pointerdown 写容器局部坐标');
  assert.ok(down.includes("(r.width / z)") && down.includes("(r.height / z)"), 'pointerdown 尺寸需换算 zoom');
  assert.ok(!down.includes("el.style.left = r.left + 'px'") && !down.includes("el.style.top = r.top + 'px'"), '不得直写视口坐标');
  assert.ok(move.includes("((e.clientX - drag.offX) - hr.left) / z") && move.includes("((e.clientY - drag.offY) - hr.top) / z"), 'pointermove 需换算容器局部坐标');
  const css = fs.readFileSync(path.join(ROOT, 'src/ui/theme-v33.css'), 'utf8');
  assert.ok(css.includes('.card.dragging:hover') && css.includes('z-index:420 !important'), '拖拽态需屏蔽 hover 抬升并置顶');
});

test('V331-05 版本与缓存：package / V30 / V30_DATA / V32 / V33UI / sw 统一 v3.5', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.version, '3.5');
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  assert.match(sw, /CACHE_NAME = 'cb-shell-v3\.(?:4\.1-b(?:[4-9]|[1-9]\d+)|5(?:-b\d+)?)'/, 'SW 缓存至少为祭坛战斗界面版本（v3.5 技能特效升级期允许 cb-shell-v3.5-bN）');
  const v30 = fs.readFileSync(path.join(ROOT, 'src/ui/v30.js'), 'utf8');
  assert.ok(v30.includes("var VERSION = '3.5';"));
  const data = fs.readFileSync(path.join(ROOT, 'src/core/v30-data.js'), 'utf8');
  assert.ok(data.includes("VERSION: '3.5'"));
  const v32 = fs.readFileSync(path.join(ROOT, 'src/ui/v32-ui.js'), 'utf8');
  assert.ok(v32.includes("window.V32.version = '3.5-ui';"));
  const v33 = fs.readFileSync(path.join(ROOT, 'src/ui/v33-ui.js'), 'utf8');
  assert.ok(v33.includes("VERSION: '3.5'"));
});

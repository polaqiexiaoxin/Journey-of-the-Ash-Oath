/**
 * 烬誓之旅 · v3.5 人工测试 BUG-31 回归白盒：战斗 HUD 左上玩家头像裁剪
 * 覆盖：四角色（骑士/灰烬法师/骸骨使徒/灰烬行者）横屏与竖屏头像取景规则，
 *       并用 PNG 实际尺寸按 CSS 公式反算可见窗口，确认头部中心落在头像窗口内。
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const css = read('src/ui/theme-v33.css');
const html = read('index.html');

function pngSize(p) {
  const b = fs.readFileSync(path.join(ROOT, p));
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

/* 角色、立绘、取景参数（width 百分比 / translateY 百分比）、头部中心（立绘像素坐标，人工目检网格量得） */
const SPEC = [
  { key: 'knight', file: 'assets/knight.png', pct: 232, ty: -36.7, head: [600, 690] },
  { key: 'pyromancer', file: 'assets/pyromancer.png', pct: 250, ty: -22, head: [362, 225] },
  { key: 'bonewalker', file: 'assets/bonewalker.png', pct: 250, ty: -19, head: [410, 195] },
  { key: 'ash_wanderer', file: 'assets/ash_wanderer.png', pct: 232, ty: -15.5, head: [470, 210] }
];

/* 按 CSS 公式反算可见窗口（img 像素坐标）：
   img 以 left:50%; top:50% + translate(-50%, ty%) 放置，窗口为正方形；
   水平居中 → x ∈ [w*(0.5 - 50/pct), w*(0.5 + 50/pct)]；
   纵向 → y_top = -(w*50/pct + ty*h/100)，窗口高 = w*100/pct */
function windowRect(img, pct, ty) {
  const win = img.w * 100 / pct;
  const x0 = img.w * (0.5 - 50 / pct);
  const y0 = -(img.w * 50 / pct + ty * img.h / 100);
  return { x0, y0, x1: x0 + win, y1: y0 + win, win };
}

test('V35A-01 回归 BUG-31：横屏玩家头像按角色分别取景（knight/pyromancer/bonewalker）', () => {
  const re = (key) => new RegExp('body\\.v24-battle:not\\(\\.portrait\\) #game #playerPanel \\.avatar img\\[src\\*="' + key + '\\.png"\\]\\{[^}]*\\}');
  const k = re('knight').exec(css);
  const p = re('pyromancer').exec(css);
  const b = re('bonewalker').exec(css);
  assert.ok(k && /width:232% !important/.test(k[0]) && /translate\(-50%, -36\.7%\) !important/.test(k[0]), '骑士：232% / -36.7%');
  assert.ok(p && /width:250% !important/.test(p[0]) && /translate\(-50%, -22%\) !important/.test(p[0]), '灰烬法师：250% / -22%');
  assert.ok(b && /width:250% !important/.test(b[0]) && /translate\(-50%, -19%\) !important/.test(b[0]), '骸骨使徒：250% / -19%');
  // 旧通用底规则保留给灰烬行者（其兜帽立绘旧取景正常）
  const baseWide = /body\.v24-battle:not\(\.portrait\) #game \.panel \.avatar img\{([^}]*)\}/.exec(css);
  assert.ok(baseWide && /width:232% !important/.test(baseWide[1]) && /transform:translate\(-50%, -15\.5%\) !important/.test(baseWide[1]), '通用底规则 232% / -15.5% 保留（灰烬行者沿用）');
  // 玩家角色均已被分角色规则覆盖（不会误落到旧 232%/-15.5% 取景）
  for (const k of ['knight', 'pyromancer', 'bonewalker']) {
    assert.ok(css.includes('#playerPanel .avatar img[src*="' + k + '.png"]'), k + ' 有专属取景规则');
  }
});

test('V35A-02 回归 BUG-31：竖屏小头像与横屏同一套取景参数，不再用 cover 只露上半身', () => {
  assert.ok(/body\.portrait #game #playerPanel \.avatar\{[^}]*overflow:hidden !important/.test(css), '竖屏头像容器裁圆');
  const basePortrait = /body\.portrait #game #playerPanel \.avatar img\{[^}]*\}/.exec(css);
  assert.ok(basePortrait && /position:absolute !important/.test(basePortrait[0]) && /object-fit:initial !important/.test(basePortrait[0]) && /transform:translate\(-50%, -15\.5%\) !important/.test(basePortrait[0]), '竖屏底规则与横屏一致（232% / -15.5% / 绝对定位）');
  assert.ok(/body\.portrait #game #playerPanel \.avatar img\[src\*="knight\.png"\]\{[^}]*translate\(-50%, -36\.7%\)/.test(css), '竖屏骑士 -36.7%');
  assert.ok(/body\.portrait #game #playerPanel \.avatar img\[src\*="pyromancer\.png"\]\{[^}]*width:250% !important; transform:translate\(-50%, -22%\)/.test(css), '竖屏法师 250% / -22%');
  assert.ok(/body\.portrait #game #playerPanel \.avatar img\[src\*="bonewalker\.png"\]\{[^}]*width:250% !important; transform:translate\(-50%, -19%\)/.test(css), '竖屏使徒 250% / -19%');
  assert.ok(html.includes('.avatar img{width:100%;height:100%;object-fit:cover;object-position:50% 2%}'), 'index.html 基础 cover 规则仍在（敌人头像/未列角色兜底）');
});

test('V35A-03 回归 BUG-31：按 PNG 实际尺寸反算可见窗口，头部中心必须落在头像窗口内且不过分偏边', () => {
  for (const sp of SPEC) {
    const img = pngSize(sp.file);
    const r = windowRect(img, sp.pct, sp.ty);
    const [hx, hy] = sp.head;
    assert.ok(hx > r.x0 + r.win * 0.1 && hx < r.x1 - r.win * 0.1, sp.key + ' 头部横向居中：x=' + hx + ' 窗口 ' + r.x0.toFixed(0) + '..' + r.x1.toFixed(0));
    assert.ok(hy > r.y0 + r.win * 0.08 && hy < r.y1 - r.win * 0.08, sp.key + ' 头部纵向在窗口内：y=' + hy + ' 窗口 ' + r.y0.toFixed(0) + '..' + r.y1.toFixed(0));
  }
  // 旧参数（232% / -15.5%，无分角色规则）对骑士只露出立绘最上方 → 窗口不含头部（BUG-31 复现闭环）
  const old = windowRect(pngSize('assets/knight.png'), 232, -15.5);
  assert.ok(old.y1 < 690, '旧参数窗口下沿 ' + old.y1.toFixed(0) + ' 落在骑士头盔(y≈490..860)之上，故看不到头盔');
});
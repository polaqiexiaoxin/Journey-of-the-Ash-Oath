/* ==========================================================================
 * v3.5 技能特效重制引擎「黑曜熔铸 · 体积流体」（样板定调批）
 * 对齐余烬飞弹（fx-ember-missile.js）的工艺水准：
 *  - 法向连续丝带（闭合二次贝塞尔中点平滑，端点顺序无关，非正圆描边缩放）
 *  - 三温色板（hot/core → mid → deep/smoke）+ 私有线性渐变（白炽锋头 → 暗红尾，挂在根内 defs）
 *  - 烘焙体积火焰/血雾/冷烟图集（嵌套 svg viewBox 播帧，不增删 DOM）+ 余烬飞弹火舌 use
 *  - 无状态解析粒子（纯 age 函数，火星速度拉伸、解析落地时间与单次弹跳、碎片自旋、上升余烬）
 *  - 接触即结算：长枪/重斩主时钟到接触点 resolve 交还结算；余波独立非阻塞时钟；顿帧期余波冻结
 *  - 确定性哈希裂纹与粒子（全部种子可复现，禁用随机数函数），不改战斗数值、卡牌数据与存档
 * ========================================================================== */
(function () {
  'use strict';

  var SVG_NS = 'http://www.w3.org/2000/svg';
  function skillClamp(v, lo, hi) { v = Number(v); if (!isFinite(v)) v = lo; return v < lo ? lo : (v > hi ? hi : v); }
  function skillUnit(v) { return skillClamp(v, 0, 1); }
  function skillOut(u) { u = skillUnit(u); return 1 - Math.pow(1 - u, 3); }
  function skillOutQuad(u) { u = skillUnit(u); return 1 - (1 - u) * (1 - u); }
  function skillOutBack(u, s) { u = skillUnit(u); s = s == null ? 1.45 : s; return 1 + (s + 1) * Math.pow(u - 1, 3) + s * Math.pow(u - 1, 2); }
  function skillSnap(v) { return Math.round(v * 100) / 100; }
  var sn = skillSnap;

  function skillHash01(seed, i, salt) {
    var h = (seed >>> 0) ^ (Math.imul((i | 0) + 1, 0x9e3779b1) >>> 0) ^ (Math.imul(((salt || 0) | 0) + 1, 0x85ebca6b) >>> 0);
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function skillMakeSeed(str) {
    str = String(str || 'skill');
    var h = 2166136261 >>> 0;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h || 0x5eed1234;
  }

  function skillLaunchProgress(p) {
    p = skillUnit(p);
    var startShare = 0.24;
    return startShare * p + (1 - startShare) * p * (1 - Math.pow(1 - p, 2.2));
  }

  function skillNormOpts(o) {
    if (typeof o === 'function') return { opts: {}, allowedExtra: o };
    o = o || {};
    return { opts: o, allowedExtra: typeof o.allowed === 'function' ? o.allowed : null };
  }

  function skillFlashAllowed() {
    try {
      if (window.V26 && typeof window.V26.fxAllowed === 'function') return !!window.V26.fxAllowed('flash');
    } catch (e) {}
    return true;
  }
  function skillAnimFull() {
    try {
      if (typeof animLevel !== 'undefined') return animLevel !== 'off';
      return document.body.getAttribute('data-anim') !== 'off';
    } catch (e) { return true; }
  }

  /* ==================== 1. 丝带与几何 ==================== */
  /* 签名：(sampler, sMin, sMax, widthFn, wobbleFn, samples)
     端点顺序无关：sMin/sMax 先排序，始终按 [lo, hi] 正向采样，wobbleFn 可空 */
  function skillRibbonD(sampler, sMin, sMax, widthFn, wobbleFn, samples) {
    var a = skillUnit(sMin), b = skillUnit(sMax);
    var lo = Math.min(a, b), hi = Math.max(a, b);
    if (hi - lo < 0.002) return '';
    if (typeof wobbleFn !== 'function') { samples = wobbleFn || samples; wobbleFn = null; }
    samples = Math.max(8, Math.round(samples || 28));
    var L = [], R = [], i, u, s, p, p0, p1, dx, dy, len, nx, ny, w, wv;
    for (i = 0; i <= samples; i++) {
      u = i / samples;
      s = lo + (hi - lo) * u;
      p = sampler(s);
      p0 = sampler(Math.max(lo, s - 0.004));
      p1 = sampler(Math.min(hi, s + 0.004));
      dx = p1.x - p0.x; dy = p1.y - p0.y; len = Math.hypot(dx, dy) || 1;
      nx = -dy / len; ny = dx / len;
      w = Math.max(0.01, widthFn ? widthFn(u, s) : 10);
      wv = wobbleFn ? wobbleFn(u, s) : 0;
      L.push([p.x + nx * (w + wv), p.y + ny * (w + wv)]);
      R.push([p.x + nx * (-w + wv), p.y + ny * (-w + wv)]);
    }
    var d = 'M' + skillSnap(L[0][0]) + ',' + skillSnap(L[0][1]);
    for (i = 1; i < L.length - 1; i++) {
      d += 'Q' + skillSnap(L[i][0]) + ',' + skillSnap(L[i][1]) + ' ' + skillSnap((L[i][0] + L[i + 1][0]) / 2) + ',' + skillSnap((L[i][1] + L[i + 1][1]) / 2);
    }
    d += 'L' + skillSnap(L[L.length - 1][0]) + ',' + skillSnap(L[L.length - 1][1]);
    d += 'L' + skillSnap(R[R.length - 1][0]) + ',' + skillSnap(R[R.length - 1][1]);
    for (i = R.length - 1; i > 0; i--) {
      d += 'Q' + skillSnap(R[i][0]) + ',' + skillSnap(R[i][1]) + ' ' + skillSnap((R[i][0] + R[i - 1][0]) / 2) + ',' + skillSnap((R[i][1] + R[i - 1][1]) / 2);
    }
    return d + 'Z';
  }

  /* 分形闪电折线（确定性） */
  function skillJaggedBoltD(x0, y0, x1, y1, rough, seed, salt, steps) {
    var ddx = x1 - x0, ddy = y1 - y0;
    var len = Math.hypot(ddx, ddy) || 1;
    var nx = -ddy / len, ny = ddx / len;
    var pts = [[x0, y0], [x1, y1]];
    var depth = 4, amp = rough == null ? 0.5 : rough;
    while (depth-- > 0) {
      var next = [pts[0]];
      for (var i = 0; i < pts.length - 1; i++) {
        var a = pts[i], b = pts[i + 1];
        var mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
        var segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
        var off = (skillHash01(seed, i * 37 + depth * 101, salt || 0) - 0.5) * segLen * amp;
        next.push([mx + nx * off, my + ny * off], b);
      }
      pts = next;
    }
    var out = 'M' + skillSnap(pts[0][0]) + ',' + skillSnap(pts[0][1]);
    for (var k = 1; k < pts.length; k++) out += 'L' + skillSnap(pts[k][0]) + ',' + skillSnap(pts[k][1]);
    return out;
  }

  function skillFootPoint(el, svg) {
    if (typeof fireballPoint === 'function') {
      var q = fireballPoint(el, svg, 0.5, 0.96);
      if (q && isFinite(q.x) && isFinite(q.y)) return q;
    }
    var box = el.getBoundingClientRect();
    return { x: box.left + box.width * 0.5, y: box.top + box.height * 0.96 };
  }
  function skillChestPoint(el, svg, fx, fy) {
    if (typeof fireballPoint === 'function') {
      var q = fireballPoint(el, svg, fx == null ? 0.5 : fx, fy == null ? 0.53 : fy);
      if (q && isFinite(q.x) && isFinite(q.y)) return q;
    }
    var box = el.getBoundingClientRect();
    return { x: box.left + box.width * (fx || 0.5), y: box.top + box.height * (fy || 0.53) };
  }
  function skillStageHeight(svg) {
    var r = svg && svg.getBoundingClientRect();
    return (r && r.height) || window.innerHeight || 1080;
  }
  function skillStageWidth(svg) {
    var r = svg && svg.getBoundingClientRect();
    return (r && r.width) || window.innerWidth || 1920;
  }
  function skillExpandPolyD(basePts, k) {
    k = k == null ? 1 : k;
    var s = '';
    for (var i = 0; i < basePts.length; i++) s += (i ? 'L' : 'M') + basePts[i][0] * k + ',' + basePts[i][1] * k;
    return s + 'Z';
  }

  function skillSigilMarkup(o) {
    o = o || {};
    var col = o.color || '#ffcf66';
    var arcs = o.arcs || 6, starN = o.starN || 0, petals = o.petals || 0, rDots = o.rDots || 0;
    var sw = o.strokeWidth || 1.6;
    var arcsD = '', ticksD = '', dots = '', starD = '', petalD = '';
    var i, a0, a1, c0, s0, c1, s1, tx, ty;
    for (i = 0; i < arcs; i++) {
      a0 = (i / arcs) * Math.PI * 2 + 0.06;
      a1 = ((i + 0.72) / arcs) * Math.PI * 2 - 0.06;
      c0 = Math.cos(a0); s0 = Math.sin(a0); c1 = Math.cos(a1); s1 = Math.sin(a1);
      arcsD += 'M' + (c0 * 0.92).toFixed(3) + ',' + (s0 * 0.92).toFixed(3) + 'A0.92,0.92 0 0 1 ' + (c1 * 0.92).toFixed(3) + ',' + (s1 * 0.92).toFixed(3);
      arcsD += 'M' + (c0 * 1.06).toFixed(3) + ',' + (s0 * 1.06).toFixed(3) + 'A1.06,1.06 0 0 1 ' + (c1 * 1.06).toFixed(3) + ',' + (s1 * 1.06).toFixed(3);
      tx = -s1; ty = c1;
      ticksD += 'M' + (c1 * 0.97).toFixed(3) + ',' + (s1 * 0.97).toFixed(3) +
        'L' + (c1 * 0.79 + tx * 0.055).toFixed(3) + ',' + (s1 * 0.79 + ty * 0.055).toFixed(3) +
        'L' + (c1 * 0.79 - tx * 0.055).toFixed(3) + ',' + (s1 * 0.79 - ty * 0.055).toFixed(3) + 'Z';
    }
    for (i = 0; i < rDots; i++) {
      var ad = (i / rDots) * Math.PI * 2;
      dots += '<circle cx="' + (Math.cos(ad) * 0.78).toFixed(3) + '" cy="' + (Math.sin(ad) * 0.78).toFixed(3) + '" r="0.026" fill="' + col + '" stroke="none"/>';
    }
    for (i = 0; i < starN; i++) {
      var as = (i / starN) * Math.PI * 2;
      var ab = as + Math.PI / starN * 0.42, rTip = 0.64, rIn = 0.2, rSide = 0.31;
      starD += 'M' + (Math.cos(as) * rTip).toFixed(3) + ',' + (Math.sin(as) * rTip).toFixed(3) +
        'L' + (Math.cos(ab) * rSide).toFixed(3) + ',' + (Math.sin(ab) * rSide).toFixed(3) +
        'L' + (Math.cos(as) * rIn).toFixed(3) + ',' + (Math.sin(as) * rIn).toFixed(3) + 'Z';
      starD += 'M' + (Math.cos(as) * rTip).toFixed(3) + ',' + (Math.sin(as) * rTip).toFixed(3) +
        'L' + (Math.cos(as - (ab - as)) * rSide).toFixed(3) + ',' + (Math.sin(as - (ab - as)) * rSide).toFixed(3) +
        'L' + (Math.cos(as) * rIn).toFixed(3) + ',' + (Math.sin(as) * rIn).toFixed(3) + 'Z';
    }
    for (i = 0; i < petals; i++) {
      var ap = (i / petals) * Math.PI * 2 + Math.PI / petals;
      var cp = Math.cos(ap), sp = Math.sin(ap), tpX = -sp, tpY = cp;
      var rB = 0.12, rT = 0.56, wP = 0.11;
      petalD += 'M' + (cp * rB + tpX * wP).toFixed(3) + ',' + (sp * rB + tpY * wP).toFixed(3) +
        'Q' + (cp * 0.36 + tpX * wP * 0.8).toFixed(3) + ',' + (sp * 0.36 + tpY * wP * 0.8).toFixed(3) + ' ' + (cp * rT).toFixed(3) + ',' + (sp * rT).toFixed(3) +
        'Q' + (cp * 0.36 - tpX * wP * 0.8).toFixed(3) + ',' + (sp * 0.36 - tpY * wP * 0.8).toFixed(3) + ' ' + (cp * rB - tpX * wP).toFixed(3) + ',' + (sp * rB - tpY * wP).toFixed(3) + 'Z';
    }
    return '<g fill="none" stroke="' + col + '" stroke-opacity="' + (o.opacity == null ? 0.88 : o.opacity) + '" stroke-linecap="round" stroke-linejoin="round">' +
      '<circle class="sx-ns" cx="0" cy="0" r="1.12" stroke-width="' + (sw * 0.8) + '" stroke-dasharray="0.05 0.07" stroke-opacity="0.5"/>' +
      (arcsD ? '<path class="sx-ns" stroke-width="' + sw + '" d="' + arcsD + '"/>' : '') +
      (ticksD ? '<path class="sx-ns" fill="' + col + '" stroke="none" d="' + ticksD + '"/>' : '') +
      dots +
      (petalD ? '<path class="sx-ns" stroke-width="' + (sw * 0.85) + '" fill="' + col + '" fill-opacity="0.14" d="' + petalD + '"/>' : '') +
      (starD ? '<path class="sx-ns" stroke-width="' + (sw * 0.9) + '" fill="' + col + '" fill-opacity="0.16" d="' + starD + '"/>' : '') +
      '<circle class="sx-ns" cx="0" cy="0" r="0.1" stroke-width="' + (sw * 0.8) + '" stroke-opacity="0.8"/>' +
      '</g>';
  }

  function skillRadialCracks(seed, count, rIn, rOut, branches, kinks) {
    kinks = kinks || 6;
    var segs = [], i, j, a, r0, x0, y0;
    for (i = 0; i < count; i++) {
      a = (i / count) * Math.PI * 2 + (skillHash01(seed, i, 1) - 0.5) * (Math.PI * 2 / count) * 0.7;
      var maxR = rOut * (0.68 + 0.32 * skillHash01(seed, i, 2));
      r0 = rIn * (0.8 + 0.4 * skillHash01(seed, i, 3));
      x0 = Math.cos(a) * r0; y0 = Math.sin(a) * r0;
      var d = 'M' + skillSnap(x0) + ',' + skillSnap(y0);
      var prevA = a;
      for (j = 1; j <= kinks; j++) {
        var t = j / kinks;
        var rj = r0 + (maxR - r0) * t;
        prevA += (skillHash01(seed, i * 31 + j, 4) - 0.5) * 0.52;
        var px = Math.cos(prevA) * rj, py = Math.sin(prevA) * rj;
        d += 'L' + skillSnap(px) + ',' + skillSnap(py);
        if (branches > 0 && j >= 2 && j <= kinks - 1 && skillHash01(seed, i * 17 + j, 5) < branches * 0.32) {
          var ba = prevA + (skillHash01(seed, i * 13 + j, 6) > 0.5 ? 0.72 : -0.72);
          var blen = (maxR - rj) * (0.38 + skillHash01(seed, i + j, 7) * 0.4);
          d += 'M' + skillSnap(px) + ',' + skillSnap(py) + 'l' + skillSnap(Math.cos(ba) * blen) + ',' + skillSnap(Math.sin(ba) * blen);
        }
      }
      segs.push(d);
    }
    return segs.join(' ');
  }

  /* ==================== 2. 色板与共享/私有渐变 ==================== */
  var SKILL_PALETTES = {
    molten:   { hot: '#fff6d6', core: '#ffcf66', mid: '#ff7a24', deep: '#b82a12', smoke: '#2b1216' },
    ember:    { hot: '#ffe9bd', core: '#ff9a38', mid: '#ef531b', deep: '#8f1d12', smoke: '#271014' },
    crimson:  { hot: '#ffd9d2', core: '#ff6b52', mid: '#d9202c', deep: '#6d0b18', smoke: '#260811' },
    blood:    { hot: '#ffc4c0', core: '#e83c46', mid: '#9e1022', deep: '#3f0611', smoke: '#1c050c' },
    scarlet:  { hot: '#ffe0b8', core: '#ff8c42', mid: '#d43c1a', deep: '#6b1310', smoke: '#230b0d' },
    hexgold:  { hot: '#fff4d2', core: '#f6c453', mid: '#d9772b', deep: '#7c2d12', smoke: '#251415' },
    obsidian: { hot: '#f4edff', core: '#c99aff', mid: '#6a3fb5', deep: '#2c1757', smoke: '#140d24' },
    violet:   { hot: '#f6e8ff', core: '#d38cff', mid: '#8b3fd1', deep: '#3d146b', smoke: '#180a2a' },
    abyss:    { hot: '#d9f2ff', core: '#6fa8ff', mid: '#2d4fc9', deep: '#151d5e', smoke: '#0b0e26' },
    soul:     { hot: '#e6fff8', core: '#7ff5da', mid: '#24b8a8', deep: '#0c4a54', smoke: '#081c24' },
    frost:    { hot: '#f2fbff', core: '#a9e6ff', mid: '#3c9de0', deep: '#173f78', smoke: '#0b1b30' },
    tide:     { hot: '#dff8ff', core: '#62d4e8', mid: '#227fa8', deep: '#0f3657', smoke: '#091a2b' },
    venom:    { hot: '#efffd6', core: '#9ef26b', mid: '#35a852', deep: '#134f2b', smoke: '#0b2015' },
    verdant:  { hot: '#e8ffe4', core: '#74d687', mid: '#2c8c58', deep: '#113f2c', smoke: '#091c16' },
    gold:     { hot: '#fff8df', core: '#ffd978', mid: '#e69b2e', deep: '#7d4612', smoke: '#26180d' },
    oath:     { hot: '#fffbe6', core: '#ffd978', mid: '#ff8c2b', deep: '#a83114', smoke: '#2b1312' },
    silver:   { hot: '#ffffff', core: '#d4e4ff', mid: '#6c8cff', deep: '#1d2b5e', smoke: '#181c30' }
  };
  function skillGetPalette(key) { return SKILL_PALETTES[key] || SKILL_PALETTES.molten; }

  function skillEnsureDefs(svgArg) {
    var svg = svgArg || document.getElementById('projectileFxSvg');
    if (!svg) return null;
    var defs = svg.querySelector('defs.skill-fx-shared-defs');
    if (!defs) {
      defs = document.createElementNS(SVG_NS, 'defs');
      defs.setAttribute('class', 'skill-fx-shared-defs');
      svg.insertBefore(defs, svg.firstChild);
    }
    Object.keys(SKILL_PALETTES).forEach(function (key) {
      if (document.getElementById('sg-' + key + '-glow')) return;
      var p = SKILL_PALETTES[key];
      var g1 = document.createElementNS(SVG_NS, 'radialGradient');
      g1.setAttribute('id', 'sg-' + key + '-glow');
      g1.innerHTML = '<stop offset="0" stop-color="' + p.core + '" stop-opacity=".92"/><stop offset=".32" stop-color="' + p.mid + '" stop-opacity=".62"/><stop offset=".68" stop-color="' + p.deep + '" stop-opacity=".26"/><stop offset="1" stop-color="' + p.deep + '" stop-opacity="0"/>';
      var g2 = document.createElementNS(SVG_NS, 'radialGradient');
      g2.setAttribute('id', 'sg-' + key + '-hot');
      g2.innerHTML = '<stop offset="0" stop-color="' + p.hot + '" stop-opacity="1"/><stop offset=".35" stop-color="' + p.core + '" stop-opacity=".85"/><stop offset=".75" stop-color="' + p.mid + '" stop-opacity=".3"/><stop offset="1" stop-color="' + p.mid + '" stop-opacity="0"/>';
      var g3 = document.createElementNS(SVG_NS, 'radialGradient');
      g3.setAttribute('id', 'sg-' + key + '-pool');
      g3.innerHTML = '<stop offset="0" stop-color="' + p.core + '" stop-opacity=".46"/><stop offset=".45" stop-color="' + p.mid + '" stop-opacity=".26"/><stop offset=".8" stop-color="' + p.deep + '" stop-opacity=".09"/><stop offset="1" stop-color="' + p.deep + '" stop-opacity="0"/>';
      var g4 = document.createElementNS(SVG_NS, 'radialGradient');
      g4.setAttribute('id', 'sg-' + key + '-soot');
      g4.innerHTML = '<stop offset="0" stop-color="#0a0608" stop-opacity=".88"/><stop offset=".5" stop-color="#16080c" stop-opacity=".62"/><stop offset="1" stop-color="#1d0a10" stop-opacity="0"/>';
      defs.appendChild(g1); defs.appendChild(g2); defs.appendChild(g3); defs.appendChild(g4);
    });
    if (!document.getElementById('sxLutBlood')) {
      var lutDefs = [
        ['sxLutBlood', '0.06 0.18 0.36 0.58 0.8 0.92 0.98 1 1', '0.012 0.018 0.025 0.04 0.055 0.08 0.11 0.2 0.42', '0.03 0.04 0.06 0.08 0.09 0.11 0.12 0.15 0.22'],
        ['sxLutArcane', '0.03 0.06 0.13 0.26 0.46 0.68 0.86 0.96 1', '0.05 0.11 0.25 0.48 0.74 0.9 0.98 1 1', '0.12 0.24 0.48 0.78 0.96 1 1 1 1'],
        ['sxLutVerdant', '0.03 0.06 0.12 0.24 0.42 0.64 0.85 0.96 1', '0.08 0.18 0.34 0.56 0.8 0.94 1 1 1', '0.06 0.12 0.2 0.28 0.38 0.48 0.6 0.78 0.96'],
        ['sxLutVoid', '0.08 0.18 0.34 0.52 0.72 0.88 0.96 1 1', '0.03 0.05 0.12 0.24 0.42 0.64 0.84 0.94 1', '0.16 0.36 0.64 0.86 1 1 1 1 1'],
        ['sxLutSoul', '0.01 0.03 0.047 0.094 0.14 0.5 0.76 0.9 1', '0.07 0.16 0.29 0.56 0.72 0.96 1 1 1', '0.09 0.2 0.33 0.53 0.66 0.85 0.94 0.97 1']
      ];
      lutDefs.forEach(function (ld) {
        var f = document.createElementNS(SVG_NS, 'filter');
        f.setAttribute('id', ld[0]); f.setAttribute('x', '-6%'); f.setAttribute('y', '-6%');
        f.setAttribute('width', '112%'); f.setAttribute('height', '112%'); f.setAttribute('color-interpolation-filters', 'sRGB');
        f.innerHTML = '<feColorMatrix type="matrix" values="0.299 0.587 0.114 0 0  0.299 0.587 0.114 0 0  0.299 0.587 0.114 0 0  0 0 0 1 0"/>' +
          '<feComponentTransfer><feFuncR type="table" tableValues="' + ld[1] + '"/><feFuncG type="table" tableValues="' + ld[2] + '"/><feFuncB type="table" tableValues="' + ld[3] + '"/></feComponentTransfer>';
        defs.appendChild(f);
      });
    }
    return svg;
  }

  function skillPrivateDefs() {
    return document.createElementNS(SVG_NS, 'defs');
  }
  function skillAttachDefs(root, defs) {
    if (root && defs) root.insertBefore(defs, root.firstChild);
  }
  var skillGradSeq = 0;
  function skillMakeLinearGrad(defs, pal, opts) {
    opts = opts || {};
    var id = 'sfg' + (++skillGradSeq);
    var g = document.createElementNS(SVG_NS, 'linearGradient');
    g.setAttribute('id', id);
    g.setAttribute('gradientUnits', 'userSpaceOnUse');
    g.innerHTML =
      '<stop offset="0" stop-color="' + pal.deep + '" stop-opacity="0"/>' +
      '<stop offset=".16" stop-color="' + pal.deep + '" stop-opacity="' + (opts.deepOp || '.5') + '"/>' +
      '<stop offset="' + (opts.midStop || '.42') + '" stop-color="' + pal.mid + '" stop-opacity="' + (opts.midOp || '.88') + '"/>' +
      '<stop offset="' + (opts.tailStop || '.88') + '" stop-color="' + pal.core + '" stop-opacity=".96"/>' +
      '<stop offset="1" stop-color="' + (opts.headColor || pal.hot) + '" stop-opacity="1"/>';
    defs.appendChild(g);
    return { el: g, id: id };
  }
  function skillMakeCrossGrad(defs, stops) {
    var id = 'sfg' + (++skillGradSeq);
    var g = document.createElementNS(SVG_NS, 'linearGradient');
    g.setAttribute('id', id);
    g.innerHTML = stops.map(function (s) {
      return '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"' + (s[2] != null ? ' stop-opacity="' + s[2] + '"' : '') + '/>';
    }).join('');
    defs.appendChild(g);
    return id;
  }
  function skillSetLineGrad(lg, x1, y1, x2, y2) {
    if (!lg || !lg.el) return;
    lg.el.setAttribute('x1', skillSnap(x1)); lg.el.setAttribute('y1', skillSnap(y1));
    lg.el.setAttribute('x2', skillSnap(x2)); lg.el.setAttribute('y2', skillSnap(y2));
  }

  /* ==================== 3. 体积图集 ==================== */
  var SKILL_ATLASES = {
    fireBurst: { src: 'assets/fx/ember-missile-impact.webp', cols: 5, rows: 5, cell: 224, frames: 25 },
    blood: { src: 'assets/fx/ember-missile-impact.webp', cols: 5, rows: 5, cell: 224, frames: 25 },
    arcane: { src: 'assets/fx/ember-missile-impact.webp', cols: 5, rows: 5, cell: 224, frames: 25 },
    soul: { src: 'assets/fx/ember-missile-impact.webp', cols: 5, rows: 5, cell: 224, frames: 25 }
  };
  (function skillPreloadAtlases() {
    if (typeof Image === 'undefined') return;
    Object.keys(SKILL_ATLASES).forEach(function (k) {
      var a = SKILL_ATLASES[k];
      try {
        var im = new Image();
        im.decoding = 'async';
        im.src = a.src;
        a.image = im;
        if (im.decode) im.decode().catch(function () {});
      } catch (e) { a.image = { complete: false }; }
    });
  })();

  function skillCreateAtlasNode(key, x, y, size, rot, opacity, extraClass) {
    var a = SKILL_ATLASES[key] || SKILL_ATLASES.fireBurst;
    var wrap = document.createElementNS(SVG_NS, 'svg');
    wrap.setAttribute('class', 'sx-atlas' + (extraClass ? ' ' + extraClass : ''));
    wrap.setAttribute('data-sprite', key);
    wrap.setAttribute('data-atlas', key);
    wrap.setAttribute('x', skillSnap(x - size / 2));
    wrap.setAttribute('y', skillSnap(y - size / 2));
    wrap.setAttribute('width', skillSnap(size));
    wrap.setAttribute('height', skillSnap(size));
    wrap.setAttribute('viewBox', '0 0 ' + a.cell + ' ' + a.cell);
    wrap.setAttribute('overflow', 'hidden');
    wrap.setAttribute('pointer-events', 'none');
    wrap.setAttribute('opacity', opacity == null ? 0 : opacity);
    var lutId = key === 'blood' ? 'sxLutBlood' : (key === 'arcane' ? 'sxLutArcane' : (key === 'soul' ? 'sxLutSoul' : ''));
    var img = document.createElementNS(SVG_NS, 'image');
    img.setAttribute('href', a.src);
    img.setAttribute('x', '0');
    img.setAttribute('y', '0');
    img.setAttribute('width', a.cell * a.cols);
    img.setAttribute('height', a.cell * a.rows);
    img.setAttribute('preserveAspectRatio', 'none');
    if (lutId) { if (!document.getElementById(lutId)) skillEnsureDefs(); img.setAttribute('filter', 'url(#' + lutId + ')'); }
    wrap.appendChild(img);
    var state = { el: wrap, img: img, spec: a };
    state.setFrame = function (frameIdx, scaleMul, op, rotDeg) {
      var f = skillClamp(Math.round(frameIdx), 0, a.frames - 1);
      var col = f % a.cols, row = Math.floor(f / a.cols);
      /* 固定单格视口 viewBox，平移整张雪碧图取格（旧版 viewBox 与 img 双重偏移致第 3 列起整帧裁空） */
      wrap.setAttribute('viewBox', '0 0 ' + a.cell + ' ' + a.cell);
      img.setAttribute('x', String(-col * a.cell));
      img.setAttribute('y', String(-row * a.cell));
      wrap.setAttribute('frame', String(f));
      if (op != null) wrap.setAttribute('opacity', skillSnap(skillUnit(op) * (opacity == null ? 1 : opacity)));
      var sc = scaleMul == null ? 1 : scaleMul;
      wrap.setAttribute('transform', 'translate(' + skillSnap(x) + ' ' + skillSnap(y) + ') rotate(' + skillSnap(rotDeg == null ? (rot || 0) : rotDeg) + ') scale(' + skillSnap(sc) + ') translate(' + skillSnap(-x) + ' ' + skillSnap(-y) + ')');
    };
    state.setFrame(0, 1, 0, rot || 0);
    return state;
  }

  /* ==================== 4. 粒子场（规范契约：SkillParticleField(host, list, palKey)） ==================== */
  /* 每项 {kind, x, y, vx, vy, g, drag, floor, bounce, bornAt, life, r, rot0, spin, d, fill, stroke, size, color, rest}
     所有位置/角度/缩放均为 t = age - bornAt 的解析纯函数 */
  function skillBurstSparks(o) {
    o = o || {};
    var seed = o.seed || 1, n = o.count || 12, out = [];
    var cx = o.cx || 0, cy = o.cy || 0, floor = o.floor != null ? o.floor : 1e6;
    var sMin = o.speedMin || 140, sMax = o.speedMax || 420;
    var a0 = o.angle != null ? o.angle : -Math.PI / 2, spread = o.spread != null ? o.spread : Math.PI * 2;
    var colors = o.colors || ['#fff6d6', '#ffcf66', '#ff7a24'];
    for (var i = 0; i < n; i++) {
      var a = a0 + (skillHash01(seed, i, 1) - 0.5) * spread;
      var sp = sMin + (sMax - sMin) * Math.pow(skillHash01(seed, i, 2), 0.7);
      var life = (o.lifeMin || 420) + ((o.lifeMax || 840) - (o.lifeMin || 420)) * skillHash01(seed, i, 3);
      out.push({
        kind: o.kind || 'spark',
        x: cx + (skillHash01(seed, i, 4) - 0.5) * (o.jitter || 8),
        y: cy + (skillHash01(seed, i, 5) - 0.5) * (o.jitter || 8),
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        g: o.g != null ? o.g : 1100, drag: o.drag != null ? o.drag : 0.6,
        floor: floor, bounce: o.bounce != null ? o.bounce : 0.32,
        bornAt: (o.bornAt || 0) + (o.delaySpread || 40) * skillHash01(seed, i, 6),
        life: life, r: (o.sizeMin || 1.5) + ((o.sizeMax || 3) - (o.sizeMin || 1.5)) * skillHash01(seed, i, 7),
        size: (o.sizeMin || 1.6) + ((o.sizeMax || 3) - (o.sizeMin || 1.6)) * skillHash01(seed, i, 8),
        stroke: colors[i % colors.length], color: colors[i % colors.length],
        d: 'M0,0L14,0'
      });
    }
    return out;
  }

  function SkillParticleField(host, list, palKey) {
    this.host = host;
    this.list = list || [];
    this.palKey = palKey || 'molten';
    this.nodes = [];
    for (var i = 0; i < this.list.length; i++) {
      var it = this.list[i], el;
      if (it.kind === 'mote') {
        el = document.createElementNS(SVG_NS, 'circle');
        el.setAttribute('r', (it.r || 2).toFixed(2));
        el.setAttribute('fill', it.fill || it.color || '#ffcf66');
      } else {
        el = document.createElementNS(SVG_NS, 'path');
        el.setAttribute('d', it.d || 'M0,0L14,0');
        el.setAttribute('fill', it.fill || 'none');
        if (it.stroke) { el.setAttribute('stroke', it.stroke); el.setAttribute('stroke-linecap', 'round'); }
        el.setAttribute('stroke-width', (it.kind === 'shard' ? (it.sw || 1.7) : (it.size || it.r || 2.2)).toFixed(2));
      }
      el.setAttribute('opacity', '0');
      host.appendChild(el);
      this.nodes.push(el);
    }
  }
  /* 带线性阻尼 + 地面一次/二次弹跳的无状态解析轨迹 */
  function skillParticleKinematics(it, ts) {
    var g = it.g || 0, drag = it.drag || 0;
    var x0 = it.x || 0, y0 = it.y || 0, vx0 = it.vx || 0, vy0 = it.vy || 0;
    var floor = it.floor != null ? it.floor : Infinity;
    function freePos(t) {
      if (drag > 0.0001) {
        var k = (1 - Math.exp(-drag * t)) / drag;
        return { x: x0 + vx0 * k, y: y0 + vy0 * k + 0.5 * g * t * t * (drag < 0.05 ? 1 : 0.85), vx: vx0 * Math.exp(-drag * t), vy: vy0 * Math.exp(-drag * t) + g * t * 0.85 };
      }
      return { x: x0 + vx0 * t, y: y0 + vy0 * t + 0.5 * g * t * t, vx: vx0, vy: vy0 + g * t };
    }
    if (!isFinite(floor)) {
      var r0 = freePos(ts);
      return { x: r0.x, y: r0.y, vx: r0.vx, vy: r0.vy, grounded: false };
    }
    var drop = floor - y0;
    if (drop <= 0 && vy0 >= 0) return { x: x0, y: floor, vx: 0, vy: 0, grounded: true };
    // 首次触地时间（无阻尼近似 + 阻尼修正迭代 3 次收敛，确定性）
    var tl = skillSolveLandTime(vy0, g, Math.max(0, drop));
    if (drag > 0) {
      for (var itN = 0; itN < 3; itN++) {
        var pL = freePos(tl);
        var err = pL.y - floor;
        var vyL = Math.abs(pL.vy) || 1;
        tl = Math.max(0, tl - err / vyL);
      }
    }
    if (ts <= tl || tl <= 0) {
      var r1 = freePos(ts);
      if (r1.y > floor) r1.y = floor;
      return { x: r1.x, y: Math.min(floor, r1.y), vx: r1.vx, vy: r1.vy, grounded: false };
    }
    // 第一次落地后的位置：以落地时刻解析值为起点继续阻尼抛体
    var pl = freePos(tl);
    var bounce = it.bounce != null ? it.bounce : 0.32;
    var vyB = -Math.abs(pl.vy) * bounce, vxB = pl.vx * 0.5;
    var t1 = ts - tl;
    var tAir2 = vyB < 0 ? (-2 * vyB / (g || 1)) : 0;
    if (t1 < tAir2) {
      var yb = floor + vyB * t1 + 0.5 * g * t1 * t1;
      return { x: pl.x + vxB * t1, y: Math.min(floor, yb), vx: vxB, vy: vyB + g * t1, grounded: false };
    }
    // 第二次落地后贴地摩擦滑行
    var t2 = t1 - tAir2;
    var land2X = pl.x + vxB * tAir2;
    var friction = Math.max(0, 1 - t2 * 5);
    return { x: land2X + vxB * 0.2 * t2 * friction, y: floor, vx: vxB * friction, vy: 0, grounded: true };
  }
  function skillSolveLandTime(vy, g, drop) {
    if (g <= 0) return drop / Math.max(1, vy);
    var disc = vy * vy + 2 * g * Math.max(0, drop);
    return (-vy + Math.sqrt(Math.max(0, disc))) / g;
  }

  SkillParticleField.prototype.paint = function (age) {
    for (var i = 0; i < this.list.length; i++) {
      var it = this.list[i], el = this.nodes[i];
      var born = it.bornAt || 0, life = it.life || 600;
      var t = age - born;
      if (t < 0 || t >= life) { el.setAttribute('opacity', '0'); continue; }
      var ts = t / 1000, u = t / life;
      var k = skillParticleKinematics(it, ts);
      var op, rot = 0, sx = 1, sy = 1;
      if (it.kind === 'mote') {
        op = Math.sin(Math.PI * Math.min(1, u * 1.05)) * (1 - u * 0.25) * (it.op != null ? it.op : 0.9);
        el.setAttribute('cx', skillSnap(k.x));
        el.setAttribute('cy', skillSnap(k.y));
        el.setAttribute('opacity', skillSnap(skillUnit(op)));
        continue;
      }
      if (it.kind === 'shard') {
        rot = (it.rot0 || 0) + (it.spin || 360) * ts * (k.grounded ? 0.15 : 1);
        var scSh = (it.r || 6) / 6;
        sx = scSh; sy = scSh;
        op = Math.min(1, t / 35) * Math.pow(1 - u, 0.75);
      } else {
        rot = Math.atan2(k.vy, k.vx) * 180 / Math.PI;
        var spd = Math.hypot(k.vx, k.vy);
        sx = Math.max(0.3, Math.min(2.2, spd / 340));
        op = Math.min(1, t / 30) * Math.pow(1 - u, 0.85) * (it.op != null ? it.op : 1);
      }
      el.setAttribute('transform', 'translate(' + skillSnap(k.x) + ' ' + skillSnap(k.y) + ') rotate(' + skillSnap(rot) + ') scale(' + skillSnap(sx) + ',' + skillSnap(sy) + ')');
      el.setAttribute('opacity', skillSnap(skillUnit(op)));
    }
  };

  /* 火舌（<use href="#emberFlameLobe">，尖端朝 -y） */
  var LOBE_OUTER_D = 'M-.88,.69 C-1.28,.13 -1.03,-.48 -.77,-.93 Q-.73,-.53 -.60,-.44 C-.54,-.97 -.15,-1.30 -.13,-1.88 C.38,-1.57 .33,-1.04 .61,-.95 Q.78,-1.05 .8,-1.31 C1.13,-.98 .97,-.52 1.02,-.3 C1.32,.52 .66,1.06 .1,1.14 Q-.59,1.21 -.88,.69Z';
  var LOBE_INNER_D = 'M-.53,.67 C-.74,.31 -.47,-.18 -.32,-.38 Q-.34,-.09 -.18,-.11 C.03,-.44 .08,-.59 .16,-.99 C.47,-.68 .45,-.46 .53,-.25 C.79,.21 .59,.71 .24,.89 Q-.24,1.13 -.53,.67Z';
  function skillMakeTintedFlameNode(parent, outerGId, coreGId) {
    var g = document.createElementNS(SVG_NS, 'g');
    g.setAttribute('class', 'sx-pal-lobe');
    g.setAttribute('opacity', '0');
    var p1 = document.createElementNS(SVG_NS, 'path'), p2 = document.createElementNS(SVG_NS, 'path');
    p1.setAttribute('fill', 'url(#' + outerGId + ')'); p1.setAttribute('d', LOBE_OUTER_D);
    p2.setAttribute('fill', 'url(#' + coreGId + ')'); p2.setAttribute('d', LOBE_INNER_D); p2.setAttribute('opacity', '0.86');
    g.appendChild(p1); g.appendChild(p2);
    parent.appendChild(g);
    return g;
  }
  function skillMakeFlameNode(parent, hot) {
    var u = document.createElementNS(SVG_NS, 'use');
    u.setAttribute('href', '#emberFlameLobe');
    u.setAttribute('class', hot ? 'sx-flame-hot' : 'sx-flame-warm');
    u.setAttribute('opacity', '0');
    parent.appendChild(u);
    return u;
  }
  function skillPaintFlameLobe(node, f, age) {
    var t = age - (f.born || 0), life = f.life || 800;
    if (t < 0 || t > life) { node.setAttribute('opacity', '0'); return; }
    var u = t / life;
    var grow = Math.min(1, t / (f.grow || 60));
    var drift = t / 1000;
    var x = (f.x || 0) + (f.ox || 0) + (f.vx || 0) * drift + Math.sin(t * 0.009 + (f.ph || 0)) * (f.sway || 5);
    var y = (f.y || 0) + (f.oy || 0) + (f.vy || -35) * drift;
    var r = (f.r || 20) * (0.6 + 0.45 * grow) * (1 - 0.42 * u);
    var stretch = (f.stretch || 1.3) * (1 + 0.16 * Math.sin(t * 0.017 + (f.ph || 0)));
    var rot = (f.rot != null ? f.rot : 0) + Math.sin(t * 0.011 + (f.ph || 0)) * (f.rotAmp || 13);
    node.setAttribute('transform', 'translate(' + skillSnap(x) + ' ' + skillSnap(y) + ') rotate(' + skillSnap(rot) + ') scale(' + skillSnap(r) + ' ' + skillSnap(r * stretch) + ')');
    node.setAttribute('opacity', skillSnap(skillUnit((f.op || 0.88) * grow * Math.pow(1 - u, 1.05))));
  }

  /* ==================== 5. 根节点、主时钟与通用能力 ==================== */
  function skillBeginRoot(cls, cardId, weight, paletteKey, variant, fxKind) {
    var svg = skillEnsureDefs();
    if (!svg) return null;
    var root = document.createElementNS(SVG_NS, 'g');
    root.setAttribute('class', 'skill-fx ' + cls);
    root.setAttribute('data-skill-fx', fxKind || cls);
    root.setAttribute('data-card', cardId || '');
    root.setAttribute('data-weight', weight || 'normal');
    root.setAttribute('data-palette', paletteKey || 'molten');
    root.setAttribute('data-variant', variant || 'default');
    root.setAttribute('data-stage', 'windup');
    root.setAttribute('pointer-events', 'none');
    if (!skillFlashAllowed()) root.classList.add('is-muted');
    svg.appendChild(root);
    return root;
  }
  function skillCleanRoot(root) {
    if (root && root.parentNode) root.parentNode.removeChild(root);
  }
  function skillFxClock(duration, allowed, paint, done) {
    duration = Math.max(1, duration);
    var doneCalled = false;
    function onceDone(completed) {
      if (doneCalled) return;
      doneCalled = true;
      try { done(completed); } catch (e) {}
    }
    if (typeof window.__skillFxClockHook === 'function') {
      window.__skillFxClockHook(duration, allowed, paint, onceDone);
      return { duration: duration, allowed: allowed, paint: paint, done: onceDone };
    }
    var last = performance.now(), age = 0, rafId = 0, stopped = false, watchdog = 0, guardTimer = 0, lastTickAt = last;
    function stop(completed) {
      if (stopped) return;
      stopped = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (watchdog) clearTimeout(watchdog);
      if (guardTimer) clearInterval(guardTimer);
      onceDone(completed);
    }
    function tick(now) {
      if (stopped) return;
      lastTickAt = now;
      var dt = Math.min(64, Math.max(0, now - last));
      last = now;
      if (window.__skillFxFreezeUntil && now < window.__skillFxFreezeUntil) dt = 0;
      age += dt;
      if (!allowed()) { stop(false); return; }
      try { paint(age); } catch (e) { stop(false); return; }
      if (age >= duration) { stop(true); return; }
      rafId = requestAnimationFrame(tick);
    }
    paint(0);
    rafId = requestAnimationFrame(tick);
    /* 兜底补帧：rAF 被节流 / 无头虚拟时间（--virtual-time-budget）不给帧时（后台标签、旧无头），
       每 50ms 检查一次——若 120ms 内没有 rAF 帧，就按真实时间补一次 tick，让特效照常走完 / 被跳过立即收束；
       真实浏览器 rAF 每帧都会刷新 lastTickAt，此定时器只做空转判断，不改变任何观感 */
    guardTimer = setInterval(function () {
      if (stopped) return;
      if (performance.now() - lastTickAt > 120) tick(performance.now());
    }, 50);
    /* 终极看门狗：即便补帧也被极端环境卡住，也保证出牌 await 的 Promise 不会永远挂起 */
    watchdog = setTimeout(function () { stop(age >= duration); }, duration * 3 + 1500);
    return { duration: duration, stop: function () { stop(false); } };
  }
  function skillLiveAllowed(root, allowedExtra, targetEl) {
    return function () {
      if (!root || !root.isConnected) return false;
      if (document.hidden || !skillAnimFull()) return false;
      if (targetEl && targetEl.isConnected === false) return false;
      // 玩家主动点跳过结算时立即收束当前牌特效（下一张牌 cardPlayed 已复位 resolveSkipped，不受影响）；超预算不提前掐死主特效
      if (window.V24 && typeof window.V24.isResolveSkipped === 'function' && window.V24.isResolveSkipped()) return false;
      if (allowedExtra) { try { return !!allowedExtra(); } catch (e) { return false; } }
      return true;
    };
  }
  function skillAnimLite() {
    try {
      if (typeof animLevel !== 'undefined' && animLevel === 'lite') return true;
    } catch (e) {}
    return document.body.getAttribute('data-anim') === 'lite';
  }
  function skillSpeedScale(isLite, opts) {
    var sp = 1;
    if (opts && opts.speed) sp = Number(opts.speed) || 1;
    else if (opts && opts.timeScale) sp = Number(opts.timeScale) || 1;
    else if (window.V24 && typeof window.V24.timeScale === 'function') {
      try { sp = (window.V24.timeScale(100) || (isLite ? 60 : 100)) / 100; } catch (e) { sp = isLite ? 0.6 : 1; }
    } else if (isLite) sp = 0.6;
    return Math.max(0.15, Math.min(3, sp));
  }
  function skillFlashScale() { return skillFlashAllowed() ? 1 : 0.68; }

  function skillEntryAllowed() {
     if (!skillAnimFull()) return false;
     return !document.hidden;
   }

  /* ==================== 6. 长枪投射（誓火长枪：余烬飞弹同款流体火尾 + 裹焰火衣 + 坠落火滴） ==================== */
  function skillRGrad(defs, stops) {
    var id = 'sfg' + (++skillGradSeq);
    var g = document.createElementNS(SVG_NS, 'linearGradient');
    g.setAttribute('id', id);
    g.innerHTML = stops.map(function (s) { return '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"' + (s[2] != null ? ' stop-opacity="' + s[2] + '"' : '') + '/>'; }).join('');
    defs.appendChild(g);
    return { el: g, id: id };
  }
  function skillInflowArcs(count, rOut, rIn, swirl, spin) {
    var d = '';
    for (var i = 0; i < count; i++) {
      var a = (i / count) * Math.PI * 2 + spin;
      var aIn = a + swirl;
      var x0 = Math.cos(a) * rOut, y0 = Math.sin(a) * rOut * 0.88;
      var x1 = Math.cos(aIn) * rIn, y1 = Math.sin(aIn) * rIn * 0.88;
      var cx = Math.cos(a + swirl * 0.42) * ((rOut + rIn) * 0.56), cy = Math.sin(a + swirl * 0.42) * ((rOut + rIn) * 0.56) * 0.88;
      d += 'M' + skillSnap(x0) + ',' + skillSnap(y0) + 'Q' + skillSnap(cx) + ',' + skillSnap(cy) + ' ' + skillSnap(x1) + ',' + skillSnap(y1);
    }
    return d;
  }
  function skillCleanSealMarkup(col, hot, sw) {
    return '<g fill="none" stroke="' + col + '" stroke-linecap="round">' +
      '<circle class="sx-ns" cx="0" cy="0" r="1" stroke-width="' + sw + '" stroke-opacity=".95"/>' +
      '<circle class="sx-ns" cx="0" cy="0" r=".86" stroke-width="' + (sw * 0.75) + '" stroke-opacity=".7" stroke-dasharray="0.14 0.08"/>' +
      '<circle class="sx-ns" cx="0" cy="0" r=".56" stroke-width="' + (sw * 0.7) + '" stroke="' + hot + '" stroke-opacity=".85"/>' +
      '<path class="sx-ns" d="M0,-1.16 L0.08,-1.02 L-0.08,-1.02 Z M0,1.16 L0.08,1.02 L-0.08,1.02 Z M-1.16,0 L-1.02,0.08 L-1.02,-0.08 Z M1.16,0 L1.02,0.08 L1.02,-0.08 Z" fill="' + hot + '" stroke="none"/>' +
      '<polygon class="sx-ns" points="0,-0.72 0.62,0.36 -0.62,0.36" stroke="' + hot + '" stroke-width="' + (sw * 0.7) + '" stroke-opacity=".75"/>' +
      '<polygon class="sx-ns" points="0,0.72 0.62,-0.36 -0.62,-0.36" stroke="' + hot + '" stroke-width="' + (sw * 0.7) + '" stroke-opacity=".75"/>' +
      '</g>';
  }
  var lastLanceAngle = -3;

  function playLanceFX(card, fromEl, toEl, optsOrAllowed) {
    card = card || {};
    var norm = skillNormOpts(optsOrAllowed);
    var opts = norm.opts, extraOk = norm.allowedExtra;
    if (!fromEl || !toEl || !skillEntryAllowed()) return Promise.resolve(false);
    var charged = !!(card.bonusIfShield && typeof S !== 'undefined' && S && S.player && S.player.emberShield > 0) || opts.variant === 'charged';
    var palKey = charged ? 'soul' : (opts.palette || 'oath');
    var pal = skillGetPalette(palKey);
    var svg = skillEnsureDefs();
    if (!svg) return Promise.resolve(false);

    var start = skillChestPoint(fromEl, svg, 0.80, 0.43);
    var end = skillChestPoint(toEl, svg, 0.50, 0.52);
    var dx = end.x - start.x, dy = end.y - start.y;
    var dist = Math.hypot(dx, dy) || 1;
    var stageH = skillStageHeight(svg);
    var L = skillClamp(stageH * 0.205, 138, 196);
    var TL = L / 150;
    var p0 = { x: start.x + dx * 0.06, y: start.y + dy * 0.06 - 12 };
    var mid = { x: start.x + dx * 0.50, y: Math.min(start.y, end.y) - dist * 0.052 };
    function pathAt(s) {
      s = skillUnit(s);
      var a = (1 - s) * (1 - s), b = 2 * s * (1 - s), c = s * s;
      var x = a * p0.x + b * mid.x + c * end.x, y = a * p0.y + b * mid.y + c * end.y;
      var tx = 2 * (1 - s) * (mid.x - p0.x) + 2 * s * (end.x - mid.x);
      var ty = 2 * (1 - s) * (mid.y - p0.y) + 2 * s * (end.y - mid.y);
      var tl = Math.hypot(tx, ty) || 1;
      return { x: x, y: y, ux: tx / tl, uy: ty / tl, ang: Math.atan2(ty, tx) * 180 / Math.PI };
    }
    lastLanceAngle = pathAt(0.97).ang;
    var footEnd = skillFootPoint(toEl, svg);
    var groundY = Math.max(end.y + 30, footEnd.y - 8);

    var root = skillBeginRoot('sx-lance skill-fx-lance', card.id, opts.weight || 'normal', palKey, 'lance', 'lance');
    root.setAttribute('data-charged', charged ? '1' : '0');
    var defs = skillPrivateDefs();
    function tailGrad(stops) {
      var gid = 'sfg' + (++skillGradSeq);
      var el = document.createElementNS(SVG_NS, 'linearGradient');
      el.setAttribute('id', gid);
      el.innerHTML = stops.map(function (st) {
        return '<stop offset="' + st[0] + '" stop-color="' + st[1] + '" stop-opacity="' + st[2] + '"/>';
      }).join('');
      defs.appendChild(el);
      return { el: el, id: gid };
    }
    var gSmoke = tailGrad([['0', pal.smoke, '.0'], ['.3', pal.deep, '.2'], ['.72', pal.deep, '.42'], ['1', pal.mid, '.58']]);
    var gOuter = tailGrad([['0', '#8e2c1a', '0'], ['.25', '#c84420', '.41'], ['.68', '#e95725', '.86'], ['1', '#ff9c45', '.96']]);
    var gMid = tailGrad([['0', '#cc491b', '0'], ['.38', '#f27627', '.69'], ['1', '#ffbe69', '1']]);
    var gInner = tailGrad([['0', '#ff8c2c', '0'], ['.49', '#ffc663', '.73'], ['1', '#fff2c6', '1']]);
    var gHot = tailGrad([['0', '#ffc663', '0'], ['.55', '#fff0bf', '.85'], ['1', '#fffef8', '1']]);
    var shaftId = skillMakeCrossGrad(defs, [['0', '#ffe7a3'], ['.32', '#c68b3c'], ['.64', '#5b3118'], ['1', '#2b160d']]);
    var headId = skillMakeCrossGrad(defs, [['0', pal.mid], ['.42', pal.core], ['1', pal.hot]]);
    var wingId = skillMakeCrossGrad(defs, [['0', '#3b2112'], ['.45', '#b87f34'], ['.75', '#ffdf8e'], ['1', pal.core]]);
    [shaftId, headId, wingId].forEach(function (gid) {
      var gg = defs.querySelector('#' + gid);
      if (gg) { gg.setAttribute('x1', '0'); gg.setAttribute('y1', '0'); gg.setAttribute('x2', '0'); gg.setAttribute('y2', '1'); }
    });

    root.innerHTML =
      `<ellipse class="sx-lance-pool" cx="${skillSnap(start.x)}" cy="${skillSnap(groundY)}" rx="${skillSnap(L * 0.6)}" ry="${skillSnap(L * 0.12)}" fill="url(#sg-${palKey}-pool)" opacity="0"/>` +
      `<g class="sx-lance-gather" transform="translate(${skillSnap(start.x)} ${skillSnap(start.y)})" opacity="0">` +
        `<ellipse cx="0" cy="0" rx="${skillSnap(L * 0.95)}" ry="${skillSnap(L * 0.62)}" fill="url(#sg-${palKey}-glow)" opacity=".72"/>` +
        `<g class="sx-lance-rune0">${skillCleanSealMarkup(pal.core, pal.hot, 2.2)}</g>` +
        `<g class="sx-lance-rune1">${skillSigilMarkup({ arcs: 4, petals: 0, rDots: 8, color: pal.core, strokeWidth: 2.0, opacity: 0.9 })}</g>` +
        `<path class="sx-lance-inflow" d="" fill="none" stroke="${pal.hot}" stroke-width="2.1" stroke-linecap="round"/>` +
        `<path class="sx-lance-inflow2" d="" fill="none" stroke="${pal.core}" stroke-width="1.3" stroke-linecap="round"/>` +
      `</g>` +
      `<g class="sx-lance-tail" visibility="hidden">` +
        `<g class="sx-lance-tail-local">` +
          `<path class="sx-lance-ribbon sx-lance-tail0" d="" fill="url(#${gSmoke.id})"/>` +
          `<path class="sx-lance-ribbon sx-lance-tail1" d="" fill="url(#${gOuter.id})"/>` +
          `<path class="sx-lance-ribbon sx-lance-tail2" d="" fill="url(#${gMid.id})"/>` +
          `<path class="sx-lance-ribbon sx-lance-tail3" d="" fill="url(#${gInner.id})"/>` +
          `<path class="sx-lance-ribbon sx-lance-tail4" d="" fill="url(#${gHot.id})"/>` +

          `<g class="sx-lance-heat"></g>` +
          `<g class="sx-lance-licks"></g>` +
        `</g>` +
        `<g class="sx-lance-mantle" transform="translate(0 0) rotate(0)"><path class="sx-lance-mantle0" fill="url(#emberMantleShell)"/><path class="sx-lance-mantle1" fill="url(#emberMantleSeam)"/></g>` +
      `</g>` +
      `<g class="sx-lance-falls"></g>` +
      `<g class="sx-lance-spear" opacity="0">` +
        `<ellipse cx="${skillSnap(L * 0.28)}" cy="0" rx="${skillSnap(L * 0.42)}" ry="${skillSnap(L * 0.11)}" fill="url(#sg-${palKey}-glow)" opacity=".55"/>` +
        `<path d="M${skillSnap(-L * 0.37)},${skillSnap(-2.2 * TL)} L${skillSnap(L * 0.15)},${skillSnap(-2.6 * TL)} L${skillSnap(L * 0.15)},${skillSnap(2.6 * TL)} L${skillSnap(-L * 0.37)},${skillSnap(2.2 * TL)} Z" fill="url(#${shaftId})" stroke="#1b0d07" stroke-width="1"/>` +
        `<path d="M${skillSnap(-L * 0.36)},${skillSnap(-0.85 * TL)} L${skillSnap(L * 0.14)},${skillSnap(-1.0 * TL)}" stroke="#fff3c4" stroke-width="1.15" opacity=".9"/>` +
        `<rect x="${skillSnap(-L * 0.25)}" y="${skillSnap(-2.9 * TL)}" width="${skillSnap(3.2 * TL)}" height="${skillSnap(5.8 * TL)}" rx="0.8" fill="#dca148" stroke="#241209" stroke-width="0.8"/>` +
        `<rect x="${skillSnap(-L * 0.11)}" y="${skillSnap(-3.0 * TL)}" width="${skillSnap(3.2 * TL)}" height="${skillSnap(6 * TL)}" rx="0.8" fill="#dca148" stroke="#241209" stroke-width="0.8"/>` +
        `<circle cx="${skillSnap(-L * 0.37)}" cy="0" r="${skillSnap(3.2 * TL)}" fill="#e6b055" stroke="#241209" stroke-width="0.9"/>` +
        `<path d="M${skillSnap(L * 0.15)},${skillSnap(-3.8 * TL)} C${skillSnap(L * 0.13)},${skillSnap(-16 * TL)} ${skillSnap(L * 0.06)},${skillSnap(-22 * TL)} ${skillSnap(L * 0.065)},${skillSnap(-19 * TL)} C${skillSnap(L * 0.09)},${skillSnap(-11 * TL)} ${skillSnap(L * 0.14)},${skillSnap(-8.5 * TL)} ${skillSnap(L * 0.19)},${skillSnap(-5.2 * TL)} Z" fill="url(#${wingId})" stroke="#2a1508" stroke-width="1"/>` +
        `<path d="M${skillSnap(L * 0.15)},${skillSnap(3.8 * TL)} C${skillSnap(L * 0.13)},${skillSnap(16 * TL)} ${skillSnap(L * 0.06)},${skillSnap(22 * TL)} ${skillSnap(L * 0.065)},${skillSnap(19 * TL)} C${skillSnap(L * 0.09)},${skillSnap(11 * TL)} ${skillSnap(L * 0.14)},${skillSnap(8.5 * TL)} ${skillSnap(L * 0.19)},${skillSnap(5.2 * TL)} Z" fill="url(#${wingId})" stroke="#2a1508" stroke-width="1"/>` +
        `<path d="M${skillSnap(L * 0.14)},${skillSnap(-5.8 * TL)} C${skillSnap(L * 0.26)},${skillSnap(-10.5 * TL)} ${skillSnap(L * 0.43)},${skillSnap(-6.6 * TL)} ${skillSnap(L * 0.67)},0 L${skillSnap(L * 0.14)},0 Z" fill="#ffe8a3" stroke="#4a260c" stroke-width="0.7"/>` +
        `<path d="M${skillSnap(L * 0.14)},0 L${skillSnap(L * 0.67)},0 C${skillSnap(L * 0.43)},${skillSnap(6.6 * TL)} ${skillSnap(L * 0.26)},${skillSnap(10.5 * TL)} ${skillSnap(L * 0.14)},${skillSnap(5.8 * TL)} Z" fill="#b86a1c" stroke="#4a260c" stroke-width="0.7"/>` +
        `<path d="M${skillSnap(L * 0.145)},0 L${skillSnap(L * 0.67)},0" stroke="#fffbe8" stroke-width="1.5"/>` +
        `<g class="sx-lance-glint" transform="translate(${skillSnap(L * 0.66)} 0)">` +
          `<ellipse cx="0" cy="0" rx="${skillSnap(L * 0.12)}" ry="${skillSnap(L * 0.08)}" fill="url(#sg-${palKey}-hot)"/>` +
          `<path d="M0,${skillSnap(-18 * TL)} L${skillSnap(2 * TL)},0 L0,${skillSnap(18 * TL)} L${skillSnap(-2 * TL)},0 Z M${skillSnap(-30 * TL)},0 L0,${skillSnap(-1.8 * TL)} L${skillSnap(30 * TL)},0 L0,${skillSnap(1.8 * TL)} Z" fill="#fffef8"/>` +
        `</g>` +
      `</g>`;
    skillAttachDefs(root, defs);

    var heatG = root.querySelector('.sx-lance-heat');
    var heatEls = [];
    for (var hi = 0; hi < 5; hi++) {
      var he = document.createElementNS(SVG_NS, 'ellipse');
      he.setAttribute('fill', hi % 2 ? 'url(#emberMissileHeat)' : 'url(#emberMissileGlint)');
      he.setAttribute('rx', skillSnap(L * (0.16 - hi * 0.02)));
      he.setAttribute('ry', skillSnap(L * (0.10 - hi * 0.012)));
      he.setAttribute('opacity', '0');
      heatG.appendChild(he); heatEls.push(he);
    }
    var lickG = root.querySelector('.sx-lance-licks');
    var lickNodes = [];
    for (var li = 0; li < 5; li++) {
      var le = document.createElementNS(SVG_NS, 'ellipse');
      le.setAttribute('fill', li % 2 ? 'url(#emberMissileGlint)' : 'url(#emberMissileHeat)');
      le.setAttribute('rx', skillSnap(23 * (1.35 - li * 0.12)));
      le.setAttribute('ry', skillSnap(23 * (0.89 - li * 0.11)));
      le.setAttribute('opacity', '0');
      lickG.appendChild(le); lickNodes.push(le);
    }
    var fallsG = root.querySelector('.sx-lance-falls');
    var fallNodes = [];
    for (var fi = 0; fi < 14; fi++) fallNodes.push(skillMakeFlameNode(fallsG, fi % 2 === 0));

    var chargeMs = (opts.chargeMs || 125) * (opts.speed || 1);
    var flightMs = (opts.flightMs || 160) * (opts.speed || 1);
    var mainDur = chargeMs + flightMs;
    var wakeMs = opts.lite ? 320 : 560;

    var qGather = root.querySelector('.sx-lance-gather');
    var rune0 = root.querySelector('.sx-lance-rune0');
    var rune1 = root.querySelector('.sx-lance-rune1');
    var inflow = root.querySelector('.sx-lance-inflow');
    var inflow2 = root.querySelector('.sx-lance-inflow2');
    var poolEl = root.querySelector('.sx-lance-pool');
    var tailWrap = root.querySelector('.sx-lance-tail');
    var tailLocal = root.querySelector('.sx-lance-tail-local');
    var spearG = root.querySelector('.sx-lance-spear');
    var tailEls = [0, 1, 2, 3, 4].map(function (k) { return root.querySelector('.sx-lance-tail' + k); });
    var tailCfg = [
      { reach: Math.max(L * 1.85, dist * 0.50), w: L * 0.152, ph: 0.4 },
      { reach: Math.max(L * 1.38, dist * 0.38), w: L * 0.105, ph: 1.9 },
      { reach: Math.max(L * 0.92, dist * 0.27), w: L * 0.060, ph: 3.3 },
      { reach: Math.max(L * 0.58, dist * 0.18), w: L * 0.031, ph: 4.5 },
      { reach: Math.max(L * 0.32, dist * 0.10), w: L * 0.014, ph: 5.6 }
    ];
    var mantleG = root.querySelector('.sx-lance-mantle');
    var mantle0 = root.querySelector('.sx-lance-mantle0');
    var mantle1 = root.querySelector('.sx-lance-mantle1');
    var LANCETAIL_LAYERS = [
      { reach: 5.7, width: 1.06, phase: 5.1 },
      { reach: 6.8, width: 0.84, phase: 0.4 },
      { reach: 5.0, width: 0.58, phase: 1.9 },
      { reach: 3.25, width: 0.29, phase: 3.3 },
      { reach: 2.05, width: 0.15, phase: 4.7 }
    ];
    var glint = root.querySelector('.sx-lance-glint');

    function paintCharge(age) {
      root.setAttribute('data-stage', 'windup');
      tailWrap.setAttribute('visibility', 'hidden');
      var t = skillUnit(age / chargeMs);
      qGather.setAttribute('opacity', '1');
      qGather.setAttribute('transform', 'translate(' + skillSnap(start.x) + ' ' + skillSnap(start.y) + ')');
      var s0 = L * 0.44 * (1.5 - 0.5 * skillOut(t));
      var s1 = L * 0.31 * (1.42 - 0.42 * skillOut(t));
      rune0.setAttribute('transform', 'rotate(' + skillSnap(-25 - t * 140) + ') scale(' + skillSnap(s0) + ')');
      rune0.setAttribute('opacity', skillSnap((0.3 + 0.7 * Math.min(1, t * 2.6)) * (0.7 + 0.3 * Math.sin(Math.PI * t))));
      rune1.setAttribute('transform', 'rotate(' + skillSnap(20 + t * 190) + ') scale(' + skillSnap(s1) + ')');
      rune1.setAttribute('opacity', skillSnap(0.25 + 0.75 * Math.min(1, t * 2.2)));
      inflow.setAttribute('d', skillInflowArcs(14, L * (0.92 - 0.5 * t), L * (0.2 - 0.05 * t), 0.48, t * 2.4));
      inflow.setAttribute('opacity', skillSnap(Math.sin(Math.PI * Math.min(1, t * 1.05)) * 0.9));
      inflow2.setAttribute('d', skillInflowArcs(10, L * (0.75 - 0.42 * t), L * 0.13, -0.6, -t * 2.1));
      inflow2.setAttribute('opacity', skillSnap(Math.sin(Math.PI * Math.min(1, t * 1.08)) * 0.85));
      poolEl.setAttribute('opacity', skillSnap(0.8 * t));
      spearG.setAttribute('opacity', skillSnap(Math.min(1, t * 4.5)));
      var swell = 0.76 + 0.24 * skillOutBack(t, 1.2);
      spearG.setAttribute('transform', 'translate(' + skillSnap(start.x) + ' ' + skillSnap(start.y) + ') rotate(' + skillSnap(pathAt(0).ang - 6 * (1 - t)) + ') scale(' + skillSnap(swell) + ')');
      var mpC = emberMissileMantlePaths(age);
      mantle0.setAttribute('d', mpC[0]);
      mantle1.setAttribute('d', mpC[1]);
      mantleG.setAttribute('transform', 'translate(' + skillSnap(start.x) + ' ' + skillSnap(start.y) + ') rotate(' + skillSnap(angCharge(age)) + ') scale(' + skillSnap(L * 0.125) + ')');
      mantleG.setAttribute('opacity', skillSnap(t * 0.85));
      glint.setAttribute('opacity', skillSnap(0.5 + 0.5 * Math.sin(age * 0.06)));
      fallNodes.forEach(function (n) { n.setAttribute('opacity', '0'); });
    }

    function angCharge(age) { return pathAt(0).ang - 6 * (1 - skillUnit(age / chargeMs)); }
    // 直接沿用余烬飞弹 emberMissileRibbon 的异频边缘与摆动剖面（输出到 tailLocal 局部坐标）
    function scaleLocalD(d, k) {
      return d.replace(/-?\d+(\.\d+)?/g, function (m) { return skillSnap(parseFloat(m) * k); });
    }
    function lanceRibbonD(absMs, head, p, layer) {
      var radius = L * 0.132;
      var cap = Math.max(0, p - L * 0.205 / dist);
      var reach = layer.reach * radius / dist, used = Math.min(cap, reach);
      if (used < 0.001) return { d: '', tipX: -radius };
      var left = [], right = [], n = 18, i;
      var ux = head.ux || Math.cos(head.ang * Math.PI / 180), uy = head.uy || Math.sin(head.ang * Math.PI / 180);
      for (i = 0; i <= n; i++) {
        var t = i / n, f = t * used / reach, q = pathAt(cap - t * used);
        var phase = layer.phase + f * 9.5 - absMs * 0.033;
        var thin = (1 - t) * Math.min(1, cap * 3 / reach);
        var width = radius * layer.width * Math.pow(thin, 1.28) * (1 + 0.24 * Math.sin(phase));
        var wobble = radius * 0.48 * Math.sin(phase * 0.62 + layer.phase) * f;
        left.push(localProj(q, ux, uy, wobble + width * (1 + 0.13 * Math.sin(2 * phase))));
        right.push(localProj(q, ux, uy, wobble - width * (1 + 0.16 * Math.cos(1.4 * phase))));
      }
      var outline = left.concat(right.reverse());
      var d = 'M' + skillSnap(outline[0][0]) + ',' + skillSnap(outline[0][1]);
      for (i = 1; i < outline.length - 1; i++) {
        var x = outline[i][0], y = outline[i][1], nx = outline[i + 1][0], ny = outline[i + 1][1];
        d += 'Q' + skillSnap(x) + ',' + skillSnap(y) + ' ' + skillSnap((x + nx) / 2) + ',' + skillSnap((y + ny) / 2);
      }
      d += 'L' + skillSnap(outline[outline.length - 1][0]) + ',' + skillSnap(outline[outline.length - 1][1]) + 'Z';
      return { d: d, tipX: left[0][0] };
    }
    function localProj(q, ux, uy, w) {
      var dx = q.x - curHeadX, dy = q.y - curHeadY;
      return [dx * ux + dy * uy, -dx * uy + dy * ux + w];
    }
    var curHeadX = 0, curHeadY = 0;

    function paintFlight(absMs, wakeAge) {
      var isWake = wakeAge != null;
      root.setAttribute('data-stage', isWake ? 'wake' : 'flight');
      tailWrap.setAttribute('visibility', 'visible');
      qGather.setAttribute('opacity', '0');
      poolEl.setAttribute('opacity', isWake ? skillSnap(Math.max(0, 0.7 - wakeAge / 500)) : skillSnap(0.65));
      poolEl.setAttribute('cx', skillSnap(isWake ? end.x : start.x + dx * skillUnit((absMs - chargeMs) / flightMs)));

      var fp = skillUnit((absMs - chargeMs) / flightMs);
      var p = skillLaunchProgress(fp);
      var pt = pathAt(p);
      var fade = isWake ? Math.max(0, Math.exp(-wakeAge / 210)) : 1;
      var shrink = isWake ? Math.exp(-wakeAge / 85) : 1;
      var ang = isWake ? pt.ang * (1 - Math.min(1, wakeAge / 200)) - wakeAge * 0.025 : pt.ang;
      var ax = isWake ? end.x + (end.x - mid.x) * 0.03 : pt.x;
      var ay = isWake ? end.y - wakeAge * 0.04 : pt.y;
      curHeadX = ax; curHeadY = ay;
      tailLocal.setAttribute('transform', 'translate(' + skillSnap(ax) + ' ' + skillSnap(ay) + ')');

      for (var ti = 0; ti < 5; ti++) {
        var res = lanceRibbonD(absMs, pt, Math.max(0.02, p), LANCETAIL_LAYERS[ti]);
        if (shrink < 0.995) {
          // 余波：尾丝带向命中点整体收缩，避免留长带
          res.d = shrink < 0.03 ? '' : scaleLocalD(res.d, shrink);
        }
        tailEls[ti].setAttribute('d', res.d);
        tailEls[ti].setAttribute('opacity', skillSnap(fade * (ti === 0 ? 0.8 : 1)));
      }
      var mox = -Math.cos(ang * Math.PI / 180) * L * 0.30, moy = -Math.sin(ang * Math.PI / 180) * L * 0.30;
      mantleG.setAttribute('transform', 'translate(' + skillSnap(ax + mox) + ' ' + skillSnap(ay + moy) + ') rotate(' + skillSnap(ang) + ') scale(' + skillSnap(L * 0.122 * (1 - 0.1 * fp)) + ')');
      mantleG.setAttribute('opacity', skillSnap(fade * 0.88));
      var mpF = emberMissileMantlePaths(absMs);
      mantle0.setAttribute('d', mpF[0]);
      mantle1.setAttribute('d', mpF[1]);

      for (var hi = 0; hi < heatEls.length; hi++) {
        var lag = (L * 0.24 + (0.9 + hi * 1.06) * 23) / dist, back = p - lag * (isWake ? shrink : 1);
        if (back <= 0 || isWake) { heatEls[hi].setAttribute('opacity', '0'); continue; }
        var hp2 = pathAt(back), hphase = absMs * 0.047 + hi * 2.13;
        var sway = 23 * (0.22 + hi * 0.055) * Math.sin(hphase);
        var rotA = Math.atan2(hp2.uy, hp2.ux);
        heatEls[hi].setAttribute('cx', skillSnap(hp2.x - ax - hp2.uy * sway));
        heatEls[hi].setAttribute('cy', skillSnap(hp2.y - ay + hp2.ux * sway));
        heatEls[hi].setAttribute('transform', 'rotate(' + skillSnap(rotA * 180 / Math.PI) + ' ' + skillSnap(hp2.x - ax - hp2.uy * sway) + ' ' + skillSnap(hp2.y - ay + hp2.ux * sway) + ')');
        heatEls[hi].setAttribute('opacity', skillSnap(0.78 * (1 - hi * 0.115) * Math.min(1, back / lag)));
      }
      for (var li = 0; li < lickNodes.length; li++) {
        lickNodes[li].setAttribute('opacity', '0'); // 火舌由 heatEls（余烬飞弹同源 tongue）呈现
      }

      // 脱离弹道自由下坠的火滴（余烬飞弹 falling 逻辑：出生即不再追随枪体，受惯性 + 重力落向地面）
      for (var fi = 0; fi < fallNodes.length; fi++) {
        var bornMs = chargeMs + 8 + (fi / fallNodes.length) * (flightMs + 20);
        var tFall = (absMs - bornMs) / 1000;
        var lifeMs = 480 + (fi % 4) * 75;
        if (tFall < 0 || (absMs - bornMs) > lifeMs) { fallNodes[fi].setAttribute('opacity', '0'); continue; }
        var uF = (absMs - bornMs) / lifeMs;
        var pSp = skillLaunchProgress(skillUnit((bornMs - chargeMs) / flightMs));
        var qSp = pathAt(pSp);
        var sOff = ((fi % 3) - 1) * (16 + (fi % 4) * 6);
        var sx0 = qSp.x - qSp.uy * sOff, sy0 = qSp.y + qSp.ux * sOff;
        var vx0 = qSp.ux * (120 + (fi % 3) * 35), vy0 = qSp.uy * 120 - 30;
        var px = sx0 + vx0 * tFall;
        var pyRaw = sy0 + vy0 * tFall + 0.5 * 980 * tFall * tFall;
        var fyGround = groundY - (1 - pSp) * 18;
        var py = pyRaw, vySign = 1;
        if (pyRaw > fyGround) { py = fyGround - (pyRaw - fyGround) * 0.28; vySign = -0.5; }
        py = Math.min(fyGround, py);
        var fR = (L / 180) * (5.8 + (fi % 3) * 1.4) * (1 - 0.35 * uF) * 0.62;
        var fRot = Math.atan2(-(vy0 + 980 * tFall) * vySign, -vx0) * 180 / Math.PI + 90;
        fallNodes[fi].setAttribute('transform', 'translate(' + skillSnap(px) + ' ' + skillSnap(py) + ') rotate(' + skillSnap(fRot) + ') scale(' + skillSnap(fR) + ' ' + skillSnap(fR * 1.3) + ')');
        fallNodes[fi].setAttribute('opacity', skillSnap(Math.pow(1 - uF, 0.9) * 0.85));
      }

      if (!isWake) {
        spearG.setAttribute('opacity', '1');
        spearG.setAttribute('transform', 'translate(' + skillSnap(pt.x) + ' ' + skillSnap(pt.y) + ') rotate(' + skillSnap(pt.ang) + ') scale(1)');
        glint.setAttribute('opacity', skillSnap(0.75 + 0.25 * Math.sin(absMs * 0.07)));
      }
    }

    return new Promise(function (resolve) {
      var settled = false;
      function finish() { if (!settled) { settled = true; resolve(true); } }
      skillFxClock(mainDur, skillLiveAllowed(root, extraOk, toEl), function (age) {
        if (age < chargeMs) paintCharge(age);
        else paintFlight(age, null);
      }, function (completed) {
        if (spearG && spearG.parentNode) spearG.parentNode.removeChild(spearG);
        finish();
        if (!completed || !root.isConnected) { skillCleanRoot(root); return; }
        root.setAttribute('data-resolved', '1');
        skillFxClock(wakeMs, skillLiveAllowed(root, extraOk, toEl), function (wAge) {
          paintFlight(mainDur + wAge * 0.35, wAge);
        }, function () { skillCleanRoot(root); });
      });
    });
  }

  /* 长枪命中层（非阻塞） */
  function impactLance(def, toEl, info, allowedExtra) {
    info = info || {};
    var pal = def.pal || skillGetPalette(def.paletteKey || 'oath');
    var palKey = def.paletteKey || 'oath';
    var svg = skillEnsureDefs();
    if (!svg || !toEl || !skillEntryAllowed()) return Promise.resolve(false);
    if (toEl._sxLanceImpactUntil && performance.now() < toEl._sxLanceImpactUntil) return Promise.resolve(false);
    toEl._sxLanceImpactUntil = performance.now() + 200;
    var end = skillChestPoint(toEl, svg, 0.50, 0.52);
    var foot = skillFootPoint(toEl, svg);
    var floorY = Math.max(foot.y - 8, end.y + 36);
    var stageH = skillStageHeight(svg), stageW = skillStageWidth(svg);
    var size = skillClamp(stageH * 0.285, 155, 318) * (def.sizeMul || 1);
    var seed = skillMakeSeed((def.id || 'lance') + ':impact');

    var root = skillBeginRoot('sx-impact-lance skill-fx-impact', def.id || '', 'normal', palKey, 'impact', 'lance-impact');
    root.setAttribute('data-stage', 'impact');
    root.setAttribute('transform', 'translate(' + skillSnap(end.x) + ' ' + skillSnap(end.y) + ')');
    root.innerHTML =
      `<ellipse class="sx-impact-bloom" cx="0" cy="0" rx="${skillSnap(size * 0.8)}" ry="${skillSnap(size * 0.8)}" fill="url(#sg-${palKey}-glow)" opacity="0"/>` +
      `<g class="sx-impact-spikes"></g>` +
      `<g class="sx-impact-rings">` +
        `<ellipse class="sx-ns" cx="0" cy="0" rx="10" ry="10" fill="none" stroke="${pal.core}" stroke-width="2.4" opacity="0"/>` +
        `<ellipse class="sx-ns" cx="0" cy="0" rx="10" ry="10" fill="none" stroke="${pal.hot}" stroke-width="1.4" opacity="0"/>` +
      `</g>` +
      `<g class="sx-impact-pierce" opacity="0">` +
        `<path class="sx-pierce-outer" d="" fill="${pal.core}" opacity=".6"/>` +
        `<path class="sx-pierce-mid" d="" fill="${pal.hot}"/>` +
        `<path class="sx-pierce-line" d="" stroke="#fffef8" stroke-width="3" stroke-linecap="round" fill="none"/>` +
      `</g>` +
      `<g class="sx-impact-flames"></g>` +
      `<g class="sx-impact-pfield"></g>` +
      `<g class="sx-impact-ground" transform="translate(0 ${skillSnap(floorY - end.y)})">` +
        `<ellipse class="sx-impact-scorch" cx="0" cy="0" rx="${skillSnap(size * 0.55)}" ry="${skillSnap(size * 0.11)}" fill="url(#sg-${palKey}-soot)" opacity="0"/>` +
        `<ellipse class="sx-impact-gpool" cx="0" cy="0" rx="${skillSnap(size * 0.62)}" ry="${skillSnap(size * 0.13)}" fill="url(#sg-${palKey}-pool)" opacity="0"/>` +
        `<ellipse class="sx-impact-fwave sx-ns" cx="0" cy="0" rx="20" ry="5" fill="none" stroke="${pal.core}" stroke-width="2" opacity="0"/>` +
      `</g>`;

    var atlas = skillCreateAtlasNode('fireBurst', 0, -size * 0.03, size * 1.08, -6, 1, 'sx-impact-burst-sprite');
    root.insertBefore(atlas.el, root.querySelector('.sx-impact-flames'));

    var spikeG = root.querySelector('.sx-impact-spikes');
    var spikeEls = [];
    for (var si = 0; si < 12; si++) {
      var spP = document.createElementNS(SVG_NS, 'path');
      spP.setAttribute('fill', si % 2 ? pal.core : pal.hot);
      spP.setAttribute('d', ''); spP.setAttribute('opacity', '0');
      spikeG.appendChild(spP); spikeEls.push(spP);
    }

    var ring0 = root.querySelectorAll('.sx-impact-rings ellipse')[0];
    var ring1 = root.querySelectorAll('.sx-impact-rings ellipse')[1];
    var pierceG = root.querySelector('.sx-impact-pierce');
    var pOuter = root.querySelector('.sx-pierce-outer');
    var pMid = root.querySelector('.sx-pierce-mid');
    var pLine = root.querySelector('.sx-pierce-line');
    var bloom = root.querySelector('.sx-impact-bloom');
    var scorch = root.querySelector('.sx-impact-scorch');
    var gpool = root.querySelector('.sx-impact-gpool');
    var fwave = root.querySelector('.sx-impact-fwave');

    var fLobesG = root.querySelector('.sx-impact-flames');
    var lobes = [], lobeData = [];
    for (var li = 0; li < 10; li++) {
      var la = (li / 10) * Math.PI * 2 + 0.2;
      lobes.push(skillMakeFlameNode(fLobesG, li % 2 === 0));
      lobeData.push({
        x: Math.cos(la) * size * 0.17, y: Math.sin(la) * size * 0.13, ox: 0, oy: 0,
        vx: Math.cos(la) * 24, vy: -26 + Math.sin(la) * 16, r: size * (0.062 + 0.02 * skillHash01(seed, li, 40)),
        born: 6 + li * 5, life: 500 + li * 26, ph: li * 1.4, stretch: 1.25, rot: Math.atan2(Math.cos(la), -Math.sin(la)) * 180 / Math.PI * 0.35, op: 0.86
      });
    }

    var spItems = skillBurstSparks({
      cx: 0, cy: 0, count: 28, seed: seed, angle: (lastLanceAngle || -3) * Math.PI / 180, spread: Math.PI * 1.9, speedMin: 160, speedMax: 580, g: 1150, drag: 0.5,
      lifeMin: 420, lifeMax: 880, delaySpread: 30, sizeMin: 1.5, sizeMax: 3.1, colors: [pal.hot, pal.core, pal.mid], floor: floorY - end.y, bounce: 0.32
    });
    var sparkField = new SkillParticleField(root.querySelector('.sx-impact-pfield'), spItems, palKey);
    var moteList = [];
    for (var mi = 0; mi < 14; mi++) {
      moteList.push({
        kind: 'mote', x: (skillHash01(seed, mi, 51) - 0.5) * size * 0.7, y: (skillHash01(seed, mi, 52) - 0.5) * size * 0.4,
        vx: (skillHash01(seed, mi, 53) - 0.5) * 40, vy: -(45 + skillHash01(seed, mi, 54) * 90), g: -20, drag: 0.4,
        life: 620 + skillHash01(seed, mi, 55) * 420, bornAt: skillHash01(seed, mi, 56) * 120, r: 1.4 + skillHash01(seed, mi, 57) * 1.6, color: pal.core
      });
    }
    var moteField = new SkillParticleField(root.querySelector('.sx-impact-pfield'), moteList, palKey);

    var baseAng = lastLanceAngle || -3;
    var cosA = Math.max(0.4, Math.abs(Math.cos(baseAng * Math.PI / 180)));
    var reachR = Math.min(size * 0.66, ((stageW - end.x - 70) / cosA) * 0.85);
    var reachL = Math.min(size * 0.48, ((end.x - 80) / cosA) * 0.8);

    var total = 680;
    return new Promise(function (resolve) {
      skillFxClock(total, skillLiveAllowed(root, allowedExtra, toEl), function (age) {
        var pt = skillUnit(age / 230);
        if (pt < 1) {
          var appear = Math.min(1, pt * 6), extend = skillOutQuad(Math.min(1, pt * 2.4)), shrinkY = 1 - skillOut(Math.max(0, (pt - 0.3) / 0.7));
          pierceG.setAttribute('opacity', skillSnap(appear * Math.pow(1 - pt, 0.85)));
          pierceG.setAttribute('transform', 'rotate(' + skillSnap(baseAng) + ') translate(' + skillSnap(size * 0.14 * skillOut(pt)) + ' 0)');
          var lLen = reachL * (0.5 + 0.5 * extend), rLen = reachR * (0.42 + 0.58 * extend);
          var hw = size * 0.058 * shrinkY + 0.3, cw = hw * 0.48, mw = hw * 0.72;
          pOuter.setAttribute('d', 'M' + skillSnap(-lLen) + ',0 Q' + skillSnap(rLen * 0.1) + ',' + skillSnap(-hw) + ' ' + skillSnap(rLen) + ',0 Q' + skillSnap(rLen * 0.1) + ',' + skillSnap(hw) + ' ' + skillSnap(-lLen) + ',0 Z');
          pMid.setAttribute('d', 'M' + skillSnap(-lLen * 0.9) + ',0 Q' + skillSnap(rLen * 0.15) + ',' + skillSnap(-mw) + ' ' + skillSnap(rLen * 0.94) + ',0 Q' + skillSnap(rLen * 0.15) + ',' + skillSnap(mw) + ' ' + skillSnap(-lLen * 0.9) + ',0 Z');
          pLine.setAttribute('d', 'M' + skillSnap(-lLen * 0.85) + ',0 L' + skillSnap(rLen * 0.9) + ',0');
          pLine.setAttribute('opacity', skillSnap(shrinkY));
        } else pierceG.setAttribute('opacity', '0');

        var bu = skillUnit(age / 300);
        bloom.setAttribute('opacity', skillSnap(Math.min(1, age / 26) * Math.pow(1 - bu, 1.8) * 0.8));
        var br = size * (0.35 + 0.5 * skillOut(bu));
        bloom.setAttribute('rx', skillSnap(br)); bloom.setAttribute('ry', skillSnap(br));

        for (var s2 = 0; s2 < spikeEls.length; s2++) {
          var sa = (s2 / spikeEls.length) * Math.PI * 2 + skillHash01(seed, s2, 60) * 0.4;
          var su = skillUnit((age - 4 - s2 * 2) / 200);
          if (su <= 0 || su >= 1) { spikeEls[s2].setAttribute('opacity', '0'); continue; }
          var r0 = size * (0.05 + 0.09 * skillOut(su)), r1 = size * (0.32 + 0.56 * skillOut(su)), wA = 0.075 * (1 - su * 0.85);
          var ca = Math.cos(sa), sA = Math.sin(sa), nx = -sA, ny = ca;
          spikeEls[s2].setAttribute('d', 'M' + skillSnap(ca * r0 + nx * r0 * wA) + ',' + skillSnap(sA * r0 + ny * r0 * wA) +
            'Q' + skillSnap(ca * (r0 + r1) * 0.58 + nx * r1 * wA * 0.8) + ',' + skillSnap(sA * (r0 + r1) * 0.58 + ny * r1 * wA * 0.8) + ' ' + skillSnap(ca * r1) + ',' + skillSnap(sA * r1) +
            'Q' + skillSnap(ca * (r0 + r1) * 0.5 - nx * r1 * wA * 0.6) + ',' + skillSnap(sA * (r0 + r1) * 0.5 - ny * r1 * wA * 0.6) + ' ' + skillSnap(ca * r0 - nx * r0 * wA) + ',' + skillSnap(sA * r0 - ny * r0 * wA) + 'Z');
          spikeEls[s2].setAttribute('opacity', skillSnap(Math.pow(1 - su, 1.35) * 0.85));
        }

        var ru0 = skillUnit(age / 340), ru1 = skillUnit((age - 42) / 360);
        ring0.setAttribute('rx', skillSnap(size * (0.08 + 0.6 * skillOut(ru0))));
        ring0.setAttribute('ry', skillSnap(size * (0.08 + 0.6 * skillOut(ru0)) * 0.94));
        ring0.setAttribute('opacity', skillSnap(ru0 > 0 && ru0 < 1 ? Math.pow(1 - ru0, 1.6) * 0.75 : 0));
        ring1.setAttribute('rx', skillSnap(size * (0.06 + 0.5 * skillOut(ru1))));
        ring1.setAttribute('ry', skillSnap(size * (0.06 + 0.5 * skillOut(ru1)) * 0.92));
        ring1.setAttribute('opacity', skillSnap(ru1 > 0 && ru1 < 1 ? Math.pow(1 - ru1, 1.8) * 0.85 : 0));

        var au = skillUnit(age / 450);
        atlas.setFrame(Math.min(18, Math.floor(au * 19)), 0.78 + 0.34 * skillOut(au), age < 320 ? 1 : Math.max(0, 1 - (age - 320) / 160), -6 + age * 0.025);
        for (var li2 = 0; li2 < lobes.length; li2++) skillPaintFlameLobe(lobes[li2], lobeData[li2], age);
        sparkField.paint(age);
        moteField.paint(age);

        scorch.setAttribute('opacity', skillSnap(Math.min(1, age / 60) * Math.max(0, 1 - (age - 260) / 380) * 0.8));
        gpool.setAttribute('opacity', skillSnap(Math.min(1, age / 30) * Math.pow(1 - skillUnit(age / 560), 1.4)));
        fwave.setAttribute('rx', skillSnap(size * (0.12 + 0.85 * skillOut(age / 440))));
        fwave.setAttribute('ry', skillSnap(size * (0.12 + 0.85 * skillOut(age / 440)) * 0.2));
        fwave.setAttribute('opacity', skillSnap(age < 440 ? Math.pow(1 - age / 440, 1.5) * 0.8 : 0));
        if (age >= total * 0.6) root.setAttribute('data-stage', 'dissolve');
      }, function () {
        skillCleanRoot(root);
        resolve(true);
      });
    });
  }

  /* ==================== 7. 劈砍（破釜沉舟：Hermite 过胸新月重弧 + 双面针尖贝刃 + 切向熔渣） ==================== */
  function skillHermiteAt(A, B, m0, m1, u) {
    var u2 = u * u, u3 = u2 * u;
    var h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
    var x = h00 * A.x + h10 * m0.x + h01 * B.x + h11 * m1.x;
    var y = h00 * A.y + h10 * m0.y + h01 * B.y + h11 * m1.y;
    var tx = (6 * u2 - 6 * u) * A.x + (3 * u2 - 4 * u + 1) * m0.x + (-6 * u2 + 6 * u) * B.x + (3 * u2 - 2 * u) * m1.x;
    var ty = (6 * u2 - 6 * u) * A.y + (3 * u2 - 4 * u + 1) * m0.y + (-6 * u2 + 6 * u) * B.y + (3 * u2 - 2 * u) * m1.y;
    var tl = Math.hypot(tx, ty) || 1;
    return { x: x, y: y, ux: tx / tl, uy: ty / tl };
  }

  function skillSlashArc(def, toEl, svg) {
    var c = skillChestPoint(toEl, svg, 0.50, 0.54);
    var pc = skillChestPoint(document.getElementById('playerActor') || toEl, svg, 0.8, 0.5);
    var dir = c.x >= pc.x ? 1 : -1;
    var R = skillClamp(skillStageHeight(svg) * 0.198, 140, 228) * (def.arcMul || 1);
    return skillHermiteCurve(c, R, R * 0.198, 2.18, Math.PI / 4, 0.62, dir, false);
  }

  /* 通用 Hermite 深弧：重定位使 sampler(hitS) 精确落在胸口 c（可选 cxOff/cyOff 偏移），mirror 上下镜像 */
  function skillHermiteCurve(c, R, padUnit, dMul, beta, hitS, dir, mirror, cxOff, cyOff) {
    var D = dMul * R;
    var slope = mirror ? -1 : 1;
    var alpha0 = beta + 0.64, alpha1 = beta - 0.60;
    var A0 = { x: c.x - dir * Math.cos(beta) * D * 0.5, y: c.y - slope * Math.sin(beta) * D * 0.5 };
    var B0 = { x: c.x + dir * Math.cos(beta) * D * 0.5, y: c.y + slope * Math.sin(beta) * D * 0.5 };
    var mLen = D * 0.94;
    var m0 = { x: dir * Math.cos(alpha0) * mLen, y: slope * Math.sin(alpha0) * mLen };
    var m1 = { x: dir * Math.cos(alpha1) * mLen, y: slope * Math.sin(alpha1) * mLen };
    var midH = skillHermiteAt(A0, B0, m0, m1, hitS);
    var tx = c.x + (cxOff || 0), ty = c.y + (cyOff || 0);
    var dx = tx - midH.x, dy = ty - midH.y;
    var A = { x: A0.x + dx, y: A0.y + dy }, B = { x: B0.x + dx, y: B0.y + dy };
    function sampler(u) { return skillHermiteAt(A, B, m0, m1, u); }
    var pt = sampler(hitS);
    return { R: R, c: c, dir: dir, A: A, B: B, hitS: hitS, sampler: sampler, pt: pt, startPt: sampler(0), endPt: sampler(1), cutAngle: Math.atan2(pt.uy, pt.ux), angleDeg: Math.atan2(pt.uy, pt.ux) * 180 / Math.PI };
  }

  function skillPolySampler(pts) {
    var cum = [0], total = 0, i;
    for (i = 1; i < pts.length; i++) { total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); cum.push(total); }
    total = total || 1;
    return function (u) {
      var d = skillClamp(u, 0, 1) * total, k = 1;
      while (k < cum.length - 1 && cum[k] < d) k++;
      var a = pts[k - 1], b = pts[k], seg = (cum[k] - cum[k - 1]) || 1, t = (d - cum[k - 1]) / seg;
      var dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
      return { x: a.x + dx * t, y: a.y + dy * t, ux: dx / len, uy: dy / len };
    };
  }

  /* 7 种刀路骨架几何：crescent / cross / cleave / execute / pierce / ram / z-flash */
  function skillSlashCurve(def, toEl, fromEl, svg, opts) {
    opts = opts || {};
    var variant = def.variant || 'crescent';
    var c = skillChestPoint(toEl, svg, 0.50, 0.54);
    var pc = skillChestPoint(fromEl || document.getElementById('playerActor') || toEl, svg, 0.8, 0.5);
    var dir = c.x >= pc.x ? 1 : -1;
    var R = skillClamp(skillStageHeight(svg) * 0.198, 140, 228) * (def.arcMul || 1);
    var mirror = !!def.mirror;
    var hitS, cur;
    if (variant === 'cleave') {
      return skillHermiteCurve(c, R, R * 0.198, 2.18, def.beta || (Math.PI / 4), 0.62, dir, mirror, def.cxOff != null ? def.cxOff : (opts.cxOff || 0), def.cyOff != null ? def.cyOff : (opts.cyOff || 0));
    }
    if (variant === 'crescent' || variant === 'cross') {
      hitS = def.hitS || 0.58;
      var beta = def.beta != null ? def.beta : (variant === 'cross' ? 1.08 : 0.88);
      cur = skillHermiteCurve(c, R, R * 0.198, variant === 'cross' ? 2.24 : 2.14, beta, hitS, dir, mirror, opts.cxOff || 0, (def.cyOff != null ? def.cyOff : (opts.cyOff || 0)));
      cur.R = R; cur.variant = variant;
      return cur;
    }
    if (variant === 'execute') {
      hitS = 0.62;
      cur = skillHermiteCurve(c, R, R * 0.198, 2.2, 0.06, hitS, dir, false, 0, 0);
      cur.R = R; cur.variant = variant;
      return cur;
    }
    if (variant === 'pierce') {
      hitS = 0.64;
      var D = 2.2 * R;
      var raw = skillPolySampler([{ x: -dir * D * 0.56, y: -D * 0.10 }, { x: dir * D * 0.54, y: D * 0.04 }]);
      var m = raw(hitS), tx = c.x - m.x, ty = (c.y - R * 0.01) - m.y;
      var samplerP = function (u) { var q = raw(u); return { x: q.x + tx, y: q.y + ty, ux: q.ux, uy: q.uy }; };
      var ptP = samplerP(hitS);
      return { R: R, c: c, dir: dir, hitS: hitS, sampler: samplerP, pt: ptP, startPt: samplerP(0), endPt: samplerP(1), cutAngle: Math.atan2(ptP.uy, ptP.ux), angleDeg: Math.atan2(ptP.uy, ptP.ux) * 180 / Math.PI, variant: variant };
    }
    if (variant === 'ram') {
      hitS = 0.58;
      cur = skillHermiteCurve(c, R, R * 0.198, 1.58, def.beta != null ? def.beta : 0.26, hitS, dir, false, def.cxOff || 0, def.cyOff || 0);
      cur.R = R; cur.variant = variant;
      return cur;
    }
    /* z-flash：Z 字三连折返（横向—斜切—横向），hitS 位于斜段正中穿过胸腹 */
    var Dz = 1.62 * R, mz = mirror ? -1 : 1;
    var zox = def.cxOff || 0, zoy = def.cyOff || 0;
    var zp = [
      { x: c.x + zox - dir * Dz * 0.52, y: c.y + zoy - mz * Dz * 0.34 },
      { x: c.x + zox + dir * Dz * 0.52, y: c.y + zoy - mz * Dz * 0.28 },
      { x: c.x + zox - dir * Dz * 0.50, y: c.y + zoy + mz * Dz * 0.32 },
      { x: c.x + zox + dir * Dz * 0.56, y: c.y + zoy + mz * Dz * 0.36 }
    ];
    var rawZ = skillPolySampler(zp);
    hitS = def.hitS || 0.50;
    var mz0 = rawZ(hitS), zdx = c.x + zox - mz0.x, zdy = c.y + zoy - mz0.y;
    var samplerZ = function (u) { var q = rawZ(u); return { x: q.x + zdx, y: q.y + zdy, ux: q.ux, uy: q.uy }; };
    var ptZ = samplerZ(hitS);
    return { R: R, c: c, dir: dir, hitS: hitS, sampler: samplerZ, pt: ptZ, startPt: samplerZ(0), endPt: samplerZ(1), cutAngle: Math.atan2(ptZ.uy, ptZ.ux), angleDeg: Math.atan2(ptZ.uy, ptZ.ux) * 180 / Math.PI, variant: variant };
  }

  /* 刀带统一渲染器：playSlashFX / 汲取挥刃 / 多段第二击共用（三温渐变 + 深绯裙 + 前缘亮锋） */
  function skillRenderBladeShapes(n, arc, tailS, headS, fade, o) {
    o = o || {};
    var span = Math.max(0.002, headS - tailS);
    var sampler = function (s) { return arc.sampler(tailS + s * span); };
    var R = arc.R;
    var profile = o.profile || function (u, hw) { return Math.max(0, hw * Math.sin(Math.PI * Math.pow(u, 1.32))); };
    var wobK = o.wobK == null ? 0.55 : o.wobK;
    var wBack = (o.wBack || 0.076) * R, wMid = (o.wMid || 0.048) * R, wCore = (o.wCore || 0.022) * R, wHot = (o.wHot || 0.010) * R;
    function wob(u, baseHalf) { return -baseHalf * wobK * Math.sin(Math.PI * Math.pow(u, 1.32)); }
    if (n.crim) { n.crim.setAttribute('d', skillRibbonD(sampler, 0, 1, function (u) { return profile(u, wBack * (o.crimMul || 2.6)) * fade; }, null, 30)); n.crim.setAttribute('opacity', skillSnap(fade * (o.crimOp || 0.5))); }
    if (n.glow) { n.glow.setAttribute('d', skillRibbonD(sampler, 0, 1, function (u) { return profile(u, wBack * 1.7) * fade; }, null, 30)); n.glow.setAttribute('opacity', skillSnap(fade * (o.glowOp || 0.22))); }
    n.outer.setAttribute('d', skillRibbonD(sampler, 0, 1, function (u) { return profile(u, wBack) * fade; }, function (u) { return wob(u, wBack); }, 32));
    n.mid.setAttribute('d', skillRibbonD(sampler, 0, 1, function (u) { return profile(u, wMid) * fade; }, function (u) { return wob(u, wMid); }, 32));
    n.core.setAttribute('d', skillRibbonD(sampler, 0, 1, function (u) { return profile(u, wCore) * fade; }, function (u) { return wob(u, wCore); }, 30));
    if (n.white) n.white.setAttribute('d', skillRibbonD(sampler, 0, 1, function (u) { return profile(u, wHot) * fade; }, function (u) { return wob(u, wHot); }, 28));
    [n.outer, n.mid, n.core, n.white].forEach(function (nd) { if (nd && nd.getAttribute('opacity') !== '1') nd.setAttribute('opacity', '1'); });
    if (n.edge) {
      var edgePts = [], ei2;
      for (ei2 = 0; ei2 <= 22; ei2++) {
        var eu = ei2 / 22, sp = tailS + span * eu, hh = arc.sampler(sp);
        var halfOff = profile(eu, wBack) * (o.isWake ? fade : 1);
        edgePts.push([hh.x - hh.uy * halfOff, hh.y + hh.ux * halfOff]);
      }
      var ed = '';
      for (ei2 = 0; ei2 < edgePts.length; ei2++) ed += (ei2 ? 'L' : 'M') + skillSnap(edgePts[ei2][0]) + ',' + skillSnap(edgePts[ei2][1]);
      n.edge.setAttribute('d', ed);
      n.edge.setAttribute('stroke-width', skillSnap(R * (o.edgeW || 0.011)));
      n.edge.setAttribute('opacity', skillSnap(fade * (o.isWake ? 0.5 : 0.95)));
    }
    return { sampler: sampler, span: span, profile: profile, wBack: wBack };
  }

  function skillSlashStyleFor(variant, def) {
    if (variant === 'execute') return { wBack: 0.034, wMid: 0.02, wCore: 0.009, wHot: 0.0045, crimOp: 0.42, glowOp: 0.18, profile: function (u, hw) { return hw * Math.pow(Math.sin(Math.PI * Math.pow(u, 1.15)), 0.85); } };
    if (variant === 'pierce') return { wBack: 0.056, wMid: 0.035, wCore: 0.016, wHot: 0.007, crimOp: 0.4, profile: function (u, hw) { return Math.max(0, hw * Math.pow(u, 0.32) * (1 - Math.pow(u, 3.6))); } };
    if (variant === 'ram') return { wBack: 0.096, wMid: 0.062, wCore: 0.029, wHot: 0.013, crimOp: 0.6, profile: function (u, hw) { return hw * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(u, 0.72))), 0.55); } };
    var wm = def.widthMul || (variant === 'cross' ? 0.96 : 1);
    if (variant === 'crescent') return { wBack: 0.084 * wm, wMid: 0.054 * wm, wCore: 0.024 * wm, wHot: 0.011 * wm, glowOp: 0.28 };
    return { wBack: 0.076 * wm, wMid: 0.048 * wm, wCore: 0.022 * wm, wHot: 0.01 * wm };
  }

  function playSlashFX(card, fromEl, toEl, optsOrAllowed) {
    card = card || {};
    var norm = skillNormOpts(optsOrAllowed);
    var opts = norm.opts, extraOk = norm.allowedExtra;
    var mapDef = skillSlashOf(card) || {};
    if (!toEl || !skillEntryAllowed()) return Promise.resolve(false);
    var isLite = !!opts.lite || skillAnimLite();
    var spd = skillSpeedScale(isLite, opts);
    var palKey = opts.palette || mapDef.palette || 'molten', pal = skillGetPalette(palKey);
    var accKey = opts.accentPalette || mapDef.accentPalette || palKey, accPal = skillGetPalette(accKey);
    var variant = opts.variant || mapDef.variant || 'crescent';
    var weight = opts.weight || mapDef.weight || (variant === 'cleave' || variant === 'ram' || variant === 'execute' ? 'heavy' : 'normal');
    var extra = opts.extra !== undefined ? opts.extra : (mapDef.extra || '');
    var svg = skillEnsureDefs();
    if (!svg) return Promise.resolve(false);

    var curveDef = { id: card.id, variant: variant, arcMul: opts.arcMul || mapDef.arcMul || 1, beta: opts.beta != null ? opts.beta : mapDef.beta, hitS: opts.hitS || mapDef.hitS, mirror: !!opts.mirror, cxOff: mapDef.cxOff, cyOff: mapDef.cyOff };
    var arc = skillSlashCurve(curveDef, toEl, fromEl, svg);
    var style = skillSlashStyleFor(variant, { widthMul: opts.widthMul || mapDef.widthMul });
    var foot = skillFootPoint(toEl, svg);
    var windupMs = Math.round((opts.windupMs || mapDef.windupMs || (variant === 'execute' ? 104 : 96)) * spd);
    var sweepMs = Math.round((opts.sweepMs || mapDef.sweepMs || 112) * spd);
    var hitAt = Math.max(windupMs + 12, Math.round(windupMs + sweepMs * arc.hitS));
    var wakeMs = Math.round((isLite ? 260 : (mapDef.wakeMs || 440)) * (opts.liteScale || 1));

    var root = skillBeginRoot('sx-slash skill-fx-slash', card.id || mapDef.id || '', weight, palKey, variant, 'slash');
    root.setAttribute('data-windup', String(windupMs));
    root.setAttribute('data-sweep', String(sweepMs));
    root.setAttribute('data-hit-at', String(hitAt));
    root.setAttribute('data-dur', String(wakeMs));
    if (extra) root.setAttribute('data-extra', extra);
    if (isLite) root.setAttribute('data-lite', '1');
    root.setAttribute('data-hit-s', String(skillSnap(arc.hitS)));

    var defs = skillPrivateDefs();
    var outerG = skillRGrad(defs, [['0', pal.deep, 0], ['.22', pal.deep, '.78'], ['.62', pal.mid, '.95'], ['.92', pal.core, '.98'], ['1', pal.hot, 1]]);
    var midG = skillRGrad(defs, [['0', pal.mid, 0], ['.3', pal.mid, '.75'], ['.75', pal.core, '.95'], ['1', pal.hot, 1]]);
    var coreG = skillRGrad(defs, [['0', pal.core, 0], ['.38', pal.core, '.88'], ['.85', pal.hot, '.98'], ['1', '#fffdf4', 1]]);
    var thornMarkup = '';
    for (var ti = 0; ti < 6; ti++) thornMarkup += '<path class="sx-slash-thorn" d="" fill="#1b1420" stroke="' + pal.core + '" stroke-width="0.8" opacity="0"/>';
    root.innerHTML =
      '<ellipse class="sx-slash-pool" cx="' + skillSnap(arc.c.x) + '" cy="' + skillSnap(foot.y - 12) + '" rx="' + skillSnap(arc.R * 0.7) + '" ry="' + skillSnap(arc.R * 0.13) + '" fill="url(#sg-' + palKey + '-pool)" opacity="0"/>' +
      '<g class="sx-slash-windup" transform="translate(' + skillSnap((fromEl ? skillChestPoint(fromEl, svg, 0.68, 0.38).x : arc.startPt.x) + (arc.c.x - (fromEl ? skillChestPoint(fromEl, svg, 0.68, 0.38).x : arc.startPt.x)) * 0.14) + ' ' + skillSnap((fromEl ? skillChestPoint(fromEl, svg, 0.68, 0.38).y : arc.startPt.y) - arc.R * 0.42) + ')" opacity="0">' +
        '<circle class="sx-slash-orb" cx="0" cy="0" r="30" fill="url(#sg-' + palKey + '-glow)"/>' +
        '<g class="sx-slash-rune">' + skillCleanSealMarkup(pal.core, pal.hot, 2.0) + '</g>' +
        '<path class="sx-slash-inflow" d="" fill="none" stroke="' + pal.hot + '" stroke-width="2.2" stroke-linecap="round"/>' +
      '</g>' +
      '<g class="sx-slash-blade" visibility="hidden" opacity="1">' +
        '<path class="sx-slash-ghost" d="" fill="none" stroke="' + pal.core + '" stroke-width="1.6" stroke-linecap="round" opacity="0"/>' +
        '<path class="sx-slash-crimson" d="" fill="' + pal.deep + '" opacity="0.55"/>' +
        '<path class="sx-slash-glow" d="" fill="' + pal.mid + '" opacity="0.22"/>' +
        '<path class="sx-blade-2 sx-slash-outer" d="" fill="url(#' + outerG.id + ')"/>' +
        '<path class="sx-blade-3 sx-slash-mid" d="" fill="url(#' + midG.id + ')"/>' +
        '<path class="sx-blade-1 sx-slash-core" d="" fill="url(#' + coreG.id + ')"/>' +
        '<path class="sx-blade-4 sx-slash-white" d="" fill="' + pal.hot + '" opacity="0.92"/>' +
        '<path class="sx-slash-edge" d="" fill="none" stroke="#fffef2" stroke-width="2.4" stroke-linecap="round"/>' +
        '<path class="sx-pierce-cone" d="" fill="url(#' + coreG.id + ')" opacity="0"/>' +
        '<path class="sx-ram-ghost0" d="" fill="' + pal.mid + '" opacity="0"/>' +
        '<path class="sx-ram-ghost1" d="" fill="' + pal.deep + '" opacity="0"/>' +
        thornMarkup +
        '<g class="sx-slash-embers"></g>' +
      '</g>';
    skillAttachDefs(root, defs);

    var wG = root.querySelector('.sx-slash-windup');
    var wOrb = root.querySelector('.sx-slash-orb');
    var wRune = root.querySelector('.sx-slash-rune');
    var wIn = root.querySelector('.sx-slash-inflow');
    var bG = root.querySelector('.sx-slash-blade');
    var pGhost = root.querySelector('.sx-slash-ghost');
    var n = {
      crim: root.querySelector('.sx-slash-crimson'), glow: root.querySelector('.sx-slash-glow'),
      outer: root.querySelector('.sx-slash-outer'), mid: root.querySelector('.sx-slash-mid'),
      core: root.querySelector('.sx-slash-core'), white: root.querySelector('.sx-slash-white'), edge: root.querySelector('.sx-slash-edge')
    };
    var pCone = root.querySelector('.sx-pierce-cone');
    var ramG0 = root.querySelector('.sx-ram-ghost0'), ramG1 = root.querySelector('.sx-ram-ghost1');
    var thornEls = Array.prototype.slice.call(root.querySelectorAll('.sx-slash-thorn'));
    var pool = root.querySelector('.sx-slash-pool');
    var embG = root.querySelector('.sx-slash-embers');
    var embCount = isLite ? 6 : 16;
    var embNodes = [];
    for (var ei = 0; ei < embCount; ei++) {
      var ec = document.createElementNS(SVG_NS, 'circle');
      ec.setAttribute('r', skillSnap(1.5 + (ei % 3) * 0.75));
      ec.setAttribute('fill', ei % 2 ? pal.core : pal.hot);
      ec.setAttribute('opacity', '0');
      embG.appendChild(ec); embNodes.push(ec);
    }

    var gseed = skillMakeSeed((card.id || 'slash') + ':ghost');
    function gsTrace(u) { return arc.sampler(u * (variant === 'z-flash' ? 0.98 : 0.56)); }

    function paintWindup(age) {
      root.setAttribute('data-stage', 'windup');
      bG.setAttribute('visibility', 'hidden');
      var t = skillUnit(age / windupMs);
      wG.setAttribute('opacity', skillSnap(Math.min(1, t * 5)));
      var ruX = arc.R * (variant === 'execute' ? (0.42 - 0.08 * t) : (0.24 - 0.07 * t));
      var ruY = arc.R * (variant === 'execute' ? (0.09 - 0.02 * t) : (0.24 - 0.07 * t));
      wRune.setAttribute('transform', 'rotate(' + skillSnap(-age * (variant === 'pierce' ? 0.48 : 0.28)) + ') scale(' + skillSnap(ruX) + ',' + skillSnap(ruY) + ')');
      wOrb.setAttribute('r', skillSnap(arc.R * (variant === 'execute' ? 0.09 : 0.13) * (1 + 0.3 * t) * (1 + 0.1 * Math.sin(age * 0.09))));
      wIn.setAttribute('d', skillInflowArcs(10, arc.R * (0.62 - 0.32 * t), arc.R * 0.1, 0.52, t * 2.8));
      wIn.setAttribute('opacity', skillSnap(Math.sin(Math.PI * Math.min(1, t * 1.1)) * 0.9));
      pool.setAttribute('opacity', skillSnap(t * 0.55 * skillFlashScale()));
      pGhost.setAttribute('d', skillRibbonD(gsTrace, 0, 1, function (u) { return Math.max(0.05, arc.R * (variant === 'execute' ? 0.004 : 0.011) * Math.sin(Math.PI * u) * (0.4 + 0.6 * t)); }, null, 24));
      pGhost.setAttribute('opacity', skillSnap(0.2 + 0.3 * t));
    }

    function paintBlade(absMs, isWake, wAge) {
      root.setAttribute('data-stage', isWake ? 'wake' : 'strike');
      bG.setAttribute('visibility', 'visible');
      bG.setAttribute('opacity', '1');
      wG.setAttribute('opacity', isWake ? '0' : skillSnap(Math.max(0, 1 - (absMs - windupMs) / 26)));
      var uSweep = skillUnit((absMs - windupMs) / Math.max(1, hitAt - windupMs));
      var headS = Math.max(0.04, uSweep * (variant === 'z-flash' ? Math.min(0.96, arc.hitS + 0.3) : arc.hitS));
      var tailS = Math.max(0, headS - (variant === 'execute' ? 0.76 : (variant === 'z-flash' ? 0.92 : 0.64)));
      var fade = 1;
      if (isWake) {
        if (variant === 'ram') {
          headS = arc.hitS + (1 - arc.hitS) * 0.35 * skillOut(Math.min(1, wAge / 50));
          tailS = Math.min(headS - 0.006, skillOut(Math.min(1, wAge / 55)));
          fade = Math.exp(-wAge / 48);
        } else {
          headS = Math.min(1.04, arc.hitS + (1 - arc.hitS) * skillOut(Math.min(1, wAge / 95)));
          tailS = Math.min(headS - 0.01, 1.12 * Math.pow(skillUnit(wAge / 165), 2));
          fade = Math.exp(-wAge / 105) * skillUnit(1 - Math.max(0, wAge - 115) / 85);
        }
      }
      var res = skillRenderBladeShapes(n, arc, tailS, headS, fade, Object.assign({ isWake: isWake }, style));
      pGhost.setAttribute('opacity', isWake ? '0' : skillSnap(Math.max(0, 0.28 - (absMs - windupMs) / 70)));

      if (variant === 'pierce') {
        var hP = arc.sampler(headS), bP = arc.sampler(Math.max(tailS, headS - 0.28));
        var tipExt = isWake ? skillOut(Math.min(1, wAge / 90)) * arc.R * 0.8 : arc.R * 0.06 * skillOut(uSweep);
        var tipX = hP.x + hP.ux * tipExt, tipY = hP.y + hP.uy * tipExt;
        var cw = arc.R * 0.042 * fade;
        pCone.setAttribute('d', 'M' + skillSnap(bP.x - hP.uy * cw) + ',' + skillSnap(bP.y + hP.ux * cw) + ' L' + skillSnap(tipX) + ',' + skillSnap(tipY) + ' L' + skillSnap(bP.x + hP.uy * cw) + ',' + skillSnap(bP.y - hP.ux * cw) + ' Z');
        pCone.setAttribute('opacity', skillSnap(fade * (isWake ? 0.85 : 1)));
      } else pCone.setAttribute('opacity', '0');

      if (variant === 'ram') {
        ramG0.setAttribute('d', n.outer.getAttribute('d'));
        ramG1.setAttribute('d', n.outer.getAttribute('d'));
        var gOff = arc.R * (0.09 + (isWake ? 0 : uSweep * 0.05));
        ramG0.setAttribute('transform', 'translate(' + skillSnap(-arc.dir * gOff) + ' 0)');
        ramG1.setAttribute('transform', 'translate(' + skillSnap(-arc.dir * gOff * 1.9) + ' 0)');
        ramG0.setAttribute('opacity', skillSnap(fade * 0.3));
        ramG1.setAttribute('opacity', skillSnap(fade * 0.16));
      } else { ramG0.setAttribute('opacity', '0'); ramG1.setAttribute('opacity', '0'); }

      for (var thi = 0; thi < thornEls.length; thi++) {
        if (extra !== 'thorn' || headS - tailS < 0.05) { thornEls[thi].setAttribute('opacity', '0'); continue; }
        var tu = 0.14 + thi * 0.14;
        var tAgeS = tailS + res.span * tu;
        if (tAgeS >= headS - 0.02) { thornEls[thi].setAttribute('opacity', '0'); continue; }
        var tp = arc.sampler(tAgeS), tw = res.profile(tu, res.wBack);
        var bx = tp.x - tp.uy * tw * 1.6, by = tp.y + tp.ux * tw * 1.6;
        var tAng = Math.atan2(tp.uy, tp.ux) * 180 / Math.PI - 48 * arc.dir;
        var tsc = fade * (0.6 + 0.4 * Math.min(1, tu * 3));
        thornEls[thi].setAttribute('d', 'M0,0 L14,-4 L19,-13 L10,-5 Z');
        thornEls[thi].setAttribute('transform', 'translate(' + skillSnap(bx) + ' ' + skillSnap(by) + ') rotate(' + skillSnap(tAng) + ') scale(' + skillSnap(tsc * (arc.R / 190)) + ')');
        thornEls[thi].setAttribute('opacity', skillSnap(fade * 0.92));
      }

      var span = res.span;
      for (var ei2 = 0; ei2 < embNodes.length; ei2++) {
        var es = skillUnit(tailS * 1.15 + ei2 * 0.037) * span + tailS;
        var ep = arc.sampler(skillClamp(es, 0, headS));
        var spAge = isWake ? wAge + ei2 * 7 : Math.max(0, headS - es) * 320;
        var drift = spAge * 0.08;
        var ex = ep.x - ep.uy * (14 + (ei2 % 5) * 6) * (0.6 + drift * 0.05) + ep.ux * drift * 0.4;
        var ey = ep.y + ep.ux * (14 + (ei2 % 5) * 6) * (0.6 + drift * 0.05) + spAge * 0.04;
        embNodes[ei2].setAttribute('cx', skillSnap(ex));
        embNodes[ei2].setAttribute('cy', skillSnap(ey));
        embNodes[ei2].setAttribute('opacity', skillSnap(fade * (1 - (ei2 % 5) * 0.16) * 0.85));
      }
      pool.setAttribute('opacity', skillSnap(fade * 0.7 * skillFlashScale()));
      void gseed;
    }

    return new Promise(function (resolve) {
      var settled = false;
      function finish() { if (!settled) { settled = true; resolve(true); } }
      skillFxClock(hitAt, skillLiveAllowed(root, extraOk, toEl), function (age) {
        if (age < windupMs) paintWindup(age);
        else paintBlade(age, false, 0);
      }, function (completed) {
        finish();
        if (!completed || !root.isConnected) { skillCleanRoot(root); return; }
        root.setAttribute('data-resolved', '1');
        skillFxClock(wakeMs, skillLiveAllowed(root, extraOk, toEl), function (wAge) {
          paintBlade(hitAt + wAge * 0.5, true, wAge);
        }, function () { skillCleanRoot(root); });
      });
    });
  }

  function impactSlash(def, toEl, info, allowedExtra) {
    info = info || {};
    def = def || {};
    var pal = def.pal || skillGetPalette(def.paletteKey || 'molten');
    var palKey = def.paletteKey || 'molten';
    var accKey = def.accentPalette || def.accentPalKey || palKey;
    var accPal = skillGetPalette(accKey);
    var variant = def.variant || 'cleave';
    var extra = def.extra || (variant === 'execute' ? 'execute' : '');
    var svg = skillEnsureDefs();
    if (!svg || !toEl || !skillEntryAllowed()) return Promise.resolve(false);
    var throttle = variant === 'execute' ? 120 : 150;
    if (toEl._sxSlashImpactUntil && performance.now() < toEl._sxSlashImpactUntil) return Promise.resolve(false);
    toEl._sxSlashImpactUntil = performance.now() + throttle;
    var isLite = skillAnimLite() || info.tier === 'lite';
    var curveDef = { id: def.id, variant: variant, arcMul: def.arcMul || 1, beta: def.beta, hitS: def.hitS, mirror: !!def.mirror, cxOff: def.cxOff, cyOff: def.cyOff };
    var arc = skillSlashCurve(curveDef, toEl, null, svg);
    var cLoc = arc.sampler(arc.hitS - (variant === 'execute' ? 0.005 : 0.025));
    var cutPt = { x: cLoc.x, y: cLoc.y };
    var foot = skillFootPoint(toEl, svg);
    var cutAngleDeg = variant === 'execute' ? 2 : Math.atan2(cLoc.uy, cLoc.ux) * 180 / Math.PI;
    var R = arc.R;
    var size = skillClamp(R * (variant === 'pierce' ? 1.05 : 1.32), 168, 288);
    var seed = skillMakeSeed((def.id || 'slash') + ':cut');
    var fissureD = skillRadialCracks(seed, extra === 'ram' || variant === 'ram' ? 6 : 8, R * 0.2, R * (extra === 'ram' || variant === 'ram' ? 0.62 : 0.8), 2, 5);
    var floorCy = foot.y - 26;
    var useSmoke = (extra === 'voidsmoke' || extra === 'tide' || extra === 'ram' || variant === 'ram');
    var coldBurst = ['silver', 'frost', 'violet', 'obsidian', 'verdant', 'soul', 'abyss', 'venom'].indexOf(palKey) >= 0 && !useSmoke;
    var useTideFis = (extra === 'tide');
    var isExec = (variant === 'execute');

    var root = skillBeginRoot('sx-impact-slash', def.id || '', def.weight || 'heavy', palKey, variant, 'slash-impact');
    root.setAttribute('data-stage', 'impact');
    if (extra) root.setAttribute('data-extra', extra);
    var defs = skillPrivateDefs();
    var lensPal = useTideFis ? accPal : pal;
    var lensG = skillRGrad(defs, [['0', pal.deep], ['.35', lensPal.mid], ['.65', lensPal.core], ['1', lensPal.hot]]);

    var extraMarkup = '';
    if (extra === 'brand') {
      extraMarkup = '<g class="sx-brand-mark" transform="translate(' + skillSnap(cutPt.x) + ' ' + skillSnap(cutPt.y) + ') rotate(' + skillSnap(cutAngleDeg + 20) + ')" opacity="0">' +
        '<polygon points="0,-34 24,0 0,34 -24,0" fill="#2a0908" stroke="' + pal.core + '" stroke-width="2.6"/>' +
        '<polygon points="0,-22 15,0 0,22 -15,0" fill="' + pal.mid + '" stroke="' + pal.hot + '" stroke-width="1.4" fill-opacity="0.7"/>' +
        '<path d="M0,-14 C8,-4 7,8 0,14 C-7,8 -8,-4 0,-14 Z" fill="' + pal.hot + '"/></g>';
    } else if (extra === 'oath') {
      extraMarkup = '<path class="sx-oath-half0" d="" fill="none" stroke="' + pal.core + '" stroke-width="3.2" stroke-linecap="round" opacity="0"/>' +
        '<path class="sx-oath-half1" d="" fill="none" stroke="' + pal.core + '" stroke-width="3.2" stroke-linecap="round" opacity="0"/>';
    } else if (isExec) {
      extraMarkup = '<g class="sx-exec-flare" transform="translate(' + skillSnap(cutPt.x) + ' ' + skillSnap(cutPt.y) + ') rotate(' + skillSnap(cutAngleDeg) + ')" opacity="0">' +
        '<path class="sx-exec-h" d="" fill="' + pal.hot + '"/><path class="sx-exec-v" d="" fill="' + pal.core + '"/>' +
        (extra === 'judgement' ? '<path class="sx-judge-pillar" d="" fill="url(#sg-hexgold-glow)"/>' : '') +
        '</g>';
    } else if (variant === 'pierce') {
      extraMarkup = '<g class="sx-pierce-jet-g" transform="translate(' + skillSnap(cutPt.x) + ' ' + skillSnap(cutPt.y) + ') rotate(' + skillSnap(cutAngleDeg) + ')">' +
        '<path class="sx-pierce-jet" d="" fill="url(#' + coreJetId(defs, pal) + ')" opacity="0"/>' +
        '<ellipse class="sx-pierce-ring0" cx="0" cy="0" rx="10" ry="30" fill="none" stroke="' + pal.core + '" stroke-width="2" opacity="0"/>' +
        '<ellipse class="sx-pierce-ring1" cx="0" cy="0" rx="10" ry="30" fill="none" stroke="' + pal.hot + '" stroke-width="1.6" opacity="0"/>' +
        '</g>';
    } else if (variant === 'ram') {
      extraMarkup = '<g class="sx-ram-fan-g" transform="translate(' + skillSnap(cutPt.x) + ' ' + skillSnap(cutPt.y) + ')">' +
        '<path class="sx-ram-fan0" d="" fill="url(#sg-' + palKey + '-ramfan)" opacity="0"/>' +
        '<path class="sx-ram-fan1" d="" fill="url(#sg-' + palKey + '-ramfan)" opacity="0"/>' +
        '<path class="sx-ram-fan2" d="" fill="url(#sg-' + palKey + '-ramfan)" opacity="0"/>' +
        '<path class="sx-ram-rim" d="" fill="none" stroke="' + pal.core + '" stroke-width="3.0" stroke-linecap="round" opacity="0"/></g>';
    } else if (extra === 'hunt') {
      extraMarkup = '<g class="sx-hunt-ticks" transform="translate(' + skillSnap(cutPt.x) + ' ' + skillSnap(cutPt.y) + ')" fill="none" stroke="' + pal.core + '" stroke-width="2.2" stroke-linecap="round" opacity="0">' +
        '<path d="M-46,-46 A65,65 0 0 1 -10,-64"/><path d="M46,-46 A65,65 0 0 1 64,-10"/><path d="M46,46 A65,65 0 0 1 10,64"/><path d="M-46,46 A65,65 0 0 1 -64,10"/></g>';
    }

    root.innerHTML =
      '<g class="sx-slash-ground" transform="translate(' + skillSnap(cutPt.x) + ' ' + skillSnap(floorCy) + ')">' +
        '<ellipse class="sx-slash-gpool" cx="0" cy="0" rx="' + skillSnap(R * 0.85) + '" ry="' + skillSnap(R * 0.16) + '" fill="url(#sg-' + (useTideFis ? accKey : palKey) + '-pool)" opacity="0"/>' +
        '<g class="sx-slash-fis-persp" transform="scale(1,0.22)">' +
          '<path class="sx-slash-fissure-glow" d="' + fissureD + '" fill="none" stroke="' + ((useTideFis || extra === 'detonate') ? accPal.deep : pal.deep) + '" stroke-width="14" stroke-linecap="round" opacity="0"/>' +
          '<path class="sx-slash-fissure-glow2" d="' + fissureD + '" fill="none" stroke="' + ((useTideFis || extra === 'detonate') ? accPal.mid : pal.mid) + '" stroke-width="6" stroke-linecap="round" opacity="0"/>' +
          '<path class="sx-slash-fissure" d="' + fissureD + '" fill="none" stroke="' + ((useTideFis || extra === 'detonate') ? accPal.hot : pal.hot) + '" stroke-width="2.4" stroke-linecap="round" opacity="0"/>' +
        '</g>' +
        '<g class="sx-slash-wave-persp" transform="scale(1,0.22)"><ellipse class="sx-slash-ewave" cx="0" cy="0" rx="10" ry="10" fill="none" stroke="' + pal.core + '" stroke-width="2.2" opacity="0"/></g>' +
      '</g>' +
      '<g class="sx-slash-atlas-anchor" transform="translate(' + skillSnap(cutPt.x) + ' ' + skillSnap(cutPt.y) + ')"><g class="sx-slash-flames"></g></g>' +
      '<g class="sx-slash-cut" transform="translate(' + skillSnap(cutPt.x) + ' ' + skillSnap(cutPt.y) + ')">' +
        '<ellipse class="sx-cut-bloom" cx="0" cy="0" rx="' + skillSnap(size * 0.52) + '" ry="' + skillSnap(size * 0.38) + '" fill="url(#sg-' + palKey + '-glow)" opacity="0"/>' +
        '<g transform="rotate(' + skillSnap(cutAngleDeg) + ')">' +
          '<path class="sx-cut-lens-out" d="" fill="' + pal.mid + '" opacity="0.45"/>' +
          '<path class="sx-wound-outer" d="" fill="url(#' + lensG.id + ')"/>' +
          '<path class="sx-cut-dark" d="" fill="#18040b" opacity="0.9"/>' +
          '<path class="sx-cut-core" d="" fill="#fff6d8"/>' +
          '<path class="sx-cut-rims" d="" fill="none" stroke="' + pal.core + '" stroke-width="2.4" stroke-linecap="round"/>' +
        '</g>' +
      '</g>' + extraMarkup +
      '<g class="sx-slash-sparks" transform="translate(' + skillSnap(cutPt.x) + ' ' + skillSnap(cutPt.y) + ')"></g>';
    skillAttachDefs(root, defs);

    var atlas = skillCreateAtlasNode((useSmoke || coldBurst) ? 'arcane' : 'fireBurst', cutPt.x, cutPt.y - size * 0.12, useSmoke ? size * 1.5 : (coldBurst ? size * 1.24 : size * (variant === 'pierce' ? 0.72 : 1.1)), cutAngleDeg * 0.25, 1, '');
    if (extra === 'voidsmoke' && document.getElementById('sxLutVoid')) atlas.img.setAttribute('filter', 'url(#sxLutVoid)');
    else if (palKey === 'verdant' || palKey === 'venom') { if (document.getElementById('sxLutVerdant')) atlas.img.setAttribute('filter', 'url(#sxLutVerdant)'); }
    root.insertBefore(atlas.el, root.querySelector('.sx-slash-atlas-anchor'));

    var cutWrap = root.querySelector('.sx-slash-cut');
    var lensOut = root.querySelector('.sx-cut-lens-out');
    var lens = root.querySelector('.sx-wound-outer');
    var dark = root.querySelector('.sx-cut-dark');
    var coreLine = root.querySelector('.sx-cut-core');
    var rims = root.querySelector('.sx-cut-rims');
    var bloom = root.querySelector('.sx-cut-bloom');
    var gpool = root.querySelector('.sx-slash-gpool');
    var fisGlow = root.querySelector('.sx-slash-fissure-glow');
    var fisGlow2 = root.querySelector('.sx-slash-fissure-glow2');
    var fisHot = root.querySelector('.sx-slash-fissure');
    var ewave = root.querySelector('.sx-slash-ewave');

    var flG = root.querySelector('.sx-slash-flames');
    var palFlameGrad = null, palCoreGrad = null;
    if (coldBurst) {
      var mkRad = function (stops) {
        var id = 'sfg' + (++skillGradSeq), rg = document.createElementNS(SVG_NS, 'radialGradient');
        rg.setAttribute('id', id);
        rg.innerHTML = stops.map(function (st) { return '<stop offset="' + st[0] + '" stop-color="' + st[1] + '" stop-opacity="' + st[2] + '"/>'; }).join('');
        defs.appendChild(rg); return id;
      };
      palFlameGrad = mkRad([['0', pal.hot, '.96'], ['.28', pal.core, '.92'], ['.64', pal.mid, '.78'], ['1', pal.deep, '0']]);
      palCoreGrad = mkRad([['0', '#ffffff', '1'], ['.45', pal.hot, '.9'], ['1', pal.core, '0']]);
    }
    var lobes = [], lobeData = [];
    var lobeCount = useSmoke ? 0 : (isLite ? 5 : (extra === 'detonate' || extra === 'undying' || extra === 'brand' ? 13 : 9));
    for (var i = 0; i < lobeCount; i++) {
      var la = (i + 0.22 * Math.sin(i * 2.4)) * Math.PI * 2 / lobeCount + 0.2;
      var reach = size * (0.17 + 0.035 * (i % 4)), ox = Math.cos(la) * reach, oy = Math.sin(la) * 0.78 * reach - size * 0.05;
      var lf = coldBurst ? skillMakeTintedFlameNode(flG, palFlameGrad, palCoreGrad) : skillMakeFlameNode(flG, i % 3 === 0);
      lobes.push(lf);
      lobeData.push({
        x: 0, y: 0, ox: ox, oy: oy, vx: ox * 1.15, vy: oy * 0.95 - size * 0.12,
        r: size * (0.11 + 0.016 * (i % 5)), grow: 42, born: (i % 4) * 7, life: (extra === 'undying' ? 540 : 300) + (i % 5) * 22,
        ph: i * 2.4, sway: 6, stretch: 1.22, rot: Math.atan2(ox, -oy) * 180 / Math.PI, rotAmp: 10, op: 0.92
      });
    }
    /* 非火焰（暗影/潮水）改用渐升丝带烟丝 */
    var smokeWisps = [], smokeData = [], puffEls = [];
    if (useSmoke) {
      var puffG = document.createElementNS(SVG_NS, 'g');
      puffG.setAttribute('class', 'sx-smoke-puffs');
      puffG.setAttribute('transform', 'translate(' + skillSnap(cutPt.x) + ' ' + skillSnap(cutPt.y) + ')');
      root.insertBefore(puffG, atlas.wrap);
      for (var pi = 0; pi < 7; pi++) {
        var pe = document.createElementNS(SVG_NS, 'ellipse');
        pe.setAttribute('rx', '30'); pe.setAttribute('ry', '24');
        pe.setAttribute('fill', 'url(#sg-' + palKey + '-glow)'); pe.setAttribute('opacity', '0');
        puffG.appendChild(pe); puffEls.push(pe);
      }
    }
    if (useSmoke && !isLite) {
      var swG = root.querySelector('.sx-slash-atlas-anchor');
      for (var wi = 0; wi < 5; wi++) {
        var wp = document.createElementNS(SVG_NS, 'path');
        wp.setAttribute('class', 'sx-slash-wisp'); wp.setAttribute('d', ''); wp.setAttribute('fill', wi % 2 ? pal.mid : pal.core); wp.setAttribute('opacity', '0');
        swG.appendChild(wp); smokeWisps.push(wp);
        smokeData.push({ ox: (skillHash01(seed, wi, 91) - 0.5) * size * 0.62, h: size * (0.58 + skillHash01(seed, wi, 92) * 0.42), ph: wi * 1.7, w: size * 0.105 });
      }
    }

    var spHost = root.querySelector('.sx-slash-sparks');
    var shardItems = [];
    var shardCount = isLite ? 8 : (extra === 'oath' ? 10 : (variant === 'pierce' ? 14 : 18));
    var burstDelay = isExec ? 120 : 0;
    for (var s = 0; s < shardCount; s++) {
      var side = s % 2 ? 1 : -1;
      var sp = (variant === 'pierce' ? 180 : 120) + skillHash01(seed, s, 80) * 290;
      var dirA = variant === 'pierce' ? (arc.cutAngle + (side > 0 ? 0.9 : -0.9)) : (arc.cutAngle + side * (0.62 + skillHash01(seed, s, 81) * 0.78));
      var dShape = 'M-5,0 L-1.5,-5 L6,-1 L2,5Z', dFill = hotChunkFill(pal, s), dStroke = pal.core, dSw = 1.5;
      if (extra === 'oath') { dShape = 'M-6.5,-3 L1,-3.6 A3.8,3.8 0 0 1 6.5,3 L-1,3.6 A3.8,3.8 0 0 1 -6.5,-3'; dFill = 'none'; dStroke = pal.core; dSw = 2.6; }
      else if (variant === 'pierce' || extra === 'break') { dShape = 'M-7,-3 L3,-5 L8,1 L-2,5Z'; dFill = '#35445e'; dStroke = pal.hot; dSw = 1.3; }
      else if (extra === 'thorn') { dShape = 'M-7,2 Q-1,-3 8,-6 Q3,1 -5,4 Z'; dFill = '#1c1522'; dStroke = pal.core; dSw = 1.1; }
      else if (useSmoke) { dShape = 'M-5,1 L-2,-4 L5,-2 L6,3 L0,5Z'; dFill = '#1d1528'; dStroke = pal.core; dSw = 1.1; }
      shardItems.push({
        kind: 'shard', x: (skillHash01(seed, s, 82) - 0.5) * 24, y: (skillHash01(seed, s, 83) - 0.5) * 20,
        vx: Math.cos(dirA) * sp + Math.cos(arc.cutAngle) * (variant === 'pierce' ? 150 : 55), vy: Math.sin(dirA) * sp - 125,
        g: 1250, drag: 0.35, floor: floorCy - cutPt.y, bounce: 0.28,
        life: 560 + skillHash01(seed, s, 84) * 420, bornAt: burstDelay + skillHash01(seed, s, 85) * 24,
        r: 4.5 + skillHash01(seed, s, 86) * 5.5, sw: dSw, fill: dFill, stroke: dStroke,
        spin: (skillHash01(seed, s, 87) - 0.5) * 780, d: dShape
      });
    }
    var shardField = new SkillParticleField(spHost, shardItems, palKey);
    var sparkItems = skillBurstSparks({
      cx: 0, cy: 0, count: isLite ? 16 : 34, seed: seed + 3, angle: arc.cutAngle, spread: Math.PI * (variant === 'pierce' ? 0.9 : 1.7),
      speedMin: isExec ? 220 : 170, speedMax: isExec ? 780 : 640, g: 1200, drag: 0.5,
      lifeMin: 400, lifeMax: 880, sizeMin: 1.5, sizeMax: 3.2, colors: [pal.hot, pal.core, pal.mid], delaySpread: 40, bornAt: burstDelay, floor: floorCy - cutPt.y, bounce: 0.3
    });
    var sparkField = new SkillParticleField(spHost, sparkItems, palKey);
    var moteField = null;
    if (!isLite) {
      var moteList = [];
      var moteN = extra === 'undying' ? 22 : 12;
      for (var mi = 0; mi < moteN; mi++) {
        moteList.push({
          kind: 'mote', x: (skillHash01(seed, mi, 51) - 0.5) * size * 0.5, y: (skillHash01(seed, mi, 52) - 0.5) * size * 0.25,
          vx: (skillHash01(seed, mi, 53) - 0.5) * 36, vy: -(38 + skillHash01(seed, mi, 54) * 75), g: -12, drag: 0.5,
          life: 620 + skillHash01(seed, mi, 55) * 380, bornAt: (extra === 'undying' ? 210 : 20) + skillHash01(seed, mi, 56) * 180,
          r: 1.4 + skillHash01(seed, mi, 57) * 1.5, color: extra === 'brand' || extra === 'detonate' || extra === 'undying' ? '#ffae42' : pal.core
        });
      }
      moteField = new SkillParticleField(spHost, moteList, palKey);
    }

    function lensD(len, w) {
      var L = len / 2;
      return 'M' + skillSnap(-L) + ',0 Q' + skillSnap(-L * 0.32) + ',' + skillSnap(-w * 1.18) + ' ' + skillSnap(L * 0.18) + ',' + skillSnap(-w) + ' Q' + skillSnap(L * 0.62) + ',' + skillSnap(-w * 0.5) + ' ' + skillSnap(L) + ',0 Q' + skillSnap(L * 0.5) + ',' + skillSnap(w * 0.5) + ' ' + skillSnap(-L * 0.15) + ',' + skillSnap(w * 0.88) + ' Q' + skillSnap(-L * 0.55) + ',' + skillSnap(w * 0.65) + ' ' + skillSnap(-L) + ',0 Z';
    }
    function starFlareD(len, w) {
      return 'M' + skillSnap(-len) + ',0 L0,' + skillSnap(-w) + ' L' + skillSnap(len) + ',0 L0,' + skillSnap(w) + ' Z';
    }
    function fanD(ang0, ang1, r0, r1) {
      var a0 = ang0 * Math.PI / 180, a1 = ang1 * Math.PI / 180, am = (ang0 + ang1) * 0.5 * Math.PI / 180;
      var x0 = Math.cos(a0) * r0, y0 = Math.sin(a0) * r0, x1 = Math.cos(a1) * r0, y1 = Math.sin(a1) * r0;
      var x2 = Math.cos(a1) * r1, y2 = Math.sin(a1) * r1, x3 = Math.cos(a0) * r1, y3 = Math.sin(a0) * r1;
      var c1x = Math.cos(am - 0.12) * r1 * 1.06, c1y = Math.sin(am - 0.12) * r1 * 1.06;
      var c0x = Math.cos(am - 0.12) * r0, c0y = Math.sin(am - 0.12) * r0;
      return 'M' + skillSnap(x0) + ',' + skillSnap(y0) + ' Q' + skillSnap(c0x) + ',' + skillSnap(c0y) + ' ' + skillSnap(x1) + ',' + skillSnap(y1) +
        ' L' + skillSnap(x2) + ',' + skillSnap(y2) + ' Q' + skillSnap(c1x) + ',' + skillSnap(c1y) + ' ' + skillSnap(x3) + ',' + skillSnap(y3) + ' Z';
    }

    var half0 = root.querySelector('.sx-oath-half0'), half1 = root.querySelector('.sx-oath-half1');
    var brandEl = root.querySelector('.sx-brand-mark');
    var execFlare = root.querySelector('.sx-exec-flare'), execH = root.querySelector('.sx-exec-h'), execV = root.querySelector('.sx-exec-v'), judgeP = root.querySelector('.sx-judge-pillar');
    var pierceJet = root.querySelector('.sx-pierce-jet'), pRing0 = root.querySelector('.sx-pierce-ring0'), pRing1 = root.querySelector('.sx-pierce-ring1');
    var rf0 = root.querySelector('.sx-ram-fan0'), rf1 = root.querySelector('.sx-ram-fan1'), rf2 = root.querySelector('.sx-ram-fan2');
    var ramRim = root.querySelector('.sx-ram-rim');
    var ramGEl = root.querySelector('radialGradient[id="sg-' + palKey + '-ramfan"]');
    var ramGStops = ramGEl ? Array.prototype.slice.call(ramGEl.querySelectorAll('stop')) : [];
    if (rf0) {
      var rfg = document.createElementNS(SVG_NS, 'radialGradient');
      rfg.setAttribute('id', 'sg-' + palKey + '-ramfan'); rfg.setAttribute('gradientUnits', 'userSpaceOnUse');
      rfg.setAttribute('cx', '0'); rfg.setAttribute('cy', '0'); rfg.setAttribute('r', skillSnap(size));
      rfg.innerHTML = '<stop offset="0" stop-color="' + pal.hot + '" stop-opacity=".95"/><stop offset=".45" stop-color="' + pal.core + '" stop-opacity=".88"/><stop offset=".8" stop-color="' + pal.mid + '" stop-opacity=".4"/><stop offset="1" stop-color="' + pal.deep + '" stop-opacity="0"/>';
      var dRoot = root.querySelector('defs');
      if (dRoot) dRoot.appendChild(rfg);
    }
    var huntTicks = root.querySelector('.sx-hunt-ticks');
    var total = isExec ? 760 : (extra === 'undying' ? 780 : 660);

    return new Promise(function (resolve) {
      skillFxClock(total, skillLiveAllowed(root, allowedExtra, toEl), function (age) {
        var effAge = isExec ? Math.max(0, age - 120) : age;
        var openU = isExec ? (age < 120 ? 0.08 : skillUnit(effAge / 70)) : skillUnit(age / 60);
        var closeU = isExec ? skillUnit((age - 200) / 380) : skillUnit((age - 95) / 340);
        var baseW = size * (isExec ? 0.052 : (variant === 'pierce' ? 0.038 : 0.052)) * (variant === 'ram' ? 1.45 : 1);
        var width = baseW * (isExec && age < 120 ? 0.22 : skillOut(openU)) * (1 - 0.78 * skillOut(closeU));
        var len = size * (isExec ? 1.24 : (variant === 'pierce' ? 0.62 : 0.88)) * (1 + 0.28 * skillOut(openU));
        lens.setAttribute('d', lensD(len, Math.max(0.4, width * 1.25)));
        lensOut.setAttribute('d', lensD(len * 1.06, Math.max(0.4, width * 2.7)));
        lensOut.setAttribute('opacity', skillSnap(Math.max(0, 1 - effAge / 230) * 0.46));
        dark.setAttribute('d', lensD(len * 0.52, Math.max(0.05, width * 0.42)));
        dark.setAttribute('opacity', skillSnap(Math.min(1, age / 20) * Math.pow(1 - skillUnit(age / 265), 1.6) * 0.7));
        coreLine.setAttribute('d', lensD(len * (0.88 + 0.12 * (1 - closeU)), Math.max(0.05, width * (isExec ? 0.55 : 0.32))));
        coreLine.setAttribute('opacity', skillSnap(isExec && age < 120 ? 0.85 : Math.max(0, 1 - effAge / 195)));
        var Lh = len * 0.5, wR = width * 1.25;
        rims.setAttribute('d', 'M' + skillSnap(-Lh) + ',0 Q' + skillSnap(-Lh * 0.32) + ',' + skillSnap(-wR * 1.18) + ' ' + skillSnap(Lh * 0.18) + ',' + skillSnap(-wR) + ' Q' + skillSnap(Lh * 0.62) + ',' + skillSnap(-wR * 0.5) + ' ' + skillSnap(Lh) + ',0 M' + skillSnap(-Lh) + ',0 Q' + skillSnap(-Lh * 0.55) + ',' + skillSnap(wR * 0.65) + ' ' + skillSnap(-Lh * 0.15) + ',' + skillSnap(wR * 0.88) + ' Q' + skillSnap(Lh * 0.5) + ',' + skillSnap(wR * 0.5) + ' ' + skillSnap(Lh) + ',0');
        rims.setAttribute('opacity', skillSnap(Math.max(0, 1 - effAge / 225) * (isExec && age < 120 ? 0.35 : 0.85)));
        cutWrap.setAttribute('opacity', skillSnap(Math.max(0, 1 - Math.max(0, age - (isExec ? 520 : 320)) / 210)));

        bloom.setAttribute('rx', skillSnap(size * (0.28 + 0.36 * skillOut(skillUnit(age / 240)))));
        bloom.setAttribute('ry', skillSnap(size * (0.2 + 0.24 * skillOut(skillUnit(age / 240)))));
        bloom.setAttribute('opacity', skillSnap(Math.max(0, 1 - skillUnit(age / 280)) * 0.55 * skillFlashScale()));

        var bAge = isExec ? effAge : age, au = skillUnit(bAge / 450), baseOp = useSmoke ? 1 : (coldBurst ? 0.92 : 0.96);
        var opB = bAge < 200 ? baseOp : baseOp * Math.max(0, 1 - (bAge - 200) / 280);
        atlas.setFrame(Math.min(24, Math.floor(bAge * 25 / 450)), (useSmoke ? 1.05 : (coldBurst ? 1.0 : 0.92)) + 0.24 * skillOut(au), opB, cutAngleDeg * 0.25 - 5 + bAge * 0.03);
        for (var li = 0; li < lobes.length; li++) skillPaintFlameLobe(lobes[li], lobeData[li], extra === 'undying' && age > 250 ? age * 0.85 : age);

        for (var pi2 = 0; pi2 < puffEls.length; pi2++) {
          var pu = skillUnit((age - pi2 * 11) / 480), pa = (pi2 / 7) * Math.PI * 2 + 0.6;
          if (pu <= 0 || pu >= 1) { puffEls[pi2].setAttribute('opacity', '0'); continue; }
          var pd = size * (0.12 + 0.34 * skillOut(pu)), prx = size * (0.18 + 0.14 * pu);
          puffEls[pi2].setAttribute('cx', skillSnap(Math.cos(pa) * pd + Math.sin(age * 0.01 + pi2) * 10));
          puffEls[pi2].setAttribute('cy', skillSnap(Math.sin(pa) * pd * 0.62 - 34 * pu - size * 0.06));
          puffEls[pi2].setAttribute('rx', skillSnap(prx)); puffEls[pi2].setAttribute('ry', skillSnap(prx * 0.78));
          puffEls[pi2].setAttribute('opacity', skillSnap(Math.sin(Math.PI * Math.pow(pu, 0.5)) * 0.85));
        }
        for (var swi = 0; swi < smokeWisps.length; swi++) {
          var sd = smokeData[swi], su = skillUnit((age - swi * 9) / 390);
          if (su <= 0 || su >= 1) { smokeWisps[swi].setAttribute('opacity', '0'); continue; }
          var s0x = sd.ox * 0.8 + Math.sin(age * 0.008 + sd.ph) * 20;
          var dsmp = function (u) {
            var curl = Math.sin(u * 5.4 + age * 0.016 + sd.ph) * 36 * u;
            return { x: s0x + curl + sd.ox * 0.55 * u, y: 10 - u * sd.h * (0.72 + 0.28 * su), ux: 0, uy: -1 };
          };
          smokeWisps[swi].setAttribute('d', skillRibbonD(dsmp, 0, 1, function (u) {
            return Math.max(0.3, sd.w * 0.68 * (0.5 + 0.5 * Math.sin(Math.PI * Math.min(1, u * 0.88 + 0.12))) * (0.84 + 0.16 * Math.sin(u * 12 - age * 0.02 + sd.ph)) * Math.sqrt(Math.max(0.05, 1 - Math.pow(u, 6))));
          }, null, 18));
          smokeWisps[swi].setAttribute('opacity', skillSnap(Math.sin(Math.PI * Math.pow(su, 0.5)) * 0.56));
        }

        if (extra === 'brand' && brandEl) {
          var bu = skillUnit(age / 70), bOut = skillUnit(1 - Math.max(0, age - 280) / 260);
          brandEl.setAttribute('transform', 'translate(' + skillSnap(cutPt.x) + ' ' + skillSnap(cutPt.y) + ') rotate(' + skillSnap(cutAngleDeg + 20) + ') scale(' + skillSnap(0.5 + 0.5 * skillOutBack(bu, 1.6)) + ')');
          brandEl.setAttribute('opacity', skillSnap(skillUnit(age / 30) * bOut));
        }
        if (extra === 'oath' && half0 && half1) {
          var hu = skillOut(skillUnit(age / 260)), hop = Math.max(0, 1 - age / 320);
          half0.setAttribute('d', 'M' + skillSnap(-64) + ',0 A64,64 0 0 1 0,-64');
          half1.setAttribute('d', 'M64,0 A64,64 0 0 1 0,64');
          half0.setAttribute('transform', 'translate(' + skillSnap(cutPt.x - hu * 44) + ' ' + skillSnap(cutPt.y - hu * 26) + ') rotate(' + skillSnap(-hu * 42) + ')');
          half1.setAttribute('transform', 'translate(' + skillSnap(cutPt.x + hu * 44) + ' ' + skillSnap(cutPt.y + hu * 26) + ') rotate(' + skillSnap(-hu * 42) + ')');
          half0.setAttribute('opacity', skillSnap(hop * 0.85)); half1.setAttribute('opacity', skillSnap(hop * 0.85));
        }
        if (execFlare) {
          var fu = skillUnit((age - 118) / 300), fOp = age < 120 ? 0 : Math.pow(1 - fu, 1.6) * skillFlashScale();
          execFlare.setAttribute('opacity', skillSnap(fOp));
          var fl = size * (0.5 + 1.1 * skillOut(skillUnit((age - 118) / 120))), fw = size * 0.022 * (1 - fu * 0.6);
          execH.setAttribute('d', starFlareD(fl * 1.5, fw));
          execV.setAttribute('d', starFlareD(fl * 0.9, fw * 1.3));
          execV.setAttribute('transform', 'rotate(90)');
          if (judgeP) {
            var jpU = skillUnit((age - 118) / 420);
            judgeP.setAttribute('d', 'M-9,-460 L9,-460 L22,260 L-22,260 Z');
            judgeP.setAttribute('opacity', skillSnap(age < 118 ? 0 : Math.sin(Math.PI * jpU) * 0.85));
          }
        }
        if (pierceJet) {
          var pu = skillUnit(age / 240), pLen = size * (0.6 + 0.9 * skillOut(pu)), pw = size * 0.08 * (1 - pu * 0.8);
          pierceJet.setAttribute('d', 'M' + skillSnap(-pLen * 0.45) + ',' + skillSnap(-pw * 0.4) + ' L' + skillSnap(pLen) + ',0 L' + skillSnap(-pLen * 0.45) + ',' + skillSnap(pw * 0.4) + ' Z');
          pierceJet.setAttribute('opacity', skillSnap(Math.pow(1 - pu, 1.4)));
          [pRing0, pRing1].forEach(function (pr, idx) {
            var ru = skillUnit((age - idx * 32) / 260);
            if (ru <= 0 || ru >= 1) { pr.setAttribute('opacity', '0'); return; }
            var rr = size * (0.2 + 0.75 * skillOut(ru));
            pr.setAttribute('rx', skillSnap(rr * 0.36)); pr.setAttribute('ry', skillSnap(rr));
            pr.setAttribute('cx', skillSnap(rr * 0.5)); pr.setAttribute('opacity', skillSnap(Math.pow(1 - ru, 1.5) * 0.8));
          });
        }
        if (rf0 && rf1 && rf2) {
          var fanArr = [rf0, rf1, rf2], angs = [-46, 0, 44], baseA = arc.dir > 0 ? -8 : 172;
          for (var fi = 0; fi < 3; fi++) {
            var fmu = skillUnit((age - fi * 20) / 320), r1f = size * (0.34 + 1.05 * skillOut(fmu)), r0f = r1f - size * (0.085 + 0.035 * fi) * (1 - 0.5 * fmu);
            fanArr[fi].setAttribute('d', fanD(baseA + angs[fi] - 22, baseA + angs[fi] + 22, r0f, r1f));
            fanArr[fi].setAttribute('opacity', skillSnap(fmu > 0 && fmu < 1 ? Math.pow(1 - fmu, 1.3) * (fi === 1 ? 0.9 : 0.68) : 0));
            if (fi === 1 && ramGStops.length === 4 && r1f > 1) {
              ramGEl.setAttribute('r', skillSnap(r1f));
              var qIn = Math.max(0.01, Math.min(0.8, r0f / r1f));
              ramGStops[0].setAttribute('offset', skillSnap(qIn * 0.85));
              ramGStops[1].setAttribute('offset', skillSnap(Math.min(0.95, qIn + (1 - qIn) * 0.32)));
              ramGStops[2].setAttribute('offset', skillSnap(Math.min(0.98, qIn + (1 - qIn) * 0.74)));
            }
          }
          if (ramRim) {
            var rmu = skillUnit(age / 320), rr0 = size * (0.34 + 1.05 * skillOut(rmu));
            var a0r = baseA - 68, a1r = baseA + 66;
            var x0r = Math.cos(a0r * Math.PI / 180) * rr0, y0r = Math.sin(a0r * Math.PI / 180) * rr0;
            var x1r = Math.cos(a1r * Math.PI / 180) * rr0, y1r = Math.sin(a1r * Math.PI / 180) * rr0;
            ramRim.setAttribute('d', 'M' + skillSnap(x0r) + ',' + skillSnap(y0r) + ' A' + skillSnap(rr0) + ',' + skillSnap(rr0) + ' 0 0 1 ' + skillSnap(x1r) + ',' + skillSnap(y1r));
            ramRim.setAttribute('opacity', skillSnap(rmu > 0 && rmu < 1 ? Math.pow(1 - rmu, 1.35) * Math.sin(Math.PI * Math.min(1, rmu * 2.4)) * 0.78 : 0));
          }
        }
        if (huntTicks) {
          var htU = skillUnit(age / 320), hsc = 1.35 - 0.55 * skillOut(htU);
          huntTicks.setAttribute('transform', 'translate(' + skillSnap(cutPt.x) + ' ' + skillSnap(cutPt.y) + ') scale(' + skillSnap(hsc) + ')');
          huntTicks.setAttribute('opacity', skillSnap(htU > 0 && htU < 1 ? Math.sin(Math.PI * htU) * 0.9 : 0));
        }

        shardField.paint(age);
        sparkField.paint(age);
        if (moteField) moteField.paint(age);

        var cool = isExec ? skillUnit((age - 260) / 480) : skillUnit((age - 150) / 440);
        var fisOp = age < 10 ? 0 : (1 - cool);
        if (isExec && age < 120) fisOp = 0;
        fisHot.setAttribute('opacity', skillSnap(skillUnit(fisOp) * 0.95));
        fisGlow2.setAttribute('opacity', skillSnap(skillUnit(fisOp) * 0.75));
        fisGlow.setAttribute('opacity', skillSnap(skillUnit(fisOp) * 0.55));

        gpool.setAttribute('opacity', skillSnap(Math.min(1, age / 40) * Math.pow(1 - skillUnit(age / 540), 1.4)));
        var ewU = skillUnit(age / 340);
        ewave.setAttribute('rx', skillSnap(R * (0.18 + 0.8 * skillOut(ewU))));
        ewave.setAttribute('ry', skillSnap(R * (0.18 + 0.8 * skillOut(ewU))));
        ewave.setAttribute('opacity', skillSnap(ewU < 1 ? Math.pow(1 - ewU, 1.6) * 0.7 : 0));
        if (age > total * 0.55) root.setAttribute('data-stage', 'cooling');
      }, function () {
        skillCleanRoot(root);
        resolve(true);
      });
    });
  }

  function hotChunkFill(pal, s) { return s % 3 === 0 ? pal.mid : '#221326'; }
  function coreJetId(defs, pal) {
    var g = skillRGrad(defs, [['0', pal.deep, 0], ['.45', pal.mid, '.8'], ['1', pal.hot, 1]]);
    return g.id;
  }

  /* ==================== 8. 护盾棱面（黑曜壁垒：哥特鸢形七切棱黑曜石晶面拼盾） ==================== */
  var OBS_OUTLINE = [
    [0, -1.26], [0.42, -1.08], [0.78, -0.74], [0.88, -0.24], [0.80, 0.34], [0.48, 0.90],
    [0, 1.34], [-0.48, 0.90], [-0.80, 0.34], [-0.88, -0.24], [-0.78, -0.74], [-0.42, -1.08]
  ];
  var OBS_SEEDS = [[0, -0.96], [-0.52, -0.46], [0.52, -0.46], [0, -0.08], [-0.38, 0.44], [0.38, 0.44], [0, 0.96]];

  function skillVoronoiCells(outline, seeds) {
    return seeds.map(function (s, i) {
      var poly = outline.map(function (p) { return [p[0], p[1]]; });
      for (var j = 0; j < seeds.length && poly.length >= 3; j++) {
        if (i === j) continue;
        var o = seeds[j];
        var mx = (s[0] + o[0]) / 2, my = (s[1] + o[1]) / 2;
        var nx = o[0] - s[0], ny = o[1] - s[1];
        var next = [];
        for (var k = 0; k < poly.length; k++) {
          var A = poly[k], B = poly[(k + 1) % poly.length];
          var da = ((A[0] - mx) * nx + (A[1] - my) * ny);
          var db = ((B[0] - mx) * nx + (B[1] - my) * ny);
          var inA = da <= 1e-9, inB = db <= 1e-9;
          if (inA) next.push(A);
          if (inA !== inB) {
            var t = da / (da - db);
            next.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]);
          }
        }
        poly = next;
      }
      var cx = 0, cy = 0;
      for (var m = 0; m < poly.length; m++) { cx += poly[m][0]; cy += poly[m][1]; }
      cx /= Math.max(1, poly.length); cy /= Math.max(1, poly.length);
      return { poly: poly, c: [cx, cy] };
    });
  }

  function skillMixHex(c1, c2, t) {
    t = skillUnit(t);
    function ch(s, k) { return parseInt(s.substr(k, 2), 16); }
    var r = Math.round(ch(c1, 1) + (ch(c2, 1) - ch(c1, 1)) * t);
    var g = Math.round(ch(c1, 3) + (ch(c2, 3) - ch(c1, 3)) * t);
    var b = Math.round(ch(c1, 5) + (ch(c2, 5) - ch(c1, 5)) * t);
    return '#' + ('0' + r.toString(16)).slice(-2) + ('0' + g.toString(16)).slice(-2) + ('0' + b.toString(16)).slice(-2);
  }

  function playWardFX(card, targetEl, optsOrAllowed) {
    card = card || {};
    var norm = skillNormOpts(optsOrAllowed);
    var opts = norm.opts, extraOk = norm.allowedExtra;
    if (!targetEl || !skillEntryAllowed()) return Promise.resolve(false);
    /* 批次B：非 obsidian 变体走各自新实现（ironoath/ironwall/bramble/... 12 种），obsidian 主体保持原样 */
    var wdefB = skillWardOf(card);
    if (wdefB && wdefB.variant && wdefB.variant !== 'obsidian') return playWardB(wdefB, targetEl, norm);
    var pal = skillGetPalette(opts.palette || 'obsidian');
    var gold = skillGetPalette('gold');
    var svg = skillEnsureDefs();
    if (!svg) return Promise.resolve(false);
    var box = targetEl.getBoundingClientRect();
    var foot = skillFootPoint(targetEl, svg);
    var stageH = skillStageHeight(svg);
    var S = skillClamp(stageH * 0.079, 62, 92);
    var cx = box.left + box.width * 0.63;
    var cy = box.top + box.height * 0.53;
    var fx = foot.x, fy = foot.y - 8;
    var floorSigR = S * 2.0;

    var root = skillBeginRoot('sx-ward skill-fx-ward', card.id, opts.weight || 'normal', opts.palette || 'obsidian', 'stone', 'ward');
    root.setAttribute('data-stage', 'array');
    var defs = skillPrivateDefs();
    var glassId = 'sgw' + (++skillGradSeq);
    var glassG = document.createElementNS(SVG_NS, 'linearGradient');
    glassG.setAttribute('id', glassId); glassG.setAttribute('x1', '0'); glassG.setAttribute('y1', '0'); glassG.setAttribute('x2', '1'); glassG.setAttribute('y2', '1');
    glassG.innerHTML = '<stop offset="0" stop-color="#2a1a47"/><stop offset=".45" stop-color="#120b22"/><stop offset="1" stop-color="#1d1132"/>';
    defs.appendChild(glassG);

    var cells = skillVoronoiCells(OBS_OUTLINE, OBS_SEEDS);
    var outerPtsD = skillExpandPolyD(OBS_OUTLINE, 1);
    var trimD = outerPtsD;
    var seamSet = {};
    var platesHtml = cells.map(function (cell, i) {
      var pts = cell.poly.map(function (p) { return p[0].toFixed(3) + ',' + p[1].toFixed(3); }).join(' ');
      var lx = cx + cell.c[0] * S, ly = cy + cell.c[1] * S;
      var tris = '', hiEdges = '';
      // 切面扇形三角剖分 + 法线光照：真实 3D 黑曜石切棱面
      for (var k = 0; k < cell.poly.length; k++) {
        var A = cell.poly[k], B = cell.poly[(k + 1) % cell.poly.length];
        var mx = (A[0] + B[0]) / 2 - cell.c[0], my = (A[1] + B[1]) / 2 - cell.c[1];
        var ml = Math.hypot(mx, my) || 1; mx /= ml; my /= ml;
        // 受光方向左上（-0.5, -0.86）
        var lit = mx * (-0.5) + my * (-0.86); // -1..1
        var tLit = (lit + 1) / 2;
        var col = skillMixHex('#0e081b', '#5a3a94', Math.pow(tLit, 1.35));
        if (tLit > 0.78) col = skillMixHex('#5a3a94', '#b899f2', (tLit - 0.78) / 0.22);
        var ix = cell.c[0] + (k % 2 ? 0.018 : -0.018), iy = cell.c[1] + (k % 3 - 1) * 0.015;
        tris += `<polygon points="${ix.toFixed(3)},${iy.toFixed(3)} ${A[0].toFixed(3)},${A[1].toFixed(3)} ${B[0].toFixed(3)},${B[1].toFixed(3)}" fill="${col}"/>`;
        if (lit > 0.42) hiEdges += 'M' + A[0].toFixed(3) + ',' + A[1].toFixed(3) + 'L' + B[0].toFixed(3) + ',' + B[1].toFixed(3);
      }
      return { tris: tris, base: pts, hiEdges: hiEdges, c: cell.c, poly: cell.poly };
    });
    // 内缝：所有晶面多边形边（暗缝 + 能量缝叠加由 opacity 控制）
    var seamsD = '';
    cells.forEach(function (cell) {
      cell.poly.forEach(function (p, k) {
        var q = cell.poly[(k + 1) % cell.poly.length];
        seamsD += 'M' + p[0].toFixed(3) + ',' + p[1].toFixed(3) + 'L' + q[0].toFixed(3) + ',' + q[1].toFixed(3);
      });
    });

    var platesMarkup = platesHtml.map(function (pl, i) {
      return `<g class="sx-ward-plate" data-plate="${i}" opacity="0">` +
        `<polygon points="${pl.base}" fill="url(#${glassId})" stroke="#080412" stroke-width="1.5" stroke-linejoin="round" class="sx-ns"/>` +
        pl.tris +
        `<polygon points="${pl.base}" fill="none" stroke="#0a0514" stroke-width="1.3" stroke-linejoin="round" class="sx-ns"/>` +
        `<path d="${pl.hiEdges}" fill="none" stroke="${pal.hot}" stroke-opacity=".55" stroke-width="1.2" stroke-linecap="round" class="sx-ns"/>` +
      `</g>`;
    }).join('');

    var sheenClipId = 'swc' + (++skillGradSeq);
    root.innerHTML =
      `<ellipse class="sx-ward-gpool" cx="${skillSnap(fx)}" cy="${skillSnap(fy)}" rx="${skillSnap(floorSigR * 1.1)}" ry="${skillSnap(floorSigR * 0.26)}" fill="url(#sg-obsidian-pool)" opacity="0"/>` +
      `<g class="sx-ward-floor" transform="translate(${skillSnap(fx)} ${skillSnap(fy)})" opacity="0">` +
        skillSigilMarkup({ arcs: 8, petals: 8, rDots: 16, color: gold.core, strokeWidth: 2.1, opacity: 0.95 }) +
      `</g>` +
      `<g class="sx-ward-shield" transform="translate(${skillSnap(cx)} ${skillSnap(cy)}) scale(${skillSnap(S)})">` +
        `<circle class="sx-ward-aura" cx="0" cy="0" r="1.9" fill="url(#sg-obsidian-glow)" opacity="0"/>` +
        `<path class="sx-ward-back" d="${outerPtsD}" fill="#0d071a" fill-opacity=".48" stroke="none" opacity="0"/>` +
        platesMarkup +
        `<path class="sx-ward-seams sx-ns" d="${seamsD}" fill="none" stroke="${pal.core}" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round" opacity="0"/>` +
        `<path class="sx-ward-trim sx-ns" d="${trimD}" fill="none" stroke="${gold.core}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" opacity="0"/>` +
        `<g class="sx-ward-studs" opacity="0">` +
          [[0, -1.26], [0.78, -0.74], [0.80, 0.34], [0, 1.34], [-0.80, 0.34], [-0.78, -0.74]].map(function (p) {
            return `<circle cx="${p[0]}" cy="${p[1]}" r="0.048" fill="#3b210a"/><circle cx="${p[0]}" cy="${p[1]}" r="0.032" fill="${gold.core}"/><circle cx="${(p[0] - 0.01).toFixed(3)}" cy="${(p[1] - 0.01).toFixed(3)}" r="0.012" fill="#fff6d8"/>`;
          }).join('') +
        `</g>` +
        `<g class="sx-ward-boss" opacity="0" transform="translate(0 -0.08)">` +
          `<polygon points="0,-0.22 0.17,0 0,0.22 -0.17,0" fill="#1c1034" stroke="${gold.core}" stroke-width="0.016"/>` +
          `<polygon points="0,-0.12 0.09,0 0,0.12 -0.09,0" fill="${pal.hot}"/>` +
        `</g>` +
        `<clipPath id="${sheenClipId}"><path d="${outerPtsD}"/></clipPath>` +
        `<g clip-path="url(#${sheenClipId})"><path class="sx-ward-sheen" d="M-2.2,-1.6 L-1.3,-1.6 L0.4,1.6 L-0.5,1.6 Z" fill="#e9dcff" opacity="0"/></g>` +
      `</g>` +
      `<g class="sx-ward-ring-wrap" transform="translate(${skillSnap(cx)} ${skillSnap(cy)}) scale(${skillSnap(S)})">` +
        `<path class="sx-ward-gold-ring sx-ns" d="${trimD}" fill="none" stroke="${gold.core}" stroke-width="1.4" stroke-dasharray="0.24 0.14 0.06 0.14" opacity="0"/>` +
      `</g>` +
      `<g class="sx-ward-motes"></g>`;
    skillAttachDefs(root, defs);

    var floorG = root.querySelector('.sx-ward-floor');
    var gpool = root.querySelector('.sx-ward-gpool');
    var shieldG = root.querySelector('.sx-ward-shield');
    var backP = root.querySelector('.sx-ward-back');
    var aura = root.querySelector('.sx-ward-aura');
    var trim = root.querySelector('.sx-ward-trim');
    var seams = root.querySelector('.sx-ward-seams');
    var studs = root.querySelector('.sx-ward-studs');
    var boss = root.querySelector('.sx-ward-boss');
    var sheen = root.querySelector('.sx-ward-sheen');
    var ringWrap = root.querySelector('.sx-ward-ring-wrap');
    var goldRing = root.querySelector('.sx-ward-gold-ring');
    var plateNodes = Array.prototype.slice.call(root.querySelectorAll('.sx-ward-plate'));

    var plateParams = cells.map(function (cell, i) {
      return { startYLocal: (fy - cy) / S + 0.25, spin: (i % 2 ? 1 : -1) * (42 + i * 13), delay: 10 + i * 8, sx: (skillHash01(i + 13, i, 91) - 0.5) * 0.65 };
    });

    var total = opts.duration || 760;
    root.setAttribute('data-dur', total);
    var assembleMs = 195, lockMs = 235, dissolveAt = 560;

    var moteItems = [], moteG = root.querySelector('.sx-ward-motes'), moteNodes = [];
    for (var m = 0; m < 24; m++) {
      var a = (m / 24) * Math.PI * 2;
      moteItems.push({
        x: cx + Math.cos(a) * S * (0.85 + (m % 3) * 0.14), y: cy + Math.sin(a) * S * 1.2,
        vy: -(34 + (m % 5) * 11), life: 620 + (m % 7) * 36, delay: (m * 17) % 190,
        r: 1.3 + (m % 3) * 0.5, col: m % 3 ? pal.core : gold.core
      });
      var cEl = document.createElementNS(SVG_NS, 'circle');
      cEl.setAttribute('opacity', '0');
      moteG.appendChild(cEl);
      moteNodes.push(cEl);
    }

    var chipG = document.createElementNS(SVG_NS, 'g');
    chipG.setAttribute('transform', 'translate(' + skillSnap(fx) + ' ' + skillSnap(fy) + ')');
    root.insertBefore(chipG, moteG);
    var chipItems = [];
    for (var c = 0; c < 12; c++) {
      var ca = (c / 12) * Math.PI * 2 + 0.3;
      chipItems.push({
        kind: 'shard', x: cx - fx + Math.cos(ca) * S * 0.75, y: cy - fy + Math.sin(ca) * S * 0.5,
        vx: Math.cos(ca) * (50 + (c % 4) * 28), vy: -75 - (c % 3) * 32, g: 980, drag: 0.3, floor: 0, bounce: 0.3,
        life: 650, bornAt: 50 + c * 10, r: 2.4 + (c % 3) * 1.2, sw: 1.4,
        fill: '#22143c', stroke: pal.core, spin: 300, d: 'M-4,0 L0,-4 L5,0 L0,4Z'
      });
    }
    var chipField = new SkillParticleField(chipG, chipItems, 'obsidian');

    return new Promise(function (resolve) {
      skillFxClock(total, skillLiveAllowed(root, extraOk, targetEl), function (age) {
        var isDis = age > dissolveAt;
        root.setAttribute('data-stage', age < 55 ? 'array' : (age < assembleMs ? 'assemble' : (age < dissolveAt ? 'formed' : 'dissolve')));
        var floorIn = skillOut(skillUnit(age / 110));
        var floorOut = isDis ? Math.max(0, 1 - (age - dissolveAt) / 180) : 1;
        var fs = floorSigR * (0.78 + 0.22 * floorIn);
        floorG.setAttribute('opacity', skillSnap(floorIn * floorOut * 0.95));
        floorG.setAttribute('transform', 'translate(' + skillSnap(fx) + ' ' + skillSnap(fy) + ') scale(' + skillSnap(fs) + ' ' + skillSnap(fs * 0.22) + ')');
        gpool.setAttribute('opacity', skillSnap(floorIn * floorOut * 0.85));

        var floatY = Math.sin(age * 0.008) * 2.2;
        shieldG.setAttribute('transform', 'translate(' + skillSnap(cx) + ' ' + skillSnap(cy + floatY) + ') scale(' + skillSnap(S) + ')');
        backP.setAttribute('opacity', skillSnap(skillUnit((age - 140) / 80) * floorOut * 0.75));
        aura.setAttribute('opacity', skillSnap(skillUnit((age - 110) / 140) * (0.5 + 0.12 * Math.sin(age * 0.01)) * floorOut));

        plateNodes.forEach(function (node, i) {
          var cfg = plateParams[i];
          var startT = cfg.delay, flyDur = assembleMs - startT + 28;
          var u = skillUnit((age - startT) / flyDur);
          var e = skillOutQuad(u);
          var pl = cells[i];
          var lx = (pl.c[0] * 0.6 + cfg.sx) * (1 - e);
          var ly = (cfg.startYLocal - pl.c[1]) * (1 - e);
          var rot = cfg.spin * (1 - skillOut(u));
          var sc = 0.55 + 0.45 * skillOut(u);
          var disU = isDis ? skillUnit((age - dissolveAt - i * 8) / 170) : 0;
          var op = skillUnit(Math.min(1, (age - startT + 10) / 45) * (1 - disU));
          node.setAttribute('transform', 'translate(' + skillSnap(lx + pl.c[0] * disU * 0.3) + ' ' + skillSnap(ly - disU * 0.22) + ') rotate(' + skillSnap(rot) + ') scale(' + skillSnap(sc * (1 - disU * 0.15)) + ')');
          node.setAttribute('opacity', skillSnap(op));
        });

        var lockU = skillUnit((age - assembleMs) / 70);
        trim.setAttribute('opacity', skillSnap(skillUnit((age - 125) / 90) * floorOut));
        seams.setAttribute('opacity', skillSnap(lockU * (0.38 + 0.24 * Math.sin(age * 0.014)) * floorOut));
        studs.setAttribute('opacity', skillSnap(skillUnit((age - 155) / 70) * floorOut));
        boss.setAttribute('opacity', skillSnap(skillUnit((age - 165) / 70) * floorOut));

        var shU = skillUnit((age - lockMs - 10) / 220);
        if (shU > 0 && shU < 1) {
          sheen.setAttribute('opacity', skillSnap(Math.sin(Math.PI * shU) * 0.36));
          sheen.setAttribute('transform', 'translate(' + skillSnap(-1.6 + shU * 3.4) + ' 0)');
        } else sheen.setAttribute('opacity', '0');

        goldRing.setAttribute('opacity', skillSnap(skillUnit((age - 150) / 110) * floorOut * 0.8));
        goldRing.setAttribute('transform', 'rotate(' + skillSnap(age * 0.04) + ') scale(1.14)');
        ringWrap.setAttribute('transform', 'translate(' + skillSnap(cx) + ' ' + skillSnap(cy + floatY) + ') scale(' + skillSnap(S) + ')');

        chipField.paint(age);
        for (var mi = 0; mi < moteItems.length; mi++) {
          var it = moteItems[mi], el = moteNodes[mi], t = age - it.delay;
          if (t < 0 || t > it.life) { el.setAttribute('opacity', '0'); continue; }
          var u2 = t / it.life;
          el.setAttribute('r', it.r);
          el.setAttribute('fill', it.col);
          el.setAttribute('cx', skillSnap(it.x + Math.sin(t * 0.005 + mi) * 8));
          el.setAttribute('cy', skillSnap(it.y + it.vy * (t / 1000)));
          el.setAttribute('opacity', skillSnap(Math.sin(Math.PI * u2) * 0.85));
        }
      }, function () {
        skillCleanRoot(root);
        resolve(true);
      });
    });
  }

  /* ==================== 9. 咒印灼烧（焚心咒印：星镖法环投射 + 外燎火冠 + 高对比哥特圣痕） ==================== */
  function playHexFX(card, targetEl, optsOrAllowed) {
    card = card || {};
    var norm = skillNormOpts(optsOrAllowed);
    var opts = norm.opts, extraOk = norm.allowedExtra;
    if (!targetEl || !skillEntryAllowed()) return Promise.resolve(false);
    var hdefC = skillHexOf(card);
    if (hdefC && hdefC.variant && HEX_C_IMPL[hdefC.variant]) {
      return runCHexVariant(hdefC, targetEl, opts, extraOk, card.id || ({ doomrift: 'eyun', echoring: 'huixiang', slagmark: 'shahen', tidefork: 'chaoxia_diyu' })[hdefC.variant] || '');
    }
    var palKey = opts.palette || 'molten', pal = skillGetPalette(palKey);
    var svg = skillEnsureDefs();
    if (!svg) return Promise.resolve(false);
    var fromEl = opts.fromEl || document.getElementById('playerActor') || targetEl;
    var start = skillChestPoint(fromEl, svg, 0.82, 0.44);
    var end = skillChestPoint(targetEl, svg, 0.50, 0.56);
    var foot = skillFootPoint(targetEl, svg);
    var dx = end.x - start.x, dy = end.y - start.y, dist = Math.hypot(dx, dy) || 1;
    var stageH = skillStageHeight(svg);
    var R = skillClamp(stageH * 0.046, 37, 52);
    var mid = { x: start.x + dx * 0.5, y: Math.min(start.y, end.y) - dist * 0.08 };
    var p0 = { x: start.x + dx * 0.05, y: start.y + dy * 0.05 - 10 };
    function pathAt(s) {
      s = skillUnit(s);
      var a = (1 - s) * (1 - s), b = 2 * s * (1 - s), c = s * s;
      var x = a * p0.x + b * mid.x + c * end.x, y = a * p0.y + b * mid.y + c * end.y;
      var tx = 2 * (1 - s) * (mid.x - p0.x) + 2 * s * (end.x - mid.x);
      var ty = 2 * (1 - s) * (mid.y - p0.y) + 2 * s * (end.y - mid.y);
      var tl = Math.hypot(tx, ty) || 1;
      return { x: x, y: y, ux: tx / tl, uy: ty / tl };
    }

    var root = skillBeginRoot('sx-hex skill-fx-hex', card.id, opts.weight || 'normal', palKey, 'burn', 'hex');
    var flightMs = (opts.flightMs || 84) * (opts.speed || 1);
    var brandLife = opts.lite ? 560 : 880;
    var total = flightMs + brandLife;
    root.setAttribute('data-ignite', skillSnap(flightMs));
    root.setAttribute('data-dur', skillSnap(total));

    var defs = skillPrivateDefs();
    var tailA = skillMakeLinearGrad(defs, pal, { deepOp: '.25', midOp: '.7' });
    var tailB = skillMakeLinearGrad(defs, pal, { deepOp: '.45', midOp: '.95', headColor: pal.hot });
    root.innerHTML =
      `<g class="sx-hex-flight" opacity="0">` +
        `<path class="sx-hex-tail0" d="" fill="url(#${tailA.id})" opacity="0.72"/>` +
        `<path class="sx-hex-tailB" d="" fill="url(#${tailB.id})"/>` +
        `<g class="sx-hex-tail-licks"></g>` +
        `<g class="sx-hex-shuttle">` +
          `<ellipse cx="0" cy="0" rx="${skillSnap(R * 1.4)}" ry="${skillSnap(R * 1.1)}" fill="url(#sg-${palKey}-glow)"/>` +
          `<g class="sx-hex-shuttle-ring">${skillSigilMarkup({ arcs: 4, petals: 4, color: pal.core, strokeWidth: 1.9, opacity: 0.9 })}</g>` +
          `<polygon points="${skillSnap(R * 0.78)},0 0,${skillSnap(-R * 0.31)} ${skillSnap(-R * 0.62)},0 0,${skillSnap(R * 0.31)}" fill="${pal.mid}" stroke="${pal.core}" stroke-width="1.5"/>` +
          `<polygon points="${skillSnap(R * 0.62)},0 0,${skillSnap(-R * 0.15)} ${skillSnap(-R * 0.42)},0 0,${skillSnap(R * 0.15)}" fill="${pal.hot}"/>` +
        `</g>` +
      `</g>` +
      `<g class="sx-hex-brand" transform="translate(${skillSnap(end.x)} ${skillSnap(end.y)})" opacity="0">` +
        `<ellipse class="sx-hex-bloom" cx="0" cy="0" rx="${skillSnap(R * 2.4)}" ry="${skillSnap(R * 2.4)}" fill="url(#sg-${palKey}-glow)" opacity="0"/>` +
        `<g class="sx-hex-crack-wrap">` +
          `<path class="sx-hex-cracks" d="" fill="none" stroke="${pal.deep}" stroke-width="7" stroke-linecap="round" opacity="0"/>` +
          `<path class="sx-hex-crack-hot sx-ns" d="" fill="none" stroke="${pal.hot}" stroke-width="2" stroke-linecap="round" opacity="0"/>` +
        `</g>` +
        `<g class="sx-hex-lobes"></g>` +
        `<g class="sx-hex-sigil sx-hex-sigil-outer">` +
          `<g>${skillSigilMarkup({ arcs: 8, petals: 8, starN: 8, rDots: 16, color: pal.core, strokeWidth: 1.75, opacity: 0.96 })}</g>` +
        `</g>` +
        `<g class="sx-hex-inner">` +
          `<polygon points="${skillSnap(R * 0.64)},0 ${skillSnap(R * 0.45)},${skillSnap(-R * 0.45)} 0,${skillSnap(-R * 0.64)} ${skillSnap(-R * 0.45)},${skillSnap(-R * 0.45)} ${skillSnap(-R * 0.64)},0 ${skillSnap(-R * 0.45)},${skillSnap(R * 0.45)} 0,${skillSnap(R * 0.64)} ${skillSnap(R * 0.45)},${skillSnap(R * 0.45)}" fill="rgba(20,6,8,0.42)" stroke="${pal.core}" stroke-width="1.5"/>` +
          `<circle cx="0" cy="0" r="${skillSnap(R * 0.35)}" fill="#2a0c0e" fill-opacity=".78" stroke="${pal.hot}" stroke-width="1.4"/>` +
          `<polygon points="0,${skillSnap(-R * 0.24)} ${skillSnap(R * 0.19)},0 0,${skillSnap(R * 0.24)} ${skillSnap(-R * 0.19)},0" fill="${pal.core}"/>` +
          `<polygon points="0,${skillSnap(-R * 0.13)} ${skillSnap(R * 0.09)},0 0,${skillSnap(R * 0.13)} ${skillSnap(-R * 0.09)},0" fill="#fffef0"/>` +
        `</g>` +
      `</g>` +
      `<g class="sx-hex-ground" transform="translate(${skillSnap(foot.x)} ${skillSnap(foot.y - 12)})">` +
        `<ellipse class="sx-hex-gpool" cx="0" cy="0" rx="${skillSnap(R * 1.9)}" ry="${skillSnap(R * 0.38)}" fill="url(#sg-${palKey}-pool)" opacity="0"/>` +
        `<ellipse class="sx-hex-ring" cx="0" cy="0" rx="10" ry="2" fill="none" stroke="${pal.core}" stroke-width="2" opacity="0"/>` +
      `</g>` +
      `<g class="sx-hex-particles" transform="translate(${skillSnap(end.x)} ${skillSnap(end.y)})"></g>`;
    skillAttachDefs(root, defs);

    // 火团图集置于圣痕组之下（只在落地前 260ms 提供体积爆焰底光，不糊圣痕细节）
    var atlas = skillCreateAtlasNode('fireBurst', 0, 0, R * 3.3, 0, 0.9, 'sx-hex-burst-sprite');
    root.querySelector('.sx-hex-brand').insertBefore(atlas.el, root.querySelector('.sx-hex-crack-wrap'));

    var cracksD = skillRadialCracks(skillMakeSeed(card.id + ':hex'), 11, R * 0.92, R * 1.95, 3, 5);
    var crackGlow = root.querySelector('.sx-hex-cracks');
    var crackHot = root.querySelector('.sx-hex-crack-hot');
    crackGlow.setAttribute('d', cracksD);
    crackHot.setAttribute('d', cracksD);

    var lobeG = root.querySelector('.sx-hex-lobes');
    var lobes = [], lobeData = [];
    for (var i = 0; i < 10; i++) {
      var la = (i / 10) * Math.PI * 2 - Math.PI / 2;
      lobes.push(skillMakeFlameNode(lobeG, i % 2 === 0));
      var ox = Math.cos(la) * R * 0.88, oy = Math.sin(la) * R * 0.88;
      var rotOut = Math.atan2(Math.cos(la), -Math.sin(la)) * 180 / Math.PI;
      // 混合向上火势，使下部火舌也向上卷舔而非插入地面
      var blend = 0.42 + 0.38 * Math.max(0, Math.sin(la));
      var rotBlend = ((rotOut + 180) % 360) - 180;
      var targetRot = rotOut;
      var diff = ((-90 - rotBlend + 540) % 360) - 180;
      targetRot = rotBlend + diff * blend;
      lobeData.push({
        x: ox, y: oy, ox: 0, oy: 0,
        vx: Math.cos(la) * 14, vy: -18 - 22 * (1 - Math.max(0, Math.sin(la))) * 0.3,
        r: R * (0.24 + (i % 3) * 0.035), born: 20 + (i % 5) * 9, life: 760 + (i % 4) * 50,
        ph: i * 1.3, stretch: 1.22, rot: targetRot, rotAmp: 9, sway: 3.2, op: 0.92
      });
    }
    // 让圣痕四周火舌循环呼吸（paint 里按周期滚动 born/life 相位）
    var flightLobeG = root.querySelector('.sx-hex-tail-licks');
    var flightLicks = [];
    for (var fl = 0; fl < 4; fl++) flightLicks.push(skillMakeFlameNode(flightLobeG, fl % 2 === 0));

    var pG = root.querySelector('.sx-hex-particles');
    var sparkItems = skillBurstSparks({
      cx: 0, cy: 0, count: 24, seed: skillMakeSeed(card.id + ':hxsp'), speedMin: 95, speedMax: 320, g: 950, drag: 0.5,
      lifeMin: 420, lifeMax: 800, sizeMin: 1.3, sizeMax: 2.5, colors: [pal.hot, pal.core, pal.mid], bornAt: 40, delaySpread: 90, floor: foot.y - 12 - end.y, bounce: 0.3
    });
    var sparkField = new SkillParticleField(pG, sparkItems, palKey);
    var moteItems = [];
    for (var m = 0; m < 16; m++) {
      moteItems.push({
        kind: 'mote', x: (skillHash01(m + 99, m, 61) - 0.5) * R * 2.6, y: (skillHash01(m + 99, m, 62) - 0.3) * R * 1.2,
        vx: (skillHash01(m + 99, m, 63) - 0.5) * 26, vy: -(36 + skillHash01(m + 99, m, 64) * 58), g: -12, drag: 0.3,
        life: 620 + skillHash01(m + 99, m, 65) * 420, bornAt: 40 + skillHash01(m + 99, m, 66) * 160, r: 1.2 + skillHash01(m + 99, m, 67) * 1.4, color: m % 2 ? pal.core : pal.hot
      });
    }
    var moteField = new SkillParticleField(pG, moteItems, palKey);

    var brandG = root.querySelector('.sx-hex-brand');
    var bloom = root.querySelector('.sx-hex-bloom');
    var sigOuter = root.querySelector('.sx-hex-sigil');
    var innerG = root.querySelector('.sx-hex-inner');
    var gpool = root.querySelector('.sx-hex-gpool');
    var ringG = root.querySelector('.sx-hex-ring');
    var flightG = root.querySelector('.sx-hex-flight');
    var tailAE = root.querySelector('.sx-hex-tail0');
    var tailBE = root.querySelector('.sx-hex-tailB');
    var shuttle = root.querySelector('.sx-hex-shuttle');
    var shuttleRing = root.querySelector('.sx-hex-shuttle-ring');

    return new Promise(function (resolve) {
      var resolved = false;
      function settle(v) { if (!resolved) { resolved = true; resolve(v); } }
      skillFxClock(total, skillLiveAllowed(root, extraOk, targetEl), function (age) {
        if (age < flightMs) {
          root.setAttribute('data-stage', 'flight');
          flightG.setAttribute('opacity', '1');
          brandG.setAttribute('opacity', '0');
          var p = skillLaunchProgress(age / flightMs);
          var sButt = Math.max(0.005, p - (R * 0.55) / dist);
          var sTail = Math.max(0, sButt - (R * 5.4) / dist);
          var span = Math.max(1e-4, sButt - sTail);
          var sm = function (s) { return pathAt(sTail + s * span); };
          tailAE.setAttribute('d', skillRibbonD(sm, 0, 1, function (u) { return R * 0.24 * Math.pow(u, 1.28) * (1 + 0.18 * Math.sin(u * 7 - age * 0.05)) * 2.2; }, function (u) { return R * 0.16 * Math.sin(u * 6 - age * 0.05) * (1 - u); }, 22));
          tailBE.setAttribute('d', skillRibbonD(sm, 0, 1, function (u) { return R * 0.13 * Math.pow(u, 1.35) * 2.2; }, null, 22));
          var ht = pathAt(sTail), hb = pathAt(sButt);
          skillSetLineGrad(tailA, ht.x, ht.y, hb.x, hb.y);
          skillSetLineGrad(tailB, ht.x, ht.y, hb.x, hb.y);
          var hPos = pathAt(p);
          var hAng = Math.atan2(hPos.uy, hPos.ux) * 180 / Math.PI;
          shuttle.setAttribute('transform', 'translate(' + skillSnap(hPos.x) + ' ' + skillSnap(hPos.y) + ') rotate(' + skillSnap(hAng) + ')');
          shuttleRing.setAttribute('transform', 'rotate(' + skillSnap(age * 0.8) + ') scale(' + skillSnap(R * 0.78) + ')');
          for (var fl = 0; fl < flightLicks.length; fl++) {
            var qs = pathAt(Math.max(0.01, sButt - (fl + 0.5) * (R * 1.05) / dist));
            flightLicks[fl].setAttribute('transform', 'translate(' + skillSnap(qs.x) + ' ' + skillSnap(qs.y) + ') rotate(' + skillSnap(Math.atan2(qs.ux, -qs.uy) * 180 / Math.PI) + ') scale(' + skillSnap(5.5 - fl * 0.7) + ' ' + skillSnap(7.2 - fl * 0.8) + ')');
            flightLicks[fl].setAttribute('opacity', skillSnap(0.75 - fl * 0.14));
          }
          return;
        }
        flightG.setAttribute('opacity', '0');
        var bAge = age - flightMs;
        root.setAttribute('data-stage', bAge < 48 ? 'land' : (bAge < 280 ? 'brand' : (bAge < brandLife * 0.7 ? 'burn' : 'fade')));
        brandG.setAttribute('opacity', '1');

        var open = skillOut(skillUnit(bAge / 120));
        var fadeOut = Math.max(0, 1 - Math.max(0, bAge - (brandLife - 220)) / 220);
        var pulse = 1 + 0.03 * Math.sin(age * 0.022);
        var sigScale = R * (0.72 + 0.28 * open) * pulse;
        sigOuter.setAttribute('transform', 'rotate(' + skillSnap(age * 0.05) + ') scale(' + skillSnap(sigScale) + ')');
        sigOuter.setAttribute('opacity', skillSnap(fadeOut));
        innerG.setAttribute('transform', 'scale(' + skillSnap((0.55 + 0.45 * skillOutBack(skillUnit(bAge / 105), 1.5)) * (0.35 + 0.65 * fadeOut)) + ')');

        var bloomOp = (bAge < 150 ? 0.9 - 0.45 * (bAge / 150) : 0.42 + 0.1 * Math.sin(age * 0.018)) * fadeOut;
        bloom.setAttribute('opacity', skillSnap(bloomOp));

        var crackGrow = skillOut(skillUnit((bAge - 10) / 150));
        var crackBase = (bAge < 320 ? 1 : Math.max(0.22, 1 - (bAge - 320) / 520)) * (0.7 + 0.3 * fadeOut);
        var crackOp = skillUnit(crackGrow) * crackBase;
        crackGlow.setAttribute('opacity', skillSnap(crackOp * 0.8));
        crackHot.setAttribute('opacity', skillSnap(crackOp * 0.95));

        var au = skillUnit(bAge / 260);
        atlas.setFrame(Math.min(15, Math.floor(au * 16)), 0.75 + 0.38 * skillOut(au), bAge < 250 ? Math.max(0, 1 - bAge / 250) * 0.95 : 0, age * 0.03);

        // 外燎火冠：圣痕落地爆发后在圣痕外圈持续舔舐（循环相位）
        for (var li = 0; li < lobes.length; li++) {
          var lp = lobeData[li];
          var cyc = 640;
          var localT = ((bAge - lp.born) % cyc + cyc) % cyc;
          var env = Math.min(1, bAge / 70) * (1 - 0.55 * (localT / cyc));
          var fakeLife = 1;
          // 复用 skillPaintFlameLobe 的位移形变但用包络 op
          var u = localT / cyc;
          var grow = Math.min(1, localT / 55);
          var drift = localT / 1000;
          var lx = lp.x + lp.vx * drift + Math.sin(localT * 0.011 + lp.ph) * 4;
          var ly = lp.y + lp.vy * drift * 0.55;
          var rL = lp.r * (0.75 + 0.35 * grow) * (1 - 0.28 * u);
          lobes[li].setAttribute('transform', 'translate(' + skillSnap(lx) + ' ' + skillSnap(ly) + ') rotate(' + skillSnap(lp.rot + Math.sin(localT * 0.013 + lp.ph) * 12) + ') scale(' + skillSnap(rL) + ' ' + skillSnap(rL * lp.stretch) + ')');
          lobes[li].setAttribute('opacity', skillSnap(skillUnit(env * Math.min(1, (cyc - localT) / 140)) * fadeOut));
        }
        sparkField.paint(bAge);
        moteField.paint(bAge);

        gpool.setAttribute('opacity', skillSnap(Math.min(1, bAge / 50) * fadeOut * (0.75 + 0.2 * Math.sin(age * 0.015))));
        var ru = skillUnit(bAge / 240);
        ringG.setAttribute('rx', skillSnap(R * (0.8 + 1.7 * skillOut(ru))));
        ringG.setAttribute('ry', skillSnap(R * (0.8 + 1.7 * skillOut(ru)) * 0.22));
        ringG.setAttribute('opacity', skillSnap(ru < 1 ? Math.pow(1 - ru, 1.6) * 0.75 : 0));

        if (bAge >= 48) settle(true);
      }, function () {
        skillCleanRoot(root);
        settle(true);
      });
    });
  }

  /* ==================== 9.5 汲取 drain：创口 → 活体虹吸丝 → 精血彗核回流 → 归体微光 ==================== */
  function skillBezier3(P0, P1, P2, P3, u) {
    var v = 1 - u, a = v * v * v, b = 3 * v * v * u, c = 3 * v * u * u, d = u * u * u;
    return { x: a * P0.x + b * P1.x + c * P2.x + d * P3.x, y: a * P0.y + b * P1.y + c * P2.y + d * P3.y };
  }

  function playDrainFX(card, fromEl, toEl, optsOrAllowed) {
    card = card || {};
    var norm = skillNormOpts(optsOrAllowed);
    var opts = norm.opts, extraOk = norm.allowedExtra;
    var mapDef = skillDrainOf(card);
    if (!mapDef || !toEl || !skillEntryAllowed()) return Promise.resolve(false);
    var def = Object.assign({}, mapDef, opts.def || {});
    if (opts.palette) def.palette = opts.palette;
    if (opts.variant) def.variant = opts.variant;
    var isLite = !!opts.lite || skillAnimLite();
    var spd = skillSpeedScale(isLite, opts);
    var palKey = def.palette || 'blood', pal = skillGetPalette(palKey);
    var variant = def.variant || 'blade';
    var svg = skillEnsureDefs();
    if (!svg || !fromEl) return Promise.resolve(false);

    var foot = skillFootPoint(toEl, svg);
    var pChest = skillChestPoint(fromEl, svg, 0.54, 0.5);
    var handPt = skillChestPoint(fromEl, svg, 0.88, 0.48);
    var eChest = skillChestPoint(toEl, svg, 0.5, 0.52);
    var stageW = skillStageWidth(svg), stageH = skillStageHeight(svg);
    var R = skillClamp(stageH * 0.198, 140, 228);

    var windupMs, hitAt, strikeArc = null;
    if (variant === 'tendril') {
      windupMs = Math.round((def.windupMs || 28) * spd);
      hitAt = Math.round((def.hitAtMs || 168) * spd);
    } else if (variant === 'bloodmoon') {
      windupMs = Math.round((def.windupMs || 64) * spd);
      hitAt = Math.round((def.hitAtMs || 226) * spd);
    } else {
      windupMs = Math.round((def.windupMs || 80) * spd);
      var swMs = Math.round((def.sweepMs || 100) * spd);
      strikeArc = skillSlashCurve({ variant: 'crescent', arcMul: (def.arcMul || 1.08) * (def.scythe ? 1.05 : 1), beta: def.beta || 0.9, hitS: def.hitS || 0.58 }, toEl, fromEl, svg, { cxOff: R * 0.22, cyOff: R * 0.48 });
      hitAt = Math.max(windupMs + 12, Math.round(windupMs + swMs * strikeArc.hitS));
    }
    var wakeMs = Math.round((isLite ? 540 : (def.wakeMs || 900)) * (isLite ? (spd / 0.6) * 0.75 : 1));
    var strandsN = isLite ? Math.max(2, Math.ceil((def.strands || 4) / 2)) : (def.strands || 4);
    var orbsN = isLite ? Math.max(2, Math.ceil((def.orbs || 5) / 2)) : (def.orbs || 5);

    var root = skillBeginRoot('sx-drain skill-fx-drain', def.id || card.id || '', def.weight || 'light', palKey, variant, 'drain');
    root.setAttribute('data-windup', String(windupMs));
    root.setAttribute('data-hit-at', String(hitAt));
    root.setAttribute('data-dur', String(wakeMs));
    root.setAttribute('data-strands', String(strandsN));
    root.setAttribute('data-drops', String(isLite ? Math.ceil((def.drops || 14) / 2) : (def.drops || 14)));
    if (isLite) root.setAttribute('data-lite', '1');

    var defs = skillPrivateDefs();
    function mkLinU(x1, y1, x2, y2, stops) {
      var id = 'sfg' + (++skillGradSeq), lg = document.createElementNS(SVG_NS, 'linearGradient');
      lg.setAttribute('id', id); lg.setAttribute('gradientUnits', 'userSpaceOnUse');
      lg.setAttribute('x1', skillSnap(x1)); lg.setAttribute('y1', skillSnap(y1)); lg.setAttribute('x2', skillSnap(x2)); lg.setAttribute('y2', skillSnap(y2));
      lg.innerHTML = stops.map(function (st) { return '<stop offset="' + st[0] + '" stop-color="' + st[1] + '"' + (st[2] != null ? ' stop-opacity="' + st[2] + '"' : '') + '/>'; }).join('');
      defs.appendChild(lg); return { id: id, el: lg };
    }
    function mkRadU(stops) {
      var id = 'sfg' + (++skillGradSeq), rg = document.createElementNS(SVG_NS, 'radialGradient');
      rg.setAttribute('id', id);
      rg.innerHTML = stops.map(function (st) { return '<stop offset="' + st[0] + '" stop-color="' + st[1] + '" stop-opacity="' + st[2] + '"/>'; }).join('');
      defs.appendChild(rg); return id;
    }

    var bladeOutG = { id: '' }, bladeMidG = { id: '' }, bladeCoreG = { id: '' }, bladeFlameG = '', bladeCoreFlameG = '';
    if (strikeArc) {
      var bSA = strikeArc.sampler(0.02), bSB = strikeArc.sampler(strikeArc.hitS || 0.58);
      bladeOutG = mkLinU(bSA.x, bSA.y, bSB.x, bSB.y, [['0', pal.deep, 0], ['.12', pal.deep, '.92'], ['.48', pal.mid, '.97'], ['.84', pal.core, '1'], ['1', pal.hot, '1']]);
      bladeMidG = mkLinU(bSA.x, bSA.y, bSB.x, bSB.y, [['0', pal.mid, '.22'], ['.25', pal.mid, '.9'], ['.72', pal.core, '.99'], ['1', pal.hot, '1']]);
      bladeCoreG = mkLinU(bSA.x, bSA.y, bSB.x, bSB.y, [['0', pal.core, '.38'], ['.36', pal.core, '.95'], ['.84', pal.hot, '1'], ['1', '#fffdf8', '1']]);
      var crimStops = palKey === 'soul' ? [['0', pal.deep, '0'], ['.24', pal.deep, '.72'], ['.72', pal.mid, '.6'], ['1', pal.mid, '0']] : [['0', '#3f0611', '0'], ['.24', '#6d0b18', '.72'], ['.72', '#9e1022', '.58'], ['1', '#d9202c', '0']];
      bladeOutG.crimG = mkLinU(bSA.x, bSA.y, bSB.x, bSB.y, crimStops);
      bladeFlameG = mkRadU(palKey === 'soul' ? [['0', pal.hot, '.92'], ['.32', pal.mid, '.88'], ['.7', pal.deep, '.72'], ['1', pal.deep, '0']] : [['0', '#ff5a3c', '.95'], ['.32', '#d9202c', '.9'], ['.72', '#6d0b18', '.8'], ['1', '#3f0611', '0']]);
      bladeCoreFlameG = mkRadU([['0', '#ffffff', '1'], ['.45', pal.hot, '.9'], ['1', pal.core, '0']]);
    }
    var strandG = skillMakeLinearGrad(defs, pal, { midStop: '.35', tailStop: '.82', deepOp: '.45', headColor: pal.core });
    skillSetLineGrad(strandG, eChest.x, eChest.y, pChest.x, pChest.y);
    var orbTailG = mkLinU(eChest.x, eChest.y, pChest.x, pChest.y, [['0', pal.mid, '0'], ['.25', pal.mid, '.7'], ['.7', pal.core, '.95'], ['1', pal.hot, '1']]);
    var tendrilG = skillMakeLinearGrad(defs, pal, { midStop: '.3', tailStop: '.78', deepOp: '.85', midOp: '.92' });
    skillSetLineGrad(tendrilG, handPt.x, handPt.y, eChest.x, eChest.y);
    var tendrilSheathG = mkLinU(handPt.x, handPt.y, eChest.x, eChest.y, [['0', pal.deep, '.9'], ['.55', pal.deep, '.78'], ['1', pal.mid, '.55']]);

    /* 血月：偏心球面高光 + 临边昏暗（同心径向，非贴片） */
    var MR = skillClamp(stageH * 0.064, 54, 78);
    var moonX = skillClamp(stageW * 0.42, stageW * 0.34, stageW * 0.5);
    var moonY = skillClamp(stageH * 0.15, 96, 220);
    var moonDiscId = 'sfg' + (++skillGradSeq), mdG = document.createElementNS(SVG_NS, 'radialGradient');
    mdG.setAttribute('id', moonDiscId); mdG.setAttribute('cx', '45%'); mdG.setAttribute('cy', '38%'); mdG.setAttribute('fx', '36%'); mdG.setAttribute('fy', '30%'); mdG.setAttribute('r', '64%');
    mdG.setAttribute('cx', '50%'); mdG.setAttribute('cy', '48%'); mdG.setAttribute('fx', '50%'); mdG.setAttribute('fy', '48%'); mdG.setAttribute('r', '52%');
    mdG.innerHTML = '<stop offset="0" stop-color="#b81728"/><stop offset=".38" stop-color="#8c0f1f"/><stop offset=".72" stop-color="#470612"/><stop offset=".94" stop-color="#1c0208"/><stop offset="1" stop-color="#100105"/>';
    defs.appendChild(mdG);
    var moonShadowG = mkRadU([['0', '#140106', '0'], ['.58', '#140106', '0'], ['.82', '#24030b', '.42'], ['1', '#0d0105', '.88']]);

    var b0M = { x: moonX - MR * 0.12, y: moonY + MR * 0.86 }, b3M = { x: eChest.x, y: eChest.y };
    var beamOuterG = mkLinU(b0M.x, b0M.y, b3M.x, b3M.y, [['0', '#9e1022', '.14'], ['.35', '#d9202c', '.48'], ['.82', '#d9202c', '.72'], ['1', '#ff3b2d', '.86']]);
    var beamG = mkLinU(b0M.x, b0M.y, b3M.x, b3M.y, [['0', '#9e1022', '.28'], ['.3', '#d9202c', '.78'], ['.8', '#e82828', '.86'], ['1', '#ff4a2e', '.92']]);
    var beamCoreG = mkLinU(b0M.x, b0M.y, b3M.x, b3M.y, [['0', '#ff4a36', '.18'], ['.5', '#ff6b3d', '.48'], ['1', '#ffc266', '.78']]);
    var moonCorG = mkLinU(moonX, moonY - MR * 1.8, moonX, moonY + MR * 1.8, [['0', '#ff6a32', '.95'], ['.5', '#e82828', '.95'], ['1', '#7a0918', '.9']]);
    var meteorG = mkLinU(moonX, moonY, pChest.x, pChest.y, [['0', '#6e0714', '0'], ['.35', '#b81424', '.88'], ['.75', '#f0362c', '.96'], ['.94', '#ffb84d', '1'], ['1', '#ffe8b0', '1']]);

    var tMarkup = '', ti2;
    for (ti2 = 0; ti2 < 3; ti2++) {
      tMarkup += '<g class="sx-drain-tg">' +
        '<path class="sx-drain-tsheath" d="" fill="url(#' + tendrilSheathG.id + ')" opacity="0"/>' +
        '<path class="sx-drain-tendril" d="" fill="url(#' + tendrilG.id + ')" opacity="0"/>' +
        '<path class="sx-drain-tcore" d="" fill="none" stroke="' + pal.hot + '" stroke-linecap="round" stroke-width="2.4" opacity="0"/>' +
        '<ellipse class="sx-drain-tbud-halo" cx="0" cy="0" rx="20" ry="16" fill="url(#sg-' + palKey + '-glow)" opacity="0"/>' +
        '<ellipse class="sx-drain-tbud" cx="0" cy="0" rx="12" ry="8" fill="url(#sg-' + palKey + '-hot)" opacity="0"/>' +
        '</g>';
    }
    var strandMarkup = '', sheathMarkup = '', beadMarkup = '', orbMarkup = '', si2, bi2, oi2;
    for (si2 = 0; si2 < strandsN; si2++) {
      sheathMarkup += '<path class="sx-drain-sheath" d="" fill="' + pal.deep + '" opacity="0"/>';
      strandMarkup += '<path class="sx-drain-strand" d="" fill="url(#' + strandG.id + ')" opacity="0"/>';
      strandMarkup += '<path class="sx-drain-sc" d="" fill="none" stroke="' + pal.hot + '" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" opacity="0"/>';
      for (bi2 = 0; bi2 < 2; bi2++) beadMarkup += '<circle class="sx-drain-bead" cx="0" cy="0" r="4.5" fill="url(#sg-' + palKey + '-hot)" opacity="0"/>';
    }
    for (oi2 = 0; oi2 < orbsN; oi2++) {
      orbMarkup += '<circle class="sx-drain-orb-halo" cx="0" cy="0" r="26" fill="url(#sg-' + palKey + '-glow)" opacity="0"/><path class="sx-drain-orb-tail" d="" fill="url(#' + orbTailG.id + ')" opacity="0"/><ellipse class="sx-drain-orb" cx="0" cy="0" rx="10" ry="7" fill="url(#sg-' + palKey + '-hot)" opacity="0"/>';
    }
    var bladeMarkup = '';
    if (strikeArc) {
      bladeMarkup = '<g class="sx-drain-blade" visibility="hidden">' +
        '<path class="sx-drain-ghost" d="" fill="none" stroke="' + pal.core + '" stroke-width="1.6" opacity="0"/>' +
        '<path class="sx-dr-crim" d="" fill="url(#' + bladeOutG.crimG.id + ')" opacity="0.55"/>' +
        '<path class="sx-dr-glow" d="" fill="url(#' + bladeOutG.crimG.id + ')" opacity="0.2"/>' +
        '<g class="sx-dr-flames"></g>' +
        '<path class="sx-dr-outer" d="" fill="url(#' + bladeOutG.id + ')"/>' +
        '<path class="sx-dr-mid" d="" fill="url(#' + bladeMidG.id + ')"/>' +
        '<path class="sx-dr-core" d="" fill="url(#' + bladeCoreG.id + ')"/>' +
        '<path class="sx-dr-white" d="" fill="' + pal.hot + '" opacity="0.94"/>' +
        '<path class="sx-dr-edge" d="" fill="none" stroke="#fff8f0" stroke-width="2.4" stroke-linecap="round"/>' +
        (def.scythe ? '<path class="sx-scythe-spine" d="" fill="none" stroke="#ffd88a" stroke-width="2.8" stroke-dasharray="11 7" opacity="0"/>' : '') +
        '<g class="sx-dr-embers"></g>' +
        '</g>';
    }
    var moonRingD = '';
    for (var mr2 = 0; mr2 < 20; mr2++) {
      var a0m = (mr2 / 20) * Math.PI * 2, lenM = MR * (0.42 + 0.22 * (mr2 % 3)), r0m = MR * 0.93, spW = 0.11;
      var pL = [Math.cos(a0m - spW) * r0m, Math.sin(a0m - spW) * r0m], pRr = [Math.cos(a0m + spW) * r0m, Math.sin(a0m + spW) * r0m], pT = [Math.cos(a0m) * (r0m + lenM), Math.sin(a0m) * (r0m + lenM)];
      moonRingD += 'M' + skillSnap(pL[0]) + ',' + skillSnap(pL[1]) + 'Q' + skillSnap(pT[0] * 0.86) + ',' + skillSnap(pT[1] * 0.86) + ' ' + skillSnap(pT[0]) + ',' + skillSnap(pT[1]) + 'Q' + skillSnap(pT[0] * 0.86) + ',' + skillSnap(pT[1] * 0.86) + ' ' + skillSnap(pRr[0]) + ',' + skillSnap(pRr[1]) + 'Z';
    }

    root.innerHTML =
      '<g class="sx-drain-ground">' +
        '<ellipse class="sx-drain-pool" cx="' + skillSnap(eChest.x) + '" cy="' + skillSnap(foot.y - 14) + '" rx="' + skillSnap(R * 0.72) + '" ry="' + skillSnap(R * 0.13) + '" fill="url(#sg-' + palKey + '-pool)" opacity="0"/>' +
      '</g>' +
      '<g class="sx-drain-moon" opacity="0">' +
        '<ellipse class="sx-moon-halo" cx="0" cy="0" rx="' + skillSnap(MR * 3.2) + '" ry="' + skillSnap(MR * 3.2) + '" fill="url(#sg-' + palKey + '-glow)"/>' +
        '<path class="sx-moon-ring" d="' + moonRingD + '" fill="url(#' + moonCorG.id + ')" opacity="0.92"/>' +
        '<circle class="sx-moon-rim" cx="0" cy="0" r="' + skillSnap(MR * 1.01) + '" fill="none" stroke="#ff5230" stroke-width="2.8" stroke-opacity="0.95"/>' +
        '<circle class="sx-moon-disc" cx="0" cy="0" r="' + skillSnap(MR) + '" fill="url(#' + moonDiscId + ')"/>' +
        '<ellipse cx="' + skillSnap(-MR * 0.28) + '" cy="' + skillSnap(MR * 0.22) + '" rx="' + skillSnap(MR * 0.32) + '" ry="' + skillSnap(MR * 0.24) + '" fill="#1a0207" fill-opacity="0.42"/>' +
        '<ellipse cx="' + skillSnap(MR * 0.3) + '" cy="' + skillSnap(-MR * 0.24) + '" rx="' + skillSnap(MR * 0.26) + '" ry="' + skillSnap(MR * 0.28) + '" fill="#1a0207" fill-opacity="0.38"/>' +
        '<g fill="none" stroke="#ff6a3c" stroke-linecap="round" opacity="0.78"><path d="M' + skillSnap(-MR * 0.62) + ',' + skillSnap(-MR * 0.22) + 'L' + skillSnap(-MR * 0.2) + ',' + skillSnap(-MR * 0.04) + 'L' + skillSnap(MR * 0.06) + ',' + skillSnap(MR * 0.3) + 'L' + skillSnap(MR * 0.54) + ',' + skillSnap(MR * 0.46) + '" stroke-width="2"/><path d="M' + skillSnap(MR * 0.06) + ',' + skillSnap(MR * 0.3) + 'L' + skillSnap(MR * 0.34) + ',' + skillSnap(-MR * 0.08) + 'L' + skillSnap(MR * 0.68) + ',' + skillSnap(-MR * 0.24) + '" stroke-width="1.6"/><path d="M' + skillSnap(-MR * 0.2) + ',' + skillSnap(-MR * 0.04) + 'L' + skillSnap(-MR * 0.36) + ',' + skillSnap(MR * 0.38) + '" stroke-width="1.4"/></g>' +
        '<circle class="sx-moon-eclipse" cx="0" cy="0" r="' + skillSnap(MR) + '" fill="url(#' + moonShadowG + ')"/>' +
      '</g>' +
      '<g class="sx-drain-moonbeam-g">' +
        '<path class="sx-drain-moonbeam-outer" d="" fill="url(#' + beamOuterG.id + ')" opacity="0"/>' +
        '<path class="sx-drain-moonbeam" d="" fill="url(#' + beamG.id + ')" opacity="0"/>' +
        '<path class="sx-drain-moonbeam-core" d="" fill="url(#' + beamCoreG.id + ')" opacity="0"/>' +
        '<path class="sx-drain-beam-flow" d="" fill="none" stroke="#ff9e8c" stroke-width="3.2" stroke-linecap="round" opacity="0"/>' +
      '</g>' +
      '<g class="sx-drain-tendrils">' + tMarkup + '</g>' +
      '<g class="sx-drain-windup" transform="translate(' + skillSnap(handPt.x + R * (strikeArc ? 0.42 : 0.28)) + ' ' + skillSnap(handPt.y - R * 0.36) + ')" opacity="0">' +
        '<circle class="sx-dr-orb" cx="0" cy="0" r="24" fill="url(#sg-' + palKey + '-glow)"/>' +
        '<g class="sx-dr-rune">' + skillCleanSealMarkup(pal.core, pal.hot, 2.0) + '</g>' +
      '</g>' +
      bladeMarkup +
      '<g class="sx-drain-sheaths">' + sheathMarkup + '</g>' +
      '<g class="sx-drain-siphon">' + strandMarkup + beadMarkup + orbMarkup + '</g>' +
      '<g class="sx-drain-heal-g" transform="translate(' + skillSnap(pChest.x) + ' ' + skillSnap(pChest.y) + ')" opacity="0">' +
        '<ellipse class="sx-drain-heal" cx="0" cy="0" rx="105" ry="126" fill="url(#sg-' + palKey + '-glow)"/>' +
        '<ellipse class="sx-drain-heal-ring" cx="0" cy="0" rx="70" ry="88" fill="none" stroke="' + pal.hot + '" stroke-width="2.4" opacity="0"/>' +
        '<ellipse class="sx-drain-heal-core" cx="0" cy="0" rx="46" ry="58" fill="url(#sg-' + palKey + '-hot)"/>' +
      '</g>' +
      '<g class="sx-drain-life-motes" transform="translate(' + skillSnap(pChest.x) + ' ' + skillSnap(pChest.y) + ')"></g>' +
      '<g class="sx-drain-meteors"></g><g class="sx-drain-meteor-halo-g"></g><g class="sx-drain-meteor-head-g"></g>';
    skillAttachDefs(root, defs);

    var moonG = root.querySelector('.sx-drain-moon');
    var moonBeam = root.querySelector('.sx-drain-moonbeam'), beamOuter = root.querySelector('.sx-drain-moonbeam-outer'), beamCoreEl = root.querySelector('.sx-drain-moonbeam-core'), beamFlow = root.querySelector('.sx-drain-beam-flow');
    var tPaths = Array.prototype.slice.call(root.querySelectorAll('.sx-drain-tendril')), tBuds = Array.prototype.slice.call(root.querySelectorAll('.sx-drain-tbud'));
    var tSheaths = Array.prototype.slice.call(root.querySelectorAll('.sx-drain-tsheath')), tCores = Array.prototype.slice.call(root.querySelectorAll('.sx-drain-tcore')), tHalos = Array.prototype.slice.call(root.querySelectorAll('.sx-drain-tbud-halo'));
    var wG = root.querySelector('.sx-drain-windup'), wRune = root.querySelector('.sx-dr-rune'), wOrb = root.querySelector('.sx-dr-orb');
    var pool = root.querySelector('.sx-drain-pool');
    var healG = root.querySelector('.sx-drain-heal-g'), healEl = root.querySelector('.sx-drain-heal'), healCore = root.querySelector('.sx-drain-heal-core'), healRing = root.querySelector('.sx-drain-heal-ring');
    var strandEls = Array.prototype.slice.call(root.querySelectorAll('.sx-drain-strand')), sheathEls = Array.prototype.slice.call(root.querySelectorAll('.sx-drain-sheath')), scEls = Array.prototype.slice.call(root.querySelectorAll('.sx-drain-sc'));
    var beadEls = Array.prototype.slice.call(root.querySelectorAll('.sx-drain-bead'));
    var orbEls = Array.prototype.slice.call(root.querySelectorAll('.sx-drain-orb')), orbTailEls = Array.prototype.slice.call(root.querySelectorAll('.sx-drain-orb-tail')), orbHaloEls = Array.prototype.slice.call(root.querySelectorAll('.sx-drain-orb-halo'));

    var bn = strikeArc ? {
      crim: root.querySelector('.sx-dr-crim'), glow: root.querySelector('.sx-dr-glow'),
      outer: root.querySelector('.sx-dr-outer'), mid: root.querySelector('.sx-dr-mid'),
      core: root.querySelector('.sx-dr-core'), white: root.querySelector('.sx-dr-white'), edge: root.querySelector('.sx-dr-edge')
    } : null;
    var bG = strikeArc ? root.querySelector('.sx-drain-blade') : null;
    var bGhost = strikeArc ? root.querySelector('.sx-drain-ghost') : null;
    var spineEl = strikeArc ? root.querySelector('.sx-scythe-spine') : null;
    var bFlames = [], bEmbers = [];
    if (strikeArc) {
      var flHost = root.querySelector('.sx-dr-flames'), emHost = root.querySelector('.sx-dr-embers');
      for (var bfi = 0; bfi < (isLite ? 4 : 7); bfi++) bFlames.push(skillMakeTintedFlameNode(flHost, bladeFlameG, bladeCoreFlameG));
      for (var bei = 0; bei < (isLite ? 8 : 14); bei++) {
        var beC = document.createElementNS(SVG_NS, 'circle');
        beC.setAttribute('r', skillSnap(2.4 + (bei % 3) * 0.9)); beC.setAttribute('fill', bei % 2 ? pal.hot : pal.core); beC.setAttribute('opacity', '0');
        emHost.appendChild(beC); bEmbers.push(beC);
      }
    }

    function paintBladeStrike(age, isWake, wAge) {
      root.setAttribute('data-stage', isWake ? 'siphon' : (age < windupMs ? 'windup' : 'strike'));
      var t = skillUnit(age / Math.max(1, windupMs));
      if (!isWake && age < windupMs) {
        bG.setAttribute('visibility', 'hidden');
        wG.setAttribute('opacity', skillSnap(Math.min(1, t * 5)));
        wRune.setAttribute('transform', 'rotate(' + skillSnap(-age * 0.32) + ') scale(' + skillSnap(R * (0.2 - 0.06 * t)) + ')');
        wOrb.setAttribute('r', skillSnap(R * (0.1 + 0.04 * t)));
        pPool(t * 0.6);
        bGhost.setAttribute('d', skillRibbonD(function (u) { return strikeArc.sampler(u * 0.55); }, 0, 1, function (u) { return Math.max(0.05, R * 0.012 * Math.sin(Math.PI * u)); }, null, 20));
        bGhost.setAttribute('opacity', skillSnap(0.22 + 0.3 * t));
        return;
      }
      wG.setAttribute('opacity', '0');
      bG.setAttribute('visibility', 'visible');
      var uS = skillUnit((age - windupMs) / Math.max(1, hitAt - windupMs));
      var headS = Math.max(0.05, uS * strikeArc.hitS), tailS = Math.max(0, headS - 0.48), fade = 1;
      if (isWake) {
        headS = Math.min(1.04, strikeArc.hitS + (1 - strikeArc.hitS) * skillOut(Math.min(1, wAge / 90)));
        tailS = Math.min(headS - 0.01, 1.12 * Math.pow(skillUnit(wAge / 155), 2));
        fade = Math.exp(-wAge / 54) * skillUnit(1 - wAge / 92);
      }
      var wm = def.widthMul || 1;
      var res = skillRenderBladeShapes(bn, strikeArc, tailS, headS, fade, {
        isWake: isWake, crimMul: 1.85, wBack: 0.078 * wm, wMid: 0.058 * wm, wCore: 0.031 * wm, wHot: 0.014 * wm, crimOp: 0.66, glowOp: 0.22,
        profile: function (u, hw) { return Math.max(0, hw * Math.sin(Math.PI * Math.min(1, 0.24 + u * 0.76))); }
      });
      bGhost.setAttribute('opacity', isWake ? '0' : skillSnap(Math.max(0, 0.26 - (age - windupMs) / 60)));
      if (spineEl) {
        var pts = '', k2;
        for (k2 = 0; k2 <= 16; k2++) {
          var q = strikeArc.sampler(tailS + (headS - tailS) * (k2 / 16)), offS = res.profile(k2 / 16, res.wBack) * 1.15;
          pts += (k2 ? 'L' : 'M') + skillSnap(q.x - q.uy * offS) + ',' + skillSnap(q.y + q.ux * offS);
        }
        spineEl.setAttribute('d', pts);
        spineEl.setAttribute('opacity', skillSnap(fade * 0.9));
      }
      for (var bfi2 = 0; bfi2 < bFlames.length; bfi2++) {
        var fu = (bfi2 + 0.6) / (bFlames.length + 0.4), fs = tailS + (headS - tailS) * fu;
        var fp = strikeArc.sampler(fs), fhw = res.profile(fu, res.wBack) * 0.85;
        var fxP = fp.x - fp.uy * fhw, fyP = fp.y + fp.ux * fhw;
        var fAng = Math.atan2(fp.ux, -fp.uy) * 180 / Math.PI + (fp.ux * 180 / Math.PI) * 0.15;
        var fr = (13 + (bfi2 % 3) * 3) * (wm) * (0.88 + 0.18 * Math.sin(age * 0.05 + bfi2 * 1.9)) * fade;
        bFlames[bfi2].setAttribute('transform', 'translate(' + skillSnap(fxP) + ' ' + skillSnap(fyP) + ') rotate(' + skillSnap(fAng) + ') scale(' + skillSnap(fr) + ' ' + skillSnap(fr * 1.38) + ')');
        bFlames[bfi2].setAttribute('opacity', skillSnap(fade * 0.9));
      }
      for (var bei2 = 0; bei2 < bEmbers.length; bei2++) {
        var es = skillUnit(tailS * 1.12 + bei2 * 0.036) * res.span + tailS;
        var ep = strikeArc.sampler(skillClamp(es, 0, headS));
        var spAge = isWake ? wAge + bei2 * 7 : Math.max(0, headS - es) * 320, drift = spAge * 0.09;
        var ex = ep.x - ep.uy * (16 + (bei2 % 5) * 8) * (0.6 + drift * 0.05) - ep.ux * drift * 0.45;
        var ey = ep.y + ep.ux * (16 + (bei2 % 5) * 8) * (0.6 + drift * 0.05) + spAge * 0.06;
        bEmbers[bei2].setAttribute('cx', skillSnap(ex)); bEmbers[bei2].setAttribute('cy', skillSnap(ey));
        bEmbers[bei2].setAttribute('opacity', skillSnap(fade * (0.9 - (bei2 % 5) * 0.14)));
      }
      pPool(isWake ? Math.max(0, 0.68 - wAge / 260) : 0.72);
    }
    function pPool(v) { pool.setAttribute('opacity', skillSnap(v * skillFlashScale())); }

    function paintTendrils(age, isWake, wAge) {
      root.setAttribute('data-stage', isWake ? 'siphon' : (age < windupMs ? 'windup' : 'strike'));
      bHideWind();
      wG.setAttribute('opacity', isWake || age > windupMs + 20 ? '0' : skillSnap(Math.min(1, age / Math.max(1, windupMs))));
      wRune.setAttribute('transform', 'rotate(' + skillSnap(-age * 0.4) + ') scale(' + skillSnap(R * 0.13) + ')');
      var ext = isWake ? 1 : skillOutQuad(skillUnit((age - windupMs) / Math.max(1, hitAt - windupMs)));
      var fadeT = isWake ? Math.max(0, 1 - wAge / 175) : 1;
      for (var i = 0; i < tPaths.length; i++) {
        var ph = i * 2.1, lat = (i - 1) * 44, tipYOff = (i - 1) * 34;
        var maxS = Math.max(0.015, ext * (0.98 + i * 0.01));
        var tipEnd = { x: eChest.x + (i - 1) * 18, y: eChest.y + tipYOff };
        var tsmp = function (u) {
          var s = skillUnit(u) * maxS;
          var base = skillBezier3(handPt, { x: handPt.x + (tipEnd.x - handPt.x) * 0.3, y: handPt.y - 44 + lat * 1.75 }, { x: tipEnd.x - (tipEnd.x - handPt.x) * 0.3, y: tipEnd.y + 40 - lat * 1.5 }, tipEnd, s);
          var wob = (Math.sin(s * 10.5 - age * 0.045 + ph) * 24 + Math.sin(s * 22 - age * 0.08 + ph * 1.7) * 6) * Math.sin(Math.PI * Math.min(1, s * 1.02)) * (isWake ? fadeT : 1);
          return { x: base.x, y: base.y + wob, ux: 1, uy: 0 };
        };
        var hwFn = function (u) { return (R * (0.042 * Math.pow(1 - u, 0.78) + 0.007)) * Math.pow(Math.max(0.05, fadeT), 0.35); };
        tSheaths[i].setAttribute('d', skillRibbonD(tsmp, 0, 1, function (u) { return hwFn(u) * 1.85 + 2.5; }, null, 26));
        tSheaths[i].setAttribute('opacity', skillSnap(fadeT * 0.82));
        tPaths[i].setAttribute('d', skillRibbonD(tsmp, 0, 1, hwFn, null, 26));
        tPaths[i].setAttribute('opacity', skillSnap(fadeT * 0.96));
        var corePts = '';
        for (var ci = 0; ci <= 18; ci++) { var cp = tsmp(ci / 18); corePts += (ci ? 'L' : 'M') + skillSnap(cp.x) + ',' + skillSnap(cp.y); }
        tCores[i].setAttribute('d', corePts);
        tCores[i].setAttribute('stroke-width', skillSnap(3.2 * fadeT + 0.5));
        tCores[i].setAttribute('opacity', skillSnap(fadeT * 0.9));
        var tip = tsmp(1);
        tBuds[i].setAttribute('cx', skillSnap(tip.x)); tBuds[i].setAttribute('cy', skillSnap(tip.y));
        tBuds[i].setAttribute('rx', skillSnap(16 * fadeT + 2)); tBuds[i].setAttribute('ry', skillSnap(11 * fadeT + 1.5));
        tBuds[i].setAttribute('opacity', skillSnap(fadeT * 0.98));
        tHalos[i].setAttribute('cx', skillSnap(tip.x)); tHalos[i].setAttribute('cy', skillSnap(tip.y));
        tHalos[i].setAttribute('rx', skillSnap(44 * fadeT + 4)); tHalos[i].setAttribute('ry', skillSnap(34 * fadeT + 3));
        tHalos[i].setAttribute('opacity', skillSnap(fadeT * 0.85));
      }
      pPool((isWake ? Math.max(0, 0.6 - wAge / 300) : ext * 0.55));
    }
    function bHideWind() { if (bG) bG.setAttribute('visibility', 'hidden'); }

    var shatterAt = 560; /* 血月于虹吸开始后 560ms 碎裂（paintBloodmoon 与 paintSiphon 共用） */
    function paintBloodmoon(age, isWake, wAge) {
      root.setAttribute('data-stage', isWake ? 'siphon' : (age < windupMs ? 'windup' : 'strike'));
      bHideWind();
      wG.setAttribute('opacity', '0');
      var mIn = skillOut(skillUnit(age / Math.max(1, windupMs * 1.6)));
      var mOut = isWake ? Math.max(0, 1 - Math.max(0, wAge - shatterAt) / 320) : 1;
      var mScale = (0.4 + 0.6 * mIn) * (1 + 0.03 * Math.sin(age * 0.008));
      moonG.setAttribute('transform', 'translate(' + skillSnap(moonX) + ' ' + skillSnap(moonY) + ') scale(' + skillSnap(mScale) + ')');
      moonG.setAttribute('opacity', skillSnap(mIn * mOut * (skillFlashAllowed() ? 1 : 0.82)));
      moonG.setAttribute('data-mr', String(Math.round(MR * 2 * (0.4 + 0.6 * mIn))));
      var ringEl = root.querySelector('.sx-moon-ring');
      if (ringEl) ringEl.setAttribute('transform', 'rotate(' + skillSnap(age * 0.045) + ') scale(' + skillSnap(0.96 + 0.07 * Math.sin(age * 0.025)) + ')');

      /* 月光血瀑：三层体积瀑布 + 流动高光，从月轮底部流注至敌人胸口 */
      var beamU = isWake ? 1 : skillUnit((age - windupMs) / Math.max(1, hitAt - windupMs));
      var beamFade = isWake ? Math.max(0, 1 - wAge / 260) : 1;
      var safeB = (typeof ibRect !== 'undefined' && ibRect ? ibRect.bottom : 402) + 42;
      var b1 = { x: moonX - 28, y: safeB - 22 }, b2 = { x: moonX + (eChest.x - moonX) * 0.5, y: safeB + 12 };
      var bsmp = function (u) {
        var s = u * beamU;
        var p = skillBezier3(b0M, b1, b2, b3M, s), env = Math.sin(Math.PI * s);
        p.y += (Math.sin(s * 9.5 - age * 0.05) * 28 + Math.sin(s * 22 - age * 0.11) * 9) * env;
        p.x += (Math.sin(s * 7 - age * 0.035) * 26 + Math.sin(s * 18 - age * 0.08) * 8) * env;
        return p;
      };
      var flareW = function (u) { return R * (0.05 + 0.24 * Math.pow(u, 1.45)) * (0.8 + 0.13 * Math.sin(u * 23 - age * 0.09) + 0.09 * Math.sin(u * 39 - age * 0.14)); };
      if (beamU > 0.01 && beamFade > 0.01) {
        beamOuter.setAttribute('d', skillRibbonD(bsmp, 0, 1, function (u) { return flareW(u) * 1.55; }, null, 34));
        beamOuter.setAttribute('opacity', skillSnap(beamFade * 0.52));
        moonBeam.setAttribute('d', skillRibbonD(bsmp, 0, 1, function (u) { return flareW(u) * 0.86; }, null, 34));
        moonBeam.setAttribute('opacity', skillSnap(beamFade * 0.86));
        beamCoreEl.setAttribute('d', skillRibbonD(bsmp, 0, 1, function (u) { return flareW(u) * 0.34; }, null, 28));
        beamCoreEl.setAttribute('opacity', skillSnap(beamFade * 0.68));
        var flowD = '', fk;
        for (fk = 0; fk < 14; fk++) {
          var lane = ((fk % 4) - 1.5) * 0.44, su0 = (age * 0.0024 + fk * 0.109) % 1, su1 = Math.min(1, su0 + 0.085 + (fk % 3) * 0.025);
          if (su0 * beamU < 0.02 || su1 * beamU > beamU + 0.01) continue;
          var seg = '';
          for (var ss = 0; ss <= 4; ss++) {
            var uu = (su0 + (su1 - su0) * ss / 4), pb = bsmp(uu), hOff = flareW(uu) * lane * (0.6 + 0.4 * uu);
            seg += (ss ? 'L' : 'M') + skillSnap(pb.x + hOff) + ',' + skillSnap(pb.y) + ' ';
          }
          flowD += seg;
        }
        beamFlow.setAttribute('d', flowD || 'M0,0L0,0');
        beamFlow.setAttribute('stroke', '#ff9e5e'); beamFlow.setAttribute('stroke-width', '1.9');
        beamFlow.setAttribute('opacity', skillSnap(flowD ? beamFade * 0.62 : 0));
      } else {
        moonBeam.setAttribute('opacity', '0'); beamOuter.setAttribute('opacity', '0'); beamCoreEl.setAttribute('opacity', '0'); beamFlow.setAttribute('opacity', '0');
      }
      pPool((isWake ? Math.max(0, 0.75 - wAge / 600) : beamU * 0.68));
    }

    var sAmp1 = [-34, 30, -22, 40, -38, 26, -30], sAmp2 = [20, -18, 24, -20, 18, -22, 19];
    var ibRect = (function () { var n = document.getElementById('intentBadge'); if (!n) return null; var r = n.getBoundingClientRect(); return r.width > 0 ? r : null; })();
    var sMinY = (ibRect ? ibRect.bottom : 402) + 36, sMaxY = 614;
    function strandSampler(si) {
      var a1 = sAmp1[si % sAmp1.length], a2 = sAmp2[si % sAmp2.length], ph = si * 1.97;
      var w0 = { x: eChest.x - 14 - (si % 3) * 13, y: Math.max(eChest.y, sMinY + 34) + ((si * 2.7) % 5 - 2) * 11 };
      var w3 = { x: pChest.x + (si % 2 ? 20 : -16), y: Math.max(pChest.y, sMinY + 38) + ((si * 3.1) % 5 - 2) * 10 };
      var w1 = { x: w0.x + (w3.x - w0.x) * 0.30, y: w0.y + a1 * 0.4 }, w2 = { x: w0.x + (w3.x - w0.x) * 0.70, y: w3.y - a1 * 0.4 };
      return function (u, age) {
        var q = skillBezier3(w0, w1, w2, w3, u), env = Math.sin(u * Math.PI);
        q.y += env * a1 + Math.sin(u * Math.PI * 2 + ph + age * 0.006) * a2 * env + Math.sin(u * 15 - age * 0.024 + si * 2.1) * 3.5 * env;
        if (q.y < sMinY) q.y = sMinY + (q.y - sMinY) * 0.08;
        if (q.y > sMaxY) q.y = sMaxY + (q.y - sMaxY) * 0.08;
        return q;
      };
    }

    function paintSiphon(wAge) {
      var fadeS = Math.min(1, wAge / 70) * Math.max(0, 1 - Math.max(0, wAge - (wakeMs - 260)) / 260);
      var appear = skillUnit(wAge / 90);
      var baseW = palKey === 'soul' ? 4.6 : 5.6, swMul = [1.62, 0.66, 1.15, 0.5, 1.34, 0.78, 1.0];
      for (var si = 0; si < strandEls.length; si++) {
        var sm = strandSampler(si), wmS = swMul[si % swMul.length];
        var smp = function (u) { return sm(u, wAge); };
        var maxU = Math.max(0.08, skillOut(appear));
        var wFn = function (u) { var belly = Math.pow(Math.max(0.03, Math.sin(Math.PI * Math.min(1, u * 0.94 + 0.03))), 0.68); return baseW * wmS * belly * (0.8 + 0.2 * Math.sin(u * 17 - wAge * 0.03 + si * 2.3)) * (0.55 + 0.45 * fadeS); };
        sheathEls[si].setAttribute('d', skillRibbonD(smp, 0, maxU, function (u) { return wFn(u) * 1.8 + 1.4 * fadeS; }, null, 26));
        sheathEls[si].setAttribute('opacity', skillSnap(fadeS * (wmS > 1 ? 0.52 : 0.34)));
        strandEls[si].setAttribute('d', skillRibbonD(smp, 0, maxU, wFn, null, 26));
        strandEls[si].setAttribute('opacity', skillSnap(fadeS * (wmS > 1 ? 0.95 : 0.8)));
        var sPts = '';
        for (var sk = 0; sk <= 22; sk++) { var spP = smp(maxU * sk / 22); sPts += (sk ? 'L' : 'M') + skillSnap(spP.x) + ',' + skillSnap(spP.y) + ' '; }
        scEls[si].removeAttribute('stroke-dasharray');
        scEls[si].setAttribute('d', sPts.trim() || 'M0,0');
        scEls[si].setAttribute('stroke', pal.core);
        scEls[si].setAttribute('stroke-width', skillSnap(1.4 * wmS));
        scEls[si].setAttribute('opacity', skillSnap(fadeS * (wmS > 1 ? 0.45 : 0.25)));
      }
      var biIdx = 0;
      for (var sb = 0; sb < strandsN; sb++) {
        var sm2 = strandSampler(sb);
        for (var bj = 0; bj < 2; bj++) {
          var be = beadEls[biIdx++];
          if (wAge < 30 || fadeS <= 0.02) { be.setAttribute('opacity', '0'); continue; }
          var uu = ((wAge * (0.0021 + sb * 0.00016) + sb * 0.19 + bj * 0.47) % 1);
          if (uu > maxU && appear < 1) { be.setAttribute('opacity', '0'); continue; }
          var bp = sm2(uu, wAge), bpN = sm2(Math.min(1, uu + 0.02), wAge), ln = Math.hypot(bpN.x - bp.x, bpN.y - bp.y) || 1;
          var latB = ((bj === 0 ? 1 : -1) * (0.32 + 0.2 * Math.sin(wAge * 0.01 + sb))) * 4.2 * (sb % 2 ? 1 : 1.3);
          be.setAttribute('cx', skillSnap(bp.x - (bpN.y - bp.y) / ln * latB)); be.setAttribute('cy', skillSnap(bp.y + (bpN.x - bp.x) / ln * latB));
          be.setAttribute('r', skillSnap((3.4 + (bj + sb) % 3 * 0.85) * fadeS + 0.6));
          be.setAttribute('opacity', skillSnap(Math.sin(Math.PI * uu) * 0.95 * fadeS + 0.35 * fadeS));
        }
      }
      /* 精血彗核：错峰大彗核 + 长火尾加速回流 */
      var arrivals = 0;
      for (var oi = 0; oi < orbEls.length; oi++) {
        var bornO = 8 + oi * 22, flyDur = 330 + (oi % 3) * 34;
        var tO = wAge - bornO;
        if (tO < 0 || tO >= flyDur || fadeS <= 0.02) { orbEls[oi].setAttribute('opacity', '0'); orbTailEls[oi].setAttribute('opacity', '0'); orbHaloEls[oi].setAttribute('opacity', '0'); continue; }
        var pO = tO / flyDur, uO = Math.pow(pO, 1.42);
        var fanO = ((oi % 5) - 2) * 40 - 36;
        var P0 = eChest, P1 = { x: eChest.x + (pChest.x - eChest.x) * 0.34, y: eChest.y - 104 + fanO }, P2 = { x: eChest.x + (pChest.x - eChest.x) * 0.72, y: pChest.y - 62 - fanO * 0.5 };
        var op0 = skillBezier3(P0, P1, P2, pChest, uO);
        var uTail = Math.max(0, uO - 0.2);
        var opA = skillBezier3(P0, P1, P2, pChest, uTail), opB = skillBezier3(P0, P1, P2, pChest, (uTail + uO) * 0.5);
        var tw = 10 * Math.sin(Math.PI * Math.min(1, pO * 1.3)) + 3.5;
        orbTailEls[oi].setAttribute('d', 'M' + skillSnap(opA.x) + ',' + skillSnap(opA.y) + ' Q' + skillSnap(opB.x) + ',' + skillSnap(opB.y - tw * 2.2) + ' ' + skillSnap(op0.x) + ',' + skillSnap(op0.y) + ' Q' + skillSnap(opB.x) + ',' + skillSnap(opB.y + tw * 2.2) + ' ' + skillSnap(opA.x) + ',' + skillSnap(opA.y) + ' Z');
        orbTailEls[oi].setAttribute('opacity', skillSnap(0.94 * fadeS));
        var headR = 10.5 * (1 - 0.32 * uO);
        orbEls[oi].setAttribute('cx', skillSnap(op0.x)); orbEls[oi].setAttribute('cy', skillSnap(op0.y));
        orbEls[oi].setAttribute('rx', skillSnap(headR * 1.35)); orbEls[oi].setAttribute('ry', skillSnap(headR));
        orbEls[oi].setAttribute('opacity', skillSnap(0.98 * fadeS));
        orbHaloEls[oi].setAttribute('cx', skillSnap(op0.x)); orbHaloEls[oi].setAttribute('cy', skillSnap(op0.y));
        orbHaloEls[oi].setAttribute('r', skillSnap(32 * (1 - 0.2 * uO)));
        orbHaloEls[oi].setAttribute('opacity', skillSnap(0.85 * fadeS));
        if (pO > 0.88) arrivals++;
      }
      /* 骑士归体生命暖光：暖核 + 外晕 + 扩散生命环 */
      var healIn = skillUnit((wAge - 130) / 140);
      var healOut = Math.max(0, 1 - Math.max(0, wAge - (wakeMs - 330)) / 330);
      var pulse = 0.9 + 0.1 * Math.sin(wAge * 0.022) + Math.min(0.2, arrivals * 0.04);
      var hOp = healIn * healOut * pulse * skillFlashScale();
      healG.setAttribute('opacity', skillSnap(skillUnit(hOp) * 0.92));
      healG.setAttribute('transform', 'translate(' + skillSnap(pChest.x) + ' ' + skillSnap(pChest.y) + ') scale(' + skillSnap(0.85 + 0.2 * healIn + 0.04 * Math.sin(wAge * 0.018)) + ')');
      healEl.setAttribute('rx', '108'); healEl.setAttribute('ry', '128');
      healCore.setAttribute('opacity', skillSnap(skillUnit(hOp * 1.15)));
      var uR = ((Math.max(0, wAge - 130) / 380) % 1);
      healRing.setAttribute('rx', skillSnap(46 + uR * 88)); healRing.setAttribute('ry', skillSnap(58 + uR * 98));
      healRing.setAttribute('opacity', skillSnap((1 - uR) * 0.8 * healIn * healOut * skillFlashScale()));

      /* 血月碎裂：12 道自月轮甩出的抛物长尾火彗星斜坠骑士胸口反哺（全批次错峰但在 700ms 同框可见） */
      if (def.moon) {
        for (var mm = 0; mm < meteorEls.length; mm++) {
          var delay = Math.round(mm * 88 / 11), mLife = 156;
          var mt = wAge - (shatterAt + delay);
          if (mt < 0 || mt >= mLife) { meteorEls[mm].setAttribute('opacity', '0'); meteorHeadEls[mm].setAttribute('opacity', '0'); meteorHaloEls[mm].setAttribute('opacity', '0'); continue; }
          var mu = mt / mLife, laneA = Math.PI * (0.42 + 0.82 * (mm / 11));
          var P0 = { x: moonX + Math.cos(laneA) * MR * 0.92, y: moonY + Math.sin(laneA) * MR * 0.92 };
          var T = { x: pChest.x - 16 + ((mm % 4) - 1.5) * 15, y: pChest.y - 12 + (Math.floor(mm / 4) - 1) * 13 };
          var chDx = T.x - P0.x, chDy = T.y - P0.y, chLen = Math.max(1, Math.hypot(chDx, chDy));
          var prX = -chDy / chLen, prY = chDx / chLen, spreadP = (mm - 5.5) * 32;
          var P1 = { x: P0.x + chDx * 0.28 + prX * spreadP * 0.72, y: P0.y + chDy * 0.28 + prY * spreadP * 0.72 };
          var P2 = { x: P0.x + chDx * 0.68 + prX * spreadP * 0.28, y: P0.y + chDy * 0.68 + prY * spreadP * 0.28 };
          var mPos = function (k) { return skillBezier3(P0, P1, P2, T, skillUnit(k)); };
          var kHead = Math.pow(mu, 0.78), kTail = Math.max(0, mu - 0.46), m1 = mPos(kHead);
          meteorEls[mm].setAttribute('d', skillRibbonD(function (u) { return mPos(kTail + (kHead - kTail) * u); }, 0, 1, function (u) { return 12.5 * Math.pow(u, 1.45) * (0.45 + 0.55 * Math.sin(Math.PI * Math.min(1, u * 1.2))); }, null, 24));
          var mOp = skillSnap(Math.min(1, mt / 18) * Math.max(0, 1 - Math.pow(mu, 4.5)) * 0.97);
          meteorEls[mm].setAttribute('fill', 'url(#' + meteorG.id + ')');
          meteorEls[mm].setAttribute('opacity', mOp);
          meteorHeadEls[mm].setAttribute('cx', skillSnap(m1.x)); meteorHeadEls[mm].setAttribute('cy', skillSnap(m1.y));
          meteorHeadEls[mm].setAttribute('r', skillSnap(5.2 * (1 - 0.2 * mu)));
          meteorHeadEls[mm].setAttribute('opacity', (m1.x < pChest.x + 48 && m1.y < pChest.y + 52) ? mOp : '0');
          meteorHaloEls[mm].setAttribute('cx', skillSnap(m1.x)); meteorHaloEls[mm].setAttribute('cy', skillSnap(m1.y));
          meteorHaloEls[mm].setAttribute('r', skillSnap(34 * (1 - 0.1 * mu))); meteorHaloEls[mm].setAttribute('opacity', skillSnap(Number(mOp) * 0.95));
        }
      }
    }

    var moteItems = [];
    for (var ml = 0; ml < (isLite ? 6 : 14); ml++) {
      moteItems.push({
        kind: 'mote', x: (skillHash01(skillMakeSeed(def.id || 'drain'), ml, 71) - 0.5) * 88, y: 30 + skillHash01(skillMakeSeed(def.id || 'drain'), ml, 72) * 26,
        vx: (skillHash01(skillMakeSeed(def.id || 'drain'), ml, 73) - 0.5) * 28, vy: -(34 + skillHash01(skillMakeSeed(def.id || 'drain'), ml, 74) * 46), g: -6, drag: 0.4,
        life: 680, bornAt: 100 + ml * 26, r: 2.6 + (ml % 3) * 0.8, color: pal.hot
      });
    }
    var lifeField = new SkillParticleField(root.querySelector('.sx-drain-life-motes'), moteItems, palKey);
    var meteorEls = [], meteorHaloEls = [], meteorHeadEls = [];
    if (def.moon) {
      var mtG = root.querySelector('.sx-drain-meteors'), mhG = root.querySelector('.sx-drain-meteor-halo-g'), mdG2 = root.querySelector('.sx-drain-meteor-head-g');
      for (var mk = 0; mk < 12; mk++) {
        var mp = document.createElementNS(SVG_NS, 'path');
        mp.setAttribute('d', ''); mp.setAttribute('opacity', '0');
        mtG.appendChild(mp); meteorEls.push(mp);
        var hc = document.createElementNS(SVG_NS, 'circle');
        hc.setAttribute('r', '28'); hc.setAttribute('fill', 'url(#sg-' + palKey + '-glow)'); hc.setAttribute('opacity', '0');
        mhG.appendChild(hc); meteorHaloEls.push(hc);
        var hd = document.createElementNS(SVG_NS, 'circle');
        hd.setAttribute('r', '4'); hd.setAttribute('fill', '#ff8a68'); hd.setAttribute('opacity', '0');
        mdG2.appendChild(hd); meteorHeadEls.push(hd);
      }
    }

    return new Promise(function (resolve) {
      var settled = false;
      function finish() { if (!settled) { settled = true; resolve(true); } }
      skillFxClock(hitAt, skillLiveAllowed(root, extraOk, toEl), function (age) {
        if (variant === 'tendril') paintTendrils(age, false, 0);
        else if (variant === 'bloodmoon') paintBloodmoon(age, false, 0);
        else paintBladeStrike(age, false, 0);
      }, function (completed) {
        finish();
        if (!completed || !root.isConnected) { skillCleanRoot(root); return; }
        root.setAttribute('data-resolved', '1');
        skillFxClock(wakeMs, skillLiveAllowed(root, extraOk, toEl), function (wAge) {
          root.setAttribute('data-stage', 'siphon');
          if (variant === 'tendril') paintTendrils(hitAt + wAge, true, wAge);
          else if (variant === 'bloodmoon') paintBloodmoon(hitAt + wAge, true, wAge);
          else paintBladeStrike(hitAt + wAge, true, wAge);
          paintSiphon(wAge);
          lifeField.paint(wAge);
          if (wAge >= wakeMs - 8) root.setAttribute('data-stage', 'done');
        }, function () { skillCleanRoot(root); });
      });
    });
  }

  /* 汲取创口命中层：体积血雾/冷烟图集 + 重力血滴抛物弹跳 + 小切口 + 暗血池（非阻塞） */
  function impactDrainWound(def, eEl, info, allowedExtra) {
    info = info || {};
    if (!eEl || !skillEntryAllowed()) return Promise.resolve(false);
    var isEchoHit = (info.index || 0) > 0 || !!info.isEcho;
    if (eEl._sxDrainWoundUntil && performance.now() < eEl._sxDrainWoundUntil) return Promise.resolve(false);
    eEl._sxDrainWoundUntil = performance.now() + 110;
    var pal = def.pal || skillGetPalette(def.palette || 'blood');
    var palKey = def.palette || 'blood';
    var soul = !!def.soul;
    var isLite = skillAnimLite();
    var svg = skillEnsureDefs();
    if (!svg) return Promise.resolve(false);
    var c = skillChestPoint(eEl, svg, 0.5, 0.54), foot = skillFootPoint(eEl, svg);
    var R = skillClamp(skillStageHeight(svg) * 0.175, 122, 198) * (isEchoHit ? 0.84 : 1);
    var seed = skillMakeSeed((def.id || 'drain') + ':wound');
    var atlasKey = soul ? 'soul' : 'blood';
    var root = skillBeginRoot('sx-impact-drain', def.id || '', def.weight || 'light', palKey, def.variant || 'blade', 'drain-impact');
    root.setAttribute('data-stage', 'impact');
    root.setAttribute('data-drops', String(isLite ? 8 : Math.min(24, def.drops || 14)));
    var defs = skillPrivateDefs();

    /* 伤口截面垂直渐变（沿透镜短轴：暗红边 → 熔亮内芯 → 暗红边） */
    var cutG = skillRGrad(defs, soul ? [['0', '#031316'], ['.22', pal.deep], ['.46', '#7ff5da'], ['.54', '#24b8a8'], ['.8', pal.deep], ['1', '#031316']] : [['0', '#120105'], ['.22', '#3f0611'], ['.46', '#ff4f36'], ['.54', '#d9202c'], ['.8', '#3f0611'], ['1', '#120105']]);
    cutG.el.setAttribute('x2', '0'); cutG.el.setAttribute('y2', '1');
    var mkRad = function (stops) {
      var id = 'sfg' + (++skillGradSeq), rg = document.createElementNS(SVG_NS, 'radialGradient');
      rg.setAttribute('id', id);
      rg.innerHTML = stops.map(function (st) { return '<stop offset="' + st[0] + '" stop-color="' + st[1] + '" stop-opacity="' + st[2] + '"/>'; }).join('');
      defs.appendChild(rg); return id;
    };
    var palFlameGrad = soul ? mkRad([['0', '#7ff5da', '.95'], ['.32', '#24b8a8', '.92'], ['.72', '#0c4a54', '.82'], ['1', '#0c4a54', '0']])
      : mkRad([['0', '#d91624', '.88'], ['.32', '#a60c1b', '.88'], ['.72', '#5e0712', '.8'], ['1', '#34030a', '0']]);
    var palCoreGrad = soul ? mkRad([['0', '#e6fff8', '1'], ['.38', '#7ff5da', '.88'], ['1', '#24b8a8', '0']])
      : mkRad([['0', '#ff4f3a', '.8'], ['.35', '#d81826', '.82'], ['1', '#8c0a18', '0']]);
    var soulFlameG = mkRad([['0', pal.deep, '0'], ['.25', pal.mid, '.92'], ['.72', pal.core, '.98'], ['1', pal.hot, '.95']]);
    root.innerHTML =
      '<g transform="translate(' + skillSnap(c.x) + ' ' + skillSnap(foot.y - 12) + ')">' +
        '<ellipse class="sx-drain-stain" cx="0" cy="0" rx="' + skillSnap(R * 0.72) + '" ry="' + skillSnap(R * 0.14) + '" fill="url(#sg-' + palKey + '-soot)" opacity="0"/>' +
        '<ellipse class="sx-drain-gpool" cx="0" cy="0" rx="' + skillSnap(R * 0.76) + '" ry="' + skillSnap(R * 0.15) + '" fill="url(#sg-' + palKey + '-pool)" opacity="0"/>' +
      '</g>' +
      '<g transform="translate(' + skillSnap(c.x) + ' ' + skillSnap(c.y) + ')">' +
        '<ellipse class="sx-drain-wbloom" cx="0" cy="0" rx="' + skillSnap(R * 0.95) + '" ry="' + skillSnap(R * 0.78) + '" fill="url(#sg-' + palKey + '-glow)" opacity="0"/>' +
        '<ellipse class="sx-drain-ring sx-drain-ring-1" cx="0" cy="0" rx="20" ry="16" fill="none" stroke="' + pal.hot + '" stroke-width="3.2" opacity="0"/>' +
        '<ellipse class="sx-drain-ring sx-drain-ring-2" cx="0" cy="0" rx="20" ry="16" fill="none" stroke="' + pal.core + '" stroke-width="1.8" stroke-dasharray="18 10" opacity="0"/>' +
      '</g>' +
      '<g class="sx-drain-atlas-slot"></g>' +
      '<g class="sx-drain-flames"></g>' +
      '<g class="sx-drain-wisp-g"></g>' +
      '<g transform="translate(' + skillSnap(c.x) + ' ' + skillSnap(c.y) + ')">' +
        '<g transform="rotate(' + (def.variant === 'scythe' ? -34 : (def.variant === 'blade' ? -42 : (soul ? 12 : -30))) + ')">' +
          '<path class="sx-drain-wound" d="" fill="url(#' + cutG.id + ')"/>' +
          '<path class="sx-drain-wound-core" d="" fill="' + (soul ? '#e6fff8' : '#ffc878') + '" opacity="0.9"/>' +
        '</g>' +
      '</g>' +
      '<g class="sx-drain-spray" transform="translate(' + skillSnap(c.x) + ' ' + skillSnap(c.y) + ')"></g><g class="sx-drain-mist"></g><g class="sx-drain-drops" transform="translate(' + skillSnap(c.x) + ' ' + skillSnap(c.y) + ')"></g>';
    skillAttachDefs(root, defs);

    /* 双非对称湍流爆炸图集（ember 爆炸帧 + LUT 染血/染魂，错落有致不成圆饼） */
    var dropG = mkRad(soul ? [['0', '#e6fff8', '1'], ['.35', '#7ff5da', '1'], ['.78', '#24b8a8', '1'], ['1', '#0c4a54', '1']] : [['0', '#ff9a78', '1'], ['.24', '#ff3338', '1'], ['.6', '#d80f20', '1'], ['.88', '#9e0716', '1'], ['1', '#63030e', '1']]);
    var dropGEl = defs.querySelector('#' + dropG); if (dropGEl && !soul) { dropGEl.setAttribute('cx', '36%'); dropGEl.setAttribute('cy', '30%'); dropGEl.setAttribute('r', '70%'); }
    var sz1 = (soul ? 282 : 272) * (isEchoHit ? 0.86 : 1), sz2 = sz1 * 0.62;
    var atlas = skillCreateAtlasNode(atlasKey, c.x, c.y - R * 0.11, sz1, -8, 1, 'sx-drain-atlas');
    slotAppend(root, atlas.el);
    var atlas2 = skillCreateAtlasNode(atlasKey, c.x - R * 0.3, c.y - R * 0.22, sz2, 26, 1, 'sx-drain-atlas2');
    root.querySelector('.sx-drain-atlas-slot').appendChild(atlas2.el);
    function slotAppend(r, el) { r.querySelector('.sx-drain-atlas-slot').appendChild(el); }

    var woundEl = root.querySelector('.sx-drain-wound'), woundCore = root.querySelector('.sx-drain-wound-core'), bloom = root.querySelector('.sx-drain-wbloom');
    var ring1 = root.querySelector('.sx-drain-ring-1'), ring2 = root.querySelector('.sx-drain-ring-2');
    var stain = root.querySelector('.sx-drain-stain'), gpool = root.querySelector('.sx-drain-gpool');

    /* 泪滴血滴：高初速径向抛离中心 + 空气阻尼 + 重力抛物 + 贴地弹跳（前 100ms 即炸成一圈血珠） */
    var dropList = [];
    var dropN = isLite ? 8 : Math.min(24, def.drops || 14);
    for (var d = 0; d < dropN; d++) {
      var da = (d / dropN) * Math.PI * 2 + (skillHash01(seed, d, 11) - 0.5) * 0.85;
      var dsp = 460 + Math.pow(skillHash01(seed, d, 14), 1.15) * 1250;
      dropList.push({
        kind: 'shard', x: Math.cos(da) * 12, y: Math.sin(da) * 9,
        vx: Math.cos(da) * dsp, vy: Math.sin(da) * dsp * 0.72 - 280, g: 1500, drag: 0.85, floor: foot.y - c.y - 8, bounce: 0.24,
        bornAt: skillHash01(seed, d, 15) * 10, life: 540 + skillHash01(seed, d, 16) * 320,
        r: 6.2 + skillHash01(seed, d, 17) * 2.8, sw: 0, rot0: da * 180 / Math.PI, spin: (skillHash01(seed, d, 18) - 0.5) * 42, fill: 'url(#' + dropG + ')',
        d: 'M16,0 Q2.5,-8.2 -10.2,-6 Q-13.5,0 -10.2,6 Q2.5,8.2 16,0 Z'
      });
    }
    var dropField = new SkillParticleField(root.querySelector('.sx-drain-drops'), dropList, palKey);
    var jetG = skillRGrad(defs, soul ? [['0', '#0c4a54'], ['.38', '#24b8a8'], ['.62', '#7ff5da'], ['1', '#0c4a54']] : [['0', '#6b0513'], ['.36', '#c41022'], ['.64', '#f22230'], ['1', '#58040f']]);
    jetG.el.setAttribute('x1', '0'); jetG.el.setAttribute('x2', '1'); jetG.el.setAttribute('y1', '0'); jetG.el.setAttribute('y2', '1');
    var sprayHost = root.querySelector('.sx-drain-spray'), sprayItems = [], sprayN = isLite ? 4 : 8;
    for (var spi = 0; spi < sprayN; spi++) {
      var sPath = document.createElementNS(SVG_NS, 'path'), sCore = document.createElementNS(SVG_NS, 'path');
      sPath.setAttribute('class', 'sx-drain-jet'); sPath.setAttribute('d', ''); sPath.setAttribute('fill', 'url(#' + jetG.id + ')'); sPath.setAttribute('opacity', '0');
      sCore.setAttribute('class', 'sx-drain-jet-hi'); sCore.setAttribute('d', ''); sCore.setAttribute('fill', soul ? '#c8fff2' : '#ff7a58'); sCore.setAttribute('stroke', 'none'); sCore.setAttribute('opacity', '0');
      sprayHost.appendChild(sPath); sprayHost.appendChild(sCore);
      sprayItems.push({ path: sPath, hi: sCore, sa: -Math.PI * (0.07 + 0.86 * (spi / Math.max(1, sprayN - 1))) + (skillHash01(seed, spi, 41) - 0.5) * 0.14, reach: 1.02 + skillHash01(seed, spi, 42) * 0.58, delay: spi * 7, wmul: 0.85 + skillHash01(seed, spi, 43) * 0.5 });
    }
    var mistHost = root.querySelector('.sx-drain-mist'), mistEls = [], mistDat = [], mistSeed = seed + 911;
    mistHost.setAttribute('transform', 'translate(' + skillSnap(c.x) + ' ' + skillSnap(c.y) + ')');
    var mistN = isLite ? 10 : 24;
    for (var mi = 0; mi < mistN; mi++) {
      var mc = document.createElementNS(SVG_NS, 'circle');
      mc.setAttribute('r', skillSnap(3.0 + skillHash01(mistSeed, mi, 3) * 3.8));
      mc.setAttribute('fill', mi % 3 === 0 ? (soul ? '#b8fff0' : '#ff6a4a') : (soul ? '#38c8b4' : '#c81424'));
      mc.setAttribute('opacity', '0');
      mistHost.appendChild(mc); mistEls.push(mc);
      mistDat.push({ a: (mi / mistN) * Math.PI * 2 + skillHash01(mistSeed, mi, 4) * 0.5, sp: 260 + skillHash01(mistSeed, mi, 5) * 780, vy: -120 - skillHash01(mistSeed, mi, 6) * 180, born: skillHash01(mistSeed, mi, 7) * 16, life: 360 + skillHash01(mistSeed, mi, 8) * 220 });
    }

    /* 余烬同款 12 簇环射火舌 + 4 簇上升火舌：火舌小、间距大、尖端朝外，留足暗缝 */
    var lobes = [], lobeData = [];
    var baseRad = (soul ? 32 : 34) * (isEchoHit ? 0.86 : 1), i;
    for (i = 0; i < 12; i++) {
      var la = (i + 0.24 * Math.sin(i * 2.4)) * Math.PI * 2 / 12 + 0.23;
      var reach = baseRad * (1.82 + 0.28 * (i % 4)), ox = Math.cos(la) * reach, oy = Math.sin(la) * 0.8 * reach - baseRad * 0.38;
      lobes.push(skillMakeTintedFlameNode(root.querySelector('.sx-drain-flames'), palFlameGrad, palCoreGrad));
      lobeData.push({ x: c.x, y: c.y, ox: ox, oy: oy, vx: ox * 1.1, vy: oy * 0.9 - 26, r: baseRad * (0.58 + 0.07 * (i % 5)), born: (i % 4) * 6, life: 270 + (i % 5) * 24, ph: i * 2.4, sway: 3.5, stretch: 0.98, rot: Math.atan2(ox, -oy) * 180 / Math.PI, rotAmp: 8, op: soul ? 0.86 : 0.52 });
    }
    for (i = 0; i < 4; i++) {
      var spread = i / 3 - 0.5, rx = baseRad * (spread * 2.4 + 0.2), ry = -baseRad * (1.85 + (i % 3) * 0.3);
      lobes.push(skillMakeTintedFlameNode(root.querySelector('.sx-drain-flames'), palFlameGrad, palCoreGrad));
      lobeData.push({ x: c.x, y: c.y, ox: rx, oy: ry, vx: rx * 0.35, vy: -baseRad * 1.9, r: baseRad * (0.56 + (i % 2) * 0.1), born: 24 + i * 16, life: 310 + i * 20, ph: i * 2.1, sway: 6, stretch: 1.18, rot: spread * 26, rotAmp: 7, op: soul ? 0.8 : 0.48 });
    }

    var wisps = [], wispData = [];
    if (soul) {
      var wg = root.querySelector('.sx-drain-wisp-g');
      for (var w = 0; w < 5; w++) {
        var wp = document.createElementNS(SVG_NS, 'path');
        wp.setAttribute('d', ''); wp.setAttribute('fill', 'url(#' + soulFlameG + ')'); wp.setAttribute('opacity', '0');
        wg.appendChild(wp); wisps.push(wp);
        wispData.push({ ox: (skillHash01(seed, w, 31) - 0.5) * R * 0.8, h: R * (0.85 + skillHash01(seed, w, 32) * 0.45), ph: w * 1.8 });
      }
    }

    function lensD(len, w) {
      var L = len / 2;
      return 'M' + skillSnap(-L) + ',0 Q0,' + skillSnap(-w * 1.3) + ' ' + skillSnap(L) + ',0 Q0,' + skillSnap(w * 1.3) + ' ' + skillSnap(-L) + ',0 Z';
    }
    var total = 760;
    return new Promise(function (resolve) {
      skillFxClock(total, skillLiveAllowed(root, allowedExtra, eEl), function (age) {
        var u = skillUnit(age / 150), out = Math.max(0, 1 - age / 340);
        woundEl.setAttribute('d', lensD(R * (0.68 + 0.5 * skillOut(u)), R * 0.068 * skillOut(u) + 0.3));
        woundEl.setAttribute('opacity', skillSnap(out));
        woundCore.setAttribute('d', lensD(R * (0.52 + 0.4 * skillOut(u)), Math.max(0.3, R * 0.02 * out)));
        woundCore.setAttribute('opacity', skillSnap(Math.max(0, 1 - age / 240)));
        bloom.setAttribute('opacity', skillSnap(Math.max(0, 1 - age / 240) * 0.85 * skillFlashScale()));

        /* 56ms 内冲抵满火球第 8 帧，③(95ms) 正卡炽亮第 9 帧，④(185ms) 转为淡血烟托底不抢虹吸 */
        for (var mi2 = 0; mi2 < mistEls.length; mi2++) {
          var md2 = mistDat[mi2], mt2 = age - md2.born;
          if (mt2 < 0 || mt2 >= md2.life) { mistEls[mi2].setAttribute('opacity', '0'); continue; }
          var mu2 = mt2 / md2.life, tx2 = mt2 / 1000;
          mistEls[mi2].setAttribute('cx', skillSnap(Math.cos(md2.a) * (8 + md2.sp * tx2 * 0.72)));
          mistEls[mi2].setAttribute('cy', skillSnap(Math.sin(md2.a) * (6 + md2.sp * tx2 * 0.52) + md2.vy * tx2 * 0.35 + 760 * tx2 * tx2 * 0.5));
          mistEls[mi2].setAttribute('opacity', skillSnap(Math.min(1, mt2 / 24) * Math.pow(1 - mu2, 1.2) * 0.88));
        }
        var fr1 = Math.min(24, Math.floor(age * 25 / 450)), sc1 = 0.96 + 0.22 * skillOut(skillUnit(age / 180));
        var op1 = age < 220 ? 0.96 : Math.max(0, 0.96 * Math.pow(1 - (age - 220) / 240, 1.3));
        atlas.setFrame(fr1, sc1, op1, -8 + age * 0.02);
        var age2 = Math.max(0, age - 34), fr2 = Math.min(24, Math.floor(age2 * 25 / 450)), sc2 = 0.9 + 0.2 * skillOut(skillUnit(age2 / 180));
        var op2 = age2 < 190 ? 0.58 : Math.max(0, 0.58 * Math.pow(1 - (age2 - 190) / 220, 1.3));
        atlas2.setFrame(fr2, sc2, op2, 26 - age2 * 0.024);

        for (var q = 0; q < 2; q++) {
          var rq = skillUnit((age - q * 38) / (220 + q * 45)), rr = R * (0.12 + (0.86 + q * 0.12) * skillOut(rq));
          var rel = q === 0 ? ring1 : ring2;
          rel.setAttribute('rx', skillSnap(rr)); rel.setAttribute('ry', skillSnap(rr * (0.88 + q * 0.1)));
          rel.setAttribute('transform', 'rotate(' + skillSnap(q * 40 + rq * 32) + ')');
          rel.setAttribute('opacity', skillSnap(skillUnit(age / 16) * Math.pow(1 - rq, 2.1) * (q === 0 ? 0.46 : 0.32) * skillFlashScale()));
        }

        for (var li = 0; li < lobes.length; li++) skillPaintFlameLobe(lobes[li], lobeData[li], age);
        dropField.paint(age);
        for (var sj = 0; sj < sprayItems.length; sj++) {
          var sp = sprayItems[sj], uJ = skillUnit((age - 8 - sp.delay) / 420);
          if (uJ <= 0 || uJ >= 1) { sp.path.setAttribute('opacity', '0'); sp.hi.setAttribute('opacity', '0'); continue; }
          var distJ = sz1 * 1.12 * sp.reach * skillOut(uJ);
          var spreadX = Math.cos(sp.sa) * distJ * 1.35, riseY = Math.sin(sp.sa) * distJ * 0.95 - sz1 * 0.34 * Math.sin(Math.PI * Math.min(1, uJ * 1.5)) * (1 - uJ * 0.4);
          var hxJ = spreadX + Math.cos(sp.sa) * R * 0.25 * uJ, hyJ = riseY + uJ * uJ * sz1 * 0.58;
          var exJ = hxJ * 0.16, eyJ = Math.min(hyJ, -sz1 * 0.52 * (0.7 + 0.3 * skillOut(uJ))) - 18;
          var jSampler = function (uu) { var om = 1 - uu; return { x: 2 * om * uu * exJ + uu * uu * hxJ, y: 2 * om * uu * eyJ + uu * uu * hyJ }; };
          var jetD = skillRibbonD(jSampler, 0, 1, function (uu) { return Math.max(0.1, R * 0.062 * sp.wmul * Math.pow(1 - uu, 1.3) * Math.sqrt(Math.min(1, uu * 6 + 0.35))); }, null, 22);
          var jOp = Math.min(1, (age - sp.delay) / 24) * Math.pow(1 - uJ, 1.7) * (soul ? 0.8 : 0.92);
          sp.path.setAttribute('d', jetD); sp.path.setAttribute('opacity', skillSnap(jOp));
          sp.hi.setAttribute('fill', soul ? '#c8fff2' : '#ff7a58'); sp.hi.removeAttribute('stroke');
          sp.hi.setAttribute('d', skillRibbonD(jSampler, 0.06, 0.78, function (uu) { return Math.max(0.1, R * 0.02 * (1 - uu)); }, null, 12));
          sp.hi.setAttribute('opacity', skillSnap(jOp * 0.62));
        }
        for (var wi = 0; wi < wisps.length; wi++) {
          var wd = wispData[wi], wu = skillUnit(age / 580);
          if (wu <= 0 || wu >= 1) { wisps[wi].setAttribute('opacity', '0'); continue; }
          var ox0 = c.x + wd.ox;
          var smp = function (s) { return { x: ox0 + Math.sin(s * 5.5 - age * 0.016 + wd.ph) * 18 * s, y: c.y + 12 - s * wd.h * (0.35 + 0.65 * skillOut(wu)), ux: 0, uy: -1 }; };
          wisps[wi].setAttribute('d', skillRibbonD(smp, 0, 1, function (t) { return Math.max(0.1, R * 0.085 * (1 - t) * Math.sin(Math.PI * (0.14 + t * 0.84))); }, null, 16));
          wisps[wi].setAttribute('opacity', skillSnap(Math.min(1, age / 45) * Math.sin(Math.PI * wu) * 0.92));
        }
        stain.setAttribute('opacity', skillSnap(Math.min(1, age / 90) * Math.max(0, 1 - age / 700) * 0.9));
        gpool.setAttribute('opacity', skillSnap(Math.min(1, age / 40) * Math.pow(1 - skillUnit(age / 560), 1.4)));
        if (age > total * 0.6) root.setAttribute('data-stage', 'cooling');
      }, function () { skillCleanRoot(root); resolve(true); });
    });
  }

  /* 多段斩击后续段：与第 1 刀不同角度/高度的完整小爆发第二击（刀带 + 小切口 + 火星） */
  function playSlashEcho(card, els, optsOrAllowed) {
    var norm = skillNormOpts(optsOrAllowed);
    var extraOk = norm.allowedExtra;
    var arr = Array.isArray(els) ? els.filter(Boolean).slice(0, 3) : (els ? [els] : []);
    if (!arr.length || !skillEntryAllowed()) return Promise.resolve(false);
    var slash = skillSlashOf(card) || { id: (card && card.id) || 'slash', palette: 'molten', variant: 'crescent', arcMul: 1 };
    var palKey = slash.palette || 'molten', pal = skillGetPalette(palKey);
    var svg = skillEnsureDefs();
    if (!svg) return Promise.resolve(false);
    var isLite = skillAnimLite();
    var root = skillBeginRoot('sx-skill-echo skill-fx-echo', slash.id || card.id || '', 'light', palKey, 'slash-echo', 'echo');
    root.setAttribute('data-stage', 'echo');
    root.setAttribute('data-count', String(arr.length));
    var defs = skillPrivateDefs();
    var oG = skillRGrad(defs, [['0', pal.deep, 0], ['.25', pal.deep, '.78'], ['.65', pal.mid, '.95'], ['1', pal.hot, 1]]);
    var mG = skillRGrad(defs, [['0', pal.mid, 0], ['.35', pal.mid, '.8'], ['1', pal.hot, 1]]);
    var cG = skillRGrad(defs, [['0', pal.core, 0], ['.45', pal.core, '.92'], ['1', pal.hot, 1]]);

    var perTarget = [];
    var rootHtml = '';
    arr.forEach(function (el, gi) {
      /* 交叉刀用互补对角，重劈/斜月用镜像斜切并错位，避免叠成一团 */
      var mirror = slash.variant !== 'cross';
      var beta = slash.variant === 'cross' ? 0.72 : (slash.variant === 'cleave' ? 1.06 : 0.84);
      var cDef = { id: slash.id, variant: slash.variant === 'z-flash' ? 'z-flash' : (slash.variant === 'execute' ? 'execute' : (slash.variant === 'pierce' ? 'pierce' : 'crescent')), arcMul: (slash.arcMul || 1) * 0.86, beta: beta, hitS: 0.56, mirror: mirror };
      var arc = skillSlashCurve(cDef, el, null, svg, { cyOff: (gi % 2 ? -10 : 12) });
      var foot = skillFootPoint(el, svg);
      var gid = 'echoG' + gi;
      rootHtml += '<g class="sx-echo-target" data-idx="' + gi + '">' +
        '<g transform="translate(' + skillSnap(arc.c.x) + ' ' + skillSnap(arc.c.y) + ')">' +
          '<ellipse class="sx-echo-bloom" cx="0" cy="0" rx="' + skillSnap(arc.R * 0.7) + '" ry="' + skillSnap(arc.R * 0.5) + '" fill="url(#sg-' + palKey + '-glow)" opacity="0"/>' +
          '<g transform="rotate(' + skillSnap(arc.angleDeg) + ')"><path class="sx-echo-cut" d="" fill="' + pal.hot + '" opacity="0"/></g>' +
        '</g>' +
        '<g class="sx-echo-blade">' +
          '<path class="sx-echo-crim" d="" fill="' + pal.deep + '" opacity="0.4"/>' +
          '<path class="sx-echo-outer" d="" fill="url(#' + oG.id + ')"/>' +
          '<path class="sx-echo-mid" d="" fill="url(#' + mG.id + ')"/>' +
          '<path class="sx-echo-core sx-echo-blade-core" d="" fill="url(#' + cG.id + ')"/>' +
          '<path class="sx-echo-white" d="" fill="' + pal.hot + '" opacity="0.92"/>' +
        '</g>' +
        '<g class="sx-echo-sparks" transform="translate(' + skillSnap(arc.c.x) + ' ' + skillSnap(arc.c.y - arc.R * 0.02) + ')"></g>' +
        '</g>';
      void gid; void foot;
      perTarget.push(arc);
    });
    root.innerHTML = rootHtml;
    skillAttachDefs(root, defs);
    var groups = Array.prototype.slice.call(root.querySelectorAll('.sx-echo-target'));
    var fields = [];
    perTarget.forEach(function (arc, gi) {
      var sp = skillBurstSparks({ cx: 0, cy: 0, count: isLite ? 6 : 12, seed: skillMakeSeed('echo' + gi) + gi, angle: arc.cutAngle, spread: Math.PI * 1.3, speedMin: 150, speedMax: 440, bornAt: 54, lifeMin: 200, lifeMax: 420, floor: 1e6, bounce: 0, sizeMin: 1.4, sizeMax: 2.4, colors: [pal.hot, pal.core] });
      fields.push(new SkillParticleField(groups[gi].querySelector('.sx-echo-sparks'), sp, palKey));
    });

    var strikeDur = 66;
    return new Promise(function (resolve) {
      skillFxClock(420, skillLiveAllowed(root, extraOk, null), function (age) {
        groups.forEach(function (g, gi) {
          var arc = perTarget[gi], delay = gi * 28;
          var a = age - delay;
          var crim = g.querySelector('.sx-echo-crim'), outer = g.querySelector('.sx-echo-outer'), mid = g.querySelector('.sx-echo-mid'), core = g.querySelector('.sx-echo-core'), white = g.querySelector('.sx-echo-white');
          var nn = { crim: crim, glow: null, outer: outer, mid: mid, core: core, white: white, edge: null };
          if (a < 0) { outer.setAttribute('opacity', '0'); mid.setAttribute('opacity', '0'); core.setAttribute('opacity', '0'); crim.setAttribute('opacity', '0'); white.setAttribute('opacity', '0'); return; }
          var headS, tailS, fade = 1;
          if (a < strikeDur) {
            var u = skillUnit(a / strikeDur);
            headS = Math.max(0.06, u * arc.hitS); tailS = Math.max(0, headS - 0.62);
          } else {
            var wAge = a - strikeDur;
            headS = Math.min(1, arc.hitS + (1 - arc.hitS) * skillOut(Math.min(1, wAge / 44)));
            tailS = Math.min(headS - 0.006, skillOut(Math.min(1, wAge / 62)));
            fade = Math.exp(-wAge / 56);
            if (fade < 0.02) { outer.setAttribute('opacity', '0'); mid.setAttribute('opacity', '0'); core.setAttribute('opacity', '0'); crim.setAttribute('opacity', '0'); }
          }
          var hidden = fade < 0.02;
          skillRenderBladeShapes(nn, arc, tailS, headS, fade, { isWake: a >= strikeDur, wBack: 0.062, wMid: 0.038, wCore: 0.018, wHot: 0.008, glowOp: 0 });
          if (hidden) { outer.setAttribute('opacity', '0'); mid.setAttribute('opacity', '0'); core.setAttribute('opacity', '0'); white.setAttribute('opacity', '0'); } else { white.setAttribute('opacity', skillSnap(0.92 * fade)); }
          var uC = skillUnit(a / 190);
          var cutL = arc.R * 0.85 * (0.7 + 0.4 * skillOut(uC));
          g.querySelector('.sx-echo-cut').setAttribute('d', 'M' + skillSnap(-cutL / 2) + ',0 Q0,-3 ' + skillSnap(cutL / 2) + ',0 Q0,3 ' + skillSnap(-cutL / 2) + ',0 Z');
          g.querySelector('.sx-echo-cut').setAttribute('opacity', skillSnap(a < 0 ? 0 : Math.max(0, 1 - uC)));
          g.querySelector('.sx-echo-bloom').setAttribute('opacity', skillSnap(a < 50 ? 0 : Math.max(0, 1 - (a - 50) / 190) * 0.6));
          fields[gi].paint(a);
        });
      }, function () { skillCleanRoot(root); resolve(true); });
    });
  }

/* ==================== 9.5 批次B：AOE 2 张 + 防护 12 张（黑曜熔铸·体积流体，v3.5） ==================== */
  /* 批次B通用小工具：确定性微尘场、二次贝塞尔采样器、锥刺新月路径 */
  function skillBMotes(host, count, seed, make) {
    var out = [];
    for (var i = 0; i < count; i++) {
      var cfg = make(i, skillHash01(seed, i, 21), skillHash01(seed, i, 22));
      var c = document.createElementNS(SVG_NS, 'circle');
      c.setAttribute('r', (cfg.r || 2).toFixed(2));
      c.setAttribute('fill', cfg.col || '#fff6d6');
      c.setAttribute('opacity', '0');
      host.appendChild(c);
      out.push({ el: c, cfg: cfg });
    }
    return out;
  }
  function skillBPaintMotes(list, age, mul) {
    for (var i = 0; i < list.length; i++) {
      var it = list[i], cfg = it.cfg, el = it.el, t = age - (cfg.delay || 0), life = cfg.life || 600;
      if (t < 0 || t > life) { el.setAttribute('opacity', '0'); continue; }
      var u = t / life, ts = t / 1000;
      var sw = (cfg.sway == null ? 7 : cfg.sway) * (mul == null ? 1 : mul);
      el.setAttribute('cx', skillSnap(cfg.x + (cfg.vx || 0) * ts + Math.sin(t * 0.006 + i * 1.9) * sw));
      el.setAttribute('cy', skillSnap(cfg.y + (cfg.vy || 0) * ts));
      el.setAttribute('opacity', skillSnap((cfg.op == null ? 0.85 : cfg.op) * Math.sin(Math.PI * Math.min(1, u * 1.04)) * (1 - u * 0.18)));
    }
  }
  function skillBQuadSmp(p0, c, p1) {
    return function (u) {
      var v = 1 - u;
      return { x: v * v * p0.x + 2 * v * u * c.x + u * u * p1.x, y: v * v * p0.y + 2 * v * u * c.y + u * u * p1.y };
    };
  }
  function skillBThornD(bx, by, tx, ty, w, bend) {
    var dx = tx - bx, dy = ty - by, len = Math.hypot(dx, dy) || 1;
    var nx = -dy / len, ny = dx / len;
    var mx = bx + dx * 0.46 + nx * (bend || 0), my = by + dy * 0.46 + ny * (bend || 0);
    return 'M' + skillSnap(bx + nx * w) + ',' + skillSnap(by + ny * w) +
      'Q' + skillSnap(mx + nx * w * 0.36) + ',' + skillSnap(my + ny * w * 0.36) + ' ' + skillSnap(tx) + ',' + skillSnap(ty) +
      'Q' + skillSnap(mx - nx * w * 0.36) + ',' + skillSnap(my - ny * w * 0.36) + ' ' + skillSnap(bx - nx * w) + ',' + skillSnap(by - ny * w) + 'Z';
  }
  function skillBBladeD(len, w) {
    /* 新月气刃（局部坐标：刃身沿 +x，刃背向 -y 鼓出，两端收尖） */
    return 'M' + skillSnap(-len / 2) + ',0' +
      'Q0,' + skillSnap(-w) + ' ' + skillSnap(len / 2) + ',0' +
      'Q0,' + skillSnap(w * 0.24) + ' ' + skillSnap(-len / 2) + ',0Z';
  }
  function skillBWardGeom(targetEl) {
    var svg = skillEnsureDefs();
    if (!svg) return null;
    var box = targetEl.getBoundingClientRect();
    var foot = skillFootPoint(targetEl, svg);
    var stageH = skillStageHeight(svg);
    var S = skillClamp(stageH * 0.079, 62, 92);
    return { svg: svg, box: box, foot: foot, stageH: stageH, S: S, cx: box.left + box.width * 0.63, cy: box.top + box.height * 0.53, fx: foot.x, fy: foot.y - 8 };
  }
  function skillBWardPal(wdef) {
    return { pk: wdef.palette || 'obsidian', pal: skillGetPalette(wdef.palette || 'obsidian'), acc: skillGetPalette(wdef.accent || 'gold') };
  }

/* ---------- 9.5.0 v3.5 批次B二次重做公共件：同源三角剖分切面 + 原生火舌 + 体积图集 + 多层切口 ---------- */
  /* ==================== 9.5.v2 批次B同源体积光效公共件（对齐余烬飞弹与已拍板样板） ==================== */
  /* 设计要点：
     1) 火焰主体复用原生 #emberFlameLobe 放射火舌簇 + fireBurst 体积图集（批次 A / 破釜沉舟同源参数）；
     2) 异色火焰用 cy=66%, r=68% 径向色温渐变（与 emberLobeFire 同构），尖端保形、边缘羽化、中心白炽；
     3) 器物主体（盾/甲/岩/冠/印）用 voronoi 多边形内扇形三角剖分 + 法线光照（黑曜壁垒同源），配细金包边、三层铆钉、徽记与斜向扫光；
     4) 脚下必有精细法阵 / 三层发光透视裂缝 / 三层发光地面波环，辅以黑底亮边碎晶与物理火星。 */
  function skillU2(v, d) { return skillUnit((v - d) / 60); }

  function skillVRad(defs, stops, cx, cy, r) {
    var id = 'svr' + (++skillGradSeq);
    var g = document.createElementNS(SVG_NS, 'radialGradient');
    g.setAttribute('id', id);
    if (cx != null) g.setAttribute('cx', cx);
    if (cy != null) g.setAttribute('cy', cy);
    if (r != null) g.setAttribute('r', r);
    g.innerHTML = stops.map(function (s) {
      return '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"' + (s[2] != null ? ' stop-opacity="' + s[2] + '"' : '') + '/>';
    }).join('');
    defs.appendChild(g);
    return id;
  }
  function skillVLin(defs, x1, y1, x2, y2, stops, userSpace) {
    var id = 'svl' + (++skillGradSeq);
    var g = document.createElementNS(SVG_NS, 'linearGradient');
    g.setAttribute('id', id);
    if (userSpace) {
      g.setAttribute('gradientUnits', 'userSpaceOnUse');
      g.setAttribute('x1', skillSnap(x1)); g.setAttribute('y1', skillSnap(y1));
      g.setAttribute('x2', skillSnap(x2)); g.setAttribute('y2', skillSnap(y2));
    } else {
      g.setAttribute('x1', x1); g.setAttribute('y1', y1); g.setAttribute('x2', x2); g.setAttribute('y2', y2);
    }
    g.innerHTML = stops.map(function (s) {
      return '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"' + (s[2] != null ? ' stop-opacity="' + s[2] + '"' : '') + '/>';
    }).join('');
    defs.appendChild(g);
    return id;
  }
  /* 色板 -> (图集键, 染色 LUT) */
  var SKILL_V_LUT_MAP = {
    molten: ['fireBurst', ''], ember: ['fireBurst', ''], scarlet: ['fireBurst', ''], hexgold: ['fireBurst', ''], oath: ['fireBurst', ''], gold: ['fireBurst', ''],
    crimson: ['blood', ''], blood: ['blood', ''],
    silver: ['arcane', 'sxLutArcane'], frost: ['arcane', 'sxLutArcane'], abyss: ['arcane', 'sxLutArcane'],
    tide: ['arcane', 'sxLutSoul'], soul: ['soul', ''],
    verdant: ['arcane', 'sxLutVerdant'], venom: ['arcane', 'sxLutVerdant'],
    obsidian: ['arcane', 'sxLutVoid'], violet: ['arcane', 'sxLutVoid']
  };
  function skillVAtlasConf(palKey) {
    var c = SKILL_V_LUT_MAP[palKey];
    return c ? { key: c[0], lut: c[1] } : { key: 'fireBurst', lut: '' };
  }

  /* 色温火舌工厂：暖色直接原生 #emberFlameLobe；异色用 emberLobeFire 同构径向渐变 */
  function skillVFlameMaker(defs, palKey) {
    var warm = ['molten', 'ember', 'crimson', 'blood', 'scarlet', 'hexgold', 'oath', 'gold'].indexOf(palKey) >= 0;
    var pal = skillGetPalette(palKey), og = '', cg = '';
    if (!warm) {
      og = skillVRad(defs, [['0', pal.hot, '.98'], ['.30', pal.core, '.94'], ['.62', pal.mid, '.86'], ['.88', pal.deep, '.42'], ['1', pal.deep, '0']], '50%', '66%', '68%');
      cg = skillVRad(defs, [['0', '#ffffff', '1'], ['.45', pal.hot, '.92'], ['.85', pal.core, '.25'], ['1', pal.core, '0']], '50%', '70%', '60%');
    }
    return function (parent, hot) {
      return warm ? skillMakeFlameNode(parent, hot !== false) : skillMakeTintedFlameNode(parent, og, cg);
    };
  }

  /* 单个可控图集团：外层 <g> 负责漂移，内层 atlas.setFrame 负责帧/缩放/自转 */
  function skillVAtlasMake(parent, palKey, x, y, size, rot, extraClass, forceKey, forceLut) {
    skillEnsureDefs();
    var conf = skillVAtlasConf(palKey);
    var akey = forceKey || conf.key, lut = forceLut != null ? forceLut : conf.lut;
    var a = SKILL_ATLASES[akey] || SKILL_ATLASES.fireBurst;
    /* 图集放在 root 私有 defs 的 <pattern> 中切帧，场景内用单格尺寸 <rect> 填充：
       既保留体积爆燃图集画质与 LUT 染色，又使元素 bbox 严格等于单格爆团（杜绝未裁剪整图 image 误判遮挡 UI）；
       且随 root 一起移除，零全局 defs 泄漏 */
    var hostRoot = parent;
    while (hostRoot.parentNode && hostRoot.parentNode !== document.getElementById('projectileFxSvg')) hostRoot = hostRoot.parentNode;
    var rootDefs = hostRoot.__svAtlasDefs;
    if (!rootDefs) {
      rootDefs = document.createElementNS(SVG_NS, 'defs');
      hostRoot.insertBefore(rootDefs, hostRoot.firstChild);
      hostRoot.__svAtlasDefs = rootDefs;
    }
    var pid = 'svap' + (++skillGradSeq);
    var pat = document.createElementNS(SVG_NS, 'pattern');
    pat.setAttribute('id', pid);
    pat.setAttribute('patternUnits', 'userSpaceOnUse');
    pat.setAttribute('patternContentUnits', 'userSpaceOnUse');
    pat.setAttribute('x', skillSnap(-size / 2)); pat.setAttribute('y', skillSnap(-size / 2));
    pat.setAttribute('width', skillSnap(size)); pat.setAttribute('height', skillSnap(size));
    var img = document.createElementNS(SVG_NS, 'image');
    img.setAttribute('href', a.src);
    img.setAttribute('width', skillSnap(size * a.cols)); img.setAttribute('height', skillSnap(size * a.rows));
    img.setAttribute('preserveAspectRatio', 'none');
    if (lut) img.setAttribute('filter', 'url(#' + lut + ')');
    pat.appendChild(img);
    rootDefs.appendChild(pat);

    var wrap = document.createElementNS(SVG_NS, 'g');
    wrap.setAttribute('class', 'sx-atlas sv-atlas-wrap' + (extraClass ? ' ' + extraClass : ''));
    wrap.setAttribute('data-sprite', akey);
    wrap.setAttribute('data-atlas', akey);
    wrap.setAttribute('overflow', 'hidden');
    wrap.setAttribute('pointer-events', 'none');
    var maskGradId = 'svgm' + (++skillGradSeq);
    var mg = document.createElementNS(SVG_NS, 'radialGradient');
    mg.setAttribute('id', maskGradId);
    mg.innerHTML = '<stop offset="0" stop-color="#ffffff" stop-opacity="1"/><stop offset=".52" stop-color="#ffffff" stop-opacity="1"/><stop offset=".76" stop-color="#ffffff" stop-opacity=".62"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/>';
    rootDefs.appendChild(mg);
    var mid = 'svam' + (++skillGradSeq);
    var mask = document.createElementNS(SVG_NS, 'mask');
    mask.setAttribute('id', mid);
    mask.setAttribute('maskUnits', 'userSpaceOnUse');
    mask.setAttribute('x', skillSnap(-size)); mask.setAttribute('y', skillSnap(-size));
    mask.setAttribute('width', skillSnap(size * 2)); mask.setAttribute('height', skillSnap(size * 2));
    var mrect = document.createElementNS(SVG_NS, 'rect');
    mrect.setAttribute('x', skillSnap(-size / 2)); mrect.setAttribute('y', skillSnap(-size / 2));
    mrect.setAttribute('width', skillSnap(size)); mrect.setAttribute('height', skillSnap(size));
    mrect.setAttribute('fill', 'url(#' + maskGradId + ')');
    mask.appendChild(mrect);
    rootDefs.appendChild(mask);
    var rect = document.createElementNS(SVG_NS, 'rect');
    rect.setAttribute('x', skillSnap(-size / 2)); rect.setAttribute('y', skillSnap(-size / 2));
    rect.setAttribute('width', skillSnap(size)); rect.setAttribute('height', skillSnap(size));
    rect.setAttribute('fill', 'url(#' + pid + ')');
    rect.setAttribute('mask', 'url(#' + mid + ')');
    rect.setAttribute('opacity', '0');
    wrap.appendChild(rect);
    wrap.setAttribute('transform', 'translate(' + skillSnap(x || 0) + ' ' + skillSnap(y || 0) + ') rotate(' + skillSnap(rot || 0) + ')');
    parent.appendChild(wrap);
    return {
      el: wrap, img: img, rect: rect, spec: a,
      setFrame: function (frameIdx, scaleMul, op, rotDeg) {
        this.paint(frameIdx, scaleMul, op, rotDeg, 0, 0);
      },
      paint: function (frame, sc, op, rotDeg, dx, dy) {
        var f = skillClamp(Math.round(frame || 0), 0, a.frames - 1);
        var col = f % a.cols, row = Math.floor(f / a.cols);
        img.setAttribute('x', skillSnap(-col * size));
        img.setAttribute('y', skillSnap(-row * size));
        rect.setAttribute('opacity', skillSnap(skillUnit(op == null ? 1 : op)));
        wrap.setAttribute('transform', 'translate(' + skillSnap((x || 0) + (dx || 0)) + ' ' + skillSnap((y || 0) + (dy || 0)) + ') rotate(' + skillSnap(rotDeg == null ? (rot || 0) : rotDeg) + ') scale(' + skillSnap(sc == null ? 1 : sc) + ')');
      }
    };
  }
  /* 余烬飞弹 / 批次A 同源物理粒子组（黑底亮边碎晶 + 拉伸火星 + 上升光尘） */
  function skillVParticleBurst(parent, palKey, seed, o) {
    o = o || {};
    var pal = skillGetPalette(palKey);
    var host = document.createElementNS(SVG_NS, 'g');
    host.setAttribute('class', 'sv-particles');
    if (o.tx != null) host.setAttribute('transform', 'translate(' + skillSnap(o.tx) + ' ' + skillSnap(o.ty) + ')');
    parent.appendChild(host);
    var lifeMul = o.lifeMul || 1, spMul = o.speedMul || 1;
    var a0 = o.angle != null ? o.angle : -Math.PI / 2, spread = o.spread != null ? o.spread : Math.PI * 2;
    var floor = o.floor != null ? o.floor : Infinity;
    var shardItems = [], i, nShard = o.shards != null ? o.shards : (skillAnimLite() ? 8 : 16);
    for (i = 0; i < nShard; i++) {
      var side = i % 2 ? 1 : -1;
      var sp = (120 + skillHash01(seed, i, 80) * 290) * spMul;
      var dirA = a0 + side * (0.25 + skillHash01(seed, i, 81) * (spread * 0.5));
      shardItems.push({
        kind: 'shard', x: (skillHash01(seed, i, 82) - 0.5) * (o.jitter || 22), y: (skillHash01(seed, i, 83) - 0.5) * (o.jitter || 20),
        vx: Math.cos(dirA) * sp, vy: Math.sin(dirA) * sp - (o.lift || 95),
        g: o.g != null ? o.g : 1250, drag: 0.35, floor: floor, bounce: 0.28,
        life: (560 + skillHash01(seed, i, 84) * 420) * lifeMul, bornAt: (o.bornAt || 0) + skillHash01(seed, i, 85) * (o.bornSpread || 26),
        r: (3.8 + skillHash01(seed, i, 86) * 5.2) * (o.chipScale || 1), sw: 1.4,
        fill: i % 3 === 0 ? pal.mid : (o.darkFill || '#211225'), stroke: pal.core,
        spin: (skillHash01(seed, i, 87) - 0.5) * 820, d: 'M-5,0 L-1.5,-5 L6,-1 L2,5Z'
      });
    }
    var sparkItems = skillBurstSparks({
      cx: 0, cy: 0, count: o.sparks != null ? o.sparks : (skillAnimLite() ? 14 : 32), seed: seed + 3,
      angle: a0, spread: spread, speedMin: 170 * spMul, speedMax: 620 * spMul, g: o.g != null ? o.g : 1200, drag: 0.5,
      lifeMin: 400 * lifeMul, lifeMax: 880 * lifeMul, sizeMin: 1.4, sizeMax: 3.1,
      colors: [pal.hot, pal.core, o.sparkAccent || pal.mid], delaySpread: o.sparkSpread || 40, bornAt: o.bornAt || 0, floor: floor, bounce: 0.3
    });
    var moteItems = [], nMote = o.motes != null ? o.motes : 14;
    for (i = 0; i < nMote; i++) {
      moteItems.push({
        kind: 'mote', x: (skillHash01(seed, i, 51) - 0.5) * (o.jitter || 60), y: (skillHash01(seed, i, 52) - 0.5) * (o.jitterY || 36),
        vx: (skillHash01(seed, i, 53) - 0.5) * 42 + (o.windX || 0), vy: -(38 + skillHash01(seed, i, 54) * 85), g: -10, drag: 0.45,
        life: (620 + skillHash01(seed, i, 55) * 380) * lifeMul, bornAt: (o.bornAt || 0) + skillHash01(seed, i, 56) * (o.moteSpread || 160),
        r: 1.4 + skillHash01(seed, i, 57) * 1.7, color: i % 3 ? pal.core : pal.hot
      });
    }
    var f1 = new SkillParticleField(host, shardItems, palKey);
    var f2 = new SkillParticleField(host, sparkItems, palKey);
    var f3 = new SkillParticleField(host, moteItems, palKey);
    return {
      paint: function (age) { f1.paint(age); f2.paint(age); f3.paint(age); }
    };
  }

  /* 透镜切口形（批次A同源）与星芒 */
  function skillVLensD(len, w) {
    var L = len / 2;
    return 'M' + skillSnap(-L) + ',0 Q' + skillSnap(-L * 0.32) + ',' + skillSnap(-w * 1.18) + ' ' + skillSnap(L * 0.18) + ',' + skillSnap(-w) + ' Q' + skillSnap(L * 0.62) + ',' + skillSnap(-w * 0.5) + ' ' + skillSnap(L) + ',0 Q' + skillSnap(L * 0.5) + ',' + skillSnap(w * 0.5) + ' ' + skillSnap(-L * 0.15) + ',' + skillSnap(w * 0.88) + ' Q' + skillSnap(-L * 0.55) + ',' + skillSnap(w * 0.65) + ' ' + skillSnap(-L) + ',0 Z';
  }
  function skillVStarD(len, w) {
    return 'M' + skillSnap(-len) + ',0 L0,' + skillSnap(-w) + ' L' + skillSnap(len) + ',0 L0,' + skillSnap(w) + ' Z';
  }

  /* 破釜沉舟 / 批次A 同源爆裂内核（图集 + 放射火舌 + 白炽透镜切口 + 黑底亮边碎晶 + 地面裂缝波环） */
  function skillVBurstKernel(parent, defs, o) {
    o = o || {};
    var pk = o.palKey || 'molten', pal = skillGetPalette(pk), acc = skillGetPalette(o.accentKey || 'gold');
    var size = o.size || 220, sn = skillSnap, seed = o.seed || 7;
    var g = document.createElementNS(SVG_NS, 'g');
    g.setAttribute('class', 'skill-v-burst' + (o.className ? ' ' + o.className : ''));
    parent.appendChild(g);
    var floorY = Math.min(o.floorY != null ? o.floorY : (o.y + size * 0.46), 644);
    var lgG = skillRGrad(defs, [['0', pal.deep, 1], ['.35', pal.mid, 1], ['.65', pal.core, 1], ['1', pal.hot, 1]]);
    var fissD = skillRadialCracks(seed, o.cracks != null ? o.cracks : 7, size * 0.14, size * 0.66, 2, 5);

    var groundHtml = '<ellipse class="sv-b-gpool" cx="' + sn(o.x) + '" cy="' + sn(floorY) + '" rx="' + sn(size * 0.78) + '" ry="' + sn(size * 0.085) + '" fill="url(#sg-' + pk + '-pool)" opacity="0"/>' +
      '<ellipse class="sv-b-soot" cx="' + sn(o.x) + '" cy="' + sn(floorY + 2) + '" rx="' + sn(size * 0.62) + '" ry="' + sn(size * 0.06) + '" fill="url(#sg-' + pk + '-soot)" opacity="0"/>' +
      '<g transform="translate(' + sn(o.x) + ' ' + sn(floorY) + ') scale(1,0.15)">' +
        '<path class="sv-b-fg1 sx-ns" d="' + fissD + '" fill="none" stroke="' + pal.deep + '" stroke-width="12" stroke-linecap="round" opacity="0"/>' +
        '<path class="sv-b-fg2 sx-ns" d="' + fissD + '" fill="none" stroke="' + pal.mid + '" stroke-width="5" stroke-linecap="round" opacity="0"/>' +
        '<path class="sv-b-fg3 sx-ns" d="' + fissD + '" fill="none" stroke="' + pal.hot + '" stroke-width="2" stroke-linecap="round" opacity="0"/>' +
      '</g>' +
      '<g transform="translate(' + sn(o.x) + ' ' + sn(floorY) + ') scale(1,0.15)">' +
        '<ellipse class="sv-b-ew1 sx-ns" cx="0" cy="0" rx="10" ry="10" fill="none" stroke="' + pal.core + '" stroke-width="2.4" opacity="0"/>' +
        '<ellipse class="sv-b-ew2 sx-ns" cx="0" cy="0" rx="10" ry="10" fill="none" stroke="' + pal.hot + '" stroke-width="1.6" opacity="0"/>' +
      '</g>';
    g.innerHTML = groundHtml +
      '<g class="sv-b-core" transform="translate(' + sn(o.x) + ' ' + sn(o.y) + ')">' +
        '<ellipse class="sv-b-bloom" cx="0" cy="0" rx="' + sn(size * 0.56) + '" ry="' + sn(size * 0.44) + '" fill="url(#sg-' + pk + '-glow)" opacity="0"/>' +
        '<g class="sv-b-lobes"></g>' +
        '<g class="sv-b-cut" transform="rotate(' + sn(o.cutAngle == null ? -30 : o.cutAngle) + ')">' +
          '<path class="sv-b-lens-out" d="" fill="' + pal.mid + '" opacity="0"/>' +
          '<path class="sv-b-lens" d="" fill="url(#' + lgG.id + ')" opacity="0"/>' +
          '<path class="sv-b-dark" d="" fill="#18040b" opacity="0"/>' +
          '<path class="sv-b-coreline" d="" fill="#fff6d8" opacity="0"/>' +
          '<path class="sv-b-rims" d="" fill="none" stroke="' + pal.core + '" stroke-width="2.2" stroke-linecap="round" opacity="0"/>' +
        '</g>' +
      '</g>';
    var coreG = g.querySelector('.sv-b-core');
    var lobeG = g.querySelector('.sv-b-lobes');
    /* 图集放在火舌之下、光晕之上：把 atlas 插到 lobeG 前面 */
    var atWrap = document.createElementNS(SVG_NS, 'g');
    coreG.insertBefore(atWrap, lobeG);
    var aConf = skillVAtlasConf(pk);
    var akey = o.atlasKey || aConf.key, lut = o.lut != null ? o.lut : aConf.lut;
    var atlasWrap = skillVAtlasMake(atWrap, pk, 0, -size * 0.06, size, o.rot0 || 0, o.atlasClass || '', akey, lut);

    var makeF = skillVFlameMaker(defs, pk);
    var lobes = [], lobeData = [];
    var lobeCount = o.lobes != null ? o.lobes : (skillAnimLite() ? 6 : 10);
    for (var i = 0; i < lobeCount; i++) {
      var la = (i + 0.22 * Math.sin(i * 2.4)) * Math.PI * 2 / lobeCount + 0.2;
      var reach = size * (0.17 + 0.035 * (i % 4)), ox = Math.cos(la) * reach, oy = Math.sin(la) * 0.78 * reach - size * 0.05;
      lobes.push(makeF(lobeG, i % 3 === 0));
      lobeData.push({
        x: 0, y: 0, ox: ox, oy: oy, vx: ox * 1.15, vy: oy * 0.95 - size * 0.12,
        r: size * (0.11 + 0.016 * (i % 5)), grow: 42, born: (i % 4) * 7, life: 300 + (i % 5) * 22,
        ph: i * 2.4, sway: 6, stretch: 1.22, rot: Math.atan2(ox, -oy) * 180 / Math.PI, rotAmp: 10, op: 0.92
      });
    }
    var floorRel = floorY - o.y;
    var pHost = document.createElementNS(SVG_NS, 'g');
    coreG.appendChild(pHost);
    var part = skillVParticleBurst(pHost, pk, seed + 11, {
      shards: o.shards, sparks: o.sparks, motes: o.motes, angle: o.partAngle != null ? o.partAngle : -0.6,
      spread: o.partSpread != null ? o.partSpread : Math.PI * 1.8, floor: floorRel, bornAt: 0, sparkAccent: acc.core
    });

    var elB = {
      gpool: g.querySelector('.sv-b-gpool'), soot: g.querySelector('.sv-b-soot'),
      fg1: g.querySelector('.sv-b-fg1'), fg2: g.querySelector('.sv-b-fg2'), fg3: g.querySelector('.sv-b-fg3'),
      ew1: g.querySelector('.sv-b-ew1'), ew2: g.querySelector('.sv-b-ew2'),
      bloom: g.querySelector('.sv-b-bloom'),
      lensOut: g.querySelector('.sv-b-lens-out'), lens: g.querySelector('.sv-b-lens'),
      dark: g.querySelector('.sv-b-dark'), coreLine: g.querySelector('.sv-b-coreline'), rims: g.querySelector('.sv-b-rims')
    };
    var cutOn = o.cutAngle != null, life = o.life || 680;
    return {
      el: g,
      paint: function (age) {
        var la = age - (o.bornAt || 0);
        if (la < 0 || la > life) {
          if (g.getAttribute('opacity') !== '0') {
            g.setAttribute('opacity', '0');
            atlasWrap.paint(0, 1, 0);
          }
          return;
        }
        g.setAttribute('opacity', '1');
        var au = skillUnit(la / 450), baseOp = 0.96;
        var opB = la < 200 ? baseOp : baseOp * Math.max(0, 1 - (la - 200) / 280);
        atlasWrap.paint(Math.min(24, Math.floor(la * 25 / 450)), 0.92 + 0.26 * skillOut(au), opB, (o.rot0 || 0) + la * 0.03);
        for (var li = 0; li < lobes.length; li++) skillPaintFlameLobe(lobes[li], lobeData[li], la);
        var fIn = skillOut(skillUnit(la / 70)) * (1 - 0.55 * skillUnit((la - 140) / 380));
        var fgOp = skillUnit(la / 40) * Math.max(0, 1 - la / (life * 0.85));
        elB.fg1.setAttribute('opacity', sn(fgOp * 0.65 * fIn));
        elB.fg2.setAttribute('opacity', sn(fgOp * 0.9 * fIn));
        elB.fg3.setAttribute('opacity', sn(fgOp * fIn));
        elB.gpool.setAttribute('opacity', sn((0.42 + 0.5 * fgOp) * Math.min(1, 0.55 + la / 40)));
        elB.soot.setAttribute('opacity', sn(fgOp * 0.7));
        var wu1 = skillUnit(la / 360), wu2 = skillUnit((la - 45) / 380);
        var r1 = size * (0.18 + 0.42 * skillOut(wu1)), r2 = size * (0.18 + 0.55 * skillOut(wu2));
        elB.ew1.setAttribute('rx', sn(r1)); elB.ew1.setAttribute('ry', sn(r1));
        elB.ew1.setAttribute('opacity', sn(wu1 < 1 ? Math.pow(1 - wu1, 1.3) * 0.85 : 0));
        elB.ew2.setAttribute('rx', sn(r2)); elB.ew2.setAttribute('ry', sn(r2));
        elB.ew2.setAttribute('opacity', sn(wu2 > 0 && wu2 < 1 ? Math.pow(1 - wu2, 1.4) * 0.8 : 0));
        if (cutOn) {
          var openU = skillUnit(la / 55), closeU = skillUnit((la - 85) / 320);
          var w = size * 0.048 * skillOut(openU) * (1 - 0.8 * skillOut(closeU));
          var len = size * 0.92 * (1 + 0.26 * skillOut(openU));
          elB.lensOut.setAttribute('d', skillVLensD(len * 1.06, Math.max(0.4, w * 2.8)));
          elB.lens.setAttribute('d', skillVLensD(len, Math.max(0.4, w * 1.25)));
          elB.dark.setAttribute('d', skillVLensD(len * 0.86, Math.max(0.2, w * 0.5)));
          elB.coreLine.setAttribute('d', skillVLensD(len * 0.9, Math.max(0.2, w * 0.26)));
          var Lh = len * 0.5, wR = w * 1.25;
          elB.rims.setAttribute('d', 'M' + sn(-Lh) + ',0 Q' + sn(-Lh * 0.32) + ',' + sn(-wR * 1.18) + ' ' + sn(Lh * 0.18) + ',' + sn(-wR) + ' Q' + sn(Lh * 0.62) + ',' + sn(-wR * 0.5) + ' ' + sn(Lh) + ',0 M' + sn(-Lh) + ',0 Q' + sn(-Lh * 0.55) + ',' + sn(wR * 0.65) + ' ' + sn(-Lh * 0.15) + ',' + sn(wR * 0.88) + ' Q' + sn(Lh * 0.5) + ',' + sn(wR * 0.5) + ' ' + sn(Lh) + ',0');
          var cOp = Math.max(0, 1 - la / 380) * Math.min(1, la / 18 + 0.25);
          elB.lensOut.setAttribute('opacity', sn(cOp * 0.42));
          elB.lens.setAttribute('opacity', sn(cOp * 0.95));
          elB.dark.setAttribute('opacity', sn(Math.max(0, 1 - la / 210) * 0.9));
          elB.coreLine.setAttribute('opacity', sn(Math.max(0, 1 - la / 190)));
          elB.rims.setAttribute('opacity', sn(Math.max(0, 1 - la / 220) * 0.85));
          elB.bloom.setAttribute('opacity', sn(Math.max(0, 1 - la / 280) * 0.6 * skillFlashScale()));
        } else {
          elB.lensOut.setAttribute('opacity', '0'); elB.lens.setAttribute('opacity', '0');
          elB.dark.setAttribute('opacity', '0'); elB.coreLine.setAttribute('opacity', '0'); elB.rims.setAttribute('opacity', '0');
          elB.bloom.setAttribute('opacity', sn(Math.max(0, 1 - la / 380) * 0.55));
        }
        part.paint(la);
      }
    };
  }

  /* 黑曜壁垒同源：voronoi 晶面扇形三角剖分 + 法线光照（深色暗面 -> 中调 -> 亮高光） */
  function skillVFacetCells(outline, seeds, cols) {
    var cells = skillVoronoiCells(outline, seeds);
    return cells.map(function (cell) {
      var pts = cell.poly.map(function (p) { return p[0].toFixed(3) + ',' + p[1].toFixed(3); }).join(' ');
      var tris = '', hiEdges = '', seamsD = '';
      for (var k = 0; k < cell.poly.length; k++) {
        var A = cell.poly[k], B = cell.poly[(k + 1) % cell.poly.length];
        var mx = (A[0] + B[0]) / 2 - cell.c[0], my = (A[1] + B[1]) / 2 - cell.c[1];
        var ml = Math.hypot(mx, my) || 1; mx /= ml; my /= ml;
        var lit = mx * (-0.5) + my * (-0.86), tLit = (lit + 1) / 2;
        var col = tLit <= 0.78 ? skillMixHex(cols.cDark, cols.cMid, Math.pow(tLit / 0.78, 1.2)) : skillMixHex(cols.cMid, cols.cSpec, (tLit - 0.78) / 0.22);
        var ix = cell.c[0] + (k % 2 ? 0.014 : -0.014), iy = cell.c[1] + (k % 3 - 1) * 0.012;
        tris += '<polygon points="' + ix.toFixed(3) + ',' + iy.toFixed(3) + ' ' + A[0].toFixed(3) + ',' + A[1].toFixed(3) + ' ' + B[0].toFixed(3) + ',' + B[1].toFixed(3) + '" fill="' + col + '"/>';
        if (lit > 0.38) hiEdges += 'M' + A[0].toFixed(3) + ',' + A[1].toFixed(3) + 'L' + B[0].toFixed(3) + ',' + B[1].toFixed(3);
        seamsD += 'M' + A[0].toFixed(3) + ',' + A[1].toFixed(3) + 'L' + B[0].toFixed(3) + ',' + B[1].toFixed(3);
      }
      return { pts: pts, tris: tris, hiEdges: hiEdges, seamsD: seamsD, c: cell.c, poly: cell.poly };
    });
  }
  function skillVRivetsHtml(pts, r, rimCol) {
    return pts.map(function (p) {
      return '<circle cx="' + p[0].toFixed(3) + '" cy="' + p[1].toFixed(3) + '" r="' + r + '" fill="#2b1808"/>' +
        '<circle cx="' + p[0].toFixed(3) + '" cy="' + p[1].toFixed(3) + '" r="' + (r * 0.68).toFixed(3) + '" fill="' + rimCol + '"/>' +
        '<circle cx="' + (p[0] - r * 0.2).toFixed(3) + '" cy="' + (p[1] - r * 0.2).toFixed(3) + '" r="' + (r * 0.26).toFixed(3) + '" fill="#fff8e8"/>';
    }).join('');
  }
  /* 三层发光描边 path（外晕/中色/亮芯），用于熔岩缝、电弧、水纹 */
  function skillVGlowStroke(cls, d, palKey, wMul, extraOp) {
    var pal = skillGetPalette(palKey), m = wMul || 1;
    return '<path class="' + cls + '1 sx-ns" d="' + d + '" fill="none" stroke="' + pal.deep + '" stroke-width="' + (8 * m).toFixed(2) + '" stroke-linecap="round" stroke-linejoin="round" opacity="0"/>' +
      '<path class="' + cls + '2 sx-ns" d="' + d + '" fill="none" stroke="' + pal.mid + '" stroke-width="' + (3.6 * m).toFixed(2) + '" stroke-linecap="round" stroke-linejoin="round" opacity="0"/>' +
      '<path class="' + cls + '3 sx-ns" d="' + d + '" fill="none" stroke="' + pal.hot + '" stroke-width="' + (1.5 * m).toFixed(2) + '" stroke-linecap="round" stroke-linejoin="round" opacity="0"/>';
  }

  /* 多面体立体锥刺 HTML（3 个侧面分别受光，非平面三角）：根在 (bx,by)，尖在 (tx,ty)，宽 w */
  function skillVSpike3DHtml(bx, by, tx, ty, w, cols) {
    var dx = tx - bx, dy = ty - by, L = Math.hypot(dx, dy) || 1;
    var nx = -dy / L, ny = dx / L;
    var lx = bx - dx * 0.18, ly = by - dy * 0.18; /* 底面中心略内缩，呈立体棱锥 */
    var pL = [bx + nx * w, by + ny * w], pR = [bx - nx * w, by - ny * w], pC = [lx, ly], tip = [tx, ty];
    function tri(a, b, c, f) { return '<polygon points="' + a[0].toFixed(1) + ',' + a[1].toFixed(1) + ' ' + b[0].toFixed(1) + ',' + b[1].toFixed(1) + ' ' + c[0].toFixed(1) + ',' + c[1].toFixed(1) + '" fill="' + f + '"/>'; }
    return tri(pL, tip, pC, cols.cMid) + tri(pR, pC, tip, cols.cDark) + tri(pL, pC, pR, cols.cMid) +
      '<path d="M' + pL[0].toFixed(1) + ',' + pL[1].toFixed(1) + 'L' + tx.toFixed(1) + ',' + ty.toFixed(1) + '" stroke="' + cols.cSpec + '" stroke-width="1.2" stroke-opacity=".65" fill="none" stroke-linecap="round"/>';
  }

  /* 火焰前锋锯齿浪形（非平滑绸带：上下缘带多个内凹火舌尖峰） */
  function skillVFlameFrontD(xFront, topY, botY, tailLen, amp, phase) {
    var n = 8, i, u, x, y, tipX, tipY, d = '';
    for (i = 0; i <= n; i++) {
      u = i / n;
      y = botY - (botY - topY) * u;
      var wave = Math.sin(u * Math.PI) * amp + Math.sin(u * 9 + phase) * amp * 0.32 + Math.sin(u * 17 - phase * 1.3) * amp * 0.14;
      x = xFront + wave + u * tailLen * 0.42;
      if (i === 0) d = 'M' + skillSnap(x - tailLen) + ',' + skillSnap(botY) + 'L' + skillSnap(x) + ',' + skillSnap(y);
      else d += 'Q' + skillSnap(x - amp * 0.55) + ',' + skillSnap(y - (botY - topY) / n * 0.45) + ' ' + skillSnap(x + amp * 0.28) + ',' + skillSnap(y);
    }
    var back = [];
    for (i = n; i >= 0; i--) {
      u = i / n;
      y = botY - (botY - topY) * u;
      x = xFront - tailLen * (0.55 + 0.45 * (1 - u)) + Math.sin(u * 7 + phase * 0.8) * amp * 0.22;
      back.push([x, y]);
    }
    for (i = 0; i < back.length; i++) d += 'L' + skillSnap(back[i][0]) + ',' + skillSnap(back[i][1]);
    return d + 'Z';
  }

  /* 火柱形 path（底宽顶尖、两侧内凹火瓣曲线）：class 加在最外层主柱 path 上 */
  function skillVFlamePillarD(cx, baseY, topY, halfW, phase) {
    var h = Math.max(8, baseY - topY), n = 5, d = 'M' + skillSnap(cx - halfW) + ',' + skillSnap(baseY);
    for (var i = 1; i <= n; i++) {
      var u = i / n, y = baseY - h * u;
      var w = halfW * Math.pow(1 - u, 0.82) * (0.86 + 0.24 * Math.sin(u * 8 + phase)) + (i === n ? 0 : 0);
      var sway = Math.sin(phase + u * 2.6) * halfW * 0.42 * u;
      var nx = cx + sway + (i % 2 ? w : w * 0.62);
      var py = baseY - h * (u - 0.5 / n);
      d += 'Q' + skillSnap(cx + sway + w * 1.32) + ',' + skillSnap(py) + ' ' + skillSnap(nx) + ',' + skillSnap(y);
    }
    for (var j = n - 1; j >= 1; j--) {
      var u2 = j / n, y2 = baseY - h * u2;
      var w2 = halfW * Math.pow(1 - u2, 0.82) * (0.86 + 0.24 * Math.cos(u2 * 7 + phase));
      var sway2 = Math.sin(phase + u2 * 2.6) * halfW * 0.42 * u2;
      var nx2 = cx + sway2 - (j % 2 ? w2 : w2 * 0.62);
      var py2 = baseY - h * (u2 + 0.5 / n);
      d += 'Q' + skillSnap(cx + sway2 - w2 * 1.32) + ',' + skillSnap(py2) + ' ' + skillSnap(nx2) + ',' + skillSnap(y2);
    }
    return d + 'Z';
  }

  /* 地面法阵 + 光池组件（黑曜壁垒同源 skillSigilMarkup，sx-ns 保证透视缩放不压线宽） */
  function skillVFloorSigil(parent, fx, fy, palKey, col, R, opts) {
    opts = opts || {};
    var sn = skillSnap;
    var wrap = document.createElementNS(SVG_NS, 'g');
    wrap.setAttribute('class', 'sv-floor-sigil');
    wrap.innerHTML =
      '<ellipse class="sv-fs-soot" cx="0" cy="2" rx="' + sn(R * 1.25) + '" ry="' + sn(R * 0.16) + '" fill="url(#sg-' + palKey + '-soot)" opacity="0"/>' +
      '<ellipse class="sv-fs-pool" cx="0" cy="0" rx="' + sn(R * 1.35) + '" ry="' + sn(R * 0.19) + '" fill="url(#sg-' + palKey + '-pool)" opacity="0"/>' +
      '<g class="sv-fs-g"><g class="sv-fs-s1">' + skillSigilMarkup({ arcs: opts.arcs || 8, starN: opts.starN || 0, petals: opts.petals || 8, rDots: opts.rDots || 16, color: col, strokeWidth: 2.0, opacity: 0.92 }) + '</g>' +
      '<g class="sv-fs-s2">' + skillSigilMarkup({ arcs: 12, starN: 8, petals: 0, rDots: 24, color: col, strokeWidth: 1.4, opacity: 0.7 }) + '</g></g>';
    wrap.setAttribute('transform', 'translate(' + sn(fx) + ' ' + sn(fy) + ')');
    parent.appendChild(wrap);
    var fsG = wrap.querySelector('.sv-fs-g'), s1 = wrap.querySelector('.sv-fs-s1'), s2 = wrap.querySelector('.sv-fs-s2');
    var pool = wrap.querySelector('.sv-fs-pool'), soot = wrap.querySelector('.sv-fs-soot');
    return {
      el: wrap,
      paint: function (age, fade) {
        var inU = skillOut(skillUnit(age / 130));
        var op = (0.32 + 0.68 * inU) * (fade == null ? 1 : fade);
        var Rr = R * (0.82 + 0.18 * inU);
        pool.setAttribute('opacity', sn(op * 0.95));
        soot.setAttribute('opacity', sn(op * 0.65));
        fsG.setAttribute('transform', 'scale(' + sn(Rr) + ' ' + sn(Rr * 0.18) + ')');
        fsG.setAttribute('opacity', sn(op));
        s1.setAttribute('transform', 'rotate(' + sn(age * 0.018) + ')');
        s2.setAttribute('transform', 'scale(0.74) rotate(' + sn(-age * 0.032) + ')');
      }
    };
  }

  /* 防护牌通用运行骨架：统一根属性、法阵光池、stage 机、自清理与 Promise */
  /* ==================== 9.5.6 批次 B 第三轮美术精修公共工具（像素级体积工艺） ==================== */
  /* 火舌朝向铁律：rotate(tilt) 前火尖朝 -y（-90°），旋转 tilt 后方向角 = -90° + tilt（屏幕坐标 y 向下） */
  function skillVDirRot(dirDeg, extraDeg) { return dirDeg + 90 + (extraDeg || 0); }

  /* 三面立体锥刺：局部 (0,0) 为刺根，尖端 (0,-len)，像素尺寸创建；带背光暗面/中调棱面/高光棱面与刺根箍 */
  function skillVSpike3Make(parent, len, hw, cD, cM, cS, ferruleCol) {
    var g = document.createElementNS(SVG_NS, 'g');
    g.setAttribute('opacity', '0');
    var yA = hw * 0.30, yB = hw * 0.62, yC = -hw * 0.26;
    var dL = 'M' + skillSnap(-hw) + ',' + skillSnap(yA) + ' L0,' + skillSnap(yB) + ' L0,' + skillSnap(-len) + ' Z';
    var dM = 'M' + skillSnap(-hw) + ',' + skillSnap(yA) + ' L' + skillSnap(-hw * 0.36) + ',' + skillSnap(hw * 0.05) + ' L0,' + skillSnap(-len) + ' Z';
    var dR = 'M0,' + skillSnap(yB) + ' L' + skillSnap(hw) + ',' + skillSnap(yC) + ' L0,' + skillSnap(-len) + ' Z';
    g.innerHTML =
      '<polygon points="0,' + skillSnap(yB) + ' ' + skillSnap(-hw) + ',' + skillSnap(yA) + ' 0,' + skillSnap(-len) + '" fill="' + cM + '"/>' +
      '<path d="' + dM + '" fill="' + cS + '"/>' +
      '<path d="' + dR + '" fill="' + cD + '"/>' +
      '<path d="M0,' + skillSnap(yB) + ' L0,' + skillSnap(-len) + '" fill="none" stroke="' + cS + '" stroke-width="0.9" stroke-opacity="0.75"/>' +
      (ferruleCol ? '<ellipse cx="0" cy="' + skillSnap(hw * 0.28) + '" rx="' + skillSnap(hw * 1.18) + '" ry="' + skillSnap(hw * 0.4) + '" fill="' + ferruleCol + '" stroke="' + cD + '" stroke-width="1"/>' : '');
    parent.appendChild(g);
    return {
      el: g,
      set: function (x, y, dirDeg, sc, op) {
        var s = sc == null ? 1 : sc;
        g.setAttribute('transform', 'translate(' + skillSnap(x) + ' ' + skillSnap(y) + ') rotate(' + skillSnap(skillVDirRot(dirDeg, 0)) + ') scale(' + skillSnap(s) + ')');
        g.setAttribute('opacity', skillSnap(skillUnit(op == null ? 1 : op)));
      }
    };
  }

  /* Catmull-Rom 平滑曲线（转三次贝塞尔，圆润不折线） */
  function skillVSmoothD(pts) {
    if (!pts || pts.length < 2) return '';
    var d = 'M' + skillSnap(pts[0][0]) + ',' + skillSnap(pts[0][1]);
    for (var i = 0; i < pts.length - 1; i++) {
      var p0 = pts[i > 0 ? i - 1 : 0], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2 < pts.length ? i + 2 : pts.length - 1];
      var c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
      var c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
      d += ' C' + skillSnap(c1x) + ',' + skillSnap(c1y) + ' ' + skillSnap(c2x) + ',' + skillSnap(c2y) + ' ' + skillSnap(p2[0]) + ',' + skillSnap(p2[1]);
    }
    return d;
  }

  /* 圆柱体积藤条：外层暗树皮轮廓 + 主色藤身 + 偏上偏移高光脊，支持 dashoffset 真实生长与按长度采样 */
  function skillVVineCraft(parent, pts, w, cols) {
    var c = cols || {};
    var g = document.createElementNS(SVG_NS, 'g');
    g.setAttribute('opacity', '0');
    var d = skillVSmoothD(pts);
    var pUnder = document.createElementNS(SVG_NS, 'path');
    pUnder.setAttribute('d', d); pUnder.setAttribute('fill', 'none');
    pUnder.setAttribute('stroke', c.bark || '#0b1d11'); pUnder.setAttribute('stroke-width', skillSnap(w * 1.38));
    pUnder.setAttribute('stroke-linecap', 'round'); pUnder.setAttribute('stroke-linejoin', 'round');
    var pBody = document.createElementNS(SVG_NS, 'path');
    pBody.setAttribute('d', d); pBody.setAttribute('fill', 'none');
    pBody.setAttribute('stroke', c.body || '#2c6e41'); pBody.setAttribute('stroke-width', skillSnap(w));
    pBody.setAttribute('stroke-linecap', 'round'); pBody.setAttribute('stroke-linejoin', 'round');
    var hiWrap = document.createElementNS(SVG_NS, 'g');
    hiWrap.setAttribute('transform', 'translate(' + skillSnap(-w * 0.22) + ' ' + skillSnap(-w * 0.2) + ')');
    var pHi = document.createElementNS(SVG_NS, 'path');
    pHi.setAttribute('d', d); pHi.setAttribute('fill', 'none');
    pHi.setAttribute('stroke', c.hi || '#9bf7bd'); pHi.setAttribute('stroke-width', skillSnap(w * 0.19));
    pHi.setAttribute('stroke-linecap', 'round');
    hiWrap.appendChild(pHi);
    g.appendChild(pUnder); g.appendChild(pBody); g.appendChild(hiWrap);
    parent.appendChild(g);
    var L = 10;
    try { L = Math.max(10, pBody.getTotalLength()); } catch (e) {}
    return {
      el: g, path: pBody, len: L, pts: pts,
      sample: function (u) {
        var lu = skillClamp(u, 0, 1) * L;
        var p = pBody.getPointAtLength(lu), p2 = pBody.getPointAtLength(skillClamp(lu + 2, 0, L));
        var p0 = pBody.getPointAtLength(skillClamp(lu - 2, 0, L));
        var dx = (p2.x - p0.x), dy = (p2.y - p0.y);
        return { x: p.x, y: p.y, deg: Math.atan2(dy, dx) * 180 / Math.PI };
      },
      paint: function (grow, op) {
        var gu = skillUnit(grow);
        if (gu <= 0.001 || op <= 0.002) { g.setAttribute('opacity', '0'); return; }
        g.setAttribute('opacity', skillSnap(skillUnit(op)));
        var dl = (L * gu).toFixed(1) + ' ' + (L + 30).toFixed(1);
        pUnder.setAttribute('stroke-dasharray', dl); pBody.setAttribute('stroke-dasharray', dl); pHi.setAttribute('stroke-dasharray', dl);
      }
    };
  }

  /* 藤刺与叶饰：沿真实藤路径点法线生长，玫瑰刺用三面锥刺，叶片用双曲梭形带叶脉 */
  function skillVVineAdornCraft(parent, vines, opts) {
    opts = opts || {};
    var items = [], seed = opts.seed || 31, i = 0;
    var perVine = opts.perVine || 9;
    var leafG = opts.leafG || '';
    vines.forEach(function (v, vi) {
      for (var k = 1; k <= perVine; k++) {
        var u = (k - 0.3) / (perVine + 0.4);
        var s = v.sample(u);
        var side = ((k + vi) % 2 === 0 ? 1 : -1);
        var isLeaf = (k % 3 === 1);
        var g = document.createElementNS(SVG_NS, 'g');
        g.setAttribute('opacity', '0');
        var len, hw;
        if (isLeaf) {
          len = (opts.leafLen || 24) * (0.85 + 0.3 * skillHash01(seed, i, 3));
          var lw = len * 0.34, lEdge = opts.leafEdge || '#0c321b';
          g.innerHTML =
            '<path d="M0,0 Q' + skillSnap(len * 0.38) + ',' + skillSnap(-lw) + ' ' + skillSnap(len) + ',0 L0,0 Z" fill="' + (opts.leafHot || '#62e898') + '"/>' +
            '<path d="M0,0 L' + skillSnap(len) + ',0 Q' + skillSnap(len * 0.42) + ',' + skillSnap(lw) + ' 0,0 Z" fill="' + (opts.leafFill || '#2ba85c') + '"/>' +
            '<path d="M0,0 Q' + skillSnap(len * 0.38) + ',' + skillSnap(-lw) + ' ' + skillSnap(len) + ',0 Q' + skillSnap(len * 0.42) + ',' + skillSnap(lw) + ' 0,0 Z" fill="none" stroke="' + lEdge + '" stroke-width="1.25"/>' +
            '<path d="M1,0 L' + skillSnap(len * 0.86) + ',0" stroke="' + (opts.leafVein || '#d2ffe0') + '" stroke-width="1.2" stroke-opacity="0.9" fill="none"/>';
          parent.appendChild(g);
          items.push({ el: g, v: v, u: u, s: s, kind: 'leaf', dirDeg: s.deg + side * (58 + 16 * skillHash01(seed, i, 4)), len: len, ph: i * 1.7 });
        } else {
          hw = 4.6;
          len = (opts.thornLen || 19) * (0.85 + 0.35 * skillHash01(seed, i, 5));
          var sp = skillVSpike3Make(g, len, hw, opts.thornD || '#0f3a20', opts.thornM || '#2fa85c', opts.thornS || '#b6ffd0', null);
          sp.el.setAttribute('opacity', '1');
          parent.appendChild(g);
          items.push({ el: g, inner: sp.el, v: v, u: u, s: s, kind: 'thorn', dirDeg: s.deg + side * 62, len: len });
        }
        i++;
      }
    });
    return {
      paint: function (grow, fade, age) {
        for (var j = 0; j < items.length; j++) {
          var it = items[j];
          var local = skillUnit((grow - it.u * 0.85) / 0.2) * fade;
          if (local <= 0.01) { it.el.setAttribute('opacity', '0'); continue; }
          var sc = skillOutBack(local, 1.6);
          var p = it.v.sample(it.u);
          var sway = it.kind === 'leaf' ? Math.sin(age * 0.006 + it.ph) * 6 : 0;
          it.el.setAttribute('transform', 'translate(' + skillSnap(p.x) + ' ' + skillSnap(p.y) + ') rotate(' + skillSnap(skillVDirRot(it.dirDeg, sway)) + ') scale(' + skillSnap(sc * (it.kind === 'leaf' ? 1 : 1)) + ')');
          it.el.setAttribute('opacity', skillSnap(skillUnit(local * 1.15)));
        }
      }
    };
  }

  /* 循环燃烧火簇：共享火根、定向喷射不横躺、修长拉尖火苗、纯 age 无状态循环 */
  function skillVFlameTuftCraft(parent, defs, palKey, x, y, sizePx, count, seed, baseDirDeg, spreadDeg) {
    var makeF = skillVFlameMaker(defs, palKey);
    var list = [], n = count || 8;
    for (var i = 0; i < n; i++) {
      var h1 = skillHash01(seed, i, 1), h2 = skillHash01(seed, i, 2), h3 = skillHash01(seed, i, 3);
      var offDeg = (h1 - 0.5) * (spreadDeg || 40);
      var cyc = 470 + h2 * 260;
      list.push({
        node: makeF(parent, i % 3 !== 0), off: h3 * cyc, cyc: cyc,
        ox: (h1 - 0.5) * sizePx * 0.42, oy: (h2 - 0.5) * sizePx * 0.12,
        tilt: skillVDirRot(baseDirDeg == null ? -90 : baseDirDeg, offDeg),
        r: sizePx * (0.26 + 0.13 * h3), stretch: 1.85 + h1 * 0.35, rise: sizePx * (0.95 + h2 * 0.55), ph: i * 2.1
      });
    }
    return {
      paint: function (age, fade) {
        var appear = skillUnit(age / 70);
        for (var i = 0; i < list.length; i++) {
          var f = list[i], t = ((age + f.off) % f.cyc) / f.cyc;
          var env = Math.pow(Math.sin(Math.PI * t), 0.75);
          var dist = t * f.rise;
          var tx = x + f.ox * (1 - t * 0.35) + Math.cos((f.tilt - 90) * Math.PI / 180) * dist;
          var ty = y + f.oy + Math.sin((f.tilt - 90) * Math.PI / 180) * dist;
          var rot = (f.tilt - skillVDirRot(baseDirDeg == null ? -90 : baseDirDeg, 0)) + Math.sin(t * 5 + f.ph) * 7;
          var r = f.r * (0.62 + 0.48 * Math.sin(Math.PI * Math.min(1, t * 1.1))) * (1 - t * 0.3);
          f.node.setAttribute('transform', 'translate(' + skillSnap(tx) + ' ' + skillSnap(ty) + ') rotate(' + skillSnap(rot) + ') scale(' + skillSnap(r) + ' ' + skillSnap(r * f.stretch) + ')');
          f.node.setAttribute('opacity', skillSnap(skillUnit(env * appear * (fade == null ? 1 : fade) * 0.95)));
        }
      }
    };
  }

  /* 柔光顶细光束（局部坐标：底边在 y=0 宽 w，尖端在 y=-len） */
  function skillVSoftBeamD(len, w) {
    return 'M' + skillSnap(-w) + ',0 Q' + skillSnap(-w * 0.42) + ',' + skillSnap(-len * 0.55) + ' 0,' + skillSnap(-len) + ' Q' + skillSnap(w * 0.42) + ',' + skillSnap(-len * 0.55) + ' ' + skillSnap(w) + ',0 Z';
  }

  /* 哥特尖拱曲线采样（两弧尖拱：起脚 (-hw, 0)，拱尖 (0, -h)，左右脚 (hw, 0)，局部坐标） */
  function skillVGothicArchPts(hw, h, springH, steps) {
    var pts = [], n = steps || 12;
    var ySpr = -springH;
    for (var i = 0; i <= n; i++) {
      var t = i / n, a = Math.PI - t * Math.PI * 0.5;
      var r = hw / Math.max(0.001, Math.cos(Math.PI * 0.25));
      var x0 = hw, y0 = ySpr;
      var cx = hw - hw * 0.18, cy = ySpr - (Math.abs(h) - springH) * 0.42;
      var u = 1 - t;
      var bx = u * u * x0 + 2 * u * t * cx + t * t * 0;
      var by = u * u * y0 + 2 * u * t * cy + t * t * (-h);
      pts.push([bx, by]);
    }
    for (var j = n - 1; j >= 0; j--) pts.push([-pts[j][0], pts[j][1]]);
    return pts;
  }

  /* 不规则翻涌火帘轮廓（局部坐标：底宽 w、高 h、顶 peaks 个尖火峰，底 y=0） */
  function skillVFlameCurtainD(w, h, peaks, ph) {
    var hw = w / 2, d = 'M' + skillSnap(-hw * 0.86) + ',0 L' + skillSnap(-hw) + ',' + skillSnap(-h * 0.16);
    var n = peaks || 9;
    for (var i = 0; i <= n; i++) {
      var u = i / n;
      var x = -hw + u * w;
      var edgeTaper = Math.sin(Math.PI * (0.08 + u * 0.84));
      var peakH = h * (0.58 + 0.38 * edgeTaper) * (0.84 + 0.22 * Math.sin(i * 2.7 + (ph || 0) * 0.06));
      var y = -peakH;
      if (i === 0) y = -h * 0.42; else if (i === n) y = -h * 0.46;
      var valleyX = x - (w / n) * 0.46, valleyY = y + h * 0.24;
      d += ' Q' + skillSnap(valleyX) + ',' + skillSnap(valleyY) + ' ' + skillSnap(x) + ',' + skillSnap(y);
    }
    d += ' L' + skillSnap(hw) + ',' + skillSnap(-h * 0.16) + ' L' + skillSnap(hw * 0.86) + ',0 Q0,' + skillSnap(h * 0.05) + ' ' + skillSnap(-hw * 0.86) + ',0 Z';
    return d;
  }

  /* 新哥特尖拱金肋：像素坐标生成镂空多层尖拱（外切面柱节 + 金描边 + 内嵌宝石珠，拱内镂空） */
  function skillVGothicRibCraft(parent, cx, baseY, hw, h, springH, cols) {
    var g = document.createElementNS(SVG_NS, 'g');
    parent.appendChild(g);
    var ptsL = skillVGothicArchPts(hw, h, springH, 12);
    var dFull = skillVSmoothD(ptsL);
    g.innerHTML =
      '<g transform="translate(' + skillSnap(cx) + ' ' + skillSnap(baseY) + ')">' +
      '<path class="sv-gr-glow" d="' + dFull + '" fill="none" stroke="' + (cols.glow || '#65f5a5') + '" stroke-width="28" stroke-opacity="0.13" stroke-linecap="round"/>' +
      '<path class="sv-gr-outer" d="' + dFull + '" fill="none" stroke="' + (cols.outer || '#4a3110') + '" stroke-width="17" stroke-linecap="round"/>' +
      '<path class="sv-gr-mid" d="' + dFull + '" fill="none" stroke="' + (cols.mid || '#e6ba4e') + '" stroke-width="11.5" stroke-linecap="round"/>' +
      '<path class="sv-gr-in" d="' + dFull + '" fill="none" stroke="' + (cols.hi || '#fff6ce') + '" stroke-width="2.8" stroke-linecap="round"/></g>';
    /* 拱肋节段铆珠与宝石节点 */
    var studs = [];
    for (var i = 1; i < ptsL.length - 1; i += 2) {
      var p = ptsL[i];
      var c = document.createElementNS(SVG_NS, 'circle');
      c.setAttribute('cx', skillSnap(cx + p[0])); c.setAttribute('cy', skillSnap(baseY + p[1]));
      c.setAttribute('r', i % 4 === 1 ? '3.6' : '2.4');
      c.setAttribute('fill', i % 4 === 1 ? (cols.gem || '#7dffbe') : (cols.hi || '#f6d98a'));
      c.setAttribute('stroke', cols.outer || '#162218'); c.setAttribute('stroke-width', '1.1');
      g.appendChild(c); studs.push(c);
    }
    var fullD = dFull;
    var pMain = g.querySelector('.sv-gr-mid');
    var L = 100;
    try { L = pMain.getTotalLength(); } catch (e) {}
    var paths = [g.querySelector('.sv-gr-outer'), pMain, g.querySelector('.sv-gr-in'), g.querySelector('.sv-gr-glow')];
    return {
      el: g,
      paint: function (grow, fade) {
        var gu = skillUnit(grow);
        g.setAttribute('opacity', skillSnap(fade));
        var dl = (L * gu).toFixed(1) + ' ' + (L + 40).toFixed(1);
        for (var k = 0; k < paths.length; k++) paths[k].setAttribute('stroke-dasharray', dl);
        for (var s = 0; s < studs.length; s++) {
          var so = skillUnit((gu - (s + 1) / (studs.length + 1) * 0.85) / 0.18);
          studs[s].setAttribute('opacity', skillSnap(so * fade));
        }
      }
    };
  }


  /* 流线型火丝簇：宽火根横向铺开 + 小火舌半径 + 高拉伸修长火丝 + 大速度向上喷射，绝不挤成圆胖灯泡 */
/* 余烬飞弹式星芒体积火团：原生径向火舌瓣（非贴纸，每瓣独立旋转+径向位移+非等比scale） */
function skillVStarCore(parent, defs, o) {
  var sn = skillSnap;
  o = o || {};
  var pk = o.palKey || 'ember', size = o.size || 150, delay = o.delay || 0, seed = o.seed || 17;
  var wrap = document.createElementNS(SVG_NS, 'g');
  wrap.setAttribute('class', 'sv-star-core');
  wrap.setAttribute('transform', 'translate(' + sn(o.x || 0) + ' ' + sn(o.y || 0) + ')');
  wrap.setAttribute('opacity', '0');
  parent.appendChild(wrap);

  /* 拍板同源体积火焰图集（含官方 LUT 与碎晶/火星粒子） */
  var kOpt = {
    x: 0, y: 0, floorY: size * 0.36, palKey: pk, size: size, lobes: 1,
    seed: seed, life: 1000000, cracks: 0,
    shards: o.shards != null ? o.shards : 7, sparks: o.sparks != null ? o.sparks : 4, motes: o.motes != null ? o.motes : 8,
    partAngle: -1.25, partSpread: 2.3
  };
  if (o.cutAngle != null) kOpt.cutAngle = o.cutAngle;
  var kern = skillVBurstKernel(wrap, defs, kOpt);
  /* 去掉 kernel 自带的圆胖火舌组与地面波环/火池（防护火焰自配修长尖舌，浮空火不接地环） */
  var lobeLayerOld = kern.el.querySelector('.sv-b-lobes');
  if (lobeLayerOld) lobeLayerOld.parentNode.removeChild(lobeLayerOld);
  var remSel = '.sv-b-bloom, .sv-b-ew1, .sv-b-ew2, .sv-b-fg1, .sv-b-fg2, .sv-b-fg3';
  if (o.noPool !== false) remSel += ', .sv-b-gpool, .sv-b-soot';
  Array.prototype.slice.call(kern.el.querySelectorAll(remSel)).forEach(function (el) {
    if (el.parentNode) el.parentNode.removeChild(el);
  });

  /* 修长拉尖升腾火舌层（扇形上喷 + 侧面舔火轮廓，长宽比≈1.85，绝不糊圆饼） */
  var lobeG = document.createElementNS(SVG_NS, 'g');
  wrap.appendChild(lobeG);
  var makeF = skillVFlameMaker(defs, pk);
  var lobeCount = o.lobes || 20, lobes = [];
  for (var i = 0; i < lobeCount; i++) {
    var h1 = skillHash01(seed, i, 1), h2 = skillHash01(seed, i, 2), h3 = skillHash01(seed, i, 3);
    var outer = i % 4 === 0;
    var angDeg = -90 + (h1 - 0.5) * (outer ? 128 : 78);
    var rad0 = size * (outer ? 0.13 : 0.06) + h2 * size * 0.06;
    var ox = Math.cos(angDeg * Math.PI / 180) * rad0, oy = Math.sin(angDeg * Math.PI / 180) * rad0 * 0.9 - size * 0.03;
    var nd = makeF(lobeG, i % 3 === 0);
    nd.setAttribute('opacity', '0');
    lobes.push({
      nd: nd, ox: ox, oy: oy,
      r: size * (0.03 + 0.026 * h3) * (outer ? 1.12 : 1),
      stretch: 1.85 + 0.3 * h1,
      rot: Math.atan2(ox, -oy) * 180 / Math.PI * 0.85 - 13.5,
      rise: size * (0.13 + 0.12 * h2) * (outer ? 1.18 : 1),
      cyc: 360 + h3 * 200, off: h1 * 540, ph: h3 * 6.28
    });
  }

  var baseV = o.winBase != null ? o.winBase : 116, ampV = o.winAmp != null ? o.winAmp : 26;
  return {
    g: wrap,
    paint: function (age, fade) {
      var local = age - delay;
      if (local < 0 || fade <= 0) { wrap.setAttribute('opacity', '0'); return; }
      var ap = skillUnit(local / 110), op = ap * fade;
      kern.paint(baseV + ampV * Math.sin(local * 0.0085 + seed));
      wrap.setAttribute('opacity', sn(op));
      var breath = 1 + 0.07 * Math.sin(local * 0.012 + seed);
      for (var k = 0; k < lobes.length; k++) {
        var L = lobes[k], u = ((local + L.off) % L.cyc) / L.cyc;
        var env = Math.pow(Math.sin(Math.PI * u), 0.72);
        var dx = Math.cos((L.rot - 90) * Math.PI / 180) * 0, dist = u * L.rise;
        var radR = L.rot * Math.PI / 180;
        var vx = Math.sin(radR), vy = -Math.cos(radR);
        var lx = L.ox * breath + vx * dist + 4 * Math.sin(local * 0.013 + L.ph) * u;
        var ly = L.oy * breath + vy * dist;
        var rr = L.r * (1 - u * 0.42) * (0.65 + 0.35 * ap);
        L.nd.setAttribute('transform', 'translate(' + sn(lx) + ' ' + sn(ly) + ') rotate(' + sn(L.rot + 10 * Math.sin(local * 0.015 + L.ph) * u) + ') scale(' + sn(rr) + ' ' + sn(rr * L.stretch) + ')');
        L.nd.setAttribute('opacity', sn(op * env * 0.92));
      }
    }
  };
}

  function skillVStreamFlames(parent, defs, palKey, x, y, widthPx, heightPx, count, seed, baseDirDeg, spreadDeg, sizeK) {
    var makeF = skillVFlameMaker(defs, palKey);
    var n = count || 20, list = [];
    var bd = baseDirDeg == null ? -90 : baseDirDeg, sk = sizeK || 1;
    for (var i = 0; i < n; i++) {
      var h1 = skillHash01(seed, i, 1), h2 = skillHash01(seed, i, 2), h3 = skillHash01(seed, i, 3), h4 = skillHash01(seed, i, 4);
      var life = 370 + h2 * 150, cyc = life + 70;
      var ox = ((i + 0.15 + 0.7 * h1) / n - 0.5) * widthPx;
      var offDeg = (h3 - 0.5) * (spreadDeg || 30);
      var lifeS = life / 1000;
      var cfg = {
        x: x, y: y, ox: ox, oy: (h4 - 0.5) * 8,
        vx: Math.cos(bd * Math.PI / 180) * 50 + (h1 - 0.5) * 22,
        vy: -heightPx * (1.05 + 0.45 * h4) / lifeS,
        r: (6.2 + 5.8 * h3) * sk, grow: 55, born: 0, life: life,
        ph: i * 1.9, sway: 5, stretch: 2.05 + 0.6 * h2,
        rot: skillVDirRot(bd, offDeg), rotAmp: 7, op: 0.88
      };
      list.push({ node: makeF(parent, i % 3 !== 0), cfg: cfg, cyc: cyc, off: h4 * cyc });
    }
    return {
      paint: function (age, fade) {
        var appear = skillUnit(age / 80), fOp = (fade == null ? 1 : fade) * appear;
        for (var i = 0; i < list.length; i++) {
          var it = list[i];
          skillPaintFlameLobe(it.node, it.cfg, (age + it.off) % it.cyc);
          it.node.setAttribute('opacity', skillSnap(Number(it.node.getAttribute('opacity') || 0) * fOp));
        }
      }
    };
  }

  /* 新月火浪弧：沿弧形中心线生成两端尖的火浪带（替代水平底边梯形火幕） */
  function skillVCrescentFlameD(x0, y0, x1, y1, liftH, halfW, waveAmp, ph) {
    var mx = (x0 + x1) * 0.5, my = (y0 + y1) * 0.5 - liftH;
    var smp = function (u) {
      var a = (1 - u) * (1 - u), b = 2 * (1 - u) * u, c = u * u;
      var px = a * x0 + b * mx + c * x1, py = a * y0 + b * my + c * y1;
      py += Math.sin(u * 9.5 + ph) * waveAmp * Math.sin(Math.PI * u);
      return { x: px, y: py };
    };
    return skillRibbonD(smp, 0, 1, function (u) {
      var taper = Math.pow(Math.sin(Math.PI * u), 1.2);
      return halfW * taper * (0.8 + 0.2 * Math.sin(u * 14 + ph * 1.7));
    }, null, 34);
  }

  function skillVWardRun(o) {
    if (!skillEntryAllowed()) return Promise.resolve(false);
    var g = skillBWardGeom(o.targetEl);
    if (!g) return Promise.resolve(false);
    var wdef = o.wdef, cp = skillBWardPal(wdef);
    var pk = o.palKey || cp.pk, pal = skillGetPalette(pk), acc = skillGetPalette(wdef.accent || 'gold');
    var total = o.total, disAt = o.disAt, sn = skillSnap;
    var isLite = skillAnimLite();
    var root = skillBeginRoot('sx-ward sx-ward-' + o.variant + ' skill-fx-ward', wdef.id, wdef.weight || 'normal', pk, o.variant, 'ward');
    root.setAttribute('data-stage', 'array');
    root.setAttribute('data-dur', total);
    var defs = skillPrivateDefs();
    var sigR = g.S * (o.sigilScale || 1.78);
    var under = document.createElementNS(SVG_NS, 'g');
    under.setAttribute('class', 'sv-ward-under');
    root.appendChild(under);
    var sigil = skillVFloorSigil(under, g.fx, g.fy, pk, o.sigilCol || acc.core, sigR, o.sigilOpts || { arcs: 8, petals: 8, rDots: 16 });
    /* 贴地三层发光扩散环 */
    var waveG = document.createElementNS(SVG_NS, 'g');
    waveG.setAttribute('transform', 'translate(' + sn(g.fx) + ' ' + sn(g.fy - 2) + ') scale(1,0.15)');
    waveG.innerHTML = '<ellipse class="sv-ww1 sx-ns" cx="0" cy="0" rx="10" ry="10" fill="none" stroke="' + pal.core + '" stroke-width="5" opacity="0"/>' +
      '<ellipse class="sv-ww2 sx-ns" cx="0" cy="0" rx="10" ry="10" fill="none" stroke="' + pal.hot + '" stroke-width="2" opacity="0"/>';
    under.appendChild(waveG);
    var ww1 = waveG.querySelector('.sv-ww1'), ww2 = waveG.querySelector('.sv-ww2');
    var bodyWrap = document.createElementNS(SVG_NS, 'g');
    bodyWrap.setAttribute('class', o.bodyCls);
    root.appendChild(bodyWrap);
    skillAttachDefs(root, defs);
    var ctx = { root: root, defs: defs, g: g, pal: pal, acc: acc, pk: pk, sn: sn, isLite: isLite, under: under, body: bodyWrap,
      total: total, disAt: disAt, skillLiveAllowed: skillLiveAllowed };
    var userPaint = o.build(ctx) || function () {};
    return new Promise(function (resolve) {
      skillFxClock(total, skillLiveAllowed(root, o.extraOk, o.targetEl), function (age) {
        root.setAttribute('data-stage', age >= disAt ? 'dissolve' : (age < disAt * 0.32 ? 'array' : 'formed'));
        var fade = age > disAt ? Math.max(0, 1 - (age - disAt) / (total - disAt)) : 1;
        sigil.paint(age, fade);
        var w1 = skillUnit(age / 420), w2 = skillUnit((age - 90) / 420);
        var r1 = sigR * (0.25 + 0.95 * skillOut(w1)), r2 = sigR * (0.2 + 1.1 * skillOut(w2));
        ww1.setAttribute('rx', sn(r1)); ww1.setAttribute('ry', sn(r1));
        ww1.setAttribute('opacity', sn(w1 < 1 ? Math.pow(1 - w1, 1.4) * 0.8 * (0.35 + 0.65 * fade) : 0));
        ww2.setAttribute('rx', sn(r2)); ww2.setAttribute('ry', sn(r2));
        ww2.setAttribute('opacity', sn(w2 > 0 && w2 < 1 ? Math.pow(1 - w2, 1.5) * 0.85 * fade : 0));
        userPaint(age, fade);
      }, function (completed) {
        skillCleanRoot(root);
        resolve(!!completed);
      });
    });
  }

  /* 黑曜壁垒式切面盾组装（innerHTML 片段）：含玻璃底、三角光照切面、外框、接缝、铆钉、徽记与扫光 clip */
  function skillVCrystalShieldHtml(cls, outline, seeds, cols, palKey, goldCol, bossMode, scaleS) {
    var cells = skillVFacetCells(outline, seeds, cols);
    var plates = cells.map(function (pl, i) {
      return '<g class="' + cls + '-plate" data-plate="' + i + '" opacity="0">' +
        '<polygon points="' + pl.pts + '" fill="#0d091c" fill-opacity=".72" stroke="#0a0614" stroke-width="0.018" stroke-linejoin="round"/>' +
        pl.tris +
        '<polygon points="' + pl.pts + '" fill="none" stroke="#0b0618" stroke-width="0.013" stroke-linejoin="round" stroke-opacity=".55"/>' +
        '<path d="' + pl.hiEdges + '" fill="none" stroke="' + cols.cSpec + '" stroke-opacity=".55" stroke-width="0.012" stroke-linecap="round"/>' +
      '</g>';
    }).join('');
    var seamsD = '', perim = '';
    outline.forEach(function (p, k) {
      var q = outline[(k + 1) % outline.length];
      perim += (k ? 'L' : 'M') + p[0].toFixed(3) + ',' + p[1].toFixed(3) + '';
    });
    perim += 'Z';
    cells.forEach(function (c) { seamsD += c.seamsD; });
    var studs = [];
    for (var i = 0; i < outline.length; i += 2) studs.push(outline[i]);
    var bossHtml = '';
    if (bossMode === 'cross') {
      bossHtml = '<g class="' + cls + '-boss" transform="translate(0 -0.06)"><path d="M-0.055,-0.36 L0.055,-0.36 L0.055,-0.055 L0.36,-0.055 L0.36,0.055 L0.055,0.055 L0.055,0.36 L-0.055,0.36 L-0.055,0.055 L-0.36,0.055 L-0.36,-0.055 L-0.055,-0.055 Z" fill="#231232" stroke="' + goldCol + '" stroke-width="0.02"/><path d="M-0.026,-0.28 L0.026,-0.28 L0.026,-0.026 L0.28,-0.026 L0.28,0.026 L0.026,0.026 L0.026,0.28 L-0.026,0.28 L-0.026,0.026 L-0.28,0.026 L-0.28,-0.026 L-0.026,-0.026 Z" fill="' + cols.cSpec + '"/></g>';
    } else {
      bossHtml = '<g class="' + cls + '-boss" transform="translate(0 -0.06)">' +
        '<polygon points="0,-0.30 0.22,0 0,0.30 -0.22,0" fill="#1c1034" stroke="' + goldCol + '" stroke-width="0.02"/>' +
        '<polygon points="0,-0.22 0.02,0 0,0.22 -0.16,0" fill="' + cols.cMid + '" opacity=".85"/>' +
        '<polygon points="0,-0.22 0.16,0 0.02,0" fill="' + cols.cSpec + '" opacity=".9"/>' +
        '<polygon points="0,-0.22 -0.16,0 -0.02,0" fill="' + cols.cSpec + '" opacity=".65"/>' +
        '<circle cx="0" cy="0" r="0.05" fill="#fff6d8"/></g>';
    }
    return {
      html:
        '<circle class="' + cls + '-aura" cx="0" cy="0" r="1.85" fill="url(#sg-' + palKey + '-glow)" opacity="0"/>' +
        '<path class="' + cls + '-back" d="' + perim + '" fill="none" stroke="' + goldCol + '" stroke-width="0.05" stroke-opacity=".22" stroke-linejoin="round" opacity="0"/>' +
        plates +
        '<path class="' + cls + '-seams" d="' + seamsD + '" fill="none" stroke="' + cols.seam + '" stroke-width="0.016" stroke-linejoin="round" opacity="0"/>' +
        '<path class="' + cls + '-trim" d="' + perim + '" fill="none" stroke="' + goldCol + '" stroke-width="0.026" stroke-linejoin="round" opacity="0"/>' +
        '<path class="' + cls + '-trim2" d="' + perim + '" fill="none" stroke="#fff4d2" stroke-width="0.01" stroke-linejoin="round" opacity="0" transform="scale(1.045)"/>' +
        '<g class="' + cls + '-studs" opacity="0">' + skillVRivetsHtml(studs, 0.046, goldCol) + '</g>' +
        bossHtml +
        '<g class="' + cls + '-ring" opacity="0"><path d="' + perim + '" fill="none" stroke="' + goldCol + '" stroke-width="0.014" stroke-dasharray="0.22 0.13 0.05 0.13" opacity=".8" transform="scale(1.24)"/></g>',
      cells: cells, perim: perim
    };
  }

  /* 通用切面盾组装动画（拼合 -> 成形悬浮呼吸 -> 消散），返回 paint(age, fade) */
  function skillVBindCrystalShield(root, cls, S, cx, cy, o) {
    o = o || {};
    var sn = skillSnap;
    var wrap = root.querySelector(o.wrapSel || ('.sv-sh-wrap'));
    var aura = root.querySelector('.' + cls + '-aura'), back = root.querySelector('.' + cls + '-back');
    var seams = root.querySelector('.' + cls + '-seams'), trim = root.querySelector('.' + cls + '-trim'), trim2 = root.querySelector('.' + cls + '-trim2');
    var studs = root.querySelector('.' + cls + '-studs'), boss = root.querySelector('.' + cls + '-boss'), ring = root.querySelector('.' + cls + '-ring');
    var plates = Array.prototype.slice.call(root.querySelectorAll('.' + cls + '-plate'));
    var riseY = (o.startFloorY != null ? o.startFloorY : cy + S * 2.1) - cy;
    return function (age, fade, extraScale) {
      var ass = skillOut(skillUnit(age / (o.assembleMs || 230)));
      var lockOp = skillUnit((age - (o.assembleMs || 230) * 0.72) / 90) * fade;
      var floatY = Math.sin(age * 0.007) * 2.6;
      var sc = (extraScale == null ? 1 : extraScale) * (0.86 + 0.14 * ass) * (fade < 1 ? (0.88 + 0.12 * fade) : 1);
      wrap.setAttribute('transform', 'translate(' + sn(cx + (o.driftX || 0) * ass) + ' ' + sn(cy + floatY) + ') scale(' + sn(S * sc) + ')');
      aura.setAttribute('opacity', sn(skillUnit(age / 130) * 0.72 * fade));
      back.setAttribute('opacity', sn(lockOp * 0.55));
      seams.setAttribute('opacity', sn(lockOp * (0.55 + 0.35 * Math.sin(age * 0.016))));
      trim.setAttribute('opacity', sn(skillUnit((age - 80) / 130) * fade));
      trim2.setAttribute('opacity', sn(skillUnit((age - 120) / 130) * 0.85 * fade));
      studs.setAttribute('opacity', sn(skillUnit((age - 150) / 100) * fade));
      if (boss) {
        boss.setAttribute('opacity', sn(skillUnit((age - 180) / 110) * fade));
        var bsc = 0.6 + 0.4 * skillOutBack(skillUnit((age - 170) / 140), 1.8);
        boss.setAttribute('transform', 'translate(0 -0.06) scale(' + sn(bsc) + ')');
      }
      if (ring) {
        ring.setAttribute('opacity', sn(skillUnit((age - 200) / 120) * 0.85 * fade));
        ring.setAttribute('transform', 'rotate(' + sn(age * 0.08) + ')');
      }
      for (var i = 0; i < plates.length; i++) {
        var d0 = 8 + i * 11, u = skillUnit((age - d0) / 165), e = skillOut(u);
        var dx = (1 - e) * ((i % 2 ? 1 : -1) * (0.35 + 0.12 * i)) + (fade < 1 ? (1 - fade) * ((i % 2 ? 1 : -1) * 0.7) : 0);
        var dy = (1 - e) * riseY / S + (fade < 1 ? (1 - fade) * 0.5 : 0);
        var rot = (1 - skillOut(u)) * (i % 2 ? 75 : -75) + (fade < 1 ? (1 - fade) * (i % 2 ? -30 : 30) : 0);
        plates[i].setAttribute('opacity', sn(skillUnit((age - d0) / 60) * fade));
        plates[i].setAttribute('transform', 'translate(' + sn(dx * 0.32) + ' ' + sn(dy * 0.42) + ') rotate(' + sn(rot) + ')');
      }
    };
  }

  /* ---------- 9.5.1 AOE·灰烬风暴 v3：旋火聚势 → 四重锯齿火浪+体积火团横推双敌 → 熔火火柱+同源爆裂命中 → 余火爆燃续扫 ---------- */
  function playAoeStorm(def, fromEl, targets, opts, extraOk) {
    var svg = skillEnsureDefs();
    if (!svg) return Promise.resolve(false);
    if (!fromEl || !targets || !targets.length || !skillEntryAllowed()) return Promise.resolve(false);
    var palKey = def.palette || 'ember', pal = skillGetPalette(palKey), acc = skillGetPalette(def.accent || 'gold');
    var isLite = skillAnimLite();
    var spd = skillSpeedScale(isLite, opts);
    var stageH = skillStageHeight(svg), stageW = skillStageWidth(svg);
    var S = skillClamp(stageH * 0.079, 62, 92);
    var sn = skillSnap;
    var src = skillChestPoint(fromEl, svg, 0.70, 0.44);
    var maxX = -Infinity, sumY = 0, footMax = -Infinity, minX = Infinity;
    targets.forEach(function (el) {
      var tc = skillChestPoint(el, svg, 0.5, 0.52), tf = skillFootPoint(el, svg);
      maxX = Math.max(maxX, tc.x); minX = Math.min(minX, tc.x); sumY += tc.y; footMax = Math.max(footMax, tf.y);
    });
    var avgCY = sumY / targets.length;
    var botY = Math.min(stageH - 118, Math.max(footMax, avgCY + 152) + 6);
    var topY = Math.max(292, botY - S * 2.55);
    var waveStart = src.x - 18;
    var waveFar = Math.min(stageW - 150, Math.max(maxX + 66, stageW * 0.62));
    var wu = Math.max(60, Math.round((def.windupMs || 150) * spd));
    var sw = Math.max(70, Math.round((def.sweepMs || 160) * spd));
    var contactAt = wu + sw;
    var wakeMs = Math.round((isLite ? 360 : 560) * spd);
    var seed = skillMakeSeed(String(def.id || 'aoe') + ':storm');

    var root = skillBeginRoot('sx-aoe sx-aoe-storm skill-fx-aoe', def.id, def.weight || 'heavy', palKey, 'storm', 'aoe');
    root.setAttribute('data-windup', wu);
    root.setAttribute('data-contact', contactAt);
    root.setAttribute('data-dur', contactAt + wakeMs);

    var defs = skillPrivateDefs();
    var wg0 = skillVLin(defs, 0, 1, 0, 0, [['0', pal.deep, .25], ['.35', pal.mid, .85], ['.72', pal.core, .96], ['1', pal.hot, 1]]);
    var wg1 = skillVLin(defs, 0, 1, 0, 0, [['0', pal.mid, .12], ['.42', pal.core, .92], ['1', pal.hot, 1]]);
    var wg2 = skillVLin(defs, 0, 1, 0, 0, [['0', pal.core, .08], ['.55', pal.hot, .96], ['1', '#ffffff', 1]]);
    var wg3 = skillVLin(defs, 0, 1, 0, 0, [['0', pal.hot, '0'], ['.7', '#ffffff', '.95'], ['1', '#ffffff', '1']]);
    var armG = skillRGrad(defs, [['0', pal.deep, .1], ['.38', pal.mid, .85], ['.8', pal.core, .96], ['1', pal.hot, 1]]);

    var waveHtml = '<path class="sx-storm-wave sx-storm-outer" d="" fill="url(#' + wg0 + ')" opacity="0"/>' +
      '<path class="sx-storm-wave sx-storm-mid" d="" fill="url(#' + wg1 + ')" opacity="0"/>' +
      '<path class="sx-storm-wave sx-storm-core" d="" fill="url(#' + wg2 + ')" opacity="0"/>' +
      '<path class="sx-storm-wave sx-storm-hot" d="" fill="url(#' + wg3 + ')" opacity="0"/>';
    var armHtml = '<path class="sx-storm-arm" d="" fill="url(#' + armG.id + ')" opacity="0"/>' +
      '<path class="sx-storm-arm" d="" fill="url(#' + armG.id + ')" opacity="0"/>' +
      '<path class="sx-storm-arm" d="" fill="url(#' + armG.id + ')" opacity="0"/>';

    root.innerHTML =
      '<ellipse class="sx-storm-pool" cx="' + sn(src.x) + '" cy="' + sn(botY - 28) + '" rx="' + sn(S * 1.8) + '" ry="' + sn(S * 0.23) + '" fill="url(#sg-' + palKey + '-pool)" opacity="0"/>' +
      '<g class="sx-storm-trail-pools">' +
        '<ellipse class="sv-st-pool0" cx="0" cy="' + sn(botY) + '" rx="' + sn(S * 2.6) + '" ry="' + sn(S * 0.24) + '" fill="url(#sg-' + palKey + '-pool)" opacity="0"/>' +
        '<ellipse class="sv-st-pool1" cx="0" cy="' + sn(botY - 4) + '" rx="' + sn(S * 1.9) + '" ry="' + sn(S * 0.2) + '" fill="url(#sg-' + palKey + '-pool)" opacity="0"/>' +
      '</g>' +
      '<g class="sx-storm-waves">' + waveHtml + '</g>' +
      '<g class="sv-st-atlases"></g>' +
      '<g class="sx-storm-lobes"></g>' +
      '<g class="sx-storm-swirl">' +
        '<ellipse class="sx-storm-glow" cx="' + sn(src.x) + '" cy="' + sn(src.y) + '" rx="' + sn(S * 1.7) + '" ry="' + sn(S * 1.7) + '" fill="url(#sg-' + palKey + '-glow)" opacity="0"/>' +
        armHtml +
        '<circle class="sv-st-coreball" cx="' + sn(src.x) + '" cy="' + sn(src.y) + '" r="' + sn(S * 0.3) + '" fill="url(#sg-' + palKey + '-hot)" opacity="0"/>' +
        '<g class="sx-storm-sigil">' + skillSigilMarkup({ arcs: 8, petals: 6, rDots: 12, color: acc.core, strokeWidth: 2.0, opacity: 0.9 }) + '</g>' +
      '</g>' +
      '<g class="sv-st-rise"></g>' +
      '<g class="sv-st-sparks"></g>';
    skillAttachDefs(root, defs);

    var poolEl = root.querySelector('.sx-storm-pool'), glowEl = root.querySelector('.sx-storm-glow');
    var coreBall = root.querySelector('.sv-st-coreball'), sigilEl = root.querySelector('.sx-storm-sigil');
    var p0 = root.querySelector('.sv-st-pool0'), p1 = root.querySelector('.sv-st-pool1');
    var armEls = Array.prototype.slice.call(root.querySelectorAll('.sx-storm-arm'));
    var waveEls = Array.prototype.slice.call(root.querySelectorAll('.sx-storm-wave'));

    /* 前锋体积火团簇（5 团 fireBurst 连续错相播帧） */
    var atG = root.querySelector('.sv-st-atlases'), stormAtlases = [];
    /* 第三轮精修：移除大面积循环灰烟矩形图集，前锋改由多层原生火舌簇与火浪弧线塑造 */

    /* 前锋翻卷原生火舌（周期循环喷涌，生生不息） */
    var lobeG = root.querySelector('.sx-storm-lobes'), fl = [];
    var lobeN = isLite ? 14 : 28;
    for (var lk = 0; lk < lobeN; lk++) {
      var lh = skillHash01(seed, lk, 71), lh2 = skillHash01(seed, lk, 72);
      fl.push({
        node: skillMakeFlameNode(lobeG, lk % 2 === 0),
        cfg: { x: 0, y: 0, vx: 70 + lh * 95, vy: -55 - lh2 * 90, r: S * (0.22 + 0.15 * lh), grow: 45, born: 0, life: 270 + lh2 * 130, ph: lk * 1.37, sway: S * 0.05, stretch: 1.48, rot: -22 + (lk % 5) * 10, rotAmp: 10, op: 0.95 },
        offX: -lh * S * 1.2 + S * 0.25, offY: -S * (0.15 + lh2 * 2.25), period: 270 + lh2 * 130
      });
    }

    /* 聚势旋火小火舌 */
    var swG = root.querySelector('.sx-storm-swirl'), wFlames = [];
    for (var wf = 0; wf < (isLite ? 4 : 7); wf++) {
      wFlames.push({ node: skillMakeFlameNode(swG, true), ang0: wf * Math.PI * 2 / 7, cfg: { x: 0, y: 0, r: S * 0.22, grow: 40, born: 0, life: 180, vx: 0, vy: -20, stretch: 1.25, rot: 0, rotAmp: 8, ph: wf, op: 0.9 } });
    }

    /* 不断升起的火星流（解析循环抛物线） */
    var spG = root.querySelector('.sv-st-sparks'), riseNodes = [], riseData = [];
    for (var s = 0; s < (isLite ? 24 : 52); s++) {
      var c = document.createElementNS(SVG_NS, 'circle');
      c.setAttribute('r', (1.3 + skillHash01(seed, s, 91) * 2.0).toFixed(2));
      c.setAttribute('fill', s % 3 === 0 ? pal.hot : (s % 3 === 1 ? pal.core : '#fff4d6'));
      c.setAttribute('opacity', '0');
      spG.appendChild(c); riseNodes.push(c);
      riseData.push({ h1: skillHash01(seed, s, 92), h2: skillHash01(seed, s, 93), h3: skillHash01(seed, s, 94), per: 420 + skillHash01(seed, s, 95) * 260 });
    }

    var wakeBursts = [], wHost = document.createElementNS(SVG_NS, 'g');
    wHost.setAttribute('class', 'sv-st-wakebursts');
    root.insertBefore(wHost, spG);
    for (var wb = 0; wb < targets.length && wb < 3; wb++) {
      var tcE = skillChestPoint(targets[wb], svg, 0.5, 0.52), tfE = skillFootPoint(targets[wb], svg);
      wakeBursts.push(skillVBurstKernel(wHost, defs, { x: tcE.x - 8, y: tcE.y + 24, floorY: Math.min(tfE.y - 12, 642), palKey: 'ember', size: 196, lobes: 12, cutAngle: wb % 2 ? 26 : -28, bornAt: 10 + wb * 36, life: wakeMs + 80, seed: seed + 400 + wb * 17 }));
    }

    function paintStream(age, waveX, alpha, shrink) {
      var spanY = (botY - topY) * (shrink || 1);
      var bY = botY - (1 - (shrink || 1)) * S * 0.4, tY = bY - spanY;
      for (var ly = 0; ly < waveEls.length; ly++) {
        var off = ly * S * 0.42, mul = [1, 0.85, 0.68, 0.48][ly];
        var xA = waveX - S * 1.5 - off, yA = bY - S * (0.25 + 0.2 * ly);
        var xB = waveX + S * 0.35 - off * 0.5, yB = tY - S * (0.15 - ly * 0.02);
        waveEls[ly].setAttribute('d', skillVCrescentFlameD(xA, yA, xB, yB, S * (0.7 * mul), S * (0.34 - ly * 0.06), S * 0.07, age * 0.021 + ly * 1.7));
        waveEls[ly].setAttribute('opacity', sn(alpha * [0.85, 0.9, 0.95, 1][ly]));
      }
      p0.setAttribute('cx', sn(waveX - S * 1.3)); p0.setAttribute('opacity', sn(alpha * 0.85));
      p1.setAttribute('cx', sn(waveX - S * 0.4)); p1.setAttribute('opacity', sn(alpha * 0.9));
      for (var a = 0; a < stormAtlases.length; a++) {
        var sa = stormAtlases[a], cyc = 450;
        var fr = Math.floor(((age + sa.ph) % cyc) / cyc * 24);
        var sc = 0.86 + 0.2 * Math.sin(age * 0.03 + a);
        sa.node.paint(fr, sc, alpha * 0.9, sa.rot0 + Math.sin(age * 0.01 + a) * 14, waveX + sa.offX, (bY + tY) * 0.5 + sa.offY * 0.42);
      }
      for (var f = 0; f < fl.length; f++) {
        var fd = fl[f];
        fd.cfg.x = waveX + fd.offX; fd.cfg.y = bY + fd.offY;
        skillPaintFlameLobe(fd.node, fd.cfg, (age + fd.offX * -1.7 + 2000) % fd.period);
        fd.node.setAttribute('opacity', sn(Number(fd.node.getAttribute('opacity') || 0) * alpha));
      }
    }

    function paintMain(age) {
      var contact = age >= wu;
      root.setAttribute('data-stage', contact ? 'contact' : 'windup');
      var poolU = 0.3 + 0.7 * skillOut(skillUnit(age / (wu * 0.8)));
      poolEl.setAttribute('opacity', sn(poolU * 0.85));
      poolEl.setAttribute('rx', sn(S * (1.3 + 0.7 * poolU)));
      glowEl.setAttribute('opacity', sn((0.28 + 0.72 * skillOut(skillUnit(age / (wu * 0.72)))) * (0.68 + 0.2 * Math.sin(age * 0.03))));
      var wFade = contact ? Math.max(0, 1 - (age - wu) / 80) : 1;
      var sigR = S * 0.78 * (0.7 + 0.3 * poolU);
      sigilEl.setAttribute('opacity', sn(skillUnit(age / 30) * wFade * 0.9));
      sigilEl.setAttribute('transform', 'translate(' + sn(src.x) + ' ' + sn(src.y) + ') scale(' + sn(sigR) + ') rotate(' + sn(age * 0.3) + ')');
      coreBall.setAttribute('opacity', sn(skillOut(skillUnit(age / (wu * 0.6))) * (0.7 + 0.25 * Math.sin(age * 0.05)) * (1 - wFade * 0.4) * (contact ? Math.max(0, 1 - (age - wu) / 50) : 1)));
      for (var a = 0; a < armEls.length; a++) {
        if (wFade <= 0.01) { armEls[a].setAttribute('opacity', '0'); continue; }
        var spin = age * 0.024 * (1 + a * 0.18);
        var smp = (function (arm) {
          return function (u) {
            var ang = arm * 2.094 + u * 3.1 + spin;
            var rr = S * (0.24 + 1.1 * Math.pow(u, 1.15)) * (0.72 + 0.28 * poolU);
            return { x: src.x + Math.cos(ang) * rr, y: src.y + Math.sin(ang) * rr * 0.88 };
          };
        })(a);
        armEls[a].setAttribute('d', skillRibbonD(smp, 0.05, 0.98, function (u) { return S * 0.11 * Math.sin(Math.PI * u) * (0.5 + 0.5 * u); }, null, 18));
        armEls[a].setAttribute('opacity', sn(poolU * 0.85 * wFade));
      }
      for (var wf = 0; wf < wFlames.length; wf++) {
        var wfd = wFlames[wf], wa = wfd.ang0 + age * 0.022;
        wfd.cfg.x = src.x + Math.cos(wa) * S * 0.95 * poolU;
        wfd.cfg.y = src.y + Math.sin(wa) * S * 0.8 * poolU;
        wfd.cfg.rot = Math.atan2(Math.cos(wa), Math.sin(wa)) * 180 / Math.PI;
        skillPaintFlameLobe(wfd.node, wfd.cfg, (age + wf * 29) % 180);
        wfd.node.setAttribute('opacity', sn(Number(wfd.node.getAttribute('opacity') || 0) * wFade));
      }
      var p = contact ? skillUnit((age - wu) / sw) : 0;
      if (contact) {
        var waveX = waveStart + (waveFar - waveStart) * skillOut(p);
        paintStream(age, waveX, skillUnit(p * 7), 0.86 + 0.14 * skillOut(p));
      } else {
        /* 蓄势期脚下已有小火苗翻涌，首帧不空 */
        paintStream(age, waveStart - S * 0.4, skillUnit(age / 45) * 0.55, 0.42);
      }
      for (var s = 0; s < riseNodes.length; s++) {
        var rd = riseData[s], u = ((age * 1.3 + rd.h3 * rd.per) % rd.per) / rd.per;
        var sx = contact ? (waveStart + (waveFar - waveStart) * skillOut(skillUnit((age - wu) / sw)) - rd.h1 * S * 2.4) : (src.x + (rd.h1 - 0.5) * S * 2.2);
        var sy = botY - u * (S * (1.6 + rd.h2 * 1.6)) - rd.h2 * S;
        riseNodes[s].setAttribute('cx', sn(sx)); riseNodes[s].setAttribute('cy', sn(sy));
        riseNodes[s].setAttribute('opacity', sn(Math.sin(Math.PI * u) * 0.88));
      }
    }

    return new Promise(function (resolve) {
      skillFxClock(contactAt, skillLiveAllowed(root, extraOk, null), paintMain, function (completed) {
        resolve(completed);
        if (!completed || !root.isConnected) { skillCleanRoot(root); return; }
        root.setAttribute('data-resolved', '1');
        root.setAttribute('data-stage', 'sweep');
        var farX = waveStart + (waveFar - waveStart);
        skillFxClock(wakeMs, skillLiveAllowed(root, extraOk, null), function (wAge) {
          var absAge = contactAt + wAge, wU = skillUnit(wAge / wakeMs), fade = Math.pow(1 - wU, 1.25);
          poolEl.setAttribute('opacity', sn(0.85 * fade));
          glowEl.setAttribute('opacity', sn(0.45 * fade));
          sigilEl.setAttribute('opacity', '0'); coreBall.setAttribute('opacity', '0');
          for (var a = 0; a < armEls.length; a++) armEls[a].setAttribute('opacity', '0');
          paintStream(absAge, farX - S * 0.6 + S * 0.8 * skillOut(wU), fade * 0.32 * (1 - wU), 0.85 - 0.2 * wU);
          for (var k = 0; k < wakeBursts.length; k++) wakeBursts[k].paint(wAge);
          for (var s = 0; s < riseNodes.length; s++) {
            var rd = riseData[s], u = ((wAge + rd.h3 * rd.per) % rd.per) / rd.per;
            riseNodes[s].setAttribute('cx', sn(farX - rd.h1 * (maxX - waveStart + S)));
            riseNodes[s].setAttribute('cy', sn(botY - u * S * 2.4));
            riseNodes[s].setAttribute('opacity', sn(Math.sin(Math.PI * u) * fade * 0.85));
          }
        }, function () { skillCleanRoot(root); });
      });
    });
  }

  /* ---------- 9.5.2 AOE·回旋斩 v3：蓄势旋刃 → 四重新月旋刃+刀轮碎刃 360° 横扫双敌 → 交叉白炽弧切+冷蓝爆团 → 反向余波 ---------- */
  function playAoeWhirl(def, fromEl, targets, opts, extraOk) {
    var svg = skillEnsureDefs();
    if (!svg) return Promise.resolve(false);
    if (!fromEl || !targets || !targets.length || !skillEntryAllowed()) return Promise.resolve(false);
    var palKey = def.palette || 'silver', pal = skillGetPalette(palKey), acc = skillGetPalette(def.accent || 'hexgold');
    var isLite = skillAnimLite();
    var spd = skillSpeedScale(isLite, opts);
    var stageH = skillStageHeight(svg);
    var S = skillClamp(stageH * 0.079, 62, 92), sn = skillSnap;
    var c = skillChestPoint(fromEl, svg, 0.56, 0.5);
    var cyW = c.y + S * 0.2;
    var wu = Math.max(55, Math.round((def.windupMs || 125) * spd));
    var sw = Math.max(70, Math.round((def.sweepMs || 150) * spd));
    var contactAt = wu + sw;
    var wakeMs = Math.round((isLite ? 240 : 420) * spd);
    var mR = skillClamp(stageH * 0.25, 170, 285);
    var seed = skillMakeSeed(String(def.id || 'aoe') + ':whirl');

    var root = skillBeginRoot('sx-aoe sx-aoe-whirl skill-fx-aoe', def.id, def.weight || 'normal', palKey, 'whirl', 'aoe');
    root.setAttribute('data-windup', wu);
    root.setAttribute('data-contact', contactAt);
    root.setAttribute('data-dur', contactAt + wakeMs);

    var defs = skillPrivateDefs();
    var rg0 = skillVLin(defs, 0, 0, 1, 0, [['0', pal.deep, .2], ['.35', pal.mid, .86], ['.78', pal.core, .96], ['1', '#ffffff', 1]]);
    var rg1 = skillVLin(defs, 0, 0, 1, 0, [['0', pal.mid, .1], ['.5', pal.core, .92], ['1', pal.hot, 1]]);

    root.innerHTML =
      '<ellipse class="sx-whirl-pool" cx="' + sn(c.x) + '" cy="' + sn(cyW + mR * 0.28) + '" rx="' + sn(mR * 0.85) + '" ry="' + sn(mR * 0.10) + '" fill="url(#sg-' + palKey + '-pool)" opacity="0"/>' +
      '<g class="sv-wh-sigil">' + skillSigilMarkup({ arcs: 8, starN: 6, petals: 0, rDots: 18, color: pal.core, strokeWidth: 1.8, opacity: 0.85 }) + '</g>' +
      '<g class="sv-wh-atlases"></g>' +
      '<ellipse class="sv-wh-glow" cx="' + sn(c.x) + '" cy="' + sn(cyW) + '" rx="' + sn(mR * 1.1) + '" ry="' + sn(mR * 0.7) +
      '" fill="url(#sg-' + palKey + '-glow)" opacity="0"/>' +
      '<g class="sx-whirl-rings">' +
        '<path class="sx-whirl-ring" d="" fill="url(#' + rg0 + ')" opacity="0"/>' +
        '<path class="sx-whirl-ring" d="" fill="url(#' + rg0 + ')" opacity="0"/>' +
        '<path class="sx-whirl-ring" d="" fill="url(#' + rg1 + ')" opacity="0"/>' +
        '<path class="sx-whirl-ring" d="" fill="url(#' + rg1 + ')" opacity="0"/>' +
      '</g>' +
      '<g class="sv-wh-blades"></g>' +
      '<g class="sv-wh-wisps"></g>' +
      '<g class="sv-wh-sparks"></g>';
    skillAttachDefs(root, defs);

    var poolEl = root.querySelector('.sx-whirl-pool'), glowEl = root.querySelector('.sv-wh-glow'), sigEl = root.querySelector('.sv-wh-sigil');
    var ringEls = Array.prototype.slice.call(root.querySelectorAll('.sx-whirl-ring'));
    var atG = root.querySelector('.sv-wh-atlases'), whAtlases = [];
    /* 第三轮精修：移除胸前大片冷色烟团图集（原呈蓝玻璃球挡甲），改由斜置新月刀光与切向碎刃呈现回旋 */
    /* 外圈 16 枚切向月牙碎刃 */
    var blG = root.querySelector('.sv-wh-blades'), bladeEls = [];
    for (var b = 0; b < 16; b++) {
      var bp = document.createElementNS(SVG_NS, 'path');
      bp.setAttribute('d', skillVLensD(S * 0.78, S * 0.048));
      bp.setAttribute('fill', b % 2 ? pal.hot : pal.core);
      bp.setAttribute('opacity', '0');
      blG.appendChild(bp); bladeEls.push(bp);
    }
    /* 螺旋流光丝带 */
    var wispG = root.querySelector('.sv-wh-wisps'), wispEls = [];
    for (var w = 0; w < 3; w++) {
      var wp = document.createElementNS(SVG_NS, 'path');
      wp.setAttribute('fill', pal.mid); wp.setAttribute('opacity', '0');
      wispG.appendChild(wp); wispEls.push(wp);
    }
    /* 火星粒子（切向旋流物理） */
    var spG = root.querySelector('.sv-wh-sparks'), sparks = [], sparkEls = [];
    for (var i = 0; i < (isLite ? 30 : 66); i++) {
      var e = document.createElementNS(SVG_NS, 'circle');
      e.setAttribute('r', (1.2 + skillHash01(seed, i, 1) * 1.9).toFixed(2));
      e.setAttribute('fill', i % 3 ? pal.hot : '#ffffff');
      e.setAttribute('opacity', '0');
      spG.appendChild(e); sparkEls.push(e);
      sparks.push({ h1: skillHash01(seed, i, 2), h2: skillHash01(seed, i, 3), h3: skillHash01(seed, i, 4) });
    }

    function drawWhirl(cx0, cy0, R, rotBase, alpha, elMul) {
      var k, a0, span, rx, ry;
      for (k = 0; k < ringEls.length; k++) {
        a0 = rotBase * (k % 2 ? -1.0 : 1.0) + k * 1.52;
        span = 4.1 - k * 0.38;
        (function (startA, sp, idx, mul) {
          var tiltA = -0.42;
          var smp = function (u) {
            var an = startA + sp * u;
            var lx = Math.cos(an) * R * (mul || 1), ly = Math.sin(an) * R * 0.40 * (mul || 1);
            return { x: cx0 + lx * Math.cos(tiltA) - ly * Math.sin(tiltA), y: cy0 + lx * Math.sin(tiltA) + ly * Math.cos(tiltA) };
          };
          ringEls[idx].setAttribute('d', skillRibbonD(smp, 0, 1, function (u) {
            return S * (0.30 - idx * 0.045) * elMul * Math.pow(Math.sin(Math.PI * Math.min(1, u * 0.98 + 0.01)), 0.85);
          }, null, 30));
          ringEls[idx].setAttribute('opacity', sn(alpha * (0.95 - idx * 0.08)));
        })(a0, span, k, 1 - k * 0.09);
      }
      for (var j = 0; j < bladeEls.length; j++) {
        var ba = rotBase * 1.25 + j * Math.PI * 2 / bladeEls.length;
        var lxB = Math.cos(ba) * R * 1.02, lyB = Math.sin(ba) * R * 0.42, tA = -0.42;
        var bx = cx0 + lxB * Math.cos(tA) - lyB * Math.sin(tA), by = cy0 + lxB * Math.sin(tA) + lyB * Math.cos(tA);
        var tang = Math.atan2(Math.cos(ba) * 0.55, -Math.sin(ba)) * 180 / Math.PI;
        bladeEls[j].setAttribute('transform', 'translate(' + sn(bx) + ' ' + sn(by) + ') rotate(' + sn(tang) + ') scale(' + sn(alpha > 0.05 ? (0.7 + 0.3 * elMul) : 0.1) + ')');
        bladeEls[j].setAttribute('opacity', sn(alpha * 0.9));
      }
      for (var w = 0; w < wispEls.length; w++) {
        (function (wi) {
          var stA = rotBase * 0.8 + wi * 2.1;
          var smp = function (u) {
            var an = stA + u * 3.6, rr = R * (0.3 + 0.95 * u);
            return { x: cx0 + Math.cos(an) * rr, y: cy0 + Math.sin(an) * rr * 0.52 };
          };
          wispEls[wi].setAttribute('d', skillRibbonD(smp, 0, 1, function (u) { return S * 0.075 * Math.sin(Math.PI * u); }, null, 22));
          wispEls[wi].setAttribute('opacity', sn(alpha * 0.65));
        })(w);
      }
      for (var s = 0; s < sparkEls.length; s++) {
        var sk = sparks[s], ang = rotBase + sk.h1 * Math.PI * 2, rr = R * (0.45 + 0.85 * sk.h2);
        var vx = -Math.sin(ang), vy = Math.cos(ang) * 0.52;
        var px = cx0 + Math.cos(ang) * rr + vx * 42 * sk.h3, py = cy0 + Math.sin(ang) * rr * 0.52 + vy * 30 * sk.h3 - 18 * sk.h3;
        sparkEls[s].setAttribute('cx', sn(px)); sparkEls[s].setAttribute('cy', sn(py));
        sparkEls[s].setAttribute('opacity', sn(alpha * (0.35 + 0.65 * sk.h3) * 0.9));
      }
      glowEl.setAttribute('opacity', sn(alpha * 0.75));
      glowEl.setAttribute('cx', sn(cx0)); glowEl.setAttribute('cy', sn(cy0));
    }

    return new Promise(function (resolve) {
      skillFxClock(contactAt, skillLiveAllowed(root, extraOk, null), function (age) {
        var isW = age < wu;
        root.setAttribute('data-stage', isW ? 'windup' : 'contact');
        var uW = skillUnit(age / wu), wU = skillOut(uW);
        poolEl.setAttribute('opacity', sn((0.32 + 0.5 * wU) * (isW ? 1 : Math.max(0.4, 1 - (age - wu) / sw))));
        var sigR = mR * (0.35 + 0.62 * wU);
        sigEl.setAttribute('opacity', sn((isW ? 0.35 + 0.55 * wU : Math.max(0, 1 - (age - wu) / 140)) * 0.9));
        sigEl.setAttribute('transform', 'translate(' + sn(c.x) + ' ' + sn(cyW + mR * 0.48) + ') scale(' + sn(sigR) + ' ' + sn(sigR * 0.22) + ') rotate(' + sn(age * 0.1) + ')');
        for (var q = 0; q < whAtlases.length; q++) whAtlases[q].paint(0, 1, 0, 0, 0, 0);
        if (isW) {
          var R = mR * (0.34 + 0.26 * wU), alpha = 0.45 + 0.45 * wU;
          drawWhirl(c.x, cyW, R, age * 0.042, alpha, 0.8 + 0.3 * wU);
          for (var q2 = 0; q2 < whAtlases.length; q2++) whAtlases[q2].paint(Math.floor((age + q2 * 110) % 420 / 420 * 20), 0.75 + 0.2 * wU, alpha * 0.8, age * 0.35 + q2 * 80, c.x + (q2 - 1) * S * 0.3, cyW - 6);
        } else {
          var p = skillUnit((age - wu) / sw);
          var R2 = mR * (0.62 + 0.42 * skillOut(p));
          drawWhirl(c.x + S * 0.35 * skillOut(p), cyW - S * 0.1 * skillOut(p), R2, age * 0.065, 0.96, 1.12);
          for (var q3 = 0; q3 < whAtlases.length; q3++) whAtlases[q3].paint(Math.floor((age + q3 * 90) % 450 / 450 * 24), 0.95 + 0.2 * skillOut(p), 0.82, -age * 0.4 + q3 * 70, c.x + (q3 - 1) * S * 0.4, cyW);
        }
      }, function (completed) {
        resolve(completed);
        if (!completed || !root.isConnected) { skillCleanRoot(root); return; }
        root.setAttribute('data-resolved', '1');
        root.setAttribute('data-stage', 'sweep');
        skillFxClock(wakeMs, skillLiveAllowed(root, extraOk, null), function (wAge) {
          var wU = skillUnit(wAge / wakeMs), fade = Math.pow(1 - wU, 1.3);
          poolEl.setAttribute('opacity', sn(0.6 * fade)); sigEl.setAttribute('opacity', sn(0.4 * fade));
          drawWhirl(c.x, cyW - 4, mR * (0.94 + 0.2 * skillOut(wU)), wAge * 0.025 + 8, fade * 0.7, 1 - 0.45 * wU);

        }, function () { skillCleanRoot(root); });
      });
    });
  }

  /* ---------- 9.5.3 AOE 单体命中 v3：灰烬风暴（三道熔火白炽火柱 + 双爆裂图集团）/ 回旋斩（交叉白炽弧月切口 + 冷蓝爆团 + 气压环） ---------- */
  function impactAoeStorm(def, eEl, info, allowedExtra) {
    if (!eEl || !skillEntryAllowed()) return Promise.resolve(false);
    info = info || {};
    var svg = skillEnsureDefs();
    if (!svg) return Promise.resolve(false);
    var palKey = def.palette || 'ember', pal = skillGetPalette(palKey);
    var isLite = skillAnimLite(), sn = skillSnap;
    var end = skillChestPoint(eEl, svg, 0.5, 0.52), foot = skillFootPoint(eEl, svg);
    var floorY = foot.y - 6, seed = skillMakeSeed(String(def.id || 'storm') + ':impact:' + (info.index || 0));
    var root = skillBeginRoot('sx-aoe-impact sx-aoe-storm-impact skill-fx-impact', def.id, 'heavy', palKey, 'storm-impact', 'aoe-impact');
    root.setAttribute('data-index', String(info.index || 0));
    var total = isLite ? 620 : 780;
    root.setAttribute('data-dur', total);
    var defs = skillPrivateDefs();
    var pG = skillVLin(defs, 0, 1, 0, 0, [['0', pal.deep, .05], ['.25', pal.mid, .78], ['.62', pal.core, .94], ['1', pal.hot, 1]]);
    var pHotG = skillVLin(defs, 0, 1, 0, 0, [['0', pal.core, '0'], ['.5', pal.hot, .85], ['1', '#fff8e6', '1']]);

    root.innerHTML =
      '<g class="sx-storm-impact-ground">' +
        '<ellipse class="sv-si-gpool" cx="' + sn(end.x) + '" cy="' + sn(floorY) + '" rx="150" ry="26" fill="url(#sg-' + palKey + '-pool)" opacity="0"/>' +
        '<ellipse class="sv-si-soot" cx="' + sn(end.x) + '" cy="' + sn(floorY + 2) + '" rx="120" ry="16" fill="url(#sg-' + palKey + '-soot)" opacity="0"/>' +
      '</g>' +
      '<ellipse class="sv-si-bloom" cx="' + sn(end.x - 20) + '" cy="' + sn(end.y + 20) + '" rx="170" ry="135" fill="url(#sg-' + palKey + '-glow)" opacity="0"/>' +
      '<g class="sv-si-backflames"></g>' +
      '<g class="sx-storm-impact-pillarwrap">' +
        '<path class="sx-storm-impact-pillar" d="" fill="url(#' + pG + ')" opacity="0"/>' +
        '<path class="sx-storm-impact-pillar" d="" fill="url(#' + pG + ')" opacity="0"/>' +
        '<path class="sx-storm-impact-pillar" d="" fill="url(#' + pG + ')" opacity="0"/>' +
        '<path class="sv-si-pinner" d="" fill="url(#' + pHotG + ')" opacity="0"/>' +
        '<path class="sv-si-pinner" d="" fill="url(#' + pHotG + ')" opacity="0"/>' +
        '<path class="sv-si-pinner" d="" fill="url(#' + pHotG + ')" opacity="0"/>' +
      '</g>' +
      '<g class="sv-si-pillarlobes"></g>';
    skillAttachDefs(root, defs);

    /* 双爆燃内核（带原生图集与放射火舌、碎晶火星） */
    var safeFloor = Math.min(floorY, 646);
    var b1 = skillVBurstKernel(root, defs, { x: end.x - 12, y: end.y + 24, floorY: safeFloor, palKey: 'ember', size: 210, lobes: 13, cutAngle: -28, atlasClass: 'sx-storm-impact-atlasnode', seed: seed, life: total });
    var b2 = skillVBurstKernel(root, defs, { x: end.x + 26, y: end.y + 40, floorY: safeFloor, palKey: 'molten', size: 138, lobes: 8, cutAngle: 30, atlasClass: 'sx-storm-impact-atlasnode', seed: seed + 31, bornAt: 18, life: total - 18 });

    var pillarWrap = root.querySelector('.sx-storm-impact-pillarwrap');
    var pEls = Array.prototype.slice.call(pillarWrap.querySelectorAll('.sx-storm-impact-pillar'));
    var piEls = Array.prototype.slice.call(pillarWrap.querySelectorAll('.sv-si-pinner'));
    var bloom = root.querySelector('.sv-si-bloom');
    /* 柱位避开意图卡矩形（敌人左上）与手牌顶 */
    var colsX = [end.x - 118, end.x - 36, end.x + 30];
    var colsTop = [end.y - 48, end.y - 64, end.y - 56], colsW = [28, 30, 23];

    var makeF = skillVFlameMaker(defs, 'ember'), plG = root.querySelector('.sv-si-pillarlobes'), pLobes = [], pLData = [];
    for (var i = 0; i < (isLite ? 9 : 16); i++) {
      var ci = i % 3, h1 = skillHash01(seed, i, 61), h2 = skillHash01(seed, i, 62);
      pLobes.push(makeF(plG, i % 2 === 0));
      pLData.push({ ci: ci, offX: (h1 - 0.5) * colsW[ci] * 2.6, offH: h2, per: 260 + h1 * 140, r: 15 + h2 * 13, rot: (h1 - 0.5) * 70, ph: i * 1.9 });
    }

    return new Promise(function (resolve) {
      skillFxClock(total, skillLiveAllowed(root, allowedExtra, eEl), function (age) {
        root.setAttribute('data-stage', age < 260 ? 'impact' : (age < total - 220 ? 'burn' : 'fade'));
        var rise = skillOutBack(skillUnit(age / 85), 1.35), fall = age < 230 ? 1 : Math.max(0, 1 - (age - 230) / 390);
        b1.paint(age); b2.paint(age);
        bloom.setAttribute('opacity', sn((age < 120 ? 0.4 + 0.5 * age / 120 : Math.max(0, 0.9 - (age - 120) / 520)) * fall));
        for (var p = 0; p < pEls.length; p++) {
          var d0 = p * 14, uA = skillUnit((age - d0) / 75), uF = age < 220 + p * 20 ? 1 : Math.max(0, 1 - (age - 220 - p * 20) / 370);
          var h = (floorY - colsTop[p]) * skillOut(uA) * (0.86 + 0.14 * uF) * (0.94 + 0.08 * Math.sin(age * 0.05 + p * 2));
          var top = floorY - h;
          var op = Math.min(1, uA * 3) * uF;
          pEls[p].setAttribute('d', skillVFlamePillarD(colsX[p], floorY, top, colsW[p], age * 0.022 + p * 2.1));
          pEls[p].setAttribute('opacity', sn(op * 0.94));
          piEls[p].setAttribute('d', skillVLensD(Math.max(8, h * 0.88), Math.max(0.8, colsW[p] * 0.34)));
          piEls[p].setAttribute('transform', 'translate(' + sn(colsX[p]) + ' ' + sn(floorY - h * 0.43) + ') rotate(90)');
          piEls[p].setAttribute('opacity', sn(op * 0.68));
        }
        for (var l = 0; l < pLobes.length; l++) {
          var ld = pLData[l], cxL = colsX[ld.ci];
          var prog = ((age * 1.15 + ld.offH * ld.per) % ld.per) / ld.per;
          var maxH = floorY - colsTop[ld.ci] - 10;
          var cfg = { x: cxL + ld.offX * (0.5 + prog * 0.8) * uOut(l, age), y: floorY - prog * maxH, vx: ld.offX * 0.4, vy: -45, r: ld.r * (1 - prog * 0.35), grow: 40, born: 0, life: ld.per, ph: ld.ph, sway: 6, stretch: 1.3, rot: ld.rot, rotAmp: 14, op: 0.9 };
          skillPaintFlameLobe(pLobes[l], cfg, (age + l * 23) % ld.per);
          var hop = Math.sin(Math.PI * prog) * Math.min(1, age / 40) * Math.max(0, 1 - (age - 420) / 280);
          pLobes[l].setAttribute('opacity', sn(Number(pLobes[l].getAttribute('opacity') || 0) * hop * 1.4));
        }
      }, function (completed) {
        skillCleanRoot(root);
        resolve(!!completed);
      });
    });
    function uOut(l, a) { return Math.min(1, a / 50); }
  }

  function impactAoeWhirl(def, eEl, info, allowedExtra) {
    if (!eEl || !skillEntryAllowed()) return Promise.resolve(false);
    info = info || {};
    var svg = skillEnsureDefs();
    if (!svg) return Promise.resolve(false);
    var pal = skillGetPalette('silver');
    var isLite = skillAnimLite(), sn = skillSnap;
    var end = skillChestPoint(eEl, svg, 0.5, 0.52), foot = skillFootPoint(eEl, svg);
    var floorY = Math.min(foot.y - 12, 640), cxB = end.x - 6, cyB = Math.max(end.y + 42, floorY - 108);
    var seed = skillMakeSeed('whirl:impact:' + (info.index || 0) + ':' + Math.round(cxB));
    var root = skillBeginRoot('sx-aoe-impact sx-aoe-whirl-impact skill-fx-impact', def.id, 'normal', 'silver', 'whirl-impact', 'aoe-impact');
    root.setAttribute('data-index', String(info.index || 0));
    var total = isLite ? 460 : 580;
    root.setAttribute('data-dur', total);
    var defs = skillPrivateDefs();
    var lensG = skillVLin(defs, 0, 0, 1, 0, [['0', '#3b6ea8', '0'], ['.18', pal.mid, '.85'], ['.45', pal.core, '.96'], ['.78', pal.hot, '1'], ['1', '#ffffff', '1']]);
    var fissD = skillRadialCracks(seed, 7, 26, 132, 2, 5);

    root.innerHTML =
      '<g class="sv-wi-ground">' +
        '<ellipse class="sv-wi-pool" cx="' + sn(cxB) + '" cy="' + sn(floorY) + '" rx="140" ry="16" fill="url(#sg-silver-pool)" opacity="0"/>' +
        '<g transform="translate(' + sn(cxB) + ' ' + sn(floorY) + ') scale(1,0.20)">' +
          '<path class="sv-wi-fg1" d="' + fissD + '" fill="none" stroke="' + pal.deep + '" stroke-width="16" stroke-linecap="round" opacity="0"/>' +
          '<path class="sv-wi-fg2" d="' + fissD + '" fill="none" stroke="' + pal.mid + '" stroke-width="7" stroke-linecap="round" opacity="0"/>' +
          '<path class="sv-wi-fg3" d="' + fissD + '" fill="none" stroke="' + pal.hot + '" stroke-width="2.6" stroke-linecap="round" opacity="0"/>' +
        '</g>' +
      '</g>' +
      '<ellipse class="sv-wi-bloom" cx="' + sn(cxB) + '" cy="' + sn(cyB) + '" rx="150" ry="125" fill="url(#sg-silver-glow)" opacity="0"/>' +
      '<g class="sx-whirl-impact-waveg">' +
        '<ellipse class="sx-whirl-impact-wave" cx="' + sn(cxB) + '" cy="' + sn(cyB + 18) + '" rx="20" ry="10" fill="none" stroke="' + pal.core + '" stroke-width="4" opacity="0"/>' +
        '<ellipse class="sx-whirl-impact-wave" cx="' + sn(cxB) + '" cy="' + sn(cyB + 18) + '" rx="20" ry="10" fill="none" stroke="' + pal.hot + '" stroke-width="2" opacity="0"/>' +
      '</g>' +
      '<g class="sv-wi-lobes"></g>' +
      '<g class="sv-wi-cuts" transform="translate(' + sn(cxB) + ' ' + sn(cyB) + ')">' +
        '<g class="sv-wi-c1" transform="rotate(-32)">' +
          '<path class="sx-whirl-impact-cut" d="" fill="' + pal.mid + '" opacity="0"/>' +
          '<path class="sv-wi-c1b" d="" fill="url(#' + lensG + ')" opacity="0"/>' +
          '<path class="sv-wi-c1d" d="" fill="#0d1b38" opacity="0"/>' +
          '<path class="sv-wi-c1w" d="" fill="#f2fdff" opacity="0"/>' +
          '<path class="sv-wi-c1r" d="" fill="none" stroke="' + pal.hot + '" stroke-width="2.2" stroke-linecap="round" opacity="0"/>' +
        '</g>' +
        '<g class="sv-wi-c2" transform="rotate(26)">' +
          '<path class="sx-whirl-impact-cut" d="" fill="' + pal.mid + '" opacity="0"/>' +
          '<path class="sv-wi-c2b" d="" fill="url(#' + lensG + ')" opacity="0"/>' +
          '<path class="sv-wi-c2w" d="" fill="#ffffff" opacity="0"/>' +
        '</g>' +
      '</g>' +
      '<g class="sv-wi-parts" transform="translate(' + sn(cxB) + ' ' + sn(cyB) + ')"></g>';
    skillAttachDefs(root, defs);

    /* A01 斩魂同源幽蓝星芒冷焰火舌（严格径向朝外） */
    var lobeG = root.querySelector('.sv-wi-lobes');
    var palFG = skillVRad(defs, [['0', pal.hot, '.95'], ['.28', pal.core, '.9'], ['.64', pal.mid, '.76'], ['1', pal.deep, '0']], '50%', '66%', '68%');
    var palCG = skillVRad(defs, [['0', '#ffffff', '1'], ['.45', pal.hot, '.9'], ['1', pal.core, '0']], '50%', '70%', '60%');
    var lobes = [], ldata = [], nLobe = isLite ? 10 : 18;
    for (var i = 0; i < nLobe; i++) {
      var la = (i + 0.2 * Math.sin(i * 2.4)) * Math.PI * 2 / nLobe + 0.15;
      var reach = 32 + 12 * (i % 4), ox = Math.cos(la) * reach, oy = Math.sin(la) * 0.82 * reach - 8;
      lobes.push(skillMakeTintedFlameNode(lobeG, palFG, palCG));
      ldata.push({ x: cxB, y: cyB, ox: ox, oy: oy, vx: ox * 1.35, vy: oy * 1.2 - 26, r: 22 + (i % 5) * 3.4, grow: 38, born: (i % 4) * 7, life: 430 + (i % 5) * 28, ph: i * 2.2, sway: 5, stretch: 1.36, rot: Math.atan2(ox, -oy) * 180 / Math.PI, rotAmp: 8, op: 0.92 });
    }

    var part = skillVParticleBurst(root.querySelector('.sv-wi-parts'), 'silver', seed + 17, {
      shards: isLite ? 7 : 11, sparks: isLite ? 14 : 26, motes: 10, chipScale: 0.92, darkFill: '#163264',
      angle: -0.55, spread: Math.PI * 1.6, floor: floorY - cyB, bornAt: 0, sparkAccent: '#e8fbff'
    });

    var bloom = root.querySelector('.sv-wi-bloom'), poolEl = root.querySelector('.sv-wi-pool');
    var fg1 = root.querySelector('.sv-wi-fg1'), fg2 = root.querySelector('.sv-wi-fg2'), fg3 = root.querySelector('.sv-wi-fg3');
    var c1 = root.querySelectorAll('.sv-wi-c1 > path'), c2 = root.querySelectorAll('.sv-wi-c2 > path');
    var waves = Array.prototype.slice.call(root.querySelectorAll('.sx-whirl-impact-wave'));

    return new Promise(function (resolve) {
      skillFxClock(total, skillLiveAllowed(root, allowedExtra, eEl), function (age) {
        root.setAttribute('data-stage', age < 210 ? 'cut' : 'fade');
        var fadeOut = age < 210 ? 1 : Math.max(0, 1 - (age - 210) / 300);
        bloom.setAttribute('opacity', sn(Math.max(0, 0.72 - age / 620) * fadeOut));
        poolEl.setAttribute('opacity', sn(Math.max(0, 0.85 - age / 560)));
        var fgOp = skillUnit(age / 35) * Math.max(0, 1 - age / 620);
        fg1.setAttribute('opacity', sn(fgOp * 0.6)); fg2.setAttribute('opacity', sn(fgOp * 0.85)); fg3.setAttribute('opacity', sn(fgOp));
        for (var li = 0; li < lobes.length; li++) skillPaintFlameLobe(lobes[li], ldata[li], age);
        /* 主切 -32°：宽幅冰蓝透镜（age=130 仍满峰） */
        var o1 = skillOut(skillUnit(age / 38)), cU1 = skillUnit((age - 195) / 230);
        var w1 = 17 * o1 * (1 - 0.88 * skillOut(cU1)), l1 = 268 * (0.88 + 0.12 * o1);
        var op1 = skillUnit(age / 14) * Math.max(0, 1 - Math.max(0, age - 200) / 240);
        c1[0].setAttribute('d', skillVLensD(l1 * 1.04, Math.max(0.4, w1 * 2.3))); c1[0].setAttribute('opacity', sn(op1 * 0.34));
        c1[1].setAttribute('d', skillVLensD(l1, Math.max(0.4, w1 * 1.2))); c1[1].setAttribute('opacity', sn(op1 * 0.96));
        c1[2].setAttribute('d', skillVLensD(l1 * 0.88, Math.max(0.2, w1 * 0.42))); c1[2].setAttribute('opacity', sn(op1 * 0.78));
        c1[3].setAttribute('d', skillVLensD(l1 * 0.92, Math.max(0.2, w1 * 0.36))); c1[3].setAttribute('opacity', sn(op1));
        var Lh = l1 * 0.5, wR = w1 * 1.15;
        c1[4].setAttribute('d', 'M' + sn(-Lh) + ',0 Q' + sn(-Lh * 0.3) + ',' + sn(-wR * 1.2) + ' ' + sn(Lh * 0.2) + ',' + sn(-wR) + ' Q' + sn(Lh * 0.65) + ',' + sn(-wR * 0.45) + ' ' + sn(Lh) + ',0 M' + sn(-Lh) + ',0 Q' + sn(-Lh * 0.5) + ',' + sn(wR * 0.65) + ' ' + sn(-Lh * 0.1) + ',' + sn(wR * 0.88) + ' Q' + sn(Lh * 0.5) + ',' + sn(wR * 0.5) + ' ' + sn(Lh) + ',0');
        c1[4].setAttribute('opacity', sn(op1 * 0.85));
        /* 副切 +26° */
        var a2 = age - 26, o2 = skillOut(skillUnit(a2 / 38)), cU2 = skillUnit((a2 - 175) / 210);
        var w2 = 11.5 * o2 * (1 - 0.88 * skillOut(cU2)), l2 = 212 * (0.88 + 0.12 * o2);
        var op2 = a2 < 0 ? 0 : skillUnit(a2 / 14) * Math.max(0, 1 - Math.max(0, a2 - 180) / 230);
        c2[0].setAttribute('d', skillVLensD(l2 * 1.05, Math.max(0.4, w2 * 2.2))); c2[0].setAttribute('opacity', sn(op2 * 0.32));
        c2[1].setAttribute('d', skillVLensD(l2, Math.max(0.4, w2 * 1.15))); c2[1].setAttribute('opacity', sn(op2 * 0.92));
        c2[2].setAttribute('d', skillVLensD(l2 * 0.9, Math.max(0.2, w2 * 0.36))); c2[2].setAttribute('opacity', sn(op2));
        for (var w = 0; w < waves.length; w++) {
          var u = skillUnit((age - w * 38) / 380), r = 32 + 112 * skillOut(u);
          waves[w].setAttribute('rx', sn(r)); waves[w].setAttribute('ry', sn(r * 0.34));
          waves[w].setAttribute('opacity', sn(u > 0 && u < 1 ? Math.pow(1 - u, 1.4) * 0.72 : 0));
        }
        part.paint(age);
      }, function (completed) {
        skillCleanRoot(root);
        resolve(!!completed);
      });
    });
  }

  /* ---------- 9.5.4 AOE 多段接续 v3（第二击）：火浪复燃 / 反向气环 ---------- */
  function playAoeEcho(def, els, optsOrAllowed) {
    if (!def || !skillEntryAllowed()) return Promise.resolve(false);
    var arr = Array.isArray(els) ? els.filter(Boolean) : (els ? [els] : []);
    var svg = skillEnsureDefs();
    if (!svg) return Promise.resolve(false);
    var norm = skillNormOpts(optsOrAllowed), extraOk = norm.allowedExtra;
    var isLite = skillAnimLite(), spd = skillSpeedScale(isLite, norm.opts), sn = skillSnap;
    var stageW = skillStageWidth(svg), S = skillClamp(skillStageHeight(svg) * 0.079, 62, 92);
    var palKey = def.palette || 'ember', pal = skillGetPalette(palKey);
    var seed = skillMakeSeed(String(def.id || 'aoe') + ':echo');

    if (def.variant === 'storm') {
      var maxX = -Infinity, minX = Infinity, footMax = 0;
      arr.forEach(function (el) {
        var tc = skillChestPoint(el, svg, 0.5, 0.52), tf = skillFootPoint(el, svg);
        maxX = Math.max(maxX, tc.x); minX = Math.min(minX, tc.x); footMax = Math.max(footMax, tf.y);
      });
      if (!arr.length) { minX = stageW * 0.2; maxX = stageW * 0.6; footMax = skillStageHeight(svg) * 0.62; }
      var botY = Math.min(skillStageHeight(svg) - 120, footMax - 6), topY = botY - S * 2.3;
      var x0 = Math.max(stageW * 0.12, minX - S * 3.0), x1 = Math.min(stageW - 140, maxX + S * 1.4);
      var dur = Math.max(300, Math.round((isLite ? 360 : 520) * spd));
      var root = skillBeginRoot('sx-aoe-echo sx-aoe-storm-echo skill-fx-echo', def.id, 'light', palKey, 'storm-echo', 'echo');
      root.setAttribute('data-stage', 'echo');
      root.setAttribute('data-echo', 'aoe');
      root.setAttribute('data-count', String(arr.length));
      root.setAttribute('data-dur', dur);
      var defs = skillPrivateDefs();
      var wg1 = skillVLin(defs, 0, 1, 0, 0, [['0', pal.mid, .15], ['.45', pal.core, .9], ['1', pal.hot, 1]]);
      root.innerHTML =
        '<ellipse class="sv-se-pool" cx="0" cy="' + sn(botY) + '" rx="' + sn(S * 2.2) + '" ry="' + sn(S * 0.2) +
        '" fill="url(#sg-' + palKey + '-pool)" opacity="0"/>' +
        '<path class="sv-se-w0" d="" fill="url(#' + wg1 + ')" opacity="0"/>' +
        '<path class="sv-se-w1" d="" fill="url(#' + wg1 + ')" opacity="0"/>' +
        '<g class="sv-se-atlas"></g><g class="sv-se-flames"></g><g class="sv-se-sparks"></g>';
      skillAttachDefs(root, defs);
      var se0 = root.querySelector('.sv-se-w0'), se1 = root.querySelector('.sv-se-w1'), poolEl = root.querySelector('.sv-se-pool');
      var atG = root.querySelector('.sv-se-atlas'), seAtlases = [];
      /* 回响火海改由 16 朵原生火舌与新月火浪弧承担，去大图集 */
      var lobes = [], flG = root.querySelector('.sv-se-flames');
      for (var l = 0; l < 16; l++) lobes.push({ n: skillMakeFlameNode(flG, l % 2 === 0), ox: (skillHash01(seed, l, 1) - 0.5) * S * 1.9, oy: -S * (0.2 + skillHash01(seed, l, 2) * 1.9), r: S * (0.2 + skillHash01(seed, l, 3) * 0.13), per: 250 + l * 11, ph: l * 2.1 });
      return new Promise(function (resolve) {
        skillFxClock(dur, skillLiveAllowed(root, extraOk, null), function (age) {
          var p = skillOut(skillUnit(age / (dur * 0.88))), fade = Math.pow(1 - skillUnit(age / dur), 1.15), alpha = skillUnit(age / 45) * fade;
          var wx = x0 + (x1 - x0) * p;
          se0.setAttribute('d', skillVCrescentFlameD(wx - S * 1.1, botY - S * 0.3, wx + S * 0.45, topY + S * 0.1, S * 0.55, S * 0.28, S * 0.06, age * 0.025)); se0.setAttribute('opacity', sn(alpha * 0.8));
          se1.setAttribute('d', skillVCrescentFlameD(wx - S * 0.7, botY - S * 0.55, wx + S * 0.25, topY + S * 0.5, S * 0.45, S * 0.18, S * 0.05, age * 0.03 + 2)); se1.setAttribute('opacity', sn(alpha * 0.88));
          poolEl.setAttribute('cx', sn(wx - S * 0.5)); poolEl.setAttribute('opacity', sn(alpha * 0.9));
          for (var i = 0; i < seAtlases.length; i++) seAtlases[i].n.paint(Math.floor((age + i * 130) % 450 / 450 * 24), 0.9, alpha * 0.85, i * 60 + age * 0.2, wx + seAtlases[i].ox, (topY + botY) * 0.5);
          for (var k = 0; k < lobes.length; k++) {
            var ld = lobes[k], cfg = { x: wx + ld.ox, y: botY + ld.oy, vx: 50, vy: -40, r: ld.r, grow: 40, born: 0, life: ld.per, ph: ld.ph, sway: 5, stretch: 1.25, rot: -15, rotAmp: 12, op: 0.92 };
            skillPaintFlameLobe(ld.n, cfg, (age + k * 31) % ld.per);
            ld.n.setAttribute('opacity', sn(Number(ld.n.getAttribute('opacity') || 0) * alpha));
          }
        }, function (completed) { skillCleanRoot(root); resolve(!!completed); });
      });
    }

    /* whirl echo：反向小气环掠过（同源银蓝刀弧+冷蓝火星） */
    var c = skillChestPoint(document.getElementById('playerActor') || arr[0] || document.body, svg, 0.56, 0.5);
    var cyW = c.y + S * 0.2, mR = skillClamp(skillStageHeight(svg) * 0.25, 160, 265);
    var dur2 = Math.max(260, Math.round((isLite ? 300 : 420) * spd));
    var root2 = skillBeginRoot('sx-aoe-echo sx-aoe-whirl-echo skill-fx-echo', def.id, 'light', palKey, 'whirl-echo', 'echo');
    root2.setAttribute('data-stage', 'echo');
    root2.setAttribute('data-echo', 'aoe');
    root2.setAttribute('data-count', String(arr.length));
    root2.setAttribute('data-dur', dur2);
    var defs2 = skillPrivateDefs();
    var oG = skillRGrad(defs2, [['0', pal.mid, .2], ['.45', pal.core, .9], ['1', '#ffffff', 1]]);
    root2.innerHTML =
      '<path class="sx-whirl-echo-a" d="" fill="url(#' + oG.id + ')" opacity="0"/>' +
      '<path class="sx-whirl-echo-b" d="" fill="url(#' + oG.id + ')" opacity="0"/>' +
      '<path class="sx-whirl-echo-g" d="" fill="' + pal.hot + '" opacity="0"/>' +
      '<g class="sv-we-sparks"></g>';
    skillAttachDefs(root2, defs2);
    var ea = root2.querySelector('.sx-whirl-echo-a'), eb = root2.querySelector('.sx-whirl-echo-b'), eg = root2.querySelector('.sx-whirl-echo-g');
    var spList = skillBurstSparks({ cx: c.x, cy: cyW, count: 24, seed: seed + 3, angle: -0.4, spread: Math.PI * 2, speedMin: 160, speedMax: 460, g: 360, drag: 0.7, lifeMin: 260, lifeMax: 460, bornAt: 20, delaySpread: dur2 * 0.5, sizeMin: 1.3, sizeMax: 2.6, colors: [pal.hot, pal.core, '#ffffff'], jitter: mR * 0.4 });
    var spF = new SkillParticleField(root2.querySelector('.sv-we-sparks'), spList, palKey);
    return new Promise(function (resolve) {
      skillFxClock(dur2, skillLiveAllowed(root2, extraOk, null), function (age) {
        var wU = skillUnit(age / dur2), fade = Math.pow(1 - wU, 1.2), rot = -0.8 - wU * 3.8, R = mR * (0.72 + 0.28 * wU);
        function smp(a0, a1, r) { return function (u) { var a = a0 + (a1 - a0) * u; return { x: c.x + Math.cos(a) * r, y: cyW + Math.sin(a) * r * 0.52 }; }; }
        ea.setAttribute('d', skillRibbonD(smp(rot, rot - 3.4, R), 0, 1, function (u) { return S * 0.24 * Math.sin(Math.PI * u); }, null, 26));
        ea.setAttribute('opacity', sn(skillUnit(age / 40) * fade * 0.85));
        eb.setAttribute('d', skillRibbonD(smp(rot - 0.5, rot - 2.8, R * 0.84), 0, 1, function (u) { return S * 0.14 * Math.sin(Math.PI * u); }, null, 24));
        eb.setAttribute('opacity', sn(skillUnit(age / 40) * fade * 0.9));
        eg.setAttribute('d', skillRibbonD(smp(rot, rot - 3.4, R), 0, 1, function (u) { return S * 0.045 * Math.sin(Math.PI * u); }, null, 26));
        eg.setAttribute('opacity', sn(skillUnit(age / 40) * fade * 0.95));
        spF.paint(age);
      }, function (completed) { skillCleanRoot(root2); resolve(!!completed); });
    });
  }

  /* AOE 总入口：按 variant 分流（storm / whirl） */
  function playAoeFX(card, fromEl, els, optsOrAllowed) {
    card = card || {};
    var norm = skillNormOpts(optsOrAllowed), opts = norm.opts;
    var def = skillAoeOf(card);
    if (!def && opts.variant) {
      def = { id: card.id || ('aoe-' + opts.variant), variant: opts.variant, palette: opts.palette || 'ember', weight: opts.weight || 'heavy', windupMs: opts.windupMs, sweepMs: opts.sweepMs };
    }
    if (!def) return Promise.resolve(false);
    var targets = Array.isArray(els) ? els.filter(Boolean) : (els ? [els] : []);
    if (!fromEl || !targets.length || !skillEntryAllowed()) return Promise.resolve(false);
    if (def.variant === 'whirl') return playAoeWhirl(def, fromEl, targets, opts, norm.allowedExtra);
    return playAoeStorm(def, fromEl, targets, opts, norm.allowedExtra);
  }

/* ---------- 9.5.5 v3.5 批次B二次重做·防护 12 张（黑曜壁垒/焚心咒印同源工艺） ---------- */
  /* ---------- 9.5.5 防护牌重制公共辅助（三角切面晶块/王冠/流光丝带束/环绕火舌/上升星尘） ---------- */
  /* 任意四边形 4 三角面法线光照（砖石/甲块/王座构件立体切面） */
  function skillVQuadFacetHtml(p0, p1, p2, p3, cols) {
    var cx = (p0[0] + p1[0] + p2[0] + p3[0]) / 4, cy = (p0[1] + p1[1] + p2[1] + p3[1]) / 4;
    var pts = [p0, p1, p2, p3], out = '';
    for (var k = 0; k < 4; k++) {
      var A = pts[k], B = pts[(k + 1) % 4], mx = (A[0] + B[0]) * 0.5 - cx, my = (A[1] + B[1]) * 0.5 - cy;
      var ml = Math.hypot(mx, my) || 1; mx /= ml; my /= ml;
      var lit = mx * (-0.48) + my * (-0.87), t = (lit + 1) / 2;
      var col = t <= 0.76 ? skillMixHex(cols.cDark, cols.cMid, Math.pow(t / 0.76, 1.15)) : skillMixHex(cols.cMid, cols.cSpec, (t - 0.76) / 0.24);
      out += '<polygon points="' + cx.toFixed(1) + ',' + cy.toFixed(1) + ' ' + A[0].toFixed(1) + ',' + A[1].toFixed(1) + ' ' + B[0].toFixed(1) + ',' + B[1].toFixed(1) + '" fill="' + col + '"/>';
    }
    var pd = 'M' + p0[0].toFixed(1) + ',' + p0[1].toFixed(1) + 'L' + p1[0].toFixed(1) + ',' + p1[1].toFixed(1) + 'L' + p2[0].toFixed(1) + ',' + p2[1].toFixed(1) + 'L' + p3[0].toFixed(1) + ',' + p3[1].toFixed(1) + 'Z';
    return { tris: out, polyD: pd };
  }

  /* 流光丝带束：count 条贝塞尔流光丝带（外辉光带 + 内亮芯 + 跑动光珠），像素坐标 */
  function skillVThreadFlow(parent, count, opts) {
    opts = opts || {};
    var pal = skillGetPalette(opts.palKey || 'silver'), sn = skillSnap;
    var bands = [], cores = [], orbs = [];
    for (var i = 0; i < count; i++) {
      var b = document.createElementNS(SVG_NS, 'path'), c = document.createElementNS(SVG_NS, 'path');
      b.setAttribute('fill', pal.core); b.setAttribute('opacity', '0');
      c.setAttribute('fill', pal.hot); c.setAttribute('opacity', '0');
      parent.appendChild(b); parent.appendChild(c); bands.push(b); cores.push(c);
      var trio = [];
      for (var k = 0; k < 3; k++) {
        var o = document.createElementNS(SVG_NS, 'circle');
        o.setAttribute('r', (1.8 + (k === 0 ? 0.8 : 0)).toFixed(2));
        o.setAttribute('fill', k === 0 ? '#fffbe8' : pal.hot);
        o.setAttribute('opacity', '0');
        parent.appendChild(o); trio.push(o);
      }
      orbs.push(trio);
    }
    function bez(p0, pc, p1, u) {
      var v = 1 - u;
      return { x: v * v * p0.x + 2 * v * u * pc.x + u * u * p1.x, y: v * v * p0.y + 2 * v * u * pc.y + u * u * p1.y };
    }
    return function (age, alpha) {
      for (var i = 0; i < count; i++) {
        var p0 = opts.from(i, age), p1 = opts.to(i, age);
        var mx = (p0.x + p1.x) * 0.5, my = (p0.y + p1.y) * 0.5;
        var dx = p1.x - p0.x, dy = p1.y - p0.y, L = Math.hypot(dx, dy) || 1;
        var bend = (opts.bend != null ? opts.bend : 36) * Math.sin(age * 0.0055 + i * 1.9) + (opts.bend0 || 0);
        var pc = { x: mx + (-dy / L) * bend, y: my + (dx / L) * bend - (opts.lift || 0) };
        var w0 = (opts.width || 7) * (0.82 + 0.22 * Math.sin(age * 0.008 + i * 2.3));
        var smp = (function (a, m, b2) { return function (u) { return bez(a, m, b2, u); }; })(p0, pc, p1);
        bands[i].setAttribute('d', skillRibbonD(smp, 0.02, 0.98, function (u) { return w0 * Math.pow(Math.sin(Math.PI * u), 0.7); }, null, 20));
        bands[i].setAttribute('opacity', sn(alpha * 0.42));
        cores[i].setAttribute('d', skillRibbonD(smp, 0.05, 0.95, function (u) { return w0 * 0.28 * Math.sin(Math.PI * u); }, null, 20));
        cores[i].setAttribute('opacity', sn(alpha * 0.92));
        for (var k = 0; k < 3; k++) {
          var u = (age * 0.0015 + i * 0.27 + k / 3) % 1, pt = bez(p0, pc, p1, u);
          orbs[i][k].setAttribute('cx', sn(pt.x)); orbs[i][k].setAttribute('cy', sn(pt.y));
          orbs[i][k].setAttribute('opacity', sn(alpha * Math.sin(Math.PI * u) * 0.95));
        }
      }
    };
  }

  /* 环绕火舌群（循环喷涌，用染色径向渐变火舌保持配色；朝向按椭圆法线） */
  function skillVFlameOrbit(parent, defs, palKey, count, o) {
    o = o || {};
    var makeF = skillVFlameMaker(defs, palKey), list = [];
    for (var i = 0; i < count; i++) {
      var h1 = skillHash01(o.seed || 11, i, 3), h2 = skillHash01(o.seed || 11, i, 4);
      list.push({ node: makeF(parent, i % 3 === 0), a0: (i / count) * Math.PI * 2 + (h1 - 0.5) * 0.2, h1: h1, h2: h2, per: 260 + h1 * 150, r: (o.r || 20) * (0.75 + 0.5 * h2) });
    }
    return function (age, alpha) {
      for (var i = 0; i < list.length; i++) {
        var f = list[i], a = f.a0 + age * (o.orbitSpd || 0.00045);
        var rx = (o.rx || 110) * (o.rMul || 1), ry = (o.ry || 110) * (o.rMul || 1);
        var bx = o.cx + Math.cos(a) * rx, by = o.cy + Math.sin(a) * ry;
        var outAng = o.outward === false ? -90 : (Math.atan2(Math.sin(a), Math.cos(a)) * 180 / Math.PI + 90);
        var t = (age * 1.1 + i * 47) % f.per;
        var cfg = { x: bx, y: by, vx: o.vx || 0, vy: o.vy != null ? o.vy : -28, r: f.r, grow: 45, born: 0, life: f.per, ph: i * 1.7, sway: 4, stretch: 1.28, rot: outAng, rotAmp: 12, op: 0.86 };
        skillPaintFlameLobe(f.node, cfg, t);
        f.node.setAttribute('opacity', sn(skillUnit(alpha * (0.7 + 0.3 * Math.sin(age * 0.01 + i)))));
      }
    };
    function sn(v) { return skillSnap(v); }
  }

  /* 持续升腾/飘散的星尘流（纯解析抛物线循环，countVisible 计入 circle） */
  function skillVRisingMotes(parent, palKey, count, seed, o) {
    o = o || {};
    var pal = skillGetPalette(palKey), sn = skillSnap, els = [], data = [];
    for (var i = 0; i < count; i++) {
      var c = document.createElementNS(SVG_NS, 'circle');
      c.setAttribute('r', (1.2 + skillHash01(seed, i, 21) * 1.7).toFixed(2));
      c.setAttribute('fill', i % 3 === 0 ? (o.accentCol || pal.hot) : (i % 3 === 1 ? pal.hot : pal.core));
      c.setAttribute('opacity', '0');
      parent.appendChild(c); els.push(c);
      data.push({ h1: skillHash01(seed, i, 22), h2: skillHash01(seed, i, 23), h3: skillHash01(seed, i, 24), per: 620 + skillHash01(seed, i, 25) * 480 });
    }
    return function (age, alpha) {
      for (var i = 0; i < els.length; i++) {
        var d = data[i], u = ((age + d.h3 * d.per) % d.per) / d.per;
        var p = o.place(i, u, d, age);
        els[i].setAttribute('cx', sn(p[0])); els[i].setAttribute('cy', sn(p[1]));
        els[i].setAttribute('opacity', sn(alpha * Math.pow(Math.sin(Math.PI * u), 0.8) * 0.9));
      }
    };
  }

  /* 立体锥刺扇（3D 光照晶刺：根部贴在椭圆周围，尖端沿外法线刺出） */
  function skillVSpikeFan(parent, count, o) {
    var spikes = [], gEls = [];
    for (var i = 0; i < count; i++) {
      var g = document.createElementNS(SVG_NS, 'g');
      var len = o.lenMin + (o.lenMax - o.lenMin) * (0.35 + 0.65 * skillHash01(o.seed || 3, i, 31)) * ((i % 2) ? 1 : 0.82);
      var w = (o.w || 10) * (0.85 + 0.3 * (i % 3) / 2);
      g.innerHTML = skillVSpike3DHtml(0, 0, len, 0, w, o.cols) +
        '<path d="M' + (len * 0.18).toFixed(1) + ',0 L' + len.toFixed(1) + ',0" stroke="' + o.cols.cSpec + '" stroke-width="1.1" stroke-opacity=".7" fill="none"/>';
      g.setAttribute('opacity', '0');
      parent.appendChild(g); gEls.push(g); spikes.push({ aDeg: o.aStart + (o.aEnd - o.aStart) * (count > 1 ? i / (count - 1) : 0.5), len: len, delay: (i % 7) * (o.stagger || 14) });
    }
    var sn = skillSnap;
    return function (age, alpha) {
      for (var i = 0; i < gEls.length; i++) {
        var sp = spikes[i], u = skillUnit((age - (o.delay || 20) - sp.delay) / (o.growMs || 120));
        var sc = skillOutBack(u, 1.9);
        if (o.pulses) {
          for (var p = 0; p < o.pulses.length; p++) { var dt = age - o.pulses[p]; if (dt >= -20 && dt < 120) sc += 0.22 * Math.exp(-Math.pow((dt - 12) / 32, 2)); }
        }
        var rad = sp.aDeg * Math.PI / 180;
        var bx = o.cx + Math.cos(rad) * o.rx, by = o.cy + Math.sin(rad) * o.ry;
        var ang = o.radialAngle === false ? sp.aDeg : Math.atan2(Math.sin(rad) * o.rx, Math.cos(rad) * o.ry) * 180 / Math.PI - 90 + 90;
        if (o.radialAngle !== false) {
          /* 椭圆外法线方向 */
          var nx = Math.cos(rad) / (o.rx || 1), ny = Math.sin(rad) / (o.ry || 1);
          ang = Math.atan2(ny, nx) * 180 / Math.PI;
        }
        gEls[i].setAttribute('transform', 'translate(' + sn(bx) + ' ' + sn(by) + ') rotate(' + sn(ang) + ') scale(' + sn(Math.max(0, sc)) + ')');
        gEls[i].setAttribute('opacity', sn(u > 0 ? alpha * Math.min(1, u * 3) : 0));
      }
    };
  }

  /* B03 铁誓：星银切面誓盾 + 三道誓约金丝汇聚 + 银蓝星焰 */
/* 子盾挂载器：外层定位旋转、内层由 skillVBindCrystalShield 驱动组装 */
function skillVMountShield(parent, cls, outline, seeds, cols, palKey, goldCol, bossMode, cx, cy, S, rotDeg, assembleMs) {
  var sh = skillVCrystalShieldHtml(cls, outline, seeds, cols, palKey, goldCol, bossMode || 'diamond');
  var pos = document.createElementNS(SVG_NS, 'g');
  pos.setAttribute('transform', 'translate(' + skillSnap(cx) + ' ' + skillSnap(cy) + ') rotate(' + skillSnap(rotDeg || 0) + ')');
  pos.innerHTML = '<g class="sv-sh-wrap">' + sh.html + '</g>';
  parent.appendChild(pos);
  var p = skillVBindCrystalShield(pos, cls, S, 0, 0, { assembleMs: assembleMs || 200, startFloorY: S * 1.2 });
  return { el: pos, paint: p, sh: sh };
}
/* 柔光径向背晕（中心柔光向外渐隐，不遮角色） */
function skillVSoftAura(parent, defs, cx, cy, rx, ry, palKey) {
  var pal = skillGetPalette(palKey);
  var id = skillVRad(defs, [['0', pal.hot, '.42'], ['.42', pal.core, '.24'], ['.75', pal.mid, '.1'], ['1', pal.deep, '0']], '50%', '50%', '50%');
  var e = document.createElementNS(SVG_NS, 'ellipse');
  e.setAttribute('cx', skillSnap(cx)); e.setAttribute('cy', skillSnap(cy));
  e.setAttribute('rx', skillSnap(rx)); e.setAttribute('ry', skillSnap(ry));
  e.setAttribute('fill', 'url(#' + id + ')');
  parent.appendChild(e);
  return e;
}
/* 尖顶哥特塔盾轮廓与种子 */
var SOB_OUT = [[-0.58, -0.86], [0, -1.24], [0.58, -0.86], [0.67, 0.3], [0, 1.2], [-0.67, 0.3]];
var SOB_SEED = [[0, -0.98], [-0.42, -0.56], [0.42, -0.56], [-0.18, -0.1], [0.28, 0.08], [-0.46, 0.52], [0.46, 0.52], [0, 0.88]];

function wardBIronoath(wdef, targetEl, opts, extraOk) {
    return skillVWardRun({
      wdef: wdef, targetEl: targetEl, opts: opts, extraOk: extraOk, variant: 'ironoath', palKey: 'silver', total: 760, disAt: 560,
      bodyCls: 'sx-oathb-wall', sigilScale: 1.66, sigilCol: '#bfe6ff', sigilOpts: { arcs: 8, starN: 4, petals: 0, rDots: 12 },
      build: function (ctx) {
        var defs = ctx.defs, g = ctx.g, sn = ctx.sn, S = g.S;
        var bg = skillVSoftAura(ctx.under, defs, g.cx + 72, g.cy + 20, S * 2.5, S * 2.5, 'silver');
        /* 盾后银蓝寒焰背焰（放大火舌尺寸 sizeK 1.75，从主盾与左右卫盾背后喷薄而出） */
        var backFlame = skillVStreamFlames(ctx.under, defs, 'silver', g.cx + 70, 620, 270, 236, 42, 311, -90, 32, 1.75);

        var cols = { cDark: '#101d32', cMid: '#3d608c', cSpec: '#d8eeff', seam: '#8ec6ff' };
        var shL = skillVMountShield(ctx.body, 'sb3l', SOB_OUT, SOB_SEED, cols, 'silver', '#e6c26c', 'diamond', g.cx - 34, g.cy + 56, S * 0.6, -14, 190);
        var shR = skillVMountShield(ctx.body, 'sb3r', SOB_OUT, SOB_SEED, cols, 'silver', '#e6c26c', 'diamond', g.cx + 178, g.cy + 50, S * 0.64, 11, 210);
        var shM = skillVMountShield(ctx.body, 'sb3m', SOB_OUT, SOB_SEED, { cDark: '#132740', cMid: '#4b78a8', cSpec: '#edf7ff', seam: '#a6dcff' }, 'silver', '#f2ce74', 'diamond', g.cx + 74, g.cy + 10, S * 1.0, -3, 180);

        /* 三盾背后银色誓约外光环（衬托三面主从塔盾，增添立体感） */
        var haloR = S * 1.72;
        var haloG = document.createElementNS(SVG_NS, 'g');
        haloG.innerHTML = '<circle cx="0" cy="0" r="' + sn(haloR) + '" fill="none" stroke="#8ec8ff" stroke-width="7" stroke-opacity="0.14"/>' +
          '<circle cx="0" cy="0" r="' + sn(haloR) + '" fill="none" stroke="#dcefff" stroke-width="1.6" stroke-opacity="0.65"/>' +
          '<circle cx="0" cy="0" r="' + sn(haloR + 8) + '" fill="none" stroke="#f2ce74" stroke-width="1" stroke-dasharray="3 7" stroke-opacity="0.7"/>';
        ctx.body.insertBefore(haloG, shL.el);

        var goldArc1 = skillVSmoothD([[g.fx - 48, g.fy - 8], [g.cx + 58, g.fy + 2], [g.cx + 210, g.cy + 96], [g.cx + 232, g.cy - 12], [g.cx + 150, g.cy - 96]]);
        var goldArc2 = skillVSmoothD([[g.fx - 64, g.fy - 22], [g.cx + 30, g.cy + 126], [g.cx + 182, g.cy + 118], [g.cx + 238, g.cy + 26]]);
        ctx.body.insertAdjacentHTML('beforeend', skillVGlowStroke('sv-oathg1', goldArc1, 'gold', 0.72) + skillVGlowStroke('sv-oathg2', goldArc2, 'gold', 0.58));
        var g1p = Array.prototype.slice.call(ctx.body.querySelectorAll('.sv-oathg11,.sv-oathg12,.sv-oathg13'));
        var g2p = Array.prototype.slice.call(ctx.body.querySelectorAll('.sv-oathg21,.sv-oathg22,.sv-oathg23'));

        var beads = [];
        for (var b = 0; b < 10; b++) {
          var c = document.createElementNS(SVG_NS, 'circle');
          c.setAttribute('r', b % 2 ? '2.2' : '3.2'); c.setAttribute('fill', b % 2 ? '#fff3c4' : '#f3cb66'); c.setAttribute('opacity', '0');
          ctx.body.appendChild(c); beads.push(c);
        }
        var sampleP = [];
        var allP = ctx.body.querySelectorAll('path');
        for (var i = 0; i < allP.length; i++) {
          var ca = allP[i].getAttribute('class') || '';
          if (ca.indexOf('sv-oathg11') === 0 || ca.indexOf('sv-oathg21') === 0) sampleP.push({ p: allP[i], L: allP[i].getTotalLength() });
        }
        return function (age, fade) {
          bg.setAttribute('opacity', sn(skillUnit(age / 140) * 0.85 * fade));
          backFlame.paint(age, fade);
          shL.paint(age, fade); shR.paint(age - 20, fade); shM.paint(age + 12, fade);
          haloG.setAttribute('transform', 'translate(' + sn(g.cx + 74) + ' ' + sn(g.cy + 14) + ') rotate(' + sn(age * 0.04) + ')');
          haloG.setAttribute('opacity', sn(skillUnit((age - 60) / 160) * fade));
          var go = skillUnit((age - 60) / 140) * fade;
          for (var k = 0; k < g1p.length; k++) g1p[k].setAttribute('opacity', sn(go * [0.2, 0.7, 0.9][k % 3]));
          for (var k2 = 0; k2 < g2p.length; k2++) g2p[k2].setAttribute('opacity', sn(go * [0.18, 0.62, 0.82][k2 % 3]));
          for (var j = 0; j < beads.length; j++) {
            var sp = sampleP[j % 2], u = ((age * 0.0008 + j / 10) % 1);
            if (!sp || age < 110) { beads[j].setAttribute('opacity', '0'); continue; }
            var pt = sp.p.getPointAtLength(u * sp.L);
            beads[j].setAttribute('cx', sn(pt.x)); beads[j].setAttribute('cy', sn(pt.y));
            beads[j].setAttribute('opacity', sn(Math.pow(Math.sin(Math.PI * u), 0.6) * 0.92 * fade));
          }
        };
      }
    });
  }

function wardBTiebi(wdef, targetEl, opts, extraOk) {
    return skillVWardRun({
      wdef: wdef, targetEl: targetEl, opts: opts, extraOk: extraOk, variant: 'ironwall', palKey: 'silver', total: 800, disAt: 600,
      bodyCls: 'sx-ironwall-shieldwrap', sigilScale: 1.8, sigilCol: '#9fd8ff', sigilOpts: { arcs: 10, starN: 6, petals: 0, rDots: 18 },
      build: function (ctx) {
        var defs = ctx.defs, g = ctx.g, sn = ctx.sn, S = g.S;
        var cx = g.cx + 70, cy = g.cy + 24, scaleS = S * 0.9;
        var bg = skillVSoftAura(ctx.under, defs, cx + 10, cy + 4, S * 2.3, S * 2.2, 'silver');
        var outl = [[-0.94, -0.86], [0.94, -0.86], [1.12, -0.4], [1.04, 0.44], [0, 1.08], [-1.04, 0.44], [-1.12, -0.4]];
        var seeds = [[-0.52, -0.42], [0, -0.5], [0.52, -0.42], [-0.54, 0.2], [0.02, 0.14], [0.54, 0.2], [0, 0.72]];
        var cols = { cDark: '#151c27', cMid: '#3a4b60', cSpec: '#c6dcf2', seam: '#6f93b8' };
        var sh = skillVMountShield(ctx.body, 'sb4', outl, seeds, cols, 'silver', '#d8b05a', 'diamond', cx, cy, scaleS, -3, 190);
        var wrapEl = sh.el.querySelector('.sv-sh-wrap');
        var straps = document.createElementNS(SVG_NS, 'g');
        straps.innerHTML =
          '<path d="M-0.95,-0.72 L0.72,0.82 L0.58,0.98 L-1.04,-0.56 Z" fill="#202b3a" stroke="#c8a24e" stroke-width="0.024"/>' +
          '<path d="M0.95,-0.72 L-0.72,0.82 L-0.58,0.98 L1.04,-0.56 Z" fill="#1c2634" stroke="#c8a24e" stroke-width="0.024"/>' +
          '<rect x="-1.06" y="-0.96" width="0.28" height="0.23" fill="#2b3849" stroke="#d8b05a" stroke-width="0.025"/>' +
          '<rect x="0.78" y="-0.96" width="0.28" height="0.23" fill="#2b3849" stroke="#d8b05a" stroke-width="0.025"/>' +
          skillVRivetsHtml([[-0.92, -0.84], [0.92, -0.84], [-0.74, 0.32], [0.74, 0.32], [-0.36, 0.48], [0.36, 0.48]], 0.034, '#e8c56c');
        wrapEl.insertBefore(straps, wrapEl.querySelector('.sb4-boss'));

        /* 4 根粗短黑铁破城重锥：根部向内埋入盾体 14px，铁箍与锥根完全嵌在盾面内无悬空 */
        var spikes = [];
        var spDefs = [
          [cx + scaleS * 0.56, cy - scaleS * 0.84, -38, 50, 14],
          [cx + scaleS * 0.98, cy - scaleS * 0.32, -10, 58, 15.5],
          [cx + scaleS * 0.94, cy + scaleS * 0.26, 22, 54, 14.5],
          [cx + scaleS * 0.46, cy + scaleS * 0.72, 48, 44, 12.5]
        ];
        for (var i = 0; i < spDefs.length; i++) {
          var sd = spDefs[i];
          spikes.push({ sp: skillVSpike3Make(ctx.body, sd[3], sd[4], '#0e1520', '#314762', '#8fc2ff', null), x: sd[0], y: sd[1], dir: sd[2], delay: 60 + i * 34 });
        }

        /* 盾右缘迎击点的白炽受力星芒闪光（余烬飞弹同源体积火舌团，冷银蓝染色） */
        var hitX = cx + scaleS * 1.02, hitY = cy - 8;
        var impactStar = skillVStarCore(ctx.body, defs, { x: hitX, y: hitY, size: 132, palKey: 'silver', delay: 90, seed: 44, cutAngle: -34, lobes: 14 });

        /* 向右前方敌人方向推出的三道新月弯刃反震冲击波（主预览帧恒定清晰递进排开 + 律动推进，绝不闪没） */
        var shockArcs = [];
        for (var r = 0; r < 3; r++) {
          var pg = document.createElementNS(SVG_NS, 'g');
          pg.innerHTML = '<path d="M-30,-76 Q54,0 -30,76 Q6,0 -30,-76 Z" fill="#2f9dff" opacity="0.32"/>' +
            '<path d="M-30,-76 Q54,0 -30,76 Q6,0 -30,-76 Z" fill="#7fd2ff" stroke="#c4f0ff" stroke-width="1.6"/>' +
            '<path d="M-24,-62 Q36,0 -24,62 Q4,0 -24,-62 Z" fill="#effcff"/>';
          ctx.body.appendChild(pg); shockArcs.push(pg);
        }
        var parts = skillVParticleBurst(ctx.body, 'silver', 441, { shards: 8, chipScale: 0.95, darkFill: '#1a2638', sparks: 22, motes: 6, angle: 0, spread: Math.PI * 0.85, floor: 636 - hitY, bornAt: 120, sparkSpread: 70 });

        return function (age, fade) {
          bg.setAttribute('opacity', sn(skillUnit(age / 140) * 0.7 * fade));
          sh.paint(age, fade, 1);
          var recoil = 0;
          for (var q = 0; q < 2; q++) { var dt = age - (190 + q * 165); if (dt > 0 && dt < 160) recoil += Math.sin(dt * 0.06) * Math.exp(-dt / 70) * 6; }
          for (var i = 0; i < spikes.length; i++) {
            var it = spikes[i], u = skillUnit((age - it.delay) / 150);
            var sc = skillOutBack(u, 1.6);
            it.sp.set(it.x + recoil * 0.55, it.y + recoil * 0.12, it.dir, Math.max(0.01, sc), u * fade);
          }
          impactStar.paint(age, fade);
          for (var k = 0; k < shockArcs.length; k++) {
            var uIn = skillUnit((age - 110 - k * 45) / 120);
            var flow = Math.sin(age * 0.009 - k * 0.85);
            var xx = hitX + 40 + k * 44 + flow * 9, sc2 = (1.02 - k * 0.15) * (0.75 + 0.25 * uIn);
            shockArcs[k].setAttribute('transform', 'translate(' + sn(xx) + ' ' + sn(hitY) + ') scale(' + sn(sc2 * 0.9) + ' ' + sn(sc2) + ')');
            shockArcs[k].setAttribute('opacity', sn(uIn * (0.98 - k * 0.14) * fade));
          }
          parts.paint(age * 0.85);
        };
      }
    });
  }

function wardBBramble(wdef, targetEl, opts, extraOk) {
    return skillVWardRun({
      wdef: wdef, targetEl: targetEl, opts: opts, extraOk: extraOk, variant: 'bramble', palKey: 'verdant', total: 800, disAt: 610,
      bodyCls: 'sx-bramble-vines', sigilScale: 1.66, sigilCol: '#7df2a8', sigilOpts: { arcs: 8, starN: 5, petals: 8, rDots: 16 },
      build: function (ctx) {
        var defs = ctx.defs, g = ctx.g, sn = ctx.sn, fx = g.fx, fy = Math.min(g.fy, 640);
        var bg = skillVSoftAura(ctx.under, defs, fx + 6, g.cy + 30, g.S * 1.9, g.S * 2.2, 'verdant');
        /* 铁律：所有藤节点 y>=472（下巴以下）或严格在身体外侧，绝不触碰头盔脸 (y 398..452) 与蓝剑 (y<365)！ */
        var vineCols = { bark: '#071209', body: '#1b3a1e', hi: '#3d8c50' };
        var vSpecs = [
          { w: 12.5, pts: [[fx - 44, fy - 2], [fx - 52, fy - 26], [fx - 20, fy - 46], [fx + 28, fy - 54], [fx + 46, fy - 76], [fx + 20, fy - 98], [fx - 24, fy - 106], [fx - 42, fy - 120], [fx - 20, fy - 133], [fx + 14, fy - 136]] },
          { w: 10.5, pts: [[fx + 34, fy - 2], [fx + 52, fy - 30], [fx + 42, fy - 62], [fx + 54, fy - 94], [fx + 46, fy - 122], [fx + 32, fy - 142]] },
          { w: 10.5, pts: [[fx - 36, fy - 4], [fx - 55, fy - 34], [fx - 48, fy - 70], [fx - 58, fy - 104], [fx - 50, fy - 130]] },
          { w: 9, pts: [[fx - 80, fy - 2], [fx - 38, fy - 8], [fx + 4, fy - 2], [fx + 48, fy - 8], [fx + 88, fy - 2]] }
        ];
        var vines = vSpecs.map(function (vs) { return skillVVineCraft(ctx.body, vs.pts, vs.w, vineCols); });
        var adorn = skillVVineAdornCraft(ctx.body, vines, { perVine: 9, seed: 77, thornLen: 22, leafLen: 26, leafHot: '#2f9e57', leafFill: '#1b6e35', leafEdge: '#06180b', leafVein: '#8be3a6', thornD: '#101c0d', thornM: '#437a32', thornS: '#c9f0b0' });

        /* 胸甲嵌入式翠玉护心菱核（带鎏金托座，位于胸口正中偏下不遮脸） */
        var outl = [[0, -1.2], [0.86, 0], [0, 1.2], [-0.86, 0]];
        var seeds = [[0, -0.68], [-0.42, -0.04], [0.42, 0.04], [0, 0.68], [0, 0]];
        var cells = skillVFacetCells(outl, seeds, { cDark: '#0d351c', cMid: '#249953', cSpec: '#dcffe8', seam: '#9ff5bf' });
        var gemHtml = cells.map(function (c) { return '<polygon points="' + c.pts + '" fill="#0b2815"/>' + c.tris; }).join('');
        ctx.body.insertAdjacentHTML('beforeend',
          '<g class="sv-bramb-gem">' +
            '<g class="sv-bg-scale" transform="scale(16)">' +
              '<path d="M0,-1.48 L1.08,0 L0,1.48 L-1.08,0 Z" fill="#1d1608" stroke="#d8b04e" stroke-width="0.1"/>' +
              gemHtml +
              '<path d="M0,-1.2 L0.86,0 L0,1.2 L-0.86,0 Z" fill="none" stroke="#f0d078" stroke-width="0.09"/>' +
              '<path d="M0,-1.2 L0.86,0 L0,1.2 L-0.86,0 Z" fill="none" stroke="#fff7dc" stroke-width="0.028" transform="scale(1.07)"/>' +
            '</g></g>');
        var gemScale = ctx.body.querySelector('.sv-bg-scale'), gemWrap = ctx.body.querySelector('.sv-bramb-gem');

        var motes = skillVRisingMotes(ctx.body, 'verdant', 22, 913, {
          accentCol: '#d8ffe2',
          place: function (i, u, d) {
            /* 萤光点避开脸部 x[416,496] y[395,458]：脸区改走身体两侧 */
            var xx = fx - 84 + d.h1 * 184, yy = fy - 6 - u * 316;
            if (yy < 462 && xx > fx - 64 && xx < fx + 18) xx = xx < fx - 20 ? fx - 72 : fx + 34;
            return [xx + Math.sin(u * 6 + i) * 6, yy];
          }
        });
        return function (age, fade) {
          var grow = skillOut(skillUnit(age / 410));
          bg.setAttribute('opacity', sn(skillUnit(age / 150) * 0.85 * fade));
          for (var i = 0; i < vines.length; i++) vines[i].paint(grow * 1.12, fade);
          adorn.paint(grow * 1.25, fade, age);
          var gs = 0.3 + 0.7 * skillOutBack(skillUnit((age - 160) / 220), 1.5);
          gemWrap.setAttribute('opacity', sn(skillUnit((age - 150) / 80) * fade));
          gemScale.setAttribute('transform', 'scale(' + sn(15 * gs) + ')');
          gemWrap.setAttribute('transform', 'translate(' + sn(fx - 2) + ' ' + sn(g.cy + 40 + Math.sin(age * 0.007) * 1.5) + ')');
          motes(age, skillUnit(age / 160) * fade);
        };
      }
    });
  }

function wardBBrambleCourt(wdef, targetEl, opts, extraOk) {
    return skillVWardRun({
      wdef: wdef, targetEl: targetEl, opts: opts, extraOk: extraOk, variant: 'bramblecourt', palKey: 'verdant', total: 880, disAt: 640,
      bodyCls: 'sx-jw-arch', sigilScale: 1.88, sigilCol: '#8ef5b2', sigilOpts: { arcs: 10, starN: 6, petals: 10, rDots: 20 },
      build: function (ctx) {
        var defs = ctx.defs, g = ctx.g, sn = ctx.sn;
        var cx = g.fx + 8, baseY = Math.min(g.fy, 640);
        var bg = skillVSoftAura(ctx.under, defs, cx, baseY - 160, g.S * 2.4, g.S * 2.8, 'verdant');
        var archOut = skillVGothicRibCraft(ctx.body, cx, baseY - 2, 124, 302, 134, { outer: '#33230c', mid: '#b98e34', hi: '#f7d97c', glow: '#5ce694', gem: '#9affc6' });
        var archMain = skillVGothicRibCraft(ctx.body, cx, baseY, 100, 330, 158, { outer: '#4a3110', mid: '#e6ba4e', hi: '#fff6ce', glow: '#6cf59c', gem: '#7dffb5' });

        /* 黑曜石鎏金柱础（深曜底 + 金线脚 + 翠玉嵌心） */
        var plinthG = document.createElementNS(SVG_NS, 'g');
        var plinthHtml = '';
        [cx - 124, cx - 100, cx + 100, cx + 124].forEach(function (px, idx) {
          var pw = idx % 2 ? 28 : 22, ph = idx % 2 ? 30 : 22;
          plinthHtml += '<g transform="translate(' + sn(px) + ' ' + sn(baseY) + ')">' +
            '<polygon points="' + (-pw * 0.62) + ',' + (-ph) + ' ' + (pw * 0.62) + ',' + (-ph) + ' ' + pw + ',0 ' + (-pw) + ',0" fill="#22170a" stroke="#b98e34" stroke-width="1.5"/>' +
            '<rect x="' + (-pw * 0.56) + '" y="' + (-ph - 4) + '" width="' + sn(pw * 1.12) + '" height="5" fill="#d8ae4c" stroke="#4a310a" stroke-width="1"/>' +
            '<path d="M' + (-pw * 0.8) + ',-4 L' + (pw * 0.8) + ',-4 M' + (-pw * 0.55) + ',' + (-ph + 5) + ' L' + (pw * 0.55) + ',' + (-ph + 5) + '" stroke="#ffe89e" stroke-width="1.3"/>' +
            '<polygon points="0,' + (-ph + 5) + ' 3.6,' + (-ph * 0.48) + ' 0,' + (-5) + ' -3.6,' + (-ph * 0.48) + '" fill="#28a862" stroke="#bff5d2" stroke-width="0.8"/>' +
          '</g>';
        });
        plinthG.innerHTML = plinthHtml;
        ctx.body.appendChild(plinthG);

        var vineCols = { bark: '#131b0c', body: '#2e5728', hi: '#8ad682' };
        var vL = skillVVineCraft(ctx.body, [[cx - 100, baseY - 22], [cx - 112, baseY - 54], [cx - 94, baseY - 96], [cx - 110, baseY - 140], [cx - 88, baseY - 186], [cx - 64, baseY - 232], [cx - 26, baseY - 278]], 9.5, vineCols);
        var vR = skillVVineCraft(ctx.body, [[cx + 100, baseY - 22], [cx + 112, baseY - 54], [cx + 94, baseY - 98], [cx + 108, baseY - 144], [cx + 86, baseY - 190], [cx + 60, baseY - 236], [cx + 22, baseY - 278]], 9.5, vineCols);
        var adorn = skillVVineAdornCraft(ctx.body, [vL, vR], { perVine: 9, seed: 119, thornLen: 22, leafLen: 28, leafFill: '#239a56', leafEdge: '#0a2d19', leafVein: '#c6f8d4', thornD: '#1b3314', thornM: '#6ca843', thornS: '#ecffbe' });

        var crownCx = g.fx - 16, crownBaseY = 350;
        var cGrad = skillVLin(defs, 0, 0, 0, 1, [['0', '#fff2bd', 1], ['.35', '#e8bd55', 1], ['.75', '#b88325', 1], ['1', '#7c5314', 1]]);
        var cDark = '#8a5e19', cMid = '#e6b84b', cHi = '#fff4c8';
        var tips = [[-42, -19], [-21, -29], [0, -38], [21, -29], [42, -19]];
        var crownHtml = '<ellipse cx="0" cy="4" rx="64" ry="24" fill="url(#sg-verdant-glow)" opacity="0.72"/>';
        for (var t = 0; t < tips.length; t++) {
          var tx = tips[t][0], ty = tips[t][1];
          crownHtml += '<polygon points="' + (tx - 8) + ',2 ' + tx + ',' + ty + ' ' + (tx - 1) + ',3" fill="' + cHi + '"/>' +
            '<polygon points="' + tx + ',' + ty + ' ' + (tx + 8) + ',2 ' + (tx + 1) + ',3" fill="' + cDark + '"/>' +
            '<polygon points="' + (tx - 2) + ',2 ' + (tx + 2) + ',2 ' + tx + ',' + ty + '" fill="' + cMid + '"/>';
          var gy = ty - 8, gr = t === 2 ? 7.2 : 5.8;
          crownHtml += '<g transform="translate(' + tx + ' ' + gy + ')">' +
            '<polygon points="0,' + (-gr * 1.45) + ' ' + gr + ',0 0,' + gr + ' ' + (-gr) + ',0" fill="#146b3d" stroke="' + cHi + '" stroke-width="1.2"/>' +
            '<polygon points="0,' + (-gr * 1.3) + ' ' + (gr * 0.82) + ',0 0,' + (gr * 0.8) + '" fill="#5df0a0"/>' +
            '<polygon points="0,' + (-gr * 1.3) + ' 0,' + (gr * 0.8) + ' ' + (-gr * 0.82) + ',0" fill="#b4ffd6" opacity="0.88"/>' +
          '</g>';
        }
        crownHtml += '<path d="M-46,2 Q0,10 46,2 L44,15 Q0,23 -44,15 Z" fill="url(#' + cGrad + ')" stroke="#5e3f10" stroke-width="1.4"/>' +
          '<path d="M-44,5 Q0,13 44,5 M-43,13 Q0,21 43,13" fill="none" stroke="#fff3c4" stroke-width="1.1"/>';
        for (var j = -2; j <= 2; j++) {
          var yy = 8.6 + (Math.abs(j) === 2 ? -1.8 : (Math.abs(j) === 1 ? 0.5 : 2));
          crownHtml += '<circle cx="' + (j * 18) + '" cy="' + sn(yy) + '" r="3.6" fill="#159452" stroke="#fff0b5" stroke-width="1.2"/><circle cx="' + (j * 18 - 1) + '" cy="' + sn(yy - 1.2) + '" r="1.2" fill="#d9ffe8"/>';
        }
        var crownG = document.createElementNS(SVG_NS, 'g');
        crownG.innerHTML = crownHtml;
        ctx.body.appendChild(crownG);

        var motes = skillVRisingMotes(ctx.body, 'verdant', 28, 577, {
          accentCol: '#ffe89a',
          place: function (i, u, d) {
            if (i % 3 === 0) { var a = u * Math.PI * 2 + i; return [crownCx + Math.cos(a) * (54 + 10 * d.h1), crownBaseY - 10 + Math.sin(a) * 18]; }
            var xx = cx - 95 + d.h1 * 190, yy = baseY - 12 - u * 322;
            if (yy < 462 && xx > cx - 50 && xx < cx + 30) xx = xx < cx - 10 ? cx - 68 : cx + 56;
            return [xx, yy];
          }
        });
        return function (age, fade) {
          bg.setAttribute('opacity', sn(skillUnit(age / 180) * fade));
          archOut.paint(skillUnit((age - 30) / 420), fade * 0.85);
          archMain.paint(skillUnit(age / 380), fade);
          plinthG.setAttribute('opacity', sn(skillUnit((age - 60) / 180) * fade));
          var grow = skillOut(skillUnit((age - 40) / 400));
          vL.paint(grow * 1.1, fade); vR.paint(grow * 1.1, fade);
          adorn.paint(grow * 1.25, fade, age);
          var cu = skillOutBack(skillUnit((age - 150) / 280), 1.4);
          var cyF = crownBaseY - (1 - cu) * 50 + Math.sin(age * 0.006) * 2.2;
          crownG.setAttribute('transform', 'translate(' + sn(crownCx) + ' ' + sn(cyF) + ') rotate(' + sn(Math.sin(age * 0.004) * 2.2) + ') scale(' + sn(0.75 + 0.25 * Math.max(0, cu)) + ')');
          crownG.setAttribute('opacity', sn(skillUnit((age - 140) / 70) * fade));
          motes(age, skillUnit((age - 80) / 200) * fade);
        };
      }
    });
  }

function wardBEmberWall(wdef, targetEl, opts, extraOk) {
    return skillVWardRun({
      wdef: wdef, targetEl: targetEl, opts: opts, extraOk: extraOk, variant: 'emberwall', palKey: 'ember', total: 830, disAt: 610,
      bodyCls: 'sx-emberwall-wall', sigilScale: 1.8, sigilCol: '#ff9a4d', sigilOpts: { arcs: 8, starN: 0, petals: 8, rDots: 18 },
      build: function (ctx) {
        var defs = ctx.defs, g = ctx.g, sn = ctx.sn, S = g.S;
        var bg = skillVSoftAura(ctx.under, defs, g.cx + 84, g.cy + 34, S * 2.6, S * 2.5, 'ember');
        var backFire = skillVStreamFlames(ctx.body, defs, 'ember', g.cx + 82, 620, 216, 180, 28, 701, -90, 26, 1.4);

        /* 晶柱后层两大原生余烬星芒火团（从晶簇背后喷出滚滚烈焰！） */
        var burstL = skillVStarCore(ctx.body, defs, { x: g.cx + 54, y: 514, size: 190, palKey: 'ember', delay: 20, seed: 31, noPool: true, lobes: 22 });
        var burstR = skillVStarCore(ctx.body, defs, { x: g.cx + 128, y: 524, size: 172, palKey: 'molten', delay: 55, seed: 37, noPool: true, lobes: 20 });

        /* 黑曜岩基座 */
        var baseRocks = document.createElementNS(SVG_NS, 'g');
        baseRocks.innerHTML =
          '<polygon points="' + sn(g.cx - 30) + ',634 ' + sn(g.cx - 4) + ',618 ' + sn(g.cx + 36) + ',612 ' + sn(g.cx + 74) + ',620 ' + sn(g.cx + 116) + ',610 ' + sn(g.cx + 160) + ',616 ' + sn(g.cx + 196) + ',626 ' + sn(g.cx + 206) + ',635" fill="#21080e" stroke="#b8431e" stroke-width="1.6"/>' +
          '<path d="M' + sn(g.cx + 6) + ',628 L' + sn(g.cx + 52) + ',622 L' + sn(g.cx + 94) + ',630 L' + sn(g.cx + 144) + ',620 L' + sn(g.cx + 184) + ',629" fill="none" stroke="#ff8a2c" stroke-width="2.2"/>';
        ctx.body.appendChild(baseRocks);

        /* 黑曜酒红尖晶柱：深黑红→酒红→熔岩红切面，细金棱线 + 白炽熔岩中脊，拒绝黄玉米块！ */
        var pOut = [[-0.42, 0], [-0.52, -1.05], [0, -2.2], [0.5, -1.08], [0.42, 0]];
        var pSeed = [[0, -1.7], [-0.28, -0.95], [0.28, -0.9], [0, -0.32]];
        var cols = { cDark: '#1e060e', cMid: '#741620', cSpec: '#d63724', seam: '#ff8a33' };
        var cells = skillVFacetCells(pOut, pSeed, cols);
        var colInner = cells.map(function (c) { return '<polygon points="' + c.pts + '" fill="#180409"/>' + c.tris; }).join('');
        var perimD = 'M-0.42,0L-0.52,-1.05L0,-2.2L0.5,-1.08L0.42,0Z';

        var groundY = 624;
        var cSpecs = [
          { x: g.cx + 6, y: groundY + 2, w: 29, sy: 62, r: -10, d: 24 },
          { x: g.cx + 46, y: groundY, w: 36, sy: 84, r: -5, d: 10 },
          { x: g.cx + 90, y: groundY - 2, w: 40, sy: 98, r: 0, d: 0 },
          { x: g.cx + 136, y: groundY, w: 34, sy: 78, r: 6, d: 20 },
          { x: g.cx + 176, y: groundY + 3, w: 27, sy: 56, r: 12, d: 36 }
        ];
        var crysEls = cSpecs.map(function (cs) {
          var wrap = document.createElementNS(SVG_NS, 'g');
          wrap.innerHTML = '<g class="sv-crys-s"><path d="' + perimD + '" fill="#ff5e14" opacity="0.22" transform="scale(1.04,1.015)"/>' + colInner +
            '<path d="' + perimD + '" fill="none" stroke="#ffbe5e" stroke-width="0.034" stroke-linejoin="round"/>' +
            '<path d="M-0.05,0 L0.1,-0.75 L-0.08,-1.42 L0.02,-2.05" fill="none" stroke="#ff7b1c" stroke-width="0.11" stroke-linejoin="round" opacity="0.6"/>' +
            '<path d="M-0.05,0 L0.1,-0.75 L-0.08,-1.42 L0.02,-2.05" fill="none" stroke="#fff2b8" stroke-width="0.04" stroke-linejoin="round"/></g>';
          ctx.body.appendChild(wrap);
          return { el: wrap, inner: wrap.querySelector('.sv-crys-s'), cs: cs };
        });

        /* 晶簇前下方熔火主核（烧在柱脚处衬托晶柱，底边 <644 远离手牌） */
        var burstFront = { paint: function () {} };
        /* 地面熔金裂纹三道 */
        var crack1 = 'M' + sn(g.cx + 74) + ',624 L' + sn(g.cx + 28) + ',632 L' + sn(g.cx - 8) + ',638';
        var crack2 = 'M' + sn(g.cx + 80) + ',626 L' + sn(g.cx + 126) + ',634 L' + sn(g.cx + 186) + ',640';
        var crack3 = 'M' + sn(g.cx + 76) + ',624 L' + sn(g.cx + 62) + ',638 L' + sn(g.cx + 48) + ',644';
        ctx.body.insertAdjacentHTML('beforeend', skillVGlowStroke('sv-ewc1', crack1, 'ember', 0.65) + skillVGlowStroke('sv-ewc2', crack2, 'ember', 0.65) + skillVGlowStroke('sv-ewc3', crack3, 'ember', 0.5));
        var crackP = Array.prototype.slice.call(ctx.body.querySelectorAll('[class^="sv-ewc"]'));

        var motes = skillVRisingMotes(ctx.body, 'ember', 30, 811, {
          accentCol: '#fff0b8',
          place: function (i, u, d) { return [g.cx + 2 + d.h1 * 182 + Math.sin(u * 5 + i) * 10, 614 - u * 296]; }
        });

        return function (age, fade) {
          bg.setAttribute('opacity', sn(skillUnit(age / 150) * fade));
          backFire.paint(age, fade * 0.85);
          burstL.paint(age, fade); burstR.paint(age, fade);
          baseRocks.setAttribute('opacity', sn(skillUnit(age / 90) * fade));
          for (var i = 0; i < crysEls.length; i++) {
            var it = crysEls[i], cs = it.cs, u = skillOut(skillUnit((age - cs.d) / 240));
            var sinkY = (1 - u) * (cs.sy * 2.2);
            var wob = u > 0.85 ? Math.sin(age * 0.008 + i) * 0.6 : 0;
            it.el.setAttribute('transform', 'translate(' + sn(cs.x) + ' ' + sn(cs.y) + ') rotate(' + sn(cs.r + wob) + ')');
            it.el.setAttribute('opacity', sn(skillUnit((age - cs.d) / 45) * fade));
            it.inner.setAttribute('transform', 'translate(0 ' + sn(sinkY) + ') scale(' + sn(cs.w * (0.45 + 0.55 * u)) + ' ' + sn(cs.sy * (0.4 + 0.6 * u)) + ')');
          }
          burstFront.paint(age, fade);
          for (var c = 0; c < crackP.length; c++) crackP[c].setAttribute('opacity', sn(skillUnit((age - 110) / 120) * [0.3, 0.8, 0.95][c % 3] * fade));
          motes(age, skillUnit(age / 160) * fade);
        };
      }
    });
  }

function wardBOathWall(wdef, targetEl, opts, extraOk) {
    return skillVWardRun({
      wdef: wdef, targetEl: targetEl, opts: opts, extraOk: extraOk, variant: 'oathwall', palKey: 'oath', total: 830, disAt: 610,
      bodyCls: 'sx-ow-wrap', sigilScale: 1.86, sigilCol: '#ffd479', sigilOpts: { arcs: 8, starN: 6, petals: 8, rDots: 18 },
      build: function (ctx) {
        var defs = ctx.defs, g = ctx.g, sn = ctx.sn, S = g.S;
        var cx = g.cx + 72, cy = g.cy + 16;
        var bg = skillVSoftAura(ctx.under, defs, cx, cy, S * 2.4, S * 2.4, 'obsidian');

        /* 10 瓣饱满内凹柳叶紫金火瓣日冕（最大外径 104px 紧凑不碰脸剑，根紫中亮紫尖暖金） */
        var petGrad = skillVLin(defs, 0, 1, 0, 0, [['0', '#5a1fa8', '.88'], ['.48', '#b46bff', '.94'], ['.8', '#e2b8ff', '.96'], ['1', '#ffd86b', '1']]);
        var haloG = document.createElementNS(SVG_NS, 'g');
        haloG.innerHTML = '<circle cx="0" cy="0" r="58" fill="none" stroke="#f5cf74" stroke-width="3.2" stroke-opacity="0.85"/><circle cx="0" cy="0" r="63" fill="none" stroke="#ffe9a8" stroke-width="1" stroke-dasharray="2 5" stroke-opacity="0.8"/>';
        var petals = [];
        for (var p = 0; p < 10; p++) {
          var dP = 'M0,-58 C-17,-76 -19,-102 -4,-130 C-1.2,-134 1.2,-134 4,-130 C19,-102 17,-76 0,-58 Z';
          var dM = 'M0,-60 L0,-122';
          var pe = document.createElementNS(SVG_NS, 'g');
          pe.innerHTML = '<path d="' + dP + '" fill="url(#' + petGrad + ')" stroke="#f5cf74" stroke-width="1.3" stroke-linejoin="round"/>' +
            '<path d="' + dM + '" stroke="#fff0be" stroke-width="1.1" stroke-opacity="0.85" fill="none"/>' +
            '<circle cx="0" cy="-56" r="2.2" fill="#ffd86b"/>';
          haloG.appendChild(pe); petals.push(pe);
        }
        ctx.body.appendChild(haloG);

        var sh = skillVMountShield(ctx.body, 'sb8', OBS_OUTLINE, OBS_SEEDS, { cDark: '#1b0d36', cMid: '#5b2da6', cSpec: '#e5ccff', seam: '#ffd479' }, 'obsidian', '#f4cd6a', 'diamond', cx, cy, S * 0.86, -3, 210);
        var tracks = [];
        var tSpec = [{ r: S * 1.42, tilt: -22, front: false }, { r: S * 1.32, tilt: 24, front: true }];
        for (var ti = 0; ti < tSpec.length; ti++) {
          var tg = document.createElementNS(SVG_NS, 'g');
          tg.innerHTML = '<ellipse cx="0" cy="0" rx="' + sn(tSpec[ti].r) + '" ry="' + sn(tSpec[ti].r * 0.36) + '" fill="none" stroke="#f4cd6a" stroke-width="1.8" stroke-opacity="0.75"/>' +
            '<ellipse cx="0" cy="0" rx="' + sn(tSpec[ti].r * 1.05) + '" ry="' + sn(tSpec[ti].r * 0.378) + '" fill="none" stroke="#fff4cc" stroke-width="0.9" stroke-opacity="0.62" stroke-dasharray="4 9"/>';
          ctx.body.insertBefore(tg, tSpec[ti].front ? null : sh.el);
          tracks.push({ g: tg, sp: tSpec[ti] });
        }
        var stars = [];
        for (var s = 0; s < 8; s++) {
          var sg = document.createElementNS(SVG_NS, 'path');
          sg.setAttribute('d', 'M0,-5.5 L1.4,-1.4 L5.5,0 L1.4,1.4 L0,5.5 L-1.4,1.4 L-5.5,0 L-1.4,-1.4 Z');
          sg.setAttribute('fill', s % 2 ? '#fff3c4' : '#f4cd6a'); sg.setAttribute('opacity', '0');
          ctx.body.appendChild(sg); stars.push(sg);
        }
        var motes = skillVRisingMotes(ctx.body, 'obsidian', 20, 907, {
          accentCol: '#ffd88a',
          place: function (i, u, d) { return [cx - S * 1.2 + d.h1 * S * 2.9, Math.min(636, cy + S) - u * S * 2.9]; }
        });

        return function (age, fade) {
          bg.setAttribute('opacity', sn(skillUnit(age / 160) * fade));
          haloG.setAttribute('transform', 'translate(' + sn(cx) + ' ' + sn(cy + Math.sin(age * 0.007) * 2.4) + ') rotate(' + sn(-age * 0.06) + ')');
          for (var p = 0; p < petals.length; p++) {
            var u = skillUnit((age - 50 - p * 12) / 180);
            var sc = skillOutBack(u, 1.3) * (p % 2 ? 0.8 : 1) * (1 + 0.05 * Math.sin(age * 0.01 + p));
            petals[p].setAttribute('transform', 'rotate(' + sn(p * 36) + ') scale(' + sn(Math.max(0.01, sc)) + ')');
            petals[p].setAttribute('opacity', sn(u * fade));
          }
          sh.paint(age, fade);
          for (var ti = 0; ti < tracks.length; ti++) {
            var tr = tracks[ti], u2 = skillUnit((age - 140 - ti * 60) / 180);
            var sc2 = 0.55 + 0.45 * skillOut(u2);
            tr.g.setAttribute('transform', 'translate(' + sn(cx) + ' ' + sn(cy + Math.sin(age * 0.007) * 2.4) + ') rotate(' + sn(tr.sp.tilt) + ') scale(' + sn(sc2) + ')');
            tr.g.setAttribute('opacity', sn(u2 * fade * (tr.sp.front ? 0.9 : 0.55)));
          }
          for (var i = 0; i < stars.length; i++) {
            var side = i % 2 ? 1 : 0, a = age * 0.0022 * (side ? -1 : 1) + (i / 4) * Math.PI * 2 + side * 0.7;
            var r0 = tSpec[side].r * (0.55 + 0.45 * skillOut(skillUnit((age - 150) / 180)));
            var lx = Math.cos(a) * r0, ly = Math.sin(a) * r0 * 0.36, tl = tSpec[side].tilt * Math.PI / 180;
            stars[i].setAttribute('transform', 'translate(' + sn(cx + lx * Math.cos(tl) - ly * Math.sin(tl)) + ' ' + sn(cy + lx * Math.sin(tl) + ly * Math.cos(tl)) + ') rotate(' + sn(age * 0.2) + ') scale(' + sn(0.75 + 0.3 * Math.sin(age * 0.012 + i)) + ')');
            stars[i].setAttribute('opacity', sn(skillUnit((age - 160) / 150) * fade * (Math.sin(a) > 0 ? 0.95 : 0.5)));
          }
          motes(age, skillUnit(age / 180) * fade);
        };
      }
    });
  }

function wardBEmberVeil(wdef, targetEl, opts, extraOk) {
    return skillVWardRun({
      wdef: wdef, targetEl: targetEl, opts: opts, extraOk: extraOk, variant: 'emberveil', palKey: 'ember', total: 780, disAt: 560,
      bodyCls: 'sx-ev-veil', sigilScale: 1.72, sigilCol: '#ffb066', sigilOpts: { arcs: 6, starN: 0, petals: 8, rDots: 16 },
      build: function (ctx) {
        var defs = ctx.defs, g = ctx.g, sn = ctx.sn;
        var bg = skillVSoftAura(ctx.under, defs, g.cx + 96, 526, 140, 180, 'ember');

        /* 新月尖弧火浪底层（深红粗弧，两端尖破圆，绝无圆饼底） */
        /* 外缘弧形新月护火脊（宽体新月透镜，勾勒壁障弧形防御轮廓） */
        var rimCrescent = document.createElementNS(SVG_NS, 'path');
        rimCrescent.setAttribute('fill', 'url(#' + skillVLin(defs, 0, 0, 1, 0, [['0', '#7a1c06', '0.1'], ['.5', '#e63e0e', '0.82'], ['1', '#ff9d2e', '0.55']]) + ')');
        ctx.body.appendChild(rimCrescent);

        /* 三簇拍板同源体积火焰重叠组成连续斜向烈焰壁障（可见火体约 0.62*size，互相咬合不分离） */
        var core1 = skillVStarCore(ctx.body, defs, { x: g.cx + 44, y: 562, size: 232, palKey: 'molten', delay: 10, seed: 53, noPool: false, lobes: 22 });
        var core2 = skillVStarCore(ctx.body, defs, { x: g.cx + 102, y: 498, size: 288, palKey: 'ember', delay: 28, seed: 59, noPool: false, lobes: 30 });
        var core3 = skillVStarCore(ctx.body, defs, { x: g.cx + 172, y: 428, size: 204, palKey: 'ember', delay: 52, seed: 61, noPool: true, lobes: 22 });

        /* 地面熔金余烬环与两道贴地裂纹 */
        var ringBase = document.createElementNS(SVG_NS, 'ellipse');
        ringBase.setAttribute('cx', sn(g.cx + 84)); ringBase.setAttribute('cy', '628');
        ringBase.setAttribute('rx', '88'); ringBase.setAttribute('ry', '11');
        ringBase.setAttribute('fill', 'none'); ringBase.setAttribute('stroke', '#ffb347'); ringBase.setAttribute('stroke-width', '2.4');
        ctx.body.appendChild(ringBase);
        var crD = 'M' + sn(g.cx + 20) + ',626 L' + sn(g.cx + 66) + ',620 L' + sn(g.cx + 118) + ',630 L' + sn(g.cx + 166) + ',624';
        ctx.body.insertAdjacentHTML('beforeend', skillVGlowStroke('sv-evcr', crD, 'ember', 0.6));
        var crP = [ctx.body.querySelector('.sv-evcr1'), ctx.body.querySelector('.sv-evcr2'), ctx.body.querySelector('.sv-evcr3')];

        /* 飘散火星（限制 y>388 且在剑右侧，绝不碰蓝剑） */
        var sparks = [];
        for (var s = 0; s < 22; s++) {
          var sc = document.createElementNS(SVG_NS, 'circle');
          sc.setAttribute('r', sn(1.6 + (s % 3) * 0.9)); sc.setAttribute('fill', s % 2 ? '#ffe9a8' : '#ff8c2e'); sc.setAttribute('opacity', '0');
          ctx.body.appendChild(sc); sparks.push(sc);
        }

        return function (age, fade) {
          bg.setAttribute('opacity', sn(skillUnit(age / 140) * fade));
          var ph = age * 0.012;
          var breathe = 1 + 0.08 * Math.sin(ph * 1.6);
          rimCrescent.setAttribute('d', skillVCrescentFlameD(g.cx + 32, 626, g.cx + 196, 372, 54 * (1 + 0.08 * Math.sin(age * 0.019)), 15, 3.5, age * 0.012));
          rimCrescent.setAttribute('opacity', sn(skillUnit(age / 160) * 0.72 * fade));
          core1.paint(age, fade); core2.paint(age, fade); core3.paint(age, fade);
          ringBase.setAttribute('opacity', sn(skillUnit(age / 120) * (0.6 + 0.25 * Math.sin(age * 0.02)) * fade));
          for (var q = 0; q < 3; q++) crP[q].setAttribute('opacity', sn(skillUnit(age / 120) * [0.3, 0.8, 0.95][q] * fade));
          for (var s = 0; s < sparks.length; s++) {
            var u2 = (age * 0.0009 + s * 0.143) % 1;
            var sx = g.cx + 50 + ((s * 41) % 130) + Math.sin(u2 * 6 + s) * 8;
            var sy = 622 - u2 * 226;
            if (sy < 390) sy = 390 + (390 - sy) * 0.3; /* 压低顶部火星防碰蓝剑 */
            if (sx < 592 && sy < 380) sx = 594 + (592 - sx);
            sparks[s].setAttribute('cx', sn(sx)); sparks[s].setAttribute('cy', sn(sy));
            sparks[s].setAttribute('opacity', sn(Math.sin(Math.PI * u2) * skillUnit(age / 120) * fade));
          }
        };
      }
    });
  }

function wardBEverflame(wdef, targetEl, opts, extraOk) {
    return skillVWardRun({
      wdef: wdef, targetEl: targetEl, opts: opts, extraOk: extraOk, variant: 'everflame', palKey: 'obsidian', total: 800, disAt: 610,
      bodyCls: 'sx-ef-shield', sigilScale: 1.82, sigilCol: '#d9a8ff', sigilOpts: { arcs: 8, starN: 6, petals: 6, rDots: 18 },
      build: function (ctx) {
        var defs = ctx.defs, g = ctx.g, sn = ctx.sn, S = g.S;
        var cx = g.cx + 32, cy = g.cy + 10;
        var bg = skillVSoftAura(ctx.under, defs, cx + 8, cy - 8, S * 2.5, S * 2.5, 'obsidian');

        /* 三簇紫金不灭星火放在盾后层燃烧（DOM 在 sh 之前），被紫盾半遮内芯只露外圈火舌，绝不遮骑士脸剑 */
        var leftFire = skillVStarCore(ctx.under, defs, { x: cx - S * 1.1, y: cy - S * 0.34, size: 214, palKey: 'molten', delay: 40, seed: 67, noPool: true, lobes: 24 });
        var rightFire = skillVStarCore(ctx.body, defs, { x: cx + 92, y: cy + 34, size: 236, palKey: 'ember', delay: 65, seed: 71, noPool: true, lobes: 26 });
        var underFireL = skillVStarCore(ctx.body, defs, { x: cx + 68, y: cy - 62, size: 196, palKey: 'molten', delay: 90, seed: 73, noPool: true, lobes: 22 });

        var sh = skillVMountShield(ctx.body, 'sb10', OBS_OUTLINE, OBS_SEEDS, { cDark: '#1c0d36', cMid: '#55289c', cSpec: '#e2c4ff', seam: '#f0c96c' }, 'obsidian', '#f2c866', 'diamond', cx, cy, S * 0.9, -2, 200);

        /* 真实晶格接缝流动熔金：直接克隆 seamEl 保持坐标系与拼合同步 + 整条熔金底色连续点亮！ */
        var wrapEl = sh.el.querySelector('.sv-sh-wrap');
        var seamEl = wrapEl.querySelector('.sb10-seams');
        var meltBase = null, meltFlow = null, meltHost = seamEl ? seamEl.parentNode : wrapEl;
        if (seamEl) {
          if (seamEl.tagName.toLowerCase() === 'g') {
            meltBase = seamEl.cloneNode(true);
            meltFlow = seamEl.cloneNode(true);
          } else {
            var sd = seamEl.getAttribute('d') || '';
            meltBase = document.createElementNS(SVG_NS, 'path'); meltBase.setAttribute('d', sd);
            meltFlow = document.createElementNS(SVG_NS, 'path'); meltFlow.setAttribute('d', sd);
          }
          [meltBase, meltFlow].forEach(function (cl, idx) {
            cl.removeAttribute('class');
            cl.removeAttribute('opacity');
            cl.removeAttribute('transform');
            var kids = cl.querySelectorAll('path, polygon, polyline, line');
            var list = cl.tagName.toLowerCase() !== 'g' ? [cl] : Array.prototype.slice.call(kids);
            for (var i = 0; i < list.length; i++) {
              list[i].setAttribute('fill', 'none');
              list[i].setAttribute('stroke', idx === 0 ? '#ff9d2e' : '#fff0b0');
              list[i].setAttribute('stroke-width', idx === 0 ? '0.011' : '0.0055');
              list[i].setAttribute('stroke-linejoin', 'round');
              list[i].setAttribute('stroke-linecap', 'round');
              if (idx === 1) list[i].setAttribute('stroke-dasharray', '0.5 1.6');
            }
            cl.setAttribute('opacity', '0');
            meltHost.insertBefore(cl, seamEl.nextSibling);
          });
        }

        /* 盾心菱核下方的金焰流线 */
        
        var motes = skillVRisingMotes(ctx.body, 'obsidian', 22, 1409, {
          accentCol: '#ffd88a',
          place: function (i, u, d) { return [cx - 66 + d.h1 * 184, 632 - u * 286]; }
        });

        return function (age, fade) {
          bg.setAttribute('opacity', sn(skillUnit(age / 150) * fade));
          /* 三簇后层星火位于盾后燃烧，只从盾外圈露出火舌 */
          underFireL.paint(age, fade);
          sh.paint(age, fade);
          var meltOp = skillUnit((age - 90) / 120) * fade;
          if (meltBase) {
            meltBase.setAttribute('opacity', sn(meltOp * 0.8));
            meltFlow.setAttribute('opacity', sn(meltOp));
            var lines = meltFlow.querySelectorAll('path, polygon, polyline, line');
            for (var i = 0; i < lines.length; i++) lines[i].setAttribute('stroke-dashoffset', sn(-age * 0.004));
          }
          /* 左右两簇在上层边缘轻托盾身（位置偏外侧不遮主盾切面） */
          leftFire.paint(age, fade); rightFire.paint(age, fade);
          motes(age, skillUnit(age / 160) * fade);
        };
      }
    });
  }

  function wardBTideCharm(wdef, targetEl, opts, extraOk) {
    return skillVWardRun({
      wdef: wdef, targetEl: targetEl, opts: opts, extraOk: extraOk, variant: 'tidecharm', palKey: 'tide', total: 780, disAt: 560,
      bodyCls: 'sx-tc-dome', sigilScale: 1.66, sigilCol: '#6ef0ff', sigilOpts: { arcs: 8, starN: 0, petals: 8, rDots: 20 },
      build: function (ctx) {
        var defs = ctx.defs, g = ctx.g, sn = ctx.sn;
        var box = targetEl.getBoundingClientRect();
        var px = box.left + box.width * 0.48, py = g.cy + 20, Rx = 112, Ry = 124;
        var tx = g.cx + 88, ty = g.cy - 24; /* 护符盘位置：(604, 468) 右肩外侧偏下 */

        var bg = skillVSoftAura(ctx.under, defs, px, py, Rx * 1.6, Ry * 1.45, 'tide');
        /* 菲涅尔边缘光水膜（中心高透露出铠甲，边缘 rim 青蓝发光） */
        var fresId = skillVRad(defs, [['0', '#2ec5d8', '0.02'], ['.58', '#2ec5d8', '0.04'], ['.82', '#3fdcf2', '.15'], ['.95', '#9af8ff', '.34'], ['1', '#d8ffff', '.04']], '50%', '50%', '50%');
        var domeFill = document.createElementNS(SVG_NS, 'ellipse');
        domeFill.setAttribute('cx', sn(px)); domeFill.setAttribute('cy', sn(py));
        domeFill.setAttribute('rx', sn(Rx)); domeFill.setAttribute('ry', sn(Ry));
        domeFill.setAttribute('fill', 'url(#' + fresId + ')');
        ctx.body.appendChild(domeFill);

        var rimG = document.createElementNS(SVG_NS, 'g');
        rimG.innerHTML = '<ellipse cx="' + sn(px) + '" cy="' + sn(py) + '" rx="' + sn(Rx) + '" ry="' + sn(Ry) + '" fill="none" stroke="#36c8e8" stroke-width="7" stroke-opacity="0.16"/>' +
          '<ellipse cx="' + sn(px) + '" cy="' + sn(py) + '" rx="' + sn(Rx) + '" ry="' + sn(Ry) + '" fill="none" stroke="#7cf0ff" stroke-width="2.2" stroke-opacity="0.85"/>' +
          '<ellipse cx="' + sn(px) + '" cy="' + sn(py) + '" rx="' + sn(Rx - 4) + '" ry="' + sn(Ry - 4) + '" fill="none" stroke="#e0ffff" stroke-width="0.9" stroke-opacity="0.7" stroke-dasharray="6 10"/>';
        ctx.body.appendChild(rimG);

        /* 3D 经纬潮汐网（5 经 4 纬，每帧解析重算，绕竖轴缓慢自转） */
        var gridG = document.createElementNS(SVG_NS, 'g');
        var meridians = [], parallels = [];
        for (var m = 0; m < 5; m++) {
          var mp = document.createElementNS(SVG_NS, 'path');
          mp.setAttribute('fill', 'none'); mp.setAttribute('stroke', m % 2 ? '#7af2ff' : '#d4ffff'); mp.setAttribute('stroke-width', m % 2 ? '2' : '1.6'); mp.setAttribute('stroke-opacity', '0.68');
          gridG.appendChild(mp); meridians.push(mp);
        }
        for (var p = 0; p < 4; p++) {
          var pp = document.createElementNS(SVG_NS, 'path');
          pp.setAttribute('fill', 'none'); pp.setAttribute('stroke', '#5ae4f8'); pp.setAttribute('stroke-width', '1.3'); pp.setAttribute('stroke-opacity', '0.45');
          gridG.appendChild(pp); parallels.push(pp);
        }
        ctx.body.appendChild(gridG);

        /* 沿经线流动的高光水珠（底深蓝影 + 白高光） */
        var drops = [];
        for (var d = 0; d < 14; d++) {
          var dg = document.createElementNS(SVG_NS, 'g');
          dg.innerHTML = '<ellipse cx="0" cy="0" rx="3.4" ry="4.8" fill="#3fd8f0" fill-opacity="0.85" stroke="#e8ffff" stroke-width="0.8"/><circle cx="-1" cy="-1.6" r="1.2" fill="#ffffff"/>';
          ctx.body.appendChild(dg); drops.push(dg);
        }

        /* 连接护符盘与护罩右缘的两道细光链 */
        var tetherD = 'M' + sn(px + Rx * 0.94) + ' ' + sn(py - 34) + ' Q' + sn(tx - 24) + ' ' + sn(ty - 8) + ' ' + sn(tx) + ' ' + sn(ty);
        ctx.body.insertAdjacentHTML('beforeend', skillVGlowStroke('sv-tctet', tetherD, 'tide', 0.45));

        /* 精铸潮汐护符盘 R=44：金铜双环 + 24 刻度 + 8 瓣海蓝宝星芒切面 + 中心菱宝石 + 环绕潮珠 */
        var medG = document.createElementNS(SVG_NS, 'g');
        var mGlowT = skillVRad(defs, [['0', '#5cf0ff', '.55'], ['.6', '#2cb8d8', '.25'], ['1', '#1a8ab8', '0']], '50%', '50%', '50%');
        var mHtml = '<circle cx="0" cy="0" r="54" fill="url(#' + mGlowT + ')" opacity="0.85"/>' +
          '<circle cx="0" cy="0" r="42" fill="#0c2538" stroke="#d8ae52" stroke-width="3"/>' +
          '<circle cx="0" cy="0" r="35" fill="none" stroke="#f6d782" stroke-width="1.2"/>' +
          '<circle cx="0" cy="0" r="31" fill="none" stroke="#4fd8f2" stroke-width="2.4" stroke-opacity="0.7"/>';
        for (var t = 0; t < 24; t++) {
          var ta = t * 15 * Math.PI / 180, r1 = t % 3 === 0 ? 34 : 37.5, r2 = 40.5;
          mHtml += '<line x1="' + sn(Math.cos(ta) * r1) + '" y1="' + sn(Math.sin(ta) * r1) + '" x2="' + sn(Math.cos(ta) * r2) + '" y2="' + sn(Math.sin(ta) * r2) + '" stroke="#ffe9a8" stroke-width="' + (t % 3 === 0 ? 1.6 : 0.9) + '"/>';
        }
        var starD = '';
        for (var s = 0; s < 16; s++) {
          var sa = s * Math.PI / 8, sr = s % 2 ? 12 : 28;
          starD += (s ? 'L' : 'M') + sn(Math.cos(sa) * sr) + ',' + sn(Math.sin(sa) * sr);
        }
        starD += 'Z';
        mHtml += '<path d="' + starD + '" fill="#2fb9d8" stroke="#bdf8ff" stroke-width="1.1"/>' +
          '<polygon points="0,-16 12,0 0,16 -12,0" fill="#0e5c7a" stroke="#ffe59a" stroke-width="1.8"/>' +
          '<polygon points="0,-11 7.5,0 0,11 -7.5,0" fill="#8ef4ff"/>' +
          '<polygon points="0,-11 0,11 -7.5,0" fill="#d8ffff"/>';
        var medInner = document.createElementNS(SVG_NS, 'g');
        medInner.innerHTML = mHtml;
        medG.appendChild(medInner);
        var orbiting = [];
        for (var o = 0; o < 4; o++) {
          var oc = document.createElementNS(SVG_NS, 'circle');
          oc.setAttribute('r', '3.6'); oc.setAttribute('fill', '#aef8ff'); oc.setAttribute('stroke', '#d8b05a'); oc.setAttribute('stroke-width', '1.4');
          medG.appendChild(oc); orbiting.push(oc);
        }
        ctx.body.appendChild(medG);
        var tetP = Array.prototype.slice.call(ctx.body.querySelectorAll('[class^="sv-tctet"]'));

        return function (age, fade) {
          bg.setAttribute('opacity', sn(skillUnit(age / 150) * fade));
          var ap = skillOut(skillUnit(age / 260)), scA = 0.72 + 0.28 * ap;
          domeFill.setAttribute('rx', sn(Rx * scA)); domeFill.setAttribute('ry', sn(Ry * scA));
          domeFill.setAttribute('opacity', sn(ap * fade));
          rimG.setAttribute('opacity', sn(ap * fade));
          rimG.querySelectorAll('ellipse').forEach(function (e, idx) {
            if (idx < 2) { e.setAttribute('rx', sn(Rx * scA)); e.setAttribute('ry', sn(Ry * scA)); }
          });

          var phase = age * 0.0011;
          var mOp = ap * fade;
          for (var m = 0; m < meridians.length; m++) {
            var a = phase + m * Math.PI / 5, c = Math.cos(a), rxm = Math.max(1.5, Math.abs(c) * Rx * scA);
            var sweep = c >= 0 ? 1 : 0;
            meridians[m].setAttribute('d', 'M' + sn(px) + ' ' + sn(py - Ry * scA) + ' A' + sn(rxm) + ' ' + sn(Ry * scA) + ' 0 0 ' + sweep + ' ' + sn(px) + ' ' + sn(py + Ry * scA));
            meridians[m].setAttribute('opacity', sn(mOp * (0.32 + 0.4 * Math.abs(c))));
          }
          var lats = [-0.62, -0.22, 0.22, 0.62];
          for (var p = 0; p < parallels.length; p++) {
            var yy = py + lats[p] * Ry * scA, rP = Math.sqrt(1 - lats[p] * lats[p]) * Rx * scA;
            parallels[p].setAttribute('d', 'M' + sn(px - rP) + ' ' + sn(yy) + ' A' + sn(rP) + ' ' + sn(rP * 0.22) + ' 0 0 0 ' + sn(px + rP) + ' ' + sn(yy));
            parallels[p].setAttribute('opacity', sn(mOp * 0.55));
          }
          gridG.setAttribute('opacity', sn(ap * fade));

          for (var i = 0; i < drops.length; i++) {
            var u = (age * 0.00065 + i * 0.137) % 1;
            var ma = (i % 5) * Math.PI / 5 + phase, mc = Math.cos(ma);
            var x0 = Math.sin(u * Math.PI) * mc * Rx * scA * (i % 2 ? 1 : -1);
            var yy2 = py - Ry * scA + u * 2 * Ry * scA;
            var depth = 0.45 + 0.55 * ((x0 >= 0 ? 1 : -1) === (mc >= 0 ? 1 : -1) ? 0.9 : 0.4);
            drops[i].setAttribute('transform', 'translate(' + sn(px + x0) + ' ' + sn(yy2) + ') scale(' + sn(0.75 + 0.3 * Math.sin(u * Math.PI)) + ')');
            drops[i].setAttribute('opacity', sn(mOp * depth * Math.pow(Math.sin(Math.PI * u), 0.4)));
          }

          for (var t = 0; t < tetP.length; t++) tetP[t].setAttribute('opacity', sn(skillUnit((age - 80) / 120) * [0.25, 0.65, 0.85][t % 3] * fade));
          var mu = skillOutBack(skillUnit((age - 40) / 240), 1.5);
          var floatY = ty + Math.sin(age * 0.006) * 3.5;
          medG.setAttribute('transform', 'translate(' + sn(tx) + ' ' + sn(floatY) + ') rotate(' + sn(Math.sin(age * 0.003) * 6) + ') scale(' + sn(Math.max(0.01, mu)) + ')');
          medG.setAttribute('opacity', sn(skillUnit((age - 40) / 60) * fade));
          medInner.setAttribute('transform', 'rotate(' + sn(age * 0.025) + ')');
          for (var o = 0; o < orbiting.length; o++) {
            var oa = age * 0.0035 + o * Math.PI / 2;
            orbiting[o].setAttribute('cx', sn(Math.cos(oa) * 47)); orbiting[o].setAttribute('cy', sn(Math.sin(oa) * 47));
          }
        };
      }
    });
  }

function wardBTideStep(wdef, targetEl, opts, extraOk) {
    return skillVWardRun({
      wdef: wdef, targetEl: targetEl, opts: opts, extraOk: extraOk, variant: 'tidestep', palKey: 'tide', total: 770, disAt: 545,
      bodyCls: 'sx-ts-curtain', sigilScale: 1.68, sigilCol: '#7defff', sigilOpts: { arcs: 8, starN: 0, petals: 0, rDots: 16 },
      build: function (ctx) {
        var defs = ctx.defs, g = ctx.g, sn = ctx.sn, fx = g.fx, fy = Math.min(g.fy, 640);
        var bg = skillVSoftAura(ctx.under, defs, fx + 108, g.cy + 32, 166, 172, 'tide');

        /* 解析新月几何：外圆心(0,0) R，内圆心(d,0) r（d>0 使凸面朝 -x 左、凹口朝 +x 右）。
           交点 (ix, iy)（iy>0 为下方交点）。外弧：iy>0 交点角 aS 递增经 PI 到 2PI-aS（左外凸弧）。
           内弧：从上交点角 aU=atan2(-iy, ix-d) 递减绕 -PI 到 atan2(iy, ix-d)-2PI（左内凹弧）。 */
        function crescentGeom(R, r, d) {
          var ix = (R * R - r * r + d * d) / (2 * d), iy = Math.sqrt(Math.max(1, R * R - ix * ix));
          var aS = Math.atan2(iy, ix), aEnd = Math.PI * 2 - aS;
          var iU = Math.atan2(-iy, ix - d), iD = Math.atan2(iy, ix - d) - Math.PI * 2;
          return { d: d, ix: ix, iy: iy, aS: aS, aEnd: aEnd, iU: iU, iD: iD };
        }
        function xformPt(lx, ly, cx, cy, rotR, sq) {
          var yy = ly * sq;
          return [cx + lx * Math.cos(rotR) - yy * Math.sin(rotR), cy + lx * Math.sin(rotR) + yy * Math.cos(rotR)];
        }
        function crescentD(cx, cy, R, r, d, rotDeg, sq) {
          var G = crescentGeom(R, r, d), rotR = rotDeg * Math.PI / 180, pts = [], i, u, a, p;
          for (i = 0; i <= 44; i++) { u = i / 44; a = G.aS + (G.aEnd - G.aS) * u; p = xformPt(Math.cos(a) * R, Math.sin(a) * R, cx, cy, rotR, sq); pts.push(sn(p[0]) + ',' + sn(p[1])); }
          for (i = 0; i <= 44; i++) { u = i / 44; a = G.iU + (G.iD - G.iU) * u; p = xformPt(G.d + Math.cos(a) * r, Math.sin(a) * r, cx, cy, rotR, sq); pts.push(sn(p[0]) + ',' + sn(p[1])); }
          return 'M' + pts.join('L') + 'Z';
        }

        var mcx = fx + 128, mcy = 530, MR = 128, rotBase = 154;
        /* 主新月三层体积结构：深蓝外轮廓+青描边 / 潮青中层 / 亮青内芯 */
        var outerP = document.createElementNS(SVG_NS, 'path');
        outerP.setAttribute('fill', '#0b4f7c'); outerP.setAttribute('stroke', '#54e2ff'); outerP.setAttribute('stroke-width', '3.4'); outerP.setAttribute('stroke-linejoin', 'round');
        var midP = document.createElementNS(SVG_NS, 'path');
        midP.setAttribute('fill', '#24b5e0');
        var inP = document.createElementNS(SVG_NS, 'path');
        inP.setAttribute('fill', '#8af4ff');
        ctx.body.appendChild(outerP); ctx.body.appendChild(midP); ctx.body.appendChild(inP);

        /* 平行外弧的伴生新月细刃（双潮叠加，偏右上错开） */
        var subBlade = document.createElementNS(SVG_NS, 'path');
        subBlade.setAttribute('fill', '#3ad6f5'); subBlade.setAttribute('stroke', '#e4ffff'); subBlade.setAttribute('stroke-width', '1.6');
        ctx.body.appendChild(subBlade);

        /* 内凹弧白沫浪线（沿左凹弧内圆点集生成） */
        var foamRibbon = document.createElementNS(SVG_NS, 'path');
        foamRibbon.setAttribute('fill', 'none'); foamRibbon.setAttribute('stroke', '#e6feff'); foamRibbon.setAttribute('stroke-width', '5'); foamRibbon.setAttribute('stroke-linecap', 'round');
        var foamRibbon2 = document.createElementNS(SVG_NS, 'path');
        foamRibbon2.setAttribute('fill', 'none'); foamRibbon2.setAttribute('stroke', '#62e9ff'); foamRibbon2.setAttribute('stroke-width', '2.2'); foamRibbon2.setAttribute('stroke-linecap', 'round');
        ctx.body.appendChild(foamRibbon); ctx.body.appendChild(foamRibbon2);

        /* 脚下逆潮滑步水流拖尾 */
        var trails = [];
        for (var t = 0; t < 3; t++) {
          var pt = document.createElementNS(SVG_NS, 'path');
          pt.setAttribute('fill', 'none'); pt.setAttribute('stroke-linecap', 'round');
          pt.setAttribute('stroke', ['#1f9fd6', '#5ee8ff', '#e6feff'][t]); pt.setAttribute('stroke-width', [8, 3.6, 1.6][t]);
          ctx.body.appendChild(pt); trails.push(pt);
        }

        /* 刃面流光水纹 */
        var flowLines = [];
        for (var f = 0; f < 4; f++) {
          var pf = document.createElementNS(SVG_NS, 'path');
          pf.setAttribute('fill', 'none'); pf.setAttribute('stroke', f === 0 ? '#d8ffff' : '#6ee8ff');
          pf.setAttribute('stroke-width', f === 0 ? '2' : '1.4'); pf.setAttribute('stroke-linecap', 'round');
          ctx.body.appendChild(pf); flowLines.push(pf);
        }

        /* 内弧甩出的白沫水滴（向凸面两侧切线甩出带重力抛物线） */
        var drops = [];
        for (var k = 0; k < 28; k++) {
          var dg = document.createElementNS(SVG_NS, 'g');
          var rr = 2 + (k % 4) * 1.2;
          dg.innerHTML = '<circle cx="0" cy="0" r="' + sn(rr) + '" fill="' + (k % 3 === 0 ? '#eaffff' : '#3cc8f0') + '" stroke="#e6ffff" stroke-width="0.9"/>' +
            '<circle cx="' + sn(-rr * 0.3) + '" cy="' + sn(-rr * 0.3) + '" r="' + sn(rr * 0.34) + '" fill="#ffffff"/>';
          dg.setAttribute('opacity', '0');
          ctx.body.appendChild(dg); drops.push(dg);
        }

        return function (age, fade) {
          var ap = skillUnit(age / 150) * fade;
          var draw = skillOut(skillUnit(age / 230));
          var mRot = rotBase + (1 - draw) * -22 + Math.sin(age * 0.005) * 2.5;
          var curX = mcx + (1 - draw) * 36, curY = mcy + (1 - draw) * 12;
          bg.setAttribute('opacity', sn(skillUnit(age / 140) * 0.95 * fade));
          outerP.setAttribute('d', crescentD(curX, curY, MR, MR * 0.86, MR * 0.45, mRot, 1.05));
          midP.setAttribute('d', crescentD(curX, curY, MR * 0.89, MR * 0.755, MR * 0.4, mRot, 1.05));
          inP.setAttribute('d', crescentD(curX, curY, MR * 0.64, MR * 0.54, MR * 0.28, mRot, 1.05));
          outerP.setAttribute('opacity', sn(ap)); midP.setAttribute('opacity', sn(ap * 0.86)); inP.setAttribute('opacity', sn(ap * 0.68));

          subBlade.setAttribute('d', crescentD(curX - 20, curY - 62, MR * 0.66, MR * 0.57, MR * 0.31, mRot + 14, 1));
          subBlade.setAttribute('opacity', sn(skillUnit((age - 70) / 130) * 0.86 * fade));

          var G = crescentGeom(MR, MR * 0.86, MR * 0.45), rotR = mRot * Math.PI / 180;
          function innerLocal(uLocal, offPx) {
            var a = G.iU + (G.iD - G.iU) * uLocal;
            return xformPt(G.d + Math.cos(a) * (MR * 0.86 + (offPx || 0)), Math.sin(a) * (MR * 0.86 + (offPx || 0)), curX, curY, rotR, 1.05);
          }
          var f1 = [], f2 = [], uProg = skillUnit(age / 260);
          for (var q = 0; q <= 26; q++) {
            var uu = 0.06 + (q / 26) * 0.88 * uProg, p1 = innerLocal(uu, -2), p2 = innerLocal(uu, 8 + Math.sin(q * 0.6) * 3);
            f1.push(sn(p1[0]) + ',' + sn(p1[1])); f2.push(sn(p2[0]) + ',' + sn(p2[1]));
          }
          foamRibbon.setAttribute('d', 'M' + f1.join('L'));
          foamRibbon2.setAttribute('d', 'M' + f2.join('L'));
          var fo = skillUnit((age - 40) / 120) * fade;
          foamRibbon.setAttribute('opacity', sn(fo * 0.9)); foamRibbon2.setAttribute('opacity', sn(fo));

          for (var t2 = 0; t2 < trails.length; t2++) {
            var tu = skillUnit((age - 20) / 240), off = t2 * 6;
            var tx0 = fx - 110 - (1 - tu) * 30, ty0 = fy - 2 + off * 0.45;
            trails[t2].setAttribute('d', 'M' + sn(tx0) + ',' + sn(ty0) + ' C' + sn(tx0 + 56) + ',' + sn(ty0 - 12 - off) + ' ' + sn(fx + 36) + ',' + sn(fy - 10 + off) + ' ' + sn(fx + 132 + tu * 26) + ',' + sn(fy - 22 - t2 * 8));
            trails[t2].setAttribute('opacity', sn(tu * [0.45, 0.75, 0.92][t2] * fade));
          }

          for (var fl = 0; fl < flowLines.length; fl++) {
            var u3 = (age * 0.0017 + fl * 0.25) % 1;
            var pa = innerLocal(0.12 + u3 * 0.76, 14 + fl * 9), pb = innerLocal(Math.min(0.95, 0.26 + u3 * 0.76), 16 + fl * 9);
            flowLines[fl].setAttribute('d', 'M' + sn(pa[0]) + ',' + sn(pa[1]) + ' Q' + sn((pa[0] + pb[0]) / 2 - 12) + ',' + sn((pa[1] + pb[1]) / 2) + ' ' + sn(pb[0]) + ',' + sn(pb[1]));
            flowLines[fl].setAttribute('opacity', sn(Math.sin(Math.PI * u3) * ap * 0.85));
          }

          for (var k2 = 0; k2 < drops.length; k2++) {
            var u4 = (age * 0.0015 + k2 * 0.093) % 1;
            var orig = innerLocal(0.1 + ((k2 * 31) % 80) / 100, -4);
            var vx = 28 + ((k2 * 19) % 64), vy = -92 + ((k2 * 41) % 60);
            var ts = u4 * 1.25;
            var dx = orig[0] + vx * ts, dy = orig[1] + vy * ts + 96 * ts * ts;
            var scD = (1 - u4 * 0.42) * skillOut(skillUnit(age / 100));
            drops[k2].setAttribute('transform', 'translate(' + sn(dx) + ' ' + sn(dy) + ') scale(' + sn(scD) + ')');
            drops[k2].setAttribute('opacity', sn(Math.sin(Math.PI * Math.min(1, u4 * 1.06)) * skillUnit(age / 90) * fade));
          }
        };
      }
    });
  }

  function wardBThroneWarm(wdef, targetEl, opts, extraOk) {
    return skillVWardRun({
      wdef: wdef, targetEl: targetEl, opts: opts, extraOk: extraOk, variant: 'thronewarm', palKey: 'gold', total: 830, disAt: 600,
      bodyCls: 'sx-tw-archwrap', sigilScale: 1.78, sigilCol: '#ffd66e', sigilOpts: { arcs: 10, starN: 8, petals: 8, rDots: 16 },
      build: function (ctx) {
        var defs = ctx.defs, g = ctx.g, sn = ctx.sn;
        var box = targetEl.getBoundingClientRect();
        var tx = box.left + box.width * 0.45, ty = box.top + box.height * 0.44;

        /* 日轮圣辉背屏：大暖金日晕 + 18 根柔光光束（全部在骑士身后 ctx.under，光根 r0=98 绝不穿脸，底端 <640） */
        var sunAura = skillVSoftAura(ctx.under, defs, tx, ty, g.S * 2.8, g.S * 2.8, 'gold');
        var beamGrad = skillVLin(defs, 0, 1, 0, 0, [['0', '#ffbe3d', '0'], ['.32', '#ffcf5e', '.2'], ['.68', '#ffe89e', '.36'], ['1', '#fff8dc', '0']]);
        var raysG = document.createElementNS(SVG_NS, 'g');
        var rays = [];
        for (var r = 0; r < 18; r++) {
          var aDeg = r * 20;
          if (aDeg >= 50 && aDeg <= 130) continue;
          var isDown = Math.sin(aDeg * Math.PI / 180) > 0.25;
          var L = isDown ? 74 + (r % 2) * 18 : 112 + (r % 3) * 18;
          var w = isDown ? 13 : 17;
          var pe = document.createElementNS(SVG_NS, 'path');
          pe.setAttribute('d', skillVSoftBeamD(L, w));
          pe.setAttribute('fill', 'url(#' + beamGrad + ')');
          raysG.appendChild(pe);
          rays.push({ el: pe, a: aDeg, L: L, r0: isDown ? 86 : 96 });
        }
        ctx.under.appendChild(raysG);

        /* 身后镂空鎏金哥特圣龛尖拱（glow 已在底层，纯正金色圣龛！） */
        var arch1 = skillVGothicRibCraft(ctx.under, tx + 6, 636, 108, 322, 170, { outer: '#3a270b', mid: '#c99632', hi: '#ffe89e', glow: '#ffbe45', gem: '#ffd66e' });
        var arch2 = skillVGothicRibCraft(ctx.under, tx + 6, 636, 134, 292, 152, { outer: '#4a3010', mid: '#d8a640', hi: '#fff2c4', glow: '#ffbe45', gem: '#ffe89e' });

        /* 身后双金刻度细环与环绕金珠（反向慢转） */
        var ringAG = document.createElementNS(SVG_NS, 'g');
        ringAG.innerHTML = '<circle cx="0" cy="0" r="146" fill="none" stroke="#f5c84c" stroke-width="2.4" stroke-opacity="0.75"/>' +
          '<circle cx="0" cy="0" r="154" fill="none" stroke="#ffe9a8" stroke-width="1" stroke-dasharray="2 7" stroke-opacity="0.85"/>';
        ctx.under.appendChild(ringAG);
        var ringBG = document.createElementNS(SVG_NS, 'g');
        ringBG.innerHTML = '<circle cx="0" cy="0" r="168" fill="none" stroke="#e8b43a" stroke-width="1.4" stroke-opacity="0.55" stroke-dasharray="18 10 3 10"/>';
        ctx.under.appendChild(ringBG);

        /* 上层绕身体外侧两条暖金流光丝带 + 上升金尘 */
        var rib1 = skillVSmoothD([[g.fx - 74, 636], [g.fx - 96, 566], [g.fx - 64, 492], [g.fx - 84, 424], [g.fx - 52, 372]]);
        var rib2 = skillVSmoothD([[g.fx + 78, 636], [g.fx + 104, 570], [g.fx + 74, 502], [g.fx + 96, 438], [g.fx + 66, 386]]);
        ctx.body.insertAdjacentHTML('beforeend', skillVGlowStroke('sv-twr1', rib1, 'gold', 0.8) + skillVGlowStroke('sv-twr2', rib2, 'gold', 0.8));
        var ribP = [];
        for (var q = 0; q < 6; q++) ribP.push(ctx.body.querySelector(q < 3 ? ('.sv-twr1' + (q + 1)) : ('.sv-twr2' + (q - 2))));
        var motes = skillVRisingMotes(ctx.body, 'gold', 32, 1601, {
          accentCol: '#fff6d6',
          place: function (i, u, d) { return [tx - 98 + d.h1 * 196 + Math.sin(u * 6 + i) * 10, 636 - u * 316]; }
        });

        return function (age, fade) {
          sunAura.setAttribute('opacity', sn((0.32 + 0.68 * skillUnit(age / 200)) * (0.85 + 0.15 * Math.sin(age * 0.008)) * fade));
          var rot = age * 0.018;
          for (var i = 0; i < rays.length; i++) {
            var rt = rays[i], breathe = 1 + 0.08 * Math.sin(age * 0.009 + i * 0.7);
            var ar = (rt.a + rot * 0.35) * Math.PI / 180;
            var rx = tx + Math.cos(ar) * rt.r0, ry = ty + Math.sin(ar) * rt.r0;
            /* 下半圈光束限制底端不超 640 */
            var yy = Math.min(640, ry);
            rt.el.setAttribute('transform', 'translate(' + sn(rx) + ' ' + sn(yy) + ') rotate(' + sn(rt.a + rot * 0.35 + 90) + ') scale(' + sn(breathe) + ')');
            rt.el.setAttribute('opacity', sn(skillUnit(age / 160) * 0.68 * fade));
          }
          ringAG.setAttribute('transform', 'translate(' + sn(tx) + ' ' + sn(ty) + ') rotate(' + sn(age * 0.06) + ')');
          ringBG.setAttribute('transform', 'translate(' + sn(tx) + ' ' + sn(ty) + ') rotate(' + sn(-age * 0.045) + ')');
          ringAG.setAttribute('opacity', sn(skillUnit((age - 40) / 150) * fade));
          ringBG.setAttribute('opacity', sn(skillUnit((age - 60) / 150) * fade));
          arch1.paint(skillUnit(age / 380), fade * 0.8);
          arch2.paint(skillUnit((age - 40) / 420), fade * 0.6);
          for (var j = 0; j < ribP.length; j++) ribP[j].setAttribute('opacity', sn(skillUnit((age - 80) / 160) * [0.24, 0.78, 0.96][j % 3] * fade));
          motes(age, skillUnit(age / 150) * fade);
        };
      }
    });
  }

  function wardBOathEcho(wdef, targetEl, opts, extraOk) {
    return skillVWardRun({
      wdef: wdef, targetEl: targetEl, opts: opts, extraOk: extraOk, variant: 'oathecho', palKey: 'oath', total: 800, disAt: 565,
      bodyCls: 'sx-oe-waves', sigilScale: 1.66, sigilCol: '#ffd479', sigilOpts: { arcs: 8, starN: 6, petals: 8, rDots: 16 },
      build: function (ctx) {
        var defs = ctx.defs, g = ctx.g, sn = ctx.sn;
        var ox = g.cx - 24, oy = g.cy + 14;
        var tx = g.cx + 74, ty = g.cy - 34;
        var bg = skillVSoftAura(ctx.under, defs, ox, oy, 190, 175, 'oath');

        /* 脚下三层同步扩散贴地金色声波涟漪 */
        var ripples = [];
        for (var r = 0; r < 3; r++) {
          var rp = document.createElementNS(SVG_NS, 'ellipse');
          rp.setAttribute('cx', sn(g.fx)); rp.setAttribute('cy', sn(Math.min(g.fy, 640)));
          rp.setAttribute('fill', 'none'); rp.setAttribute('stroke', r % 2 ? '#ffe9a8' : '#f4be45'); rp.setAttribute('stroke-width', r % 2 ? '2' : '3.4');
          ctx.under.appendChild(rp); ripples.push(rp);
        }

        /* 三层斜倾金色共鸣音波环（外晕 + 中金 + 白芯三层描边，错相呼吸如声波扩散） */
        var waves = [];
        var wSpec = [{ R: 106, ky: 0.62, tilt: -24 }, { R: 126, ky: 0.62, tilt: 7 }, { R: 146, ky: 0.64, tilt: 34 }];
        for (var i = 0; i < wSpec.length; i++) {
          var s = wSpec[i];
          var wg = document.createElementNS(SVG_NS, 'g');
          wg.innerHTML =
            '<ellipse cx="0" cy="0" rx="' + s.R + '" ry="' + sn(s.R * s.ky) + '" fill="none" stroke="#f0b338" stroke-width="11" stroke-opacity="0.17"/>' +
            '<ellipse cx="0" cy="0" rx="' + s.R + '" ry="' + sn(s.R * s.ky) + '" fill="none" stroke="#f6cc62" stroke-width="3.4" stroke-opacity="0.88"/>' +
            '<ellipse cx="0" cy="0" rx="' + s.R + '" ry="' + sn(s.R * s.ky) + '" fill="none" stroke="#fff8dc" stroke-width="1.25" stroke-opacity="0.95"/>';
          ctx.body.appendChild(wg);
          var orbs = [];
          for (var k = 0; k < 4; k++) {
            var og = document.createElementNS(SVG_NS, 'path');
            og.setAttribute('d', 'M0,-6 L1.5,-1.5 L6,0 L1.5,1.5 L0,6 L-1.5,1.5 L-6,0 L-1.5,-1.5 Z');
            og.setAttribute('fill', k % 2 ? '#fff6d6' : '#ffd66e');
            ctx.body.appendChild(og); orbs.push(og);
          }
          waves.push({ g: wg, sp: s, orbs: orbs, idx: i });
        }

        /* 最外圈音波环上的 40 根律动金波条 */
        var waveBars = [];
        for (var b = 0; b < 40; b++) {
          var bl = document.createElementNS(SVG_NS, 'line');
          bl.setAttribute('stroke', b % 5 === 0 ? '#fff4cc' : '#f7c84f');
          bl.setAttribute('stroke-width', b % 5 === 0 ? '2.3' : '1.5');
          bl.setAttribute('stroke-linecap', 'round');
          waves[2].g.appendChild(bl);
          waveBars.push(bl);
        }
        /* 从誓印盘向左下骑士方向层层传递的 3 道金色扇形声波弧 */
        var echoArcs = [];
        var echoAng0 = Math.atan2(oy - ty, ox - tx);
        for (var ea = 0; ea < 3; ea++) {
          var eg = document.createElementNS(SVG_NS, 'g');
          eg.innerHTML = '<path fill="none" stroke="#f0b338" stroke-width="9" stroke-opacity="0.2" stroke-linecap="round"/>' +
            '<path fill="none" stroke="#f7cc5c" stroke-width="3.2" stroke-opacity="0.85" stroke-linecap="round"/>' +
            '<path fill="none" stroke="#fff8dc" stroke-width="1.2" stroke-linecap="round"/>';
          ctx.body.appendChild(eg);
          echoArcs.push({ g: eg, ps: eg.querySelectorAll('path'), r: 56 + ea * 28 });
        }

        /* 右肩外侧精铸黑金誓印刻度盘（呼应焚心咒印，细金刻度+橙金珠点+中心菱钻） */
        var medG = document.createElementNS(SVG_NS, 'g');
        var mGlowO = skillVRad(defs, [['0', '#ffd66e', '.55'], ['.6', '#e8a02e', '.25'], ['1', '#b87010', '0']], '50%', '50%', '50%');
        var mHtml = '<circle cx="0" cy="0" r="48" fill="url(#' + mGlowO + ')" opacity="0.7"/>' +
          '<circle cx="0" cy="0" r="38" fill="#1b1208" stroke="#d8a840" stroke-width="2.6"/>' +
          '<circle cx="0" cy="0" r="32" fill="none" stroke="#ffe69e" stroke-width="1.1"/>' +
          '<circle cx="0" cy="0" r="24" fill="none" stroke="#b98328" stroke-width="0.9" stroke-dasharray="3 3"/>';
        for (var t = 0; t < 24; t++) {
          var ta = t * 15 * Math.PI / 180, r1 = t % 3 === 0 ? 26 : 29.5, r2 = 33;
          mHtml += '<line x1="' + sn(Math.cos(ta) * r1) + '" y1="' + sn(Math.sin(ta) * r1) + '" x2="' + sn(Math.cos(ta) * r2) + '" y2="' + sn(Math.sin(ta) * r2) + '" stroke="#ffe59a" stroke-width="' + (t % 3 === 0 ? 1.6 : 0.85) + '"/>';
        }
        for (var d = 0; d < 8; d++) {
          var da = d * Math.PI / 4;
          mHtml += '<circle cx="' + sn(Math.cos(da) * 19) + '" cy="' + sn(Math.sin(da) * 19) + '" r="2.6" fill="#ff9d2e" stroke="#fff1c4" stroke-width="0.8"/>';
        }
        mHtml += '<polygon points="0,-14 10,0 0,14 -10,0" fill="#d98a1e" stroke="#fff2c4" stroke-width="1.4"/>' +
          '<polygon points="0,-9 6,0 0,9 0,0" fill="#fff0b8"/>';
        var medSpin = document.createElementNS(SVG_NS, 'g');
        medSpin.innerHTML = mHtml;
        medG.appendChild(medSpin);
        ctx.body.appendChild(medG);

        return function (age, fade) {
          bg.setAttribute('opacity', sn((0.3 + 0.7 * skillUnit(age / 150)) * fade));
          for (var r = 0; r < ripples.length; r++) {
            var u = (age * 0.0014 + r / 3) % 1;
            var rr = 36 + 128 * skillOut(u);
            ripples[r].setAttribute('rx', sn(rr)); ripples[r].setAttribute('ry', sn(rr * 0.22));
            ripples[r].setAttribute('opacity', sn(Math.pow(1 - u, 1.5) * 0.78 * fade));
          }
          for (var i = 0; i < waves.length; i++) {
            var w = waves[i], ph = age * 0.011 - i * 1.25;
            var sc = 0.86 + 0.14 * skillOut(skillUnit(age / 200)) + 0.05 * Math.sin(ph);
            w.g.setAttribute('transform', 'translate(' + sn(ox) + ' ' + sn(oy) + ') rotate(' + sn(w.sp.tilt) + ') scale(' + sn(sc) + ')');
            w.g.setAttribute('opacity', sn((0.78 + 0.22 * Math.sin(ph)) * fade));
            for (var k = 0; k < w.orbs.length; k++) {
              var a = age * 0.0026 * (i % 2 ? -1 : 1) + k * Math.PI / 2 + i * 0.8;
              var lx = Math.cos(a) * w.sp.R * sc, ly = Math.sin(a) * w.sp.R * w.sp.ky * sc, tl = w.sp.tilt * Math.PI / 180;
              var gx = ox + lx * Math.cos(tl) - ly * Math.sin(tl), gy = oy + lx * Math.sin(tl) + ly * Math.cos(tl);
              w.orbs[k].setAttribute('transform', 'translate(' + sn(gx) + ' ' + sn(gy) + ') rotate(' + sn(age * 0.25) + ') scale(' + sn(0.8 + 0.25 * Math.sin(ph + k)) + ')');
              w.orbs[k].setAttribute('opacity', sn(fade));
            }
          }
          for (var bb = 0; bb < waveBars.length; bb++) {
            var ba = bb * (Math.PI * 2 / 40), bcos = Math.cos(ba), bsin = Math.sin(ba);
            var bL = 4 + 15 * Math.abs(Math.sin(age * 0.02 - bb * 0.34));
            waveBars[bb].setAttribute('x1', sn(bcos * 147)); waveBars[bb].setAttribute('y1', sn(bsin * 147 * 0.64));
            waveBars[bb].setAttribute('x2', sn(bcos * (147 + bL))); waveBars[bb].setAttribute('y2', sn(bsin * (147 + bL) * 0.64));
            waveBars[bb].setAttribute('opacity', sn(skillUnit((age - 100) / 120) * 0.88 * fade));
          }
          for (var ek = 0; ek < echoArcs.length; ek++) {
            var eaIt = echoArcs[ek], rr2 = eaIt.r, a0 = echoAng0 - 0.68, a1 = echoAng0 + 0.68;
            var x1 = tx + Math.cos(a0) * rr2, y1 = ty + Math.sin(a0) * rr2, x2 = tx + Math.cos(a1) * rr2, y2 = ty + Math.sin(a1) * rr2;
            var dArc = 'M' + sn(x1) + ' ' + sn(y1) + ' A' + rr2 + ' ' + rr2 + ' 0 0 1 ' + sn(x2) + ' ' + sn(y2);
            for (var ep = 0; ep < 3; ep++) eaIt.ps[ep].setAttribute('d', dArc);
            var waveU = ((age * 0.0026 - ek * 0.24) % 1 + 1) % 1;
            var eo = Math.pow(Math.sin(Math.PI * waveU), 1.2) * skillUnit((age - 70) / 110) * fade;
            eaIt.g.setAttribute('opacity', sn(eo * 0.95));
          }
          var mu = skillOutBack(skillUnit((age - 40) / 220), 1.5);
          medG.setAttribute('transform', 'translate(' + sn(tx) + ' ' + sn(ty + Math.sin(age * 0.007) * 3) + ') scale(' + sn(Math.max(0.01, mu)) + ')');
          medG.setAttribute('opacity', sn(skillUnit((age - 40) / 70) * fade));
          medSpin.setAttribute('transform', 'rotate(' + sn(age * 0.03) + ')');
        };
      }
    });
  }

  /* 防护变体总表（obsidian 由 playWardFX 原黑曜主体处理） */
  var WARD_B_IMPL = {
    ironoath: wardBIronoath,
    ironwall: wardBTiebi,
    bramble: wardBBramble,
    bramblecourt: wardBBrambleCourt,
    emberwall: wardBEmberWall,
    oathwall: wardBOathWall,
    emberveil: wardBEmberVeil,
    everflame: wardBEverflame,
    tidecharm: wardBTideCharm,
    tidestep: wardBTideStep,
    thronewarm: wardBThroneWarm,
    oathecho: wardBOathEcho
  };
  function playWardB(wdef, targetEl, norm) {
    var fn = WARD_B_IMPL[wdef.variant];
    if (!fn) return Promise.resolve(false);
    return fn(wdef, targetEl, norm.opts || {}, norm.allowedExtra);
  }

  /* ==================== 10. 映射与多段接续 ==================== */
  var SKILL_SLASH_MAP = {
    zhanhun:        { kind: 'slash', palette: 'silver',   weight: 'normal', variant: 'crescent', windupMs: 76,  sweepMs: 106, names: ['斩魂'] },
    liekong:        { kind: 'slash', palette: 'silver',   accentPalette: 'hexgold', weight: 'heavy', variant: 'cross', windupMs: 88, sweepMs: 110, names: ['裂空双斩'] },
    anying:         { kind: 'slash', palette: 'obsidian', weight: 'heavy', variant: 'cleave', windupMs: 118, sweepMs: 122, extra: 'voidsmoke', arcMul: 1.05, cxOff: 52, names: ['暗影重击'] },
    pofu:           { kind: 'slash', palette: 'molten',   weight: 'heavy', variant: 'cleave', windupMs: 112, sweepMs: 108, names: ['破釜沉舟'] },
    juesha:         { kind: 'slash', palette: 'hexgold',  weight: 'heavy', variant: 'execute', windupMs: 104, sweepMs: 84, extra: 'execute', names: ['绝杀'] },
    bumie_yuhuo:    { kind: 'slash', palette: 'molten',   weight: 'heavy', variant: 'cleave', windupMs: 114, sweepMs: 116, extra: 'undying', arcMul: 1.08, cxOff: 52, names: ['不灭余火'] },
    canwang_caijue: { kind: 'slash', palette: 'crimson',  accentPalette: 'hexgold', weight: 'heavy', variant: 'execute', windupMs: 118, sweepMs: 88, extra: 'judgement', arcMul: 1.08, names: ['残王裁决'] },
    chongzhan:      { kind: 'slash', palette: 'gold',     weight: 'heavy', variant: 'cleave', windupMs: 136, sweepMs: 116, extra: 'chargeup', arcMul: 1.06, widthMul: 1.12, cxOff: 52, names: ['蓄力重斩'] },
    duanshi:        { kind: 'slash', palette: 'oath',     weight: 'normal', variant: 'crescent', windupMs: 90, sweepMs: 108, extra: 'oath', names: ['断誓斩'] },
    poye_zhiren:    { kind: 'slash', palette: 'hexgold',  accentPalette: 'gold', weight: 'normal', variant: 'crescent', windupMs: 88, sweepMs: 104, extra: 'break', names: ['破夜之刃'] },
    poying:         { kind: 'slash', palette: 'frost',    weight: 'normal', variant: 'pierce', windupMs: 84, sweepMs: 94, extra: 'sunder', names: ['破甲重刺'] },
    zhanshou:       { kind: 'slash', palette: 'silver',   accentPalette: 'verdant', weight: 'normal', variant: 'crescent', windupMs: 86, sweepMs: 104, extra: 'hunt', names: ['斩卫'] },
    qiehuan:        { kind: 'slash', palette: 'violet',   weight: 'normal', variant: 'z-flash', windupMs: 82, sweepMs: 110, extra: 'zflash', cyOff: 92, names: ['转刃'] },
    jiren:          { kind: 'slash', palette: 'verdant',  weight: 'light', variant: 'crescent', windupMs: 84, sweepMs: 106, extra: 'thorn', widthMul: 0.88, names: ['棘刃'] },
    fanjia:         { kind: 'slash', palette: 'gold',     weight: 'heavy', variant: 'ram', windupMs: 102, sweepMs: 98, extra: 'ram', arcMul: 1.05, cyOff: 50, names: ['反甲冲锋'] },
    yuhuo:          { kind: 'slash', palette: 'scarlet',  accentPalette: 'molten', weight: 'light', variant: 'crescent', windupMs: 92, sweepMs: 108, extra: 'brand', names: ['狱火烙印'] },
    chaoluo_zhan:   { kind: 'slash', palette: 'tide',     weight: 'heavy', variant: 'cleave', windupMs: 110, sweepMs: 114, extra: 'tide', arcMul: 1.04, names: ['潮落斩'] },
    duanchao_yinran:{ kind: 'slash', palette: 'tide',     accentPalette: 'molten', weight: 'heavy', variant: 'cleave', windupMs: 110, sweepMs: 112, extra: 'detonate', arcMul: 1.06, cxOff: 52, names: ['断潮引燃'] }
  };
  var SKILL_LANCE_MAP = {
    shihuo_qiang: { kind: 'lance', palette: 'oath', weight: 'normal', variant: 'lance', names: ['誓火长枪'] }
  };
  var SKILL_WARD_MAP = {
    heiyao:          { kind: 'ward', palette: 'obsidian', variant: 'obsidian', names: ['黑曜壁垒'] },
    tieyi:           { kind: 'ward', palette: 'silver',   accent: 'gold',   variant: 'ironoath',      names: ['铁誓'] },
    tiebi:           { kind: 'ward', palette: 'silver',   accent: 'gold',   variant: 'ironwall',      weight: 'heavy', names: ['铁壁反震'] },
    jingji:          { kind: 'ward', palette: 'verdant',  accent: 'gold',   variant: 'bramble',       names: ['荆棘甲胄'] },
    jingwang:        { kind: 'ward', palette: 'verdant',  accent: 'gold',   variant: 'bramblecourt',  weight: 'heavy', names: ['荆棘王庭'] },
    huobi:           { kind: 'ward', palette: 'ember',    accent: 'gold',   variant: 'emberwall',     names: ['余火壁垒'] },
    zhongshi_bilei:  { kind: 'ward', palette: 'oath',     accent: 'gold',   variant: 'oathwall',      weight: 'heavy', names: ['终誓壁垒'] },
    yujin_bizhang:   { kind: 'ward', palette: 'ember',    accent: 'gold',   variant: 'emberveil',     names: ['余烬壁障'] },
    buxi_bilei:      { kind: 'ward', palette: 'obsidian', accent: 'molten', variant: 'everflame',     weight: 'heavy', names: ['不熄壁垒'] },
    huichao_hufu:    { kind: 'ward', palette: 'tide',     accent: 'gold',   variant: 'tidecharm',     names: ['灰潮护符'] },
    nichaobu:        { kind: 'ward', palette: 'tide',     accent: 'silver', variant: 'tidestep',      names: ['逆潮步'] },
    wangzuo_yuwen:   { kind: 'ward', palette: 'gold',     accent: 'molten', variant: 'thronewarm',    names: ['王座余温'] },
    shiyue_huixiang: { kind: 'ward', palette: 'oath',     accent: 'gold',   variant: 'oathecho',      names: ['誓约回响'] }
  };

  /* ==================== 批次 C：强化 buff 7 + 咒印 hex 4 + 献祭 ritual 1（同源黑曜熔铸·体积流体） ==================== */
  function cvA(e, o) { for (var k in o) e.setAttribute(k, String(o[k])); return e; }
  function cvTf(e, x, y, rot, sc, sy) {
    e.setAttribute('transform', 'translate(' + skillSnap(x) + ' ' + skillSnap(y) + ')' + (rot ? ' rotate(' + skillSnap(rot) + ')' : '') + (sc != null ? ' scale(' + skillSnap(sc) + (sy != null ? ' ' + skillSnap(sy) : '') + ')' : ''));
  }
  function cvEl(parent, tag, o) { var e = document.createElementNS(SVG_NS, tag); return parent.appendChild(cvA(e, o || {})); }
  function cvHtml(parent, cls, html) { var g = document.createElementNS(SVG_NS, 'g'); g.setAttribute('class', cls); g.innerHTML = html; parent.appendChild(g); return g; }

  /* 切面晶面器物：与黑曜壁垒同源 Voronoi 法线光照晶板拼合，自定义中心徽记、无刻度虚线 */
  var CV_OUT_HEX = [[0, -1], [0.86, -0.5], [0.86, 0.5], [0, 1], [-0.86, 0.5], [-0.86, -0.5]];
  var CV_OUT_TALL = [[0, -1.12], [0.64, -0.56], [0.64, 0.58], [0, 1.12], [-0.64, 0.58], [-0.64, -0.56]];
  var CV_OUT_DIAM = [[0, -1.1], [0.76, 0], [0, 1.1], [-0.76, 0]];
  var CV_SEED = [[0, -0.62], [-0.4, -0.2], [0.4, -0.2], [0, 0.12], [-0.42, 0.5], [0.42, 0.5], [0, 0.78]];

  function cvRelic(parent, o) {
    var cls = o.cls, out = o.outline, gold = o.gold || '#f6c453', cells = skillVFacetCells(out, o.seeds || CV_SEED, o.cols);
    var perim = '', seams = '', studs = [], plates = '';
    out.forEach(function (p, k) {
      perim += (k ? 'L' : 'M') + p[0].toFixed(3) + ',' + p[1].toFixed(3);
      if (k % 2 === 0) studs.push(p);
    });
    perim += 'Z';
    cells.forEach(function (c, i) {
      seams += c.seamsD;
      plates += '<g class="' + cls + '-plate" data-plate="' + i + '" opacity="0">' +
        '<polygon points="' + c.pts + '" fill="#0d0918" fill-opacity=".78" stroke="#0a0614" stroke-width=".024"/>' + c.tris +
        '<path d="' + c.hiEdges + '" fill="none" stroke="' + o.cols.cSpec + '" stroke-opacity=".5" stroke-width=".013"/></g>';
    });
    var host = cvHtml(parent, cls + '-pos',
      '<g class="sv-sh-wrap ' + cls + '-wrap">' +
        '<circle r="1.5" fill="url(#sg-' + (o.pk || 'gold') + '-glow)" class="' + cls + '-aura" opacity="0"/>' +
        '<path class="' + cls + '-back" d="' + perim + '" fill="none" stroke="' + gold + '" stroke-width=".065" stroke-opacity=".22" opacity="0"/>' + plates +
        '<path class="' + cls + '-seams" d="' + seams + '" fill="none" stroke="' + o.cols.seam + '" stroke-width=".018" opacity="0"/>' +
        '<path class="' + cls + '-trim" d="' + perim + '" fill="none" stroke="' + gold + '" stroke-width=".032" stroke-linejoin="round" opacity="0"/>' +
        '<path class="' + cls + '-trim2" d="' + perim + '" fill="none" stroke="#fff6de" stroke-width=".012" opacity="0" transform="scale(1.05)"/>' +
        '<g class="' + cls + '-studs" opacity="0">' + skillVRivetsHtml(studs, 0.042, gold) + '</g>' +
        '<g class="' + cls + '-boss" opacity="0"><g transform="translate(0 .06)">' + (o.boss || '') + '</g></g>' +
        (o.noRing ? '' : '<g class="' + cls + '-ring" opacity="0"><g transform="scale(1.28)">' + skillSigilMarkup({ arcs: 10, rDots: 20, color: gold, strokeWidth: 1.6, opacity: 0.9 }) + '</g></g>') + '</g>');
    var bind = skillVBindCrystalShield(host, cls, o.S || 58, 0, 0, { wrapSel: '.' + cls + '-wrap', assembleMs: o.assembleMs || 180 });
    var fn = function (age, fade, sc) {
      bind(age, fade, sc == null ? 1 : sc);
      cvTf(host, typeof o.x === 'function' ? o.x(age) : o.x, typeof o.y === 'function' ? o.y(age) : o.y, o.rot ? o.rot(age) : 0, 1);
    };
    fn.host = host;
    return fn;
  }

  function cvGlow(parent, cls, pk, wm) {
    var g = document.createElementNS(SVG_NS, 'g');
    g.innerHTML = skillVGlowStroke(cls, 'M0,0L0,0', pk, wm || 1);
    while (g.firstChild) parent.appendChild(g.firstChild);
    var a = g.querySelectorAll('.' + cls + '1'), b = g.querySelectorAll('.' + cls + '2'), c = g.querySelectorAll('.' + cls + '3');
    return function (op, d) {
      for (var i = 0; i < c.length; i++) {
        a[i].setAttribute('opacity', skillSnap(op * 0.3)); b[i].setAttribute('opacity', skillSnap(op * 0.72)); c[i].setAttribute('opacity', skillSnap(op * 0.96));
        if (d != null) { a[i].setAttribute('d', d); b[i].setAttribute('d', d); c[i].setAttribute('d', d); }
      }
    };
  }
  function cvBoltD(x0, y0, x1, y1, seg, amp, seed) {
    var d = 'M' + skillSnap(x0) + ',' + skillSnap(y0), dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1;
    for (var i = 1; i < seg; i++) {
      var u = i / seg, h = (skillHash01(seed, i, 17) - 0.5) * amp;
      d += 'L' + skillSnap(x0 + dx * u - dy / L * h) + ',' + skillSnap(y0 + dy * u + dx / L * h);
    }
    return d + 'L' + skillSnap(x1) + ',' + skillSnap(y1);
  }
  function cvGearD(t, r1, r2) {
    var d = '', n = t * 4;
    for (var i = 0; i < n; i++) { var r = (i % 4 === 1 || i % 4 === 2) ? r2 : r1, a = i / n * 6.2832; d += (i ? 'L' : 'M') + skillSnap(Math.cos(a) * r) + ',' + skillSnap(Math.sin(a) * r); }
    return d + 'Z';
  }
  function cvPetal(parent, len, w, cMid, gold) {
    var g = document.createElementNS(SVG_NS, 'g');
    var t = skillVQuadFacetHtml([0, 0], [-w, -len * 0.42], [0, -len], [w, -len * 0.42], { cDark: '#1a0c14', cMid: cMid, cSpec: '#ffb37a' });
    g.innerHTML = t.tris + '<path d="' + t.polyD + '" fill="none" stroke="' + (gold || '#f6c453') + '" stroke-width="1.8" stroke-linejoin="round"/>' +
      '<path d="M0,0L0,' + skillSnap(-len * 0.88) + '" stroke="#fff0cc" stroke-width="1.3" stroke-opacity=".78"/>';
    parent.appendChild(g); return g;
  }
  function cvBurstAt(parent, defs, pk, x, y, size, floorY, seed, bornAt, life, extra) {
    extra = extra || {};
    var wrap = document.createElementNS(SVG_NS, 'g');
    parent.appendChild(wrap);
    var kern = skillVBurstKernel(wrap, defs, { x: x, y: y, floorY: floorY, palKey: pk, size: size, seed: seed, life: life || 620,
      lobes: extra.lobes != null ? extra.lobes : 10, shards: extra.shards != null ? extra.shards : 12, sparks: extra.sparks != null ? extra.sparks : 26, motes: extra.motes != null ? extra.motes : 12 });
    return function (age, alpha) {
      var la = age - bornAt;
      if (la < 0 || alpha <= 0.01) { wrap.setAttribute('opacity', '0'); return; }
      kern.paint(la); wrap.setAttribute('opacity', skillSnap(skillUnit(alpha)));
    };
  }

  /* 批次 C 通用四段主时钟骨架（gather → form → surge → dissolve；单时钟驱动，附 root.__svClock） */
  function skillVCRun(o) {
    if (!skillEntryAllowed()) return Promise.resolve(false);
    var svg = skillEnsureDefs(), box = o.targetEl.getBoundingClientRect(), foot = skillFootPoint(o.targetEl, svg), stageH = skillStageHeight(svg);
    var S = skillClamp(stageH * 0.095, 78, 116), sn = skillSnap, fam = o.fam, pk = o.palKey || 'molten', ak = o.accKey || 'gold';
    var pal = skillGetPalette(pk), acc = skillGetPalette(ak);
    var cx = o.cx != null ? o.cx : box.left + box.width * (fam === 'hex' ? 0.54 : 0.52);
    var cy = o.cy != null ? o.cy : box.top + box.height * (fam === 'hex' ? 0.56 : 0.48);
    var total = o.total || 860, formAt = o.formAt || 150, surgeAt = o.surgeAt || 260, dissAt = o.dissAt || Math.round(total * 0.72);
    var root = skillBeginRoot('sx-' + fam + ' sx-' + fam + '-' + o.variant + ' skill-fx-' + fam, o.card.id || o.def.id || '', o.def.weight || 'normal', pk, o.variant, fam);
    root.setAttribute('data-stage', 'gather');
    cvA(root, { 'data-dur': sn(total), 'data-form': sn(formAt), 'data-surge': sn(surgeAt), 'data-diss': sn(dissAt) });
    var defs = skillPrivateDefs(), under = cvEl(root, 'g', { class: 'sv-c-under' }), bodyWrap = cvEl(root, 'g', { class: o.bodyCls }), top = cvEl(root, 'g', { class: 'sv-c-top' });
    var sigil = null, ww1 = null, ww2 = null;
    if (o.floor !== false) {
      var sigR = S * (o.floorScale || (fam === 'hex' ? 1.05 : 1.42));
      sigil = skillVFloorSigil(under, foot.x, foot.y - 6, pk, o.sigilCol || pal.core, sigR, { arcs: 8, petals: 8, rDots: 16 });
      var waveG = cvEl(under, 'g', { transform: 'translate(' + sn(foot.x) + ' ' + sn(foot.y - 4) + ') scale(1,0.16)' });
      ww1 = cvEl(waveG, 'ellipse', { cx: 0, cy: 0, rx: 10, ry: 10, fill: 'none', stroke: pal.core, 'stroke-width': 5, opacity: 0 });
      ww2 = cvEl(waveG, 'ellipse', { cx: 0, cy: 0, rx: 10, ry: 10, fill: 'none', stroke: pal.hot, 'stroke-width': 2, opacity: 0 });
    }
    skillAttachDefs(root, defs);
    var ctx = { root: root, defs: defs, g: { svg: svg, box: box, cx: cx, cy: cy, S: S, fx: foot.x, fy: foot.y - 6, stageH: stageH }, pal: pal, acc: acc, pk: pk, ak: ak, sn: sn, fam: fam, under: under, body: bodyWrap, top: top, total: total, formAt: formAt, surgeAt: surgeAt, dissAt: dissAt, isLite: skillAnimLite() };
    var userPaint = o.build(ctx) || function () {};
    return new Promise(function (resolve) {
      var settled = false;
      function settle(v) { if (!settled) { settled = true; resolve(v); } }
      root.__svClock = skillFxClock(total, skillLiveAllowed(root, o.extraOk, o.targetEl), function (age) {
        root.setAttribute('data-stage', age >= dissAt ? 'dissolve' : (age >= surgeAt ? 'surge' : (age >= formAt ? 'form' : 'gather')));
        var fade = age > dissAt ? Math.max(0, 1 - (age - dissAt) / Math.max(1, total - dissAt)) : 1;
        if (sigil) sigil.paint(age, fade);
        if (ww1) {
          var w1 = skillUnit(age / 380), w2 = skillUnit((age - formAt * 0.6) / 420), r1 = S * (0.3 + 1.1 * skillOut(w1)), r2 = S * (0.3 + 1.35 * skillOut(w2));
          cvA(ww1, { rx: sn(r1), ry: sn(r1), opacity: sn(w1 < 1 ? Math.pow(1 - w1, 1.4) * 0.75 * (0.4 + 0.6 * fade) : 0) });
          cvA(ww2, { rx: sn(r2), ry: sn(r2), opacity: sn(w2 > 0 && w2 < 1 ? Math.pow(1 - w2, 1.5) * 0.8 * fade : 0) });
        }
        userPaint(age, fade);
        if (age >= formAt + 36) settle(true);
      }, function (completed) { skillCleanRoot(root); settle(true); });
    });
  }

  /* ==================== v3.5 批次 C 视觉重制 v2（黑曜熔铸·体积流体：大晶格器物 + 四层回采飘带 + 簇生背焰） ==================== */
  var CV_NO_FLOOR_SEL = '.sv-b-gpool, .sv-b-soot, .sv-b-ew1, .sv-b-ew2, .sv-b-fg1, .sv-b-fg2, .sv-b-fg3';
  function cvStripKernel(el) {
    Array.prototype.slice.call(el.querySelectorAll(CV_NO_FLOOR_SEL)).forEach(function (n) { if (n.parentNode) n.parentNode.removeChild(n); });
  }
  /* 纯体积爆裂火团（无地面池/地裂/地面环，主体 wrapper 统一控显隐） */
  function cvBurst2(parent, defs, pk, x, y, size, seed, bornAt, life, o) {
    o = o || {};
    var wrap = cvEl(parent, 'g', { opacity: 0 });
    var kern = skillVBurstKernel(wrap, defs, { x: x, y: y, floorY: y + size, palKey: pk, size: size, seed: seed, life: life || 700,
      lobes: o.lobes != null ? o.lobes : 16, shards: o.shards != null ? o.shards : 14, sparks: o.sparks != null ? o.sparks : 32, motes: o.motes != null ? o.motes : 14 });
    cvStripKernel(kern.el);
    return function (age, alpha) {
      var la = age - bornAt;
      if (la < 0 || alpha <= 0.01) { wrap.setAttribute('opacity', '0'); return; }
      kern.paint(la);
      wrap.setAttribute('opacity', sn2(skillUnit(alpha)));
    };
  }
  function sn2(v) { return skillSnap(v); }
  function cvCubic(p0, p1, p2, p3) {
    return function (u) {
      var v = 1 - u, a = v * v * v, b = 3 * v * v * u, c = 3 * v * u * u, d = u * u * u;
      return { x: a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], y: a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1] };
    };
  }
  /* 四层体积流体飘带（深曜暗底 → 主色 → 亮芯 → 白炽芯；头进尾追 + 法向摆波；无圆珠、无灯珠线） */
  function cvFlow4(parent, pk, W) {
    var pal = skillGetPalette(pk);
    var cols = [pal.deep, pal.core, pal.hot, '#fff6e0'], kW = [1, 0.7, 0.36, 0.13], opB = [0.66, 0.9, 0.94, 0.92];
    var els = cols.map(function (c, i) { return cvEl(parent, 'path', { fill: c, opacity: 0 }); });
    return function (smp, head, span, alpha, waveAmp, ph) {
      var hi = skillUnit(head), lo = Math.max(0, hi - (span || 0.85)), a = alpha == null ? 1 : alpha;
      for (var i = 0; i < 4; i++) {
        els[i].setAttribute('opacity', sn2(opB[i] * a));
        els[i].setAttribute('d', a <= 0.01 ? '' : skillRibbonD(smp, lo, hi, function (u) {
          var s = lo + (hi - lo) * u;
          var taper = Math.pow(Math.sin(Math.PI * u), 0.72);
          return W * kW[i] * taper * (0.88 + 0.12 * Math.sin(s * 18 - (ph || 0)));
        }, function (u) {
          var s = lo + (hi - lo) * u;
          return Math.sin(s * 11 - (ph || 0)) * (waveAmp || 0) * Math.sin(Math.PI * s);
        }, 24));
      }
    };
  }
  /* 体积能量球（球体径向渐变 + 高光斑，局部原点居中） */
  function cvOrb2(parent, defs, pk, r) {
    var pal = skillGetPalette(pk);
    var gid = skillVRad(defs, [['0', '#ffffff', 1], ['.22', pal.hot, 1], ['.55', pal.core, .96], ['.84', pal.mid, .78], ['1', pal.deep, .12]], '44%', '40%', '62%');
    var g = cvEl(parent, 'g', { opacity: 0 });
    cvEl(g, 'circle', { r: sn2(r), fill: 'url(#' + gid + ')' });
    cvEl(g, 'ellipse', { cx: sn2(-r * 0.3), cy: sn2(-r * 0.32), rx: sn2(r * 0.22), ry: sn2(r * 0.14), fill: '#ffffff', opacity: 0.85, transform: 'rotate(-30 ' + sn2(-r * 0.3) + ' ' + sn2(-r * 0.32) + ')' });
    return { g: g, paint: function (x, y, sc, op) { cvTf(g, x, y, 0, sc); g.setAttribute('opacity', sn2(op)); } };
  }
  /* 分叉体积闪电束（外光晕 / 中主色 / 白炽芯 三层 stroke） */
  function cvArc(parent, pk, w) {
    var pal = skillGetPalette(pk);
    var cols = [[pal.core, (w || 3) * 4.2, 0.24], [pal.hot, (w || 3) * 1.9, 0.85], ['#f6fdff', (w || 3) * 0.75, 1]];
    var els = cols.map(function (c) { return cvEl(parent, 'path', { fill: 'none', stroke: c[0], 'stroke-width': c[1], 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 0 }); });
    return function (d, op) {
      for (var i = 0; i < 3; i++) { els[i].setAttribute('d', op > 0.01 ? d : ''); els[i].setAttribute('opacity', sn2(op * cols[i][2])); }
    };
  }
  function cvBranchD(x0, y0, x1, y1, seg, amp, seed, forks) {
    var d = cvBoltD(x0, y0, x1, y1, seg || 9, amp || 22, seed || 3);
    for (var k = 0; k < (forks || 2); k++) {
      var u = 0.32 + k * 0.26, bx = x0 + (x1 - x0) * u, by = y0 + (y1 - y0) * u;
      var a = Math.atan2(y1 - y0, x1 - x0) + (k % 2 ? 0.6 : -0.55), fl = Math.hypot(x1 - x0, y1 - y0) * 0.28;
      d += cvBoltD(bx, by, bx + Math.cos(a) * fl, by + Math.sin(a) * fl, 4, 10, (seed || 3) + k * 13).replace(/^M[^L]+/, 'M' + sn2(bx) + ',' + sn2(by));
    }
    return d;
  }
  /* 干净双层背环 + 8 菱星钉（局部坐标居中，需外层 translate 定位） */
  function cvHaloClean(parent, R, col) {
    var g = cvEl(parent, 'g', { opacity: 0 });
    cvEl(g, 'circle', { r: sn2(R), fill: 'none', stroke: col, 'stroke-width': 7, 'stroke-opacity': 0.14 });
    cvEl(g, 'circle', { r: sn2(R), fill: 'none', stroke: col, 'stroke-width': 2.1, 'stroke-opacity': 0.82 });
    cvEl(g, 'circle', { r: sn2(R * 0.88), fill: 'none', stroke: col, 'stroke-width': 1.1, 'stroke-opacity': 0.45 });
    var pin = '';
    for (var i = 0; i < 8; i++) { var a = i * Math.PI / 4, x = Math.cos(a) * R, y = Math.sin(a) * R; pin += '<path d="M' + sn2(x) + ',' + sn2(y - 5) + 'L' + sn2(x + 4) + ',' + sn2(y) + 'L' + sn2(x) + ',' + sn2(y + 5) + 'L' + sn2(x - 4) + ',' + sn2(y) + 'Z" fill="' + col + '"/>'; }
    var pins = cvHtml(g, 'cv-pins', pin);
    return { g: g, paint: function (age, sc, op, dir) { cvTf(g, 0, 0, (dir || 1) * age * 0.012, sc); pins.setAttribute('transform', 'rotate(' + sn2(-(dir || 1) * age * 0.022) + ')'); g.setAttribute('opacity', sn2(op)); } };
  }
  /* 大晶格切面器物（封装 cvRelic：noRing、少大格种子、放大尺寸 S，外层定位 + 自转/缩放） */
  var CV_SEEDS8 = [[0, -0.46], [-0.42, -0.26], [0.42, -0.26], [-0.36, 0.24], [0.36, 0.24], [0, 0.02], [0, 0.58], [-0.2, 0.02]];
  function cvRelic2(parent, o) {
    o.noRing = true;
    o.seeds = o.seeds || CV_SEEDS8;
    var inner = cvRelic(parent, o);
    var host = inner.host;
    return function (age, fade, sc, rot, dx, dy) {
      inner(age, fade, sc == null ? 1 : sc);
      cvTf(host, (typeof o.x === 'function' ? o.x(age) : o.x) + (dx || 0), (typeof o.y === 'function' ? o.y(age) : o.y) + (dy || 0), (rot || 0) + (o.rot ? o.rot(age) : 0), 1);
      host.setAttribute('opacity', sn2(fade));
    };
  }
  /* 成簇体积火翼（多簇根部重叠的 StreamFlames，左右扇形包抱） */
  function cvFlameWings(parent, defs, pk, x, y, sizeK, spread) {
    var h = 230 * (sizeK || 2.4) / 2.4;
    var left = skillVStreamFlames(parent, defs, pk, x - (spread || 54), y, 74, h, 24, 211, -112, 26, (sizeK || 2.4) * 1.05);
    var mid = skillVStreamFlames(parent, defs, pk, x, y + 8, 96, h * 1.08, 26, 223, -90, 24, (sizeK || 2.4) * 1.1);
    var right = skillVStreamFlames(parent, defs, pk, x + (spread || 54), y, 74, h, 24, 239, -68, 26, (sizeK || 2.4) * 1.05);
    return function (age, op) { left.paint(age, op); mid.paint(age, op); right.paint(age, op); };
  }
  function cvPlume(parent, defs, pk, x, y, w, h, cnt, seed, dir, sizeK) {
    var f = skillVStreamFlames(parent, defs, pk, x, y, w, h, cnt || 30, seed || 77, dir == null ? -90 : dir, 26, sizeK || 2.3);
    return function (age, op) { f.paint(age, op); };
  }
  /* 地面真实比例波环（ry = rx*0.18） */
  function cvGroundWaves(parent, fx, fy, pk, maxR) {
    var pal = skillGetPalette(pk);
    var e1 = cvEl(parent, 'ellipse', { cx: sn2(fx), cy: sn2(fy), rx: 10, ry: 2, fill: 'none', stroke: pal.core, 'stroke-width': 3.4, opacity: 0 });
    var e2 = cvEl(parent, 'ellipse', { cx: sn2(fx), cy: sn2(fy), rx: 10, ry: 2, fill: 'none', stroke: pal.hot, 'stroke-width': 2, opacity: 0 });
    return function (age, t0, op) {
      [ [e1, 0], [e2, 150] ].forEach(function (pair) {
        var u = skillUnit((age - t0 - pair[1]) / 520), r = 26 + (maxR || 210) * skillOut(u);
        pair[0].setAttribute('rx', sn2(r)); pair[0].setAttribute('ry', sn2(r * 0.18));
        pair[0].setAttribute('opacity', sn2(u > 0 && u < 1 ? Math.pow(1 - u, 1.5) * (op == null ? 0.85 : op) : 0));
      });
    };
  }

  /* ---------- C01 猩红契约：巨碑猩红圣契 + 左右晶翼卫盾 + 金红十字圣徽 + 环抱绯红火翼 + 金红流体注心 ---------- */
  function buffCScarletPact(ctx) {
    var g = ctx.g, sn = ctx.sn, cx = g.cx, cy = g.cy - 8, S = g.S;
    var aura = skillVSoftAura(ctx.under, ctx.defs, cx, cy, 164, 168, 'crimson');
    var halo = cvEl(ctx.under, 'g', { transform: 'translate(' + sn(cx) + ' ' + sn(cy) + ')' });
    var hr = cvHaloClean(halo, 136, '#ffd57a');
    var wings = cvFlameWings(ctx.under, ctx.defs, 'crimson', cx, cy + 88, 2.55, 76);
    var colsM = { cDark: '#2b0512', cMid: '#a81c2e', cSpec: '#ff8a6e', seam: '#ff7b64' };
    var colsW = { cDark: '#240612', cMid: '#8c1a2e', cSpec: '#ff9776', seam: '#ff8a66' };
    var gemL = cvRelic2(ctx.body, { cls: 'scpl', outline: [[0, -1.05], [0.68, -0.42], [0.54, 0.62], [0, 0.95], [-0.54, 0.62], [-0.68, -0.42]], cols: colsW, gold: '#f4c465', pk: 'crimson', S: S * 0.98, x: cx - 98, y: cy + 12, rot: function () { return -15; } });
    var gemR = cvRelic2(ctx.body, { cls: 'scpr', outline: [[0, -1.05], [0.68, -0.42], [0.54, 0.62], [0, 0.95], [-0.54, 0.62], [-0.68, -0.42]], cols: colsW, gold: '#f4c465', pk: 'crimson', S: S * 0.98, x: cx + 98, y: cy + 12, rot: function () { return 15; } });
    var main = cvRelic2(ctx.body, { cls: 'pact', outline: [[0, -1.2], [0.62, -0.78], [0.66, 0.36], [0, 1.12], [-0.66, 0.36], [-0.62, -0.78]], cols: colsM, gold: '#ffd06e', pk: 'crimson', S: S * 1.16, x: cx, y: cy,
      boss: '<polygon points="0,-0.56 0.09,-0.56 0.09,-0.13 0.42,-0.13 0.42,0.05 0.09,0.05 0.09,0.56 -0.09,0.56 -0.09,0.05 -0.42,0.05 -0.42,-0.13 -0.09,-0.13 -0.09,-0.56" fill="#ff5b43" stroke="#ffe09a" stroke-width="0.03"/><polygon points="0,-0.44 0.045,-0.44 0.045,-0.04 0.3,-0.04 0.3,0.0 0.045,0.0 0.045,0.44 -0.045,0.44 -0.045,0.0 -0.3,0.0 -0.3,-0.04 -0.045,-0.04 -0.045,-0.44" fill="#fff6e0"/>' });
    var flows = [];
    for (var k = 0; k < 2; k++) flows.push(cvFlow4(ctx.under, 'gold', 16));
    var coreOrb = cvOrb2(ctx.top, ctx.defs, 'crimson', 34);
    var surgeB = cvBurst2(ctx.under, ctx.defs, 'crimson', cx, cy, 205, 61, ctx.surgeAt - 18, 680, { lobes: 14, shards: 10, sparks: 34 });
    var gw = cvGroundWaves(ctx.under, g.fx, g.fy, 'crimson', 235);
    var dirs = [[-1, -1], [1, -1]];
    return function (age, fade) {
      aura.setAttribute('opacity', sn(skillUnit(age / 140) * 0.95 * fade));
      hr.paint(age, skillOut(skillUnit(age / 150)) * 1.04, skillUnit(age / 140) * fade, 1);
      wings(age, skillUnit((age - 40) / 130) * fade);
      gemL(age, fade * skillUnit((age - 18) / 80), 0.92 + 0.08 * skillUnit(age / ctx.formAt), -14 - 2 * Math.sin(age * 0.006));
      gemR(age, fade * skillUnit((age - 18) / 80), 0.92 + 0.08 * skillUnit(age / ctx.formAt), 14 + 2 * Math.sin(age * 0.006));
      main(age, fade, 1 + 0.035 * Math.sin(age * 0.011));
      for (var i = 0; i < dirs.length; i++) {
        var d = dirs[i], p0 = [cx + d[0] * 176, cy - 242], p3 = [cx + d[0] * 26, cy - 64];
        var m1 = [cx + d[0] * 150, cy - 186], m2 = [cx + d[0] * 62, cy - 120];
        var smp = cvCubic(p0, m1, m2, p3);
        var run = skillUnit((age - 8 - i * 24) / 210), span = 0.72 + 0.22 * Math.sin(age * 0.006 + i * 2);
        flows[i](smp, run, span, fade * skillUnit((age - 8) / 80), 12, age * 0.02 + i * 3);
      }
      var opS = skillUnit((age - 70) / 120) * fade;
      coreOrb.paint(cx, cy - 4, 0.62 + 0.14 * Math.sin(age * 0.018), opS * 0.36);
      surgeB(age, skillUnit((age - ctx.surgeAt + 18) / 50) * fade);
      gw(age, ctx.surgeAt - 40, fade);
    };
  }

  /* ---------- C02 血月契约：饱满血蚀新月环抱黑曜血晶 + 月引五条猩红宽飘带抽敌血气 + 敌胸月蚀血印 ---------- */
  function buffCBloodMoonPact(ctx) {
    var g = ctx.g, sn = ctx.sn, cx = g.cx, cy = g.cy - 6, S = g.S;
    var foe = document.querySelector('#stage .actor.enemy') || null;
    var fbox = foe ? foe.getBoundingClientRect() : { left: cx + 620, top: cy - 180, width: 200, height: 340 };
    var tx = fbox.left + fbox.width * 0.5, ty = fbox.top + fbox.height * 0.54;
    var aura = skillVSoftAura(ctx.under, ctx.defs, cx, cy, 164, 168, 'blood');
    var halo = cvEl(ctx.under, 'g', { transform: 'translate(' + sn(cx) + ' ' + sn(cy) + ')' });
    var hr = cvHaloClean(halo, 126, '#ff6b66');
    var moonG = cvEl(ctx.body, 'g'), R = S * 1.22, ri = R * 0.78, off = R * 0.46;
    var moonD = 'M0,' + sn(-R) + 'A' + sn(R) + ',' + sn(R) + ' 0 1,0 0,' + sn(R) + 'C' + sn(-R * 0.72) + ',' + sn(R * 0.52) + ' ' + sn(-R * 0.72) + ',' + sn(-R * 0.52) + ' 0,' + sn(-R) + 'Z';
    var mg = skillRGrad(ctx.defs, [['0', '#ff3b3b', 1], ['.45', '#a81128', 1], ['.82', '#4c0716', 1], ['1', '#1c020a', 1]]).id;
    cvHtml(moonG, 'bm-moon-art',
      '<path d="' + moonD + '" fill="url(#' + mg + ')" stroke="#1a0208" stroke-width="4"/>' +
      '<path d="M0,' + sn(-R * 0.92) + 'C' + sn(-R * 0.66) + ',' + sn(-R * 0.48) + ' ' + sn(-R * 0.66) + ',' + sn(R * 0.48) + ' 0,' + sn(R * 0.92) + '" fill="none" stroke="#ff6e62" stroke-width="2.4" stroke-opacity=".88"/>' +
      '<path d="' + moonD + '" fill="none" stroke="#ffba66" stroke-width="2.2" stroke-opacity=".9"/>' +
      '<path d="M' + sn(off * 0.62) + ',' + sn(-R * 0.86) + 'A' + sn(ri * 1.18) + ',' + sn(ri * 1.18) + ' 0 0,1 ' + sn(off * 0.62) + ',' + sn(R * 0.86) + '" fill="none" stroke="#ff4d5e" stroke-width="2.2" stroke-opacity=".8"/>');
    /* 月腹暗曜血晶格纹理（数块深红暗棱面叠出宝石切面，非平纸） */
    var moonCut = cvEl(moonG, 'g');
    [[[-92, -58], [-62, -92], [-44, -44]], [[-100, 0], [-68, -40], [-54, 22]], [[-94, 58], [-56, 20], [-60, 76]], [[-62, 96], [-52, 32], [-28, 104]]].forEach(function (tri) {
      cvEl(moonCut, 'polygon', { points: tri.map(function (p) { return p[0] + ',' + p[1]; }).join(' '), fill: '#ff2e48', 'fill-opacity': 0.16 });
    });
    var coreGem = cvRelic2(ctx.body, { cls: 'bmcore', outline: [[0, -0.86], [0.62, 0], [0, 0.86], [-0.62, 0]], cols: { cDark: '#1d030a', cMid: '#a8182e', cSpec: '#ff6e6e', seam: '#ff5566' }, gold: '#ffcf70', pk: 'crimson', S: S * 0.30, x: cx - R * 0.46, y: cy + R * 0.56 });
    var backF = skillVStreamFlames(ctx.under, ctx.defs, 'blood', cx - 104, cy + 74, 42, 168, 18, 131, -122, 24, 1.85);
    var backF2 = skillVStreamFlames(ctx.under, ctx.defs, 'blood', cx - 118, cy + 22, 34, 150, 14, 137, -114, 22, 1.7);
    /* 月引五条猩红宽流体带（玩家新月 → 敌人胸腹，强弯曲弧线） */
    var flows = [];
    for (var i = 0; i < 5; i++) flows.push(cvFlow4(ctx.under, i % 2 ? 'blood' : 'crimson', 20 - i * 1.4));
    /* 敌胸月蚀血印 */
    var sealG = cvEl(ctx.top, 'g', { opacity: 0 });
    var sealH = cvHaloClean(sealG, 44, '#ff6b7a');
    var sealGem = cvHtml(sealG, 'bm-seal-gem', skillVQuadFacetHtml([0, -34], [26, 0], [0, 34], [-26, 0], { cDark: '#24030b', cMid: '#b3162e', cSpec: '#ff7c72' }).tris +
      '<path d="M0,-34L26,0L0,34L-26,0Z" fill="none" stroke="#ffc878" stroke-width="2"/><polygon points="0,-18 10,0 0,18 -10,0" fill="#fff0e0" fill-opacity=".9"/>');
    var sealAura = skillVSoftAura(ctx.under, ctx.defs, tx + 8, ty, 98, 98, 'blood');
    var gw = cvGroundWaves(ctx.under, g.fx, g.fy, 'blood', 225);
    return function (age, fade) {
      aura.setAttribute('opacity', sn(skillUnit(age / 140) * 0.9 * fade));
      sealAura.setAttribute('opacity', sn(skillUnit((age - 150) / 150) * 0.85 * fade));
      hr.paint(age, 1 + 0.05 * Math.sin(age * 0.008), skillUnit(age / 140) * 0.85 * fade, -1);
      var msc = 0.55 + 0.45 * skillOutBack(skillUnit(age / ctx.formAt), 1.5);
      cvTf(moonG, cx, cy, -14 + (1 - skillUnit(age / ctx.formAt)) * 36 + Math.sin(age * 0.005) * 2.2, msc);
      moonG.setAttribute('opacity', sn(skillUnit(age / 70) * fade));
      backF.paint(age, skillUnit((age - 40) / 120) * 0.85 * fade);
      backF2.paint(age, skillUnit((age - 60) / 120) * 0.85 * fade);
      coreGem(age, fade * skillUnit((age - 30) / 90), 1 + 0.06 * Math.sin(age * 0.014), 0, (msc - 1) * 40);
      for (var k = 0; k < 5; k++) {
        var oY = (k - 2) * 16, fY = (k - 2) * 13;
        var a = [cx + 42, cy + oY * 1.6 + 26], e = [tx, ty + fY];
        var c1 = [cx + 210 + k * 16, cy - 120 - (k % 2) * 44 + oY * 3.2], c2 = [tx - 235, ty + 92 - k * 24];
        var smp = cvCubic(a, c1, c2, e);
        var head = skillUnit((age - 75 - k * 22) / 165);
        var span = skillUnit(age / 250) < 1 ? 0.72 : 0.66 + 0.24 * Math.sin(age * 0.009 + k * 1.3);
        flows[k](smp, head, span, fade * skillUnit((age - 75) / 100), 22, age * 0.022 + k * 2.1);
      }
      cvTf(sealG, tx + 8, ty, age * 0.4, 1.42 * skillOutBack(skillUnit((age - 140) / 140), 1.6));
      sealG.setAttribute('opacity', sn(skillUnit((age - 135) / 60) * fade));
      sealH.paint(age, 1 + 0.07 * Math.sin(age * 0.016), 0.9 * fade, -1);
      gw(age, ctx.surgeAt - 30, fade * 0.85);
    };
  }

  /* ---------- C03 蓄势待发：鎏金黑曜弧度满弓 + 白炽重箭引而不发 + 向心星砂螺旋 + 箭簇能量球凝聚 ---------- */
  function buffCDrawnString(ctx) {
    var g = ctx.g, sn = ctx.sn, cx = g.cx + 26, cy = g.cy - 10;
    var aura = skillVSoftAura(ctx.under, ctx.defs, cx, cy, 164, 168, 'gold');
    var ground = cvGroundWaves(ctx.under, g.fx, g.fy, 'gold', 210);
    var rig = cvEl(ctx.body, 'g');
    /* 弧度饱满右凸金弓：局部 x = 88*sin(PI*u)+6, y = -132..132 */
    var bowSmp = function (u) { return { x: 88 * Math.sin(Math.PI * u) + 6, y: -132 + 264 * u }; };
    var bowDark = cvEl(rig, 'path', { fill: '#1c1006', opacity: 0 });
    var bowOuter = cvEl(rig, 'path', { fill: '#9a6724', opacity: 0 });
    var bowMid = cvEl(rig, 'path', { fill: '#ebb64c', opacity: 0 });
    var bowCore = cvEl(rig, 'path', { fill: '#fff0b8', opacity: 0 });
    /* 上下黑金弓梢尖锥与弦扣 */
    cvHtml(rig, 'ds-tips', skillVSpike3DHtml(6, -120, 12, -158, 12, { cDark: '#231408', cMid: '#b8832f', cSpec: '#ffe59a' }) + skillVSpike3DHtml(6, 120, 12, 158, 12, { cDark: '#231408', cMid: '#b8832f', cSpec: '#ffe59a' }) +
      '<circle cx="6" cy="-132" r="6" fill="#2b190a" stroke="#ffd978" stroke-width="2.4"/><circle cx="6" cy="132" r="6" fill="#2b190a" stroke="#ffd978" stroke-width="2.4"/>');
    var strEls = [[9, '#ffd97a', 0.24], [3.4, '#ffe49c', 0.92], [1.5, '#ffffff', 1]].map(function (c) { return cvEl(rig, 'path', { fill: 'none', stroke: c[1], 'stroke-width': c[0], opacity: 0, 'stroke-linecap': 'round' }); });
    /* 重箭局部原点 = 箭尾（贴在弦拉点）：箭杆 x=-8..-132，箭簇 x=-124..-172（朝左），尾羽在 x=-2..-34 */
    var arrow = cvHtml(rig, 'ds-arrow', skillVSpike3DHtml(-122, 0, -172, 0, 15, { cDark: '#4c2f0e', cMid: '#ebb64c', cSpec: '#fffbe8' }) +
      '<rect x="-132" y="-3.4" width="124" height="6.8" rx="2" fill="#cf9230" stroke="#2e1b07" stroke-width="1.3"/>' +
      '<rect x="-128" y="-1.3" width="118" height="2.3" fill="#fff3c8"/>' +
      '<polygon points="0,0 -34,-14 -26,0 -34,14" fill="#1f1308" stroke="#f0be58" stroke-width="2.2"/><polygon points="-2,0 -28,-7 -22,0 -28,7" fill="#ffe59c"/>');
    var tipOrb = cvOrb2(ctx.top, ctx.defs, 'gold', 38);
    var halo = cvEl(ctx.under, 'g', { transform: 'translate(' + sn(cx) + ' ' + sn(cy) + ')' });
    var hr = cvHaloClean(halo, 150, '#ffe08a');
    var backPlume = cvPlume(ctx.under, ctx.defs, 'gold', cx + 34, cy + 118, 54, 162, 22, 313, -92, 1.85);
    var dustEls = [], dust = [];
    for (var i = 0; i < 44; i++) { var e = cvEl(ctx.top, 'circle', { r: 1.8 + (i % 3) * 0.9, fill: i % 4 === 0 ? '#ffffff' : '#ffe08a', opacity: 0 }); dustEls.push(e); dust.push({ a: i * 2.399, off: (i * 53) % 600 }); }
    return function (age, fade) {
      aura.setAttribute('opacity', sn(skillUnit(age / 150) * 0.88 * fade));
      hr.paint(age, 0.9 + 0.08 * skillUnit(age / ctx.surgeAt), skillUnit(age / 150) * 0.72 * fade, 1);
      var rot = 14 + Math.sin(age * 0.004) * 1.6, drawU = skillOut(skillUnit(age / ctx.formAt));
      var pullX = 4 - 38 * drawU + (age > ctx.surgeAt ? Math.sin(age * 0.13) * 2.6 : 0);
      cvTf(rig, cx, cy, rot, 1);
      rig.setAttribute('opacity', sn(skillUnit(age / 90) * fade));
      var uGrow = skillUnit(age / 135);
      var wDark = function (u) { return 16 * Math.pow(Math.sin(Math.PI * u * 0.94 + 0.03), 0.7); };
      var wMid = function (u) { return 11 * Math.pow(Math.sin(Math.PI * u * 0.94 + 0.03), 0.7); };
      var wCore = function (u) { return 4.5 * Math.pow(Math.sin(Math.PI * u * 0.94 + 0.03), 0.7); };
      bowDark.setAttribute('d', skillRibbonD(bowSmp, 0, uGrow, wDark, null, 44)); bowDark.setAttribute('opacity', sn(skillUnit(age / 90) * fade));
      bowOuter.setAttribute('d', skillRibbonD(bowSmp, 0, uGrow, function (u) { return wDark(u) * 0.82; }, null, 44)); bowOuter.setAttribute('opacity', sn(skillUnit(age / 90) * fade));
      bowMid.setAttribute('d', skillRibbonD(bowSmp, 0, uGrow, wMid, null, 44)); bowMid.setAttribute('opacity', sn(skillUnit(age / 90) * fade));
      bowCore.setAttribute('d', skillRibbonD(bowSmp, 0, uGrow, wCore, null, 44)); bowCore.setAttribute('opacity', sn(skillUnit(age / 90) * fade));
      var strD = 'M6,-132L' + sn(pullX) + ',0L6,132', sOp = skillUnit(age / 80) * fade;
      strEls.forEach(function (s, si) { s.setAttribute('d', strD); s.setAttribute('opacity', sn(sOp * [0.26, 0.92, 1][si])); });
      var tremble = age > ctx.surgeAt ? Math.sin(age * 0.16) * 1.6 : 0;
      cvTf(arrow, pullX, tremble, 0, 1);
      arrow.setAttribute('opacity', sn(skillUnit((age - 30) / 90) * fade));
      backPlume(age, skillUnit((age - 60) / 140) * 0.75 * fade);
      /* 箭簇尖在 rig 局部 (pullX - 172, tremble) */
      var rad = rot * Math.PI / 180, lx = pullX - 166, wx = cx + lx * Math.cos(rad), wy = cy + lx * Math.sin(rad) + tremble;
      var oU = skillUnit((age - 60) / (ctx.surgeAt - 60));
      tipOrb.paint(wx, wy, 0.5 + 0.5 * oU + 0.09 * Math.sin(age * 0.045), skillUnit((age - 70) / 110) * fade);
      for (var j = 0; j < dustEls.length; j++) {
        var du = ((age * 0.85 + dust[j].off) % 600) / 600, r = 185 * (1 - du) * (1 - du) + 14, a = dust[j].a + du * 4.6;
        dustEls[j].setAttribute('cx', sn(wx + Math.cos(a) * r)); dustEls[j].setAttribute('cy', sn(wy + Math.sin(a) * r * 0.9));
        dustEls[j].setAttribute('opacity', sn(skillUnit(du * 4) * (1 - du * 0.55) * skillUnit((age - 20) / 90) * fade));
      }
      ground(age, ctx.surgeAt, fade * 0.8);
    };
  }

  /* ---------- C04 蓄能壁垒：巨型琥珀雷曜六方晶壁 + 四条点亮雷槽 + 实体金属齿轮冠 + 五路粗蓝白雷暴 ---------- */
  function buffCCapacitorwall(ctx) {
    var g = ctx.g, sn = ctx.sn, cx = g.cx, cy = g.cy - 4, S = g.S;
    var aura = skillVSoftAura(ctx.under, ctx.defs, cx, cy, 164, 168, 'gold');
    var gearOuter = cvEl(ctx.under, 'g'), gearInner = cvEl(ctx.under, 'g');
    var teethO = '', teethI = '';
    for (var i = 0; i < 24; i++) {
      var a = i * Math.PI * 2 / 24, a2 = a + 0.07, a3 = a + 0.18, a4 = a + 0.26, r1 = 142, r2 = 163;
      teethO += '<polygon points="' + sn(Math.cos(a) * r1) + ',' + sn(Math.sin(a) * r1) + ' ' + sn(Math.cos(a2) * r2) + ',' + sn(Math.sin(a2) * r2) + ' ' + sn(Math.cos(a3) * r2) + ',' + sn(Math.sin(a3) * r2) + ' ' + sn(Math.cos(a4) * r1) + ',' + sn(Math.sin(a4) * r1) + '" fill="#7d521c" stroke="#f4c96a" stroke-width="1.6"/>';
    }
    for (var j = 0; j < 16; j++) {
      var b = j * Math.PI * 2 / 16, b2 = b + 0.1, b3 = b + 0.24, b4 = b + 0.32, q1 = 106, q2 = 122;
      teethI += '<polygon points="' + sn(Math.cos(b) * q1) + ',' + sn(Math.sin(b) * q1) + ' ' + sn(Math.cos(b2) * q2) + ',' + sn(Math.sin(b2) * q2) + ' ' + sn(Math.cos(b3) * q2) + ',' + sn(Math.sin(b3) * q2) + ' ' + sn(Math.cos(b4) * q1) + ',' + sn(Math.sin(b4) * q1) + '" fill="#9a6a24" stroke="#ffe29a" stroke-width="1.4"/>';
    }
    cvHtml(gearOuter, 'cw-gear-o', '<circle r="143" fill="none" stroke="#5e3c14" stroke-width="14"/><circle r="143" fill="none" stroke="#eab54c" stroke-width="3"/>' + teethO);
    cvHtml(gearInner, 'cw-gear-i', '<circle r="106" fill="none" stroke="#6e4818" stroke-width="9"/><circle r="106" fill="none" stroke="#ffda7c" stroke-width="2"/>' + teethI);
    var gem = cvRelic2(ctx.body, { cls: 'cwgem', outline: [[-0.72, -0.86], [0, -1.16], [0.72, -0.86], [0.78, 0.32], [0, 1.14], [-0.78, 0.32]], cols: { cDark: '#3d2208', cMid: '#c8861f', cSpec: '#fff0ad', seam: '#ffd86e' }, gold: '#ffd978', pk: 'gold', S: S * 1.22, x: cx, y: cy,
      boss: '<polygon points="0,-0.42 0.28,0 0,0.42 -0.28,0" fill="#fff3c8" stroke="#d18b20" stroke-width="0.04"/><polygon points="0,-0.26 0.14,0 0,0.26 -0.14,0" fill="#6cc8ff"/>' });
    var slots = [];
    [-46, -30, 30, 46].forEach(function (sx, idx) {
      var sg = cvEl(ctx.body, 'g');
      cvEl(sg, 'rect', { x: -6, y: -72, width: 12, height: 144, rx: 6, fill: '#1a1008', stroke: '#e8b54e', 'stroke-width': 1.6 });
      var bar = cvEl(sg, 'rect', { x: -4, y: 68, width: 8, height: 0, rx: 4, fill: '#8fe0ff' });
      var core = cvEl(sg, 'rect', { x: -1.6, y: 68, width: 3.2, height: 0, rx: 1.6, fill: '#ffffff' });
      slots.push({ g: sg, bar: bar, core: core, sx: sx, delay: idx * 42 });
    });
    var arcs = [cvArc(ctx.top, 'silver', 3.2), cvArc(ctx.top, 'silver', 3.2), cvArc(ctx.top, 'silver', 3.2), cvArc(ctx.top, 'silver', 3.2), cvArc(ctx.top, 'silver', 3.2)];
    var aDirs = [[-1, -0.8], [1, -0.8], [-1.2, 0.2], [1.2, 0.2], [0.2, -1.3]];
    var halo = cvEl(ctx.under, 'g', { transform: 'translate(' + sn(cx) + ' ' + sn(cy) + ')' });
    var hr = cvHaloClean(halo, 176, '#ffe08e');
    var sparks = skillVRisingMotes(ctx.top, 'silver', 30, 414, { accentCol: '#ffffff', place: function (i, u) { var a = i * 2.1 + u * 3; return [cx + Math.cos(a) * (60 + u * 125), cy - 20 - u * 160]; } });
    var gw = cvGroundWaves(ctx.under, g.fx, g.fy, 'gold', 225);
    return function (age, fade) {
      aura.setAttribute('opacity', sn(skillUnit(age / 140) * 0.85 * fade));
      cvTf(gearOuter, cx, cy, age * 0.05, 1); gearOuter.setAttribute('opacity', sn(skillUnit((age - 30) / 120) * 0.95 * fade));
      cvTf(gearInner, cx, cy, -age * 0.08, 1); gearInner.setAttribute('opacity', sn(skillUnit((age - 60) / 120) * 0.95 * fade));
      hr.paint(age, 1, 0.75 * fade, -1);
      gem(age, fade, 1 + 0.025 * Math.sin(age * 0.015));
      var surgeOn = age >= ctx.surgeAt ? 1 : 0.55;
      for (var k = 0; k < 4; k++) {
        var sl = slots[k], u = skillUnit((age - ctx.formAt * 0.5 - sl.delay) / 120), h = 136 * u;
        cvTf(sl.g, cx + sl.sx, cy, 0, 1);
        sl.g.setAttribute('opacity', sn(skillUnit((age - 20) / 80) * fade));
        sl.bar.setAttribute('y', sn(68 - h)); sl.bar.setAttribute('height', sn(h));
        sl.core.setAttribute('y', sn(68 - h)); sl.core.setAttribute('height', sn(h));
      }
      for (var m = 0; m < 5; m++) {
        var d = aDirs[m], x1 = cx + d[0] * (165 + 26 * Math.sin(age * 0.04 + m * 3)), y1 = cy + d[1] * (150 + 20 * Math.cos(age * 0.035 + m * 2));
        var flick = age >= ctx.surgeAt ? (Math.sin(age * 0.19 + m * 2.7) > -0.25 ? 1 : 0.18) : 0.32 * skillUnit((age - 120) / 100);
        arcs[m](cvBranchD(cx + d[0] * 42, cy + d[1] * 42, x1, y1, 9, 32, m * 17 + Math.floor(age / 48), 2), flick * fade * surgeOn);
      }
      sparks(age, skillUnit((age - 80) / 120) * fade);
      gw(age, ctx.surgeAt - 20, fade);
    };
  }

  /* ---------- C05 灵泉涌动：螺旋青蓝水龙卷自地喷涌 + 立体水晶浪冠 + 菲涅尔水灵珠 + 晶滴飞溅与涟漪 ---------- */
  function buffCSpringSurge(ctx) {
    var g = ctx.g, sn = ctx.sn, cx = g.cx, cy = g.cy + 12;
    var aura = skillVSoftAura(ctx.under, ctx.defs, cx, cy - 20, 164, 168, 'tide');
    var flows = [cvFlow4(ctx.under, 'tide', 26), cvFlow4(ctx.body, 'tide', 22), cvFlow4(ctx.top, 'tide', 16)];
    var crown = cvEl(ctx.body, 'g'), petals = [];
    for (var p = 0; p < 9; p++) petals.push(cvHtml(crown, 'sq-petal', skillVSpike3DHtml(0, 0, 0, -66, 15, { cDark: '#0b4a6c', cMid: '#27a9d6', cSpec: '#d8fbff' })));
    var orb = cvOrb2(ctx.top, ctx.defs, 'tide', 42);
    var halo = cvEl(ctx.under, 'g', { transform: 'translate(' + sn(cx) + ' ' + sn(cy - 44) + ')' });
    var hr = cvHaloClean(halo, 96, '#9bf2ff');
    /* 立体飞溅水珠（青蓝半透明球 + 高光，46 颗抛物流体水珠） */
    var drops = [];
    for (var d = 0; d < 34; d++) drops.push(cvOrb2(ctx.top, ctx.defs, 'tide', 4.5 + (d % 4) * 1.6));
    var ripEls = [0, 1, 2].map(function () { return cvEl(ctx.under, 'ellipse', { cx: sn(g.fx), cy: sn(g.fy), rx: 10, ry: 2, fill: 'none', stroke: '#a6f4ff', 'stroke-width': 3, opacity: 0 }); });
    return function (age, fade) {
      aura.setAttribute('opacity', sn(skillUnit(age / 150) * 0.92 * fade));
      var rise = skillUnit(age / (ctx.formAt + 60)), ag = age;
      for (var k = 0; k < 3; k++) {
        (function (kk) {
          var smp = function (u) {
            var ang = u * Math.PI * 3.1 + kk * 2.094 - ag * 0.012, rad = 96 * (1 - u) + 22;
            return { x: cx + Math.cos(ang) * rad * (0.5 + 0.5 * rise), y: g.fy - 18 - u * (g.fy - cy + 58) };
          };
          var head = skillUnit((age - kk * 24) / (ctx.surgeAt - kk * 24));
          flows[k](smp, head, 0.62 + 0.12 * Math.sin(ag * 0.008 + kk), fade, 8, ag * 0.01 + kk);
        })(k);
      }
      var orbY = cy - 92 + Math.sin(age * 0.007) * 4, scO = 0.45 + 0.55 * skillOutBack(skillUnit((age - 40) / 160), 1.5);
      cvTf(crown, cx, orbY + 18, 0, 1);
      crown.setAttribute('opacity', sn(skillUnit((age - 40) / 100) * fade));
      for (var j = 0; j < petals.length; j++) {
        var ang = -78 + j * 19.5, u = skillOutBack(skillUnit((age - 50 - j * 9) / 130), 1.4);
        petals[j].setAttribute('transform', 'translate(' + sn((j - 4) * 4.5) + ',' + sn(Math.abs(j - 4) * 2.4) + ') rotate(' + sn(ang) + ') scale(' + sn(0.55 + 0.45 * u) + ')');
      }
      orb.paint(cx, orbY, scO * (1 + 0.06 * Math.sin(age * 0.02)), skillUnit((age - 40) / 100) * fade);
      hr.paint(age, 1 + 0.04 * Math.sin(age * 0.01), skillUnit((age - 60) / 100) * 0.85 * fade, 1);
      for (var m = 0; m < drops.length; m++) {
        var du = ((age * 1.05 + m * 67) % 880) / 880, baseA = m * 1.93, spreadR = 26 + 115 * du, yy = cy + 30 - Math.sin(Math.PI * du) * (145 + (m % 5) * 18) - du * 40;
        drops[m].paint(cx + Math.cos(baseA) * spreadR, yy, 0.7 + 0.4 * (1 - du), skillUnit((age - 40) / 90) * Math.pow(Math.sin(Math.PI * du), 0.6) * 0.95 * fade);
      }
      for (var r = 0; r < 3; r++) {
        var ru = ((age + r * 180) % 540) / 540, rx = 28 + 155 * ru;
        ripEls[r].setAttribute('rx', sn(rx)); ripEls[r].setAttribute('ry', sn(rx * 0.2)); ripEls[r].setAttribute('opacity', sn(Math.pow(1 - ru, 1.6) * 0.85 * fade * skillUnit(age / 80)));
      }
    };
  }

  /* ---------- C06 灵魂汲取：黑铁金饰哥特冥魂提灯 + 灯内灵魂火簇与魂晶 + 七道幽魂流蛇蜿蜒归盏 + 魂能晶球 ---------- */
  function buffCSoullantern(ctx) {
    var g = ctx.g, sn = ctx.sn, cx = g.cx, cy = g.cy + 4;
    var aura = skillVSoftAura(ctx.under, ctx.defs, cx, cy, 164, 168, 'soul');
    var lamp = cvHtml(ctx.body, 'sl-lamp-body',
      /* 提环与尖顶 */
      '<circle cx="0" cy="-104" r="14" fill="none" stroke="#e8c56a" stroke-width="5"/><circle cx="0" cy="-104" r="14" fill="none" stroke="#3a2b14" stroke-width="1.6"/>' +
      '<polygon points="-48,-64 0,-98 48,-64 34,-56 -34,-56" fill="#182432" stroke="#e8c56a" stroke-width="3"/>' +
      '<polygon points="-36,-62 0,-88 0,-58" fill="#2b3d4e" opacity=".7"/>' +
      /* 灯室玻璃底（深靛青） */
      '<polygon points="-38,-56 38,-56 44,52 -44,52" fill="#09222c" fill-opacity=".82" stroke="#b99a4e" stroke-width="3.2"/>' +
      /* 灯座与束腰 */
      '<polygon points="-52,50 52,50 62,76 0,88 -62,76" fill="#141f2b" stroke="#e8c56a" stroke-width="3.2"/>' +
      '<polygon points="-44,54 0,78 44,54 0,70" fill="#263b4c" opacity=".8"/>' +
      '<rect x="-54" y="46" width="108" height="8" rx="3" fill="#d8b45c" stroke="#2b1e0c" stroke-width="1.4"/>' +
      '<rect x="-44" y="-62" width="88" height="7" rx="3" fill="#d8b45c" stroke="#2b1e0c" stroke-width="1.4"/>');
    var innerFire = skillVStreamFlames(ctx.body, ctx.defs, 'soul', cx, cy + 40, 40, 92, 20, 515, -90, 20, 1.85);
    var lattice = cvHtml(ctx.top, 'sl-lattice',
      '<path d="M-22,-54L-20,48M22,-54L20,48M-38,0L38,0M-38,-26L0,2L38,-26" fill="none" stroke="#d8b45c" stroke-width="2.6" stroke-linecap="round" opacity=".88"/>');
    var coreGem = cvHtml(ctx.top, 'sl-core-gem', skillVQuadFacetHtml([0, -24], [17, 0], [0, 24], [-17, 0], { cDark: '#0a4a52', cMid: '#2fd4c2', cSpec: '#e8fff8' }).tris + '<path d="M0,-24L17,0L0,24L-17,0Z" fill="none" stroke="#e8fff4" stroke-width="1.4"/>');
    var flows = [];
    for (var i = 0; i < 7; i++) flows.push(cvFlow4(ctx.under, 'soul', 15 - (i % 3) * 2));
    var souls = [];
    for (var s = 0; s < 7; s++) souls.push(cvOrb2(ctx.top, ctx.defs, 'soul', 13));
    var halo = cvEl(ctx.under, 'g', { transform: 'translate(' + sn(cx) + ' ' + sn(cy) + ')' });
    var hr = cvHaloClean(halo, 126, '#7ff5da');
    var underFire = cvPlume(ctx.under, ctx.defs, 'soul', cx, cy + 66, 58, 112, 20, 521, 90, 1.85), topFire = cvPlume(ctx.under, ctx.defs, 'soul', cx, cy - 74, 44, 86, 16, 523, -90, 1.6);
    return function (age, fade) {
      aura.setAttribute('opacity', sn(skillUnit(age / 150) * 0.95 * fade));
      var bob = Math.sin(age * 0.006) * 3, lampY = cy + bob;
      hr.paint(age, 1 + 0.03 * Math.sin(age * 0.01), skillUnit(age / 130) * 0.85 * fade, -1);
      cvTf(lamp, cx, lampY, Math.sin(age * 0.004) * 3, 1);
      lamp.setAttribute('opacity', sn(skillUnit(age / 110) * fade));
      innerFire.paint(age, skillUnit((age - 40) / 120) * fade);
      lattice.setAttribute('opacity', sn(skillUnit((age - 30) / 100) * fade));
      cvTf(lattice, cx, lampY, Math.sin(age * 0.004) * 3, 1);
      cvTf(coreGem, cx, lampY + 4 + Math.sin(age * 0.014) * 4, 0, 0.85 + 0.2 * Math.sin(age * 0.017));
      coreGem.setAttribute('opacity', sn(skillUnit((age - 60) / 100) * fade));
      /* 七道幽魂蛇流从四周虚空蜿蜒汇入灯心 */
      for (var k = 0; k < 7; k++) {
        var a0 = -Math.PI * 0.92 + k * (Math.PI * 1.84 / 6), dist = 265 + (k % 2) * 40;
        var p0 = [cx + Math.cos(a0) * dist * 1.15, cy + Math.sin(a0) * dist * 0.95], end = [cx, lampY + 6];
        var p1 = [cx + Math.cos(a0 + 0.85) * dist * 0.72, cy + Math.sin(a0 + 0.85) * dist * 0.62], p2 = [cx + Math.cos(a0 - 0.45) * 90, cy + Math.sin(a0 - 0.45) * 80];
        var smp = cvCubic(p0, p1, p2, end);
        var delay = k * 22, head = skillUnit((age - delay) / 210), span = age > delay + 210 ? 0.78 : head;
        flows[k](smp, head, span, fade * skillUnit((age - delay) / 60), 20, age * 0.018 + k * 1.7);
        var bu = ((age - delay) * 0.0048 + k * 0.17);
        bu = bu - Math.floor(bu);
        var bpt = smp(skillOut(bu));
        souls[k].paint(bpt.x, bpt.y, 0.85 + 0.2 * Math.sin(age * 0.03 + k), (Math.sin(Math.PI * bu) * 0.95) * fade * (age > delay ? 1 : 0));
      }
      var tailOp = skillUnit((age - ctx.formAt) / 120) * fade;
      underFire(age, tailOp * 0.92); topFire(age, tailOp * 0.75);
    };
  }

  /* ---------- C07 燃魂：立体双环黑金赤晶火莲怒放 + 莲心同源体积熔核爆团 + 三簇业火背羽 + 双向火星旋环 ---------- */
  function buffCBurningSoul(ctx) {
    var g = ctx.g, sn = ctx.sn, cx = g.cx, cy = g.cy - 2;
    var aura = skillVSoftAura(ctx.under, ctx.defs, cx, cy, 164, 168, 'ember');
    var backA = cvPlume(ctx.under, ctx.defs, 'ember', cx - 62, cy + 112, 70, 245, 26, 617, -106, 2.55);
    var backB = cvPlume(ctx.under, ctx.defs, 'ember', cx, cy + 108, 96, 280, 34, 619, -90, 2.75);
    var backC = cvPlume(ctx.under, ctx.defs, 'molten', cx + 62, cy + 112, 70, 245, 26, 631, -74, 2.55);
    function petalHtml(len, wid, cDark, cMid, cHi, gold) {
      var L = len, W = wid;
      var right = 'M0,' + (-L * 0.17).toFixed(1) + 'C' + W.toFixed(1) + ',' + (-L * 0.36).toFixed(1) + ' ' + (W * 0.95).toFixed(1) + ',' + (-L * 0.74).toFixed(1) + ' 0,' + (-L).toFixed(1) + 'Z';
      var left = 'M0,' + (-L * 0.17).toFixed(1) + 'C' + (-W).toFixed(1) + ',' + (-L * 0.36).toFixed(1) + ' ' + (-W * 0.95).toFixed(1) + ',' + (-L * 0.74).toFixed(1) + ' 0,' + (-L).toFixed(1) + 'Z';
      var all = 'M0,' + (-L * 0.17).toFixed(1) + 'C' + W.toFixed(1) + ',' + (-L * 0.36).toFixed(1) + ' ' + (W * 0.95).toFixed(1) + ',' + (-L * 0.74).toFixed(1) + ' 0,' + (-L).toFixed(1) + 'C' + (-W * 0.95).toFixed(1) + ',' + (-L * 0.74).toFixed(1) + ' ' + (-W).toFixed(1) + ',' + (-L * 0.36).toFixed(1) + ' 0,' + (-L * 0.17).toFixed(1) + 'Z';
      return '<path d="' + right + '" fill="' + cMid + '"/><path d="' + left + '" fill="' + cDark + '"/>' +
        '<path d="' + all + '" fill="none" stroke="' + gold + '" stroke-width="2.2" stroke-linejoin="round"/>' +
        '<path d="M0,' + (-L * 0.22).toFixed(1) + 'Q' + (W * 0.16).toFixed(1) + ',' + (-L * 0.58).toFixed(1) + ' 0,' + (-L * 0.92).toFixed(1) + '" fill="none" stroke="' + cHi + '" stroke-width="2.4" stroke-linecap="round"/>';
    }
    var outerG = cvEl(ctx.body, 'g'), midG = cvEl(ctx.body, 'g'), innerG = cvEl(ctx.body, 'g'), oP = [], mP = [], iP = [];
    for (var a = 0; a < 12; a++) oP.push(cvHtml(outerG, 'rl-po', petalHtml(124, 36, '#6e0f16', '#d42a1a', '#ffb84d', '#ffcf70')));
    for (var b = 0; b < 10; b++) mP.push(cvHtml(midG, 'rl-pm', petalHtml(92, 28, '#8a1416', '#f04a1e', '#ffe08a', '#ffd982')));
    for (var c = 0; c < 8; c++) iP.push(cvHtml(innerG, 'rl-pi', petalHtml(58, 19, '#c93616', '#ff8a2a', '#fff8dc', '#fff0b8')));
    var coreBurst = cvBurst2(ctx.under, ctx.defs, 'molten', cx, cy - 4, 175, 67, ctx.formAt - 20, 900, { lobes: 16, shards: 12, sparks: 36, motes: 16 });
    var lotusHeart = cvRelic2(ctx.body, { cls: 'rlheart', outline: [[0, -1], [0.87, -0.5], [0.87, 0.5], [0, 1], [-0.87, 0.5], [-0.87, -0.5]],
      seeds: [[0, 0], [-0.4, -0.3], [0.4, 0.3], [0.4, -0.3], [-0.4, 0.3]],
      cols: { cDark: '#5e1208', cMid: '#e85618', cSpec: '#ffe89e', seam: '#ffcf6e' }, gold: '#ffe29a', pk: 'molten', S: S * 0.40, x: cx, y: cy });
    var coreGlow = cvOrb2(ctx.top, ctx.defs, 'gold', 30);
    var halo = cvEl(ctx.under, 'g', { transform: 'translate(' + sn(cx) + ' ' + sn(cy) + ')' });
    var hr = cvHaloClean(halo, 146, '#ffcf70');
    var orbitM = skillVRisingMotes(ctx.top, 'ember', 26, 701, { accentCol: '#fff2b8', place: function (k, u, d, ag) { var a = k * 0.241 + ag * 0.0022; return [cx + Math.cos(a) * 150, cy + Math.sin(a) * 144]; } });
    var gw = cvGroundWaves(ctx.under, g.fx, g.fy, 'ember', 225);
    return function (age, fade) {
      aura.setAttribute('opacity', sn(skillUnit(age / 150) * 0.95 * fade));
      var surgeU = skillUnit((age - ctx.surgeAt + 40) / 90);
      backA(age, skillUnit((age - 40) / 120) * (0.8 + 0.2 * surgeU) * fade);
      backB(age, skillUnit((age - 30) / 120) * (0.85 + 0.15 * surgeU) * fade);
      backC(age, skillUnit((age - 40) / 120) * (0.8 + 0.2 * surgeU) * fade);
      cvTf(outerG, cx, cy + 8, age * 0.03, 1); outerG.setAttribute('opacity', sn(skillUnit(age / 90) * fade));
      cvTf(midG, cx, cy + 6, -age * 0.042, 1); midG.setAttribute('opacity', sn(skillUnit((age - 20) / 90) * fade));
      cvTf(innerG, cx, cy + 4, age * 0.055, 1); innerG.setAttribute('opacity', sn(skillUnit((age - 35) / 90) * fade));
      for (var i = 0; i < 12; i++) {
        var uo = skillOutBack(skillUnit((age - i * 7) / 135), 1.35);
        oP[i].setAttribute('transform', 'rotate(' + sn(i * 30) + ') scale(' + sn(0.25 + 0.75 * uo) + ')');
      }
      for (var j = 0; j < 10; j++) {
        var um = skillOutBack(skillUnit((age - 16 - j * 8) / 125), 1.35);
        mP[j].setAttribute('transform', 'rotate(' + sn(j * 36 + 18) + ') scale(' + sn(0.25 + 0.75 * um) + ')');
      }
      for (var k = 0; k < 8; k++) {
        var ui = skillOutBack(skillUnit((age - 30 - k * 9) / 115), 1.3);
        iP[k].setAttribute('transform', 'rotate(' + sn(k * 45 + 10) + ') scale(' + sn(0.25 + 0.75 * ui) + ')');
      }
      coreBurst(age, fade * skillUnit((age - ctx.formAt + 20) / 60));
      lotusHeart(age, fade, 1 + 0.06 * Math.sin(age * 0.016), age * 0.08);
      coreGlow.paint(cx, cy - 4, 0.65 + 0.15 * Math.sin(age * 0.03), skillUnit((age - ctx.formAt) / 90) * 0.55 * fade);
      hr.paint(age, 1 + 0.04 * Math.sin(age * 0.012), skillUnit((age - 60) / 120) * 0.8 * fade, 1);
      orbitM(age, skillUnit((age - 50) / 120) * fade);
      gw(age, ctx.surgeAt - 30, fade);
    };
  }

  /* ---------- C08 厄运印记：紫彗坠星命中敌胸 → 12刺黑紫厄运轮盘 + 竖直虚空裂隙撕裂 + 紫电狂舞与晶屑迸射 ---------- */
  function cvHash01(seed, k) { var x = Math.sin((seed || 1) * 127.1 + (k || 0) * 311.7) * 43758.5453123; return x - Math.floor(x); }
  function cvLightningD(x0, y0, x1, y1, segs, amp, seed) {
    var dx = x1 - x0, dy = y1 - y0, len = Math.sqrt(dx * dx + dy * dy) || 1, nx = -dy / len, ny = dx / len;
    var d = 'M' + sn2(x0) + ',' + sn2(y0);
    for (var i = 1; i < segs; i++) {
      var u = i / segs, env = Math.sin(Math.PI * u), off = (cvHash01((seed) * 31 + (7), i) - 0.5) * 2 * amp * env;
      d += 'L' + sn2(x0 + dx * u + nx * off) + ',' + sn2(y0 + dy * u + ny * off);
    }
    return d + 'L' + sn2(x1) + ',' + sn2(y1);
  }
  function hexCDoomRift(hdef, targetEl, opts, extraOk) {
    return skillVCRun({ fam: 'hex', variant: 'doomrift', card: opts.card || { id: 'eyun' }, def: hdef, targetEl: targetEl, extraOk: extraOk,
      palKey: 'violet', accKey: 'violet', total: 920, formAt: 135, surgeAt: 240, dissAt: 680, floor: false, bodyCls: 'hex-c-rift-body',
      build: function (ctx) {
        var g = ctx.g, sn = ctx.sn, cx = g.cx, cy = g.cy, S = g.S;
        var pEl = document.getElementById('playerActor'), pb = pEl ? pEl.getBoundingClientRect() : { left: cx - 900, top: cy - 120, width: 200, height: 340 };
        var sx = pb.left + pb.width * 0.55, sy = pb.top + pb.height * 0.48;
        var flySmp = cvCubic([sx, sy + 16], [(sx + cx) * 0.5, Math.max(sy, cy) + 38], [cx - 120, cy + 10], [cx, cy]);
        var tailA = cvFlow4(ctx.under, 'violet', 18), tailB = cvFlow4(ctx.under, 'violet', 10);
        var comet = cvOrb2(ctx.top, ctx.defs, 'violet', 22);
        var aura = skillVSoftAura(ctx.under, ctx.defs, cx, cy, 164, 168, 'violet');
        var halo = cvEl(ctx.under, 'g', { transform: 'translate(' + sn(cx) + ' ' + sn(cy) + ')' });
        var hr = cvHaloClean(halo, 108, '#c58aff');
        var wheelG = cvEl(ctx.body, 'g'), spikes = [];
        var scols = { cDark: '#10051e', cMid: '#4c1c8a', cSpec: '#c08aff' };
        for (var i = 0; i < 12; i++) spikes.push(cvHtml(wheelG, 'dr-sp', skillVSpike3DHtml(0, -80, 0, -164, 22, scols) + '<path d="M0,-84L0,-158" stroke="#e2b8ff" stroke-width="1.6" stroke-opacity=".8"/>'));
        var disc = cvRelic2(ctx.body, { cls: 'dr-disc', outline: [[0, -1], [0.71, -0.71], [1, 0], [0.71, 0.71], [0, 1], [-0.71, 0.71], [-1, 0], [-0.71, -0.71]],
          seeds: [[0, -0.48], [0.46, 0], [0, 0.48], [-0.46, 0], [0, 0], [-0.4, -0.4], [0.4, 0.4], [0.4, -0.4]],
          cols: { cDark: '#12051f', cMid: '#3f1570', cSpec: '#9b5cf0', seam: '#b678ff' }, gold: '#d2a4ff', pk: 'violet', S: S * 0.96, x: cx, y: cy });
        var riftG = cvEl(ctx.top, 'g');
        cvHtml(riftG, 'dr-rift-art',
          '<path class="dr-r-out" d="M0,-68C20,-36 26,0 0,68C-26,0 -20,-36 0,-68Z" fill="#090212" stroke="#9b3dff" stroke-width="4"/>' +
          '<path class="dr-r-mid" d="M0,-52C12,-24 15,0 0,52C-15,0 -12,-24 0,-52Z" fill="#8d2be2"/>' +
          '<path class="dr-r-in" d="M0,-34C5,-14 6,0 0,34C-6,0 -5,-14 0,-34Z" fill="#f6e6ff"/>');
        var arcs = [cvArc(ctx.top, 'violet', 2.6), cvArc(ctx.top, 'violet', 2.6), cvArc(ctx.top, 'violet', 2.6), cvArc(ctx.top, 'violet', 2.6)];
        var aD = [[1, -0.52], [1, 0.62], [-0.62, 0.85], [0.22, 0.98]];
        var b1 = cvBurst2(ctx.under, ctx.defs, 'violet', cx, cy, 205, 83, 96, 860, { lobes: 12, shards: 16, sparks: 28, motes: 14 });
        var b2 = cvBurst2(ctx.under, ctx.defs, 'violet', cx, cy, 160, 89, ctx.surgeAt, 520, { lobes: 10, shards: 12, sparks: 24, motes: 10 });
        return function (age, fade) {
          var flyU = skillUnit(age / 96);
          if (age < 104) {
            var pt = flySmp(flyU);
            comet.paint(pt.x, pt.y, 1.1 - flyU * 0.3, (1 - flyU * 0.6) * fade);
            tailA(flySmp, flyU, 0.28, fade, 10, age * 0.05);
            tailB(flySmp, flyU, 0.42, fade, 14, age * 0.07);
          } else {
            comet.paint(cx, cy, 1, 0); tailA(flySmp, 0, 0, 0); tailB(flySmp, 0, 0, 0);
          }
          aura.setAttribute('opacity', sn(skillUnit((age - 90) / 110) * 0.92 * fade));
          hr.paint(age, skillOut(skillUnit((age - 90) / 120)) * (1 + 0.04 * Math.sin(age * 0.01)), skillUnit((age - 90) / 90) * fade, 1);
          var wSc = 0.4 + 0.6 * skillOutBack(skillUnit((age - 90) / 125), 1.6);
          cvTf(wheelG, cx, cy, age * 0.06, wSc);
          wheelG.setAttribute('opacity', sn(skillUnit((age - 90) / 80) * fade));
          for (var k = 0; k < 12; k++) {
            var u = skillOutBack(skillUnit((age - 90 - k * 8) / 115), 1.7);
            spikes[k].setAttribute('transform', 'rotate(' + sn(k * 30) + ') scale(' + sn(Math.max(0.05, u)) + ')');
          }
          disc(age, fade * skillUnit((age - 88) / 60), 1 + 0.03 * Math.sin(age * 0.012), -age * 0.04);
          var rU = skillOutBack(skillUnit((age - ctx.formAt) / 110), 1.7), rw = 0.85 + 0.25 * Math.sin(age * 0.045);
          cvTf(riftG, cx, cy, Math.sin(age * 0.03) * 3, 1);
          riftG.setAttribute('opacity', sn(skillUnit((age - ctx.formAt + 10) / 50) * fade));
          riftG.querySelector('.dr-r-mid').setAttribute('transform', 'scale(' + sn(rw * rU) + ' ' + sn(Math.max(0.1, rU)) + ')');
          riftG.querySelector('.dr-r-in').setAttribute('transform', 'scale(' + sn(rw * 0.8 * rU) + ' ' + sn(Math.max(0.1, rU)) + ')');
          for (var m = 0; m < 4; m++) {
            var d = aD[m], flick = age >= ctx.surgeAt ? (Math.sin(age * 0.21 + m * 3.1) > -0.2 ? 1 : 0.1) : 0.35;
            var ex = cx + d[0] * (128 + 22 * Math.sin(age * 0.05 + m)), ey = cy + d[1] * (122 + 18 * Math.cos(age * 0.04 + m));
            arcs[m](cvLightningD(cx + d[0] * 20, cy + d[1] * 30, ex, ey, 11, 24, m * 97 + Math.floor(age / 58) * 13), flick * fade * skillUnit((age - ctx.formAt) / 80));
          }
          b1(age, fade); b2(age, fade);
        };
      }
    });
  }

  /* ---------- C09 余烬回响：立体黑铜古钟复苏 + 双次错拍洪钟音爆环（厚金声波+白炽芯）+ 钟口复燃金火羽 ---------- */
  function hexCEchoBell(hdef, targetEl, opts, extraOk) {
    return skillVCRun({ fam: 'hex', variant: 'echoring', card: opts.card || { id: 'huixiang' }, def: hdef, targetEl: targetEl, extraOk: extraOk,
      palKey: 'hexgold', accKey: 'ember', total: 900, formAt: 130, surgeAt: 235, dissAt: 660, floor: false, bodyCls: 'hex-c-bell-body',
      build: function (ctx) {
        var g = ctx.g, sn = ctx.sn, cx = g.cx, cy = g.cy + 6;
        var aura = skillVSoftAura(ctx.under, ctx.defs, cx, cy, 164, 168, 'hexgold');
        var waves = [];
        var wBorn = [ctx.surgeAt - 40, ctx.surgeAt - 40, ctx.surgeAt - 40, ctx.surgeAt + 10, ctx.surgeAt + 10, ctx.surgeAt + 10, ctx.surgeAt + 150, ctx.surgeAt + 150];
        var wGroup = [0, 0, 0, 1, 1, 1, 2, 2], wKind = [0, 1, 2, 0, 1, 2, 0, 1];
        for (var i = 0; i < wBorn.length; i++) {
          var kk = wKind[i], wSw = kk === 0 ? 13 : (kk === 1 ? 3.6 : 5.5);
          var wCol = kk === 1 ? '#fff3c4' : (kk === 2 ? '#ff9d3c' : '#ffcf62');
          waves.push({ e: cvEl(ctx.under, 'ellipse', { cx: 0, cy: 0, rx: 10, ry: 10, fill: 'none', stroke: wCol, 'stroke-width': wSw, 'stroke-linecap': 'round', opacity: 0 }), k: kk, g: wGroup[i], born: wBorn[i] });
        }
        var sideArcs = [];
        for (var s = 0; s < 4; s++) sideArcs.push(cvEl(ctx.top, 'path', { fill: 'none', stroke: s % 2 ? '#fff0b8' : '#ffc45e', 'stroke-width': s % 2 ? 2.4 : 5.2, 'stroke-linecap': 'round', opacity: 0 }));
        var bellG = cvEl(ctx.body, 'g');
        var bgG = skillRGrad(ctx.defs, [['0', '#5a3212', 1], ['.28', '#d99638', 1], ['.44', '#ffe094', 1], ['.68', '#b56f22', 1], ['1', '#3d1f0a', 1]]).id;
        cvHtml(bellG, 'eb-bell-art',
          '<circle cx="0" cy="-104" r="13" fill="none" stroke="#ffd06e" stroke-width="5"/>' +
          '<path d="M-26,-84L-16,-96L0,-90L16,-96L26,-84Z" fill="#8a4f1c" stroke="#ffd06e" stroke-width="2.4"/>' +
          '<path d="M-26,-84C-68,-70 -72,-22 -80,26L-96,62Q0,88 96,62L80,26C72,-22 68,-70 26,-84Z" fill="url(#' + bgG + ')" stroke="#2b1606" stroke-width="4"/>' +
          '<path d="M-26,-84C-68,-70 -72,-22 -80,26L-96,62Q0,88 96,62L80,26C72,-22 68,-70 26,-84Z" fill="none" stroke="#ffd678" stroke-width="2.4"/>' +
          '<path d="M-58,-54Q0,-38 58,-54M-70,-14Q0,4 70,-14M-86,36Q0,58 86,36" fill="none" stroke="#6b3b12" stroke-width="5" opacity=".65"/>' +
          '<path d="M-58,-54Q0,-38 58,-54M-70,-14Q0,4 70,-14M-86,36Q0,58 86,36" fill="none" stroke="#ffe094" stroke-width="1.8" opacity=".85"/>' +
          '<ellipse cx="0" cy="64" rx="96" ry="16" fill="#2a1406" stroke="#ffd06e" stroke-width="4.5"/>' +
          '<ellipse cx="0" cy="64" rx="78" ry="10" fill="#120702"/>');
        var fire = cvPlume(ctx.under, ctx.defs, 'hexgold', cx, cy + 72, 72, 118, 18, 807, 90, 1.75);
        var crownFireL = cvPlume(ctx.under, ctx.defs, 'ember', cx - 56, cy - 6, 62, 172, 22, 811, -114, 2.05);
        var crownFireR = cvPlume(ctx.under, ctx.defs, 'ember', cx + 56, cy - 6, 62, 172, 22, 821, -66, 2.05);
        var crownFireM = cvPlume(ctx.under, ctx.defs, 'hexgold', cx, cy - 34, 76, 188, 24, 829, -90, 2.2);
        var halo = cvEl(ctx.under, 'g', { transform: 'translate(' + sn(cx) + ' ' + sn(cy) + ')' });
        var hr = cvHaloClean(halo, 116, '#ffd06e');
        var b1 = cvBurst2(ctx.under, ctx.defs, 'ember', cx, cy - 6, 232, 91, ctx.surgeAt - 15, 680, { lobes: 12, shards: 16, sparks: 34, motes: 12 });
        var b2 = cvBurst2(ctx.under, ctx.defs, 'hexgold', cx, cy, 205, 97, ctx.surgeAt + 8, 600, { lobes: 10, shards: 14, sparks: 30, motes: 10 });
        return function (age, fade) {
          aura.setAttribute('opacity', sn(skillUnit(age / 130) * 0.85 * fade));
          var crownU = skillUnit((age - ctx.surgeAt + 45) / 110) * (1 - 0.35 * skillUnit((age - ctx.dissAt) / 180));
          fire(age, skillUnit((age - ctx.surgeAt + 60) / 110) * 0.85 * fade);
          crownFireL(age, crownU * 0.95 * fade); crownFireR(age, crownU * 0.95 * fade); crownFireM(age, crownU * fade);
          hr.paint(age, 1 + 0.05 * Math.sin(age * 0.012), skillUnit(age / 120) * 0.78 * fade, 1);
          for (var i = 0; i < waves.length; i++) {
            var w = waves[i], dt = age - w.born, u = dt / (w.g === 2 ? 480 : 450);
            if (dt < 0 || u >= 1) { w.e.setAttribute('opacity', 0); continue; }
            var baseR = w.g === 0 ? 96 : (w.g === 1 ? 92 : 86);
            var spreadR = w.g === 0 ? 128 : (w.g === 1 ? 122 : 126);
            var rx = baseR + spreadR * skillOut(u) + (w.k === 2 ? 14 : (w.k === 1 ? -8 : 0));
            var opK = w.k === 0 ? 0.88 : (w.k === 1 ? 0.95 : 0.55);
            cvA(w.e, { cx: sn(cx), cy: sn(cy + 14), rx: sn(Math.max(4, rx)), ry: sn(Math.max(4, rx) * 0.88), opacity: sn(Math.pow(1 - u, 0.95) * opK * fade) });
          }
          var dt1 = age - (ctx.surgeAt - 40), dt2 = age - (ctx.surgeAt + 45), dt = Math.max(dt1, dt2);
          var shake = dt > 0 ? 8 * Math.exp(-dt * 0.011) * Math.sin(dt * 0.095) : 0;
          var bsc = skillOutBack(skillUnit(age / ctx.formAt), 1.4);
          cvTf(bellG, cx, cy, shake * 0.35, 0.4 + 0.6 * bsc);
          bellG.setAttribute('opacity', sn(skillUnit(age / 90) * fade));
          for (var s = 0; s < 4; s++) {
            var tSide = s < 2 ? dt1 : dt2, k = s % 2, opA = tSide > k * 24 ? Math.max(0, 1 - (tSide - k * 24) / 380) * 0.9 : 0;
            var off = 112 + k * 34 + Math.max(0, tSide) * 0.28, side = k === 0 ? -1 : 1;
            /* 左右两侧各一对弧括号 */
            sideArcs[s].setAttribute('d', side < 0 ? ('M' + sn(cx - off) + ',' + sn(cy - 62) + 'Q' + sn(cx - off - 34) + ',' + sn(cy) + ' ' + sn(cx - off) + ',' + sn(cy + 62)) : ('M' + sn(cx + off) + ',' + sn(cy - 62) + 'Q' + sn(cx + off + 34) + ',' + sn(cy) + ' ' + sn(cx + off) + ',' + sn(cy + 62)));
            sideArcs[s].setAttribute('opacity', 0);
          }
          b1(age, fade); b2(age, fade);
        };
      }
    });
  }

  /* ---------- C10 灼痕刻印：黑曜熔刃下压烙刑 → 三道超长四层熔金巨爪撕裂躯干 + 烙印菱核显形 + 重力火星飞溅与余火 ---------- */
  function hexCSlagMark(hdef, targetEl, opts, extraOk) {
    return skillVCRun({ fam: 'hex', variant: 'slagmark', card: opts.card || { id: 'shahen' }, def: hdef, targetEl: targetEl, extraOk: extraOk,
      palKey: 'molten', accKey: 'hexgold', total: 920, formAt: 150, surgeAt: 255, dissAt: 680, floor: false, bodyCls: 'hex-c-scar-body',
      build: function (ctx) {
        var g = ctx.g, sn = ctx.sn, cx = g.cx, cy = g.cy;
        var aura = skillVSoftAura(ctx.under, ctx.defs, cx, cy, 164, 168, 'molten');
        /* 三道平行斜裂巨爪（左上 → 右下，角度 58°） */
        var scars = [], glows = [];
        for (var i = 0; i < 3; i++) {
          var off = (i - 1) * 46, bx = cx + 36, by = cy + 26, p0 = [bx + off - 58, by - 110 - off * 0.2], p3 = [bx + off + 58, by + 112 + off * 0.2];
          var mx = (p0[0] + p3[0]) * 0.5 - 14, my = (p0[1] + p3[1]) * 0.5 - 10;
          var smp = cvCubic(p0, [mx - 8, my - 14], [mx + 8, my + 12], p3);
          var layers = [ [28, '#150503', 0.88], [19, '#b8240e', 0.92], [11, '#ff8618', 0.95], [4.5, '#fff5d4', 1] ].map(function (L) { return cvEl(ctx.body, 'path', { fill: L[1], 'fill-opacity': L[2], opacity: 0 }); });
          scars.push({ smp: smp, layers: layers, start: 88 + i * 44 });
          glows.push(cvPlume(ctx.under, ctx.defs, 'ember', bx + off * 0.8, by + 20 - off * 0.2, 60, 118, 16, 811 + i * 13, -116, 1.7));
        }
        /* 黑曜金锋烙刃（下方菱形刀头朝下，柄在上） */
        var iron = cvHtml(ctx.top, 'sm-iron',
          '<rect x="-6" y="-130" width="12" height="104" rx="3" fill="#18111f" stroke="#e0a94e" stroke-width="2.4"/>' +
          '<rect x="-18" y="-34" width="36" height="10" rx="3" fill="#d89a3a" stroke="#2b1a08" stroke-width="2"/>' +
          skillVSpike3DHtml(0, -26, 0, 26, 26, { cDark: '#231218', cMid: '#b8411e', cSpec: '#ffe28a' }) +
          '<path d="M0,-24L0,22" stroke="#fff5d6" stroke-width="2.4" stroke-linecap="round"/>');
        var markG = cvEl(ctx.top, 'g');
        cvHtml(markG, 'sm-mark-core',
          '<path d="M0,-44L30,0L0,44L-30,0Z" fill="#240a06" stroke="#ffcf6e" stroke-width="3.4"/>' +
          '<path d="M0,-28L18,0L0,28L-18,0Z" fill="#ff7b1c" stroke="#fff0b8" stroke-width="1.8"/>' +
          '<path d="M0,-14L8,0L0,14L-8,0Z" fill="#fff9e8"/>' +
          '<path d="M-48,0A48,18 0 1,0 48,0" fill="none" stroke="#ffcf6e" stroke-width="2" stroke-opacity=".7"/>');
        var ringM = cvEl(ctx.under, 'ellipse', { cx: sn(cx), cy: sn(cy), rx: 10, ry: 10, fill: 'none', stroke: '#ffcf6e', 'stroke-width': 4, opacity: 0 });
        var burst = cvBurst2(ctx.under, ctx.defs, 'molten', cx, cy, 215, 71, ctx.surgeAt - 16, 700, { lobes: 12, shards: 16, sparks: 34 });
        /* 物理重力火星碎粒（沿灼痕喷射后下落） */
        var sparksP = [];
        for (var s = 0; s < 44; s++) sparksP.push({ e: cvEl(ctx.top, 'polygon', { points: '3.5,0 0,2.4 -3.5,0 0,-2.4', fill: s % 3 ? '#ffb84d' : '#fff2c4', opacity: 0 }), i: s });
        return function (age, fade) {
          aura.setAttribute('opacity', sn(skillUnit(age / 130) * 0.85 * fade));
          for (var i = 0; i < 3; i++) {
            var sc = scars[i], u = skillUnit((age - sc.start) / 105), e = skillOut(u);
            for (var L = 0; L < 4; L++) {
              sc.layers[L].setAttribute('d', u > 0 ? skillRibbonD(sc.smp, 0, e, function (uu) { return [28, 19, 11, 4.5][L] * Math.pow(Math.sin(Math.PI * uu * 0.92 + 0.04), 0.62) * (0.92 + 0.08 * Math.sin(age * 0.03 + uu * 20)); }, null, 26) : '');
              sc.layers[L].setAttribute('opacity', sn(skillUnit((age - sc.start) / 40) * fade));
            }
            glows[i](age, skillUnit((age - sc.start - 20) / 100) * (0.7 + 0.3 * skillUnit((age - ctx.surgeAt) / 60)) * fade);
          }
          /* 烙刃：45..150ms 下压，150..205ms 停顿烙印，205..320ms 抬升消散 */
          var iy = age < 150 ? (-250 + 214 * skillUnit(age / 145)) : (age < 205 ? -36 : -36 - 190 * skillOut(skillUnit((age - 205) / 115)));
          cvTf(iron, cx - 38, cy + iy, 14, 1);
          iron.setAttribute('opacity', sn(skillUnit(age / 40) * (age > 205 ? 1 - skillUnit((age - 205) / 110) : 1) * fade));
          var mU = skillOutBack(skillUnit((age - ctx.surgeAt + 10) / 120), 1.5);
          cvTf(markG, cx + 36, cy + 26, -8 + age * 0.05, Math.max(0.05, mU) * 0.78 * (1 + 0.06 * Math.sin(age * 0.02)));
          markG.setAttribute('opacity', sn(skillUnit((age - ctx.surgeAt + 10) / 50) * fade));
          var ru = skillUnit((age - ctx.surgeAt) / 460), rr = 40 + 124 * skillOut(ru);
          cvA(ringM, { cx: sn(cx + 36), cy: sn(cy + 26), rx: sn(rr * 0.66), ry: sn(rr), opacity: sn(ru > 0 && ru < 1 ? Math.pow(1 - ru, 1.5) * 0.8 * fade : 0) });
          burst(age, fade);
          for (var k = 0; k < sparksP.length; k++) {
            var pk = sparksP[k], life = 460 + (k % 5) * 70, t = ((age + k * 67) % life) / 1000;
            var ox = cx + ((k * 37) % 160) - 80, oy = cy + ((k * 53) % 150) - 80;
            var vx = (((k * 29) % 100) / 100 - 0.5) * 260, vy = -90 - ((k * 41) % 120);
            var px = ox + vx * t, py = oy + vy * t + 320 * t * t;
            cvTf(pk.e, px, py, age * 0.4 + k, 1 - t * 0.7);
            pk.e.setAttribute('opacity', sn((1 - t) * skillUnit((age - 70) / 60) * fade));
          }
        };
      }
    });
  }

  /* ---------- C11 潮下低语：2.4倍深海黑曜青金三叉戟破潮拔升 + 顶冠海灵晶 + 怒潮椭圆浪环与翻卷水浪弧 + 气泡水丝 ---------- */
  function hexCTideFork(hdef, targetEl, opts, extraOk) {
    return skillVCRun({ fam: 'hex', variant: 'tidefork', card: opts.card || { id: 'chaoxia_diyu' }, def: hdef, targetEl: targetEl, extraOk: extraOk,
      palKey: 'tide', accKey: 'tide', total: 920, formAt: 145, surgeAt: 250, dissAt: 675, floor: false, bodyCls: 'hex-c-fork-body',
      build: function (ctx) {
        var g = ctx.g, sn = ctx.sn, cx = g.cx, cy = g.cy;
        var aura = skillVSoftAura(ctx.under, ctx.defs, cx, cy - 12, 140, 130, 'tide');
        var colsT = { cDark: '#05263b', cMid: '#1e8eb8', cSpec: '#d4fbff' };
        var forkG = cvEl(ctx.body, 'g');
        cvHtml(forkG, 'tf-fork-art',
          /* 长柄与金箍 */
          '<polygon points="-9,-18 9,-18 12,112 0,126 -12,112" fill="#0b3248" stroke="#9ef0ff" stroke-width="2.4"/>' +
          '<rect x="-10" y="6" width="20" height="7" rx="2" fill="#d8b45c" stroke="#2b1e0c" stroke-width="1.4"/>' +
          '<rect x="-11" y="72" width="22" height="7" rx="2" fill="#d8b45c" stroke="#2b1e0c" stroke-width="1.4"/>' +
          /* 弧形横叉 */
          '<path d="M-62,-20Q0,14 62,-20L56,-4Q0,30 -56,-4Z" fill="#124b68" stroke="#ffd978" stroke-width="2.6"/>' +
          /* 三主刺（立体三面） */
          '<g transform="translate(-52 -12) rotate(-16)">' + skillVSpike3DHtml(0, 0, 0, -96, 14, colsT) + '</g>' +
          '<g transform="translate(52 -12) rotate(16)">' + skillVSpike3DHtml(0, 0, 0, -96, 14, colsT) + '</g>' +
          skillVSpike3DHtml(0, -12, 0, -134, 17, colsT) +
          '<circle cx="0" cy="6" r="10" fill="#ffcf70" stroke="#5e3c14" stroke-width="2"/><circle cx="0" cy="6" r="5" fill="#9ef6ff"/>');
        var crownGem = cvHtml(ctx.top, 'tf-crown',
          skillVQuadFacetHtml([0, -24], [17, 0], [0, 24], [-17, 0], { cDark: '#07344d', cMid: '#2eb4dc', cSpec: '#e8fdff' }).tris +
          '<path d="M0,-24L17,0L0,24L-17,0Z" fill="none" stroke="#ffe08a" stroke-width="2"/>');
        /* 怒潮椭圆浪环（rx 上限 150，双敌 weakAll 并存不重叠） */
        var tideR = [];
        for (var r = 0; r < 4; r++) {
          tideR.push({ e: cvEl(ctx.under, 'ellipse', { cx: 0, cy: 0, rx: 10, ry: 3, fill: 'none', stroke: ['#1a86b0', '#7ce8ff', '#1e8eb8', '#d8fbff'][r], 'stroke-width': [9, 3, 6, 2][r], opacity: 0 }), off: r * 0.22 });
        }
        /* 两朵翻卷新月水浪弧 */
        var curlA = cvEl(ctx.under, 'path', { fill: '#2396c4', 'fill-opacity': 0.55, stroke: '#aef6ff', 'stroke-width': 2.2, opacity: 0 });
        var curlB = cvEl(ctx.under, 'path', { fill: '#1b7ea8', 'fill-opacity': 0.5, stroke: '#8eeeff', 'stroke-width': 2, opacity: 0 });
        /* 缠绕水丝（3 条四层流体带绕戟螺旋上升） */
        var flows = [cvFlow4(ctx.under, 'tide', 12), cvFlow4(ctx.top, 'tide', 11), cvFlow4(ctx.top, 'tide', 10)];
        var bubbles = [];
        for (var b = 0; b < 28; b++) bubbles.push(cvEl(ctx.top, 'circle', { r: 2.8 + (b % 4) * 1.3, fill: '#7ce8ff', 'fill-opacity': 0.18, stroke: '#baf6ff', 'stroke-width': 1.3, opacity: 0 }));
        var b0 = cvBurst2(ctx.under, ctx.defs, 'tide', cx, cy + 20, 180, 53, ctx.surgeAt - 10, 680, { lobes: 12, shards: 12, sparks: 26 });
        return function (age, fade) {
          aura.setAttribute('opacity', sn(skillUnit(age / 140) * 0.9 * fade));
          var riseU = skillOutBack(skillUnit(age / (ctx.formAt + 30)), 1.25), fy = cy + (1 - riseU) * 110 + Math.sin(age * 0.005) * 3;
          cvTf(forkG, cx, fy + 10, -14, 0.92 + 0.08 * riseU);
          forkG.setAttribute('opacity', sn(skillUnit(age / 80) * fade));
          cvTf(crownGem, cx + Math.sin(-14 * Math.PI / 180) * -146, fy - 136, -14 + age * 0.08, skillOutBack(skillUnit((age - 60) / 130), 1.5));
          crownGem.setAttribute('opacity', sn(skillUnit((age - 50) / 80) * fade));
          for (var i = 0; i < tideR.length; i++) {
            var tr = tideR[i], u = (age / 860 + tr.off) % 1, rx = 32 + 108 * skillOut(u);
            if (age < ctx.surgeAt - 20) { tr.e.setAttribute('opacity', 0); continue; }
            cvA(tr.e, { cx: sn(cx), cy: sn(cy + 58), rx: sn(rx), ry: sn(rx * 0.36), opacity: sn(Math.pow(1 - u, 1.4) * skillUnit((age - ctx.surgeAt + 20) / 90) * [0.28, 0.78, 0.5, 0.85][i] * fade) });
          }
          var u1 = skillUnit((age - ctx.surgeAt + 10) / 180);
          curlA.setAttribute('d', skillVCrescentFlameD(cx - 150, cy + 70, cx + 130, cy + 66, 66 * u1, 18 * u1, 7, age * 0.02));
          curlA.setAttribute('opacity', sn(u1 * fade * 0.9));
          curlB.setAttribute('d', skillVCrescentFlameD(cx + 135, cy + 84, cx - 120, cy + 88, 44 * u1, 13 * u1, 5, age * 0.025 + 2));
          curlB.setAttribute('opacity', sn(u1 * fade * 0.8));
          for (var k = 0; k < 3; k++) {
            (function (kk) {
              var smp = function (u) {
                var a = u * Math.PI * 2.6 + kk * 2.1 + age * 0.006, rad = 52 - u * 26;
                return { x: cx + Math.cos(a) * rad, y: cy + 92 - u * 214 };
              };
              flows[kk](smp, skillUnit((age - kk * 25) / 260), 0.62, fade * skillUnit((age - 40) / 120), 6, age * 0.01 + kk);
            })(k);
          }
          for (var j = 0; j < bubbles.length; j++) {
            var bu = ((age * 0.9 + j * 71) % 920) / 920, bx = cx + Math.cos(j * 2.3 + bu * 3) * (24 + bu * 82), by = fy + 80 - bu * 236;
            bubbles[j].setAttribute('cx', sn(bx)); bubbles[j].setAttribute('cy', sn(by));
            bubbles[j].setAttribute('opacity', sn(Math.pow(Math.sin(Math.PI * bu), 0.8) * 0.85 * fade * skillUnit(age / 90)));
          }
          b0(age, fade);
        };
      }
    });
  }

  /* ---------- C12 灰烬献祭：黑曜血金高脚圣杯 + 三血晶珠旋坠入杯 → 杯口喷涌献祭圣火 → 双金红星珠携尾焰返还能量球 ---------- */
  function ritualCBloodChalice(hdef, targetEl, opts, extraOk) {
    return skillVCRun({ fam: 'ritual', variant: 'bloodchalice', card: opts.card || { id: 'huijin_xiji' }, def: hdef, targetEl: targetEl, extraOk: extraOk,
      palKey: 'ember', accKey: 'crimson', total: 1120, formAt: 190, surgeAt: 275, dissAt: 820, floorScale: 1.2, bodyCls: 'rit-c-chalice-body',
      build: function (ctx) {
        var g = ctx.g, sn = ctx.sn, cx = g.cx, cy = g.cy + 14;
        var eOrb = document.getElementById('energyOrb'), eb = eOrb ? eOrb.getBoundingClientRect() : { left: 70, top: 945, width: 140, height: 140 };
        var orbX = eb.left + eb.width * 0.5, safeY = eb.top - 52;
        var aura = skillVSoftAura(ctx.under, ctx.defs, cx, cy - 10, 164, 168, 'ember');
        var halo = cvEl(ctx.under, 'g', { transform: 'translate(' + sn(cx) + ' ' + sn(cy) + ')' });
        var hr = cvHaloClean(halo, 132, '#ffd06e');
        var cupG = cvEl(ctx.body, 'g');
        cvHtml(cupG, 'bc-cup-art',
          /* 高脚底座：外展黑曜底盘与金边 */
          '<path d="M-24,62L24,62L62,96Q0,110 -62,96Z" fill="#1d0912" stroke="#ffd06e" stroke-width="3.4"/>' +
          '<ellipse cx="0" cy="96" rx="62" ry="12" fill="#12050b" stroke="#f4c465" stroke-width="3.4"/>' +
          '<polygon points="-22,66 0,86 22,66 0,60" fill="#4c1220"/>' +
          /* 粗壮多棱金杯梗 */
          '<polygon points="-12,26 0,26 0,66 -14,64" fill="#8a5a20"/><polygon points="0,26 12,26 14,64 0,66" fill="#ffd978"/>' +
          '<polygon points="-11,26 11,26 11,64 -11,64" fill="none" stroke="#3b220a" stroke-width="1.6"/>' +
          '<circle cx="0" cy="46" r="8.5" fill="#b81f36" stroke="#ffe094" stroke-width="2.2"/>' +
          /* 郁金香饱满杯腹：左暗曜、中绯红、右金红高光三棱弧面 */
          '<path d="M-70,-64C-78,-16 -46,24 0,30L0,-64Z" fill="#3d0a17"/>' +
          '<path d="M0,-64L70,-64C78,-16 46,24 0,30Z" fill="#b81f36"/>' +
          '<path d="M-70,-64C-78,-16 -46,24 0,30C46,24 78,-16 70,-64Z" fill="none" stroke="#ffd978" stroke-width="4.5"/>' +
          '<path d="M32,-58C34,-26 24,-4 10,18" fill="none" stroke="#ff9478" stroke-width="7" stroke-opacity=".72" stroke-linecap="round"/>' +
          /* 杯身血晶菱徽 */
          skillVQuadFacetHtml([0, -44], [20, -20], [0, 4], [-20, -20], { cDark: '#4a0714', cMid: '#d9263e', cSpec: '#ffb09a' }).tris +
          '<path d="M0,-44L20,-20L0,4L-20,-20Z" fill="none" stroke="#ffe094" stroke-width="2.4"/>');
        /* 杯口金唇 + 液面（画在杯身顶，液面独立以便入珠时波动） */
        var lipG = cvHtml(ctx.body, 'bc-lip',
          '<ellipse cx="0" cy="-64" rx="71" ry="15" fill="#f4c465" stroke="#3b220a" stroke-width="2.6"/>' +
          '<ellipse cx="0" cy="-63" rx="60" ry="10.5" fill="#8e0d22"/>' +
          '<path class="bc-wave" d="M-38,-64Q-14,-69 10,-63T42,-63" fill="none" stroke="#ff9c8c" stroke-width="2.2" stroke-opacity=".85"/>');
        /* 圣火与献祭火团 */
        var holyFire = cvPlume(ctx.under, ctx.defs, 'ember', cx, cy - 58, 92, 226, 34, 907, -90, 2.6);
        var cupLight = cvOrb2(ctx.top, ctx.defs, 'crimson', 38);
        /* 三颗入杯血晶珠 */
        var beads = [];
        for (var b = 0; b < 3; b++) {
          var bg = cvHtml(ctx.top, 'bc-bead', skillVQuadFacetHtml([0, -16], [12, 0], [0, 16], [-12, 0], { cDark: '#3b050e', cMid: '#c81e36', cSpec: '#ff9c88' }).tris + '<path d="M0,-16L12,0L0,16L-12,0Z" fill="none" stroke="#ffd978" stroke-width="1.8"/>');
          var rp = cvEl(ctx.top, 'ellipse', { cx: 0, cy: 0, rx: 10, ry: 3, fill: 'none', stroke: '#ffd978', 'stroke-width': 2.4, opacity: 0 });
          beads.push({ g: bg, rp: rp, dropAt: 98 + b * 42, ang: -2.5 + b * 2.3 });
        }
        var burst = cvBurst2(ctx.under, ctx.defs, 'ember', cx, cy - 66, 205, 73, ctx.surgeAt + 8, 820, { lobes: 14, shards: 14, sparks: 34, motes: 16 });
        /* 两颗返还能量星珠（含四层金色火焰拖尾） */
        var orbs = [0, 1].map(function (i) { return { orb: cvOrb2(ctx.top, ctx.defs, 'gold', 21), flow: cvFlow4(ctx.top, 'gold', 12), t0: ctx.surgeAt - 22 + i * 78, dur: 360, ring: cvEl(ctx.top, 'ellipse', { cx: sn(orbX), cy: sn(safeY), rx: 10, ry: 10, fill: 'none', stroke: '#ffd978', 'stroke-width': 3.4, opacity: 0 }) }; });
        var gw = cvGroundWaves(ctx.under, g.fx, g.fy, 'ember', 230);
        return function (age, fade) {
          aura.setAttribute('opacity', sn(skillUnit(age / 150) * 0.92 * fade));
          hr.paint(age, skillOut(skillUnit(age / 170)) * (1 + 0.04 * Math.sin(age * 0.01)), skillUnit(age / 130) * fade, -1);
          var cupSc = 0.45 + 0.55 * skillOutBack(skillUnit(age / ctx.formAt), 1.4);
          var dip = 0;
          for (var i = 0; i < 3; i++) {
            var bd = beads[i], dt = bd.dropAt, u = skillUnit((age - (dt - 90)) / 90);
            if (age > dt - 90 && age < dt + 4) {
              var r = 110 * (1 - u), a = bd.ang + u * 2.8;
              cvTf(bd.g, cx + Math.cos(a) * r, cy - 110 - (1 - u) * 76 + u * 50, u * 180, 0.7 + 0.4 * u);
              bd.g.setAttribute('opacity', sn(skillUnit((age - (dt - 90)) / 30) * fade));
            } else bd.g.setAttribute('opacity', 0);
            /* 入杯涟漪环 */
            var ru = skillUnit((age - dt) / 260), rx = 12 + 62 * skillOut(ru);
            cvA(bd.rp, { cx: sn(cx), cy: sn(cy - 62), rx: sn(rx), ry: sn(rx * 0.22), opacity: sn(age > dt && ru < 1 ? (1 - ru) * 0.95 * fade : 0) });
            if (age > dt && age < dt + 90) dip += Math.sin((age - dt) / 90 * Math.PI) * 2.2;
          }
          cvTf(cupG, cx, cy + dip, Math.sin(age * 0.004) * 2, cupSc);
          cupG.setAttribute('opacity', sn(skillUnit(age / 100) * fade));
          cvTf(lipG, cx, cy + dip, Math.sin(age * 0.004) * 2, cupSc);
          lipG.setAttribute('opacity', sn(skillUnit(age / 100) * fade));
          var sOp = skillUnit((age - ctx.surgeAt + 30) / 90);
          holyFire(age, sOp * fade);
          cupLight.paint(cx, cy - 60, (0.75 + 0.25 * sOp + 0.1 * Math.sin(age * 0.035)) * cupSc, skillUnit((age - 130) / 100) * (0.45 + 0.45 * sOp) * fade);
          burst(age, fade);
          for (var k = 0; k < 2; k++) {
            var ob = orbs[k], u = skillUnit((age - ob.t0) / ob.dur);
            if (u <= 0 || u >= 1) {
              ob.orb.paint(orbX, safeY, 1, 0); ob.flow(ob.flowSmp || (function () { return { x: orbX, y: safeY }; }), 0, 0, 0);
            } else {
              var e = 0.35 * u + 0.65 * (1 - Math.pow(1 - u, 1.6));
              var p0 = [cx, cy - 70], p3 = [orbX, safeY], c1 = [cx - 210, cy - 190], c2 = [orbX - 80, safeY - 190];
              var smp = cvCubic(p0, c1, c2, p3), pt = smp(e);
              ob.flow(smp, Math.max(0.02, e), 0.32, fade * (1 - skillUnit((u - 0.88) / 0.12)), 8, age * 0.04 + k);
              ob.orb.paint(pt.x, pt.y, 1 - 0.25 * u, fade * (1 - skillUnit((u - 0.9) / 0.1)));
            }
            var tArrive = age - (ob.t0 + ob.dur), trU = tArrive / 300, rr = 30 + 78 * skillOut(Math.max(0, trU));
            cvA(ob.ring, { rx: sn(rr), ry: sn(rr * 0.85), opacity: sn(tArrive > 0 && trU < 1 ? Math.pow(1 - trU, 1.5) * 0.9 * fade : 0) });
          }
          gw(age, ctx.surgeAt - 20, fade);
        };
      }
    });
  }

  var HEX_C_IMPL = {
    doomrift: hexCDoomRift, echoring: hexCEchoBell, slagmark: hexCSlagMark, tidefork: hexCTideFork
  };
  var RITUAL_C_IMPL = {
    bloodchalice: ritualCBloodChalice
  };
  var BUFF_C_IMPL = {
    pact: buffCScarletPact, bloodmoon: buffCBloodMoonPact, drawnstring: buffCDrawnString, capwall: buffCCapacitorwall,
    spring: buffCSpringSurge, lantern: buffCSoullantern, lotus: buffCBurningSoul
  };
  function runCBuffVariant(def, targetEl, opts, extraOk, cardId) {
    var inner = BUFF_C_IMPL[def.variant];
    if (!inner) return Promise.resolve(false);
    return skillVCRun({ fam: 'buff', variant: def.variant, card: { id: cardId || '', name: (def.names && def.names[0]) || '' }, def: def,
      targetEl: targetEl, extraOk: extraOk, palKey: def.palette || 'gold', accKey: def.accKey || def.palette || 'gold',
      total: def.total || 900, formAt: 150, surgeAt: 265, bodyCls: 'buff-c-' + def.variant + '-body', build: inner });
  }
  function runCHexVariant(def, targetEl, opts, extraOk, cardId) {
    return HEX_C_IMPL[def.variant](def, targetEl, Object.assign({}, opts || {}, { card: { id: cardId || '' } }), extraOk);
  }
  function runCRitualVariant(def, targetEl, opts, extraOk, cardId) {
    return RITUAL_C_IMPL[def.variant](def, targetEl, Object.assign({}, opts || {}, { card: { id: cardId || 'huijin_xiji' } }), extraOk);
  }

  var SKILL_HEX_MAP = {
    fenxin: { kind: 'hex', palette: 'molten', names: ['焚心咒印'] },
    eyun: { kind: 'hex', palette: 'violet', weight: 'normal', variant: 'doomrift', names: ['厄运印记'] },
    huixiang: { kind: 'hex', palette: 'hexgold', weight: 'normal', variant: 'echoring', names: ['余烬回响'] },
    shahen: { kind: 'hex', palette: 'molten', weight: 'normal', variant: 'slagmark', names: ['灼痕刻印'] },
    chaoxia_diyu: { kind: 'hex', palette: 'tide', weight: 'normal', variant: 'tidefork', names: ['潮下低语'] }
  };
  var SKILL_DRAIN_MAP = {
    shihun: { kind: 'drain', palette: 'soul',    weight: 'light', variant: 'tendril',   windupMs: 28,  strikeMs: 140, hitAtMs: 168, wakeMs: 900,  strands: 5, drops: 12, orbs: 4, soul: true, names: ['噬魂之触'] },
    xueyin: { kind: 'drain', palette: 'blood',   weight: 'light', variant: 'blade',     windupMs: 78,  sweepMs: 92,  beta: 0.95, hitS: 0.58, arcMul: 0.88, wakeMs: 880, strands: 3, drops: 14, orbs: 5, names: ['血饮之刃'] },
    shixue: { kind: 'drain', palette: 'crimson', weight: 'heavy', variant: 'tide',      windupMs: 96,  sweepMs: 110, beta: 0.64, hitS: 0.58, arcMul: 1.1, widthMul: 1.22, wakeMs: 920, strands: 5, drops: 20, orbs: 6, names: ['噬血狂潮'] },
    xuelian:{ kind: 'drain', palette: 'blood',   weight: 'heavy', variant: 'scythe',    windupMs: 98,  sweepMs: 116, beta: 1.24, hitS: 0.6,  arcMul: 1.16, widthMul: 1.16, wakeMs: 900, strands: 4, drops: 18, orbs: 6, scythe: true, names: ['血镰'] },
    xueyan: { kind: 'drain', palette: 'crimson', accentPalette: 'blood', weight: 'heavy', variant: 'bloodmoon', windupMs: 64, beamMs: 162, hitAtMs: 226, wakeMs: 1040, strands: 6, drops: 22, orbs: 7, moon: true, names: ['血月盛宴'] }
  };
  var SKILL_AOE_MAP = {
    huijin:  { kind: 'aoe', palette: 'ember',  accent: 'gold',   weight: 'heavy',  variant: 'storm', windupMs: 150, sweepMs: 160, names: ['灰烬风暴'] },
    huixuan: { kind: 'aoe', palette: 'silver', accent: 'hexgold', weight: 'normal', variant: 'whirl', windupMs: 125, sweepMs: 150, names: ['回旋斩'] }
  };
  var SKILL_BUFF_MAP = {
    xinghong: { kind: 'buff', palette: 'crimson', weight: 'normal', variant: 'pact', names: ['猩红契约'] },
    xueyue: { kind: 'buff', palette: 'blood', weight: 'normal', variant: 'bloodmoon', names: ['血月契约'] },
    xushi: { kind: 'buff', palette: 'gold', weight: 'light', variant: 'drawnstring', names: ['蓄势待发'] },
    chudun: { kind: 'buff', palette: 'gold', weight: 'normal', variant: 'capwall', names: ['蓄能壁垒'] },
    lingquan: { kind: 'buff', palette: 'tide', weight: 'light', variant: 'spring', names: ['灵泉涌动'] },
    linghun: { kind: 'buff', palette: 'soul', weight: 'light', variant: 'lantern', names: ['灵魂汲取'] },
    ranhun: { kind: 'buff', palette: 'ember', weight: 'heavy', variant: 'lotus', names: ['燃魂'] }
  };
  var SKILL_RITUAL_MAP = {
    huijin_xiji: { kind: 'ritual', palette: 'ember', weight: 'heavy', variant: 'bloodchalice', names: ['灰烬献祭'] }
  };

  function skillLookup(map, card) {
    if (!card) return null;
    if (card.id && map[card.id]) return map[card.id];
    var nm = card.name != null ? String(card.name).replace(/[\s·•]/g, '').replace(/\++$/, '') : '';
    if (!nm) return null;
    var keys = Object.keys(map);
    for (var i = 0; i < keys.length; i++) {
      var cfg = map[keys[i]];
      if (cfg.names && cfg.names.some(function (n) { return n.replace(/[\s·•]/g, '') === nm; })) return cfg;
    }
    return null;
  }
  function skillWrapDef(card, cfg, withPal) {
    if (!cfg) return null;
    var o = Object.assign({}, cfg, { id: card.id || (cfg.names && cfg.names[0]) || '' });
    if (withPal) { o.paletteKey = cfg.palette || 'molten'; o.pal = skillGetPalette(o.paletteKey); }
    return o;
  }
  function skillLanceOf(card) { return skillWrapDef(card, skillLookup(SKILL_LANCE_MAP, card), true); }
  function skillSlashOf(card) { return skillWrapDef(card, skillLookup(SKILL_SLASH_MAP, card), true); }
  function skillDrainOf(card) { return skillWrapDef(card, skillLookup(SKILL_DRAIN_MAP, card), true); }
  function skillAoeOf(card) { return skillWrapDef(card, skillLookup(SKILL_AOE_MAP, card), false); }
  function skillWardOf(card) { return skillWrapDef(card, skillLookup(SKILL_WARD_MAP, card), false); }
  function skillBuffOf(card) { return skillWrapDef(card, skillLookup(SKILL_BUFF_MAP, card), false); }
  function skillHexOf(card) { return skillWrapDef(card, skillLookup(SKILL_HEX_MAP, card), false); }
  function skillRitualOf(card) { return skillWrapDef(card, skillLookup(SKILL_RITUAL_MAP, card), false); }

  /* 多段接续：echoEls 支持单元素或元素数组 */
  function playSkillEcho(card, els, optsOrAllowed) {
    card = card || {};
    var arr = Array.isArray(els) ? els.filter(Boolean).slice(0, 3) : (els ? [els] : []);
    var aoeEcho = skillAoeOf(card);
    if (aoeEcho) return playAoeEcho(aoeEcho, arr, optsOrAllowed);
    var drain = skillDrainOf(card);
    if (!drain) return playSlashEcho(card, els, optsOrAllowed);
    if (!arr.length || !skillEntryAllowed()) return Promise.resolve(false);
    var palKey = drain.palette || 'crimson', pal = skillGetPalette(palKey);
    var svg = skillEnsureDefs();
    if (!svg) return Promise.resolve(false);
    var norm = skillNormOpts(optsOrAllowed), extraOk = norm.allowedExtra;
    var isLite = skillAnimLite();
    var pChest = skillChestPoint(document.getElementById('playerActor') || arr[0], svg, 0.54, 0.5);
    var root = skillBeginRoot('sx-skill-echo skill-fx-echo', drain.id || card.id || '', 'light', palKey, 'drain-echo', 'echo');
    root.setAttribute('data-stage', 'echo');
    root.setAttribute('data-count', String(arr.length));
    var defs = skillPrivateDefs();
    var oG = skillRGrad(defs, [['0', pal.deep, 0], ['.25', pal.deep, '.8'], ['.65', pal.mid, '.95'], ['1', pal.hot, 1]]);
    var mG = skillRGrad(defs, [['0', pal.mid, 0], ['.35', pal.mid, '.8'], ['1', pal.hot, 1]]);
    var cG = skillRGrad(defs, [['0', pal.core, 0], ['.45', pal.core, '.92'], ['1', pal.hot, 1]]);

    var items = [], rootHtml = '';
    arr.forEach(function (el, gi) {
      var arc = skillSlashCurve({ variant: 'crescent', arcMul: 0.92, beta: 0.86, hitS: 0.58, mirror: true }, el, null, svg, { cyOff: -12 });
      var eC = skillChestPoint(el, svg, 0.5, 0.52);
      var strandsHtml = '', beadsHtml = '';
      for (var si = 0; si < 2; si++) strandsHtml += '<path class="sx-echo-siphon" d="" fill="' + pal.mid + '" opacity="0"/>';
      for (var bi = 0; bi < 4; bi++) beadsHtml += '<circle class="sx-echo-bead" cx="0" cy="0" r="3.5" fill="' + pal.hot + '" opacity="0"/>';
      rootHtml += '<g class="sx-echo-target" data-idx="' + gi + '">' +
        '<g class="sx-echo-blade">' +
          '<path class="sx-echo-crim" d="" fill="' + pal.deep + '" opacity="0.4"/>' +
          '<path class="sx-echo-outer" d="" fill="url(#' + oG.id + ')"/>' +
          '<path class="sx-echo-mid" d="" fill="url(#' + mG.id + ')"/>' +
          '<path class="sx-echo-core sx-echo-blade-core" d="" fill="url(#' + cG.id + ')"/>' +
          '<path class="sx-echo-white" d="" fill="' + pal.hot + '" opacity="0.92"/>' +
        '</g>' +
        '<g class="sx-echo-cut-g"><ellipse class="sx-echo-bloom" cx="' + skillSnap(eC.x) + '" cy="' + skillSnap(eC.y) + '" rx="60" ry="48" fill="url(#sg-' + palKey + '-glow)" opacity="0"/></g>' +
        strandsHtml + beadsHtml +
        '</g>';
      items.push({ el: el, arc: arc, eC: eC, samplers: [0, 1].map(function (si) {
        var fan = (si - 0.5) * 44;
        return function (u) { return skillBezier3(eC, { x: eC.x + (pChest.x - eC.x) * 0.35, y: eC.y - 50 + fan }, { x: eC.x + (pChest.x - eC.x) * 0.7, y: pChest.y + 20 - fan }, pChest, u); };
      }) });
    });
    root.innerHTML = rootHtml;
    skillAttachDefs(root, defs);
    var groups = Array.prototype.slice.call(root.querySelectorAll('.sx-echo-target'));
    return new Promise(function (resolve) {
      skillFxClock(540, skillLiveAllowed(root, extraOk, null), function (age) {
        groups.forEach(function (g, gi) {
          var it = items[gi], a = age - gi * 24;
          var crim = g.querySelector('.sx-echo-crim'), outer = g.querySelector('.sx-echo-outer'), mid = g.querySelector('.sx-echo-mid'), core = g.querySelector('.sx-echo-core'), white = g.querySelector('.sx-echo-white');
          var nn = { crim: crim, glow: null, outer: outer, mid: mid, core: core, white: white, edge: null };
          if (a < 0) { [crim, outer, mid, core, white].forEach(function (x) { x.setAttribute('opacity', '0'); }); } else {
            var headS, tailS, fade = 1;
            if (a < 62) { headS = Math.max(0.06, (a / 62) * it.arc.hitS); tailS = Math.max(0, headS - 0.6); }
            else { var wA = a - 62; headS = Math.min(1, it.arc.hitS + (1 - it.arc.hitS) * skillOut(Math.min(1, wA / 40))); tailS = Math.min(headS - 0.006, skillOut(Math.min(1, wA / 58))); fade = Math.exp(-wA / 50); }
            skillRenderBladeShapes(nn, it.arc, tailS, headS, fade, { isWake: a >= 62, wBack: 0.068, wMid: 0.042, wCore: 0.02, wHot: 0.009 });
            white.setAttribute('opacity', skillSnap(0.92 * fade));
          }
          g.querySelector('.sx-echo-bloom').setAttribute('opacity', skillSnap(a < 50 ? 0 : Math.max(0, 1 - (a - 50) / 170) * 0.7));
          var sPaths = g.querySelectorAll('.sx-echo-siphon'), bDots = g.querySelectorAll('.sx-echo-bead');
          var sFade = Math.max(0, 1 - Math.max(0, age - 340) / 180) * skillUnit((age - 40) / 60);
          for (var si = 0; si < sPaths.length; si++) {
            if (sFade <= 0.01 || (isLite && si > 0)) { sPaths[si].setAttribute('opacity', '0'); continue; }
            var smp = it.samplers[si];
            sPaths[si].setAttribute('d', skillRibbonD(smp, 0, 1, function (u) { return 2.2 * Math.sin(Math.PI * Math.pow(u, 0.7)) + 0.3; }, null, 18));
            sPaths[si].setAttribute('opacity', skillSnap(sFade * 0.72));
          }
          for (var bi = 0; bi < bDots.length; bi++) {
            if (sFade <= 0.01 || (isLite && bi % 2 === 1)) { bDots[bi].setAttribute('opacity', '0'); continue; }
            var uu = ((age * 0.0022 + bi * 0.27) % 1);
            var bp = it.samplers[bi % 2](uu);
            bDots[bi].setAttribute('cx', skillSnap(bp.x)); bDots[bi].setAttribute('cy', skillSnap(bp.y));
            bDots[bi].setAttribute('opacity', skillSnap(Math.sin(Math.PI * uu) * sFade));
          }
        });
      }, function () { skillCleanRoot(root); resolve(true); });
    });
  }

  function playSkillImpactFX(card, eEl, info, optsOrAllowed) {
    if (!card || !eEl) return Promise.resolve(false);
    info = info || {};
    var norm = skillNormOpts(optsOrAllowed);
    if (!skillEntryAllowed()) return Promise.resolve(false);
    var lance = skillLanceOf(card);
    if (lance) {
      if (info.index > 0 || info.isEcho) return playSlashEcho(card, eEl, optsOrAllowed);
      return impactLance({ id: lance.id, pal: lance.pal, paletteKey: lance.paletteKey, sizeMul: info.tier === 'heavy' ? 1.06 : 1, angle: -4 }, eEl, info, norm.allowedExtra);
    }
    var drain = skillDrainOf(card);
    if (drain) {
      return impactDrainWound(drain, eEl, info, norm.allowedExtra);
    }
    var aoe = skillAoeOf(card);
    if (aoe) {
      if (info.isEcho) return Promise.resolve(false);
      if (aoe.variant === 'whirl') return impactAoeWhirl(aoe, eEl, info, norm.allowedExtra);
      return impactAoeStorm(aoe, eEl, info, norm.allowedExtra);
    }
    var slash = skillSlashOf(card);
    if (slash) {
      if (info.index > 0 || info.isEcho) return playSlashEcho(card, eEl, optsOrAllowed);
      var arcMul = (slash.arcMul || 1) * (info.tier === 'heavy' ? 1.04 : 1);
      return impactSlash({ id: slash.id, pal: slash.pal, paletteKey: slash.paletteKey, accentPalette: slash.accentPalette, variant: slash.variant, extra: slash.extra, weight: slash.weight, arcMul: arcMul, beta: slash.beta, hitS: slash.hitS, cxOff: slash.cxOff, cyOff: slash.cyOff }, eEl, info, norm.allowedExtra);
    }
    return Promise.resolve(false);
  }
  function playBuffFX(card, targetEl, optsOrAllowed) {
    card = card || {};
    var norm = skillNormOpts(optsOrAllowed), def = skillBuffOf(card);
    if (!targetEl || !def || !def.variant || !BUFF_C_IMPL[def.variant] || !skillEntryAllowed()) return Promise.resolve(false);
    return runCBuffVariant(def, targetEl, norm.opts, norm.allowedExtra, card.id || ({ pact: 'xinghong', bloodmoon: 'xueyue', drawnstring: 'xushi', capwall: 'chudun', spring: 'lingquan', lantern: 'linghun', lotus: 'ranhun' })[def.variant] || '');
  }
  function playRitualFX(card, targetEl, optsOrAllowed) {
    card = card || {};
    var norm = skillNormOpts(optsOrAllowed), def = skillRitualOf(card);
    if (!targetEl || !def || !def.variant || !RITUAL_C_IMPL[def.variant] || !skillEntryAllowed()) return Promise.resolve(false);
    return runCRitualVariant(def, targetEl, norm.opts, norm.allowedExtra, card.id || 'huijin_xiji');
  }

  /* ==================== 11. 全局与 SkillFX 导出 ==================== */
  var api = {
    versionTag: 'v3.5-remaster-bC',
    slashOf: skillSlashOf, playSlash: playSlashFX,
    drainOf: skillDrainOf, playDrain: playDrainFX,
    aoeOf: skillAoeOf, playAoe: playAoeFX,
    lanceOf: skillLanceOf, playLance: playLanceFX,
    playEcho: playSkillEcho,
    wardOf: skillWardOf, playWard: playWardFX,
    buffOf: skillBuffOf, playBuff: playBuffFX,
    hexOf: skillHexOf, playHex: playHexFX,
    ritualOf: skillRitualOf, playRitual: playRitualFX,
    playImpact: playSkillImpactFX,
    ribbonD: skillRibbonD,
    fracture: skillJaggedBoltD
  };
  window.SkillFX = Object.assign(window.SkillFX || {}, api);

  Object.assign(window, {
    SKILL_PALETTES: SKILL_PALETTES,
    SKILL_ATLASES: SKILL_ATLASES,
    skillEnsureDefs: skillEnsureDefs,
    skillBurstSparks: skillBurstSparks,
    SkillParticleField: SkillParticleField,
    playLanceFX: playLanceFX,
    playSlashFX: playSlashFX,
    playDrainFX: playDrainFX,
    playAoeFX: playAoeFX,
    playWardFX: playWardFX,
    playBuffFX: playBuffFX,
    playHexFX: playHexFX,
    playRitualFX: playRitualFX,
    playSkillImpactFX: playSkillImpactFX,
    playSkillEcho: playSkillEcho,
    skillLanceOf: skillLanceOf,
    skillSlashOf: skillSlashOf,
    skillDrainOf: skillDrainOf,
    skillAoeOf: skillAoeOf,
    skillWardOf: skillWardOf,
    skillBuffOf: skillBuffOf,
    skillHexOf: skillHexOf,
    skillRitualOf: skillRitualOf
  });
})();

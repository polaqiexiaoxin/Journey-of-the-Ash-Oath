#!/usr/bin/env node
/**
 * 烬誓之旅 · v3.1 P1-05① 字号下限工具
 * 作用：把 src/ui/*.css 中解析后可能低于 12px 的 font-size 声明抬到 12px 下限。
 * 规则：
 *   - 纯 px 声明 < 12px → 直接改写为 12px；
 *   - 其余长度/复合值（em / rem / vw / vh / vmin / vmax / % / clamp() / calc() / var()）→ 改写为 max(12px, 原值)；
 *   - font-size:0（文本隐藏技巧）、inherit / initial / unset / revert、已包裹 max() 的声明一律不动（幂等）。
 * 用法：node scripts/font-floor.js            # 应用
 *       node scripts/font-floor.js --check    # 只统计不改写
 */
'use strict';
const fs = require('fs');
const path = require('path');

const DIR = path.resolve(__dirname, '..', 'src', 'ui');
const FLOOR = 12;
const CHECK_ONLY = process.argv.indexOf('--check') >= 0;
const DECL = /font-size:\s*([^;{}]+?)(?=\s*(?:!important\s*)?[;}])/g;
const SIMPLE = /^([0-9]*\.?[0-9]+)(px|em|rem|vw|vh|vmin|vmax|pt|%)$/;
/* 卡牌基座字号（.card / .v24-big-card 等）驱动 em 派生的内部尺寸，不能抬下限，否则整张卡比例失真 */
const CARD_BASE = /(\.card|-card)(:[a-z-]+(\([^)]*\))?)?(\[[^\]]*\])?\s*$/i;

function selectorFor(src, idx) {
  const open = src.lastIndexOf('{', idx);
  if (open < 0) return '';
  const start = Math.max(src.lastIndexOf('}', open), src.lastIndexOf('{', open - 1), src.lastIndexOf(';', open));
  return src.slice(start + 1, open);
}

function isCardBase(selector) {
  return selector.split(',').some((part) => CARD_BASE.test(part.trim()));
}

function rewrite(raw) {
  let value = raw.trim();
  let important = '';
  const im = /(\s*!important\s*)$/i.exec(value);
  if (im) { important = im[1]; value = value.slice(0, value.length - im[1].length).trim(); }
  if (!value) return null;
  if (/^(inherit|initial|unset|revert|revert-layer|auto)$/i.test(value)) return null;
  if (/^max\(/i.test(value)) return null;
  if (/^0(px|em|rem|vw|vh|vmin|vmax|pt|%)?$/i.test(value)) return null;
  const m = SIMPLE.exec(value);
  if (m) {
    const num = parseFloat(m[1]);
    if (m[2] === 'px') {
      if (num >= FLOOR) return null;
      return 'font-size:' + FLOOR + 'px' + important;
    }
    return 'font-size:max(' + FLOOR + 'px,' + value + ')' + important;
  }
  return 'font-size:max(' + FLOOR + 'px,' + value + ')' + important;
}

function processCss(src) {
  let hits = 0;
  const out = src.replace(DECL, (m, value, offset) => {
    if (isCardBase(selectorFor(src, offset))) return m;
    const r = rewrite(value);
    if (!r) return m;
    hits++;
    return r;
  });
  return { out: out, hits: hits };
}

let total = 0;
for (const name of fs.readdirSync(DIR).filter((n) => n.endsWith('.css')).sort()) {
  const file = path.join(DIR, name);
  const src = fs.readFileSync(file, 'utf8');
  const res = processCss(src);
  if (res.hits && !CHECK_ONLY) fs.writeFileSync(file, res.out, 'utf8');
  console.log(name + ': ' + res.hits + ' 处' + (CHECK_ONLY ? '（仅统计）' : ''));
  total += res.hits;
}

/* index.html 内联 <style> 块（只处理样式块内部，避免误改脚本字符串） */
const HTML = path.resolve(__dirname, '..', 'index.html');
if (fs.existsSync(HTML)) {
  const src = fs.readFileSync(HTML, 'utf8');
  let hits = 0;
  const out = src.replace(/(<style[^>]*>)([\s\S]*?)(<\/style>)/g, (m, open, css, close) => {
    const res = processCss(css);
    hits += res.hits;
    return open + res.out + close;
  });
  if (hits && !CHECK_ONLY) fs.writeFileSync(HTML, out, 'utf8');
  console.log('index.html <style>: ' + hits + ' 处' + (CHECK_ONLY ? '（仅统计）' : '') + '（文件 ' + src.length + ' → ' + out.length + ' 字节）');
  total += hits;
}
console.log('合计 ' + total + ' 处' + (CHECK_ONLY ? '（仅统计）' : ' 已改写'));


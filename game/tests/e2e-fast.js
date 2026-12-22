/**
 * 卡牌战斗 · 无头浏览器冒烟（v1.7 R8：E2E 快慢两套中的快速 smoke，约 3–5 秒）
 * 覆盖：启动标题、双幕地图、战斗首屏、WebP 卡图加载、设置三新项（语言/色盲/缩放）、PWA 注入。
 * 完整回归请运行 npm run test:e2e（慢速全量 335 条断言）。
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'index.html');
const TMP = path.join(ROOT, '_e2e_fast.html');
const BUDGET_MS = 20000;

function findBrowser() {
  const list = [process.env.CHROME_PATH, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean);
  return list.find((p) => fs.existsSync(p)) || null;
}

const HARNESS = `
(function () {
  var R = [], errors = [];
  function ok(name, pass, detail) { R.push({ name: name, pass: !!pass, detail: detail === undefined ? '' : String(detail) }); }
  window.addEventListener('error', function (e) { errors.push(String(e.message || e.error || e.target && e.target.src)); }, true);
  var $ = function (id) { return document.getElementById(id); };
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  async function finish() {
    await sleep(20);
    document.getElementById('e2e-out').textContent = JSON.stringify({ results: R, errors: errors }).replace(/</g, '\\\\u003c').replace(/>/g, '\\\\u003e');
  }
  (async function () {
    try {
      var b = window.__battle; await sleep(100);
      b.resetMetaProgress ? b.resetMetaProgress() : null; b.resetRecords();
      ok('快速冒烟：标题界面启动', $('titleScreen').classList.contains('show'));
      var pwa = b.getPwaInfo();
      ok('快速冒烟：PWA manifest / theme-color', pwa.manifestHref.indexOf('manifest.webmanifest') >= 0 && pwa.themeColor === '#16122b');
      b.startBattle('hound', 12345); await sleep(150);
      var cardImg = document.querySelector('#handArea .card img');
      ok('快速冒烟：战斗首屏手牌使用 WebP 卡图', !!cardImg && cardImg.getAttribute('src').indexOf('.webp') >= 0, cardImg && cardImg.getAttribute('src'));
      b.setLang('en'); await sleep(120);
      ok('快速冒烟：英文界面 End Turn / HUD', $('endTurn').textContent === 'End Turn' && $('runHud').textContent.indexOf('Floor ') >= 0, $('runHud').textContent);
      b.setLang('zh'); await sleep(80);
      ok('快速冒烟：切回中文', $('endTurn').textContent === '结束回合');
      b.setColorblind(true); b.setUiScale(1.15); await sleep(20);
      ok('快速冒烟：色盲配色与 UI 缩放生效', document.body.classList.contains('colorblind') && document.body.style.zoom === '1.15');
      b.setColorblind(false); b.setUiScale(1);
      ok('快速冒烟：零运行期报错', errors.length === 0, errors.join(' | '));
    } catch (e) { errors.push(String(e && e.stack || e)); }
    finish();
  })();
})();
`;

function main() {
  const browser = findBrowser();
  if (!browser) { console.error('未找到 Chrome / Edge'); process.exit(2); }
  const html = fs.readFileSync(SRC, 'utf8');
  const idx = html.lastIndexOf('</body>');
  fs.writeFileSync(TMP, html.slice(0, idx) + '\n<pre id="e2e-out" style="display:none">PENDING</pre>\n<script>' + HARNESS + '</script>\n' + html.slice(idx), 'utf8');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'card-e2e-fast-'));
  const url = 'file:///' + encodeURI(TMP.replace(/\\/g, '/'));
  let out = '';
  try {
    const r = spawnSync(browser, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--mute-audio',
      '--user-data-dir=' + profile, '--window-size=1600,1000', '--virtual-time-budget=' + BUDGET_MS, '--dump-dom', url],
      { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 45000 });
    out = r.stdout || '';
  } finally {
    try { fs.unlinkSync(TMP); } catch (e) {}
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
  }
  const m = /<pre[^>]*id="e2e-out"[^>]*>([\s\S]*?)<\/pre>/.exec(out);
  const raw = m ? m[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&') : '';
  let data;
  try { data = JSON.parse(raw); } catch (e) { console.error('未拿到快速冒烟结果：' + raw.slice(0, 200)); process.exit(1); }
  let pass = 0, fail = 0;
  data.results.forEach(function (r) { if (r.pass) { pass++; console.log('  \\u2714 ' + r.name); } else { fail++; console.log('  \\u2718 ' + r.name + ' [' + r.detail + ']'); } });
  if (data.errors && data.errors.length) console.log('  errors: ' + data.errors.join(' | '));
  console.log('\\nE2E-FAST: ' + pass + ' passed, ' + fail + ' failed, ' + data.results.length + ' total');
  process.exit(fail || (data.errors && data.errors.length) ? 1 : 0);
}
main();
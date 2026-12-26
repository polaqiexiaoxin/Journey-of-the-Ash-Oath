/**
 * 卡牌战斗 · v2.1 系统「减少动态效果」无头验证（Chrome --force-prefers-reduced-motion）
 * 验证无存档首次启动跟随系统建议 → lite（≤24 粒子、无雾层、禁用转场/魔法阵动画），
 * 手动切换 off/lite/full 以及用户显式选择后允许转场。
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'index.html');
const TMP = path.join(ROOT, '_e2e_v21_a11y.html');

function findBrowser() {
  const list = [process.env.CHROME_PATH, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean);
  return list.find((p) => fs.existsSync(p)) || null;
}
const HARNESS = `
(function(){
  var R=[], errors=[];
  function ok(n,p,d){ R.push({name:n,pass:!!p,detail:d===undefined?'':String(d)}); }
  window.addEventListener('error',function(e){ errors.push(String(e.message||e.error||e.target&&e.target.src)); },true);
  var $=function(id){return document.getElementById(id);};
  var qa=function(s){return Array.prototype.slice.call(document.querySelectorAll(s));};
  var sleep=function(ms){return new Promise(function(r){setTimeout(r,ms);});};
  (async function(){
    try{
      var b=window.__battle; await sleep(120);
      var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      ok('无头环境 prefers-reduced-motion 生效', reduced === true, reduced);
      var st=b.getSettings();
      ok('无存档首次启动默认动画强度跟随系统 → lite', st.anim === 'lite' && document.body.dataset.anim === 'lite', st.anim);
      var n=qa('#titleParticles .tp').length;
      ok('lite 标题粒子可见且 ≤24，无雾层', n > 0 && n <= 24 && qa('#titleParticles .tp-layer-mist').length === 0, 'n='+n);
      ok('系统减少动态时魔法阵旋转 CSS 关闭', getComputedStyle(document.querySelector('#stage .magic-circle')).animationName === 'none');
      ok('未显式覆盖时跳过全流程转场', window.v21ScreenTransition('map') === false && !document.querySelector('.v21-curtain'));
      ok('标题环境 rAF 在 lite 下照常运行（≤24 粒子轻量动效）', b.getFxState().rafActive === true && b.getFxState().ambientPaused === false, JSON.stringify(b.getFxState()));
      b.setAnim('off'); await sleep(30);
      ok('可手动切 off：粒子归零、环境暂停', b.getFxState().anim === 'off' && qa('#titleParticles .tp').length === 0 && b.getFxState().ambientPaused === true);
      b.setAnim('lite'); await sleep(30);
      var n2=qa('#titleParticles .tp').length;
      ok('可手动切回 lite：粒子重建且 ≤24', b.getFxState().anim === 'lite' && n2 > 0 && n2 <= 24, n2);
      document.documentElement.dataset.v21UserAnim='1';
      b.setAnim('full'); await sleep(30);
      ok('用户显式选择动画后解除系统覆盖并允许转场', b.getFxState().anim === 'full' && window.v21ScreenTransition('map') === true);
      /* v2.1 Narrator 走查修复：设置按钮可访问名 / 牌堆键盘入口 / 地图节点名称与焦点归还 */
      var setBtn=$('settingsBtn'), dp=$('drawPile'), dcp=$('discardPile');
      ok('设置按钮有可访问名（不止齿轮符号）', setBtn.getAttribute('aria-label')==='设置（音量 / 动画强度）', setBtn.getAttribute('aria-label'));
      /* 标题页尚无战斗状态，数量说明在进入战斗后的 renderPiles() 写入（见下一条断言） */
      ok('抽牌堆/弃牌堆可键盘聚焦（标题页 role=button / tabindex=0 + 基础可访问名）', dp.getAttribute('role')==='button' && dp.getAttribute('tabindex')==='0' && /^查看抽牌堆/.test(dp.getAttribute('aria-label')||'') && dcp.getAttribute('role')==='button' && dcp.getAttribute('tabindex')==='0' && /^查看弃牌堆/.test(dcp.getAttribute('aria-label')||''), dp.getAttribute('role')+'/'+dp.getAttribute('tabindex')+'/'+dp.getAttribute('aria-label')+' | '+dcp.getAttribute('role')+'/'+dcp.getAttribute('tabindex')+'/'+dcp.getAttribute('aria-label'));
      b.startRunMap(12345, 0); await sleep(80);
      if (!b.getTutorial().open) b.openTutorial(true);
      await sleep(40);
      b.closeTutorial(true); await sleep(60);
      var mapFocus=document.activeElement;
      var mapNodes=qa('#mapView .map-node');
      var lockNode=mapNodes.filter(function(n){return n.disabled;})[0];
      ok('关闭新手引导后焦点归还到地图可达节点', mapFocus && mapFocus.classList.contains('map-node') && !mapFocus.disabled, mapFocus && (mapFocus.id||mapFocus.className));
      ok('地图节点可访问名包含层数/类型/状态', mapFocus && /第 1 层/.test(mapFocus.getAttribute('aria-label')||'') && /战斗/.test(mapFocus.getAttribute('aria-label')||'') && /可前往/.test(mapFocus.getAttribute('aria-label')||'') && (!lockNode || /未解锁/.test(lockNode.getAttribute('aria-label')||'')), mapFocus && mapFocus.getAttribute('aria-label'));
      b.selectMapNode(mapFocus && mapFocus.dataset ? mapFocus.dataset.node : 'r0c1'); await sleep(120);
      ok('进入战斗后抽牌堆/弃牌堆可访问名带数量说明（查看抽牌堆（N 张））', /查看抽牌堆（\\d+ 张）/.test(dp.getAttribute('aria-label')||'') && /查看弃牌堆（\\d+ 张）/.test(dcp.getAttribute('aria-label')||''), dp.getAttribute('aria-label')+' | '+dcp.getAttribute('aria-label'));
      dp.focus();
      dp.dispatchEvent(new KeyboardEvent('keydown',{code:'Enter',key:'Enter',bubbles:true})); await sleep(60);
      ok('抽牌堆支持 Enter 打开并聚焦关闭按钮', b.isPileOpen() && $('pileView').classList.contains('show') && document.activeElement.id==='pileClose', document.activeElement.id);
      b.closePileView(); await sleep(60);
      ok('关闭抽牌堆后焦点归还抽牌堆', document.activeElement.id==='drawPile', document.activeElement.id);
      ok('a11y 验证零运行期报错', errors.length === 0, errors.join(' | '));
    }catch(e){ errors.push(String(e&&e.stack||e)); }
    await sleep(20);
    $('e2e-out').textContent=JSON.stringify({results:R,errors:errors}).replace(/</g,'\\\\u003c').replace(/>/g,'\\\\u003e');
  })();
})();
`;
function main() {
  const browser = findBrowser(); if (!browser) { console.error('未找到 Chrome / Edge'); process.exit(2); }
  const html = fs.readFileSync(SRC, 'utf8'); const idx = html.lastIndexOf('</body>');
  fs.writeFileSync(TMP, html.slice(0, idx) + '\n<pre id="e2e-out" style="display:none">PENDING</pre>\n<script>' + HARNESS + '</script>\n' + html.slice(idx), 'utf8');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'card-e2e-v21a11y-'));
  const url = 'file:///' + encodeURI(TMP.replace(/\\/g, '/'));
  let out = '';
  try {
    const r = spawnSync(browser, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--mute-audio', '--force-prefers-reduced-motion',
      '--user-data-dir=' + profile, '--window-size=1600,1000', '--virtual-time-budget=12000', '--dump-dom', url],
      { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 45000 });
    out = r.stdout || '';
  } finally { try { fs.unlinkSync(TMP); } catch (e) {} try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {} }
  const m = /<pre[^>]*id="e2e-out"[^>]*>([\s\S]*?)<\/pre>/.exec(out);
  const raw = m ? m[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&') : '';
  let data; try { data = JSON.parse(raw); } catch (e) { console.error('未拿到结果：' + raw.slice(0, 200)); process.exit(1); }
  let pass = 0, fail = 0;
  data.results.forEach(function (r) { if (r.pass) { pass++; console.log('  \u2714 ' + r.name); } else { fail++; console.log('  \u2718 ' + r.name + ' [' + r.detail + ']'); } });
  if (data.errors && data.errors.length) console.log('  errors: ' + data.errors.join(' | '));
  console.log('\nE2E-V21-A11Y: ' + pass + ' passed, ' + fail + ' failed, ' + data.results.length + ' total');
  process.exit(fail || (data.errors && data.errors.length) ? 1 : 0);
}
main();
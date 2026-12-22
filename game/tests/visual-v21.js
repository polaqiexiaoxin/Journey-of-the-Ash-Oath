/**
 * 卡牌战斗 · v2.1 视觉验收矩阵（无头 Chrome）
 * 4 分辨率 × 中英文 × full/lite/off = 36 张战斗界面截图 + 布局诊断（页面滚动条 / 可见控件越界 / 按钮重叠 / 运行期报错）。
 * 用法：node tests/visual-v21.js
 * 输出：项目根目录 v2.1预览图/视觉矩阵/*.png 与 matrix.json
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'index.html');
const OUT_DIR = path.resolve(ROOT, '..', 'v2.1预览图', '视觉矩阵');
const TMP = path.join(ROOT, '_visual_v21.html');

const SIZES = [[1600, 900], [1366, 768], [1000, 640], [500, 900]];
const LANGS = ['zh', 'en'];
const ANIMS = ['full', 'lite', 'off'];

function findBrowser() {
  const list = [process.env.CHROME_PATH, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean);
  return list.find((p) => fs.existsSync(p)) || null;
}

function harness(lang, anim) {
  return `
(function(){
  window.__VM_LANG=${JSON.stringify(lang)}; window.__VM_ANIM=${JSON.stringify(anim)};
  window.addEventListener('error', function(e){ (window.__VM_ERRORS=window.__VM_ERRORS||[]).push(String(e.message||e.error||e.target&&e.target.src)); }, true);
  window.addEventListener('unhandledrejection', function(e){ (window.__VM_ERRORS=window.__VM_ERRORS||[]).push('unhandled:'+String(e.reason)); });
  function sleep(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
  function vis(el){ var r=el.getBoundingClientRect(); var s=getComputedStyle(el); return r.width>0 && r.height>0 && s.display!=='none' && s.visibility!=='hidden'; }
  function desc(el){ return (el.id ? '#'+el.id : '') + (el.className && typeof el.className==='string' ? '.'+el.className.trim().split(/\\s+/).slice(0,3).join('.') : '') || el.tagName; }
  (async function(){
    var diag={ lang:window.__VM_LANG, anim:window.__VM_ANIM, errors:[], viewport:{w:innerWidth,h:innerHeight} };
    try {
      var b=window.__battle; await sleep(80);
      if (b.resetMetaProgress) b.resetMetaProgress();
      if (b.resetRecords) b.resetRecords();
      try { localStorage.removeItem('cb.save.v1'); } catch(e){}
      // 无头截图不推进 CSS 合成动画：冻结动画/过渡到基础终态，便于检查静态布局与配色
      var st=document.createElement('style'); st.id='vm-freeze'; st.textContent='*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}';
      document.head.appendChild(st);
      b.setLang(window.__VM_LANG); b.setAnim(window.__VM_ANIM); await sleep(80);
      b.startRun(12345, 0); await sleep(420);
      // 虚拟时间下 WAAPI 动画不会推进：直接 finish 所有界面入场动画到终态
      if (document.getAnimations) document.getAnimations().forEach(function(a){ try { a.finish(); } catch(e){} });
      await sleep(40);
      diag.animState = document.body.dataset.anim;
      diag.langState = document.body.dataset.lang;
      diag.titleParticles = document.querySelectorAll('#titleParticles .tp').length;
      diag.fx = b.getFxState ? b.getFxState() : null;
      var de=document.documentElement, bd=document.body;
      diag.doc = { sw:de.scrollWidth, sh:de.scrollHeight, cw:de.clientWidth, ch:de.clientHeight, bw:bd.scrollWidth, bh:bd.scrollHeight };
      diag.pageScroll = (de.scrollWidth > innerWidth + 1) || (de.scrollHeight > innerHeight + 1) || (bd.scrollWidth > innerWidth + 1) || (bd.scrollHeight > innerHeight + 1);
      var out=[];
      var sels = '#exitBtn,#settingsBtn,#endTurn,#runDeckBtn,#drawPile,#discardPile,#handArea,.run-hud,.run-potions,.top-bar,.top-actions,.enemy-panel,#enemyPanel,.enemy-actor';
      var seen=new Set();
      document.querySelectorAll(sels).forEach(function(el){
        if(!vis(el)||seen.has(el)) return; seen.add(el);
        var r=el.getBoundingClientRect();
        if(r.left < -2 || r.top < -2 || r.right > innerWidth + 2 || r.bottom > innerHeight + 2){
          out.push({el:desc(el), l:Math.round(r.left), t:Math.round(r.top), r:Math.round(r.right), b:Math.round(r.bottom)});
        }
      });
      diag.outOfBounds = out;
      // 可见按钮两两重叠（排除手牌扇形卡面 div 与配对工具栏内嵌按钮；只查彼此不在同一容器内的顶层按钮）
      var btns=Array.prototype.slice.call(document.querySelectorAll('button')).filter(function(el){
        if(!vis(el)) return false;
        if(el.closest('.card')) return false;
        var r=el.getBoundingClientRect();
        return r.width>6 && r.height>6;
      });
      var overlaps=[];
      for(var i=0;i<btns.length;i++){
        for(var j=i+1;j<btns.length;j++){
          var a=btns[i], bb=btns[j];
          if(a.contains(bb)||bb.contains(a)) continue;
          if(a.closest('.overlay')||bb.closest('.overlay')||a.closest('.deck-view')||bb.closest('.deck-view')) continue;
          var ra=a.getBoundingClientRect(), rb=bb.getBoundingClientRect();
          var ix=Math.min(ra.right,rb.right)-Math.max(ra.left,rb.left);
          var iy=Math.min(ra.bottom,rb.bottom)-Math.max(ra.top,rb.top);
          if(ix>3 && iy>3) overlaps.push([desc(a),desc(bb),Math.round(ix),Math.round(iy)]);
        }
      }
      diag.btnOverlaps = overlaps;
      diag.btnCount = btns.length;
      diag.handCards = document.querySelectorAll('#handArea .card').length;
      diag.actorInfo = ['playerActor','enemyActor'].map(function(id){
        var el=document.getElementById(id); if(!el) return {id:id,missing:true};
        var cs=getComputedStyle(el), im=el.querySelector('img'); var r=el.getBoundingClientRect();
        return { id:id, cls:el.className, opacity:cs.opacity, vis:cs.visibility, disp:cs.display, transform:cs.transform, l:Math.round(r.left), t:Math.round(r.top), w:Math.round(r.width), h:Math.round(r.height), src: im && im.getAttribute('src'), imgOp: im && getComputedStyle(im).opacity };
      });
      diag.cardInfo = Array.prototype.slice.call(document.querySelectorAll('#handArea .card')).map(function(el){
        var cs=getComputedStyle(el); var r=el.getBoundingClientRect();
        return { cls:el.className, op:cs.opacity, left:Math.round(r.left), top:Math.round(r.top), w:Math.round(r.width), h:Math.round(r.height), style:el.style.cssText.slice(0,80) };
      });
      diag.bodyCls = document.body.className;
      diag.enemyName = (b.getState() && b.getState().enemy) ? b.getState().enemy.name : '';
      diag.errors = window.__VM_ERRORS || [];
    } catch(e){ diag.errors=(window.__VM_ERRORS||[]).concat([String(e && e.stack || e)]); }
    document.getElementById('vm-out').textContent = JSON.stringify(diag).replace(/</g,'\\\\u003c').replace(/>/g,'\\\\u003e');
  })();
})();
`;
}

function main() {
  const browser = findBrowser();
  if (!browser) { console.error('未找到 Chrome / Edge'); process.exit(2); }
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const baseHtml = fs.readFileSync(SRC, 'utf8');
  const results = [];
  let combos = [];
  SIZES.forEach(([w, h]) => LANGS.forEach((lang) => ANIMS.forEach((anim) => combos.push({ w, h, lang, anim }))));
  const only = process.argv[2] ? process.argv[2].split(',') : null; // 可选调试过滤：1600x900-zh-full
  if (only) combos = combos.filter((c) => only.includes(`${c.w}x${c.h}-${c.lang}-${c.anim}`));

  try {
    for (const c of combos) {
      const idx = baseHtml.lastIndexOf('</body>');
      const html = baseHtml.slice(0, idx) + '\n<pre id="vm-out" style="display:none">PENDING</pre>\n<script>' + harness(c.lang, c.anim) + '</script>\n' + baseHtml.slice(idx);
      fs.writeFileSync(TMP, html, 'utf8');
      const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'card-visual-v21-'));
      const url = 'file:///' + encodeURI(TMP.replace(/\\/g, '/'));
      const shot = path.join(OUT_DIR, `v21-battle-${c.w}x${c.h}-${c.lang}-${c.anim}.png`);
      let stdout = '';
      try {
        const r = spawnSync(browser, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--mute-audio',
          '--force-device-scale-factor=1', '--user-data-dir=' + profile, '--window-size=' + c.w + ',' + c.h,
          '--virtual-time-budget=2600', '--screenshot=' + shot, '--dump-dom', url],
          { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 45000 });
        stdout = r.stdout || '';
      } finally {
        try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
      }
      const m = /<pre[^>]*id="vm-out"[^>]*>([\s\S]*?)<\/pre>/.exec(stdout);
      let diag = { lang: c.lang, anim: c.anim, errors: ['no vm-out'] };
      if (m) {
        const raw = m[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
        try { diag = JSON.parse(raw); } catch (e) { diag.errors = ['bad json: ' + raw.slice(0, 80)]; }
      }
      diag.file = path.basename(shot);
      diag.shotExists = fs.existsSync(shot);
      diag.size = [c.w, c.h];
      results.push(diag);
      const bad = (diag.errors && diag.errors.length) || diag.pageScroll || (diag.outOfBounds && diag.outOfBounds.length) || (diag.btnOverlaps && diag.btnOverlaps.length) || diag.handCards === 0;
      console.log(`${bad ? 'FAIL' : ' OK '} ${c.w}x${c.h} ${c.lang} ${c.anim} hand=${diag.handCards} scroll=${!!diag.pageScroll} oob=${(diag.outOfBounds || []).length} overlap=${(diag.btnOverlaps || []).length} err=${(diag.errors || []).length}` +
        (bad ? ` :: ${JSON.stringify({ doc: diag.doc, oob: diag.outOfBounds, overlap: diag.btnOverlaps, err: diag.errors, state: diag.animState || diag.langState })}` : ''));
    }
  } finally {
    try { fs.unlinkSync(TMP); } catch (e) {}
  }
  fs.writeFileSync(path.join(OUT_DIR, 'matrix.json'), JSON.stringify({ generatedAt: new Date().toISOString(), results }, null, 2), 'utf8');
  const fails = results.filter((r) => (r.errors && r.errors.length) || r.pageScroll || (r.outOfBounds && r.outOfBounds.length) || (r.btnOverlaps && r.btnOverlaps.length) || r.handCards === 0);
  console.log(`\nVISUAL-MATRIX: ${results.length - fails.length}/${results.length} clean`);
  process.exit(fails.length ? 1 : 0);
}
main();
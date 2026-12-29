/**
 * 烬誓之旅 · v3.5 技能特效重制 · 批次 A-汲取族定向 E2E（5 张 drain 重做 + 誓火长枪样板回归）
 * 覆盖：三温虹吸丝带与私有渐变方向（敌端透明深暗→玩家端亮芯）、精血彗核加速回流、骑士归体暖光、
 *       魂触生长触苞、高曲率血镰镰脊、血月悬天与血色流星、创口血雾/冷烟图集与重力血滴弹跳、
 *       主时钟接触即 resolve 且接触前零扣血、真实 b.playCard 多段双扣血与按生命伤害回血、回血不超 maxHp、
 *       drain-echo 第二段接续、双敌目标定位、off/lite/flash=false、UI 不遮挡与自清理；
 *       --shots 输出 A18..A22 四联分镜与命中主预览，原帧写 %TEMP%/skillfx-bA-drain-shots/，不触碰已拍板样板图。
 * 用法：node tests/e2e-skill-fx-b2.js [--shots]
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const URL_FILE = 'file:///' + encodeURI(path.join(ROOT, 'index.html').replace(/\\/g, '/'));
const PREVIEW_ROOT = path.resolve(ROOT, '..', '预览图', 'v3.5预览图');
const BOARD_DIR = path.join(PREVIEW_ROOT, '分镜');
const WORK_DIR = path.join(os.tmpdir(), 'skillfx-bA-drain-shots');
const WANT_SHOTS = process.argv.includes('--shots');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const DRAIN_IDS = ['shihun', 'xueyin', 'shixue', 'xuelian', 'xueyan'];
const DRAIN_SPEC = {
  shihun:  { variant: 'tendril',   pal: 'soul',    weight: 'light', hits: 1, drain: 0.4, strands: 5, drops: 12, orbs: 4, soul: true,  name: '噬魂之触' },
  xueyin:  { variant: 'blade',     pal: 'blood',   weight: 'light', hits: 1, drain: 0.5, strands: 3, drops: 14, orbs: 5, soul: false, name: '血饮之刃' },
  shixue:  { variant: 'tide',      pal: 'crimson', weight: 'heavy', hits: 2, drain: 0.5, strands: 5, drops: 20, orbs: 6, soul: false, name: '噬血狂潮' },
  xuelian: { variant: 'scythe',    pal: 'blood',   weight: 'heavy', hits: 2, drain: 0.5, strands: 4, drops: 18, orbs: 6, soul: false, name: '血镰' },
  xueyan:  { variant: 'bloodmoon', pal: 'crimson', weight: 'heavy', hits: 2, drain: 0.5, strands: 6, drops: 22, orbs: 7, soul: false, name: '血月盛宴' }
};

function findBrowser() {
  const list = [process.env.CHROME_PATH, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(Boolean);
  return list.find((p) => fs.existsSync(p)) || null;
}
class CDP {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map(); this.errors = [];
    ws.addEventListener('message', (ev) => {
      let msg; try { msg = JSON.parse(String(ev.data)); } catch (e) { return; }
      if (msg.id && this.pending.has(msg.id)) {
        const p = this.pending.get(msg.id); this.pending.delete(msg.id);
        if (msg.error) p.reject(new Error(msg.error.message || JSON.stringify(msg.error))); else p.resolve(msg.result);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        const d = msg.params.exceptionDetails || {};
        this.errors.push('EXC ' + (d.exception && (d.exception.description || d.exception.value) || d.text || 'exception'));
      }
    });
  }
  send(method, params, sessionId) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      const payload = { id, method, params: params || {} };
      if (sessionId) payload.sessionId = sessionId;
      this.ws.send(JSON.stringify(payload));
    });
  }
}
async function launch(browser) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'card-e2e-skillfx-a1-'));
  const proc = spawn(browser, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--mute-audio', '--allow-file-access-from-files',
    '--force-device-scale-factor=1', '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
  const portFile = path.join(profile, 'DevToolsActivePort');
  let port = 0, wsPath = '';
  for (let i = 0; i < 160; i++) {
    if (fs.existsSync(portFile)) { try { const l = fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/); if (l[0] && l[1]) { port = parseInt(l[0], 10); wsPath = l[1]; break; } } catch (e) {} }
    await sleep(50);
  }
  if (!port) { try { proc.kill(); } catch (e) {} throw new Error('Chrome 未启动调试端口'); }
  const ws = new WebSocket('ws://127.0.0.1:' + port + wsPath);
  await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', () => rej(new Error('WebSocket 连接失败'))); });
  const cdp = new CDP(ws);
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  cdp.sid = sessionId;
  await cdp.send('Page.enable', {}, sessionId);
  await cdp.send('Runtime.enable', {}, sessionId);
  cdp.close = async () => { try { await cdp.send('Browser.close'); } catch (e) {} try { ws.close(); } catch (e) {} try { proc.kill(); } catch (e) {} await sleep(150); try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {} };
  return cdp;
}
async function evalJS(cdp, expression) {
  const r = await cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, cdp.sid);
  if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text || 'eval error');
  return r.result ? r.result.value : undefined;
}
async function shotTo(cdp, file) {
  await sleep(35);
  const r = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true }, cdp.sid);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
}
async function waitReady(cdp) {
  for (let i = 0; i < 120; i++) {
    try { if (await evalJS(cdp, "document.readyState==='complete' && !!window.__battle && !!window.V30 && !!window.V30Story && !!window.SkillFX && !!document.getElementById('titleScreen')")) return; } catch (e) {}
    await sleep(50);
  }
  throw new Error('页面启动超时');
}
async function resetPage(cdp, w, h) {
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: w || 2048, height: h || 1152, deviceScaleFactor: 1, mobile: false }, cdp.sid);
  cdp.errors = [];
  await cdp.send('Page.navigate', { url: URL_FILE + '?skipNotice=1&t=' + Date.now() }, cdp.sid);
  await waitReady(cdp);
  await evalJS(cdp, 'try{localStorage.clear()}catch(e){}');
  await cdp.send('Page.reload', {}, cdp.sid);
  await waitReady(cdp);
  await sleep(200);
  await evalJS(cdp, "(function(){ var b=window.__battle; b.closeTutorial && b.closeTutorial(true); b.setAnim('full'); window.V30.applySettings({ lastSeenVersion:'3.2.0', textSpeed:'instant' }); })()");
  await sleep(100);
}
(async function main() {
  const browser = findBrowser();
  if (!browser) { console.error('未找到 Chrome / Edge 可执行文件'); process.exit(1); }
  const cdp = await launch(browser);
  const results = [];
  const ok = (name, pass, detail) => {
    results.push({ name, pass: !!pass, detail });
    console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail !== undefined && !pass ? ' :: ' + String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 1400) : ''));
  };
  if (WANT_SHOTS) { fs.mkdirSync(BOARD_DIR, { recursive: true }); fs.mkdirSync(WORK_DIR, { recursive: true }); }
  const fs2 = fs;
  const fxSrc = fs2.readFileSync(path.join(ROOT, 'src', 'ui', 'fx-skills.js'), 'utf8');
  const battlePath = path.join(ROOT, 'src', 'flow', 'battle.js');

  try {
    await resetPage(cdp, 2048, 1152);

    /* ==================== 1. 静态防线、版本与映射 ==================== */
    const badRandom = fxSrc.indexOf('Math' + '.random') >= 0;
    const dupClass = (fxSrc.match(/<[^>]*>/g) || []).filter((t) => (t.match(/class="/g) || []).length > 1);
    const fxBytes = Buffer.byteLength(fxSrc, 'utf8');
    const battleBytes = fs2.statSync(battlePath).size;
    ok('静态防线：禁 Math.random、无重复 class 属性、fx-skills≤900KB、battle.js≤150KB',
      !badRandom && dupClass.length === 0 && fxBytes <= 900*1024 && battleBytes <= 150 * 1024,
      { fxBytes, battleBytes, dupClass: dupClass.length, badRandom });
    const pkgVer = JSON.parse(fs2.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
    const swTxt = fs2.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
    ok('版本固定 v3.5：package.json 3.5、sw.js v3.5 缓存、图集 PRECACHE 不变',
      pkgVer === '3.5' && /CACHE_NAME = 'cb-shell-v3\.5(?:-b\d+)?'/.test(swTxt), { pkgVer });

    const mapRes = await evalJS(cdp, `(function(){
      var S = window.SkillFX, ids = ${JSON.stringify(DRAIN_IDS)};
      var rows = ids.map(function(id){ var d = S.drainOf({ id: id }); return { id: id, v: d && d.variant, pal: d && d.paletteKey, w: d && d.weight }; });
      return { rows: rows,
        plusName: S.drainOf({ name: '噬魂之触+' }) && S.drainOf({ name: '噬魂之触+' }).variant,
        slashNotDrain: S.drainOf({ id: 'zhanhun' }) === null && S.drainOf({ id: 'yujin' }) === null && S.drainOf({ id: 'huijin' }) === null,
        lanceOk: !!S.lanceOf({ id: 'shihuo_qiang' }), wardOk: !!S.wardOf({ id: 'heiyao' }), hexOk: !!S.hexOf({ id: 'fenxin' }) };
    })()`);
    ok('映射：5 张汲取精确接管（变体/色板/重量），中文名+升级可匹配，非汲取回退 null',
      mapRes.rows.every((r, i) => r.v === Object.values(DRAIN_SPEC)[i].variant && r.pal === Object.values(DRAIN_SPEC)[i].pal && r.w === Object.values(DRAIN_SPEC)[i].weight) &&
      mapRes.plusName === 'tendril' && mapRes.slashNotDrain && mapRes.lanceOk && mapRes.wardOk && mapRes.hexOk,
      mapRes);

    /* ==================== 2. 注入浏览器侧测试工具 ==================== */
    await evalJS(cdp, `(function(){
      window.__fxTest = {
        resetClocks: function(){
          (window.__fxClocks || []).forEach(function(r){ if (!r.finished) { r.finished = true; try { r.done(false); } catch(e){} } });
          window.__fxClocks = [];
          window.__skillFxClockHook = function(duration, allowed, paint, done){
            var r = { duration: duration, allowed: allowed, paint: paint, done: done, finished: false };
            window.__fxClocks.push(r);
            paint(0);
          };
          document.querySelectorAll('#projectileFxSvg .skill-fx, [data-skill-fx$="-impact"], .slash-fx, .ring-fx').forEach(function(n){ n.remove(); });
        },
        cleanAllClocks: function(){
          for (var pass = 0; pass < 6; pass++) {
            var any = false;
            (window.__fxClocks || []).forEach(function(r){ if (!r.finished) { any = true; r.finished = true; try { r.done(true); } catch(e){} } });
            if (!any) break;
          }
          document.querySelectorAll('#projectileFxSvg .skill-fx, [data-skill-fx$="-impact"]').forEach(function(n){ n.remove(); });
        },
        prepBattle: async function(enemyIds, seed){
          var b = window.__battle;
          b.setAnim('off');
          b.startBattleFormation(enemyIds || ['hound'], seed || 12346);
          await new Promise(function(r){ setTimeout(r, 160); });
          b.closeTutorial && b.closeTutorial(true);
          if (window.V30Story && window.V30Story.forceClose) window.V30Story.forceClose();
          b.setAnim('full');
          if (typeof animLevel !== 'undefined') animLevel = 'full';
          window.V26 && window.V26.setFxFlag && window.V26.setFxFlag('flash', true);
          document.getAnimations().forEach(function(a){ try { if (a.effect && a.effect.target && a.effect.target.id === 'game') a.cancel(); } catch(e){} });
          return { anim: (typeof animLevel !== 'undefined' ? animLevel : '?'), segOk: fireballSegmentAllowed() };
        },
        liveSumHp: function(){ return window.__battle.getBattleEnemies().reduce(function(s, e){ return s + e.hp + (e.block || 0); }, 0); },
        overlap: function(r1, r2){
          return !!r1 && !!r2 && r1.width > 0 && r2.width > 0 && !(r1.right <= r2.left || r1.left >= r2.right || r1.bottom <= r2.top || r1.top >= r2.bottom);
        },
        overlapsProtectedUI: function(el){
          if (!el) return ['missing'];
          var r = el.getBoundingClientRect(), hits = [];
          if (!r.width || !r.height) return hits;
          function effOp(x){ var o = 1; while (x && x.nodeType === 1) { if (x.hasAttribute && x.hasAttribute('opacity')) o *= Number(x.getAttribute('opacity')); var cs = getComputedStyle(x); if (cs.opacity != null && cs.opacity !== '') o *= Number(cs.opacity); if (o <= 0.02) break; x = x.parentNode; } return o; }
          function nodeCoversRect(node, ur){
            if (!node || node.tagName === 'defs' || node.tagName === 'linearGradient' || node.tagName === 'radialGradient' || node.tagName === 'filter') return false;
            var cs = getComputedStyle(node);
            if (cs.display === 'none' || cs.visibility === 'hidden') return false;
            if (effOp(node) <= 0.16) return false;
            var nr = node.getBoundingClientRect();
            if (!nr.width || !nr.height) return false;
            var ix0 = Math.max(nr.left, ur.left), ix1 = Math.min(nr.right, ur.right);
            var iy0 = Math.max(nr.top, ur.top), iy1 = Math.min(nr.bottom, ur.bottom);
            if (ix1 <= ix0 || iy1 <= iy0) return false;
            if (node.tagName === 'image') return true; /* 位图爆炸云/图集矩形直接按可见像素覆盖算 */
            var kids = node.querySelectorAll ? Array.from(node.querySelectorAll('path, ellipse, circle, polygon, rect, image')) : [];
            var targets = (typeof node.isPointInFill === 'function') ? [node].concat(kids) : kids;
            if (!targets.length) targets = [node];
            var ctm = null;
            try { ctm = node.getScreenCTM ? node.getScreenCTM() : null; } catch (e) {}
            for (var y = iy0 + 4; y < iy1; y += 8) {
              for (var x = ix0 + 4; x < ix1; x += 8) {
                var hit = false;
                for (var ti = 0; ti < targets.length; ti++) {
                  var t = targets[ti], tcs = getComputedStyle(t);
                  if (tcs.display === 'none' || tcs.visibility === 'hidden' || effOp(t) <= 0.16) continue;
                  if (t.tagName === 'image') { var qr = t.getBoundingClientRect(); if (x >= qr.left && x <= qr.right && y >= qr.top && y <= qr.bottom) { hit = true; break; } continue; }
                  if (typeof t.isPointInFill !== 'function') continue;
                  var tctm = null;
                  try { tctm = t.getScreenCTM(); } catch (e2) {}
                  if (!tctm) continue;
                  try {
                    var inv = tctm.inverse(), lp = new DOMPoint(x, y).matrixTransform(inv);
                    var sw = parseFloat(tcs.strokeWidth || '0') || 0, scx = Math.hypot(tctm.a, tctm.b) || 1;
                    if (t.isPointInFill(lp) || (tcs.stroke && tcs.stroke !== 'none' && sw > 0 && Number(tcs.strokeOpacity || 1) * effOp(t) > 0.16 && t.isPointInStroke(lp))) { hit = true; break; }
                  } catch (e3) {}
                }
                if (hit) return true;
              }
            }
            return false;
          }
          function elHitsRect(ur){
            if (!el.querySelectorAll) return false;
            var cand = (typeof el.isPointInFill === 'function' || el.tagName === 'image') ? [el] : [];
            cand = cand.concat(Array.from(el.querySelectorAll('path, ellipse, circle, polygon, rect, image')));
            for (var ci = 0; ci < cand.length; ci++) {
              var nd = cand[ci];
              var ncs = getComputedStyle(nd);
              if (ncs.display === 'none' || ncs.visibility === 'hidden') continue;
              if (nd.closest && nd.closest('defs')) continue;
              if (nodeCoversRect(nd, ur)) return true;
            }
            return false;
          }
          ['.hpbar', '#intentBadge', '.enemy-intent', '.pintent'].forEach(function(s){
            document.querySelectorAll(s).forEach(function(n){
              var cs = getComputedStyle(n);
              if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity || 1) < 0.05) return;
              var nr = n.getBoundingClientRect();
              if (nr.width > 0 && nr.height > 0 && window.__fxTest.overlap(r, nr) && elHitsRect(nr)) hits.push(s);
            });
          });
          document.querySelectorAll('#handArea > *').forEach(function(n){
            var cs = getComputedStyle(n);
            if (cs.display === 'none' || cs.visibility === 'hidden') return;
            var nr = n.getBoundingClientRect();
            if (nr.width > 0 && nr.height > 0 && window.__fxTest.overlap(r, nr) && elHitsRect(nr)) hits.push('hand');
          });
          return Array.from(new Set(hits));
        },
        makeTargetProxy: function(eEl){
          var r = eEl.getBoundingClientRect();
          var d = document.createElement('div');
          d.style.cssText = 'position:fixed;left:' + (r.left + r.width*0.4) + 'px;top:' + (r.top + r.height*0.35) + 'px;width:' + (r.width*0.2) + 'px;height:' + (r.height*0.3) + 'px;pointer-events:none;z-index:-1;';
          document.getElementById('stage').appendChild(d);
          return d;
        },
        cleanShotStage: function(){
          var ha = document.getElementById('handArea');
          if (ha) { try { ha.getAnimations({ subtree: true }).forEach(function(a){ a.cancel(); }); } catch(e){} }
          var st = document.getElementById('sxShotCss');
          if (!st) { st = document.createElement('style'); st.id = 'sxShotCss'; st.textContent = '#handArea * { transition: none !important; } #battleVsTitle, #v31Tip { display: none !important; opacity: 0 !important; }'; document.head.appendChild(st); }
          var vs = document.getElementById('battleVsTitle'); if (vs) { vs.style.setProperty('display', 'none', 'important'); vs.style.setProperty('opacity', '0', 'important'); }
          var tip = document.getElementById('v31Tip'); if (tip) tip.style.setProperty('display', 'none', 'important');
          var kids = Array.prototype.slice.call(document.querySelectorAll('#handArea > *'));
          document.querySelectorAll('.card-ghost, body > .card, #stage > .card').forEach(function(n){ n.remove(); });
          if (kids.length >= 3) {
            var rects = kids.map(function(k){ var c = k.querySelector('.card') || k; return c.getBoundingClientRect().top; });
            var tops = rects.slice().sort(function(a,b){ return a-b; });
            var med = tops[Math.floor(tops.length/2)];
            kids.forEach(function(k, idx){ if (rects[idx] < med - 20) k.style.setProperty('visibility', 'hidden', 'important'); });
          }
        },
        parkActorAnims: function(el, tMs, finishFlash){
          if (!el) return;
          el.getAnimations({ subtree: true }).forEach(function(a){
            try {
              var d = (a.effect && a.effect.getComputedTiming().duration) || 200;
              a.pause();
              a.currentTime = finishFlash ? d : Math.min(tMs, d);
            } catch(e){}
          });
        },
        parkFloats: function(t){
          document.querySelectorAll('.float-text, .ftext, #stage [class*="float"]').forEach(function(n){
            n.getAnimations().forEach(function(a){ try { a.pause(); a.currentTime = t; } catch(e){} });
          });
        },
        killScreenShake: function(){
          var g = document.getElementById('game');
          if (g) g.getAnimations().forEach(function(a){ try { a.cancel(); } catch(e){} });
        }
      };
      return true;
    })()`);

    /* ==================== 3. 五张主时钟骨架：蓄势藏刃 → 接触 resolve → 虹吸余波 ==================== */
    const skelRes = await evalJS(cdp, `(async function(){
      var S = window.SkillFX, SPEC = ${JSON.stringify(DRAIN_SPEC)}, wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
      var b = window.__battle;
      await window.__fxTest.prepBattle(['hound'], 5101);
      var pEl = document.getElementById('playerActor'), eEl = document.querySelector('#stage .actor.enemy');
      var ids = Object.keys(SPEC), out = {};
      function effOp(el){ var o = 1, n = el; while (n && n.nodeType === 1) { if (n.hasAttribute('opacity')) o *= Number(n.getAttribute('opacity')); n = n.parentNode; } return o; }

      for (var k = 0; k < ids.length; k++) {
        var id = ids[k], sp = SPEC[id];
        var px = window.__fxTest.makeTargetProxy(eEl), pr = px.getBoundingClientRect();
        var pcx = pr.left + pr.width / 2, pcy = pr.top + pr.height / 2, pR = pEl.getBoundingClientRect();
        window.__fxTest.resetClocks();
        var resolved = false, val = null;
        var p = S.playDrain({ id: id }, pEl, px, function(){ return true; }).then(function(v){ resolved = true; val = v; });
        var root = document.querySelector('[data-skill-fx="drain"]');
        var clocks = window.__fxClocks;
        if (!root || !clocks.length) { out[id] = { fail: 'missing root or clock' }; continue; }
        var main = clocks[0];
        var hitAt = Number(root.dataset.hitAt), windup = Number(root.dataset.windup), wakeMs = Number(root.dataset.dur);
        var r0 = {
          card: root.dataset.card === id, variant: root.dataset.variant === sp.variant, pal: root.dataset.palette === sp.pal,
          weight: root.dataset.weight === sp.weight, hitAtClock: hitAt === Math.round(main.duration) && hitAt > windup,
          strandsAttr: Number(root.dataset.strands) === sp.strands && root.querySelectorAll('.sx-drain-strand').length === sp.strands,
          wakeMs: wakeMs
        };
        /* 起势阶段 */
        main.paint(Math.max(1, Math.round(windup * 0.65)));
        var windupInfo = { stage: root.dataset.stage, uiHits: window.__fxTest.overlapsProtectedUI(root.querySelector('.sx-drain-windup')) };
        if (sp.variant === 'blade' || sp.variant === 'tide' || sp.variant === 'scythe') {
          var bg = root.querySelector('.sx-drain-blade');
          windupInfo.bladeHidden = bg.getAttribute('visibility') === 'hidden';
          windupInfo.strandsZero = Array.from(root.querySelectorAll('.sx-drain-strand')).every(function(s){ return Number(s.getAttribute('opacity')) === 0; });
        } else if (sp.variant === 'tendril') {
          windupInfo.tCount = root.querySelectorAll('.sx-drain-tendril').length === 3 && root.querySelectorAll('.sx-drain-tbud').length === 3;
        } else if (sp.variant === 'bloodmoon') {
          main.paint(Math.round(hitAt * 0.7));
          var md = root.querySelector('.sx-moon-disc');
          windupInfo.moonVis = Number(root.querySelector('.sx-drain-moon').getAttribute('opacity')) > 0.4;
          windupInfo.moonNoUI = window.__fxTest.overlapsProtectedUI(md).length === 0;
          var mXv = Number(root.querySelector('.sx-drain-moon').getAttribute('transform').match(/translate\\(([-\\d.]+)/)[1]); windupInfo.moonAboveCenter = mXv > pR.right - 20 && mXv < pr.left - 80;
        }
        var resBefore = resolved;
        /* 触达帧 */
        main.paint(hitAt);
        var contact = { resolvedNotYet: !resolved, dataStage: root.dataset.stage };
        if (sp.variant === 'blade' || sp.variant === 'tide' || sp.variant === 'scythe') {
          var core = root.querySelector('.sx-dr-core'), wht = root.querySelector('.sx-dr-white');
          contact.bladeVis = root.querySelector('.sx-drain-blade').getAttribute('visibility') === 'visible';
          contact.bladeUiHits = window.__fxTest.overlapsProtectedUI(root.querySelector('.sx-dr-outer')).concat(window.__fxTest.overlapsProtectedUI(root.querySelector('.sx-dr-mid')), window.__fxTest.overlapsProtectedUI(root.querySelector('.sx-dr-crim')), window.__fxTest.overlapsProtectedUI(root.querySelector('.sx-dr-glow')));
          contact.coreClosed = (core.getAttribute('d') || '').slice(-1) === 'Z' && (core.getAttribute('d') || '').length > 40;
          contact.whiteClosed = (wht.getAttribute('d') || '').slice(-1) === 'Z';
          contact.spineOk = sp.variant === 'scythe'
            ? (!!root.querySelector('.sx-scythe-spine') && (root.querySelector('.sx-scythe-spine').getAttribute('d') || '').split('L').length >= 12)
            : (!root.querySelector('.sx-scythe-spine'));
        } else if (sp.variant === 'tendril') {
          /* 触苞必须已伸达敌方胸口附近 */
          var buds = Array.from(root.querySelectorAll('.sx-drain-tbud'));
          contact.budsNearEnemy = buds.length === 3 && buds.every(function(bd){
            var cx = Number(bd.getAttribute('cx')), cy = Number(bd.getAttribute('cy'));
            return Math.hypot(cx - pcx, cy - pcy) < 95 && Number(bd.getAttribute('opacity')) > 0.8;
          });
          contact.tendrilD = Array.from(root.querySelectorAll('.sx-drain-tendril')).every(function(t){ return (t.getAttribute('d') || '').slice(-1) === 'Z'; });
        } else if (sp.variant === 'bloodmoon') {
          var beam = root.querySelector('.sx-drain-moonbeam');
          contact.beamOnTarget = Number(beam.getAttribute('opacity')) > 0.6 && (beam.getAttribute('d') || '').length > 30;
          contact.moonFull = Number(root.querySelector('.sx-drain-moon').getAttribute('data-mr')) >= 100;
        }

        /* 完成主时钟 → 立即 resolve，交还 battle.js 结算；虹吸余波非阻塞继续 */
        main.finished = true; main.done(true);
        await wait(0);
        var wake = window.__fxClocks[window.__fxClocks.length - 1];
        var resOk = { resolved: resolved && val === true, dataResolved: root.getAttribute('data-resolved') === '1', wakeAdded: wake && wake !== main && wake.duration === wakeMs };

        /* 虹吸高峰 wAge=250 */
        wake.paint(250);
        var strands = Array.from(root.querySelectorAll('.sx-drain-strand'));
        var fAttr = strands[0].getAttribute('fill') || '', strandGId = fAttr.slice(fAttr.indexOf('#') + 1, fAttr.indexOf(')'));
        var strandG = document.getElementById(strandGId);
        var stops = strandG ? Array.from(strandG.querySelectorAll('stop')) : [];
        var gx1 = strandG ? Number(strandG.getAttribute('x1')) : 0, gx2 = strandG ? Number(strandG.getAttribute('x2')) : 0;
        var siphon = {
          strandsVis: strands.filter(function(s){ return effOp(s) > 0.35 && (s.getAttribute('d') || '').slice(-1) === 'Z'; }).length >= sp.strands,
          beadsVis: Array.from(root.querySelectorAll('.sx-drain-bead')).filter(function(x){ return Number(x.getAttribute('opacity')) > 0.15; }).length >= sp.strands,
          orbsVis: Array.from(root.querySelectorAll('.sx-drain-orb')).filter(function(x){ return Number(x.getAttribute('opacity')) > 0.5; }).length >= 2,
          tailsVis: Array.from(root.querySelectorAll('.sx-drain-orb-tail')).filter(function(x){ return Number(x.getAttribute('opacity')) > 0.5 && (x.getAttribute('d') || '').slice(-1) === 'Z'; }).length >= 2,
          gradDirEnemyToPlayer: false,
          gradGeom: { gx1: gx1, gx2: gx2, pcx: pcx },
          gradStopsOk: stops.length === 5 && Number(stops[0].getAttribute('stop-opacity')) === 0 && Number(stops[4].getAttribute('stop-opacity')) === 1
        };
        /* 修正几何判断：x1 在敌端（靠 pcx 近），x2 在玩家端（远离 pcx，靠骑士） */
        siphon.gradDirEnemyToPlayer = !!strandG && Math.abs(gx1 - pcx) < 8 && gx2 < gx1 - 200;

        /* 彗核从敌向玩家推进：比较 wAge=110 与 wAge=250 时 0 号彗核 cx（110 时尚未飞出太远） */
        var orb0 = root.querySelectorAll('.sx-drain-orb')[0];
        wake.paint(110); var ox110 = Number(orb0.getAttribute('cx'));
        wake.paint(250); var ox250 = Number(orb0.getAttribute('cx'));
        siphon.orbMovesTowardPlayer = ox250 < ox110 - 90;

        var hg = root.querySelector('.sx-drain-heal-g');
        var hTrans = hg.getAttribute('transform').match(/translate\\(([-\\d.]+)\\s+([-\\d.]+)\\)/);
        siphon.healGlowOnKnight = Number(hg.getAttribute('opacity')) > 0.12 && !!hTrans && Number(hTrans[1]) > pR.left - 30 && Number(hTrans[1]) < pR.right + 30 && Math.abs(Number(hTrans[2]) - (pR.top + pR.height * 0.5)) < 110;

        if (sp.moon || id === 'xueyan') {
          wake.paint(700);
          siphon.meteors = Array.from(root.querySelectorAll('.sx-drain-meteors path')).filter(function(m){ return Number(m.getAttribute('opacity')) > 0.08 && (m.getAttribute('d') || '').length > 5; }).length >= 10;
          siphon.meteorConverge = Array.from(root.querySelectorAll('.sx-drain-meteor-head-g circle')).filter(function(h){ return Number(h.getAttribute('opacity')) > 0.08; }).every(function(h){ return Number(h.getAttribute('cx')) < pcx + 80 && Number(h.getAttribute('cy')) < pcy + 85; });
          siphon.moonStillThere = Number(root.querySelector('.sx-drain-moon').getAttribute('opacity')) > 0.2;
        }

        window.__fxTest.cleanAllClocks();
        await wait(10);
        var cleaned = !root.isConnected && document.querySelectorAll('[data-skill-fx="drain"]').length === 0;
        out[id] = { r0: r0, windupInfo: windupInfo, contact: contact, resOk: resOk, siphon: siphon, cleaned: cleaned,
          pass: Object.keys(r0).every(function(k){ return k === 'wakeMs' ? r0.wakeMs >= 800 : r0[k]; }) &&
            windupInfo.uiHits.length === 0 &&
            (sp.variant === 'tendril' ? (windupInfo.tCount) : (sp.variant === 'bloodmoon' ? (windupInfo.moonVis && windupInfo.moonNoUI && windupInfo.moonAboveCenter) : (windupInfo.bladeHidden && windupInfo.strandsZero))) &&
            contact.resolvedNotYet &&
            (sp.variant === 'tendril' ? (contact.budsNearEnemy && contact.tendrilD) : (sp.variant === 'bloodmoon' ? (contact.beamOnTarget && contact.moonFull) : (contact.bladeVis && contact.coreClosed && contact.whiteClosed && contact.spineOk && contact.bladeUiHits.length === 0))) &&
            resOk.resolved && resOk.dataResolved && resOk.wakeAdded &&
            siphon.strandsVis && siphon.beadsVis && siphon.orbsVis && siphon.tailsVis && siphon.gradDirEnemyToPlayer && siphon.gradStopsOk && siphon.orbMovesTowardPlayer && siphon.healGlowOnKnight &&
            (id === 'xueyan' ? (siphon.meteors && siphon.meteorConverge && siphon.moonStillThere) : true) && cleaned };
        window.__fxTest.resetClocks();
      }
      return out;
    })()`);
    {
      const bad = DRAIN_IDS.filter((id) => !(skelRes[id] && skelRes[id].pass));
      ok('五张汲取骨架：蓄势藏刃/触达签名/主时钟接触 resolve/虹吸方向与彗核回流/归体暖光/血月流星/自清理',
        bad.length === 0, bad.map((id) => ({ id, detail: skelRes[id] })));
    }

    /* ==================== 4. 创口命中层 impactDrainWound：图集、血滴重力、魂焰、衰减与单时钟自清理 ==================== */
    const impRes = await evalJS(cdp, `(async function(){
      var S = window.SkillFX, SPEC = ${JSON.stringify(DRAIN_SPEC)}, wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
      await window.__fxTest.prepBattle(['hound'], 5202);
      var eEl = document.querySelector('#stage .actor.enemy'), ids = Object.keys(SPEC), out = {};
      function effOp(el){ var o = 1, n = el; while (n && n.nodeType === 1) { if (n.hasAttribute('opacity')) o *= Number(n.getAttribute('opacity')); n = n.parentNode; } return o; }
      function firstM(d){ var m = String(d || '').match(/^M(-?[\\d.]+),/); return m ? Math.abs(Number(m[1])) : 0; }

      for (var k = 0; k < ids.length; k++) {
        var id = ids[k], sp = SPEC[id];
        var px = window.__fxTest.makeTargetProxy(eEl);
        window.__fxTest.resetClocks();
        var n0 = window.__fxClocks.length;
        var p = S.playImpact({ id: id }, px, { index: 0, tier: 'light' }, function(){ return true; });
        var root = document.querySelector('[data-skill-fx="drain-impact"]');
        var clock = window.__fxClocks[window.__fxClocks.length - 1];
        if (!root || !clock) { out[id] = { fail: 'no drain-impact' }; continue; }
        clock.paint(88);
        var wound = root.querySelector('.sx-drain-wound'), wcore = root.querySelector('.sx-drain-wound-core');
        var drops = Array.from(root.querySelectorAll('.sx-drain-drops path'));
        var info = {
          singleClock: window.__fxClocks.length - n0 === 1 && clock.duration === 760,
          atlas: (root.querySelector('.sx-atlas') || {}).getAttribute ? root.querySelector('.sx-atlas').getAttribute('data-atlas') : '',
          dropsAttr: Number(root.dataset.drops) === sp.drops && drops.length === sp.drops,
          dropsVis: drops.filter(function(d){ return effOp(d) > 0.15 && (d.getAttribute('d') || '').indexOf('Q2.5') >= 0; }).length >= Math.ceil(sp.drops * 0.4),
          woundOp: effOp(wound) > 0.5 && effOp(wcore) > 0.4 && (wound.getAttribute('d') || '').slice(-1) === 'Z',
          woundHalfLen0: firstM(wound.getAttribute('d')),
          poolOp: effOp(root.querySelector('.sx-drain-gpool')) > 0.3,
          stainOp: effOp(root.querySelector('.sx-drain-stain')) > 0.2,
          uiHits: window.__fxTest.overlapsProtectedUI(wound),
          soulWisps: root.querySelectorAll('.sx-drain-wisp-g path').length
        };
        /* index:1 轻量创口更小 */
        window.__fxTest.cleanAllClocks();
        var px2 = window.__fxTest.makeTargetProxy(eEl);
        window.__fxTest.resetClocks();
        S.playImpact({ id: id }, px2, { index: 1 }, function(){ return true; });
        var r1 = Array.from(document.querySelectorAll('[data-skill-fx="drain-impact"]')).pop();
        var c1 = window.__fxClocks[window.__fxClocks.length - 1];
        c1.paint(88);
        var hw1 = firstM(r1.querySelector('.sx-drain-wound').getAttribute('d'));
        info.echoSmaller = hw1 > 0 && hw1 < info.woundHalfLen0 * 0.92;
        info.atlasOk = sp.soul ? (info.atlas === 'soul' && info.soulWisps === 5) : (info.atlas === 'blood' && info.soulWisps === 0);
        /* 检查第一次创口（若已被 cleanAllClocks 移除则重新验证魂焰独立） */
        window.__fxTest.cleanAllClocks();
        var px3 = window.__fxTest.makeTargetProxy(eEl);
        window.__fxTest.resetClocks();
        S.playImpact({ id: id }, px3, { index: 0 }, function(){ return true; });
        var r2 = document.querySelector('[data-skill-fx="drain-impact"]'), c2 = window.__fxClocks[window.__fxClocks.length - 1];
        c2.paint(90);
        info.soulWispsVis = sp.soul ? Array.from(r2.querySelectorAll('.sx-drain-wisp-g path')).filter(function(w){ return effOp(w) > 0.15 && (w.getAttribute('d') || '').length > 20; }).length >= 4 : true;
        c2.finished = true; c2.done(true);
        await p;
        window.__fxTest.cleanAllClocks();
        info.cleaned = document.querySelectorAll('[data-skill-fx="drain-impact"]').length === 0;
        info.pass = info.singleClock && info.atlasOk && info.dropsAttr && info.dropsVis && info.woundOp && info.poolOp && info.stainOp && info.uiHits.length === 0 && info.echoSmaller && info.soulWispsVis && info.cleaned;
        out[id] = info;
      }
      return out;
    })()`);
    {
      const bad = DRAIN_IDS.filter((id) => !(impRes[id] && impRes[id].pass));
      ok('创口命中层：魂系冷烟图集+魂焰丝带、血系血雾图集+泪滴血滴重力弹跳、暗血池/污迹、echo 创口缩小、不遮 UI 自清理',
        bad.length === 0, bad.map((id) => ({ id, detail: impRes[id] })));
    }

    /* ==================== 5. 多段 echo：汲取 drain-echo 与斩击 slash-echo 分流 ==================== */
    const echoRes = await evalJS(cdp, `(async function(){
      var S = window.SkillFX, wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
      await window.__fxTest.prepBattle(['hound', 'hound'], 5303);
      var foes = Array.from(document.querySelectorAll('#stage .actor.enemy')).filter(function(e){ return e.offsetParent !== null || getComputedStyle(e).position === 'fixed'; });
      var e1 = foes[0], e2 = foes[1] || foes[0];
      window.__fxTest.resetClocks();
      var p1 = S.playEcho({ id: 'shixue' }, [e1, e2], function(){ return true; });
      var r1 = document.querySelector('[data-variant="drain-echo"]'), c1 = window.__fxClocks[0];
      if (!r1 || !c1) return { fail: 'no drain-echo' };
      c1.paint(140);
      var core = r1.querySelector('.sx-echo-blade-core'), wht = r1.querySelector('.sx-echo-white');
      var sip = Array.from(r1.querySelectorAll('.sx-echo-siphon')).filter(function(s){ return Number(s.getAttribute('opacity')) > 0.1 && (s.getAttribute('d') || '').slice(-1) === 'Z'; }).length;
      var bds = Array.from(r1.querySelectorAll('.sx-echo-bead')).filter(function(s){ return Number(s.getAttribute('opacity')) > 0.05; }).length;
      var drainEcho = { dur: c1.duration, count: r1.dataset.count, targets: r1.querySelectorAll('.sx-echo-target').length,
        coreD: (core.getAttribute('d') || '').slice(-1) === 'Z', whiteD: (wht.getAttribute('d') || '').length > 20, sip: sip, bds: bds };
      c1.finished = true; c1.done(true);
      await p1;
      var drainCleaned = !r1.isConnected;

      window.__fxTest.resetClocks();
      var p2 = S.playEcho({ id: 'liekong' }, e1, function(){ return true; });
      var r2 = document.querySelector('[data-variant="slash-echo"]'), c2 = window.__fxClocks[0];
      var slashEchoOk = !!r2 && c2.duration === 420;
      if (c2) { c2.finished = true; c2.done(true); }
      await p2;
      window.__fxTest.cleanAllClocks();
      return { drainEcho: drainEcho, drainCleaned: drainCleaned, slashEchoOk: slashEchoOk,
        pass: drainEcho.dur === 540 && drainEcho.count === '2' && drainEcho.targets === 2 && drainEcho.coreD && drainEcho.whiteD && drainEcho.sip >= 3 && drainEcho.bds >= 4 && drainCleaned && slashEchoOk };
    })()`);
    ok('多段 echo：汲取第二段生成双目标 drain-echo（刀带+白芯+虹吸丝带+血珠），斩击仍走 slash-echo 且自清理',
      !!(echoRes && echoRes.pass), echoRes);

    /* ==================== 6. 真实 b.playCard 5 张：接触前 0 扣血、按生命伤害回血、多段双扣血双回血、不遮 UI、自清理 ==================== */
    const playRes = [];
    for (const id of DRAIN_IDS) {
      const spCfg = ({ shihun: { hits: 1, drain: 0.4, name: '噬魂之触' }, xueyin: { hits: 1, drain: 0.5, name: '血饮之刃' }, shixue: { hits: 2, drain: 0.5, name: '噬血狂潮' }, xuelian: { hits: 2, drain: 0.5, name: '血镰' }, xueyan: { hits: 2, drain: 0.5, name: '血月盛宴' } })[id];
      
      const row = await evalJS(cdp, `(async function(){
        var id = ${JSON.stringify(id)}, hits = ${spCfg.hits}, ratio = ${spCfg.drain}, wakeMsExpect = 0;
        var b = window.__battle, wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
        window.__fxTest.resetClocks();
        await window.__fxTest.prepBattle(['hound'], 5400 + hits * 11 + Math.round(ratio * 10));
        window.__fxTest.resetClocks();
        var es = b.getBattleEnemies();
        es[0].hp = 200; es[0].maxHp = 200; es[0].block = 0;
        if (es[0].status) { es[0].status.strength = 0; es[0].status.vulnerable = 0; }
        b.setState({ enemies: es, energy: 9, turnNo: (b.getState().turnNo || 1) + 1 });
        b.setState({ hand: [{ uid: 'd0', id: id }, { uid: 'd1', id: 'heiyao' }, { uid: 'd2', id: 'fenxin' }] });
        var st = b.getState();
        var maxHp = st.player.maxHp, pHp0 = Math.max(10, maxHp - 30);
        b.setState({ player: Object.assign({}, st.player, { hp: pHp0, block: 0, status: Object.assign({}, st.player.status, { strength: 0 }) }) });
        await wait(30);
        var eHp0 = window.__fxTest.liveSumHp();
        window.__playDone = false; window.__playErr = null;
        b.playCard(0).then(function(){ window.__playDone = true; }, function(e){ window.__playErr = String(e); window.__playDone = true; });

        for (var i = 0; i < 200 && (!window.__fxClocks.length || !document.querySelector('[data-skill-fx="drain"]')); i++) await wait(8);
        var root = document.querySelector('[data-skill-fx="drain"]'), main = window.__fxClocks[0];
        if (!root || !main) { window.__fxTest.cleanAllClocks(); return { id: id, fail: 'no main drain' }; }
        wakeMsExpect = Number(root.dataset.dur);

        /* 接触前（含蓄势与挥至 92%）绝不扣血、不回血 */
        main.paint(Math.round(Number(root.dataset.windup) * 0.7));
        main.paint(Math.round(main.duration * 0.92));
        var preDmgZero = window.__fxTest.liveSumHp() === eHp0 && b.getState().player.hp === pHp0;
        var preRuneOv = window.__fxTest.overlapsProtectedUI(root.querySelector('.sx-drain-windup'));

        /* 主时钟到点交还结算 */
        main.finished = true; main.done(true);
        await wait(0);
        var wake = window.__fxClocks.find(function(c){ return c !== main && c.duration === wakeMsExpect && !c.finished; });
        var hpSteps = [], healSteps = [], lastE = eHp0, lastP = pHp0, echoSeen = false, moonUiHit = false, impUiHit = [], strandUiHit = [], sampledWake = false, imp1Painted = false;

        for (var t = 0; t < 380; t++) {
          var nowE = window.__fxTest.liveSumHp(), nowP = b.getState().player.hp;
          if (nowE < lastE) { hpSteps.push(+(lastE - nowE).toFixed(2)); lastE = nowE; }
          if (nowP > lastP) { healSteps.push(nowP - lastP); lastP = nowP; }
          if (document.querySelector('[data-variant="drain-echo"]')) echoSeen = true;

          var impEl = document.querySelector('[data-skill-fx="drain-impact"]');
          if (impEl && !imp1Painted) {
            var impC = window.__fxClocks.find(function(c){ return c !== main && c !== wake && c.duration === 760 && !c.finished; });
            if (impC) { impC.paint(85); imp1Painted = true; }
            if (root.querySelector('.sx-drain-moon')) { wake && wake.paint(120); }
            var wnd = document.querySelector('.sx-drain-wound');
            if (wnd) impUiHit = window.__fxTest.overlapsProtectedUI(wnd);
            var md = document.querySelector('.sx-moon-disc');
            if (md) moonUiHit = window.__fxTest.overlapsProtectedUI(md).length > 0;
          }
          if (wake && !sampledWake && t > 12) {
            wake.paint(240);
            strandUiHit = window.__fxTest.overlapsProtectedUI(root.querySelector('.sx-drain-strand'));
            sampledWake = true;
          }
          if (window.__playDone) { await wait(20); var eEnd = window.__fxTest.liveSumHp(), pEnd = b.getState().player.hp; if (eEnd < lastE) { hpSteps.push(+(lastE - eEnd).toFixed(2)); lastE = eEnd; } if (pEnd > lastP) { healSteps.push(pEnd - lastP); lastP = pEnd; } break; }
          await wait(8);
        }
        for (var t2 = 0; t2 < 100; t2++) {
          (window.__fxClocks || []).forEach(function(r){ if (!r.finished) { r.finished = true; try { r.done(true); } catch(e){} } });
          if (window.__playDone) break;
          await wait(25);
        }
        window.__fxTest.cleanAllClocks();
        await wait(30);
        var pFinal = b.getState().player.hp, eLoss = eHp0 - window.__fxTest.liveSumHp();
        var cleanAfter = document.querySelectorAll('#projectileFxSvg .skill-fx, [data-skill-fx$="-impact"]').length === 0;
        var totalHeal = healSteps.reduce(function(a, b){ return a + b; }, 0);
        var expectedHits = hits;
        return { id: id, preDmgZero: preDmgZero, preRuneHits: preRuneOv.length, hpDrops: hpSteps.length, hpSteps: hpSteps,
          healSteps: healSteps.length, totalHeal: totalHeal, playerGain: pFinal - pHp0, maxHp: maxHp, pFinal: pFinal, eLoss: +eLoss.toFixed(2),
          echoSeen: echoSeen, impUiHit: impUiHit, strandUiHit: strandUiHit, moonUiHit: moonUiHit,
          playDone: window.__playDone, playErr: window.__playErr, cleanAfter: cleanAfter,
          pass: preDmgZero && preRuneOv.length === 0 && hpSteps.length === expectedHits && healSteps.length === expectedHits &&
            eLoss > 0 && (pFinal - pHp0) > 0 && totalHeal <= Math.ceil(eLoss * ratio) + 1 && pFinal <= maxHp &&
            echoSeen === (expectedHits > 1) && impUiHit.length === 0 && strandUiHit.length === 0 && !moonUiHit &&
            window.__playDone && !window.__playErr && cleanAfter };
      })()`);
      playRes.push(row);
      ok(`真实出牌 ${spCfg.name}（${id}）：接触前零伤害、${spCfg.hits} 段扣血与 ${spCfg.hits} 次回血、不遮 UI、自清理`, !!row.pass, row);
    }

    /* ==================== 7. 回血不超上限 & 降级（双敌定位 / off / lite / flash=false） ==================== */
    const capRes = await evalJS(cdp, `(async function(){
      var b = window.__battle, wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
      window.__fxTest.resetClocks();
      await window.__fxTest.prepBattle(['hound'], 5505);
      window.__fxTest.resetClocks();
      var es = b.getBattleEnemies(); es[0].hp = 200; es[0].maxHp = 200; es[0].block = 0; b.setState({ enemies: es, energy: 9 });
      var st = b.getState(), mhp = st.player.maxHp;
      b.setState({ player: Object.assign({}, st.player, { hp: mhp - 1, block: 0 }), hand: [{ uid: 'c0', id: 'xueyan' }] });
      window.__playDone = false;
      b.playCard(0).then(function(){ window.__playDone = true; }, function(){ window.__playDone = true; });
      for (var i = 0; i < 200 && !window.__fxClocks.length; i++) await wait(8);
      var m = window.__fxClocks[0]; if (m) { m.finished = true; m.done(true); }
      for (var t = 0; t < 100; t++) {
        (window.__fxClocks || []).forEach(function(r){ if (!r.finished) { r.finished = true; try { r.done(true); } catch(e){} } });
        if (window.__playDone) break;
        await wait(25);
      }
      window.__fxTest.cleanAllClocks();
      var hpAfter = b.getState().player.hp;
      return { mhp: mhp, hpAfter: hpAfter, capped: hpAfter === mhp };
    })()`);
    ok('生命回复上限：玩家差 1 点满血时打出多段血月盛宴，血量精确停在 maxHp 不超上限', capRes && capRes.capped, capRes);

    const degRes = await evalJS(cdp, `(async function(){
      var S = window.SkillFX, b = window.__battle, wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
      window.__fxTest.resetClocks();
      await window.__fxTest.prepBattle(['hound', 'hound'], 5606);
      window.__fxTest.resetClocks();
      var foes = Array.from(document.querySelectorAll('#stage .actor.enemy'));
      var e1 = foes[0], e2 = foes[1], pEl = document.getElementById('playerActor');
      var r1 = e1.getBoundingClientRect(), r2 = e2.getBoundingClientRect();
      var e1x = r1.left + r1.width / 2, e2x = r2.left + r2.width / 2;

      /* 双敌第二目标：血饮刀光末端须在第二敌一侧 */
      var px2 = window.__fxTest.makeTargetProxy(e2);
      window.__fxTest.resetClocks();
      var pA = S.playDrain({ id: 'xueyin' }, pEl, px2, function(){ return true; });
      var rootA = document.querySelector('[data-skill-fx="drain"]'), mA = window.__fxClocks[0];
      mA.paint(Number(rootA.dataset.hitAt));
      var dCore = rootA.querySelector('.sx-dr-core').getAttribute('d') || '';
      var xs = dCore.match(/-?\\d+(?:\\.\\d+)?/g).map(Number).filter(function(_, i){ return i % 2 === 0; });
      var midX = xs.reduce(function(a, b){ return a + b; }, 0) / xs.length;
      mA.finished = true; mA.done(true); await wait(0);
      window.__fxTest.cleanAllClocks();
      var twoEnemyOk = midX > e1x + 150;

      /* anim=off：不生成任何节点并 resolve false */
      b.setAnim('off'); try { window.animLevel = 'off'; } catch(e){}
      window.__fxTest.resetClocks();
      var offVal = await S.playDrain({ id: 'xueyin' }, pEl, px2, function(){ return true; });
      var offZero = offVal === false && document.querySelectorAll('[data-skill-fx="drain"]').length === 0;
      b.setAnim('full'); try { window.animLevel = 'full'; } catch(e){}

      /* lite：data-lite、丝带减半、刀带仍闭合、主时钟时长缩短 */
      window.__fxTest.resetClocks();
      var pxN = window.__fxTest.makeTargetProxy(e2);
      S.playDrain({ id: 'shixue' }, pEl, pxN, function(){ return true; });
      var mNorm = window.__fxClocks[window.__fxClocks.length - 1].duration;
      var wNormMs = Number(document.querySelector('[data-skill-fx="drain"]').dataset.dur), orbsNorm = document.querySelectorAll('[data-skill-fx="drain"] .sx-drain-orb').length;
      window.__fxTest.cleanAllClocks(); window.__fxTest.resetClocks();
      var pL = S.playDrain({ id: 'shixue' }, pEl, pxN, { lite: true, allowed: function(){ return true; } });
      var rootL = document.querySelector('[data-skill-fx="drain"]'), mL = window.__fxClocks[window.__fxClocks.length - 1];
      var liteHit = Number(rootL.dataset.hitAt);
      mL.paint(liteHit);
      var liteCore = rootL.querySelector('.sx-dr-core');
      mL.finished = true; mL.done(true); await wait(0);
      var wL = window.__fxClocks[window.__fxClocks.length - 1]; wL.paint(200);
      var liteInfo = { attr: rootL.getAttribute('data-lite'), strands: rootL.querySelectorAll('.sx-drain-strand').length,
        orbs: rootL.querySelectorAll('.sx-drain-orb').length, wakeShorter: Number(rootL.dataset.dur) < wNormMs, wNormMs: wNormMs, wLiteMs: Number(rootL.dataset.dur),
        orbsNorm: orbsNorm, closed: (liteCore.getAttribute('d') || '').slice(-1) === 'Z' };
      window.__fxTest.cleanAllClocks(); await pL;

      /* flash=false：根节点挂 is-muted */
      window.V26.setFxFlag('flash', false);
      window.__fxTest.resetClocks();
      var pxF = window.__fxTest.makeTargetProxy(e2);
      S.playDrain({ id: 'xueyin' }, pEl, pxF, function(){ return true; });
      var rootF = document.querySelector('[data-skill-fx="drain"]');
      var mutedOk = rootF && rootF.classList.contains('is-muted');
      window.__fxTest.cleanAllClocks();
      window.V26.setFxFlag('flash', true);

      return { twoEnemyOk: twoEnemyOk, midX: midX, e1x: e1x, offZero: offZero, liteInfo: liteInfo, mutedOk: mutedOk,
        pass: twoEnemyOk && offZero && liteInfo.attr === '1' && liteInfo.strands === 3 && liteInfo.orbs < liteInfo.orbsNorm && liteInfo.wakeShorter && liteInfo.closed && mutedOk };
    })()`);
    ok('降级与定位：双敌锁定第二敌、anim=off 返回 false 零节点、lite 丝带减半缩短且刀带闭合、flash=false 挂 is-muted',
      !!(degRes && degRes.pass), degRes);

    /* ==================== 8. 誓火长枪样板 lance 回归（不生成刀带，走聚势→缠火长枪→贯穿爆发） ==================== */
    const lanceRes = await evalJS(cdp, `(async function(){
      var b = window.__battle, wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
      window.__fxTest.resetClocks();
      await window.__fxTest.prepBattle(['hound'], 5707);
      window.__fxTest.resetClocks();
      var es = b.getBattleEnemies(); es[0].hp = 90; es[0].maxHp = 90; es[0].block = 0;
      b.setState({ enemies: es, energy: 9, hand: [{ uid: 'l0', id: 'shihuo_qiang' }, { uid: 'l1', id: 'heiyao' }] });
      await wait(20);
      var hp0 = window.__fxTest.liveSumHp();
      window.__playDone = false; window.__playErr = null;
      b.playCard(0).then(function(){ window.__playDone = true; }, function(e){ window.__playErr = String(e); window.__playDone = true; });
      for (var i = 0; i < 200 && !window.__fxClocks.length; i++) await wait(8);
      var r = document.querySelector('[data-skill-fx="lance"], .skill-fx-lance');
      if (!r) r = document.querySelector('#projectileFxSvg .skill-fx');
      var m = window.__fxClocks[0];
      var beforeHit = window.__fxTest.liveSumHp();
      if (m) { m.finished = true; m.done(true); }
      for (var t = 0; t < 140; t++) {
        if (window.__fxTest.liveSumHp() < hp0) break;
        await wait(10);
      }
      var dropped = window.__fxTest.liveSumHp() < hp0;
      for (var t2 = 0; t2 < 80; t2++) {
        (window.__fxClocks || []).forEach(function(c){ if (!c.finished) { c.finished = true; try { c.done(true); } catch(e){} } });
        if (window.__playDone) break;
        await wait(25);
      }
      window.__fxTest.cleanAllClocks();
      await wait(40);
      return { hasLanceRoot: !!r, dmgBeforeContactZero: beforeHit === hp0, dropped: dropped, playDone: window.__playDone,
        clean: document.querySelectorAll('#projectileFxSvg .skill-fx, [data-skill-fx$="-impact"]').length === 0,
        pass: !!r && beforeHit === hp0 && dropped && window.__playDone && !window.__playErr && document.querySelectorAll('#projectileFxSvg .skill-fx, [data-skill-fx$="-impact"]').length === 0 };
    })()`);
    ok('样板回归：誓火长枪聚势接触前不扣血、触达扣血并自清理（批次 A 改动未伤样板）', !!(lanceRes && lanceRes.pass), lanceRes);

    /* ==================== 9. --shots：5 张汲取四联分镜 + 命中主预览（A18–A22） ==================== */
    if (WANT_SHOTS) {
      const shotSpecs = [
        { id: 'shihun', name: '噬魂之触', tag: '幽青魂触', f1: (s) => Math.round(s.windup + 52), f4w: 250,
          subs: ['① 探魂：三条幽青魂触自掌间蜿蜒探出 · 触苞泛起魂光', '② 触魂：魂触完全贯入敌胸 · 三枚噬魂触苞吸附胸腹抽离生命', '③ 噬魂：冷烟魂雾图集与魂焰丝带自创口腾起 · 同帧扣血反哺骑士', '④ 归魂：五道幽青虹吸丝带与魂珠回流 · 精魂彗核加速归入骑士胸口'] },
        { id: 'xueyin', name: '血饮之刃', tag: '绯血饮刃', f1: (s) => Math.round(s.windup * 0.66), f4w: 250,
          subs: ['① 蓄势：血光沿剑脊汇聚 · 手侧绯红符印轻旋聚气', '② 挥斩：七层绯红新月斜切拉满过胸 · 亮白刃芯贯入骨肉', '③ 饮血：切口绽开血雾体积喷薄 · 泪滴形血珠抛物飞溅贴地弹跳', '④ 反哺：三道虹吸血丝牵引血珠回流 · 精血彗核携暖光归入骑士胸口'] },
        { id: 'shixue', name: '噬血狂潮', tag: '双段血潮', f1: (s) => Math.round(s.windup * 0.66), f4w: 250,
          subs: ['① 潮起：宽刃血潮蓄势压低 · 手侧血色潮纹收束怒潮', '② 掀潮：浅弧宽幅血色潮刃横推 · 宽幅刀身吞没胸腹', '③ 血浪：重潮劈开浓稠血雾巨浪 · 二十颗血滴弹跳暗血池漫开', '④ 狂潮回吸：五道粗粝血潮虹吸与密集血珠倒卷入体 · 第二段狂潮紧随跟斩'] },
        { id: 'xuelian', name: '血镰', tag: '弯镰双割', f1: (s) => Math.round(s.windup * 0.66), f4w: 250,
          subs: ['① 磨镰：高曲率镰意在手侧凝成血色弯月符印', '② 挥镰：大曲率血镰钩斩 · 镰脊亮金虚线沿外弧游走', '③ 镰落：深弯切口撕开血雾 · 血珠沿镰刃切向四散溅落', '④ 收镰：镰影散尽后四道虹吸血丝接续抽魂 · 六枚精血彗核反哺己身'] },
        { id: 'xueyan', name: '血月盛宴', tag: '血月流星', f1: (s) => Math.round(s.hitAt * 0.62), f4w: 700,
          subs: ['① 悬月：血色魔月于拱顶夜空睁开 · 月光血瀑自月轮倾泻', '② 血瀑：月光血瀑贯入敌胸 · 满轮血月高悬舞台中上方不遮 UI', '③ 开宴：血瀑触胸引爆体积血雾与血滴 · 敌人强闪扣血骑士回血', '④ 月陨：血月碎裂化作血色流星坠击 · 六道虹吸月华与归体暖光同场'] }
      ];

      for (let si = 0; si < shotSpecs.length; si++) {
        const spec = shotSpecs[si];
        const code = 'A' + (18 + si);
        const stage = await evalJS(cdp, `(async function(){
          var b = window.__battle, wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
          window.__fxTest.resetClocks();
          await window.__fxTest.prepBattle(['hound'], 8800 + ${si});
          window.__fxTest.resetClocks();
          var hand = [{ uid: 'h0', id: 'heiyao' }, { uid: 'h1', id: 'shihuo_qiang' }, { uid: 'h2', id: ${JSON.stringify(spec.id)} }, { uid: 'h3', id: 'yujin' }, { uid: 'h4', id: 'fenxin' }];
          var esB = b.getBattleEnemies(); esB[0].hp = 60; esB[0].block = 0;
          var st0 = b.getState();
          b.setState({ hand: hand, energy: 9, turnNo: (st0.turnNo || 1) + 1, enemies: esB });
          b.setState({ player: Object.assign({}, b.getState().player, { hp: b.getState().player.maxHp - 24, block: 0 }) });
          await wait(40);
          document.querySelectorAll('.float-text, .ftext, #stage [class*="float"], .card-ghost').forEach(function(n){ n.remove(); });
          window.__fxTest.parkActorAnims(document.getElementById('playerActor'), 0, true);
          window.__fxTest.cleanShotStage();
          window.__playDone = false;
          b.playCard(2).then(function(){ window.__playDone = true; }, function(){ window.__playDone = true; });
          for (var i = 0; i < 200 && (!window.__fxClocks.length || !document.querySelector('.skill-fx-drain')); i++) await wait(8);
          var r = document.querySelector('.skill-fx-drain');
          return { ok: !!r, windup: r ? Number(r.dataset.windup) : 60, hitAt: r ? Number(r.dataset.hitAt) : 140, dur: r ? Number(r.dataset.dur) : 900 };
        })()`);

        const dir = path.join(WORK_DIR, spec.id);
        fs.mkdirSync(dir, { recursive: true });
        const mainA = spec.id === 'shihun' ? Math.round(stage.windup + 52) : (spec.id === 'xueyan' ? Math.round(stage.hitAt * 0.62) : Math.round(stage.windup * 0.66));
        const mainB = stage.hitAt;

        const silenceExtras = `
          (window.__fxClocks || []).forEach(function(c){ if (c !== window.__sMain && c !== window.__sWake && c !== window.__sImp && !c.finished) { try { c.finished = true; c.done(true); } catch(e){} } });
          window.__fxTest.killScreenShake();
          window.__fxTest.cleanShotStage();
          document.querySelectorAll('#handArea > *').forEach(function(k){ if (Number(getComputedStyle(k).opacity || 1) < 0.92) k.style.setProperty('visibility', 'hidden', 'important'); });
          document.querySelectorAll('.card-ghost').forEach(function(n){ n.remove(); });
          var flNodes = Array.from(document.querySelectorAll('.float-text, .ftext')).filter(function(n){ return n.style.display !== 'none' && Number(getComputedStyle(n).opacity || 1) > 0.12; });
          flNodes.forEach(function(a, ai){ flNodes.slice(ai + 1).forEach(function(bb){ var ra = a.getBoundingClientRect(), rb = bb.getBoundingClientRect(); if (Math.abs(ra.left - rb.left) < 80 && Math.abs(ra.top - rb.top) < 65) a.style.display = 'none'; }); });
        `;

        await evalJS(cdp, `(function(){
          window.__sMain = window.__fxClocks[0];
          window.__sMain.paint(${mainA});
          window.__fxTest.parkActorAnims(document.getElementById('playerActor'), 0, true);
          ${silenceExtras}
        })()`);
        await shotTo(cdp, path.join(dir, 'frame_0.png'));

        await evalJS(cdp, `(function(){
          window.__sMain.paint(${mainB});
          window.__fxTest.parkActorAnims(document.getElementById('playerActor'), 0, true);
          ${silenceExtras}
        })()`);
        await shotTo(cdp, path.join(dir, 'frame_1.png'));

        const gotHit = await evalJS(cdp, `(async function(){
          var b = window.__battle, wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
          var main = window.__sMain;
          main.finished = true; main.done(true);
          await wait(0);
          window.__sWake = window.__fxClocks.find(function(c){ return c !== main && c.duration === ${stage.dur} && !c.finished; }) || window.__fxClocks[1];
          for (var i = 0; i < 180; i++) {
            var imp = document.querySelector('[data-skill-fx="drain-impact"]');
            if (window.__fxTest.liveSumHp() < window.__shotHp0 && imp && b.getState().player.hp > window.__shotPHp0) break;
            await wait(8);
          }
          window.__sImp = window.__fxClocks.find(function(c){ return c !== window.__sMain && c !== window.__sWake && c.duration === 760 && !c.finished; }) || window.__fxClocks[window.__fxClocks.length - 1];
          if (window.__sWake) window.__sWake.paint(${spec.id === 'xueyan' ? 92 : 135});
          if (window.__sImp) window.__sImp.paint(158);
          document.querySelectorAll('#stage .actor.enemy').forEach(function(el){ window.__fxTest.parkActorAnims(el, 118, false); });
          window.__fxTest.parkActorAnims(document.getElementById('playerActor'), 0, true);
          window.__fxTest.parkFloats(60);
          ${silenceExtras}
          return { wakeOk: !!window.__sWake, impOk: !!window.__sImp, hpNow: window.__fxTest.liveSumHp() };
        })()`);
        await shotTo(cdp, path.join(dir, 'frame_2.png'));

        await evalJS(cdp, `(function(){
          if (window.__sWake) window.__sWake.paint(${spec.f4w});
          if (window.__sImp) window.__sImp.paint(380);
          document.querySelectorAll('#stage .actor.enemy').forEach(function(el){ window.__fxTest.parkActorAnims(el, 300, true); });
          window.__fxTest.parkActorAnims(document.getElementById('playerActor'), 0, true);
          window.__fxTest.parkFloats(125);
          ${silenceExtras}
        })()`);
        await shotTo(cdp, path.join(dir, 'frame_3.png'));

        await evalJS(cdp, `(async function(){
          for (var t = 0; t < 90; t++) {
            window.__fxTest.cleanAllClocks();
            if (window.__playDone) break;
            await new Promise(function(r){ setTimeout(r, 25); });
          }
          document.querySelectorAll('#projectileFxSvg .skill-fx, [data-skill-fx$="-impact"]').forEach(function(n){ n.remove(); });
          return true;
        })()`);

        fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({
          title: `批次 A · ${code} ${spec.name}（${spec.tag}）— 黑曜熔铸 · 体积流体`,
          subtitles: spec.subs,
          note: 'v3.5 技能特效重制 · 批次 A 汲取族（实机 2048×1152 原帧直出，接触结算+虹吸回流）'
        }, null, 2), 'utf8');
        const boardOut = path.join(BOARD_DIR, `${code}_${spec.name}_四联分镜.png`);
        execFileSync('python', [path.join(ROOT, 'scripts', 'make-storyboard.py'), '--dir', dir, '--out', boardOut], { stdio: 'pipe' });
        const mainOut = path.join(PREVIEW_ROOT, `${code}_${spec.name}_命中.png`);
        fs.copyFileSync(path.join(dir, 'frame_2.png'), mainOut);
        ok(`批次 A 实拍输出 ${code} ${spec.name}（四联分镜 + 命中主预览）`, gotHit.wakeOk && gotHit.impOk && fs.existsSync(boardOut) && fs.existsSync(mainOut) && fs.statSync(boardOut).size > 30000, { gotHit });
      }
    }

    const failN = results.filter((r) => !r.pass).length;
    console.log(`\n批次 A 汲取族 E2E：${results.length - failN}/${results.length} PASS`);
    await cdp.close();
    process.exit(failN ? 1 : 0);
  } catch (err) {
    console.error('批次 A 汲取族 E2E 异常终止：', err && (err.stack || err.message) || err);
    try { await cdp.close(); } catch (e) {}
    process.exit(1);
  }
})();

/**
 * 烬誓之旅 · v3.5 技能特效重制 · 批次 A-斩击族定向 E2E（18 张 slash：含样板 pofu 回归 + 17 张新牌）
 * 不变量（对齐「黑曜熔铸·体积流体」纲领与余烬飞弹标准）：
 *  - 七种刀路骨架（crescent/cross/cleave/execute/pierce/ram/z-flash）+ 三温色板体积刀带（法向丝带闭合贝塞尔、私有渐变）；
 *  - 主时钟时长精确等于接触时刻 hitAt，接触前绝不扣血，主时钟在接触即 resolve 交还结算，余波独立时钟非阻塞；
 *  - 材质与机制差异：极细处决线/延迟 120ms 十字崩裂、穿刺前锥与气压环、冲撞多重残影与三扇冲击波、Z 折返、刀背黑铁弯刺、
 *    破誓半弧金环与锁链节、狱火菱形烙铁印、潮落冷烟潮水、断潮引燃青碧刀切+金红熔裂、不灭余火二次复燃；
 *  - 多段 hits:2（裂空双斩）实机两段扣血与互补第二刀 echo；遮挡红线（.hpbar/.enemy-intent/.pintent/#handArea）；
 *  - lite/off/flash=false/双敌目标定位；全部节点在 done(true) 后自清理；
 *  - --shots：输出 17 张新牌四联分镜（预览图/v3.5预览图/分镜/A01..A17_*）与 17 张命中主预览（预览图/v3.5预览图/A01..A17_*），
 *    原帧写系统临时目录 %TEMP%/skillfx-bA-slash-shots/，不覆盖已拍板的样板分镜。
 * 用法：node tests/e2e-skill-fx.js [--shots]
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const URL_FILE = 'file:///' + encodeURI(path.join(ROOT, 'index.html').replace(/\\/g, '/'));
const PREVIEW_ROOT = path.resolve(ROOT, '..', '预览图', 'v3.5预览图');
const BOARD_DIR = path.join(PREVIEW_ROOT, '分镜');
const WORK_DIR = path.join(os.tmpdir(), 'skillfx-bA-slash-shots');
const WANT_SHOTS = process.argv.includes('--shots');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const SLASH_IDS = [
  'zhanhun', 'liekong', 'anying', 'pofu', 'juesha', 'bumie_yuhuo', 'canwang_caijue', 'chongzhan', 'duanshi',
  'poye_zhiren', 'poying', 'zhanshou', 'qiehuan', 'jiren', 'fanjia', 'yuhuo', 'chaoluo_zhan', 'duanchao_yinran'
];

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

  try {
    /* ==================== 1. 静态与映射 ==================== */
    const skillsSrc = fs.readFileSync(path.join(ROOT, 'src', 'ui', 'fx-skills.js'), 'utf8');
    const battleBytes = fs.statSync(path.join(ROOT, 'src', 'flow', 'battle.js')).size;
    const skillsBytes = Buffer.byteLength(skillsSrc, 'utf8');
    ok('静态防线：禁 Math.random、无重复 class 属性、fx-skills≤520KB、battle.js≤150KB',
      !/Math\.random/.test(skillsSrc) && !/class="[^"]*"[^>]*class="/.test(skillsSrc) && skillsBytes <= 520*1024 && battleBytes <= 150 * 1024,
      { skillsBytes, battleBytes });

    await resetPage(cdp, 2048, 1152);

    const mapInfo = await evalJS(cdp, `(function(){
      var ids = ${JSON.stringify(SLASH_IDS)};
      var per = ids.map(function(id){
        var d = skillSlashOf({ id: id });
        return { id: id, ok: !!d, variant: d && d.variant, pal: d && d.palette,
          palFull: !!(d && d.pal && d.pal.hot && d.pal.core && d.pal.mid && d.pal.deep && d.pal.smoke),
          weight: d && d.weight };
      });
      var nonSlash = ['shihun','xueyin','shixue','xuelian','xueyan','huijin','huixuan','yujin','heiyao','fenxin'];
      return {
        per: per,
        allMapped: per.every(function(x){ return x.ok && x.palFull; }),
        variants: Array.from(new Set(per.map(function(x){ return x.variant; }))).sort(),
        namesOk: skillSlashOf({ name: '斩魂+' }) && skillSlashOf({ name: '破釜沉舟' }) && skillSlashOf({ name: '断潮引燃' }),
        nonSlashNull: nonSlash.every(function(id){ return skillSlashOf({ id: id }) === null; }),
        drain5StillDrain: ['shihun','xueyin','shixue','xuelian','xueyan'].every(function(id){ return !!skillDrainOf({ id: id }); })
      };
    })()`);
    ok('映射：18 张斩击全部精确接管、色板五温色齐全、变体 7 类齐备', mapInfo.allMapped && mapInfo.variants.length === 7, mapInfo);
    ok('映射边界：中文名（含+升级）可匹配，非斩击牌全部返回 null，5 张汲取归 drainOf', !!(mapInfo.namesOk && mapInfo.nonSlashNull && mapInfo.drain5StillDrain), mapInfo);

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

    /* ==================== 3. 七种刀路骨架契约 ==================== */
    const skeletonRes = await evalJS(cdp, `(async function(){
      var wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
      var pairs = [['zhanhun','crescent'],['liekong','cross'],['anying','cleave'],['juesha','execute'],['poying','pierce'],['fanjia','ram'],['qiehuan','z-flash']];
      var out = [];
      for (var i = 0; i < pairs.length; i++) {
        var id = pairs[i][0], expVar = pairs[i][1];
        await window.__fxTest.prepBattle(['hound'], 4100 + i);
        window.__fxTest.resetClocks();
        var eEl = document.querySelector('#stage .actor.enemy, #stage [data-enemy]') || document.querySelector('.enemy-actor');
        var settled = false, settledVal = null;
        SkillFX.playSlash({ id: id, variant: expVar }, document.getElementById('playerActor'), eEl, function(){ return true; }).then(function(v){ settled = true; settledVal = v; });
        await wait(20);
        var root = document.querySelector('.skill-fx-slash');
        if (!root || !window.__fxClocks.length) { out.push({ id: id, fail: 'no root/clock' }); continue; }
        var c = window.__fxClocks[0];
        var w = Number(root.dataset.windup), hitAt = Number(root.dataset.hitAt), dur = c.duration;
        c.paint(Math.floor(w * 0.5));
        var windStage = root.dataset.stage, windVis = root.querySelector('.sx-slash-blade').getAttribute('visibility');
        var windD = root.querySelector('.sx-blade-1').getAttribute('d') || '';

        c.paint(Math.round(hitAt * 0.93));
        var settledPreContact = settled;
        var strikeStage = root.dataset.stage, strikeVis = root.querySelector('.sx-slash-blade').getAttribute('visibility');
        var b1 = root.querySelector('.sx-blade-1'), b2 = root.querySelector('.sx-blade-2');
        var d1 = b1.getAttribute('d') || '', d2 = b2.getAttribute('d') || '';
        var f1 = b1.getAttribute('fill') || '';
        var m = f1.match(/url\\(#([^)]+)\\)/);
        var gradEl = m ? document.getElementById(m[1]) : null;
        var overlaps = window.__fxTest.overlapsProtectedUI(b1);

        var clocksBeforeDone = window.__fxClocks.length;
        c.finished = true; c.done(true);
        await Promise.resolve(); await wait(10);
        var wakeClock = window.__fxClocks[window.__fxClocks.length - 1];
        var wakeDur = wakeClock ? wakeClock.duration : 0;
        var sw0 = root.querySelector('.sx-slash-sweep');
        var swO0 = sw0 ? Number(sw0.getAttribute('opacity')) : 0;
        if (wakeClock && !wakeClock.finished) wakeClock.paint(Math.round(wakeDur * 0.72));
        var swO1 = sw0 ? Number(sw0.getAttribute('opacity')) : 0;
        var rootAliveAfterMainDone = root.isConnected;
        if (wakeClock && !wakeClock.finished) { wakeClock.finished = true; wakeClock.done(true); }
        await wait(10);
        out.push({
          id: id, variantOk: root.dataset.variant === expVar, pal: root.dataset.palette,
          durEqHit: Math.abs(dur - hitAt) < 0.6, clockCountGrew: window.__fxClocks.length >= clocksBeforeDone,
          windStage: windStage, windHidden: windVis === 'hidden' && windD.length === 0, notSettledBeforeContact: !settledPreContact,
          strikeOk: strikeStage === 'strike' && strikeVis === 'visible' && d1.indexOf('M') === 0 && d1.endsWith('Z') && d1.length > 60 && d2.endsWith('Z'),
          privateGrad: !!gradEl && root.contains(gradEl) && gradEl.tagName.toLowerCase() === 'lineargradient',
          overlaps: overlaps,
          resolvedTrueAtContact: settled && settledVal === true,
          rootAliveAfterMainDone: rootAliveAfterMainDone, wakeDecays: swO1 < swO0 || swO1 < 0.25,
          cleanedAfterWake: !root.isConnected
        });
      }
      window.__fxTest.cleanAllClocks();
      return out;
    })()`);
    ok('七刀路骨架：蓄势藏刀 → 三温闭合刀带 → 主时钟在接触点精确 resolve → 余波独立甩出并自清理',
      skeletonRes.length === 7 && skeletonRes.every((r) => r.variantOk && r.durEqHit && r.windHidden && r.notSettledBeforeContact && r.strikeOk && r.privateGrad && r.overlaps.length === 0 && r.resolvedTrueAtContact && r.rootAliveAfterMainDone && r.wakeDecays && r.cleanedAfterWake),
      skeletonRes.filter((r) => !(r.variantOk && r.durEqHit && r.windHidden && r.notSettledBeforeContact && r.strikeOk && r.privateGrad && (r.overlaps || []).length === 0 && r.resolvedTrueAtContact && r.rootAliveAfterMainDone && r.wakeDecays && r.cleanedAfterWake)));

    /* 材质差异对比（极细处决 / 穿刺前锥 / 多重残影 / Z 折返 / 刀背黑刺） */
    const matRes = await evalJS(cdp, `(async function(){
      var out = {};
      async function probe(id, ageFn){
        window.__fxTest.resetClocks();
        var eEl = document.querySelector('#stage .actor.enemy');
        SkillFX.playSlash({ id: id }, document.getElementById('playerActor'), eEl, function(){ return true; });
        await new Promise(function(r){ setTimeout(r, 20); });
        var root = document.querySelector('.skill-fx-slash'), c = window.__fxClocks[0];
        var hitAt = Number(root.dataset.hitAt), w = Number(root.dataset.windup);
        ageFn(root, c, w, hitAt);
        var snap = {
          b2h: root.querySelector('.sx-blade-2').getBBox().height,
          b2w: root.querySelector('.sx-blade-2').getBBox().width,
          coneOp: root.querySelector('.sx-pierce-cone') ? Number(root.querySelector('.sx-pierce-cone').getAttribute('opacity')) : -1,
          coneTipX: root.querySelector('.sx-pierce-cone') ? (root.querySelector('.sx-pierce-cone').getBBox().x + root.querySelector('.sx-pierce-cone').getBBox().width) : 0,
          ghost0Op: root.querySelector('.sx-ram-ghost0') ? Number(root.querySelector('.sx-ram-ghost0').getAttribute('opacity')) : -1,
          thornsVis: Array.from(root.querySelectorAll('.sx-slash-thorn')).filter(function(n){ return Number(n.getAttribute('opacity')) > 0.25 && (n.getAttribute('d')||'').length > 12; }).length
        };
        window.__fxTest.cleanAllClocks();
        return snap;
      }
      await window.__fxTest.prepBattle(['hound'], 4201);
      var ex = await probe('juesha', function(r, c, w, h){ c.paint(Math.round(w + (h - w) * 0.55)); });
      var ch = await probe('chongzhan', function(r, c, w, h){ c.paint(Math.round(w + (h - w) * 0.55)); });
      out.executeThinRatio = +(ex.b2h / Math.max(1, ch.b2h)).toFixed(3);
      out.executeThinner = ex.b2h < ch.b2h * 0.5;

      var pi0 = await probe('poying', function(r, c, w, h){ c.paint(Math.round(h * 0.95)); });
      /* pierce wake cone extension measured separately below */
      out.pierceStrike = { coneOp: pi0.coneOp, coneTipX: pi0.coneTipX, coneOk: pi0.coneOp > 0.5 };

      var rm = await probe('fanjia', function(r, c, w, h){ c.paint(Math.round(w + (h - w) * 0.6)); });
      out.ramGhostStrike = rm.ghost0Op;

      var zf = await probe('qiehuan', function(r, c, w, h){ c.paint(Math.round(h * 0.98)); });
      out.zFlashHeight = Math.round(zf.b2h);

      var jt = await probe('jiren', function(r, c, w, h){ c.paint(Math.round(w + (h - w) * 0.94)); });
      out.thornCount = jt.thornsVis;

      /* 补测 pierce wake 前锥延伸与 ram 残影衰减 */
      window.__fxTest.resetClocks();
      var eEl = document.querySelector('#stage .actor.enemy');
      SkillFX.playSlash({ id: 'poying' }, document.getElementById('playerActor'), eEl, function(){ return true; });
      await new Promise(function(r){ setTimeout(r, 20); });
      var pr = document.querySelector('.skill-fx-slash'), pc = window.__fxClocks[0];
      pc.finished = true; pc.done(true);
      await new Promise(function(r){ setTimeout(r, 10); });
      var pw = window.__fxClocks[window.__fxClocks.length - 1];
      pw.paint(5); var tipA = pr.querySelector('.sx-pierce-cone').getBBox().x + pr.querySelector('.sx-pierce-cone').getBBox().width;
      pw.paint(90); var tipB = pr.querySelector('.sx-pierce-cone').getBBox().x + pr.querySelector('.sx-pierce-cone').getBBox().width;
      out.pierceWakeTipDelta = Math.round(tipB - tipA);
      window.__fxTest.cleanAllClocks();

      window.__fxTest.resetClocks();
      SkillFX.playSlash({ id: 'fanjia' }, document.getElementById('playerActor'), eEl, function(){ return true; });
      await new Promise(function(r){ setTimeout(r, 20); });
      var rr = document.querySelector('.skill-fx-slash'), rc = window.__fxClocks[0];
      rc.finished = true; rc.done(true);
      await new Promise(function(r){ setTimeout(r, 10); });
      var rw = window.__fxClocks[window.__fxClocks.length - 1];
      rw.paint(8); var gA = Number(rr.querySelector('.sx-ram-ghost0').getAttribute('opacity'));
      rw.paint(120); var gB = Number(rr.querySelector('.sx-ram-ghost0').getAttribute('opacity'));
      out.ramGhostDecay = { gA: +gA.toFixed(3), gB: +gB.toFixed(3) };
      window.__fxTest.cleanAllClocks();
      return out;
    })()`);
    ok('材质变体签名：处决极细线、穿刺前锥穿透延伸、反甲多重残影、转刃 Z 折返高跨度、棘刃黑铁弯刺',
      matRes.executeThinner && matRes.pierceStrike.coneOk && matRes.pierceWakeTipDelta > 25 && matRes.ramGhostStrike > 0.1 && matRes.ramGhostDecay.gA > matRes.ramGhostDecay.gB && matRes.zFlashHeight > 120 && matRes.thornCount >= 3,
      matRes);

    /* ==================== 4. 命中冲击层（impactSlash）签名与单时钟自清理 ==================== */
    const impRes = await evalJS(cdp, `(async function(){
      await window.__fxTest.prepBattle(['hound'], 4300);
      var proxies = [];
      function runImp(cardId, opts, paintAge) {
        var eEl = document.querySelector('#stage .actor.enemy');
        var px = window.__fxTest.makeTargetProxy(eEl);
        proxies.push(px);
        window.__fxTest.resetClocks();
        var card = { id: cardId };
        var n0 = window.__fxClocks.length;
        window.SkillFX.playImpact(card, px, Object.assign({ index: 0 }, opts || {}), function(){ return true; });
        var c = window.__fxClocks[window.__fxClocks.length - 1];
        var root = document.querySelector('[data-skill-fx="slash-impact"]');
        if (!c || !root) return { fail: 'missing impact/clock' };
        c.paint(paintAge);
        return { root: root, clock: c, addedClocks: window.__fxClocks.length - n0, dur: c.duration };
      }
      var out = {};
      var j = runImp('juesha', {}, 80);
      var f80 = j.root.querySelector('.sx-exec-flare'), fis80 = j.root.querySelector('.sx-slash-fissure');
      var f80Op = Number(f80.getAttribute('opacity')), fis80Op = Number(fis80.getAttribute('opacity'));
      j.clock.paint(210);
      out.execute = { addedClocks: j.addedClocks, beforeDelayFlare: f80Op, beforeDelayFis: fis80Op,
        afterFlare: Number(f80.getAttribute('opacity')), afterFis: Number(fis80.getAttribute('opacity')), dur: j.dur };

      var ca = runImp('canwang_caijue', {}, 205);
      var pill = ca.root.querySelector('.sx-judge-pillar');
      out.judgement = { hasPillar: !!pill, flareOp: Number(ca.root.querySelector('.sx-exec-flare').getAttribute('opacity')), pillarD: pill ? (pill.getAttribute('d')||'').length : 0 };

      var du = runImp('duanshi', {}, 90);
      out.oath = { half0Op: Number(du.root.querySelector('.sx-oath-half0').getAttribute('opacity')),
        chainLinks: Array.from(du.root.querySelectorAll('.sx-slash-sparks path')).filter(function(p){ return p.getAttribute('fill') === 'none'; }).length };

      var yh = runImp('yuhuo', {}, 90);
      var bm = yh.root.querySelector('.sx-brand-mark');
      out.brand = { op90: Number(bm.getAttribute('opacity')) };
      yh.clock.paint(560);
      out.brand.op560 = Number(bm.getAttribute('opacity'));

      var cl = runImp('chaoluo_zhan', {}, 120);
      out.tide = { atlas: (cl.root.querySelector('.sx-atlas') || {}).getAttribute ? cl.root.querySelector('.sx-atlas').getAttribute('data-atlas') : '',
        pal: cl.root.dataset.palette, fisStroke: cl.root.querySelector('.sx-slash-fissure').getAttribute('stroke'), palHot: SKILL_PALETTES.tide.hot };

      var dc = runImp('duanchao_yinran', {}, 120);
      out.detonate = { hasFireAtlas: !!dc.root.querySelector('.sx-atlas[data-atlas="fireBurst"]'),
        pal: dc.root.dataset.palette, fisStroke: dc.root.querySelector('.sx-slash-fissure').getAttribute('stroke'),
        moltenHot: SKILL_PALETTES.molten.hot, lobes: dc.root.querySelectorAll('.sx-slash-flames use').length };

      var ay = runImp('anying', {}, 95);
      out.voidsmoke = { hasArcaneAtlas: !!ay.root.querySelector('.sx-atlas[data-atlas="arcane"]'),
        fireUses: ay.root.querySelectorAll('.sx-slash-flames use').length,
        wispsVis: Array.from(ay.root.querySelectorAll('.sx-slash-wisp')).filter(function(p){ return Number(p.getAttribute('opacity')) > 0.2; }).length,
        pal: ay.root.dataset.palette };

      var zhImp = runImp('zhanhun', {}, 110);
      out.coldSilver = { uses: zhImp.root.querySelectorAll('.sx-slash-flames use').length,
        palLobes: zhImp.root.querySelectorAll('.sx-slash-flames .sx-pal-lobe').length,
        arcaneAtlas: !!zhImp.root.querySelector('.sx-atlas[data-atlas="arcane"]') };
      var poImp = runImp('poying', {}, 110);
      out.coldFrost = { uses: poImp.root.querySelectorAll('.sx-slash-flames use').length,
        palLobes: poImp.root.querySelectorAll('.sx-slash-flames .sx-pal-lobe').length };

      var rm = runImp('fanjia', {}, 90);
      out.ram = { fans: Array.from(rm.root.querySelectorAll('[class^="sx-ram-fan"]')).filter(function(p){ return Number(p.getAttribute('opacity')) > 0.2; }).length };

      /* 每张 impact 只创建 1 个时钟（单个 out 循环内 addedClocks 之和 + 时钟总数核对） */
      var totalImpClocks = [j, ca, du, yh, cl, dc, ay, rm].every(function(x){ return x.addedClocks === 1; });
      out.allSingleClock = totalImpClocks;

      /* 全部 done(true) 后自清理（含未单独结束的中途时钟） */
      window.__fxTest.cleanAllClocks();
      proxies.forEach(function(p){ p.remove(); });
      await new Promise(function(r){ setTimeout(r, 20); });
      out.leftoverImpact = document.querySelectorAll('[data-skill-fx="slash-impact"]').length;
      out.leftoverAll = document.querySelectorAll('#projectileFxSvg .skill-fx').length;
      return out;
    })()`);
    ok('命中冲击：处决 120ms 延迟崩裂、审判光柱、断誓半弧与锁链节、狱火烙印消褪、潮雾冷烟',
      impRes.allSingleClock &&
      impRes.execute.beforeDelayFlare === 0 && impRes.execute.beforeDelayFis === 0 && impRes.execute.afterFlare > 0.2 && impRes.execute.afterFis > 0.3 &&
      impRes.judgement.hasPillar && impRes.judgement.flareOp > 0.2 && impRes.judgement.pillarD > 30 &&
      impRes.oath.half0Op > 0.2 && impRes.oath.chainLinks >= 6 &&
      impRes.brand.op90 > 0.5 && impRes.brand.op560 < 0.05 &&
      impRes.tide.atlas === 'arcane' && impRes.tide.pal === 'tide' && impRes.tide.fisStroke === impRes.tide.palHot,
      impRes);
    ok('命中冲击（续）：断潮引燃火图集+青刀配色+熔火裂地、暗影纯冷烟无火舌、命中层与余波全部单时钟自清理零残留',
      impRes.detonate.hasFireAtlas && impRes.detonate.pal === 'tide' && impRes.detonate.fisStroke === impRes.detonate.moltenHot && impRes.detonate.lobes > 0 &&
      impRes.voidsmoke.hasArcaneAtlas && impRes.voidsmoke.fireUses === 0 && impRes.voidsmoke.wispsVis >= 2 &&
      impRes.ram.fans >= 2 && impRes.coldSilver.uses === 0 && impRes.coldSilver.palLobes >= 8 && impRes.coldSilver.arcaneAtlas && impRes.coldFrost.uses === 0 && impRes.coldFrost.palLobes >= 8 && impRes.allSingleClock && impRes.leftoverImpact === 0 && impRes.leftoverAll === 0,
      impRes);

    /* ==================== 5. 18 张真实出牌生命周期、接触前不扣血、遮挡红线 ==================== */
    const groups = [SLASH_IDS.slice(0, 6), SLASH_IDS.slice(6, 12), SLASH_IDS.slice(12, 18)];
    for (let gi = 0; gi < groups.length; gi++) {
      const gRes = await evalJS(cdp, `(async function(){
        var ids = ${JSON.stringify(groups[gi])};
        var wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
        var out = [];
        for (var k = 0; k < ids.length; k++) {
          var id = ids[k];
          window.__fxTest.resetClocks();
          await window.__fxTest.prepBattle(['hound'], 5100 + ${gi} * 20 + k);
          window.__fxTest.resetClocks();
          var b = window.__battle;
          var hand = [{ uid: 'h0', id: id }, { uid: 'h1', id: 'yujin' }, { uid: 'h2', id: 'heiyao' }, { uid: 'h3', id: 'fenxin' }];
          b.setState({ hand: hand, energy: 9, turnNo: (b.getState().turnNo || 1) + 1 });
          var hp0 = window.__fxTest.liveSumHp();
          window.__playDone = false; window.__playErr = null;
          b.playCard(0).then(function(){ window.__playDone = true; }, function(e){ window.__playErr = String(e); window.__playDone = true; });
          for (var i = 0; i < 160 && (!window.__fxClocks.length || !document.querySelector('.skill-fx-slash')); i++) await wait(10);
          var root = document.querySelector('.skill-fx-slash');
          var main = window.__fxClocks[0];
          if (!root || !main) { out.push({ id: id, fail: 'no root/main clock' }); continue; }
          main.paint(Math.max(1, Math.round(Number(root.getAttribute('data-windup')) * 0.75)));
          var windupOv = window.__fxTest.overlapsProtectedUI(root.querySelector('.sx-slash-rune'));
          main.paint(Math.max(0, main.duration - 15));
          var hpBeforeHit = window.__fxTest.liveSumHp();
          var stageBeforeHit = root.dataset.stage;
          var bladeOv = window.__fxTest.overlapsProtectedUI(root.querySelector('.sx-blade-1'));
          main.finished = true; main.done(true);

          var hpDroppedAt = -1, impact = null;
          for (var t = 0; t < 150; t++) {
            var hpNow = window.__fxTest.liveSumHp();
            impact = document.querySelector('[data-skill-fx="slash-impact"]');
            if (hpNow < hp0 && impact) { hpDroppedAt = hpNow; break; }
            await wait(10);
          }
          var wakeClock = window.__fxClocks[1];
          var impClock = window.__fxClocks[window.__fxClocks.length - 1];
          var impOp = -1, woundOv = [], woundOp = -1;
          if (impClock && impact) {
            var isExecImp = root.dataset.variant === 'execute';
            impClock.paint(isExecImp ? 205 : 105);
            function effOp(el){ var o = 1, n = el; while (n && n.nodeType === 1) { if (n.hasAttribute('opacity')) o *= Number(n.getAttribute('opacity')); n = n.parentNode; } return o; }
            var wEl = impact.querySelector('.sx-wound-outer'), fisEl = impact.querySelector('.sx-slash-fissure');
            impOp = fisEl ? effOp(fisEl) : -1;
            woundOp = wEl ? (wEl.getAttribute('d') || '').length > 30 ? effOp(wEl) : 0 : -1;
            woundOv = window.__fxTest.overlapsProtectedUI(impact.querySelector('.sx-slash-cut'));
          }
          /* 自动推进所有剩余时钟直至本牌完整结算（含多段/换手等收尾），确保不留悬挂时钟 */
          for (var t2 = 0; t2 < 90; t2++) {
            (window.__fxClocks || []).forEach(function(r){ if (!r.finished) { r.finished = true; try { r.done(true); } catch(e){} } });
            if (window.__playDone) break;
            await wait(30);
          }
          window.__fxTest.cleanAllClocks();
          await wait(30);
          out.push({
            id: id,
            rootOk: root.classList.contains('skill-fx-slash') && Number(root.dataset.hitAt) === Math.round(main.duration),
            noDmgBeforeContact: hpBeforeHit === hp0 && stageBeforeHit === 'strike',
            hpDropped: hpDroppedAt >= 0 && hp0 - hpDroppedAt > 0,
            dmgDropVal: hpDroppedAt >= 0 ? +(hp0 - hpDroppedAt).toFixed(1) : -1,
            impOk: impOp > 0.3 && woundOp > 0.1,
            bladeOv: bladeOv, woundOv: woundOv, windupOv: windupOv,
            playDone: window.__playDone, playErr: window.__playErr,
            cleanAfter: document.querySelectorAll('#projectileFxSvg .skill-fx, [data-skill-fx$="-impact"]').length === 0
          });
        }
        return out;
      })()`);
      const bad = gRes.filter((r) => !(r.rootOk && r.noDmgBeforeContact && r.hpDropped && r.impOk && (r.bladeOv || []).length === 0 && (r.woundOv || []).length === 0 && (r.windupOv || []).length === 0 && r.playDone && !r.playErr && r.cleanAfter));
      ok(`真实出牌第 ${gi + 1} 组（${groups[gi].join('/')}）：接触前 0 伤害、接触后扣血+切口+余波、不遮 UI、自清理`, bad.length === 0 && gRes.length === groups[gi].length, bad.length ? bad : gRes.map((r) => ({ id: r.id, dmg: r.dmgDropVal })));
    }

    /* ==================== 6. 多段斩击 liekong（hits:2）实机两段与第二刀 echo ==================== */
    const liekongRes = await evalJS(cdp, `(async function(){
      var wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
      /* A. 直接验证 playImpact(index:1) 走互补斜切刀光 echo（不再画粗三角） */
      await window.__fxTest.prepBattle(['hound'], 6201);
      window.__fxTest.resetClocks();
      var eEl = document.querySelector('#stage .actor.enemy');
      SkillFX.playImpact({ id: 'liekong', name: '裂空双斩' }, eEl, { index: 1 }, function(){ return true; });
      await wait(20);
      var echoRoot = document.querySelector('.sx-skill-echo[data-variant="slash-echo"]');
      var echoCore = echoRoot && echoRoot.querySelector('.sx-echo-blade-core');
      var echoC = window.__fxClocks[window.__fxClocks.length - 1];
      var echoInfo = { root: !!echoRoot, singleClock: window.__fxClocks.length === 1, coreD: '' };
      if (echoC) { echoC.paint(40); echoInfo.coreD = (echoCore && echoCore.getAttribute('d')) || ''; }
      window.__fxTest.cleanAllClocks();

      /* B. 真实时间流实机打出 liekong（无 clockHook），采样敌人血量验证 2 次独立扣血与第二刀出现 */
      window.__fxTest.cleanAllClocks();
      delete window.__skillFxClockHook;
      await window.__fxTest.prepBattle(['hound'], 6202);
      delete window.__skillFxClockHook;
      var b = window.__battle;
      var st = b.getState();
      var esBoost = b.getBattleEnemies();
      esBoost[0].hp = 240; esBoost[0].maxHp = Math.max(esBoost[0].maxHp || 0, 240);
      b.setState({ enemies: esBoost });
      b.setState({ hand: [{ uid: 'lk0', id: 'liekong' }, { uid: 'lk1', id: 'yujin' }, { uid: 'lk2', id: 'heiyao' }], energy: 9, turnNo: (st.turnNo || 1) + 1 });
      await wait(40);
      var sumHpFn = function(){ return b.getBattleEnemies().reduce(function(a, e){ return a + e.hp + (e.block || 0); }, 0); };
      var drops = [], lastHp = sumHpFn(), lastDropAt = 0, sawEcho = false, maxSkillNodes = 0;
      var tStart = performance.now();
      window.__lkDone = false;
      b.playCard(0).then(function(){ window.__lkDone = true; }, function(){ window.__lkDone = true; });
      while (performance.now() - tStart < 3400) {
        var hpNow = sumHpFn();
        var nowMs = performance.now() - tStart;
        if (hpNow < lastHp) {
          if (!drops.length || nowMs - lastDropAt > 90) drops.push(lastHp - hpNow);
          lastDropAt = nowMs;
          lastHp = hpNow;
        }
        if (document.querySelector('[data-variant="slash-echo"]')) sawEcho = true;
        maxSkillNodes = Math.max(maxSkillNodes, document.querySelectorAll('#projectileFxSvg .skill-fx').length);
        await wait(24);
      }
      for (var i = 0; i < 80 && !window.__lkDone; i++) await wait(30);
      await wait(700);
      return {
        echo: { root: echoInfo.root, singleClock: echoInfo.singleClock, coreClosed: echoInfo.coreD.indexOf('M') === 0 && echoInfo.coreD.endsWith('Z') && echoInfo.coreD.length > 60 },
        drops: drops, sawEcho: sawEcho, maxSkillNodes: maxSkillNodes, playDone: !!window.__lkDone,
        leftoverReal: document.querySelectorAll('#projectileFxSvg .skill-fx').length
      };
    })()`);
    ok('多段斩击：裂空双斩 hits:2 实机产生 2 次独立扣血、第二段为互补刀光 echo（非旧三角片）且打完自清理',
      liekongRes.echo.root && liekongRes.echo.singleClock && liekongRes.echo.coreClosed && liekongRes.drops.length === 2 && liekongRes.sawEcho && liekongRes.playDone && liekongRes.leftoverReal === 0,
      liekongRes);

    /* ==================== 7. 降级（off / lite / flash=false）与双敌目标定位 ==================== */
    const degRes = await evalJS(cdp, `(async function(){
      var wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
      await window.__fxTest.prepBattle(['hound', 'guard'], 7201);
      window.__fxTest.resetClocks();
      var enemies = document.querySelectorAll('#stage .actor.enemy');
      var e0 = enemies[0], e1 = enemies[enemies.length - 1];
      var e0r = e0.getBoundingClientRect(), e1r = e1.getBoundingClientRect();

      /* 双敌：对后排 e1 打出，刀带中心应更靠近 e1 水平中心 */
      SkillFX.playSlash({ id: 'zhanhun' }, document.getElementById('playerActor'), e1, function(){ return true; });
      await wait(20);
      var r1 = document.querySelector('.skill-fx-slash'), c1 = window.__fxClocks[0];
      var hit1 = Number(r1.dataset.hitAt);
      c1.paint(Math.round(hit1 * 0.93));
      var br = r1.querySelector('.sx-blade-1').getBoundingClientRect();
      var bcx = br.left + br.width * 0.5;
      var e0cx = e0r.left + e0r.width * 0.5, e1cx = e1r.left + e1r.width * 0.5;
      window.__fxTest.cleanAllClocks();
      var targetsSecond = Math.abs(bcx - e1cx) < Math.abs(bcx - e0cx);

      /* off 档：完全关闭时不接管且不产生节点 */
      window.__battle.setAnim('off');
      var offRet = await SkillFX.playSlash({ id: 'zhanhun' }, document.getElementById('playerActor'), e0, function(){ return true; });
      await wait(20);
      var offClean = document.querySelectorAll('.skill-fx-slash').length === 0;
      window.__battle.setAnim('full');

      /* lite 档：主时钟缩短至约 0.6×、带 data-lite，但刀带闭合丝带依然完整渲染 */
      window.__battle.setAnim('lite');
      window.__fxTest.resetClocks();
      SkillFX.playSlash({ id: 'pofu' }, document.getElementById('playerActor'), e0, function(){ return true; });
      await wait(20);
      var rl = document.querySelector('.skill-fx-slash'), cl = window.__fxClocks[0];
      var hAt = Number(rl.dataset.hitAt), wAt = Number(rl.dataset.windup);
      cl.paint(Math.round(wAt + (hAt - wAt) * 0.9));
      var liteInfo = { flag: rl.getAttribute('data-lite'), hitAt: hAt, dur: cl.duration, coreClosed: (rl.querySelector('.sx-blade-1').getAttribute('d') || '').endsWith('Z') };
      window.__fxTest.cleanAllClocks();
      window.__battle.setAnim('full');

      /* flash=false：根挂 is-muted 并仍正常结算不报错 */
      window.V26.setFxFlag('flash', false);
      window.__fxTest.resetClocks();
      SkillFX.playSlash({ id: 'zhanhun' }, document.getElementById('playerActor'), e0, function(){ return true; });
      await wait(20);
      var mutedOk = document.querySelector('.skill-fx-slash') && document.querySelector('.skill-fx-slash').classList.contains('is-muted');
      window.__fxTest.cleanAllClocks();
      window.V26.setFxFlag('flash', true);

      return { targetsSecond: targetsSecond, offRetFalse: offRet === false, offClean: offClean, lite: liteInfo, mutedOk: !!mutedOk };
    })()`);
    ok('降级与目标：双敌锁定所选目标、off 返回 false 零节点、lite 0.6× 缩短仍保体积刀带、flash=false 挂 is-muted',
      degRes.targetsSecond && degRes.offRetFalse && degRes.offClean && degRes.lite.flag === '1' && degRes.lite.dur <= degRes.lite.hitAt + 0.5 && degRes.lite.coreClosed && degRes.mutedOk,
      degRes);

    ok('运行期无未捕获异常（全部斩击断言过程中）', cdp.errors.length === 0, cdp.errors.slice(0, 5));

    /* ==================== 8. --shots：17 张新牌四联分镜 + 命中主预览 ==================== */
    if (WANT_SHOTS) {
      const shotSpecs = [
        { id: 'zhanhun', name: '斩魂', tag: '银月平斩', subs: ['① 起势：剑锋压入肩后 · 月银圣环急旋聚光', '② 挥斩：七层银月刀带如新月横空拉满过胸', '③ 命中：刀口炽白切入同帧扣血 · 银芒裂地火星弹跳', '④ 余波：刀光沿切向甩出渐细 · 余烬触地二次溅起'] },
        { id: 'liekong', name: '裂空双斩', tag: '双段十字', subs: ['① 蓄势：上下双点错星同亮 · 锁定十字双切线', '② 挥斩：银白斜劈与金线回切交错成 X 斩面', '③ 命中：十字切口绽开 · 双道剑压火星斜向飞溅', '④ 余波：双刀先后甩离切口 · 第二段裂空斩紧接收割'] },
        { id: 'anying', name: '暗影重击', tag: '湮灭冷烟', subs: ['① 起势：暗铁重刃后拉 · 黑曜符印吞噬周围光线', '② 挥斩：浓墨重劈新月切过胸腹 · 刃缘泛冷紫幽光', '③ 命中：纯冷烟体积云自切口翻涌（零橙火） · 烟丝带升腾', '④ 余波：暗紫烟丝盘旋扩散 · 地缝只泛幽紫冷芒'] },
        { id: 'juesha', name: '绝杀', tag: '极线崩裂', subs: ['① 屏息：极细一线金芒在起手点凝成针尖', '② 切过：发丝级金色刀线无声横切过胸 · 不拖泥带水', '③ 崩裂：120ms 静默延迟后十字星芒爆开 · 地裂金缝同步点亮', '④ 收势：十字光丝崩解为金砂落地 · 切口余晖缓敛'] },
        { id: 'bumie_yuhuo', name: '不灭余火', tag: '余火复燃', subs: ['① 起势：熔火在刃口低沉呼吸 · 火星暗红内蕴', '② 挥斩：熔金厚弧斩落 · 暗红火衣包卷刀身', '③ 命中：熔火切口与火团同爆 · 贴地金红裂隙蜿蜒', '④ 复燃：主焰退去后二次复燃火星逆重力腾起'] },
        { id: 'canwang_caijue', name: '残王裁决', tag: '审判处决', subs: ['① 蓄势：金红审判符印于刃后张合 · 杀气凝聚', '② 挥斩：极细处决红线携金芒横掠胸腹', '③ 裁决：延迟十字金芒崩裂 + 垂直审判光柱贯穿切口', '④ 余威：审判余光沉降 · 金红余烬洒满脚边地面'] },
        { id: 'chongzhan', name: '蓄力重斩', tag: '厚刃重砍', subs: ['① 蓄力：重剑深压低垂 · 金铜符文气流倒卷入刃', '② 挥斩：宽厚重刃拉出饱满金铜大弧 · 月牙外缘厚实发光', '③ 命中：重刃砸胸同帧顿帧强闪 · 金火厚唇切口崩开', '④ 余波：重刃惯性甩出大回旋残迹 · 金砂沿弧线散落'] },
        { id: 'duanshi', name: '断誓斩', tag: '破誓断链', subs: ['① 起势：古铜誓纹绕剑柄流转 · 刀尖斜指咽喉', '② 挥斩：古铜金新月利落斜切 · 破誓金纹沿刃游走', '③ 断誓：双道半弧金环向两侧崩飞 · 锁链节四散弹地', '④ 余响：半弧金光碎成金粉沉降 · 地面金纹裂痕缓暗'] },
        { id: 'poye_zhiren', name: '破夜之刃', tag: '破甲金曜', subs: ['① 起势：曜金锋刃聚光 · 破夜符环锋锐张角', '② 挥斩：金曜新月横贯长夜 · 刃口锐利无拖尾糊团', '③ 破甲：钢蓝碎甲片与金炽火星混合迸射 · 切口白炽', '④ 余波：碎甲片翻滚坠地停驻 · 金光余弧渐隐'] },
        { id: 'poying', name: '破甲重刺', tag: '锥锋贯穿', subs: ['① 突刺预备：霜蓝气旋沿手臂螺旋收紧', '② 突刺：冷钢锥锋直线贯穿胸腹 · 细锐霜蓝尾流', '③ 贯穿：前冲冷蓝光束延伸透体 + 透视椭圆气压环炸开', '④ 余波：碎甲蓝片寒星四溅 · 气压环扩散消散'] },
        { id: 'zhanshou', name: '斩卫', tag: '苍绿追猎', subs: ['① 锁定：银刃蓄势 · 苍绿猎纹在腕侧张开', '② 挥斩：银绿双色新月斜斩护卫缝隙', '③ 追猎：翠绿刻度瞄准环在切口处咬合 · 火星青绿飞散', '④ 余波：猎纹刻度缓缓旋散 · 地缝青碧冷光残留'] },
        { id: 'qiehuan', name: '转刃', tag: 'Z 折紫闪', subs: ['① 蓄势：紫电在指间折闪 · 两次变向轨迹若隐若现', '② 挥斩：Z 字三段折返刀光拉满舞台 · 紫晶亮芯贯通', '③ 命中：折线终点切入胸口爆开紫晶冷焰 · 切口沿折角错位', '④ 余波：Z 字残电沿原路倒卷消散 · 紫烟冷丝升腾'] },
        { id: 'jiren', name: '棘刃', tag: '铁棘倒钩', subs: ['① 生棘：刀身压暗 · 背脊黑铁骨节蠢蠢欲动', '② 挥斩：6 根带刃弯刺沿刀背活体伸展同步斩落', '③ 割裂：冷绿毒芒切口崩开 · 黑绿倒钩刺片飞溅弹地', '④ 余波：铁棘残影随刀甩离 · 冷绿毒尘沉降'] },
        { id: 'fanjia', name: '反甲冲锋', tag: '重甲冲撞', subs: ['① 沉肩：重盾与甲叶前倾聚能 · 铜金钝光贴地翻涌', '② 冲撞：钝厚楔形刀光前推 · 双层错位残影重叠冲刺', '③ 撞击：三扇形古铜冲击波呈扇面炸开 · 气浪火星贴地横扫', '④ 震退：多重残影快速衰减 · 扇形尘浪向外推平'] },
        { id: 'yuhuo', name: '狱火烙印', tag: '菱形烙铁', subs: ['① 凝印：魔火在剑脊压成暗红菱形 · 火舌沿刃根舔舐', '② 挥斩：猩红狱火厚弧重斩 · 暗红刀衣包卷亮金刃芯', '③ 烙印：菱形哥特烙铁印深深刻入胸腹 · 火团沿烙纹外喷', '④ 余烫：烙铁红印明亮灼烧后缓缓冷却变黑 · 余烬贴地明灭'] },
        { id: 'chaoluo_zhan', name: '潮落斩', tag: '冷潮卷刃', subs: ['① 蓄势：潮水寒光在刃面汇聚 · 冷雾低伏脚边', '② 挥斩：深潮青宽弧斩落 · 浪沫白芯与青蓝冷辉分层', '③ 潮落：冷烟体积雾与潮水青晶碎屑一同冲起（不冒火）', '④ 退潮：青色水雾丝带上扬散开 · 地面潮痕青光缓敛'] },
        { id: 'duanchao_yinran', name: '断潮引燃', tag: '青切金燃', subs: ['① 蓄引：潮青刀光内暗藏金红火种 · 双色符文交缠', '② 挥斩：青碧冷锋撕开浪幕 · 外层火纹已沿切口预燃', '③ 引爆：青碧切口切入同帧引爆金红熔裂 · 冰火双色火星对撞', '④ 余爆：地面熔金裂隙吞没潮雾 · 金红火团翻卷升腾'] }
      ];

      for (let si = 0; si < shotSpecs.length; si++) {
        const spec = shotSpecs[si];
        const code = 'A' + String(si + 1).padStart(2, '0');
        const stage = await evalJS(cdp, `(async function(){
          var b = window.__battle, wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
          window.__fxTest.resetClocks();
          var pre = await window.__fxTest.prepBattle(['hound'], 8000 + ${si});
          window.__fxTest.resetClocks();
          var hand = [{ uid: 'h0', id: 'heiyao' }, { uid: 'h1', id: 'shihuo_qiang' }, { uid: 'h2', id: ${JSON.stringify(spec.id)} }, { uid: 'h3', id: 'yujin' }, { uid: 'h4', id: 'fenxin' }];
          b.setState({ hand: hand, energy: 9, turnNo: (b.getState().turnNo || 1) + 1 });
          var esB = b.getBattleEnemies();
          if (esB[0].hp < 60) { esB[0].hp = 60; b.setState({ enemies: esB }); }
          window.__shotHp0 = window.__fxTest.liveSumHp();
          await wait(40);
          window.__fxTest.parkActorAnims(document.getElementById('playerActor'), 0, false);
          window.__fxTest.cleanShotStage();
          window.__playDone = false;
          b.playCard(2).then(function(){ window.__playDone = true; }, function(){ window.__playDone = true; });
          for (var i = 0; i < 180 && (!window.__fxClocks.length || !document.querySelector('.skill-fx-slash')); i++) await wait(10);
          var r = document.querySelector('.skill-fx-slash');
          return { ok: !!r, windup: r ? Number(r.dataset.windup) : 80, hitAt: r ? Number(r.dataset.hitAt) : 150, mainDur: window.__fxClocks[0] ? window.__fxClocks[0].duration : 150, extra: r ? (r.dataset.extra || '') : '' };
        })()`);

        const dir = path.join(WORK_DIR, spec.id);
        fs.mkdirSync(dir, { recursive: true });
        const isExec = spec.id === 'juesha' || spec.id === 'canwang_caijue';
        const mainA = Math.max(16, Math.round(stage.windup * 0.64));
        const mainB = Math.round(stage.hitAt);

        await evalJS(cdp, `(function(){
          window.__fxClocks[0].paint(${mainA});
          window.__fxTest.parkActorAnims(document.getElementById('playerActor'), 0, true);
          window.__fxTest.cleanShotStage();
          window.__fxTest.killScreenShake();
        })()`);
        await shotTo(cdp, path.join(dir, 'frame_0.png'));

        await evalJS(cdp, `(function(){
          window.__fxClocks[0].paint(${mainB});
          window.__fxTest.cleanShotStage();
          window.__fxTest.killScreenShake();
        })()`);
        await shotTo(cdp, path.join(dir, 'frame_1.png'));

        await evalJS(cdp, `(async function(){
          var wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
          var b = window.__battle, main = window.__fxClocks[0];
          main.finished = true; main.done(true);
          for (var i = 0; i < 150; i++) {
            var hp = window.__fxTest.liveSumHp();
            if (hp < window.__shotHp0 && document.querySelector('[data-skill-fx="slash-impact"]')) break;
            await wait(10);
          }
          window.__shotWakeIdx = 1;
          window.__shotImpIdx = window.__fxClocks.length - 1;
          document.querySelectorAll('#projectileFxSvg .skill-fx, [data-skill-fx]:not([data-skill-fx$="-impact"])').forEach(function(n){ if (!n.getAttribute('data-skill-fx') || n.getAttribute('data-skill-fx').indexOf('impact') < 0) { n.setAttribute('data-shot-hide3', '1'); n.style.setProperty('display', 'none', 'important'); } });
          window.__fxClocks[window.__shotImpIdx].paint(${isExec ? 262 : (spec.id === 'yuhuo' ? 158 : 165)});
          document.querySelectorAll('#stage .actor.enemy').forEach(function(el){ window.__fxTest.parkActorAnims(el, 118, false); });
          window.__fxTest.parkFloats(70);
          window.__fxTest.killScreenShake();
          window.__fxTest.cleanShotStage();
          return true;
        })()`);
        await shotTo(cdp, path.join(dir, 'frame_2.png'));

        await evalJS(cdp, `(function(){
          var clocks = window.__fxClocks;
          document.querySelectorAll('[data-shot-hide3]').forEach(function(n){ n.style.removeProperty('display'); n.removeAttribute('data-shot-hide3'); });
          var w = clocks[window.__shotWakeIdx], im = clocks[window.__shotImpIdx];
          if (w) w.paint(${spec.id === 'fanjia' ? 210 : 230});
          if (im) im.paint(${isExec ? 380 : (spec.id === 'yuhuo' ? 320 : (spec.id === 'bumie_yuhuo' ? 340 : 330))});
          document.querySelectorAll('#stage .actor.enemy').forEach(function(el){ window.__fxTest.parkActorAnims(el, 300, true); });
          window.__fxTest.parkFloats(135);
          window.__fxTest.killScreenShake();
          window.__fxTest.cleanShotStage();
        })()`);
        await shotTo(cdp, path.join(dir, 'frame_3.png'));

        await evalJS(cdp, `(async function(){
          for (var t = 0; t < 60; t++) {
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
          note: 'v3.5 技能特效重制 · 批次 A 斩击族（实机 2048×1152 原帧直出，四段时序驱动）'
        }, null, 2), 'utf8');
        const boardOut = path.join(BOARD_DIR, `${code}_${spec.name}_四联分镜.png`);
        execFileSync('python', [path.join(ROOT, 'scripts', 'make-storyboard.py'), '--dir', dir, '--out', boardOut], { stdio: 'pipe' });
        const mainOut = path.join(PREVIEW_ROOT, `${code}_${spec.name}_命中.png`);
        fs.copyFileSync(path.join(dir, 'frame_2.png'), mainOut);
        ok(`批次 A 实拍输出 ${code} ${spec.name}（四联分镜 + 命中主预览）`, fs.existsSync(boardOut) && fs.existsSync(mainOut) && fs.statSync(boardOut).size > 30000, { boardOut });
      }
    }

    const failN = results.filter((r) => !r.pass).length;
    console.log(`\n批次 A 斩击族 E2E：${results.length - failN}/${results.length} PASS`);
    await cdp.close();
    process.exit(failN ? 1 : 0);
  } catch (err) {
    console.error('批次 A 斩击族 E2E 异常终止：', err && (err.stack || err.message) || err);
    try { await cdp.close(); } catch (e) {}
    process.exit(1);
  }
})();

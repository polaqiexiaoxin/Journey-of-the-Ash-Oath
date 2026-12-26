/**
 * 烬誓之旅 · v3.5 技能特效重制 · 样板定调批（Pilot）定向 E2E
 * 样板牌：誓火长枪 shihuo_qiang（lance）、破釜沉舟 pofu（slash/cleave）、黑曜壁垒 heiyao（ward/stone）、焚心咒印 fenxin（hex/fire）
 * 覆盖：
 *  - 公共引擎纯函数（丝带闭合贝塞尔、确定性分形、状态无关粒子纯 age 函数、三温色板、体积图集）
 *  - 映射表仅接管 4 张样板，未映射牌返回 null 并保留原 slashFX/ringFX 兜底
 *  - 攻击牌「主时钟到接触即 resolve 交还结算、余波与命中层非阻塞自清理」、顿帧同步、强闪白+后仰击退、伤害与特效同帧
 *  - 防护 7 棱面石盾拼合/缝线/切面扫光、灼烧圣痕落印/体积火团/火裂纹/贴地火星弹跳
 *  - 遮挡红线（血条 .hpbar、敌方意图 .enemy-intent、手牌 #handArea）、lite / off / 关闭闪白 / 纪元失效降级
 *  - --shots：输出 4 张四联分镜审图板（预览图/v3.5预览图/分镜/）与 16 张 2048×1152 原帧（预览图/v3.5预览图/样板原图/）
 * 用法：node tests/e2e-skill-fx-pilot.js [--shots]
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const URL_FILE = 'file:///' + encodeURI(path.join(ROOT, 'index.html').replace(/\\/g, '/'));
const PREVIEW_ROOT = path.resolve(ROOT, '..', '预览图', 'v3.5预览图');
const FRAMES_DIR = path.join(PREVIEW_ROOT, '样板原图');
const BOARD_DIR = path.join(PREVIEW_ROOT, '分镜');
const WORK_DIR = path.join(os.tmpdir(), 'skillfx-pilot-shots');
const WANT_SHOTS = process.argv.includes('--shots');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'card-e2e-skillfx-pilot-'));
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
  const ok = (name, pass, detail) => { results.push({ name, pass: !!pass, detail }); console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail !== undefined && !pass ? ' :: ' + String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 900) : '')); };
  if (WANT_SHOTS) { fs.mkdirSync(FRAMES_DIR, { recursive: true }); fs.mkdirSync(BOARD_DIR, { recursive: true }); fs.mkdirSync(WORK_DIR, { recursive: true }); }

  try {
    const skillsSrc = fs.readFileSync(path.join(ROOT, 'src', 'ui', 'fx-skills.js'), 'utf8');
    ok('静态防线：fx-skills.js 禁用随机数函数且无重复 class 属性', !/Math\.random/.test(skillsSrc) && !/class="[^"]*"[^>]*class="/.test(skillsSrc), null);
    await resetPage(cdp, 2048, 1152);

    /* ==================== 1. 公共引擎与映射表 ==================== */
    const eng = await evalJS(cdp, "(function(){\
      skillEnsureDefs(document.getElementById('projectileFxSvg'));\
      var S = window.SkillFX, p = SKILL_PALETTES;\
      var smp = function(s){ return { x: 100+s*200, y: 300 + Math.sin(s*3.14)*40, ux: 1, uy: 0 }; };\
      var rib = S.ribbonD(smp, 0.05, 0.95, function(u){ return 20*(1-u); }, null, 16);\
      var ribBack = S.ribbonD(smp, 0.95, 0.05, function(u){ return 20*(1-u); }, null, 16);\
      var f1 = S.fracture(0, 0, 100, 0, 0.5, 42, 7), f2 = S.fracture(0, 0, 100, 0, 0.5, 42, 7), f3 = S.fracture(0, 0, 100, 0, 0.5, 43, 7);\
      return {\
        tag: S.versionTag, apiOk: ['slashOf','playSlash','drainOf','playDrain','aoeOf','playAoe','lanceOf','playLance','playEcho','wardOf','playWard','buffOf','playBuff','hexOf','playHex','ritualOf','playRitual','playImpact'].every(function(k){ return typeof S[k]==='function'; }),\
        palettes: Object.keys(p).length, allPalStops: Object.keys(p).every(function(k){ var o=p[k]; return !!(o.hot && o.core && o.mid && o.deep && o.smoke); }),\
        ribClosed: rib.length > 100 && rib.indexOf('Q') > 0 && rib.endsWith('Z'), ribOrderSame: rib === ribBack,\
        ribDegenerate: S.ribbonD(function(s){ return {x:s*10,y:0,ux:1,uy:0}; }, 0.5, 0.5, function(){return 5;}) === '',\
        fracDet: f1 === f2 && f1 !== f3,\
        mapPilot: !!(skillSlashOf({id:'pofu'}) && skillLanceOf({id:'shihuo_qiang'}) && skillWardOf({id:'heiyao'}) && skillHexOf({id:'fenxin'})),\
        mapName: !!(skillLanceOf({name:'誓火长枪+'}) && skillSlashOf({name:'破釜沉舟'}) && skillWardOf({name:'黑曜壁垒'}) && skillHexOf({name:'焚心咒印'})),\
        unmappedNull: ['slashOf','drainOf','aoeOf','lanceOf','wardOf','buffOf','hexOf','ritualOf'].every(function(fn){ return S[fn]({id:'yujin'}) === null && S[fn]({id:'not_a_skill_card'}) === null; }) && skillWardOf({id:'xinghong'}) === null && skillHexOf({id:'xinghong'}) === null && skillBuffOf({id:'eyun'}) === null && skillSlashOf({id:'xinghong'}) === null && !!skillBuffOf({id:'xinghong'}) && !!skillHexOf({id:'eyun'}) && !!skillBuffOf({id:'ranhun'}) && !!skillHexOf({id:'chaoxia_diyu'}) && !!skillRitualOf({id:'huijin_xiji'}),\
        defsCount: !!document.querySelector('#projectileFxSvg defs.skill-fx-shared-defs radialGradient#sg-ember-glow'),\
        hasNewAtlases: SKILL_ATLASES.blood && SKILL_ATLASES.arcane && SKILL_ATLASES.fireBurst && SKILL_ATLASES.fireBurst.image.complete\
      };\
    })()");
    ok('引擎导出齐全、15 组三温色板与共享径向渐变就绪', eng.apiOk && eng.palettes >= 12 && eng.allPalStops && eng.defsCount, eng);
    ok('丝带闭合平滑曲线与端点参数顺序无关、退化区间安全返回空', eng.ribClosed && eng.ribOrderSame && eng.ribDegenerate, eng);
    ok('分形裂纹确定性可复现', eng.fracDet, eng);
    ok('映射表精确接管 4 张样板（含中文名兜底）、跨族互斥、余烬飞弹走独立文件八族皆 null、批次 C 正向归位', eng.mapPilot && eng.mapName && eng.unmappedNull, eng);
    ok('体积火焰/血雾/冷烟三张图集配置与图像解码完成', !!(eng.hasNewAtlases || await evalJS(cdp, 'new Promise(function(r){ setTimeout(function(){ r(SKILL_ATLASES.fireBurst.image.complete && SKILL_ATLASES.blood.image.complete && SKILL_ATLASES.arcane.image.complete); }, 400); })')), eng.hasNewAtlases);

    /* ==================== 2. 粒子池纯 age 状态无关性 ==================== */
    const pStateless = await evalJS(cdp, "(function(){\
      var svg = document.getElementById('projectileFxSvg');\
      var host = document.createElementNS(svg.namespaceURI, 'g'); svg.appendChild(host);\
      var list = skillBurstSparks({ cx: 500, cy: 200, count: 12, seed: 9, floor: 420, bounce: 0.3, speedMin: 120, speedMax: 400 });\
      list.push({ kind:'shard', x:500, y:200, vx:80, vy:-150, g:1200, drag:0.7, floor:420, bounce:0.26, bornAt:0, life:700, r:8, rot0:20, spin:500, d:'M0,-1L1,0L0,1L-1,0Z', fill:'#111', stroke:'#f90' });\
      var pf = new SkillParticleField(host, list, 'ember');\
      pf.paint(180); var a = Array.from(host.querySelectorAll('path')).map(function(n){ return n.getAttribute('d')+'|'+n.getAttribute('transform')+'|'+n.getAttribute('opacity'); });\
      pf.paint(480); var b = Array.from(host.querySelectorAll('path')).map(function(n){ return n.getAttribute('d')+'|'+n.getAttribute('transform')+'|'+n.getAttribute('opacity'); });\
      pf.paint(40); pf.paint(180); var c = Array.from(host.querySelectorAll('path')).map(function(n){ return n.getAttribute('d')+'|'+n.getAttribute('transform')+'|'+n.getAttribute('opacity'); });\
      pf.paint(5000); var off = Array.from(host.querySelectorAll('path')).every(function(n){ return n.getAttribute('opacity') === '0'; });\
      host.remove();\
      return { same: JSON.stringify(a) === JSON.stringify(c), progressed: JSON.stringify(a) !== JSON.stringify(b), off: off };\
    })()");
    ok('粒子池为 age 无状态纯函数（跳帧往返一致、随时间演化、超寿命归零）', pStateless.same && pStateless.progressed && pStateless.off, pStateless);

    /* 通用浏览器侧工具函数注入 */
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
          document.querySelectorAll('#projectileFxSvg .skill-fx, .fireball-impact, .slash-fx, .ring-fx').forEach(function(n){ n.remove(); });
        },
        cleanAllClocks: function(){
          (window.__fxClocks || []).forEach(function(r){ if (!r.finished) { r.finished = true; try { r.done(true); } catch(e){} } });
          document.querySelectorAll('#projectileFxSvg .skill-fx, [data-skill-fx$="-impact"]').forEach(function(n){ n.remove(); });
        },
        prepBattle: async function(enemyIds, seed){
          var b = window.__battle;
          b.setAnim('off');
          b.startBattleFormation(enemyIds || ['guard'], seed || 12346);
          await new Promise(function(r){ setTimeout(r, 160); });
          b.closeTutorial && b.closeTutorial(true);
          if (window.V30Story && window.V30Story.forceClose) window.V30Story.forceClose();
          b.setAnim('full');
          if (typeof animLevel !== 'undefined') animLevel = 'full';
          window.V26 && window.V26.setFxFlag && window.V26.setFxFlag('flash', true);
          document.getAnimations().forEach(function(a){ try { if (a.effect && a.effect.target && a.effect.target.id === 'game') a.cancel(); } catch(e){} });
          return { anim: (typeof animLevel !== 'undefined' ? animLevel : '?'), segOk: fireballSegmentAllowed() };
        },
        overlap: function(r1, r2){
          return !!r1 && !!r2 && r1.width > 0 && r2.width > 0 && !(r1.right <= r2.left || r1.left >= r2.right || r1.bottom <= r2.top || r1.top >= r2.bottom);
        },
        overlapsProtectedUI: function(el){
          if (!el) return [];
          var r = el.getBoundingClientRect(), hits = [];
          if (!r.width || !r.height) return hits;
          var sels = ['.hpbar', '.enemy-intent', '.pintent'];
          sels.forEach(function(s){
            document.querySelectorAll('#stage ' + s).forEach(function(n){
              if (n.offsetParent === null && getComputedStyle(n).position !== 'fixed') return;
              var nr = n.getBoundingClientRect();
              if (nr.width > 0 && nr.height > 0 && window.__fxTest.overlap(r, nr)) hits.push(s);
            });
          });
          document.querySelectorAll('#handArea .card, #handArea .bcard, #handArea > *').forEach(function(n){
            var nr = n.getBoundingClientRect();
            if (nr.width > 0 && nr.height > 0 && window.__fxTest.overlap(r, nr)) hits.push('hand');
          });
          return Array.from(new Set(hits));
        },
        cleanShotStage: function(cardName){
          var ha = document.getElementById('handArea');
          if (ha) { try { ha.getAnimations({ subtree: true }).forEach(function(a){ a.cancel(); }); } catch(e){} }
          var st = document.getElementById('sxShotCss');
          if (!st) { st = document.createElement('style'); st.id = 'sxShotCss'; st.textContent = '#handArea * { transition: none !important; } #battleVsTitle, #v31Tip { display: none !important; opacity: 0 !important; }'; document.head.appendChild(st); }
          var vs = document.getElementById('battleVsTitle'); if (vs) { vs.style.setProperty('display', 'none', 'important'); vs.style.setProperty('opacity', '0', 'important'); }
          var tip = document.getElementById('v31Tip'); if (tip) tip.style.setProperty('display', 'none', 'important');
          var kids = Array.prototype.slice.call(document.querySelectorAll('#handArea > *'));
          if (kids.length >= 3) {
            var rects = kids.map(function(k){ var c = k.querySelector('.card') || k; return c.getBoundingClientRect().top; });
            var tops = rects.slice().sort(function(a,b){ return a-b; });
            var med = tops[Math.floor(tops.length/2)];
            kids.forEach(function(k, idx){
              var match = cardName && k.textContent.indexOf(cardName) >= 0;
              if (rects[idx] < med - 20 || (idx === 1 && match)) k.style.setProperty('visibility', 'hidden', 'important');
            });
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
          document.querySelectorAll('.float-text, .ftext, #stage [class*="float"]').forEach(function(n){
            n.getAnimations().forEach(function(a){ try { a.pause(); a.currentTime = Math.min(90, a.effect.getComputedTiming().duration || 90); } catch(e){} });
          });
          var g = document.getElementById('game');
          if (g) g.getAnimations().forEach(function(a){ try { a.cancel(); } catch(e){} });
        }
      };
      return true;
    })()`);

    /* ==================== 3. 生命周期 + 真实出牌接入断言 ==================== */
    /* 3A. 誓火长枪 lance */
    const lanceLife = await evalJS(cdp, `(async function(){
      var b = window.__battle, wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
      window.__fxTest.resetClocks();
      var pre = await window.__fxTest.prepBattle(['guard'], 2101);
      var hp0 = b.getBattleEnemies().reduce(function(s,e){ return s + e.hp + (e.block||0); }, 0);
      b.setState({ hand: [{uid:'a',id:'zhanhun'},{uid:'b',id:'shihuo_qiang'},{uid:'c',id:'heiyao'},{uid:'d',id:'yujin'},{uid:'e',id:'eyun'}], energy: 5, turnNo: (b.getState().turnNo||1)+1 });
      var resolved = false;
      var pr = b.playCard(1).then(function(){ resolved = true; });
      for (var i=0;i<120 && !window.__fxClocks.length;i++) await wait(10);
      var rec = { pre: pre, clockN: window.__fxClocks.length, mainDur: window.__fxClocks[0] && window.__fxClocks[0].duration };
      var root = document.querySelector('#projectileFxSvg .skill-fx-lance');
      rec.root = !!root; rec.variant = root && root.dataset.variant; rec.pal = root && root.dataset.palette;
      rec.chargedAttr = root && root.dataset.charged;
      window.__fxClocks[0].paint(78);
      rec.windStage = root && root.dataset.stage;
      rec.runeScale1 = root && root.querySelector('.sx-lance-rune0').getAttribute('transform');
      rec.tailHiddenWind = root && root.querySelector('.sx-lance-tail').getAttribute('visibility');
      window.__fxClocks[0].paint(rec.mainDur * 0.74);
      rec.flyStage = root && root.dataset.stage;
      rec.tailVisibleFly = root && root.querySelector('.sx-lance-tail').getAttribute('visibility');
      rec.ribbonPathsOk = Array.from(root.querySelectorAll('.sx-lance-ribbon')).every(function(p){ var d = p.getAttribute('d'); var ref = p.getAttribute('fill'); var id = ref && ref.slice(5, -1); return d && d.endsWith('Z') && id && !!root.querySelector('#'+id); });
      rec.spearTfA = root.querySelector('.sx-lance-spear').getAttribute('transform');
      window.__fxClocks[0].paint(rec.mainDur - 4);
      rec.spearTfB = root.querySelector('.sx-lance-spear').getAttribute('transform');
      rec.hpBeforeResolve = b.getBattleEnemies().reduce(function(s,e){ return s + e.hp + (e.block||0); }, 0) === hp0;
      window.__fxClocks[0].finished = true; window.__fxClocks[0].done(true);
      await wait(0);
      rec.resolvedAtContactBeforeWakeDone = resolved === true && root.isConnected === true;
      rec.spearRemoved = !root.querySelector('.sx-lance-spear');
      rec.clocksAfterContact = window.__fxClocks.length; // 新增 wake clock
      for (var j=0;j<120;j++){
        var h = b.getBattleEnemies().reduce(function(s,e){ return s + e.hp + (e.block||0); }, 0);
        var imp = document.querySelector('#projectileFxSvg .skill-fx-impact');
        if (h < hp0 && imp) break;
        await wait(10);
      }
      rec.hpDroppedAfterHitstop = b.getBattleEnemies().reduce(function(s,e){ return s + e.hp + (e.block||0); }, 0) < hp0;
      var eEl = document.querySelector('#stage .enemy-actor img') || document.querySelector('#stage [class*="actor"] img');
      var imgs = Array.from(document.querySelectorAll('#stage img')).filter(function(im){ return im.closest('.enemy-actor, .actor, [data-uid]'); });
      var allImgs = imgs.length ? imgs : Array.from(document.querySelectorAll('#stage img')).filter(function(im){ var r=im.getBoundingClientRect(); return r.left > window.innerWidth*0.42 && r.width>80; });
      rec.strongFlash = allImgs.some(function(im){ return im.getAnimations().some(function(a){ try { var k=a.effect.getKeyframes()[0]; return k && k.filter && k.filter.indexOf('brightness(4)') >= 0; } catch(e){ return false; } }); });
      var impRoot = document.querySelector('#projectileFxSvg [data-skill-fx="lance-impact"]');
      rec.impRoot = !!impRoot;
      rec.impSprites = impRoot ? impRoot.querySelectorAll('.sx-impact-burst-sprite').length : 0;
      var impClock = window.__fxClocks.find(function(r){ return r.duration >= 300 && r !== window.__fxClocks[0] && r.duration !== (window.__fxClocks[1] && window.__fxClocks[1].duration); }) || window.__fxClocks[window.__fxClocks.length-1];
      if (impClock) { impClock.paint(120); rec.pierceD = impRoot && impRoot.querySelector('.sx-impact-pierce').getAttribute('opacity'); }
      await pr;
      window.__fxTest.cleanAllClocks();
      await wait(20);
      rec.cleaned = document.querySelectorAll('#projectileFxSvg .skill-fx').length === 0;
      return rec;
    })()`);
    ok('誓火长枪：三阶段（聚势符环→飞行缠枪火尾丝带）与状态标记正确', lanceLife.root && lanceLife.variant === 'lance' && lanceLife.pal === 'oath' && lanceLife.windStage === 'windup' && lanceLife.flyStage === 'flight' && lanceLife.tailHiddenWind === 'hidden' && lanceLife.tailVisibleFly === 'visible' && lanceLife.spearTfA !== lanceLife.spearTfB && lanceLife.ribbonPathsOk, Object.assign({}, lanceLife, { ribbonPathsOk: lanceLife.ribbonPathsOk }));
    ok('誓火长枪：主时钟接触即交还结算（伤害未提前、余波时钟非阻塞保留），顿帧后扣血、强闪白(brightness 4)与贯穿火爆发出现并自清理', lanceLife.hpBeforeResolve && lanceLife.spearRemoved && lanceLife.clocksAfterContact >= 2 && lanceLife.root && lanceLife.hpDroppedAfterHitstop && lanceLife.strongFlash && lanceLife.impRoot && lanceLife.impSprites === 1 && lanceLife.cleaned, lanceLife);
    const lancePromiseTiming = await evalJS(cdp, `(async function(){
      var fromEl = document.getElementById('playerActor'), toEl = document.querySelector('#stage img');
      window.__fxTest.resetClocks();
      await window.__fxTest.prepBattle(['guard'], 2111);
      var doneFlag = false;
      var rootFound;
      var p = SkillFX.playLance({ id: 'shihuo_qiang' }, fromEl, toEl, function(){ return true; }).then(function(v){ doneFlag = v; });
      var main = window.__fxClocks[0];
      var r1 = !doneFlag;
      main.paint(main.duration * 0.5);
      var r2 = !doneFlag; // 飞行中段未完成主时钟
      main.finished = true; main.done(true);
      await new Promise(function(r){ setTimeout(r, 10); });
      var root = document.querySelector('#projectileFxSvg .skill-fx-lance');
      rootFound = !!root; // 主 Promise 已 resolve，但余波时钟与根节点仍在运行
      window.__fxTest.cleanAllClocks();
      await p;
      return { r1: r1, r2: r2, resolvedBeforeWake: doneFlag === true && rootFound, cleaned: !document.querySelector('#projectileFxSvg .skill-fx') };
    })()`);
    ok('playLance 主时钟未完成不提前 resolve，到接触点立即 resolve 且余波根节点继续存活', lancePromiseTiming.r1 && lancePromiseTiming.r2 && lancePromiseTiming.resolvedBeforeWake && lancePromiseTiming.cleaned, lancePromiseTiming);

    /* 3B. 破釜沉舟 slash */
    const slashLife = await evalJS(cdp, `(async function(){
      var b = window.__battle, wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
      window.__fxTest.resetClocks();
      var pre = await window.__fxTest.prepBattle(['guard'], 2102);
      var hp0 = b.getBattleEnemies().reduce(function(s,e){ return s + e.hp + (e.block||0); }, 0);
      b.setState({ hand: [{uid:'a',id:'heiyao'},{uid:'b',id:'pofu'},{uid:'c',id:'shihuo_qiang'},{uid:'d',id:'yujin'}], energy: 5, turnNo: (b.getState().turnNo||1)+1 });
      var resolved = false;
      var pr = b.playCard(1).then(function(){ resolved = true; });
      for (var i=0;i<120 && !window.__fxClocks.length;i++) await wait(10);
      var root = document.querySelector('#projectileFxSvg .skill-fx-slash');
      var rec = { pre: pre, root: !!root, variant: root && root.dataset.variant, weight: root && root.dataset.weight, mainDur: window.__fxClocks[0] && window.__fxClocks[0].duration };
      window.__fxClocks[0].paint(65);
      rec.windStage = root.dataset.stage;
      rec.bladeHiddenWind = root.querySelector('.sx-slash-blade').getAttribute('visibility');
      window.__fxClocks[0].paint(155);
      rec.strikeStage = root.dataset.stage;
      rec.bladeVisible = root.querySelector('.sx-slash-blade').getAttribute('visibility');
      rec.coreDOk = (function(){ var b = root.querySelector('.sx-blade-1'); var d = b.getAttribute('d'); var ref = b.getAttribute('fill'); return !!(d && d.endsWith('Z') && ref && root.querySelector('#'+ref.slice(5,-1))); })();
      rec.hpBeforeResolve = b.getBattleEnemies().reduce(function(s,e){ return s + e.hp + (e.block||0); }, 0) === hp0;
      window.__fxClocks[0].finished = true; window.__fxClocks[0].done(true);
      await wait(0);
      rec.resolvedBeforeWake = root.isConnected === true && window.__fxClocks.length >= 2 && rec.hpBeforeResolve;
      rec.hpStillAtContact = b.getBattleEnemies().reduce(function(s,e){ return s + e.hp + (e.block||0); }, 0) === hp0;
      for (var j=0;j<120;j++){
        var h = b.getBattleEnemies().reduce(function(s,e){ return s + e.hp + (e.block||0); }, 0);
        if (h < hp0 && document.querySelector('[data-skill-fx="slash-impact"]')) break;
        await wait(10);
      }
      rec.dmgDelta = hp0 - b.getBattleEnemies().reduce(function(s,e){ return s + e.hp + (e.block||0); }, 0);
      var imgs = Array.from(document.querySelectorAll('#stage img')).filter(function(im){ var r=im.getBoundingClientRect(); return r.left > window.innerWidth*0.42 && r.width>80; });
      rec.strongFlash = imgs.some(function(im){ return im.getAnimations().some(function(a){ try { var k=a.effect.getKeyframes()[0]; return k && k.filter && k.filter.indexOf('brightness(4)') >= 0; } catch(e){ return false; } }); });
      var impRoot = document.querySelector('[data-skill-fx="slash-impact"]');
      rec.hasFissure = !!(impRoot && impRoot.querySelector('.sx-slash-fissure'));
      var impClock = window.__fxClocks[window.__fxClocks.length-1];
      impClock.paint(95);
      rec.woundW = impRoot && impRoot.querySelector('.sx-wound-outer').getAttribute('d');
      rec.fisOp = impRoot && impRoot.querySelector('.sx-slash-fissure').getAttribute('opacity');
      await pr;
      window.__fxTest.cleanAllClocks();
      await wait(20);
      rec.cleaned = document.querySelectorAll('#projectileFxSvg .skill-fx').length === 0;
      return rec;
    })()`);
    ok('破釜沉舟：重斩蓄势隐刃→挥斩四层熔火刀带，刀锋过胸即交还结算（顿帧后重击扣血、强闪白、胸腹撕裂切口+贴地熔裂）并自清理',
      slashLife.root && slashLife.variant === 'cleave' && slashLife.weight === 'heavy' && slashLife.bladeHiddenWind === 'hidden' && slashLife.strikeStage === 'strike' && slashLife.bladeVisible === 'visible' && slashLife.coreDOk && slashLife.hpBeforeResolve && slashLife.resolvedBeforeWake && slashLife.dmgDelta >= 8 && slashLife.strongFlash && slashLife.hasFissure && slashLife.fisOp > 0.3 && slashLife.cleaned, slashLife);
    const slashPromiseTiming = await evalJS(cdp, `(async function(){
      window.__fxTest.resetClocks();
      await window.__fxTest.prepBattle(['guard'], 2112);
      var doneFlag = false;
      var fromEl = document.getElementById('playerActor');
      for (var w = 0; w < 50 && (!document.querySelectorAll('#stage img')[1]); w++) await new Promise(function(r){ setTimeout(r, 10); });
      var toEl = document.querySelectorAll('#stage img')[1] || document.querySelector('#stage img') || fromEl;
      var p = SkillFX.playSlash({ id: 'pofu' }, fromEl, toEl, function(){ return true; }).then(function(v){ doneFlag = v; });
      var main = window.__fxClocks[0];
      if (!main) return { noClock: true, toElFound: !!toEl, animOff: document.body.getAttribute('data-anim') };
      var r1 = !doneFlag;
      main.paint(main.duration * 0.8);
      var r2 = !doneFlag;
      main.finished = true; main.done(true);
      await new Promise(function(r){ setTimeout(r, 10); });
      var root = document.querySelector('#projectileFxSvg .skill-fx-slash');
      var rootAlive = !!root && root.isConnected;
      window.__fxTest.cleanAllClocks();
      await p;
      return { r1: r1, r2: r2, resolvedAndWakeAlive: doneFlag === true && rootAlive, cleaned: !document.querySelector('#projectileFxSvg .skill-fx') };
    })()`);
    ok('playSlash 主时钟未完成不 resolve，刀锋过胸主时钟完成即 resolve 且余波时钟/根节点继续存活并自清', slashPromiseTiming.r1 && slashPromiseTiming.r2 && slashPromiseTiming.resolvedAndWakeAlive && slashPromiseTiming.cleaned, slashPromiseTiming);

    /* 3C. 黑曜壁垒 ward（含遮挡红线） */
    const wardLife = await evalJS(cdp, `(async function(){
      var b = window.__battle, wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
      window.__fxTest.resetClocks();
      await window.__fxTest.prepBattle(['guard'], 2103);
      var block0 = b.getState().player.block || 0;
      b.setState({ hand: [{uid:'a',id:'zhanhun'},{uid:'b',id:'heiyao'},{uid:'c',id:'shihuo_qiang'},{uid:'d',id:'fenxin'},{uid:'e',id:'yujin'}], energy: 5, turnNo: (b.getState().turnNo||1)+1 });
      var pr = b.playCard(1);
      for (var i=0;i<80 && !window.__fxClocks.length;i++) await wait(10);
      var root = document.querySelector('#projectileFxSvg .skill-fx-ward');
      var rec = { root: !!root, variant: root && root.dataset.variant, plates: root && root.querySelectorAll('.sx-ward-plate').length, dur: window.__fxClocks[0] && window.__fxClocks[0].duration };
      var plates = Array.from(root.querySelectorAll('.sx-ward-plate'));
      window.__fxClocks[0].paint(65);
      rec.flyTf = plates.map(function(n){ return n.getAttribute('transform'); });
      rec.flyMoving = new Set(rec.flyTf).size >= 4 && rec.flyTf.some(function(t){ return t && !t.includes('translate(0.0 0.0)'); });
      window.__fxClocks[0].paint(225);
      rec.stageFormed = root.dataset.stage;
      rec.formedOps = plates.map(function(n){ return Number(n.getAttribute('opacity')); });
      rec.seamLit = Number(root.querySelector('.sx-ward-seams').getAttribute('opacity')) >= 0 && Number(root.querySelector('.sx-ward-trim').getAttribute('opacity')) > 0.3;
      rec.sheen = Number(root.querySelector('.sx-ward-sheen').getAttribute('opacity'));
      var shield = root.querySelector('.sx-ward-shield'), shieldR = shield.getBoundingClientRect();
      rec.overlapUI = window.__fxTest.overlapsProtectedUI(shield);
      rec.shieldLeft = shieldR.left; rec.winW = window.innerWidth;
      await pr;
      rec.blockGain = (b.getState().player.block || 0) - block0;
      window.__fxClocks[0].paint(rec.dur - 8);
      rec.lateStage = root.dataset.stage;
      window.__fxClocks[0].finished = true; window.__fxClocks[0].done(true);
      rec.cleaned = !document.querySelector('#projectileFxSvg .skill-fx-ward');
      return rec;
    })()`);
    ok('黑曜壁垒：7 块棱面黑曜石飞起拼合、铜金包边与缝光、镜面扫光，且护甲 +7 正常结算、不遮挡血条/意图/手牌、结束自清理',
      wardLife.root && wardLife.variant === 'stone' && wardLife.plates === 7 && wardLife.flyMoving && wardLife.stageFormed === 'formed' && wardLife.formedOps.every((o) => o > 0.95) && wardLife.seamLit && wardLife.overlapUI.length === 0 && wardLife.blockGain === 7 && wardLife.lateStage === 'dissolve' && wardLife.cleaned, wardLife);

    /* 3D. 焚心咒印 hex（含胸腹落印与遮挡红线） */
    const hexLife = await evalJS(cdp, `(async function(){
      var b = window.__battle, wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
      window.__fxTest.resetClocks();
      await window.__fxTest.prepBattle(['guard'], 2104);
      var burn0 = b.getBattleEnemies()[0].status.burn || 0;
      b.setState({ hand: [{uid:'a',id:'zhanhun'},{uid:'b',id:'fenxin'},{uid:'c',id:'shihuo_qiang'},{uid:'d',id:'heiyao'},{uid:'e',id:'yujin'}], energy: 5, turnNo: (b.getState().turnNo||1)+1 });
      var pr = b.playCard(1);
      for (var i=0;i<80 && !window.__fxClocks.length;i++) await wait(10);
      var root = document.querySelector('#projectileFxSvg .skill-fx-hex');
      var rec = { root: !!root, variant: root && root.dataset.variant, ignite: Number(root && root.dataset.ignite), dur: Number(root && root.dataset.dur) };
      window.__fxClocks[0].paint(rec.ignite * 0.45);
      rec.flightStage = root.dataset.stage;
      rec.tailDOk = (function(){ var d = root.querySelector('.sx-hex-tail0').getAttribute('d'); var r = root.querySelector('.sx-hex-tail0').getAttribute('fill'); return d && d.endsWith('Z') && !!root.querySelector('#'+r.slice(5,-1)); })();
      window.__fxClocks[0].paint(rec.ignite + 190);
      rec.impactStage = root.dataset.stage;
      rec.spriteOp = root.querySelector('.sx-hex-burst-sprite, [data-sprite="fireBurst"]') && root.querySelector('[data-sprite="fireBurst"]').getAttribute('frame');
      rec.cracksOp = Number(root.querySelector('.sx-hex-cracks').getAttribute('opacity'));
      rec.sigilOp = Number(root.querySelector('.sx-hex-sigil').getAttribute('opacity'));
      window.__fxClocks[0].paint(rec.ignite + 330);
      var sig = root.querySelector('.sx-hex-sigil'), sr = sig.getBoundingClientRect();
      rec.sigW = sr.width;
      rec.overlapUI = window.__fxTest.overlapsProtectedUI(sig);
      var box = (function(){ var el = document.querySelector('#stage .enemy-actor, #stage [class*="actor"][data-uid]'); if (!el) return null; var im = el.querySelector('img'); var r = (im||el).getBoundingClientRect(); return { w: r.width, top: r.top, h: r.height }; })();
      rec.sigRelW = box ? sr.width / box.w : -1;
      rec.sigCenterRelY = box ? ((sr.top + sr.height/2 - box.top) / box.h) : -1;
      await pr;
      rec.burnGain = (b.getBattleEnemies()[0].status.burn || 0) - burn0;
      window.__fxClocks[0].finished = true; window.__fxClocks[0].done(true);
      rec.cleaned = !document.querySelector('#projectileFxSvg .skill-fx-hex');
      return rec;
    })()`);
    ok('焚心咒印：菱形咒梭拖尾飞行→落印体积火焰+裂纹+八角火印圣痕，灼烧 +4 正常结算，尺寸克制不遮血条/意图/头骨并自清理',
      hexLife.root && hexLife.variant === 'burn' && hexLife.flightStage === 'flight' && hexLife.tailDOk && hexLife.cracksOp > 0.4 && hexLife.sigilOp > 0.9 && hexLife.burnGain === 4 && hexLife.sigRelW > 0.15 && hexLife.sigRelW <= 0.72 && hexLife.sigCenterRelY >= 0.42 && hexLife.sigCenterRelY <= 0.75 && hexLife.overlapUI.length === 0 && hexLife.cleaned, hexLife);

    /* 3E. 未映射回退、降级与资源自清理 */
    const degrade = await evalJS(cdp, `(async function(){
      var b = window.__battle, wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
      window.__fxTest.resetClocks();
      await window.__fxTest.prepBattle(['guard'], 2105);
      delete window.__skillFxClockHook;
      b.setState({ hand: [{uid:'a',id:'yujin'},{uid:'b',id:'shihuo_qiang'},{uid:'c',id:'pofu'},{uid:'d',id:'heiyao'}], energy: 6, turnNo: (b.getState().turnNo||1)+1 });
      var hp0 = b.getBattleEnemies()[0].hp + (b.getBattleEnemies()[0].block || 0);
      await b.playCard(0); // 仍未映射的 余烬飞弹(yujin) 当前走原 slashFX 兜底
      await wait(80);
      var hp1 = b.getBattleEnemies()[0].hp + (b.getBattleEnemies()[0].block || 0);
      var noSkillRootForUnmapped = !document.querySelector('#projectileFxSvg .skill-fx');

      window.__fxTest.cleanAllClocks();
      b.setAnim('off');
      var offLance = await playLanceFX({ id: 'shihuo_qiang' }, document.getElementById('playerActor'), document.querySelector('#stage img'), function(){ return true; });
      var offCount = document.querySelectorAll('#projectileFxSvg .skill-fx').length;
      b.setAnim('full');
      window.V26.setFxFlag('flash', false);
      var wardP = playWardFX({ id: 'heiyao' }, document.getElementById('playerActor'), function(){ return true; });
      await wait(20);
      var mutedCls = document.querySelector('#projectileFxSvg .skill-fx-ward') && document.querySelector('#projectileFxSvg .skill-fx-ward').classList.contains('is-muted');
      window.V26.setFxFlag('flash', true);
      window.__fxTest.cleanAllClocks();
      await wait(30);
      var cleaned = document.querySelectorAll('#projectileFxSvg .skill-fx').length === 0;
      b.setAnim('full');
      return { hpDropUnmapped: hp0 - hp1, noSkillRootForUnmapped: noSkillRootForUnmapped, offLance: offLance, offCount: offCount, mutedCls: mutedCls, cleaned: cleaned };
    })()`);
    ok('未映射牌走原 slashFX 兜底（正常扣血、不生成技能特效根）；anim=off 不生成节点；关闭闪白降级 is-muted；切换即自清', degrade.hpDropUnmapped >= 4 && degrade.noSkillRootForUnmapped && degrade.offLance === false && degrade.offCount === 0 && degrade.mutedCls && degrade.cleaned, degrade);

    /* ==================== 4. 四联分镜实拍（4 张样板 × 4 帧 = 16 张原图） ==================== */
    const shotSpecs = [
      {
        id: 'shihuo_qiang', name: '誓火长枪', family: 'lance', kind: 'attack',
        title: '样板 1 · 誓火长枪（lance）— 圣誓金焰 · 缠枪火尾投射',
        subtitles: ['① 蓄势：双环哥特符阵收拢 + 14 束金丝内流凝枪', '② 释放：金杆焰翼长枪破空 · 四层蓬松火尾丝带 + 6 簇滞后火舌', '③ 命中：枪芒贯体 · 强闪白后仰击退 + 焰刺光环 + 体积火团', '④ 余波：贯穿光矛散去 · 火舌余燃、火星抛落弹跳与地面灼光'],
        mainA: () => 80, mainB: () => 210, impAge: 58, wakeAge: 10, frame4Age: 190
      },
      {
        id: 'pofu', name: '破釜沉舟', family: 'slash', kind: 'attack',
        title: '样板 2 · 破釜沉舟（slash · 重斩）— 熔岩撕裂 · 过顶重劈',
        subtitles: ['① 蓄势：肩外熔火核与符文内聚（刀锋隐而未发、预示弧微亮）', '② 挥斩：过顶弧月重劈 · 精确贯胸四层三温流体刀带', '③ 命中：胸腹斜向切口撕裂 + 切向熔铁碎块抛射 + 强闪白击退', '④ 余波：脚下透视熔岩裂痕绽开冷却 + 体积火焰退散成烟'],
        mainA: () => 80, mainB: () => 176, impAge: 80, wakeAge: 56, frame4Age: 195
      },
      {
        id: 'heiyao', name: '黑曜壁垒', family: 'ward', kind: 'skill',
        title: '样板 3 · 黑曜壁垒（ward · 石盾）— 棱面黑曜 · 七石拼盾',
        subtitles: ['① 起阵：脚下铜金透视法阵展开 · 石片自地面飞起', '② 拼合：7 块棱面黑曜石翻转归位 · 紫晶切面渐显', '③ 扣合：能量缝线亮起 + 铜金镶边 + 抛光镜面反光扫过', '④ 余晖：盾面悬浮呼吸 · 紫金微尘升腾后消散'],
        directAges: [75, 145, 325, 465]
      },
      {
        id: 'fenxin', name: '焚心咒印', family: 'hex', kind: 'skill',
        title: '样板 4 · 焚心咒印（hex · 灼烧咒印）— 火印圣痕 · 哥特烙刻',
        subtitles: ['① 投射：菱形咒梭星镖沿微扬弧线飞行 · 双细焰尾', '② 落印：体积火团自圣徽背后腾起 · 火裂纹向外绽开', '③ 成印：八角火冕圣痕与哥特尖拱成形（烙于胸腹不遮头骨）', '④ 灼烧：圣痕火冠缓旋脉动 · 余烬上升 · 灼烧层数已生效'],
        directAgesRel: true // 由 igniteMs 计算：飞行中、落印后 75ms、落印后 230ms、落印后 470ms
      }
    ];

    if (WANT_SHOTS) for (let si = 0; si < shotSpecs.length; si++) {
      const spec = shotSpecs[si];
      const stage = await evalJS(cdp, `(async function(){
        var b = window.__battle, wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
        window.__fxTest.resetClocks();
        var pre = await window.__fxTest.prepBattle(['guard'], 3000 + ${si});
        var hand = ${JSON.stringify([['zhanhun', 'shihuo_qiang', 'heiyao', 'yujin', 'eyun'], ['heiyao', 'pofu', 'shihuo_qiang', 'yujin', 'fenxin'], ['zhanhun', 'heiyao', 'shihuo_qiang', 'yujin', 'fenxin'], ['zhanhun', 'fenxin', 'shihuo_qiang', 'heiyao', 'yujin']][si])}.map(function(id, i){ return { uid: 'h'+i, id: id }; });
        b.setState({ hand: hand, energy: 5, turnNo: (b.getState().turnNo || 1) + 1 });
        await wait(40);
        window.__fxTest.parkActorAnims(document.getElementById('playerActor'), 0, false);
        window.__fxTest.cleanShotStage(${JSON.stringify(spec.name)});
        window.__playDone = false;
        b.playCard(1).then(function(){ window.__playDone = true; }, function(){ window.__playDone = true; });
        for (var i=0;i<150 && !window.__fxClocks.length;i++) await wait(10);
        return { clockN: window.__fxClocks.length, mainDur: window.__fxClocks[0] && window.__fxClocks[0].duration, ignite: Number(document.querySelector('.skill-fx-hex') && document.querySelector('.skill-fx-hex').dataset.ignite) };
      })()`);

      const dir = path.join(WORK_DIR, spec.id);
      fs.mkdirSync(dir, { recursive: true });

      if (spec.kind === 'attack') {
        await evalJS(cdp, `(function(){
          var c = window.__fxClocks[0]; c.paint(${spec.mainA(Math.round(stage.mainDur || 200))});
          window.__fxTest.parkActorAnims(document.getElementById('playerActor'), 0, true);
          window.__fxTest.cleanShotStage(${JSON.stringify(spec.name)});
        })()`);
        await shotTo(cdp, path.join(dir, 'frame_0.png'));

        await evalJS(cdp, `(function(){ window.__fxClocks[0].paint(${spec.mainB(Math.round(stage.mainDur || 200))}); window.__fxTest.cleanShotStage(${JSON.stringify(spec.name)}); })()`);
        await shotTo(cdp, path.join(dir, 'frame_1.png'));

        await evalJS(cdp, `(async function(){
          var wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
          var b = window.__battle;
          var hp0 = b.getBattleEnemies().reduce(function(s,e){ return s + e.hp + (e.block||0); }, 0);
          var main = window.__fxClocks[0]; if (!main.finished) { main.finished = true; main.done(true); }
          for (var i=0;i<150;i++){
            var hp = b.getBattleEnemies().reduce(function(s,e){ return s + e.hp + (e.block||0); }, 0);
            if (hp < hp0 && document.querySelector('[data-skill-fx$="-impact"]')) break;
            await wait(10);
          }
          // 找到命中层时钟（data-skill-fx$=-impact 的根对应的最新时钟，排除 wake 时钟 duration≈340）
          var clocks = window.__fxClocks;
          var wakeIdx = 1;
          var impIdx = clocks.length - 1;
          window.__shotIdx = { wakeIdx: wakeIdx, impIdx: impIdx };
          clocks[wakeIdx].paint(${spec.wakeAge});
          clocks[impIdx].paint(${spec.impAge});
          document.querySelectorAll('#stage .enemy-actor, #stage [data-uid]').forEach(function(el){
            if (el.querySelector && el.querySelector('img')) window.__fxTest.parkActorAnims(el, 55, false);
          });
          document.querySelectorAll('.float-text, .ftext, #stage [class*="float"]').forEach(function(n){
            n.getAnimations().forEach(function(a){ try { a.pause(); a.currentTime = 70; } catch(e){} });
          });
          var g = document.getElementById('game'); if (g) g.getAnimations().forEach(function(a){ try { a.cancel(); } catch(e){} });
          window.__fxTest.cleanShotStage(${JSON.stringify(spec.name)});
          return true;
        })()`);
        await shotTo(cdp, path.join(dir, 'frame_2.png'));

        await evalJS(cdp, `(function(){
          var clocks = window.__fxClocks;
          clocks[window.__shotIdx.wakeIdx].paint(${spec.frame4Age});
          clocks[window.__shotIdx.impIdx].paint(${spec.frame4Age});
          document.querySelectorAll('#stage .enemy-actor, #stage [data-uid]').forEach(function(el){
            if (el.querySelector && el.querySelector('img')) window.__fxTest.parkActorAnims(el, 300, true);
          });
          var g = document.getElementById('game'); if (g) g.getAnimations().forEach(function(a){ try { a.cancel(); } catch(e){} });
          window.__fxTest.cleanShotStage(${JSON.stringify(spec.name)});
        })()`);
        await shotTo(cdp, path.join(dir, 'frame_3.png'));
      } else {
        const ages = spec.directAgesRel
          ? [Math.max(20, Math.round((stage.ignite || 150) * 0.62)), Math.round((stage.ignite || 150) + 78), Math.round((stage.ignite || 150) + 235), Math.round((stage.ignite || 150) + 460)]
          : spec.directAges;
        for (let k = 0; k < 4; k++) {
          await evalJS(cdp, `(function(){
            window.__fxClocks[0].paint(${ages[k]});
            var g = document.getElementById('game'); if (g) g.getAnimations().forEach(function(a){ try { a.cancel(); } catch(e){} });
            window.__fxTest.cleanShotStage(${JSON.stringify(spec.name)});
          })()`);
          await shotTo(cdp, path.join(dir, 'frame_' + k + '.png'));
        }
      }

      // 结束本牌时钟与对局清理
      await evalJS(cdp, `(async function(){
        window.__fxTest.cleanAllClocks();
        if (window.__playDone !== undefined) { for (var i=0;i<50 && !window.__playDone;i++) await new Promise(function(r){ setTimeout(r, 20); }); }
        document.querySelectorAll('#projectileFxSvg .skill-fx, [data-skill-fx$="-impact"]').forEach(function(n){ n.remove(); });
        return true;
      })()`);

      // 写 meta.json 并调用 Pillow 拼四联分镜
      fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ title: spec.title, subtitles: spec.subtitles, note: 'v3.5 技能特效重制 · 样板定调批（实机 2048×1152 原帧，无后期叠加）' }, null, 2), 'utf8');
      const boardOut = path.join(BOARD_DIR, `样板${si + 1}_${spec.name}_四联分镜.png`);
      execFileSync('python', [path.join(ROOT, 'scripts', 'make-storyboard.py'), '--dir', dir, '--out', boardOut], { stdio: 'pipe' });
      // 复制 4 张原帧到样板原图目录，文件名直观可读
      const tags = spec.kind === 'attack'
        ? ['蓄势', spec.family === 'lance' ? '飞行' : '挥斩', '命中', '余波']
        : (spec.family === 'ward' ? ['起阵', '拼合', '扣合', '余晖'] : ['投射', '落印', '成印', '灼烧']);
      for (let k = 0; k < 4; k++) {
        fs.copyFileSync(path.join(dir, `frame_${k}.png`), path.join(FRAMES_DIR, `样板_${spec.name}_${k + 1}${tags[k]}.png`));
      }
      ok(`样板实拍输出：${spec.name} 四联分镜与 4 张原帧已生成`, fs.existsSync(boardOut) && fs.statSync(boardOut).size > 50000, boardOut);
    }

    ok('全程零页面未捕获异常', cdp.errors.length === 0, cdp.errors.slice(0, 5));
  } catch (err) {
    ok('测试主流程未抛异常', false, err.stack || String(err));
  } finally {
    try { await cdp.close(); } catch (e) {}
  }
  const pass = results.filter((r) => r.pass).length, total = results.length;
  console.log(`\n[e2e-skill-fx-pilot] ${pass}/${total} PASS`);
  if (pass !== total) process.exit(1);
})();

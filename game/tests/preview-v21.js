/**
 * 卡牌战斗 · v2.1 实机时间截图 / 多状态布局巡检（Chrome DevTools Protocol）
 * 真实时间运行（CSS/WAAPI 动画正常推进），检查 4 分辨率 × 中英文的标题 / 设置 / 战斗 / 牌堆查看 / 退出确认：
 * 页面滚动条、关键容器越界、可见控件越界、顶层控件重叠、弹层内部溢出、运行期报错；并输出 v2.1 预览图。
 * 用法：node tests/preview-v21.js
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'index.html');
const URL_FILE = 'file:///' + encodeURI(SRC.replace(/\\/g, '/'));
const PREVIEW_DIR = path.resolve(ROOT, '..', 'v2.1预览图');
const MATRIX_DIR = path.join(PREVIEW_DIR, '视觉矩阵');
const LAYOUT_JSON = path.join(MATRIX_DIR, 'layout.json');

const SIZES = [[1600, 900], [1366, 768], [1000, 640], [500, 900]];

function findBrowser() {
  const list = [process.env.CHROME_PATH, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean);
  return list.find((p) => fs.existsSync(p)) || null;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class CDP {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map(); this.handlers = new Map(); this.errors = [];
    ws.addEventListener('message', (ev) => {
      let msg; try { msg = JSON.parse(String(ev.data)); } catch (e) { return; }
      if (msg.id && this.pending.has(msg.id)) {
        const p = this.pending.get(msg.id); this.pending.delete(msg.id);
        if (msg.error) p.reject(new Error(msg.error.message || JSON.stringify(msg.error))); else p.resolve(msg.result);
      } else if (msg.method) {
        const h = this.handlers.get(msg.method); if (h) h(msg.params || {});
        if (msg.method === 'Runtime.exceptionThrown') {
          const d = msg.params.exceptionDetails || {};
          this.errors.push(d.exception && (d.exception.description || d.exception.value) || d.text || 'exception');
        } else if (msg.method === 'Log.entryAdded') {
          const e = msg.params.entry || {};
          const txt = String(e.text || '');
          // file:// 下浏览器自身按 CORS 阻止 manifest 载入（PWA 仅 http/https 生效）属已知预期，不计运行期错误
          if (e.level === 'error' && !(e.url && e.url.indexOf('manifest.webmanifest') >= 0) && txt.indexOf('manifest') < 0) this.errors.push(txt || 'console error');
        }
      }
    });
  }
  send(method, params, sessionId) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      const payload = { id, method, params: params || {} };
      if (sessionId) payload.sessionId = sessionId;
      try { this.ws.send(JSON.stringify(payload)); } catch (e) { this.pending.delete(id); reject(e); }
    });
  }
  on(method, fn) { this.handlers.set(method, fn); }
}

async function launch(browser) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'card-preview-v21-'));
  const proc = spawn(browser, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--mute-audio',
    '--force-device-scale-factor=1', '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
  const portFile = path.join(profile, 'DevToolsActivePort');
  let port = 0, wsPath = '';
  for (let i = 0; i < 160; i++) {
    if (fs.existsSync(portFile)) {
      const lines = fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
      if (lines[0] && lines[1]) { port = parseInt(lines[0], 10); wsPath = lines[1]; break; }
    }
    await sleep(50);
  }
  if (!port) { try { proc.kill(); } catch (e) {} throw new Error('Chrome 未启动调试端口'); }
  const ws = new WebSocket('ws://127.0.0.1:' + port + wsPath);
  await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', (e) => rej(new Error('WebSocket 连接失败'))); });
  const cdp = new CDP(ws);
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  cdp.sid = sessionId;
  await cdp.send('Page.enable', {}, sessionId);
  await cdp.send('Runtime.enable', {}, sessionId);
  await cdp.send('Log.enable', {}, sessionId);
  cdp.close = async () => {
    try { await cdp.send('Browser.close'); } catch (e) {}
    try { ws.close(); } catch (e) {}
    try { proc.kill(); } catch (e) {}
    await sleep(150);
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
  };
  return cdp;
}

const MEASURE = `(function(){
  function inClosedFold(el){
    // v3.3 设置弹窗「自定义细节」为默认收起的 <details>（content-visibility:hidden），折叠内控件不算可见
    var d=el.closest && el.closest('details');
    if(!d || d.open) return false;
    var s=d.querySelector(':scope > summary');
    return !(s && s.contains(el));
  }
  function vis(el){
    if(!el || !el.isConnected) return false;
    if(inClosedFold(el)) return false;
    if(el.checkVisibility && !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
    var r=el.getBoundingClientRect(); var s=getComputedStyle(el);
    return r.width>1 && r.height>1 && s.display!=='none' && s.visibility!=='hidden' && parseFloat(s.opacity)!==0;
  }
  function desc(el){
    var t=el.tagName.toLowerCase();
    return (el.id ? '#'+el.id : t) + (el.className && typeof el.className==='string' ? '.'+el.className.trim().split(/\\s+/).slice(0,2).join('.') : '');
  }
  var de=document.documentElement, bd=document.body;
  var modal=document.querySelector('.overlay.show, .deck-view.show, .picker-view.show, .result.show, .reward.show');
  var titleEl=document.getElementById('titleScreen');
  var titleShown=!modal && titleEl && titleEl.classList.contains('show');
  var root=modal || (titleShown ? titleEl : document);
  function inRoot(el){
    if(!modal) return true;
    if(modal.contains(el)) return true;
    // 非模态状态下的背景按钮（被遮罩覆盖）不计入当前顶层交互
    return false;
  }
  var res={ vw:innerWidth, vh:innerHeight, sw:de.scrollWidth, sh:de.scrollHeight, cw:de.clientWidth, ch:de.clientHeight, bw:bd.scrollWidth, bh:bd.scrollHeight };
  res.pageScroll=(de.scrollWidth>innerWidth+1)||(de.scrollHeight>innerHeight+1)||(bd.scrollWidth>innerWidth+1)||(bd.scrollHeight>innerHeight+1);
  res.modal=modal ? desc(modal) + (modal.querySelector('.overlay-box,.deck-box') ? ' box' : '') : '';
  res.oob=[];
  var boxes=[];
  if(modal){ var box=modal.querySelector('.overlay-box,.deck-box,.result-card,.reward-box'); if(box && vis(box)) boxes.push(box); }
  else if(titleShown){ var tb=titleEl.querySelector('.title-shell'); if(tb && vis(tb)) boxes.push(tb); }
  else { ['#titleScreen .title-shell','#runHud','#handArea','#drawPile','#discardPile','#endTurn','#exitBtn'].forEach(function(sel){ var el=document.querySelector(sel); if(el && vis(el)) boxes.push(el); }); }
  boxes.forEach(function(el){
    var r=el.getBoundingClientRect();
    if(r.left<-2 || r.top<-2 || r.right>innerWidth+2 || r.bottom>innerHeight+2){
      res.oob.push({ el:desc(el), l:Math.round(r.left), t:Math.round(r.top), r:Math.round(r.right), b:Math.round(r.bottom) });
    }
  });
  if(modal){
    var box=modal.querySelector('.overlay-box,.deck-box,.result-card,.reward-box');
    if(box){
      res.modalBox={ cls:desc(box), ch:box.clientHeight, sh:box.scrollHeight, top:Math.round(box.getBoundingClientRect().top), bottom:Math.round(box.getBoundingClientRect().bottom), overflowY:getComputedStyle(box).overflowY };
      res.modalScroll=(box.scrollHeight>box.clientHeight+2);
    }
  }
  var sel='button,input,select,a[href],[role="button"]';
  var els=Array.prototype.slice.call(root.querySelectorAll(sel)).filter(function(el){
    if(!vis(el)||!inRoot(el)) return false;
    if(el.closest('.card')) return false;
    if(el.closest('#titleScreen') && !document.getElementById('titleScreen').classList.contains('show')) return false;
    var r=el.getBoundingClientRect(); return r.width>6 && r.height>6;
  });
  res.oobCtrl=[];
  // v3.3 起设置弹窗为固定尺寸 + 内部滚动区（.set-rows overflow-y:auto），v3.0 更新公告框 max-height:88vh overflow-y:auto；
  // 位于“可滚动祖先”内、滚动即可到达的控件不算越界（scrollReach=true），只有真正滚不到或横向超出才算 oobCtrl。
  function scrollReach(el, r){
    var p=el.parentElement;
    while(p && p!==document.body && p!==document.documentElement){
      var cs=getComputedStyle(p);
      if(/(auto|scroll)/.test(cs.overflowY) && p.scrollHeight>p.clientHeight+2){
        var pr=p.getBoundingClientRect();
        var topInContent=r.top-pr.top+p.scrollTop, botInContent=r.bottom-pr.top+p.scrollTop;
        if(topInContent>=-2 && botInContent<=p.scrollHeight+8 && r.left>=pr.left-2 && r.right<=pr.right+2) return true;
      }
      p=p.parentElement;
    }
    return false;
  }
  els.forEach(function(el){
    var r=el.getBoundingClientRect();
    if(r.left<-2 || r.top<-2 || r.right>innerWidth+2 || r.bottom>innerHeight+2){
      if(!scrollReach(el,r)) res.oobCtrl.push({el:desc(el),l:Math.round(r.left),t:Math.round(r.top),r:Math.round(r.right),b:Math.round(r.bottom)});
    }
    if(modal){ var box=modal.querySelector('.overlay-box,.deck-box,.result-card,.reward-box'); if(box && (r.bottom>box.getBoundingClientRect().bottom+2 || r.right>box.getBoundingClientRect().right+2)) { /* 记录在 modal 内但被滚动裁切的控件 */ } }
  });
  res.overlaps=[];
  for(var i=0;i<els.length;i++) for(var j=i+1;j<els.length;j++){
    var a=els[i], b=els[j]; if(a.contains(b)||b.contains(a)) continue;
    var ra=a.getBoundingClientRect(), rb=b.getBoundingClientRect();
    var ix=Math.min(ra.right,rb.right)-Math.max(ra.left,rb.left), iy=Math.min(ra.bottom,rb.bottom)-Math.max(ra.top,rb.top);
    if(ix>3 && iy>3){
      // 自定义 switch / label 内的 hidden checkbox 与 label 重叠属于正常
      var la=a.closest('label')||b.closest('label'); if(la && (la.contains(a)&&la.contains(b))) continue;
      res.overlaps.push([desc(a),desc(b),Math.round(ix),Math.round(iy)]);
    }
  }
  res.btnCount=els.length;
  return res;
})()`;

async function evalJS(cdp, expression) {
  const r = await cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, cdp.sid);
  if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text || 'eval error');
  return r.result ? r.result.value : undefined;
}
async function waitReady(cdp) {
  for (let i = 0; i < 120; i++) {
    try {
      const ok = await evalJS(cdp, "document.readyState==='complete' && !!window.__battle && !!document.getElementById('titleScreen')");
      if (ok) return;
    } catch (e) {}
    await sleep(50);
  }
  throw new Error('页面启动超时');
}
async function navigate(cdp, w, h) {
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }, cdp.sid);
  cdp.errors = [];
  await cdp.send('Page.navigate', { url: URL_FILE + '?t=' + Date.now() }, cdp.sid);
  await waitReady(cdp);
  await sleep(80);
}
async function reloadClean(cdp, w, h) {
  await navigate(cdp, w, h);
  await evalJS(cdp, "try{localStorage.clear()}catch(e){}");
  cdp.errors = [];
  await cdp.send('Page.reload', {}, cdp.sid);
  await waitReady(cdp);
  await sleep(120);
}
async function shot(cdp, file) {
  const r = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }, cdp.sid);
  fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
}
async function measure(cdp) {
  const v = await evalJS(cdp, MEASURE);
  v.errors = cdp.errors.slice();
  return v;
}

function badOf(m) {
  if (!m) return ['no data'];
  const out = [];
  if (m.errors && m.errors.length) out.push('errors=' + m.errors.join('|').slice(0, 120));
  if (m.pageScroll) out.push('pageScroll');
  if (m.oob && m.oob.length) out.push('oob=' + JSON.stringify(m.oob));
  if (m.oobCtrl && m.oobCtrl.length) out.push('oobCtrl=' + JSON.stringify(m.oobCtrl));
  if (m.overlaps && m.overlaps.length) out.push('overlap=' + JSON.stringify(m.overlaps));
  return out;
}

async function main() {
  const browser = findBrowser();
  if (!browser) { console.error('未找到 Chrome / Edge'); process.exit(2); }
  fs.mkdirSync(MATRIX_DIR, { recursive: true });
  const cdp = await launch(browser);
  const layoutResults = [];
  let fails = 0;
  const wantShot = (w, h, lang, state) => {
    const key = `${state}:${w}x${h}:${lang}`;
    const map = {
      'title:1600x900:zh': 'preview-v2.1-title-zh.png',
      'title:1600x900:en': 'preview-v2.1-title-en.png',
      'settings:1600x900:zh': 'preview-v2.1-settings.png',
      'settings:1366x768:zh': 'preview-v2.1-settings-1366.png',
      'settings:500x900:zh': 'preview-v2.1-settings-mobile.png',
      'battle:1600x900:zh': 'preview-v2.1-battle-zh.png',
      'battle:1600x900:en': 'preview-v2.1-battle-en.png',
      'battle:1366x768:zh': 'preview-v2.1-battle-1366.png',
      'battle:500x900:en': 'preview-v2.1-battle-mobile-en.png',
      'pile:1600x900:zh': 'preview-v2.1-pile-view.png',
      'exit:1600x900:zh': 'preview-v2.1-exit-confirm.png',
      'reason:1600x900:zh': 'preview-v2.1-invalid-reason.png',
      'reason:500x900:zh': 'preview-v2.1-invalid-reason-mobile.png',
      'pile:500x900:zh': 'preview-v2.1-pile-mobile.png'
    };
    return map[key] || '';
  };
  try {
    for (const [w, h] of SIZES) {
      for (const lang of ['zh', 'en']) {
        // 1) 标题
        await reloadClean(cdp, w, h);
        await evalJS(cdp, `window.__battle.setLang('${lang}'); window.__battle.setAnim('full');` + (lang === 'en' ? "document.body.classList.add('lang-en');" : ''));
        await sleep(900);
        let m = await measure(cdp); m.state = 'title'; m.lang = lang; m.size = [w, h]; layoutResults.push(m);
        { const bad = badOf(m); if (bad.length) { fails++; console.log(`FAIL title ${w}x${h} ${lang}: ${bad.join(' ')}`); } else console.log(` OK  title ${w}x${h} ${lang} btns=${m.btnCount}`); }
        let f = wantShot(w, h, lang, 'title'); if (f) await shot(cdp, path.join(PREVIEW_DIR, f));
        // 2) 设置
        await evalJS(cdp, "document.getElementById('titleSettings').click();");
        await sleep(380);
        m = await measure(cdp); m.state = 'settings'; m.lang = lang; m.size = [w, h]; layoutResults.push(m);
        { const bad = badOf(m); const extra = m.modalScroll ? ' [modalScroll]' : ''; if (bad.length || m.modalScroll) { fails++; console.log(`FAIL settings ${w}x${h} ${lang}: ${bad.join(' ')} box=${JSON.stringify(m.modalBox)}`); } else console.log(` OK  settings ${w}x${h} ${lang} btns=${m.btnCount} box=${JSON.stringify(m.modalBox)}`); }
        f = wantShot(w, h, lang, 'settings'); if (f) await shot(cdp, path.join(PREVIEW_DIR, f));
        await evalJS(cdp, "window.__battle.closeSettings();");
        await sleep(220);
        // 3) 战斗
        await evalJS(cdp, "window.__battle.startRun(12345, 0);");
        await sleep(1900); // 等开场 VS 横幅演出结束再拍战斗界面
        m = await measure(cdp); m.state = 'battle'; m.lang = lang; m.size = [w, h]; layoutResults.push(m);
        { const bad = badOf(m); if (bad.length) { fails++; console.log(`FAIL battle ${w}x${h} ${lang}: ${bad.join(' ')}`); } else console.log(` OK  battle ${w}x${h} ${lang} btns=${m.btnCount}`); }
        f = wantShot(w, h, lang, 'battle'); if (f) await shot(cdp, path.join(PREVIEW_DIR, f));
        // 4) 牌堆查看
        await evalJS(cdp, "document.getElementById('drawPile').click();");
        await sleep(300);
        m = await measure(cdp); m.state = 'pile'; m.lang = lang; m.size = [w, h]; layoutResults.push(m);
        { const bad = badOf(m); const extra = m.modalScroll ? ' [modalScroll]' : ''; if (bad.length) { fails++; console.log(`FAIL pile ${w}x${h} ${lang}: ${bad.join(' ')}`); } else console.log(` OK  pile ${w}x${h} ${lang} btns=${m.btnCount}${extra}`); }
        f = wantShot(w, h, lang, 'pile'); if (f) await shot(cdp, path.join(PREVIEW_DIR, f));
        await evalJS(cdp, "window.__battle.closePileView();"); await sleep(180);
        // 5) 退出确认
        await evalJS(cdp, "document.getElementById('exitBtn').click();");
        await sleep(280);
        m = await measure(cdp); m.state = 'exit'; m.lang = lang; m.size = [w, h]; layoutResults.push(m);
        { const bad = badOf(m); const extra = m.modalScroll ? ' [modalScroll]' : ''; if (bad.length) { fails++; console.log(`FAIL exit ${w}x${h} ${lang}: ${bad.join(' ')}`); } else console.log(` OK  exit ${w}x${h} ${lang} btns=${m.btnCount}${extra}`); }
        f = wantShot(w, h, lang, 'exit'); if (f) await shot(cdp, path.join(PREVIEW_DIR, f));
        // 6) 不可打出原因（全分辨率检查越界，1600 / 500 留预览）
        await evalJS(cdp, "window.__battle.closeExitConfirm(); window.__battle.setState({energy:0});");
        await sleep(180);
        m = await measure(cdp); m.state = 'reason'; m.lang = lang; m.size = [w, h]; layoutResults.push(m);
        { const bad = badOf(m); if (bad.length) { fails++; console.log(`FAIL reason ${w}x${h} ${lang}: ${bad.join(' ')}`); } else console.log(` OK  reason ${w}x${h} ${lang} btns=${m.btnCount}`); }
        f = wantShot(w, h, lang, 'reason'); if (f) await shot(cdp, path.join(PREVIEW_DIR, f));
      }
    }
  } finally {
    await cdp.close();
  }
  fs.writeFileSync(LAYOUT_JSON, JSON.stringify({ generatedAt: new Date().toISOString(), results: layoutResults }, null, 2), 'utf8');
  console.log(`\nPREVIEW-LAYOUT: ${layoutResults.length - fails}/${layoutResults.length} clean`);
  process.exit(fails ? 1 : 0);
}
main().catch((e) => { console.error(e && e.stack || e); process.exit(1); });
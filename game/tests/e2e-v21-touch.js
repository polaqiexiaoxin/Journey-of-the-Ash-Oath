/**
 * 卡牌战斗 · v2.1 触屏可访问性（粗指针 44px 热区）无头验证
 * 通过 CDP 开启移动端触屏仿真（pointer: coarse），在 500×900 竖屏走查：
 * 标题 / 设置 / 战斗 / 抽牌堆只读 / 退出确认 / 分支地图；
 * 校验所有可见可交互控件 ≥44×44 CSS px、无重叠越界、不产生页面滚动条、中心点可命中。
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'index.html');
const URL_FILE = 'file:///' + encodeURI(SRC.replace(/\\/g, '/'));

function findBrowser() {
  const list = [process.env.CHROME_PATH, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean);
  return list.find((p) => fs.existsSync(p)) || null;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class CDP {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map(); this.errors = [];
    ws.addEventListener('message', (ev) => {
      let m; try { m = JSON.parse(String(ev.data)); } catch (e) { return; }
      if (m.id && this.pending.has(m.id)) {
        const p = this.pending.get(m.id); this.pending.delete(m.id);
        if (m.error) p.reject(new Error(m.error.message || JSON.stringify(m.error))); else p.resolve(m.result);
      } else if (m.method === 'Runtime.exceptionThrown') {
        const d = m.params.exceptionDetails || {};
        this.errors.push(d.exception && (d.exception.description || d.exception.value) || d.text || 'exception');
      }
    });
  }
  send(method, params, sid) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      const payload = { id, method, params: params || {} };
      if (sid) payload.sessionId = sid;
      try { this.ws.send(JSON.stringify(payload)); } catch (e) { this.pending.delete(id); reject(e); }
    });
  }
}

async function launch(browser) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'card-touch-v21-'));
  const proc = spawn(browser, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--mute-audio',
    '--force-device-scale-factor=1', '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
  const portFile = path.join(profile, 'DevToolsActivePort');
  let port = 0, wsPath = '';
  for (let i = 0; i < 160; i++) {
    if (fs.existsSync(portFile)) {
      try {
        const lines = fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
        if (lines[0] && lines[1]) { port = parseInt(lines[0], 10); wsPath = lines[1]; break; }
      } catch (e) { /* Chrome 仍在写文件，稍后重试 */ }
    }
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
  cdp.close = async () => {
    try { await cdp.send('Browser.close'); } catch (e) {}
    try { ws.close(); } catch (e) {}
    try { proc.kill(); } catch (e) {}
    await sleep(150);
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
  };
  return cdp;
}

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
async function reloadClean(cdp) {
  cdp.errors = [];
  await cdp.send('Page.navigate', { url: URL_FILE + '?t=' + Date.now() + '&skipNotice=1' }, cdp.sid);
  await waitReady(cdp);
  await evalJS(cdp, "try{localStorage.clear()}catch(e){}");
  cdp.errors = [];
  await cdp.send('Page.reload', {}, cdp.sid);
  await waitReady(cdp);
  await sleep(150);
}

/* v3.3+ 设置弹窗打开有 240ms 入场缩放动画（v33SetIn：scale .955→1）。命中区要在动画结束、scale=1 后量，
   否则慢 runner 上固定 sleep 可能在中间帧结束，44px 控件会被量成 44×0.98≈43.3 误报（CI run 51989069399 曾偶发）。 */
async function waitSettingsSettled(cdp) {
  for (let i = 0; i < 100; i++) {
    const done = await evalJS(cdp, "(function(){var b=document.querySelector('#settings.show .settings-box'); if(!b || !b.getAnimations) return true; return b.getAnimations().every(function(a){return a.playState==='finished';});})()");
    if (done) { await sleep(40); return true; }
    await sleep(40);
  }
  return false;
}

const MEASURE = `(function(){
  function vis(el){
    if(!el || !el.isConnected) return false;
    var r=el.getBoundingClientRect(); var s=getComputedStyle(el);
    if(r.width<=1 || r.height<=1 || s.display==='none' || s.visibility==='hidden' || parseFloat(s.opacity)===0) return false;
    if(el.closest('.sr-only')) return false;
    if(el.closest('details:not([open])')) return false;
    if(el.checkVisibility && !el.checkVisibility({checkOpacity:true, checkVisibilityCSS:true})) return false;
    // 折叠面板 / max-height:0 容器内的控件不参与触屏走查（getBoundingClientRect 仍会给出未裁剪坐标）
    var cr=r, n=el.parentElement;
    while(n && n!==document.documentElement){
      var ns=getComputedStyle(n);
      if(/(hidden|clip|auto|scroll)/.test(ns.overflow+ns.overflowX+ns.overflowY)){
        var pr=n.getBoundingClientRect();
        if(pr.width<=1 || pr.height<=1) return false;
        if(Math.min(cr.right,pr.right)-Math.max(cr.left,pr.left)<=2 || Math.min(cr.bottom,pr.bottom)-Math.max(cr.top,pr.top)<=2) return false;
      }
      n=n.parentElement;
    }
    return true;
  }
  function desc(el){
    var t=el.tagName.toLowerCase();
    var c=(el.className && typeof el.className==='string') ? '.'+el.className.trim().split(/\\s+/).slice(0,2).join('.') : '';
    var label=(el.textContent||'').trim().replace(/\\s+/g,' ').slice(0,14);
    return (el.id?'#'+el.id:t+c) + (label?'「'+label+'」':'');
  }
  var de=document.documentElement, bd=document.body;
  var modal=document.querySelector('.overlay.show, .deck-view.show, .picker-view.show, .result.show, .reward.show');
  var titleEl=document.getElementById('titleScreen');
  var titleShown=!modal && titleEl && titleEl.classList.contains('show');
  var root=modal || (titleShown ? titleEl : document);
  function inRoot(el){ return !modal || modal.contains(el); }
  var res={vw:innerWidth,vh:innerHeight,sw:de.scrollWidth,sh:de.scrollHeight,cw:de.clientWidth,ch:de.clientHeight};
  res.pageScroll=(de.scrollWidth>innerWidth+1)||(de.scrollHeight>innerHeight+1)||(bd.scrollWidth>innerWidth+1)||(bd.scrollHeight>innerHeight+1);
  res.modal=modal ? desc(modal) : (titleShown?'title':'game');
  var sel='button,input,select,textarea,a[href],[role="button"],.card,.map-node';
  var scrollCache={};
  function scrollAxis(el, axis){
    var n=el.parentElement;
    while(n && n!==document.documentElement){
      var s=getComputedStyle(n);
      if(axis==='y' && /auto|scroll/.test(s.overflowY) && n.scrollHeight>n.clientHeight+2) return true;
      if(axis==='x' && /auto|scroll/.test(s.overflowX) && n.scrollWidth>n.clientWidth+2) return true;
      n=n.parentElement;
    }
    return false;
  }
  var els=Array.prototype.slice.call(root.querySelectorAll(sel)).filter(function(el){
    if(!vis(el) || !inRoot(el)) return false;
    if(getComputedStyle(el).pointerEvents==='none') return false;
    if(el.closest('#titleScreen') && !titleEl.classList.contains('show')) return false;
    return true;
  });
  res.count=els.length; res.small=[]; res.oob=[]; res.overlaps=[]; res.boxes=[];
  els.forEach(function(el){
    var r=el.getBoundingClientRect();
    var rec={el:desc(el),w:Math.round(r.width*10)/10,h:Math.round(r.height*10)/10,l:Math.round(r.left),t:Math.round(r.top),r:Math.round(r.right),b:Math.round(r.bottom)};
    res.boxes.push(rec);
    if(r.width<43.5 || r.height<43.5) res.small.push({el:desc(el),w:rec.w,h:rec.h});
    var oobX=(r.left<-2 && !scrollAxis(el,'x')) || (r.right>innerWidth+2 && !scrollAxis(el,'x'));
    var oobY=(r.top<-2 && !scrollAxis(el,'y')) || (r.bottom>innerHeight+2 && !scrollAxis(el,'y'));
    if(oobX || oobY) res.oob.push(rec);
  });
  for(var i=0;i<els.length;i++) for(var j=i+1;j<els.length;j++){
    var a=els[i], b=els[j]; if(a.contains(b)||b.contains(a)) continue;
    if(a.classList.contains('card') && b.classList.contains('card')) continue; // 手牌扇形 / 牌阵允许叠放
    var ra=a.getBoundingClientRect(), rb=b.getBoundingClientRect();
    var ix=Math.min(ra.right,rb.right)-Math.max(ra.left,rb.left), iy=Math.min(ra.bottom,rb.bottom)-Math.max(ra.top,rb.top);
    if(ix>2 && iy>2) res.overlaps.push([desc(a),desc(b),Math.round(ix),Math.round(iy)]);
  }
  if(modal){
    var box=modal.querySelector('.overlay-box,.deck-box,.result-card,.reward-box');
    if(box){ res.boxScrollH=(box.scrollHeight>box.clientHeight+2); res.boxScrollW=(box.scrollWidth>box.clientWidth+2); res.box={ch:box.clientHeight,sh:box.scrollHeight,cw:box.clientWidth,sw:box.scrollWidth}; }
  }
  // 中心点命中校验：仅当前顶层交互区域内的控件
  var hits=[];
  ['titleSettings','titleStart','titleAch','soundBtn','settingsBtn','presetBtn','exitBtn','endTurn','drawPile','settingsClose','exitCancel','pileClose','mapExit'].forEach(function(id){
    var el=document.getElementById(id); if(!el || !vis(el)) return;
    if(modal ? !modal.contains(el) : (titleShown ? !titleEl.contains(el) : (el.closest('.overlay,.deck-view,.picker-view,.reward,.result')))) return;
    var r=el.getBoundingClientRect(); var x=r.left+r.width/2, y=r.top+r.height/2;
    if(x<0||y<0||x>innerWidth||y>innerHeight) return;
    var top=document.elementFromPoint(x,y);
    hits.push({id:id,ok:!!top && (top===el || el.contains(top) || top.contains(el)),top:top?(top.id||top.className||top.tagName):'null'});
  });
  res.hits=hits;
  res.ptrs={coarse:matchMedia('(pointer:coarse)').matches,fine:matchMedia('(pointer:fine)').matches,bodyClass:bd.className};
  return res;
})()`;

async function measure(cdp, state, errors) {
  const m = await evalJS(cdp, MEASURE);
  const bad = [];
  if (errors && errors.length) bad.push('errors=' + errors.join('|').slice(0, 160));
  if (m.pageScroll) bad.push(`pageScroll(${m.sw}x${m.sh} vs ${m.vw}x${m.vh})`);
  if (m.boxScrollW) bad.push('modalHorizontalScroll=' + JSON.stringify(m.box));
  if (m.small.length) bad.push('small=' + JSON.stringify(m.small));
  if (m.oob.length) bad.push('oob=' + JSON.stringify(m.oob));
  if (m.overlaps.length) bad.push('overlap=' + JSON.stringify(m.overlaps));
  const badHits = (m.hits || []).filter((h) => !h.ok);
  if (badHits.length) bad.push('hit=' + JSON.stringify(badHits));
  return { m, bad, state };
}

async function measureTitle(cdp, label, touch) {
  const result = await measure(cdp, label, cdp.errors);
  const controls = await evalJS(cdp, `(function(){
    var title = document.getElementById('titleScreen');
    var targets = Array.from(title.querySelectorAll('#charOpts button, #ascOpts button, #titleSlots, #titleStart, .title-aux-bar button'));
    var shell = title.querySelector('.title-shell');
    var scrollTop = shell.scrollTop;
    var metrics = targets.filter(function(el){ return el.getClientRects().length; }).map(function(el){
      el.scrollIntoView({block:'center', inline:'nearest', behavior:'instant'});
      var r = el.getBoundingClientRect();
      var x = r.left + r.width / 2;
      var y = r.top + r.height / 2;
      return { id: el.id || el.textContent.trim().slice(0, 20), w: r.width, h: r.height,
        fits: r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1,
        hit: el.contains(document.elementFromPoint(x, y)) };
    });
    shell.scrollTop = scrollTop;
    return metrics;
  })()`);
  const unreachable = controls.filter(el => !el.fits || !el.hit || (touch && (el.w < 43.5 || el.h < 43.5)));
  if (!controls.length || unreachable.length) result.bad.push('unreachable=' + JSON.stringify(unreachable));
  result.m.count = controls.length;
  return result;
}

async function main() {
  const browser = findBrowser(); if (!browser) { console.error('未找到 Chrome / Edge'); process.exit(2); }
  const cdp = await launch(browser);
  const rows = [];
  let fails = 0;
  const SHOT_DIR = process.env.TOUCH_SHOT_DIR || '';
  async function snap(name, size = '500x900') {
    if (!SHOT_DIR) return;
    fs.mkdirSync(SHOT_DIR, { recursive: true });
    const r = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }, cdp.sid);
    fs.writeFileSync(path.join(SHOT_DIR, 'touch-' + size + '-' + name + '.png'), Buffer.from(r.data, 'base64'));
  }
  const record = (r) => {
    rows.push(r);
    if (r.bad.length) {
      fails++;
      console.log(`FAIL ${r.state}: ${r.bad.join(' | ')}`);
    } else {
      console.log(` OK  ${r.state} controls=${r.m.count} overlaps=0 (modal=${r.m.modal})` + (r.m.boxScrollH ? ' [modalVScroll]' : ''));
    }
  };
  try {
    for (const [width, height, mobile] of [[1280, 720, false], [360, 640, true], [500, 900, true]]) {
      await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile }, cdp.sid);
      await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: mobile, maxTouchPoints: 5 }, cdp.sid);
      await reloadClean(cdp);
      await evalJS(cdp, "window.__battle.setLang('zh'); window.__battle.setAnim('full');");
      await sleep(400);
      const size = `${width}x${height}`;
      const title = await measureTitle(cdp, `title-zh-${size}`, mobile);
      if (!mobile) title.bad = title.bad.filter(issue => !issue.startsWith('small='));
      record(title);
      await snap('title', size);
      if (mobile) {
        await evalJS(cdp, "document.getElementById('titleSettings').scrollIntoView({block:'center', behavior:'instant'})");
        await snap('title-controls', size);
      }
    }
    const ptr = await evalJS(cdp, "({coarse:matchMedia('(pointer:coarse)').matches,fine:matchMedia('(pointer:fine)').matches,portrait:document.body.classList.contains('portrait'),inner:[innerWidth,innerHeight]})");
    if (!ptr.coarse) { console.error('触屏仿真未启用 pointer:coarse：' + JSON.stringify(ptr)); process.exit(1); }
    console.log('TOUCH ENV ' + JSON.stringify(ptr));
    // 2) 设置
    const point = await evalJS(cdp, "(() => { const r = document.getElementById('titleSettings').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()");
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] }, cdp.sid);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }, cdp.sid);
    await waitSettingsSettled(cdp);
    let r = await measure(cdp, 'settings-zh', cdp.errors);
    if (r.m.modal === 'title') r.bad.push('设置未打开');
    record(r); await snap('settings');
    // 关闭设置 → 战斗
    await evalJS(cdp, "window.__battle.closeSettings();"); await sleep(220);
    await evalJS(cdp, "window.__battle.startRun(12345, 0);"); await sleep(1900);
    // 3) 战斗
    r = await measure(cdp, 'battle-zh', cdp.errors); record(r); await snap('battle');

    // 4) 抽牌堆只读
    await evalJS(cdp, "document.getElementById('drawPile').click();"); await sleep(300);
    r = await measure(cdp, 'pile-zh', cdp.errors); record(r); await snap('pile');
    await evalJS(cdp, "window.__battle.closePileView();"); await sleep(180);

    // 5) 退出确认
    await evalJS(cdp, "document.getElementById('exitBtn').click();"); await sleep(280);
    r = await measure(cdp, 'exit-zh', cdp.errors); record(r); await snap('exit');
    await evalJS(cdp, "window.__battle.closeExitConfirm();"); await sleep(160);

    // 6) 分支地图（重新开一局从地图起点；如带新手引导先跳过）
    await evalJS(cdp, "try{localStorage.removeItem('cb.save.v1');}catch(e){}; window.__CB_NO_STORY__=true; window.__battle.startRunMap(12346, 0);"); await sleep(600);
    await evalJS(cdp, "(function(){var sk=document.getElementById('tutSkip'); var t=document.getElementById('tutorial'); if(sk && t && getComputedStyle(t).display!=='none'){sk.click();} })()"); await sleep(500);
    r = await measure(cdp, 'map-zh', cdp.errors); record(r); await snap('map');
  } catch (e) {
    console.log('FATAL ' + String(e && e.stack || e));
    fails++;
  } finally {
    await cdp.close();
  }
  console.log(`\nTOUCH-V21: ${rows.length - fails}/${rows.length} states clean`);
  process.exit(fails ? 1 : 0);
}
main().catch((e) => { console.error(e && e.stack || e); process.exit(1); });

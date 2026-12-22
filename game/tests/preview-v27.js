/**
 * 卡牌战斗 · v2.7 预览图生成（Chrome DevTools Protocol，真实时间渲染）
 * 输出到 ../v2.7预览图/（1600×900 / 500×900 / 英文 / 全屏压测与低帧 toast）
 * 用法：node tests/preview-v27.js
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'index.html');
const URL_FILE = 'file:///' + encodeURI(SRC.replace(/\\/g, '/'));
const OUT_DIR = path.resolve(ROOT, '..', 'v2.7预览图');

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
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'card-preview-v27-'));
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
  await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', () => rej(new Error('WebSocket 连接失败'))); });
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

async function evalJS(cdp, expression) {
  const r = await cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, cdp.sid);
  if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text || 'eval error');
  return r.result ? r.result.value : undefined;
}
async function waitReady(cdp) {
  for (let i = 0; i < 120; i++) {
    try {
      if (await evalJS(cdp, "document.readyState==='complete' && !!window.__battle && !!window.V27 && !!document.getElementById('titleScreen')")) return;
    } catch (e) {}
    await sleep(50);
  }
  throw new Error('页面启动超时');
}
async function reloadClean(cdp, w, h, lang) {
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }, cdp.sid);
  cdp.errors = [];
  await cdp.send('Page.navigate', { url: URL_FILE + '?t=' + Date.now() }, cdp.sid);
  await waitReady(cdp);
  await evalJS(cdp, "try{localStorage.clear()}catch(e){}");
  await cdp.send('Page.reload', {}, cdp.sid);
  await waitReady(cdp);
  await sleep(200);
  await evalJS(cdp, `(function(){
    var b = window.__battle;
    try { window.V26 && window.V26._reset && window.V26._reset(); } catch(e) {}
    window.V27._resetForTest(); window.V27.applySettings({ lastSeenVersion: '' });
    b.closeTutorial && b.closeTutorial(true);
    b.setAnim('full'); b.setLang('${lang || 'zh'}');
    ${lang === 'en' ? "document.body.classList.add('lang-en');" : ''}
  })()`);
  await sleep(460);
}
async function waitFor(cdp, expr, timeoutMs) {
  const t0 = Date.now();
  while (Date.now() - t0 < (timeoutMs || 8000)) {
    if (await evalJS(cdp, expr)) return true;
    await sleep(60);
  }
  return false;
}
async function unlockPrologue(cdp) {
  await evalJS(cdp, `(function(){
    Records = Object.assign({}, Records, { wins: 1 });
    Achievements = Object.assign({}, Achievements, { unlocked: Object.assign({}, Achievements.unlocked, { first_win: Date.now() }) });
    window.V27.syncTitleExtras();
  })()`);
  await sleep(160);
}
async function shot(cdp, file) {
  const r = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }, cdp.sid);
  fs.writeFileSync(path.join(OUT_DIR, file), Buffer.from(r.data, 'base64'));
  console.log('  shot ' + file);
}
async function layoutCheck(cdp, tag) {
  await evalJS(cdp, "(function(){try{document.getAnimations().forEach(function(a){try{if(a.animationName==='titleShellIn'||a.animationName==='v27NoticeIn'){a.finish();}}catch(e){}});}catch(e){}})()");
  await sleep(40);
  const info = await evalJS(cdp, `(function(){
    var out = { iw: innerWidth, ih: innerHeight, docSW: document.documentElement.scrollWidth, bodySW: document.body.scrollWidth };
    var nbox = document.querySelector('#v27NoticeView.show .v27-notice-box');
    if (nbox) { out.nbSW = nbox.scrollWidth; out.nbCW = nbox.clientWidth; out.nbSH = nbox.scrollHeight; out.nbCH = nbox.clientHeight; }
    var pstage = document.querySelector('#v27PrologueView.show .v27-pro-stage');
    if (pstage) { out.psSW = pstage.scrollWidth; out.psCW = pstage.clientWidth; out.psSH = pstage.scrollHeight; out.psCH = pstage.clientHeight; }
    var ptext = document.querySelector('#v27PrologueView.show .v27-pro-text');
    if (ptext) { out.ptSW = ptext.scrollWidth; out.ptCW = ptext.clientWidth; out.ptSH = ptext.scrollHeight; out.ptCH = ptext.clientHeight; }
    var cbox = document.querySelector('#v27CharView.show .v27-char-box');
    if (cbox) { out.cbSW = cbox.scrollWidth; out.cbCW = cbox.clientWidth; out.cbSH = cbox.scrollHeight; out.cbCH = cbox.clientHeight; }
    return out;
  })()`);
  const bad = info.docSW > info.iw + 1 || info.bodySW > info.iw + 1 ||
    (info.nbSW && info.nbSW > info.nbCW + 2) || (info.psSW && info.psSW > info.psCW + 2) ||
    (info.ptSW && info.ptSW > info.ptCW + 2) || (info.cbSW && info.cbSW > info.cbCW + 2);
  console.log('  layout ' + tag + ' ' + JSON.stringify(info) + (bad ? '  <-- OVERFLOW' : ''));
  return { info, bad };
}
async function cjkCheck(cdp, selector, tag) {
  const cjk = await evalJS(cdp, `(function(){ var el=document.querySelector(${JSON.stringify(selector)}); var t=el?el.innerText||'':''; var m=t.match(/[\\u3400-\\u9fff]+/g); return m ? m.slice(0,10) : []; })()`);
  if (cjk && cjk.length) { console.log('  WARN CJK ' + tag + ': ' + cjk.join(',')); return 1; }
  return 0;
}

async function main() {
  const browser = findBrowser();
  if (!browser) { console.error('未找到 Chrome / Edge'); process.exit(2); }
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const cdp = await launch(browser);
  let fails = 0;
  const check = (tag) => { if (cdp.errors.length) { fails++; console.log('  WARN errors ' + tag + ': ' + cdp.errors.join(' | ').slice(0, 220)); cdp.errors = []; } };
  try {
    /* 1) 标题 · 未解锁：序章锁定、预告卡锁定 */
    await reloadClean(cdp, 1600, 900, 'zh');
    let l = await layoutCheck(cdp, 'title-locked-1600'); if (l.bad) fails++;
    check('title-locked-1600');
    await shot(cdp, 'preview-v2.7-title-locked-1600.png');

    /* 2) 预告 / 更新弹层 */
    await evalJS(cdp, "document.getElementById('titleNotice').click();");
    await sleep(320);
    l = await layoutCheck(cdp, 'notice-1600'); if (l.bad) fails++;
    check('notice-1600');
    await shot(cdp, 'preview-v2.7-notice-1600.png');
    await evalJS(cdp, "document.getElementById('v27NoticeOk').click();");
    await sleep(120);

    /* 3) 标题 · 通关第二幕后解锁：序章 NEW + 第四位旅人预告卡 */
    await unlockPrologue(cdp);
    await sleep(160);
    l = await layoutCheck(cdp, 'title-unlocked-1600'); if (l.bad) fails++;
    check('title-unlocked-1600');
    await shot(cdp, 'preview-v2.7-title-unlocked-1600.png');

    /* 4) 序章 · 第一幕（巨门 / 自动播放中） */
    await evalJS(cdp, "document.getElementById('v27TitlePrologue').click();");
    await sleep(240);
    l = await layoutCheck(cdp, 'prologue-act1-1600'); if (l.bad) fails++;
    check('prologue-act1-1600');
    await shot(cdp, 'preview-v2.7-prologue-act1-1600.png');

    /* 5) 序章 · 第二幕插画 + 第一个无战斗选项（自动播放停在选项，轮询到再截图） */
    await waitFor(cdp, "!!document.querySelector('#v27ProText [data-v27-choice=\"c1\"].on')", 9000);
    await sleep(160);
    l = await layoutCheck(cdp, 'prologue-choice1-1600'); if (l.bad) fails++;
    check('prologue-choice1-1600');
    await shot(cdp, 'preview-v2.7-prologue-choice1-1600.png');
    await evalJS(cdp, "document.querySelector('#v27ProText [data-v27-choice=\"c1\"][data-v27-opt=\"touch\"]').click();");

    /* 6) 序章 · 第三幕插画（王座）+ 第二个选项（等待自动步进停在第二个选项） */
    await waitFor(cdp, "!!document.querySelector('#v27ProText [data-v27-choice=\"c2\"].on')", 9000);
    await sleep(160);
    l = await layoutCheck(cdp, 'prologue-choice2-1600'); if (l.bad) fails++;
    check('prologue-choice2-1600');
    await shot(cdp, 'preview-v2.7-prologue-choice2-1600.png');

    /* 7) 序章 · 完成（两个无战斗选项已选 + 全文展开 + 收录提示） */
    await evalJS(cdp, "document.querySelector('#v27ProText [data-v27-choice=\"c2\"][data-v27-opt=\"remember\"]').click();");
    await sleep(220);
    l = await layoutCheck(cdp, 'prologue-complete-1600'); if (l.bad) fails++;
    check('prologue-complete-1600');
    await shot(cdp, 'preview-v2.7-prologue-complete-1600.png');
    await evalJS(cdp, "document.getElementById('v27ProClose').click();");
    await sleep(160);

    /* 8) 第 4 角色预告卡 · 机制静态页 */
    await evalJS(cdp, "document.getElementById('v27CharTeaser').click();");
    await sleep(220);
    l = await layoutCheck(cdp, 'char-teaser-view-1600'); if (l.bad) fails++;
    check('char-teaser-view-1600');
    await shot(cdp, 'preview-v2.7-char-teaser-1600.png');
    await evalJS(cdp, "document.getElementById('v27CharOk').click();");
    await sleep(120);

    /* 9) 试炼大厅 · 「角色试用」入口（试用徽标） */
    await evalJS(cdp, "window.__battle.v25OpenTrialHall();");
    await sleep(480);
    await evalJS(cdp, "(function(){ var e=document.getElementById('v27TrialEntry'); if(e) e.scrollIntoView({block:'center'}); })()");
    await sleep(220);
    l = await layoutCheck(cdp, 'trial-hall-v27-1600'); if (l.bad) fails++;
    check('trial-hall-v27-1600');
    await shot(cdp, 'preview-v2.7-trial-hall-1600.png');

    /* 10) 角色试用 · 3.0-alpha 前静态机制页 */
    await evalJS(cdp, "document.querySelector('#v27TrialEntry [data-v27-trial-tease]').click();");
    await sleep(220);
    l = await layoutCheck(cdp, 'trial-char-view-1600'); if (l.bad) fails++;
    check('trial-char-view-1600');
    await shot(cdp, 'preview-v2.7-trial-char-view-1600.png');
    await evalJS(cdp, "document.getElementById('v27CharOk').click(); window.__battle.v25CloseTrialHall && window.__battle.v25CloseTrialHall();");
    await sleep(220);

    /* 11) 图鉴 · 第三幕剪影预告区 + 序章回看 */
    await evalJS(cdp, "document.getElementById('titleCodex').click();");
    await sleep(260);
    await evalJS(cdp, "document.querySelector('#codexTabs .codex-tab[data-tab=\"act3\"]').click();");
    await sleep(280);
    l = await layoutCheck(cdp, 'codex-act3-1600'); if (l.bad) fails++;
    check('codex-act3-1600');
    await shot(cdp, 'preview-v2.7-codex-act3-1600.png');
    await evalJS(cdp, "document.getElementById('codexClose').click();");
    await sleep(160);

    /* 12) 开发开关预演 · 标题三幕进度条（1/3 → 2/3 → 3/3 预演） */
    await evalJS(cdp, "window.V27.setDevAct3(true); window.V27.syncTitleExtras();");
    await sleep(220);
    l = await layoutCheck(cdp, 'dev-act3-title-1600'); if (l.bad) fails++;
    check('dev-act3-title-1600');
    await shot(cdp, 'preview-v2.7-dev-act3-title-1600.png');

    /* 13) 开发开关预演 · 战斗内 4 角色 HUD 模拟（不改正式 3 角色选角） */
    await evalJS(cdp, "window.__battle.startRun(20271, 0);");
    await sleep(2300);
    l = await layoutCheck(cdp, 'dev-act3-battle-1600'); if (l.bad) fails++;
    check('dev-act3-battle-1600');
    await shot(cdp, 'preview-v2.7-dev-act3-battle-1600.png');

    /* 14) 性能压测场景 · 5 敌 + 4 角色 + 10 手牌 + 24 粒子（独立全屏） */
    await reloadClean(cdp, 1600, 900, 'zh');
    await unlockPrologue(cdp);
    await evalJS(cdp, "window.V27.openStressScene({ noMonitor: true });");
    await sleep(360);
    l = await layoutCheck(cdp, 'stress-scene-1600'); if (l.bad) fails++;
    check('stress-scene-1600');
    await shot(cdp, 'preview-v2.7-stress-scene-1600.png');
    await evalJS(cdp, "window.V27.closeStressScene();");
    await sleep(160);

    /* 15) 低帧 toast · 非阻塞提示（不自动改视觉预设） */
    await evalJS(cdp, "window.__battle.setVisualPreset('full'); window.__battle.persistSettings && window.__battle.persistSettings(); window.V27.triggerLowFps('preview');");
    await sleep(200);
    l = await layoutCheck(cdp, 'low-fps-toast-1600'); if (l.bad) fails++;
    check('low-fps-toast-1600');
    await shot(cdp, 'preview-v2.7-low-fps-toast-1600.png');
    await evalJS(cdp, "window.V27.hideToast(); window.__battle.setVisualPreset('full');");
    await sleep(120);

    /* 16) 序章 · 竖屏 500×900 静态全文 */
    await reloadClean(cdp, 500, 900, 'zh');
    await unlockPrologue(cdp);
    await evalJS(cdp, "document.getElementById('v27TitlePrologue').click();");
    await sleep(180);
    await evalJS(cdp, "document.getElementById('v27ProSkip').click();");
    await sleep(220);
    l = await layoutCheck(cdp, 'prologue-500'); if (l.bad) fails++;
    check('prologue-500');
    await shot(cdp, 'preview-v2.7-prologue-500.png');

    /* 17) 英文标题 · 动态入口 / 预告卡 / 图鉴页签 */
    await reloadClean(cdp, 1600, 900, 'en');
    await unlockPrologue(cdp);
    await evalJS(cdp, "window.V27.syncTitleExtras();");
    await sleep(200);
    fails += await cjkCheck(cdp, '#titleScreen', 'en-title');
    l = await layoutCheck(cdp, 'en-title-1600'); if (l.bad) fails++;
    check('en-title-1600');
    await shot(cdp, 'preview-v2.7-en-title-1600.png');

    /* 18) 英文序章 · 全屏过场（零中文残留） */
    await evalJS(cdp, "document.getElementById('v27TitlePrologue').click();");
    await sleep(220);
    await evalJS(cdp, "document.getElementById('v27ProSkip').click();");
    await sleep(220);
    fails += await cjkCheck(cdp, '#v27PrologueView', 'en-prologue');
    l = await layoutCheck(cdp, 'en-prologue-1600'); if (l.bad) fails++;
    check('en-prologue-1600');
    await shot(cdp, 'preview-v2.7-en-prologue-1600.png');
  } finally {
    await cdp.close();
  }
  const files = fs.readdirSync(OUT_DIR).filter((f) => f.endsWith('.png')).sort();
  console.log('  files(' + files.length + '): ' + files.join(', '));
  console.log(`PREVIEW-V27: ${fails ? fails + ' issue(s)' : 'all clean'}`);
  process.exit(fails ? 1 : 0);
}
main().catch((e) => { console.error(e && e.stack || e); process.exit(1); });
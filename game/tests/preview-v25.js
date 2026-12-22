/**
 * 卡牌战斗 · v2.5 预览图生成（Chrome DevTools Protocol，真实时间渲染）
 * 输出到 ../v2.5预览图/：
 *  1 主菜单：收藏馆 / 试炼入口 + 已装备称号 chip（1600×900 中文）
 *  2 殿堂礼赞：集齐牌背一次性演出（1600×900 中文）
 *  3 收藏馆 · 牌背页签（1600×900 中文，17/17 全收集 + 已装备外观）
 *  4 收藏馆 · 称号页签（1600×900 中文）
 *  5 收藏馆 · 牌背竖屏（500×900 中文）
 *  6 图鉴 · 收藏 / 外观页签（1600×900 中文）
 *  7 试炼大厅（1600×900 中文：T1 已通关 + T2 解锁 + T3/T4 锁定 + 后续占位）
 *  7b 试炼大厅底部：极限试炼 + 后续试炼占位（1600×900 中文）
 *  8 试炼大厅竖屏（500×900 中文）
 *  9 试炼开场题字 · 无遗物试炼（1600×900 中文）
 * 10 试炼战斗 HUD · 无遗物试炼第 1/2 战（1600×900 中文）
 * 11 试炼通关结算（1600×900 中文）
 * 12 试炼失败结算（1600×900 中文）
 * 13 英文试炼大厅（1600×900 英文）
 * 用法：node tests/preview-v25.js
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'index.html');
const URL_FILE = 'file:///' + encodeURI(SRC.replace(/\\/g, '/'));
const OUT_DIR = path.resolve(ROOT, '..', 'v2.5预览图');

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
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'card-preview-v25-'));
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
      if (await evalJS(cdp, "document.readyState==='complete' && !!window.__battle && !!window.V25 && !!document.getElementById('titleScreen')")) return;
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
  await sleep(180);
  await evalJS(cdp, `window.V25._resetCache(); window.__battle.setAnim('full'); window.__battle.setLang('${lang || 'zh'}');` + (lang === 'en' ? "document.body.classList.add('lang-en');" : ''));
  await sleep(320);
}

async function unlockAllAndEquip(cdp) {
  await evalJS(cdp, `(function(){
    var b = window.__battle;
    b.closeTutorial && b.closeTutorial(true);
    Achievements = Object.assign({}, Achievements, { unlocked: Object.assign({}, Achievements.unlocked, {
      first_win: 1, act1_clear: 1, win_bonewalker: 1, asc1_clear: 1, flawless: 1, burst_30: 1, no_relic_win: 1, all_chars_win: 1, full_clear: 1
    }) });
    var V = window.V25;
    V.syncProfile();
    V.equipItem('back', 'ember');
    V.equipItem('title', 'title_ember');
    V.equipItem('frame', 'frame_ember');
  })()`);
  await sleep(160);
}

async function seedTrialRecord(cdp) {
  await evalJS(cdp, `(function(){
    window.__battle.closeTutorial && window.__battle.closeTutorial(true);
    localStorage.setItem('cb.trials.v1', JSON.stringify({ version: 1, records: {
      trial_relicless: { cleared: true, bestTurns: 19, bestTimeMs: 145000, bestDmg: 132, clears: 1, attempts: 2, lastResult: 'win', lastAt: Date.now() }
    } }));
  })()`);
}

async function shot(cdp, file) {
  const r = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }, cdp.sid);
  fs.writeFileSync(path.join(OUT_DIR, file), Buffer.from(r.data, 'base64'));
  console.log('  shot ' + file);
}
async function layoutCheck(cdp, tag) {
  await evalJS(cdp, "(function(){try{document.getAnimations().forEach(function(a){try{if(a.animationName==='titleShellIn'){a.finish();}}catch(e){}});}catch(e){}})()");
  await sleep(30);
  const info = await evalJS(cdp, `(function(){
    var out = { iw: innerWidth, ih: innerHeight, docSW: document.documentElement.scrollWidth, bodySW: document.body.scrollWidth };
    var t = document.getElementById('titleScreen');
    if (t && t.classList.contains('show')) { out.titleSW = t.scrollWidth; out.titleSH = t.scrollHeight; out.titleCH = t.clientHeight; }
    var gb = document.querySelector('#galleryView.show .v25-gallery-box');
    if (gb) { out.gSW = gb.scrollWidth; out.gCW = gb.clientWidth; out.gSH = gb.scrollHeight; out.gCH = gb.clientHeight; }
    var tb = document.querySelector('#trialHallView.show .v25-trial-box');
    if (tb) { out.tSW = tb.scrollWidth; out.tCW = tb.clientWidth; out.tSH = tb.scrollHeight; out.tCH = tb.clientHeight; }
    var ic = document.querySelector('.v25-trial-intro.show .v25-intro-card');
    if (ic) { out.iSW = ic.scrollWidth; out.iCW = ic.clientWidth; out.iSH = ic.scrollHeight; out.iCH = ic.clientHeight; }
    var cc = document.querySelector('#v25Ceremony.show .v25-ceremony-card');
    if (cc) { out.cSW = cc.scrollWidth; out.cCW = cc.clientWidth; }
    var rc = document.getElementById('resultCard');
    if (rc && document.getElementById('result').classList.contains('show')) { out.rcSW = rc.scrollWidth; out.rcCW = rc.clientWidth; }
    return out;
  })()`);
  const bad = info.docSW > info.iw + 1 || info.bodySW > info.iw + 1 ||
    (info.titleSH && info.titleSH > info.titleCH + 2) ||
    (info.gSW && info.gSW > info.gCW + 2) ||
    (info.tSW && info.tSW > info.tCW + 2) ||
    (info.iSW && info.iSW > info.iCW + 2) ||
    (info.cSW && info.cSW > info.cCW + 2) ||
    (info.rcSW && info.rcSW > info.rcCW + 2);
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
    /* 1) 主菜单 + 通用解锁装备（后续同页复用：殿堂 → 收藏馆 → 图鉴） */
    await reloadClean(cdp, 1600, 900, 'zh');
    await unlockAllAndEquip(cdp);
    let l = await layoutCheck(cdp, 'title-1600');
    if (l.bad) fails++;
    check('title-1600');
    await shot(cdp, 'preview-v2.5-title-1600.png');

    await evalJS(cdp, "window.V25.openGallery('back');");
    await sleep(520);
    l = await layoutCheck(cdp, 'ceremony-1600');
    if (l.bad) fails++;
    await shot(cdp, 'preview-v2.5-ceremony-1600.png');
    await evalJS(cdp, "(function(){ var d=document.getElementById('v25HallDismiss'); if(d) d.click(); })()");
    await sleep(340);
    l = await layoutCheck(cdp, 'gallery-back-1600');
    if (l.bad) fails++;
    check('gallery-back-1600');
    await shot(cdp, 'preview-v2.5-gallery-back-1600.png');

    await evalJS(cdp, "document.querySelector('#galleryTabs [data-v25-gtab=\"title\"]').click();");
    await sleep(360);
    l = await layoutCheck(cdp, 'gallery-titles-1600');
    if (l.bad) fails++;
    check('gallery-titles-1600');
    await shot(cdp, 'preview-v2.5-gallery-titles-1600.png');
    await evalJS(cdp, "window.V25.closeGallery();");
    await sleep(240);

    await evalJS(cdp, "window.__battle.openCodex('collection');");
    await sleep(420);
    l = await layoutCheck(cdp, 'codex-collection-1600');
    if (l.bad) fails++;
    check('codex-collection-1600');
    await shot(cdp, 'preview-v2.5-codex-collection-1600.png');

    /* 2) 收藏馆竖屏 500×900 */
    await reloadClean(cdp, 500, 900, 'zh');
    await unlockAllAndEquip(cdp);
    await evalJS(cdp, "window.V25.openGallery('back');");
    await sleep(420);
    await evalJS(cdp, "(function(){ var d=document.getElementById('v25HallDismiss'); if(d) d.click(); })()");
    await sleep(360);
    l = await layoutCheck(cdp, 'gallery-back-500');
    if (l.bad) fails++;
    check('gallery-back-500');
    await shot(cdp, 'preview-v2.5-gallery-back-500.png');

    /* 3) 试炼大厅 1600×900 */
    await reloadClean(cdp, 1600, 900, 'zh');
    await seedTrialRecord(cdp);
    await evalJS(cdp, "window.V25.openTrialHall();");
    await sleep(480);
    l = await layoutCheck(cdp, 'trial-hall-1600');
    if (l.bad) fails++;
    check('trial-hall-1600');
    await shot(cdp, 'preview-v2.5-trial-hall-1600.png');
    await evalJS(cdp, "(function(){ var box=document.querySelector('#trialHallView .v25-trial-box'); if(box) box.scrollTop = box.scrollHeight; })()");
    await sleep(360);
    l = await layoutCheck(cdp, 'trial-hall-bottom-1600');
    if (l.bad) fails++;
    check('trial-hall-bottom-1600');
    await shot(cdp, 'preview-v2.5-trial-hall-bottom-1600.png');

    /* 4) 试炼大厅 500×900 */
    await reloadClean(cdp, 500, 900, 'zh');
    await seedTrialRecord(cdp);
    await evalJS(cdp, "window.V25.openTrialHall();");
    await sleep(480);
    l = await layoutCheck(cdp, 'trial-hall-500');
    if (l.bad) fails++;
    check('trial-hall-500');
    await shot(cdp, 'preview-v2.5-trial-hall-500.png');

    /* 5) 开场题字（hold 不自动开始） */
    await reloadClean(cdp, 1600, 900, 'zh');
    await seedTrialRecord(cdp);
    await evalJS(cdp, "window.V25.openTrialHall();");
    await sleep(260);
    await evalJS(cdp, "window.V25.openTrialIntro('trial_relicless', { hold: true });");
    await sleep(460);
    l = await layoutCheck(cdp, 'trial-intro-1600');
    if (l.bad) fails++;
    check('trial-intro-1600');
    await shot(cdp, 'preview-v2.5-trial-intro-1600.png');

    /* 6) 试炼战斗 HUD */
    await reloadClean(cdp, 1600, 900, 'zh');
    await seedTrialRecord(cdp);
    await evalJS(cdp, "window.V25.openTrialHall(); window.V25.startTrial('trial_relicless', { skipIntro: true });");
    await sleep(1850);
    l = await layoutCheck(cdp, 'trial-battle-1600');
    if (l.bad) fails++;
    check('trial-battle-1600');
    await shot(cdp, 'preview-v2.5-trial-battle-1600.png');

    /* 7) 试炼通关结算 */
    await reloadClean(cdp, 1600, 900, 'zh');
    await seedTrialRecord(cdp);
    await evalJS(cdp, "localStorage.removeItem('cb.trials.v1'); window.V25.openTrialHall(); window.V25.startTrial('trial_relicless', { skipIntro: true });");
    await sleep(420);
    await evalJS(cdp, "window.__battle.v25TrialFinishBattle('win');");
    await sleep(1600);
    await evalJS(cdp, "(function(){ Run.stats.turns = 16; Run.stats.dmgDealt = 146; Run.stats.maxHit = 34; window.__battle.v25TrialFinishBattle('win'); })()");
    await sleep(980);
    l = await layoutCheck(cdp, 'trial-result-win-1600');
    if (l.bad) fails++;
    check('trial-result-win-1600');
    await shot(cdp, 'preview-v2.5-trial-result-win-1600.png');

    /* 8) 重试后失败结算 */
    await evalJS(cdp, "document.getElementById('v25TrialRetry').click();");
    await sleep(520);
    await evalJS(cdp, "window.__battle.v25TrialFinishBattle('lose');");
    await sleep(1050);
    l = await layoutCheck(cdp, 'trial-result-lose-1600');
    if (l.bad) fails++;
    check('trial-result-lose-1600');
    await shot(cdp, 'preview-v2.5-trial-result-lose-1600.png');

    /* 9) 英文试炼大厅 */
    await reloadClean(cdp, 1600, 900, 'en');
    await seedTrialRecord(cdp);
    await evalJS(cdp, "window.V25.openTrialHall();");
    await sleep(480);
    fails += await cjkCheck(cdp, '#trialHallView', 'en-trial-hall');
    l = await layoutCheck(cdp, 'en-trial-hall-1600');
    if (l.bad) fails++;
    check('en-trial-hall-1600');
    await shot(cdp, 'preview-v2.5-en-trial-hall-1600.png');
  } finally {
    await cdp.close();
  }
  const files = fs.readdirSync(OUT_DIR).filter((f) => f.endsWith('.png')).sort();
  console.log('  files(' + files.length + '): ' + files.join(', '));
  console.log(`PREVIEW-V25: ${fails ? fails + ' issue(s)' : 'all clean'}`);
  process.exit(fails ? 1 : 0);
}
main().catch((e) => { console.error(e && e.stack || e); process.exit(1); });
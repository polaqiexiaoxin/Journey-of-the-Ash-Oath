/**
 * 烬誓之旅 · 单机去联网清理本版预览
 * 输出 3 张设置 · 高级页截图到 ../预览图/v3.4预览图/05_单机设置/：
 *   01_settings-adv-1600.png / 02_settings-adv-500.png / 03_settings-adv-en-1600.png
 * 同时输出各视口高级页的几何检查结果（无溢出、无裁切、语言/缩放/说明齐全）。
 * 用法：node tests/preview-offline.js
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'index.html');
const URL_FILE = 'file:///' + encodeURI(SRC.replace(/\\/g, '/'));
const OUT_DIR = path.resolve(ROOT, '..', '预览图', 'v3.4预览图', '05_单机设置');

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
      let msg; try { msg = JSON.parse(String(ev.data)); } catch (e) { return; }
      if (msg.id && this.pending.has(msg.id)) {
        const p = this.pending.get(msg.id); this.pending.delete(msg.id);
        if (msg.error) p.reject(new Error(msg.error.message || JSON.stringify(msg.error))); else p.resolve(msg.result);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        const d = msg.params.exceptionDetails || {};
        this.errors.push((d.exception && (d.exception.description || d.exception.value)) || d.text || 'exception');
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
}

async function launch(browser) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'card-preview-offline-'));
  const proc = spawn(browser, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--mute-audio',
    '--allow-file-access-from-files', '--force-device-scale-factor=1', '--remote-debugging-port=0',
    '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
  const portFile = path.join(profile, 'DevToolsActivePort');
  let port = 0, wsPath = '';
  for (let i = 0; i < 160; i++) {
    if (fs.existsSync(portFile)) {
      try {
        const lines = fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
        if (lines[0] && lines[1]) { port = parseInt(lines[0], 10); wsPath = lines[1]; break; }
      } catch (e) { /* retry */ }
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
      if (await evalJS(cdp, "document.readyState==='complete' && !!window.__battle && !!window.V30 && !!document.getElementById('v31SetTab-adv')")) return;
    } catch (e) {}
    await sleep(50);
  }
  throw new Error('页面启动超时');
}

async function capture(cdp, cfg) {
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: cfg.w, height: cfg.h, deviceScaleFactor: 1, mobile: !!cfg.mobile }, cdp.sid);
  await cdp.send('Page.navigate', { url: URL_FILE + '?skipNotice=1&t=' + Date.now() }, cdp.sid);
  await waitReady(cdp);
  await evalJS(cdp, "(function(){ try{localStorage.clear()}catch(e){} var b=window.__battle; b.setAnim('off'); if(b.setLang) b.setLang('" + (cfg.lang || 'zh') + "'); b.closeTutorial && b.closeTutorial(true); b.openSettings(); document.getElementById('v31SetTab-adv').click(); })()");
  await sleep(220);
  const metrics = await evalJS(cdp, `(function(){
    var $ = function(id){ return document.getElementById(id); };
    var box = document.querySelector('#settings .settings-box');
    var pane = $('v31SetPane-adv');
    var br = box ? box.getBoundingClientRect() : null;
    var pr = pane ? pane.getBoundingClientRect() : null;
    var visibleNote = pane ? Array.prototype.slice.call(pane.querySelectorAll('.v31-set-desc')).filter(function(n){ return n.getBoundingClientRect().height > 0; }).map(function(n){ return n.textContent.trim(); }) : [];
    var cloudIds = ['setCloudRow','setCloud','setCloudNick','cloudPushSave','cloudPullSave','cloudBoardBtn','cloudStatus','cloudBoardView','v31CloudFold'];
    var leaked = cloudIds.filter(function(id){ return !!$(id); });
    return {
      vw: innerWidth, vh: innerHeight,
      box: br ? { l: Math.round(br.left), t: Math.round(br.top), r: Math.round(br.right), b: Math.round(br.bottom), w: Math.round(br.width), h: Math.round(br.height) } : null,
      boxOverflow: box ? { sw: box.scrollWidth, cw: box.clientWidth, sh: box.scrollHeight, ch: box.clientHeight } : null,
      pane: pr ? { l: Math.round(pr.left), t: Math.round(pr.top), r: Math.round(pr.right), b: Math.round(pr.bottom), h: Math.round(pr.height) } : null,
      paneOverflow: pane ? { sw: pane.scrollWidth, cw: pane.clientWidth, sh: pane.scrollHeight, ch: pane.clientHeight } : null,
      docOverflowX: document.documentElement.scrollWidth > innerWidth + 1,
      hasLang: !!$('langOpts'), hasScale: !!$('scaleOpts'), leaked: leaked,
      notes: visibleNote, errors: 0
    };
  })()`);
  const r = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }, cdp.sid);
  fs.writeFileSync(path.join(OUT_DIR, cfg.file), Buffer.from(r.data, 'base64'));
  return { file: cfg.file, lang: cfg.lang || 'zh', metrics, errors: cdp.errors.slice(0, 3) };
}

(async () => {
  const browser = findBrowser();
  if (!browser) throw new Error('未找到 Chrome / Edge，可设置 CHROME_PATH');
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const cdp = await launch(browser);
  try {
    const jobs = [
      { file: '01_settings-adv-1600.png', w: 1600, h: 900, lang: 'zh' },
      { file: '02_settings-adv-500.png', w: 500, h: 900, lang: 'zh', mobile: true },
      { file: '03_settings-adv-en-1600.png', w: 1600, h: 900, lang: 'en' }
    ];
    for (const job of jobs) {
      const res = await capture(cdp, job);
      console.log(JSON.stringify(res));
    }
  } finally {
    await cdp.close();
  }
})().catch((e) => { console.error(e && e.stack || e); process.exit(1); });
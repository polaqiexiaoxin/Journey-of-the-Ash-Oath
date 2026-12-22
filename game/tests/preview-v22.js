/**
 * 卡牌战斗 · v2.2 预览图生成（Chrome DevTools Protocol，真实时间渲染）
 * 输出到 ../v2.2预览图/：4 敌两排 / 5 敌多意图条 / 范围牌预演 / 竖屏 / 关键词图鉴 / 英文界面。
 * 用法：node tests/preview-v22.js
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'index.html');
const URL_FILE = 'file:///' + encodeURI(SRC.replace(/\\/g, '/'));
const OUT_DIR = path.resolve(ROOT, '..', 'v2.2预览图');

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
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'card-preview-v22-'));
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
      if (await evalJS(cdp, "document.readyState==='complete' && !!window.__battle && !!document.getElementById('titleScreen')")) return;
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
  await sleep(150);
  await evalJS(cdp, `window.__battle.setAnim('full'); window.__battle.setLang('${lang || 'zh'}');` + (lang === 'en' ? "document.body.classList.add('lang-en');" : ''));
  await sleep(300);
}
async function shot(cdp, file) {
  const r = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }, cdp.sid);
  fs.writeFileSync(path.join(OUT_DIR, file), Buffer.from(r.data, 'base64'));
  console.log('  shot ' + file);
}

const SELECT_CARD = `(function(){
  var cel = document.querySelector('#handArea .card');
  if (!cel) return false;
  var r = cel.getBoundingClientRect();
  var x = r.left + r.width / 2, y = r.top + r.height / 2;
  function pe(t){ cel.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', isPrimary: true })); }
  pe('pointerdown'); pe('pointerup'); return true;
})()`;

async function main() {
  const browser = findBrowser();
  if (!browser) { console.error('未找到 Chrome / Edge'); process.exit(2); }
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const cdp = await launch(browser);
  let fails = 0;
  const check = (tag) => { if (cdp.errors.length) { fails++; console.log('  WARN errors ' + tag + ': ' + cdp.errors.join(' | ').slice(0, 160)); } };
  try {
    // 1) 4 敌两排（1600×900）
    await reloadClean(cdp, 1600, 900, 'zh');
    await evalJS(cdp, "window.__battle.startBattleFormation(['warden','duskblade','warden','hound'], 12346);");
    await sleep(2200);
    check('4enemy');
    await shot(cdp, 'preview-v2.2-battle-4enemy-1600.png');

    // 2) 5 敌多意图条（1600×900）
    await reloadClean(cdp, 1600, 900, 'zh');
    await evalJS(cdp, "window.__battle.startBattleFormation(['warden','duskblade','cryptpriest','guard','hound'], 12346);");
    await sleep(2200);
    check('5enemy');
    await shot(cdp, 'preview-v2.2-battle-5enemy-1600.png');

    // 3) 5 敌 + 回旋斩范围预演（1600×900）
    await evalJS(cdp, `(function(){ var b=window.__battle; var s=b.getState(); b.setState({ energy:5, hand:[{uid:'PV-AOE',id:'huixuan',upgraded:false}], drawPile:[], discardPile:[] }); })();`);
    await sleep(160);
    await evalJS(cdp, SELECT_CARD);
    await sleep(280);
    check('aoe');
    await shot(cdp, 'preview-v2.2-aoe-preview-1600.png');

    // 4) 5 敌（1366×768）
    await reloadClean(cdp, 1366, 768, 'zh');
    await evalJS(cdp, "window.__battle.startBattleFormation(['warden','duskblade','cryptpriest','guard','hound'], 12346);");
    await sleep(2200);
    check('5enemy-1366');
    await shot(cdp, 'preview-v2.2-battle-5enemy-1366.png');

    // 5) 4 敌竖屏（500×900）
    await reloadClean(cdp, 500, 900, 'zh');
    await evalJS(cdp, "window.__battle.startBattleFormation(['warden','duskblade','warden','hound'], 12346);");
    await sleep(2200);
    check('4enemy-500');
    await shot(cdp, 'preview-v2.2-battle-4enemy-500.png');

    // 6) 关键词图鉴（1600×900）
    await reloadClean(cdp, 1600, 900, 'zh');
    await evalJS(cdp, "window.__battle.openCodex('keywords');");
    await sleep(450);
    check('keywords');
    await shot(cdp, 'preview-v2.2-codex-keywords-1600.png');

    // 7) 5 敌英文界面（1600×900）
    await reloadClean(cdp, 1600, 900, 'en');
    await evalJS(cdp, "window.__battle.startBattleFormation(['warden','duskblade','cryptpriest','guard','hound'], 12346);");
    await sleep(2200);
    check('5enemy-en');
    await shot(cdp, 'preview-v2.2-battle-5enemy-en-1600.png');
  } finally {
    await cdp.close();
  }
  console.log(`PREVIEW-V22: ${fails ? fails + ' page(s) with console errors' : 'all clean'}`);
  process.exit(fails ? 1 : 0);
}
main().catch((e) => { console.error(e && e.stack || e); process.exit(1); });
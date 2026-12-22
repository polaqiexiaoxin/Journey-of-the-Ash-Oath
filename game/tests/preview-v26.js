/**
 * 卡牌战斗 · v2.6 预览图生成（Chrome DevTools Protocol，真实时间渲染）
 * 输出到 ../v2.6预览图/：
 *  1 设置 · 界面主题 · 哥特 1600×900 中文
 *  2 设置 · 界面主题 · 霜蓝 1600×900 中文
 *  3 设置 · 界面主题 · 炽金 1600×900 中文
 *  4 设置 · 键位重绑 / 特效开关（炽金）1600×900 中文
 *  5 战斗 · 霜蓝主题 1600×900 中文
 *  6 战斗 · 炽金主题 1600×900 中文
 *  7 战斗 · 轻盈预设 + 120% 字号（霜蓝）1600×900 中文
 *  8 战斗 · 极简预设（哥特）1600×900 中文
 *  9 战斗 · 高对比 + 色盲双编码（霜蓝）1600×900 中文
 * 10 统计图表 · 数据表替代视图 1600×900 中文
 * 11 设置 · 竖屏 500×900 中文
 * 12 英文设置面板 1600×900 英文
 * 13 英文战斗 · 霜蓝主题 1600×900 英文
 * 用法：node tests/preview-v26.js
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'index.html');
const URL_FILE = 'file:///' + encodeURI(SRC.replace(/\\/g, '/'));
const OUT_DIR = path.resolve(ROOT, '..', 'v2.6预览图');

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
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'card-preview-v26-'));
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
      if (await evalJS(cdp, "document.readyState==='complete' && !!window.__battle && !!window.V26 && !!document.getElementById('titleScreen')")) return;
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
  await evalJS(cdp, `window.V26._reset(); window.__battle.setAnim('full'); window.__battle.setLang('${lang || 'zh'}');` + (lang === 'en' ? "document.body.classList.add('lang-en');" : ''));
  await sleep(320);
}

async function unlockThemes(cdp) {
  await evalJS(cdp, `(function(){
    var b = window.__battle;
    b.closeTutorial && b.closeTutorial(true);
    Achievements = Object.assign({}, Achievements, { unlocked: Object.assign({}, Achievements.unlocked, {
      first_win: 1, act1_clear: 1
    }) });
    window.V26.syncUI();
  })()`);
  await sleep(140);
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
    var box = document.querySelector('#settings.show .settings-box');
    if (box) { out.sbSW = box.scrollWidth; out.sbCW = box.clientWidth; out.sbSH = box.scrollHeight; out.sbCH = box.clientHeight; }
    var hand = document.getElementById('handArea');
    if (hand) { out.handSW = hand.scrollWidth; out.handCW = hand.clientWidth; }
    var stageEl = document.getElementById('stage');
    if (stageEl) { out.stageSW = stageEl.scrollWidth; out.stageCW = stageEl.clientWidth; }
    return out;
  })()`);
  /* stage 内部为绝对定位单位 + 自身 overflow:hidden，其 scrollWidth 不代表页面溢出；页面级溢出以 docSW / bodySW 为准 */
  const bad = info.docSW > info.iw + 1 || info.bodySW > info.iw + 1 ||
    (info.sbSW && info.sbSW > info.sbCW + 2) ||
    (info.handCW && info.handSW > info.handCW + 16);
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
    /* 1) 设置面板 · 哥特主题 1600×900 */
    await reloadClean(cdp, 1600, 900, 'zh');
    await unlockThemes(cdp);
    await evalJS(cdp, "window.__battle.openSettings();");
    await sleep(260);
    await evalJS(cdp, "var b=document.querySelector('#settings .settings-box'); if(b) b.scrollTop = 0;");
    await sleep(80);
    let l = await layoutCheck(cdp, 'settings-gothic-1600');
    if (l.bad) fails++;
    check('settings-gothic-1600');
    await shot(cdp, 'preview-v2.6-settings-gothic-1600.png');

    /* 2) 设置面板 · 霜蓝主题 */
    await evalJS(cdp, "window.__battle.setTheme('frost');");
    await sleep(760);
    await evalJS(cdp, "var b=document.querySelector('#settings .settings-box'); if(b) b.scrollTop = 0;");
    await sleep(80);
    l = await layoutCheck(cdp, 'settings-frost-1600');
    if (l.bad) fails++;
    check('settings-frost-1600');
    await shot(cdp, 'preview-v2.6-settings-frost-1600.png');

    /* 3) 设置面板 · 炽金主题 */
    await evalJS(cdp, "window.__battle.setTheme('emberdusk');");
    await sleep(760);
    await evalJS(cdp, "var b=document.querySelector('#settings .settings-box'); if(b) b.scrollTop = 0;");
    await sleep(80);
    l = await layoutCheck(cdp, 'settings-emberdusk-1600');
    if (l.bad) fails++;
    check('settings-emberdusk-1600');
    await shot(cdp, 'preview-v2.6-settings-emberdusk-1600.png');

    /* 4) 设置面板 · 键位重绑与特效开关 */
    await evalJS(cdp, "(function(){ var r=document.getElementById('v26KeyReset'); if(r) r.scrollIntoView({block:'end'}); })()");
    await sleep(180);
    l = await layoutCheck(cdp, 'settings-keys-emberdusk-1600');
    if (l.bad) fails++;
    check('settings-keys-emberdusk-1600');
    await shot(cdp, 'preview-v2.6-settings-keys-emberdusk-1600.png');

    /* 5) 战斗 · 霜蓝主题 */
    await evalJS(cdp, "window.__battle.closeSettings(); window.__battle.setTheme('frost');");
    await sleep(720);
    await evalJS(cdp, "window.__battle.startRun(20261, 0);");
    await sleep(2350);
    l = await layoutCheck(cdp, 'battle-frost-1600');
    if (l.bad) fails++;
    check('battle-frost-1600');
    await shot(cdp, 'preview-v2.6-battle-frost-1600.png');

    /* 6) 战斗 · 炽金主题 */
    await evalJS(cdp, "window.__battle.setTheme('emberdusk');");
    await sleep(760);
    l = await layoutCheck(cdp, 'battle-emberdusk-1600');
    if (l.bad) fails++;
    check('battle-emberdusk-1600');
    await shot(cdp, 'preview-v2.6-battle-emberdusk-1600.png');

    /* 7) 战斗 · 轻盈预设 + 120% 字号（霜蓝） */
    await reloadClean(cdp, 1600, 900, 'zh');
    await unlockThemes(cdp);
    await evalJS(cdp, "window.__battle.setTheme('frost'); window.__battle.setVisualPreset('lite'); window.__battle.setFontScale(120);");
    await sleep(760);
    await evalJS(cdp, "window.__battle.startRun(20262, 0);");
    await sleep(2350);
    l = await layoutCheck(cdp, 'battle-frost-lite-font120-1600');
    if (l.bad) fails++;
    check('battle-frost-lite-font120-1600');
    await shot(cdp, 'preview-v2.6-battle-frost-lite-font120-1600.png');

    /* 8) 战斗 · 极简预设（哥特） */
    await reloadClean(cdp, 1600, 900, 'zh');
    await unlockThemes(cdp);
    await evalJS(cdp, "window.__battle.setVisualPreset('minimal');");
    await sleep(240);
    await evalJS(cdp, "window.__battle.startRun(20263, 0);");
    await sleep(2200);
    l = await layoutCheck(cdp, 'battle-gothic-minimal-1600');
    if (l.bad) fails++;
    check('battle-gothic-minimal-1600');
    await shot(cdp, 'preview-v2.6-battle-gothic-minimal-1600.png');

    /* 9) 战斗 · 高对比 + 色盲双编码（霜蓝） */
    await reloadClean(cdp, 1600, 900, 'zh');
    await unlockThemes(cdp);
    await evalJS(cdp, "window.__battle.setTheme('frost'); window.__battle.setHighContrast(true); window.__battle.setColorblind(true);");
    await sleep(760);
    await evalJS(cdp, "window.__battle.startRun(20264, 0);");
    await sleep(2350);
    l = await layoutCheck(cdp, 'battle-frost-hc-colorblind-1600');
    if (l.bad) fails++;
    check('battle-frost-hc-colorblind-1600');
    await shot(cdp, 'preview-v2.6-battle-frost-hc-colorblind-1600.png');

    /* 10) 统计图表 · 数据表替代视图（先写入 3 条历史对局，保证表格有真实分组行） */
    await reloadClean(cdp, 1600, 900, 'zh');
    await unlockThemes(cdp);
    await evalJS(cdp, `(function(){
      var mk = function (o) { return Object.assign({ result: 'win', charId: 'knight', ascension: 0, seed: 20261, chapter: 3, turns: 24, dmgDealt: 420, maxHit: 42, battlesWon: 12, deckSize: 24, gold: 130, relics: 3, hp: 54, maxHp: 78, at: Date.now(), durationMs: 780000, diedTo: '', rating: 'A', picks: [], dailyMods: [], maxBattleKills: 3, guardKills: 4, potionsUsed: 1 }, o); };
      var data = { version: 3, list: [
        mk({ at: Date.now() - 3600000 }),
        mk({ result: 'lose', charId: 'pyromancer', ascension: 1, seed: 20262, chapter: 2, turns: 17, dmgDealt: 280, maxHit: 31, battlesWon: 7, diedTo: 'warden', rating: 'B', at: Date.now() - 7200000 }),
        mk({ charId: 'bonewalker', ascension: 2, seed: 20263, chapter: 3, turns: 29, dmgDealt: 505, maxHit: 55, battlesWon: 13, rating: 'S', at: Date.now() - 10800000 })
      ] };
      localStorage.setItem('cb.history.v1', JSON.stringify(data));
    })()`);
    await cdp.send('Page.reload', {}, cdp.sid);
    await waitReady(cdp);
    await sleep(360);
    await evalJS(cdp, "window.V26._reset(); window.__battle.closeTutorial && window.__battle.closeTutorial(true); window.__battle.setLang('zh'); window.__battle.startRun(20264, 0);");
    await sleep(1900);
    await evalJS(cdp, "window.__battle.openStats();");
    await sleep(320);
    await evalJS(cdp, "var t=document.getElementById('v26StatsTableBtn'); if(t) t.click();");
    await sleep(200);
    l = await layoutCheck(cdp, 'stats-datatable-1600');
    if (l.bad) fails++;
    check('stats-datatable-1600');
    await shot(cdp, 'preview-v2.6-stats-datatable-1600.png');

    /* 11) 设置面板 · 竖屏 500×900 */
    await reloadClean(cdp, 500, 900, 'zh');
    await unlockThemes(cdp);
    await evalJS(cdp, "window.__battle.openSettings();");
    await sleep(280);
    await evalJS(cdp, "var b=document.querySelector('#settings .settings-box'); if(b) b.scrollTop = 0;");
    await sleep(80);
    l = await layoutCheck(cdp, 'settings-gothic-500');
    if (l.bad) fails++;
    check('settings-gothic-500');
    await shot(cdp, 'preview-v2.6-settings-gothic-500.png');

    /* 12) 英文设置面板 */
    await reloadClean(cdp, 1600, 900, 'en');
    await unlockThemes(cdp);
    await evalJS(cdp, "window.__battle.openSettings();");
    await sleep(280);
    await evalJS(cdp, "var b=document.querySelector('#settings .settings-box'); if(b) b.scrollTop = 0;");
    await sleep(80);
    fails += await cjkCheck(cdp, '#settings .settings-box', 'en-settings');
    l = await layoutCheck(cdp, 'en-settings-1600');
    if (l.bad) fails++;
    check('en-settings-1600');
    await shot(cdp, 'preview-v2.6-en-settings-1600.png');

    /* 13) 英文战斗 · 霜蓝主题 */
    await evalJS(cdp, "window.__battle.closeSettings(); window.__battle.setTheme('frost');");
    await sleep(760);
    await evalJS(cdp, "window.__battle.startRun(20265, 0);");
    await sleep(2350);
    fails += await cjkCheck(cdp, '#battleRoot', 'en-battle-root');
    fails += await cjkCheck(cdp, '#handArea', 'en-battle-hand');
    l = await layoutCheck(cdp, 'en-battle-frost-1600');
    if (l.bad) fails++;
    check('en-battle-frost-1600');
    await shot(cdp, 'preview-v2.6-en-battle-frost-1600.png');
  } finally {
    await cdp.close();
  }
  const files = fs.readdirSync(OUT_DIR).filter((f) => f.endsWith('.png')).sort();
  console.log('  files(' + files.length + '): ' + files.join(', '));
  console.log(`PREVIEW-V26: ${fails ? fails + ' issue(s)' : 'all clean'}`);
  process.exit(fails ? 1 : 0);
}
main().catch((e) => { console.error(e && e.stack || e); process.exit(1); });
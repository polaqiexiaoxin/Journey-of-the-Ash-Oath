/**
 * 卡牌战斗 · v2.3 预览图生成（Chrome DevTools Protocol，真实时间渲染）
 * 输出到 ../v2.3预览图/：标题词缀 / 每日开局横幅 / 3 存档槽 / 导入导出 / 统计面板 / 成就分组 / 结算评级 / 竖屏统计 / 英文标题。
 * 用法：node tests/preview-v23.js
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'index.html');
const URL_FILE = 'file:///' + encodeURI(SRC.replace(/\\/g, '/'));
const OUT_DIR = path.resolve(ROOT, '..', 'v2.3预览图');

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
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'card-preview-v23-'));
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
async function seedAndReload(cdp, w, h, lang, seedExpr) {
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }, cdp.sid);
  cdp.errors = [];
  await cdp.send('Page.navigate', { url: URL_FILE + '?t=' + Date.now() }, cdp.sid);
  await waitReady(cdp);
  await evalJS(cdp, "try{localStorage.clear()}catch(e){}");
  await evalJS(cdp, seedExpr);
  await cdp.send('Page.reload', {}, cdp.sid);
  await waitReady(cdp);
  await sleep(160);
  await evalJS(cdp, `window.__battle.setAnim('full'); window.__battle.setLang('${lang || 'zh'}');` + (lang === 'en' ? "document.body.classList.add('lang-en');" : ''));
  await sleep(320);
}
async function shot(cdp, file) {
  const r = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }, cdp.sid);
  fs.writeFileSync(path.join(OUT_DIR, file), Buffer.from(r.data, 'base64'));
  console.log('  shot ' + file);
}
async function layoutCheck(cdp, tag) {
  const info = await evalJS(cdp, `(function(){
    var out = { iw: innerWidth, ih: innerHeight, docSW: document.documentElement.scrollWidth, bodySW: document.body.scrollWidth };
    var t = document.getElementById('titleScreen');
    if (t && t.classList.contains('show')) { out.titleSW = t.scrollWidth; out.titleSH = t.scrollHeight; out.titleCH = t.clientHeight; }
    var vis = document.querySelector('.overlay.show .overlay-box');
    if (vis) { out.boxSW = vis.scrollWidth; out.boxCW = vis.clientWidth; out.boxSH = vis.scrollHeight; out.boxCH = vis.clientHeight; }
    return out;
  })()`);
  const bad = info.docSW > info.iw + 1 || info.bodySW > info.iw + 1 || (info.titleSH && info.titleSH > info.titleCH + 2) || (info.boxSW && info.boxSW > info.boxCW + 2);
  console.log('  layout ' + tag + ' ' + JSON.stringify(info) + (bad ? '  <-- OVERFLOW' : ''));
  return info;
}

const SEED_HISTORY = `(function(){
  function ent(o, i){
    return Object.assign({ result:'win', charId:'knight', ascension:0, seed:1000+i, chapter:2, turns:24, dmgDealt:260, maxHit:28, battlesWon:6,
      deckSize:24, gold:120, relics:2, hp:60, maxHp:78, at:Date.now() - (i+1)*3600000, daily:'', durationMs:480000, diedTo:'',
      rating:'A', picks:['zhanhun','chudun'], dailyMods:[], maxBattleKills:3, guardKills:0, potionsUsed:1 }, o);
  }
  var list = [
    ent({ result:'lose', charId:'knight', ascension:1, turns:12, dmgDealt:140, maxHit:22, chapter:1, daily:'', diedTo:'warden', rating:'C', hp:0, durationMs:150000, at:Date.now()-600000 }, 0),
    ent({ result:'win', charId:'pyromancer', ascension:3, turns:22, dmgDealt:330, maxHit:34, rating:'A', picks:['huoyu','jinzhu'], at:Date.now()-1800000 }, 1),
    ent({ result:'lose', charId:'bonewalker', ascension:0, turns:9, dmgDealt:90, maxHit:18, chapter:1, diedTo:'duskblade', rating:'C', hp:0, durationMs:120000, at:Date.now()-3600000 }, 2),
    ent({ result:'win', charId:'knight', ascension:0, turns:19, dmgDealt:210, maxHit:26, rating:'S', daily:'2026-12-20', dailyMods:['reward_shift','opening_thorns','opening_armor'], at:Date.now()-7200000 }, 3),
    ent({ result:'win', charId:'pyromancer', ascension:1, turns:30, dmgDealt:290, maxHit:30, rating:'B', picks:['zhanhun','huixuan'], at:Date.now()-10800000 }, 4),
    ent({ result:'lose', charId:'knight', ascension:4, turns:16, dmgDealt:180, maxHit:24, chapter:1, diedTo:'cryptpriest', rating:'C', hp:0, durationMs:210000, at:Date.now()-14400000 }, 5),
    ent({ result:'win', charId:'pyromancer', ascension:0, turns:18, dmgDealt:230, maxHit:31, rating:'S', daily:'2026-12-19', dailyMods:['elite_guard','opening_surge','opening_armor'], at:Date.now()-18000000 }, 6),
    ent({ result:'win', charId:'bonewalker', ascension:2, turns:28, dmgDealt:270, maxHit:29, rating:'A', picks:['chudun','zhanhun'], at:Date.now()-19800000 }, 7),
    ent({ result:'lose', charId:'pyromancer', ascension:2, turns:11, dmgDealt:110, maxHit:20, chapter:1, diedTo:'hound', rating:'C', hp:0, durationMs:130000, at:Date.now()-21600000 }, 8)
  ];
  localStorage.setItem('cb.history.v1', JSON.stringify({ version:3, list:list }));
  localStorage.setItem('cb.records.v1', JSON.stringify({ version:1, wins:7, losses:4, bestTurns:19, bestDamage:330, bestHit:34 }));
  localStorage.setItem('cb.ach.v1', JSON.stringify({ version:1, unlocked:{ first_win:Date.now()-86400000, act1_clear:Date.now()-86400000, win_knight:Date.now()-86400000, win_pyromancer:Date.now()-43200000, burst_30:Date.now()-43200000, deck_30:Date.now()-36000000, daily_clear:Date.now()-7200000, rich_300:Date.now()-3600000 } }));
})()`;

async function main() {
  const browser = findBrowser();
  if (!browser) { console.error('未找到 Chrome / Edge'); process.exit(2); }
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const cdp = await launch(browser);
  let fails = 0;
  const check = (tag) => { if (cdp.errors.length) { fails++; console.log('  WARN errors ' + tag + ': ' + cdp.errors.join(' | ').slice(0, 220)); cdp.errors = []; } };
  try {
    // 1) 标题 + 今日词缀徽标（1600×900 中文）
    await reloadClean(cdp, 1600, 900, 'zh');
    await evalJS(cdp, "window.__battle.showTitle();");
    await sleep(650);
    const l1 = await layoutCheck(cdp, 'title-zh');
    if (l1.titleSH > l1.titleCH + 2) fails++;
    check('title');
    await shot(cdp, 'preview-v2.3-title-affix-1600.png');

    // 2) 每日挑战开局横幅 + 词缀生效（1600×900 中文）
    await evalJS(cdp, "window.__battle.setTitleDailyMode(true); window.__battle.startFromTitle(); window.__battle.closeTutorial && window.__battle.closeTutorial(true);");
    await sleep(1150);
    await layoutCheck(cdp, 'daily-start');
    check('daily-start');
    await shot(cdp, 'preview-v2.3-daily-start-1600.png');

    // 3) 3 存档槽（槽 1/2 有效 + 槽 3 损坏）
    await reloadClean(cdp, 1600, 900, 'zh');
    await evalJS(cdp, "window.__battle.startRunMap(12345, 0); window.__battle.exitRunToTitle(true);");
    await sleep(500);
    await evalJS(cdp, "window.__battle.setActiveSlot(2); window.__battle.startRunMap(23456, 1); window.__battle.exitRunToTitle(true);");
    await sleep(500);
    await evalJS(cdp, "localStorage.setItem('cb.save.slot3.v1','{broken json'); window.__battle.setActiveSlot(1); window.__battle.showTitle(); window.__battle.openSlots();");
    await sleep(520);
    const l3 = await layoutCheck(cdp, 'slots');
    if (l3.boxSW > l3.boxCW + 2) fails++;
    check('slots');
    await shot(cdp, 'preview-v2.3-slots-1600.png');

    // 4) 存档导出弹层（槽 1）
    await evalJS(cdp, "window.__battle.closeSlots(); window.__battle.openSaveIO(1,'export');");
    await sleep(460);
    const l4 = await layoutCheck(cdp, 'saveio');
    if (l4.boxSW > l4.boxCW + 2) fails++;
    check('saveio');
    await shot(cdp, 'preview-v2.3-saveio-1600.png');

    // 5) 统计面板（种子历史 9 局）
    await seedAndReload(cdp, 1600, 900, 'zh', SEED_HISTORY);
    await evalJS(cdp, "window.__battle.openStats();");
    await sleep(720);
    const l5 = await layoutCheck(cdp, 'stats');
    if (l5.boxSW > l5.boxCW + 2) fails++;
    check('stats');
    await shot(cdp, 'preview-v2.3-stats-1600.png');

    // 6) 成就分组 / 进度 / 隐藏成就
    await evalJS(cdp, "window.__battle.closeStats(); window.__battle.openAchievements();");
    await sleep(520);
    const l6 = await layoutCheck(cdp, 'achievements');
    if (l6.boxSW > l6.boxCW + 2) fails++;
    check('achievements');
    await shot(cdp, 'preview-v2.3-achievements-1600.png');
    // 6b) 成就滚动到底部：挑战分组 + 隐藏成就（赤手空拳）
    await evalJS(cdp, "(function(){ var box=document.querySelector('#achView .meta-box'); if(box) box.scrollTop = box.scrollHeight; })()");
    await sleep(260);
    check('achievements-challenge');
    await shot(cdp, 'preview-v2.3-achievements-challenge-1600.png');

    // 7) 结算评级 + 每日词缀标注 + 余烬横幅（每日挑战结算）
    await reloadClean(cdp, 1600, 900, 'zh');
    await evalJS(cdp, "(function(){ var b=window.__battle; b.closeTutorial && b.closeTutorial(true); b.startRun(12345,0); })();");
    await sleep(900);
    await evalJS(cdp, "(function(){ var b=window.__battle; b.dismissBanner(); var d=b.getDailyChallenge(); b.simulateFinishRun('win', { daily:d.date, hp:78, maxHp:78, stats:{ turns:18, dmgDealt:260, maxHit:32 } }); })();");
    await sleep(560);
    const l7 = await layoutCheck(cdp, 'result');
    if (l7.boxSW > l7.boxCW + 2) fails++;
    check('result');
    await shot(cdp, 'preview-v2.3-result-rating-1600.png');

    // 8) 竖屏统计（500×900）
    await seedAndReload(cdp, 500, 900, 'zh', SEED_HISTORY);
    await evalJS(cdp, "window.__battle.openStats();");
    await sleep(720);
    const l8 = await layoutCheck(cdp, 'stats-500');
    if (l8.boxSW > l8.boxCW + 2) fails++;
    check('stats-500');
    await shot(cdp, 'preview-v2.3-stats-500.png');

    // 9) 英文标题（1600×900）
    await reloadClean(cdp, 1600, 900, 'en');
    await evalJS(cdp, "window.__battle.showTitle();");
    await sleep(650);
    const cjk = await evalJS(cdp, "(function(){ var t=document.getElementById('titleScreen').innerText||''; var m=t.match(/[\\u3400-\\u9fff]+/g); return m ? m.slice(0,8) : []; })()");
    if (cjk && cjk.length) { fails++; console.log('  WARN title-en CJK: ' + cjk.join(',')); }
    check('title-en');
    await shot(cdp, 'preview-v2.3-title-en-1600.png');
  } finally {
    await cdp.close();
  }
  console.log(`PREVIEW-V23: ${fails ? fails + ' issue(s)' : 'all clean'}`);
  process.exit(fails ? 1 : 0);
}
main().catch((e) => { console.error(e && e.stack || e); process.exit(1); });
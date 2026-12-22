/**
 * 卡牌战斗 · v2.4 预览图生成（Chrome DevTools Protocol，真实时间渲染）
 * 输出到 ../v2.4预览图/：
 *  1 卡牌大图 + 升级对比（1600×900 中文）
 *  2 卡牌大图竖屏（500×900 中文）
 *  3 商店卡牌大图（1600×900 中文）
 *  4 升级选牌卡牌大图（1600×900 中文）
 *  5 战斗日志抽屉（1600×900 中文）
 *  6 结算伤害构成（1600×900 中文）
 *  7 结算伤害构成竖屏（500×900 中文）
 *  8 演出预设设置行（1600×900 中文）
 *  9 英文卡牌大图（1600×900 英文）
 * 10 英文战斗日志（1600×900 英文）
 * 11 击杀慢动作（1600×900 中文）
 * 用法：node tests/preview-v24.js
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'index.html');
const URL_FILE = 'file:///' + encodeURI(SRC.replace(/\\/g, '/'));
const OUT_DIR = path.resolve(ROOT, '..', 'v2.4预览图');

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
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'card-preview-v24-'));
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
  await sleep(160);
  await evalJS(cdp, `window.__battle.setAnim('full'); window.__battle.setLang('${lang || 'zh'}');` + (lang === 'en' ? "document.body.classList.add('lang-en');" : ''));
  await sleep(280);
}
async function startBattle(cdp, seed, lang) {
  await evalJS(cdp, `(function(){var b=window.__battle; b.closeTutorial&&b.closeTutorial(true); b.setLang('${lang || 'zh'}'); b.startRun(${seed || 12345},0); setTimeout(function(){ try{b.dismissBanner&&b.dismissBanner();}catch(e){} }, 60);})()`);
  await sleep(980);
  await evalJS(cdp, "(function(){try{window.__battle.dismissBanner&&window.__battle.dismissBanner();}catch(e){}})()");
  await sleep(120);
}
async function seedHand(cdp) {
  await evalJS(cdp, "(function(){var b=window.__battle; b.setState({energy:3,hand:[{id:'zhanhun',uid:'v24z',upgraded:false},{id:'huixuan',uid:'v24h',upgraded:false},{id:'heiyao',uid:'v24y',upgraded:false}]});})()");
  await sleep(340);
}
async function shot(cdp, file) {
  const r = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }, cdp.sid);
  fs.writeFileSync(path.join(OUT_DIR, file), Buffer.from(r.data, 'base64'));
  console.log('  shot ' + file);
}
async function layoutCheck(cdp, tag) {
  // 无头页面在没有新帧时可能停在 titleShellIn 入场首帧（translateY(1.2vh) 会虚增 scrollHeight）；
  // 只结束标题入场动画，保留慢动作等演出动画在其自然时间点供截图。
  await evalJS(cdp, "(function(){try{document.getAnimations().forEach(function(a){try{if(a.animationName==='titleShellIn'){a.finish();}}catch(e){}});}catch(e){}})()");
  await sleep(40);
  const info = await evalJS(cdp, `(function(){
    var out = { iw: innerWidth, ih: innerHeight, docSW: document.documentElement.scrollWidth, bodySW: document.body.scrollWidth };
    var t = document.getElementById('titleScreen');
    if (t && t.classList.contains('show')) { out.titleSW = t.scrollWidth; out.titleSH = t.scrollHeight; out.titleCH = t.clientHeight; }
    var vis = document.querySelector('.overlay.show .overlay-box');
    if (vis) { out.boxSW = vis.scrollWidth; out.boxCW = vis.clientWidth; out.boxSH = vis.scrollHeight; out.boxCH = vis.clientHeight; }
    var db = document.querySelector('#cardDetail.show .v24-detail-box');
    if (db) { out.detailSW = db.scrollWidth; out.detailCW = db.clientWidth; }
    var rc = document.getElementById('resultCard');
    if (rc && document.getElementById('result').classList.contains('show')) { out.rcSW = rc.scrollWidth; out.rcCW = rc.clientWidth; }
    var rp = document.getElementById('v24ResultReport');
    if (rp) { out.repSW = rp.scrollWidth; out.repCW = rp.clientWidth; }
    return out;
  })()`);
  const bad = info.docSW > info.iw + 1 || info.bodySW > info.iw + 1 ||
    (info.titleSH && info.titleSH > info.titleCH + 2) ||
    (info.boxSW && info.boxSW > info.boxCW + 2) ||
    (info.detailSW && info.detailSW > info.detailCW + 2) ||
    (info.rcSW && info.rcSW > info.rcCW + 2) ||
    (info.repSW && info.repSW > info.repCW + 2);
  console.log('  layout ' + tag + ' ' + JSON.stringify(info) + (bad ? '  <-- OVERFLOW' : ''));
  return { info, bad };
}
async function cjkCheck(cdp, selector, tag) {
  const cjk = await evalJS(cdp, `(function(){ var el=document.querySelector(${JSON.stringify(selector)}); var t=el?el.innerText||'':''; var m=t.match(/[\\u3400-\\u9fff]+/g); return m ? m.slice(0,10) : []; })()`);
  if (cjk && cjk.length) { console.log('  WARN CJK ' + tag + ': ' + cjk.join(',')); return 1; }
  return 0;
}

async function damageResult(cdp) {
  await startBattle(cdp, 777, 'zh');
  await evalJS(cdp, "(function(){var b=window.__battle; b.setAnim('off');})()");
  await sleep(60);
  await evalJS(cdp, `(function(){
    var b=window.__battle, V=window.V24;
    V.damageDealt('phys', 48, { log:false }); V.damageDealt('fire', 22, { log:false });
    V.damageDealt('poison', 10, { log:false }); V.damageDealt('thorns', 6, { log:false });
    V.damageDealt('other', 14, { log:false });
    V.damageTaken('铁誓护卫', 30); V.damageTaken('骸骨魔王', 12); V.damageTaken('暮刃刺客', 8); V.damageTaken('灼烧', 4);
    var fc={name:'斩魂',cost:1,glyph:'⚔',type:'attack',hue:0};
    V.cardPlayed(fc,'zhanhun'); V.cardPlayed(fc,'zhanhun'); V.cardPlayed(fc,'zhanhun');
    Run.stats.turns=5; Run.stats.dmgDealt=100; Run.stats.maxHit=32;
    V.endBattle(Run,S,'win');
    b.simulateFinishRun('win', { hp:60, maxHp:78, chapter:3, battlesWon:7, deck:new Array(20).fill({id:'zhanhun'}) });
  })()`);
  await sleep(560);
  await evalJS(cdp, "(function(){var b=window.__battle; b.setAnim('full'); var r=document.getElementById('v24ResultReport'); var box=document.getElementById('resultCard'); if(r&&box){ var top=r.offsetTop - 16; if(box.scrollHeight>box.clientHeight+4){ box.scrollTop=Math.max(0, top); } }})()");
  await sleep(420);
}

async function main() {
  const browser = findBrowser();
  if (!browser) { console.error('未找到 Chrome / Edge'); process.exit(2); }
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const cdp = await launch(browser);
  let fails = 0;
  const check = (tag) => { if (cdp.errors.length) { fails++; console.log('  WARN errors ' + tag + ': ' + cdp.errors.join(' | ').slice(0, 220)); cdp.errors = []; } };
  try {
    // 1) 中文战斗：卡牌大图 + 升级对比（1600×900）
    await reloadClean(cdp, 1600, 900, 'zh');
    await startBattle(cdp, 12345, 'zh');
    await seedHand(cdp);
    await evalJS(cdp, "document.querySelector('#handArea .card[data-card-id=\"zhanhun\"] .card-zoom').click();");
    await sleep(520);
    const l1 = await layoutCheck(cdp, 'card-detail-1600');
    if (l1.bad) fails++;
    check('card-detail-1600');
    await shot(cdp, 'preview-v2.4-card-detail-1600.png');

    // 2) 竖屏卡牌大图（500×900）
    await reloadClean(cdp, 500, 900, 'zh');
    await startBattle(cdp, 12345, 'zh');
    await seedHand(cdp);
    await evalJS(cdp, "document.querySelector('#handArea .card[data-card-id=\"zhanhun\"] .card-zoom').click();");
    await sleep(520);
    const l2 = await layoutCheck(cdp, 'card-detail-500');
    if (l2.bad) fails++;
    check('card-detail-500');
    await shot(cdp, 'preview-v2.4-card-detail-500.png');

    // 3) 商店卡牌大图（1600×900）
    await reloadClean(cdp, 1600, 900, 'zh');
    await evalJS(cdp, "window.__battle.closeTutorial&&window.__battle.closeTutorial(true); window.__battle.startRunMap(12345,0);");
    await sleep(520);
    await evalJS(cdp, "window.__battle.jumpToMapNode('r1c0');");
    await sleep(560);
    await evalJS(cdp, "document.querySelector('#shopCards .card-zoom').click();");
    await sleep(520);
    const l3 = await layoutCheck(cdp, 'shop-detail-1600');
    if (l3.bad) fails++;
    check('shop-detail-1600');
    await shot(cdp, 'preview-v2.4-shop-detail-1600.png');

    // 4) 升级选牌卡牌大图（1600×900）
    await reloadClean(cdp, 1600, 900, 'zh');
    await evalJS(cdp, "window.__battle.closeTutorial&&window.__battle.closeTutorial(true); window.__battle.startRunMap(12345,0);");
    await sleep(520);
    await evalJS(cdp, "window.__battle.jumpToMapNode('r1c1');");
    await sleep(520);
    await evalJS(cdp, "document.getElementById('campUpgrade').click();");
    await sleep(520);
    await evalJS(cdp, "document.querySelector('#pickGrid .card .card-zoom').click();");
    await sleep(520);
    const l4 = await layoutCheck(cdp, 'upgrade-detail-1600');
    if (l4.bad) fails++;
    check('upgrade-detail-1600');
    await shot(cdp, 'preview-v2.4-upgrade-detail-1600.png');

    // 5) 战斗日志抽屉（1600×900 中文）
    await reloadClean(cdp, 1600, 900, 'zh');
    await startBattle(cdp, 20261220, 'zh');
    await evalJS(cdp, `(function(){
      var V=window.V24;
      V.beginBattle(S, Run);
      V.logEvent('system','战斗开始 · 第 1 回合','Battle start');
      V.drawDone(5,0);
      V.logEvent('play','打出【回旋斩】（1 能量）','Played Whirlwind Slash');
      V.logEvent('dmg','回旋斩 对 狂乱骨犬 造成 14 点物理伤害（格挡抵消 3）','Whirlwind Slash dealt 14 physical to Warden');
      V.logEvent('status','狂乱骨犬 获得 3 层易伤','Warden gained 3 Vulnerable');
      V.logEvent('play','打出【斩魂】（1 能量）','Played Soul Cleaver');
      V.logEvent('dmg','斩魂 触发暴击，对 狂乱骨犬 造成 26 点物理伤害','Soul Cleaver crit for 26 physical');
      V.logEvent('kill','击杀 狂乱骨犬','Killed Warden');
      V.discardDone(2);
      V.logEvent('burn','回合结束：狂乱骨犬 受到 4 点灼烧伤害','End turn: Warden took 4 Burn');
      V.logEvent('shuffle','弃牌堆 5 张洗回抽牌堆','Reshuffled 5 cards into draw pile');
      document.getElementById('battleLog').click();
    })()`);
    await sleep(560);
    const l5 = await layoutCheck(cdp, 'battle-log-1600');
    if (l5.bad) fails++;
    check('battle-log-1600');
    await shot(cdp, 'preview-v2.4-battle-log-1600.png');

    // 6) 结算伤害构成（1600×900 中文）
    await reloadClean(cdp, 1600, 900, 'zh');
    await damageResult(cdp);
    const l6 = await layoutCheck(cdp, 'result-dmg-1600');
    if (l6.bad) fails++;
    check('result-dmg-1600');
    await shot(cdp, 'preview-v2.4-result-dmg-1600.png');

    // 7) 结算伤害构成竖屏（500×900 中文）
    await reloadClean(cdp, 500, 900, 'zh');
    await damageResult(cdp);
    const l7 = await layoutCheck(cdp, 'result-dmg-500');
    if (l7.bad) fails++;
    check('result-dmg-500');
    await shot(cdp, 'preview-v2.4-result-dmg-500.png');

    // 8) 设置面板 · 演出预设与伤害数字合并（1600×900 中文）
    await reloadClean(cdp, 1600, 900, 'zh');
    await evalJS(cdp, "window.__battle.showTitle();");
    await sleep(480);
    await evalJS(cdp, "window.__battle.openSettings();");
    await sleep(520);
    const l8 = await layoutCheck(cdp, 'settings-presets-1600');
    if (l8.bad) fails++;
    check('settings-presets-1600');
    await shot(cdp, 'preview-v2.4-settings-presets-1600.png');

    // 9) 英文卡牌大图（1600×900 英文）
    await reloadClean(cdp, 1600, 900, 'en');
    await startBattle(cdp, 12345, 'en');
    await seedHand(cdp);
    await evalJS(cdp, "document.querySelector('#handArea .card[data-card-id=\"zhanhun\"] .card-zoom').click();");
    await sleep(520);
    fails += await cjkCheck(cdp, '#cardDetail', 'en-card-detail');
    const l9 = await layoutCheck(cdp, 'en-card-detail-1600');
    if (l9.bad) fails++;
    check('en-card-detail-1600');
    await shot(cdp, 'preview-v2.4-en-card-detail-1600.png');

    // 10) 英文战斗日志（1600×900 英文）
    await reloadClean(cdp, 1600, 900, 'en');
    await startBattle(cdp, 20261220, 'en');
    await evalJS(cdp, `(function(){
      var V=window.V24;
      V.beginBattle(S, Run);
      V.logEvent('system','Battle start - Turn 1','Battle start');
      V.drawDone(5,0);
      V.logEvent('play','Played Whirlwind Slash (1 Energy)','Played Whirlwind Slash');
      V.logEvent('dmg','Whirlwind Slash dealt 14 physical damage to Frenzied Bone Hound','Whirlwind Slash dealt 14 physical');
      V.logEvent('status','Frenzied Bone Hound gained 3 Vulnerable','Frenzied Bone Hound gained 3 Vulnerable');
      V.logEvent('play','Played Soul Cleaver (1 Energy)','Played Soul Cleaver');
      V.logEvent('dmg','Soul Cleaver crit for 26 physical damage','Soul Cleaver crit for 26 physical');
      V.logEvent('kill','Killed Frenzied Bone Hound','Killed Frenzied Bone Hound');
      V.discardDone(2);
      V.logEvent('burn','End turn: Frenzied Bone Hound took 4 Burn damage','End turn: Frenzied Bone Hound took 4 Burn');
      V.logEvent('shuffle','Reshuffled 5 cards into draw pile','Reshuffled 5 cards');
      document.getElementById('battleLog').click();
    })()`);
    await sleep(560);
    fails += await cjkCheck(cdp, '#battleLogPanel', 'en-battle-log');
    const l10 = await layoutCheck(cdp, 'en-battle-log-1600');
    if (l10.bad) fails++;
    check('en-battle-log-1600');
    await shot(cdp, 'preview-v2.4-en-battle-log-1600.png');

    // 11) 击杀慢动作（1600×900 中文）
    await reloadClean(cdp, 1600, 900, 'zh');
    await startBattle(cdp, 12345, 'zh');
    await sleep(780);
    const slowOk = await evalJS(cdp, "window.__battle.slowMoKill('kill')");
    await sleep(240);
    console.log('  slowmo active=' + (await evalJS(cdp, "window.__battle.isSlowMoActive()")) + ' ok=' + slowOk);
    if (!slowOk) fails++;
    const l11 = await layoutCheck(cdp, 'slowmo-kill-1600');
    if (l11.bad) fails++;
    check('slowmo-kill-1600');
    await shot(cdp, 'preview-v2.4-slowmo-kill-1600.png');
  } finally {
    await cdp.close();
  }
  console.log(`PREVIEW-V24: ${fails ? fails + ' issue(s)' : 'all clean'}`);
  process.exit(fails ? 1 : 0);
}
main().catch((e) => { console.error(e && e.stack || e); process.exit(1); });
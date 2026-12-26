/**
 * 烬誓之旅 · v3.0 预览图生成（Chrome DevTools Protocol，真实时间渲染）
 * 输出到 ../预览图/v3.4预览图/03_剧情与系统/（≥28 张：标题四角色 / 公告 / 牌组预览 / 设置 / 第三幕地图 / 叙事 / 支线 /
 * 战斗 HUD / 首领三阶段 / 四结局 / 图鉴剧情页 / 历史统计 / 余烬试炼 / 英文 / 500 竖屏 / 静态降级）
 * 用法：npm run test:preview:v30
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'index.html');
const URL_FILE = 'file:///' + encodeURI(SRC.replace(/\\/g, '/'));
const OUT_DIR = path.resolve(ROOT, '..', '预览图', 'v3.4预览图', '03_剧情与系统');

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
}

async function launch(browser) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'card-preview-v30-'));
  const proc = spawn(browser, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--mute-audio',
    '--force-device-scale-factor=1', '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
  const portFile = path.join(profile, 'DevToolsActivePort');
  let port = 0, wsPath = '';
  for (let i = 0; i < 160; i++) {
    if (fs.existsSync(portFile)) {
      try {
        const lines = fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
        if (lines[0] && lines[1]) { port = parseInt(lines[0], 10); wsPath = lines[1]; break; }
      } catch (e) { /* Chrome 尚未写完，下一轮重试 */ }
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
      if (await evalJS(cdp, "document.readyState==='complete' && !!window.__battle && !!window.V30 && !!window.V30Story && !!window.V30_DATA && !!document.getElementById('titleScreen')")) return;
    } catch (e) {}
    await sleep(50);
  }
  throw new Error('页面启动超时');
}
async function reloadClean(cdp, w, h, lang) {
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }, cdp.sid);
  cdp.errors = [];
  await cdp.send('Page.navigate', { url: URL_FILE + '?skipNotice=1&t=' + Date.now() }, cdp.sid);
  await waitReady(cdp);
  await evalJS(cdp, "try{localStorage.clear()}catch(e){}");
  await cdp.send('Page.reload', {}, cdp.sid);
  await waitReady(cdp);
  await sleep(220);
  await evalJS(cdp, `(function(){
    var b = window.__battle;
    b.closeTutorial && b.closeTutorial(true);
    b.setAnim('full'); b.setLang('${lang || 'zh'}');
    window.V30.applySettings({ lastSeenVersion: '3.2.0', textSpeed: 'instant', skipReadStory: false });
    b.showTitle && b.showTitle();
    window.V30.refreshTitleExtras();
    document.getElementById('titleScreen').classList.add('show');
    try { document.getAnimations().forEach(function(a){ try { if (a.animationName === 'titleShellIn' || a.animationName === 'v27NoticeIn') a.finish(); } catch(e){} }); } catch(e){}
  })()`);
  await sleep(260);
}
async function seedStory(cdp, opts) {
  const o = opts || {};
  await evalJS(cdp, `(function(){
    var o = ${JSON.stringify(o)};
    if (o.prologue !== false) localStorage.setItem('cb.story.v1', JSON.stringify({ version: 1, prologue: { seen: true, done: true, doneAt: 1766000000000, choices: ['touch', 'remember'], ending: 'remember' } }));
    if (o.archive) {
      var arch = { version: 1,
        seen: { interlude: true, landing: true, belltower: true, campfire: true },
        side: { vera: 'remember', knight: 'reforge', morn: 'name', wanderer: 'accept' },
        endings: { seen: { ending_rekindle: 1766000000001, ending_break: 1766000000002, ending_crown: 1766000000003, ending_shore: 1766000000004 }, last: 'ending_shore', trueUnlocked: true } };
      localStorage.setItem('cb.story.act3.v1', JSON.stringify(arch));
    }
    var b = window.__battle;
    b.showTitle && b.showTitle();
    window.V30.refreshTitleExtras();
    try { document.getAnimations().forEach(function(a){ try { if (a.animationName === 'titleShellIn' || a.animationName === 'v27NoticeIn') a.finish(); } catch(e){} }); } catch(e){}
  })()`);
  await sleep(220);
}
async function unlockPrologueAndTitle(cdp) {
  await seedStory(cdp, { prologue: true });
  await evalJS(cdp, "document.querySelector('#charOpts .char-opt[data-char=\"ash_wanderer\"]').click();");
  await sleep(180);
}
async function fakeFinalRunJS() {
  return `(function(){
    var R = window.BattleRules;
    var run = R.makeRun(250505, 'ash_wanderer', 0);
    run.chapter = 3; run.floor = 6;
    run.mapPos = R.genMap(250505, 3).rows[6][0].id;
    run.act3 = { side: { vera: 'remember', knight: 'reforge', morn: 'name', wanderer: 'accept' }, endChoice: '', sideDone: 4, bossPhase: 0 };
    return run;
  })()`;
}
async function openSideShot(cdp, id, optId) {
  const run = await evalJS(cdp, await fakeFinalRunJS());
  await evalJS(cdp, `(function(){
    window.__v30FakeRun = ${JSON.stringify(run)};
    window.V30Story.openSide('${id}', window.__v30FakeRun, function(){});
  })()`);
  await sleep(120);
  await evalJS(cdp, "var sk=document.getElementById('v30StorySkip'); if(sk) sk.click();");
  await sleep(140);
}
async function playEndingShot(cdp, eid) {
  await evalJS(cdp, `window.V30Story.playEnding('${eid}', null, null);`);
  await sleep(140);
}
async function shot(cdp, file) {
  const r = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }, cdp.sid);
  fs.writeFileSync(path.join(OUT_DIR, file), Buffer.from(r.data, 'base64'));
  console.log('  shot ' + file);
}
async function layoutCheck(cdp, tag) {
  await evalJS(cdp, `(function(){
    try { document.getAnimations().forEach(function(a){ try { if (a.animationName === 'titleShellIn' || a.animationName === 'v27NoticeIn') a.finish(); } catch(e){} }); } catch(e){}
  })()`);
  await sleep(60);
  const info = await evalJS(cdp, `(function(){
    var out = { iw: innerWidth, ih: innerHeight, docSW: document.documentElement.scrollWidth, bodySW: document.body.scrollWidth };
    var box = document.querySelector('#v30StoryView.show .v30-story-box'); if (box) { out.sb = [box.scrollWidth, box.clientWidth, box.scrollHeight, box.clientHeight]; }
    var nbox = document.querySelector('#v30Notice.show .v30-notice-box'); if (nbox) { out.nb = [nbox.scrollWidth, nbox.clientWidth, nbox.scrollHeight, nbox.clientHeight]; }
    var abox = document.querySelector('#v30TitleProgress'); if (abox) { out.ap = [abox.scrollWidth, abox.clientWidth]; }
    var mapbox = document.querySelector('#mapView.show .map-box'); if (mapbox) { out.mb = [mapbox.scrollWidth, mapbox.clientWidth]; }
    var detail = document.querySelector('#v30Detail.show .v30-detail-box'); if (detail) { out.db = [detail.scrollWidth, detail.clientWidth, detail.scrollHeight, detail.clientHeight]; }
    return out;
  })()`);
  const bad = info.docSW > info.iw + 1 || info.bodySW > info.iw + 1 ||
    (info.sb && (info.sb[0] > info.sb[1] + 2 || info.sb[2] > info.sb[3] + 2)) ||
    (info.nb && (info.nb[0] > info.nb[1] + 2 || info.nb[2] > info.nb[3] + 2)) ||
    (info.ap && info.ap[0] > info.ap[1] + 2) ||
    (info.mb && info.mb[0] > info.mb[1] + 2) ||
    (info.db && (info.db[0] > info.db[1] + 2 || info.db[2] > info.db[3] + 2));
  console.log('  layout ' + tag + ' ' + JSON.stringify(info) + (bad ? '  <-- OVERFLOW' : ''));
  return { info, bad };
}
async function cjkCheck(cdp, selector, tag, allow) {
  const cjk = await evalJS(cdp, `(function(){ var el=document.querySelector(${JSON.stringify(selector)}); var t=el?el.innerText||'':''; var m=t.match(/[\\u3400-\\u9fff]+/g); return m ? m.slice(0,10) : []; })()`);
  const left = (cjk || []).filter((x) => !(allow || []).some((a) => x.indexOf(a) >= 0));
  if (left.length) { console.log('  WARN CJK ' + tag + ': ' + left.join(',')); return 1; }
  return 0;
}

async function main() {
  const browser = findBrowser();
  if (!browser) { console.error('未找到 Chrome / Edge'); process.exit(2); }
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const cdp = await launch(browser);
  let fails = 0;
  const check = (tag) => { if (cdp.errors.length) { fails++; console.log('  WARN errors ' + tag + ': ' + cdp.errors.join(' | ').slice(0, 260)); cdp.errors = []; } };
  const shotCheck = async (tag, file, cdp2, selector, allow) => {
    const l = await layoutCheck(cdp2 || cdp, tag); if (l.bad) fails++;
    check(tag);
    await shot(cdp2 || cdp, file);
    if (selector) fails += await cjkCheck(cdp2 || cdp, selector, tag, allow);
  };
  try {
    /* 1–3 标题锁定三档尺寸 */
    await reloadClean(cdp, 1600, 900, 'zh');
    await shotCheck('title-locked-1600', '01_title-locked-1600.png');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false }, cdp.sid);
    await sleep(160);
    await shotCheck('title-locked-1366', '02_title-locked-1366.png');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 500, height: 900, deviceScaleFactor: 1, mobile: false }, cdp.sid);
    await sleep(160);
    await evalJS(cdp, "window.V30.refreshTitleExtras();");
    await sleep(120);
    await shotCheck('title-locked-500', '03_title-locked-500.png');

    /* 4–7 标题解锁灰烬行者牌组预览 / 英文标题 / 更新公告中英文 */
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false }, cdp.sid);
    await reloadClean(cdp, 1600, 900, 'zh');
    await unlockPrologueAndTitle(cdp);
    await evalJS(cdp, "document.getElementById('titleMoreBtn').click();"); await sleep(180);
    await shotCheck('title-ash-deck-1600', '04_title-ash-deck-1600.png');
    await evalJS(cdp, "document.getElementById('titleNotice').click();"); await sleep(180);
    await shotCheck('notice-zh-1600', '05_notice-zh-1600.png');
    await evalJS(cdp, "document.getElementById('v30NoticeOk').click();"); await sleep(80);
    await reloadClean(cdp, 1600, 900, 'en');
    await seedStory(cdp, { prologue: true, archive: true });
    await evalJS(cdp, "window.V30.refreshTitleExtras();"); await sleep(160);
    await shotCheck('title-en-1600', '06_title-en-1600.png', cdp, '#titleScreen');
    await evalJS(cdp, "document.getElementById('titleNotice').click();"); await sleep(180);
    await shotCheck('notice-en-1600', '07_notice-en-1600.png', cdp, '#v30Notice');
    await evalJS(cdp, "document.getElementById('v30NoticeOk').click();"); await sleep(60);

    /* 8 设置面板 · 辅助页（剧情文本速度 / 已读快进 / 键位折叠） */
    await reloadClean(cdp, 1600, 900, 'zh');
    await evalJS(cdp, "window.__battle.openSettings(); document.getElementById('v31SetTab-aux').click();"); await sleep(160);
    await shotCheck('settings-story-1600', '08_settings-story-1600.png');
    await evalJS(cdp, "window.__battle.closeSettings();"); await sleep(60);

    /* 9–10 第三幕地图 1600 / 500 */
    await reloadClean(cdp, 1600, 900, 'zh');
    await evalJS(cdp, "window.__battle.jumpToAct3('ash_wanderer', 250505, 0);"); await sleep(240);
    await shotCheck('map-act3-1600', '09_map-act3-1600.png');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 500, height: 900, deviceScaleFactor: 1, mobile: false }, cdp.sid);
    await sleep(160); await evalJS(cdp, "window.__battle.openMap ? window.__battle.openMap() : null;"); await sleep(160);
    await shotCheck('map-act3-500', '10_map-act3-500.png');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false }, cdp.sid);
    await sleep(120);

    /* 11 登陆叙事 */
    await evalJS(cdp, "window.V30Story.forceClose(); window.__battle.jumpToAct3('ash_wanderer', 250505, 0);"); await sleep(180);
    await evalJS(cdp, "(function(){ var m=window.__battle.getMap(); window.__battle.selectMapNode(m.reachable[0]); })()"); await sleep(200);
    await shotCheck('story-landing-1600', '11_story-landing-1600.png');

    /* 12–14 幕间 / 钟楼 / 篝火 */
    await evalJS(cdp, "window.V30Story.forceClose(); window.V30Story.playNarration('interlude', null);"); await sleep(180);
    await shotCheck('story-interlude-1600', '12_story-interlude-1600.png');
    await evalJS(cdp, "window.V30Story.forceClose(); window.V30Story.playNarration('belltower', null);"); await sleep(180);
    await shotCheck('story-belltower-1600', '13_story-belltower-1600.png');
    await evalJS(cdp, "window.V30Story.forceClose(); window.V30Story.playNarration('campfire', null);"); await sleep(180);
    await shotCheck('story-campfire-1600', '14_story-campfire-1600.png');
    await evalJS(cdp, "window.V30Story.forceClose();"); await sleep(60);

    /* 15–19 四条支线选项页 + 薇拉 500 竖屏 */
    await reloadClean(cdp, 1600, 900, 'zh');
    await seedStory(cdp, { prologue: true });
    await openSideShot(cdp, 'vera', 'remember');
    await shotCheck('side-vera-1600', '15_side-vera-1600.png');
    await evalJS(cdp, "window.V30Story.forceClose();"); await sleep(60);
    await openSideShot(cdp, 'knight', 'reforge');
    await shotCheck('side-knight-1600', '16_side-knight-1600.png');
    await evalJS(cdp, "window.V30Story.forceClose();"); await sleep(60);
    await openSideShot(cdp, 'morn', 'name');
    await shotCheck('side-morn-1600', '17_side-morn-1600.png');
    await evalJS(cdp, "window.V30Story.forceClose();"); await sleep(60);
    await openSideShot(cdp, 'wanderer', 'accept');
    await shotCheck('side-wanderer-1600', '18_side-wanderer-1600.png');
    await evalJS(cdp, "window.V30Story.forceClose();"); await sleep(60);
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 500, height: 900, deviceScaleFactor: 1, mobile: false }, cdp.sid);
    await sleep(120);
    await openSideShot(cdp, 'vera', 'remember');
    await shotCheck('side-vera-500', '19_side-vera-500.png');
    await evalJS(cdp, "window.V30Story.forceClose();"); await sleep(60);
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false }, cdp.sid);

    /* 20–24 灰烬行者战斗 HUD（护盾条 / 灼痕 / 引爆提示）+ 首领三阶段 */
    await reloadClean(cdp, 1600, 900, 'zh');
    await seedStory(cdp, { prologue: true });
    await evalJS(cdp, "window.__battle.jumpToAct3('ash_wanderer', 250505, 0);"); await sleep(180);
    await evalJS(cdp, "(function(){ var m=window.__battle.getMap(); window.__battle.selectMapNode(m.reachable[0]); })()"); await sleep(180);
    await evalJS(cdp, "document.getElementById('v30StorySkip').click();"); await sleep(320);
    await evalJS(cdp, `(function(){
      var b = window.__battle; var st = b.getState();
      var p = Object.assign({}, st.player, { emberShield: 7 });
      var e = Object.assign({}, st.enemy, { hp: Math.max(1, Math.round(st.enemy.maxHp * 0.55)), status: Object.assign({}, st.enemy.status, { scorch: 3 }) });
      b.setState({ player: p, enemy: e, enemies: [e] });
    })()`);
    await sleep(220);
    await shotCheck('battle-ash-hud-1600', '20_battle-ash-hud-1600.png');
    await evalJS(cdp, "window.__battle.startBattle('noctking', 250505);"); await sleep(360);
    await shotCheck('boss-phase1-1600', '21_boss-phase1-1600.png');
    await evalJS(cdp, `(function(){
      var b = window.__battle; var st = b.getState(); var e = Object.assign({}, st.enemy, { phase: 2, phase2: true, hp: 170, portrait: 'assets/enemies/noctking_p2.png', status: Object.assign({}, st.enemy.status, { strength: 3, thorns: 2 }) });
      b.setState({ enemy: e, enemies: [e] });
    })()`); await sleep(200);
    await shotCheck('boss-phase2-enraged-1600', '22_boss-phase2-enraged-1600.png');
    await evalJS(cdp, `(function(){
      var b = window.__battle; var st = b.getState(); var e = Object.assign({}, st.enemy, { phase: 3, phase2: true, hp: 80, portrait: 'assets/enemies/noctking_p3.png' });
      b.setState({ enemy: e, enemies: [e] });
    })()`); await sleep(200);
    await shotCheck('boss-phase3-1600', '23_boss-phase3-1600.png');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 500, height: 900, deviceScaleFactor: 1, mobile: false }, cdp.sid);
    await sleep(180); await evalJS(cdp, "window.V30.decorateBattle();"); await sleep(120);
    await shotCheck('boss-phase3-500', '24_boss-phase3-500.png');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false }, cdp.sid);
    await sleep(100);

    /* 25 终局抉择 */
    await reloadClean(cdp, 1600, 900, 'zh');
    await seedStory(cdp, { prologue: true, archive: true });
    await evalJS(cdp, `(function(){
      var R = window.BattleRules; var run = R.makeRun(250505, 'ash_wanderer', 0); run.chapter = 3; run.floor = 6; run.mapPos = R.genMap(250505, 3).rows[6][0].id;
      run.act3 = { side: { vera: 'remember', knight: 'reforge', morn: 'name', wanderer: 'accept' }, endChoice: '', sideDone: 4, bossPhase: 0 };
      window.V30Story.chooseEnding(run, function(){});
    })()`); await sleep(160);
    await evalJS(cdp, "document.getElementById('v30StorySkip').click();"); await sleep(160);
    await shotCheck('ending-choice-1600', '25_ending-choice-1600.png');

    /* 26–30 四个结局页 + 英文隐藏结局 + 静态降级 */
    for (const [idx, eid, file] of [[0, 'ending_rekindle', '26_ending-rekindle-1600.png'], [1, 'ending_break', '27_ending-break-1600.png'], [2, 'ending_crown', '28_ending-crown-1600.png'], [3, 'ending_shore', '29_ending-shore-1600.png']]) {
      await evalJS(cdp, "window.V30Story.forceClose();"); await sleep(60);
      await playEndingShot(cdp, eid);
      await shotCheck('ending-' + eid + '-1600', file);
    }
    await reloadClean(cdp, 1600, 900, 'en');
    await seedStory(cdp, { prologue: true, archive: true });
    await playEndingShot(cdp, 'ending_shore');
    await shotCheck('ending-shore-en-1600', '30_ending-shore-en-1600.png', cdp, '#v30StoryView');
    await reloadClean(cdp, 1600, 900, 'zh');
    await seedStory(cdp, { prologue: true, archive: true });
    await evalJS(cdp, "window.__battle.setAnim('off');"); await sleep(80);
    await playEndingShot(cdp, 'ending_shore');
    await shotCheck('ending-static-1600', '31_ending-static-1600.png');
    await evalJS(cdp, "window.V30Story.forceClose(); window.__battle.setAnim('full');"); await sleep(80);

    /* 32–36 图鉴未解锁/已解锁、支线回看详情、历史与统计筛选、余烬试炼 */
    await reloadClean(cdp, 1600, 900, 'zh');
    await evalJS(cdp, "window.__battle.openCodex('act3');"); await sleep(240);
    await shotCheck('codex-story-locked-1600', '32_codex-story-locked-1600.png');
    await evalJS(cdp, "window.__battle.closeCodex ? window.__battle.closeCodex() : 0; window.__battle.closeMetaViews && window.__battle.closeMetaViews();"); await sleep(80);
    await seedStory(cdp, { prologue: true, archive: true });
    await evalJS(cdp, "window.__battle.openCodex('act3');"); await sleep(240);
    await shotCheck('codex-story-unlocked-1600', '33_codex-story-unlocked-1600.png');
    await evalJS(cdp, "document.querySelector('#codexGrid [data-v27-key=\"side:vera\"]').click(); var ob=document.getElementById('v31CodexOpenBtn'); if(ob) ob.click();"); await sleep(200);
    await shotCheck('codex-detail-1600', '34_codex-detail-1600.png');
    await evalJS(cdp, "var c=document.getElementById('v30DetailClose'); if(c) c.click(); window.__battle.closeMetaViews && window.__battle.closeMetaViews();"); await sleep(100);

    await reloadClean(cdp, 1600, 900, 'zh');
    await seedStory(cdp, { prologue: true, archive: true });
    await evalJS(cdp, "window.__battle.startRun(12345, 0);"); await sleep(200);
    await evalJS(cdp, `(function(){
      var b = window.__battle;
      b.simulateFinishRun('win', { chapter: 3, hp: 70, maxHp: 70,
        act3: { side: { vera: 'remember', knight: 'reforge', morn: 'name', wanderer: 'accept' }, endChoice: 'shore', sideDone: 4, bossPhase: 0 },
        stats: { turns: 60, dmgDealt: 480, maxHit: 28, battlesWon: 7 } });
      document.getElementById('result').classList.remove('show');
    })()`); await sleep(160);
    await evalJS(cdp, "window.__battle.openHistory();"); await sleep(180);
    await shotCheck('history-ending-tag-1600', '35_history-ending-tag-1600.png');
    await evalJS(cdp, "window.__battle.closeMetaViews && window.__battle.closeMetaViews(); window.__battle.openStats();"); await sleep(200);
    await evalJS(cdp, "window.__battle.setStatsFilter({ chapter: 3, endingId: 'ending_shore' });"); await sleep(200);
    await shotCheck('stats-filter-1600', '36_stats-filter-1600.png');
    await evalJS(cdp, "window.__battle.closeMetaViews && window.__battle.closeMetaViews(); window.V25.openTrialHall();"); await sleep(240);
    await shotCheck('trial-hall-ash-1600', '37_trial-hall-ash-1600.png');

    /* 38 英文第三幕地图图例 */
    await reloadClean(cdp, 1600, 900, 'en');
    await seedStory(cdp, { prologue: true, archive: true });
    await evalJS(cdp, "window.__battle.jumpToAct3('ash_wanderer', 250505, 0);"); await sleep(220);
    await shotCheck('map-act3-en-1600', '38_map-act3-en-1600.png', cdp, '#mapView');
  } finally {
    await cdp.close();
  }
  const files = fs.readdirSync(OUT_DIR).filter((f) => f.endsWith('.png')).sort();
  console.log('  files(' + files.length + '): ' + files.join(', '));
  console.log(`PREVIEW-V30: ${fails ? fails + ' issue(s)' : 'all clean'}（共 ${files.length} 张）`);
  process.exit(fails || files.length < 28 ? 1 : 0);
}
main().catch((e) => { console.error(e && e.stack || e); process.exit(1); });
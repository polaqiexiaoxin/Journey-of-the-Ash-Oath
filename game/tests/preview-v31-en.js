/**
 * 烬誓之旅 · v3.1 #19 英文通读证据（Chrome DevTools Protocol）
 * 生成 20 张英文全流程截图到 ../预览图/v3.4预览图/04_英文通读/，同时逐屏审计：
 *   1) 可见文本无 CJK 残留（允许“中文”语言选项本身）
 *   2) 可见文本无被容器裁切（overflow hidden 的截断）
 *   3) 无横向溢出、无脚本报错
 * 用法：npm run test:preview:v31en
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'index.html');
const URL_FILE = 'file:///' + encodeURI(SRC.replace(/\\/g, '/'));
const OUT_DIR = path.resolve(ROOT, '..', '预览图', 'v3.4预览图', '04_英文通读');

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
        this.errors.push(d.exception && (d.exception.description || d.exception.value) || d.text || 'exception');
      } else if (msg.method === 'Log.entryAdded') {
        const e = msg.params.entry || {};
        const txt = String(e.text || '');
        if (e.level === 'error' && !(e.url && e.url.indexOf('manifest.webmanifest') >= 0) && txt.indexOf('manifest') < 0) this.errors.push(txt || 'console error');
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
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'card-preview-v31en-'));
  const proc = spawn(browser, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--mute-audio', '--allow-file-access-from-files',
    '--force-device-scale-factor=1', '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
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
async function reloadClean(cdp, w, h) {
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
    b.setAnim('full'); b.setLang('en');
    window.V30.applySettings({ lastSeenVersion: '3.2.0', textSpeed: 'instant', skipReadStory: false });
    b.showTitle && b.showTitle();
    window.V30.refreshTitleExtras();
    document.getElementById('titleScreen').classList.add('show');
    try { document.getAnimations().forEach(function(a){ try { if (a.animationName === 'titleShellIn' || a.animationName === 'v27NoticeIn') a.finish(); } catch(e){} }); } catch(e){}
  })()`);
  await sleep(320);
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
  await sleep(240);
}
async function shot(cdp, file) {
  const r = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }, cdp.sid);
  fs.writeFileSync(path.join(OUT_DIR, file), Buffer.from(r.data, 'base64'));
}
async function audit(cdp, tag) {
  const res = await evalJS(cdp, `(function(){
    function ownText(el) {
      var s = '';
      for (var i = 0; i < el.childNodes.length; i++) { var n = el.childNodes[i]; if (n.nodeType === 3) s += n.nodeValue; }
      return s.replace(/\\s+/g, ' ').trim();
    }
    function faded(el) {
      for (var p = el; p && p.nodeType === 1; p = p.parentElement) {
        var cs = getComputedStyle(p);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) return true;
        if (p.tagName === 'DETAILS' && !p.open) {
          var sm = p.querySelector(':scope > summary');
          if (sm && sm !== el && !sm.contains(el)) return true;
        }
      }
      return false;
    }
    function desc(el) {
      var s = el.tagName.toLowerCase() + (el.id ? '#' + el.id : '');
      if (el.className && typeof el.className === 'string') s += '.' + el.className.trim().split(/\\s+/).slice(0, 2).join('.');
      return s;
    }
    var cjk = [], clipped = [], visible = 0;
    var all = document.querySelectorAll('body *');
    for (var i = 0; i < all.length; i++) {
      var el = all[i], tag = el.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'LINK' || tag === 'META' || tag === 'BR') continue;
      if (el.closest && el.closest('#e2e-out')) continue;
      var txt = ownText(el);
      if (!txt || faded(el)) continue;
      var r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1 || r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) continue;
      visible++;
      // 语言选项「中文」/「简体中文」是语言自称，不算残留
      var t2 = txt.replace(/简体中文|中文/g, '');
      if (/[\\u3400-\\u9fff]/.test(t2)) cjk.push(desc(el) + '「' + t2.slice(0, 28) + '」');
      if (el.closest && el.closest('.card')) continue;
      var cs = getComputedStyle(el);
      if ((cs.overflow === 'hidden' || cs.overflowX === 'hidden' || cs.overflowY === 'hidden') && cs.textOverflow !== 'ellipsis') {
        if (el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 2) {
          clipped.push(desc(el) + '「' + txt.slice(0, 24) + '」' + el.scrollWidth + '/' + el.clientWidth + '×' + el.scrollHeight + '/' + el.clientHeight);
        }
      }
    }
    var docSW = document.documentElement.scrollWidth, bodySW = document.body.scrollWidth;
    return { cjk: cjk, clipped: clipped, visible: visible, overflow: (docSW > innerWidth + 1 || bodySW > innerWidth + 1) ? [docSW, bodySW, innerWidth] : null };
  })()`);
  const uniq = (a) => Array.from(new Set(a));
  const cjk = uniq(res.cjk), clipped = uniq(res.clipped);
  let bad = 0;
  if (res.overflow) { bad++; console.log('  OVERFLOW ' + tag + ' ' + JSON.stringify(res.overflow)); }
  if (cjk.length) { bad++; console.log('  CJK ' + tag + ' (' + cjk.length + '): ' + cjk.slice(0, 10).join(' | ')); }
  if (clipped.length) { bad++; console.log('  CLIP ' + tag + ' (' + clipped.length + '): ' + clipped.slice(0, 10).join(' | ')); }
  if (cdp.errors.length) { bad++; console.log('  ERR ' + tag + ': ' + cdp.errors.join(' | ').slice(0, 240)); cdp.errors = []; }
  return { bad, res };
}

const SHOTS = [
  '01_title-en-1600.png', '02_title-more-en-1600.png', '03_settings-graphics-en-1600.png', '04_settings-audio-en-1600.png',
  '05_settings-aux-en-1600.png', '06_settings-adv-en-1600.png', '07_map-act3-en-1600.png', '08_story-interlude-en-1600.png',
  '09_battle-ash-hud-en-1600.png', '10_battle-cryptpriest-en-1600.png', '11_boss-phase2-en-1600.png', '12_codex-cards-en-1600.png',
  '13_codex-act3-en-1600.png', '14_codex-side-detail-en-1600.png', '15_ember-memory-en-1600.png', '16_trial-hall-en-1600.png',
  '17_history-en-1600.png', '18_stats-en-1600.png', '19_notice-en-1600.png', '20_ending-shore-en-1600.png'
];

async function main() {
  const browser = findBrowser();
  if (!browser) { console.error('未找到 Chrome / Edge'); process.exit(2); }
  fs.mkdirSync(OUT_DIR, { recursive: true });
  for (const f of SHOTS) { try { fs.unlinkSync(path.join(OUT_DIR, f)); } catch (e) {} }
  const cdp = await launch(browser);
  let fails = 0;
  let idx = 0;
  const take = async (tag, file) => {
    await sleep(260);
    // 截图前收起瞬态提示条/成就横幅（仅影响截图，不改游戏行为）
    await evalJS(cdp, `(function(){
      var p = document.getElementById('v24PresetToast'); if (p) { p.classList.remove('show'); p.style.display = 'none'; }
      var t = document.getElementById('v27Toast'); if (t) { t.classList.remove('show'); t.style.display = 'none'; }
      var bs = document.querySelectorAll('.ember-banner'); for (var i = 0; i < bs.length; i++) { bs[i].classList.remove('show'); bs[i].style.display = 'none'; }
    })()`);
    await sleep(60);
    const a = await audit(cdp, tag);
    fails += a.bad;
    await shot(cdp, file);
    idx++;
    console.log('  [' + idx + '/20] ' + file + (a.bad ? '  <-- ' + a.bad + ' issue' : '  ok'));
  };
  // v3.4 BUG-19：对阵标题仅开场展示 3 秒，战斗预览等它淡出后再拍稳定态
  const waitVsTitleGone = async () => {
    for (let i = 0; i < 45; i++) {
      const gone = await evalJS(cdp, `(function(){ var el = document.getElementById('battleVsTitle'); return !el || getComputedStyle(el).display === 'none'; })()`);
      if (gone) break;
      await sleep(120);
    }
    await sleep(120);
  };
  try {
    /* 1 标题（解锁满档案） */
    await reloadClean(cdp, 1600, 900);
    await seedStory(cdp, { prologue: true, archive: true });
    await take('title-en', SHOTS[0]);

    /* 2 标题「更多」抽屉 */
    await evalJS(cdp, "document.getElementById('titleMoreBtn').click();"); await sleep(180);
    await take('title-more', SHOTS[1]);
    await evalJS(cdp, "document.getElementById('titleMoreBtn').click();"); await sleep(80);

    /* 3–6 设置四页签 */
    await evalJS(cdp, "window.__battle.openSettings();"); await sleep(160);
    await evalJS(cdp, "document.getElementById('v31SetTab-graphics').click();"); await take('settings-graphics', SHOTS[2]);
    await evalJS(cdp, "document.getElementById('v31SetTab-audio').click();"); await take('settings-audio', SHOTS[3]);
    await evalJS(cdp, "document.getElementById('v31SetTab-aux').click();"); await take('settings-aux', SHOTS[4]);
    await evalJS(cdp, "document.getElementById('v31SetTab-adv').click();"); await take('settings-adv', SHOTS[5]);
    await evalJS(cdp, "window.__battle.closeSettings();"); await sleep(80);

    /* 7 第三幕地图 */
    await reloadClean(cdp, 1600, 900);
    await seedStory(cdp, { prologue: true, archive: true });
    await evalJS(cdp, "window.__battle.jumpToAct3('ash_wanderer', 250505, 0);"); await sleep(240);
    await evalJS(cdp, "window.V30Story && window.V30Story.forceClose && window.V30Story.forceClose();"); await sleep(80);
    await take('map-act3', SHOTS[6]);

    /* 8 幕间叙事 */
    await reloadClean(cdp, 1600, 900);
    await seedStory(cdp, { prologue: true, archive: true });
    await evalJS(cdp, "window.V30Story.playNarration('interlude', null);"); await sleep(200);
    await take('story-interlude', SHOTS[7]);
    await evalJS(cdp, "window.V30Story.forceClose();"); await sleep(60);

    /* 9 灰烬行者战斗 HUD */
    await reloadClean(cdp, 1600, 900);
    await seedStory(cdp, { prologue: true, archive: true });
    await evalJS(cdp, "window.__battle.jumpToAct3('ash_wanderer', 250505, 0);"); await sleep(180);
    await evalJS(cdp, "(function(){ var m=window.__battle.getMap(); window.__battle.selectMapNode(m.reachable[0]); })()"); await sleep(220);
    await evalJS(cdp, "window.V30Story && window.V30Story.forceClose && window.V30Story.forceClose();"); await sleep(320);
    await evalJS(cdp, "(function(){ var t=document.getElementById('v30Tip'); if(t && !t.hidden) return; window.V30 && window.V30.decorateBattle && window.V30.decorateBattle(); })()"); await sleep(160);
    await evalJS(cdp, `(function(){
      var b = window.__battle; var st = b.getState();
      var p = Object.assign({}, st.player, { emberShield: 7 });
      var e = Object.assign({}, st.enemy, { hp: Math.max(1, Math.round(st.enemy.maxHp * 0.55)), status: Object.assign({}, st.enemy.status, { scorch: 3 }) });
      b.setState({ player: p, enemy: e, enemies: [e] });
    })()`);
    await waitVsTitleGone();
    await take('battle-ash-hud', SHOTS[8]);

    /* 10 墓誓祭司：特性 chip + 5 步仪轨意图（英文） */
    await evalJS(cdp, "window.__battle.startBattle('cryptpriest', 12346);"); await sleep(360);
    await waitVsTitleGone();
    await take('battle-cryptpriest', SHOTS[9]);

    /* 11 无昼之王二阶段 */
    await evalJS(cdp, "window.__battle.startBattle('noctking', 250505);"); await sleep(360);
    await evalJS(cdp, `(function(){
      var b = window.__battle; var st = b.getState();
      var e = Object.assign({}, st.enemy, { phase: 2, phase2: true, hp: 170, portrait: 'assets/enemies/noctking_p2.png', status: Object.assign({}, st.enemy.status, { strength: 3, thorns: 2 }) });
      b.setState({ enemy: e, enemies: [e] });
    })()`);
    await waitVsTitleGone();
    await take('boss-phase2', SHOTS[10]);

    /* 12–14 图鉴：卡牌 / 第三幕故事 / 支线详情 */
    await reloadClean(cdp, 1600, 900);
    await seedStory(cdp, { prologue: true, archive: true });
    await evalJS(cdp, "window.__battle.openCodex('cards');"); await sleep(260);
    await take('codex-cards', SHOTS[11]);
    await evalJS(cdp, "window.__battle.closeMetaViews && window.__battle.closeMetaViews();"); await sleep(80);
    await evalJS(cdp, "window.__battle.openCodex('act3');"); await sleep(260);
    await take('codex-act3', SHOTS[12]);
    await evalJS(cdp, "var c=document.querySelector('#codexGrid [data-v27-key=\"side:vera\"]'); if(c) c.click(); var ob=document.getElementById('v31CodexOpenBtn'); if(ob) ob.click();"); await sleep(220);
    await take('codex-side-detail', SHOTS[13]);
    await evalJS(cdp, "var cl=document.getElementById('v30DetailClose'); if(cl) cl.click(); window.__battle.closeMetaViews && window.__battle.closeMetaViews();"); await sleep(80);

    /* 15 余烬残忆 */
    await evalJS(cdp, "window.V30.openEmber();"); await sleep(240);
    await take('ember-memory', SHOTS[14]);
    await evalJS(cdp, "window.V30.closeEmber();"); await sleep(80);

    /* 16 余烬试炼 */
    await evalJS(cdp, "window.V25.openTrialHall();"); await sleep(260);
    await take('trial-hall', SHOTS[15]);
    await evalJS(cdp, "window.__battle.closeMetaViews && window.__battle.closeMetaViews();"); await sleep(80);

    /* 17–18 历史与统计 */
    await evalJS(cdp, "window.__battle.startRun(12345, 0);"); await sleep(200);
    await evalJS(cdp, `(function(){
      var b = window.__battle;
      b.simulateFinishRun('win', { chapter: 3, hp: 70, maxHp: 70,
        act3: { side: { vera: 'remember', knight: 'reforge', morn: 'name', wanderer: 'accept' }, endChoice: 'shore', sideDone: 4, bossPhase: 0 },
        stats: { turns: 60, dmgDealt: 480, maxHit: 28, battlesWon: 7 } });
      document.getElementById('result').classList.remove('show');
    })()`); await sleep(160);
    await evalJS(cdp, "window.__battle.openHistory();"); await sleep(220);
    await take('history', SHOTS[16]);
    await evalJS(cdp, "window.__battle.closeMetaViews && window.__battle.closeMetaViews(); window.__battle.openStats();"); await sleep(220);
    await take('stats', SHOTS[17]);
    await evalJS(cdp, "window.__battle.closeMetaViews && window.__battle.closeMetaViews();"); await sleep(80);

    /* 19 更新公告英文 */
    await reloadClean(cdp, 1600, 900);
    await seedStory(cdp, { prologue: true, archive: true });
    await evalJS(cdp, "document.getElementById('titleNotice').click();"); await sleep(200);
    await take('notice-en', SHOTS[18]);
    await evalJS(cdp, "document.getElementById('v30NoticeOk').click();"); await sleep(80);

    /* 20 隐藏结局 */
    await evalJS(cdp, "window.V30Story.playEnding('ending_shore', null, null);"); await sleep(220);
    await take('ending-shore-en', SHOTS[19]);
  } finally {
    await cdp.close();
  }
  const files = fs.readdirSync(OUT_DIR).filter((f) => f.endsWith('.png')).sort();
  console.log(`PREVIEW-V31-EN: ${fails ? fails + ' issue(s)' : 'all clean'}（本次 ${idx} 张，目录共 ${files.length} 张）`);
  process.exit(fails || idx < 20 ? 1 : 0);
}
main().catch((e) => { console.error(e && e.stack || e); process.exit(1); });
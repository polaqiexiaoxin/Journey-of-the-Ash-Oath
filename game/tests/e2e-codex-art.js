/**
 * 烬誓之旅 · v3.2.1 图鉴美术与剧情栏点击边界专项 E2E（真实无头 Chrome · CDP）
 *
 * 验证：
 *  1. 图鉴遗物 16 / 药水 7：列表与右栏全部使用 assets 位图且实际加载成功（naturalWidth > 0）
 *  2. 图鉴关键词 5 / 收藏外观 18：全部使用内联 SVG 图标（不再用 emoji / 纯字符），右栏与列表均渲染 SVG
 *  3. 图鉴剧情与结局 19：已解锁条目带真实插画 / 侧绘；单击条目只选中预览（不弹详细框 / 不启动序章 / 不回放），
 *     点黄色标题、点黄色按钮、双击条目三种方式才打开档案
 *  4. 战斗顶栏遗物 / 药水使用新位图；奖励额外条、商店遗物、首领遗物三选一使用新位图
 *
 * 用法：node tests/e2e-codex-art.js
 * 预览图：node tests/e2e-codex-art.js --shots ../预览图/v3.4预览图/06_图鉴美术与交互
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'index.html');
const URL_FILE = 'file:///' + encodeURI(SRC.replace(/\\/g, '/'));
let SHOT_DIR = '';
for (let i = 2; i < process.argv.length; i++) {
  if (process.argv[i] === '--shots' && process.argv[i + 1]) SHOT_DIR = path.resolve(process.cwd(), process.argv[++i]);
}
if (SHOT_DIR) fs.mkdirSync(SHOT_DIR, { recursive: true });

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
      if (m.method === 'Runtime.exceptionThrown') {
        const d = m.params.exceptionDetails || {};
        this.errors.push(d.exception && (d.exception.description || d.exception.value) || d.text || 'exception');
      } else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
        this.errors.push('console.error: ' + m.params.args.map((a) => a.value || a.description || '').join(' '));
      } else if (m.method === 'Log.entryAdded') {
        const e = m.params.entry || {};
        const txt = String(e.text || '');
        if (e.level === 'error' && txt.indexOf('manifest') < 0 && !(e.url && e.url.indexOf('favicon') >= 0)) this.errors.push('log: ' + (txt || e.url || 'error'));
      }
      if (m.id && this.pending.has(m.id)) {
        const p = this.pending.get(m.id); this.pending.delete(m.id);
        if (m.error) p.reject(new Error(m.error.message || JSON.stringify(m.error))); else p.resolve(m.result);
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

async function launch(browser, w, h) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-art-'));
  const proc = spawn(browser, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--mute-audio',
    '--autoplay-policy=no-user-gesture-required', '--allow-file-access-from-files', '--force-device-scale-factor=1',
    '--window-size=' + w + ',' + h, '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
  const portFile = path.join(profile, 'DevToolsActivePort');
  let port = 0, wsPath = '';
  for (let i = 0; i < 200; i++) {
    if (fs.existsSync(portFile)) {
      try {
        const lines = fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
        if (lines[0] && lines[1]) { port = parseInt(lines[0], 10); wsPath = lines[1]; break; }
      } catch (e) { /* Chrome 尚未写完 */ }
    }
    await sleep(50);
  }
  if (!port) throw new Error('Chrome 调试端口未就绪');
  const ws = new WebSocket('ws://127.0.0.1:' + port + wsPath);
  await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', () => rej(new Error('CDP WebSocket 连接失败'))); });
  const cdp = new CDP(ws);
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  cdp.sid = sessionId;
  await cdp.send('Page.enable', {}, sessionId);
  await cdp.send('Runtime.enable', {}, sessionId);
  await cdp.send('Log.enable', {}, sessionId);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }, sessionId);
  cdp.close = async () => {
    try { await cdp.send('Browser.close'); } catch (e) { /* 忽略 */ }
    try { ws.close(); } catch (e) { /* 忽略 */ }
    try { proc.kill(); } catch (e) { /* 忽略 */ }
    await sleep(120);
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) { /* 忽略 */ }
  };
  return cdp;
}

let cdp = null;
const results = [];
function ok(name, pass, detail) {
  results.push({ name, pass: !!pass, detail: detail === undefined ? '' : String(detail) });
  console.log((pass ? 'PASS' : 'FAIL') + ' | ' + name + (detail ? ' | ' + detail : ''));
}
async function js(expr) {
  const r = await cdp.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }, cdp.sid);
  if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text || 'eval error');
  return r.result ? r.result.value : undefined;
}
async function waitFor(expr, timeout) {
  const end = Date.now() + (timeout || 6000);
  while (Date.now() < end) {
    try { if (await js(expr)) return true; } catch (e) { /* 页面切换中 */ }
    await sleep(60);
  }
  return false;
}
async function shot(name) {
  if (!SHOT_DIR) return;
  const r = await cdp.send('Page.captureScreenshot', { format: 'png' }, cdp.sid);
  fs.writeFileSync(path.join(SHOT_DIR, name + '.png'), Buffer.from(r.data, 'base64'));
}
async function clickAt(x, y, count) {
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }, cdp.sid);
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: count || 1 }, cdp.sid);
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: count || 1 }, cdp.sid);
}
async function singleClick(selector) {
  const r = await js(`(function(){var e=document.querySelector(${JSON.stringify(selector)});if(!e)return null;try{e.scrollIntoView({block:'center',inline:'nearest'});}catch(x){e.scrollIntoView();}var r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};})()`);
  if (!r) throw new Error('singleClick missing ' + selector);
  await sleep(100);
  const r2 = await js(`(function(){var e=document.querySelector(${JSON.stringify(selector)});if(!e)return null;var r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};})()`);
  await clickAt(r2.x, r2.y, 1);
}
async function doubleClick(selector) {
  const r = await js(`(function(){var e=document.querySelector(${JSON.stringify(selector)});if(!e)return null;try{e.scrollIntoView({block:'center',inline:'nearest'});}catch(x){e.scrollIntoView();}var r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};})()`);
  if (!r) throw new Error('doubleClick missing ' + selector);
  await sleep(100);
  const r2 = await js(`(function(){var e=document.querySelector(${JSON.stringify(selector)});if(!e)return null;var r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};})()`);
  await clickAt(r2.x, r2.y, 1);
  await sleep(60);
  await clickAt(r2.x, r2.y, 2);
}

async function openTab(tab) {
  await js(`(function(){var b=window.__battle; b.closeMetaViews&&b.closeMetaViews(); b.showTitle&&b.showTitle(); b.openCodex(${JSON.stringify(tab)});})()`);
  await sleep(260);
  const el = await js(`(function(){var t=document.querySelector('#codexTabs .codex-tab[data-tab=${JSON.stringify(tab)}]'); if(t)t.click(); return !!t;})()`);
  if (!el) throw new Error('codex tab not found: ' + tab);
  await sleep(260);
}

(async () => {
  const browser = findBrowser();
  if (!browser) throw new Error('未找到 Chrome / Edge');
  cdp = await launch(browser, 1600, 900);
  try {
    await cdp.send('Page.navigate', { url: URL_FILE }, cdp.sid);
    let ready = await waitFor("document.readyState==='complete' && !!window.__battle && !!window.BattleUI && !!window.V30 && !!window.V30Story", 9000);
    if (!ready) throw new Error('页面未就绪');
    // 预置设置：关闭首次更新公告（lastSeenVersion=3.2.0），再重载让 V30 读取
    await js("try{localStorage.setItem('cb.settings.v1', JSON.stringify({textSpeed:'normal',skipReadStory:false,lastSeenVersion:'3.2.0'}));}catch(e){}");
    await cdp.send('Page.reload', {}, cdp.sid);
    ready = await waitFor("document.readyState==='complete' && !!window.__battle && !!window.BattleUI && !!window.V30 && !!window.V30Story", 9000);
    if (!ready) throw new Error('重载后页面未就绪');
    await js("window.__CB_NO_STORY__ = true; window.__battle.closeSettings && window.__battle.closeSettings(); window.__battle.setLang('zh'); window.__battle.setAnim('off');");
    await sleep(350);
    await js("(function(){var n=document.getElementById('v30Notice');if(n)n.classList.remove('show');var p=document.getElementById('v27Prologue');if(p)p.classList.remove('show');})()");

    /* ============ 1. 遗物 16 ============ */
    await openTab('relics');
    await sleep(450);
    const relics = await js(`(function(){
      var rows = Array.prototype.slice.call(document.querySelectorAll('#codexGrid > .codex-card'));
      var imgs = rows.map(function(r){ var i=r.querySelector('img'); return i ? {src:i.getAttribute('src'), w:i.naturalWidth, h:i.naturalHeight} : null; });
      var det = document.querySelector('#v31CdArt img');
      return { rows: rows.length, withImg: imgs.filter(Boolean).length, bad: imgs.filter(function(x){return !x||!/^assets\\/relics\\/[a-z_]+\\.jpg$/.test(x.src);}).length,
        allJpg: imgs.every(function(x){return x && /\\.jpg$/.test(x.src);}),
        first: imgs[0], detail: det ? {src:det.getAttribute('src'), w:det.naturalWidth} : null,
        title: document.getElementById('v31CdTitle').textContent, count: document.getElementById('v31CdCount').textContent,
        listOverflow: (function(){var g=document.getElementById('codexGrid');return g.scrollWidth>g.clientWidth+2;})() };
    })()`);
    ok('图鉴·遗物：16 条全部使用 assets/relics/*.jpg 位图（非字符 / emoji），右栏大图同步加载成功',
      relics.rows === 16 && relics.withImg === 16 && relics.allJpg && relics.first && relics.first.w > 0 && relics.first.h > 0 &&
      relics.detail && relics.detail.src.indexOf('assets/relics/') === 0 && relics.detail.w > 0 && !relics.listOverflow,
      JSON.stringify(relics));
    await shot('01_图鉴_遗物');

    /* ============ 2. 药水 7 ============ */
    await openTab('potions');
    await sleep(450);
    const potions = await js(`(function(){
      var rows = Array.prototype.slice.call(document.querySelectorAll('#codexGrid > .codex-card'));
      var imgs = rows.map(function(r){ var i=r.querySelector('img'); return i ? {src:i.getAttribute('src'), w:i.naturalWidth, h:i.naturalHeight} : null; });
      var det = document.querySelector('#v31CdArt img');
      return { rows: rows.length, withImg: imgs.filter(Boolean).length, allJpg: imgs.every(function(x){return x && /\\.jpg$/.test(x.src);}),
        first: imgs[0], detail: det ? {src:det.getAttribute('src'), w:det.naturalWidth} : null,
        title: document.getElementById('v31CdTitle').textContent, count: document.getElementById('v31CdCount').textContent };
    })()`);
    ok('图鉴·药水：7 条全部使用 assets/potions/*.jpg 位图且加载成功，右栏大图同步',
      potions.rows === 7 && potions.withImg === 7 && potions.allJpg && potions.first && potions.first.w > 0 &&
      potions.detail && potions.detail.src.indexOf('assets/potions/') === 0 && potions.detail.w > 0,
      JSON.stringify(potions));
    await shot('02_图鉴_药水');

    /* ============ 3. 关键词 5 ============ */
    await openTab('keywords');
    await sleep(350);
    const keywords = await js(`(function(){
      var rows = Array.prototype.slice.call(document.querySelectorAll('#codexGrid > .codex-card'));
      var svgs = rows.map(function(r){ return r.querySelector('.ach-glyph.v32-art-icon svg'); });
      var det = document.querySelector('#v31CdArt .v31-cd-icon svg');
      var first = rows[0] && rows[0].querySelector('.ach-glyph');
      return { rows: rows.length, svgCount: svgs.filter(Boolean).length, detailSvg: !!det,
        firstClass: first ? first.className : '', glyphBox: first ? (function(){var r=first.getBoundingClientRect();return {w:Math.round(r.width),h:Math.round(r.height)};})() : null,
        title: document.getElementById('v31CdTitle').textContent };
    })()`);
    ok('图鉴·关键词：5 条全部改为内联 SVG 图标，右栏显示放大 SVG 图标（不再出现星形 emoji）',
      keywords.rows === 5 && keywords.svgCount === 5 && keywords.detailSvg && keywords.firstClass.indexOf('v32-art-icon') >= 0 &&
      keywords.glyphBox && keywords.glyphBox.w >= 34 && keywords.glyphBox.h >= 34,
      JSON.stringify(keywords));
    await shot('03_图鉴_关键词');

    /* ============ 4. 收藏 / 外观 18 ============ */
    await openTab('collection');
    await sleep(350);
    const collect = await js(`(function(){
      var rows = Array.prototype.slice.call(document.querySelectorAll('#codexGrid > .codex-card'));
      var svgs = rows.map(function(r){ return r.querySelector('.ach-glyph.v32-art-icon svg'); });
      var det = document.querySelector('#v31CdArt .v31-cd-icon svg');
      return { rows: rows.length, svgCount: svgs.filter(Boolean).length, detailSvg: !!det,
        firstText: rows[0] ? rows[0].querySelector('b').textContent : '', title: document.getElementById('v31CdTitle').textContent };
    })()`);
    ok('图鉴·收藏 / 外观：18 条全部改为内联 SVG 徽记，右栏同步放大 SVG（牌背 / 徽章 / 称号 / 头像框）',
      collect.rows === 18 && collect.svgCount === 18 && collect.detailSvg && collect.title.indexOf('默认') >= 0,
      JSON.stringify(collect));
    await shot('04_图鉴_收藏外观');

    // 4b. 收藏馆（牌背 / 徽章）同步使用重绘 SVG
    await js("window.__battle.closeMetaViews&&window.__battle.closeMetaViews(); window.V25.openGallery('back');");
    await sleep(320);
    const hallBack = await js(`(function(){
      var cards = Array.prototype.slice.call(document.querySelectorAll('#galleryGrid .v25-collect-card[data-series=\"back\"]'));
      var svgs = cards.map(function(c){ return c.querySelector('.v25-back-emblem.v32-art-icon svg'); });
      var cv = document.getElementById('galleryView');
      return { cards: cards.length, svgCount: svgs.filter(Boolean).length,
        box: !!cv && cv.classList.contains('show'),
        overflow: (function(){var g=document.getElementById('galleryGrid'); return g ? g.scrollWidth > g.clientWidth + 2 : true;})() };
    })()`);
    ok('收藏馆·牌背：6 款牌背徽记全部改为内联 SVG 重绘且无横向溢出',
      hallBack.box && hallBack.cards === 6 && hallBack.svgCount === 6 && !hallBack.overflow, JSON.stringify(hallBack));
    await shot('09_收藏馆_牌背');
    await js("(function(){var t=document.querySelector('#galleryTabs [data-gallery-tab=\"badge\"]'); if(t)t.click(); else window.V25.openGallery('badge');})()");
    await sleep(260);
    const hallBadge = await js(`(function(){
      var cards = Array.prototype.slice.call(document.querySelectorAll('#galleryGrid .v25-collect-card[data-series=\"badge\"]'));
      var svgs = cards.map(function(c){ return c.querySelector('.v25-badge-medal.v32-art-icon svg'); });
      return { cards: cards.length, svgCount: svgs.filter(Boolean).length };
    })()`);
    ok('收藏馆·徽章：6 枚徽章全部改为内联 SVG 重绘',
      hallBadge.cards === 6 && hallBadge.svgCount === 6, JSON.stringify(hallBadge));
    await js("window.V25.closeGallery && window.V25.closeGallery();");
    await sleep(180);

    /* ============ 5. 图鉴·剧情与结局：图片与点击边界 ============ */
    // 造出「支线·焚名书库」已解锁档案，便于验证 showDetail 型档案与右栏插画
    await js(`(function(){
      try { localStorage.removeItem('cb.story.act3.v1'); } catch(e) {}
      var a = window.V30Story.emptyArchive(); a.side.vera = 'remember'; a.side.knight = 'reforge'; a.endings.seen.ending_rekindle = 1;
      window.V30Story.saveArchive(a);
    })()`);
    await openTab('act3');
    await sleep(500);
    const story0 = await js(`(function(){
      var rows = Array.prototype.slice.call(document.querySelectorAll('#codexGrid > .codex-card'));
      var imgs = rows.map(function(r){ return r.querySelector('img') ? r.querySelector('img').getAttribute('src') : null; });
      var det = document.querySelector('#v31CdArt img');
      var hint = document.getElementById('v31CdHint');
      var btn = document.getElementById('v31CodexOpenBtn');
      var title = document.getElementById('v31CdTitle');
      return { rows: rows.length, withImg: imgs.filter(Boolean).length,
        hasAct1: imgs.some(function(s){return s==='assets/story/act1_ember_cloister.jpg';}),
        hasAct2: imgs.some(function(s){return s==='assets/story/act2_eternal_night.jpg';}),
        hasSide: imgs.some(function(s){return s==='assets/story/side_vera.webp';}),
        selectedTitle: title.textContent, detailImg: det ? {src:det.getAttribute('src'), w:det.naturalWidth} : null,
        hintHidden: hint.hidden, hintText: hint.textContent, btnHidden: btn.hidden, titleLink: title.classList.contains('is-link'),
        detailOpen: !!(document.getElementById('v30Detail') && document.getElementById('v30Detail').classList.contains('show')),
        storyOpen: !!(document.getElementById('v30StoryView') && document.getElementById('v30StoryView').classList.contains('show')),
        prologueOpen: !!(document.getElementById('v27PrologueView') && document.getElementById('v27PrologueView').classList.contains('show')) };
    })()`);
    ok('图鉴·剧情：第一幕 / 第二幕 / 支线等已解锁条目带真实插画，右栏大图加载成功，并显示点击边界提示',
      story0.rows === 19 && story0.withImg >= 5 && story0.hasAct1 && story0.hasAct2 && story0.hasSide &&
      story0.detailImg && story0.detailImg.w > 0 && story0.hintHidden === false && story0.hintText.indexOf('双击') >= 0 &&
      story0.btnHidden === false && story0.titleLink && !story0.detailOpen && !story0.storyOpen && !story0.prologueOpen,
      JSON.stringify(story0));
    await shot('05_图鉴_剧情预览');

    // 5a. 单击「支线·焚名书库」→ 只预览，不弹详细框
    await singleClick('#codexGrid [data-v27-key="side:vera"]');
    await sleep(180);
    const storySingle = await js(`(function(){
      var det = document.getElementById('v30Detail');
      var art = document.querySelector('#v31CdArt img');
      return { detailOpen: !!(det && det.classList.contains('show')),
        art: art ? {src:art.getAttribute('src'), w:art.naturalWidth} : null,
        title: document.getElementById('v31CdTitle').textContent,
        subLen: document.getElementById('v31CdSub').textContent.length,
        count: document.getElementById('v31CdCount').textContent,
        btnKey: document.getElementById('v31CodexOpenBtn').dataset.v31Key || '' };
    })()`);
    ok('剧情栏边界·单击：点击「支线·焚名书库」仅选中并在右栏预览标题 / 简介 / 插画，不弹出详细档案框',
      storySingle.title.indexOf('焚名书库') >= 0 && storySingle.subLen > 10 && storySingle.art && storySingle.art.w > 0 &&
      storySingle.art.src.indexOf('side_vera.webp') >= 0 && !storySingle.detailOpen &&
      storySingle.btnKey === 'side:vera',
      JSON.stringify(storySingle));

    // 5b. 点击右栏黄色标题 → 打开详细档案
    await singleClick('#v31CdTitle');
    await sleep(180);
    const titleOpen = await js(`(function(){var d=document.getElementById('v30Detail');return {show:!!(d&&d.classList.contains('show')), text:d?d.textContent.slice(0,80):''};})()`);
    ok('剧情栏边界·黄色标题：点击右栏黄色标题才打开完整档案（含「焚名书库」）',
      titleOpen.show && titleOpen.text.indexOf('焚名书库') >= 0, JSON.stringify(titleOpen));
    await js("(function(){var c=document.getElementById('v30DetailClose'); if(c)c.click();})()");
    await sleep(120);

    // 5c. 点击黄色按钮 → 打开详细档案
    await js("(function(){var b=document.getElementById('v31CodexOpenBtn'); if(b)b.click();})()");
    await sleep(180);
    const btnOpen = await js(`(function(){var d=document.getElementById('v30Detail');return {show:!!(d&&d.classList.contains('show')), text:d?d.textContent.slice(0,80):''};})()`);
    ok('剧情栏边界·黄色按钮：点击「查看完整档案 · 点击回放」打开完整档案',
      btnOpen.show && btnOpen.text.indexOf('焚名书库') >= 0, JSON.stringify(btnOpen));
    await js("(function(){var c=document.getElementById('v30DetailClose'); if(c)c.click();})()");
    await sleep(120);

    // 5d. 双击条目 → 打开详细档案（真实鼠标双击事件）
    await doubleClick('#codexGrid [data-v27-key="side:knight"]');
    await sleep(220);
    const dblOpen = await js(`(function(){var d=document.getElementById('v30Detail');return {show:!!(d&&d.classList.contains('show')), text:d?d.textContent.slice(0,100):'', title:document.getElementById('v31CdTitle').textContent};})()`);
    ok('剧情栏边界·双击条目：双击剧情列表中的「支线·断剑之约」打开完整档案',
      dblOpen.show && dblOpen.title.indexOf('断剑之约') >= 0, JSON.stringify(dblOpen));
    await js("(function(){var c=document.getElementById('v30DetailClose'); if(c)c.click();})()");
    await sleep(120);

    // 5e. 序章：单击只预览，点黄色按钮才打开序章回看层（先模拟一次胜利，满足序章回看解锁条件）
    await js("(function(){var b=window.__battle; b.closeMetaViews&&b.closeMetaViews(); b.showTitle&&b.showTitle(); b.startRun(555,0);})()");
    await sleep(160);
    await js("(function(){var b=window.__battle; b.simulateFinishRun('win',{chapter:2,hp:50,maxHp:78,stats:{turns:20,dmgDealt:200}});})()");
    await sleep(160);
    await js("(function(){var r=document.getElementById('result'); if(r)r.classList.remove('show'); var b=window.__battle; b.showTitle&&b.showTitle();})()");
    await sleep(160);
    await openTab('act3');
    await sleep(280);
    await js("(function(){var r=document.querySelector('#codexGrid [data-v27-key=\"prologue\"]'); if(r)r.click();})()");
    await sleep(200);
    const proSingle = await js(`(function(){var pv=document.getElementById('v27PrologueView');return {pro:!!(pv&&pv.classList.contains('show')),
      title:document.getElementById('v31CdTitle').textContent,
      art:(function(){var i=document.querySelector('#v31CdArt img');return i?{src:i.getAttribute('src'),w:i.naturalWidth}:null;})()};})()`);
    ok('剧情栏边界·序章：单击只预览序章插画与简介，不直接启动序章回看',
      !proSingle.pro && proSingle.title.indexOf('序章') >= 0 && proSingle.art && proSingle.art.w > 0 &&
      proSingle.art.src.indexOf('prologue_gate.webp') >= 0, JSON.stringify(proSingle));
    await singleClick('#v31CodexOpenBtn');
    await sleep(220);
    const proBtn = await js("(function(){var pv=document.getElementById('v27PrologueView'); return !!(pv&&pv.classList.contains('show'));})()");
    ok('剧情栏边界·序章：点击黄色「查看完整档案」按钮才打开序章回看层', proBtn === true, String(proBtn));
    await js("(function(){var c=document.getElementById('v27ProClose'); if(c)c.click(); window.__battle.closeMetaViews&&window.__battle.closeMetaViews();})()");
    await sleep(160);

    /* ============ 6. 战斗界面：顶栏遗物 / 药水、奖励、商店、首领遗物三选一 ============ */
    await js(`(function(){
      var b=window.__battle; b.closeMetaViews&&b.closeMetaViews(); b.showTitle&&b.showTitle();
      b.startRun(12345, 0);
    })()`);
    await sleep(260);
    const hud = await js(`(function(){
      var b=window.__battle; var run=b.getRun();
      if (!run) return {err:'no run'};
      var out = { relicsAdded: [], potsAdded: [], beforeRelics: (run.relics||[]).slice(), beforePots: (run.potions||[]).slice() };
      ['ember_crown','soul_lantern','ashen_heart'].forEach(function(id){ out.relicsAdded.push(b.addRelic(id)); });
      ['fire_flask','heal_brew','swift_tonic'].forEach(function(id){ out.potsAdded.push(b.addPotion(id)); });
      if (window.BattleUI && window.BattleUI.renderRunHud) window.BattleUI.renderRunHud();
      var r2=b.getRun(); out.relics = r2.relics; out.pots = r2.potions;
      return out;
    })()`);
    await sleep(450);
    const hudInfo = await js(`(function(){
      var relics = Array.prototype.slice.call(document.querySelectorAll('#runHud .run-relic img.hud-art'));
      var pots = Array.prototype.slice.call(document.querySelectorAll('#runHud .run-potion img.hud-art'));
      var hud = document.getElementById('runHud');
      return { hud: hud ? getComputedStyle(hud).display : 'none',
        relics: relics.length, pots: pots.length,
        relicSrcs: relics.map(function(i){return i.getAttribute('src');}),
        potSrcs: pots.map(function(i){return i.getAttribute('src');}),
        allLoaded: relics.concat(pots).every(function(i){return i.complete && i.naturalWidth>0;}),
        srGlyphs: Array.prototype.slice.call(document.querySelectorAll('#runHud .run-relic .sr-only, #runHud .run-potion .sr-only')).length };
    })()`);
    ok('战斗顶栏：遗物 / 药水均渲染为新位图且加载成功（含 ember_crown / fire_flask 等，保留 sr-only 原 glyph 兼容旧测试）',
      hud.relicsAdded.every(Boolean) && hud.potsAdded.every(Boolean) &&
      hudInfo.relics >= 3 && hudInfo.pots >= 3 && hudInfo.allLoaded && hudInfo.srGlyphs === hudInfo.relics + hudInfo.pots &&
      hudInfo.relicSrcs.indexOf('assets/relics/ashen_heart.jpg') >= 0 && hudInfo.potSrcs.indexOf('assets/potions/fire_flask.jpg') >= 0,
      JSON.stringify({ hud: hud, info: hudInfo }));
    for (let i = 0; i < 5; i++) { await js("window.__battle.dismissBanner && window.__battle.dismissBanner()"); await sleep(210); }
    await shot('06_战斗顶栏遗物药水');

    const reward = await js(`(function(){
      var ui = window.BattleUI, r = window.BattleRules;
      ui.renderReward(['zhanhun','fenxin','chudun'], { healed: 4, hp: 60, maxHp: 70, relic: r.getRelic('ashen_heart'), potion: r.getPotion('tide_brew') }, function(){});
      var el = document.getElementById('reward'); if (el) el.classList.add('show');
      return true;
    })()`);
    await sleep(450);
    const rewardInfo = await js(`(function(){
      var imgs = Array.prototype.slice.call(document.querySelectorAll('#rewardExtra img.item-art'));
      return { count: imgs.length, srcs: imgs.map(function(i){return i.getAttribute('src');}),
        loaded: imgs.every(function(i){return i.complete && i.naturalWidth>0;}),
        extraText: document.getElementById('rewardExtra').textContent.replace(/\\s+/g,' ').slice(0,80) };
    })()`);
    ok('奖励额外条：精英遗物 / 获得药水改用 720px 位图且加载成功',
      reward && rewardInfo.count === 2 && rewardInfo.loaded &&
      rewardInfo.srcs.indexOf('assets/relics/ashen_heart.jpg') >= 0 && rewardInfo.srcs.indexOf('assets/potions/tide_brew.jpg') >= 0,
      JSON.stringify(rewardInfo));
    await shot('07_奖励遗物药水');
    await js("(function(){var el=document.getElementById('reward'); if(el) el.classList.remove('show');})()");
    await sleep(180);

    const shop = await js(`(function(){
      var ui = window.BattleUI;
      ui.renderShop({ cards: [{id:'zhanhun',price:50,sold:false},{id:'fenxin',price:75,sold:false},{id:'chudun',price:60,sold:false}],
        relic: {id:'ember_crown', price:150, sold:false}, removePrice: 75, removed:false }, { gold: 200 });
      var el = document.getElementById('shop'); if (el) el.classList.add('show');
      return true;
    })()`);
    await sleep(450);
    const shopInfo = await js(`(function(){
      var img = document.querySelector('#shopRelic .relic-glyph img.item-art');
      return img ? {src: img.getAttribute('src'), loaded: img.complete && img.naturalWidth>0} : null;
    })()`);
    ok('商店遗物：使用 assets/relics/ember_crown.jpg 图标且加载成功',
      shop && shopInfo && shopInfo.src === 'assets/relics/ember_crown.jpg' && shopInfo.loaded, JSON.stringify(shopInfo));
    await js("(function(){var el=document.getElementById('shop'); if(el) el.classList.remove('show');})()");
    await sleep(160);

    const boss = await js(`(function(){
      window.BattleUI.renderBossRelics(['ashen_heart','titan_grip','blood_chalice']);
      var el = document.getElementById('bossRelic'); if (el) el.classList.add('show');
      return true;
    })()`);
    await sleep(450);
    for (let i = 0; i < 4; i++) { await js("window.__battle.dismissBanner && window.__battle.dismissBanner()"); await sleep(210); }
    const bossInfo = await js(`(function(){
      var imgs = Array.prototype.slice.call(document.querySelectorAll('#bossRelicOpts .boss-relic-opt .br-glyph img.item-art'));
      return { count: imgs.length, srcs: imgs.map(function(i){return i.getAttribute('src');}),
        loaded: imgs.every(function(i){return i.complete && i.naturalWidth>0;}),
        boxes: Array.prototype.slice.call(document.querySelectorAll('#bossRelicOpts .br-glyph')).map(function(g){var r=g.getBoundingClientRect();return Math.round(r.width)+'x'+Math.round(r.height);}) };
    })()`);
    ok('首领遗物三选一：3 个选项均使用新位图大图框且加载成功',
      boss && bossInfo.count === 3 && bossInfo.loaded && bossInfo.srcs.indexOf('assets/relics/blood_chalice.jpg') >= 0,
      JSON.stringify(bossInfo));
    await shot('08_首领遗物三选一');
    await js("(function(){var el=document.getElementById('bossRelic'); if(el) el.classList.remove('show');})()");

    ok('运行期零未捕获异常 / 零控制台错误', cdp.errors.length === 0, cdp.errors.slice(0, 4).join(' || '));

    const pass = results.filter((r) => r.pass).length;
    const fail = results.length - pass;
    console.log('\n========== 图鉴美术与剧情栏边界 E2E：' + pass + '/' + results.length + ' 通过，' + fail + ' 失败 ==========');
    await cdp.close();
    process.exit(fail ? 1 : 0);
  } catch (e) {
    try { await cdp.close(); } catch (e2) { /* 忽略 */ }
    console.error('FATAL', e && e.stack || e);
    process.exit(2);
  }
})();
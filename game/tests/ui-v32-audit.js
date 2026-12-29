/**
 * 烬誓之旅 · v3.2 界面精修专项审计（无头 Chrome · CDP · 真实浏览器渲染）
 *
 * 对应《烬誓之旅-v3.0_UI优化与样式更新方案》§11 设计走查与验收清单（自动化部分）：
 *  - 五档视口：1600×900 / 1366×768 / 1280×720（桌面）、500×900 / 360×640（竖屏正式支持）
 *  - 字体：EmberOath Serif 700 子集加载、标题衬线生效、woff2 ≤ 200KB
 *  - 可读性：四档可见文本 ≥12px；手牌效果 ≥14/13px；名称 ≥1.25× 效果；效果 ≥1.1× 标签
 *  - 卡面几何：手牌 / 奖励 / 商店卡内 名称·效果·标签·类型·稀有度·放大镜 两两不相交；
 *              .desc 裁切只允许「内部滚动 + v32-overflow 渐隐提示」兜底
 *  - 浮层：演出预设 toast ≤2s 且不压手牌名/效果/意图/能量/结束回合/顶栏
 *  - 触控：战斗工具、奖励确认/跳过、商店购买/离开、标题底栏、地图节点等命中区 ≥44
 *  - 奖励两步确认：首次点击 / 1·2·3 仅选中；再次点击 / Enter / 确认按钮 / 再次 Enter 才入组；S 跳过
 *  - 商店：价签伪元素、余额胶囊、购买/金币不足还差/已售出 文案；英文模式无新增中文残留
 *  - 竖屏：选中手牌不遮结束回合 / 能量 / 意图；≡ 工具菜单收纳日志与演出预设
 *  - 运行期零未捕获异常 / 零控制台错误
 *
 * 用法：node tests/ui-v32-audit.js
 * 预览图：node tests/ui-v32-audit.js --shots ../预览图/v3.4预览图/01_核心界面
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'index.html');
const URL_FILE = 'file:///' + encodeURI(SRC.replace(/\\/g, '/'));
const FONT_FILE = path.join(ROOT, 'src', 'ui', 'fonts', 'EmberOathSerif-700-subset.woff2');
const DESKTOP_MIN = 1280;

let SHOT_DIR = '';
const SPECIAL_ONLY = process.argv.includes('--special-only');
const ONLY_PROFILE = (process.argv.find((a) => a.indexOf('--only=') === 0) || '').split('=')[1] || '';
for (let i = 2; i < process.argv.length; i++) {
  if (process.argv[i] === '--shots' && process.argv[i + 1]) SHOT_DIR = path.resolve(process.cwd(), process.argv[++i]);
}
if (SHOT_DIR) fs.mkdirSync(SHOT_DIR, { recursive: true });

const VIEWPORTS = [
  { w: 1600, h: 900, desktop: true, tag: '1600' },
  { w: 1366, h: 768, desktop: true, tag: '1366' },
  { w: 1280, h: 720, desktop: true, tag: '1280' },
  { w: 500, h: 900, desktop: false, tag: '500' },
  { w: 360, h: 640, desktop: false, tag: '360' }
];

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
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ui32-audit-'));
  const proc = spawn(browser, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--mute-audio',
    '--autoplay-policy=no-user-gesture-required', '--allow-file-access-from-files', '--force-device-scale-factor=1',
    '--window-size=' + Math.max(w, 520) + ',' + Math.max(h, 700), '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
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
let results = [];
let viewportLabel = '';
function ok(name, pass, detail) {
  results.push({ vp: viewportLabel, name, pass: !!pass, detail: detail === undefined ? '' : String(detail) });
}

async function js(expr) {
  const r = await cdp.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }, cdp.sid);
  if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text || 'eval error');
  return r.result ? r.result.value : undefined;
}
async function waitFor(expr, timeout) {
  const end = Date.now() + (timeout || 5000);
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

/* ---------- 页面内审计辅助（每次 reload 后注入一次） ---------- */
const HELPERS = String.raw`
(function () {
  var A = {};
  A.$ = function (id) { return document.getElementById(id); };
  A.qa = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  A.rect = function (el) {
    if (!el) return null;
    var r = el.getBoundingClientRect();
    return { l: +r.left.toFixed(1), t: +r.top.toFixed(1), r: +r.right.toFixed(1), b: +r.bottom.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1) };
  };
  A.faded = function (el) {
    for (var p = el; p && p.nodeType === 1; p = p.parentElement) {
      var cs = getComputedStyle(p);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) return true;
    }
    return false;
  };
  A.vis = function (el) {
    if (!el || A.faded(el)) return false;
    var r = el.getBoundingClientRect();
    return r.width >= 1 && r.height >= 1 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
  };
  A.ownText = function (el) {
    var s = '';
    for (var i = 0; i < el.childNodes.length; i++) { var n = el.childNodes[i]; if (n.nodeType === 3) s += n.nodeValue; }
    return s.replace(/\s+/g, ' ').trim();
  };
  A.desc = function (el) {
    var id = el.id ? '#' + el.id : '';
    var cls = el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '';
    return el.tagName.toLowerCase() + id + cls;
  };
  A.auditText = function (root, skipCards) {
    var bad = [], clipped = [], seen = 0;
    var all = root.querySelectorAll('*');
    for (var i = 0; i < all.length; i++) {
      var el = all[i], tag = el.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'LINK' || tag === 'META' || tag === 'BR') continue;
      var txt = A.ownText(el);
      if (!txt || !A.vis(el)) continue;
      seen++;
      var cs = getComputedStyle(el);
      var fs = parseFloat(cs.fontSize);
      if (fs < 11.95) {
        /* v3.4.1+ 横屏 HUD：日志按钮沿用旧 DOM（.v24-log-label 本体 0px，用 ::after 画「日志」）。
           当 0px 文本由字号 ≥12px 的 ::before/::after 实际绘制时不按 0px 文本误报。 */
        var pseudoFs = 0;
        if (fs < 0.5) {
          var pcsList = [getComputedStyle(el, '::after'), getComputedStyle(el, '::before')];
          for (var pi = 0; pi < pcsList.length; pi++) {
            var pc = pcsList[pi];
            if (pc && pc.content && pc.content !== 'none' && pc.content !== 'normal' && pc.content !== '""') pseudoFs = Math.max(pseudoFs, parseFloat(pc.fontSize) || 0);
          }
        }
        if (pseudoFs < 11.95) bad.push(A.desc(el) + '@' + (Math.round(fs * 10) / 10) + 'px「' + txt.slice(0, 16) + '」');
      }
      if (skipCards && el.closest && el.closest('.card')) continue;
      if (cs.overflow === 'hidden' || cs.overflowX === 'hidden' || cs.overflowY === 'hidden') {
        if (el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 2) {
          clipped.push(A.desc(el) + '「' + txt.slice(0, 16) + '」' + el.scrollWidth + '/' + el.clientWidth + '×' + el.scrollHeight + '/' + el.clientHeight);
        }
      }
    }
    return { bad: bad, clipped: clipped, seen: seen };
  };
  A.cjk = function (root) {
    var list = [], all = root.querySelectorAll('*');
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (el.tagName === 'SCRIPT' || el.tagName === 'STYLE' || el.tagName === 'BR') continue;
      var txt = A.ownText(el);
      if (txt && A.vis(el) && /[\u4e00-\u9fff]/.test(txt)) list.push(txt.slice(0, 18));
    }
    return list;
  };
  A.inter = function (a, b, pad) {
    if (!a || !b) return false;
    var p = pad || 0;
    return a.l < b.r - p && a.r > b.l + p && a.t < b.b - p && a.b > b.t + p;
  };
  A.pairs = function (items) {
    var out = [];
    for (var i = 0; i < items.length; i++) for (var j = i + 1; j < items.length; j++) {
      if (A.inter(items[i].rect, items[j].rect, 0.6)) out.push(items[i].name + '×' + items[j].name);
    }
    return out;
  };
  /* 卡面内部几何一律用 offset 局部坐标（不受手牌扇形旋转/放大变换影响） */
  A.localRect = function (el, card) {
    var x = 0, y = 0, n = el;
    while (n && n !== card) { x += n.offsetLeft || 0; y += n.offsetTop || 0; n = n.offsetParent; }
    if (n === card) { var w = el.offsetWidth, h = el.offsetHeight; return { l: +x.toFixed(1), t: +y.toFixed(1), r: +(x + w).toFixed(1), b: +(y + h).toFixed(1), w: w, h: h }; }
    return A.rect(el);
  };
  A.cardData = function (card) {
    var o = { id: card.dataset.cardId || '', rect: A.rect(card), cls: card.className, bands: {}, fs: parseFloat(getComputedStyle(card).fontSize) };
    var map = { name: '.name', desc: '.desc', tag: '.tag', type: '.type', zoom: '.card-zoom', flavor: '.flavor', chip: '.rarity-chip' };
    Object.keys(map).forEach(function (k) {
      var el = card.querySelector(map[k]);
      if (!el) return;
      var cs = getComputedStyle(el), shown = A.vis(el);
      o.bands[k] = { rect: A.localRect(el, card), vp: A.rect(el), fs: Math.round(parseFloat(cs.fontSize) * 10) / 10, shown: shown, display: cs.display };
    });
    var di = card.querySelector('.desc-in');
    /* v3.4.1+ 横屏手牌：正文真正渲染在 .desc-in（.desc 只是定位容器）→ 另记正文实际字号；
       竖屏（body.portrait）仍走 v3.2 原口径（.desc 字号），其 v32-tight 自适应缩字是既有已验收行为，不改口径 */
    o.descInFs = (di && !document.body.classList.contains('portrait')) ? Math.round(parseFloat(getComputedStyle(di).fontSize) * 10) / 10 : 0;
    o.descOverflow = di ? Math.max(0, di.scrollHeight - di.clientHeight) : 0;
    o.descOverflowY = di ? getComputedStyle(di).overflowY : '';
    o.v32Overflow = card.classList.contains('v32-overflow');
    var keys = ['name', 'desc', 'tag', 'type', 'zoom', 'chip'].filter(function (k) { return o.bands[k] && o.bands[k].shown; });
    o.textBands = keys.map(function (k) { return { name: k, rect: o.bands[k].rect }; });
    o.overlaps = A.pairs(o.textBands);
    return o;
  };
  A.cardsData = function (sel, root) { return A.qa(sel, root).map(A.cardData); };
  A.ctrl = function (el) {
    if (!el) return null;
    var cs = getComputedStyle(el);
    return { rect: A.rect(el), shown: A.vis(el), display: cs.display, text: (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 26) };
  };
  A.hit = function (c) { return !!c && c.shown && c.rect.w >= 43.5 && c.rect.h >= 43.5; };
  window.__A32 = A;
})();
`;

const CARD_GEOM_SUMMARY = (cards, label) => {
  const parts = [];
  cards.forEach((c, i) => {
    const issues = [];
    if (c.overlaps && c.overlaps.length) issues.push('重叠:' + c.overlaps.join(',') + '(' + (c.bands.desc ? c.bands.desc.rect.t + '-' + c.bands.desc.rect.b : '?') + '/' + (c.bands.tag ? c.bands.tag.rect.t + '-' + c.bands.tag.rect.b : '?') + ' h=' + (c.rect ? c.rect.h : '?') + ' cls=' + c.cls + ')');
    if (c.descOverflow > 2 && !(c.v32Overflow && /auto|scroll/.test(c.descOverflowY || ''))) issues.push('desc溢出' + c.descOverflow + 'px未标记/不可滚');
    if (issues.length) parts.push(label + '#' + i + '(' + c.id + ')' + issues.join(';'));
  });
  return parts.join(' | ');
};
/* v3.4.1+ 横屏手牌把正文放在 .desc-in（.desc 只是定位容器）→ 字阶取真正渲染文字的元素 */
const bandFont = (c, k) => (k === 'desc' && c.descInFs ? c.descInFs : (c.bands[k] && c.bands[k].shown ? c.bands[k].fs : 0));

async function runViewport(browser, vp) {
  viewportLabel = vp.w + '×' + vp.h;
  const isDesktop = vp.w >= DESKTOP_MIN;
  cdp = await launch(browser, vp.w, vp.h);
  const errorsBefore = cdp.errors.length;
  await cdp.send('Page.navigate', { url: URL_FILE + '?a32=' + Date.now() }, cdp.sid);
  await waitFor("document.readyState==='complete' && !!window.__battle && !!document.getElementById('titleStart')", 10000);
  await sleep(500);
  await js("try{localStorage.clear()}catch(e){}");
  await cdp.send('Page.reload', {}, cdp.sid);
  await waitFor("document.readyState==='complete' && !!window.__battle && !!document.getElementById('titleStart')", 10000);
  await sleep(700);
  await waitFor("!!document.getElementById('v30Notice')", 3000);
  await js("(function(){ if(window.V30&&V30.setSettings) V30.setSettings({textSpeed:'instant'}); if(__battle.closeTutorial) __battle.closeTutorial(true); var ok=document.getElementById('v30NoticeOk')||document.getElementById('v30NoticeClose'); if(ok) ok.click(); })()");
  await sleep(450);
  await js("document.fonts && document.fonts.ready ? document.fonts.ready.then(function(){}) : null");
  await sleep(250);
  await js(HELPERS);

  /* ============ 1. 启动 / 字体 / 标题页 ============ */
  const boot = await js(String.raw`(function () {
    var A = window.__A32;
    var t = A.auditText(document.body, false);
    var fonts = document.fonts ? Array.from(document.fonts).map(function (f) { return { fam: f.family.replace(/["']/g, ''), weight: f.weight, status: f.status }; }) : [];
    var logo = document.querySelector('.title-logo');
    var portrait = document.body.classList.contains('portrait');
    var shell = document.querySelector('#titleScreen .title-shell');
    var scrollTop = shell.scrollTop;
    var aux = A.qa('.title-aux-bar button').map(function (b) {
      if (portrait) b.scrollIntoView({ block: 'center', behavior: 'instant' });
      var r = b.getBoundingClientRect();
      return { id: b.id, rect: A.rect(b), hit: A.vis(b) && b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) };
    });
    shell.scrollTop = scrollTop;
    return {
      vw: innerWidth, vh: innerHeight,
      v32: !!(window.V32 && window.V32.version === '3.5-ui'),
      fontCheck: document.fonts ? document.fonts.check('700 20px "EmberOath Serif"') : false,
      fontLoaded: fonts.some(function (f) { return f.fam.indexOf('EmberOath') >= 0 && f.status === 'loaded'; }),
      logo: logo ? { font: getComputedStyle(logo).fontFamily, weight: getComputedStyle(logo).fontWeight, text: (logo.textContent || '').trim().slice(0, 20) } : null,
      titleBad: t.bad, titleSeen: t.seen,
      docOverflow: document.documentElement.scrollWidth - innerWidth,
      aux: aux, portrait: portrait
    };
  })()`);
  ok('视口/运行环境：' + boot.vw + '×' + boot.vh + '，V32 精修层已加载', Math.abs(boot.vw - vp.w) <= 2 && Math.abs(boot.vh - vp.h) <= 2 && boot.v32, 'inner=' + boot.vw + 'x' + boot.vh + ' v32=' + boot.v32 + ' portrait=' + boot.portrait);
  ok('字体：EmberOath Serif 700 已加载且标题衬线生效', boot.fontCheck && boot.fontLoaded && !!boot.logo && /EmberOath Serif/.test(boot.logo.font) && String(boot.logo.weight) === '700', 'check=' + boot.fontCheck + ' loaded=' + boot.fontLoaded + ' logo=' + (boot.logo ? boot.logo.weight + ' ' + boot.logo.font : 'none'));
  ok('标题页：可见文本全部 ≥12px（共 ' + boot.titleSeen + ' 处）', boot.titleBad.length === 0, boot.titleBad.slice(0, 6).join(' | '));
  ok('标题页：无页面级横向滚动', boot.docOverflow <= 1, 'overflow=' + boot.docOverflow);
  const auxBad = boot.aux.filter((b) => !b.hit || b.rect.h < 43.5 || b.rect.w < 43.5);
  ok('标题底栏可用且命中区 ≥44×44（' + boot.aux.map((b) => b.id).join('/') + '）', boot.aux.length === 3 && auxBad.length === 0, JSON.stringify(auxBad));
  if (isDesktop && vp.w === 1600) await shot('01_title-1600');

  /* ============ 2. 地图与节点提示 ============ */
  await js("startRun(12345,0,{charId:'knight',showTutorial:false})");
  await sleep(550);
  for (let i = 0; i < 40; i++) {
    const st = await js("(function(){var v=document.getElementById('v30StoryView'); if(!v) return 'closed'; var cs=getComputedStyle(v); if(cs.display==='none'||cs.visibility==='hidden'||v.getBoundingClientRect().width<10) return 'closed'; var ch=document.getElementById('v30StoryChoice'); if(ch && !ch.hidden){ var opt=ch.querySelector('button:not([disabled])'); if(opt){ opt.click(); return 'choice'; } return 'choice-locked'; } var sk=document.getElementById('v30StorySkip'); if(sk && !sk.hidden){ sk.click(); return 'skip'; } var nx=document.getElementById('v30StoryNext'); if(nx && !nx.hidden){ nx.click(); return 'next'; } return 'no-btn';})()");
    if (st === 'closed' || st === 'none') {
      const mapReady = await js("!!(document.getElementById('mapView') && document.getElementById('mapView').classList.contains('show') && document.querySelectorAll('#mapView .map-node').length >= 17)");
      if (mapReady) break;
    }
    await sleep(300);
  }
  await waitFor("!!(document.getElementById('mapView') && document.getElementById('mapView').classList.contains('show') && document.querySelectorAll('#mapView .map-node').length >= 17)", 4000);
  await sleep(300);
  if (await js("!!document.getElementById('tutorial') && document.getElementById('tutorial').classList.contains('show')")) {
    await js("(function(){var s=document.getElementById('tutSkip'); if(s) s.click(); else if(window.__battle.closeTutorial) __battle.closeTutorial(true);})()");
    await sleep(250);
  }
  const map = await js(String.raw`(function () {
    var A = window.__A32, mv = document.getElementById('mapView');
    var nodes = A.qa('#mapView .map-node');
    var data = nodes.map(function (n) { return { node: n.dataset.node, name: n.dataset.name || '', info: n.dataset.info || '', state: n.dataset.state || '', rect: A.rect(n), cls: n.className, avail: n.classList.contains('avail') }; });
    var target = data.filter(function (d) { return d.avail; })[0] || data[0];
    var tipShown = false, tipText = '', tipRect = null, tipHiddenAfter = true;
    if (target) {
      var cx = target.rect.l + target.rect.w / 2, cy = target.rect.t + target.rect.h / 2;
      try { document.dispatchEvent(new PointerEvent('pointermove', { clientX: cx, clientY: cy, bubbles: true })); } catch (e) { document.dispatchEvent(new MouseEvent('mousemove', { clientX: cx, clientY: cy, bubbles: true })); }
      var tip = document.getElementById('v32MapTip');
      if (tip && !tip.hidden) { tipShown = true; tipText = tip.textContent || ''; tipRect = A.rect(tip); }
      try { document.dispatchEvent(new PointerEvent('pointermove', { clientX: 1, clientY: 1, bubbles: true })); } catch (e) {}
      tipHiddenAfter = !tip || tip.hidden;
    }
    return {
      shown: !!(mv && mv.classList.contains('show')), count: data.length,
      missing: data.filter(function (d) { return !d.name || !d.info || !d.state; }).length,
      small: data.filter(function (d) { return d.rect.w < 43.5 || d.rect.h < 43.5; }).map(function (d) { return d.node + ':' + d.rect.w + '×' + d.rect.h; }),
      target: target || null, tipShown: tipShown, tipText: tipText, tipRect: tipRect, tipHiddenAfter: tipHiddenAfter,
      docOverflow: document.documentElement.scrollWidth - innerWidth,
      lockedSample: (function () { var l = nodes.filter(function (n) { return n.dataset.state === 'locked'; })[0]; return l ? parseFloat(getComputedStyle(l).opacity) : null; })()
    };
  })()`);
  ok('地图：面板打开、17 节点均带名称/说明/状态数据', map.shown && map.count === 17 && map.missing === 0, 'shown=' + map.shown + ' count=' + map.count + ' missing=' + map.missing);
  ok('地图：节点命中区 ≥44×44，无页面横向滚动', map.small.length === 0 && map.docOverflow <= 1, 'small=' + map.small.slice(0, 6).join(' | ') + ' overflow=' + map.docOverflow);
  ok('地图：悬浮节点显示信息卡（名称+状态+说明）且移开后收起', map.tipShown && !!map.target && map.tipText.indexOf(map.target.name) >= 0 && map.tipText.indexOf('可前往') >= 0 && map.tipHiddenAfter && !!map.tipRect && map.tipRect.l >= 0 && map.tipRect.r <= vp.w + 1 && map.tipRect.t >= 0 && map.tipRect.b <= vp.h + 1, 'tip=' + (map.tipRect ? JSON.stringify(map.tipRect) : 'null') + ' text=' + map.tipText.slice(0, 40) + ' hiddenAfter=' + map.tipHiddenAfter);
  /* v3.2 Q11：地图底部「查看牌组」正式入口（打开后浮于地图之上，关闭回到地图） */
  await js("document.getElementById('mapDeckBtn').click()");
  await sleep(180);
  const mapDeck = await js(String.raw`(function () {
    var A = window.__A32, dv = document.getElementById('deckView'), mv = document.getElementById('mapView');
    return {
      deckShow: !!(dv && dv.classList.contains('show')), mapShow: !!(mv && mv.classList.contains('show')),
      cards: A.qa('#deckGrid .v32-deck-card').length, tools: !!document.getElementById('v32DeckSearch') && !!document.getElementById('v32DeckFilters') && !!document.getElementById('v32DeckSort') && !!document.getElementById('v32DeckDetail'),
      zDeck: dv ? +getComputedStyle(dv).zIndex : 0, zMap: mv ? +getComputedStyle(mv).zIndex : 0,
      btnH: A.rect(document.getElementById('mapDeckBtn')).h
    };
  })()`);
  ok('Q11 地图入口：底部「查看牌组」打开只读牌组（带搜索/筛选/排序/详情），层级高于地图且按钮 ≥44 高', mapDeck.deckShow && mapDeck.mapShow && mapDeck.cards >= 20 && mapDeck.tools && mapDeck.zDeck > mapDeck.zMap && mapDeck.btnH >= 43.5, JSON.stringify(mapDeck));
  await js("document.getElementById('deckClose').click()");
  await sleep(140);
  if (isDesktop && vp.w === 1600) {
    await js("(function(){var A=window.__A32; var mv=document.getElementById('mapView'); var n=A.qa('#mapView .map-node.avail')[0]; if(n){var r=n.getBoundingClientRect(); document.dispatchEvent(new PointerEvent('pointermove',{clientX:r.left+r.width/2,clientY:r.top+r.height/2,bubbles:true}));}})()");
    await sleep(160);
    await shot('02_map-tooltip-1600');
    await js("(function(){try{document.dispatchEvent(new PointerEvent('pointermove',{clientX:1,clientY:1,bubbles:true}));}catch(e){}})()");
  }

  /* ============ 3. 进入战斗并审计手牌 / 工具 / 选中态 ============ */
  await js("(function(){var m=__battle.getMap().map; __battle.jumpToMapNode(m.rows[0][0].id);})()");
  for (let i = 0; i < 22; i++) {
    const hand = await js("document.querySelectorAll('#handArea .card').length");
    if (hand > 0) break;
    const st = await js("(function(){var v=document.getElementById('v30StoryView'); if(v && v.classList.contains('show')){var sk=document.getElementById('v30StorySkip'); if(sk){sk.click(); return 'skip';}} var t=document.getElementById('tutorial'); if(t&&t.classList.contains('show')){var ts=document.getElementById('tutSkip'); if(ts){ts.click(); return 'tut';}} return 'wait';})()");
    if (st === 'wait' && i > 12) await js("(function(){if(window.__battle&&__battle.closeTutorial)__battle.closeTutorial(true);})()");
    await sleep(320);
  }
  await sleep(600);
  const battle = await js(String.raw`(function () {
    var A = window.__A32;
    var controls = {};
    ['battleLog', 'fxPresetBtn', 'exitBtn', 'settingsBtn', 'soundBtn', 'presetBtn', 'endTurn', 'v32ToolsBtn'].forEach(function (id) { controls[id] = A.ctrl(document.getElementById(id)); });
    var tAll = A.auditText(document.body, false), tNoCard = A.auditText(document.body, true);
    return {
      bodyCls: document.body.className,
      hand: A.cardsData('#handArea .card'),
      badText: tAll.bad, clipText: tNoCard.clipped,
      controls: controls,
      intents: A.qa('.pintent, .mi-item, #intentBadge').filter(A.vis).map(function (el) { return { cls: el.className, rect: A.rect(el) }; }),
      energy: A.rect(document.getElementById('energyOrb')),
      docOverflow: document.documentElement.scrollWidth - innerWidth
    };
  })()`);
  const hand = battle.hand;
  ok('战斗页：进入战斗并渲染手牌（' + hand.length + ' 张），无页面横向滚动', hand.length >= 3 && battle.docOverflow <= 1 && /v24-battle/.test(battle.bodyCls), 'hand=' + hand.length + ' overflow=' + battle.docOverflow + ' cls=' + battle.bodyCls);
  ok('战斗页：可见文本全部 ≥12px，卡外文本无裁切', battle.badText.length === 0 && battle.clipText.length === 0, 'bad=' + battle.badText.slice(0, 5).join(' | ') + ' clip=' + battle.clipText.slice(0, 4).join(' | '));

  /* v3.4.1+ 横屏祭坛手牌字号随卡宽/视口等比缩放（1600×900≈14.5px、1366×768≈12.4px、1280×720 钳在 12px 可读性下限）：
     桌面下限按 12px（与 font-floor 一致），仍要求「名称 ≥1.25× 效果」「效果 ≥1.1× 标签」层级；
     仅当标签被 12px 下限钳制时（tg≈12）退让为「效果 ≥ 标签」。竖屏沿用 v3.2 的 13px 口径。 */
  const descNeed = isDesktop ? 12 : 13;
  const cardFontBad = [];
  hand.forEach((c, i) => {
    const d = bandFont(c, 'desc'), n = bandFont(c, 'name'), tg = bandFont(c, 'tag');
    if (d < descNeed - 0.05) cardFontBad.push('#' + i + '效果' + d + 'px<' + descNeed);
    if (!(n >= d * 1.25 - 0.1)) cardFontBad.push('#' + i + '名称' + n + '/' + d + '<1.25');
    if (tg > 0 && !(d >= tg * 1.1 - 0.05) && !(isDesktop && tg <= 12.05 && d >= tg - 0.05)) cardFontBad.push('#' + i + '效果' + d + '/' + tg + '标签<1.1');
  });
  ok('手牌字阶：效果 ≥' + descNeed + 'px · 名称 ≥1.25× 效果 · 效果 ≥1.1× 标签', cardFontBad.length === 0, cardFontBad.slice(0, 5).join(' | ') || hand.slice(0, 2).map((c) => 'name=' + bandFont(c, 'name') + ' desc=' + bandFont(c, 'desc') + ' tag=' + bandFont(c, 'tag')).join(' ; '));
  const handGeomBad = CARD_GEOM_SUMMARY(hand, '手牌');
  ok('手牌卡面：名称/效果/标签/类型/放大镜两两不相交，效果文字无裁切（溢出仅限可滚+渐隐标记）', handGeomBad === '', handGeomBad || ('overflow=' + hand.map((c) => c.descOverflow).join(',')));

  /* 工具栏命中区 */
  if (isDesktop) {
    const c = battle.controls;
    /* v3.4.1 现行横屏 HUD（battle-hud.css，已由人工验收）：右上只保留 设置/声音/日志（4.2vh 紧凑鼠标按钮，≥29.5px 高、在视口内从左到右排列）；
       返回主界面与演出预设收进设置弹窗（原 #exitBtn / #fxPresetBtn 在横屏隐藏）；结束回合维持 ≥44。 */
    const hudKeys = ['settingsBtn', 'soundBtn', 'battleLog'];
    const hudOk = hudKeys.every((k) => {
      const b = c[k];
      return b && b.shown && b.rect.h >= 29.5 && b.rect.w >= 40 && b.rect.l >= 0 && b.rect.r <= vp.w + 1 && b.rect.t >= 0 && b.rect.b <= vp.h + 1;
    }) && c.settingsBtn.rect.r <= c.soundBtn.rect.l + 0.5 && c.soundBtn.rect.r <= c.battleLog.rect.l + 0.5;
    const retiredOk = !!c.exitBtn && c.exitBtn.shown === false && !!c.fxPresetBtn && c.fxPresetBtn.shown === false;
    ok('战斗工具（桌面 v3.4.1 现行）：设置 / 声音 / 日志可见且不越界、高 ≥29.5；返回与演出预设已收进设置；结束回合 ≥44', hudOk && retiredOk && A_hit(c.endTurn) && c.endTurn.rect.h >= 43.5, ['settingsBtn', 'soundBtn', 'battleLog', 'exitBtn', 'fxPresetBtn', 'endTurn'].map((k) => k + '=' + (c[k] ? (c[k].shown ? c[k].rect.w + '×' + c[k].rect.h + '@' + c[k].rect.l + ',' + c[k].rect.t : 'hidden') : 'none')).join(' '));
  } else {
    const c = battle.controls;
    const toolsOk = A_hit(c.v32ToolsBtn) && A_hit(c.exitBtn) && A_hit(c.settingsBtn) && A_hit(c.soundBtn) && c.endTurn && c.endTurn.rect.h >= 43.5;
    ok('竖屏战斗工具：≡ / 返回 / 设置 / 静音 ≥44×44，结束回合高 ≥44；A/B 数值组已剥离（#presetBtn 隐藏）', toolsOk && !!c.presetBtn && c.presetBtn.shown === false, ['v32ToolsBtn', 'exitBtn', 'settingsBtn', 'soundBtn', 'presetBtn', 'endTurn'].map((k) => k + '=' + (c[k] ? (c[k].shown ? c[k].rect.w + '×' + c[k].rect.h : 'hidden') : 'none')).join(' '));
    // 打开 ≡ 工具菜单：日志 / 演出预设可见且 ≥44 高
    await js("(function(){var b=document.getElementById('v32ToolsBtn'); if(b) b.click();})()");
    await sleep(120);
    const tools = await js(String.raw`(function () {
      var A = window.__A32;
      return {
        open: document.body.classList.contains('v32-tools-open'),
        expanded: (document.getElementById('v32ToolsBtn') || {}).getAttribute ? document.getElementById('v32ToolsBtn').getAttribute('aria-expanded') : '',
        log: A.ctrl(document.getElementById('battleLog')),
        fx: A.ctrl(document.getElementById('fxPresetBtn')),
        tip: A.rect(document.getElementById('v32MapTip'))
      };
    })()`);
    ok('竖屏工具菜单：点 ≡ 展开（aria-expanded=true），日志/演出预设可见且 ≥44 高、在视口内', tools.open && tools.expanded === 'true' && tools.log && tools.log.shown && tools.log.rect.h >= 43.5 && tools.fx && tools.fx.shown && tools.fx.rect.h >= 43.5 && tools.log.rect.b <= vp.h && tools.fx.rect.b <= vp.h, 'open=' + tools.open + ' log=' + (tools.log ? tools.log.rect.w + '×' + tools.log.rect.h + '@' + tools.log.rect.t : 'none') + ' fx=' + (tools.fx ? tools.fx.rect.w + '×' + tools.fx.rect.h + '@' + tools.fx.rect.t : 'none'));
    await js("(function(){var b=document.getElementById('v32ToolsBtn'); if(b) b.click();})()");
    await sleep(100);
  }

  /* toast：显示、遮挡、自动收起 */
  if (vp.w === 1600) await shot('03_battle-1600');
  const toastT0 = Date.now();
  await js("(function(){var btn=document.getElementById('fxPresetBtn'); if(btn) btn.click();})()");
  await sleep(250);
  const toast1 = await js(String.raw`(function () {
    var A = window.__A32;
    var t = document.getElementById('v24PresetToast');
    var out = { exists: !!t, bodyCls: document.body.className, preset: document.getElementById('fxPresetBtn') ? document.getElementById('fxPresetBtn').dataset.preset : '' };
    if (!t) return out;
    var cs = getComputedStyle(t);
    out.shown = cs.display !== 'none' && cs.visibility !== 'hidden' && t.classList.contains('show');
    out.rect = A.rect(t); out.text = (t.textContent || '').slice(0, 40);
    var targets = [];
    A.qa('#handArea .card').forEach(function (c, i) {
      var nm = c.querySelector('.name'), ds = c.querySelector('.desc');
      if (nm && A.vis(nm)) targets.push({ name: '手牌#' + i + '名', rect: A.rect(nm) });
      if (ds && A.vis(ds)) targets.push({ name: '手牌#' + i + '效果', rect: A.rect(ds) });
    });
    ['endTurn', 'energyOrb', 'playerPanel', 'enemyPanel'].forEach(function (id) { var el = document.getElementById(id); if (el && A.vis(el)) targets.push({ name: id, rect: A.rect(el) }); });
    A.qa('.pintent, .mi-item, #intentBadge').filter(A.vis).forEach(function (el, i) { targets.push({ name: '意图' + i, rect: A.rect(el) }); });
    out.overlaps = out.shown ? A.pairs([{ name: 'toast', rect: out.rect }].concat(targets)).filter(function (s) { return s.indexOf('toast×') === 0; }) : [];
    out.inView = !!out.rect && out.rect.l >= -1 && out.rect.r <= innerWidth + 1 && out.rect.t >= -1 && out.rect.b <= innerHeight + 1;
    return out;
  })()`);
  let toastHiddenAt = -1;
  for (let i = 0; i < 36; i++) {
    await sleep(75);
    const shown = await js("(function(){var t=document.getElementById('v24PresetToast'); return !!(t && t.classList.contains('show'));})()");
    if (!shown) { toastHiddenAt = Date.now() - toastT0; break; }
  }
  ok('演出预设 toast：显示且仅 1 条、在视口内、≤2.3s 自动收起', !!toast1.exists && !!toast1.shown && toast1.inView && toastHiddenAt >= 0 && toastHiddenAt <= 2350, 'shown=' + toast1.shown + ' body=' + (toast1.bodyCls || '') + ' preset=' + (toast1.preset || '') + ' inView=' + toast1.inView + ' rect=' + JSON.stringify(toast1.rect) + ' hiddenAt=' + toastHiddenAt + 'ms');
  ok('演出预设 toast：不压手牌名/效果/意图/能量/结束回合/顶栏', toast1.overlaps && toast1.overlaps.length === 0, (toast1.overlaps || []).join(' | ') || ('rect=' + JSON.stringify(toast1.rect)));
  await sleep(120);
  if (!isDesktop && vp.w === 500) await shot('08_battle-portrait-500');

  /* 选中手牌态：放大倍率 + 不遮操作条/能量/意图 */
  const sel = await js(String.raw`(async function () {
    var A = window.__A32;
    function finish(root) { if (!root) return; A.qa('*', root).concat([root]).forEach(function (el) { if (el.getAnimations) { try { el.getAnimations().forEach(function (a) { try { a.finish(); } catch (e) {} }); } catch (e) {} } }); }
    var card = document.querySelector('#handArea .card');
    if (!card) return null;
    card.classList.add('selected');
    await new Promise(function (r) { setTimeout(r, 260); });
    var s = document.querySelector('#handArea .card.selected');
    if (!s) return null;
    finish(s);
    var cs = getComputedStyle(s), mt = /matrix\(([^)]+)\)/.exec(cs.transform || '');
    var scale = mt ? parseFloat(mt[1].split(',')[0]) : 1;
    var rect = A.rect(s);
    var targets = [];
    ['endTurn', 'energyOrb'].forEach(function (id) { var el = document.getElementById(id); if (el && A.vis(el)) targets.push({ name: id, rect: A.rect(el) }); });
    A.qa('.pintent, .mi-item, #intentBadge').filter(A.vis).forEach(function (el, i) { targets.push({ name: '意图' + i, rect: A.rect(el) }); });
    var overlaps = A.pairs([{ name: 'selected', rect: rect }].concat(targets)).filter(function (x) { return x.indexOf('selected×') === 0; });
    var out = { scale: scale, rect: rect, overlaps: overlaps, targets: targets.map(function (t) { return t.name + ':' + t.rect.t + '-' + t.rect.b; }).join(',') };
    return out;
  })()`);
  if (isDesktop) await shot('04_battle-selected-1600');
  if (!isDesktop && vp.w === 500) await shot('09_battle-selected-portrait-500');
  /* v3.4.1+ 横屏祭坛手牌（battle-cards.css）：选中放大固定 1.08×（配合上浮 + 邻牌压暗）；v3.2 旧基线 1.18–1.24× 已随祭坛手牌改版退役 */
  const selMin = isDesktop ? 1.06 : 1.10, selMax = isDesktop ? 1.10 : 1.14;
  ok('选中手牌：放大 ' + selMin + '–' + selMax + '×' + (isDesktop ? '（桌面 v3.4.1 基线）' : '（竖屏上限 1.12）'), !!sel && sel.scale >= selMin && sel.scale <= selMax, sel ? 'scale=' + sel.scale.toFixed(3) + ' rect=' + JSON.stringify(sel.rect) : 'no selected card');
  if (isDesktop) {
    ok('选中手牌（桌面）：不遮结束回合 / 能量 / 意图', !!sel && sel.overlaps.length === 0, sel ? sel.overlaps.join(' | ') || sel.targets : 'no selected');
  } else {
    ok('竖屏选中手牌：不遮结束回合 / 能量 / 意图', !!sel && sel.overlaps.length === 0, sel ? sel.overlaps.join(' | ') || sel.targets : 'no selected');
  }
  await js("(function(){var s=document.querySelector('#handArea .card.selected'); if(s) s.classList.remove('selected');})()");
  await sleep(200);

  /* ============ 4. 奖励两步确认 / 键盘 1·2·3 / Enter / S / 几何 ============ */
  await js(String.raw`(function () {
    var ids = Object.keys(BattleRules.CARDS).filter(function (k) { var c = BattleRules.CARDS[k]; return !c.token && !c.curse; });
    ids.sort(function (a, b) { return String(BattleRules.CARDS[b].desc || '').length - String(BattleRules.CARDS[a].desc || '').length; });
    window.__A32.pick = [ids[0], ids[1], ids[10]];
    window.__A32.renderReward = function () {
      window.__picked = -1;
      BattleUI.renderReward(window.__A32.pick, { hp: 70, maxHp: 78, healed: 8, noRest: false, relic: null }, function (i) { window.__picked = i; });
    };
    window.__A32.key = function (k) { document.body.dispatchEvent(new KeyboardEvent('keydown', { key: k, code: k, bubbles: true, cancelable: true })); };
    window.__A32.renderReward();
  })()`);
  await sleep(650);
  if (vp.w === 1600) await shot('05_reward-1600');
  if (vp.w === 500) await shot('10_reward-portrait-500');
  const reward = await js(String.raw`(function () {
    var A = window.__A32, rw = document.getElementById('reward'), box = document.getElementById('rewardCards');
    var cards = A.cardsData('#rewardCards .reward-pick');
    var chips = A.qa('#rewardCards .rarity-chip').map(function (c) { return { text: (c.textContent || '').trim(), shown: !A.faded(c) && c.getBoundingClientRect().width > 0, rect: A.rect(c) }; });
    var cf = document.getElementById('rewardConfirm'), sk = document.getElementById('rewardSkip');
    return {
      shown: !!(rw && rw.classList.contains('show')), cards: cards, chips: chips,
      confirm: cf ? { hidden: cf.hidden, disabled: cf.disabled, text: (cf.textContent || '').trim(), rect: A.rect(cf), shown: A.vis(cf) } : null,
      skip: sk ? { text: (sk.textContent || '').trim(), rect: A.rect(sk), shown: A.vis(sk) } : null,
      picked: window.__picked, overflowTags: cards.map(function (c) { return c.v32Overflow; }),
      docOverflow: document.documentElement.scrollWidth - innerWidth
    };
  })()`);
  ok('奖励界面：3 张卡、每张带稀有度文字徽标、初始未选中且确认按钮禁用（附原因文案）', reward.shown && reward.cards.length === 3 && reward.chips.length === 3 && reward.chips.every((c) => c.shown && c.text.length > 0) && !!reward.confirm && reward.confirm.disabled === true && /请先选/.test(reward.confirm.text) && reward.picked === -1, 'shown=' + reward.shown + ' cards=' + reward.cards.length + ' chips=' + reward.chips.map((c) => c.text).join(',') + ' confirm=' + JSON.stringify(reward.confirm ? { hidden: reward.confirm.hidden, disabled: reward.confirm.disabled, text: reward.confirm.text.slice(0, 18) } : null));
  const rewardGeomBad = CARD_GEOM_SUMMARY(reward.cards, '奖励');
  ok('奖励卡面：名称/效果/标签/类型/放大镜/稀有度两两不相交，长卡溢出仅用可滚+渐隐标记兜底', rewardGeomBad === '' && reward.docOverflow <= 1, (rewardGeomBad || 'overflow=' + reward.cards.map((c) => c.descOverflow + (c.v32Overflow ? '(marked)' : '')).join(',')) + ' docOverflow=' + reward.docOverflow);
  ok('奖励操作：跳过按钮与选中后的确认按钮 ≥44 高', !!reward.skip && reward.skip.shown && reward.skip.rect.h >= 43.5 && !!reward.confirm && reward.confirm.rect.h >= 43.5, 'skip=' + (reward.skip ? reward.skip.rect.w + '×' + reward.skip.rect.h : 'none') + ' confirm=' + (reward.confirm ? reward.confirm.rect.w + '×' + reward.confirm.rect.h : 'none'));

  const step1 = await js(String.raw`(function () {
    var A = window.__A32;
    A.key('1');
    var sel = document.querySelector('#rewardCards .reward-pick.v32-selected');
    var cf = document.getElementById('rewardConfirm');
    return { selIdx: A.qa('#rewardCards .reward-pick').indexOf(sel), v32: window.V32 ? V32.getRewardSelection() : -9, picked: window.__picked, confirmEnabled: !!cf && !cf.disabled && !cf.hidden, confirmText: cf ? cf.textContent : '', ariaPressed: sel ? sel.getAttribute('aria-pressed') : '', mark: sel && sel.querySelector('.pick-mark') ? getComputedStyle(sel.querySelector('.pick-mark')).display : '' };
  })()`);
  const markOk = isDesktop ? (step1.mark !== 'none' && step1.mark !== '') : true;
  ok('奖励键盘：按 1 仅选中第 1 张（v32-selected + aria-pressed + 金环反馈' + (isDesktop ? ' + 已选角标' : '；竖屏隐藏角标') + '），不直接入组', step1.selIdx === 0 && step1.v32 === 0 && step1.picked === -1 && step1.confirmEnabled && /确认加入/.test(step1.confirmText) && step1.ariaPressed === 'true' && markOk, 'sel=' + step1.selIdx + ' v32=' + step1.v32 + ' picked=' + step1.picked + ' confirm=' + step1.confirmEnabled + ' text=' + step1.confirmText + ' mark=' + step1.mark);
  if (vp.w === 1600) await shot('06_reward-selected-1600');
  if (vp.w === 500) await shot('11_reward-selected-portrait-500');
  const step2 = await js(String.raw`(function () {
    var A = window.__A32;
    A.key('Enter');
    return { picked: window.__picked, sel: A.qa('#rewardCards .reward-pick').filter(function (c) { return c.classList.contains('v32-selected'); }).length };
  })()`);
  ok('奖励键盘：Enter 确认当前选中项并触发入组回调', step2.picked === 0, 'picked=' + step2.picked + ' selLeft=' + step2.sel);

  const mouseFlow = await js(String.raw`(async function () {
    var A = window.__A32;
    function sl(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
    A.renderReward(); await sl(120);
    var cards = A.qa('#rewardCards .reward-pick');
    cards[1].click(); await sl(70);
    var afterOne = { picked: window.__picked, sel: A.qa('#rewardCards .reward-pick.v32-selected').length, confirmOn: !document.getElementById('rewardConfirm').disabled };
    document.getElementById('rewardConfirm').click(); await sl(70);
    var afterConfirm = window.__picked;

    A.renderReward(); await sl(120);
    cards = A.qa('#rewardCards .reward-pick');
    cards[2].click(); await sl(70);
    var dbl1 = window.__picked;
    cards[2].click(); await sl(70);
    var dbl2 = window.__picked;

    A.renderReward(); await sl(120);
    window.__skip = 0;
    var sk = document.getElementById('rewardSkip');
    sk.addEventListener('click', function (ev) { window.__skip++; ev.stopImmediatePropagation(); }, true);
    A.key('s'); await sl(70);
    var afterS = { skip: window.__skip, picked: window.__picked };

    A.renderReward(); await sl(120);
    A.key('Enter'); await sl(70);
    return { afterOne: afterOne, afterConfirm: afterConfirm, dbl1: dbl1, dbl2: dbl2, afterS: afterS, enterNoPick: window.__picked };
  })()`);
  ok('奖励鼠标：单击卡牌仅选中（不触发入组），点「确认加入」才入组', mouseFlow.afterOne.picked === -1 && mouseFlow.afterOne.sel === 1 && mouseFlow.afterOne.confirmOn && mouseFlow.afterConfirm === 1, JSON.stringify(mouseFlow.afterOne) + ' confirmPicked=' + mouseFlow.afterConfirm);
  ok('奖励鼠标：同一张卡再点一次即确认入组（两步确认快捷路径）', mouseFlow.dbl1 === -1 && mouseFlow.dbl2 === 2, 'first=' + mouseFlow.dbl1 + ' second=' + mouseFlow.dbl2);
  ok('奖励键盘：S 触发跳过按钮，且未选中时不误入组', mouseFlow.afterS.skip === 1 && mouseFlow.afterS.picked === -1 && mouseFlow.enterNoPick === -1, 'skip=' + mouseFlow.afterS.skip + ' picked=' + mouseFlow.afterS.picked + ' enterNoSel=' + mouseFlow.enterNoPick);
  /* v3.2 Q4：奖励二次确认独立开关关闭 → 单击直接入组 */
  const rewardOff = await js(String.raw`(async function () {
    var A = window.__A32;
    function sl(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
    var old = __battle.getConfirmReward();
    __battle.setConfirmReward(false);
    A.renderReward(); await sl(140);
    var cf = document.getElementById('rewardConfirm');
    var hidden = cf ? cf.hidden : null;
    var hint = document.getElementById('rewardSub').textContent;
    A.qa('#rewardCards .reward-pick')[0].click(); await sl(80);
    var picked = window.__picked;
    var stored = __battle.readStoredSettings();
    __battle.setConfirmReward(true);
    return { old: old, hidden: hidden, hint: hint, picked: picked, storedOff: stored.confirmReward === false, restored: __battle.getConfirmReward() === true };
  })()`);
  ok('Q4 奖励二次确认开关：关闭后确认按钮隐藏、单击卡牌直接入组并持久化 confirmReward=false，可恢复', rewardOff.old === true && rewardOff.hidden === true && rewardOff.picked === 0 && rewardOff.storedOff && rewardOff.restored && rewardOff.hint.indexOf('直接加入') >= 0, JSON.stringify(rewardOff));
  await js("(function(){try{BattleUI.hideReward(); document.getElementById('reward').classList.remove('show');}catch(e){}})()");
  await sleep(100);

  /* ============ 5. 商店：价签 / 余额 / 按钮文案与命中区 / 卡面几何 ============ */
  await js(String.raw`(function () {
    var ids = Object.keys(BattleRules.CARDS).filter(function (k) { var c = BattleRules.CARDS[k]; return !c.token && !c.curse; });
    var relicId = Object.keys(BattleRules.RELICS)[0];
    var shop = { cards: [{ id: ids[0], price: 30, sold: false }, { id: ids[9], price: 35, sold: false }, { id: ids[20], price: 60, sold: false }], relic: { id: relicId, price: 55, sold: false }, removePrice: 25, removed: false };
    window.__shop = shop;
    BattleUI.renderShop(shop, { gold: 35, deck: [{ id: ids[0] }], hp: 70, maxHp: 78 });
    document.getElementById('shop').classList.add('show');
  })()`);
  await sleep(550);
  if (vp.w === 1600) await shot('07_shop-1600');
  if (vp.w === 500) await shot('12_shop-portrait-500');
  const shop = await js(String.raw`(function () {
    var A = window.__A32, sh = document.getElementById('shop');
    var offers = A.qa('#shopCards .shop-offer');
    var cards = A.cardsData('#shopCards .shop-card');
    var buys = A.qa('#shop button.shop-buy').map(function (b) { return { text: (b.textContent || '').trim(), rect: A.rect(b), shown: A.vis(b), disabled: b.disabled, cls: b.className }; });
    var prices = offers.map(function (o) { var cr = o.querySelector('.shop-card'); var or = o.getBoundingClientRect(), rr = cr ? cr.getBoundingClientRect() : null; return { data: o.dataset.price, after: getComputedStyle(o, '::after').content, rect: A.rect(o), offerR: or.right, cardR: rr ? rr.right : null, aligned: rr ? Math.abs(or.right - rr.right) : 99 }; });
    var gridEl = document.getElementById('shopCards'), gcs = gridEl ? getComputedStyle(gridEl) : null;
    var remove = document.getElementById('shopRemoveBtn'), leave = document.getElementById('shopLeave');
    return {
      shown: !!(sh && sh.classList.contains('show')), cards: cards, buys: buys, prices: prices,
      grid: gcs ? { display: gcs.display, cols: (gcs.gridTemplateColumns || '').split(' ').filter(function (x) { return x && x !== 'none'; }).length } : null,
      chips: A.qa('#shopCards .rarity-chip').map(function (c) { return (c.textContent || '').trim(); }),
      gold: (document.getElementById('shopGold') || {}).textContent || '',
      remove: remove ? { text: (remove.textContent || '').trim(), rect: A.rect(remove), shown: A.vis(remove) } : null,
      leave: leave ? { text: (leave.textContent || '').trim(), rect: A.rect(leave), shown: A.vis(leave) } : null,
      docOverflow: document.documentElement.scrollWidth - innerWidth
    };
  })()`);
  const buyTexts = shop.buys.map((b) => b.text);
  ok('商店文案：购买 · 30 金 / 购买 · 35 金 / 金币不足 · 还差 25 / 遗物还差 20', buyTexts[0] === '购买 · 30 金' && buyTexts[1] === '购买 · 35 金' && buyTexts[2] === '金币不足 · 还差 25' && buyTexts[3] === '金币不足 · 还差 20', buyTexts.join(' | '));
  ok('商店价签：商品伪元素价签 ◆ 价格 + 稀有度徽标 + 金币余额胶囊', shop.prices.length === 3 && shop.prices.every((p) => !!p.after && p.after !== 'none' && p.after.indexOf('◆') >= 0 && p.after.indexOf(String(p.data)) >= 0) && shop.chips.length === 3 && shop.chips.every((t) => t.length > 0) && /35/.test(shop.gold), 'prices=' + shop.prices.map((p) => p.after).join(' | ') + ' chips=' + shop.chips.join(',') + ' gold=' + shop.gold);
  ok('商店操作：购买 / 删牌服务 / 离开 命中区高度均 ≥44', shop.buys.length === 4 && shop.buys.every((b) => b.shown && b.rect.h >= 43.5) && shop.remove && shop.remove.rect.h >= 43.5 && shop.leave && shop.leave.rect.h >= 43.5, 'buyH=' + shop.buys.map((b) => b.rect.h).join(',') + ' removeH=' + (shop.remove ? shop.remove.rect.h : 'n/a') + ' leaveH=' + (shop.leave ? shop.leave.rect.h : 'n/a'));
  const shopGeomBad = CARD_GEOM_SUMMARY(shop.cards, '商店');
  ok('商店卡面：名称/效果/标签/类型/放大镜/稀有度两两不相交，长卡溢出仅用可滚+渐隐标记兜底', shopGeomBad === '' && shop.docOverflow <= 1, (shopGeomBad || 'overflow=' + shop.cards.map((c) => c.descOverflow + (c.v32Overflow ? '(marked)' : '')).join(',')) + ' docOverflow=' + shop.docOverflow);
  ok('Q6 商店布局：桌面三栏等宽货架（grid 3 列，价签贴合商品右上）；竖屏保持横滑单排', isDesktop ? (shop.grid && shop.grid.display === 'grid' && shop.grid.cols === 3 && shop.prices.every((p) => p.aligned <= 4.2)) : (shop.grid && shop.grid.display === 'flex'), 'grid=' + JSON.stringify(shop.grid) + ' align=' + shop.prices.map((p) => p.aligned.toFixed(1)).join(','));
  if (!isDesktop) ok('竖屏长卡零溢出：奖励 / 商店长卡经两级紧缩后 desc 无内部滚动', reward.cards.every((c) => c.descOverflow <= 2) && shop.cards.every((c) => c.descOverflow <= 2), 'reward=' + reward.cards.map((c) => c.descOverflow).join(',') + ' shop=' + shop.cards.map((c) => c.descOverflow).join(','));
  /* v3.2 Q4：商店 >50 金待确认态视觉与提示 */
  const shopArmed = await js(String.raw`(function () {
    var A = window.__A32;
    var had = (typeof shopArm !== 'undefined') ? shopArm : null;
    shopArm = 'card:2';
    BattleUI.renderShop(window.__shop, { gold: 70, deck: [{ id: 'x' }], hp: 70, maxHp: 78 });
    var off = document.querySelector('#shopCards .shop-offer.v32-armed');
    var btn = off ? off.querySelector('.shop-buy') : null;
    var note = document.getElementById('shopConfirmNote');
    var out = { armed: !!off, btnText: btn ? btn.textContent : '', btnArmed: !!(btn && btn.classList.contains('v32-armed')), pressed: btn ? btn.getAttribute('aria-pressed') : '', note: note ? note.textContent : '', noteShown: !!(note && !note.hidden) };
    shopArm = had;
    return out;
  })()`);
  ok('Q4 商店 >50 金待确认态：商品/按钮高亮、按钮改为「再次点击确认 · 60 金」、提示条可见', shopArmed.armed && shopArmed.btnArmed && /再次点击确认/.test(shopArmed.btnText) && /60/.test(shopArmed.btnText) && shopArmed.pressed === 'true' && shopArmed.noteShown && /确认购买/.test(shopArmed.note), JSON.stringify(shopArmed));
  if (vp.w === 1600) {
    await js("(function(){shopArm='card:2'; BattleUI.renderShop(window.__shop,{gold:70,deck:[{id:'x'}],hp:70,maxHp:78});})()");
    await sleep(180);
    await shot('16_shop-armed-1600');
    await js("(function(){shopArm=null;})()");
  }
  await js("document.getElementById('shop').classList.remove('show')");
  await sleep(80);

  /* ============ 5b. Q5 / Q11 牌组查看：顶栏入口 + 搜索 / 筛选 / 排序 / 详情栏（只读） ============ */
  await js("openDeckView()");
  await sleep(160);
  const deckTest = await js(String.raw`(async function () {
    var A = window.__A32;
    function sl(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
    var dv = document.getElementById('deckView'), grid = document.getElementById('deckGrid');
    var search = document.getElementById('v32DeckSearch'), sort = document.getElementById('v32DeckSort'), result = document.getElementById('v32DeckResult'), detail = document.getElementById('v32DeckDetail');
    var all = A.qa('#deckGrid .v32-deck-card');
    var src = all.length;
    var firstId = all[0] ? all[0].dataset.cardId : '';
    var nm = window.BattleRules.CARDS[firstId] ? BattleRules.CARDS[firstId].name : '';
    var opened = !!(dv && dv.classList.contains('show'));
    var zDeck = dv ? +getComputedStyle(dv).zIndex : 0;
    // 搜索
    search.value = nm; search.dispatchEvent(new Event('input', { bubbles: true })); await sl(60);
    var searched = A.qa('#deckGrid .v32-deck-card').length;
    var resultText = result ? result.textContent : '';
    var firstCard = document.querySelector('#deckGrid .v32-deck-card');
    if (firstCard) firstCard.click();
    await sl(50);
    var dName = document.querySelector('.v32-deck-detail-name');
    var dDesc = document.querySelector('.v32-deck-detail-desc');
    var dMeta = document.querySelector('.v32-deck-detail-meta');
    var detailInfo = { name: dName ? dName.textContent : '', desc: dDesc ? dDesc.textContent : '', meta: dMeta ? dMeta.textContent : '', hasEditable: !!detail.querySelector('input,textarea,select,[contenteditable="true"]') };
    // 无结果
    search.value = 'zzzz-no-such-card'; search.dispatchEvent(new Event('input', { bubbles: true })); await sl(60);
    var emptyInfo = { cards: A.qa('#deckGrid .v32-deck-card').length, empty: !!document.querySelector('#deckGrid .v32-deck-empty'), text: document.querySelector('#deckGrid .v32-deck-empty') ? document.querySelector('#deckGrid .v32-deck-empty').textContent : '', result: result.textContent };
    // 清空 + 筛选「攻击」
    search.value = ''; search.dispatchEvent(new Event('input', { bubbles: true })); await sl(50);
    var atkBtn = document.querySelector('#v32DeckFilters [data-deck-filter="attack"]');
    if (atkBtn) atkBtn.click();
    await sl(60);
    var atkCards = A.qa('#deckGrid .v32-deck-card');
    var allAtk = atkCards.length > 0 && atkCards.every(function (c) { return c.classList.contains('atk'); });
    var filterOn = atkBtn ? atkBtn.classList.contains('on') : false;
    // 筛选「全部」+ 按类型排序
    var allBtn = document.querySelector('#v32DeckFilters [data-deck-filter="all"]');
    if (allBtn) allBtn.click();
    sort.value = 'type'; sort.dispatchEvent(new Event('change', { bubbles: true })); await sl(60);
    var sorted = A.qa('#deckGrid .v32-deck-card');
    var sortedAtkFirst = sorted.length === src && sorted[0].classList.contains('atk');
    return { opened: opened, src: src, zDeck: zDeck, searched: searched, resultText: resultText, nm: nm, detailInfo: detailInfo, emptyInfo: emptyInfo, atkCount: atkCards.length, allAtk: allAtk, filterOn: filterOn, sortedAtkFirst: sortedAtkFirst, hasTools: !!search && !!sort && !!document.getElementById('v32DeckFilters') };
  })()`);
  ok('Q5 牌组查看：顶栏入口打开、搜索按牌名过滤、结果显示「显示 x / y 张」', deckTest.opened && deckTest.src >= 20 && deckTest.hasTools && deckTest.searched >= 1 && deckTest.searched < deckTest.src && /显示\s*\d+\s*\/\s*\d+/.test(deckTest.resultText), JSON.stringify({ opened: deckTest.opened, src: deckTest.src, searched: deckTest.searched, result: deckTest.resultText, nm: deckTest.nm }));
  ok('Q5 牌组详情栏：点击卡牌显示名称/效果/「仅查看，不会修改卡牌」且无编辑控件', deckTest.detailInfo.name.indexOf(deckTest.nm) >= 0 && deckTest.detailInfo.desc.length > 0 && deckTest.detailInfo.meta.indexOf('仅查看') >= 0 && !deckTest.detailInfo.hasEditable, JSON.stringify(deckTest.detailInfo).slice(0, 220));
  ok('Q5 空搜索与筛选/排序：无匹配给出空态；攻击筛选只含攻击牌；按类型排序攻击在前', deckTest.emptyInfo.cards === 0 && deckTest.emptyInfo.empty && deckTest.emptyInfo.result.indexOf('0') >= 0 && deckTest.atkCount > 0 && deckTest.allAtk && deckTest.filterOn && deckTest.sortedAtkFirst, JSON.stringify(deckTest.emptyInfo) + ' atk=' + deckTest.atkCount + ' allAtk=' + deckTest.allAtk + ' sort=' + deckTest.sortedAtkFirst);
  if (vp.w === 1600) {
    await js("(function(){var c=document.querySelector('#deckGrid .v32-deck-card'); if(c) c.click();})()");
    await sleep(140);
    await shot('14_deck-1600');
  }
  await js("document.getElementById('deckClose').click()");
  await sleep(140);
  // 战斗顶栏入口
  await js("document.getElementById('runDeckBtn').click()");
  await sleep(160);
  const deckEntry = await js("(function(){var dv=document.getElementById('deckView'); var ok=!!(dv&&dv.classList.contains('show')); document.getElementById('deckClose').click(); return ok;})()");
  await sleep(100);
  ok('Q11 战斗顶栏「牌组」按钮为正式入口（打开只读牌组，关闭返回）', deckEntry === true, 'opened=' + deckEntry);

  /* ============ 5c. P1-09 图鉴搜索 ============ */
  await js("__battle.openCodex('cards')");
  await sleep(240);
  const codexSearch = await js(String.raw`(async function () {
    var A = window.__A32;
    function sl(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
    var input = document.getElementById('v32CodexSearch'), count = document.getElementById('v32CodexCount'), clear = document.getElementById('v32CodexClear'), grid = document.getElementById('codexGrid');
    if (!input || !grid) return { ok: false, reason: 'no toolbar' };
    var total = grid.children.length;
    input.value = '火'; input.dispatchEvent(new Event('input', { bubbles: true })); await sl(80);
    var vis = A.qa('#codexGrid > *:not(.v32-codex-hidden)');
    var c1 = count ? count.textContent : '';
    var firstVisible = vis[0];
    if (firstVisible) firstVisible.click();
    await sl(60);
    var title = document.getElementById('v31CdTitle') ? document.getElementById('v31CdTitle').textContent : '';
    var clearShown = clear ? !clear.hidden : false;
    input.value = 'zzzz-no-such'; input.dispatchEvent(new Event('input', { bubbles: true })); await sl(60);
    var zeroVis = A.qa('#codexGrid > *:not(.v32-codex-hidden)').length;
    var zeroTitle = document.getElementById('v31CdTitle') ? document.getElementById('v31CdTitle').textContent : '';
    if (clear) clear.click(); await sl(60);
    var restored = A.qa('#codexGrid > *:not(.v32-codex-hidden)').length;
    return { ok: true, total: total, vis: vis.length, c1: c1, title: title, clearShown: clearShown, zeroVis: zeroVis, zeroTitle: zeroTitle, restored: restored, inputVal: input.value };
  })()`);
  ok('P1-09 图鉴搜索：输入关键词即时过滤并计数、详情切换到可见条目；无匹配显示「无匹配条目」；清空恢复全部', codexSearch.ok && codexSearch.total >= 20 && codexSearch.vis > 0 && codexSearch.vis < codexSearch.total && /\d+\s*\/\s*\d+/.test(codexSearch.c1) && codexSearch.title.length > 0 && codexSearch.clearShown && codexSearch.zeroVis === 0 && codexSearch.zeroTitle.indexOf('无匹配') >= 0 && codexSearch.restored === codexSearch.total && codexSearch.inputVal === '', JSON.stringify(codexSearch));
  await js("__battle.closeMetaViews()");
  await sleep(120);
  await js("(function(){try{document.getElementById('shop').classList.remove('show');}catch(e){}})()");

  /* ============ 6. 英文模式：新增文案无中文残留 ============ */
  await js("__battle.showTitle();");
  await sleep(280);
  await js("(function(){var s=document.getElementById('titleSettings'); if(s) s.click();})()");
  await sleep(150);
  /* P1-09 / Q4 设置：奖励二次确认独立开关 + 行高 44 / 标签 14px */
  await js("(function(){var t=document.getElementById('v31SetTab-aux'); if(t) t.click();})()");
  await sleep(120);
  /* v3.3+ 设置弹窗有 240ms 入场缩放动画（v33SetIn：scale .955→1）；等动画结束再量命中区，避免把中间帧 44×.955≈42 误判成按钮 <44 */
  await waitFor("(function(){var b=document.querySelector('#settings.show .settings-box'); if(!b||!b.getAnimations) return true; return b.getAnimations().every(function(a){return a.playState==='finished';});})()", 1500);
  await sleep(60);
  const setAudit = await js(String.raw`(function () {
    var A = window.__A32, btn = document.getElementById('setConfirmReward');
    if (!btn) return { ok: false };
    var row = btn.closest('.set-row'), lab = row ? row.querySelector('label') : null;
    var before = __battle.getConfirmReward();
    var rr = row ? A.rect(row) : null, rp = A.rect(btn);
    btn.click(); var offNow = __battle.getConfirmReward();
    var stored = __battle.readStoredSettings();
    var pressedOff = btn.getAttribute('aria-pressed');
    btn.click(); var backOn = __battle.getConfirmReward();
    return { ok: true, before: before, offNow: offNow, backOn: backOn, storedOff: stored.confirmReward === false, pressedOff: pressedOff, rowH: rr ? rr.h : 0, btnH: rp ? rp.h : 0, labelFs: lab ? parseFloat(getComputedStyle(lab).fontSize) : 0 };
  })()`);
  ok('Q4/P1-09 设置：奖励二次确认独立开关可关/可开并写入 settings.confirmReward；设置行 ≥44、按钮 ≥44、标签 ≥14px', setAudit.ok && setAudit.before === true && setAudit.offNow === false && setAudit.backOn === true && setAudit.storedOff && setAudit.pressedOff === 'false' && setAudit.rowH >= 43.5 && setAudit.btnH >= 43.5 && setAudit.labelFs >= 14, JSON.stringify(setAudit));
  if (vp.w === 1600) await shot('15_settings-aux-1600');
  await js("(function(){var t=document.getElementById('v31SetTab-graphics'); if(t) t.click();})()");
  await sleep(80);
  const enSetup = await js(String.raw`(async function () {
    var A = window.__A32, btn = document.querySelector('#langOpts [data-lang="en"]');
    if (!btn) return { ok: false, reason: 'no lang btn' };
    btn.click();
    await new Promise(function (r) { setTimeout(r, 220); });
    var on = document.body.classList.contains('lang-en') && window.BattleI18n && BattleI18n.lang === 'en';
    var close = document.getElementById('settingsClose'); if (close) close.click();
    await new Promise(function (r) { setTimeout(r, 80); });
    A.renderReward();
    await new Promise(function (r) { setTimeout(r, 260); });
    var rw = document.getElementById('reward');
    var cf = document.getElementById('rewardConfirm');
    var rewardCjk = A.cjk(rw);
    var rewardInfo = { confirm: cf ? (cf.textContent || '').trim() : '', chips: A.qa('#rewardCards .rarity-chip').map(function (c) { return (c.textContent || '').trim(); }), marks: A.qa('#rewardCards .pick-mark').map(function (c) { return (c.textContent || '').trim(); }) };
    var typ = A.qa('#rewardCards .card').map(function (c) {
      var n = c.querySelector('.name'), d = c.querySelector('.desc'), di = c.querySelector('.desc-in');
      var ncs = n ? getComputedStyle(n) : null, dcs = d ? getComputedStyle(d) : null, dics = di ? getComputedStyle(di) : null;
      var lh = dcs ? parseFloat(dcs.lineHeight) || (parseFloat(dcs.fontSize) * 1.4) : 0;
      return {
        nameClamp: ncs ? (ncs.webkitLineClamp || ncs['-webkit-line-clamp'] || '') : '',
        nameWidth: n ? A.rect(n).w : 0,
        descFs: dcs ? Math.round(parseFloat(dcs.fontSize) * 10) / 10 : 0,
        innerFs: dics ? Math.round(parseFloat(dics.fontSize) * 10) / 10 : 0,
        descLines: (d && lh) ? Math.round((d.clientHeight / lh) * 10) / 10 : 0,
        overflow: di ? Math.max(0, di.scrollHeight - di.clientHeight) : 0,
        marked: c.classList.contains('v32-overflow'),
        tight: c.classList.contains('v32-tight') || c.classList.contains('v32-tight2')
      };
    });
    try { BattleUI.hideReward(); rw.classList.remove('show'); } catch (e) {}
    var ids = A.pick;
    var relicId = Object.keys(BattleRules.RELICS)[0];
    var shop = { cards: [{ id: ids[0], price: 30, sold: false }, { id: ids[1], price: 35, sold: false }, { id: ids[2], price: 60, sold: false }], relic: { id: relicId, price: 55, sold: false }, removePrice: 25, removed: false };
    BattleUI.renderShop(shop, { gold: 35, deck: [{ id: ids[0] }], hp: 70, maxHp: 78 });
    document.getElementById('shop').classList.add('show');
    await new Promise(function (r) { setTimeout(r, 260); });
    var shopCjk = A.cjk(document.getElementById('shop'));
    var shopBtns = A.qa('#shop button.shop-buy').map(function (b) { return (b.textContent || '').trim(); });
    return { ok: on, rewardCjk: rewardCjk, rewardInfo: rewardInfo, typ: typ, shopCjk: shopCjk, shopBtns: shopBtns, shopText: (document.getElementById('shop').textContent || '').slice(0, 0) };
  })()`);
  if (vp.w === 1600) await shot('13_shop-en-1600');
  const enOk = enSetup.ok && enSetup.rewardCjk.length === 0 && enSetup.shopCjk.length === 0 && enSetup.shopBtns[0] === 'Buy · 30 Gold' && /Not enough gold/.test(enSetup.shopBtns[2] || '') && /Add:|Confirm/.test(enSetup.rewardInfo.confirm || '') && enSetup.rewardInfo.chips.every((t) => /^(Common|Uncommon|Rare)$/.test(t));
  ok('英文模式：奖励/商店新增文案全英文（确认按钮 · 稀有度 · 已选 · 购买/还差）且无中文残留', enOk, 'lang=' + enSetup.ok + ' rewardCjk=' + (enSetup.rewardCjk || []).slice(0, 5).join('|') + ' shopCjk=' + (enSetup.shopCjk || []).slice(0, 5).join('|') + ' btns=' + JSON.stringify(enSetup.shopBtns || []) + ' confirm=' + JSON.stringify(enSetup.rewardInfo ? enSetup.rewardInfo.confirm : '') + ' chips=' + JSON.stringify(enSetup.rewardInfo ? enSetup.rewardInfo.chips : ''));
  const typOk = Array.isArray(enSetup.typ) && enSetup.typ.length === 3 && enSetup.typ.every((t) => String(t.nameClamp) === '2' && t.nameWidth > 0 && t.descLines >= 3 && (t.overflow <= 2 || t.marked) && t.descFs >= 14);
  ok('Q10 英文卡面规格：卡名 2 行截断、效果 14px 且至少 3 行容量、长卡溢出仅内部滚动并带「可下滑」标记', typOk, JSON.stringify(enSetup.typ));
  await js("(function(){try{document.getElementById('shop').classList.remove('show');}catch(e){}})()");

  /* ============ 7. 运行期错误 ============ */
  const pageErrors = cdp.errors.slice(errorsBefore);
  ok('运行期零未捕获异常 / 零控制台错误', pageErrors.length === 0, pageErrors.slice(0, 4).join(' | '));

  await cdp.close(); cdp = null;
}

function A_hit(c) { return !!c && c.shown && c.rect.w >= 43.5 && c.rect.h >= 43.5; }

(async () => {
  const browser = findBrowser();
  if (!browser) { console.error('未找到 Chrome/Edge 可执行文件'); process.exit(1); }
  console.log('UI-V32-AUDIT 浏览器：' + browser);
  // 静态字体规格：woff2 ≤200KB，授权/说明文件齐全
  const fontOk = fs.existsSync(FONT_FILE) && fs.statSync(FONT_FILE).size <= 200 * 1024 && fs.existsSync(path.join(path.dirname(FONT_FILE), 'OFL.txt')) && fs.existsSync(path.join(path.dirname(FONT_FILE), 'SUBSET.md'));
  ok('字体资产：EmberOathSerif-700-subset.woff2 ≤200KB，OFL.txt / SUBSET.md 齐全', fontOk, 'size=' + (fs.existsSync(FONT_FILE) ? Math.round(fs.statSync(FONT_FILE).size / 1024) + 'KB' : 'missing'));
  /* ---------- 全局静态审计：Q3 / Q9 / Q10 / P1-01·09 / 动效与分层令牌 / 对比度 ---------- */
  viewportLabel = '全局静态';
  const htmlAll = fs.readFileSync(SRC, 'utf8');
  const cssDir = path.join(ROOT, 'src', 'ui');
  const tokCss = fs.readFileSync(path.join(cssDir, 'tokens.css'), 'utf8');
  const compCss = fs.readFileSync(path.join(cssDir, 'components.css'), 'utf8');
  const allUiCss = fs.readdirSync(cssDir).filter((f) => f.endsWith('.css')).map((f) => fs.readFileSync(path.join(cssDir, f), 'utf8')).join('\n');
  const vpMetaM = /<meta name="viewport" content="([^"]+)"/.exec(htmlAll);
  const vpMeta = vpMetaM ? vpMetaM[1] : '';
  ok('Q3 缩放：viewport 改为 maximum-scale=5（允许用户双指缩放，不再 user-scalable=no）', vpMeta.indexOf('maximum-scale=5') >= 0 && vpMeta.indexOf('user-scalable=no') < 0 && vpMeta.indexOf('viewport-fit=cover') >= 0, vpMeta);
  const durTokens = [...tokCss.matchAll(/--eo-(dur-[a-z-]+)\s*:/g)].map((m) => m[1]);
  const easeTokens = [...tokCss.matchAll(/--eo-(ease-[a-z-]+)\s*:/g)].map((m) => m[1]);
  const zTokens = [...tokCss.matchAll(/--eo-(z-[a-z-]+)\s*:/g)].map((m) => m[1]);
  ok('动效令牌：3 档时长（fast 120ms / base 180ms / slow 280ms）+ 3 条缓动（out / in-out / snap），操作反馈 ≤120ms', new Set(durTokens).size === 3 && new Set(easeTokens).size === 3 && /--eo-dur-fast\s*:\s*120ms/.test(tokCss), 'dur=' + durTokens.join(',') + ' ease=' + easeTokens.join(','));
  ok('分层令牌：8 个 --eo-z-* 层级（field/fx/card/hud/toolbar/overlay/modal/toast）数值互异', new Set(zTokens).size === 8, zTokens.join(','));
  ok('无障碍三模式：色盲配色（body.colorblind + 状态形状符号）/ 高对比（body.v26-hc）/ 减少动效（prefers-reduced-motion）样式均存在', /body\.colorblind\s+\.chip\.str::after/.test(allUiCss) && /body\.v26-hc\s*\{/.test(allUiCss) && /prefers-reduced-motion:\s*reduce/.test(allUiCss), 'cb=' + /body\.colorblind/.test(allUiCss) + ' hc=' + /body\.v26-hc/.test(allUiCss) + ' rm=' + /prefers-reduced-motion/.test(allUiCss));
  ok('Q10 英文卡面规格 CSS：卡名 2 行截断（-webkit-line-clamp:2）、效果 max(14px,.66em)', /\.card \.name\s*\{[\s\S]*?-webkit-line-clamp:\s*2/.test(compCss) && /\.card \.desc\s*\{[\s\S]*?font-size:\s*max\(14px,\s*\.66em\)/.test(compCss), 'nameClamp2=' + /\.card \.name\s*\{[\s\S]*?-webkit-line-clamp:\s*2/.test(compCss) + ' desc14=' + /\.card \.desc\s*\{[\s\S]*?font-size:\s*max\(14px,\s*\.66em\)/.test(compCss));
  const rootBlock = (/:root\s*\{([\s\S]*?)\n\}/.exec(tokCss) || ['', ''])[1];
  const frostBlock = (/body\[data-theme="frost"\]\s*\{([\s\S]*?)\}/.exec(tokCss) || ['', ''])[1];
  const emberBlock = (/body\[data-theme="emberdusk"\]\s*\{([\s\S]*?)\}/.exec(tokCss) || ['', ''])[1];
  const varOf = (block, name) => { const m = new RegExp('--eo-' + name + '\\s*:\\s*([^;]+);').exec(block); return m ? m[1].trim() : ''; };
  const hexLum = (hex) => {
    const h = hex.replace('#', ''); const v = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
    const rgb = [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16) / 255).map((c) => c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  };
  const ratio = (a, b) => { const la = hexLum(a), lb = hexLum(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); };
  const themeBlocks = [['gothic', rootBlock], ['frost', frostBlock], ['emberdusk', emberBlock]];
  const contrastRows = themeBlocks.map(([name, b]) => {
    const bg = varOf(b, 'surface-solid'), t1 = varOf(b, 'text-1'), t2 = varOf(b, 'text-2'), g2 = varOf(b, 'gold-2');
    return { name: name, t1: +ratio(t1, bg).toFixed(2), t2: +ratio(t2, bg).toFixed(2), g2: +ratio(g2, bg).toFixed(2) };
  });
  ok('三主题令牌同步：gothic / frost / emberdusk 均覆盖新精修令牌，正文与次级文字对比度 ≥4.5:1', themeBlocks.every(([, b]) => /#/.test(varOf(b, 'gold-2')) && /#/.test(varOf(b, 'text-1'))) && contrastRows.every((r) => r.t1 >= 4.5 && r.t2 >= 4.5), JSON.stringify(contrastRows));
  try {
    for (const vp of VIEWPORTS) {
      if (SPECIAL_ONLY) break;
      if (ONLY_PROFILE && String(vp.w) !== ONLY_PROFILE) continue;
      console.log('\n— 视口 ' + vp.w + '×' + vp.h + ' —');
      await runViewport(browser, vp);
      const fresh = results.filter((r) => r.vp === vp.w + '×' + vp.h);
      fresh.forEach((r) => console.log('  ' + (r.pass ? '✔' : '✘') + ' [' + vp.tag + '] ' + r.name + (r.pass ? '' : '  [' + r.detail + ']')));
    }
    /* ---------- 特殊视口 / 浏览器缩放压测：768×1024 平板竖屏、21:9 超宽、150% 浏览器缩放等效 1067×600 ---------- */
    const SPECIALS = [
      { w: 768, h: 1024, label: '768×1024', portrait: true, scale: false },
      { w: 2560, h: 1080, label: '2560×1080 (21:9)', portrait: false, scale: false },
      { w: 1067, h: 600, label: '1067×600 (1600×900@150%)', portrait: false, scale: true }
    ];
    for (const sp of SPECIALS) {
      viewportLabel = sp.label;
      cdp = await launch(browser, sp.w, sp.h);
      const err0 = cdp.errors.length;
      await cdp.send('Page.navigate', { url: URL_FILE + '?a32s=' + Date.now() }, cdp.sid);
      await waitFor("document.readyState==='complete' && !!window.__battle && !!document.getElementById('titleStart')", 12000);
      await sleep(400);
      await js("try{localStorage.clear()}catch(e){}");
      await cdp.send('Page.reload', {}, cdp.sid);
      await waitFor("document.readyState==='complete' && !!window.__battle && !!document.getElementById('titleStart')", 12000);
      await sleep(700);
      await waitFor("!!document.getElementById('v30Notice')", 3000);
      await js("(function(){ if(window.V30&&V30.setSettings) V30.setSettings({textSpeed:'instant'}); if(__battle.closeTutorial) __battle.closeTutorial(true); var ok=document.getElementById('v30NoticeOk')||document.getElementById('v30NoticeClose'); if(ok) ok.click(); })()");
      await sleep(400);
      await js(HELPERS);
      const t = await js(String.raw`(function(){
        var A = window.__A32;
        var portrait = document.body.classList.contains('portrait');
        var start = document.getElementById('titleStart');
        if (portrait) start.scrollIntoView({ block: 'center', behavior: 'instant' });
        var r = start.getBoundingClientRect();
        return { vw:innerWidth, vh:innerHeight, portrait:portrait,
          docOverflow:document.documentElement.scrollWidth-innerWidth, start:A.rect(start),
          hit:A.vis(start) && start.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) };
      })()`);
      ok('特殊视口启动：' + t.vw + '×' + t.vh + '，竖屏判定=' + t.portrait + '，标题无横向滚动且主按钮可点击', Math.abs(t.vw - sp.w) <= 2 && t.portrait === sp.portrait && t.docOverflow <= 1 && t.hit && t.start.l >= -1 && t.start.r <= sp.w + 1 && t.start.t >= -1 && t.start.b <= sp.h + 1, JSON.stringify(t));
      await js("startRun(12345,0,{charId:'knight',showTutorial:false})");
      await sleep(500);
      for (let i = 0; i < 36; i++) {
        const st = await js("(function(){var v=document.getElementById('v30StoryView'); if(!v) return 'closed'; var cs=getComputedStyle(v); if(cs.display==='none'||cs.visibility==='hidden'||v.getBoundingClientRect().width<10) return 'closed'; var ch=document.getElementById('v30StoryChoice'); if(ch && !ch.hidden){ var opt=ch.querySelector('button:not([disabled])'); if(opt){ opt.click(); return 'choice'; } return 'choice-locked'; } var sk=document.getElementById('v30StorySkip'); if(sk && !sk.hidden){ sk.click(); return 'skip'; } var nx=document.getElementById('v30StoryNext'); if(nx && !nx.hidden){ nx.click(); return 'next'; } return 'wait';})()");
        if (st === 'closed' || st === 'none') {
          if (await js("!!document.getElementById('mapView') && document.getElementById('mapView').classList.contains('show') && document.querySelectorAll('#mapView .map-node').length >= 17")) break;
        }
        await sleep(280);
      }
      await sleep(350);
      if (await js("!!document.getElementById('tutorial') && document.getElementById('tutorial').classList.contains('show')")) {
        await js("(function(){var s=document.getElementById('tutSkip'); if(s) s.click(); else if(window.__battle.closeTutorial) __battle.closeTutorial(true);})()");
        await sleep(200);
      }
      const mapChk = await js(String.raw`(function(){var A=window.__A32; var nodes=A.qa('#mapView .map-node'); var m=document.getElementById('mapView'); return { shown:!!(m&&m.classList.contains('show')), nodes:nodes.length, docOverflow:document.documentElement.scrollWidth-innerWidth, deckBtn:!!document.getElementById('mapDeckBtn') };})()`);
      ok('特殊视口地图：节点完整渲染、无横向滚动、牌组入口存在', mapChk.shown && mapChk.nodes >= 17 && mapChk.docOverflow <= 1 && mapChk.deckBtn, JSON.stringify(mapChk));
      await js("(function(){var nodes=Array.prototype.slice.call(document.querySelectorAll('#mapView .map-node')); window.__sNode = nodes[0] ? nodes[0].id : '';})()");
      await js("(function(){var m=__battle.getMap().map; __battle.jumpToMapNode(m.rows[0][0].id);})()");
      for (let i = 0; i < 24; i++) {
        const hand = await js("document.querySelectorAll('#handArea .card').length");
        if (hand > 0) break;
        const st = await js("(function(){var v=document.getElementById('v30StoryView'); if(v && v.classList.contains('show')){var sk=document.getElementById('v30StorySkip'); if(sk){sk.click(); return 'skip';}} var t=document.getElementById('tutorial'); if(t&&t.classList.contains('show')){var ts=document.getElementById('tutSkip'); if(ts){ts.click(); return 'tut';}} return 'wait';})()");
        if (st === 'wait' && i > 12) await js("(function(){if(window.__battle&&__battle.closeTutorial)__battle.closeTutorial(true);})()");
        await sleep(300);
      }
      await sleep(450);
      const b = await js(String.raw`(function(){var A=window.__A32; var cards=A.qa('#handArea .card').map(A.rect); var end=A.rect(document.getElementById('endTurn')), en=A.rect(document.querySelector('.energy, #energyOrb, #energy')); var outCards=cards.filter(function(r){return r.l < -8 || r.r > innerWidth + 8 || r.t < -8 || r.b > innerHeight + 8;}).length; return { cards:cards.length, outCards:outCards, end:end, energy:en, endShown:A.vis(document.getElementById('endTurn')), docOverflow:document.documentElement.scrollWidth-innerWidth, docOverflowY:document.documentElement.scrollHeight-innerHeight };})()`);
      ok('特殊视口战斗：手牌完全落在视口内、结束回合可见、无横向滚动', b.cards > 0 && b.outCards === 0 && b.endShown && b.end && b.end.r <= sp.w + 1 && b.end.b <= sp.h + 1 && b.docOverflow <= 1, JSON.stringify(b));
      await js("(function(){if(__battle.openSettings) __battle.openSettings(); else {var s=document.getElementById('settingsBtn'); if(s) s.click();}})()");
      await sleep(260);
      const set1 = await js(String.raw`(function(){var A=window.__A32; var box=document.querySelector('#settings .settings-box'); var r=A.rect(box); var tabs=A.qa('#v31SetTabs .v31-set-tab').map(A.rect); return { shown:document.getElementById('settings').classList.contains('show'), r:r, tabs:tabs.length, tabOut:tabs.filter(function(x){return x.r > innerWidth+1 || x.l < -1;}).length, docOverflow:document.documentElement.scrollWidth-innerWidth };})()`);
      ok('特殊视口设置面板：弹层完整落在视口内、四页签不溢出', set1.shown && set1.r && set1.r.l >= -1 && set1.r.r <= sp.w + 1 && set1.r.t >= -1 && set1.r.b <= sp.h + 1 && set1.tabs === 4 && set1.tabOut === 0 && set1.docOverflow <= 1, JSON.stringify(set1));
      if (sp.scale) {
        await js("__battle.setUiScale(1.15)"); await sleep(260);
        const set2 = await js(String.raw`(function(){var A=window.__A32; var box=document.querySelector('#settings .settings-box'); var r=A.rect(box); var tabs=A.qa('#v31SetTabs .v31-set-tab').map(A.rect); return { zoom:document.body.style.zoom, scale:__battle.getUiScale(), r:r, tabOut:tabs.filter(function(x){return x.r > innerWidth+1 || x.l < -1;}).length, docOverflow:document.documentElement.scrollWidth-innerWidth };})()`);
        ok('界面缩放 1.15（≈浏览器 115% 叠加 150% 缩放）：设置面板仍落在视口内、无横向滚动', set2.scale === 1.15 && set2.r && set2.r.l >= -1 && set2.r.r <= sp.w + 1 && set2.r.b <= sp.h + 1 && set2.tabOut === 0 && set2.docOverflow <= 1, JSON.stringify(set2));
        await js("__battle.setUiScale(1)"); await sleep(120);
      }
      await js("(function(){var c=document.getElementById('settingsClose'); if(c) c.click();})()");
      const sErr = cdp.errors.slice(err0);
      ok('特殊视口运行期零未捕获异常 / 零控制台错误', sErr.length === 0, sErr.slice(0, 3).join(' | '));
      await cdp.close(); cdp = null;
    }
  } catch (e) {
    ok('审计脚本异常', false, (e && e.stack) ? e.stack : String(e));
  } finally {
    if (cdp) { try { await cdp.close(); } catch (e) { /* 忽略 */ } cdp = null; }
  }
  const passed = results.filter((r) => r.pass).length, failed = results.length - passed;
  console.log('\nUI-V32-AUDIT: ' + passed + ' passed, ' + failed + ' failed, ' + results.length + ' total');
  if (SHOT_DIR) console.log('预览图输出目录：' + SHOT_DIR);
  if (failed) {
    console.log('失败明细：');
    results.filter((r) => !r.pass).forEach((r) => console.log('  ✘ [' + r.vp + '] ' + r.name + ' :: ' + r.detail));
  }
  process.exit(failed ? 1 : 0);
})();

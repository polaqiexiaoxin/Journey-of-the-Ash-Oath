/**
 * 卡牌战斗 · v2.1 PWA 抽检（本地 http 静态服务 + 无头 Chrome CDP）
 * 检查：SW 注册/安装、v2.1 预缓存清单（含拆分后的 flow 与 theme-v21.css）、manifest.shortcuts、离线刷新可启动。
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');
const ROOT = path.resolve(__dirname, '..');

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8' };
function findBrowser() {
  const list = [process.env.CHROME_PATH, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean);
  return list.find((p) => fs.existsSync(p)) || null;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function startServer() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      let rel = decodeURIComponent((req.url || '/').split('?')[0]);
      if (rel === '/') rel = '/index.html';
      const fp = path.join(ROOT, rel);
      if (!fp.startsWith(ROOT) || !fs.existsSync(fp) || !fs.statSync(fp).isFile()) { res.writeHead(404); res.end('404'); return; }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(fp).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
      fs.createReadStream(fp).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port }));
  });
}
class CDP {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map(); this.errors = [];
    ws.addEventListener('message', (ev) => {
      let m; try { m = JSON.parse(String(ev.data)); } catch (e) { return; }
      if (m.id && this.pending.has(m.id)) { const p = this.pending.get(m.id); this.pending.delete(m.id); m.error ? p.reject(new Error(m.error.message || 'CDP error')) : p.resolve(m.result); }
      else if (m.method === 'Runtime.exceptionThrown') { const d = m.params.exceptionDetails || {}; this.errors.push(d.exception && (d.exception.description || d.exception.value) || d.text || 'exception'); }
    });
  }
  send(method, params, sid) {
    const id = ++this.id; return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject }); const p = { id, method, params: params || {} }; if (sid) p.sessionId = sid;
      try { this.ws.send(JSON.stringify(p)); } catch (e) { this.pending.delete(id); reject(e); }
    });
  }
}
async function evalJs(cdp, sid, expr) {
  const r = await cdp.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }, sid);
  if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text || 'evaluate error');
  return r.result ? r.result.value : undefined;
}
async function main() {
  const browser = findBrowser(); if (!browser) { console.error('未找到 Chrome / Edge'); process.exit(2); }
  const results = []; const ok = (name, pass, detail) => { results.push({ name, pass: !!pass, detail: detail === undefined ? '' : String(detail) }); };
  const { srv, port } = await startServer();
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'card-pwa-v21-'));
  const proc = spawn(browser, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--mute-audio', '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
  let cdp = null;
  try {
    const portFile = path.join(profile, 'DevToolsActivePort'); let dport = 0, wsPath = '';
    for (let i = 0; i < 160; i++) {
      if (fs.existsSync(portFile)) { try { const l = fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/); if (l[0] && l[1]) { dport = parseInt(l[0], 10); wsPath = l[1]; break; } } catch (e) { /* Chrome 仍在写端口文件 */ } }
      await sleep(50);
    }
    if (!dport) throw new Error('Chrome 未启动调试端口');
    const ws = new WebSocket('ws://127.0.0.1:' + dport + wsPath);
    await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', () => rej(new Error('WebSocket 连接失败'))); });
    cdp = new CDP(ws);
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId: sid } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    await cdp.send('Page.enable', {}, sid); await cdp.send('Runtime.enable', {}, sid); await cdp.send('Network.enable', {}, sid);
    const base = 'http://127.0.0.1:' + port + '/index.html';
    await cdp.send('Page.navigate', { url: base }, sid);
    await sleep(1800);
    const ready = await evalJs(cdp, sid, `(async function(){ try { var r=await Promise.race([navigator.serviceWorker.ready.then(function(){return true;}), new Promise(function(res){setTimeout(function(){res(false);},5000);})]); return r; } catch(e){ return false; } })()`);
    ok('http 下 Service Worker 注册并 ready', ready === true, ready);
    await sleep(1200);
    const cacheName = 'cb-shell-v3.5';
    const cacheInfo = await evalJs(cdp, sid, `(async function(){ try { var names=await caches.keys(); var c=await caches.open(${JSON.stringify(cacheName)}); var reqs=await c.keys(); var urls=reqs.map(function(r){return new URL(r.url).pathname;}); return {names:names, count:urls.length, urls:urls.sort()}; } catch(e){ return {err:String(e)}; } })()`);
    const want = ['./index.html', './manifest.webmanifest', './src/core/v30-data.js', './src/core/rules.js', './src/core/save.js', './src/audio/audio.js', './src/ui/render.js', './src/ui/theme.css', './src/ui/theme-v21.css', './src/ui/theme-v22.css', './src/ui/theme-v23.css', './src/ui/theme-v24.css', './src/ui/theme-v25.css', './src/ui/theme-v26.css', './src/ui/theme-v27.css', './src/ui/theme-v30.css', './src/ui/v24.js', './src/ui/v25.js', './src/ui/v26.js', './src/ui/v27.js', './src/ui/v30.js', './src/ui/v30-story.js', './src/ui/fx.js', './src/ui/i18n.js', './src/ui/input.js', './src/flow/meta.js', './src/flow/battle.js', './assets/story/prologue_gate.webp', './assets/story/prologue_wanderer.webp', './assets/story/prologue_throne.webp', './assets/icon-192.png', './assets/icon-512.png'];
    want.push('./src/ui/battle-altar.css', './src/ui/battle-hud.css', './src/ui/battle-cards.css', './src/ui/battle-skill-fx.css', './src/ui/fx-ember-missile.js', './src/ui/fx-skills.js', './assets/fx/skill-fx-blood.webp', './assets/fx/skill-fx-arcane.webp');
    const gotSet = new Set((cacheInfo && cacheInfo.urls) || []);
    const missing = want.filter((w) => !gotSet.has('/' + w.replace(/^\.\//, '')) && !gotSet.has(w));
    const assetRoot = path.join(ROOT, 'assets');
    const allAssets = [];
    (function walk(dir) {
      for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        const fp = path.join(dir, ent.name);
        if (ent.isDirectory()) walk(fp);
        else if (/\.(png|jpg|jpeg|webp|svg)$/i.test(ent.name)) allAssets.push('/assets/' + path.relative(assetRoot, fp).replace(/\\/g, '/'));
      }
    })(assetRoot);
    const missingAssets = allAssets.filter((u) => !gotSet.has(u));
    ok('缓存 ' + cacheName + ' 包含全部核心壳与 ' + allAssets.length + ' 张美术资源', cacheInfo && cacheInfo.names && cacheInfo.names.includes(cacheName) && missing.length === 0 && missingAssets.length === 0 && cacheInfo.count >= 120,
      JSON.stringify({ count: cacheInfo && cacheInfo.count, missing, missingAssets: missingAssets.slice(0, 10), assetTotal: allAssets.length }));
    const man = await evalJs(cdp, sid, `(async function(){ var r=await fetch('./manifest.webmanifest'); var j=await r.json(); var ic=Array.isArray(j.shortcuts)?j.shortcuts:[]; return {ok:r.ok, name:j.name, short:j.short_name, start:j.start_url, display:j.display, icons:(j.icons||[]).length, shortcuts:ic.map(function(s){return {name:s.name,url:s.url};})}; })()`);
    ok('manifest 可访问且 shortcuts 抽检通过', man && man.ok && man.display === 'standalone' && man.icons >= 2 && man.shortcuts.length === 2 && man.shortcuts[0].url.indexOf('daily=1') >= 0 && man.shortcuts[1].url.indexOf('seed=1') >= 0, JSON.stringify(man));
    const shortcutPage = await evalJs(cdp, sid, `(async function(){ var r=await fetch('./index.html?daily=1'); return r.ok && (await r.text()).indexOf('titleScreen') >= 0; })()`);
    ok('shortcut 目标 ./index.html?daily=1 可返回壳页面', shortcutPage === true);
    const before = await evalJs(cdp, sid, `({battle:!!window.__battle, title:!!document.getElementById('titleScreen'), v22:Array.prototype.some.call(document.styleSheets,function(s){return String(s.href||'').indexOf('theme-v22.css')>=0;}), v23:Array.prototype.some.call(document.styleSheets,function(s){return String(s.href||'').indexOf('theme-v23.css')>=0;}), v24:Array.prototype.some.call(document.styleSheets,function(s){return String(s.href||'').indexOf('theme-v24.css')>=0;}) && !!window.V24, v25:Array.prototype.some.call(document.styleSheets,function(s){return String(s.href||'').indexOf('theme-v25.css')>=0;}) && !!window.V25, v26:Array.prototype.some.call(document.styleSheets,function(s){return String(s.href||'').indexOf('theme-v26.css')>=0;}) && !!window.V26, v27:Array.prototype.some.call(document.styleSheets,function(s){return String(s.href||'').indexOf('theme-v27.css')>=0;}) && !!window.V27, v30:Array.prototype.some.call(document.styleSheets,function(s){return String(s.href||'').indexOf('theme-v30.css')>=0;}) && !!window.V30 && !!window.V30_DATA && !!window.V30Story})`);
    ok('联网首屏已加载 v3.0 前端（含 theme-v30.css / V30 / V30_DATA / V30Story）', before && before.battle && before.title && before.v22 && before.v23 && before.v24 && before.v25 && before.v26 && before.v27 && before.v30, JSON.stringify(before));
    await cdp.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 }, sid);
    await cdp.send('Page.reload', { ignoreCache: true }, sid);
    await sleep(1800);
    const off = await evalJs(cdp, sid, `({battle:!!window.__battle, title:!!document.getElementById('titleScreen'), titleShow:!!(document.getElementById('titleScreen')&&document.getElementById('titleScreen').classList.contains('show')), v22:Array.prototype.some.call(document.styleSheets,function(s){return String(s.href||'').indexOf('theme-v22.css')>=0;}), v23:Array.prototype.some.call(document.styleSheets,function(s){return String(s.href||'').indexOf('theme-v23.css')>=0;}), v24:Array.prototype.some.call(document.styleSheets,function(s){return String(s.href||'').indexOf('theme-v24.css')>=0;}) && !!window.V24, v25:Array.prototype.some.call(document.styleSheets,function(s){return String(s.href||'').indexOf('theme-v25.css')>=0;}) && !!window.V25, v26:Array.prototype.some.call(document.styleSheets,function(s){return String(s.href||'').indexOf('theme-v26.css')>=0;}) && !!window.V26, v27:Array.prototype.some.call(document.styleSheets,function(s){return String(s.href||'').indexOf('theme-v27.css')>=0;}) && !!window.V27, v30:Array.prototype.some.call(document.styleSheets,function(s){return String(s.href||'').indexOf('theme-v30.css')>=0;}) && !!window.V30 && !!window.V30_DATA && !!window.V30Story, bodyAnim:document.body.dataset.anim||''})`);
    ok('离线刷新仍可启动完整游戏（缓存命中 index / flow / theme-v22 … theme-v27 / theme-v30 / V30）', off && off.battle && off.title && off.v22 && off.v23 && off.v24 && off.v25 && off.v26 && off.v27 && off.v30, JSON.stringify(off));
    const imgs = await evalJs(cdp, sid, `(async function(){
      var srcs=['assets/bg_hall.jpg','assets/knight.png','assets/demon.png','assets/cards/huobi.webp','assets/cards/tiebi.webp','assets/enemies/hound.png','assets/fx/ember-missile-impact.webp','assets/fx/ember-missile-impact-512.webp','assets/fx/ember-missile-charge-512.webp','assets/fx/ember-missile-projectile-512.webp','assets/fx/ember-missile-residual-512.webp'];
      var out=[];
      for (var i=0;i<srcs.length;i++){
        var s=srcs[i];
        out.push(await new Promise(function(res){
          var im=new Image();
        im.onload=function(){res({src:s,ok:im.naturalWidth>0,w:im.naturalWidth,h:im.naturalHeight});};
          im.onerror=function(){res({src:s,ok:false});};
          im.src=s;
        }));
      }
      return out;
    })()`);
    const badImgs = (imgs || []).filter((x) => !x.ok);
    const sizes = { impact: [2560, 2560], charge: [2048, 1536], projectile: [2048, 2048], residual: [2048, 2048] };
    const ember = Object.entries(sizes).every(([stage, [w, h]]) =>
      (imgs || []).some(img => img.src === 'assets/fx/ember-missile-' + stage + '-512.webp' && img.w === w && img.h === h));
    ok('离线刷新后立绘 / 卡面 / 背景图 / 余烬飞弹序列帧全部命中缓存', imgs && imgs.length === 11 && badImgs.length === 0 && ember, JSON.stringify({ total: imgs && imgs.length, bad: badImgs, ember }));
    const baseUrl = 'http://127.0.0.1:' + port + '/index.html';
    await cdp.send('Page.navigate', { url: new URL('.',baseUrl).href }, sid);
    await sleep(1500);
    const rootOffline = await evalJs(cdp, sid, '!!window.__battle && !!document.getElementById("titleScreen")');
    ok('离线访问根路径仍从预缓存 index.html 启动', rootOffline === true);
    await cdp.send('Page.navigate', { url: baseUrl + '?daily=1' }, sid);
    await sleep(1500);
    const daily = await evalJs(cdp, sid, `({title:!!document.getElementById('titleScreen'), dailyOn:!!(document.getElementById('titleScreen')&&document.getElementById('titleScreen').classList.contains('daily-on')), battle:!!window.__battle})`);
    ok('离线打开 ?daily=1 快捷方式进入每日挑战模式', daily && daily.title && daily.battle && daily.dailyOn, JSON.stringify(daily));
    await cdp.send('Page.navigate', { url: baseUrl + '?seed=1' }, sid);
    await sleep(1500);
    const seed = await evalJs(cdp, sid, `({title:!!document.getElementById('titleScreen'), seedOpen:!!(document.getElementById('seedView')&&document.getElementById('seedView').classList.contains('show'))})`);
    ok('离线打开 ?seed=1 快捷方式弹出自定义种子框', seed && seed.title && seed.seedOpen, JSON.stringify(seed));
    ok('PWA 抽检零运行期报错', cdp.errors.length === 0, cdp.errors.join(' | '));
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }, sid);
  } catch (e) { ok('PWA 抽检执行', false, String(e && e.stack || e)); }
  try { if (cdp) await cdp.send('Browser.close'); } catch (e) {}
  try { proc.kill(); } catch (e) {}
  await sleep(200); try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
  try { srv.close(); } catch (e) {}
  let pass = 0, fail = 0;
  results.forEach((r) => { if (r.pass) { pass++; console.log('  \u2714 ' + r.name); } else { fail++; console.log('  \u2718 ' + r.name + ' [' + r.detail + ']'); } });
  console.log('\nPWA-V21: ' + pass + ' passed, ' + fail + ' failed, ' + results.length + ' total');
  process.exit(fail ? 1 : 0);
}
main();

/**
 * 烬誓之旅 · v3.2 三主题同步预览（无头 Chrome · CDP）
 * 输出：../预览图/v3.2预览图/02_主题同步/
 * 每主题 4 张：标题 / 地图（节点提示卡）/ 战斗 / 商店
 * 用法：node tests/preview-v32-themes.js
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'index.html');
const URL_FILE = 'file:///' + encodeURI(SRC.replace(/\\/g, '/'));
const OUT = path.resolve(ROOT, '..', '预览图', 'v3.2预览图', '02_主题同步');
fs.mkdirSync(OUT, { recursive: true });

function findBrowser() {
  const list = [process.env.CHROME_PATH, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(Boolean);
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

(async () => {
  const browser = findBrowser();
  if (!browser) { console.error('未找到 Chrome/Edge'); process.exit(1); }
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'v32-themes-'));
  const proc = spawn(browser, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--mute-audio',
    '--autoplay-policy=no-user-gesture-required', '--allow-file-access-from-files', '--force-device-scale-factor=1',
    '--window-size=1600,900', '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
  const portFile = path.join(profile, 'DevToolsActivePort');
  let port = 0, wsPath = '';
  for (let i = 0; i < 200; i++) {
    if (fs.existsSync(portFile)) {
      try {
        const lines = fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
        if (lines[0] && lines[1]) { port = parseInt(lines[0], 10); wsPath = lines[1]; break; }
      } catch (e) { /* 等待 */ }
    }
    await sleep(50);
  }
  if (!port) { console.error('Chrome 调试端口未就绪'); process.exit(1); }
  const ws = new WebSocket('ws://127.0.0.1:' + port + wsPath);
  await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', () => rej(new Error('CDP 连接失败'))); });
  const cdp = new CDP(ws);
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  cdp.sid = sessionId;
  await cdp.send('Page.enable', {}, sessionId);
  await cdp.send('Runtime.enable', {}, sessionId);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId);
  const js = async (expr) => {
    const r = await cdp.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }, sessionId);
    if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text || 'eval error');
    return r.result ? r.result.value : undefined;
  };
  const waitFor = async (expr, timeout) => {
    const end = Date.now() + (timeout || 10000);
    while (Date.now() < end) { try { if (await js(expr)) return true; } catch (e) { /* 切换中 */ } await sleep(80); }
    return false;
  };
  const shot = async (name) => {
    const r = await cdp.send('Page.captureScreenshot', { format: 'png' }, sessionId);
    fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(r.data, 'base64'));
  };
  const done = [];
  try {
    await cdp.send('Page.navigate', { url: URL_FILE + '?themes=' + Date.now() }, sessionId);
    await waitFor("document.readyState==='complete' && !!window.__battle && !!document.getElementById('titleStart')", 12000);
    await sleep(500);
    await js("try{localStorage.clear()}catch(e){}");
    await cdp.send('Page.reload', {}, sessionId);
    await waitFor("document.readyState==='complete' && !!window.__battle && !!document.getElementById('titleStart')", 12000);
    await sleep(800);
    await waitFor("!!document.getElementById('v30Notice')", 3000);
    await js("(function(){ if(window.V30&&V30.setSettings) V30.setSettings({textSpeed:'instant'}); if(__battle.closeTutorial) __battle.closeTutorial(true); var ok=document.getElementById('v30NoticeOk')||document.getElementById('v30NoticeClose'); if(ok) ok.click(); })()");
    await sleep(500);

    const advance = async (cond, max) => {
      for (let i = 0; i < (max || 60); i++) {
        if (await js(cond)) return true;
        await js("(function(){var v=document.getElementById('v30StoryView'); if(v && v.classList.contains('show') && v.getBoundingClientRect().width>10){var ch=document.getElementById('v30StoryChoice'); if(ch && !ch.hidden){var opt=ch.querySelector('button:not([disabled])'); if(opt){opt.click(); return;}} var sk=document.getElementById('v30StorySkip'); if(sk && !sk.hidden){sk.click(); return;} var nx=document.getElementById('v30StoryNext'); if(nx && !nx.hidden){nx.click(); return;}} var t=document.getElementById('tutorial'); if(t && t.classList.contains('show')){var ts=document.getElementById('tutSkip'); if(ts){ts.click();}}} )()");
        await sleep(260);
      }
      return false;
    };
    await js("(function(){ if(window.V30&&V30.setSettings) V30.setSettings({textSpeed:'instant'}); })()");
    const themes = ['gothic', 'frost', 'emberdusk'];
    for (const th of themes) {
      /* 每主题干净重载，避免上一轮战斗/素材状态残留 */
      await cdp.send('Page.reload', {}, sessionId);
      await waitFor("document.readyState==='complete' && !!window.__battle && !!document.getElementById('titleStart')", 12000);
      await sleep(750);
      await waitFor("!!document.getElementById('v30Notice')", 3000);
      await js("(function(){ if(window.V30&&V30.setSettings) V30.setSettings({textSpeed:'instant'}); if(__battle.closeTutorial) __battle.closeTutorial(true); var ok=document.getElementById('v30NoticeOk')||document.getElementById('v30NoticeClose'); if(ok) ok.click(); var sd=document.getElementById('saveDiscard'); if(sd && sd.offsetParent!==null) sd.click(); })()");
      await sleep(500);
      /* 1. 标题 */
      await js("(function(){ if(window.V26&&V26.applyTheme) V26.applyTheme('" + th + "',{instant:true,sound:false}); })()");
      await sleep(500);
      await shot(th + '_01_title-1600');
      /* 2. 地图 + 节点提示 */
      await js("(function(){ startRun(12345,0,{charId:'knight',showTutorial:false}); })()");
      await sleep(450);
      await advance("!!(document.getElementById('mapView') && document.getElementById('mapView').classList.contains('show') && document.querySelectorAll('#mapView .map-node').length >= 17)", 60);
      await sleep(300);
      await js("(function(){var nodes=Array.prototype.slice.call(document.querySelectorAll('#mapView .map-node')); var n=nodes.filter(function(x){return x.classList.contains('avail');})[0]||nodes[0]; if(n){var r=n.getBoundingClientRect(); document.dispatchEvent(new PointerEvent('pointermove',{clientX:r.left+r.width/2,clientY:r.top+r.height/2,bubbles:true}));}})()");
      await sleep(220);
      await shot(th + '_02_map-1600');
      await js("(function(){try{document.dispatchEvent(new PointerEvent('pointermove',{clientX:1,clientY:1,bubbles:true}));}catch(e){}})()");
      /* 3. 战斗 */
      await js("(function(){var m=__battle.getMap().map; __battle.jumpToMapNode(m.rows[0][0].id);})()");
      await advance("document.querySelectorAll('#handArea .card').length > 0", 60);
      await sleep(500);
      await js("(function(){ try{__battle.setAnim&&__battle.setAnim('off');}catch(e){} })()");
      await sleep(350);
      await shot(th + '_03_battle-1600');
      /* 4. 商店 */
      await js(String.raw`(function(){
        var ids = Object.keys(BattleRules.CARDS).filter(function(k){var c=BattleRules.CARDS[k]; return !c.token && !c.curse;});
        var relicId = Object.keys(BattleRules.RELICS)[0];
        var shop = { cards:[{id:ids[0],price:30,sold:false},{id:ids[9],price:35,sold:false},{id:ids[20],price:60,sold:false}], relic:{id:relicId,price:55,sold:false}, removePrice:25, removed:false };
        BattleUI.renderShop(shop, { gold: 88, deck:[{id:ids[0]}], hp:70, maxHp:78 });
        document.getElementById('shop').classList.add('show');
      })()`);
      await sleep(450);
      await shot(th + '_04_shop-1600');
      done.push(th);
      await js("(function(){try{document.getElementById('shop').classList.remove('show');}catch(e){}})()");
      await sleep(100);
    }
  } catch (e) {
    console.error('主题预览脚本异常：' + (e && e.stack ? e.stack : e));
    process.exitCode = 1;
  } finally {
    const files = fs.existsSync(OUT) ? fs.readdirSync(OUT).filter((f) => f.endsWith('.png')).sort() : [];
    console.log('V32-THEMES: themes=' + done.join(',') + ' files=' + files.length + ' errors=' + cdp.errors.length);
    if (cdp.errors.length) console.log('errors: ' + cdp.errors.slice(0, 3).join(' | '));
    try { await cdp.send('Browser.close'); } catch (e) { /* 忽略 */ }
    try { ws.close(); } catch (e) { /* 忽略 */ }
    try { proc.kill(); } catch (e) { /* 忽略 */ }
    await sleep(120);
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) { /* 忽略 */ }
    if (done.length !== 3 || cdp.errors.length || fs.readdirSync(OUT).filter((f) => f.endsWith('.png')).length < 12) process.exitCode = 1;
  }
})();
/**
 * 烬誓之旅 · v3.4.0 人工测试补丁 BUG-18/19 定向 E2E（真实无头 Chrome · CDP）
 * 覆盖：
 *  - BUG-18：结束后回合按钮 ::before 内框不再被旧版 width:42% 截断，四边贴合、左右对称（1600×900 / 1366×768）
 *  - BUG-19：对阵标题进入战斗显示，停留 1.2 秒后淡出；同场后续重绘不复活；新战斗重新显示
 * 用法：npm run test:e2e:v34
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const URL_FILE = 'file:///' + encodeURI(path.join(ROOT, 'index.html').replace(/\\/g, '/'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function findBrowser() {
  const list = [process.env.CHROME_PATH, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean);
  return list.find((p) => fs.existsSync(p)) || null;
}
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
        const e = msg.params.entry || {}; const txt = String(e.text || ''); const url = String(e.url || '');
        if (e.level === 'error' && txt.indexOf('manifest') < 0 && !/favicon|manifest|\.map(\?|$)/.test(url)) this.errors.push(txt + (url ? ' @' + url : ''));
      }
    });
  }
  send(method, params, sessionId) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      const payload = { id, method, params: params || {} };
      if (sessionId) payload.sessionId = sessionId;
      this.ws.send(JSON.stringify(payload));
    });
  }
}
async function launch(browser) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'card-e2e-v34-'));
  const proc = spawn(browser, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--mute-audio', '--allow-file-access-from-files',
    '--force-device-scale-factor=1', '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
  const portFile = path.join(profile, 'DevToolsActivePort');
  let port = 0, wsPath = '';
  for (let i = 0; i < 160; i++) {
    if (fs.existsSync(portFile)) { try { const l = fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/); if (l[0] && l[1]) { port = parseInt(l[0], 10); wsPath = l[1]; break; } } catch (e) {} }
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
  cdp.close = async () => { try { await cdp.send('Browser.close'); } catch (e) {} try { ws.close(); } catch (e) {} try { proc.kill(); } catch (e) {} await sleep(150); try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {} };
  return cdp;
}
async function evalJS(cdp, expression) {
  const r = await cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, cdp.sid);
  if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text || 'eval error');
  return r.result ? r.result.value : undefined;
}
async function waitReady(cdp) {
  for (let i = 0; i < 120; i++) {
    try { if (await evalJS(cdp, "document.readyState==='complete' && !!window.__battle && !!window.V30 && !!document.getElementById('titleScreen')")) return; } catch (e) {}
    await sleep(50);
  }
  throw new Error('页面启动超时');
}
async function resetPage(cdp, w, h) {
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }, cdp.sid);
  cdp.errors = [];
  await cdp.send('Page.navigate', { url: URL_FILE + '?skipNotice=1&t=' + Date.now() }, cdp.sid);
  await waitReady(cdp);
  await evalJS(cdp, "try{localStorage.clear()}catch(e){}");
  await cdp.send('Page.reload', {}, cdp.sid);
  await waitReady(cdp);
  await sleep(180);
  await evalJS(cdp, `(function(){
    var b = window.__battle;
    b.closeTutorial && b.closeTutorial(true);
    b.setAnim('fast');
    window.V30.applySettings({ lastSeenVersion: '3.2.0', textSpeed: 'instant' });
  })()`);
  await sleep(100);
}
const START_BATTLE = (enemy, seed) => `(function(){
  window.__battle.startBattle('${enemy}', ${seed});
  if (window.hideTitleScreen) window.hideTitleScreen();
  window.__battle.setAnim('fast');
  var tip = document.getElementById('v31Tip'); if (tip) tip.hidden = true;
})()`;
const END_FRAME_PROBE = `(function(){
  var el = document.getElementById('endTurn');
  var r = el.getBoundingClientRect(), b = getComputedStyle(el, '::before');
  return { btnW: r.width, btnH: r.height, w: parseFloat(b.width), h: parseFloat(b.height),
    left: b.left, right: b.right, top: b.top, bottom: b.bottom, border: b.borderTopWidth, pos: b.position };
})()`;
const VS_PROBE = `(function(){
  var el = document.getElementById('battleVsTitle');
  if (!el) return null;
  var cs = getComputedStyle(el);
  return { cls: el.className, display: cs.display, opacity: parseFloat(cs.opacity), visibility:document.visibilityState,
    anim:el.getAnimations().map(a => [a.playState, a.currentTime, a.effect.getTiming().duration]) };
})()`;

(async function main() {
  const browser = findBrowser();
  if (!browser) { console.error('未找到 Chrome / Edge，跳过 E2E'); process.exit(2); }
  const cdp = await launch(browser);
  const results = [];
  const ok = (name, pass, detail) => { results.push({ name, pass: !!pass, detail: detail === undefined ? '' : String(detail) }); console.log((pass ? 'ok  ' : 'FAIL') + ' - ' + name + (detail !== undefined && detail !== '' ? ' :: ' + detail : '')); };

  try {
    /* ================= A. BUG-18：结束回合内框完整 ================= */
    for (const [w, h] of [[1600, 900], [1366, 768]]) {
      await resetPage(cdp, w, h);
      await evalJS(cdp, START_BATTLE('hound', 12345));
      await sleep(420);
      const f = await evalJS(cdp, END_FRAME_PROBE);
      ok(`BUG-18 ${w}×${h} 内框宽度贴合按钮（不再 42% 截断）`,
        f && f.btnW >= 170 && f.w >= f.btnW - 24 && f.w <= f.btnW - 8 && f.h >= f.btnH - 24,
        JSON.stringify(f));
      ok(`BUG-18 ${w}×${h} 内框四边对称内缩 5px`,
        f && f.left === '5px' && f.right === '5px' && f.top === '5px' && f.bottom === '5px' && /1px/.test(f.border),
        JSON.stringify({ l: f.left, r: f.right, t: f.top, b: f.bottom, border: f.border }));
    }

    /* ================= B. BUG-19：VS 标题短暂显示 ================= */
    await resetPage(cdp, 1600, 900);
    await evalJS(cdp, START_BATTLE('hound', 12345));
    // 首次加载大立绘可能阻塞首帧。以实际动画完成为基准，而非从 CDP 发命令的时刻起算。
    const enter = await evalJS(cdp, `(async () => {
      const el = document.getElementById('battleVsTitle');
      const anim = el.getAnimations().find(a => a.effect.getKeyframes()[0].opacity === '0');
      if (!anim) return null;
      const ms = anim.effect.getTiming().duration;
      await Promise.race([anim.finished, new Promise(resolve => setTimeout(resolve, 1800))]);
      return { ms, done: anim.playState === 'finished' };
    })()`);
    ok('BUG-19 淡入动画运行 250ms 并完成', enter?.ms === 250 && enter.done, JSON.stringify(enter));
    const v0 = await evalJS(cdp, VS_PROBE);
    ok('BUG-19 进入战斗时显示对阵标题', v0 && /\bshow\b/.test(v0.cls) && v0.display === 'flex' && v0.opacity > 0.9, JSON.stringify(v0));
    await sleep(1000);
    const v1 = await evalJS(cdp, VS_PROBE);
    ok('BUG-19 淡入后 1 秒时仍显示（未提前消失）', v1 && /\bshow\b/.test(v1.cls) && !/\bleaving\b/.test(v1.cls) && v1.display === 'flex', JSON.stringify(v1));
    await sleep(365);
    const v2 = await evalJS(cdp, VS_PROBE);
    ok('BUG-19 停留 1.2 秒后进入淡出态', v2 && /\bleaving\b/.test(v2.cls) && v2.opacity < 0.98, JSON.stringify(v2));
    await sleep(650);
    const v3 = await evalJS(cdp, VS_PROBE);
    ok('BUG-19 淡出结束后彻底隐藏', v3 && !/\bshow\b/.test(v3.cls) && !/\bleaving\b/.test(v3.cls) && v3.display === 'none', JSON.stringify(v3));
    await evalJS(cdp, "document.getElementById('endTurn').click()");
    await sleep(900);
    const v4 = await evalJS(cdp, VS_PROBE);
    ok('BUG-19 同场战斗后续重绘不复现', v4 && !/\bshow\b/.test(v4.cls) && v4.display === 'none', JSON.stringify(v4));
    await evalJS(cdp, START_BATTLE('wraith', 54321));
    await sleep(420);
    const v5 = await evalJS(cdp, VS_PROBE);
    ok('BUG-19 进入下一场新战斗重新显示', v5 && /\bshow\b/.test(v5.cls) && v5.display === 'flex', JSON.stringify(v5));
    await sleep(1620);
    const v6 = await evalJS(cdp, VS_PROBE);
    ok('BUG-19 新战斗同样在 2 秒后隐藏', v6 && !/\bshow\b/.test(v6.cls) && v6.display === 'none', JSON.stringify(v6));

    ok('运行期零异常', cdp.errors.length === 0, cdp.errors.join(' | '));
  } catch (e) {
    ok('e2e 执行异常', false, String(e && e.stack || e));
  } finally {
    await cdp.close();
  }
  const fail = results.filter((r) => !r.pass).length;
  console.log('\nE2E-V34: ' + (results.length - fail) + ' passed, ' + fail + ' failed, ' + results.length + ' total');
  process.exit(fail ? 1 : 0);
})();

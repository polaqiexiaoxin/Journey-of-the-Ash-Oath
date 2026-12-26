/**
 * 烬誓之旅 · v3.3.1 人工测试 BUG-15/16/17 定向 E2E（真实无头 Chrome · CDP）
 * 覆盖：
 *  - BUG-15：开启剧情节拍（V30Story.runSequence 自动完成），第一幕首领「骸骨魔王·莫尔葛」击杀后
 *            正常播放战后追加段并弹出幕间三选一奖励（旧代码会停在 0 血 BOSS 画面）。
 *  - BUG-16：能量 3/3、1/3、0/3 时能量球 --e-fill 与 .zero 状态、背景/发光显著区分。
 *  - BUG-17：真实鼠标拖拽（1600×900 与 UI 缩放 1.15）卡牌按下不跳位、移动跟手、不飞出视口，
 *            非法落点回弹；轻点选中 / 再点取消选中保持可用。
 * 用法：npm run test:e2e:v331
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
        let desc = d.exception && (d.exception.description || d.exception.value) || d.text || 'exception';
        if (d.stackTrace && Array.isArray(d.stackTrace.callFrames)) {
          desc += ' @' + d.stackTrace.callFrames.slice(0, 4).map((f) => (f.functionName || '?') + ':' + (f.lineNumber + 1)).join(' < ');
        }
        this.errors.push(desc);
      } else if (msg.method === 'Log.entryAdded') {
        const e = msg.params.entry || {}; const txt = String(e.text || '');
        const url = String(e.url || '');
        if (e.level === 'error' && txt.indexOf('manifest') < 0 && !/favicon|manifest|\.map(\?|$)/.test(url)) this.errors.push((txt || 'console error') + (url ? ' @' + url : ''));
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
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'card-e2e-v331-'));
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
    try { if (await evalJS(cdp, "document.readyState==='complete' && !!window.__battle && !!window.V30 && !!window.V30Story && !!window.V31Story && !!document.getElementById('titleScreen')")) return; } catch (e) {}
    await sleep(50);
  }
  throw new Error('页面启动超时');
}
async function resetPage(cdp, w, h) {
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: w || 1600, height: h || 900, deviceScaleFactor: 1, mobile: false }, cdp.sid);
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
async function mouse(cdp, type, x, y) {
  await cdp.send('Input.dispatchMouseEvent', { type, x: Math.round(x), y: Math.round(y), button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 }, cdp.sid);
}
async function waitUntil(cdp, expr, timeoutMs) {
  const t0 = Date.now();
  while (Date.now() - t0 < (timeoutMs || 2000)) {
    try { if (await evalJS(cdp, expr)) return true; } catch (e) {}
    await sleep(60);
  }
  return false;
}

(async function main() {
  const browser = findBrowser();
  if (!browser) { console.error('未找到 Chrome / Edge，跳过 E2E'); process.exit(2); }
  const cdp = await launch(browser);
  const results = [];
  const ok = (name, pass, detail) => { results.push({ name, pass: !!pass, detail: detail === undefined ? '' : String(detail) }); console.log((pass ? 'ok  ' : 'FAIL') + ' - ' + name + (detail !== undefined && detail !== '' ? ' :: ' + detail : '')); };

  async function dragCardTest(label, zoom) {
    if (zoom && zoom !== 1) { await evalJS(cdp, `window.__battle.setUiScale(${zoom})`); await sleep(350); } else { await evalJS(cdp, 'window.__battle.setUiScale(1)'); await sleep(120); }
    const pick = await evalJS(cdp, `(function(){
      var b = window.__battle, R = window.BattleRules, s = b.getState();
      var idx = -1;
      for (var i = 0; i < s.hand.length; i++) {
        var d = R.CARDS[s.hand[i].id];
        if (d && d.target === 'enemy' && d.cost <= s.energy) { idx = i; break; }
      }
      if (idx < 0) return { err: 'no enemy-target card', hand: s.hand.map(function(h){return h.id;}), energy: s.energy };
      var el = document.querySelectorAll('#handArea .card')[idx];
      var r = el.getBoundingClientRect();
      var ha = document.getElementById('handArea').getBoundingClientRect();
      return { idx: idx, x: r.left + r.width / 2, y: r.top + r.height / 2, rect: { l:r.left, t:r.top, r:r.right, b:r.bottom, w:r.width, h:r.height }, ha: { t: ha.top, l: ha.left, h: ha.height }, vw: innerWidth, vh: innerHeight, handN: s.hand.length };
    })()`);
    if (!pick || pick.err) { ok(label + '：找到可拖动攻击牌', false, JSON.stringify(pick)); return; }
    await mouse(cdp, 'mouseMoved', pick.x, pick.y); await sleep(160);
    const hover = await evalJS(cdp, `(function(){
      var el = document.querySelectorAll('#handArea .card')[${pick.idx}], r = el.getBoundingClientRect();
      return { cx: r.left + r.width/2, cy: r.top + r.height/2, hover: el.classList.contains('hover') };
    })()`);
    await mouse(cdp, 'mousePressed', pick.x, pick.y); await sleep(80);
    const down = await evalJS(cdp, `(function(){
      var cards = document.querySelectorAll('#handArea .card'), idx = ${pick.idx};
      var el = cards[idx], r = el.getBoundingClientRect();
      return { dragging: el.classList.contains('dragging'), l:r.left, t:r.top, r:r.right, b:r.bottom, cx:r.left+r.width/2, cy:r.top+r.height/2, z: getComputedStyle(el).zIndex, zInst: el.style.zIndex };
    })()`);
    ok(label + '：按下拖拽不跳位（不叠加 handArea.top，仅保持悬停抬升态）', down && down.dragging && Math.abs(down.cy - hover.cy) < 6 && Math.abs(down.cx - hover.cx) < 4 && down.cy < pick.vh - 80,
      JSON.stringify({ hoverCy: Math.round(hover.cy), downCy: Math.round(down && down.cy), haTop: Math.round(pick.ha.t) }));

    const tx = pick.x - 140, ty = pick.y - 180;
    await mouse(cdp, 'mouseMoved', tx, ty); await sleep(60);
    const moved = await evalJS(cdp, `(function(){
      var cards = document.querySelectorAll('#handArea .card'), idx = ${pick.idx};
      var el = cards[idx], r = el.getBoundingClientRect();
      return { cx:r.left+r.width/2, cy:r.top+r.height/2, l:r.left, t:r.top, r:r.right, b:r.bottom, dragging: el.classList.contains('dragging') };
    })()`);
    ok(label + '：拖动跟手（卡牌中心位移≈指针位移，不飞出视口）',
      moved && moved.dragging && Math.abs((moved.cx - down.cx) - (tx - pick.x)) < 6 && Math.abs((moved.cy - down.cy) - (ty - pick.y)) < 6 &&
      moved.l > -2 && moved.t > -2 && moved.r < pick.vw + 2 && moved.b < pick.vh + 2,
      JSON.stringify({ dx: Math.round(moved.cx - down.cx), expDx: Math.round(tx - pick.x), dy: Math.round(moved.cy - down.cy), expDy: Math.round(ty - pick.y), rect: [Math.round(moved.l), Math.round(moved.t), Math.round(moved.r), Math.round(moved.b)] }));

    // 拖到右下角（非敌人区域）松手 → 非法落点回弹，手牌数量不变
    await mouse(cdp, 'mouseMoved', pick.vw - 40, pick.vh - 30); await sleep(60);
    await mouse(cdp, 'mouseReleased', pick.vw - 40, pick.vh - 30);
    await sleep(320);
    const after = await evalJS(cdp, `(function(){ var s=window.__battle.getState(); return { handN: s.hand.length, draggingN: document.querySelectorAll('#handArea .card.dragging').length, handEls: document.querySelectorAll('#handArea .card').length }; })()`);
    ok(label + '：非法落点松手回弹，手牌不丢失', after && after.handN === pick.handN && after.draggingN === 0 && after.handEls === pick.handN, JSON.stringify(after));

    // 拖到敌人立绘中心松手 → 正常出牌（验证拖拽落点判定仍走真实指针坐标）
    const pick2 = await evalJS(cdp, `(function(){
      var b = window.__battle, R = window.BattleRules, s = b.getState();
      var idx = -1;
      for (var i = 0; i < s.hand.length; i++) { var d = R.CARDS[s.hand[i].id]; if (d && d.target === 'enemy' && d.cost <= s.energy) { idx = i; break; } }
      if (idx < 0) return { err: 'no enemy-target card' };
      var el = document.querySelectorAll('#handArea .card')[idx], r = el.getBoundingClientRect();
      var en = document.getElementById('enemyActor').getBoundingClientRect();
      return { idx: idx, uid: s.hand[idx].id + ':' + s.hand[idx].uid, cost: R.CARDS[s.hand[idx].id].cost, energy: s.energy, x: r.left + r.width/2, y: r.top + r.height/2, ex: en.left + en.width/2, ey: en.top + en.height/2 };
    })()`);
    if (pick2 && !pick2.err) {
      await mouse(cdp, 'mouseMoved', pick2.x, pick2.y); await sleep(140);
      await mouse(cdp, 'mousePressed', pick2.x, pick2.y); await sleep(50);
      await mouse(cdp, 'mouseMoved', (pick2.x + pick2.ex) / 2, (pick2.y + pick2.ey) / 2); await sleep(40);
      await mouse(cdp, 'mouseMoved', pick2.ex, pick2.ey); await sleep(60);
      await mouse(cdp, 'mouseReleased', pick2.ex, pick2.ey);
      await sleep(850);
      const played = await evalJS(cdp, `(function(){ var s=window.__battle.getState(); return { hasUid: s.hand.some(function(h){return h.id + ':' + h.uid === ${JSON.stringify(pick2.uid)};}), energy: s.energy, overlays: document.querySelectorAll('.overlay.show').length }; })()`);
      ok(label + '：拖到敌人身上松手成功出牌（卡牌离手 / 能量扣除）', !played.hasUid && (pick2.cost === 0 || played.energy < pick2.energy), JSON.stringify({ uid: pick2.uid, cost: pick2.cost, beforeEnergy: pick2.energy, after: played }));
    } else {
      ok(label + '：拖到敌人身上松手成功出牌', false, JSON.stringify(pick2));
    }
  }

  try {
    /* ================= A. BUG-15 第一幕首领战后不卡死 ================= */
    await resetPage(cdp, 1600, 900);
    const bossInfo = await evalJS(cdp, `(function(){
      var b = window.__battle;
      // 让 V30Story 序列自动完成，专注验证战后 playAfter → openReward 回调链
      window.__seqCalls = [];
      window.V30Story.runSequence = function(cfg){
        window.__seqCalls.push({ title: cfg.title || '', lines: (cfg.lines || []).length });
        try { if (cfg.onFinish) cfg.onFinish(); } catch (e) { window.__seqErr = String(e); }
        try { if (cfg.done) cfg.done({}); } catch (e) { window.__seqErr = String(e); }
        return true;
      };
      b.startRunMap(424242, 0);
      if (window.V30Story && window.V30Story.forceClose) window.V30Story.forceClose();
      var m = b.getMap().map, boss = null;
      (m.rows || []).some(function(row){ return row.some(function(n){ if (n.kind === 'boss') { boss = n; return true; } return false; }); });
      if (!boss) return { err: 'no boss node' };
      b.jumpToMapNode(boss.id);
      var s = b.getState();
      return { bossId: boss.id, enemyId: s && s.enemy && s.enemy.id, floor: b.getRun() && b.getRun().floor, chapter: b.getRun() && b.getRun().chapter, seq: window.__seqCalls.slice() };
    })()`);
    await sleep(220);
    const inBoss = await evalJS(cdp, `(function(){ var b=window.__battle, s=b.getState(); return { enemyId: s && s.enemy && s.enemy.id, enemyName: s && s.enemy && s.enemy.name, hp: s && s.enemy && s.enemy.hp, floor: b.getRun() && b.getRun().floor, chapter: b.getRun() && b.getRun().chapter, over: !!(s && s.over), seq: (window.__seqCalls||[]).length }; })()`);
    ok('BUG-15 进入第一幕 7/7 首领战（骸骨魔王·莫尔葛）', inBoss.enemyId === 'molge' && inBoss.floor === 6 && inBoss.chapter === 1 && !inBoss.over, JSON.stringify(inBoss));

    const played = await evalJS(cdp, `(function(){
      var b = window.__battle, s = b.getState();
      var es = (s.enemies || []).map(function(u){ return Object.assign({}, u, { hp: 5 }); });
      b.setState({ enemies: es, hand: [{ uid: 'e2e_boss_k', id: 'zhanhun' }], energy: 3, drawPile: [], discardPile: [] });
      return b.playCard(0);
    })()`);
    await sleep(80);
    const gotReward = await waitUntil(cdp, "!!(window.__battle.getRewards() && window.__battle.getRewards().length === 3 && document.getElementById('reward').classList.contains('show'))", 3500);
    const bossAfter = await evalJS(cdp, `(function(){ var b=window.__battle, s=b.getState(), r=b.getRun(); return { over: s.over, turn: s.turn, rewardShow: document.getElementById('reward').classList.contains('show'), rewards: b.getRewards() && b.getRewards().length, resultShow: document.getElementById('result').classList.contains('show'), seq: (window.__seqCalls||[]).map(function(x){return x.title;}), seqErr: window.__seqErr || '', battlesWon: r && r.battlesWon }; })()`);
    ok('BUG-15 击杀第一幕首领后：战后追加剧情 → 幕间三选一奖励正常弹出（不卡在战场）',
      played && gotReward && bossAfter.over === true && bossAfter.rewardShow === true && bossAfter.rewards === 3 && bossAfter.resultShow === false && bossAfter.battlesWon === 1 && !bossAfter.seqErr,
      JSON.stringify({ played: !!played, ...bossAfter }));

    const advanced = await evalJS(cdp, `(function(){ var btn=document.getElementById('rewardSkip'); if (btn) btn.click(); return !!btn; })()`);
    await sleep(260);
    const act2 = await evalJS(cdp, `(function(){ var b=window.__battle, r=b.getRun(); return { chapter: r.chapter, floor: r.floor, mapShow: document.getElementById('mapView').classList.contains('show'), mapSub: document.getElementById('mapSub').textContent }; })()`);
    ok('BUG-15 跳过幕间奖励后成功晋级第二幕地图', advanced && act2.chapter === 2 && act2.floor === 0 && act2.mapShow, JSON.stringify(act2));

    /* ================= B. BUG-16 0 能量能量球 ================= */
    await resetPage(cdp, 1600, 900);
    await evalJS(cdp, "window.__battle.startBattle('hound', 12345); if (window.hideTitleScreen) window.hideTitleScreen();"); await sleep(320);
    const orb3 = await evalJS(cdp, `(function(){
      var b=window.__battle; b.setState({ energy: 3 }); return true;
    })()`);
    await sleep(60);
    const orb3Info = await evalJS(cdp, `(function(){
      var orb=document.getElementById('energyOrb'), cs=getComputedStyle(orb);
      return { text: orb.querySelector('.val').textContent, zero: orb.classList.contains('zero'), fill: orb.style.getPropertyValue('--e-fill'), bg: cs.backgroundImage, shadow: cs.boxShadow };
    })()`);
    await evalJS(cdp, "window.__battle.setState({ energy: 0 })"); await sleep(60);
    const orb0Info = await evalJS(cdp, `(function(){
      var orb=document.getElementById('energyOrb'), cs=getComputedStyle(orb);
      return { text: orb.querySelector('.val').textContent, zero: orb.classList.contains('zero'), fill: orb.style.getPropertyValue('--e-fill'), bg: cs.backgroundImage, shadow: cs.boxShadow, valColor: getComputedStyle(orb.querySelector('.val')).color, max: window.__battle.getState().maxEnergy };
    })()`);
    await evalJS(cdp, "window.__battle.setState({ energy: 1 })"); await sleep(60);
    const orb1Info = await evalJS(cdp, `(function(){ var orb=document.getElementById('energyOrb'); return { text: orb.querySelector('.val').textContent, zero: orb.classList.contains('zero'), fill: orb.style.getPropertyValue('--e-fill') }; })()`);
    ok('BUG-16 3/3 满能量：无 .zero，--e-fill 100%', orb3 && orb3Info.text === '3/3' && orb3Info.zero === false && orb3Info.fill === '100.0%', JSON.stringify({ text: orb3Info.text, zero: orb3Info.zero, fill: orb3Info.fill }));
    ok('BUG-16 0/3 空能量：带 .zero，--e-fill 0%，背景与发光区别于满能量',
      orb0Info.text === '0/3' && orb0Info.zero === true && orb0Info.fill === '0.0%' && orb0Info.bg !== orb3Info.bg && orb0Info.shadow !== orb3Info.shadow && !/rgb\(42, 204, 244\)|rgb\(44, 196, 236\)|rgb\(158, 246, 255\)/.test(orb0Info.bg + orb0Info.shadow),
      JSON.stringify({ text: orb0Info.text, zero: orb0Info.zero, fill: orb0Info.fill, bgDiff: orb0Info.bg !== orb3Info.bg, shadowDiff: orb0Info.shadow !== orb3Info.shadow, valColor: orb0Info.valColor }));
    ok('BUG-16 1/3 能量：--e-fill 33.3% 且不处于 .zero', orb1Info.text === '1/3' && orb1Info.zero === false && orb1Info.fill === '33.3%', JSON.stringify(orb1Info));

    /* ================= C. BUG-17 拖拽跟手（z=1 / z=1.15）+ 轻点选中 ================= */
    await resetPage(cdp, 1600, 900);
    await evalJS(cdp, "window.__battle.startBattle('hound', 12345); if (window.hideTitleScreen) window.hideTitleScreen();"); await sleep(620);
    await dragCardTest('BUG-17 z=1.0', 1);
    // 轻点选中 / 再点取消选中
    const c0 = await evalJS(cdp, `(function(){ var el=document.querySelector('#handArea .card'); var r=el.getBoundingClientRect(); return { x:r.left+r.width/2, y:r.top+r.height/2 }; })()`);
    await mouse(cdp, 'mouseMoved', c0.x, c0.y); await sleep(80);
    await mouse(cdp, 'mousePressed', c0.x, c0.y); await sleep(30); await mouse(cdp, 'mouseReleased', c0.x, c0.y); await sleep(120);
    const sel1 = await evalJS(cdp, "document.querySelectorAll('#handArea .card.selected').length");
    const c1 = await evalJS(cdp, `(function(){ var el=document.querySelector('#handArea .card.selected') || document.querySelector('#handArea .card'); var r=el.getBoundingClientRect(); return { x:r.left+r.width/2, y:r.top+r.height/2 }; })()`);
    await mouse(cdp, 'mouseMoved', c1.x, c1.y); await sleep(80);
    await mouse(cdp, 'mousePressed', c1.x, c1.y); await sleep(30); await mouse(cdp, 'mouseReleased', c1.x, c1.y); await sleep(120);
    const sel2 = await evalJS(cdp, "document.querySelectorAll('#handArea .card.selected').length");
    ok('BUG-17 轻点选中 / 再点同一张取消选中保持正常', sel1 === 1 && sel2 === 0, 'selected ' + sel1 + ' -> ' + sel2);

    // z=1.15
    await evalJS(cdp, "window.__battle.setState({ energy: 3 })"); await sleep(30);
    await dragCardTest('BUG-17 z=1.15', 1.15);
    await evalJS(cdp, 'window.__battle.setUiScale(1)'); await sleep(120);

    ok('运行期零异常', cdp.errors.length === 0, cdp.errors.join(' | '));
  } catch (e) {
    ok('e2e 执行异常', false, String(e && e.stack || e));
  } finally {
    await cdp.close();
  }
  const fail = results.filter((r) => !r.pass).length;
  console.log('\nE2E-V331: ' + (results.length - fail) + ' passed, ' + fail + ' failed, ' + results.length + ' total');
  process.exit(fail ? 1 : 0);
})();
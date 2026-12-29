/**
 * 烬誓之旅 · v3.4.1 人工测试 BUG-20~28 定向 E2E（真实无头 Chrome · CDP）
 * 覆盖：顶栏日志/演出子节点点击、非战斗卡面伤害、牌组长描述、余烬祭司半血力量、
 *       余烬黄昏默认解锁、败北双入口、标题/更多抽屉版本号、满血文案、键位计数即时刷新。
 * 用法：npm run test:e2e:v341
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
        this.errors.push('EXC ' + (d.exception && (d.exception.description || d.exception.value) || d.text || 'exception'));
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
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'card-e2e-v341-'));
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
async function clickAt(cdp, x, y, ms) {
  await mouse(cdp, 'mouseMoved', x, y); await sleep(40);
  await mouse(cdp, 'mousePressed', x, y); await sleep(30);
  await mouse(cdp, 'mouseReleased', x, y); await sleep(ms || 400);
}
async function clickSelChild(cdp, sel, ms) {
  const p = await evalJS(cdp, `(function(){var root=document.querySelector(${JSON.stringify(sel)}); if(!root) return null; var kids=Array.from(root.querySelectorAll('*')).filter(function(x){var r=x.getBoundingClientRect(); return r.width>4&&r.height>4;}); var e=kids[0]||root; var r=e.getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2};})()`);
  if (!p) return null;
  await clickAt(cdp, p.x, p.y, ms);
  return p;
}
async function key(cdp, k, code, vk) {
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code: code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk }, cdp.sid); await sleep(40);
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk }, cdp.sid); await sleep(240);
}

(async function main() {
  const browser = findBrowser();
  if (!browser) { console.error('未找到 Chrome / Edge，跳过 E2E'); process.exit(2); }
  const cdp = await launch(browser);
  const results = [];
  const ok = (name, pass, detail) => { results.push({ name, pass: !!pass, detail: detail === undefined ? '' : String(detail) }); console.log((pass ? 'ok  ' : 'FAIL') + ' - ' + name + (detail !== undefined && detail !== '' ? ' :: ' + detail : '')); };
  try {
    await resetPage(cdp, 1600, 900);

    /* ---------- BUG-26 标题 / 更多抽屉版本号 ---------- */
    const titleVer = await evalJS(cdp, "(function(){var e=document.getElementById('titleVersion'); return e?{text:e.textContent,vis:e.getBoundingClientRect().width>0}:null;})()");
    ok('BUG-26 标题界面显示 v3.5', titleVer && titleVer.vis && titleVer.text === 'v3.5', JSON.stringify(titleVer));
    await clickSelChild(cdp, '#titleMoreBtn', 500);
    const moreVer = await evalJS(cdp, "(function(){var e=document.getElementById('titleMoreVersion'); return e?{text:e.textContent,vis:e.getBoundingClientRect().width>0}:null;})()");
    ok('BUG-26 更多抽屉显示版本 v3.5', moreVer && moreVer.vis && /3\.5/.test(moreVer.text), JSON.stringify(moreVer));
    await key(cdp, 'Escape', 'Escape', 27);

    /* ---------- BUG-24 余烬黄昏默认解锁 ---------- */
    await evalJS(cdp, 'window.__battle.openSettings()'); await sleep(500);
    await clickSelChild(cdp, '#v31SetTab-graphics', 450);
    const theme = await evalJS(cdp, "(function(){var e=document.querySelector('.v26-theme-opt[data-theme-id=\"emberdusk\"]'); return e?{cls:String(e.className),disabled:!!e.disabled,lock:(e.querySelector('.v26-theme-lock')||{}).textContent||'',api:window.V26.isThemeUnlocked('emberdusk',{wins:0},{unlocked:{}})}:null;})()");
    ok('BUG-24 余烬黄昏·炽金默认解锁', theme && !theme.disabled && !/locked/.test(theme.cls) && theme.lock === '已解锁' && theme.api === true, JSON.stringify(theme));

    /* ---------- BUG-28 键位重绑即时刷新 ---------- */
    await clickSelChild(cdp, '#v31SetTab-aux', 400);
    await clickSelChild(cdp, '#v31KeyFold summary', 300);
    await clickSelChild(cdp, '.v26-key-btn[data-key-action="drawPile"]', 260);
    await key(cdp, 'k', 'KeyK', 75);
    const kb = await evalJS(cdp, "(document.querySelector('#v31KeyFold summary')||{}).textContent||''");
    ok('BUG-28 键位重绑后折叠标题即时显示已自定义 1 项', /已自定义 1 项/.test(kb), kb);
    await clickSelChild(cdp, '#v26KeyReset', 300);
    await key(cdp, 'Escape', 'Escape', 27);

    /* ---------- BUG-20 顶栏按钮点内部子节点 ---------- */
    await evalJS(cdp, "window.__CB_NO_STORY__=true; window.__battle.startRunMap(12345,0)");
    await sleep(300); await evalJS(cdp, "window.__battle.jumpToMapNode('r0c1')"); await sleep(1100);
    await clickSelChild(cdp, '#battleLog', 500);
    const logOpen = await evalJS(cdp, "document.getElementById('battleLog').getAttribute('aria-expanded')==='true' && document.getElementById('battleLogPanel').classList.contains('open')");
    ok('BUG-20 点击战斗日志按钮图标子节点可打开日志', logOpen === true);
    await clickSelChild(cdp, '#battleLogClose', 400);
    const fx0 = await evalJS(cdp, "document.getElementById('fxPresetBtn').textContent");
    // 祭坛版：横屏入口收至设置。通过原分段按钮切换，并检查原预设状态同步。
    await clickSelChild(cdp, '#settingsBtn', 350);
    await clickSelChild(cdp, '#v31SetTab-graphics', 250);
    const preset = await evalJS(cdp, "document.getElementById('fxPresetBtn').dataset.preset");
    await clickSelChild(cdp, `#v24PresetOpts [data-preset="${preset === 'full' ? 'fast' : 'full'}"]`, 400);
    const fx1 = await evalJS(cdp, "document.getElementById('fxPresetBtn').textContent");
    ok('BUG-20 通过设置页签切换演出预设', fx0 !== fx1, String(fx0).trim() + ' → ' + String(fx1).trim());
    await evalJS(cdp, 'window.__battle.closeSettings()');

    /* ---------- BUG-21 / BUG-22 非战斗卡面与长描述 ---------- */
    await evalJS(cdp, 'window.__battle.openDeck()'); await sleep(500);
    const deck = await evalJS(cdp, `(function(){
      var cards=Array.from(document.querySelectorAll('#deckView .deck-card')); var clipped=0; var zero=0; var texts=cards.map(function(c){return (c.innerText||'').replace(/\\s+/g,' ');});
      cards.forEach(function(c){ var d=c.querySelector('.desc-in')||c.querySelector('.desc'); if(d&&d.scrollHeight>d.clientHeight+2) clipped++; });
      texts.forEach(function(t){ if(/造成 0 点伤害/.test(t)) zero++; });
      return {count:cards.length, clipped:clipped, zero:zero, shihun: (texts.filter(function(t){return /噬魂之触/.test(t);})[0]||'').slice(0,80)};
    })()`);
    ok('BUG-21 地图牌组攻击牌伤害非 0（噬魂之触显示 4 点伤害）', deck && deck.count === 24 && deck.zero === 0 && /造成 4 点伤害/.test(deck.shihun), JSON.stringify(deck));
    ok('BUG-22 牌组查看长描述无裁切', deck && deck.clipped === 0, JSON.stringify(deck));
    await key(cdp, 'Escape', 'Escape', 27); await sleep(250);
    await evalJS(cdp, "window.__battle.openPileView('draw')"); await sleep(500);
    const pile = await evalJS(cdp, `(function(){
      var cards=Array.from(document.querySelectorAll('#pileView .card')); var clipped=[];
      cards.forEach(function(c,i){ var d=c.querySelector('.desc-in')||c.querySelector('.desc'); if(d&&d.scrollHeight>d.clientHeight+2) clipped.push(i); });
      return {count:cards.length, clipped:clipped.length};
    })()`);
    ok('BUG-22 抽牌堆查看长描述无裁切', pile && pile.count > 0 && pile.clipped === 0, JSON.stringify(pile));
    await evalJS(cdp, 'window.__battle.closePileView()'); await sleep(250); await key(cdp, 'Escape', 'Escape', 27);

    /* ---------- BUG-23 双敌余烬祭司半血 +2 力量 ---------- */
    await evalJS(cdp, "window.__battle.startRunMap(12348,0)"); await sleep(300);
    await evalJS(cdp, "window.__battle.jumpToMapNode('r4c0')"); await sleep(1000);
    const cult = await evalJS(cdp, `(function(){
      var s=window.__battle.getState(); var es=(s.enemies||[s.enemy]).filter(Boolean);
      var c=es.filter(function(e){return e.id==='cultist';})[0]; if(!c) return {err:'no cultist', ids:es.map(function(e){return e.id;})};
      c.hp=Math.max(1,Math.floor(c.maxHp/2));
      var r=window.BattleRules.triggerPhase2(s,c);
      return {ids:es.map(function(e){return e.id;}), strength:r.strength, after:c.status.strength||0, text:r.text};
    })()`);
    ok('BUG-23 双敌余烬祭司半血狂怒只加 2 层力量', cult && !cult.err && cult.strength === 2 && cult.after === 2, JSON.stringify(cult));

    /* ---------- BUG-27 满血奖励与幽泉文案 ---------- */
    await evalJS(cdp, "window.__battle.startRunMap(12345,0)"); await sleep(300);
    await evalJS(cdp, "window.__battle.jumpToMapNode('r0c1')"); await sleep(1000);
    await evalJS(cdp, `(function(){var b=window.__battle,s=b.getState(); b.setState({player:Object.assign({},s.player,{hp:88,block:1}),enemies:[Object.assign({},s.enemy,{hp:5,block:0})],hand:[{uid:'e2e341',id:'huijin',upgraded:false}],energy:3,drawPile:[],discardPile:[]}); return !!b.playCard(0);})()`);
    await sleep(3300);
    const reward = await evalJS(cdp, "(function(){var h=document.querySelector('#reward .reward-heal'); return {shown:document.getElementById('reward').classList.contains('show'),text:h?h.textContent:''};})()");
    ok('BUG-27 满血胜利奖励显示“生命已满（88/88）”而非休整回复 +0', reward && reward.shown && /生命已满（88\/88）/.test(reward.text) && !/\+0/.test(reward.text), JSON.stringify(reward));
    await evalJS(cdp, "window.__battle.startRunMap(12345,0)"); await sleep(300);
    await evalJS(cdp, "window.__battle.jumpToMapNode('r1c2')"); await sleep(850);
    const spring = await evalJS(cdp, `(function(){
      var e=document.getElementById('event'); if(!e.classList.contains('show')) return {shown:false};
      var r=window.__battle.getRun(); if(r) r.hp=r.maxHp;
      var b=Array.from(e.querySelectorAll('.event-opt')).filter(function(x){return /饮/.test(x.innerText||'');})[0]||e.querySelector('.event-opt');
      if(b&&!b.disabled) b.click();
      return {shown:true};
    })()`);
    await sleep(450);
    const evText = await evalJS(cdp, "(document.getElementById('event')||{}).innerText||''");
    ok('BUG-27 幽泉满血饮水不再显示“回复 0 点生命”', spring && spring.shown && /生命已满，泉水清冽如常（88\/88）/.test(evText.replace(/\s+/g, ' ')) && !/回复 0 点生命/.test(evText), evText.replace(/\s+/g, ' ').slice(0, 120));
    await key(cdp, 'Escape', 'Escape', 27);

    /* ---------- BUG-25 败北双入口 ---------- */
    await evalJS(cdp, "window.__battle.startRunMap(12345,0)"); await sleep(300);
    await evalJS(cdp, "window.__battle.jumpToMapNode('r0c1')"); await sleep(1000);
    await evalJS(cdp, `(function(){var b=window.__battle,s=b.getState(); b.setState({player:Object.assign({},s.player,{hp:1,block:0}),enemies:[Object.assign({},s.enemy,{hp:60,block:0})],hand:[],energy:0,drawPile:[],discardPile:[]}); return 'set';})()`);
    await sleep(120); await evalJS(cdp, 'window.__battle.endTurn()'); await sleep(4200);
    const def = await evalJS(cdp, "(function(){var h=document.getElementById('resultHome'); return {res:document.getElementById('result').classList.contains('show'),lose:document.getElementById('resultCard').classList.contains('lose'),homeVis:h.getBoundingClientRect().width>0,restart:document.getElementById('restart').textContent};})()");
    ok('BUG-25 败北结算同时显示“开启新征程”与“返回主界面”', def && def.res && def.lose && def.homeVis && /开启新征程/.test(def.restart), JSON.stringify(def));
    await clickSelChild(cdp, '#resultHome', 900);
    const home = await evalJS(cdp, "(function(){return {title:document.getElementById('titleScreen').classList.contains('show'),res:document.getElementById('result').classList.contains('show'),save:!!localStorage.getItem('cb.save.v1')};})()");
    ok('BUG-25 点“返回主界面”回到标题并清掉已结束存档', home && home.title && !home.res && !home.save, JSON.stringify(home));

    await evalJS(cdp, "window.__battle.startRunMap(12346,0)"); await sleep(300);
    await evalJS(cdp, "window.__battle.jumpToMapNode('r0c1')"); await sleep(900);
    await evalJS(cdp, `(function(){var b=window.__battle,s=b.getState(); b.setState({player:Object.assign({},s.player,{hp:1,block:0}),enemies:[Object.assign({},s.enemy,{hp:60,block:0})],hand:[],energy:0,drawPile:[],discardPile:[]}); return 'set';})()`);
    await sleep(120); await evalJS(cdp, 'window.__battle.endTurn()'); await sleep(4200);
    await clickSelChild(cdp, '#restart', 1300);
    const restarted = await evalJS(cdp, "(function(){var r=window.__battle.getRun&&window.__battle.getRun(); return {title:document.getElementById('titleScreen').classList.contains('show'),res:document.getElementById('result').classList.contains('show'),map:document.getElementById('mapView').classList.contains('show'),hp:r&&r.hp,maxHp:r&&r.maxHp,deck:r&&r.deck.length,won:r&&r.battlesWon};})()");
    ok('BUG-25 败北点“开启新征程”直接开始新局（满血 24 张牌，不回标题）', restarted && !restarted.title && !restarted.res && restarted.map && restarted.hp === restarted.maxHp && restarted.deck === 24 && restarted.won === 0, JSON.stringify(restarted));

    /* ---------- 余烬飞弹：四段视觉、定位与结算 ---------- */
    await resetPage(cdp, 1600, 900);
    const fireball = await evalJS(cdp, `(async function(){
      const b = window.__battle;
      const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
      const svg = $('projectileFxSvg');
      const stage = name => svg.querySelector('.ember-missile-' + name);
      const frame = name => Number(stage(name)?.dataset.frame);
      const crop = name => stage(name)?.firstElementChild.getAttribute('viewBox');
      const chargeClass = '.ember-missile-charge';
      const legacy = '.fireball-core-hot,.fireball-core-cold,.fireball-ribbon,.fireball-burst-sprite,.fireball-scorch';
      const near = (node, point) => {
        const matrix = node?.transform.baseVal.consolidate()?.matrix;
        return matrix && Math.hypot(matrix.e-point.x,matrix.f-point.y) < 1;
      };
      const close = (a,b) => Math.abs(a-b) < .001;
      const width = node => Number(node?.firstElementChild.getAttribute('width') ?? NaN);
      const actorHeight = el => fireballPoint(el,svg,.5,1).y-fireballPoint(el,svg,.5,0).y;
      const contactAlpha = canvas => {
        const middle = Math.floor(canvas.width/2);
        return canvas.getContext('2d').getImageData(middle,middle,1,1).data[3];
      };
      await Promise.all(Object.values(emberMissileAtlases).map(a => a.decoded));
      const decoded = Object.values(emberMissileAtlases).every(a => a.ready);
      b.setAnim('off');
      b.startBattleFormation(['hound','hound'],12346);
      await wait(140);
      b.setAnim('full');
      V26.setFxFlag('flash',true);
      b.setState({hand:['yujin','yujin','yujin','yujin'].map((id,i) => ({id,uid:'ember-'+i})),energy:4});
      const before = b.getBattleEnemies();
      b.selectTarget(before[1].uid);
      const right = actorElForEnemy(before[1].uid);
      const left = actorElForEnemy(before[0].uid);
      const still = !svg.querySelector(chargeClass) && !stage('impact');
      const live = emberMissileClock;
      const freeze = hitFreeze, shake = screenShake;
      const stops = [], shakes = [];
      hitFreeze = ms => { stops.push(ms); return freeze(ms); };
      screenShake = (px,ms) => { shakes.push([px,ms]); return shake(px,ms); };
      const clocks = [];
      emberMissileClock = (duration,allowed,paint,done) => clocks.push({duration,allowed,paint,done});
      let shot;
      try {
        shot = b.playCard(0);
        const cast = clocks[0];
        const speed = (V24.timeScale(100) ?? 100)/100;
        const chargeMs = Math.round(240*speed), flightMs = Math.round(400*speed);
        const playMs = V24.cardFxSpec('yujin').duration;
        const ghost = document.querySelector('.card-ghost');
        cast.paint(playMs-1);
        const waitsForCard = ghost?.isConnected && !stage('charge') && !stage('projectile');
        cast.paint(playMs);
        const player = $('playerActor');
        const start = fireballPoint(player,svg,1.02,.55);
        const chargePosition = near(stage('charge'),start);
        const initial = !ghost?.isConnected && frame('charge') === 0 && cast.duration === playMs + chargeMs + flightMs &&
          crop('charge') === '0 0 512 512' && getComputedStyle(stage('charge')).mixBlendMode === 'normal' &&
          close(width(stage('charge')) * 242 / 512, actorHeight(player) * .34);
        cast.paint(playMs+chargeMs*.27);
        const growth = frame('charge') === 3;
        cast.paint(playMs+chargeMs*.74);
        const loopRange = frame('charge') >= 6 && frame('charge') <= 11;
        cast.paint(playMs+chargeMs*0.999);
        const fullCharge = frame('charge') === 11 && crop('charge') === '1536 1024 512 512';
        cast.paint(playMs+chargeMs+flightMs*.55);
        const projectile = stage('projectile');
        const target = fireballPoint(right,svg,.5,.5);
        const distance = Math.hypot(target.x-start.x,target.y-start.y);
        const arc = Math.min(svg.clientHeight*.092,distance*.128);
        const expected = emberMissilePath(start,target,arc)(emberLaunchProgress(.55));
        const pose = projectile?.transform.baseVal.consolidate()?.matrix;
        const flight = !stage('charge') && frame('projectile') === 8 && near(projectile,expected) &&
          Math.hypot(pose.a-expected.ux,pose.b-expected.uy)<.001 &&
          close(width(projectile) * 108 / 512, actorHeight(right) * .38) && crop('projectile') === '0 1024 512 512' &&
          getComputedStyle(projectile).filter === 'none' && getComputedStyle(projectile).mixBlendMode === 'normal';
        const noLegacy = !svg.querySelector(legacy);
        cast.done(cast.allowed());
        await shot;
        const impact = clocks[1];
        const height = actorHeight(right);
        const burst = stage('impact');
        const glow = stage('impact-glow');
        const contact = stage('impact-canvas');
        const landed = !stage('projectile') && near(burst,target) && frame('impact') === 0 &&
          getComputedStyle(burst).mixBlendMode === 'normal' && getComputedStyle(burst).filter === 'none' &&
          close(width(burst) * 325 / 512, height * 1.05) && near(glow,target) &&
          glow.style.mixBlendMode === 'screen' && glow.style.opacity === '0.35' && close(width(glow),width(burst)*1.15);
        const initialFlash = contact && contactAlpha(contact) === 255 && close(Number(contact.parentNode.getAttribute('width')),height*1.6);
        const damage = b.getBattleEnemies();
        const firstDamage = damage[0].hp === before[0].hp && damage[1].hp === before[1].hp-5;
        impact.paint(79);
        const held = frame('impact') === 0 && stops[0] === 80 && shakes[0]?.join(',') === '4,140';
        impact.paint(80);
        const afterFlash = contact?.isConnected && contactAlpha(contact) === 0;
        impact.paint(113);
        const hitstop = held && frame('impact') === 1 && frame('impact-glow') === 1 && impact.duration === 2660;
        impact.paint(120);
        const canvasFeedback = initialFlash && afterFlash && !contact?.isConnected;
        impact.paint(899);
        const lastFrame = frame('impact') === 24 && frame('impact-glow') === 24 &&
          crop('impact') === '2048 2048 512 512' && crop('impact-glow') === crop('impact');
        impact.paint(960);
        const residual = stage('residual');
        const foot = fireballPoint(right,svg,.5,.97);
        const atFoot = !stage('impact') && !stage('impact-glow') && near(residual,foot) && frame('residual') === 1 &&
          getComputedStyle(residual).filter === 'none' && residual.style.opacity === '1' &&
          close(width(residual)*191/512,height*.60);
        impact.paint(900 + 340);
        const residualGrid = frame('residual') === 8 && crop('residual') === '0 1024 512 512';
        impact.paint(2530);
        const fades = Number(residual.style.opacity) > 0 && Number(residual.style.opacity) < 1;
        impact.done(impact.allowed());
        const cleaned = !svg.querySelector('.ember-missile-stage');
        await wait(85);

        // 两个命中入口同一时刻触发，卡牌仍由现有单体规则处理。
        emberBurstFX(left);
        emberBurstFX(right);
        const impacts = [...svg.querySelectorAll('.ember-missile-impact')];
        const surfaces = [...svg.querySelectorAll('.ember-missile-impact-canvas')];
        const multi = impacts.length === 2 && near(impacts[0],fireballPoint(left,svg,.5,.5)) &&
          near(impacts[1],fireballPoint(right,svg,.5,.5)) && surfaces.length === 2 && surfaces.every(canvas => contactAlpha(canvas) === 255);
        await Promise.resolve();
        const sharedMotion = stops.length === 2 && shakes.length === 2;
        clocks[2].paint(990);
        const independent = stage('residual') && stage('impact') === impacts[1] && !surfaces[0].isConnected && surfaces[1].isConnected;
        clocks[2].done(true);
        clocks[3].done(true);

        // 反向起飞使用左手边位置，且图集切向随站位反转。
        const reversed = fireballFX(right,$('playerActor'),() => true);
        const reverse = clocks[4];
        const reverseStart = near(stage('charge'),fireballPoint(right,svg,-.02,.55));
        reverse.paint(chargeMs+flightMs*.5);
        const reverseAngle = stage('projectile')?.transform.baseVal.consolidate()?.matrix.a < 0;
        reverse.done(true);
        await reversed;

        emberMissileClock = live;
        const second = await b.playCard(0);
        const nextDamage = b.getBattleEnemies();
        const consecutive = second && !!stage('impact') && nextDamage[1].hp === before[1].hp-10 &&
          nextDamage[0].hp === before[0].hp;
        const skippedShot = b.playCard(0);
        window.V24.skipResolve();
        const skipped = await skippedShot && !stage('charge') && !stage('projectile') && !stage('impact');
        b.setAnim('off');
        const off = await b.playCard(0) && !svg.querySelector('.ember-missile-stage');
        return {decoded,still,waitsForCard,chargePosition,initial,growth,loopRange,fullCharge,flight,noLegacy,landed,firstDamage,hitstop,canvasFeedback,lastFrame,atFoot,residualGrid,fades,cleaned,multi,sharedMotion,independent,reverseStart,reverseAngle,consecutive,skipped,off};
      } finally {
        emberMissileClock = live;
        hitFreeze = freeze;
        screenShake = shake;
      }
    })()`);
    ok('余烬飞弹：512 网格蓄力和飞行取帧正确，飞行尺寸和弧线切向正确', fireball && ['decoded','still','waitsForCard','chargePosition','initial','growth','loopRange','fullCharge','flight','noLegacy'].every(key => fireball[key]), JSON.stringify(fireball));
    ok('余烬飞弹：单体伤害、双层网格爆炸、Canvas 白闪和冲击波、顿帧、残留淡出', fireball && ['landed','firstDamage','hitstop','canvasFeedback','lastFrame','atFoot','residualGrid','fades','cleaned'].every(key => fireball[key]), JSON.stringify(fireball));
    ok('余烬飞弹：连续释放、双命中实例独立、反向站位、跳过和关闭', fireball && ['consecutive','multi','sharedMotion','independent','reverseStart','reverseAngle','skipped','off'].every(key => fireball[key]), JSON.stringify(fireball));

    ok('v3.4.1 定向 E2E 零运行期异常', cdp.errors.length === 0, cdp.errors.slice(0, 3).join(' | '));
  } catch (e) {
    ok('E2E 执行异常', false, String(e && e.stack || e));
  } finally { await cdp.close(); }
  const failed = results.filter((r) => !r.pass);
  console.log('\nSUMMARY ' + (results.length - failed.length) + '/' + results.length + ' passed, ' + failed.length + ' failed');
  process.exit(failed.length ? 1 : 0);
})();

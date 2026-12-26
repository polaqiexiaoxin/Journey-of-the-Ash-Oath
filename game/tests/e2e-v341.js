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

// 检查真实浏览器像素，不只检查帧号/DOM，也不落盘截图。
async function emberMissilePaintProbe(cdp) {
  try {
    await evalJS(cdp, `(function(){
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.id = 'emberMissilePaintProbe';
      svg.style.cssText = 'position:fixed;inset:0 auto auto 0;width:544px;height:225px;z-index:2147483647;background:#191215';
      svg.innerHTML = '<g class="fireball-fx" style="--ember-heat:1">' +
        emberMissileSprite(EMBER_MISSILE_CORE,0,0,96,'fireball-core-hot') + '</g>' + '<g class="fireball-impact">' +
        emberMissileSprite(EMBER_MISSILE_IMPACT,112,0,96,'fireball-burst-sprite') +
        emberMissileSprite(EMBER_MISSILE_IMPACT,224,0,96,'fireball-burst-sprite') + '</g>';
      document.body.appendChild(svg);
      const [rock,flame,smoke] = svg.querySelectorAll('svg');
      emberMissileFrame(rock, EMBER_MISSILE_CORE, 14);
      emberMissileFrame(flame, EMBER_MISSILE_IMPACT, 8);
      emberMissileFrame(smoke, EMBER_MISSILE_IMPACT, 19);
      const track = emberMissilePath({x:350,y:72},{x:530,y:72},22), p = .94, head = track(p);
      const heading = Math.atan2(head.uy, head.ux)*180/Math.PI;
      const ribbon = document.createElementNS(svg.namespaceURI, 'g');
      ribbon.setAttribute('class', 'fireball-ribbons');
      ribbon.setAttribute('transform', 'translate('+head.x+' '+head.y+') rotate('+heading+')');
      EMBER_TAILS.forEach(layer => {
        const path = document.createElementNS(svg.namespaceURI, 'path');
        path.setAttribute('d', emberMissileRibbon(track,head,p,21,180,120,layer));
        path.setAttribute('fill', 'url(#emberTail'+layer.name+')');
        ribbon.appendChild(path);
      });
      svg.appendChild(ribbon);
      const sample = document.createElementNS(svg.namespaceURI, 'g');
      sample.innerHTML = '<g transform="translate(102 165) scale(23)">' +
        emberMissileMantlePaths(80).map((d,i) => '<path class="fireball-mantle-'+(i ? 'seam' : 'shell')+'" d="'+d+'"/>').join('') +
        '</g><g class="fireball-fx" style="--ember-heat:1">'+emberMissileSprite(EMBER_MISSILE_CORE,64,127,76,'fireball-core-hot')+'</g>' +
        '<g transform="translate(448 182)" class="probe-lobes"></g>';
      emberMissileFrame(sample.querySelector('.fireball-core-hot'), EMBER_MISSILE_CORE, 19);
      const dropTrack = emberMissilePath({x:185,y:144},{x:350,y:144},12);
      const drops = emberMissileFallingFlames(dropTrack, () => 209, 22, 225, false);
      const fall = document.createElementNS(svg.namespaceURI, 'g');
      fall.innerHTML = drops.map(d => emberFlameUse('fireball-falling-ember',d.hot)).join('');
      emberMissilePaintFalling(fall.children,drops,280,true);
      const lobes = sample.querySelector('.probe-lobes'), pop = emberMissileBurstFlames(25,false);
      lobes.innerHTML = pop.map(f => emberFlameUse('probe-flame',f.hot)).join('');
      pop.forEach((f,i) => emberMissilePaintBurst(lobes.children[i],f,121,true));
      sample.appendChild(fall);
      svg.appendChild(sample);
    })()`);
    await sleep(80);
    const pixels = await cdp.send('Page.captureScreenshot', { format: 'png', clip: {x:0, y:0, width:544, height:225, scale:1} }, cdp.sid);
    return await evalJS(cdp, `(async function(){
      const im = new Image(); im.src = 'data:image/png;base64,' + ${JSON.stringify(pixels.data)}; await im.decode();
      const c = document.createElement('canvas'); c.width = 544; c.height = 225;
      const ctx = c.getContext('2d'); ctx.drawImage(im,0,0);
      const {data} = ctx.getImageData(0,0,c.width,c.height);
      let rock = 0, flame = 0, smoke = 0, trail = 0, mantle = 0, falls = 0, lobes = 0, spill = 0;
      for (let k=0; k<data.length; k+=4) {
        const x = k/4%544, y = Math.floor(k/4/544), [r,g,b] = [data[k],data[k+1],data[k+2]];
        const hot = r>140 && r-g>20 && g-b>11;
        if (y >= 96) {
          if (x<73 && hot) mantle++; // 位于岩芯实际边缘之外
          if (x>=153 && x<369 && y>=152 && hot) falls++; // 粒子颜色必须出现在弹道下方
          if (x>=372 && y<211 && hot) lobes++;
          continue;
        }
        if (x<96 && hot) rock++;
        if (x>=112 && x<208 && hot) flame++;
        if (x>=224 && x<320 && r>=50 && r-g<30 && r-b<45) smoke++;
        if (x>=336 && hot) trail++;
        if ((x>=96 && x<112 || x>=208 && x<224) && (r!==25 || g!==18 || b!==21)) spill++;
      }
      return {rock,flame,smoke,trail,mantle,falls,lobes,spill};
    })()`);
  } finally {
    await evalJS(cdp, "document.getElementById('emberMissilePaintProbe')?.remove()");
  }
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

    /* ---------- 余烬飞弹：出牌、真实目标、命中和跳过 ---------- */
    await resetPage(cdp, 2048, 1152);
    const fireball = await evalJS(cdp, `(async function(){
      const b = window.__battle;
      const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
      const fx = sel => document.querySelector('#stage ' + sel);
      const list = sel => Array.from(document.querySelectorAll('#stage ' + sel));
      const visible = node => Number(node?.getAttribute('opacity')) > .1;
      const position = el => {
        const m = el.transform.baseVal.getItem(0).matrix;
        return {x:m.e,y:m.f};
      };
      await Promise.all([EMBER_MISSILE_CORE.image.decode(), EMBER_MISSILE_IMPACT.image.decode()]);
      b.setAnim('off');
      b.startBattleFormation(['hound', 'hound'], 12346);
      await wait(140);
      b.setAnim('full');
      window.V26.setFxFlag('flash', true);
      b.setState({ hand: ['yujin', 'yujin', 'yujin', 'zhanhun'].map((id, i) => ({uid:'fx'+i, id, upgraded:i===0})), energy:3 });
      const before = b.getBattleEnemies();
      b.selectTarget(before[1].uid);
      toggleSelect(S.hand[0]);
      const previewOnly = !fx('.fireball-fx') && b.getBattleEnemies()[1].hp === before[1].hp;
      const targetEl = actorElForEnemy(before[1].uid).querySelector('img');
      const targetRect = targetEl.getBoundingClientRect();
      // 步进首发效果的关键帧，避免无头浏览器低帧率漏采弧顶或烟帧；后续出牌仍用真实时钟。
      let travel, shot;
      const liveClock = emberMissileClock;
      emberMissileClock = (duration, allowed, paint, done) => { travel = { duration, allowed, paint, done }; };
      try { shot = b.playCard(0); }
      finally { emberMissileClock = liveClock; }
      const launched = !!fx('.fireball-fx') && !fx('.slash-path') && !fx('.skill-fx-slash') && b.getBattleEnemies()[1].hp === before[1].hp;
      const cast = fx('.fireball-fx');
      const start = cast && cast.getAttribute('transform');
      const startMatrix = cast?.transform.baseVal.getItem(0).matrix;
      const castStart = startMatrix && {x:startMatrix.e,y:startMatrix.f};
      const castEnd = fireballPoint(targetEl, $('projectileFxSvg'), .5, .45);
      const runeStart = fx('.fireball-runes')?.getAttribute('transform');
      const coldStart = !!fx('.fireball-core-cold image') && Number(getComputedStyle(fx('.fireball-core-hot')).opacity) === 0;
      const heat = () => Number(fx('.fireball-seed')?.style.getPropertyValue('--ember-heat'));
      if (!travel?.allowed() || !cast || !castStart || !castEnd) throw new Error('完整档未启动余烬飞弹');
      travel.paint(travel.duration*.27);
      const gathering = cast.classList.contains('is-charging') && start === cast.getAttribute('transform') &&
        fx('.fireball-tail')?.getAttribute('visibility') === 'hidden' && b.getBattleEnemies()[1].hp === before[1].hp;
      const chargeNoFlame = fx('.fireball-mantle')?.getAttribute('visibility') === 'hidden' && !list('.fireball-falling-ember').some(visible);
      const heatsUp = heat() > 0 && heat() < 1;
      const runes = list('.fireball-runes');
      const swirls = runes.length === 2 && runes.every(visible) && list('.fireball-inflow').some(visible) &&
        runes[0].getAttribute('transform') !== runeStart;
      travel.paint(travel.duration*.70);
      const moves = !cast.classList.contains('is-charging') && start !== cast.getAttribute('transform');
      const hot = fx('.fireball-core-hot'), hotFrame = Number(hot?.dataset.frame);
      const pos = position(cast);
      const progress = (pos.x-castStart.x)/(castEnd.x-castStart.x);
      const arcFlight = progress > .2 && progress < .85 && pos.y < castStart.y+(castEnd.y-castStart.y)*progress-8;
      const ribbons = list('.fireball-ribbon');
      const drops = list('.fireball-falling-ember');
      const layeredWake = ribbons.length === 3 && ribbons.every(layer => layer.getBBox().width > 30) &&
        list('.fireball-tongue').some(visible) && drops.filter(visible).length > 3 && visible(fx('.fireball-flight-light'));
      const mantle = fx('.fireball-mantle'), shell = fx('.fireball-mantle-shell'), profile = shell.getAttribute('d');
      const drop = drops.find(visible), beforeFall = drop && position(drop);
      travel.paint(travel.duration*.81);
      const atFlame = new DOMPoint().matrixTransform(mantle.getScreenCTM());
      const atRock = new DOMPoint().matrixTransform(cast.getScreenCTM());
      const wrappedRock = mantle.getAttribute('visibility') === 'visible' && visible(mantle) && profile !== shell.getAttribute('d') &&
        Math.hypot(atFlame.x-atRock.x, atFlame.y-atRock.y) < .5;
      const fallingFlames = beforeFall && !drop.closest('.fireball-fx') && position(drop).y > beforeFall.y+4 &&
        Math.abs(position(drop).x-beforeFall.x) < Math.abs(position(cast).x-pos.x)*.4;
      const tumblingRock = !fx('.fireball-core-cold') && hotFrame >= 12 && hotFrame !== Number(hot?.dataset.frame) && heat() === 1;
      let blast, wake;
      emberMissileClock = (duration, allowed, paint, done) => {
        if (duration > travel.duration) blast = { duration, allowed, paint, done };
        else wake = { allowed, paint, done };
      };
      try {
        travel.done(travel.allowed());
        await Promise.resolve();
      } finally { emberMissileClock = liveClock; }
      const impact = fx('.fireball-impact');
      const fadingWake = !!fx('.fireball-tail-after') && !fx('.fireball-mantle') && !fx('.fireball-core-hot');
      if (!wake?.allowed()) throw new Error('命中后未延续已脱落的火粒');
      const wakeDrops = drops.filter(visible).map(bit => [bit, position(bit).y]);
      wake.paint(72);
      const detachedAfterHit = wakeDrops.some(([bit, y]) => visible(bit) && position(bit).y > y+5);
      let atTarget = false;
      if (impact) {
        const point = new DOMPoint(0, 0).matrixTransform(impact.getScreenCTM());
        atTarget = Math.abs(point.x - (targetRect.left + targetRect.width*.5)) < 16 &&
          Math.abs(point.y - (targetRect.top + targetRect.height*.45)) < 16;
      }
      const after = b.getBattleEnemies();
      const dealt = after[0].hp === before[0].hp && after[1].hp === before[1].hp-5;
      const completed = await shot;
      const burst = fx('.fireball-burst-sprite');
      const lingering = !!burst && Number(burst.dataset.frame) === 0 && !!fx('.fireball-impact-glint') && !document.querySelector('.spark');
      if (!blast?.allowed()) throw new Error('完整档未启动命中余波');
      blast.paint(blast.duration*.15);
      const shockwaves = list('.fireball-impact-ring').filter(visible).length === 2 && visible(fx('.fireball-floor-wave'));
      const fireRain = list('.fireball-debris').filter(bit => visible(bit) && bit.getAttribute('d')).length >= 6;
      const bloom = visible(fx('.fireball-impact-bloom'));
      const lobe = fx('.fireball-impact-lobe'), plume = fx('.fireball-impact-plume');
      const radialAt = position(lobe), risingAt = position(plume);
      blast.paint(blast.duration*.21);
      const shapedBlast = bloom && list('.fireball-impact-lobe').filter(visible).length >= 5 && list('.fireball-impact-plume').filter(visible).length >= 2 &&
        position(lobe).x > radialAt.x+4 && position(plume).y < risingAt.y-4;
      blast.paint(blast.duration*.47);
      const cooled = burst?.isConnected && Number(burst.dataset.frame) >= 17;
      blast.paint(blast.duration*.69);
      const groundEmbers = !burst?.isConnected && visible(fx('.fireball-scorch-light'));
      blast.done(blast.allowed());
      wake.done(wake.allowed());
      const cleaned = !fx('.fireball-flight-layer') && !fx('.fireball-impact');
      const skippedShot = b.playCard(0);
      window.V24.skipResolve();
      const skipped = await skippedShot && !fx('.fireball-flight-layer') && !fx('.fireball-impact') && b.getBattleEnemies()[1].hp === before[1].hp-10;
      b.setAnim('off');
      const off = await b.playCard(0) && !fx('.fireball-flight-layer') && !fx('.fireball-impact') && b.getBattleEnemies()[1].hp === before[1].hp-15;
      b.startBattleFormation(['hound'], 12346);
      await wait(140);
      b.setAnim('lite');
      b.setState({ hand:[{uid:'fx-lite',id:'yujin'}], energy:3 });
      const liteShot = b.playCard(0);
      const liteCharge = !!fx('.fireball-fx.is-charging') && !fx('.fireball-gather') && list('.fireball-falling-ember').length === 6;
      const lite = await liteShot && liteCharge && !!fx('.fireball-burst-sprite') && !fx('.fireball-impact-glint') &&
        !fx('.fireball-scorch') && list('.fireball-impact-ring').length === 1 && list('.fireball-impact-plume').length === 1 &&
        Number(fx('.fireball-burst-sprite').dataset.frame) % 2 === 0;
      // 新战斗重置每回合演出预算，验证未标记的攻击仍走刀光。
      b.startBattleFormation(['hound'], 12346);
      await wait(140);
      b.setAnim('full');
      window.V26.setFxFlag('flash', false);
      b.setState({ hand:[{uid:'fx-muted',id:'yujin'}, {uid:'fx-slash',id:'zhanhun'}], energy:3 });
      const mutedShot = b.playCard(0);
      const withoutCastFlash = !!fx('.fireball-fx') && !fx('.fireball-approach-light') && !fx('.fireball-leading-heat');
      const muted = await mutedShot && withoutCastFlash && !!fx('.fireball-muted .fireball-burst-sprite') && !fx('.fireball-impact-glint');
      const slash = b.playCard(0);
      const slashFallback = (!!fx('.skill-fx-slash') || !!fx('.slash-path')) && !fx('.fireball-fx') && await slash;
      return { previewOnly, launched, coldStart, gathering, chargeNoFlame, swirls, heatsUp, moves, tumblingRock, arcFlight, wrappedRock, fallingFlames, layeredWake, fadingWake, detachedAfterHit, atTarget, dealt, completed, lingering, cooled, shockwaves, shapedBlast, fireRain, groundEmbers, cleaned, skipped, off, lite, muted, slashFallback };
    })()`);
    ok('余烬飞弹：裹焰跟随岩芯，火粒脱落后独立下坠；仅命中选定目标', fireball && ['previewOnly','launched','coldStart','chargeNoFlame','gathering','swirls','heatsUp','moves','tumblingRock','arcFlight','wrappedRock','fallingFlames','layeredWake','fadingWake','detachedAfterHit','atTarget','dealt'].every(key => fireball[key]), JSON.stringify(fireball));
    ok('余烬飞弹：冲击环、放射火团、上冲焰柱、火雨与灰烟；不阻挡结算', fireball && ['completed','lingering','cooled','shockwaves','shapedBlast','fireRain','groundEmbers','cleaned'].every(key => fireball[key]), JSON.stringify(fireball));
    ok('余烬飞弹：快速、无闪光、跳过和关闭设置生效；普通攻击仍走刀光', fireball && fireball.lite && fireball.muted && fireball.skipped && fireball.off && fireball.slashFallback);
    const paint = await emberMissilePaintProbe(cdp);
    ok('余烬飞弹：真实像素绘出亮裂纹、橙火、灰烟和新尾焰，图集邻帧不泄漏', paint && paint.rock > 35 && paint.flame > 250 && paint.smoke > 200 && paint.trail > 250 && paint.spill === 0, JSON.stringify(paint));
    ok('余烬飞弹：真实像素绘出石边火焰、弹道下方碎火和外扩火团', paint && paint.mantle > 180 && paint.falls > 35 && paint.lobes > 170, JSON.stringify(paint));

    ok('v3.4.1 定向 E2E 零运行期异常', cdp.errors.length === 0, cdp.errors.slice(0, 3).join(' | '));
  } catch (e) {
    ok('E2E 执行异常', false, String(e && e.stack || e));
  } finally { await cdp.close(); }
  const failed = results.filter((r) => !r.pass);
  console.log('\nSUMMARY ' + (results.length - failed.length) + '/' + results.length + ' passed, ' + failed.length + ' failed');
  process.exit(failed.length ? 1 : 0);
})();

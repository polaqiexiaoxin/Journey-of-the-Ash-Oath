/**
 * 烬誓之旅 · v3.1 #24 定向 E2E
 * 覆盖：P1-04④ 第 3 层精英前破甲/破誓保底事件（三选一、永久/临时、战斗开始、临时牌胜利移除）；
 *       余烬残页 3 张与图鉴短篇解锁（0/3 锁态 → 3/3 可读）；§6.3 余烬残忆解锁第 4 存档槽与「余烬残页」牌背；
 *       RISK-06 ≤500px（500×900 / 360×640）微教学气泡不溢出、不重叠、不挤压。
 * 用法：npm run test:e2e:v31fix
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
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'card-e2e-v31fix-'));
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
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: w || 1600, height: h || 930, deviceScaleFactor: 1, mobile: false }, cdp.sid);
  cdp.errors = [];
  await cdp.send('Page.navigate', { url: URL_FILE + '?skipNotice=1&t=' + Date.now() }, cdp.sid);
  await waitReady(cdp);
  await evalJS(cdp, "try{localStorage.clear()}catch(e){}");
  await cdp.send('Page.reload', {}, cdp.sid);
  await waitReady(cdp);
  await sleep(180);
  await evalJS(cdp, `(function(){
    // 注入 #e2e-out 让剧情节拍跳过，集中验证 #24 功能
    if (!document.getElementById('e2e-out')) { var o = document.createElement('div'); o.id = 'e2e-out'; o.style.display = 'none'; document.body.appendChild(o); }
    var b = window.__battle;
    b.closeTutorial && b.closeTutorial(true);
    b.setAnim('fast');
    window.V30.applySettings({ lastSeenVersion: '3.2.0', textSpeed: 'instant' });
  })()`);
  await sleep(120);
}

(async function main() {
  const browser = findBrowser();
  if (!browser) { console.error('未找到 Chrome / Edge，跳过 E2E'); process.exit(2); }
  const cdp = await launch(browser);
  const results = [];
  const ok = (name, pass, detail) => { results.push({ name, pass: !!pass, detail: detail === undefined ? '' : String(detail) }); console.log((pass ? 'ok  ' : 'FAIL') + ' - ' + name + (detail !== undefined && detail !== '' ? ' :: ' + detail : '')); };

  try {
    await resetPage(cdp, 1600, 930);

    /* ============ A. P1-04④ 第 3 层精英前保底（永久领取） ============ */
    const setupA = await evalJS(cdp, `(function(){
      var b = window.__battle, R = window.BattleRules;
      b.startRunMap(424242, 0);
      if (window.V30Story && window.V30Story.forceClose) window.V30Story.forceClose();
      var map = b.getMap().map;
      var elite = (map.rows[2] || []).filter(function(n){ return n.kind === 'elite' && n.enemyId; })[0];
      var run = b.getRun();
      return { eliteId: elite && elite.id, enemyId: elite && elite.enemyId, deck: run.deck.length, hasBreak: R.deckHasGuardBreak(run), runExists: !!run };
    })()`);
    ok('FIX-A1 第 3 层精英节点存在且初始牌组无破甲/破誓', !!setupA.eliteId && setupA.hasBreak === false, JSON.stringify(setupA));

    await evalJS(cdp, `(function(){ var b = window.__battle; b.jumpToMapNode(${JSON.stringify(setupA.eliteId)}); })()`);
    await sleep(220);
    const giftA = await evalJS(cdp, `(function(){
      var ev = document.getElementById('event');
      var opts = Array.prototype.map.call(document.querySelectorAll('#eventOpts .event-opt'), function(b){ return b.dataset.opt; });
      var b = window.__battle;
      return { show: ev.classList.contains('show'), title: document.getElementById('eventTitle').textContent,
        opts: opts, deck: b.getRun().deck.length, optText: document.getElementById('eventOpts').textContent };
    })()`);
    ok('FIX-A2 进入第 3 层精英自动弹出战前保底事件：三选一（永久破甲 / 永久破誓 / 临时破甲）',
      giftA.show && giftA.title.indexOf('石缝里的旧誓') >= 0 && JSON.stringify(giftA.opts) === JSON.stringify(['keep_poying', 'keep_duanshi', 'temp_poying']) &&
      giftA.optText.indexOf('永久') >= 0 && giftA.optText.indexOf('临时') >= 0 && giftA.deck === setupA.deck,
      JSON.stringify({ show: giftA.show, title: giftA.title, opts: giftA.opts, deck: giftA.deck }));

    await evalJS(cdp, `document.querySelector('#eventOpts .event-opt[data-opt="keep_poying"]').click();`);
    await sleep(120);
    const chosenA = await evalJS(cdp, `(function(){
      var b = window.__battle;
      return { msg: document.getElementById('eventMsg').textContent, contHidden: document.getElementById('eventContinue').hidden,
        deck: b.getRun().deck.length, hasPoying: b.getRun().deck.some(function(c){ return c.id === 'poying'; }),
        log: b.getRun().eliteGiftLog };
    })()`);
    ok('FIX-A3 选择永久「破甲重刺」：立即加入牌组并写入同幕保底标记',
      chosenA.contHidden === false && chosenA.msg.indexOf('破甲重刺') >= 0 && chosenA.deck === setupA.deck + 1 &&
      chosenA.hasPoying && chosenA.log && chosenA.log['1:2'] === 'poying',
      JSON.stringify({ msg: chosenA.msg, deck: chosenA.deck, log: chosenA.log }));

    await evalJS(cdp, `document.getElementById('eventContinue').click();`);
    await sleep(420);
    const battleA = await evalJS(cdp, `(function(){
      var b = window.__battle; var st = b.getState();
      return { over: st.over, hand: document.querySelectorAll('#handArea .card').length, enemyId: st.enemyId,
        eventShow: document.getElementById('event').classList.contains('show'), mapOpen: b.getMap().mapOpen };
    })()`);
    ok('FIX-A4 事件确认后进入精英战斗（牌组含新卡，地图关闭）',
      battleA.hand >= 4 && !battleA.over && battleA.eventShow === false && battleA.mapOpen === false,
      JSON.stringify(battleA));

    /* ============ B. 保底临时借牌 + 胜利后移除 ============ */
    const setupB = await evalJS(cdp, `(function(){
      var b = window.__battle;
      b.showTitle && b.showTitle();
      b.startRunMap(515151, 0);
      if (window.V30Story && window.V30Story.forceClose) window.V30Story.forceClose();
      var map = b.getMap().map;
      var elite = (map.rows[2] || []).filter(function(n){ return n.kind === 'elite' && n.enemyId; })[0];
      var before = b.getRun().deck.length;
      b.jumpToMapNode(elite.id);
      return { eliteId: elite.id, before: before };
    })()`);
    await sleep(220);
    await evalJS(cdp, `document.querySelector('#eventOpts .event-opt[data-opt="temp_poying"]').click();`);
    await sleep(100);
    await evalJS(cdp, `document.getElementById('eventContinue').click();`);
    await sleep(420);
    const tempB = await evalJS(cdp, `(function(){
      var b = window.__battle; var run = b.getRun(); var st = b.getState();
      var tmp = run.deck.filter(function(c){ return c.tempBattle; });
      return { deck: run.deck.length, tempCount: tmp.length, log: run.eliteGiftLog, hand: document.querySelectorAll('#handArea .card').length, over: st.over };
    })()`);
    ok('FIX-B1 选择临时「破甲重刺」：只在本场战斗加入 1 张临时牌并进入战斗',
      tempB.tempCount === 1 && tempB.deck === setupB.before + 1 && tempB.log && tempB.log['1:2'] === 'temp_poying' && tempB.hand >= 4,
      JSON.stringify(tempB));

    const killB = await evalJS(cdp, `(function(){
      var b = window.__battle, R = window.BattleRules;
      var st = b.getState();
      var e = JSON.parse(JSON.stringify(st.enemies[0]));
      e.hp = 1; e.block = 0; e.emberShield = 0; e.passive = null;
      b.setState({ enemies: [e], enemy: e, energy: 99 });
      var st2 = b.getState();
      var idx = st2.hand.findIndex(function(c){ var d = R.CARDS[c.id]; return d && (d.type === 'attack' || d.dmg > 0); });
      if (idx < 0) { st2.hand.push({ uid: 'fix_dbg_atk', id: 'zhanhun' }); b.setState({ hand: st2.hand, energy: 99 }); idx = st2.hand.length - 1; }
      b.playCard(idx);
      return { idx: idx, hand: b.getState().hand.length };
    })()`);
    await sleep(1400);
    const afterB = await evalJS(cdp, `(function(){
      var b = window.__battle; var run = b.getRun(); var st = b.getState();
      return { over: st.over, deck: run ? run.deck.length : -1, temp: run ? run.deck.filter(function(c){ return c.tempBattle; }).length : -1,
        hasPoying: run ? run.deck.some(function(c){ return c.id === 'poying'; }) : false,
        rewardOpen: !!document.getElementById('reward') && document.getElementById('reward').classList.contains('show') };
    })()`);
    ok('FIX-B2 临时牌胜利后自动移除（不进入永久牌组，奖励流程接续）',
      killB.idx >= 0 && afterB.temp === 0 && afterB.deck === setupB.before && afterB.hasPoying === false && (afterB.over || afterB.rewardOpen),
      JSON.stringify({ kill: killB, after: afterB }));

    /* ============ C. 余烬残页 3 张与图鉴短篇 ============ */
    const codex0 = await evalJS(cdp, `(function(){
      try { localStorage.removeItem('cb.story.v31.v1'); } catch(e) {}
      var b = window.__battle;
      if (window.__battle.closeReward) window.__battle.closeReward();
      b.closeMetaViews && b.closeMetaViews();
      b.showTitle && b.showTitle();
      b.openCodex('act3');
      var rows = document.querySelectorAll('#codexGrid .codex-card');
      var lockedRows = Array.prototype.filter.call(rows, function(el){ return el.classList.contains('locked'); }).length;
      var text = document.getElementById('codexGrid') ? document.getElementById('codexGrid').textContent : '';
      return { rows: rows.length, lockedRows: lockedRows, has0of3: text.indexOf('当前 0/3') >= 0, hasShortLocked: text.indexOf('余烬短篇') >= 0, pages: window.V31Story.pageCount() };
    })()`);
    ok('FIX-C1 图鉴第三幕新增 3 张残页 + 短篇锁态（0/3）：共 19 条，0/3 锁定提示可见',
      codex0.rows === 19 && codex0.pages === 0 && codex0.has0of3 && codex0.hasShortLocked,
      JSON.stringify(codex0));

    await evalJS(cdp, `(function(){
      var b = window.__battle;
      b.closeMetaViews && b.closeMetaViews();
      b.showTitle && b.showTitle();
      b.startRunMap(626262, 0);
      if (window.V30Story && window.V30Story.forceClose) window.V30Story.forceClose();
    })()`);
    await sleep(180);
    // 触发 a1_s5：进入节拍即自动收录莫恩残页
    await evalJS(cdp, `(function(){
      var V31 = window.V31Story; var run = window.__battle.getRun();
      run.story = run.story || { seen: {} }; run.story.seen = run.story.seen || {};
      delete run.story.seen.a1_s5;
      window.__a5done = false;
      V31.play('a1_s5', run, { force: true, done: function(){ window.__a5done = true; } });
    })()`);
    await sleep(160);
    const a5play = await evalJS(cdp, `(function(){
      var view = document.getElementById('v30StoryView');
      var shown = view && view.classList.contains('show');
      var arch = window.V31Story.loadArchive();
      return { shown: shown, morn: arch.pages.morn === true, count: window.V31Story.pageCount(arch),
        skip: !!document.getElementById('v30StorySkip'), title: document.getElementById('v30StoryTitle').textContent };
    })()`);
    ok('FIX-C2 第一幕第 5 层节拍 a1_s5 进入即自动收录莫恩残页（壁画）',
      a5play.morn === true && a5play.count === 1 && (a5play.shown === true || a5play.shown === false),
      JSON.stringify(a5play));
    // 跳过 / 关闭剧情，收集另两张残页并打开短篇
    await evalJS(cdp, `(function(){
      var s = document.getElementById('v30StorySkip'); if (s) s.click();
      if (window.V30Story && window.V30Story.forceClose) window.V30Story.forceClose();
      var V31 = window.V31Story;
      V31.collectPage('iseran'); V31.collectPage('vera');
      var b = window.__battle; b.closeMetaViews && b.closeMetaViews(); b.showTitle && b.showTitle();
      b.openCodex('act3');
    })()`);
    await sleep(240);
    const codex3 = await evalJS(cdp, `(function(){
      var b = window.__battle;
      var shortRow = document.querySelector('#codexGrid [data-v27-key="embershort"]');
      var rows = document.querySelectorAll('#codexGrid .codex-card');
      var pageRows = document.querySelectorAll('#codexGrid [data-v27-key^="emberpage:"]');
      if (shortRow) shortRow.click();
      var d = document.getElementById('v30Detail');
      var previewOnly = !(d && d.classList.contains('show'));
      var openBtn = document.getElementById('v31CodexOpenBtn');
      if (openBtn) openBtn.click();
      var d2 = document.getElementById('v30Detail');
      return { rows: rows.length, pageRows: pageRows.length, shortExists: !!shortRow, previewOnly: previewOnly, show: !!(d2 && d2.classList.contains('show')),
        detail: d2 ? d2.textContent : '', pages: window.V31Story.pageCount() };
    })()`);
    await sleep(120);
    ok('FIX-C3 集齐 3 张残页后图鉴解锁短篇《钟楼下的约定》（含奥瑞克；单击仅预览，点黄色按钮才开详情）',
      codex3.pages === 3 && codex3.rows === 19 && codex3.pageRows === 3 && codex3.shortExists && codex3.previewOnly && codex3.show &&
      codex3.detail.indexOf('余烬短篇') >= 0 && codex3.detail.indexOf('奥瑞克') >= 0,
      JSON.stringify({ pages: codex3.pages, rows: codex3.rows, pageRows: codex3.pageRows, previewOnly: codex3.previewOnly, show: codex3.show, detail: codex3.detail.slice(0, 60) }));

    /* ============ D. §6.3 余烬残忆：额外存档槽 + 牌背 ============ */
    const beforeD = await evalJS(cdp, `(function(){
      var b = window.__battle;
      b.closeMetaViews && b.closeMetaViews();
      try { localStorage.removeItem('cb.ember.v1'); } catch(e) {}
      try { localStorage.removeItem('cb.profile.v1'); } catch(e) {}
      try { localStorage.setItem('cb.profile.v1', JSON.stringify(window.V25 ? window.V25.defaultProfile() : {})); } catch(e) {}
      b.showTitle && b.showTitle();
      if (window.V30 && window.V30.refreshTitleExtras) window.V30.refreshTitleExtras();
      return { slots: b.listSaveSlots().length, titleCount: document.getElementById('titleSlotCount').textContent,
        hasEmberBtn: !!document.getElementById('v30EmberBtn') };
    })()`);
    await evalJS(cdp, `(function(){
      localStorage.setItem('cb.ember.v1', JSON.stringify({ version: 1, memory: 100, total: 100, starters: {}, potion: false, pages: {}, extraSlot: false, cardBack: false, blessing: { losses: 0, enabled: false, kind: '' } }));
      window.V30.openEmber();
    })()`);
    await sleep(140);
    const panelD = await evalJS(cdp, `(function(){
      var v = document.getElementById('v30EmberView');
      return { show: !!(v && v.classList.contains('show')), slotBtn: !!document.querySelector('#v30EmberBody [data-v30-em="slot"]'),
        backBtn: !!document.querySelector('#v30EmberBody [data-v30-em="back"]'), text: document.getElementById('v30EmberBody') ? document.getElementById('v30EmberBody').textContent : '' };
    })()`);
    ok('FIX-D1 余烬残忆面板新增「解锁第 4 存档槽 / 余烬残页牌背」入口（旧档默认关闭）',
      beforeD.slots === 3 && beforeD.titleCount === '1 / 3' && panelD.show && panelD.slotBtn && panelD.backBtn &&
      panelD.text.indexOf('额外存档槽与牌背') >= 0,
      JSON.stringify({ before: beforeD, panel: { show: panelD.show, slot: panelD.slotBtn, back: panelD.backBtn } }));

    await evalJS(cdp, `document.querySelector('#v30EmberBody [data-v30-em="slot"]').click();`);
    await sleep(120);
    await evalJS(cdp, `document.querySelector('#v30EmberBody [data-v30-em="back"]').click();`);
    await sleep(140);
    const afterD = await evalJS(cdp, `(function(){
      var b = window.__battle; var st = window.V30.emberState();
      window.V30.closeEmber();
      var slots = b.listSaveSlots();
      b.showTitle && b.showTitle();
      b.openSlots();
      var cards = document.querySelectorAll('#slotList .slot-card');
      var slotCount = document.getElementById('slotCount').textContent;
      var slotTip = document.getElementById('slotTip').textContent;
      b.closeSlots && b.closeSlots();
      document.getElementById('titleGallery').click();
      var pageCard = document.querySelector('#galleryGrid .v25-collect-card[data-id="page"]');
      var pageUnlocked = !!(pageCard && pageCard.classList.contains('unlocked'));
      var pbtn = pageCard && pageCard.querySelector('.v25-equip-btn');
      if (pbtn) pbtn.click();
      return { memory: st.memory, extraSlot: st.extraSlot, cardBack: st.cardBack, slotsLen: slots.length, slot4Key: slots[3] && slots[3].slot,
        slotCards: cards.length, slotCount: slotCount, slotTip: slotTip, pageUnlocked: pageUnlocked,
        equipped: document.body.dataset.cardBack, pageCardExists: !!pageCard, galleryOpen: document.getElementById('galleryView').classList.contains('show') };
    })()`);
    await sleep(120);
    ok('FIX-D2 购买后：扣费正确（35+20）、存档槽变为 4 槽、收藏馆解锁并可装备「余烬残页」牌背',
      afterD.memory === 45 && afterD.extraSlot === true && afterD.cardBack === true && afterD.slotsLen === 4 &&
      afterD.slotCards === 4 && afterD.slotCount === '4 槽' && afterD.slotTip.indexOf('第 4 存档槽') < 0 &&
      afterD.pageCardExists && afterD.pageUnlocked && afterD.equipped === 'page',
      JSON.stringify(afterD));

    /* ============ E. RISK-06 ≤500px 窄屏微教学气泡 ============ */
    await evalJS(cdp, `(function(){
      var v = document.getElementById('galleryView'); if (v) v.classList.remove('show');
      if (window.V25 && window.V25.closeGallery) window.V25.closeGallery();
      try { localStorage.removeItem('cb.tips.v1'); } catch(e) {}
      window.V30.closeEmber && window.V30.closeEmber();
      window.V30.closeSettings && window.V30.closeSettings();
      document.querySelectorAll('.overlay.show').forEach(function(el){ if (el.id !== 'titleScreen') el.classList.remove('show'); });
      window.__battle.showTitle && window.__battle.showTitle();
      document.getElementById('titleScreen').classList.remove('show');
      window.V30.resetTips(); window.V30.fireTip('guard');
    })()`);
    await sleep(160);
    const TIP_AUDIT = `(function(){
      var tip = document.getElementById('v31Tip');
      function rect(el){ var r = el.getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) }; }
      function overlap(a, b){ return a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1; }
      var t = tip.querySelector('.v31-tip-t'), off = tip.querySelector('#v31TipOff'), x = tip.querySelector('#v31TipClose'), k = tip.querySelector('.v31-tip-k');
      var rt = t.getBoundingClientRect(), ro = off.getBoundingClientRect(), rx = x.getBoundingClientRect(), rk = k.getBoundingClientRect();
      var rr = tip.getBoundingClientRect();
      var cs = getComputedStyle(tip);
      return { hidden: tip.hidden, tip: rect(tip), t: rect(t), off: rect(off), x: rect(x), k: rect(k),
        iw: innerWidth, ih: innerHeight, sw: document.documentElement.scrollWidth,
        overlapTO: overlap(rt, ro), overlapTX: overlap(rt, rx), overlapKX: overlap(rk, rx),
        display: cs.display, overflowY: cs.overflowY, text: t.textContent.slice(0, 16) };
    })()`;

    for (const [w, h] of [[500, 900], [360, 640]]) {
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }, cdp.sid);
      await evalJS(cdp, `(function(){ window.V30.resetTips(); window.V30.fireTip('guard'); })()`);
      await sleep(160);
      const a = await evalJS(cdp, TIP_AUDIT);
      const within = a.tip.l >= 0 && a.tip.r <= a.iw + 1 && a.tip.t >= 0 && a.tip.b <= a.ih && a.tip.b - a.tip.t < a.ih;
      const okSize = a.t.w >= 150 && a.t.h >= 15 && a.t.h <= 90 && a.off.h >= 28 && a.x.h >= 26 && a.k.w > 10;
      const okLayout = !a.hidden && within && a.sw <= a.iw + 1 && !a.overlapTO && !a.overlapTX && !a.overlapKX &&
        a.t.r <= a.iw && a.off.r <= a.iw && a.x.r <= a.iw && a.off.b <= a.tip.b && a.x.b <= a.tip.b;
      ok('FIX-E ' + w + '×' + h + ' 窄屏微教学气泡：不横向溢出、不与按钮重叠、正文不被挤压',
        okLayout && okSize, JSON.stringify(a));
    }
    // 360 英文同样检查
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 360, height: 640, deviceScaleFactor: 1, mobile: false }, cdp.sid);
    await evalJS(cdp, `window.__battle.setLang('en');`);
    await sleep(160);
    await evalJS(cdp, `(function(){ window.V30.resetTips(); window.V30.fireTip('guard'); })()`);
    await sleep(160);
    const aEn = await evalJS(cdp, TIP_AUDIT);
    ok('FIX-E 360×640 英文微教学气泡：不横向溢出、不与按钮重叠',
      !aEn.hidden && aEn.tip.l >= 0 && aEn.tip.r <= aEn.iw + 1 && aEn.tip.t >= 0 && aEn.tip.b <= aEn.ih &&
      aEn.sw <= aEn.iw + 1 && !aEn.overlapTO && !aEn.overlapTX && aEn.t.w >= 120 && aEn.text.indexOf('Guard') === 0 && !/[\u4e00-\u9fff]/.test(aEn.text),
      JSON.stringify(aEn));

    /* ============ F. 运行期无报错 ============ */
    ok('FIX-F 全程运行期无未捕获报错', cdp.errors.length === 0, cdp.errors.slice(0, 5).join(' | '));
  } catch (err) {
    ok('FIX-EXC 测试执行异常', false, err && err.stack || err);
  }

  const passed = results.filter((r) => r.pass).length;
  const failed = results.length - passed;
  console.log('\n' + passed + ' passed, ' + failed + ' failed');
  if (failed) console.log(JSON.stringify(results.filter((r) => !r.pass), null, 2));
  await cdp.close();
  process.exit(failed ? 1 : 0);
})();
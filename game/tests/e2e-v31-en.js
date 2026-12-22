/**
 * 烬誓之旅 · v3.1 #19 英文通读定向 E2E（P2-05）
 * 全量扫描：4 角色战斗界面 / 53 张卡牌（基础+升级） / 图鉴 8 个页签 /
 * v3.0 敌人与意图 / v31 全部剧情 Beat 英文文本 / 4 结局与第三幕叙事文本。
 * 断言：英文模式下无 CJK 残留、无 undefined / [object Object]、关键新机制文案为完整英文。
 * 用法：npm run test:e2e:v31en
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
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'card-e2e-v31en-'));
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
async function reloadClean(cdp) {
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 930, deviceScaleFactor: 1, mobile: false }, cdp.sid);
  cdp.errors = [];
  await cdp.send('Page.navigate', { url: URL_FILE + '?skipNotice=1&t=' + Date.now() }, cdp.sid);
  await waitReady(cdp);
  await evalJS(cdp, "try{localStorage.clear()}catch(e){}");
  await cdp.send('Page.reload', {}, cdp.sid);
  await waitReady(cdp);
  await sleep(200);
  await evalJS(cdp, `(function(){
    localStorage.setItem('cb.story.v1', JSON.stringify({ version: 1, prologue: { seen: true, done: true, doneAt: 1766000000000, choices: ['remember'], ending: 'remember' } }));
    localStorage.setItem('cb.story.act3.v1', JSON.stringify({ version: 1, seen: { interlude: true, landing: true, belltower: true, campfire: true }, side: { vera: 'remember', knight: 'reforge', morn: 'name', wanderer: 'accept' }, endings: { seen: { ending_rekindle: 1766000000001, ending_break: 1766000000002, ending_crown: 1766000000003, ending_shore: 1766000000004 }, last: 'ending_shore', trueUnlocked: true } }));
    var b = window.__battle;
    b.closeTutorial && b.closeTutorial(true);
    b.setAnim('full'); b.setLang('en');
    window.V30.applySettings({ lastSeenVersion: '3.2.0', textSpeed: 'instant' });
    b.showTitle && b.showTitle(); window.V30.refreshTitleExtras();
    document.getElementById('titleScreen').classList.add('show');
  })()`);
  await sleep(280);
  await evalJS(cdp, 'window.__enAuditVisible = ' + VIS_AUDIT_FN + ';');
}

/* 在页面内审计“可见元素自有文本”中的 CJK 与异常占位符；跳过语言自称与 test 容器 */
const VIS_AUDIT_FN = `function enAuditVisible(scope){
  function ownText(el){ var s=''; for(var i=0;i<el.childNodes.length;i++){var n=el.childNodes[i]; if(n.nodeType===3) s+=n.nodeValue;} return s.replace(/\\s+/g,' ').trim(); }
  function faded(el){ for(var p=el;p&&p.nodeType===1;p=p.parentElement){ var cs=getComputedStyle(p); if(cs.display==='none'||cs.visibility==='hidden'||parseFloat(cs.opacity)<0.05) return true; } return false; }
  var out=[]; var all=(scope||document).querySelectorAll('*');
  for(var i=0;i<all.length;i++){ var el=all[i], tag=el.tagName; if(tag==='SCRIPT'||tag==='STYLE'||tag==='LINK'||tag==='META'||tag==='BR'||tag==='OPTION') continue; if(el.closest&&el.closest('#enAuditHost')) continue;
    var t=ownText(el); if(!t||faded(el)) continue; var r=el.getBoundingClientRect(); if(r.width<1||r.height<1||r.bottom<=0||r.top>=innerHeight||r.right<=0||r.left>=innerWidth) continue;
    var t2=t.replace(/简体中文|中文/g,''); var chk=/[\\u3400-\\u9fff]/.test(t2)||/undefined|\\[object Object\\]/.test(t2);
    if(chk){ var d=tag.toLowerCase()+(el.id?'#'+el.id:'')+(el.className&&typeof el.className==='string'?'.'+el.className.trim().split(/\\s+/).slice(0,2).join('.'):''); out.push(d+'「'+t2.slice(0,40)+'」'); }
  }
  return out;
}`;

async function main() {
  const browser = findBrowser();
  if (!browser) { console.error('未找到 Chrome / Edge'); process.exit(2); }
  const cdp = await launch(browser);
  let pass = 0, fail = 0; const fails = [];
  const ok = (name, cond, detail) => { if (cond) { pass++; console.log('  ✓ ' + name + (detail ? '（' + detail + '）' : '')); } else { fail++; fails.push(name + (detail ? '：' + detail : '')); console.log('  ✗ ' + name + (detail ? ' — ' + detail : '')); } };
  try {
    await reloadClean(cdp);
    await evalJS(cdp, 'window.__enAuditVisible = ' + VIS_AUDIT_FN + ';');

    /* 1. 全部卡牌（基础 + 升级）英文渲染 */
    const cardRes = await evalJS(cdp, `(function(){
      var host = document.createElement('div'); host.id = 'enAuditHost'; document.body.appendChild(host);
      var R = RULES, bad = [], count = 0;
      Object.keys(R.CARDS).forEach(function(id){
        [false, true].forEach(function(up){
          var c = up ? RULES.upgradeCard(RULES.CARDS[id]) : RULES.CARDS[id];
          if (!c) { bad.push(id + (up ? '+' : '') + ': missing'); return; }
          host.innerHTML = '<div class="card">' + UI.cardInnerHTML(c, { id: id }) + '</div>';
          var txt = host.textContent.replace(/\\s+/g, ' ');
          count++;
          if (/[\\u3400-\\u9fff]/.test(txt)) bad.push(id + (up ? '+' : '') + '：' + txt.slice(0, 70));
          if (/undefined|\\[object Object\\]/.test(txt)) bad.push(id + (up ? '+' : '') + ' undefined');
        });
      });
      host.remove();
      return { count: count, bad: bad };
    })()`);
    ok('EN-01 全卡池 53 张（基础+升级）英文文案无 CJK/无 undefined', cardRes.bad.length === 0, `${cardRes.count} 张` + (cardRes.bad.length ? '；问题：' + cardRes.bad.slice(0, 4).join(' | ') : ''));

    /* 2. v3.0 新卡英文机制关键词覆盖 */
    const kwRes = await evalJS(cdp, `(function(){
      var checks = [['shahen','Scorch'],['yujin_bizhang','Ember Shield'],['duanchao_yinran','Detonate'],['buxi_bilei','all enemies'],['shihuo_qiang','extra damage'],['huichao_hufu','Block'],['chaoluo_zhan','Scorch'],['wangzuo_yuwen','draw'],['nichaobu','Ember Shield'],['shiyue_huixiang','Attack was played'],['huijin_xiji','Exhaust'],['bumie_yuhuo','kills'],['canwang_caijue','Exhaust'],['chaoxia_diyu','Weak'],['poye_zhiren','Guard'],['zhongshi_bilei','Block']];
      var host = document.createElement('div'); host.id = 'enAuditHost'; document.body.appendChild(host); var bad = [];
      checks.forEach(function(it){ var c = RULES.CARDS[it[0]]; host.innerHTML = '<div class="card">' + UI.cardInnerHTML(c, { id: it[0] }) + '</div>'; if (host.textContent.indexOf(it[1]) < 0) bad.push(it[0] + ' 缺少 ' + it[1]); });
      host.remove(); return bad;
    })()`);
    ok('EN-02 16 张 v3.0 新卡英文描述覆盖核心机制词', kwRes.length === 0, kwRes.join(' | ') || '16/16');

    /* 3. 图鉴 8 个页签 */
    const tabs = ['cards', 'relics', 'potions', 'enemies', 'keywords', 'characters', 'collection', 'act3'];
    for (const tab of tabs) {
      await evalJS(cdp, `window.__battle.openCodex('${tab}');`); await sleep(260);
      const r = await evalJS(cdp, `(function(){
        var v = document.getElementById('codexView');
        if (!v || !v.classList.contains('show')) return { open: false, bad: ['not open'], n: 0 };
        var bad = window.__enAuditVisible(v).slice(0, 6);
        var countEl = document.getElementById('codexCount');
        var n = document.querySelectorAll('#codexGrid .codex-card').length;
        return { open: true, bad: bad, n: n, count: countEl ? countEl.textContent : '' };
      })()`);
      ok(`EN-03 图鉴页签「${tab}」英文无 CJK/截断`, r.open && r.bad.length === 0 && r.n > 0, `${r.n} 项` + (r.bad.length ? '；' + r.bad.join(' | ') : ''));
      await evalJS(cdp, `(function(){ var v=document.getElementById('codexView'); var c=document.getElementById('codexClose'); if(c) c.click(); v && v.classList.remove('show'); })()`); await sleep(100);
    }

    /* 4. 四角色战斗界面 */
    for (const ch of ['knight', 'mage', 'apostle', 'wanderer']) {
      await reloadClean(cdp);
      await evalJS(cdp, `(function(){ startRun(12346, 0, { charId: '${ch}', showTutorial: false, autoBattle: true }); })()`); await sleep(220);
      await evalJS(cdp, `(function(){ var b=window.__battle; var m=b.getMap().map; b.jumpToMapNode(m.rows[0][0].id); })()`); await sleep(360);
      await evalJS(cdp, "window.V30Story && window.V30Story.forceClose && window.V30Story.forceClose();"); await sleep(180);
      const r = await evalJS(cdp, `(function(){
        var st = window.__battle.getState();
        var bad = window.__enAuditVisible(document).slice(0, 8);
        return { bad: bad, hand: document.querySelectorAll('#handArea .card').length, over: st.over };
      })()`);
      ok(`EN-04 角色「${ch}」战斗界面与起手牌英文无 CJK`, r.bad.length === 0 && r.hand >= 4 && !r.over, `手牌 ${r.hand}` + (r.bad.length ? '；' + r.bad.join(' | ') : ''));
    }

    /* 5. v3.0 全部敌人 + 意图/特性（含 #18 变体与墓誓仪轨） */
    await reloadClean(cdp);
    await evalJS(cdp, "startRun(12346, 0, { charId: 'wanderer', showTutorial: false, autoBattle: true });"); await sleep(200);
    const enemyIds = await evalJS(cdp, "Object.keys(RULES.ENEMIES)");
    for (const eid of enemyIds) {
      await evalJS(cdp, `(function(){ var b=window.__battle; b.startBattle('${eid}', 12346); })()`); await sleep(320);
      const r = await evalJS(cdp, `(function(){
        window.V30Story && window.V30Story.forceClose && window.V30Story.forceClose();
        var st = window.__battle.getState(); var e = st.enemy || (st.enemies && st.enemies[0]);
        var txt = document.querySelector('#enemyArea') ? document.querySelector('#enemyArea').innerText : '';
        var bad = window.__enAuditVisible(document).slice(0, 6);
        return { bad: bad, name: e ? (e.nameEn || e.name) : '', trait: !!(e && e.trait), intent: (e && e.intent && (e.intent.name || e.intent.type)) || '' };
      })()`);
      ok(`EN-05 敌人「${eid}」意图/特性/名称英文无 CJK`, r.bad.length === 0, (r.name || '') + (r.trait ? ' + trait' : '') + (r.bad.length ? '；' + r.bad.join(' | ') : ''));
    }

    /* 6. v31 剧情 Beat 与 4 结局 / 第三幕叙事英文数据 */
    const storyRes = await evalJS(cdp, `(function(){
      var out = { beats: 0, bad: [], narration: 0, endings: 0 };
      function chk(tag, txt){ if (txt && typeof txt === 'string' && /[\\u3400-\\u9fff]/.test(txt)) out.bad.push(tag + '：' + txt.slice(0, 30)); if (txt === undefined || txt === null) out.bad.push(tag + ' missing'); }
      var S = window.V31Story;
      Object.keys(S.BEATS).forEach(function(id){
        var beat = S.BEATS[id]; out.beats++;
        chk(id + '.titleEn', beat.titleEn);
        Object.keys(beat.lines || {}).forEach(function(h){ S.beatLines(id, h, { mark: false, veil: 0 }).forEach(function(ln, i){ chk(id + '#' + i + '.en', ln.en); }); });
        if (beat.choice) {
          chk(id + '.choice.promptEn', beat.choice.promptEn);
          (beat.choice.options || []).forEach(function(o){ chk(id + '.' + o.id + '.en', o.en); chk(id + '.' + o.id + '.descEn', o.descEn); });
        }
      });
      var V = window.V30Story;
      Object.keys(V.NARRATION || {}).forEach(function(k){
        var n = V.NARRATION[k]; out.narration++;
        chk('narration.' + k + '.titleEn', n.titleEn);
        (n.lines || n.pages || []).forEach(function(ln, i){ chk('narration.' + k + '#' + i, ln.en || ln.textEn || ln); });
      });
      Object.keys(V.SIDE_DEFS || {}).forEach(function(id){
        var d = V.SIDE_DEFS[id]; chk('side.' + id + '.titleEn', d.titleEn);
        (d.intro || d.lines || []).forEach(function(ln, i){ chk('side.' + id + '#' + i, ln.en || ln); });
        if (d.choice) { chk('side.' + id + '.promptEn', d.choice.promptEn); (d.choice.options || []).forEach(function(o){ chk('side.' + id + '.' + o.id, o.en); chk('side.' + id + '.' + o.id + '.descEn', o.descEn); }); }
        Object.keys(d.resultEn || {}).forEach(function(k){ chk('side.' + id + '.resultEn.' + k, d.resultEn[k]); });
      });
      Object.keys(V.ENDINGS || {}).forEach(function(id){
        var e = V.ENDINGS[id]; out.endings++;
        chk('ending.' + id + '.titleEn', e.titleEn); chk('ending.' + id + '.toneEn', e.toneEn);
        (e.lines || []).forEach(function(ln, i){ chk('ending.' + id + '#' + i, ln.en); });
      });
      return out;
    })()`);
    ok('EN-06 全部 v31 剧情 Beat 台词/选项英文完整无 CJK', storyRes.bad.filter((x) => !x.startsWith('ending')).length === 0, `${storyRes.beats} 幕 / ${storyRes.narration} 叙事` + (storyRes.bad.filter((x) => !x.startsWith('ending')).length ? '；' + storyRes.bad.filter((x) => !x.startsWith('ending')).slice(0, 5).join(' | ') : ''));
    ok('EN-07 四条结局英文标题/基调/正文完整无 CJK', storyRes.endings === 4 && storyRes.bad.filter((x) => x.startsWith('ending')).length === 0, `${storyRes.endings} 结局` + (storyRes.bad.filter((x) => x.startsWith('ending')).length ? '；' + storyRes.bad.filter((x) => x.startsWith('ending')).slice(0, 4).join(' | ') : ''));

    /* 7. 云同步标记：设置高级页默认折叠 + 实验性/可选文案（中英） */
    await evalJS(cdp, "window.__battle.setLang('zh'); window.__battle.openSettings(); document.getElementById('v31SetTab-adv').click();"); await sleep(260);
    const singleZh = await evalJS(cdp, `(function(){
      var ids = ['v31CloudFold', 'setCloudRow', 'setCloud', 'setCloudNick', 'cloudPushSave', 'cloudPullSave', 'cloudBoardBtn', 'cloudStatus', 'cloudBoardView'];
      var leaked = ids.filter(function (id) { return !!document.getElementById(id); });
      var pane = document.getElementById('v31SetPane-adv');
      return { leaked: leaked, hasLang: !!document.getElementById('langOpts'), hasScale: !!document.getElementById('scaleOpts'), note: pane ? pane.textContent : '', hasApi: typeof window.BattleApi !== 'undefined', hasCloudFn: typeof window.__battle.getCloudState !== 'undefined' };
    })()`);
    ok('EN-08 联网功能已移除：设置与 DOM 无云端战绩 / 排行榜 / 云存档入口', singleZh.leaked.length === 0 && !singleZh.hasApi && !singleZh.hasCloudFn, singleZh.leaked.join(',') + '|api=' + singleZh.hasApi);
    ok('EN-09 高级页保留语言 / 缩放并显示纯单机离线说明', singleZh.hasLang && singleZh.hasScale && singleZh.note.indexOf('纯单机离线运行') >= 0 && singleZh.note.indexOf('无账号、云存档或在线排行榜') >= 0, singleZh.note.replace(/\\s+/g, ' ').slice(0, 100));
    await evalJS(cdp, "window.__battle.setLang('en');"); await sleep(300);
    await evalJS(cdp, "document.getElementById('v31SetTab-adv').click();"); await sleep(120);
    const singleEn = await evalJS(cdp, `(function(){
      var pane = document.getElementById('v31SetPane-adv');
      var txt = pane ? pane.textContent.replace(/\\s+/g, ' ').trim() : '';
      return { txt: txt, bad: window.__enAuditVisible(document).slice(0, 4), cloudUi: /Cloud records|Leaderboard · Top|experimental|optional/i.test(txt) };
    })()`);
    ok('EN-10 英文高级页单机说明完整、无云端入口文案且无 CJK', /Offline single-player/i.test(singleEn.txt) && /no account, cloud saves or online leaderboards/i.test(singleEn.txt) && !singleEn.cloudUi && singleEn.bad.length === 0, singleEn.txt.slice(0, 130) + (singleEn.bad.length ? '；' + singleEn.bad.join(' | ') : ''));

    /* 8. 全流程无脚本报错 */
    ok('EN-11 全程无脚本报错', cdp.errors.length === 0, cdp.errors.slice(0, 2).join(' | ').slice(0, 180));
  } finally {
    await cdp.close();
  }
  console.log(`E2E-V31-EN: ${pass} passed, ${fail} failed`);
  if (fail) { console.log(fails.join('\n')); process.exit(1); }
}
main().catch((e) => { console.error(e && e.stack || e); process.exit(1); });
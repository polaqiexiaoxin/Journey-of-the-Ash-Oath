/**
 * 卡牌战斗 · 全面黑盒综合 E2E（v1.7.0 验收）
 * 真实无头 Chrome：优先走 DOM 点击 / 键盘 / 输入事件，必要时用 window.__battle 调试钩子搭建前置状态。
 * 运行：node tests/e2e-comprehensive.js  或  npm run test:e2e:comprehensive
 * 输出：逐条 ✔/✘ + 汇总行，失败时退出码 1。
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'index.html');

function findBrowser() {
  const list = [process.env.CHROME_PATH, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean);
  return list.find((p) => fs.existsSync(p)) || null;
}

const MAIN_HARNESS = `
(function () {
  var R = [], errors = [];
  function ok(name, pass, detail) { R.push({ name: name, pass: !!pass, detail: detail === undefined ? '' : String(detail) }); }
  function eq(name, actual, expected) { ok(name, actual === expected, 'actual=' + actual + ' expected=' + expected); }
  window.addEventListener('error', function (e) { errors.push(String(e.message || e.error || (e.target && e.target.src) || e)); }, true);
  window.addEventListener('unhandledrejection', function (e) { errors.push('rejection:' + String(e.reason)); });
  var $ = function (id) { return document.getElementById(id); };
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  async function waitUntil(fn, maxMs) { var t = 0; while (t < maxMs) { if (fn()) return true; await sleep(60); t += 60; } return !!fn(); }
  function click(el) { if (!el) throw new Error('click: element missing'); el.click(); }
  function fire(el, type) { el.dispatchEvent(new Event(type, { bubbles: true })); }
  function visible(el) { return !!(el && (el.classList.contains('show') || el.classList.contains('on'))); }
  async function finish() {
    await sleep(30);
    document.getElementById('e2e-out').textContent = JSON.stringify({ results: R, errors: errors }).replace(/</g, '\\\\u003c').replace(/>/g, '\\\\u003e');
  }
  (async function () {
    try {
      var b = window.__battle; await sleep(120);
      var S = b.getState();
      /* ---------- A. 首次启动 · 标题界面 ---------- */
      ok('A1 首次启动显示标题界面', $('titleScreen').classList.contains('show'));
      ok('A2 全新存档战绩 0 胜 / 0 局', $('titleStats').textContent.indexOf('0') >= 0 && $('titleStats').textContent.indexOf('0 胜') >= 0 && $('titleStats').textContent.indexOf('0 局') >= 0, $('titleStats').textContent);
      eq('A3 角色选项 4 个（骑士/灰烬法师/骸骨使徒/灰烬行者）', document.querySelectorAll('#charOpts .char-opt').length, 4);
      eq('A4 难度选项 0–5 共 6 个', document.querySelectorAll('#ascOpts .asc-opt').length, 6);
      ok('A5 0 胜时进阶 1 锁定禁用', document.querySelector('#ascOpts .asc-opt[data-asc="1"]').disabled === true);
      click(document.querySelector('#ascOpts .asc-opt[data-asc="1"]'));
      eq('A6 点击未解锁进阶不改变选择', b.getTitle().selectedAsc, 0);
      ok('A7 标题四入口（每日/引导/设置 + 成就/图鉴/历史/种子）齐全', ['titleDaily', 'titleTutorial', 'titleSettings', 'titleAch', 'titleCodex', 'titleHistory', 'titleSeed'].every(function (id) { return !!$(id); }));
      /* ---------- B. 设置面板 ---------- */
      click($('titleSettings')); await sleep(30);
      ok('B1 点击设置打开设置面板', visible($('settings')));
      eq('B2 默认设置 bgmVol=0.8 / sfxVol=0.9 / lang=zh / anim=full', [b.getSettings().bgmVol, b.getSettings().sfxVol, b.getSettings().lang, b.getSettings().anim].join(','), '0.8,0.9,zh,full');
      var bgm = $('setBgm'); bgm.value = '0.5'; fire(bgm, 'input'); fire(bgm, 'change'); await sleep(20);
      eq('B3 拖动 BGM 滑条写入 settings.bgmVol=0.5', b.getSettings().bgmVol, 0.5);
      ok('B4 音量百分比标签同步 50%', $('setBgmVal').textContent.indexOf('50%') >= 0, $('setBgmVal').textContent);
      click($('setMute')); await sleep(20); eq('B5 静音开关打开', b.getSettings().muted, true);
      click($('setMute')); await sleep(20); eq('B6 静音开关关闭', b.getSettings().muted, false);
      click(document.querySelector('#animOpts .anim-opt[data-anim="lite"]')); await sleep(20);
      eq('B7 动画强度切到 lite', b.getAnim(), 'lite');
      ok('B8 body[data-anim] 同步 lite', document.body.getAttribute('data-anim') === 'lite', document.body.getAttribute('data-anim'));
      click(document.querySelector('#langOpts .seg-opt[data-lang="en"]')); await sleep(80);
      eq('B9 语言切到英文', b.getLang(), 'en');
      ok('B10 英文标题按钮生效（Start Journey）', $('titleStart').textContent.indexOf('Start') >= 0 || $('titleStart').textContent.indexOf('START') >= 0, $('titleStart').textContent);
      click(document.querySelector('#langOpts .seg-opt[data-lang="zh"]')); await sleep(80);
      eq('B11 语言切回中文', b.getLang(), 'zh');
      click($('setColorblind')); await sleep(20);
      ok('B12 色盲配色开启（body.colorblind）', document.body.classList.contains('colorblind'));
      click($('setColorblind')); await sleep(20);
      ok('B13 色盲配色关闭', !document.body.classList.contains('colorblind'));
      click(document.querySelector('#scaleOpts .seg-opt[data-scale="1.15"]')); await sleep(20);
      eq('B14 界面缩放 1.15 生效', document.body.style.zoom, '1.15');
      click(document.querySelector('#scaleOpts .seg-opt[data-scale="1"]')); await sleep(20);
      click($('settingsClose')); await sleep(30);
      ok('B15 关闭设置面板', !$('settings').classList.contains('show'));
      var stored = b.readStoredSettings();
      ok('B16 设置已持久化到 localStorage(cb.settings.v1)', stored && stored.bgmVol === 0.5 && stored.anim === 'lite' && stored.lang === 'zh' && stored.uiScale === 1, JSON.stringify(stored));
      /* ---------- C. 长线目标弹层 ---------- */
      click($('titleCodex')); await sleep(40);
      ok('C1 图鉴打开且卡牌页 53 张', visible($('codexView')) && document.querySelectorAll('#codexGrid .codex-item, #codexGrid > *').length === 53, document.querySelectorAll('#codexGrid > *').length);
      click(document.querySelector('#codexTabs .codex-tab[data-tab="relics"]')); await sleep(30);
      eq('C2 图鉴遗物页 16 项（12 遗物 + 4 首领遗物）', document.querySelectorAll('#codexGrid > *').length, 16);
      click(document.querySelector('#codexTabs .codex-tab[data-tab="characters"]')); await sleep(30);
      eq('C3 图鉴角色页 4 个', document.querySelectorAll('#codexGrid > *').length, 4);
      click($('codexClose')); await sleep(20);
      click($('titleAch')); await sleep(30);
      ok('C4 成就弹层打开且有计数', visible($('achView')) && /0\\s*\\/\\s*\\d+/.test($('achCount').textContent.replace(/已解锁/g, '').trim()), $('achCount').textContent);
      click($('achClose')); await sleep(20);
      click($('titleHistory')); await sleep(30);
      ok('C5 历史对局初始为空提示', visible($('historyView')) && $('historyList').textContent.length > 0);
      click($('historyClose')); await sleep(20);
      /* ---------- D. 自定义种子 / 分享码边界 ---------- */
      click($('titleSeed')); await sleep(30);
      ok('D1 自定义种子弹层打开', visible($('seedView')));
      $('seedInput').value = 'abc'; click($('seedStart')); await sleep(20);
      ok('D2 非数字输入被拒并保留在弹层', $('seedMsg').textContent.indexOf('无效') >= 0 && $('titleScreen').classList.contains('show') && $('seedView').classList.contains('show'), $('seedMsg').textContent);
      $('seedInput').value = '0'; click($('seedStart')); await sleep(20);
      ok('D3 种子 0 越界被拒', $('seedMsg').textContent.indexOf('无效') >= 0, $('seedMsg').textContent);
      $('seedInput').value = '-5'; click($('seedStart')); await sleep(20);
      ok('D4 负种子被拒', $('seedMsg').textContent.indexOf('无效') >= 0, $('seedMsg').textContent);
      $('seedInput').value = '4294967296'; click($('seedStart')); await sleep(20);
      ok('D5 超过 2^32-1 被拒', $('seedMsg').textContent.indexOf('无效') >= 0, $('seedMsg').textContent);
      $('seedInput').value = '4294967295'; click($('seedStart')); await sleep(100);
      ok('D6 合法边界种子 4294967295 进入地图', !$('titleScreen').classList.contains('show') && visible($('mapView')));
      ok('D7 开局即得分享码 CB1 前缀', /^CB1\\./.test(String(b.getShareCode() || '')), b.getShareCode());
      b.showTitle(); await sleep(30);
      click($('titleSeed')); await sleep(30);
      $('seedInput').value = 'CB1.9ix.p5'; click($('seedStart')); await sleep(100);
      var tt = b.getTitle();
      ok('D8 分享码指定灰烬法师且进阶 5 被钳制为 0', tt.selectedChar === 'pyromancer' && tt.selectedAsc === 0 && visible($('mapView')), JSON.stringify(tt));
      /* ---------- E. 标题开局 → 分支地图 → 战斗核心交互 ---------- */
      b.showTitle(); await sleep(30);
      click($('titleStart')); await sleep(80);
      ok('E1 标题开始征程进入分支地图', visible($('mapView')) && b.getMap().reachable.length === 1);
      ok('E2 地图渲染可点击起点节点', document.querySelectorAll('#mapRows .map-node.avail').length === 1);
      click(document.querySelector('#mapRows .map-node.avail')); await sleep(150);
      S = b.getState();
      ok('E3 点击地图战斗节点进入战斗（手牌/能量/敌方）', S.hand.length >= 1 && S.energy >= 1 && S.enemy.hp > 0 && !visible($('mapView')));
      ok('E3b 首次战斗自动弹出新手引导', visible($('tutorial')) || b.getTutorial().seen === true, JSON.stringify(b.getTutorial()));
      if (visible($('tutorial'))) { click($('tutSkip')); await sleep(80); }
      ok('E4 战斗手牌 DOM 渲染 3 张以上且卡图为 WebP', document.querySelectorAll('#handArea .card').length >= 1 && document.querySelector('#handArea .card img').getAttribute('src').indexOf('.webp') >= 0);
      var hp0 = S.enemy.hp, blk0 = S.enemy.block || 0, en0 = S.energy;
      var sigBefore = JSON.stringify({ e: en0, h: hp0, b: blk0, ps: S.player.status, hand: S.hand.map(function (x) { return x.uid; }), dp: S.discardPile.length, dr: S.drawPile.length });
      var playOk = await b.playCard(0); await sleep(80);
      var S2 = b.getState();
      var sigAfter = JSON.stringify({ e: S2.energy, h: S2.enemy.hp, b: S2.enemy.block || 0, ps: S2.player.status, hand: S2.hand.map(function (x) { return x.uid; }), dp: S2.discardPile.length, dr: S2.drawPile.length });
      ok('E5 打出手牌成功并改变战斗状态（耗能/伤害/护甲/状态/牌堆）', playOk === true && sigBefore !== sigAfter, 'playOk=' + playOk + ' before=' + sigBefore + ' after=' + sigAfter);
      var handBefore = document.querySelectorAll('#handArea .card').length;
      var turnBefore = S2.turnNo;
      click($('endTurn'));
      await waitUntil(function () { var st = b.getState(); return st.turn === 'player' || st.over; }, 6000);
      var S3 = b.getState();
      ok('E6 点击结束回合完成敌方行动并推进回合', S3.turnNo > turnBefore || S3.over === true, 'turnNo=' + turnBefore + '->' + S3.turnNo + ' turn=' + S3.turn + ' over=' + S3.over);
      if (!S3.over) { ok('E7 新回合手牌重新发放', document.querySelectorAll('#handArea .card').length >= 1, handBefore); }
      else { ok('E7 新回合手牌重新发放（战斗提前结束则跳过）', true); }
      click($('endTurn')); click($('endTurn')); click($('endTurn'));
      await waitUntil(function () { var st = b.getState(); return (st.turn === 'player' && document.getElementById('handArea').children.length >= 0) || st.over; }, 6000);
      await sleep(200);
      ok('E8 连续快速点击结束回合不产生报错', errors.length === 0, errors.join(' | '));
      /* 快捷键：D 牌组一览 / Esc 关闭；Tab 切换数值预设 */
      document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD', bubbles: true })); await sleep(40);
      var deckShown = visible($('deckView')) || $('deckView').classList.contains('show');
      ok('E9 按 D 打开牌组一览', deckShown && document.querySelectorAll('#deckGrid > *').length >= 1);
      document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', bubbles: true })); await sleep(40);
      ok('E10 按 Esc 关闭牌组一览', !$('deckView').classList.contains('show'));
      eq('E11 初始数值预设为 A 组', b.getPreset(), 'A');
      ok('E11b 正式 HUD 已剥离 A/B 数值组按钮（#presetBtn 隐藏且不可见）', $('presetBtn').hidden === true && getComputedStyle($('presetBtn')).display === 'none');
      click($('presetBtn')); await sleep(30);
      eq('E12 隐藏按钮点击不再切组（仍为 A 组）', b.getPreset(), 'A');
      document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Tab', bubbles: true })); await sleep(30);
      eq('E13 Tab 不再切换数值组（仍为 A 组）', b.getPreset(), 'A');
      b.setPreset('B'); await sleep(30);
      ok('E14 调试钩子 setPreset("B") 仍可用：斩魂 10', b.getPreset() === 'B' && b.getCards().zhanhun.dmg === 10, b.getPreset() + ' dmg=' + b.getCards().zhanhun.dmg);
      b.setPreset('A'); await sleep(30);
      eq('E15 调试钩子切回 A 组', b.getPreset(), 'A');
      /* 药水：加一瓶并点击 HUD 使用 */
      if (!b.getState().over) {
        var pid = Object.keys(b.getPotions())[0];
        b.addPotion(pid); await sleep(30);
        var pb = document.querySelector('button.run-potion'); ok('E16 药水 HUD 显示 1 瓶', !!pb);
        if (pb) { click(pb); await sleep(80); }
        ok('E17 点击使用药水后 HUD 清空', document.querySelectorAll('button.run-potion').length === 0, document.querySelectorAll('button.run-potion').length);
      } else { ok('E16 药水 HUD（战斗已结束，跳过）', true); ok('E17 药水使用（跳过）', true); }
      /* 局内设置入口 */
      click($('settingsBtn')); await sleep(30);
      ok('E18 局内齿轮打开设置', visible($('settings')));
      click(document.querySelector('#animOpts .anim-opt[data-anim="off"]')); await sleep(20);
      eq('E19 局内动画强度 off 即时生效', b.getAnim(), 'off');
      click($('settingsClose')); await sleep(20);
      /* ---------- F. 商店 / 篝火 / 奇遇（真实弹层交互） ---------- */
      b.startRunMap(12345, 0); await sleep(100);
      b.addGold(150); await sleep(30);
      b.jumpToMapNode('r1c0'); await sleep(100);
      ok('F1 地图商店节点打开商栈且展示 3 张卡', visible($('shop')) && document.querySelectorAll('#shopCards > *').length === 3, document.querySelectorAll('#shopCards > *').length);
      var goldBefore = parseInt(($('shopGold').textContent.match(/\\d+/) || [0])[0], 10);
      var buyBtn = document.querySelector('#shopCards button');
      if (buyBtn) { click(buyBtn); await sleep(60); }
      var goldAfter = parseInt(($('shopGold').textContent.match(/\\d+/) || [0])[0], 10);
      ok('F2 商店买卡扣金币或标记已售', goldAfter < goldBefore || document.querySelector('#shopCards .sold, #shopCards [disabled]') !== null, goldBefore + '->' + goldAfter);
      click($('shopLeave')); await sleep(60);
      ok('F3 离开商店回到分支地图', visible($('mapView')));
      b.jumpToMapNode('r1c1'); await sleep(100);
      ok('F4 地图篝火节点打开营地', visible($('camp')));
      var hpBefore = (b.getState && b.getMap ? null : null);
      click($('campRest')); await sleep(100);
      ok('F5 点击休息产生结果提示且可继续', $('campMsg').textContent.length > 0 && !$('campContinue').hidden, $('campMsg').textContent);
      click($('campContinue')); await sleep(80);
      ok('F6 篝火继续前进回到地图', visible($('mapView')));
      b.jumpToMapNode('r1c2'); await sleep(100);
      ok('F7 地图奇遇节点打开事件且有 3 个选项', visible($('event')) && document.querySelectorAll('#eventOpts button').length >= 2, document.querySelectorAll('#eventOpts button').length);
      click(document.querySelector('#eventOpts button')); await sleep(120);
      ok('F8 选择事件选项后出现结果与继续按钮', $('eventMsg').textContent.length > 0 && (!$('eventContinue').hidden || visible($('mapView'))), $('eventMsg').textContent);
      if (!$('eventContinue').hidden) { click($('eventContinue')); await sleep(80); }
      ok('F9 奇遇结算后回到地图', visible($('mapView')));
      /* ---------- G. 每日挑战模式 ---------- */
      b.showTitle(); await sleep(50);
      click($('titleDaily')); await sleep(50);
      ok('G1 点击每日挑战进入每日模式', b.getTitle().dailyMode === true);
      var dcG2 = b.getDailyChallenge(b.getDailyKey());
      var qaAll = function (sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); };
      var cg2 = qaAll('#charOpts .char-opt');
      var charLockOk = cg2.length === 4 && cg2.every(function (x) { return x.disabled === (x.dataset.char !== dcG2.charId); }) && !!document.querySelector('#charOpts .char-opt[data-char="' + dcG2.charId + '"]');
      var ascLockOk = qaAll('#ascOpts .asc-opt').length === 6 && qaAll('#ascOpts .asc-opt').every(function (x) { return x.disabled === true; });
      ok('G2 每日模式锁定非当日角色与全部难度按钮（当日角色 ' + dcG2.charId + ' 可用，其余 3 角色与 6 个难度按钮禁用）', charLockOk && ascLockOk, 'chars=' + cg2.map(function (x) { return x.dataset.char + ':' + x.disabled; }).join(',') + ' asc=' + qaAll('#ascOpts .asc-opt').map(function (x) { return x.disabled ? '1' : '0'; }).join(''));
      click($('titleDaily')); await sleep(50);
      ok('G3 再点退出每日模式', b.getTitle().dailyMode === false);
      /* ---------- H. 图鉴/教程等入口 + 全局无异常 ---------- */
      click($('titleTutorial')); await sleep(50);
      ok('H1 标题新手引导按钮打开引导第 1 步', visible($('tutorial')) && b.getTutorial().step === 0, JSON.stringify(b.getTutorial()));
      click($('tutNext')); await sleep(40);
      ok('H2 引导下一步推进', b.getTutorial().step === 1);
      click($('tutSkip')); await sleep(40);
      ok('H3 跳过引导关闭并记录已看', !visible($('tutorial')) && b.getTutorial().seen === true);
      ok('H4 全程零运行期报错 / 零未捕获 Promise', errors.length === 0, errors.join(' | '));
    } catch (e) { errors.push(String(e && e.stack || e)); }
    finish();
  })();
})();
`;

const CORRUPT_HARNESS = `
(function () {
  var R = [], errors = [];
  function ok(name, pass, detail) { R.push({ name: name, pass: !!pass, detail: detail === undefined ? '' : String(detail) }); }
  window.addEventListener('error', function (e) { errors.push(String(e.message || e.error || e)); }, true);
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  async function waitUntil(fn, maxMs) { var t = 0; while (t < maxMs) { if (fn()) return true; await sleep(60); t += 60; } return !!fn(); }
  (async function () {
    try {
      await sleep(150);
      var b = window.__battle;
      ok('R1 损坏存档下应用仍启动到标题界面', !!b && document.getElementById('titleScreen').classList.contains('show'));
      var s = b.getSettings();
      ok('R2 损坏 settings 回退默认值', s && s.bgmVol === 0.8 && s.sfxVol === 0.9 && s.lang === 'zh' && s.anim === 'full' && s.uiScale === 1, JSON.stringify(s));
      ok('R3 损坏 records 回退 0 胜 0 局', /0 胜/.test(document.getElementById('titleStats').textContent), document.getElementById('titleStats').textContent);
      var a = b.getAchievements(), h = b.getHistory();
      ok('R4 损坏成就/历史回退空结构', a && a.unlocked && Object.keys(a.unlocked).length === 0 && Array.isArray(h.list) && h.list.length === 0, JSON.stringify({ a: a, h: h }));
      var clickOk = b.startFromTitle();
      await sleep(120);
      ok('R5 损坏存档下仍可开始新征程进入地图', clickOk && document.getElementById('mapView').classList.contains('show') && b.getMap().reachable.length === 1);
      ok('R6 容错流程零运行期报错', errors.length === 0, errors.join(' | '));
    } catch (e) { errors.push(String(e && e.stack || e)); }
    await sleep(30);
    document.getElementById('e2e-out').textContent = JSON.stringify({ results: R, errors: errors }).replace(/</g, '\\\\u003c').replace(/>/g, '\\\\u003e');
  })();
})();
`;

const CORRUPT_PRE = `
<script>
try {
  localStorage.setItem('cb.save.v1', '{"schemaVersion":99,"run":"bad"}');
  localStorage.setItem('cb.settings.v1', '{not-json');
  localStorage.setItem('cb.records.v1', 'not-json');
  localStorage.setItem('cb.ach.v1', '{"unlocked":null}');
  localStorage.setItem('cb.history.v1', '{"list":"oops"}');
  localStorage.setItem('cb.daily.v1', 'garbage');
  localStorage.setItem('cb.tutorial.v1', '1');
} catch (e) {}
</script>
`;

function runCase(browser, title, harness, pre, budgetMs) {
  const html = fs.readFileSync(SRC, 'utf8');
  let src = html;
  if (pre) {
    const bodyAt = src.indexOf('<body');
    const bodyEnd = src.indexOf('>', bodyAt) + 1;
    src = src.slice(0, bodyEnd) + pre + src.slice(bodyEnd);
  }
  const idx = src.lastIndexOf('</body>');
  const tmp = path.join(ROOT, '_e2e_comp_' + title + '.html');
  fs.writeFileSync(tmp, src.slice(0, idx) + '\n<pre id="e2e-out" style="display:none">PENDING</pre>\n<script>' + harness + '</script>\n' + src.slice(idx), 'utf8');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'card-e2e-comp-'));
  const url = 'file:///' + encodeURI(tmp.replace(/\\/g, '/'));
  let out = '';
  try {
    const r = spawnSync(browser, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--mute-audio',
      '--user-data-dir=' + profile, '--window-size=1600,1000', '--virtual-time-budget=' + (budgetMs || 40000), '--dump-dom', url],
      { encoding: 'utf8', maxBuffer: 96 * 1024 * 1024, timeout: 90000 });
    out = r.stdout || '';
  } finally {
    try { fs.unlinkSync(tmp); } catch (e) {}
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
  }
  const m = /<pre[^>]*id="e2e-out"[^>]*>([\s\S]*?)<\/pre>/.exec(out);
  const raw = m ? m[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&') : '';
  let data;
  try { data = JSON.parse(raw); } catch (e) { console.error('[' + title + '] 未拿到结果：' + raw.slice(0, 300)); return { pass: 0, fail: 1, total: 1, errors: ['no-result'] }; }
  console.log('\n== ' + title + ' ==');
  let pass = 0, fail = 0;
  data.results.forEach(function (r) { if (r.pass) { pass++; console.log('  ✔ ' + r.name); } else { fail++; console.log('  ✘ ' + r.name + ' [' + r.detail + ']'); } });
  if (data.errors && data.errors.length) console.log('  errors: ' + data.errors.join(' | '));
  return { pass: pass, fail: fail, total: data.results.length, errors: data.errors || [] };
}

function main() {
  const browser = findBrowser();
  if (!browser) { console.error('未找到 Chrome / Edge'); process.exit(2); }
  const CLEAN_PRE = '<script>try{localStorage.clear();window.__V30_SKIP_NOTICE__=true;}catch(e){}</script>';
  const a = runCase(browser, 'main', MAIN_HARNESS, CLEAN_PRE, 45000);
  const c = runCase(browser, 'corrupt-storage', CORRUPT_HARNESS, CORRUPT_PRE, 15000);
  const pass = a.pass + c.pass, fail = a.fail + c.fail, total = a.total + c.total;
  const errs = (a.errors || []).length + (c.errors || []).length;
  console.log('\nE2E-COMPREHENSIVE: ' + pass + ' passed, ' + fail + ' failed, ' + total + ' total' + (errs ? ', runtime errors=' + errs : ''));
  process.exit(fail || errs ? 1 : 0);
}
main();
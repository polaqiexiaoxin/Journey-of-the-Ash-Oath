/**
 * 卡牌战斗 · v3.0 Windows Narrator 走查修复回归验证
 * 覆盖：标题 inert 与焦点圈闭 / 剧情浮层自动聚焦且 Tab 不被战斗快捷键拦截 /
 *       战斗意图可访问名 / 奖励卡键盘可选 / 选牌弹窗卡牌可聚焦可选 /
 *       动态弹层自动聚焦与焦点归还 / 设置控件可访问名。
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'index.html');
const TMP = path.join(ROOT, '_e2e_v31_narrator.html');
const BUDGET_MS = 30000;

function findBrowser() {
  const list = [process.env.CHROME_PATH, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'].filter(Boolean);
  return list.find((p) => fs.existsSync(p)) || null;
}

const HARNESS = `
(function () {
  var R = [], errors = [];
  function ok(n, p, d) { R.push({ name: n, pass: !!p, detail: d === undefined ? '' : String(d) }); }
  window.addEventListener('error', function (e) { errors.push(String(e.message || e.error || e.target && e.target.src)); }, true);
  window.addEventListener('unhandledrejection', function (e) { errors.push('unhandledrejection: ' + String(e.reason)); });
  var $ = function (id) { return document.getElementById(id); };
  var qa = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  function press(el, key) {
    var ev = new KeyboardEvent('keydown', { key: key, code: key, bubbles: true, cancelable: true });
    (el || document.activeElement || document).dispatchEvent(ev);
    return ev;
  }
  function advanceStory(max) {
    var n = 0;
    while ($('v30StoryView') && $('v30StoryView').classList.contains('show') && n < (max || 16)) {
      var opt = document.querySelector('#v30StoryChoices .v30-choice-opt:not(.disabled), #v30StoryChoices button:not([disabled])');
      if (opt) opt.click(); else $('v30StoryNext').click();
      n++;
    }
    return n;
  }
  async function waitUntil(fn, maxMs) {
    var t0 = Date.now();
    while (!fn() && Date.now() - t0 < maxMs) await sleep(50);
    return fn();
  }
  (async function () {
    try {
      var b = window.__battle; await sleep(220);
      window.__V30_SKIP_NOTICE__ = true;
      try { localStorage.clear(); } catch (e) {}
      if (b.closeTutorial) b.closeTutorial(true);
      // 直接用真实的剧情播放器打开一段两行剧情，验证浮层焦点与按键隔离
      var seqDone = false;
      window.V30Story.runSequence({
        title: '走查测试', titleEn: 'Walkthrough',
        lines: [{ zh: '第一段剧情。', en: 'Line one.' }, { zh: '第二段剧情。', en: 'Line two.' }],
        done: function () { seqDone = true; }
      });
      await sleep(140);
      var storyEl = $('v30StoryView');
      var storyShown = !!storyEl && storyEl.classList.contains('show');
      ok('剧情浮层：打开自动聚焦主按钮并纳入模态弹层栈',
        storyShown && window.__v21Modal.top() === 'v30StoryView' && storyEl.contains(document.activeElement) &&
        document.activeElement.id === 'v30StoryNext',
        'shown=' + storyShown + ' top=' + window.__v21Modal.top() + ' active=' + (document.activeElement && (document.activeElement.id || document.activeElement.className)));
      var presetBefore = b.getPreset ? b.getPreset() : null;
      var skipBtn = $('v30StorySkip'); if (skipBtn) skipBtn.focus();
      var tabEv = press(document.activeElement, 'Tab');
      ok('剧情打开时 Tab 仍可移动焦点（不被战斗预设/目标快捷键拦截）',
        tabEv.defaultPrevented === false && (b.getPreset ? b.getPreset() === presetBefore : true),
        'prevented=' + tabEv.defaultPrevented + ' preset=' + presetBefore);
      if (storyShown && $('v30StorySkip')) $('v30StorySkip').click();
      await sleep(180);
      ok('剧情浮层跳过关闭后清理状态', seqDone === true && !$('v30StoryView').classList.contains('show'),
        'done=' + seqDone + ' cls=' + $('v30StoryView').className);

      b.startRunMap(12345, 0); await sleep(140);
      if (!b.getTutorial().open) { b.openTutorial(true); await sleep(60); }
      b.closeTutorial(true); await sleep(80);
      var mapFocus = document.activeElement;
      var firstNode = (mapFocus && mapFocus.classList && mapFocus.classList.contains('map-node')) ? mapFocus.dataset.node : (b.getMap().reachable[0].id || b.getMap().reachable[0]);
      b.selectMapNode(firstNode); await sleep(240);
      var st = b.getState();
      ok('进入战斗并生成可读的意图说明',
        !!st && !!$('intentBadge').getAttribute('aria-label') &&
        qa('#stage .pintent').every(function (el) { return (el.getAttribute('aria-label') || '').length > 2; }),
        'enemy=' + (st && st.enemyId) + ' badge=' + $('intentBadge').getAttribute('aria-label'));

      var enemies = st.enemies.map(function (e, i) { var c = Object.assign({}, e); if (i === 0) c.hp = 1; return c; });
      var enemy0 = Object.assign({}, st.enemy, { hp: 1 });
      b.setState({ enemy: enemy0, enemies: enemies });
      var cards = b.getCards(), st2 = b.getState();
      var idx = st2.hand.findIndex(function (x) { return cards[x.id] && cards[x.id].type === 'attack'; });
      if (idx < 0) idx = 0;
      var deckBeforeReward = b.getRun().deck.length;
      b.playCard(idx);
      await waitUntil(function () {
        return ($('reward') && $('reward').classList.contains('show')) || ($('v30StoryView') && $('v30StoryView').classList.contains('show'));
      }, 2500);
      advanceStory(16);
      await waitUntil(function () { return $('reward').classList.contains('show'); }, 1600);
      await sleep(140);
      var rewardShown = $('reward').classList.contains('show');
      var rCard = document.activeElement && document.activeElement.classList.contains('reward-pick') ? document.activeElement : document.querySelector('#rewardCards .reward-pick');
      ok('奖励：卡牌可聚焦并带完整可访问名（含“选择此奖励”）',
        rewardShown && !!rCard && rCard.getAttribute('role') === 'button' && rCard.tabIndex === 0 &&
        /选择此奖励/.test(rCard.getAttribute('aria-label') || ''),
        'shown=' + rewardShown + ' active=' + (document.activeElement && document.activeElement.className) + ' role=' + (rCard && rCard.getAttribute('role')));
      if (rCard) { rCard.focus(); press(rCard, 'Enter'); }
      await sleep(160);
      var rewardArmed = !!document.querySelector('#rewardCards .reward-pick.v32-selected') && !!$('rewardConfirm') && !$('rewardConfirm').disabled && $('reward').classList.contains('show');
      ok('奖励（v3.2 两步确认）：首次 Enter 只选中卡牌并激活「确认加入」按钮，不立即入组',
        rewardArmed && b.getRun().deck.length === deckBeforeReward,
        'armed=' + rewardArmed + ' deck=' + b.getRun().deck.length + '/' + deckBeforeReward + ' confirmDisabled=' + ($('rewardConfirm') ? $('rewardConfirm').disabled : 'missing'));
      if (rCard) press(rCard, 'Enter');
      await sleep(260);
      ok('奖励：键盘 Enter 可选择卡牌并回到地图',
        b.getRun().deck.length === deckBeforeReward + 1 && !$('reward').classList.contains('show'),
        'deck=' + b.getRun().deck.length + '/' + (deckBeforeReward + 1) + ' reward=' + $('reward').className);

      b.addGold(100);
      var rows = b.getMap().map.rows, shopId = null;
      rows.forEach(function (r) { r.forEach(function (n) { if (!shopId && n.kind === 'shop') shopId = n.id; }); });
      b.jumpToMapNode(shopId); await sleep(180);
      if (b.getTutorial && b.getTutorial().open) { b.closeTutorial(true); await sleep(60); }
      if ($('shop').classList.contains('show') && $('shopRemoveBtn')) {
        $('shopRemoveBtn').click(); await sleep(120);
        var pCard = document.querySelector('#pickGrid .pick-card');
        var deckBeforePick = b.getRun().deck.length;
        ok('选牌弹窗：牌张为可聚焦按钮并带选择说明',
          $('pickView').classList.contains('show') && !!pCard && pCard.getAttribute('role') === 'button' &&
          pCard.tabIndex === 0 && /选择此牌/.test(pCard.getAttribute('aria-label') || ''),
          'shown=' + $('pickView').classList.contains('show') + ' role=' + (pCard && pCard.getAttribute('role')) + ' tab=' + (pCard && pCard.tabIndex));
        if (pCard) { pCard.focus(); press(pCard, 'Enter'); await sleep(180); }
        ok('选牌弹窗：键盘 Enter 可完成移除并关闭弹窗',
          b.getRun().deck.length === deckBeforePick - 1 && !$('pickView').classList.contains('show'),
          'deck=' + b.getRun().deck.length + ' pick=' + $('pickView').className);
      } else {
        ok('商店可打开并进入删牌选牌弹窗', false, 'shop=' + $('shop').className);
      }
      if ($('shop').classList.contains('show') && $('shopLeave')) { $('shopLeave').click(); await sleep(120); }

      if ($('result') && $('result').classList.contains('show')) { $('result').classList.remove('show'); await sleep(60); }
      b.showTitle(); await sleep(200);
      ok('标题：基础层焦点先落在角色选项，战斗界面与 HUD 设为 inert',
        document.activeElement && document.activeElement.classList.contains('char-opt') &&
        $('game').inert === true && $('soundBtn').inert === true && $('settingsBtn').inert === true,
        (document.activeElement && (document.activeElement.id || document.activeElement.className)) + ' inert=' + $('game').inert);
      $('titleSettings').focus(); $('titleSettings').click(); await sleep(100);
      var setActive = document.activeElement;
      press(document, 'Escape'); await sleep(120);
      ok('设置：打开后焦点移入弹层，Esc 关闭后归还触发按钮',
        !$('settings').classList.contains('show') && document.activeElement === $('titleSettings'),
        'setActive=' + (setActive && (setActive.id || setActive.className)) + ' back=' + (document.activeElement && document.activeElement.id));
      $('titleMoreBtn').focus(); $('titleMoreBtn').click(); await sleep(100);
      $('v30EmberBtn').focus(); $('v30EmberBtn').click(); await sleep(140);
      ok('动态弹层（余烬残忆）：自动聚焦关闭按钮并被模态栈记录',
        $('v30EmberView').classList.contains('show') && window.__v21Modal.top() === 'v30EmberView' && document.activeElement.id === 'v30EmberClose',
        'top=' + window.__v21Modal.top() + ' active=' + document.activeElement.id);
      $('v30EmberClose').click(); await sleep(100);
      ok('动态弹层关闭后焦点归还触发按钮', document.activeElement === $('v30EmberBtn'),
        document.activeElement && (document.activeElement.id || document.activeElement.className));
      if ($('titleMoreClose')) $('titleMoreClose').click(); await sleep(60);
      b.openSettings(); await sleep(120);
      ok('设置控件可访问名包含所属设置项（静音 / 色盲 / 动画强度）',
        /静音/.test($('setMute').getAttribute('aria-label') || '') &&
        /色盲/.test($('setColorblind').getAttribute('aria-label') || '') &&
        qa('#animOpts .anim-opt').every(function (b2) { return /动画强度/.test(b2.getAttribute('aria-label') || ''); }) &&
        $('result').getAttribute('role') === 'dialog' && $('result').getAttribute('aria-modal') === 'true' &&
        !!$('seedInput').getAttribute('aria-label'),
        'mute=' + $('setMute').getAttribute('aria-label') + ' cb=' + $('setColorblind').getAttribute('aria-label'));
      press(document, 'Escape'); await sleep(80);
      ok('Narrator 修复专项零运行期报错', errors.length === 0, errors.join(' | '));
    } catch (e) {
      ok('HARNESS_EXCEPTION', false, (e && e.stack) ? e.stack : String(e));
    }
    await sleep(30);
    $('e2e-out').textContent = JSON.stringify({ results: R, errors: errors }).replace(/</g, '\\\\u003c').replace(/>/g, '\\\\u003e');
  })();
})();
`;

function main() {
  const browser = findBrowser();
  if (!browser) { console.error('未找到 Chrome / Edge'); process.exit(2); }
  const html = fs.readFileSync(SRC, 'utf8');
  const idx = html.lastIndexOf('</body>');
  fs.writeFileSync(TMP, html.slice(0, idx) + '\n<pre id="e2e-out" style="display:none">PENDING</pre>\n<script>' + HARNESS + '</script>\n' + html.slice(idx), 'utf8');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'card-e2e-v31narrator-'));
  const url = 'file:///' + encodeURI(TMP.replace(/\\/g, '/'));
  let out = '';
  try {
    const r = spawnSync(browser, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--mute-audio',
      '--autoplay-policy=no-user-gesture-required', '--user-data-dir=' + profile, '--window-size=1600,1000',
      '--virtual-time-budget=' + BUDGET_MS, '--dump-dom', url],
      { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 60000 });
    out = r.stdout || '';
  } finally {
    try { fs.unlinkSync(TMP); } catch (e) {}
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
  }
  const m = /<pre[^>]*id="e2e-out"[^>]*>([\s\S]*?)<\/pre>/.exec(out);
  const raw = m ? m[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&') : '';
  let data;
  try { data = JSON.parse(raw); } catch (e) { console.error('未拿到结果：' + raw.slice(0, 300)); process.exit(1); }
  let pass = 0, fail = 0;
  data.results.forEach(function (r) { if (r.pass) { pass++; console.log('  \u2714 ' + r.name); } else { fail++; console.log('  \u2718 ' + r.name + ' [' + r.detail + ']'); } });
  if (data.errors && data.errors.length) console.log('  errors: ' + data.errors.join(' | '));
  console.log('\nE2E-V31-NARRATOR: ' + pass + ' passed, ' + fail + ' failed, ' + data.results.length + ' total');
  process.exit(fail || (data.errors && data.errors.length) ? 1 : 0);
}
main();
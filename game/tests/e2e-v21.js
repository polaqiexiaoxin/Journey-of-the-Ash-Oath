/**
 * 卡牌战斗 · v2.1 专项端到端测试（无头 Chrome）
 * 覆盖：标题三层粒子 / 动画三档与快捷项 / 环境 rAF 暂停与恢复 / 弹层焦点圈闭 /
 *       场景转场与退场虚影 / 牌堆只读查看 / 手牌不可打出原因 / 意图与关键词 tooltip /
 *       飘字合并与同屏上限 / 局内退出回到主界面。
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'index.html');
const TMP = path.join(ROOT, '_e2e_v21.html');
const BUDGET_MS = 24000;

function findBrowser() {
  const list = [process.env.CHROME_PATH, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean);
  return list.find((p) => fs.existsSync(p)) || null;
}

const HARNESS = `
(function () {
  var R = [], errors = [];
  function ok(name, pass, detail) { R.push({ name: name, pass: !!pass, detail: detail === undefined ? '' : String(detail) }); }
  window.addEventListener('error', function (e) { errors.push(String(e.message || e.error || e.target && e.target.src)); }, true);
  window.addEventListener('unhandledrejection', function (e) { errors.push('unhandled: ' + String(e.reason)); });
  var $ = function (id) { return document.getElementById(id); };
  var q = function (sel, root) { return (root || document).querySelector(sel); };
  var qa = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  async function finish() {
    await sleep(30);
    document.getElementById('e2e-out').textContent = JSON.stringify({ results: R, errors: errors }).replace(/</g, '\\\\u003c').replace(/>/g, '\\\\u003e');
  }
  (async function () {
    try {
      var b = window.__battle; await sleep(120);
      b.resetMetaProgress ? b.resetMetaProgress() : null; b.resetRecords();
      try { localStorage.removeItem('cb.save.v1'); } catch (e) {}
      if (!b.getSettings) { ok('调试钩子存在', false); return; }

      /* ---------- 1. 标题界面与三层粒子 ---------- */
      ok('标题界面显示', $('titleScreen').classList.contains('show'));
      var tp = $('titleParticles');
      ok('标题粒子容器存在且 full 为三层（雾/火星/魂火）',
        !!tp && !!q('.tp-layer-mist', tp) && !!q('.tp-layer-spark', tp) && !!q('.tp-layer-soul', tp),
        tp ? tp.dataset.level + ' / ' + tp.dataset.count : 'none');
      var tpCount = tp ? qa('.tp', tp).length : 0;
      ok('标题粒子数量受控（24–60）', tpCount >= 24 && tpCount <= 60, tpCount);
      ok('舞台魔法阵元素存在', !!q('#stage .magic-circle'));
      var fx0 = b.getFxState();
      ok('初始特效状态：full / 标题环境 rAF 运行中', fx0.anim === 'full' && fx0.rafActive === true && fx0.ambientPaused === false && fx0.titleParticles === tpCount, JSON.stringify(fx0));
      ok('屏幕转场函数可用且 .v21-curtain 短暂出现',
        typeof window.v21ScreenTransition === 'function' && (function () { window.v21ScreenTransition('map'); return !!q('.v21-curtain'); })());
      await sleep(340);
      ok('转场幕布 260ms 后移除', !q('.v21-curtain'));

      /* ---------- 2. 设置快捷项、动画三档与焦点圈闭 ---------- */
      $('titleSettings').focus();
      $('titleSettings').click(); await sleep(60);
      ok('标题设置打开：弹层栈顶为 settings 且环境 rAF 自动暂停',
        $('settings').classList.contains('show') && window.__v21Modal.top() === 'settings' && b.getFxState().ambientPaused === true && b.getFxState().rafActive === false,
        JSON.stringify({ top: window.__v21Modal.top(), fx: b.getFxState() }));
      ok('设置打开后焦点移入弹层内', $('settings').contains(document.activeElement), document.activeElement && document.activeElement.id);
      ok('快捷动画项齐全：减少动态效果=关 / 粒子强度=全开',
        !!$('setReduceMotion') && !!$('setParticleLevel') &&
        $('setReduceMotion').textContent.indexOf('关') >= 0 && $('setParticleLevel').textContent.indexOf('全开') >= 0,
        ($('setReduceMotion') || {}).textContent + ' | ' + ($('setParticleLevel') || {}).textContent);
      var focusables = window.__v21Modal.focusables();
      ok('设置弹层可交互焦点数量 > 0', focusables > 0, focusables);
      var lastFocusable = qa('#settings button:not([disabled]), #settings input:not([disabled]), #settings select:not([disabled])').filter(function (n) { return n.offsetWidth > 0; }).pop();
      if (lastFocusable) {
        lastFocusable.focus();
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', code: 'Tab', bubbles: true, cancelable: true }));
        await sleep(20);
        ok('Tab 在设置弹层末元素被圈回首个元素', $('settings').contains(document.activeElement) && document.activeElement !== lastFocusable, document.activeElement && (document.activeElement.id || document.activeElement.className));
      } else { ok('设置弹层存在可聚焦元素', false); }
      $('setReduceMotion').click(); await sleep(40);
      ok('点击减少动态效果：切到 lite、粒子减量（≤24）且快捷项联动',
        document.body.dataset.anim === 'lite' && b.getSettings().anim === 'lite' &&
        qa('#titleParticles .tp').length <= 24 && qa('#titleParticles .tp-layer-mist').length === 0 &&
        $('setReduceMotion').textContent.indexOf('开') >= 0 && $('setReduceMotion').getAttribute('aria-pressed') === 'true' &&
        $('setParticleLevel').textContent.indexOf('精简') >= 0,
        document.body.dataset.anim + ' n=' + qa('#titleParticles .tp').length + ' tp=' + $('setParticleLevel').textContent);
      $('setParticleLevel').click(); await sleep(40);
      ok('再点粒子强度：lite → off、粒子清空、按钮显示关闭',
        document.body.dataset.anim === 'off' && b.getSettings().anim === 'off' && qa('#titleParticles .tp').length === 0 &&
        $('setParticleLevel').textContent.indexOf('关闭') >= 0 && $('setReduceMotion').textContent.indexOf('开') >= 0,
        document.body.dataset.anim + ' | ' + $('setParticleLevel').textContent);
      $('setParticleLevel').click(); await sleep(40);
      ok('再点粒子强度：off → full、粒子恢复、减少动态效果回关',
        document.body.dataset.anim === 'full' && b.getSettings().anim === 'full' && qa('#titleParticles .tp').length >= 24 &&
        $('setParticleLevel').textContent.indexOf('全开') >= 0 && $('setReduceMotion').textContent.indexOf('关') >= 0,
        document.body.dataset.anim + ' n=' + qa('#titleParticles .tp').length);
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
      await sleep(60);
      ok('Esc 关闭设置并恢复焦点到触发按钮', !$('settings').classList.contains('show') && document.activeElement === $('titleSettings') && window.__v21Modal.top() === '',
        document.activeElement && document.activeElement.id);
      await sleep(40);
      ok('关闭弹层后环境 rAF 恢复', b.getFxState().ambientPaused === false && b.getFxState().rafActive === true, JSON.stringify(b.getFxState()));
      Object.defineProperty(document, 'hidden', { configurable: true, get: function () { return true; } });
      document.dispatchEvent(new Event('visibilitychange')); await sleep(50);
      ok('页面隐藏时标题环境 rAF 暂停', b.getFxState().ambientPaused === true && b.getFxState().rafActive === false, JSON.stringify(b.getFxState()));
      Object.defineProperty(document, 'hidden', { configurable: true, get: function () { return false; } });
      document.dispatchEvent(new Event('visibilitychange')); await sleep(50);
      ok('页面恢复可见后标题环境 rAF 继续', b.getFxState().ambientPaused === false && b.getFxState().rafActive === true, JSON.stringify(b.getFxState()));

      /* ---------- 3. 局内退出回到主界面 + 退场虚影 ---------- */
      b.startRun(12345, 0); await sleep(200);
      ok('调试开局进入战斗', !!b.getState().enemy && qa('#handArea .card').length > 0,
        JSON.stringify({ enemy: b.getState().enemy && b.getState().enemy.name, hand: qa('#handArea .card').length }));
      $('exitBtn').click(); await sleep(50);
      ok('局内顶栏「返回主界面」弹出退出确认', b.isExitOpen() === true && $('exitView').classList.contains('show') && window.__v21Modal.top() === 'exitView');
      ok('退出确认含保存/放弃/继续三选项',
        $('exitSave').textContent.indexOf('保存') >= 0 && $('exitDiscard').textContent.indexOf('放弃') >= 0 && $('exitCancel').textContent.indexOf('继续') >= 0);
      $('exitCancel').click(); await sleep(30);
      ok('继续游戏关闭退出确认且保持战斗', !b.isExitOpen() && !$('exitView').classList.contains('show') && !!b.getState().enemy);
      b.openExitConfirm(); await sleep(20);
      b.exitRunToTitle(true); await sleep(80);
      ok('保存并返回主界面：回到标题且退出弹层关闭', $('titleScreen').classList.contains('show') && !b.isExitOpen() && !$('exitView').classList.contains('show'),
        'title=' + $('titleScreen').classList.contains('show') + ' exit=' + b.isExitOpen());
      ok('退出后主界面显示继续征程按钮', $('titleScreen').classList.contains('has-save') && $('titleResume') && $('titleResume').hidden === false && $('titleResumeMeta').textContent.length > 0,
        $('titleResume') && ($('titleResume').hidden + ' / ' + $('titleResumeMeta').textContent));
      b.startRun(12345, 0); await sleep(200);

      /* ---------- 4. 牌堆只读查看 ---------- */
      var st0 = b.getState();
      var drawN = (st0.drawPile || []).length;
      $('drawPile').click(); await sleep(40);
      ok('点击抽牌堆打开只读查看弹层', b.isPileOpen() === true && b.getPileKind() === 'draw' && $('pileView').classList.contains('show') && $('pileTitle').textContent.indexOf('抽牌堆') >= 0,
        $('pileTitle') && $('pileTitle').textContent);
      var pvCards = qa('#pileGrid .card');
      ok('牌堆查看卡牌数量与实际抽牌堆一致', pvCards.length === drawN && drawN > 0, pvCards.length + '/' + drawN);
      ok('牌堆查看卡牌带只读标识与稀有度属性，且非按钮',
        pvCards.length > 0 && pvCards.every(function (c) { return c.classList.contains('deck-card') && c.dataset.cardId && c.dataset.rarity && c.tagName !== 'BUTTON'; }));
      var costs = pvCards.map(function (c) { return parseInt((c.querySelector('.cost') || {}).textContent || '0', 10) || 0; });
      var sorted = costs.every(function (v, i) { return i === 0 || costs[i - 1] <= v; });
      ok('牌堆查看按费用升序排序', sorted, costs.join(','));
      ok('牌堆查看说明为只读且不透露抽牌顺序', $('pileSub').textContent.indexOf('不透露实际抽牌顺序') >= 0, $('pileSub').textContent);
      var handBefore = qa('#handArea .card').length;
      if (pvCards[0]) pvCards[0].click();
      await sleep(30);
      ok('点击牌堆内卡牌不打出、不改变手牌', qa('#handArea .card').length === handBefore && b.getState().hand.length === st0.hand.length);
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
      await sleep(40);
      ok('Esc 关闭牌堆查看', b.isPileOpen() === false && !$('pileView').classList.contains('show'));
      $('discardPile').click(); await sleep(40);
      ok('点击弃牌堆打开弃牌堆只读查看', b.isPileOpen() === true && b.getPileKind() === 'discard' && $('pileTitle').textContent.indexOf('弃牌堆') >= 0,
        $('pileTitle') && $('pileTitle').textContent);
      b.closePileView(); await sleep(30);
      ok('closePileView 关闭弹层', b.isPileOpen() === false && !$('pileView').classList.contains('show'));

      /* ---------- 5. 手牌不可打出原因 ---------- */
      b.setState({ energy: 0 }); await sleep(40);
      var noE = qa('#handArea .card.no-energy');
      ok('能量不足时手牌标记 no-energy / card-reason 并显示「能量不足」',
        noE.length > 0 && noE.every(function (c) { return c.dataset.reason === '能量不足' && !!q('.card-reason', c) && q('.card-reason', c).textContent === '能量不足'; }),
        noE.length + ' / ' + (noE[0] && noE[0].dataset.reason));
      b.setLang('en'); await sleep(80);
      var noEEn = qa('#handArea .card.no-energy');
      ok('英文界面不可打出原因为英文 Not enough energy',
        noEEn.length > 0 && noEEn.every(function (c) { return c.dataset.reason === 'Not enough energy' && q('.card-reason', c).textContent === 'Not enough energy'; }),
        noEEn[0] && noEEn[0].dataset.reason);
      b.setLang('zh'); await sleep(60);
      b.setState({ energy: 3 }); await sleep(30);
      ok('能量恢复后 no-energy 标记移除', qa('#handArea .card.no-energy').length === 0);

      /* ---------- 6. 意图 tooltip / 致命提示 / 关键词延迟提示 ---------- */
      var intentEl = q('#enemyPanel .intent') || $('intentBadge');
      if (intentEl) {
        intentEl.dispatchEvent(new MouseEvent('pointerover', { bubbles: true, clientX: 900, clientY: 260 }));
        await sleep(40);
        ok('敌人意图 tooltip 显示攻击次数与预计损失生命', $('tipBox').classList.contains('show') && $('tipBox').innerHTML.indexOf('攻击次数') >= 0 && $('tipBox').innerHTML.indexOf('预计损失生命') >= 0,
          $('tipBox').textContent.slice(0, 90));
        intentEl.dispatchEvent(new MouseEvent('pointerout', { bubbles: true }));
        await sleep(20);
      } else { ok('敌人意图元素存在', false); }
      var stL = b.getState();
      var lowPlayer = JSON.parse(JSON.stringify(stL.player)); lowPlayer.hp = 1; lowPlayer.block = 0;
      var enemyPatch = JSON.parse(JSON.stringify(stL.enemy));
      b.setState({ player: lowPlayer }); await sleep(40);
      var lethalEl = q('#enemyPanel .intent.lethal') || $('intentBadge');
      var isLethal = (lethalEl && lethalEl.classList.contains('lethal')) || false;
      if (lethalEl) {
        lethalEl.dispatchEvent(new MouseEvent('pointerover', { bubbles: true, clientX: 900, clientY: 260 }));
        await sleep(30);
      }
      ok('致命意图高亮并在 tooltip 给出致命提示', isLethal && $('tipBox').innerHTML.indexOf('致命') >= 0, 'lethal=' + isLethal + ' tip=' + $('tipBox').textContent.slice(0, 80));
      var origHp = st0.player.hp; lowPlayer.hp = origHp; b.setState({ player: lowPlayer }); await sleep(20);
      var tagEl = q('#handArea .card .tag');
      if (tagEl) {
        tagEl.dispatchEvent(new MouseEvent('pointerover', { bubbles: true, clientX: 700, clientY: 700 }));
        await sleep(60);
        ok('关键词 tag 悬停 250ms 内不立即弹出', !$('tipBox').classList.contains('show'));
        await sleep(300);
        ok('关键词 tag 延迟后弹出释义 tooltip（含关键词名）', $('tipBox').classList.contains('show') && $('tipBox').textContent.indexOf(tagEl.dataset.keyword || tagEl.textContent.trim()) >= 0,
          $('tipBox').textContent.slice(0, 70));
        tagEl.dispatchEvent(new MouseEvent('pointerout', { bubbles: true }));
        await sleep(20);
      } else { ok('手牌关键词 tag 存在', false); }

      /* ---------- 7. 飘字合并与上限 / 特效降级 ---------- */
      ok('飘字函数可用', typeof window.floatText === 'function');
      if (typeof window.floatText === 'function' && $('playerActor')) {
        window.floatText('-4', $('playerActor'), 'dmg');
        window.floatText('-5', $('playerActor'), 'dmg');
        var floats = qa('.float');
        var merged = floats.filter(function (f) { return f.classList.contains('merged') && f.textContent.indexOf('-9') >= 0 && f.textContent.indexOf('×2') >= 0; });
        ok('同目标 650ms 内物理伤害飘字合并为 -9 ×2', merged.length === 1, floats.map(function (f) { return f.textContent; }).join(' | '));
        for (var i = 0; i < 20; i++) {
          var d = document.createElement('div'); d.style.cssText = 'position:fixed;left:' + (i * 5) + 'px;top:40px;width:10px;height:10px'; document.body.appendChild(d);
          window.floatText('-2', d, 'dmg');
        }
        ok('同屏飘字上限不超过 12 个', b.getFxState().floats <= 12, b.getFxState().floats);
        qa('.float').forEach(function (f) { f.remove(); });
        qa('body > div[style*="width:10px"]').forEach(function (f) { f.remove(); });
      }
      b.setAnim('off'); await sleep(30);
      ok('动画关闭后 getFxState 反映 off 且环境暂停', b.getFxState().anim === 'off' && b.getFxState().ambientPaused === true && b.getFxState().titleParticles === 0,
        JSON.stringify(b.getFxState()));
      b.setAnim('full'); await sleep(30);
      ok('动画恢复 full 后标题粒子重建', b.getFxState().anim === 'full' && b.getFxState().titleParticles >= 24, b.getFxState().titleParticles);

      /* ---------- 8. 弹层退场虚影清理 ---------- */
      b.openSettings(); await sleep(40);
      b.closeSettings();
      var ghostNow = qa('.v21-exit-ghost').length;
      await sleep(220);
      ok('关闭设置生成退场虚影并在 120ms 后清除', typeof window.v21PanelExit === 'function' && ghostNow >= 1 && qa('.v21-exit-ghost').length === 0,
        'ghostNow=' + ghostNow + ' remain=' + qa('.v21-exit-ghost').length);

      /* ---------- 9. animLevel=off 完整战斗结算（击杀 → 奖励） ---------- */
      b.setAnim('off'); await sleep(40);
      var stK = b.getState();
      b.setState({ enemy: Object.assign({}, stK.enemy, { hp: 5, block: 0 }), hand: [{ uid: 'v21kill', id: 'juesha' }], energy: 3, drawPile: [], discardPile: [] });
      await sleep(30);
      await b.playCard(0);
      var rewardOk = false;
      for (var w = 0; w < 20; w++) {
        if (b.getRewards() && b.getRewards().length === 3 && $('reward').classList.contains('show')) { rewardOk = true; break; }
        await sleep(100);
      }
      ok('animLevel=off 可正常出牌击败敌人并进入三选一奖励（无循环粒子 / 屏震）',
        rewardOk && b.getFxState().anim === 'off' && qa('.ember').length === 0 && b.getFxState().titleParticles === 0,
        JSON.stringify({ reward: !!b.getRewards(), show: $('reward').classList.contains('show'), fx: b.getFxState() }));
      b.setAnim('full'); await sleep(30);

      ok('v2.1 专项流程零运行期报错', errors.length === 0, errors.join(' | '));
    } catch (e) { errors.push(String(e && e.stack || e)); }
    finish();
  })();
})();
`;

function main() {
  const browser = findBrowser();
  if (!browser) { console.error('未找到 Chrome / Edge'); process.exit(2); }
  const html = fs.readFileSync(SRC, 'utf8');
  const idx = html.lastIndexOf('</body>');
  fs.writeFileSync(TMP, html.slice(0, idx) + '\n<pre id="e2e-out" style="display:none">PENDING</pre>\n<script>' + HARNESS + '</script>\n' + html.slice(idx), 'utf8');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'card-e2e-v21-'));
  const url = 'file:///' + encodeURI(TMP.replace(/\\/g, '/')) + '?skipNotice=1';
  let out = '';
  try {
    const r = spawnSync(browser, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--mute-audio',
      '--user-data-dir=' + profile, '--window-size=1600,1000', '--virtual-time-budget=' + BUDGET_MS, '--dump-dom', url],
      { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 60000 });
    out = r.stdout || '';
  } finally {
    try { fs.unlinkSync(TMP); } catch (e) {}
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
  }
  const m = /<pre[^>]*id="e2e-out"[^>]*>([\s\S]*?)<\/pre>/.exec(out);
  const raw = m ? m[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&') : '';
  let data;
  try { data = JSON.parse(raw); } catch (e) { console.error('未拿到 v2.1 测试结果：' + raw.slice(0, 300)); process.exit(1); }
  let pass = 0, fail = 0;
  data.results.forEach(function (r) { if (r.pass) { pass++; console.log('  \u2714 ' + r.name); } else { fail++; console.log('  \u2718 ' + r.name + ' [' + r.detail + ']'); } });
  if (data.errors && data.errors.length) console.log('  errors: ' + data.errors.join(' | '));
  console.log('\nE2E-V21: ' + pass + ' passed, ' + fail + ' failed, ' + data.results.length + ' total');
  process.exit(fail || (data.errors && data.errors.length) ? 1 : 0);
}
main();
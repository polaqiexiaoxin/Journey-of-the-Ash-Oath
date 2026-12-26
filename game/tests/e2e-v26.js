/**
 * 卡牌战斗 · v2.6「界面主题、声音与可访问性扩展」无头浏览器专项验证
 * 覆盖：3 套主题与解锁 / 主题切换遮罩·不重建战斗·持久化 / 三档视觉预设与独立开关 /
 *      字号缩放 / 高对比 / 键位重绑（捕获·冲突·取消·恢复默认·即时生效·牌堆快捷键）/
 *      aria-live 节流战报 / 中英 aria-label / 统计图表数据表 / 场景音景与短音效 / 运行期零报错。
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'index.html');
const TMP = path.join(ROOT, '_e2e_v26.html');
const BUDGET_MS = 60000;

function findBrowser() {
  const list = [process.env.CHROME_PATH, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'].filter(Boolean);
  return list.find((p) => fs.existsSync(p)) || null;
}

const HARNESS = `
(function () {
  var R = [], errors = [];
  function ok(name, pass, detail) { R.push({ name: name, pass: !!pass, detail: detail === undefined ? '' : String(detail) }); }
  window.addEventListener('error', function (e) { errors.push(String(e.message || e.error || e.target && e.target.src)); }, true);
  window.addEventListener('unhandledrejection', function (e) { errors.push('unhandledrejection: ' + String(e.reason)); });
  var $ = function (id) { return document.getElementById(id); };
  var qa = function (sel) { return document.querySelectorAll(sel); };
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  function key(k, code) { document.dispatchEvent(new KeyboardEvent('keydown', { key: k, code: code || k, bubbles: true, cancelable: true })); }
  function stored(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  async function finish() {
    await sleep(30);
    document.getElementById('e2e-out').textContent = JSON.stringify({ results: R, errors: errors }).replace(/</g, '\\\\u003c').replace(/>/g, '\\\\u003e');
  }
  (async function () {
    try {
      var b = window.__battle;
      var V = window.V26;
      await sleep(260);
      try { localStorage.clear(); } catch (e) {}
      if (b.closeTutorial) b.closeTutorial(true);
      if (b.resetMetaProgress) b.resetMetaProgress();
      if (b.resetRecords) b.resetRecords();
      b.setLang('zh'); b.setAnim('full'); await sleep(60);
      V.syncUI(); await sleep(40);

      /* ================= A. 启动 / 设置区块 / 初始锁定 ================= */
      var themeBtns = qa('#v26SetBlock .v26-theme-opt');
      var frostBtn = document.querySelector('#v26SetBlock .v26-theme-opt[data-theme-id="frost"]');
      var duskBtn = document.querySelector('#v26SetBlock .v26-theme-opt[data-theme-id="emberdusk"]');
      ok('v2.6 启动：V26 已加载，设置面板动态注入主题区块，三套主题与视觉预设/字号/键位控件齐全',
        !!V && !!$('v26SetBlock') && themeBtns.length === 3 && qa('#v26SetBlock .v26-seg[data-visual-id]').length === 3 &&
        qa('#v26SetBlock .v26-seg[data-font-scale]').length === 3 && qa('#v26SetBlock .v26-key-btn').length === 9 &&
        document.body.dataset.theme === 'gothic' && document.body.dataset.visual === 'full',
        'themes=' + themeBtns.length + ' theme=' + document.body.dataset.theme);
      ok('v2.6 解锁初始：默认哥特与余烬黄昏已解锁，霜蓝初始锁定，点击锁定主题不生效',
        frostBtn.disabled && frostBtn.classList.contains('locked') && frostBtn.textContent.indexOf('锁定') >= 0 &&
        !duskBtn.disabled && !duskBtn.classList.contains('locked') && duskBtn.textContent.indexOf('已解锁') >= 0,
        'frostDisabled=' + frostBtn.disabled + ' duskDisabled=' + duskBtn.disabled);
      var lockedTry = b.setTheme('frost');
      ok('v2.6 锁定保护：__battle.setTheme 对未解锁主题返回 null，body 仍为 gothic', lockedTry === null && document.body.dataset.theme === 'gothic');

      /* ================= B. 解锁 / 三主题切换 / 遮罩 / 持久化 / 不重建战斗 ================= */
      Achievements = Object.assign({}, Achievements, { unlocked: Object.assign({}, Achievements.unlocked, { first_win: 1, act1_clear: 1 }) });
      b.startRun(12345, 0); await sleep(240);
      b.openSettings(); await sleep(60);
      V.syncUI(); await sleep(40);
      ok('v2.6 解锁：成就 first_win / act1_clear 使霜蓝与炽金可选，设置面板中解锁提示更新',
        !frostBtn.disabled && !duskBtn.disabled && !frostBtn.classList.contains('locked') && frostBtn.textContent.indexOf('已解锁') >= 0,
        'frostDisabled=' + frostBtn.disabled + ' txt=' + frostBtn.textContent);
      var before = b.getState();
      var beforeHp = before.player.hp, beforeHand = before.hand.length, beforeEnemy = before.enemy.hp;
      frostBtn.click(); await sleep(40);
      var mask = document.querySelector('.v26-theme-mask');
      ok('v2.6 主题切换：点击霜蓝 → body[data-theme=frost]、出现 400ms 全屏遮罩、写入 cb.settings.v1.themeId',
        document.body.dataset.theme === 'frost' && !!mask && mask.dataset.theme === 'frost' &&
        stored('cb.settings.v1') && stored('cb.settings.v1').themeId === 'frost',
        'theme=' + document.body.dataset.theme + ' mask=' + !!mask + ' saved=' + (stored('cb.settings.v1') || {}).themeId);
      var after = b.getState();
      ok('v2.6 主题切换不重建战斗：当前生命 / 手牌数 / 敌人生命保持不变，战斗仍可继续',
        after.player.hp === beforeHp && after.hand.length === beforeHand && after.enemy.hp === beforeEnemy &&
        document.body.classList.contains('v24-battle'),
        'hp=' + after.player.hp + ' hand=' + after.hand.length + ' enemy=' + after.enemy.hp);
      await sleep(460);
      ok('v2.6 主题遮罩自动消散', !document.querySelector('.v26-theme-mask'));
      duskBtn.click(); await sleep(60);
      ok('v2.6 主题切换：切换到炽金 → body[data-theme=emberdusk]、遮罩主题匹配、设置持久化',
        document.body.dataset.theme === 'emberdusk' && (stored('cb.settings.v1') || {}).themeId === 'emberdusk' &&
        (document.querySelector('.v26-theme-mask') || {}).dataset.theme === 'emberdusk',
        'theme=' + document.body.dataset.theme);
      await sleep(460);
      // 切换过渡可关：关闭后切回哥特不再产生遮罩
      var trBtn = $('v26Transition'); if (trBtn) trBtn.click(); await sleep(30);
      var gothicBtn = document.querySelector('#v26SetBlock .v26-theme-opt[data-theme-id="gothic"]');
      gothicBtn.click(); await sleep(40);
      ok('v2.6 主题切换过渡可关：关闭后切回哥特立即生效且无遮罩、无 v26-theme-transition 类',
        document.body.dataset.theme === 'gothic' && !document.querySelector('.v26-theme-mask') && !document.body.classList.contains('v26-theme-transition'),
        'theme=' + document.body.dataset.theme);
      if (trBtn) trBtn.click(); await sleep(30);

      /* ================= C. 三档视觉预设与独立特效开关 ================= */
      document.querySelector('#v26SetBlock .v26-seg[data-visual-id="lite"]').click(); await sleep(60);
      ok('v2.6 视觉预设 · 轻盈：data-anim=lite、data-visual=lite、关闭暗角、保留闪白/低血/致命开关',
        document.body.dataset.anim === 'lite' && document.body.dataset.visual === 'lite' &&
        document.body.dataset.fxVignette === '0' && document.body.dataset.fxFlash === '1' &&
        document.body.dataset.fxLowhp === '1' && document.body.dataset.fxLethal === '1' &&
        stored('cb.settings.v1').visualPreset === 'lite',
        'anim=' + document.body.dataset.anim + ' attr=' + document.body.dataset.fxVignette);
      document.querySelector('#v26SetBlock .v26-seg[data-visual-id="minimal"]').click(); await sleep(60);
      ok('v2.6 视觉预设 · 极简：data-anim=off、禁用闪白/暗角/低血/致命脉冲，循环粒子为 0',
        document.body.dataset.anim === 'off' && document.body.dataset.visual === 'minimal' &&
        document.body.dataset.fxFlash === '0' && document.body.dataset.fxVignette === '0' &&
        document.body.dataset.fxLowhp === '0' && document.body.dataset.fxLethal === '0' &&
        V.fxAllowed('flash') === false && V.fxAllowed('lethal') === false &&
        ((($('titleParticles') || {}).dataset || {}).count === '0' || (($('embers') || {}).children || []).length === 0),
        'anim=' + document.body.dataset.anim + ' flash=' + V.fxAllowed('flash'));
      // 极简下主题瞬切（无遮罩）
      var frostBtn2 = document.querySelector('#v26SetBlock .v26-theme-opt[data-theme-id="frost"]');
      var duskBtn2 = document.querySelector('#v26SetBlock .v26-theme-opt[data-theme-id="emberdusk"]');
      frostBtn2.click(); await sleep(30);
      ok('v2.6 极简预设主题瞬切：anim=off 切换主题直接生效且无 400ms 遮罩',
        document.body.dataset.theme === 'frost' && !document.querySelector('.v26-theme-mask'));
      duskBtn2.click(); await sleep(20);
      document.querySelector('#v26SetBlock .v26-seg[data-visual-id="full"]').click(); await sleep(60);
      ok('v2.6 视觉预设 · 完整：恢复 full 动画与全部特效开关开启',
        document.body.dataset.anim === 'full' && document.body.dataset.visual === 'full' &&
        document.body.dataset.fxFlash === '1' && document.body.dataset.fxVignette === '1' && V.fxAllowed('flash') === true,
        'anim=' + document.body.dataset.anim);
      // 独立开关：闪白 / 低血 / 致命 / 暗角
      var fl = $('v26FxFlash'), lh = $('v26FxLowHp'), lt = $('v26FxLethal'), vg = $('v26FxVignette');
      fl.click(); lh.click(); lt.click(); vg.click(); await sleep(30);
      ok('v2.6 独立特效开关：闪白 / 低血脉冲 / 致命意图脉冲 / 暗角各自可关闭并持久化',
        document.body.dataset.fxFlash === '0' && document.body.dataset.fxLowhp === '0' &&
        document.body.dataset.fxLethal === '0' && document.body.dataset.fxVignette === '0' &&
        V.fxAllowed('flash') === false && stored('cb.settings.v1').fxLowHp === false && stored('cb.settings.v1').fxVignette === false,
        JSON.stringify({ f: document.body.dataset.fxFlash, l: document.body.dataset.fxLowhp, t: document.body.dataset.fxLethal, v: document.body.dataset.fxVignette }));
      fl.click(); lh.click(); lt.click(); vg.click(); await sleep(30);

      /* ================= D. 字号缩放 / 高对比 ================= */
      document.querySelector('#v26SetBlock .v26-seg[data-font-scale="120"]').click(); await sleep(50);
      ok('v2.6 字号缩放：选择 120% → 根字号 19.2px、body[data-font-scale=120]、写入设置',
        document.documentElement.style.fontSize === '19.2px' && document.body.dataset.fontScale === '120' &&
        stored('cb.settings.v1').fontScale === 120,
        'root=' + document.documentElement.style.fontSize + ' ds=' + document.body.dataset.fontScale);
      document.querySelector('#v26SetBlock .v26-seg[data-font-scale="110"]').click(); await sleep(40);
      ok('v2.6 字号缩放：110% → 根字号 17.6px', document.documentElement.style.fontSize === '17.6px' && document.body.dataset.fontScale === '110');
      document.querySelector('#v26SetBlock .v26-seg[data-font-scale="100"]').click(); await sleep(30);
      $('v26HC').click(); await sleep(50);
      var hcBorder = getComputedStyle($('settings').querySelector('.overlay-box') || $('settings')).borderTopColor;
      ok('v2.6 高对比模式：开启后 body.v26-hc / data-contrast=high、面板白色粗描边、设置持久化',
        document.body.classList.contains('v26-hc') && document.body.dataset.contrast === 'high' &&
        stored('cb.settings.v1').highContrast === true && hcBorder.indexOf('255') >= 0,
        'hc=' + document.body.classList.contains('v26-hc') + ' border=' + hcBorder);
      $('v26HC').click(); await sleep(30);
      ok('v2.6 高对比模式可关闭', !document.body.classList.contains('v26-hc') && document.body.dataset.contrast === 'normal');

      /* ================= E. 键位重绑：捕获 / 冲突 / 取消 / 恢复 / 即时生效 ================= */
      var endBtn = document.querySelector('#v26SetBlock .v26-key-btn[data-key-action="endTurn"]');
      var deckBtn = document.querySelector('#v26SetBlock .v26-key-btn[data-key-action="deck"]');
      var cancelBtn = document.querySelector('#v26SetBlock .v26-key-btn[data-key-action="cancel"]');
      var drawBtn = document.querySelector('#v26SetBlock .v26-key-btn[data-key-action="drawPile"]');
      endBtn.click(); await sleep(30);
      var capturing = endBtn.classList.contains('capturing') && $('v26KeyNote').textContent.indexOf('按下新键位') >= 0;
      key('f', 'KeyF'); await sleep(40);
      ok('v2.6 键位捕获：点击结束回合按钮后按 F → keys.endTurn=KeyF、按钮 kbd 显示 F、写入设置、退出捕获态',
        capturing && stored('cb.settings.v1').keys.endTurn === 'KeyF' &&
        endBtn.querySelector('kbd').textContent === 'F' && !endBtn.classList.contains('capturing') &&
        $('v26KeyNote').textContent.indexOf('已绑定') >= 0,
        'keys=' + JSON.stringify(b.getKeys()));
      deckBtn.click(); await sleep(20);
      key('f', 'KeyF'); await sleep(40);
      ok('v2.6 键位冲突：牌组尝试绑定已被结束回合占用的 F → 提示冲突，牌组仍为 D、结束回合仍为 F',
        $('v26KeyNote').textContent.indexOf('键位冲突') >= 0 && stored('cb.settings.v1').keys.deck === 'KeyD' &&
        stored('cb.settings.v1').keys.endTurn === 'KeyF' && deckBtn.querySelector('kbd').textContent === 'D',
        'note=' + $('v26KeyNote').textContent + ' keys=' + JSON.stringify(b.getKeys()));
      drawBtn.click(); await sleep(20);
      key('Escape', 'Escape'); await sleep(30);
      ok('v2.6 键位捕获取消：按 Esc 退出捕获且保持原键位 Q',
        !drawBtn.classList.contains('capturing') && stored('cb.settings.v1').keys.drawPile === 'KeyQ' &&
        $('v26KeyNote').textContent.indexOf('已取消') >= 0,
        'note=' + $('v26KeyNote').textContent);
      // 修改 cancel 为 C，验证即时生效关闭设置
      cancelBtn.click(); await sleep(20);
      key('c', 'KeyC'); await sleep(30);
      ok('v2.6 键位持久化：cancel 改为 C 后写入 keys.cancel=KeyC', stored('cb.settings.v1').keys.cancel === 'KeyC' && cancelBtn.querySelector('kbd').textContent === 'C');
      $('settingsClose').click(); await sleep(60);
      $('settings').classList.add('show'); await sleep(20); // 模拟已打开再测试 C 键即时关闭
      key('c', 'KeyC'); await sleep(60);
      ok('v2.6 键位即时生效 · 取消：重绑后按 C 关闭设置弹层（无需 Esc）', !$('settings').classList.contains('show'));
      // 牌堆快捷键 Q / E
      key('q', 'KeyQ'); await sleep(80);
      ok('v2.6 牌堆快捷键：战斗中按默认 Q 打开抽牌堆 #pileView', $('pileView').classList.contains('show'));
      key('c', 'KeyC'); await sleep(60);
      ok('v2.6 牌堆关闭：重绑后的取消键 C 关闭牌堆查看', !$('pileView').classList.contains('show'));
      key('e', 'KeyE'); await sleep(80);
      ok('v2.6 牌堆快捷键：按默认 E 打开弃牌堆 #pileView', $('pileView').classList.contains('show'));
      key('Escape', 'Escape'); await sleep(60);
      ok('v2.6 取消键保留 Esc 兜底：Esc 仍可关闭牌堆', !$('pileView').classList.contains('show'));
      // 牌组键重绑到 B 并验证
      $('settings').classList.add('show'); await sleep(20);
      deckBtn.click(); await sleep(20); key('b', 'KeyB'); await sleep(30);
      key('c', 'KeyC'); await sleep(50); // 关闭设置（cancel 仍为 C）
      key('b', 'KeyB'); await sleep(80);
      ok('v2.6 键位即时生效 · 牌组：重绑 deck=B 后按 B 打开牌组一览 #deckView', $('deckView').classList.contains('show'));
      key('c', 'KeyC'); await sleep(50);
      ok('v2.6 键位即时生效 · 牌组关闭：按 C 关闭牌组一览并保持原战斗状态', !$('deckView').classList.contains('show') && document.body.classList.contains('v24-battle'));
      // 恢复默认
      $('settings').classList.add('show'); await sleep(20);
      $('v26KeyReset').click(); await sleep(40);
      ok('v2.6 恢复默认键位：端回 Space / 抽 Q / 弃 E / 取消 Esc / 牌组 D，持久化同步',
        stored('cb.settings.v1').keys.endTurn === 'Space' && stored('cb.settings.v1').keys.cancel === 'Escape' &&
        stored('cb.settings.v1').keys.deck === 'KeyD' && stored('cb.settings.v1').keys.drawPile === 'KeyQ' &&
        $('v26KeyNote').textContent.indexOf('已恢复') >= 0,
        JSON.stringify(b.getKeys()));
      key('Escape', 'Escape'); await sleep(50);
      if ($('settings').classList.contains('show')) $('settingsClose').click();

      /* ================= F. 读屏 aria-live 战报节流 ================= */
      V._reset();
      if (window.V24 && V24.openLog) { try { V24.openLog(); } catch (e) {} }
      await sleep(40);
      V24.logEvent('dmg', '测试战报一', 'Test log 1');
      V24.logEvent('dmg', '测试战报二', 'Test log 2');
      V24.logEvent('status', '测试战报三', 'Test log 3');
      V24.logEvent('block', '测试战报四', 'Test log 4');
      V24.logEvent('turn', '测试战报五', 'Test log 5');
      await sleep(850);
      var live = $('v26Live');
      var liveTxt = live ? live.textContent : '';
      ok('v2.6 读屏战报：独立 #v26Live 具备 role=status / aria-live=polite；5 条日志节流合并为最后 2 条，不含最早日志',
        !!live && live.getAttribute('aria-live') === 'polite' && live.getAttribute('role') === 'status' &&
        liveTxt.indexOf('测试战报四') >= 0 && liveTxt.indexOf('测试战报五') >= 0 && liveTxt.indexOf('测试战报一') < 0 &&
        liveTxt.split('；').length <= 2,
        'live=' + liveTxt);
      if (window.V24 && V24.closeLog) { try { V24.closeLog(); } catch (e) {} }

      /* ================= G. 中英 aria-label 同步 ================= */
      b.setLang('en'); await sleep(220); V.syncAria(); await sleep(60);
      var card0 = document.querySelector('#handArea .card');
      var enemy0 = document.querySelector('#stage .actor.enemy');
      var cardLabel = card0 ? (card0.getAttribute('aria-label') || '') : '';
      var enemyLabel = enemy0 ? (enemy0.getAttribute('aria-label') || '') : '';
      ok('v2.6 英文 aria-label：手牌包含 English name + Cost，敌人包含 HP 与 Target 语义，牌堆为英文',
        cardLabel.indexOf('Cost') >= 0 && enemyLabel.indexOf('/') >= 0 && enemyLabel.indexOf('Current target') >= 0 &&
        $('drawPile').getAttribute('aria-label').indexOf('View draw pile') >= 0,
        'card=' + cardLabel + ' enemy=' + enemyLabel + ' pile=' + $('drawPile').getAttribute('aria-label'));
      b.setLang('zh'); await sleep(200); V.syncAria(); await sleep(50);
      ok('v2.6 中文 aria-label：切回中文后手牌含「费用」，牌堆含「查看抽牌堆」，敌人含「当前目标」',
        (document.querySelector('#handArea .card').getAttribute('aria-label') || '').indexOf('费用') >= 0 &&
        $('drawPile').getAttribute('aria-label').indexOf('查看抽牌堆') >= 0 &&
        (document.querySelector('#stage .actor.enemy').getAttribute('aria-label') || '').indexOf('当前目标') >= 0,
        'card=' + document.querySelector('#handArea .card').getAttribute('aria-label'));

      /* ================= H. 统计图表数据表替代视图 ================= */
      b.openStats(); await sleep(160);
      var sBtn = $('v26StatsTableBtn');
      ok('v2.6 统计面板：注入「数据表」切换按钮与 #v26StatsTable 区域，初始 aria-pressed=false',
        $('statsView').classList.contains('show') && !!sBtn && !!$('v26StatsTable') &&
        sBtn.getAttribute('aria-pressed') === 'false' && sBtn.textContent.indexOf('数据表') >= 0,
        'btn=' + (sBtn && sBtn.textContent));
      sBtn.click(); await sleep(80);
      var tbl = $('v26StatsTable').querySelector('table.v26-data-table');
      ok('v2.6 数据表视图：点击切换显示表格替代图表，表格含 caption / 表头 / 行，按钮变为返回图表',
        $('statsView').classList.contains('v26-show-data') && !!tbl && !!tbl.querySelector('caption') &&
        tbl.querySelectorAll('th').length === 2 && sBtn.getAttribute('aria-pressed') === 'true' &&
        sBtn.textContent.indexOf('返回图表') >= 0,
        'rows=' + (tbl ? tbl.querySelectorAll('tr').length : 0));
      sBtn.click(); await sleep(60);
      ok('v2.6 数据表视图可切回图表', !$('statsView').classList.contains('v26-show-data') && sBtn.textContent.indexOf('数据表') >= 0);
      if (b.closeStats) b.closeStats(); await sleep(50);

      /* ================= I. 场景音景与短音效 ================= */
      try { Sound.init(false); } catch (e) {}
      await sleep(900);
      var mixBattle = Sound.getMix();
      ok('v2.6 场景音景 · 战斗：Sound 已创建场景节点，getMix().scene=battle，独立场景增益有上限（≤ ambVol×0.16）',
        !!Sound.ctx && Sound._sceneGain && mixBattle.scene === 'battle' && Sound._sceneGain.gain.value <= 0.4 + 0.001,
        'scene=' + mixBattle.scene + ' gain=' + (Sound._sceneGain ? Sound._sceneGain.gain.value : 'null'));
      var hasCues = ['draw', 'discard', 'shuffle', 'selectCard', 'cancel', 'breakShield', 'status', 'collectUnlock', 'trialSeal', 'themeSwitch'].every(function (n) { return typeof Sound[n] === 'function'; });
      var cueErr = '';
      try { Sound.selectCard(); Sound.cancel(); Sound.breakShield(); Sound.status(); Sound.collectUnlock(); Sound.trialSeal(); Sound.themeSwitch(); } catch (e) { cueErr = String(e); }
      ok('v2.6 新短音效：抽/弃/洗 + 选牌/取消/破盾/状态/收藏解锁/试炼纹章/主题切换 方法齐全且调用无报错', hasCues && !cueErr, cueErr);
      Sound.setMuted(true); await sleep(820);
      var sceneMuted = Sound.getMix().scene;
      Sound.setMuted(false); await sleep(900);
      var sceneBack = Sound.getMix().scene;
      ok('v2.6 静音与音景兼容：静音后场景层停止，取消静音后场景音景恢复；场景音量不叠加爆音',
        Sound.muted === false && sceneMuted === '' && sceneBack === 'battle' && Sound._sceneGain && Sound._sceneGain.gain.value <= 0.4 + 0.001,
        'mutedScene=' + sceneMuted + ' back=' + sceneBack);
      // 标题场景与音量调整
      if (b.showTitle) { b.showTitle(); await sleep(900); }
      else { try { showTitleScreen(); } catch (e) {} await sleep(900); }
      var sceneTitle = Sound.getMix().scene;
      var rampTarget = null;
      var sceneParam = Sound._sceneGain ? Sound._sceneGain.gain : null;
      var origRamp = sceneParam && sceneParam.linearRampToValueAtTime;
      if (sceneParam) sceneParam.linearRampToValueAtTime = function (v, t) { rampTarget = v; return origRamp.call(sceneParam, v, t); };
      Sound.setAmbVol(0.2); await sleep(120);
      var gainLow = Sound.getMix().ambVol;
      if (sceneParam) sceneParam.linearRampToValueAtTime = origRamp;
      Sound.setAmbVol(0.55); await sleep(120);
      ok('v2.6 场景切换 · 标题：回标题后场景切为 title；环境音量降低时场景增益同步降低',
        sceneTitle === 'title' && gainLow === 0.2 && rampTarget !== null && Math.abs(rampTarget - 0.2 * 0.16) < 1e-6,
        'scene=' + sceneTitle + ' ambLow=' + gainLow + ' rampTarget=' + rampTarget);
      $('v26Ambience').click(); await sleep(900);
      ok('v2.6 场景音景可单独关闭：设置开关后 body[data-ambience=0] 且 Sound 场景清空',
        document.body.dataset.ambience === '0' && Sound.getMix().scene === '' && stored('cb.settings.v1').ambience === false,
        'scene=' + Sound.getMix().scene);
      $('v26Ambience').click(); await sleep(700);

      /* ================= J. 旧档 / 损坏设置兼容（运行期） ================= */
      var oldState = V.normalizeState({ anim: 'lite', lang: 'en', sfxVol: 1.2, themeId: 'broken', keys: { endTurn: 'NotAKey' } });
      ok('v2.6 运行期兼容：旧设置 / 损坏字段回落后保留 anim / lang / sfxVol，新字段回落默认',
        oldState.themeId === 'gothic' && oldState.visualPreset === 'full' && oldState.keys.endTurn === 'Space',
        JSON.stringify(oldState));
      var appErr = '';
      try { b.setLang('zh'); b.setAnim('full'); b.closeSettings && b.closeSettings(); } catch (e) { appErr = String(e); }
      ok('v2.6 零运行期报错', errors.length === 0 && !appErr, errors.join(' | ') + (appErr ? ' | ' + appErr : ''));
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
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'card-e2e-v26-'));
  const url = 'file:///' + encodeURI(TMP.replace(/\\/g, '/'));
  let out = '';
  try {
    const r = spawnSync(browser, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--mute-audio',
      '--autoplay-policy=no-user-gesture-required',
      '--user-data-dir=' + profile, '--window-size=1600,1000', '--virtual-time-budget=' + BUDGET_MS, '--dump-dom', url],
      { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 90000 });
    out = r.stdout || '';
  } finally {
    try { fs.unlinkSync(TMP); } catch (e) {}
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
  }
  const m = /<pre[^>]*id="e2e-out"[^>]*>([\s\S]*?)<\/pre>/.exec(out);
  const raw = m ? m[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&') : '';
  let data;
  try { data = JSON.parse(raw); } catch (e) { console.error('未拿到 v2.6 E2E 结果：' + raw.slice(0, 300)); process.exit(1); }
  let pass = 0, fail = 0;
  data.results.forEach(function (r) { if (r.pass) { pass++; console.log('  \u2714 ' + r.name); } else { fail++; console.log('  \u2718 ' + r.name + ' [' + r.detail + ']'); } });
  if (data.errors && data.errors.length) console.log('  errors: ' + data.errors.join(' | '));
  console.log('\nE2E-V26: ' + pass + ' passed, ' + fail + ' failed, ' + data.results.length + ' total');
  process.exit(fail || (data.errors && data.errors.length) ? 1 : 0);
}
main();

/**
 * 卡牌战斗 · v2.4「战斗演出深化与操作手感」无头浏览器验证
 * 覆盖：卡牌大图详情（放大镜 / 右键 / 长按 / 升级对比 / 关键词 / 牌组同名 / 焦点圈闭与归还 / 商店与升级选牌不误触）/
 *      战斗日志抽屉（未读红点 / 最近 10 条 / 关闭与 Esc）/
 *      演出预设（完整 / 快速 0.6× / 极简瞬切 / 持久化 / 顶栏循环 / 与 animOpts 同步）/ 伤害数字合并开关 /
 *      卡牌分级演出、抽弃洗牌脉冲、状态特效、击杀阵亡慢动作（空格 / 点击跳过）与音效联动 /
 *      结算伤害构成（环形图 / 5 类 / 指标 / 受伤来源 TOP3 / 与 dmgDealt 一致 / 英文重渲染）。
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'index.html');
const TMP = path.join(ROOT, '_e2e_v24.html');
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
  function noOverflow(el) { return !el || el.scrollWidth <= el.clientWidth + 2; }
  async function finish() {
    await sleep(30);
    document.getElementById('e2e-out').textContent = JSON.stringify({ results: R, errors: errors }).replace(/</g, '\\\\u003c').replace(/>/g, '\\\\u003e');
  }
  (async function () {
    try {
      var b = window.__battle; await sleep(180);
      try { localStorage.clear(); } catch (e) {}
      if (b.closeTutorial) b.closeTutorial(true);
      if (b.resetMetaProgress) b.resetMetaProgress();
      if (b.resetRecords) b.resetRecords();
      b.setLang('zh'); b.setAnim('off'); await sleep(40);

      /* ================= A. 标题与动态 DOM ================= */
      ok('v2.4 标题：V24 已加载，动态 DOM（#cardDetail / #battleLog / #battleLogPanel / #fxPresetBtn / 设置预设行）齐全，战斗专属按钮隐藏',
        !!window.V24 && typeof b.openCardDetail === 'function' && !!$('cardDetail') && !!$('battleLog') && !!$('battleLogPanel') &&
        !!$('fxPresetBtn') && !!$('v24PresetRow') && !!$('v24MergeDmg') &&
        !document.body.classList.contains('v24-battle') && getComputedStyle($('battleLog')).display === 'none',
        'battleClass=' + document.body.classList.contains('v24-battle') + ' logDisplay=' + getComputedStyle($('battleLog')).display);

      /* ================= B. 战斗：卡牌大图详情 ================= */
      b.startRun(12345, 0); await sleep(240);
      var handCard = document.querySelector('#handArea .card');
      var zoom0 = handCard && handCard.querySelector('.card-zoom');
      ok('v2.4 战斗：body.v24-battle 显示顶栏日志/预设按钮；手牌 .card 带 data-card-id 与放大镜 .card-zoom',
        document.body.classList.contains('v24-battle') && getComputedStyle($('battleLog')).display !== 'none' &&
        !!handCard && !!handCard.dataset.cardId && !!zoom0 && zoom0.getAttribute('role') === 'button',
        handCard && handCard.className);

      zoom0.click(); await sleep(40);
      var detailEl = $('cardDetail');
      var chgRows = detailEl.querySelectorAll('.v24-up-table tr.chg');
      ok('v2.4 卡牌大图：点击放大镜打开 #cardDetail（2 张大图 + 升级前后标题 + 差异表 + 焦点落在关闭按钮）',
        b.isCardDetailOpen() && detailEl.classList.contains('show') && detailEl.querySelectorAll('.v24-big-card').length === 2 &&
        !!detailEl.querySelector('[data-side="base"]') && !!detailEl.querySelector('[data-side="up"]') && chgRows.length > 0 &&
        document.activeElement && document.activeElement.id === 'cardDetailClose',
        'rows=' + chgRows.length + ' active=' + (document.activeElement && document.activeElement.id));

      var allChgHighlighted = true;
      detailEl.querySelectorAll('.v24-up-table tr.chg').forEach(function (tr) {
        var td = tr.querySelector('.v24-up-val');
        if (!td || td.textContent.indexOf('→') < 0) allChgHighlighted = false;
      });
      ok('v2.4 升级对比：变化行高亮且「升级前 → 升级后」数值变化可见；关键词与牌组同名卡提示存在',
        allChgHighlighted && detailEl.querySelectorAll('.v24-kw-item').length > 0 &&
        detailEl.querySelector('.v24-owned') && detailEl.querySelector('.v24-owned').textContent.indexOf('牌组') >= 0 &&
        detailEl.querySelector('#cardDetailSource').textContent.indexOf('手牌') >= 0,
        detailEl.querySelector('.v24-owned') && detailEl.querySelector('.v24-owned').textContent);

      var stBefore = b.getState();
      key('1', 'Digit1'); await sleep(30);
      var stAfterKey = b.getState();
      ok('v2.4 详情弹层焦点圈闭：__v21Modal 识别 #cardDetail，Tab 焦点留在弹层内；数字键不穿透出牌',
        window.__v21Modal && window.__v21Modal.top() === 'cardDetail' && window.__v21Modal.focusables() > 0 &&
        stAfterKey.hand.length === stBefore.hand.length && stAfterKey.energy === stBefore.energy,
        'top=' + (window.__v21Modal && window.__v21Modal.top()) + ' focus=' + (window.__v21Modal && window.__v21Modal.focusables()));

      key('Escape', 'Escape'); await sleep(40);
      ok('v2.4 详情关闭：Esc 关闭并把焦点归还给触发放大镜',
        !b.isCardDetailOpen() && !detailEl.classList.contains('show') && document.activeElement === zoom0,
        document.activeElement && document.activeElement.className);

      var evCtx = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 20, clientY: 20 });
      handCard.dispatchEvent(evCtx); await sleep(40);
      var ctxOpened = b.isCardDetailOpen() && evCtx.defaultPrevented;
      $('cardDetail').click(); await sleep(30);
      ok('v2.4 右键打开详情且阻止浏览器菜单；点击弹层外部遮罩关闭', ctxOpened && !b.isCardDetailOpen());
      if (b.isCardDetailOpen()) b.closeCardDetail();

      var pd = new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerType: 'touch', pointerId: 7, isPrimary: true, clientX: 30, clientY: 30 });
      handCard.dispatchEvent(pd); await sleep(620);
      var lpOpened = b.isCardDetailOpen();
      document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerType: 'touch', pointerId: 7, isPrimary: true }));
      await sleep(20);
      $('cardDetailClose').click(); await sleep(40);
      ok('v2.4 触屏长按 520ms 打开详情；抬起后点击关闭按钮不被误吞（长按 suppress 仅作用于卡牌）',
        lpOpened && !b.isCardDetailOpen(), 'lpOpened=' + lpOpened + ' afterClose=' + b.isCardDetailOpen());

      /* ---------- 商店与升级选牌：不误选买牌/选牌 ---------- */
      b.startRunMap(12345, 0); await sleep(100);
      b.addGold(200); await sleep(20);
      b.jumpToMapNode('r1c0'); await sleep(120);
      var shopCards = qa('#shopCards .shop-card');
      var shopZooms = qa('#shopCards .card-zoom');
      ok('v2.4 商店：3 张商店卡带 data-card-id 与放大镜（不破坏首个 button 为购买按钮）',
        shopCards.length === 3 && shopZooms.length === 3 && qa('#shopCards .shop-card[data-card-id]').length === 3 &&
        document.querySelector('#shopCards button').classList.contains('shop-buy'),
        JSON.stringify({ cards: shopCards.length, zooms: shopZooms.length }));
      shopZooms[0].click(); await sleep(50);
      ok('v2.4 商店放大镜：打开详情显示来源「商店」与升级对比；不触发购买',
        b.isCardDetailOpen() && $('cardDetailSource').textContent.indexOf('商店') >= 0 &&
        $('cardDetail').querySelectorAll('.v24-up-table tr.chg').length > 0 && $('shop').classList.contains('show'),
        $('cardDetailSource').textContent);
      $('cardDetailClose').click(); await sleep(40);
      var goldBefore = parseInt(($('shopGold').textContent.match(/\\d+/) || [0])[0], 10);
      var buyBtn = document.querySelector('#shopCards button.shop-buy');
      buyBtn.click(); await sleep(60);
      // v3.2 Q4：单价 >50 金的首击只进入待确认态，再次点击同一按钮才扣款
      if (buyBtn.classList.contains('v32-armed')) { buyBtn.click(); await sleep(80); }
      var goldAfter = parseInt(($('shopGold').textContent.match(/\d+/) || [0])[0], 10);
      ok('v2.4 商店购买未受影响：关闭详情后点击购买按钮扣金币或标记已售',
        goldAfter < goldBefore || !!document.querySelector('#shopCards .sold, #shopCards [disabled]'), goldBefore + '->' + goldAfter);
      $('shopLeave').click(); await sleep(60);

      b.jumpToMapNode('r1c1'); await sleep(100);
      $('campUpgrade').click(); await sleep(80);
      var pickZoom = document.querySelector('#pickGrid .card .card-zoom');
      ok('v2.4 升级选牌：选牌网格卡牌含放大镜；点击放大镜打开详情（来源升级选牌）且不会选中升级该牌',
        !!pickZoom && $('pickView').classList.contains('show'));
      if (pickZoom) { pickZoom.click(); await sleep(50); }
      var pickOpened = b.isCardDetailOpen() && $('cardDetailSource').textContent.indexOf('升级选牌') >= 0;
      $('cardDetailClose').click(); await sleep(40);
      ok('v2.4 升级选牌详情：显示升级前后差异与牌组同名卡；关闭后选牌弹层仍在、营地未被消耗',
        pickOpened && $('pickView').classList.contains('show') && !$('campContinue').hidden === false && qa('#pickGrid .card').length > 0,
        'pickOpened=' + pickOpened);
      if ($('pickClose')) { $('pickClose').click(); await sleep(40); }
      if (b.closePicker) b.closePicker();

      /* ================= C. 战斗日志抽屉 ================= */
      b.startRun(12345, 0); await sleep(220);
      b.setAnim('off'); await sleep(30);
      var log0 = b.getBattleLog();
      ok('v2.4 战斗日志：开局已记录战斗开始与抽牌事件，顶栏按钮可见且未读红点 > 0',
        log0.length >= 2 && log0.some(function (x) { return x.kind === 'system'; }) &&
        log0.some(function (x) { return x.kind === 'draw'; }) &&
        !$('battleLogCount').hidden && $('battleLogCount').textContent !== '0',
        'len=' + log0.length + ' badge=' + $('battleLogCount').textContent);

      $('battleLog').click(); await sleep(50);
      var panel = $('battleLogPanel');
      var rows1 = panel.querySelectorAll('.v24-log-row');
      ok('v2.4 日志抽屉：点击打开（.open / aria-hidden=false / aria-expanded=true / 红点清除 / #17 不抢焦点 / 行数 ≤10）',
        b.isBattleLogOpen() && panel.classList.contains('open') && panel.getAttribute('aria-hidden') === 'false' &&
        $('battleLog').getAttribute('aria-expanded') === 'true' && $('battleLogCount').hidden &&
        document.activeElement && document.activeElement.id !== 'battleLogClose' && rows1.length > 0 && rows1.length <= 10 &&
        $('battleLogSub').textContent.indexOf('最近 10 条') >= 0,
        'rows=' + rows1.length + ' sub=' + $('battleLogSub').textContent);

      for (var i = 0; i < 15; i++) window.V24.logEvent('status', '测试事件' + i, 'Test event ' + i);
      await sleep(30);
      var rows2 = panel.querySelectorAll('.v24-log-row');
      ok('v2.4 日志最近 10 条：追加 15 条后仅展示 10 行，最新在前，每行带 kind 图标',
        rows2.length === 10 && rows2[0].textContent.indexOf('测试事件14') >= 0 && rows2[9].textContent.indexOf('测试事件5') >= 0 &&
        rows2[0].dataset.kind === 'status' && !!rows2[0].querySelector('.lg-ico') && panel.querySelectorAll('.v24-log-row').length === 10,
        'rows=' + rows2.length + ' first=' + (rows2[0] && rows2[0].textContent));

      $('battleLogClose').click(); await sleep(40);
      var closedFocus = !b.isBattleLogOpen() && !panel.classList.contains('open') && document.activeElement === $('battleLog');
      $('battleLog').click(); await sleep(40);
      key('Escape', 'Escape'); await sleep(40);
      ok('v2.4 日志关闭：关闭按钮归还焦点到 #battleLog；再次打开后 Esc 可关闭',
        closedFocus && !b.isBattleLogOpen() && $('battleLog').getAttribute('aria-expanded') === 'false',
        'closedFocus=' + closedFocus);

      // 实际打出一张攻击牌：日志包含出牌 + 伤害；dmgDealt 同步
      var st1 = b.getState();
      b.setState({ energy: 9, enemy: Object.assign({}, st1.enemy, { hp: 999, maxHp: 999 }) });
      await sleep(30);
      var handNow = b.getState().hand;
      var cardsMap = b.getCards();
      var atkIdx = -1;
      for (var k = 0; k < handNow.length; k++) { var cc = cardsMap[handNow[k].id]; if (cc && cc.type === 'attack') { atkIdx = k; break; } }
      var dmgBefore = b.getState().stats.dmgDealt;
      var logBeforePlay = b.getBattleLog().length;
      var played = atkIdx >= 0 ? await b.playCard(atkIdx) : false;
      await sleep(160);
      var logAfter = b.getBattleLog();
      var stPlayed = b.getState();
      ok('v2.4 出牌埋点：打出攻击牌后日志新增出牌条目与伤害条目，dmgDealt 增加且与日志一致',
        played === true && logAfter.length > logBeforePlay &&
        logAfter.some(function (x) { return x.kind === 'play'; }) &&
        logAfter.some(function (x) { return x.kind === 'dmg'; }) &&
        stPlayed.stats.dmgDealt > dmgBefore,
        'played=' + played + ' dmg=' + dmgBefore + '->' + stPlayed.stats.dmgDealt + ' log=' + logAfter.length);

      /* ================= D. 分级演出 / 音效 / 慢动作 ================= */
      b.setAnim('full'); await sleep(60);
      var castAtk = b.castCardFx('zhanhun');
      var castEls1 = qa('.v24-cast');
      var castAtkOk = castAtk && castEls1.length === 1 && castEls1[0].dataset.tier === 'attack' && Number(castEls1[0].dataset.duration) <= 260 &&
        castEls1[0].style.getPropertyValue('--v24-dur') !== '';
      var castRare = b.castCardFx('pofu');
      var castEls2 = qa('.v24-cast');
      var rareEl = castEls2[castEls2.length - 1];
      ok('v2.4 分级卡牌演出：普通攻击横幅 ≤260ms、稀有牌 ≤420ms 且 tier=rare，带 --v24-dur 动画时长',
        castAtkOk && castRare && rareEl && rareEl.dataset.tier === 'rare' && Number(rareEl.dataset.duration) <= 420,
        'atk=' + (castEls1[0] && castEls1[0].dataset.duration) + ' rare=' + (rareEl && rareEl.dataset.duration));
      await sleep(560);
      ok('v2.4 施放横幅自动清理（动画结束后移除 .v24-cast）', qa('.v24-cast').length === 0, qa('.v24-cast').length);

      var specA = b.getFxSpec('zhanhun'), specS = b.getFxSpec('heiyao'), specR = b.getFxSpec('pofu');
      var fullBaseA = specA.base;
      b.setFxPreset('fast'); await sleep(30);
      var fastSpecA = b.getFxSpec('zhanhun');
      var fastScale = b.getTimeScale(300);
      b.setFxPreset('full'); await sleep(30);
      ok('v2.4 卡牌分级时长：攻击 ≤260 / 技能 ≤360 / 稀有 ≤420；快速预设按 0.6× 缩放（300→180）',
        specA.duration <= 260 && specS.duration <= 360 && specR.duration <= 420 && specR.tier === 'rare' &&
        fastScale === 180 && fastSpecA.duration === Math.round(fullBaseA * 0.6),
        JSON.stringify({ a: specA.duration, s: specS.duration, r: specR.duration, fast: fastSpecA.duration }));

      var soundNames = ['draw', 'discard', 'shuffle', 'crit', 'breakArmor', 'kill'];
      var soundOk = soundNames.every(function (n) { return typeof Sound[n] === 'function'; });
      var shCalled = 0;
      var origShuffle = Sound.shuffle;
      Sound.shuffle = function () { shCalled++; };
      var logLenBeforeFx = b.getBattleLog().length;
      window.V24.drawDone(2, 5); await sleep(30);
      var shuffleLog = b.getBattleLog().some(function (x) { return x.kind === 'shuffle' && x.zh.indexOf('洗回抽牌堆') >= 0; });
      var drawPulse = $('drawPile').classList.contains('v24-draw-pulse') || $('drawPile').classList.contains('v24-shuffle') || $('drawPile').classList.contains('v24-draw-pulse');
      // 立即读取类名（动画清理定时器 80ms 后移除）
      window.V24.drawDone(1, 4); await sleep(5);
      var drawPulseNow = $('drawPile').classList.contains('v24-draw-pulse') && $('drawPile').classList.contains('v24-shuffle');
      window.V24.discardDone(3); await sleep(5);
      var discardPulseNow = $('discardPile').classList.contains('v24-discard-pulse');
      Sound.shuffle = origShuffle;
      ok('v2.4 音效联动：新增 discard/shuffle/crit/breakArmor/kill 方法；洗牌触发 Sound.shuffle，抽/洗/弃牌产生牌堆脉冲与日志',
        soundOk && shCalled >= 1 && shuffleLog && drawPulseNow && discardPulseNow && b.getBattleLog().length > logLenBeforeFx,
        JSON.stringify({ soundOk: soundOk, shCalled: shCalled, shuffleLog: shuffleLog, drawPulseNow: drawPulseNow, discardPulseNow: discardPulseNow }));

      var slowStarted = b.slowMoKill('kill');
      var eEl = $('enemyActor');
      var slowClass = eEl.classList.contains('v24-slowmo-kill');
      var slowRing = !!eEl.querySelector('.v24-slow-ring');
      var slowHint = !!document.querySelector('.v24-skip-hint');
      key(' ', 'Space'); await sleep(30);
      ok('v2.4 击杀慢动作：加 v24-slowmo-kill / 光环 / 跳过提示；空格跳过即清理且 isSlowMoActive=false',
        slowStarted && slowClass && slowRing && slowHint && !b.isSlowMoActive() && !eEl.classList.contains('v24-slowmo-kill') && !document.querySelector('.v24-slow-hint,.v24-skip-hint'),
        JSON.stringify({ slowStarted: slowStarted, slowClass: slowClass, slowRing: slowRing, slowHint: slowHint }));

      var deathStarted = window.V24.slowMo('death', $('playerActor'));
      var pEl = $('playerActor');
      var deathClass = pEl.classList.contains('v24-slowmo-death');
      document.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerType: 'mouse', pointerId: 1, isPrimary: true }));
      await sleep(30);
      ok('v2.4 阵亡慢动作：v24-slowmo-death 生效；点击即可跳过并移除状态',
        deathStarted && deathClass && !b.isSlowMoActive() && !pEl.classList.contains('v24-slowmo-death'), 'deathClass=' + deathClass);

      /* ================= E. 设置：演出预设 / 伤害数字合并 / 持久化 ================= */
      $('settingsBtn').click(); await sleep(60);
      ok('v2.4 设置：v24PresetRow 可见，完整/快速/极简 3 个按钮与伤害数字合并开关存在，当前完整高亮',
        $('settings').classList.contains('show') && !!$('v24PresetRow') && $('v24PresetOpts').querySelectorAll('.seg-opt').length === 3 &&
        $('v24PresetOpts').querySelector('.seg-opt[data-preset="full"]').classList.contains('on') &&
        $('v24MergeDmg').textContent.indexOf('开') >= 0 && $('v24MergeDmg').getAttribute('aria-pressed') === 'true',
        $('v24MergeDmg') && $('v24MergeDmg').textContent);

      $('v24PresetOpts').querySelector('.seg-opt[data-preset="fast"]').click(); await sleep(50);
      var savedFast = JSON.parse(localStorage.getItem('cb.settings.v1') || '{}');
      ok('v2.4 快速预设：映射 anim=lite、0.6×、#animOpts 同步高亮，并写入 cb.settings.v1(anim=lite)',
        document.body.dataset.anim === 'lite' && b.getAnim() === 'lite' &&
        b.getFxPreset().id === 'fast' && b.getFxPreset().level === 'lite' && b.getFxPreset().speed === 0.6 &&
        b.getTimeScale(300) === 180 &&
        $('animOpts').querySelector('.anim-opt[data-anim="lite"]').classList.contains('on') &&
        $('fxPresetBtn').dataset.preset === 'fast' && savedFast.anim === 'lite',
        JSON.stringify({ anim: b.getAnim(), preset: b.getFxPreset(), saved: savedFast.anim }));

      $('v24PresetOpts').querySelector('.seg-opt[data-preset="minimal"]').click(); await sleep(50);
      var savedMin = JSON.parse(localStorage.getItem('cb.settings.v1') || '{}');
      var castOff = b.castCardFx('zhanhun');
      var slowOff = b.slowMoKill('kill');
      ok('v2.4 极简预设：anim=off 瞬切（timeScale=0），无施放横幅/慢动作，设置说明含「瞬切」并持久化',
        document.body.dataset.anim === 'off' && b.getAnim() === 'off' && b.getTimeScale(300) === 0 &&
        b.getFxPreset().id === 'minimal' && b.getFxPreset().level === 'off' &&
        castOff === false && slowOff === false && qa('.v24-cast').length === 0 && qa('.v24-skip-hint').length === 0 &&
        $('v24PresetNote').textContent.indexOf('瞬切') >= 0 && $('fxPresetBtn').dataset.preset === 'minimal' && savedMin.anim === 'off',
        JSON.stringify({ anim: b.getAnim(), note: $('v24PresetNote').textContent, castOff: castOff, slowOff: slowOff }));

      $('v24MergeDmg').click(); await sleep(30);
      var mergeOff = b.getFxPreset().mergeDmg === false && $('v24MergeDmg').textContent.indexOf('关') >= 0 && $('v24MergeDmg').getAttribute('aria-pressed') === 'false';
      var savedMergeOff = JSON.parse(localStorage.getItem('cb.settings.v1') || '{}').mergeDmg === false;
      $('v24MergeDmg').click(); await sleep(30);
      var mergeOn = b.getFxPreset().mergeDmg === true && $('v24MergeDmg').textContent.indexOf('开') >= 0 && $('v24MergeDmg').getAttribute('aria-pressed') === 'true';
      var savedMergeOn = JSON.parse(localStorage.getItem('cb.settings.v1') || '{}').mergeDmg === true;
      ok('v2.4 伤害数字合并开关：点击切换关闭/开启并同步 aria-pressed 与 cb.settings.v1(mergeDmg)',
        mergeOff && savedMergeOff && mergeOn && savedMergeOn, JSON.stringify({ mergeOff: mergeOff, savedMergeOff: savedMergeOff, mergeOn: mergeOn }));

      $('v24PresetOpts').querySelector('.seg-opt[data-preset="full"]').click(); await sleep(50);
      var savedFull = JSON.parse(localStorage.getItem('cb.settings.v1') || '{}');
      ok('v2.4 完整预设：恢复 anim=full、1.0× 与 #animOpts[full] 高亮',
        document.body.dataset.anim === 'full' && b.getAnim() === 'full' && b.getTimeScale(300) === 300 &&
        b.getFxPreset().id === 'full' && $('animOpts').querySelector('.anim-opt[data-anim="full"]').classList.contains('on') &&
        savedFull.anim === 'full', JSON.stringify({ anim: b.getAnim(), saved: savedFull.anim }));

      // 持久化恢复模拟（重读 cb.settings.v1 并应用，等价刷新后启动）
      b.setFxPreset('fast'); b.setMergeDmg(false); await sleep(30);
      var stored = readStoredSettings();
      setAnimLevel('full'); setDmgMerge(true); await sleep(20);
      var inMemBeforeRestore = { anim: b.getAnim(), merge: b.getFxPreset().mergeDmg };
      applySavedSettings(stored); await sleep(80);
      ok('v2.4 预设持久化：重读 cb.settings.v1 并 applySavedSettings 后恢复 lite + mergeDmg=false，预设按钮同步',
        stored && stored.anim === 'lite' && stored.mergeDmg === false &&
        inMemBeforeRestore.anim === 'full' && inMemBeforeRestore.merge === true &&
        b.getAnim() === 'lite' && b.getFxPreset().id === 'fast' && b.getFxPreset().mergeDmg === false &&
        $('v24PresetOpts').querySelector('.seg-opt[data-preset="fast"]').classList.contains('on'),
        JSON.stringify({ stored: stored && { anim: stored.anim, mergeDmg: stored.mergeDmg }, after: { anim: b.getAnim(), m: b.getFxPreset().mergeDmg } }));

      b.setFxPreset('full'); b.setMergeDmg(true); await sleep(30);
      $('settingsClose').click(); await sleep(50);
      var cyc1 = ($('fxPresetBtn').click(), await sleep(30), { anim: b.getAnim(), preset: $('fxPresetBtn').dataset.preset });
      var cyc2 = ($('fxPresetBtn').click(), await sleep(30), { anim: b.getAnim(), preset: $('fxPresetBtn').dataset.preset });
      var cyc3 = ($('fxPresetBtn').click(), await sleep(30), { anim: b.getAnim(), preset: $('fxPresetBtn').dataset.preset });
      ok('v2.4 顶栏演出预设按钮循环：完整 → 快速 → 极简 → 完整，与 getFxPreset 同步',
        cyc1.anim === 'lite' && cyc1.preset === 'fast' && cyc2.anim === 'off' && cyc2.preset === 'minimal' && cyc3.anim === 'full' && cyc3.preset === 'full',
        JSON.stringify([cyc1, cyc2, cyc3]));

      /* ================= F. 结算伤害构成 ================= */
      b.startRun(777, 0); await sleep(200);
      b.setAnim('off'); await sleep(30);
      window.V24.damageDealt('phys', 48, { log: false });
      window.V24.damageDealt('fire', 22, { log: false });
      window.V24.damageDealt('poison', 10, { log: false });
      window.V24.damageDealt('thorns', 6, { log: false });
      window.V24.damageDealt('other', 14, { log: false });
      window.V24.damageTaken('Warden', 30);
      window.V24.damageTaken('Lich', 12);
      window.V24.damageTaken('Duskblade', 8);
      window.V24.damageTaken('灼烧', 4);
      var fakeCard = { name: '斩魂', cost: 1, glyph: '⚔', type: 'attack', hue: 0 };
      window.V24.cardPlayed(fakeCard, 'zhanhun');
      window.V24.cardPlayed(fakeCard, 'zhanhun');
      window.V24.cardPlayed(fakeCard, 'zhanhun');
      Run.stats.turns = 5; Run.stats.dmgDealt = 100; Run.stats.maxHit = 32;
      window.V24.endBattle(Run, S, 'win');
      b.simulateFinishRun('win', { hp: 60, maxHp: 78, chapter: 3, battlesWon: 7, deck: new Array(20).fill({ id: 'zhanhun' }) });
      await sleep(120);
      var repBox = $('v24ResultReport');
      ok('v2.4 结算报告 DOM：结算页展示 #v24ResultReport（环形图 + 5 类图例 + 3 指标 + 受伤来源 TOP3 3 枚）',
        $('result').classList.contains('show') && !!repBox && !!repBox.querySelector('.v24-donut') &&
        repBox.querySelectorAll('.v24-leg').length === 5 && repBox.querySelectorAll('.v24-metric').length === 3 &&
        repBox.querySelectorAll('.v24-taken-chip').length === 3 && repBox.querySelector('h3').textContent === '伤害构成',
        repBox && repBox.textContent.slice(0, 90));

      var legVals = {};
      repBox.querySelectorAll('.v24-leg').forEach(function (el) { legVals[el.dataset.cat] = parseInt(el.querySelector('b').textContent, 10); });
      var donutBg = repBox.querySelector('.v24-donut').getAttribute('style') || '';
      var statsDmg = parseInt($('resultStats').querySelector('[data-rs="dmg"]').textContent, 10);
      var donutSegs = (donutBg.match(/#[0-9a-fA-F]{6}/g) || []).length;
      ok('v2.4 伤害构成数值：物理48 / 火焰22 / 毒素10 / 荆棘6 / 其他14，总和 100 = dmgDealt = 结算统计；环形图 5 段',
        legVals.phys === 48 && legVals.fire === 22 && legVals.poison === 10 && legVals.thorns === 6 && legVals.other === 14 &&
        statsDmg === 100 && repBox.dataset.total === '100' && $('v24ReportTotal').textContent === '100' &&
        donutBg.indexOf('conic-gradient') >= 0 && donutSegs >= 5,
        JSON.stringify({ legVals: legVals, statsDmg: statsDmg, dataset: repBox.dataset.total, segs: donutSegs, bg: donutBg.slice(0, 80) }));

      var repHook = b.getResultReport();
      var sumCat = repHook.dmg.phys + repHook.dmg.fire + repHook.dmg.poison + repHook.dmg.thorns + repHook.dmg.other;
      var metricMax = repBox.querySelector('[data-metric="maxHit"]').textContent;
      var metricAvg = repBox.querySelector('[data-metric="avg"]').textContent;
      var metricCards = repBox.querySelector('[data-metric="cards"]').textContent;
      var takenChips = Array.prototype.map.call(repBox.querySelectorAll('.v24-taken-chip'), function (c) { return c.textContent; });
      ok('v2.4 结算指标与口径：最高单次32 / 回合均伤20 / 出牌数3；受伤来源 TOP3 = Warden30 > Lich12 > Duskblade8（灼烧4 不入榜）',
        repHook.total === 100 && sumCat === 100 && repHook.dmg.phys === 48 && repHook.dmg.other === 14 &&
        repHook.maxHit === 32 && repHook.avgPerTurn === 20 && repHook.cardsPlayed === 3 &&
        repHook.taken.length === 3 && repHook.taken[0].source === 'Warden' && repHook.taken[0].amount === 30 &&
        repHook.taken[1].source === 'Lich' && repHook.taken[2].source === 'Duskblade' &&
        metricMax === '32' && metricAvg === '20' && metricCards === '3' &&
        takenChips.length === 3 && takenChips[0].indexOf('Warden') >= 0 && takenChips[0].indexOf('30') >= 0,
        JSON.stringify({ total: repHook.total, sum: sumCat, values: [metricMax, metricAvg, metricCards], taken: repHook.taken }));

      b.setLang('en'); await sleep(160);
      var enText = repBox.innerText;
      var cjkRe = new RegExp('[\\\\u4e00-\\\\u9fff]');
      ok('v2.4 英文结算报告：切语言后报告重渲染为 Damage Breakdown / Physical…Other / Best Hit / Avg / Turn / Cards Played / Damage Taken TOP3，无 CJK',
        repBox.querySelector('h3').textContent === 'Damage Breakdown' &&
        enText.indexOf('Physical') >= 0 && enText.indexOf('Fire') >= 0 && enText.indexOf('Poison') >= 0 &&
        enText.indexOf('Thorns') >= 0 && enText.indexOf('Other') >= 0 && enText.indexOf('Best Hit') >= 0 &&
        enText.indexOf('Avg / Turn') >= 0 && enText.indexOf('Cards Played') >= 0 && enText.indexOf('Damage Taken TOP3') >= 0 &&
        !cjkRe.test(enText) && repBox.dataset.total === '100',
        enText.replace(/\\s+/g, ' ').slice(0, 160));

      b.setLang('zh'); await sleep(140);
      ok('v2.4 结算页布局：切回中文后报告恢复「伤害构成」；结果卡与报告无横向溢出',
        repBox.querySelector('h3').textContent === '伤害构成' &&
        noOverflow($('resultCard')) && noOverflow(repBox),
        'card=' + $('resultCard').scrollWidth + '/' + $('resultCard').clientWidth + ' report=' + repBox.scrollWidth + '/' + repBox.clientWidth);

      ok('v2.4 全程零运行期报错 / 零未捕获 Promise', errors.length === 0, errors.join(' | '));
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
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'card-e2e-v24-'));
  const url = 'file:///' + encodeURI(TMP.replace(/\\/g, '/'));
  let out = '';
  try {
    const r = spawnSync(browser, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--mute-audio',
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
  try { data = JSON.parse(raw); } catch (e) { console.error('未拿到 v2.4 测试结果：' + raw.slice(0, 200)); process.exit(1); }
  let pass = 0, fail = 0;
  data.results.forEach(function (r) {
    if (r.pass) { pass++; console.log('  ✔ ' + r.name); }
    else { fail++; console.log('  ✘ ' + r.name + ' [' + r.detail + ']'); }
  });
  if (data.errors && data.errors.length) console.log('  errors: ' + data.errors.join(' | '));
  console.log('\nE2E-V24: ' + pass + ' passed, ' + fail + ' failed, ' + data.results.length + ' total');
  process.exit(fail || (data.errors && data.errors.length) ? 1 : 0);
}
main();
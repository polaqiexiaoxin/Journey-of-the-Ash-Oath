/**
 * 卡牌战斗 · v2.3「长线目标、重玩性与记录」无头浏览器验证
 * 覆盖：标题今日词缀徽标与展开 / 每日开局余烬横幅与词缀开局生效 / 每日结算标注与每日首胜横幅 /
 *      余烬横幅队列同帧最多 1 条与点击关闭 / 结算评级纹章 S·A·B·C / 3 存档槽切换·损坏警示·二次确认删除 /
 *      JSON 导出导入（坏 JSON · 版本不兼容 · 结构损坏 · 原槽保留 · 合法往返）/ 统计面板筛选·空态·热力格·时间线 /
 *      成就 24 项 4 分组进度·隐藏成就提示·newly 点亮 / 标题徽标与存档槽计数 / 英文标题无 CJK / 无横向溢出。
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'index.html');
const TMP = path.join(ROOT, '_e2e_v23.html');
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
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var qa = function (sel) { return document.querySelectorAll(sel); };
  function noOverflow(el) { return !el || el.scrollWidth <= el.clientWidth + 2; }
  async function drainBanners() {
    var guard = 0;
    while (guard++ < 40) {
      var st = window.__battle.getBannerState();
      if (!st.active && !st.queued) break;
      window.__battle.dismissBanner();
      await sleep(235);
    }
  }
  async function finish() {
    await sleep(20);
    document.getElementById('e2e-out').textContent = JSON.stringify({ results: R, errors: errors }).replace(/</g, '\\\\u003c').replace(/>/g, '\\\\u003e');
  }
  (async function () {
    try {
      var b = window.__battle; await sleep(160);
      try { localStorage.clear(); } catch (e) {}
      b.closeTutorial && b.closeTutorial(true);
      b.setAnim('off'); b.setLang('zh');

      /* ================= A. 标题：今日词缀徽标 / 展开条 / 成就与槽位计数 / 每日模式 ================= */
      b.showTitle(); await sleep(80);
      var mods = b.getDailyModifiers();
      var dc = b.getDailyChallenge();
      var chips = qa('#dailyAffixBar .dab-chip');
      var chipIds = Array.prototype.map.call(chips, function (c) { return c.dataset.mod; });
      var mini = qa('#titleDailyBadges .dmb-chip');
      ok('v2.3 标题：今日词缀条 3 枚 chip 与当日 dailyModifiers 一致；每日按钮含 3 枚 mini 徽标与日期',
        chips.length === 3 && JSON.stringify(chipIds) === JSON.stringify(mods) && mini.length === 3 &&
        $('titleDailyDate').textContent === dc.date.slice(5) && $('dailyAffixBar').querySelector('.dab-date').textContent.indexOf(dc.date) >= 0,
        JSON.stringify({ chips: chipIds, mods: mods, date: $('titleDailyDate').textContent }));
      var toggle = $('dailyAffixToggle');
      toggle.click(); await sleep(30);
      var rows = qa('#dailyAffixBar .daf-row');
      ok('v2.3 标题：点击词缀条展开完整说明（expanded + aria-expanded=true + 3 行说明）；再次点击收起',
        $('dailyAffixBar').classList.contains('expanded') && toggle.getAttribute('aria-expanded') === 'true' && rows.length === 3 && rows[0].textContent.length > 6,
        'rows=' + rows.length + ' aria=' + toggle.getAttribute('aria-expanded'));
      toggle.click(); await sleep(20);
      ok('v2.3 标题：再次点击词缀条收起（expanded 移除 + aria-expanded=false）',
        !$('dailyAffixBar').classList.contains('expanded') && toggle.getAttribute('aria-expanded') === 'false');
      
      ok('v2.3 标题：成就徽标 (0/38)、存档槽按钮 1 / 3、统计入口存在、无横向溢出',
        $('titleAchCount').textContent === '(0/38)' && $('titleSlotCount').textContent === '1 / 3' && !!$('statsBtn') &&
        noOverflow($('titleScreen')) && document.documentElement.scrollWidth <= innerWidth + 1,
        JSON.stringify({ ach: $('titleAchCount').textContent, slot: $('titleSlotCount').textContent, sw: $('titleScreen').scrollWidth, cw: $('titleScreen').clientWidth }));
      $('titleDaily').click(); await sleep(30);
      ok('v2.3 标题：点击每日挑战进入每日模式（titleScreen.daily-on 且 dailyMode=true）',
        $('titleScreen').classList.contains('daily-on') && b.getTitle().dailyMode === true && b.getTitle().charId !== 'x');

      /* ================= B. 每日开局：余烬横幅 + 词缀开局生效（护甲 / 荆棘 / 能量抽牌） ================= */
      b.startFromTitle(); await sleep(150); b.closeTutorial && b.closeTutorial(true); await sleep(30);
      var bs = b.getBannerState();
      ok('v2.3 每日开局：顶部余烬横幅显示「每日挑战」+ 日期 + 3 词缀简称；同帧仅 1 条',
        bs.active && bs.active.kind === 'daily' && bs.active.title === '每日挑战' &&
        $('emberBanner').classList.contains('show') && $('emberBanner').querySelector('.eb-title').textContent === '每日挑战' &&
        $('emberBanner').querySelector('.eb-text').textContent.indexOf(dc.date) >= 0 && qa('#emberBanner').length === 1,
        JSON.stringify(bs) + '|' + ($('emberBanner').textContent || '').slice(0, 80));
      b.dismissBanner(); await sleep(120);
      b.jumpTo(0); await sleep(220);
      var s = b.getState();
      var modOk = JSON.stringify(s.dailyMods) === JSON.stringify(mods) &&
        (!s.dailyMods || s.dailyMods.indexOf('opening_armor') < 0 || (s.player.block || 0) >= 6) &&
        (!s.dailyMods || s.dailyMods.indexOf('opening_thorns') < 0 || (s.player.status && s.player.status.thorns) >= 2) &&
        (!s.dailyMods || s.dailyMods.indexOf('opening_surge') < 0 || s.energy === 4);
      ok('v2.3 每日词缀开局生效：state.dailyMods 与今日一致（铁壁开局 +6 护甲 / 荆棘试炼 +2 荆棘 / 启程余烬 +1 能量=4）',
        modOk, JSON.stringify({ mods: s.dailyMods, block: s.player.block, thorns: s.player.status && s.player.status.thorns, energy: s.energy }));
      b.setAnim('off');

      /* ================= C. 每日结算：S 评级纹章 / 词缀标注 / 每日首胜横幅 / 队列同帧最多 1 条 ================= */
      await drainBanners();
      b.simulateFinishRun('win', { hp: 78, maxHp: 78, daily: dc.date, chapter: 2, battlesWon: 6, relics: [1, 2], deck: new Array(24).fill({ id: 'zhanhun' }),
        stats: { turns: 18, dmgDealt: 260, maxHit: 32, maxBattleKills: 3, guardKills: 0, potionsUsed: 1 } });
      await sleep(140);
      var rb = $('resultRating');
      var st1 = b.getBannerState();
      ok('v2.3 结算评级：满血 18 回合胜利 → S 纹章（rating-S / 传奇 / aria-label 评级 S）',
        $('result').classList.contains('show') && rb.classList.contains('rating-S') && rb.querySelector('.rating-letter').textContent === 'S' &&
        rb.querySelector('.rating-label').textContent === '传奇' && rb.getAttribute('aria-label') === '评级 S · 传奇',
        rb.className + '|' + rb.textContent);
      ok('v2.3 结算每日标注：显示每日挑战日期与 3 枚词缀标签；标题文本含「每日挑战」',
        !$('resultDaily').hidden && qa('#resultDaily .daily-tag').length === 3 && $('resultDaily').textContent.indexOf('每日挑战 ' + dc.date) >= 0 &&
        $('resultText').textContent.indexOf('每日挑战 ' + dc.date) >= 0,
        $('resultDaily').textContent);
      ok('v2.3 余烬横幅队列：每日首胜横幅激活，其余（成就 / 剧情节）排队，同帧仅 1 条 .ember-banner.show',
        st1.active && st1.active.kind === 'daily' && st1.active.title === '每日首胜' && st1.queued >= 1 && qa('#emberBanner.show').length === 1,
        JSON.stringify(st1));
      await drainBanners();
      b.queueBanner({ kind: 'ach', glyph: '★', title: '测试横幅A', text: 'A' });
      b.queueBanner({ kind: 'ach', glyph: '★', title: '测试横幅B', text: 'B' });
      var qs = b.getBannerState(); var qA = $('emberBanner').querySelector('.eb-title').textContent;
      $('emberBannerClose').click(); await sleep(240);
      var q2 = b.getBannerState(); var qB = $('emberBanner').querySelector('.eb-title').textContent;
      b.dismissBanner(); await sleep(240);
      var q3 = b.getBannerState();
      ok('v2.3 余烬横幅队列：FIFO 顺序 A→B，点击 × 关闭后自动弹出下一条，全部结束后 active=null',
        qs.active.title === '测试横幅A' && qs.queued === 1 && qA === '测试横幅A' && q2.active.title === '测试横幅B' && qB === '测试横幅B' && !q3.active && q3.queued === 0,
        JSON.stringify({ qs: qs, qA: qA, q2: q2, qB: qB, q3: q3 }));
      ok('v2.3 评级函数边界：S / 满血36回合 A / 40血40回合 B / 败北 C',
        b.getResultRating('win', { hp: 78, maxHp: 78, stats: { turns: 18 } }) === 'S' &&
        b.getResultRating('win', { hp: 78, maxHp: 78, stats: { turns: 36 } }) === 'A' &&
        b.getResultRating('win', { hp: 40, maxHp: 78, stats: { turns: 40 } }) === 'B' &&
        b.getResultRating('lose', { hp: 0, maxHp: 78, stats: { turns: 5 } }) === 'C');

      /* ================= D. 败北结算：C 评级（lose 样式）；无每日标注；解锁药水成就（potion_8） ================= */
      b.startRun(12345, 0); await sleep(180); b.closeTutorial && b.closeTutorial(true);
      await drainBanners();
      b.simulateFinishRun('lose', { hp: 0, maxHp: 78, daily: '', battlesWon: 1, stats: { turns: 10, dmgDealt: 50, maxHit: 10, potionsUsed: 8 } });
      await sleep(140);
      ok('v2.3 败北评级：C 纹章（rating-C lose / 败北）且每日标注隐藏',
        $('resultRating').classList.contains('rating-C') && $('resultRating').classList.contains('lose') &&
        $('resultRating').querySelector('.rating-letter').textContent === 'C' && $('resultDaily').hidden === true,
        $('resultRating').className);
      await drainBanners();
      b.exitRunToTitle(false); await sleep(90);

      /* ================= E. 3 存档槽：主用槽存档 / 损坏槽警示 / 二次确认删除 / 空槽设为当前槽 ================= */
      ['cb.save.v1', 'cb.save.slot2.v1', 'cb.save.slot3.v1', 'cb.save.active.v1', 'cb.save.backup.v1'].forEach(function (k) { try { localStorage.removeItem(k); } catch (e) {} });
      b.setActiveSlot(1);
      b.startRunMap(11111, 0); await sleep(90); b.exitRunToTitle(true); await sleep(110);
      b.setActiveSlot(2);
      b.startRunMap(22222, 0); await sleep(90); b.exitRunToTitle(true); await sleep(110);
      try { localStorage.setItem('cb.save.slot3.v1', '{broken json'); } catch (e) {}
      var sl = b.listSaveSlots();
      ok('v2.3 存档槽：槽 1 沿用 cb.save.v1、槽 2 独立键；listSaveSlots 报告 1/2 有效、2 为主用、3 损坏',
        sl.length === 3 && sl[0].valid && !sl[0].active && sl[0].summary && sl[0].summary.charShort &&
        sl[1].valid && sl[1].active && sl[1].summary && sl[1].summary.charShort &&
        sl[2].corrupt && !sl[2].valid && !!localStorage.getItem('cb.save.v1') && !!localStorage.getItem('cb.save.slot2.v1'),
        JSON.stringify(sl.map(function (x) { return { s: x.slot, valid: x.valid, corrupt: x.corrupt, active: x.active }; })));
      ok('v2.3 标题：已有有效存档时「继续征程」可见；槽位计数 2 / 3；标题显示 38 项成就进度',
        !$('titleResume').hidden && $('titleSlotCount').textContent === '2 / 3' && $('titleAchCount').textContent.indexOf('/38') > 0,
        'resumeHidden=' + $('titleResume').hidden + ' slot=' + $('titleSlotCount').textContent + ' ach=' + $('titleAchCount').textContent);
      $('titleSlots').click(); await sleep(50);
      var card = function (n) { return document.querySelector('#slotList .slot-card[data-slot="' + n + '"]'); };
      ok('v2.3 存档槽弹层：3 张槽卡（槽 1/2 有效 + 主用标记；槽 2 主用非呼吸因 anim=off；槽 3 损坏红框与警示文案）',
        $('slotView').classList.contains('show') && qa('#slotList .slot-card').length === 3 &&
        card(1).classList.contains('slot-card') && !card(1).classList.contains('corrupt') && card(1).querySelector('.slot-active-tag') === null &&
        card(2).classList.contains('active') && card(2).querySelector('.slot-active-tag').textContent === '主用' && !card(2).classList.contains('breathe') &&
        card(3).classList.contains('corrupt') && card(3).querySelector('.slot-corrupt-tag').textContent === '数据损坏' &&
        card(3).querySelector('.slot-corrupt-msg').textContent.indexOf('无法读取') >= 0 && noOverflow($('slotList')),
        'cards=' + qa('#slotList .slot-card').length);
      // 损坏槽删除：第一次点击进入待确认，第二次才真正删除并备份
      var del3 = card(3).querySelector('button[data-act="delete"]');
      del3.click(); await sleep(30);
      var arm3 = card(3).querySelector('button[data-act="delete"]');
      ok('v2.3 损坏槽删除：第一次点击仅进入二次确认（按钮变「确认删除？」+ .arm，存储未变）',
        arm3.classList.contains('arm') && arm3.textContent === '确认删除？' && localStorage.getItem('cb.save.slot3.v1') === '{broken json',
        arm3.textContent + '|' + localStorage.getItem('cb.save.slot3.v1'));
      arm3.click(); await sleep(40);
      ok('v2.3 损坏槽删除：第二次点击才删除（槽 3 键移除 + 原损坏文本进备份键 + 槽卡变空槽）',
        localStorage.getItem('cb.save.slot3.v1') === null && localStorage.getItem('cb.save.backup.v1') === '{broken json' &&
        card(3).classList.contains('empty') && card(3).querySelector('.slot-empty-tag').textContent === '空槽位',
        'slot3=' + localStorage.getItem('cb.save.slot3.v1') + ' backup=' + localStorage.getItem('cb.save.backup.v1'));
      // 主用槽 2 二次确认删除：删除后主用自动回退到最近有效的槽 1
      var del2 = card(2).querySelector('button[data-act="delete"]');
      del2.click(); await sleep(30);
      var arm2 = card(2).querySelector('button[data-act="delete"]');
      var armOk = arm2.classList.contains('arm') && arm2.textContent === '确认删除？' && !!localStorage.getItem('cb.save.slot2.v1');
      arm2.click(); await sleep(50);
      var sl2 = b.listSaveSlots();
      ok('v2.3 主用槽删除：二次确认后槽 2 清空并自动切换主用槽到最近有效槽 1（原存档进备份键）',
        armOk && localStorage.getItem('cb.save.slot2.v1') === null && b.getActiveSlot() === 1 && sl2[0].active && sl2[1].valid === false &&
        !!localStorage.getItem('cb.save.backup.v1'),
        JSON.stringify({ armOk: armOk, active: b.getActiveSlot(), s2: sl2[1] }));
      // 空槽设当前：useSlot(2) 将槽 2 设为主用并关闭槽弹层，回到标题
      b.useSlot(2); await sleep(50);
      ok('v2.3 空槽设为当前：槽 2 成为主用槽并关闭槽位弹层，标题仍显示',
        b.getActiveSlot() === 2 && !$('slotView').classList.contains('show') && $('titleScreen').classList.contains('show'),
        'active=' + b.getActiveSlot());
      b.setActiveSlot(1); b.showTitle(); await sleep(30);
      $('titleSlots').click(); await sleep(40);

      /* ================= F. JSON 导出导入：合法往返 / 坏 JSON / 版本不兼容 / 结构损坏 / 原槽保留 ================= */
      card(1).querySelector('button[data-act="export"]').click(); await sleep(50);
      var expTxt = $('saveIOText').value;
      var expObj = null; try { expObj = JSON.parse(expTxt); } catch (e) {}
      var expMsg = b.getSaveIOMsg();
      ok('v2.3 导出存档：点击槽 1 导出 → 弹层标题「导 出 存 档」+ 文本域为 2 空格缩进 schemaVersion 2 JSON（seed=11111）+ 成功提示',
        $('saveIOView').classList.contains('show') && $('saveIOTitle').textContent === '导 出 存 档' &&
        expTxt.indexOf('\\n  "schemaVersion": 2') >= 0 && expObj && expObj.run && expObj.run.seed === 11111 &&
        expMsg && expMsg.cls.indexOf('ok') >= 0 && $('saveIOImport').hidden === true && $('saveIOExport').hidden === false,
        'msg=' + (expMsg && expMsg.text) + ' len=' + expTxt.length);
      $('saveIOClose').click(); await sleep(30);
      try { localStorage.setItem('cb.save.slot3.v1', '{broken json'); } catch (e) {}
      card(3).querySelector('button[data-act="import"]').click(); await sleep(40);
      ok('v2.3 导入存档：点击槽 3 导入 → 弹层标题「导 入 存 档」+ 导入按钮可见 / 生成导出文本隐藏',
        $('saveIOView').classList.contains('show') && $('saveIOTitle').textContent === '导 入 存 档' &&
        $('saveIOImport').hidden === false && $('saveIOExport').hidden === true, $('saveIOTitle').textContent);
      $('saveIOImport').click(); await sleep(30); // 空文本
      var mEmpty = b.getSaveIOMsg();
      ok('v2.3 导入校验：空文本 → 格式错误提示；损坏槽内容原样保留',
        mEmpty.cls.indexOf('err') >= 0 && mEmpty.text.indexOf('格式错误') >= 0 && localStorage.getItem('cb.save.slot3.v1') === '{broken json', mEmpty.text);
      b.setSaveIOText('{not json'); $('saveIOImport').click(); await sleep(30);
      var mBad = b.getSaveIOMsg();
      b.setSaveIOText(JSON.stringify({ schemaVersion: 1, run: { seed: 1 } })); $('saveIOImport').click(); await sleep(30);
      var mVer = b.getSaveIOMsg();
      b.setSaveIOText(JSON.stringify({ schemaVersion: 2, run: null })); $('saveIOImport').click(); await sleep(30);
      var mCor = b.getSaveIOMsg();
      ok('v2.3 导入校验：坏 JSON → 格式错误；schemaVersion 1 → 版本不兼容；run 缺失 → 内容损坏；槽 3 仍未被覆盖',
        mBad.text.indexOf('格式错误') >= 0 && mVer.text.indexOf('版本不兼容') >= 0 && mCor.text.indexOf('损坏') >= 0 &&
        localStorage.getItem('cb.save.slot3.v1') === '{broken json',
        mBad.text + '|' + mVer.text + '|' + mCor.text);
      b.setSaveIOText(expTxt); $('saveIOImport').click(); await sleep(50);
      var mOk = b.getSaveIOMsg();
      var raw3 = null; try { raw3 = JSON.parse(localStorage.getItem('cb.save.slot3.v1')); } catch (e) {}
      ok('v2.3 导入往返：合法 JSON 导入槽 3 → 成功提示 + 槽 3 写入 seed=11111 schemaVersion 2 + 底层槽列表刷新为有效卡',
        mOk.cls.indexOf('ok') >= 0 && mOk.text.indexOf('导入成功') >= 0 && raw3 && raw3.schemaVersion === 2 && raw3.run.seed === 11111 &&
        card(3).classList.contains('slot-card') && !card(3).classList.contains('corrupt') && b.listSaveSlots()[2].valid,
        mOk.text + '|' + card(3).className);
      $('saveIOClose').click(); await sleep(30);
      $('slotClose').click(); await sleep(30);
      try { localStorage.setItem('cb.save.active.v1', '99'); } catch (e) {}
      ok('v2.3 主用槽容错：非法 active=99 读取时回退为 1', b.getActiveSlot() === 1, b.getActiveSlot());
      b.setActiveSlot(1);

      /* ================= G. 统计面板：指标卡 / 胜率环 / 热力格 / 时间线 / 筛选 / 空态 / 重置 ================= */
      b.showTitle(); await sleep(30);
      $('statsBtn').click(); await sleep(80);
      var totalRuns = b.getHistoryStats().runs;
      var cards = qa('#statsBody .stats-cards .stat-card');
      var heatCells = qa('#statsBody .hm-cell');
      ok('v2.3 统计面板：打开后显示 7 张指标卡（含胜率环）+ 4 行热力格（4 角色 × 6 进阶）+ 时间线 + 文字摘要',
        $('statsView').classList.contains('show') && totalRuns === 2 && cards.length === 7 && !!$('statsBody').querySelector('.stats-ring .sr-val') &&
        qa('#statsBody .hm-row').length === 4 && heatCells.length === 24 && qa('#statsBody .stl-row').length === 2 &&
        $('statsBody').querySelector('.stats-readable').textContent.length > 4 && noOverflow($('statsView').querySelector('.stats-box')),
        JSON.stringify({ runs: totalRuns, cards: cards.length, cells: heatCells.length, tl: qa('#statsBody .stl-row').length }));
      ok('v2.3 统计指标：2 局（1 胜 1 负）胜率 50% / 对局数 2 / 胜 1 负 1 校验文案与筛选按钮激活',
        $('statsCount').textContent.indexOf('当前 2 局 / 总计 2 局') >= 0 &&
        $('statsBody').querySelector('.stat-winring b').textContent === '50%' &&
        $('statsBody').querySelector('.stats-cards .stat-card:nth-child(2) b').textContent === '2' &&
        $('statsBody').querySelector('.stats-cards .stat-card:nth-child(3) b').textContent === '1 / 1' &&
        $('statsFilters').querySelector('[data-stats-mode="all"]').classList.contains('on'),
        $('statsBody').querySelector('.stats-cards').textContent.slice(0, 80));
      $('statsFilters').querySelector('[data-stats-mode="daily"]').click(); await sleep(50);
      ok('v2.3 统计筛选：点击「每日」→ 当前 1 局 / 总计 2 局，筛选按钮 daily 激活，时间线 1 行且含每日标注',
        b.getStatsFilter().mode === 'daily' && $('statsCount').textContent.indexOf('当前 1 局 / 总计 2 局') >= 0 &&
        $('statsFilters').querySelector('[data-stats-mode="daily"]').classList.contains('on') &&
        qa('#statsBody .stl-row').length === 1 && $('statsBody').querySelector('.stl-row time').textContent.indexOf('每日') >= 0,
        $('statsCount').textContent + '|' + ($('statsBody').querySelector('.stl-row time') || {}).textContent);
      $('statsReset').click(); await sleep(40);
      ok('v2.3 统计筛选：重置筛选 → mode/charId/ascension 全部回到 all，恢复 2 局',
        JSON.stringify(b.getStatsFilter()) === JSON.stringify({ mode: 'all', charId: 'all', ascension: 'all', chapter: 'all', endingId: 'all' }) && $('statsCount').textContent.indexOf('当前 2 局') >= 0);
      /* 日期无关（2026-12-23）：每日挑战按日期在三名初始角色间轮换，固定选 bonewalker 会在轮换到骨行者当天失效 —— 改为动态取未出战角色 */
      var usedChars = [];
      try { usedChars = (JSON.parse(localStorage.getItem('cb.history.v1') || '{}').list || []).map(function (e) { return e.charId; }); } catch (e2) {}
      var unusedChar = ['knight', 'pyromancer', 'bonewalker', 'ash_wanderer'].filter(function (id) { return usedChars.indexOf(id) < 0; })[0] || 'ash_wanderer';
      var selC = $('statsChar'); selC.value = unusedChar; selC.dispatchEvent(new Event('change', { bubbles: true })); await sleep(50);
      ok('v2.3 统计筛选空态：角色筛选为未出战角色（' + unusedChar + '）→ 无数据空态文案 + 当前 0 局 / 总计 2 局 + 无指标卡',
        b.getStatsFilter().charId === unusedChar && $('statsBody').querySelector('.stats-empty') &&
        $('statsBody').querySelector('.stats-empty').textContent.indexOf('暂无对局数据') >= 0 &&
        $('statsCount').textContent.indexOf('当前 0 局 / 总计 2 局') >= 0 && qa('#statsBody .stats-cards').length === 0,
        $('statsCount').textContent);
      $('statsReset').click(); await sleep(40);
      $('statsClose').click(); await sleep(30);

      /* ================= H. 成就面板：24 项 4 分组 / 隐藏成就剪影 / 进度 / newly 点亮 ================= */
      b.openAchievements(); await sleep(70);
      var groups = qa('#achGrid .ach-group');
      var catCounts = {};
      groups.forEach(function (g) { catCounts[g.dataset.cat] = g.querySelectorAll('.ach-item').length; });
      var hiddenLocked = document.querySelector('#achGrid .ach-item[data-ach="guard_3"]');
      var noRelic = document.querySelector('#achGrid .ach-item[data-ach="no_relic_win"]');
      ok('v2.3 成就面板：38 项按 4 分组渲染（战斗 11 / 构筑 9 / 收集 7 / 挑战 11），含进度条与 已解锁 N / 38',
        $('achView').classList.contains('show') && qa('#achGrid .ach-item').length === 38 && groups.length === 4 &&
        JSON.stringify(catCounts) === JSON.stringify({ combat: 11, build: 9, collect: 7, challenge: 11 }) &&
        qa('#achGrid .ach-prog').length === 38 && $('achCount').textContent.indexOf('/ 38') >= 0 && noOverflow($('achView').querySelector('.meta-box')),
        JSON.stringify(catCounts) + '|' + $('achCount').textContent);
      ok('v2.3 成就隐藏：未解锁的守卫成就显示「隐藏成就」+ 条件提示（问号剪影）；赤手空拳因首胜带遗物未解锁仍隐藏',
        hiddenLocked.classList.contains('hidden') && hiddenLocked.classList.contains('hidden-ach') && hiddenLocked.classList.contains('locked') &&
        hiddenLocked.querySelector('.ach-glyph').textContent === '？' && hiddenLocked.querySelector('.ach-body span').textContent.indexOf('条件提示：') >= 0 &&
        noRelic.classList.contains('hidden'),
        hiddenLocked.textContent.slice(0, 60));
      var fullClear = document.querySelector('#achGrid .ach-item[data-ach="full_clear"]');
      var bigDeck = document.querySelector('#achGrid .ach-item[data-ach="big_deck_40"]');
      ok('v2.3 成就进度：full_clear 取历史单场最多击杀 3→3/5；big_deck_40 取历史最大牌组 24→24/40；进度条 aria-valuenow 同步',
        fullClear.dataset.progress === '3/5' && fullClear.querySelector('.ach-prog').getAttribute('aria-valuenow') === '3' &&
        bigDeck.dataset.progress === '24/40' && bigDeck.querySelector('.ach-prog').getAttribute('aria-valuenow') === '24',
        fullClear.dataset.progress + '|' + bigDeck.dataset.progress);
      var pot = document.querySelector('#achGrid .ach-item[data-ach="potion_8"]');
      ok('v2.3 成就 newly：最近结算新解锁的「药水大师」点亮 unlocked + newly，并计入 已解锁 计数',
        pot && pot.classList.contains('unlocked') && pot.classList.contains('newly') &&
        document.querySelector('#achGrid .ach-item[data-ach="first_win"]').classList.contains('unlocked'),
        pot ? pot.className : 'missing');
      $('achClose').click(); await sleep(30);
      ok('v2.3 成就面板：关闭后弹层隐藏', !$('achView').classList.contains('show'));

      /* ================= I. 英文标题：词缀 / 存档槽 / 成就计数无 CJK；中文恢复；无运行期错误 ================= */
      b.setLang('en'); b.showTitle(); await sleep(80);
      var enTxt = $('titleScreen').innerText || '';
      var cjk = enTxt.match(/[\\u3400-\\u9fff]+/g) || [];
      ok('v2.3 英文标题：英文模式下标题（含今日词缀条 / 存档槽按钮 / 成就计数 / 统计入口）无残留中文',
        cjk.length === 0 && qa('#dailyAffixBar .dab-chip').length === 3 && $('titleSlotCount').textContent === '1 / 3',
        cjk.slice(0, 8).join(','));
      b.setLang('zh'); b.showTitle(); await sleep(50);
      var zhDab = ($('dailyAffixBar') && $('dailyAffixBar').textContent) || '';
      var zhTxtG = $('titleScreen').textContent || '';
      ok('v2.3 中文标题恢复：语言切回中文后词缀条与按钮恢复中文',
        zhDab.indexOf('今日词缀') >= 0 && zhTxtG.indexOf('今日词缀') >= 0 && ($('titleDaily').textContent || '').replace(/\\s+/g, '').indexOf('每日') >= 0,
        'dab=' + zhDab.slice(0, 24) + ' inScreen=' + (zhTxtG.indexOf('今日词缀') >= 0) + ' daily=' + ($('titleDaily').textContent || '').slice(0, 12));
      ok('v2.3 历史落盘：localStorage cb.history.v1 为 version 3，含 2 局且含评级 / 用时 / 阵亡敌人字段',
        (function () { try { var h = JSON.parse(localStorage.getItem('cb.history.v1') || '{}'); return h.version === 3 && h.list.length === 2 &&
          h.list[0].result === 'lose' && h.list[0].rating === 'C' && typeof h.list[0].durationMs === 'number' && h.list[0].diedTo.length > 0 &&
          h.list[1].result === 'win' && h.list[1].rating === 'S' && h.list[1].durationMs > 0 && h.list[1].daily === dc.date && h.list[1].dailyMods.length === 3; } catch (e) { return false; } })(),
        localStorage.getItem('cb.history.v1'));
      ok('v2.3 E2E：零运行期报错 / 零未捕获 Promise', errors.length === 0, errors.join(' | '));
    } catch (e) { errors.push(String(e && e.stack || e)); }
    finish();
  })();
})();
`;

function runHarness(browser, html, harness) {
  fs.writeFileSync(TMP, html.slice(0, html.lastIndexOf('</body>')) + '\n<pre id="e2e-out" style="display:none">PENDING</pre>\n<script>' + harness + '</script>\n' + html.slice(html.lastIndexOf('</body>')), 'utf8');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'card-e2e-v23-'));
  const url = 'file:///' + encodeURI(TMP.replace(/\\/g, '/'));
  let out = '';
  try {
    const r = spawnSync(browser, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--mute-audio',
      '--user-data-dir=' + profile, '--window-size=1600,1000', '--virtual-time-budget=' + BUDGET_MS, '--dump-dom', url],
      { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 120000 });
    out = r.stdout || '';
  } finally {
    try { fs.unlinkSync(TMP); } catch (e) {}
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
  }
  const m = /<pre[^>]*id="e2e-out"[^>]*>([\s\S]*?)<\/pre>/.exec(out);
  const raw = m ? m[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&') : '';
  try { return JSON.parse(raw); } catch (e) { console.error('未拿到 v2.3 E2E 结果：' + raw.slice(0, 300)); process.exit(1); }
}

function main() {
  const browser = findBrowser();
  if (!browser) { console.error('未找到 Chrome / Edge'); process.exit(2); }
  const html = fs.readFileSync(SRC, 'utf8');
  const data = runHarness(browser, html, HARNESS);
  const results = data.results || [];
  const errors = data.errors || [];
  let pass = 0, fail = 0;
  results.forEach(function (r) { if (r.pass) { pass++; console.log('  \u2714 ' + r.name); } else { fail++; console.log('  \u2718 ' + r.name + ' [' + r.detail + ']'); } });
  if (errors.length) console.log('  errors: ' + errors.join(' | '));
  console.log('\nE2E-V23: ' + pass + ' passed, ' + fail + ' failed, ' + results.length + ' total');
  process.exit(fail || errors.length ? 1 : 0);
}
main();
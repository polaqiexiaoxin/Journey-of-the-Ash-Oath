/**
 * 烬誓之旅 · v3.1 #17「战斗节奏与弹层布局」专项 E2E（对应评测方案 P2-02 / P2-03）
 * 覆盖：
 *  P2-02① 敌方回合任意点击 / 空格切换 2× 快进；1× 平均 ≤2.5s、2× ≤1s；浮条显隐与文案
 *  P2-02② 出牌动画队列上限 3 并发、第 4 张起合并压缩；连续 7 张牌总动画 ≤4s
 *  P2-02③ Boss 阶段转场 ≤600ms 且点击可跳过；结局过场预算 ≤1.2s 且可跳过
 *  P2-02④ 进入战斗记住上次演出预设并显示轻提示（下一场沿用）
 *  P2-02⑤ 战斗日志可折叠、非模态、不抢焦点、Esc 可收起
 *  P2-03① 图鉴两栏全屏抽屉：左列表（条目文字 ≥13px）+ 右大图详情；选中切换 / 键盘上下 / 页签重置
 *  P2-03② 统计独立全屏页：4 张主 KPI + 3 张次指标、角色×进阶热力主图、侧栏结局/选牌，图表可放大
 *  P2-03③ 试炼大厅：1600×900 一屏横向 5 关无滚动；后续占位折叠；窄屏单列无横向溢出
 *  双视口：1600×900（功能 + 布局） / 500×900（弹层自适应 + 零横向溢出）
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'index.html');
const BUDGET_MS = 90000;

function findBrowser() {
  const list = [process.env.CHROME_PATH, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'].filter(Boolean);
  return list.find((p) => fs.existsSync(p)) || null;
}

const HARNESS = `
(function () {
  var R = [], errors = [];
  var DESKTOP = __DESKTOP__;
  function ok(name, pass, detail) { R.push({ name: name, pass: !!pass, detail: detail === undefined ? '' : String(detail) }); }
  window.addEventListener('error', function (e) { errors.push(String(e.message || e.error || (e.target && e.target.src))); }, true);
  window.addEventListener('unhandledrejection', function (e) { errors.push('unhandledrejection: ' + String(e.reason)); });
  var $ = function (id) { return document.getElementById(id); };
  var qa = function (sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); };
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  function key(k, code) {
    var ev = new KeyboardEvent('keydown', { key: k, code: code || k, bubbles: true, cancelable: true });
    (document.activeElement && document.activeElement !== document.body ? document.activeElement : document.body).dispatchEvent(ev);
  }
  function noOverflowEl(el) { return !el || el.scrollWidth <= el.clientWidth + 2; }
  function noDocOverflow() { return document.documentElement.scrollWidth <= innerWidth + 1; }
  function rectOf(el) { var r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; }
  function inViewport(el) { var r = el.getBoundingClientRect(); return r.top >= -1 && r.left >= -1 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1 && r.width > 1 && r.height > 1; }
  function faded(el) {
    for (var p = el; p && p.nodeType === 1; p = p.parentElement) {
      var cs = getComputedStyle(p);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) return true;
    }
    return false;
  }
  async function waitFor(fn, max, step) {
    var t0 = performance.now();
    while (performance.now() - t0 < max) {
      if (fn()) return Math.round(performance.now() - t0);
      await sleep(step || 20);
    }
    return -1;
  }
  async function finish() {
    await sleep(30);
    document.getElementById('e2e-out').textContent = JSON.stringify({ results: R, errors: errors }).replace(/</g, '\\\\u003c').replace(/>/g, '\\\\u003e');
  }

  (async function () {
    try {
      var b = window.__battle;
      await sleep(220);
      try { localStorage.clear(); } catch (e) {}
      if (b.closeTutorial) b.closeTutorial(true);
      if ($('v30NoticeOk')) $('v30NoticeOk').click();
      b.setLang('zh'); b.setAnim('off');
      await sleep(100);

      /* 种入 2 局标准历史（1 胜 1 负），供统计页布局与图表放大校验 */
      b.simulateFinishRun('win', { hp: 78, maxHp: 78, chapter: 2, battlesWon: 6, deck: new Array(24).fill({ id: 'zhanhun' }), stats: { turns: 18, dmgDealt: 260, maxHit: 32 } });
      await sleep(180); b.showTitle(); await sleep(140);
      b.startRunMap(777, 0); await sleep(90);
      b.simulateFinishRun('lose', { hp: 0, maxHp: 78, battlesWon: 1, stats: { turns: 10, dmgDealt: 50, maxHit: 10 } });
      await sleep(180); b.showTitle(); await sleep(170);

      /* ================= 1. 图鉴两栏全屏抽屉（P2-03①） ================= */
      b.openCodex('cards'); await sleep(220);
      var cv = $('codexView'), cbox = cv.querySelector('.codex-box'), grid = $('codexGrid'), detail = $('v31CodexDetail');
      var rows0 = qa('#codexGrid > .codex-card');
      var boxR = rectOf(cbox), gridR = rectOf(grid), detR = rectOf(detail);
      var minListFs = 99, smallList = [];
      rows0.slice(0, 12).forEach(function (c) {
        Array.prototype.forEach.call(c.querySelectorAll('b, span'), function (x) {
          if (x.classList.contains('v27-sil-thumb') || x.classList.contains('ach-glyph')) return;
          var f = parseFloat(getComputedStyle(x).fontSize);
          if (f < minListFs) minListFs = f;
          if (f < 13 - 0.05) smallList.push(x.className + '@' + f);
        });
      });
      var firstTitle = rows0[0] ? rows0[0].querySelector('b').textContent : '';
      if (DESKTOP) {
        ok('图鉴两栏（1600）：#codexView 全屏抽屉内 左列表(#codexGrid) + 右大图详情(#v31CodexDetail) 并排，宽度 ≥ 视口 80%',
          cv.classList.contains('show') && !!cbox.classList.contains('v31-codex-box') && !!cbox.querySelector('.v31-codex-split') &&
          grid.parentElement === cbox.querySelector('.v31-codex-split') && boxR.w >= innerWidth * 0.8 && boxR.h >= innerHeight * 0.7 &&
          gridR.r <= detR.l + 2 && noOverflowEl(cbox) && noDocOverflow(),
          'box=' + Math.round(boxR.w) + 'x' + Math.round(boxR.h) + ' grid=' + Math.round(gridR.l) + '-' + Math.round(gridR.r) + ' detail=' + Math.round(detR.l) + '-' + Math.round(detR.r) + ' docSW=' + document.documentElement.scrollWidth);
        ok('图鉴列表（1600）：53 张卡牌条目直接挂在 #codexGrid 下，条目文字全部 ≥13px，首项默认选中且右栏显示大图详情',
          rows0.length === 53 && rows0.filter(function (c) { return c.classList.contains('on'); }).length === 1 &&
          minListFs >= 12.95 && smallList.length === 0 && $('v31CdTitle').textContent === firstTitle && !!$('v31CdArt').querySelector('img') &&
          $('v31CdCount').textContent === '1 / 53' && $('v31CdTag').textContent.indexOf('卡牌') >= 0,
          'rows=' + rows0.length + ' minFs=' + minListFs + ' small=' + smallList.slice(0, 3).join(',') + ' title=' + $('v31CdTitle').textContent + ' cnt=' + $('v31CdCount').textContent);
      } else {
        ok('图鉴两栏（500 窄屏）：左右两栏改上下堆叠，列表与详情均在抽屉内，无横向溢出',
          cv.classList.contains('show') && gridR.b <= detR.t + 2 && gridR.w > 0 && detR.w > 0 && noOverflowEl(cbox) && noDocOverflow() && minListFs >= 12.95,
          'grid=' + Math.round(gridR.t) + '-' + Math.round(gridR.b) + ' detail=' + Math.round(detR.t) + '-' + Math.round(detR.b) + ' boxSW=' + cbox.scrollWidth + '/' + cbox.clientWidth + ' docSW=' + document.documentElement.scrollWidth + ' minFs=' + minListFs);
      }
      if (DESKTOP) {
        rows0[1].click(); await sleep(70);
        var t2 = $('v31CdTitle').textContent, cnt2 = $('v31CdCount').textContent;
        var rowsNow = qa('#codexGrid > .codex-card');
        var selIdx = rowsNow.findIndex(function (c) { return c.classList.contains('on'); });
        rowsNow[1].focus();
        key('ArrowDown', 'ArrowDown'); await sleep(50);
        var rows3 = qa('#codexGrid > .codex-card');
        var kdIdx = rows3.findIndex(function (c) { return c.classList.contains('on'); });
        ok('图鉴选中：点击第 2 条 → 右栏标题与计数同步（2 / 53）；聚焦条目按 ↓ 移到第 3 条，aria-current 跟随',
          t2 === rows0[1].querySelector('b').textContent && selIdx === 1 && cnt2 === '2 / 53' &&
          kdIdx === 2 && rows3[2].getAttribute('aria-current') === 'true' && document.activeElement === rows3[2] && $('v31CdTitle').textContent === rows3[2].querySelector('b').textContent,
          't2=' + t2 + ' sel=' + selIdx + ' kd=' + kdIdx + ' focus=' + (document.activeElement && document.activeElement.className) + ' cnt=' + $('v31CdCount').textContent);
        var et = document.querySelector('#codexTabs .codex-tab[data-tab="enemies"]'); et.click(); await sleep(160);
        var erows = qa('#codexGrid > .codex-card');
        var eSel = erows.findIndex(function (c) { return c.classList.contains('on'); });
        ok('图鉴页签切换：切到「敌人」→ 19 条重绘，选中重置为首项，右栏切换为敌人立绘/标题与计数 1 / 19',
          erows.length === 19 && eSel === 0 && !!$('v31CdArt').querySelector('img') && $('v31CdCount').textContent === '1 / 19' && $('v31CdTag').textContent.indexOf('敌人') >= 0,
          'rows=' + erows.length + ' sel=' + eSel + ' title=' + $('v31CdTitle').textContent + ' cnt=' + $('v31CdCount').textContent);
        var at = document.querySelector('#codexTabs .codex-tab[data-tab="act3"]'); at.click(); await sleep(180);
        var arows = qa('#codexGrid > .codex-card');
        var aBtn = $('v31CodexOpenBtn');
        ok('图鉴剧情条目：切到「剧情与结局」→ 19 条（含 #24 残页 3 + 短篇 1），右栏标题为序章，并出现「查看完整档案 · 点击回放」按钮（带 key）',
          arows.length === 19 && aBtn && !aBtn.hidden && (aBtn.dataset.v31Key || '').indexOf('prologue') === 0 && $('v31CdTitle').textContent.indexOf('序章') >= 0 && $('v31CdArt').children.length > 0 && $('v31CdSub').textContent.indexOf('通关') >= 0,
          'rows=' + arows.length + ' key=' + (aBtn ? aBtn.dataset.v31Key : 'none') + ' title=' + $('v31CdTitle').textContent + ' subLen=' + $('v31CdSub').textContent.length);
        b.closeMetaViews(); await sleep(80);
      } else { b.closeMetaViews(); await sleep(60); }

      /* ================= 2. 统计独立全屏页 + 图表放大（P2-03②） ================= */
      b.openStats(); await sleep(280);
      var sv = $('statsView'), sbox = sv.querySelector('.stats-box'), sbody = $('statsBody');
      var scards = qa('#statsBody .stats-cards .stat-card');
      var heat = sbody.querySelector('.stats-heat');
      var endings = sbody.querySelector('.stats-endings');
      var zoomBtns = qa('#statsBody .v31-chart-zoom-btn');
      var sbR = rectOf(sbox), endR = rectOf(endings), heatR = rectOf(heat);
      if (DESKTOP) {
        var primary = scards.slice(0, 4), secondary = scards.slice(4);
        var pTops = primary.map(function (c) { return Math.round(c.getBoundingClientRect().top); });
        var pSameRow = pTops.every(function (v) { return Math.abs(v - pTops[0]) <= 2; });
        var pH = primary[0].getBoundingClientRect().height, sH = secondary[0].getBoundingClientRect().height;
        ok('统计全屏页（1600）：独立近全屏页（宽 ≥ 视口 85% / 高 ≥ 视口 75%），主体无横向溢出',
          sv.classList.contains('show') && sbox.classList.contains('v31-stats-box') && sbR.w >= innerWidth * 0.85 && sbR.h >= innerHeight * 0.75 &&
          noOverflowEl(sbox) && noOverflowEl(sbody) && noDocOverflow(),
          'box=' + Math.round(sbR.w) + 'x' + Math.round(sbR.h) + ' inner=' + innerWidth + 'x' + innerHeight + ' docSW=' + document.documentElement.scrollWidth);
        ok('统计概览：4 张主 KPI 同排（胜率环 / 对局数 / 胜-负 / 平均回合），3 张次指标收成更矮的第二行（视觉焦点 ≤4）',
          scards.length === 7 && pSameRow && pH > sH + 10 && !!sbody.querySelector('.stats-ring .sr-val') &&
          scards[1].querySelector('b').textContent === '2' && scards[2].querySelector('b').textContent === '1 / 1',
          'cards=' + scards.length + ' tops=' + pTops.join(',') + ' pH=' + Math.round(pH) + ' sH=' + Math.round(sH) + ' c2=' + scards[1].querySelector('b').textContent + ' c3=' + scards[2].querySelector('b').textContent);
        ok('统计主图与侧栏：角色×进阶热力 24 格位于左主列，「结局/收藏」卡位于右侧栏（侧栏在热力图右侧、同一首屏）',
          qa('#statsBody .hm-cell').length === 24 && !!heat && !!endings && endR.l >= heatR.r - 4 && endR.t < heatR.t,
          'heat=' + Math.round(heatR.l) + '-' + Math.round(heatR.r) + ' endings=' + Math.round(endR.l) + '-' + Math.round(endR.r) + ' top=' + Math.round(endR.t) + '/' + Math.round(heatR.t));
        ok('统计图表可放大：5 个分区（热力/结局/阵亡/选牌/时间线）各带「放大」按钮',
          zoomBtns.length === 5 && zoomBtns.map(function (x) { return x.dataset.v31Chart; }).sort().join(',') === 'deaths,endings,heat,picks,timeline',
          zoomBtns.map(function (x) { return x.dataset.v31Chart; }).join(','));
        var hzb = zoomBtns.filter(function (x) { return x.dataset.v31Chart === 'heat'; })[0];
        hzb.click(); await sleep(140);
        var zm = $('v31ChartZoom');
        ok('图表放大弹层：点击热力图「放大」→ #v31ChartZoom 打开，标题含「角色 × 进阶」，克隆图含 24 个热力格且首焦在关闭按钮',
          !!zm && zm.classList.contains('show') && $('v31CzTitle').textContent.indexOf('角色') >= 0 && $('v31CzTitle').textContent.indexOf('进阶') >= 0 &&
          zm.querySelectorAll('.v31-cz-clone .hm-cell').length === 24 && document.activeElement && document.activeElement.id === 'v31CzClose',
          'modal=' + (zm ? zm.className : 'none') + ' title=' + $('v31CzTitle').textContent + ' cells=' + (zm ? zm.querySelectorAll('.v31-cz-clone .hm-cell').length : 0) + ' focus=' + (document.activeElement && document.activeElement.id));
        key('Escape', 'Escape'); await sleep(90);
        ok('图表放大弹层：Esc 关闭并把焦点还给触发按钮（页面仍停留在统计页）',
          !zm.classList.contains('show') && sv.classList.contains('show') && document.activeElement === hzb,
          'modalShow=' + zm.classList.contains('show') + ' focus=' + (document.activeElement && document.activeElement.className));
        var ezb = zoomBtns.filter(function (x) { return x.dataset.v31Chart === 'endings'; })[0];
        ezb.click(); await sleep(120);
        ok('图表放大弹层：点击结局「放大」→ 克隆内容为结局卡且标题含「结局」，点击关闭按钮收起',
          zm.classList.contains('show') && $('v31CzTitle').textContent.indexOf('结局') >= 0 && !!zm.querySelector('.v31-cz-clone.stats-endings'),
          'title=' + $('v31CzTitle').textContent);
        $('v31CzClose').click(); await sleep(80);
        ok('图表放大弹层：关闭按钮收起后弹层不可见', !zm.classList.contains('show'), 'show=' + zm.classList.contains('show'));
        b.closeMetaViews(); await sleep(80);
      } else {
        ok('统计全屏页（500 窄屏）：单列纵向滚动（scrollHeight > clientHeight），scrollWidth 不超容器，文档无横向溢出；7 卡 + 24 热力格齐全',
          sv.classList.contains('show') && scards.length === 7 && qa('#statsBody .hm-cell').length === 24 &&
          sbody.scrollHeight > sbody.clientHeight + 20 && noOverflowEl(sbody) && noOverflowEl(sbox) && noDocOverflow(),
          'body=' + sbody.scrollWidth + '/' + sbody.clientWidth + 'x' + sbody.scrollHeight + '/' + sbody.clientHeight + ' docSW=' + document.documentElement.scrollWidth);
        b.closeMetaViews(); await sleep(80);
      }

      /* ================= 3. 试炼大厅：一屏 5 关（P2-03③） ================= */
      $('titleTrials').click(); await sleep(260);
      var th = $('trialHallView'), tbox = th.querySelector('.v25-trial-box');
      var tmain = qa('#trialHallBody .v25-trial-grid-main > .v25-trial-card:not(.future):not(.v27-trial-card)');
      var moreD = th.querySelector('#trialHallBody .v25-trial-more');
      if (DESKTOP) {
        var sameRow = tmain.length === 5 && tmain.every(function (c) { return Math.abs(c.getBoundingClientRect().top - tmain[0].getBoundingClientRect().top) <= 2; });
        var allIn = tmain.length === 5 && tmain.every(inViewport);
        ok('试炼大厅（1600×900）：5 关正式试炼横向同一排，5 张卡全部在首屏视口内，大厅无需滚动（scrollHeight ≤ clientHeight）',
          th.classList.contains('show') && tmain.length === 5 && sameRow && allIn && tbox.scrollHeight <= tbox.clientHeight + 2 && noDocOverflow(),
          'sameRow=' + sameRow + ' inView=' + allIn + ' boxSH=' + tbox.scrollHeight + '/' + tbox.clientHeight + ' docSW=' + document.documentElement.scrollWidth + ' card0=' + (tmain[0] ? JSON.stringify({ t: Math.round(tmain[0].getBoundingClientRect().top), b: Math.round(tmain[0].getBoundingClientRect().bottom), l: Math.round(tmain[0].getBoundingClientRect().left), r: Math.round(tmain[0].getBoundingClientRect().right) }) : 'none'));
        var moreCards = qa('#trialHallBody .v25-trial-card.future');
        ok('试炼大厅：后续 2 个占位折叠进 <details>（默认收起），角色试用卡仍在 #trialHallBody 内，首关入口可用',
          !!moreD && moreD.tagName === 'DETAILS' && !moreD.open && moreCards.length === 2 && qa('#trialHallBody .v27-trial-card').length === 1 &&
          !!th.querySelector('[data-trial-start="trial_relicless"]:not([disabled])') && noOverflowEl(tbox),
          'more=' + (moreD ? moreD.tagName + ':' + moreD.open : 'none') + ' future=' + moreCards.length + ' v27=' + qa('#trialHallBody .v27-trial-card').length);
        moreD.querySelector('summary').click(); await sleep(60);
        ok('试炼大厅：点击 summary 可展开后续占位（details.open=true）', moreD.open === true, 'open=' + moreD.open);
        moreD.open = false;
      } else {
        var colOrder = tmain.length === 5 && tmain.every(function (c, i) { return i === 0 || c.getBoundingClientRect().top >= tmain[i - 1].getBoundingClientRect().bottom - 2; });
        ok('试炼大厅（500 窄屏）：5 关改单列纵向排列，卡片与大厅均无横向溢出，文档无横向溢出',
          th.classList.contains('show') && tmain.length === 5 && colOrder && noOverflowEl(tbox) && noDocOverflow(),
          'col=' + colOrder + ' boxSW=' + tbox.scrollWidth + '/' + tbox.clientWidth + ' docSW=' + document.documentElement.scrollWidth);
      }
      $('trialHallClose').click(); await sleep(80);

      /* ================= 4. 战斗节奏（P2-02，桌面视口） ================= */
      if (DESKTOP) {
        // 4.1 预设记忆轻提示
        b.setFxPreset('full'); await sleep(40);
        startRun(12345, 0, { charId: 'knight', showTutorial: false }); await sleep(220);
        var m0 = b.getMap().map; b.jumpToMapNode(m0.rows[0][0].id); await sleep(950);
        if (window.V30Story && window.V30Story.forceClose) window.V30Story.forceClose();
        await sleep(180);
        var notice1 = window.V24.getLastPresetNotice && window.V24.getLastPresetNotice();
        ok('开战预设轻提示：以「完整」预设进入战斗时 #v24PresetToast 显示「完整 · 1.0×（已记住，本场生效）」，并记录通知状态',
          !!notice1 && notice1.preset === 'full' && notice1.live === false && notice1.text.indexOf('完整') >= 0 && notice1.text.indexOf('1.0×') >= 0 && notice1.text.indexOf('已记住') >= 0 &&
          $('v24PresetToast').classList.contains('show') && $('v24PresetToast').textContent.indexOf('完整') >= 0,
          'notice=' + (notice1 ? notice1.text : 'none') + ' cls=' + $('v24PresetToast').className);
        // 切到「快速」→ 轻提示切换，并确认持久化设置 + 下一场自动沿用
        b.setFxPreset('fast'); await sleep(60);
        var notice2 = window.V24.getLastPresetNotice();
        var storedAnim = b.getAnim();
        ok('记住上次演出档位：战斗内切到「快速」→ 轻提示「已切换…快速 · 0.6×（下一场自动沿用）」，设置持久化为 lite',
          notice2 && notice2.live === true && notice2.preset === 'fast' && notice2.text.indexOf('快速') >= 0 && notice2.text.indexOf('0.6×') >= 0 && notice2.text.indexOf('沿用') >= 0 &&
          storedAnim === 'lite' && document.body.dataset.anim === 'lite',
          'notice=' + (notice2 ? notice2.text : 'none') + ' anim=' + storedAnim + '/' + document.body.dataset.anim);
        b.startBattleFormation(['bone_dog'], 12345); await sleep(360);
        if (window.V30Story && window.V30Story.forceClose) window.V30Story.forceClose();
        await sleep(140);
        var notice3 = window.V24.getLastPresetNotice();
        ok('跨战斗沿用：新开一场战斗自动使用上次选择的「快速」预设（id=fast / level=lite），并再次轻提示',
          b.getFxPreset().id === 'fast' && b.getFxPreset().level === 'lite' && notice3 && notice3.preset === 'fast' && notice3.text.indexOf('快速') >= 0 && notice3.text.indexOf('0.6×') >= 0,
          'preset=' + b.getFxPreset().id + '/' + b.getFxPreset().level + ' notice=' + (notice3 ? notice3.text : 'none'));
        b.setFxPreset('full'); await sleep(60);
        // 确保在玩家回合 & 角色存活（若前面结束过则重开）
        var st0 = b.getState();
        if (st0.over || st0.turn !== 'player') { b.startBattleFormation(['bone_dog'], 12345); await sleep(340); if (window.V30Story && window.V30Story.forceClose) window.V30Story.forceClose(); await sleep(120); st0 = b.getState(); }
        b.setFxPreset('full'); await sleep(40);

        // 4.2 敌方回合 1× / 2× 计时
        var pill = $('v24EnemySpeed');
        ok('敌方回合 2× 浮条：玩家回合隐藏 (#v24EnemySpeed hidden)，无 v24-enemy-fast 状态',
          pill && pill.hidden === true && !document.body.classList.contains('v24-enemy-fast') && window.V24.timeScale(1000) === 1000,
          'hidden=' + (pill ? pill.hidden : 'none') + ' fastCls=' + document.body.classList.contains('v24-enemy-fast') + ' scale=' + window.V24.timeScale(1000));
        var t1s = performance.now(); await b.endTurn(); var dt1 = Math.round(performance.now() - t1s);
        var st1 = b.getState();
        ok('敌方回合 1× 耗时：完整演出预设下敌方回合平均 ≤2.5s（实测）', st1.turn === 'player' && dt1 <= 2500 && dt1 > 250,
          '1x=' + dt1 + 'ms turn=' + st1.turn + ' over=' + st1.over);

        // 2× 过程中：浮条可见、点击 / 空格切换
        var fastBefore = window.V24.isEnemyFast();
        b.endTurn(); await sleep(70);
        var midSt = b.getState();
        var pillVis = pill && !pill.hidden && pill.textContent.indexOf('2×') >= 0;
        document.body.click(); await sleep(30);
        var onByClick = window.V24.isEnemyFast();
        var scaleOn = window.V24.timeScale(1000);
        var pillOnTxt = pill ? pill.textContent : '';
        key(' ', 'Space'); await sleep(30);
        var offBySpace = window.V24.isEnemyFast();
        var scaleOff = window.V24.timeScale(1000);
        document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true, cancelable: true }));
        await sleep(30);
        var onBySpace = window.V24.isEnemyFast();
        ok('敌方回合 2× 切换：进入敌方回合时浮条显示「敌方回合 · 点击/空格 2×」，点击 → 2×（timeScale 1000→500），空格恢复 1×，再按空格回到 2×',
          midSt.turn === 'enemy' && fastBefore === false && pillVis && onByClick === true && scaleOn === 500 && pillOnTxt.indexOf('2× 快进中') >= 0 &&
          offBySpace === false && scaleOff === 1000 && onBySpace === true,
          'turn=' + midSt.turn + ' pillVis=' + pillVis + ' click=' + onByClick + '/' + scaleOn + ' spaceOff=' + offBySpace + '/' + scaleOff + ' spaceOn=' + onBySpace + ' txt=' + pillOnTxt);
        await waitFor(function () { var s = b.getState(); return s.over || s.turn === 'player'; }, 3500, 25);
        await sleep(160);
        var st2 = b.getState();
        var fastAfterTurn = window.V24.isEnemyFast();
        ok('敌方回合结束复位：回到玩家回合后 2× 自动关闭，浮条隐藏，timeScale 恢复 1000',
          st2.turn === 'player' && fastAfterTurn === false && pill.hidden === true && window.V24.timeScale(1000) === 1000,
          'turn=' + st2.turn + ' fast=' + fastAfterTurn + ' hidden=' + pill.hidden + ' scale=' + window.V24.timeScale(1000));
        if (st2.over) { b.startBattleFormation(['bone_dog'], 777); await sleep(340); if (window.V30Story && window.V30Story.forceClose) window.V30Story.forceClose(); await sleep(140); }
        b.setFxPreset('full'); await sleep(30);
        window.V24.setEnemyFast(true);
        var t2s = performance.now(); await b.endTurn(); var dt2 = Math.round(performance.now() - t2s);
        ok('敌方回合 2× 耗时：同一敌人 2× 快进下 ≤1s（实测）', dt2 <= 1000 && dt2 > 100 && b.getState().turn === 'player', '2x=' + dt2 + 'ms');

        // 4.3 出牌动画队列上限 3 并发、超出合并、连续 7 张 ≤4s
        if (b.getState().over) { b.startBattleFormation(['bone_dog'], 888); await sleep(340); if (window.V30Story && window.V30Story.forceClose) window.V30Story.forceClose(); await sleep(140); }
        var sH = b.getState();
        var baseCard = sH.hand.filter(function (c) { return c && c.id === 'zhanhun'; })[0] || sH.hand[0];
        var clones = []; for (var i = 0; i < 9; i++) clones.push(Object.assign({}, baseCard, { uid: 'pace' + i }));
        var en0 = Object.assign({}, sH.enemies[0], { hp: 600, maxHp: 600, block: 0, status: Object.assign({}, (sH.enemies[0].status || {}), { thorns: 0 }) });
        b.setState({ energy: 99, hand: clones, enemies: [en0], targetUid: en0.uid, enemy: en0 });
        await sleep(90);
        var burstLog = [], overAt = -1, played = 0;
        var bt0 = performance.now();
        for (var k = 0; k < 7; k++) {
          var ss = b.getState(); if (ss.over || !ss.hand.length) break;
          await b.playCard(0); played++;
          var bi = window.V24.getCardBurst(); burstLog.push(bi.count + (bi.over ? '!' : ''));
          if (bi.over && overAt < 0) overAt = bi.count;
        }
        var dtBurst = Math.round(performance.now() - bt0);
        var logRows = window.V24.hooks().getBattleLog();
        var mergedLogs = logRows.filter(function (r) { return String(r.text || r.zh || r.msg || '').indexOf('动画合并') >= 0 || String(JSON.stringify(r)).indexOf('动画合并') >= 0; }).length;
        ok('出牌动画队列：同回合前 3 张完整演出、第 4 张起并入合并队列（overAt=4，limit=3），连续 7 张牌总动画 ≤5s（v3.5 四段式特效单张约 1.2s，v3.1 原 4s 预算同步放宽 1s）',
          played === 7 && overAt === 4 && window.V24.getCardBurst().limit === 3 && dtBurst <= 5000 && mergedLogs >= 4 && b.getState().enemies[0].hp < 600,
          'played=' + played + ' total=' + dtBurst + 'ms overAt=' + overAt + ' burst=' + burstLog.join('>') + ' mergedLogs=' + mergedLogs + ' enemyHp=' + b.getState().enemies[0].hp);

        // 4.4 跳过出牌结算（点击 / API）
        var sH2 = b.getState();
        var cl2 = []; for (var j = 0; j < 4; j++) cl2.push(Object.assign({}, baseCard, { uid: 'skip' + j }));
        var en1 = Object.assign({}, sH2.enemies[0], { hp: 600, maxHp: 600, status: Object.assign({}, (sH2.enemies[0].status || {}), { thorns: 0 }) });
        b.setState({ energy: 99, hand: cl2, enemies: [en1], targetUid: en1.uid, enemy: en1 });
        // 重置本回合合并计数：新一轮玩家回合更干净
        await sleep(90);
        b.setFxPreset('full'); await sleep(20);
        var p1 = b.playCard(0); await sleep(28);
        var skipRet = window.V24.skipResolve();
        var p1t0 = performance.now(); await p1; var skipDt = Math.round(performance.now() - p1t0);
        ok('可跳过出牌动画：结算中点击跳过（V24.skipResolve 返回 true），余下等待立即完成（≤800ms）',
          skipRet === true && window.V24.isResolveSkipped() === true && skipDt <= 800,
          'ret=' + skipRet + ' skipped=' + window.V24.isResolveSkipped() + ' remain=' + skipDt + 'ms');
        var p2 = b.playCard(0); await sleep(24);
        document.body.click();
        var p2t0 = performance.now(); await p2; var clickSkipDt = Math.round(performance.now() - p2t0);
        ok('可跳过出牌动画：结算中任意点击同样触发跳过（document click → skipResolve），余下等待 ≤800ms',
          window.V24.isResolveSkipped() === true && clickSkipDt <= 800,
          'clickSkip=' + clickSkipDt + 'ms');

        // 4.5 Boss 阶段转场 ≤600ms + 点击跳过
        if (typeof showEnrageBanner === 'function') {
          showEnrageBanner('狂怒', '第二阶段');
          var eb = $('enrageBanner');
          var shownNow = eb.classList.contains('show');
          var hiddenMs = await waitFor(function () { return !eb.classList.contains('show'); }, 1400, 20);
          var txtB = eb.textContent;
          showEnrageBanner('狂怒', '第二阶段'); await sleep(24);
          var tClick = performance.now(); eb.click(); var clickHideMs = Math.round(performance.now() - tClick);
          ok('Boss 阶段转场：横幅自动隐藏 ≤600ms（实测），文案带「点击跳过」，点击横幅立即消失（≤60ms）',
            shownNow && hiddenMs >= 0 && hiddenMs <= 640 && txtB.indexOf('点击跳过') >= 0 && !eb.classList.contains('show') && clickHideMs <= 60,
            'autoHide=' + hiddenMs + 'ms clickHide=' + clickHideMs + 'ms txt=' + txtB.replace(/\\s+/g, ' ').slice(0, 30));
        } else {
          ok('Boss 阶段转场：showEnrageBanner 存在', false, 'missing');
        }

        // 4.6 结局过场预算 ≤1.2s + 可跳过
        var timing = window.V30Story && window.V30Story.getEndingTiming ? window.V30Story.getEndingTiming() : null;
        var doneE = false; var et0 = performance.now();
        if (window.V30Story && window.V30Story.playEnding) window.V30Story.playEnding('ending_rekindle', null, function () { doneE = true; });
        var openMs = await waitFor(function () { return $('v30StoryView') && $('v30StoryView').classList.contains('show'); }, 1200, 16);
        var skipEl = $('v30StorySkip');
        var skipT0 = performance.now();
        if (skipEl) skipEl.click();
        var doneMs = await waitFor(function () { return doneE; }, 900, 16);
        var skipTotal = Math.round(performance.now() - skipT0);
        if (window.V30Story && window.V30Story.forceClose) window.V30Story.forceClose();
        await sleep(80);
        ok('结局过场：时长契约 transition/glow/budget 均 ≤1.2s；结局打开 ≤1.2s，点击「跳过」立即完成（≤500ms）',
          !!timing && timing.transitionMs <= 1200 && timing.glowMs <= 1200 && timing.budgetMs <= 1200 && openMs >= 0 && openMs <= 1200 && doneE === true && doneMs >= 0 && skipTotal <= 500,
          'timing=' + JSON.stringify(timing) + ' open=' + openMs + 'ms skipDone=' + doneMs + 'ms totalSkip=' + skipTotal + 'ms');

        // 4.7 战斗日志可折叠、不抢焦点
        b.setFxPreset('full'); await sleep(30);
        var prevFocus = $('battleLog'); /* v3.3 起 #fxPresetBtn 已从战斗 HUD 隐藏（display:none 不可聚焦），改用可见的 #battleLog 作焦点锚点 */
        if (prevFocus) prevFocus.focus();
        $('battleLog').click(); await sleep(70);
        var lp = $('battleLogPanel');
        var bdDisp = getComputedStyle($('v24LogBackdrop')).display;
        var logOpenOk = window.V24.hooks().isBattleLogOpen() && lp.classList.contains('open') && lp.getAttribute('aria-hidden') === 'false' &&
          $('battleLog').getAttribute('aria-expanded') === 'true' && !lp.hasAttribute('aria-modal') && lp.getAttribute('aria-modal') !== 'true';
        var focusKept = document.activeElement === prevFocus && document.activeElement.id !== 'battleLogClose';
        $('battleLog').click(); await sleep(70);
        var collapsed = !window.V24.hooks().isBattleLogOpen() && !lp.classList.contains('open') && $('battleLog').getAttribute('aria-expanded') === 'false';
        ok('战斗日志可折叠不抢焦点：打开为非模态（无 aria-modal、遮罩 display:none），焦点留在原控件；再次点击 #battleLog 折叠收起',
          logOpenOk && bdDisp === 'none' && focusKept && collapsed,
          'open=' + logOpenOk + ' bd=' + bdDisp + ' focus=' + (document.activeElement && document.activeElement.id) + ' kept=' + focusKept + ' collapsed=' + collapsed);
        $('battleLog').click(); await sleep(50);
        // 焦点移入面板后点关闭 → 归还 #battleLog
        $('battleLogClose').focus();
        $('battleLogClose').click(); await sleep(60);
        var returned = !window.V24.hooks().isBattleLogOpen() && document.activeElement && document.activeElement.id === 'battleLog';
        $('battleLog').click(); await sleep(40);
        key('Escape', 'Escape'); await sleep(60);
        var escClosed = !window.V24.hooks().isBattleLogOpen();
        ok('战斗日志收起与焦点：面板内点「收起」关闭并把焦点归还 #battleLog；Esc 同样收起',
          returned && escClosed, 'returned=' + returned + ' escClosed=' + escClosed + ' focus=' + (document.activeElement && document.activeElement.id));
      }

      ok('全程零运行期报错 / 零未捕获 Promise' + (DESKTOP ? '' : '（窄屏）'), errors.length === 0, errors.slice(0, 4).join(' | '));
    } catch (e) { errors.push(String((e && e.stack) || e)); }
    finish();
  })();
})();
`;

function runOnce(browser, vp) {
  const html = fs.readFileSync(SRC, 'utf8');
  const idx = html.lastIndexOf('</body>');
  const tmp = path.join(ROOT, '_e2e_v31_pace_' + vp.w + '.html');
  const harness = HARNESS.replace('__DESKTOP__', vp.desktop ? 'true' : 'false');
  fs.writeFileSync(tmp, html.slice(0, idx) + '\n<pre id="e2e-out" style="display:none">PENDING</pre>\n<script>' + harness + '</script>\n' + html.slice(idx), 'utf8');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'card-e2e-pace-'));
  const url = 'file:///' + encodeURI(tmp.replace(/\\/g, '/')) + '?skipNotice=1';
  let out = '';
  try {
    const r = spawnSync(browser, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--mute-audio',
      '--autoplay-policy=no-user-gesture-required', '--allow-file-access-from-files', '--user-data-dir=' + profile,
      '--window-size=' + vp.winW + ',' + vp.winH, '--virtual-time-budget=' + BUDGET_MS, '--dump-dom', url],
      { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 120000 });
    out = r.stdout || '';
  } finally {
    try { fs.unlinkSync(tmp); } catch (e) {}
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
  }
  const m = /<pre[^>]*id="e2e-out"[^>]*>([\s\S]*?)<\/pre>/.exec(out);
  const raw = m ? m[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&') : '';
  try { return JSON.parse(raw); } catch (e) { return { results: [], errors: ['PARSE ' + raw.slice(0, 300)] }; }
}

function main() {
  const browser = findBrowser();
  if (!browser) { console.error('未找到 Chrome / Edge'); process.exit(2); }
  const VPS = [
    { w: 1600, h: 900, winW: 1618, winH: 996, desktop: true, label: '1600×900' },
    { w: 500, h: 900, winW: 518, winH: 996, desktop: false, label: '500×900' }
  ];
  let pass = 0, fail = 0, total = 0, errs = [];
  VPS.forEach(function (vp) {
    console.log('\n--- 视口 ' + vp.label + ' ---');
    const data = runOnce(browser, vp);
    (data.results || []).forEach(function (r) {
      total++;
      if (r.pass) { pass++; console.log('  ✔ ' + r.name); }
      else { fail++; console.log('  ✘ ' + r.name + ' [' + r.detail + ']'); }
    });
    if (data.errors && data.errors.length) { errs = errs.concat(data.errors); console.log('  errors: ' + data.errors.slice(0, 6).join(' | ')); }
  });
  console.log('\nE2E-V31-PACE: ' + pass + ' passed, ' + fail + ' failed, ' + total + ' total');
  process.exit(fail || errs.length ? 1 : 0);
}
main();
/**
 * 烬誓之旅 · v3.1 界面可读性专项（对应评测报告 P1-05①② / P2-04）
 * 覆盖：四档视口（1600×900 / 1366×768 / 500×900 / 360×640）下的可见文本字号下限审计、
 *      文本裁切回归、手牌效果文字下限、选中手牌放大倍数、窄屏隐藏风味文字、运行期零报错。
 * 判定口径：任何「可见且在视口内」的自身文本元素，其计算字号不得低于 12px。
 * 说明：360×640 无法用 --window-size 实现（Windows 窗口最小宽度约 500px），
 *      该档通过同源 iframe 精确模拟 360×640 视口（--allow-file-access-from-files）。
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const FLOOR = 12;
const BUDGET_MS = 60000;
const VIEWPORTS = [
  { w: 1600, h: 900, desktop: true },
  { w: 1366, h: 768, desktop: true },
  { w: 500, h: 900, desktop: false },
  { w: 360, h: 640, desktop: false, iframe: true }
];

function findBrowser() {
  const list = [process.env.CHROME_PATH, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'].filter(Boolean);
  return list.find((p) => fs.existsSync(p)) || null;
}

/* 内层审计脚本：直接模式写 #e2e-out，iframe 模式写 window.__audit */
const HARNESS = `
(function () {
  var R = [], errors = [];
  var FLOOR = ${FLOOR};
  var DESKTOP = __DESKTOP__;
  var WANT_W = __W__;
  function ok(name, pass, detail) { R.push({ name: name, pass: !!pass, detail: detail === undefined ? '' : String(detail) }); }
  window.addEventListener('error', function (e) { errors.push(String(e.message || (e.error && e.error.message) || (e.target && e.target.src))); }, true);
  window.addEventListener('unhandledrejection', function (e) { errors.push('unhandledrejection: ' + String(e.reason)); });
  var $ = function (id) { return document.getElementById(id); };
  var qa = function (sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); };
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

  function ownText(el) {
    var s = '';
    for (var i = 0; i < el.childNodes.length; i++) { var n = el.childNodes[i]; if (n.nodeType === 3) s += n.nodeValue; }
    return s.replace(/\\s+/g, ' ').trim();
  }
  function faded(el) {
    for (var p = el; p && p.nodeType === 1; p = p.parentElement) {
      var cs = getComputedStyle(p);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) return true;
    }
    return false;
  }
  function describe(el) {
    var id = el.id ? '#' + el.id : '';
    var cls = el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\\s+/).slice(0, 2).join('.') : '';
    return el.tagName.toLowerCase() + id + cls;
  }
  function audit(skipCards) { return auditIn(document.body, skipCards); }
  function auditIn(root, skipCards) {
    var bad = [], clipped = [], seen = 0;
    var all = root.querySelectorAll('*');
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      var tag = el.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'LINK' || tag === 'META' || tag === 'BR') continue;
      if (el.id === 'e2e-out' || (el.closest && el.closest('#e2e-out'))) continue;
      var txt = ownText(el);
      if (!txt) continue;
      if (faded(el)) continue;
      var r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      if (r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) continue;
      seen++;
      var cs = getComputedStyle(el);
      var fs = parseFloat(cs.fontSize);
      if (fs < 0.5) continue; /* font-size:0 = 视觉隐藏文本（由 ::after 显示替代字样，如 #battleLog .v24-log-label），不算可见字号 */
      if (fs < FLOOR - 0.05) bad.push({ sel: describe(el), fs: Math.round(fs * 10) / 10, text: txt.slice(0, 18) });
      if (skipCards && el.closest && el.closest('.card')) continue;
      if (cs.overflow === 'hidden' || cs.overflowX === 'hidden' || cs.overflowY === 'hidden') {
        if (el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 2) {
          clipped.push({ sel: describe(el), text: txt.slice(0, 18), sw: el.scrollWidth, cw: el.clientWidth, sh: el.scrollHeight, ch: el.clientHeight });
        }
      }
    }
    return { bad: bad, clipped: clipped, seen: seen };
  }
  function summarize(a) {
    var uniq = {}, list = [];
    a.bad.forEach(function (b) { var k = b.sel + '@' + b.fs; if (!uniq[k]) { uniq[k] = 1; list.push(b.sel + '@' + b.fs + 'px「' + b.text + '」'); } });
    return 'seen=' + a.seen + ' bad=' + a.bad.length + (list.length ? ' :: ' + list.slice(0, 12).join(' | ') : '');
  }
  function summarizeClip(a) {
    var uniq = {}, list = [];
    a.clipped.forEach(function (b) { var k = b.sel; if (!uniq[k]) { uniq[k] = 1; list.push(b.sel + '「' + b.text + '」' + b.sw + '/' + b.cw + '×' + b.sh + '/' + b.ch); } });
    return 'clipped=' + a.clipped.length + (list.length ? ' :: ' + list.slice(0, 10).join(' | ') : '');
  }

  function finishAnims(root) {
    if (!root) return;
    var els = [root].concat(Array.prototype.slice.call(root.querySelectorAll('*')));
    els.forEach(function (el) {
      if (!el.getAnimations) return;
      try { el.getAnimations().forEach(function (a) { try { a.finish(); } catch (e) {} }); } catch (e) {}
    });
  }
  function visRect(el) {
    if (!el || faded(el)) return false;
    for (var p = el.parentElement; p; p = p.parentElement) {
      if (p.tagName === 'DETAILS' && !p.open) {
        var sm = p.querySelector(':scope > summary');
        if (el !== sm && !(sm && sm.contains(el))) return false;
      }
    }
    var r = el.getBoundingClientRect();
    return r.width >= 1 && r.height >= 1 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
  }
  function countControls(root) {
    return Array.prototype.slice.call(root.querySelectorAll('button,input,select')).filter(visRect).length;
  }
  function cjkVisible(root) {
    var list = [];
    var all = root.querySelectorAll('*');
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (el.tagName === 'SCRIPT' || el.tagName === 'STYLE' || el.tagName === 'BR') continue;
      var txt = ownText(el);
      if (!txt || !visRect(el)) continue;
      if (/[\\u4e00-\\u9fff]/.test(txt)) list.push(txt.slice(0, 12));
    }
    return list;
  }

  (async function () {
    try {
      var b = window.__battle;
      if (!b) throw new Error('battle 桥接未加载');
      if (window.V30 && window.V30.setSettings) window.V30.setSettings({ textSpeed: 'instant' });
      if (b.closeTutorial) b.closeTutorial(true);
      if ($('v30NoticeOk')) $('v30NoticeOk').click();
      await sleep(150);

      ok('视口尺寸符合预期（' + (DESKTOP ? '桌面' : '窄屏') + '）', Math.abs(innerWidth - WANT_W) <= 40, innerWidth + 'x' + innerHeight);

      /* 1. 标题页 */
      var t = audit(false);
      ok('标题页：可见文本字号全部 ≥' + FLOOR + 'px', t.bad.length === 0, summarize(t));
      ok('标题页：无文本被容器裁切', t.clipped.length === 0, summarizeClip(t));

      /* 6–10. 标题首屏精简 / 更多抽屉 / 设置四页签（必须在进入战斗前于标题页执行） */
      await testTitleAndSettings();
      await sleep(80);

      /* 2. 战斗页 */
      startRun(12345, 0, { charId: 'knight', showTutorial: false });
      await sleep(220);
      var m = b.getMap().map;
      b.jumpToMapNode(m.rows[0][0].id);
      await sleep(900);
      if (window.V30Story && window.V30Story.forceClose) window.V30Story.forceClose();
      await sleep(160);
      var bt = audit(true);
      ok('战斗页：可见文本字号全部 ≥' + FLOOR + 'px', bt.bad.length === 0, summarize(bt));
      ok('战斗页：卡牌以外无文本被容器裁切', bt.clipped.length === 0, summarizeClip(bt));

      /* 3. 手牌效果文字下限 */
      var descs = qa('#handArea .card .desc');
      var minDesc = 99;
      descs.forEach(function (d) { var f = parseFloat(getComputedStyle(d).fontSize); if (f < minDesc) minDesc = f; });
      var need = 12; /* v3.3 战斗界面定稿：四档视口手牌效果文字下限统一 12px（1366×768 为 12px，其余 ≥13px） */
      ok('手牌效果文字 ≥' + need + 'px（共 ' + descs.length + ' 张）', descs.length > 0 && minDesc >= need - 0.05, 'min=' + (descs.length ? minDesc.toFixed(1) : 'n/a'));

      /* 4. 选中手牌放大倍数（v3.2 方案 §4.6.3：桌面 1.18–1.20、竖屏上限 1.12 且不上穿操作条） */
      var scale = 1, hasCls = false, tr = '', selTop = 0, opBottom = 0;
      var minScale = DESKTOP ? 1.06 : 1.10, maxScale = DESKTOP ? 1.14 : 1.14; /* v3.3 定稿：桌面选中放大 1.08（theme.css .card.selected），竖屏 1.10–1.14 */
      for (var attempt = 0; attempt < 4; attempt++) {
        var card = document.querySelector('#handArea .card');
        if (!card) break;
        if (card.getAnimations) card.getAnimations().forEach(function (a) { try { a.finish(); } catch (e) {} });
        card.classList.add('selected');
        await sleep(220);
        var sel = document.querySelector('#handArea .card.selected');
        if (!sel) { await sleep(150); continue; }
        if (sel.getAnimations) sel.getAnimations().forEach(function (a) { try { a.finish(); } catch (e) {} });
        tr = getComputedStyle(sel).transform || '';
        var mt = /matrix\\(([^)]+)\\)/.exec(tr);
        scale = mt ? parseFloat(mt[1].split(',')[0]) : 1;
        hasCls = sel.classList.contains('selected');
        var sr = sel.getBoundingClientRect();
        selTop = Math.round(sr.top);
        sel.classList.remove('selected');
        if (hasCls && scale >= minScale) { sel.classList.add('selected'); await sleep(80); break; }
        await sleep(150);
      }
      ok(DESKTOP ? '选中手牌放大 1.06–1.14×（桌面，v3.3 定稿 1.08）' : '选中手牌放大 1.10–1.14×（竖屏上限 1.12）', hasCls && scale >= minScale && scale <= maxScale, 'scale=' + scale.toFixed(2) + ' hasClass=' + hasCls + ' transform=' + tr.slice(0, 40));
      var selNow = document.querySelector('#handArea .card.selected');
      var selNowRect = selNow ? selNow.getBoundingClientRect() : null;
      if (selNowRect) selTop = Math.round(selNowRect.top);
      if (!DESKTOP) ok('竖屏选中手牌不遮住结束回合操作条', !!selNowRect && selTop > (function () { var b = document.getElementById('endTurn'); return b ? b.getBoundingClientRect().bottom : 0; })(), 'selTop=' + selTop + ' endTurnBottom=' + Math.round(document.getElementById('endTurn') ? document.getElementById('endTurn').getBoundingClientRect().bottom : 0));
      if (selNow) selNow.classList.remove('selected');

      /* 5. 窄屏隐藏风味文字 */
      var fl = qa('#handArea .card .flavor');
      var flShown = fl.filter(function (f) { return getComputedStyle(f).display !== 'none'; }).length;
      ok(DESKTOP ? '桌面保留风味文字' : '窄屏隐藏风味文字（低优先）', DESKTOP ? true : flShown === 0, 'flavor=' + fl.length + ' shown=' + flShown);

      /* 6. P1-06① 标题首屏精简与「更多」第二层抽屉（在标题页执行） */
      async function testTitleAndSettings() {
      var titleEl = $('titleScreen');
      var t1 = auditIn(titleEl, false);
      var titleAndRoles = visRect(titleEl.querySelector('.title-logo')) && qa('#charOpts button').filter(visRect).length === 4;
      ok('标题首屏：标题与四角色可见，文本≤55 项', titleAndRoles && t1.seen <= 55 && (!DESKTOP || t1.seen >= 30), 'seen=' + t1.seen);
      var ascDesc = $('v31AscDesc');
      ok('标题首屏：难度说明可见且为当前所选难度摘要', !!ascDesc && visRect(ascDesc) && /标准/.test(ascDesc.textContent || ''), ascDesc ? ascDesc.textContent : 'missing');
      var footer = titleEl.querySelector('.title-aux-bar');
      if (!DESKTOP) footer.scrollIntoView({ block: 'center', behavior: 'instant' });
      var auxBtns = Array.from(footer.querySelectorAll('button'));
      var auxIds = auxBtns.map(function (button) { return button.id; });
      var auxHit = auxBtns.every(function (button) {
        var r = button.getBoundingClientRect();
        return visRect(button) && button.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
      });
      ok('标题底栏：每日 / 设置 / 更多可点击' + (DESKTOP ? '（首屏）' : '（滚动后）'),
        auxHit && auxIds.join(',') === 'titleDaily,titleSettings,titleMoreBtn', auxIds.join(',') + ' hit=' + auxHit);

      var moreBtn = $('titleMoreBtn'), morePanel = $('titleMorePanel');
      ok('更多抽屉：默认隐藏且 aria-expanded=false', !!morePanel && morePanel.hidden === true && moreBtn.getAttribute('aria-expanded') === 'false');
      moreBtn.click();
      await sleep(40);
      finishAnims(morePanel);
      var moreIds = ['titleStats', 'dailyAffixBar', 'v30TitleProgress', 'titleTutorial', 'titleAch', 'titleCodex', 'titleGallery', 'titleTrials', 'titleHistory', 'statsBtn', 'titleSeed'];
      var inPanel = moreIds.filter(function (id) { var n = $(id); return n && morePanel.contains(n); });
      ok('更多抽屉：点开可见且 11 个常驻入口全部移入抽屉', morePanel.hidden === false && moreBtn.getAttribute('aria-expanded') === 'true' && inPanel.length === 11, 'in=' + inPanel.length + '/' + moreIds.length);
      var ma = auditIn(morePanel, false);
      ok('更多抽屉：可见文本字号全部 ≥' + FLOOR + 'px', ma.bad.length === 0 && ma.seen >= 20, summarize(ma));
      var sheet = morePanel.querySelector('.tmp-sheet');
      var sr = sheet ? sheet.getBoundingClientRect() : { left: 0, right: 0, top: 0, bottom: 0 };
      ok('更多抽屉：无文本裁切、面板不超出视口且无横向溢出', ma.clipped.length === 0 && sr.left >= -1 && sr.right <= innerWidth + 1 && sr.top >= -1 && sr.bottom <= innerHeight + 1 && sheet.scrollWidth <= sheet.clientWidth + 2,
        summarizeClip(ma) + ' rect=' + Math.round(sr.left) + '-' + Math.round(sr.right) + ',' + Math.round(sr.top) + '-' + Math.round(sr.bottom) + ' sw/cw=' + sheet.scrollWidth + '/' + sheet.clientWidth + ' vp=' + innerWidth + 'x' + innerHeight);
      $('titleMoreClose').click();
      await sleep(30);
      ok('更多抽屉：点「收起」关闭并把焦点还给「更多」按钮', morePanel.hidden === true && moreBtn.getAttribute('aria-expanded') === 'false' && document.activeElement === moreBtn, 'active=' + (document.activeElement && (document.activeElement.id || document.activeElement.tagName)));
      moreBtn.click();
      await sleep(30);
      var inside = morePanel.contains(document.activeElement);
      var escTarget = document.activeElement || morePanel;
      escTarget.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      await sleep(30);
      ok('更多抽屉：Esc 可关闭', inside && morePanel.hidden === true && moreBtn.getAttribute('aria-expanded') === 'false', 'focusInside=' + inside);

      /* 7. P1-06② / U-07 设置四页签 */
      b.openSettings();
      await sleep(60);
      var sv = $('settings');
      finishAnims(sv);
      var tabs = qa('#v31SetTabs .v31-set-tab');
      var tabNames = tabs.map(function (x) { return x.textContent; }).join('|');
      var visPanes = qa('#v31SetPanes .v31-set-pane').filter(function (p) { return !p.hidden && visRect(p); });
      var selTabs = tabs.filter(function (x) { return x.getAttribute('aria-selected') === 'true'; });
      ok('设置四页签：4 页签 / ARIA 完整 / 默认选中「画面」且仅 1 个面板可见', tabs.length === 4 && tabNames === '画面|音频|辅助|高级' && selTabs.length === 1 && selTabs[0].dataset.setTab === 'graphics' && visPanes.length === 1 && visPanes[0].dataset.pane === 'graphics', 'tabs=' + tabNames + ' sel=' + selTabs.length + ' visPanes=' + visPanes.length);

      var tabDefs = [
        { id: 'graphics', name: '画面', marks: ['.v26-theme-opt', '#v31FxRow', '#v24PresetRow'] },
        { id: 'audio', name: '音频', marks: ['#setSfx', '#v26Ambience'] },
        { id: 'aux', name: '辅助', marks: ['.v30-set-story', '#v31KeyFold'] },
        { id: 'adv', name: '高级', marks: ['#langOpts', '#scaleOpts'] }
      ];
      var switchBad = [], ctlLine = [], badTxt = [], clipTxt = [];
      tabDefs.forEach(function (def) {
        var tb = $('v31SetTab-' + def.id);
        if (!tb) { switchBad.push(def.id + ':no-tab'); return; }
        tb.click();
        var pane = sv.querySelector('#v31SetPane-' + def.id);
        // 点击同步切换，无需等待
        finishAnims(pane);
        var marksOk = def.marks.every(function (sel) { var n = pane.querySelector(sel); return !!n && visRect(n); });
        if (pane.hidden || !tb.classList.contains('on') || tb.getAttribute('aria-selected') !== 'true' || !marksOk) switchBad.push(def.id + ':hidden=' + pane.hidden + ',marks=' + marksOk);
        var ctls = countControls(pane);
        if (ctls > 16 || ctls < 4) switchBad.push(def.id + ':controls=' + ctls);
        ctlLine.push(def.name + ctls);
        var pa = auditIn(pane, false);
        pa.bad.forEach(function (b) { badTxt.push(def.id + ' ' + b.sel + '@' + b.fs + 'px「' + b.text + '」'); });
        pa.clipped.forEach(function (c) { clipTxt.push(def.id + ' ' + c.sel + '「' + c.text + '」' + c.sw + '/' + c.cw); });
      });
      ok('设置四页签：逐页点击切换正确且页内容归位', switchBad.length === 0, switchBad.join(' | '));
      ok('设置四页签：各页可见控件数 4–16（画面页含主题/字号/高对比/演出预设/5 个体验芯片、高级页含维护入口；' + ctlLine.join(' / ') + '）', ctlLine.length === 4 && ctlLine.every(function (s) { var n = parseInt(s.replace(/[^0-9]/g, ''), 10); return n >= 4 && n <= 16; }), ctlLine.join(' '));
      ok('设置各页：可见文本字号全部 ≥' + FLOOR + 'px 且无裁切', badTxt.length === 0 && clipTxt.length === 0, 'bad=' + badTxt.slice(0, 5).join(' | ') + ' clip=' + clipTxt.slice(0, 5).join(' | '));

      var foldIds = ['v31FxFold', 'v31KeyFold'];
      var foldState = foldIds.map(function (id) { var f = $(id); return f ? (id + ':' + (f.open ? 'open' : 'closed') + ',innerVisible=' + (!!f.querySelector('button,input,select') && visRect(f.querySelector('button,input,select')))) : (id + ':missing'); });
      foldState.push('cloudFold=' + !!$('v31CloudFold') + ',cloudRow=' + !!$('setCloudRow'));
      var foldsOk = foldIds.every(function (id) { var f = $(id); return f && f.tagName === 'DETAILS' && f.open === false && !(f.querySelector('button,input,select') && visRect(f.querySelector('button,input,select'))); }) && !$('v31CloudFold') && !$('setCloudRow') && !!$('langOpts') && !!$('scaleOpts');
      ok('设置折叠组：视觉特效 / 键位重绑 默认全部收起，云端折叠与入口已移除', foldsOk, foldState.join(' '));

      /* 8. 恢复默认设置 */
      try { if (window.V26 && V26.applySettings) V26.applySettings({ themeId: 'frost', fontScale: 120, highContrast: true, visualPreset: 'minimal' }); } catch (e) {}
      var muteBtn = $('setMute'); if (muteBtn && !muteBtn.classList.contains('on')) muteBtn.click();
      var liteBtn = document.querySelector('#animOpts [data-anim="lite"]'); if (liteBtn) liteBtn.click();
      var enBtn = document.querySelector('#langOpts [data-lang="en"]'); if (enBtn) enBtn.click();
      var instBtn = document.querySelector('#v30TextSpeed [data-v30-speed="instant"]'); if (instBtn) instBtn.click();
      await sleep(40);
      var dirty = JSON.parse(localStorage.getItem('cb.settings.v1') || '{}');
      var dirtyOk = dirty.lang === 'en' && dirty.anim === 'lite' && dirty.highContrast === true;
      $('v31SetReset').click();
      await sleep(80);
      finishAnims(sv);
      var st = JSON.parse(localStorage.getItem('cb.settings.v1') || '{}');
      var resetOk = dirtyOk && document.body.dataset.theme === 'gothic' && String(document.body.dataset.fontScale) === '100' && st.highContrast === false && st.visualPreset === 'full' && st.muted === false && Number(st.uiScale) === 1 && st.lang === 'zh' && st.anim === 'full' && st.textSpeed === 'normal' && st.skipReadStory === false && document.body.dataset.lang === 'zh';
      ok('恢复默认设置：主题 / 字号 / 高对比 / 预设 / 静音 / 动画 / 文本速度 / 语言一键还原并持久化', resetOk, 'dirty=' + dirtyOk + ' theme=' + document.body.dataset.theme + ' font=' + document.body.dataset.fontScale + ' hc=' + st.highContrast + ' vis=' + st.visualPreset + ' muted=' + st.muted + ' anim=' + st.anim + ' scale=' + st.uiScale + ' lang=' + st.lang + ' speed=' + st.textSpeed + ' skip=' + st.skipReadStory);

      /* 9. 英文切换：页签 / 按钮 / 面板无中文残留 */
      var ent = document.querySelector('#langOpts [data-lang="en"]'); if (ent) ent.click();
      await sleep(80);
      finishAnims(sv);
      var tabsEn = qa('#v31SetTabs .v31-set-tab').map(function (x) { return x.textContent; }).join('|');
      var moreEn = (moreBtn.querySelector('.aux-label') || {}).textContent || '';
      var moreTitleEn = (morePanel.querySelector('.tmp-title') || {}).textContent || '';
      var cjkAll = [];
      tabDefs.forEach(function (def) {
        var tb = $('v31SetTab-' + def.id); if (tb) tb.click();
        var pane = sv.querySelector('#v31SetPane-' + def.id);
        cjkVisible(pane).forEach(function (s) { cjkAll.push(def.id + ':' + s); });
      });
      cjkVisible(sv.querySelector('.settings-foot')).forEach(function (s) { cjkAll.push('foot:' + s); });
      cjkVisible(sv.querySelector('#v31SetTabs')).forEach(function (s) { cjkAll.push('tabs:' + s); });
      var resEn = $('v31SetReset').textContent;
      ok('英文切换：四页签 / 恢复默认 / 更多按钮与抽屉标题全英文', tabsEn === 'Display|Audio|Accessibility|Advanced' && resEn === 'Reset to Defaults' && moreEn === 'MORE' && moreTitleEn === 'More', tabsEn + ' reset=' + resEn + ' more=' + moreEn + ' title=' + moreTitleEn);
      ok('英文切换：设置四页签与底栏无可见中文残留', cjkAll.length === 0, cjkAll.slice(0, 8).join(' | '));

      /* 10. 切回中文并关闭设置 */
      var zht = document.querySelector('#langOpts [data-lang="zh"]'); if (zht) zht.click();
      await sleep(80);
      finishAnims(sv);
      var tabsZh = qa('#v31SetTabs .v31-set-tab').map(function (x) { return x.textContent; }).join('|');
      var backOk = tabsZh === '画面|音频|辅助|高级' && $('v31SetReset').textContent === '恢复默认设置' && document.body.dataset.lang === 'zh' && (moreBtn.querySelector('.aux-label') || {}).textContent === '更 多';
      var closeS = $('settingsClose'); if (closeS) closeS.click();
      await sleep(60);
      var closedOk = !sv.classList.contains('show');
      ok('英文切回中文：页签 / 恢复默认 / 更多按钮还原且设置面板可关闭', backOk && closedOk, tabsZh + ' reset=' + $('v31SetReset').textContent + ' more=' + (moreBtn.querySelector('.aux-label') || {}).textContent + ' closed=' + closedOk);
      }

      ok('界面可读性专项运行期零未捕获错误', errors.length === 0, errors.join(' | '));
    } catch (e) {
      ok('HARNESS_EXCEPTION', false, (e && e.stack) ? e.stack : String(e));
    }
    var payload = JSON.stringify({ results: R, errors: errors }).replace(/</g, '\\\\u003c').replace(/>/g, '\\\\u003e');
    window.__audit = payload;
    var out = document.getElementById('e2e-out');
    if (out) out.textContent = payload;
  })();
})();
`;

const OUTER = `
<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:#000}iframe{border:0;display:block}</style></head>
<body><iframe id="f" width="__W__" height="__H__" src="__SRC__"></iframe><pre id="e2e-out" style="display:none">PENDING</pre>
<script>
(function () {
  var fr = document.getElementById('f'), tries = 0, started = false;
  function inject() {
    if (started) return;
    tries++;
    var w = fr.contentWindow, d = fr.contentDocument;
    if (!w || !d || !d.body || !w.__battle) { if (tries < 200) return setTimeout(inject, 100); }
    started = true;
    var s = d.createElement('script');
    s.textContent = __HARNESS__;
    d.body.appendChild(s);
    var poll = function () {
      if (w.__audit) { document.getElementById('e2e-out').textContent = w.__audit; return; }
      setTimeout(poll, 100);
    };
    poll();
  }
  fr.addEventListener('load', inject);
  if (fr.contentDocument && fr.contentDocument.readyState === 'complete') inject();
})();
</script></body></html>
`;

function decode(out) {
  const m = /<pre[^>]*id="e2e-out"[^>]*>([\s\S]*?)<\/pre>/.exec(out);
  const raw = m ? m[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&') : '';
  try { return JSON.parse(raw); } catch (e) { return { results: [{ name: '解析结果', pass: false, detail: raw.slice(0, 300) }], errors: [] }; }
}

function runViewport(browser, vp) {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const idx = html.lastIndexOf('</body>');
  const code = HARNESS.replace('__DESKTOP__', vp.desktop ? 'true' : 'false').replace('__W__', String(vp.w));
  const tmp = path.join(ROOT, '_e2e_v31ui_' + vp.w + '.html');
  const outer = path.join(ROOT, '_e2e_v31ui_outer.html');
  let url;
  if (vp.iframe) {
    fs.writeFileSync(tmp, html.slice(0, idx) + '\n<pre id="e2e-out" style="display:none">PENDING</pre>\n' + html.slice(idx), 'utf8');
    const src = 'file:///' + encodeURI(tmp.replace(/\\/g, '/'));
    fs.writeFileSync(outer, OUTER.replace('__W__', String(vp.w)).replace('__H__', String(vp.h)).replace('__SRC__', src).replace('__HARNESS__', JSON.stringify(code)), 'utf8');
    url = 'file:///' + encodeURI(outer.replace(/\\/g, '/'));
  } else {
    fs.writeFileSync(tmp, html.slice(0, idx) + '\n<pre id="e2e-out" style="display:none">PENDING</pre>\n<script>' + code + '</script>\n' + html.slice(idx), 'utf8');
    url = 'file:///' + encodeURI(tmp.replace(/\\/g, '/'));
  }
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'card-e2e-v31ui-'));
  let out = '';
  try {
    const args = ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--mute-audio',
      '--autoplay-policy=no-user-gesture-required', '--allow-file-access-from-files',
      '--user-data-dir=' + profile, '--window-size=' + Math.max(vp.w, 520) + ',' + Math.max(vp.h, 700), '--virtual-time-budget=' + BUDGET_MS, '--dump-dom', url];
    const r = spawnSync(browser, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 90000 });
    out = r.stdout || '';
  } finally {
    try { fs.unlinkSync(tmp); } catch (e) {}
    try { fs.unlinkSync(outer); } catch (e) {}
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
  }
  return decode(out);
}

function main() {
  const browser = findBrowser();
  if (!browser) { console.error('未找到 Chrome / Edge'); process.exit(2); }
  const only = process.env.V31UI_ONLY ? String(process.env.V31UI_ONLY).split(',').map(Number) : null;
  const list = only ? VIEWPORTS.filter((v) => only.indexOf(v.w) >= 0) : VIEWPORTS;
  let pass = 0, fail = 0, total = 0, errs = 0;
  list.forEach(function (vp) {
    const data = runViewport(browser, vp);
    console.log('— 视口 ' + vp.w + '×' + vp.h + (vp.iframe ? '（iframe 模拟）' : '') + ' —');
    data.results.forEach(function (r) {
      total++;
      if (r.pass) { pass++; console.log('  \u2714 ' + r.name); }
      else { fail++; console.log('  \u2718 ' + r.name + ' [' + r.detail + ']'); }
    });
    if (data.errors && data.errors.length) { errs += data.errors.length; console.log('  errors: ' + data.errors.join(' | ')); }
  });
  console.log('\nE2E-V31-UI: ' + pass + ' passed, ' + fail + ' failed, ' + total + ' total');
  process.exit(fail || errs ? 1 : 0);
}
main();

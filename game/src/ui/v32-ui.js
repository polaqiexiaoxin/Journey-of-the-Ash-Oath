/* ==========================================================================
   烬誓之旅 · v3.2 界面精修交互层（v32-ui.js）
   只做展示层增强：奖励键盘操作 / 竖屏工具菜单 / 地图节点信息卡
   不改动规则、数值与战斗流程。
   ========================================================================== */
(function () {
  'use strict';
  var doc = document;
  var body = doc.body;
  function isEn() { return !!(body && body.classList.contains('lang-en')); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  /* ---------- 1. 战后奖励：1/2/3 选中 · Enter 确认 · S 跳过 ---------- */
  doc.addEventListener('keydown', function (ev) {
    var rw = doc.getElementById('reward');
    if (!rw || !rw.classList.contains('show')) return;
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    var box = doc.getElementById('rewardCards');
    var key = ev.key || '';
    if (key === '1' || key === '2' || key === '3') {
      var idx = Number(key) - 1;
      if (box && box._v32Direct && idx < (box.children ? box.children.length : 0)) {
        ev.preventDefault();
        ev.stopPropagation();
        box._v32Direct(idx);
      } else if (box && box._v32Select && idx < (box.children ? box.children.length : 0)) {
        ev.preventDefault();
        ev.stopPropagation();
        box._v32Select(idx);
      }
      return;
    }
    if (key === 'Enter') {
      /* 焦点在卡面上时交给卡面自己的 keydown：第一次选中、第二次确认，避免一键误选 */
      var t = ev.target;
      if (t && t.closest && t.closest('.reward-pick')) return;
      var cf = doc.getElementById('rewardConfirm');
      if (box && box._v32Confirm && cf && !cf.disabled) {
        ev.preventDefault();
        ev.stopPropagation();
        box._v32Confirm();
      }
      return;
    }
    if (key === 's' || key === 'S') {
      var skip = doc.getElementById('rewardSkip');
      if (skip) { ev.preventDefault(); ev.stopPropagation(); skip.click(); }
    }
  }, true);

  /* ---------- 2. 竖屏工具菜单：「≡」收纳 战斗日志 / 演出预设 ---------- */
  var toolsBtn = doc.getElementById('v32ToolsBtn');
  if (body && !toolsBtn) {
    toolsBtn = doc.createElement('button');
    toolsBtn.id = 'v32ToolsBtn';
    toolsBtn.type = 'button';
    toolsBtn.className = 'v32-tools-btn';
    toolsBtn.textContent = '≡';
    toolsBtn.title = '战斗工具菜单';
    toolsBtn.setAttribute('aria-label', '战斗工具菜单');
    toolsBtn.setAttribute('aria-expanded', 'false');
    body.appendChild(toolsBtn);
    toolsBtn.addEventListener('click', function (ev) {
      ev.stopPropagation();
      var open = body.classList.toggle('v32-tools-open');
      toolsBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    doc.addEventListener('click', function (ev) {
      if (!body.classList.contains('v32-tools-open')) return;
      var t = ev.target;
      if (t && t.closest && t.closest('#v32ToolsBtn')) return;
      if (t && t.closest && (t.closest('#battleLog') || t.closest('#fxPresetBtn'))) {
        body.classList.remove('v32-tools-open');
        toolsBtn.setAttribute('aria-expanded', 'false');
        return;
      }
      body.classList.remove('v32-tools-open');
      toolsBtn.setAttribute('aria-expanded', 'false');
    });
  }

  /* ---------- 3. 地图节点悬浮信息卡（含未解锁节点，固定定位不被裁切） ---------- */
  var mapTip = null;
  function ensureTip() {
    if (!mapTip) {
      mapTip = doc.createElement('div');
      mapTip.id = 'v32MapTip';
      mapTip.className = 'v32-map-tip';
      mapTip.setAttribute('role', 'tooltip');
      mapTip.hidden = true;
      body.appendChild(mapTip);
    }
    return mapTip;
  }
  function hideMapTip() { if (mapTip) mapTip.hidden = true; }
  function showMapTip(node) {
    if (!node || !node.dataset || !node.dataset.name) return;
    var tip = ensureTip();
    var st = node.dataset.state === 'done' ? (isEn() ? 'Cleared' : '已完成')
      : node.dataset.state === 'avail' ? (isEn() ? 'Available' : '可前往')
        : (isEn() ? 'Locked' : '未解锁');
    tip.innerHTML = '<b>' + esc(node.dataset.name) + ' · ' + esc(st) + '</b>' + esc(node.dataset.info || '');
    tip.hidden = false;
    var r = node.getBoundingClientRect();
    var tw = tip.offsetWidth, th = tip.offsetHeight;
    var x = Math.min(Math.max(8, r.left + r.width / 2 - tw / 2), window.innerWidth - tw - 8);
    var y = r.bottom + 10;
    if (y + th > window.innerHeight - 8) y = Math.max(8, r.top - th - 10);
    tip.style.left = Math.round(x) + 'px';
    tip.style.top = Math.round(y) + 'px';
  }
  doc.addEventListener('pointermove', function (ev) {
    var mv = doc.getElementById('mapView');
    if (!mv || !mv.classList.contains('show')) { hideMapTip(); return; }
    var el = doc.elementFromPoint(ev.clientX, ev.clientY);
    var node = el && el.closest ? el.closest('.map-node') : null;
    if (node) showMapTip(node); else hideMapTip();
  }, { passive: true });
  doc.addEventListener('focusin', function (ev) {
    var n = ev.target && ev.target.closest ? ev.target.closest('.map-node') : null;
    if (n) showMapTip(n); else hideMapTip();
  });
  doc.addEventListener('focusout', hideMapTip);
  window.addEventListener('scroll', hideMapTip, true);
  doc.addEventListener('pointerleave', hideMapTip);
  doc.addEventListener('pointerdown', hideMapTip);

  /* ---------- 4. 卡面效果文字溢出检测：仅对确实溢出的卡面显示「可下滑」渐隐提示 ---------- */
  var overflowTimer = 0;
  function markOverflow() {
    var list = doc.querySelectorAll('.card .desc-in');
    var portrait = !!(doc.body && doc.body.classList.contains('portrait'));
    for (var i = 0; i < list.length; i++) {
      var di = list[i];
      var card = di.closest ? di.closest('.card') : null;
      if (!card) continue;
      // v3.2 收口：先清除自适应紧缩，再测量；竖屏全卡面与桌面牌组卡面优先两级紧缩以达到零内部溢出
      card.classList.remove('v32-tight', 'v32-tight2');
      var over = di.scrollHeight > di.clientHeight + 2;
      var canTight = portrait || !!(card.closest && card.closest('.deck-grid'));
      if (over && canTight) {
        card.classList.add('v32-tight');
        over = di.scrollHeight > di.clientHeight + 2;
        if (over) {
          card.classList.add('v32-tight2');
          over = di.scrollHeight > di.clientHeight + 2;
        } else {
          card.classList.remove('v32-tight2');
        }
      }
      card.classList.toggle('v32-overflow', over);
    }
  }
  function scheduleMark() {
    if (overflowTimer) clearTimeout(overflowTimer);
    overflowTimer = setTimeout(function () { overflowTimer = 0; markOverflow(); }, 60);
  }
  if (window.MutationObserver) new MutationObserver(scheduleMark).observe(doc.documentElement, { childList: true, subtree: true });
  window.addEventListener('resize', scheduleMark);

  /* ---------- 5. 调试/自动化可读状态：把 v32 精修层版本挂到 window ---------- */
  window.V32 = window.V32 || {};
  window.V32.version = '3.5-ui';
  window.V32.hideMapTip = hideMapTip;
  window.V32.markOverflow = markOverflow;
  window.V32.getRewardSelection = function () {
    var rw = doc.getElementById('reward');
    if (!rw || !rw.classList.contains('show')) return -1;
    var cards = rw.querySelectorAll('#rewardCards .reward-pick');
    for (var i = 0; i < cards.length; i++) if (cards[i].classList.contains('v32-selected')) return i;
    return -1;
  };
})();
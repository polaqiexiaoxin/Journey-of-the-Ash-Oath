/**
 * 卡牌战斗 · v2.2 多敌与构筑纵深 无头浏览器验证
 * 覆盖：4–5 敌两排布局 / 密集面板与折叠 chip / 多意图条与悬停高亮 / 键盘切换目标 /
 *      拖拽悬停与伤害预演（守护减伤、破誓穿透、破甲、荆棘、可击杀）/ 破甲 / 斩卫回能抽牌 /
 *      换位 / 护盾闪光 / 分叉光束 / 连携电弧与 +2 / 召唤裂隙 / 范围牌清场计时 / 关键词图鉴。
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'index.html');
const TMP = path.join(ROOT, '_e2e_v22.html');
const BUDGET_MS = 45000;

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
  var pe = function (el, type, x, y) { el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x || 0, clientY: y || 0, pointerId: 1, pointerType: 'mouse', isPrimary: true })); };
  function selectHandCard() {
    var cel = document.querySelector('#handArea .card');
    if (!cel) return null;
    var r = cel.getBoundingClientRect();
    var x = r.left + r.width / 2, y = r.top + r.height / 2;
    pe(cel, 'pointerdown', x, y); pe(cel, 'pointerup', x, y);
    return cel;
  }
  function key(k, shift) {
    var code = k === 'Tab' ? 'Tab' : k;
    document.dispatchEvent(new KeyboardEvent('keydown', { key: k, code: code, shiftKey: !!shift, bubbles: true, cancelable: true }));
  }
  function poll(counterSel, ms, maxTicks) {
    var max = 0, ticks = maxTicks || 24, step = ms || 30;
    return (async function () {
      for (var i = 0; i < ticks; i++) {
        var n = counterSel ? counterSel() : 0;
        if (n > max) max = n;
        await sleep(step);
      }
      return max;
    })();
  }
  async function finish() {
    await sleep(20);
    document.getElementById('e2e-out').textContent = JSON.stringify({ results: R, errors: errors }).replace(/</g, '\\\\u003c').replace(/>/g, '\\\\u003e');
  }
  (async function () {
    try {
      var b = window.__battle; await sleep(140);
      b.resetMetaProgress ? b.resetMetaProgress() : null; b.resetRecords ? b.resetRecords() : null;
      b.setAnim('off');

      /* ================= A. 4 敌：两排布局 / 密集面板 / 守护连线 / 关键词 chip ================= */
      b.startBattleFormation(['warden', 'duskblade', 'warden', 'hound'], 12346); await sleep(140);
      var s = b.getState();
      var actors = qa('#stage .actor.enemy');
      var tops = qa('#stage .actor.enemy.two-row-top'), fronts = qa('#stage .actor.enemy.two-row-front');
      ok('v2.2 4 敌：状态 4 名敌人 + 舞台 4 立绘槽位（2 上排 + 2 下排）+ stage.dense-enemies',
        s.enemies.length === 4 && actors.length === 4 && tops.length === 2 && fronts.length === 2 &&
        $('stage').classList.contains('dense-enemies') && $('stage').classList.contains('multi-enemy'),
        JSON.stringify({ n: s.enemies.length, actors: actors.length, top: tops.length, front: fronts.length, cls: $('stage').className }));
      ok('v2.2 4 敌：上排 e0/e1、下排 e2/e3 且下排 zIndex 高于上排',
        tops[0].dataset.uid === 'e0' && tops[1].dataset.uid === 'e1' && fronts[0].dataset.uid === 'e2' && fronts[1].dataset.uid === 'e3' &&
        Number(fronts[0].style.zIndex) > Number(tops[0].style.zIndex),
        tops.length && fronts.length ? (tops[0].dataset.uid + ',' + tops[1].dataset.uid + '|' + fronts[0].dataset.uid + ',' + fronts[1].dataset.uid + '|z=' + tops[0].style.zIndex + '/' + fronts[0].style.zIndex) : 'missing');
      var pn = $('enemyPanel');
      ok('v2.2 4 敌：对手面板 dense + 4 个 compact 面板各带意图徽章（pintent）',
        pn.classList.contains('dense') && !!pn.querySelector('.enemy-panel-list.dense') && qa('#enemyPanel .enemy-panel-item').length === 4 &&
        qa('#enemyPanel .enemy-panel-item .pintent').length === 4,
        'panels=' + qa('#enemyPanel .enemy-panel-item').length + ' pintents=' + qa('#enemyPanel .enemy-panel-item .pintent').length);
      ok('v2.2 4 敌：4 名敌人均有目标箭头，仅当前目标 e0 高亮 targeted',
        qa('#stage .actor.enemy .target-arrow').length === 4 &&
        actors[0].classList.contains('targeted') && !actors[1].classList.contains('targeted') &&
        $('enemyPanel').querySelector('.enemy-panel-item[data-uid="e0"]').classList.contains('targeted'));
      ok('v2.2 守护连线：两名护卫（e0/e2）各自连向非护卫（e1/e3），共 4 条 guard-link',
        qa('#allyLinks path.guard-link').length === 4, 'links=' + qa('#allyLinks path.guard-link').length);
      ok('v2.2 关键词 chip：受守护目标 e1 面板含 连携 +2；护卫 e0 面板含 守护 25% + 连携 +2',
        !!document.querySelector('.enemy-panel-item[data-uid="e1"] .chip.link') &&
        !!document.querySelector('.enemy-panel-item[data-uid="e0"] .chip.guard') &&
        !!document.querySelector('.enemy-panel-item[data-uid="e0"] .chip.link'),
        'e1=' + (document.querySelector('.enemy-panel-item[data-uid="e1"] .statusrow') || {}).textContent +
        '|e0=' + (document.querySelector('.enemy-panel-item[data-uid="e0"] .statusrow') || {}).textContent);

      /* ================= B. 5 敌：3 上 + 2 下 / 多意图条 / 悬停高亮 / chip 折叠 +N ================= */
      b.startBattleFormation(['warden', 'duskblade', 'cryptpriest', 'guard', 'hound'], 12346); await sleep(140);
      s = b.getState();
      actors = qa('#stage .actor.enemy');
      tops = qa('#stage .actor.enemy.two-row-top'); fronts = qa('#stage .actor.enemy.two-row-front');
      var mi = qa('#multiIntentBar .mi-item');
      ok('v2.2 5 敌：5 名敌人 + 3 上排 + 2 下排 + 密集面板',
        s.enemies.length === 5 && actors.length === 5 && tops.length === 3 && fronts.length === 2 && qa('#enemyPanel .enemy-panel-item').length === 5,
        JSON.stringify({ enemies: s.enemies.map(function (e) { return e.id; }), actors: actors.length, top: tops.length, front: fronts.length }));
      ok('v2.2 5 敌：多意图条 5 条（显示敌名与意图值/召）', mi.length === 5 &&
        mi[0].textContent.indexOf('铁誓护卫') >= 0 && mi[2].textContent.indexOf('墓誓祭司') >= 0,
        Array.prototype.map.call(mi, function (x) { return x.textContent; }).join('|'));
      var tr = tops[0].getBoundingClientRect(), fr = fronts[0].getBoundingClientRect();
      ok('v2.2 5 敌：上排立绘整体位于下排之上（rect.top / bottom 更靠上）', tr.top < fr.top && tr.bottom <= fr.bottom + 2,
        JSON.stringify({ top: [Math.round(tr.top), Math.round(tr.bottom)], front: [Math.round(fr.top), Math.round(fr.bottom)] }));
      // chip 折叠 +N：铁誓护卫自带 守护 + 连携，再注入 1 层力量 → 3 枚折叠为前 2 + +1
      s = b.getState(); s.enemies[0].status.strength = 1; b.setState({ enemies: s.enemies }); await sleep(30);
      var more = document.querySelector('.enemy-panel-item[data-uid="e0"] .chip.more');
      ok('v2.2 密集面板：铁誓护卫 3 枚关键词/状态 chip 折叠为 2 枚 + 「+1」', !!more && more.textContent === '+1',
        more ? more.textContent : 'no more chip');
      s = b.getState(); s.enemies[0].status.strength = 0; b.setState({ enemies: s.enemies }); await sleep(20);

      /* 多意图条悬停联动 */
      var item1 = document.querySelector('#multiIntentBar .mi-item[data-uid="e1"]');
      item1.dispatchEvent(new PointerEvent('pointerenter', { bubbles: false }));
      await sleep(20);
      var peekOk = $('multiIntentBar').classList.contains('peek') && item1.classList.contains('peek') &&
        document.querySelector('.actor.enemy[data-uid="e1"]').classList.contains('intent-peek') &&
        document.querySelector('.enemy-panel-item[data-uid="e1"]').classList.contains('intent-peek');
      item1.dispatchEvent(new PointerEvent('pointerleave', { bubbles: false }));
      await sleep(20);
      ok('v2.2 多意图条：悬停 e1 条目高亮条目 + e1 立绘 + e1 面板；移出清除',
        peekOk && !$('multiIntentBar').classList.contains('peek') && qa('.intent-peek').length === 0,
        'peekOk=' + peekOk + ' left=' + qa('.intent-peek').length);

      /* 键盘循环切换目标（多敌） */
      b.selectTarget('e0'); await sleep(20);
      key('ArrowRight'); await sleep(20); var t1 = b.getState().targetUid;
      key('ArrowLeft'); await sleep(20); var t2 = b.getState().targetUid;
      key('ArrowLeft'); await sleep(20); var t3 = b.getState().targetUid;
      key('Tab'); await sleep(20); var t4 = b.getState().targetUid;
      key('Tab', true); await sleep(20); var t5 = b.getState().targetUid;
      var presetAfterShiftTab = b.getPreset();
      b.cycleTarget(1); await sleep(20); var t6 = b.getState().targetUid;
      ok('v2.2 键盘切目标：ArrowRight→e1；ArrowLeft→e0；再左循环→e4；Tab→e0；Shift+Tab 不切组（Q4：预设保持 A）且目标不变；cycleTarget(1)→e1',
        t1 === 'e1' && t2 === 'e0' && t3 === 'e4' && t4 === 'e0' && t5 === 'e0' && presetAfterShiftTab === 'A' && b.getPreset() === 'A' && t6 === 'e1',
        [t1, t2, t3, t4, t5, t6].join(',') + '|preset=' + presetAfterShiftTab + '|now=' + b.getPreset());
      ok('v2.2 键盘切目标：仅当前目标 e1 带 targeted（actor + 面板）',
        document.querySelector('.actor.enemy[data-uid="e1"]').classList.contains('targeted') &&
        document.querySelector('.enemy-panel-item[data-uid="e1"]').classList.contains('targeted') &&
        !document.querySelector('.actor.enemy[data-uid="e0"]').classList.contains('targeted'));

      /* ================= C. 范围牌：AOE 选中高亮 + 5 敌清场（动画 off 计时） ================= */
      s = b.getState();
      s.enemies.forEach(function (e) { e.hp = 3; e.block = 0; });
      b.setState({ enemies: s.enemies, energy: 5, hand: [{ uid: 'AOE5', id: 'huixuan', upgraded: false }], drawPile: [], discardPile: [] });
      await sleep(30);
      selectHandCard(); await sleep(20);
      var pv = b.getPreview();
      ok('v2.2 范围预演：选中回旋斩 → aoe=true、stage/body 加 aoe-selecting、无 lethal（3 血仍可被守卫减伤到 3 击杀则另测）',
        !!pv && pv.aoe === true && pv.aoeSelecting === true && $('stage').classList.contains('aoe-selecting') &&
        document.body.classList.contains('aoe-selecting'),
        JSON.stringify(pv));
      var t0 = performance.now();
      await b.playCard(0); await sleep(60);
      var dt = performance.now() - t0;
      s = b.getState();
      ok('v2.2 5 敌清场：回旋斩击杀全部 5 敌（守卫减伤后仍致死）→ over=true 且 anim=off 结算 < 2000ms',
        s.enemies.every(function (e) { return e.hp <= 0; }) && s.over === true && dt < 2000,
        JSON.stringify({ hp: s.enemies.map(function (e) { return e.hp; }), over: s.over, ms: Math.round(dt) }));
      b.closeMetaViews ? b.closeMetaViews() : null;
      var resOverlay = document.querySelector('#result.show, #resultView.show');
      if (resOverlay) { try { document.querySelector('#resultClose, #resultAgain, #resultRetry') && document.querySelector('#resultClose, #resultAgain, #resultRetry').click(); } catch (e) {} }
      await sleep(40);

      /* ================= D. 守护减伤 / 可击杀提示 / 破誓穿透 / 关键词 tooltip ================= */
      b.startBattleFormation(['warden', 'duskblade'], 12346); await sleep(120);
      s = b.getState();
      s.enemies[1].hp = 5; s.enemies[1].block = 0;
      b.setState({ enemies: s.enemies, energy: 10, hand: [{ uid: 'T-zs', id: 'zhanshou', upgraded: false }], drawPile: [], discardPile: [] });
      await sleep(30);
      b.selectTarget('e1'); await sleep(20);
      selectHandCard(); await sleep(30);
      pv = b.getPreview();
      var arrow1 = document.querySelector('.actor.enemy[data-uid="e1"] .target-arrow');
      ok('v2.2 守护预演：斩卫 7 伤经守护 -25% 向下取整 = 5（v3.1 平衡 8→7）；e1 5 血 → lethal，箭头显示「▼ 目标 · 击杀」，actor/面板加 lethal-preview',
        !!pv && pv.targetUid === 'e1' && pv.per === 5 && pv.total === 5 && pv.guardRed === 0.25 && pv.lethal === true &&
        pv.lethalUids.indexOf('e1') >= 0 && !!arrow1 && arrow1.textContent.indexOf('击杀') >= 0 &&
        document.querySelector('.actor.enemy[data-uid="e1"]').classList.contains('lethal-preview') &&
        document.querySelector('.enemy-panel-item[data-uid="e1"]').classList.contains('lethal-preview'),
        JSON.stringify(pv) + '|arrow=' + (arrow1 && arrow1.textContent));
      var gchip = document.querySelector('.enemy-panel-item[data-uid="e0"] .chip.guard');
      if (gchip) gchip.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, clientX: 12, clientY: 12 }));
      await sleep(20);
      var tipTxt = $('tipBox').textContent;
      if (gchip) gchip.dispatchEvent(new PointerEvent('pointerout', { bubbles: true, clientX: 12, clientY: 12, relatedTarget: document.body }));
      await sleep(20);
      ok('v2.2 tooltip：悬停守护 chip 弹出说明（含守护/减伤），移出后关闭',
        !!gchip && $('tipBox').classList.contains('show') === false && tipTxt.indexOf('守护') >= 0 && tipTxt.length > 4,
        'tip=' + tipTxt);
      b.selectTarget('e0'); await sleep(30);
      pv = b.getPreview();
      ok('v2.2 守护自身免疫：切到护卫 e0（铁誓护卫）→ 斩卫原伤 7（v3.1 平衡 8→7）、无守护减伤、无 lethal',
        !!pv && pv.targetUid === 'e0' && pv.per === 7 && pv.guardRed === 0 && pv.lethal === false && pv.lethalUids.length === 0,
        JSON.stringify(pv));
      // 断誓斩：破誓 +3 并无视守护减伤
      b.selectTarget('e1'); await sleep(20);
      s = b.getState(); s.enemies[1].hp = 10; b.setState({ enemies: s.enemies, hand: [{ uid: 'T-ds', id: 'duanshi', upgraded: false }] }); await sleep(30);
      selectHandCard(); await sleep(30);
      pv = b.getPreview();
      ok('v2.2 破誓预演：断誓斩对受守护的 e1 = 7+3=10 且穿透守护（guardRed=0），10 血恰好 lethal',
        !!pv && pv.cardId === '断誓斩' && pv.per === 10 && pv.guardRed === 0 && pv.lethal === true && pv.lethalUids.indexOf('e1') >= 0,
        JSON.stringify(pv));
      await b.playCard(0); await sleep(120);
      s = b.getState();
      ok('v2.2 破誓结算：断誓斩击杀 e1（10 血→0），e0 存活未结束战斗，击杀统计 kills=1',
        s.enemies[1].hp === 0 && s.enemies[0].hp > 0 && s.over === false && s.stats && s.stats.kills === 1 &&
        document.querySelector('.actor.enemy[data-uid="e1"]').classList.contains('dead'),
        JSON.stringify({ e0: s.enemies[0].hp, e1: s.enemies[1].hp, over: s.over, stats: s.stats }));

      /* ================= E. 破甲重刺：先碎甲再造成伤害 ================= */
      b.startBattleFormation(['warden', 'duskblade'], 12346); await sleep(120);
      s = b.getState(); s.enemies[0].block = 6; s.enemies[0].hp = 40;
      b.setState({ enemies: s.enemies, energy: 10, hand: [{ uid: 'T-py', id: 'poying', upgraded: false }], drawPile: [], discardPile: [] });
      await sleep(30); b.selectTarget('e0'); selectHandCard(); await sleep(20);
      await b.playCard(0); await sleep(100);
      s = b.getState();
      ok('v2.2 破甲：破甲重刺先削减 4 点护甲（v3.1 平衡 6→4），再造成 6 点伤害（余 2 甲吸收，40→36，护甲 0，能量 9）',
        s.enemies[0].block === 0 && s.enemies[0].hp === 36 && s.energy === 9,
        JSON.stringify({ block: s.enemies[0].block, hp: s.enemies[0].hp, energy: s.energy }));

      /* ================= F. 荆棘反伤预演与结算 ================= */
      b.startBattleFormation(['warden', 'duskblade'], 12346); await sleep(120);
      s = b.getState();
      s.player.hp = 999; s.player.maxHp = 999; s.player.block = 0;
      s.enemies[1].hp = 30; s.enemies[1].block = 0; s.enemies[1].status.thorns = 2;
      b.setState({ player: s.player, enemies: s.enemies, energy: 10, hand: [{ uid: 'T-zh', id: 'zhanhun', upgraded: false }], drawPile: [], discardPile: [] });
      await sleep(30); b.selectTarget('e1'); selectHandCard(); await sleep(30);
      pv = b.getPreview();
      var arrow2 = document.querySelector('.actor.enemy[data-uid="e1"] .target-arrow');
      ok('v2.2 荆棘预演：斩魂 6 经守护→4；荆棘 2 层 reflect=2，thorns-preview 标记 e1，箭头含「荆棘」',
        !!pv && pv.per === 4 && pv.reflect === 2 && pv.thorns === 2 && pv.lethal === false &&
        pv.thornsUids.indexOf('e1') >= 0 && !!arrow2 && arrow2.textContent.indexOf('荆棘') >= 0 &&
        document.querySelector('.actor.enemy[data-uid="e1"]').classList.contains('thorns-preview') &&
        document.querySelector('.enemy-panel-item[data-uid="e1"]').classList.contains('thorns-preview'),
        JSON.stringify(pv) + '|arrow=' + (arrow2 && arrow2.textContent));
      await b.playCard(0); await sleep(100);
      s = b.getState();
      ok('v2.2 荆棘结算：e1 30→26，玩家受反伤 999→997', s.enemies[1].hp === 26 && s.player.hp === 997,
        JSON.stringify({ e1: s.enemies[1].hp, pHp: s.player.hp }));

      /* ================= G. 换位：转刃攻击后切换目标并抽牌 ================= */
      b.startBattleFormation(['warden', 'duskblade'], 12346); await sleep(120);
      s = b.getState();
      b.setState({ energy: 5, hand: [{ uid: 'T-qh', id: 'qiehuan', upgraded: false }], drawPile: [{ uid: 'D-1', id: 'zhanhun', upgraded: false }], discardPile: [] });
      await sleep(30); b.selectTarget('e0'); selectHandCard(); await sleep(20);
      await b.playCard(0); await sleep(120);
      s = b.getState();
      ok('v2.2 换位：转刃 6 伤对 e0（40→34）后目标切到 e1，并抽 1 张牌（手牌 1、抽牌堆 0、能量 4）',
        s.enemies[0].hp === 34 && s.targetUid === 'e1' && s.hand.length === 1 && s.hand[0].id === 'zhanhun' && s.drawPile.length === 0 && s.energy === 4,
        JSON.stringify({ e0: s.enemies[0].hp, target: s.targetUid, hand: s.hand.map(function (c) { return c.id; }), draw: s.drawPile.length, energy: s.energy }));

      /* ================= H. 斩卫：击杀守护护卫回 1 能 + 抽 1 ================= */
      b.startBattleFormation(['warden', 'duskblade'], 12346); await sleep(120);
      s = b.getState(); s.enemies[0].hp = 7; s.enemies[0].block = 0;   // v3.1 斩卫 7 伤恰好击杀
      var e1MaxH = s.enemies[1].maxHp, e1Hp0 = s.enemies[1].hp;
      b.setState({ enemies: s.enemies, energy: 3, hand: [{ uid: 'T-zs2', id: 'zhanshou', upgraded: false }], drawPile: [{ uid: 'D-2', id: 'zhanhun', upgraded: false }], discardPile: [] });
      await sleep(30); b.selectTarget('e0'); selectHandCard(); await sleep(20);
      await b.playCard(0); await sleep(140);
      s = b.getState();
      ok('v2.2 斩卫：击杀护卫 e0 → 回 1 能量（3-1+1=3），v3.1 不再附赠抽牌（手牌 0 / 抽牌堆仍 1），guardKills=1、e1 未受伤',
        s.enemies[0].hp === 0 && s.energy === 3 && s.hand.length === 0 && s.drawPile.length === 1 &&
        s.stats && s.stats.guardKills === 1 && s.enemies[1].hp === e1Hp0 && s.enemies[1].hp === e1MaxH && s.over === false,
        JSON.stringify({ e0: s.enemies[0].hp, e1: s.enemies[1].hp + '/' + e1MaxH, energy: s.energy, hand: s.hand.map(function (c) { return c.id; }), over: s.over, stats: s.stats }));

      /* ================= I. 连携：同系首次攻击 +2 与链式电弧 ================= */
      b.startBattleFormation(['warden', 'duskblade'], 12346); await sleep(120);
      b.setAnim('full'); await sleep(20);
      s = b.getState();
      s.player.hp = 999; s.player.maxHp = 999; s.player.block = 0;
      s.enemies[0].intent = { type: 'attack', value: 5, name: '铁誓盾击' };
      s.enemies[1].intent = { type: 'attack', value: 5, name: '暮刃回斩' };
      b.setState({ player: s.player, enemies: s.enemies, turn: 'player', over: false, energy: 3, hand: [] });
      await sleep(20);
      var et = b.endTurn();
      var maxChain = await poll(function () { return qa('#fxSvg .fx-chain').length; }, 30, 24);
      await et; await sleep(20);
      s = b.getState();
      ok('v2.2 连携：同系（誓约）首次攻击 +2 → 铁誓护卫 7 + 暮刃刺客 5 = 12，玩家 999→987；敌方回合出现链式电弧 fx-chain',
        s.player.hp === 987 && maxChain >= 1 && s.enemies.every(function (e) { return !!e.intent; }),
        JSON.stringify({ pHp: s.player.hp, maxChain: maxChain }));
      await sleep(720);
      ok('v2.2 连携：电弧在 560ms 生命周期后自行清理（fx-chain=0）', qa('#fxSvg .fx-chain').length === 0, 'left=' + qa('#fxSvg .fx-chain').length);
      b.setAnim('off'); await sleep(20);

      /* ================= J. 召唤：唤刃生成暮刃刺客 + 裂隙特效 ================= */
      b.startBattleFormation(['cryptpriest', 'warden'], 12346); await sleep(120);
      b.setAnim('full'); await sleep(20);
      s = b.getState();
      s.player.hp = 999; s.player.maxHp = 999; s.player.block = 0;
      s.enemies[0].intent = { type: 'summon', value: 1, name: '唤刃', summonId: 'duskblade', maxMinions: 2, hpMult: 0.5, atkBonus: 0, encFloor: 0 };
      s.enemies[1].intent = { type: 'block', value: 1, name: '结阵' };
      b.setState({ player: s.player, enemies: s.enemies, turn: 'player', over: false, energy: 3, hand: [] });
      await sleep(20);
      var et2 = b.endTurn();
      var maxRift = 0;
      for (var i2 = 0; i2 < 40; i2++) {
        await sleep(30);
        var rn = qa('.v22-rift').length; if (rn > maxRift) maxRift = rn;
        if (b.getState().enemies.length > 2 && maxRift > 0) break;
      }
      await et2; await sleep(30);
      s = b.getState();
      ok('v2.2 召唤：墓誓祭司「唤刃」追加暮刃刺客（uid=s1 / isMinion / summonedBy=e0 / 半血 29）并出现 v22-rift 裂隙特效',
        s.enemies.length === 3 && s.enemies[2].id === 'duskblade' && s.enemies[2].uid === 's1' && s.enemies[2].isMinion === true &&
        s.enemies[2].summonedBy === 'e0' && s.enemies[2].maxHp === 29 && maxRift >= 1 &&
        document.querySelector('.actor.enemy.is-minion') !== null && qa('#enemyPanel .enemy-panel-item').length === 3,
        JSON.stringify({ enemies: s.enemies.map(function (e) { return e.uid + ':' + e.id + ':' + e.hp + '/' + e.maxHp + ':' + e.isMinion; }), maxRift: maxRift }));
      b.setAnim('off'); await sleep(20);

      /* ================= K. 分叉光束 + 4 敌范围结算（守护减伤区分） ================= */
      b.startBattleFormation(['warden', 'duskblade', 'warden', 'hound'], 12346); await sleep(140);
      b.setAnim('full'); await sleep(20);
      s = b.getState();
      s.player.hp = 999; s.player.maxHp = 999;
      s.enemies.forEach(function (e) { e.hp = 60; e.block = 0; });
      b.setState({ player: s.player, enemies: s.enemies, energy: 5, hand: [{ uid: 'AOE4', id: 'huixuan', upgraded: false }], drawPile: [], discardPile: [] });
      await sleep(40);
      selectHandCard(); await sleep(30);
      pv = b.getPreview();
      var et3 = b.playCard(0);
      /* v3.5 起范围牌由专属 AOE 特效（回旋斩 = sx-aoe-whirl 360° 回旋刀光）接管，旧分叉光束 fx-branch 仅作降级兜底：两者取其一即可 */
      var maxBranch = await poll(function () { return qa('#fxSvg .fx-branch').length + qa('#projectileFxSvg .sx-aoe, #projectileFxSvg [data-skill-fx="aoe"]').length; }, 25, 20);
      await et3; await sleep(30);
      s = b.getState();
      ok('v2.2 范围牌分叉：回旋斩 5 伤对 4 敌——护卫 e0/e2 受 5（60→55），受守护的 e1/e3 受 floor(5×0.75)=3（60→57），出现范围专属特效（v3.5 AOE 回旋刀光 sx-aoe 或旧 fx-branch 兜底）',
        pv && pv.aoe === true && pv.aoeSelecting === true &&
        s.enemies[0].hp === 55 && s.enemies[1].hp === 57 && s.enemies[2].hp === 55 && s.enemies[3].hp === 57 &&
        maxBranch >= 1 && s.energy === 4,
        JSON.stringify({ hp: s.enemies.map(function (e) { return e.hp; }), maxBranch: maxBranch, energy: s.energy }));
      /* 特效时钟按 rAF 帧推进（单帧 dt 上限 64ms）：CI 慢 runner 低帧率时，真实时间 760ms 内动画寿命可能还没走完；
         e2e-v22 曾偶发 left=0/1。改为轮询等待清理（上限 4s），仍严格要求最终 0 残留，不放松断言本身。 */
      var fxLeft = function () { return qa('#fxSvg .fx-branch').length + qa('#projectileFxSvg .sx-aoe, #projectileFxSvg [data-skill-fx="aoe"]').length; };
      var fxWait = 0;
      while (fxLeft() > 0 && fxWait < 4000) { await sleep(50); fxWait += 50; }
      ok('v2.2 范围牌特效：生命周期结束后范围特效清空（fx-branch 与 sx-aoe 均无残留）',
        qa('#fxSvg .fx-branch').length === 0 && qa('#projectileFxSvg .sx-aoe, #projectileFxSvg [data-skill-fx="aoe"]').length === 0,
        'left=' + qa('#fxSvg .fx-branch').length + '/' + qa('#projectileFxSvg .sx-aoe').length + ' waitMs=' + fxWait);
      b.setAnim('off'); await sleep(20);

      /* ================= L. 关键词图鉴 ================= */
      b.closeMetaViews ? b.closeMetaViews() : null;
      b.openCodex('keywords'); await sleep(60);
      var gridTxt = $('codexGrid').textContent;
      ok('v2.2 图鉴：新增「关键词」页签（v3.0 共 5 项：守护 25% / 连携 +2 / 灼痕 / 余烬护盾 / 引爆）',
        $('codexView').classList.contains('show') && $('codexCount').textContent.indexOf('关键词') >= 0 &&
        $('codexCount').textContent.indexOf('5') >= 0 && gridTxt.indexOf('守护') >= 0 && gridTxt.indexOf('连携') >= 0 && gridTxt.indexOf('灼痕') >= 0 && gridTxt.indexOf('余烬护盾') >= 0 && gridTxt.indexOf('引爆') >= 0 &&
        !!document.querySelector('#codexTabs .codex-tab.on[data-tab="keywords"]'),
        $('codexCount').textContent + '|' + gridTxt.slice(0, 80));
      b.closeMetaViews ? b.closeMetaViews() : null;

      ok('v2.2 E2E：零运行期报错 / 零未捕获 Promise', errors.length === 0, errors.join(' | '));
    } catch (e) { errors.push(String(e && e.stack || e)); }
    finish();
  })();
})();
`;

function runHarness(browser, html, harness) {
  fs.writeFileSync(TMP, html.slice(0, html.lastIndexOf('</body>')) + '\n<pre id="e2e-out" style="display:none">PENDING</pre>\n<script>' + harness + '</script>\n' + html.slice(html.lastIndexOf('</body>')), 'utf8');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'card-e2e-v22-'));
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
  try { return JSON.parse(raw); } catch (e) { console.error('未拿到 v2.2 E2E 结果：' + raw.slice(0, 300)); process.exit(1); }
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
  console.log('\nE2E-V22: ' + pass + ' passed, ' + fail + ' failed, ' + results.length + ' total');
  process.exit(fail || errors.length ? 1 : 0);
}
main();
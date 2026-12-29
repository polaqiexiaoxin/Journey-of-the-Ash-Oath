/**
 * 卡牌战斗 · 无头浏览器端到端回归（v1.1：+ P2-5 遗物 / P2-6 商店与篝火 / P2-4 删牌与升级）
 * ---------------------------------------------------------------
 * 零依赖：只用 Node 内置模块 + 本机已装的 Chrome / Edge（无头模式）。
 * 做法：把 index.html 复制成临时文件 _e2e.html，在 </body> 前注入一段测试脚本，
 *       用 `chrome --headless=new --dump-dom --virtual-time-budget` 跑完整个流程，
 *       从 DOM 的 <pre id="e2e-out"> 里读出断言结果，删除临时文件后按退出码报告。
 *
 * 用法：node tests/e2e.js        （或 npm run test:e2e）
 * 可用环境变量 CHROME_PATH 指定浏览器可执行文件路径。
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'index.html');
const TMP_PAGE = path.join(ROOT, '_e2e.html');
const BUDGET_MS = 240000; /* v3.5：出牌改 await 四段式技能特效，虚拟时间消耗变大，预算 90s→240s */

/* ---------------- 找浏览器 ---------------- */
function findBrowser() {
  const env = process.env.CHROME_PATH;
  const candidates = [
    env,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser'
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

/* ---------------- 注入到页面里的测试脚本（ES5+async 写法，无模板字符串） ---------------- */
const HARNESS = `
(function () {
  var R = [], errors = [];
  function ok(name, pass, detail) {
    R.push({ name: name, pass: !!pass, detail: detail === undefined ? '' : String(detail) });
  }
  window.addEventListener('error', function (e) {
    errors.push('error: ' + (e.message || (e.target && e.target.src) || e.error));
  }, true);
  window.addEventListener('unhandledrejection', function (e) {
    errors.push('reject: ' + ((e.reason && e.reason.message) || e.reason));
  });
  var $ = function (id) { return document.getElementById(id); };
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var key = function (code) {
    document.dispatchEvent(new KeyboardEvent('keydown', { code: code, bubbles: true, cancelable: true }));
  };
  async function waitFor(fn, timeout) {
    var t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      try { if (fn()) return true; } catch (e) {}
      await sleep(20);
    }
    return false;
  }
  function patchUnit(unitName, patch) {
    var s = window.__battle.getState();
    var u = s[unitName];
    Object.keys(patch).forEach(function (k) { u[k] = patch[k]; });
    var p = {}; p[unitName] = u; window.__battle.setState(p);
  }
  // v3.1 #24：第 3 层精英前无破甲 / 破誓时弹出「石缝里的旧誓」保底赠牌事件；旧流程测试选临时牌并继续
  async function clearEliteGift() {
    await sleep(30);
    var ev = window.__battle.getEvent && window.__battle.getEvent();
    if ($('event').classList.contains('show') && ev && ev.id === 'elite_oath_gift') {
      var opt = document.querySelector('#eventOpts .event-opt[data-opt="temp_poying"]');
      if (opt) opt.click();
      await sleep(20);
      if ($('eventContinue') && !$('eventContinue').hidden) $('eventContinue').click();
      await sleep(80);
    }
  }
  function finish(fatal) {
    if (window.__e2eDone) return;
    window.__e2eDone = true;
    var pre = $('e2e-out');
    if (!pre) return;
    pre.textContent = JSON.stringify({ results: R, errors: errors, fatal: fatal || null })
      .replace(/</g, '\\\\u003c').replace(/>/g, '\\\\u003e').replace(/&/g, '\\\\u0026');
  }
  setTimeout(function () { errors.push('watchdog timeout'); finish('watchdog'); }, 225000);

  (async function () {
    try {
      var b = window.__battle;
      await sleep(80);

      /* ---------- T0 v1.0 起始：最佳记录清空（localStorage 干净） ---------- */
      var titleShownAtBoot = $('titleScreen').classList.contains('show');
      ok('v1.3 无存档启动先显示标题界面', titleShownAtBoot && b.getTitle().open, $('titleScreen').className);
      var recInit = b.resetRecords();
      ok('最佳记录初始为空（runs 0 / wins 0 / bestTurns null）',
        recInit.version === 1 && recInit.runs === 0 && recInit.wins === 0 && recInit.bestTurns === null && recInit.bestDmg === 0 && recInit.bestHit === 0, JSON.stringify(recInit));
      // v1.3：旧用例走调试钩子 startRun(seed, asc) 直接进入起点战斗（等价标题开局后点击起点节点）
      b.startRun(12345);
      await sleep(30);

      /* ---------- T1 初始：新一局第 1 战 · 狂乱骨犬（P1-1 / P2-1） ---------- */
      var s = b.getState();
      ok('初始 玩家 88/88（v3.4 调平后骑士 88）', s.player.hp === 88 && s.player.maxHp === 88, s.player.hp);
      ok('第 1 战敌人 狂乱骨犬 60/60（id=hound）', s.enemy.id === 'hound' && s.enemy.name === '狂乱骨犬' && s.enemy.hp === 60 && s.enemy.maxHp === 60, s.enemy.name + ' ' + s.enemy.hp);
      ok('初始 能量 3/3', s.energy === 3 && s.maxEnergy === 3, s.energy);
      ok('初始 手牌 4 / 抽牌堆 20 / 弃牌 0', s.hand.length === 4 && s.drawPile.length === 20 && s.discardPile.length === 0,
        s.hand.length + '/' + s.drawPile.length + '/' + s.discardPile.length);
      ok('初始 意图 撕咬 14', s.intent && s.intent.type === 'attack' && s.intent.value === 14 && s.intent.name === '撕咬', JSON.stringify(s.intent));
      ok('初始 统计 turns=1 dmg=0 max=0', s.stats.turns === 1 && s.stats.dmgDealt === 0 && s.stats.maxHit === 0, JSON.stringify(s.stats));
      ok('敌方面板文本 60/60 且带 狂乱骨犬', $('enemyPanel').innerHTML.indexOf('60/60') >= 0 && $('enemyPanel').innerHTML.indexOf('狂乱骨犬') >= 0);
      ok('敌人立绘切到 hound.png', $('enemyActor').querySelector('img').getAttribute('src') === 'assets/enemies/hound.png' && $('enemyActor').getAttribute('data-enemy') === 'hound',
        $('enemyActor').querySelector('img').getAttribute('src'));
      ok('Run HUD：第 1/7 层 · 狂乱骨犬 · 牌组 24', $('runHud').textContent.indexOf('1/7') >= 0 && $('runHud').textContent.indexOf('狂乱骨犬') >= 0 && $('runHud').textContent.indexOf('牌组 24') >= 0, $('runHud').textContent);
      ok('Run HUD 进度菱形 7 颗且第 1 颗点亮', document.querySelectorAll('#runHud .run-pip').length === 7 && document.querySelectorAll('#runHud .run-pip.on').length === 1);
      ok('Run HUD 药水栏 3 个空位', document.querySelectorAll('#runHud .run-potion.empty').length === 3 && document.querySelectorAll('#runHud .run-potion[data-potion-idx]').length === 0);
      var run0 = b.getRun();
      ok('Run 初始：seed 12345 / floor 0 / hp 88 / deck 24 / battlesWon 0',
        run0.seed === 12345 && run0.floor === 0 && run0.hp === 88 && run0.maxHp === 88 && run0.deck.length === 24 && run0.battlesWon === 0,
        JSON.stringify({ seed: run0.seed, floor: run0.floor, hp: run0.hp, deck: run0.deck.length }));
      ok('Run 初始金币 0 / 遗物为空 / HUD 显示金币 0', run0.gold === 0 && run0.relics.length === 0 && $('runHud').textContent.indexOf('◆ 0') >= 0,
        'gold=' + run0.gold + ' relics=' + run0.relics.length + ' hud=' + $('runHud').textContent);
      var mix = b.getAudio();
      ok('音轨默认 0.9/0.8/0.55 且无 duck/phase2/tension',
        mix.sfxVol === 0.9 && mix.bgmVol === 0.8 && mix.ambVol === 0.55 && !mix.ducked && !mix.phase2 && !mix.tension, JSON.stringify(mix));
      var en = b.getEnemies();
      ok('敌人数据表 19 名（v2.2 + v3.0 第三幕 6 名新敌 + 剧情精英 veil_bound）',
        Object.keys(en).join(',') === 'hound,guard,molge,shade,wraith,cultist,priestess,veil,veil_bound,eclipse,duskblade,warden,cryptpriest,tidehusk,oathwing,namescribe,tidepriest,oathshade,noctking' &&
        en.hound.maxHp === 60 && en.guard.maxHp === 80 && en.guard.passive.thorns === 1 && en.molge.maxHp === 168 &&
        en.shade.maxHp === 88 && !!en.shade.intent.pool &&
        en.wraith.maxHp === 66 && en.cultist.maxHp === 68 && en.priestess.maxHp === 100 && en.veil.maxHp === 190 &&
        !!en.eclipse.intent.pool && en.eclipse.maxHp === 205 && en.eclipse.phase2.strength === 3 && en.eclipse.phase2.thorns === 1 &&
        en.veil_bound.maxHp === 124 && en.veil_bound.tier === '精英' &&
        en.warden.maxHp === 40 && en.warden.passive.guard.reduction === 0.25 && en.duskblade.maxHp === 58 && en.cryptpriest.maxHp === 108 && en.cryptpriest.tier === '精英',
        Object.keys(en).join(','));
      ok('卡牌数据 53 张（v2.2 5 张 + v3.0 第三幕 16 张）', Object.keys(b.getCards()).length === 53 &&
        b.getCards().huixuan.aoe === true && b.getCards().duanshi.pierceGuard === true && b.getCards().poying.sunder === 4 &&
        b.getCards().zhanshou.slayGuard.energy === 1 && b.getCards().qiehuan.swapAfter === true, Object.keys(b.getCards()).length);

      /* ---------- T2 开场标题卡 + 图形资产 ---------- */
      var introTitle = $('introTitle');
      ok('开场标题卡含 烬誓骑士 与 狂乱骨犬', !!introTitle && introTitle.textContent.indexOf('烬誓骑士') >= 0 && introTitle.textContent.indexOf('狂乱骨犬') >= 0, introTitle && introTitle.textContent);
      ok('开场副标题 第 1 / 7 层', $('introSub').textContent.indexOf('第 1 / 7 层') >= 0, $('introSub').textContent);
      ok('开场标题卡已触发入场 .show', $('intro').classList.contains('show'), $('intro').className);
      var dims = [];
      var ids = Object.keys(window.BattleRules.CARDS);
      for (var i = 0; i < ids.length; i++) {
        var im = new Image();
        await new Promise(function (res) {
          var t = setTimeout(res, 1500);
          im.onload = function () { clearTimeout(t); res(); };
          im.onerror = function () { clearTimeout(t); res(); };
          im.src = 'assets/cards/' + ids[i] + '.webp';
        });
        dims.push(ids[i] + ':' + im.naturalWidth + 'x' + im.naturalHeight);
      }
      ok('卡图 53 张（37 张旧卡 + 16 张 v3.0 新卡，统一 768x768）', dims.length === 53 &&
        dims.filter(function (d) { return d.slice(-7) === '768x768'; }).length === 53, dims.length + ' 张');
      var eimgs = [];
      var epaths = ['assets/enemies/hound.png', 'assets/enemies/guard.png', 'assets/demon.png',
        'assets/enemies/wraith.png', 'assets/enemies/cultist.png', 'assets/enemies/priestess.png', 'assets/enemies/veil.png', 'assets/enemies/eclipse.png',
        'assets/enemies/warden.png', 'assets/enemies/duskblade.png', 'assets/enemies/cryptpriest.png'];
      for (var ei = 0; ei < epaths.length; ei++) {
        var eim = new Image();
        await new Promise(function (res) {
          var t = setTimeout(res, 1500);
          eim.onload = function () { clearTimeout(t); res(); };
          eim.onerror = function () { clearTimeout(t); res(); };
          eim.src = epaths[ei];
        });
        eimgs.push(eim.naturalWidth + 'x' + eim.naturalHeight);
      }
      ok('敌人立绘 11 张可加载（含 v2.2 铁誓护卫 / 暮刃刺客 / 墓誓祭司）', eimgs.length === 11 && eimgs.every(function (d) { return d.length > 3 && d.indexOf('0x') !== 0; }), eimgs.join(' '));
      var card0 = document.querySelector('#handArea .card');
      ok('卡框金线角花伪元素生效', !!card0 && getComputedStyle(card0, '::before').backgroundImage.indexOf('data:image/svg') >= 0);
      ok('卡图流光伪元素存在（v3.3 手牌战斗界面改由 .art::after 绘流光层，::before 关闭）', !!card0 && (getComputedStyle(card0.querySelector('.art'), '::after').content !== 'none' || getComputedStyle(card0.querySelector('.art'), '::before').content !== 'none'));

      /* ---------- T3 点击选牌 -> 伤害预览 -> 点敌人出牌 ---------- */
      b.setState({ hand: [{ uid: 't1', id: 'zhanhun' }, { uid: 't2', id: 'heiyao' }], energy: 3, drawPile: [], discardPile: [] });
      b.select(0);
      ok('点击选牌：选中斩魂 t1', b.getSelected() === 't1', b.getSelected());
      ok('选牌后手牌高亮 .selected', !!document.querySelector('#handArea .card.selected'));
      var pv = $('dmgPreview');
      ok('伤害预览：预计伤害 6', pv.classList.contains('show') && pv.textContent.indexOf('预计伤害') >= 0 && pv.querySelector('.dp-v').textContent === '6', pv.textContent);
      ok('选牌提示：点击敌人打出', $('selectTip').classList.contains('show') && $('selectTip').textContent === '点击敌人打出', $('selectTip').textContent);
      var er = $('enemyActor').getBoundingClientRect();
      $('enemyActor').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: er.left + er.width / 2, clientY: er.top + er.height / 2 }));
      var done = await waitFor(function () { var q = b.getState(); return q.enemy.hp === 54 && q.hand.length === 1 && q.energy === 2 && q.discardPile.length === 1; }, 4000);
      s = b.getState();
      ok('点敌人打出斩魂：敌 60->54 / 能量 2 / 手牌 1', done, 'hp=' + s.enemy.hp + ' energy=' + s.energy + ' hand=' + s.hand.length);
      ok('出牌后统计 6/6', s.stats.dmgDealt === 6 && s.stats.maxHit === 6, JSON.stringify(s.stats));
      ok('斩魂进弃牌堆且取消选中', s.discardPile.length === 1 && b.getSelected() === null && !pv.classList.contains('show'), 'discard=' + s.discardPile.length);

      /* ---------- T4 快捷键 1 选技能牌 -> 点舞台出牌 ---------- */
      key('Digit1');
      ok('Digit1 选中黑曜壁垒并提示点击舞台', b.getSelected() === 't2' && $('selectTip').textContent === '点击舞台打出', b.getSelected() + ' / ' + $('selectTip').textContent);
      var stg = $('stage').getBoundingClientRect();
      $('stage').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: stg.left + stg.width / 2, clientY: stg.top + stg.height / 2 }));
      done = await waitFor(function () { var q = b.getState(); return q.player.block === 8 && q.hand.length === 0 && q.energy === 1 && q.discardPile.length === 2; }, 4000);
      s = b.getState();
      ok('点舞台打出黑曜壁垒：护甲 8（壁垒 7 + 骑士被动开局 1）/ 能量 1 / 手牌 0', done, 'block=' + s.player.block + ' energy=' + s.energy + ' hand=' + s.hand.length);
      ok('技能牌不计入伤害统计', s.stats.dmgDealt === 6 && s.stats.maxHit === 6, JSON.stringify(s.stats));
      ok('出牌后无选中残留', b.getSelected() === null && !document.querySelector('#handArea .card.selected') && !$('selectTip').classList.contains('show'));

      /* ---------- T4b 牌组一览（v1.0 P2-4：HUD 按钮 / D 键 / Esc / 遮罩点击） ---------- */
      var deckBtn = $('runDeckBtn');
      ok('HUD 牌组按钮为可点击 button（pointer-events:auto）', !!deckBtn && deckBtn.tagName === 'BUTTON' && getComputedStyle(deckBtn).pointerEvents === 'auto',
        deckBtn && getComputedStyle(deckBtn).pointerEvents);
      deckBtn.click();
      await sleep(20);
      ok('点牌组按钮打开：24 张 .deck-card + 计数含 共 24 张 / 攻击 / 技能',
        b.isDeckOpen() === true && $('deckView').classList.contains('show') &&
        document.querySelectorAll('#deckGrid .card.deck-card').length === 24 &&
        $('deckCount').textContent.indexOf('共 24 张') >= 0 && $('deckCount').textContent.indexOf('攻击') >= 0 && $('deckCount').textContent.indexOf('技能') >= 0,
        $('deckCount').textContent);
      var deckIds = Array.prototype.map.call(document.querySelectorAll('#deckGrid .card.deck-card'), function (e) { return e.dataset.cardId; });
      var deckCosts = deckIds.map(function (id) { return b.getCards()[id] ? b.getCards()[id].cost : -1; });
      ok('牌组按费用升序排列且全部有卡图', deckIds.length === 24 && deckCosts.every(function (v, i) { return i === 0 || deckCosts[i - 1] <= v; }) &&
        document.querySelectorAll('#deckGrid .card.deck-card img').length === 24, deckCosts.join(','));
      key('KeyD');
      ok('KeyD 关闭牌组一览', b.isDeckOpen() === false && !$('deckView').classList.contains('show'));
      key('KeyD');
      ok('KeyD 再次打开牌组一览', b.isDeckOpen() === true && $('deckView').classList.contains('show'));
      key('Space');
      await sleep(120);
      var duringDeck = b.getState();
      ok('牌组打开时空格不结束回合', duringDeck.turn === 'player' && b.isDeckOpen() === true && duringDeck.stats.turns === 1, 'turn=' + duringDeck.turn + ' turns=' + duringDeck.stats.turns);
      key('Escape');
      ok('Esc 关闭牌组一览', b.isDeckOpen() === false && !$('deckView').classList.contains('show'));
      $('runDeckBtn').click(); await sleep(10);
      $('deckClose').click();
      ok('关闭按钮 #deckClose 可关闭牌组', b.isDeckOpen() === false && !$('deckView').classList.contains('show'));
      $('runDeckBtn').click(); await sleep(10);
      $('deckView').dispatchEvent(new MouseEvent('click', { bubbles: true }));
      ok('点牌组遮罩背景关闭牌组', b.isDeckOpen() === false);

      /* ---------- T5 键盘：1 / Esc / Tab / M ---------- */
      b.setSeed(12345); await sleep(30);
      s = b.getState();
      var uid1 = s.hand[0].uid;
      key('Digit1');
      ok('Digit1 选中第 1 张手牌', b.getSelected() === uid1, b.getSelected() + ' vs ' + uid1);
      key('Escape');
      ok('Esc 取消选牌', b.getSelected() === null);
      key('Digit9');
      ok('Digit9 越界无副作用', b.getSelected() === null);
      key('Tab');
      ok('Tab 不再切换数值组（Q4：正式 HUD 已剥离 A/B 组，预设保持 A，斩魂 6）', b.getPreset() === 'A' && b.getCards().zhanhun.dmg === 6 && $('presetBtn').hidden === true,
        b.getPreset() + ' dmg=' + b.getCards().zhanhun.dmg + ' hidden=' + $('presetBtn').hidden);
      b.setPreset('B'); await sleep(20);
      ok('调试钩子 setPreset("B") 仍可用：斩魂 10', b.getPreset() === 'B' && b.getCards().zhanhun.dmg === 10,
        b.getPreset() + ' dmg=' + b.getCards().zhanhun.dmg);
      b.setPreset('A'); await sleep(20);
      ok('调试钩子 setPreset("A") 复位：斩魂 6', b.getPreset() === 'A' && b.getCards().zhanhun.dmg === 6,
        b.getPreset() + ' dmg=' + b.getCards().zhanhun.dmg);
      key('KeyM');
      ok('M 静音：图标变 muted 且 muted=true', b.getAudio().muted === true && $('soundBtn').classList.contains('muted'));
      key('KeyM');
      ok('M 取消静音并拉起 BGM', b.getAudio().muted === false && !$('soundBtn').classList.contains('muted') && b.getAudio().running === true, JSON.stringify(b.getAudio()));

      /* ---------- T6 空格结束回合：狂乱骨犬完整一回合 ---------- */
      b.setSeed(12345); await sleep(30);
      var seen = { ducked: false };
      var mon = setInterval(function () { try { if (b.getAudio().ducked) seen.ducked = true; } catch (e) {} }, 15);
      key('Space');
      done = await waitFor(function () { var q = b.getState(); return q.turn === 'player' && q.turnNo === 1; }, 9000);
      clearInterval(mon);
      s = b.getState();
      ok('空格结束回合 -> 回到玩家回合 turnNo=1', done, 'turn=' + s.turn + ' turnNo=' + s.turnNo);
      ok('骨犬撕咬 14：开局护甲 1 挡 1，玩家 88->75', s.player.hp === 75, s.player.hp);
      ok('新回合 能量 3 / 手牌 5 / 抽牌 15 / 弃牌 4', s.energy === 3 && s.hand.length === 5 && s.drawPile.length === 15 && s.discardPile.length === 4,
        s.energy + '/' + s.hand.length + '/' + s.drawPile.length + '/' + s.discardPile.length);
      ok('下一意图 撕咬 18', s.intent.type === 'attack' && s.intent.value === 18 && s.intent.name === '撕咬', JSON.stringify(s.intent));
      ok('意图徽章同步 18 撕咬', $('intentBadge').querySelector('.num').textContent === '18' && $('intentBadge').querySelector('.mname').textContent === '撕咬');
      ok('回合统计 turns=2', s.stats.turns === 2, JSON.stringify(s.stats));
      ok('敌方回合 BGM 曾进入 duck', seen.ducked === true);
      ok('回到玩家回合解除 duck/phase2/tension', b.getAudio().ducked === false && b.getAudio().phase2 === false && b.getAudio().tension === false, JSON.stringify(b.getAudio()));

      /* ---------- T7 二阶段与低血层触发 ---------- */
      b.setSeed(12345); await sleep(20);
      patchUnit('enemy', { hp: 30 });
      ok('骨犬半血 30/60 触发 phase2', b.getAudio().phase2 === true, JSON.stringify(b.getAudio()));
      patchUnit('player', { hp: 15 });
      ok('玩家 15/78 触发低血心跳 tension', b.getAudio().tension === true && $('lowhp').classList.contains('on'));
      ok('phase2 保持 true', b.getAudio().phase2 === true);

      /* ---------- T8 新卡机制：灼烧 / 灼烧结算 ---------- */
      b.startRun(12345); await sleep(20);
      patchUnit('enemy', { hp: 50 });
      b.setState({ hand: [{ uid: 'c1', id: 'yuhuo' }], energy: 3, drawPile: [], discardPile: [] });
      s = b.getState();
      ok('狱火烙印卡面描述：4 伤害 + 3 灼烧', (function () {
        var d = document.querySelector('#handArea .card .desc').textContent;
        return d.indexOf('4') >= 0 && d.indexOf('灼烧') >= 0 && d.indexOf('3') >= 0;
      })(), document.querySelector('#handArea .card .desc').textContent);
      await b.playCard(0);
      s = b.getState();
      ok('狱火烙印：敌 50->46，灼烧 3 层，能量 2', s.enemy.hp === 46 && s.enemy.status.burn === 3 && s.energy === 2, JSON.stringify({ hp: s.enemy.hp, burn: s.enemy.status.burn, en: s.energy }));
      ok('敌方状态栏出现 灼烧 3 chip', !!document.querySelector('#enemyPanel .chip.burn') && $('enemyPanel').textContent.indexOf('灼烧 3') >= 0);
      var tipEv = new MouseEvent('pointerover', { bubbles: true, clientX: 200, clientY: 200 });
      document.querySelector('#enemyPanel .chip.burn').dispatchEvent(tipEv);
      ok('灼烧 chip 悬停说明：无视护甲', $('tipBox').classList.contains('show') && $('tipBox').textContent.indexOf('无视护甲') >= 0, $('tipBox').textContent);
      document.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
      await b.endTurn();
      s = b.getState();
      ok('回合结束灼烧结算：46->43，层数 3->2，无视护甲', s.enemy.hp === 43 && s.enemy.status.burn === 2, 'hp=' + s.enemy.hp + ' burn=' + s.enemy.status.burn);
      ok('骨犬撕咬后玩家 75/88', s.player.hp === 75, s.player.hp);

      /* ---------- T9 新卡机制：吸血 / 消耗 ---------- */
      b.startRun(12345); await sleep(20);
      patchUnit('enemy', { hp: 50 });
      patchUnit('player', { hp: 50 });
      b.setState({ hand: [{ uid: 'c2', id: 'xueyin' }], energy: 3, drawPile: [], discardPile: [] });
      await b.playCard(0);
      s = b.getState();
      ok('血饮之刃：敌 50->45，玩家 50->53（吸血 50% 回复 3）', s.enemy.hp === 45 && s.player.hp === 53, 'enemy=' + s.enemy.hp + ' player=' + s.player.hp);

      b.startRun(12345); await sleep(20);
      patchUnit('enemy', { hp: 50 });
      b.setState({ hand: [{ uid: 'c3', id: 'pofu' }], energy: 3, drawPile: [], discardPile: [] });
      s = b.getState();
      ok('破釜沉舟卡面含 消耗', document.querySelector('#handArea .card .desc').textContent.indexOf('消耗') >= 0, document.querySelector('#handArea .card .desc').textContent);
      await b.playCard(0);
      s = b.getState();
      ok('破釜沉舟：敌 50->40，消耗后不进弃牌堆', s.enemy.hp === 40 && s.hand.length === 0 && s.discardPile.length === 0 && s.energy === 2,
        'hp=' + s.enemy.hp + ' discard=' + s.discardPile.length + ' energy=' + s.energy);

      /* ---------- T10 新卡机制：荆棘 / 蓄力 ---------- */
      b.startRun(12345); await sleep(20);
      b.setState({ hand: [{ uid: 'c4', id: 'jingji' }], energy: 3, drawPile: [], discardPile: [] });
      await b.playCard(0);
      s = b.getState();
      ok('荆棘甲胄：护甲 6（5 + 开局 1）/ 荆棘 1', s.player.block === 6 && s.player.status.thorns === 1, JSON.stringify({ block: s.player.block, thorns: s.player.status.thorns }));
      ok('玩家状态栏出现 荆棘 1 chip', !!document.querySelector('#playerPanel .chip.thorns') && $('playerPanel').textContent.indexOf('荆棘 1') >= 0);
      await b.endTurn();
      s = b.getState();
      ok('骨犬撕咬 14：护甲挡 6，玩家 88->80；荆棘反弹 1：骨犬 60->59', s.player.hp === 80 && s.enemy.hp === 59, 'player=' + s.player.hp + ' enemy=' + s.enemy.hp);
      ok('新回合护甲清零，荆棘保留 1', s.player.block === 0 && s.player.status.thorns === 1, JSON.stringify({ block: s.player.block, thorns: s.player.status.thorns }));

      b.startRun(12345); await sleep(20);
      b.setState({ hand: [{ uid: 'c5', id: 'xushi' }, { uid: 'c6', id: 'zhanhun' }], energy: 3, drawPile: [], discardPile: [] });
      await b.playCard(0);
      s = b.getState();
      ok('蓄势待发：0 费 / 能量 3 / 蓄力 1 层', s.energy === 3 && s.player.status.charge === 1 && s.hand.length === 1, JSON.stringify({ en: s.energy, charge: s.player.status.charge, hand: s.hand.length }));
      ok('玩家状态栏出现 蓄力 1 chip', !!document.querySelector('#playerPanel .chip.charge') && $('playerPanel').textContent.indexOf('蓄力 1') >= 0);
      b.select(0);
      ok('蓄力下斩魂预览翻倍为 12', $('dmgPreview').querySelector('.dp-v').textContent === '12', $('dmgPreview').textContent);
      b.clearSelect();
      await b.playCard(0);
      s = b.getState();
      ok('斩魂打出 12 伤害：骨犬 60->48，蓄力消耗为 0', s.enemy.hp === 48 && s.player.status.charge === 0 && s.stats.dmgDealt === 12 && s.stats.maxHit === 12,
        'hp=' + s.enemy.hp + ' charge=' + s.player.status.charge + ' stats=' + JSON.stringify(s.stats));

      /* ---------- T10b 半血狂怒（v1.0 P1-3：数据驱动二阶段） ---------- */
      b.startRun(12345); await sleep(20);
      s = b.getState();
      ok('开战 enemy.phase2=false / 撕咬 base 14', s.enemy.phase2 === false && s.intent.value === 14 && s.intent.base === 14, JSON.stringify({ p2: s.enemy.phase2, intent: s.intent }));
      patchUnit('enemy', { hp: 34 });
      b.setState({ hand: [{ uid: 'p1', id: 'zhanhun' }], energy: 3, drawPile: [], discardPile: [] });
      await b.playCard(0);
      s = b.getState();
      ok('骨犬 34->28 跨半血：phase2=true / 力量 +3', s.enemy.hp === 28 && s.enemy.phase2 === true && s.enemy.status.strength === 3,
        JSON.stringify({ hp: s.enemy.hp, p2: s.enemy.phase2, str: s.enemy.status.strength }));
      ok('狂怒后当前撕咬意图 14->17（base 保持 14）', s.intent.value === 17 && s.intent.base === 14 && s.intent.name === '撕咬', JSON.stringify(s.intent));
      ok('意图徽章显示 17', $('intentBadge').querySelector('.num').textContent === '17', $('intentBadge').textContent);
      ok('敌方面板 .chip.enrage + .panel.enraged + 狂怒横幅 .show', !!document.querySelector('#enemyPanel .chip.enrage') &&
        $('enemyPanel').classList.contains('enraged') && $('enrageBanner').classList.contains('show') &&
        $('enrageBanner').textContent.indexOf('狂怒') >= 0 && $('enrageBanner').textContent.indexOf('力量') >= 0, $('enrageBanner').textContent);
      document.querySelector('#enemyPanel .chip.enrage').dispatchEvent(new MouseEvent('pointerover', { bubbles: true, clientX: 200, clientY: 200 }));
      ok('狂怒 chip 悬停说明含 半血狂怒', $('tipBox').classList.contains('show') && $('tipBox').textContent.indexOf('半血狂怒') >= 0, $('tipBox').textContent);
      document.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
      await b.endTurn();
      s = b.getState();
      ok('狂怒后撕咬 17：开局护甲 1 挡 1，玩家 88->72；下一意图 18+3=21', s.player.hp === 72 && s.intent.value === 21 && s.intent.base === 18,
        'hp=' + s.player.hp + ' intent=' + JSON.stringify(s.intent));

      /* 幽铠守卫：铁壁狂怒（荆棘 +2 / 力量 +2；当前 80 HP / 基础荆棘 1） */
      b.startRun(12345); await sleep(20);
      b.jumpTo(1); await sleep(30);
      patchUnit('enemy', { hp: 45 });
      b.setState({ hand: [{ uid: 'p2', id: 'zhanhun' }], energy: 3, drawPile: [], discardPile: [] });
      await b.playCard(0);
      s = b.getState();
      ok('幽铠守卫 45->39 跨半血：荆棘 1->3 / 力量 +2 / phase2',
        s.enemy.hp === 39 && s.enemy.phase2 === true && s.enemy.status.thorns === 3 && s.enemy.status.strength === 2,
        JSON.stringify({ hp: s.enemy.hp, th: s.enemy.status.thorns, str: s.enemy.status.strength }));
      ok('铁壁狂怒荆棘当次生效：玩家反伤 3 点（开局护甲 1 挡 1）88->86', s.player.hp === 86, s.player.hp);
      ok('护甲意图不受力量影响：仍为 护甲 10', s.intent.type === 'block' && s.intent.value === 10 && s.intent.name === '护甲', JSON.stringify(s.intent));
      ok('守卫狂怒横幅：铁壁狂怒 / 荆棘 +2', $('enrageBanner').textContent.indexOf('铁壁狂怒') >= 0 && $('enrageBanner').textContent.indexOf('荆棘 +2') >= 0, $('enrageBanner').textContent);
      await b.endTurn();
      s = b.getState();
      ok('守卫下一意图 劈砍 11+2=13', s.intent.name === '劈砍' && s.intent.value === 13 && s.intent.base === 11, JSON.stringify(s.intent));

      /* 骸骨魔王：魔王狂怒（力量 +2，重击 18->20）且幂等；当前 168 HP / 首击 18 */
      b.startRun(12345); await sleep(20);
      b.jumpTo(2); await sleep(30);
      patchUnit('enemy', { hp: 89 });
      b.setState({ hand: [{ uid: 'p3', id: 'zhanhun' }], energy: 3, drawPile: [], discardPile: [] });
      await b.playCard(0);
      s = b.getState();
      ok('骸骨魔王 89->83 跨半血：力量 +2 / 重击 18->20 / 徽章 20',
        s.enemy.hp === 83 && s.enemy.phase2 === true && s.enemy.status.strength === 2 &&
        s.intent.value === 20 && s.intent.base === 18 && $('intentBadge').querySelector('.num').textContent === '20',
        JSON.stringify({ hp: s.enemy.hp, str: s.enemy.status.strength, intent: s.intent }));
      ok('魔王狂怒横幅：魔王狂怒 / 2 层力量', $('enrageBanner').textContent.indexOf('魔王狂怒') >= 0 && $('enrageBanner').textContent.indexOf('2 层力量') >= 0, $('enrageBanner').textContent);
      b.setState({ hand: [{ uid: 'p4', id: 'zhanhun' }], energy: 3, drawPile: [], discardPile: [] });
      await b.playCard(0);
      s = b.getState();
      ok('狂怒幂等：再受伤力量仍为 2（不重复叠加）', s.enemy.hp === 77 && s.enemy.status.strength === 2, 'hp=' + s.enemy.hp + ' str=' + s.enemy.status.strength);

      /* 灼烧烧到半血：endTurn 末尾 tickUnitBurn 后触发，下回合意图同步 21 */
      b.startRun(12345); await sleep(20);
      var burnEnemy = b.getState().enemy;
      burnEnemy.hp = 33; burnEnemy.status.burn = 3;
      b.setState({ enemy: burnEnemy });
      await b.endTurn();
      s = b.getState();
      ok('灼烧 33->30 触发狂怒：当回合吃狂怒撕咬 17（开局护甲 1 挡 1）88->72，下回合意图 18+3=21',
        s.enemy.hp === 30 && s.enemy.phase2 === true && s.enemy.status.strength === 3 && s.player.hp === 72 && s.intent.value === 21 && s.intent.base === 18,
        JSON.stringify({ hp: s.enemy.hp, p2: s.enemy.phase2, player: s.player.hp, intent: s.intent }));

      /* 玩家荆棘反伤打进半血：enemyAct 荆棘反弹后触发 */
      b.startRun(12345); await sleep(20);
      var thEnemy = b.getState().enemy;
      thEnemy.hp = 32;
      var thPlayer = b.getState().player;
      thPlayer.status.thorns = 2;
      b.setState({ enemy: thEnemy, player: thPlayer });
      await b.endTurn();
      s = b.getState();
      ok('玩家荆棘反伤 32->30 触发狂怒：先挨首击撕咬 14（开局护甲 1 挡 1）88->75，反伤触发狂怒后下回合意图 21',
        s.enemy.hp === 30 && s.enemy.phase2 === true && s.enemy.status.strength === 3 && s.player.hp === 75 && s.intent.value === 21 && s.intent.base === 18,
        JSON.stringify({ hp: s.enemy.hp, p2: s.enemy.phase2, player: s.player.hp, str: s.enemy.status.strength, intent: s.intent }));

      /* ---------- T11 数据驱动敌人切换：幽铠守卫 / 骸骨魔王 ---------- */
      b.startRun(12345); await sleep(20);
      b.jumpTo(1); await sleep(30);
      s = b.getState();
      ok('第 2 战 幽铠守卫 80/80 · 初始荆棘 1 · 首意图 护甲 10',
        s.enemy.id === 'guard' && s.enemy.name === '幽铠守卫' && s.enemy.hp === 80 && s.enemy.status.thorns === 1 && s.intent.type === 'block' && s.intent.value === 10 && s.intent.name === '护甲',
        s.enemy.name + ' ' + s.enemy.hp + ' ' + JSON.stringify(s.intent));
      ok('幽铠守卫立绘 guard.png + 状态栏荆棘 chip', $('enemyActor').querySelector('img').getAttribute('src') === 'assets/enemies/guard.png' && !!document.querySelector('#enemyPanel .chip.thorns'));
      ok('HUD 第 2/7 层 · 幽铠守卫（jumpTo 调试路径）', $('runHud').textContent.indexOf('2/7') >= 0 && $('runHud').textContent.indexOf('幽铠守卫') >= 0, $('runHud').textContent);
      b.setState({ hand: [{ uid: 'g1', id: 'zhanhun' }], energy: 3, drawPile: [], discardPile: [] });
      await b.playCard(0);
      s = b.getState();
      ok('斩魂打幽铠守卫：敌 80->74，被荆棘反弹 1 由开局护甲 1 挡下：玩家 88->88', s.enemy.hp === 74 && s.player.hp === 88, 'enemy=' + s.enemy.hp + ' player=' + s.player.hp);

      b.startRun(12345); await sleep(20);
      b.jumpTo(2); await sleep(30);
      s = b.getState();
      ok('第 3 战 骸骨魔王 168/168 · 首意图 重击 18',
        s.enemy.id === 'molge' && s.enemy.name === '骸骨魔王·莫尔葛' && s.enemy.hp === 168 && s.intent.type === 'attack' && s.intent.value === 18 && s.intent.name === '重击',
        s.enemy.name + ' ' + JSON.stringify(s.intent));
      ok('骸骨魔王立绘 demon.png · HUD 第 3/7 层', $('enemyActor').querySelector('img').getAttribute('src') === 'assets/demon.png' && $('runHud').textContent.indexOf('3/7') >= 0 && $('runHud').textContent.indexOf('骸骨魔王') >= 0, $('runHud').textContent);

      /* ---------- T12 三选一奖励（P2-3）→ 分支地图（v1.3 P3-1）→ 商店 → 战斗 → 篝火 → 首领（P2-1） ---------- */
      b.startRun(12345); await sleep(20);
      patchUnit('enemy', { hp: 5 });
      patchUnit('player', { hp: 60 });
      b.setState({ hand: [{ uid: 'k1', id: 'zhanhun' }], energy: 3, drawPile: [], discardPile: [] });
      await b.playCard(0);
      var gotReward = await waitFor(function () { return b.getRewards() && b.getRewards().length === 3 && $('reward').classList.contains('show'); }, 4000);
      var opts = b.getRewards() || [];
      var newPool = Object.keys(window.BattleRules.CARDS).slice(11);
      ok('击败骨犬后弹出三选一奖励（不直接结算）', gotReward && $('reward').classList.contains('show') && !$('result').classList.contains('show'), 'over=' + b.getState().over);
      ok('奖励 3 张互不相同且均为新卡', opts.length === 3 && new Set(opts).size === 3 && opts.every(function (id) { return newPool.indexOf(id) >= 0; }), opts.join(','));
      ok('奖励界面渲染 3 张卡', document.querySelectorAll('#rewardCards .card.reward-pick').length === 3 && document.querySelector('#rewardCards .card.reward-pick img').getAttribute('src') === 'assets/cards/' + opts[0] + '.webp');
      ok('奖励副标题：休整回复 +13（60→73/88，12 基础 + 骑士胜利 +1）', $('rewardSub').textContent.indexOf('休整回复 +13') >= 0 && $('rewardSub').textContent.indexOf('73/88') >= 0, $('rewardSub').textContent);
      ok('普通战奖励无遗物/药水提示（种子 12345 首战不掉药水）', $('rewardExtra').innerHTML === '', $('rewardExtra').innerHTML);
      var runR = b.getRun();
      ok('奖励时刻整局快照：floor 0 / hp 73 / battlesWon 1 / 统计 1·6·6 / 牌组 24 / 金币 +35',
        runR.floor === 0 && runR.hp === 73 && runR.battlesWon === 1 && runR.stats.turns === 1 && runR.stats.dmgDealt === 6 && runR.stats.maxHit === 6 && runR.deck.length === 24 && runR.gold === 35 && runR.relics.length === 0,
        JSON.stringify({ floor: runR.floor, hp: runR.hp, stats: runR.stats, deck: runR.deck.length, gold: runR.gold }));
      var pickId = opts[0];
      document.querySelector('#rewardCards .card.reward-pick').click();
      await sleep(40);
      ok('奖励 v3.2：首次点击仅选中卡牌（高亮 + 已选标记），不立即入组；确认按钮随之激活',
        $('reward').classList.contains('show') && document.querySelector('#rewardCards .card.reward-pick.v32-selected') === document.querySelector('#rewardCards .card.reward-pick') &&
        $('rewardConfirm') && !$('rewardConfirm').disabled && b.getRun().deck.length === 24 && b.getRewards() !== null,
        'deck=' + b.getRun().deck.length + ' selected=' + (document.querySelector('#rewardCards .card.reward-pick.v32-selected') ? 'yes' : 'no') + ' confirm=' + ($('rewardConfirm') ? $('rewardConfirm').textContent : 'missing'));
      document.querySelector('#rewardConfirm').click();
      await sleep(40);
      s = b.getState();
      var run1 = b.getRun();
      ok('选牌后：奖励关闭、牌组 24->25 且含所选卡，打开分支地图而非直接开战',
        b.getRewards() === null && !$('reward').classList.contains('show') && $('mapView').classList.contains('show') && b.getRoute().routeOpen === true &&
        run1.deck.length === 25 && run1.deck[24].id === pickId && run1.floor === 0 && run1.gold === 35 && s.turn === 'over' && run1.mapPos === 'r0c1' && run1.mapPath.join(',') === 'r0c1',
        'deck=' + run1.deck.length + ' pick=' + pickId + ' mapOpen=' + b.getRoute().routeOpen + ' mapPath=' + run1.mapPath.join(','));
      var mapNow = b.getMap();
      ok('地图第 1 层完成：7 层 17 节点、仅第 1 层 3 个节点（商店/篝火/奇遇）可达',
        mapNow.map.rows.length === 7 && document.querySelectorAll('#mapView .map-node').length === 17 &&
        document.querySelectorAll('#mapView .map-node.avail').length === 3 && mapNow.reachable.map(function (id) { return b.getMapNode(id).kind; }).sort().join(',') === 'camp,event,shop' &&
        document.querySelectorAll('#mapView .map-node.done').length === 1 && document.querySelectorAll('#mapView .map-edge.done, #mapView .map-edge.avail').length >= 1 &&
        $('mapSub').textContent.indexOf('第 1 / 7 层') >= 0 && $('mapSub').textContent.indexOf('金币 35') >= 0,
        mapNow.reachable.join(',') + ' | ' + $('mapSub').textContent);
      ok('地图节点带图标与名称：起点战斗 ⚔ 已通过，第 1 层含 ◆ 商店 / 🔥 篝火 / ✦ 奇遇',
        document.querySelector('#mapView .map-node[data-node="r0c1"]').textContent.indexOf('⚔') >= 0 &&
        document.querySelector('#mapView .map-node[data-kind="shop"].avail').textContent.indexOf('◆') >= 0 &&
        document.querySelector('#mapView .map-node[data-kind="camp"].avail').textContent.indexOf('🔥') >= 0 &&
        document.querySelector('#mapView .map-node[data-kind="event"].avail').textContent.indexOf('✦') >= 0);
      document.querySelector('#mapView .map-node[data-kind="shop"].avail').click();
      await sleep(30);
      var shop0 = b.getShop();
      ok('地图选商店：弹层打开、地图关闭、3 张卡 + 1 件遗物 + 删牌服务',
        $('shop').classList.contains('show') && $('mapView').classList.contains('show') === false && !!shop0 &&
        shop0.cards.length === 3 && shop0.cards.every(function (o) { return o.sold === false && o.price === window.BattleRules.SHOP_PRICES.card[o.rarity]; }) &&
        !!shop0.relic && shop0.relic.price === 55 && shop0.removePrice === 25 && shop0.removed === false && b.getRun().floor === 1 && b.getRun().mapPos === 'r1c0',
        JSON.stringify(shop0 && { cards: shop0.cards, relic: shop0.relic }));
      ok('商店界面渲染：金币 35 / 3 个卡位 / 遗物名 / 删牌按钮 25 金',
        document.querySelectorAll('#shopCards .shop-offer').length === 3 && $('shopGold').textContent.indexOf('35') >= 0 &&
        $('shopRelic').textContent.indexOf(window.BattleRules.RELICS[shop0.relic.id].name) >= 0 && $('shopRemoveBtn').textContent.indexOf('25 金') >= 0,
        $('shopGold').textContent + ' | ' + $('shopRelic').textContent);
      $('shopLeave').click();
      await sleep(40);
      ok('离开商店：回到地图（第 1 层已通过），第 2 层可达 2 个战斗节点（1.2 倍骨犬）',
        $('mapView').classList.contains('show') && b.getMap().mapPath.join(',') === 'r0c1,r1c0' && b.getMap().reachable.length === 2 &&
        b.getMap().reachable.every(function (id) { return b.getMapNode(id).kind === 'battle'; }) && b.getRun().floor === 1,
        'reach=' + b.getMap().reachable.join(',') + ' floor=' + b.getRun().floor);
      document.querySelector('#mapView .map-node[data-kind="battle"].avail').click();
      await sleep(40);
      s = b.getState();
      run1 = b.getRun();
      ok('地图选战斗：进入第 2 层狂乱骨犬 72/72（1.2 倍）/ 玩家 73/88 继承（开局护甲 1）/ 手牌 4 / 抽牌堆 21 / 金币保留 35',
        run1.floor === 2 && s.enemy.id === 'hound' && s.enemy.hp === 72 && s.enemy.maxHp === 72 && s.intentCfg.attack.join(',') === '14,18,22' &&
        s.player.hp === 73 && s.player.maxHp === 88 && s.hand.length === 4 && s.drawPile.length === 21 && s.energy === 3 && s.player.block === 1 && run1.gold === 35 && run1.mapPos === 'r2c0',
        'floor=' + run1.floor + ' enemy=' + s.enemy.name + ' hp=' + s.enemy.hp + '/' + s.player.hp + ' draw=' + s.drawPile.length);
      ok('第 2 层 HUD：3/7 · 狂乱骨犬 · 牌组 25 + 标题卡含 第 3 / 7 层',
        $('runHud').textContent.indexOf('3/7') >= 0 && $('runHud').textContent.indexOf('牌组 25') >= 0 && $('introTitle').textContent.indexOf('狂乱骨犬') >= 0 && $('introSub').textContent.indexOf('第 3 / 7 层') >= 0,
        $('runHud').textContent + ' | ' + $('introSub').textContent);
      ok('整局统计跨战斗保留（1 回合 / 6 伤害 / 6 最高）', run1.stats.turns === 1 && run1.stats.dmgDealt === 6 && run1.stats.maxHit === 6, JSON.stringify(run1.stats));
      b.openDeck(); await sleep(10);
      ok('第 2 层牌组一览 25 张（含奖励所选新卡）', b.isDeckOpen() === true && document.querySelectorAll('#deckGrid .card.deck-card').length === 25 &&
        $('deckCount').textContent.indexOf('共 25 张') >= 0, $('deckCount').textContent);
      b.closeDeck();
      ok('closeDeck 接口关闭牌组且清 .show', b.isDeckOpen() === false && !$('deckView').classList.contains('show'));

      /* 第 2 层普通战斗胜利：金币 +35 / 休整 +12 / 无药水掉落 → 跳过奖励 → 地图 → 篝火休息 → 地图 → 第 4 层战斗 → 篝火 → 首领 */
      patchUnit('enemy', { hp: 5 });
      patchUnit('player', { hp: 40 });
      b.setState({ hand: [{ uid: 'k2', id: 'juesha' }], energy: 3, drawPile: [], discardPile: [] });
      await b.playCard(0);
      var gotReward2 = await waitFor(function () { return b.getRewards() && b.getRewards().length === 3 && $('reward').classList.contains('show'); }, 4000);
      ok('第 2 层战斗胜利再次弹出三选一', gotReward2);
      var runR2 = b.getRun();
      ok('普通战斗胜利：金币 35->70 / 无遗物 / 保底 1 瓶药水 / hp 40→53（休整 +13）/ battlesWon 2',
        runR2.gold === 70 && runR2.relics.length === 0 && runR2.potions.length === 1 && runR2.hp === 53 && runR2.battlesWon === 2,
        JSON.stringify({ gold: runR2.gold, relics: runR2.relics, potions: runR2.potions, hp: runR2.hp }));
      ok('奖励页无额外提示；副标题 +13（53/88）；3 张奖励卡',
        $('rewardExtra').innerHTML === '' && $('rewardSub').textContent.indexOf('休整回复 +13') >= 0 && $('rewardSub').textContent.indexOf('53/88') >= 0 &&
        document.querySelectorAll('#rewardCards .card.reward-pick').length === 3,
        $('rewardExtra').textContent + ' | ' + $('rewardSub').textContent);
      $('rewardSkip').click();
      await sleep(40);
      ok('跳过奖励回到地图：第 2 层已通过，第 3 层可达 篝火 / 战斗',
        $('mapView').classList.contains('show') && b.getMap().mapPath.join(',') === 'r0c1,r1c0,r2c0' && b.getRun().floor === 2 && b.getRun().deck.length === 25,
        'path=' + b.getMap().mapPath.join(',') + ' reach=' + b.getMap().reachable.join(','));
      document.querySelector('#mapView .map-node[data-kind="camp"].avail').click(); await sleep(30);
      ok('地图选篝火：弹层生命 53/88 / 休息 22（25% 最大生命）',
        $('camp').classList.contains('show') && $('campSub').textContent.indexOf('53/88') >= 0 && $('campRestDesc').textContent.indexOf('回复 22 点生命') >= 0, $('campRestDesc').textContent);
      $('campRest').click(); await sleep(20);
      ok('篝火休息：53->75 / 显示继续前进', b.getRun().hp === 75 && $('campContinue').hidden === false, 'hp=' + b.getRun().hp);
      $('campContinue').click(); await sleep(40);
      ok('篝火继续 → 回地图（第 3 层通过），第 4 层可达 2 个战斗节点（1.45 倍 +1 攻击骨犬 87）',
        $('mapView').classList.contains('show') && b.getMap().mapPath.join(',') === 'r0c1,r1c0,r2c0,r3c0' && b.getMap().reachable.length === 2 && b.getRun().floor === 3,
        'reach=' + b.getMap().reachable.join(','));
      document.querySelector('#mapView .map-node[data-kind="battle"].avail').click(); await sleep(40);
      s = b.getState();
      ok('第 4 层战斗：狂乱骨犬 87/87（1.45 倍 + 攻击 +1 → [15,19,23]）/ 玩家 75/88 继承 / 手牌 4 / 抽牌堆 21 / 金币 70',
        s.enemy.id === 'hound' && s.enemy.hp === 87 && s.intentCfg.attack.join(',') === '15,19,23' && s.player.hp === 75 && s.hand.length === 4 && s.drawPile.length === 21 && b.getRun().gold === 70 && b.getRun().floor === 4,
        JSON.stringify({ ehp: s.enemy.hp, atk: s.intentCfg.attack, php: s.player.hp }));
      ok('第 4 层 HUD：5/7 · 狂乱骨犬 · 牌组 25',
        $('runHud').textContent.indexOf('5/7') >= 0 && $('runHud').textContent.indexOf('狂乱骨犬') >= 0 && $('runHud').textContent.indexOf('牌组 25') >= 0, $('runHud').textContent);
      patchUnit('enemy', { hp: 5 });
      patchUnit('player', { hp: 40 });
      b.setState({ hand: [{ uid: 'k4', id: 'zhanhun' }], energy: 3, drawPile: [], discardPile: [] });
      await b.playCard(0);
      var gotReward4 = await waitFor(function () { return b.getRewards() && b.getRewards().length === 3 && $('reward').classList.contains('show'); }, 4000);
      ok('第 4 层战斗胜利：金币 70->105 / hp 40→53 / battlesWon 3 / 奖励 3 张',
        gotReward4 && b.getRun().gold === 105 && b.getRun().hp === 53 && b.getRun().battlesWon === 3 && document.querySelectorAll('#rewardCards .card.reward-pick').length === 3,
        JSON.stringify({ gold: b.getRun().gold, hp: b.getRun().hp, won: b.getRun().battlesWon }));
      $('rewardSkip').click(); await sleep(40);
      document.querySelector('#mapView .map-node[data-kind="camp"].avail').click(); await sleep(30);
      $('campRest').click(); await sleep(20);
      $('campContinue').click(); await sleep(40);
      ok('第 5 层篝火休整 53→75 → 回地图：首领节点可达',
        b.getRun().hp === 75 && $('mapView').classList.contains('show') && b.getMap().reachable.length === 1 && b.getMap().reachable[0] === 'r6c1' && b.getMap().reachable.length === 1 && document.querySelector('#mapView .map-node[data-kind="boss"].avail'),
        'reach=' + b.getMap().reachable.join(',') + ' hp=' + b.getRun().hp);
      document.querySelector('#mapView .map-node[data-kind="boss"].avail').click(); await sleep(40);
      s = b.getState();
      ok('进入首领战 骸骨魔王 168/168：玩家 75/88 / 手牌 4 / 抽牌堆 21 / 意图 重击 18 / 金币 105',
        s.enemy.id === 'molge' && s.enemy.hp === 168 && s.player.hp === 75 && s.hand.length === 4 && s.drawPile.length === 21 && s.intent.value === 18 && s.intent.name === '重击' && s.energy === 3 && b.getRun().floor === 6,
        'enemy=' + s.enemy.name + ' hp=' + s.player.hp + ' hand=' + s.hand.length + ' draw=' + s.drawPile.length);
      ok('首领战 HUD：7/7 · 骸骨魔王 · 牌组 25 · 金币 105',
        $('runHud').textContent.indexOf('7/7') >= 0 && $('runHud').textContent.indexOf('骸骨魔王') >= 0 &&
        $('runHud').textContent.indexOf('牌组 25') >= 0 && $('runHud').textContent.indexOf('105') >= 0, $('runHud').textContent);

      /* ---------- T13 第一幕首领 → 幕间奖励 → 第二幕地图 → 第二幕战斗 → 最终首领 → 整局结算（v1.6） ---------- */
      patchUnit('enemy', { hp: 5 });
      b.setState({ hand: [{ uid: 'k3', id: 'zhanhun' }], energy: 3, drawPile: [], discardPile: [] });
      await b.playCard(0);
      var gotActReward = await waitFor(function () { return b.getRewards() && b.getRewards().length === 3 && $('reward').classList.contains('show'); }, 4000);
      s = b.getState();
      ok('击败第一幕首领：战斗结束但不直接结算，弹出幕间三选一奖励', s.over === true && s.turn === 'over' && gotActReward && $('reward').classList.contains('show') && !$('result').classList.contains('show'),
        'over=' + s.over + ' reward=' + $('reward').classList.contains('show') + ' result=' + $('result').classList.contains('show'));
      var runA0 = b.getRun();
      ok('幕间奖励：金币 105→175 / 生命 75→88（休整 +13 + 幕间 20% 封顶）/ battlesWon 4 / 统计 4·36·18',
        runA0.gold === 175 && runA0.hp === 88 && runA0.battlesWon === 4 && runA0.stats.turns === 4 && runA0.stats.dmgDealt === 36 && runA0.stats.maxHit === 18 && runA0.deck.length === 25,
        JSON.stringify({ gold: runA0.gold, hp: runA0.hp, won: runA0.battlesWon, stats: runA0.stats }));
      ok('幕间奖励文案：休整回复 +13 生命（88/88 封顶）+ 幕间晋升 第二幕·永夜王庭（额外回复 18 = 88×20%）',
        $('rewardSub').textContent.indexOf('休整回复 +13') >= 0 && $('rewardSub').textContent.indexOf('88/88') >= 0 &&
        $('rewardExtra').textContent.indexOf('幕间晋升') >= 0 && $('rewardExtra').textContent.indexOf('第二幕·永夜王庭') >= 0 && $('rewardExtra').textContent.indexOf('回复 18 生命') >= 0,
        $('rewardSub').textContent + ' | ' + $('rewardExtra').textContent);
      $('rewardSkip').click();
      await sleep(50);
      var runA1 = b.getRun();
      var mapA = b.getMap();
      ok('领幕间奖励 → 晋级第二幕：chapter 2 / floor 0 / 地图重开 / 第 2 / 3 幕 · 第 1 / 7 层 · 17 节点仅起点可达',
        runA1.chapter === 2 && runA1.floor === 0 && runA1.mapPos === null && runA1.mapPath.length === 0 && $('mapView').classList.contains('show') &&
        mapA.map.chapter === 2 && mapA.reachable.length === 1 && mapA.reachable[0] === 'r0c1' && document.querySelectorAll('#mapView .map-node').length === 17 &&
        $('mapSub').textContent.indexOf('第 2 / 3 幕') >= 0 && $('mapSub').textContent.indexOf('第 1 / 7 层') >= 0 && $('mapSub').textContent.indexOf('永夜王庭') >= 0,
        'chapter=' + runA1.chapter + ' path=' + runA1.mapPath.join(',') + ' sub=' + $('mapSub').textContent);
      ok('第二幕地图模板：第 1 行单战斗 / 第 2 行 战斗·篝火·奇遇 / 第 3 行 战斗·精英·商店 / 第 5 行 精英·双战斗',
        mapA.map.rows[0].map(function (n) { return n.kind; }).join(',') === 'battle' &&
        mapA.map.rows[1].map(function (n) { return n.kind; }).sort().join(',') === 'battle,camp,event' &&
        mapA.map.rows[2].map(function (n) { return n.kind; }).sort().join(',') === 'battle,elite,shop' &&
        mapA.map.rows[4].map(function (n) { return n.kind; }).sort().join(',') === 'battle,battle,elite',
        mapA.map.rows.map(function (r) { return r.map(function (n) { return n.kind; }).join('/'); }).join(' | '));
      document.querySelector('#mapView .map-node[data-kind="battle"].avail').click();
      await sleep(40);
      s = b.getState();
      ok('第二幕起点战：余烬祭司 75/75（68×1.1）/ 玩家 88/88 / 手牌 4 / 金币 175',
        s.enemy.id === 'cultist' && s.enemy.name === '余烬祭司' && s.enemy.hp === 75 && s.enemy.maxHp === 75 && s.player.hp === 88 && s.hand.length === 4 && b.getRun().gold === 175,
        JSON.stringify({ id: s.enemy.id, hp: s.enemy.hp, php: s.player.hp }));
      ok('第二幕 HUD 第 2/3 幕 · 1/7 层 · 余烬祭司 · 牌组 25；入场副标题 第 2 / 3 幕 · 第 1 / 7 层',
        $('runHud').textContent.indexOf('2/3') >= 0 && $('runHud').textContent.indexOf('1/7') >= 0 && $('runHud').textContent.indexOf('余烬祭司') >= 0 && $('runHud').textContent.indexOf('牌组 25') >= 0 &&
        $('introSub').textContent.indexOf('第 2 / 3 幕') >= 0 && $('introSub').textContent.indexOf('第 1 / 7 层') >= 0 && $('enemyActor').querySelector('img').getAttribute('src') === 'assets/enemies/cultist.png',
        $('runHud').textContent + ' | ' + $('introSub').textContent);
      patchUnit('enemy', { hp: 5 });
      patchUnit('player', { hp: 70 });
      b.setState({ hand: [{ uid: 'a1', id: 'zhanhun' }], energy: 3, drawPile: [], discardPile: [] });
      await b.playCard(0);
      var gotRewardA2 = await waitFor(function () { return b.getRewards() && b.getRewards().length === 3 && $('reward').classList.contains('show'); }, 4000);
      ok('第二幕普通战胜利：金币 175→210 / 生命 70→83（休整 +13）/ battlesWon 5 / 三选一奖励',
        gotRewardA2 && b.getRun().gold === 210 && b.getRun().hp === 83 && b.getRun().battlesWon === 5 && document.querySelectorAll('#rewardCards .card.reward-pick').length === 3,
        JSON.stringify({ gold: b.getRun().gold, hp: b.getRun().hp, won: b.getRun().battlesWon }));
      $('rewardSkip').click();
      await sleep(40);
      ok('第二幕第 1 层通过后回地图：已走 r0c1、可达第 2 行 3 个节点（floor 停在已完成的第 1 行）',
        $('mapView').classList.contains('show') && b.getMap().mapPath.join(',') === 'r0c1' && b.getMap().reachable.length === 3 && b.getRun().floor === 0,
        'path=' + b.getMap().mapPath.join(',') + ' reach=' + b.getMap().reachable.join(','));
      var act2BossId = b.getMap().map.bossId;
      b.jumpToMapNode(act2BossId);
      await sleep(40);
      s = b.getState();
      ok('进入第二幕最终首领：蚀日魔君·阿撒兹 205/205 / 意图池 18,21,24,27 / 立绘 eclipse.png / HUD 2/3 幕 · 7/7 层',
        s.enemy.id === 'eclipse' && s.enemy.name === '蚀日魔君·阿撒兹' && s.enemy.hp === 205 && s.intentCfg.attack.join(',') === '18,21,24,27' && ['蚀日斩', '黑曜帷幕', '日蚀诅咒'].indexOf(s.intent.name) >= 0 &&
        $('enemyActor').querySelector('img').getAttribute('src') === 'assets/enemies/eclipse.png' && $('runHud').textContent.indexOf('7/7') >= 0 && $('runHud').textContent.indexOf('2/3') >= 0,
        s.enemy.name + ' hp=' + s.enemy.hp + ' intent=' + JSON.stringify(s.intent));
      patchUnit('enemy', { hp: 104 });
      b.setState({ hand: [{ uid: 'a2', id: 'zhanhun' }], energy: 3, drawPile: [], discardPile: [] });
      await b.playCard(0);
      s = b.getState();
      ok('蚀日魔君半血狂怒：力量 +3 / 荆棘 +1 / 当次荆棘反伤 1 被开局护甲挡下（玩家 83→83）',
        s.enemy.hp === 98 && s.enemy.phase2 === true && s.enemy.status.strength === 3 && s.enemy.status.thorns === 1 && s.player.hp === 83 && $('enrageBanner').textContent.indexOf('蚀日狂怒') >= 0,
        JSON.stringify({ hp: s.enemy.hp, str: s.enemy.status.strength, th: s.enemy.status.thorns, php: s.player.hp }));
      patchUnit('enemy', { hp: 5 });
      b.setState({ hand: [{ uid: 'a3', id: 'zhanhun' }], energy: 3, drawPile: [], discardPile: [] });
      await b.playCard(0);
      var gotAct2Clear = await waitFor(function () { return b.getRewards() && b.getRewards().length === 3 && $('reward').classList.contains('show'); }, 4000);
      s = b.getState();
      ok('击败第二幕首领：进入幕间奖励（v3.0 三幕不再直接整局结算）', s.over === true && s.turn === 'over' && gotAct2Clear && $('reward').classList.contains('show') && !$('result').classList.contains('show'),
        'over=' + s.over + ' reward=' + $('reward').classList.contains('show') + ' result=' + $('result').classList.contains('show'));
      $('rewardSkip').click(); await sleep(120);
      if ($('v30StoryView').classList.contains('show')) { $('v30StorySkip').click(); await sleep(120); }
      var runA2 = b.getRun();
      ok('领幕间奖励 → 晋级第三幕：chapter 3 / 第 3 / 3 幕 · 第 1 / 7 层 · 17 节点仅起点可达',
        runA2.chapter === 3 && runA2.floor === 0 && $('mapView').classList.contains('show') && b.getMap().map.chapter === 3 &&
        document.querySelectorAll('#mapView .map-node').length === 17 && $('mapSub').textContent.indexOf('第 3 / 3 幕') >= 0 && $('mapSub').textContent.indexOf('烬海彼岸') >= 0,
        'chapter=' + runA2.chapter + ' sub=' + $('mapSub').textContent);
      b.jumpToMapNode(b.getMap().map.bossId); await sleep(60);
      s = b.getState();
      ok('进入第三幕最终首领：无昼之王·奥瑞克 260/260 / HUD 3/3 幕 · 7/7 层',
        s.enemy.id === 'noctking' && s.enemy.hp === 260 && $('runHud').textContent.indexOf('3/3') >= 0 && $('runHud').textContent.indexOf('7/7') >= 0,
        s.enemy.id + ' hp=' + s.enemy.hp);
      patchUnit('enemy', { hp: 5 });
      b.setState({ hand: [{ uid: 'a4', id: 'zhanhun' }], energy: 3, drawPile: [], discardPile: [] });
      await b.playCard(0);
      await sleep(100);
      ok('击败无昼之王：先进入终局抉择浮层（尚未显示结算）', $('v30StoryView').classList.contains('show') && !$('result').classList.contains('show'));
      $('v30StorySkip').click(); await sleep(40);
      var endOpt = document.querySelector('#v30StoryChoice [data-v30-opt="rekindle"]');
      ok('终局抉择显示四个常规结局入口，可选择「重燃余烬」', !!endOpt);
      if (endOpt) endOpt.click();
      await sleep(140);
      if (window.V30Story && window.V30Story.forceClose) window.V30Story.forceClose();
      await sleep(80);
      s = b.getState();
      ok('选择结局后进入整局结算：胜利结果面板可见', s.over === true && b.getRewards() === null && $('result').classList.contains('show') && !$('reward').classList.contains('show'),
        'over=' + s.over + ' result=' + $('result').classList.contains('show'));
      ok('结算面板：胜利 / 含 无昼之王·奥瑞克 与 三幕征程完成 / 7 战全胜 · 牌组 25 张',
        $('resultTitle').textContent === '胜  利' && !$('resultCard').classList.contains('lose') && $('resultText').textContent.indexOf('无昼之王·奥瑞克') >= 0 &&
        $('resultText').textContent.indexOf('三幕征程完成') >= 0 && $('resultText').textContent.indexOf('7 战全胜') >= 0 && $('resultText').textContent.indexOf('牌组 25 张') >= 0,
        $('resultText').textContent);
      var items = Array.prototype.map.call(document.querySelectorAll('#resultStats .rs-item'), function (e) {
        return e.querySelector('b').textContent + '|' + e.querySelector('span').textContent;
      });
      ok('整局统计：7 回合数 / 60 造成伤害 / 18 最高单次',
        items.length === 3 && items[0] === '7|回合数' && items[1] === '60|造成伤害' && items[2] === '18|最高单次', items.join(' , '));
      var run3 = b.getRun();
      ok('整局快照：battlesWon 7 / stats 7·60·18 / chapter 3 / hp 88 / 牌组 25 / 金币 380 / 遗物 0 件',
        run3.battlesWon === 7 && run3.stats.turns === 7 && run3.stats.dmgDealt === 60 && run3.stats.maxHit === 18 && run3.chapter === 3 && run3.hp === 88 && run3.deck.length === 25 &&
        run3.gold === 380 && run3.relics.length === 0, JSON.stringify({ stats: run3.stats, gold: run3.gold, hp: run3.hp, relics: run3.relics }));
      ok('结算停止 BGM 并清 duck/phase2', b.getAudio().running === false && b.getAudio().phase2 === false && b.getAudio().ducked === false, JSON.stringify(b.getAudio()));
      ok('v1.2 P4-2：整局结算后清除未完成存档（cb.save.v1）', localStorage.getItem('cb.save.v1') === null, String(localStorage.getItem('cb.save.v1')));

      /* ---------- T13b 最佳记录（v1.0 P1-4：localStorage + 结算行） ---------- */
      var rec1 = b.getRecords();
      ok('首胜写入最佳记录：runs 1 / wins 1 / bestTurns 7 / bestDmg 60 / bestHit 18',
        rec1.version === 1 && rec1.runs === 1 && rec1.wins === 1 && rec1.bestTurns === 7 && rec1.bestDmg === 60 && rec1.bestHit === 18, JSON.stringify(rec1));
      var stored = null;
      try { stored = JSON.parse(localStorage.getItem('cb.records.v1')); } catch (e) {}
      ok('记录已持久化到 localStorage[cb.records.v1]', !!stored && stored.runs === 1 && stored.wins === 1 && stored.bestTurns === 7 && stored.bestDmg === 60 && stored.bestHit === 18, JSON.stringify(stored));
      var rr = $('resultRecords');
      ok('结算记录行：最佳纪录 / 7 回合 / 60 / 18 / 3 个新纪录徽标 / 1 胜 1 局',
        rr.textContent.indexOf('最佳纪录') >= 0 && rr.textContent.indexOf('7 回合') >= 0 && rr.textContent.indexOf('60') >= 0 && rr.textContent.indexOf('18') >= 0 &&
        rr.querySelectorAll('.nr').length === 3 && rr.textContent.indexOf('1 胜 / 1 局') >= 0, rr.textContent);
      ok('v1.6 R4 结算解锁成就：初尝胜果 / 誓约之剑 / 疾风征程 / 烬海终章，并在结算面板展示 + 分享码 CB1.9ix.k0',
        $('resultAch') && $('resultAch').textContent.indexOf('初尝胜果') >= 0 && $('resultAch').textContent.indexOf('誓约之剑') >= 0 && $('resultAch').textContent.indexOf('疾风征程') >= 0 &&
        $('resultAch').textContent.indexOf('烬海终章') >= 0 && $('resultShare') && $('resultShare').textContent.indexOf('CB1.9ix.k0') >= 0, $('resultExtra') && $('resultExtra').textContent);
      var storedAch = null, storedHist = null;
      try { storedAch = JSON.parse(localStorage.getItem('cb.ach.v1')); storedHist = JSON.parse(localStorage.getItem('cb.history.v1')); } catch (e) {}
      ok('v1.6 R4 成就与历史持久化（v3.0/v3.1：解锁后三项额外成就与中期目标）：cb.ach.v1 解锁 10 项 / cb.history.v1 记录 1 局胜利（seed 12345 · 25 张 · 金币 380 · 结局 ending_rekindle）',
        !!storedAch && storedAch.version === 1 && Object.keys(storedAch.unlocked).sort().join(',') === 'act1_clear,act3_clear,first_win,flawless,no_relic_win,reach_act3,rich_300,skip_reward,speed_20,win_knight' &&
        !!storedHist && storedHist.version === 3 && storedHist.list.length === 1 && storedHist.list[0].result === 'win' && storedHist.list[0].seed === 12345 && storedHist.list[0].deckSize === 25 && storedHist.list[0].gold === 380 && storedHist.list[0].endingId === 'ending_rekindle',
        JSON.stringify({ ach: storedAch && Object.keys(storedAch.unlocked), hist: storedHist && storedHist.list && storedHist.list[0] }));
      /* ---------- T14 开启新征程（回标题 → 地图 → 起点） + 败北结算 ---------- */
      $('restart').click();
      await sleep(40);
      ok('v1.3 开启新征程：回到标题界面（1 胜 / 1 局，进阶 1 已解锁、进阶 2 仍锁定）',
        $('titleScreen').classList.contains('show') && b.getTitle().open === true && $('titleStats').textContent.indexOf('1 胜') >= 0 &&
        document.querySelector('#ascOpts .asc-opt[data-asc="1"]').disabled === false &&
        document.querySelector('#ascOpts .asc-opt[data-asc="2"]').disabled === true &&
        $('titleStart') && $('titleStart').disabled === false,
        $('titleStats').textContent);
      $('titleStart').click();
      await sleep(40);
      ok('标题「开始征程」→ 打开分支地图（仅起点可点）',
        $('mapView').classList.contains('show') && document.querySelectorAll('#mapView .map-node').length === 17 &&
        document.querySelectorAll('#mapView .map-node.avail').length === 1 && b.getMap().reachable[0] === 'r0c1', 'reach=' + b.getMap().reachable.join(','));
      document.querySelector('#mapView .map-node.avail').click();
      await sleep(40);
      s = b.getState();
      var run4 = b.getRun();
      ok('点击起点：新一局第 1 战 骨犬 60/60 / 玩家 88/88 / 牌组 24 / 统计清零',
        !s.over && s.enemy.id === 'hound' && s.enemy.hp === 60 && s.player.hp === 88 && s.hand.length === 4 && s.drawPile.length === 20 && s.energy === 3 &&
        run4.floor === 0 && run4.deck.length === 24 && run4.battlesWon === 0 && run4.stats.turns === 0 && run4.stats.dmgDealt === 0 && run4.stats.maxHit === 0 &&
        !$('result').classList.contains('show') && !$('reward').classList.contains('show'),
        JSON.stringify({ enemy: s.enemy.id, floor: run4.floor, deck: run4.deck.length }));
      ok('重开后再次触发入场标题卡', $('intro').classList.contains('show'), $('intro').className);
      patchUnit('player', { hp: 1 });
      await b.endTurn();
      await sleep(30);
      s = b.getState();
      ok('败北：1 血吃 14 撕咬 -> 0 血 / 败  北 / lose 样式 / 文案含 狂乱骨犬',
        s.over === true && s.player.hp === 0 && $('resultTitle').textContent === '败  北' && $('resultCard').classList.contains('lose') && $('resultText').textContent.indexOf('狂乱骨犬') >= 0 && $('resultText').textContent.indexOf('已赢 0 场战斗') >= 0,
        s.player.hp + ' ' + $('resultTitle').textContent + ' | ' + $('resultText').textContent);
      var items2 = Array.prototype.map.call(document.querySelectorAll('#resultStats .rs-item b'), function (e) { return e.textContent; });
      ok('败北统计：1 / 0 / 0', items2.join('/') === '1/0/0' && document.querySelectorAll('#resultStats .rs-item').length === 3, items2.join('/'));
      ok('败北后解除 duck 并停 BGM', b.getAudio().ducked === false && b.getAudio().running === false, JSON.stringify(b.getAudio()));
      var rec2 = b.getRecords();
      ok('败北计入局数但不改最佳：runs 2 / wins 1 / bestTurns 7 / bestDmg 60 / bestHit 18',
        rec2.runs === 2 && rec2.wins === 1 && rec2.bestTurns === 7 && rec2.bestDmg === 60 && rec2.bestHit === 18, JSON.stringify(rec2));
      ok('败北结算记录行：无新纪录徽标 / 显示 1 胜 / 2 局', $('resultRecords').querySelectorAll('.nr').length === 0 && $('resultRecords').textContent.indexOf('1 胜 / 2 局') >= 0, $('resultRecords').textContent);
      ok('v1.6 R4 败北也写入历史：最近 2 局、最新一局为败北（0 战）/ 上一局为胜利（seed 12345）', b.getHistory().list.length === 2 && b.getHistory().list[0].result === 'lose' && b.getHistory().list[0].battlesWon === 0 && b.getHistory().list[1].result === 'win' && b.getHistory().list[1].seed === 12345, JSON.stringify(b.getHistory().list));

      ok('v3.4.1 败北结算：显示「返回主界面」次按钮（与「开启新征程」并存）', $('resultHome') && !$('resultHome').hidden && $('resultHome').getBoundingClientRect().width > 0);
      $('resultHome').click(); await sleep(30);
      $('titleStart').click(); await sleep(30);
      document.querySelector('#mapView .map-node.avail').click(); await sleep(40);
      s = b.getState();
      ok('败北后标题再开征程：状态恢复（骨犬 60/60 · 玩家 88/88 · 牌组 24）', !s.over && s.enemy.id === 'hound' && s.player.hp === 88 && s.hand.length === 4 && b.getRun().deck.length === 24);

      /* ---------- T14b 遗物系统（v1.1 P2-5）：HUD / 钩子 / 战牙 / 血蔷薇 ---------- */
      b.startRun(12345); await sleep(20);
      ok('新局遗物为空 · 金币 0', b.getRun().relics.length === 0 && b.getRun().gold === 0);
      ok('addRelic 加入 余烬王冠 成功，重复加入被拒', b.addRelic('ember_crown') === true && b.addRelic('ember_crown') === false);
      ok('HUD 显示遗物图标 ♛（data-relic=ember_crown）', document.querySelectorAll('#runHud .run-relic').length === 1 &&
        !!document.querySelector('#runHud .run-relic[data-relic="ember_crown"]') && document.querySelector('#runHud .run-relic').textContent === '♛');
      document.querySelector('#runHud .run-relic').dispatchEvent(new MouseEvent('pointerover', { bubbles: true, clientX: 260, clientY: 70 }));
      ok('HUD 遗物悬停说明：余烬王冠 / 每场战斗开始时获得 2 点护甲', $('tipBox').classList.contains('show') &&
        $('tipBox').textContent.indexOf('余烬王冠') >= 0 && $('tipBox').textContent.indexOf('每场战斗开始时获得 2 点护甲') >= 0, $('tipBox').textContent);
      document.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
      b.jumpTo(0); await sleep(20);
      s = b.getState();
      ok('余烬王冠：新战斗开局护甲 3（遗物 2 + 骑士被动 1；手牌 4 / 能量 3 不受影响）', s.player.block === 3 && s.hand.length === 4 && s.energy === 3, 'block=' + s.player.block);
      ['swift_feather', 'war_fang', 'soul_lantern', 'thorn_heart', 'blood_rose'].forEach(function (id) { b.addRelic(id); });
      b.jumpTo(0); await sleep(20);
      s = b.getState();
      ok('六件遗物开局：护甲 3（遗物 2 + 骑士被动 1）/ 荆棘 2 / 能量 4（上限 3）/ 手牌 5 / 抽牌堆 19',
        s.player.block === 3 && s.player.status.thorns === 2 && s.energy === 4 && s.maxEnergy === 3 && s.hand.length === 5 && s.drawPile.length === 19,
        JSON.stringify({ block: s.player.block, th: s.player.status.thorns, en: s.energy, hand: s.hand.length, draw: s.drawPile.length }));
      ok('HUD 显示 6 枚遗物图标', document.querySelectorAll('#runHud .run-relic').length === 6, document.querySelectorAll('#runHud .run-relic').length);
      b.setState({ hand: [{ uid: 'w1', id: 'zhanhun' }, { uid: 'w2', id: 'zhanhun' }], energy: 5, drawPile: [], discardPile: [] });
      b.select(0);
      ok('战牙：本回合第一张攻击牌伤害预览 6+2=8', $('dmgPreview').classList.contains('show') && $('dmgPreview').querySelector('.dp-v').textContent === '8', $('dmgPreview').textContent);
      b.clearSelect();
      await b.playCard(0);
      s = b.getState();
      ok('战牙首张斩魂 8 伤害：骨犬 60->52 / 统计 8', s.enemy.hp === 52 && s.stats.dmgDealt === 8 && s.stats.maxHit === 8, JSON.stringify({ hp: s.enemy.hp, stats: s.stats }));
      await b.playCard(0);
      s = b.getState();
      ok('同回合第二张斩魂不再加成：52->46（+6，累计 14）', s.enemy.hp === 46 && s.stats.dmgDealt === 14, JSON.stringify({ hp: s.enemy.hp, stats: s.stats }));
      b.jumpTo(0); await sleep(20);
      await b.endTurn();
      s = b.getState();
      ok('第二回合：首回合额外能量不延续（3/3）· 每回合多抽 1（手牌 6 / 抽牌堆 13）',
        s.turn === 'player' && s.turnNo === 1 && s.energy === 3 && s.maxEnergy === 3 && s.hand.length === 6 && s.drawPile.length === 13,
        JSON.stringify({ turnNo: s.turnNo, en: s.energy, hand: s.hand.length, draw: s.drawPile.length }));
      ok('开局护甲 3（王冠 2 + 被动 1）挡首回合撕咬：玩家 88->77；棘心护符反弹 2：骨犬 60->58；新回合护甲清零、荆棘保留',
        s.player.hp === 77 && s.enemy.hp === 58 && s.player.block === 0 && s.player.status.thorns === 2,
        JSON.stringify({ php: s.player.hp, ehp: s.enemy.hp, block: s.player.block, th: s.player.status.thorns }));
      patchUnit('enemy', { hp: 1 });
      patchUnit('player', { hp: 60 });
      b.setState({ hand: [{ uid: 'br1', id: 'zhanhun' }], energy: 3, drawPile: [], discardPile: [] });
      await b.playCard(0);
      var gotRose = await waitFor(function () { return b.getRewards() && $('reward').classList.contains('show'); }, 4000);
      var runRose = b.getRun();
      ok('血蔷薇：胜利休整合并回复 +12+4+1(骑士)=+17（60→77/88）', gotRose && runRose.hp === 77 && $('rewardSub').textContent.indexOf('休整回复 +17') >= 0 && $('rewardSub').textContent.indexOf('77/88') >= 0,
        'hp=' + runRose.hp + ' sub=' + $('rewardSub').textContent);

      /* ---------- T14c 商店（v1.1 P2-6）：地图 → 买卡 / 买遗物 / 删牌 / 金币不足 ---------- */
      b.startRun(12345); await sleep(20);
      patchUnit('enemy', { hp: 5 });
      patchUnit('player', { hp: 60 });
      b.setState({ hand: [{ uid: 'sh1', id: 'zhanhun' }], energy: 3, drawPile: [], discardPile: [] });
      await b.playCard(0);
      var gotShReward = await waitFor(function () { return b.getRewards() && $('reward').classList.contains('show'); }, 4000);
      ok('商店测试：进入战后奖励', gotShReward);
      $('rewardSkip').click(); await sleep(30);
      ok('跳过奖励 → 分支地图（第 1 层完成，商店节点可达）', $('mapView').classList.contains('show') && b.getRoute().routeOpen === true && $('mapSub').textContent.indexOf('金币 35') >= 0 && !!document.querySelector('#mapView .map-node[data-kind="shop"].avail'), $('mapSub').textContent);
      document.querySelector('#mapView .map-node[data-kind="shop"].avail').click(); await sleep(30);
      var sh = b.getShop();
      var relDef = sh && sh.relic ? window.BattleRules.RELICS[sh.relic.id] : null;
      ok('商店库存（seed 12345 第 1 层店，v2.2 扩充卡池）：3 张卡 + 1 件遗物 55 + 删牌 25（' +
        (sh ? sh.cards.map(function (c) { return c.id + ' ' + c.price; }).join(' / ') + ' + 遗物 ' + sh.relic.id + ' ' + sh.relic.price : '无') + '）',
        !!sh && sh.cards.length === 3 && sh.cards.every(function (c) { return !!window.BattleRules.CARDS[c.id] && c.price > 0 && c.sold === false; }) &&
        !!relDef && sh.relic.price === 55 && sh.removePrice === 25 && sh.removed === false &&
        b.getRoute().shop !== null, JSON.stringify(sh && { cards: sh.cards, relic: sh.relic }));
      var cheapIdx = 0;
      for (var ci = 0; ci < sh.cards.length; ci++) { if (sh.cards[ci].price < sh.cards[cheapIdx].price) cheapIdx = ci; }
      var cheap = sh.cards[cheapIdx];
      document.querySelector('#shopCards [data-kind="card"][data-idx="' + cheapIdx + '"]').click();
      await sleep(30);
      var runSh = b.getRun();
      ok('购买卡牌：金币 35->15 / 牌组 24->25 含 ' + cheap.id + ' / 该卡售出',
        runSh.gold === 15 && runSh.deck.length === 25 && runSh.deck[24].id === cheap.id && b.getShop().cards[cheapIdx].sold === true &&
        document.querySelectorAll('#shopCards .shop-offer.sold').length === 1 && $('shopGold').textContent.indexOf('15') >= 0,
        JSON.stringify({ gold: runSh.gold, deck: runSh.deck.length, card: cheap.id }));
      var soldBtn = document.querySelector('#shopCards .shop-offer.sold .shop-buy');
      ok('已售出按钮禁用且文案 已售出；HUD 金币同步', !!soldBtn && soldBtn.disabled === true && soldBtn.textContent === '已售出' && $('runHud').textContent.indexOf('15') >= 0, $('runHud').textContent);
      var goldBefore = runSh.gold;
      document.querySelector('#shopRelic [data-kind="relic"]').click();
      await sleep(20);
      runSh = b.getRun();
      ok('金币不足买遗物：拒绝，金币仍 ' + goldBefore + ' / 遗物为空 / 仍可购买',
        runSh.gold === goldBefore && runSh.relics.length === 0 && b.getShop().relic.sold === false && $('shopGold').classList.contains('shake'), 'gold=' + runSh.gold);
      b.addGold(50);
      document.querySelector('#shopRelic [data-kind="relic"]').click();
      await sleep(20);
      ok('商店 >50 金二次确认：首次点击不扣款，进入待确认态并显示提示',
        b.getRun().gold === 65 && b.getShop().relic.sold === false &&
        document.querySelector('#shopRelic [data-kind="relic"]').classList.contains('v32-armed') &&
        !$('shopConfirmNote').hidden && $('shopConfirmNote').textContent.indexOf('再次点击') >= 0,
        'gold=' + b.getRun().gold + ' note=' + $('shopConfirmNote').textContent);
      document.querySelector('#shopRelic [data-kind="relic"]').click();
      await sleep(30);
      runSh = b.getRun();
      var boughtRelic = sh.relic.id;
      ok('再次点击确认购买遗物 ' + sh.relic.id + '：金币 65->10 / 遗物入列 / HUD 出现遗物图标 / 已售出',
        runSh.gold === 10 && runSh.relics.join(',') === boughtRelic && b.getShop().relic.sold === true &&
        !!document.querySelector('#runHud .run-relic[data-relic="' + boughtRelic + '"]'), 'gold=' + runSh.gold + ' relics=' + runSh.relics.join(','));
      $('shopRemoveBtn').click(); await sleep(20);
      ok('金币不足删牌：不打开选牌弹窗且金币显示抖动', b.getRoute().picker === null && !$('pickView').classList.contains('show') && $('shopGold').classList.contains('shake'));
      b.addGold(30);
      $('shopRemoveBtn').click(); await sleep(30);
      ok('删牌服务打开选牌弹窗：mode=remove / 25 张 .pick-card', $('pickView').classList.contains('show') && b.getRoute().picker && b.getRoute().picker.mode === 'remove' &&
        document.querySelectorAll('#pickGrid .pick-card').length === 25 && $('pickTitle').textContent.indexOf('移') >= 0, $('pickTitle').textContent);
      var remEl = document.querySelector('#pickGrid .pick-card');
      var remUid = remEl.dataset.uid;
      remEl.click(); await sleep(30);
      runSh = b.getRun();
      ok('确认删牌：金币 40->15 / 牌组 25->24 / 指定 uid 移除 / 服务已使用按钮禁用',
        runSh.gold === 15 && runSh.deck.length === 24 && !runSh.deck.some(function (c) { return c.uid === remUid; }) &&
        b.getShop().removed === true && b.getRoute().picker === null && !$('pickView').classList.contains('show') &&
        $('shopRemoveBtn').disabled === true && $('shopRemoveBtn').textContent.indexOf('已使用') >= 0,
        'gold=' + runSh.gold + ' deck=' + runSh.deck.length + ' btn=' + $('shopRemoveBtn').textContent);
      $('shopLeave').click(); await sleep(40);
      ok('离开商店回到地图：第 2 层可达 2 个战斗节点（1.2 倍骨犬 72）', $('mapView').classList.contains('show') && b.getMap().reachable.length === 2 && !$('shop').classList.contains('show'));
      document.querySelector('#mapView .map-node[data-kind="battle"].avail').click(); await sleep(40);
      s = b.getState(); runSh = b.getRun();
      ok('地图进第 2 层战斗：floor 2 / 狂乱骨犬 72/72 / 玩家 73 / 遗物 ' + boughtRelic + ' 入列 / 手牌 4 / 抽牌堆 20 / 金币 15 / 遗物 1 件',
        runSh.floor === 2 && s.enemy.id === 'hound' && s.enemy.hp === 72 && s.player.hp === 73 && (boughtRelic !== 'thorn_heart' || s.player.status.thorns === 2) &&
        s.hand.length === 4 && s.drawPile.length === 20 && s.energy === 3 && runSh.gold === 15 && runSh.relics.join(',') === boughtRelic && runSh.deck.length === 24,
        JSON.stringify({ floor: runSh.floor, th: s.player.status.thorns, hand: s.hand.length, draw: s.drawPile.length, gold: runSh.gold, relics: runSh.relics }));

      /* ---------- T14d 篝火（v1.1 P2-6）：休息回 30% / 锻造升级 / 升级牌实战与牌组展示 ---------- */
      b.startRun(12345); await sleep(20);
      patchUnit('enemy', { hp: 5 });
      patchUnit('player', { hp: 40 });
      b.setState({ hand: [{ uid: 'cp1', id: 'zhanhun' }], energy: 3, drawPile: [], discardPile: [] });
      await b.playCard(0);
      var gotCpReward = await waitFor(function () { return b.getRewards() && $('reward').classList.contains('show'); }, 4000);
      ok('篝火测试：进入战后奖励', gotCpReward);
      $('rewardSkip').click(); await sleep(30);
      document.querySelector('#mapView .map-node[data-kind="camp"].avail').click(); await sleep(30);
      ok('地图选篝火：弹层显示 生命 53/88 · 牌组 24 张 · 休息 22 · 继续按钮隐藏',
        $('camp').classList.contains('show') && $('campSub').textContent.indexOf('53/88') >= 0 && $('campSub').textContent.indexOf('24 张') >= 0 &&
        $('campRestDesc').textContent.indexOf('回复 22 点生命') >= 0 && $('campRestDesc').textContent.indexOf('53 → 75/88') >= 0 && $('campContinue').hidden === true,
        $('campSub').textContent + ' | ' + $('campRestDesc').textContent);
      $('campRest').click(); await sleep(20);
      var runC = b.getRun();
      ok('篝火休息：53->75（+22）/ 两选项禁用 / 显示继续前进 / 提示已休息',
        runC.hp === 75 && b.getRoute().camp.used === 'rest' && $('campRest').disabled === true && $('campUpgrade').disabled === true &&
        $('campContinue').hidden === false && $('campMsg').textContent.indexOf('已休息') >= 0 && $('campMsg').textContent.indexOf('75/88') >= 0, $('campMsg').textContent);
      await b.campRest();
      ok('篝火休息不可重复（hp 仍 75）', b.getRun().hp === 75 && $('camp').classList.contains('show'));
      $('campContinue').click(); await sleep(40);
      ok('篝火继续前进回地图（第 1 层已通过，第 2 层 3 节点可达）',
        $('mapView').classList.contains('show') && b.getMap().reachable.length === 3 && b.getRun().floor === 1 && !$('camp').classList.contains('show'), 'reach=' + b.getMap().reachable.join(','));
      document.querySelector('#mapView .map-node[data-kind="elite"].avail').click(); await sleep(40); await clearEliteGift();
      s = b.getState(); runC = b.getRun();
      ok('地图选精英：进入幽铠守卫 80/80 / 玩家 75/88 继承 / 未休整的精英无额外缩放',
        runC.floor === 2 && s.enemy.id === 'guard' && s.enemy.hp === 80 && s.player.hp === 75 && s.player.maxHp === 88 && !$('camp').classList.contains('show'), 'hp=' + s.player.hp + ' floor=' + runC.floor + ' ehp=' + s.enemy.hp);

      b.startRun(12345); await sleep(20);
      patchUnit('enemy', { hp: 5 });
      b.setState({ hand: [{ uid: 'cp2', id: 'zhanhun' }], energy: 3, drawPile: [], discardPile: [] });
      await b.playCard(0);
      var gotCp2 = await waitFor(function () { return b.getRewards() && $('reward').classList.contains('show'); }, 4000);
      ok('锻造测试：进入战后奖励', gotCp2);
      $('rewardSkip').click(); await sleep(30);
      document.querySelector('#mapView .map-node[data-kind="camp"].avail').click(); await sleep(30);
      $('campUpgrade').click(); await sleep(30);
      ok('篝火锻造打开选牌弹窗：mode=upgrade / 24 张 .pick-card / 标题含 锻 造',
        $('pickView').classList.contains('show') && b.getRoute().picker && b.getRoute().picker.mode === 'upgrade' &&
        document.querySelectorAll('#pickGrid .pick-card').length === 24 && $('pickTitle').textContent.indexOf('锻') >= 0, $('pickTitle').textContent);
      key('Escape'); await sleep(20);
      ok('Esc 关闭选牌弹窗回到篝火（未消耗锻造）', !$('pickView').classList.contains('show') && b.getRoute().picker === null &&
        $('camp').classList.contains('show') && $('campContinue').hidden === true && b.getRoute().camp.used === null);
      $('campUpgrade').click(); await sleep(30);
      var zCardEl = document.querySelector('#pickGrid .pick-card[data-card-id="zhanhun"]');
      var zUid = zCardEl && zCardEl.dataset.uid;
      zCardEl.click(); await sleep(30);
      ok('锻造斩魂 → 斩魂+：实例 upgraded=true / 篝火提示已锻造 / 锻造按钮禁用 / 显示继续',
        b.getRun().deck.filter(function (c) { return c.uid === zUid && c.upgraded === true; }).length === 1 &&
        b.getRun().deck.filter(function (c) { return c.upgraded; }).length === 1 && b.getRoute().camp.used === 'upgrade' &&
        $('campMsg').textContent.indexOf('斩魂') >= 0 && $('campMsg').textContent.indexOf('斩魂+') >= 0 &&
        $('campContinue').hidden === false && $('campUpgrade').disabled === true, $('campMsg').textContent);
      $('campContinue').click(); await sleep(40);
      ok('锻造后继续回地图：第 2 层精英节点可达', $('mapView').classList.contains('show') && b.getMap().reachable.indexOf('r2c2') >= 0, 'reach=' + b.getMap().reachable.join(','));
      document.querySelector('#mapView .map-node[data-kind="elite"].avail').click(); await sleep(40); await clearEliteGift();
      s = b.getState(); runC = b.getRun();
      var allBattleCards = s.hand.concat(s.drawPile).concat(s.discardPile);
      ok('升级牌带入下一战：牌堆中 1 张 upgraded（保留 uid）/ 幽铠守卫 80 / 达到第 2 行 floor 2',
        runC.floor === 2 && s.enemy.id === 'guard' && s.enemy.hp === 80 && allBattleCards.filter(function (c) { return c.upgraded; }).length === 1 &&
        allBattleCards.filter(function (c) { return c.uid === zUid && c.upgraded; }).length === 1,
        'upgraded=' + allBattleCards.filter(function (c) { return c.upgraded; }).length + ' floor=' + runC.floor);
      b.setState({ hand: [{ uid: 'up1', id: 'zhanhun', upgraded: true }], energy: 3, drawPile: [], discardPile: [] });
      ok('升级牌卡面：斩魂+ / 费用 0 / 描述伤害 6 / .card.upgraded',
        !!document.querySelector('#handArea .card.upgraded') && document.querySelector('#handArea .card .name').textContent === '斩魂+' &&
        document.querySelector('#handArea .card .cost').textContent === '0' && document.querySelector('#handArea .card .desc').textContent.indexOf('6') >= 0,
        document.querySelector('#handArea .card .name').textContent + ' / ' + document.querySelector('#handArea .card .cost').textContent);
      b.select(0);
      ok('升级牌伤害预览 6', $('dmgPreview').classList.contains('show') && $('dmgPreview').querySelector('.dp-v').textContent === '6', $('dmgPreview').textContent);
      b.clearSelect();
      await b.playCard(0);
      s = b.getState();
      ok('打出升级斩魂：0 费不掉能量（仍 3）/ 幽铠守卫 80->74 / 荆棘反伤 1 被开局护甲挡下（玩家 88）',
        s.energy === 3 && s.enemy.hp === 74 && s.player.hp === 88 && s.stats.dmgDealt === 6,
        JSON.stringify({ en: s.energy, ehp: s.enemy.hp, php: s.player.hp }));
      b.openDeck(); await sleep(20);
      ok('牌组一览显示 已升级 1 与金色卡框 .deck-card.upgraded（斩魂+）',
        $('deckCount').textContent.indexOf('已升级 1') >= 0 && document.querySelectorAll('#deckGrid .deck-card.upgraded').length === 1 &&
        document.querySelector('#deckGrid .deck-card.upgraded .name').textContent === '斩魂+', $('deckCount').textContent);
      b.closeDeck();

      /* ---------- T14e v1.2 P2-2 遭遇表与强度缩放 ---------- */
      var enc0 = b.getEncounter(0), enc2 = b.getEncounter(2), encHi = b.getEncounter(99);
      ok('遭遇表 ENCOUNTERS：三层（hound 普通 / guard 精英 / molge 首领），越界夹到末层，ascension 上限 5',
        enc0.enemyId === 'hound' && enc0.kind === 'normal' && enc0.hpMult === 1 && enc0.atkBonus === 0 &&
        enc2.enemyId === 'molge' && enc2.kind === 'boss' && encHi.enemyId === 'molge' && window.BattleRules.ASCENSION_MAX === 5,
        JSON.stringify([enc0, enc2]));
      var scH = b.scaleEnemy('hound', { floor: 0, ascension: 2 });
      ok('scaleEnemy 狂乱骨犬 A2：HP 64 / 撕咬 [14,18,22]；不污染 ENEMIES 本体（仍 60 / 14）',
        scH.maxHp === 64 && scH.intent.attack.join(',') === '14,18,22' && b.getEnemies().hound.maxHp === 60 && b.getEnemies().hound.intent.attack[0] === 14,
        JSON.stringify({ hp: scH.maxHp, atk: scH.intent.attack }));
      var scG = b.scaleEnemy('guard', { floor: 1, ascension: 2 });
      var scM = b.scaleEnemy('molge', { floor: 2, ascension: 5 });
      ok('scaleEnemy 幽铠守卫 A2：85 / 劈砍 [12,14,16] / 护甲不变；骸骨魔王 A5：188 / 攻击 +2',
        scG.maxHp === 85 && scG.intent.attack.join(',') === '12,14,16' && scG.intent.block.join(',') === '10,12,14' &&
        scM.maxHp === 188 && scM.intent.attack[0] === b.getEnemies().molge.intent.attack[0] + 2,
        JSON.stringify({ gHp: scG.maxHp, gAtk: scG.intent.attack, mHp: scM.maxHp }));
      b.startRun(12345, 2); await sleep(20);
      s = b.getState();
      ok('进阶难度开局（ascension 2）：狂乱骨犬 64/64 · 首意图 撕咬 14 · Run.ascension=2 · HUD 显示「进阶 2」',
        b.getRun().ascension === 2 && s.enemy.hp === 64 && s.enemy.maxHp === 64 && s.intent.type === 'attack' && s.intent.value === 14 &&
        $('runHud').textContent.indexOf('进阶 2') >= 0,
        JSON.stringify({ hp: s.enemy.hp, intent: s.intent, hud: $('runHud').textContent }));
      b.jumpTo(1); await sleep(20);
      s = b.getState();
      ok('进阶 2 第 2 战 幽铠守卫 85/85（A2 精英攻击 +1：劈砍 11→12），Run.ascension 跨战保留',
        s.enemy.id === 'guard' && s.enemy.hp === 85 && s.enemy.maxHp === 85 && b.getRun().ascension === 2 && s.intentCfg.attack[0] === 12,
        JSON.stringify({ hp: s.enemy.hp, atk: s.intentCfg && s.intentCfg.attack }));
      b.startRun(12345); await sleep(20);
      s = b.getState();
      ok('标准难度（ascension 0）：骨犬 60/60 · 首意图 14 · HUD 无进阶徽标',
        b.getRun().ascension === 0 && s.enemy.hp === 60 && s.intent.value === 14 && $('runHud').textContent.indexOf('进阶') < 0,
        $('runHud').textContent);

      /* ---------- T14f v1.2 P2-6 文本事件（奇遇，岔路第三选项） ---------- */
      b.startRun(12345); await sleep(20);
      patchUnit('enemy', { hp: 5 });
      patchUnit('player', { hp: 40 });
      b.setState({ hand: [{ uid: 'ev1', id: 'zhanhun' }], energy: 3, drawPile: [], discardPile: [] });
      await b.playCard(0);
      await waitFor(function () { return b.getRewards() && b.getRewards().length === 3 && $('reward').classList.contains('show'); }, 4000);
      $('rewardSkip').click(); await sleep(40);
      ok('奖励后回地图：第 1 层草地 3 个可达节点（商店 / 篝火 / 奇遇）',
        $('mapView').classList.contains('show') && b.getMap().reachable.length === 3 &&
        b.getMap().reachable.map(function (id) { return b.getMapNode(id).kind; }).sort().join(',') === 'camp,event,shop' &&
        !!document.querySelector('#mapView .map-node[data-kind="event"].avail'),
        'reach=' + b.getMap().reachable.join(','));
      document.querySelector('#mapView .map-node[data-kind="event"].avail').click(); await sleep(30);
      var ev1 = b.getEvent();
      ok('地图选奇遇：弹层 #event 打开，seed 12345 第 1 层抽到「幽泉」（healing_spring），尚未结算',
        $('event').classList.contains('show') && !$('mapView').classList.contains('show') && !!ev1 && ev1.id === 'healing_spring' && ev1.done === false &&
        $('eventTitle').textContent === '幽 泉' && document.querySelectorAll('#eventOpts .event-opt').length === 2 && $('eventContinue').hidden === true,
        ev1 && ev1.id);
      var optDrink = document.querySelector('#eventOpts .event-opt[data-opt="drink"]');
      ok('奇遇选项渲染：主选项「掬水饮下」可用 + 离开选项（共 2 个）',
        !!optDrink && !optDrink.disabled && !!document.querySelector('#eventOpts .event-opt[data-opt="leave"]'));
      optDrink.click(); await sleep(20);
      s = b.getState();
      var runEv = b.getRun();
      ok('幽泉·掬水饮下：回复 15 生命 53→68 · 金币 35 / 牌组 24 / 遗物 0 不变 · 选项禁用且继续按钮出现',
        runEv.hp === 68 && runEv.gold === 35 && runEv.deck.length === 24 && runEv.relics.length === 0 &&
        b.getEvent().done === true && $('eventMsg').textContent.indexOf('15') >= 0 &&
        $('eventContinue').hidden === false &&
        Array.prototype.every.call(document.querySelectorAll('#eventOpts .event-opt'), function (x) { return x.disabled; }),
        JSON.stringify({ gold: runEv.gold, hp: runEv.hp, msg: $('eventMsg').textContent }));
      $('eventContinue').click(); await sleep(40);
      ok('奇遇「继续前进」→ 回地图：奇遇节点已通过，第 2 层可达 战斗 / 精英 · 弹层与 eventState 清空',
        !$('event').classList.contains('show') && b.getEvent() === null && $('mapView').classList.contains('show') &&
        b.getRun().floor === 1 && b.getRun().mapPath.join(',') === 'r0c1,r1c2' && b.getRun().hp === 68 &&
        b.getMap().reachable.indexOf('r2c2') >= 0 && b.getMap().reachable.indexOf('r2c1') >= 0,
        JSON.stringify({ floor: b.getRun().floor, path: b.getRun().mapPath.join(','), hp: b.getRun().hp, reach: b.getMap().reachable.join(',') }));

      // 奇遇·离开选项：资源零变化
      b.startRun(12345); await sleep(20);
      patchUnit('enemy', { hp: 5 });
      patchUnit('player', { hp: 40 });
      b.setState({ hand: [{ uid: 'ev2', id: 'zhanhun' }], energy: 3, drawPile: [], discardPile: [] });
      await b.playCard(0);
      await waitFor(function () { return b.getRewards() && b.getRewards().length === 3 && $('reward').classList.contains('show'); }, 4000);
      $('rewardSkip').click(); await sleep(40);
      document.querySelector('#mapView .map-node[data-kind="event"].avail').click(); await sleep(30);
      document.querySelector('#eventOpts .event-opt[data-opt="leave"]').click(); await sleep(20);
      var runLeave = b.getRun();
      ok('奇遇选择「离开」：生命 53 / 金币 35 / 牌组 24 / 遗物 0 全部不变，提示已离开且可继续',
        b.getEvent().done === true && runLeave.hp === 53 && runLeave.gold === 35 && runLeave.deck.length === 24 && runLeave.relics.length === 0 &&
        $('eventMsg').textContent.indexOf('离开') >= 0 && $('eventContinue').hidden === false, $('eventMsg').textContent);
      $('eventContinue').click(); await sleep(40);
      ok('离开奇遇后回到地图（未直接开战），事件节点已通过', $('mapView').classList.contains('show') && b.getRun().floor === 1 && b.getRun().mapPath.join(',') === 'r0c1,r1c2' && !$('event').classList.contains('show'));

      /* ---------- T14g v1.3 局内存档（localStorage['cb.save.v1'] schemaVersion 2） ---------- */
      var sv1 = null;
      try { sv1 = JSON.parse(localStorage.getItem('cb.save.v1')); } catch (e) {}
      ok('事件通过回地图自动存档：schemaVersion 2 / floor 1 / mapPos r1c2 / 生命 53 / 金币 35 / 牌组 24 / seed 12345 / 保底 1 瓶药水 / anim full',
        b.hasSave() === true && !!sv1 && sv1.schemaVersion === 2 && sv1.run.floor === 1 && sv1.run.hp === 53 && sv1.run.maxHp === 88 &&
        sv1.run.gold === 35 && sv1.run.deck.length === 24 && sv1.run.relics.length === 0 && sv1.run.seed === 12345 &&
        sv1.run.mapPos === 'r1c2' && sv1.run.mapPath.join(',') === 'r0c1,r1c2' && Array.isArray(sv1.run.potions) && sv1.run.potions.length === 1 &&
        sv1.settings.preset === 'A' && sv1.settings.anim === 'full' && typeof sv1.savedAt === 'number' && sv1.records && sv1.records.version === 1,
        JSON.stringify(sv1 && { f: sv1.run.floor, hp: sv1.run.hp, g: sv1.run.gold, deck: sv1.run.deck.length, mapPos: sv1.run.mapPos, anim: sv1.settings.anim }));
      ok('openSavePrompt 渲染续局弹层：第 2 / 7 层 · 奇遇 · 生命 53/88 · 金币 35 · 牌组 24 张 · 遗物 0 件 · 药水 1 瓶',
        b.openSavePrompt() === true && $('savePrompt').classList.contains('show') && $('saveInfo').textContent.indexOf('第 2 / 7 层') >= 0 &&
        $('saveInfo').textContent.indexOf('奇遇') >= 0 && $('saveInfo').textContent.indexOf('53/88') >= 0 && $('saveInfo').textContent.indexOf('35') >= 0 &&
        $('saveInfo').textContent.indexOf('牌组 24 张') >= 0 && $('saveInfo').textContent.indexOf('遗物 0 件') >= 0 && $('saveInfo').textContent.indexOf('药水 1') >= 0,
        $('saveInfo').textContent);
      patchUnit('player', { hp: 10 });
      $('saveContinue').click(); await sleep(50);
      s = b.getState();
      ok('点击「继续征程」：弹层关闭并从存档恢复到地图（已完成事件节点→回地图；生命 53/88 · floor 1 · 金币 35 · 牌组 24）',
        !$('savePrompt').classList.contains('show') && $('mapView').classList.contains('show') && b.getRun().hp === 53 && b.getRun().maxHp === 88 &&
        b.getRun().floor === 1 && b.getRun().gold === 35 && b.getRun().deck.length === 24 && b.getRun().mapPos === 'r1c2' && b.hasSave() === true,
        JSON.stringify({ hp: b.getRun().hp, floor: b.getRun().floor, mapOpen: b.getMap().mapOpen }));
      b.openSavePrompt(); await sleep(10);
      $('saveDiscard').click(); await sleep(50);
      ok('点击「重新开始（放弃进度）」：丢弃旧存档并回到标题界面（不自动开局）',
        !$('savePrompt').classList.contains('show') && $('titleScreen').classList.contains('show') && b.getTitle().open === true &&
        b.getRun() === null && b.hasSave() === false, 'title=' + b.getTitle().open + ' run=' + (b.getRun() && b.getRun().floor));
      localStorage.setItem('cb.save.v1', JSON.stringify({ schemaVersion: 1, run: { floor: 1, deck: [{ uid: 'x', id: 'zhanhun' }] } }));
      ok('版本不符的存档（schemaVersion 1）被丢弃：hasSave=false / openSavePrompt=false，不弹续局弹层',
        b.hasSave() === false && b.openSavePrompt() === false && !$('savePrompt').classList.contains('show'));
      localStorage.setItem('cb.save.v1', '{not json');
      ok('损坏 JSON 存档安全丢弃（不抛错）：hasSave=false / openSavePrompt=false',
        b.hasSave() === false && b.openSavePrompt() === false && !$('savePrompt').classList.contains('show'));
      b.startRun(12345); await sleep(20);

      /* ---------- T15 页面隐藏暂停 / 恢复（OPT-11） ---------- */
      b.toggleMute(); b.toggleMute();
      ok('重新拉起 BGM 运行中', b.getAudio().running === true && b.getAudio().muted === false, JSON.stringify(b.getAudio()));
      var hidden = true;
      Object.defineProperty(document, 'hidden', { configurable: true, get: function () { return hidden; } });
      document.dispatchEvent(new Event('visibilitychange'));
      ok('visibilitychange hidden：暂停 BGM 排程', b.getAudio().running === false, JSON.stringify(b.getAudio()));
      hidden = false;
      document.dispatchEvent(new Event('visibilitychange'));
      ok('visibilitychange visible：恢复 BGM 排程', b.getAudio().running === true, JSON.stringify(b.getAudio()));

      /* ---------- T16 分轨音量（OPT-09） ---------- */
      ok('分轨音量：sfx/bgm/amb 可调',
        b.setSfxVol(0.5) === 0.5 && b.getAudio().sfxVol === 0.5 &&
        b.setBgmVol(0.6) === 0.6 && b.getAudio().bgmVol === 0.6 &&
        b.setAmbVol(0.4) === 0.4 && b.getAudio().ambVol === 0.4, JSON.stringify(b.getAudio()));
      b.setSfxVol(0.9); b.setBgmVol(0.8); b.setAmbVol(0.55);

      /* ---------- T17 v1.3 P2-7 标题界面选难度 + 按胜场解锁进阶 ---------- */
      b.resetRecords();
      b.showTitle(); await sleep(20);
      ok('标题界面：无胜场仅进阶 0 解锁（1–5 锁定），显示 0 胜战绩',
        b.getTitle().open === true && $('titleScreen').classList.contains('show') && b.getTitle().unlocked === 0 &&
        document.querySelector('#ascOpts .asc-opt[data-asc="0"]').disabled === false &&
        document.querySelectorAll('#ascOpts .asc-opt.locked').length === 5 &&
        document.querySelector('#ascOpts .asc-opt[data-asc="1"]').disabled === true &&
        $('titleStats').textContent.indexOf('0 胜') >= 0 && $('titleStats').textContent.indexOf('进阶 0 / 5') >= 0,
        $('titleStats').textContent);
      ok('锁定进阶按钮带解锁提示：进阶 1「需 1 胜解锁（当前 0 胜）」',
        document.querySelector('#ascOpts .asc-opt[data-asc="1"] em').textContent.indexOf('需 1 胜解锁') >= 0 &&
        document.querySelector('#ascOpts .asc-opt[data-asc="1"] em').textContent.indexOf('当前 0 胜') >= 0,
        document.querySelector('#ascOpts .asc-opt[data-asc="1"] em').textContent);
      ok('锁定进阶不可选：pickAsc(1) 返回 false 且选中仍为 0', b.pickAsc(1) === false && b.getTitle().selectedAsc === 0);
      localStorage.setItem('cb.records.v1', JSON.stringify({ version: 1, runs: 6, wins: 3, bestTurns: 4, bestDmg: 38, bestHit: 20 }));
      b.reloadRecords();
      ok('3 胜记录解锁进阶 3（进阶 4 仍锁）', b.getTitle().unlocked === 3 &&
        document.querySelector('#ascOpts .asc-opt[data-asc="3"]').disabled === false &&
        document.querySelector('#ascOpts .asc-opt[data-asc="4"]').disabled === true &&
        $('titleStats').textContent.indexOf('3 胜') >= 0 && $('titleStats').textContent.indexOf('进阶 3 / 5') >= 0,
        $('titleStats').textContent);
      document.querySelector('#ascOpts .asc-opt[data-asc="2"]').click(); await sleep(10);
      ok('点击进阶 2：选中样式 .on 且 getTitle().selectedAsc === 2',
        b.getTitle().selectedAsc === 2 && document.querySelector('#ascOpts .asc-opt[data-asc="2"]').classList.contains('on') &&
        !document.querySelector('#ascOpts .asc-opt[data-asc="0"]').classList.contains('on'));
      $('titleStart').click(); await sleep(40);
      ok('标题「开始征程」以进阶 2 开局：打开分支地图，Run.ascension=2，标题关闭',
        $('mapView').classList.contains('show') && b.getTitle().open === false && b.getRun().ascension === 2 && $('mapSub').textContent.indexOf('进阶 2') >= 0,
        $('mapSub').textContent);
      document.querySelector('#mapView .map-node.avail').click(); await sleep(40);
      s = b.getState();
      ok('进阶 2 起点战：狂乱骨犬 64/64 · 首意图 撕咬 14 · HUD 显示「进阶 2」',
        s.enemy.hp === 64 && s.intent.value === 14 && $('runHud').textContent.indexOf('进阶 2') >= 0,
        JSON.stringify({ hp: s.enemy.hp, intent: s.intent, hud: $('runHud').textContent }));
      b.resetRecords(); b.startRun(12345); await sleep(20);

      /* ---------- T18 v1.3 药水：HUD 三格 / 点击使用 / 伤害·治疗·能量·护甲 / 击杀 ---------- */
      ok('初始药水栏 3 个空位', document.querySelectorAll('#runHud .run-potions .run-potion.empty').length === 3 && b.getRun().potions.length === 0);
      ok('addPotion 加入 3 瓶成功，第 4 瓶因栏满被拒',
        b.addPotion('fire_flask') === true && b.addPotion('heal_brew') === true && b.addPotion('swift_tonic') === true &&
        b.addPotion('iron_skin') === false && b.getRun().potions.join(',') === 'fire_flask,heal_brew,swift_tonic');
      var pBtns = document.querySelectorAll('#runHud .run-potion[data-potion-idx]');
      ok('HUD 渲染 3 个可点击药水格（🔥 ❤ ⚡，带 title 说明）',
        pBtns.length === 3 && pBtns[0].textContent === b.getPotion('fire_flask').glyph && pBtns[0].textContent === '🔥' &&
        pBtns[1].textContent === '❤' && pBtns[2].textContent === '⚡' && pBtns[0].title.indexOf('火焰药剂') >= 0 && pBtns[0].title.indexOf('12') >= 0,
        Array.prototype.map.call(pBtns, function (x) { return x.textContent; }).join('') + ' | ' + pBtns[0].title);
      patchUnit('enemy', { hp: 20 });
      b.usePotion(0); await sleep(30);
      s = b.getState();
      ok('点击狱火瓶：狂乱骨犬 20->8（-12 伤害）/ 药水栏剩 2 瓶 / HUD 重绘 2 格',
        s.enemy.hp === 8 && b.getRun().potions.join(',') === 'heal_brew,swift_tonic' && document.querySelectorAll('#runHud .run-potion[data-potion-idx]').length === 2,
        'ehp=' + s.enemy.hp + ' potions=' + b.getRun().potions.join(','));
      patchUnit('player', { hp: 40 });
      b.usePotion(0); await sleep(30);
      s = b.getState();
      ok('点击治疗药剂：玩家 40->60（+20）/ 药水栏剩 1 瓶 / 战斗内不写回 Run.hp（保持开战快照 88，v3.2.1 BUG-04）',
        s.player.hp === 60 && b.getRun().hp === 88 && b.getRun().potions.join(',') === 'swift_tonic', 'hp=' + s.player.hp + ' runHp=' + b.getRun().hp + ' potions=' + b.getRun().potions.join(','));
      b.usePotion(0); await sleep(30);
      s = b.getState();
      ok('点击迅捷药剂：能量 3->5（+2）/ 药水栏清空，出现 3 个空位', s.energy === 5 && b.getRun().potions.length === 0 && document.querySelectorAll('#runHud .run-potion.empty').length === 3, 'energy=' + s.energy);
      b.addPotion('iron_skin'); await sleep(10);
      document.querySelector('#runHud .run-potion[data-potion-idx="0"]').click(); await sleep(30);
      s = b.getState();
      ok('点击 HUD 铁肤药剂：玩家护甲 +10（叠加开局护甲 1 共 11）/ 药水栏清空', s.player.block === 11 && b.getRun().potions.length === 0, 'block=' + s.player.block);
      ok('空药水栏使用返回 invalid', b.usePotion(0).ok === false);
      b.addPotion('fire_flask'); await sleep(10);
      patchUnit('enemy', { hp: 5 });
      b.usePotion(0); await sleep(30);
      var potionKill = await waitFor(function () { return b.getRewards() && b.getRewards().length === 3 && $('reward').classList.contains('show'); }, 4000);
      ok('药水伤害击杀敌人：正常触发战后奖励（药水栏空 / 金币 +35）', potionKill && b.getRun().potions.length === 0 && b.getRun().gold === 35 && b.getRun().battlesWon === 1, 'gold=' + b.getRun().gold);

      /* ---------- T19 v1.3 精英胜利 → 首领遗物三选一 + 钩子效果 ---------- */
      b.startRunMap(12345, 0); await sleep(30);
      document.querySelector('#mapView .map-node.avail').click(); await sleep(40);
      patchUnit('enemy', { hp: 5 });
      b.setState({ hand: [{ uid: 'br0', id: 'zhanhun' }], energy: 3, drawPile: [], discardPile: [] });
      await b.playCard(0);
      await waitFor(function () { return b.getRewards() && $('reward').classList.contains('show'); }, 4000);
      $('rewardSkip').click(); await sleep(40);
      document.querySelector('#mapView .map-node[data-kind="event"].avail').click(); await sleep(30);
      document.querySelector('#eventOpts .event-opt[data-opt="leave"]').click(); await sleep(20);
      $('eventContinue').click(); await sleep(40);
      ok('路径到第 2 层精英前：金币 35 / 遗物 0 / 生命 88', b.getRun().gold === 35 && b.getRun().relics.length === 0 && b.getRun().hp === 88,
        JSON.stringify({ gold: b.getRun().gold, relics: b.getRun().relics, hp: b.getRun().hp }));
      document.querySelector('#mapView .map-node[data-kind="elite"].avail').click(); await sleep(40); await clearEliteGift();
      s = b.getState();
      ok('进入精英战 幽铠守卫 80/80', s.enemy.id === 'guard' && s.enemy.hp === 80);
      patchUnit('enemy', { hp: 5 });
      patchUnit('player', { hp: 40 });
      b.setState({ hand: [{ uid: 'br1', id: 'juesha' }], energy: 3, drawPile: [], discardPile: [] });
      await b.playCard(0);
      var gotRelicPick = await waitFor(function () { return $('bossRelic').classList.contains('show'); }, 4000);
      var pendingBr = b.getPendingBossRelics();
      ok('精英胜利先弹首领遗物三选一（不直接弹奖励）：3 件候选、#reward 未显示、金币 35->95',
        gotRelicPick && pendingBr && pendingBr.length === 3 && !$('reward').classList.contains('show') &&
        document.querySelectorAll('#bossRelicOpts .boss-relic-opt').length === 3 && b.getRun().gold === 95 && b.getRun().relics.length === 0,
        JSON.stringify(pendingBr) + ' gold=' + b.getRun().gold);
      ok('首领遗物候选卡渲染：含灰烬之心图标与效果说明',
        document.querySelector('#bossRelicOpts .boss-relic-opt[data-relic-id="ashen_heart"]') &&
        document.querySelector('#bossRelicOpts .boss-relic-opt[data-relic-id="ashen_heart"]').textContent.indexOf('🖤') >= 0 &&
        document.querySelector('#bossRelicOpts .boss-relic-opt[data-relic-id="ashen_heart"]').textContent.indexOf('前 2 回合额外获得 1 点能量') >= 0,
        Array.prototype.map.call(document.querySelectorAll('#bossRelicOpts .boss-relic-opt'), function (x) { return x.dataset.relicId; }).join(','));
      document.querySelector('#bossRelicOpts .boss-relic-opt[data-relic-id="ashen_heart"]').click(); await sleep(40);
      s = b.getState();
      ok('点选灰烬之心：弹层关闭、遗物入列、奖励页打开（生命 40 休整 +13→53；金币 95）',
        !$('bossRelic').classList.contains('show') && $('reward').classList.contains('show') &&
        b.getRun().relics.join(',') === 'ashen_heart' && b.getRun().hp === 53 && b.getRun().gold === 95 && b.getPendingBossRelics() === null,
        JSON.stringify({ relics: b.getRun().relics, hp: b.getRun().hp, gold: b.getRun().gold }));
      ok('奖励页展示首领遗物：首领遗物 / 灰烬之心 / 前 10 回合额外获得 1 点能量；副标题 休整回复 +13（53/88）',
        $('rewardExtra').textContent.indexOf('首领遗物') >= 0 && $('rewardExtra').textContent.indexOf('灰烬之心') >= 0 &&
        $('rewardExtra').textContent.indexOf('前 2 回合额外获得 1 点能量') >= 0 && $('rewardSub').textContent.indexOf('休整回复 +13') >= 0 && $('rewardSub').textContent.indexOf('53/88') >= 0,
        $('rewardExtra').textContent + ' | ' + $('rewardSub').textContent);
      ok('HUD 显示首领遗物图标（.run-relic.boss[data-relic="ashen_heart"]）',
        !!document.querySelector('#runHud .run-relic.boss[data-relic="ashen_heart"]') && document.querySelector('#runHud .run-relic.boss').textContent === '🖤');
      $('rewardSkip').click(); await sleep(40);
      document.querySelector('#mapView .map-node[data-kind="event"].avail').click(); await sleep(30);
      document.querySelector('#eventOpts .event-opt[data-opt="leave"]').click(); await sleep(20);
      $('eventContinue').click(); await sleep(40);
      document.querySelector('#mapView .map-node[data-kind="battle"].avail').click(); await sleep(40);
      s = b.getState();
      ok('灰烬之心钩子：第 4 层战斗开局自损 4 生命 53->49 / 能量 4（3+1）/ 手牌 4 / 抽牌堆 20',
        s.player.hp === 49 && s.energy === 4 && s.maxEnergy === 3 && s.hand.length === 4 && s.drawPile.length === 20 && b.getRun().hp === 49 &&
        s.enemy.hp === 87,
        JSON.stringify({ hp: s.player.hp, energy: s.energy, hand: s.hand.length, draw: s.drawPile.length, ehp: s.enemy.hp }));
      await b.endTurn(); await sleep(20);
      s = b.getState();
      ok('灰烬之心后续回合：新回合能量仍 4（每回合 +1）', s.energy === 4, 'energy=' + s.energy);

      // 血契圣杯（v3.x 新效果：战斗开始 +3 力量，篝火回复减半，不再取消休整回复）；泰坦之握：首回合抽牌 -1
      b.startRun(12345); await sleep(20);
      ok('addRelic 支持首领遗物 blood_chalice', b.addRelic('blood_chalice') === true);
      patchUnit('enemy', { hp: 5 }); patchUnit('player', { hp: 40 });
      b.setState({ hand: [{ uid: 'bc1', id: 'zhanhun' }], energy: 3, drawPile: [], discardPile: [] });
      await b.playCard(0);
      var gotBcReward = await waitFor(function () { return b.getRewards() && $('reward').classList.contains('show'); }, 4000);
      ok('血契圣杯：战斗胜利后正常休整回复（生命 40→53/88）；新效果为开局 3 力量 + 篝火回复减半',
        gotBcReward && b.getRun().hp === 53 && $('rewardSub').textContent.indexOf('休整回复 +13') >= 0 &&
        window.BattleRules.BOSS_RELICS.blood_chalice.startStrength === 3 && window.BattleRules.BOSS_RELICS.blood_chalice.campHealMult === 0.5,
        'hp=' + b.getRun().hp + ' sub=' + $('rewardSub').textContent);
      b.startRun(12345); await sleep(20);
      b.addRelic('blood_chalice');
      b.jumpTo(0); await sleep(20);
      s = b.getState();
      ok('血契圣杯：新开战斗玩家自带 3 层力量', s.player.status.strength === 3, JSON.stringify({ str: s.player.status.strength }));
      b.startRun(12345); await sleep(20);
      b.addRelic('titan_grip');
      b.jumpTo(0); await sleep(20);
      s = b.getState();
      ok('泰坦之握：起手抽牌 4-1=3 张、抽牌堆 21，首张攻击牌伤害加成 +5（仅首回合生效）',
        s.hand.length === 3 && s.drawPile.length === 21 && s.stats.dmgDealt === 0 && window.BattleRules.BOSS_RELICS.titan_grip.firstAttackBonus === 5,
        JSON.stringify({ hand: s.hand.length, draw: s.drawPile.length }));

      /* ---------- T20 v1.3 P4-3 设置面板：滑条 / 静音 / 动画强度 / 持久化 ---------- */
      b.startRun(12345); await sleep(20);
      $('settingsBtn').click(); await sleep(20);
      ok('点击齿轮打开设置面板：显示且滑条与当前音量同步（90% / 80% / 55%）',
        $('settings').classList.contains('show') && b.getAudio().sfxVol === 0.9 && b.getAudio().bgmVol === 0.8 && b.getAudio().ambVol === 0.55 &&
        $('setSfx').value === '0.9' && $('setSfxVal').textContent === '90%' && $('setBgmVal').textContent === '80%' && $('setAmbVal').textContent === '55%',
        $('setSfx').value + ' ' + $('setSfxVal').textContent + ' ' + $('setBgmVal').textContent + ' ' + $('setAmbVal').textContent);
      $('setSfx').value = '0.3'; $('setSfx').dispatchEvent(new Event('input', { bubbles: true })); await sleep(10);
      var storedSet = b.readStoredSettings();
      ok('拖动音效滑条：sfxVol 0.3、显示 30%、写入 cb.settings.v1 并同步当前存档 settings',
        b.getAudio().sfxVol === 0.3 && $('setSfxVal').textContent === '30%' && storedSet && storedSet.sfxVol === 0.3 &&
        b.getSave() && b.getSave().settings.sfxVol === 0.3, JSON.stringify(storedSet));
      $('setBgm').value = '0.4'; $('setBgm').dispatchEvent(new Event('input', { bubbles: true })); await sleep(10);
      ok('拖动 BGM 滑条：bgmVol 0.4 / 显示 40%', b.getAudio().bgmVol === 0.4 && $('setBgmVal').textContent === '40%');
      $('setMute').click(); await sleep(10);
      ok('点击静音：muted=true、按钮文案 已静音、.on、写入设置',
        b.getAudio().muted === true && $('setMute').textContent === '已静音' && $('setMute').classList.contains('on') && b.readStoredSettings().muted === true);
      $('setMute').click(); await sleep(10);
      ok('再次点击取消静音：muted=false、按钮文案 关闭', b.getAudio().muted === false && $('setMute').textContent === '关闭' && !$('setMute').classList.contains('on'));
      document.querySelector('#animOpts .anim-opt[data-anim="lite"]').click(); await sleep(10);
      ok('动画强度切到「精简」：body[data-anim=lite]、.anim-opt.on、提示文案与持久化同步',
        b.getAnim() === 'lite' && document.body.dataset.anim === 'lite' &&
        document.querySelector('#animOpts .anim-opt[data-anim="lite"]').classList.contains('on') &&
        !document.querySelector('#animOpts .anim-opt[data-anim="full"]').classList.contains('on') &&
        $('animNote').textContent.indexOf('精简') >= 0 && b.readStoredSettings().anim === 'lite' && b.getSave().settings.anim === 'lite',
        $('animNote').textContent);
      document.querySelector('#animOpts .anim-opt[data-anim="off"]').click(); await sleep(10);
      ok('动画强度切到「关闭」：body[data-anim=off]、提示无动画',
        b.getAnim() === 'off' && document.body.dataset.anim === 'off' && $('animNote').textContent.indexOf('关闭') >= 0 && $('animNote').textContent.indexOf('无动画') >= 0);
      b.setAnim('full'); await sleep(10);
      ok('动画强度恢复「全开」：body[data-anim=full]',
        b.getAnim() === 'full' && document.body.dataset.anim === 'full' && document.querySelector('#animOpts .anim-opt[data-anim="full"]').classList.contains('on'));
      $('settingsClose').click(); await sleep(10);
      ok('点击关闭按钮关闭设置面板', !$('settings').classList.contains('show'));
      ok('Esc 打开设置后可用 Esc 关闭', (function () { b.openSettings(); return $('settings').classList.contains('show'); })());
      key('Escape'); await sleep(10);
      ok('Esc 关闭设置面板', !$('settings').classList.contains('show'));
      b.setSfxVol(0.9); b.setBgmVol(0.8); b.setAmbVol(0.55);
      try { localStorage.removeItem('cb.settings.v1'); } catch (e) {}

      /* ---------- T22 v1.4：多角色 / 新手引导 / 每日挑战 / 意图池精英 ---------- */
      b.resetRecords(); b.resetDaily(); b.clearTutorialSeen();
      b.showTitle(); await sleep(20);
      ok('标题界面渲染 4 名角色，默认烬誓骑士（含生命与被动说明）',
        document.querySelectorAll('#charOpts .char-opt').length === 4 &&
        document.querySelector('#charOpts .char-opt.on').dataset.char === 'knight' &&
        document.querySelector('#charOpts .char-opt[data-char="pyromancer"]').textContent.indexOf('灰烬法师') >= 0 &&
        document.querySelector('#charOpts .char-opt[data-char="pyromancer"]').textContent.indexOf('灼烧') >= 0,
        document.querySelectorAll('#charOpts .char-opt').length);
      ok('pickChar 选中灰烬法师并高亮；未知角色被拒',
        b.pickChar('pyromancer') === true && b.getTitle().selectedChar === 'pyromancer' &&
        document.querySelector('#charOpts .char-opt[data-char="pyromancer"]').classList.contains('on') &&
        b.pickChar('nobody') === false && b.getTitle().selectedChar === 'pyromancer');
      $('titleStart').click(); await sleep(50);
      ok('首次从标题开局自动弹出新手引导（2 步，第 1 步）',
        b.getTutorial().open === true && b.getTutorial().total === 2 && b.getTutorial().step === 0 &&
        $('tutorial').classList.contains('show') && $('tutTitle').textContent.indexOf('欢迎') >= 0 && $('tutNext').textContent === '下一步',
        JSON.stringify(b.getTutorial()));
      $('tutNext').click(); await sleep(10);
      ok('新手引导「下一步」进入第 2 步（看懂敌人意图）', b.getTutorial().step === 1 && $('tutTitle').textContent.indexOf('意图') >= 0, $('tutTitle').textContent);
      $('tutSkip').click(); await sleep(10);
      ok('跳过引导：关闭弹层、标记已读、地图仍打开', b.getTutorial().open === false && b.getTutorial().seen === true && !$('tutorial').classList.contains('show') && $('mapView').classList.contains('show'));
      document.querySelector('#mapView .map-node.avail').click(); await sleep(50);
      s = b.getState();
      ok('灰烬法师开局：84/84 生命 / 玩家名灰烬法师 / 牌组 24 张（含狱火烙印）',
        b.getRun().charId === 'pyromancer' && s.player.maxHp === 84 && s.player.hp === 84 && s.player.name.indexOf('灰烬法师') >= 0 &&
        b.getRun().deck.length === 24 && b.getRun().deck.some(function (d) { return d.id === 'yuhuo'; }),
        JSON.stringify({ hp: s.player.hp, name: s.player.name, deck: b.getRun().deck.length }));
      patchUnit('enemy', { hp: 40, status: { strength: 0, vulnerable: 0, weak: 0, burn: 5, thorns: 0, charge: 0 } });
      await b.endTurn(); await sleep(30);
      s = b.getState();
      ok('灰烬法师被动：5 层灼烧结算 5+1=6 伤害（骨犬 40→34，层数 5→4）', s.enemy.hp === 34 && s.enemy.status.burn === 4, 'hp=' + s.enemy.hp + ' burn=' + s.enemy.status.burn);
      b.showTitle(); await sleep(20);
      b.toggleDaily();
      ok('每日挑战模式：标题标记 dailyMode、禁止选难度与切换角色、显示当日种子与进阶',
        b.getTitle().dailyMode === true && b.pickChar('bonewalker') === false && b.pickAsc(1) === false &&
        $('titleDaily').textContent.indexOf('退 出 每 日') >= 0 && $('titleStats').textContent.indexOf('每日挑战') >= 0 &&
        $('titleStats').textContent.indexOf('· 进阶 ') >= 0 && $('titleScreen').classList.contains('daily-on'),
        $('titleStats').textContent);
      var dcA = b.getDailyChallenge('2026-12-19'), dcB = b.getDailyChallenge('2026-12-19');
      ok('每日挑战种子确定：同一天两次调用一致、为 6 位数字、进阶在 0–2 轮换池',
        dcA.seed === dcB.seed && dcA.seed >= 100000 && dcA.seed <= 999999 &&
        window.BattleRules.DAILY_ASCENSION_POOL.indexOf(dcA.ascension) >= 0, JSON.stringify(dcA));
      b.toggleDaily();
      ok('退出每日挑战：恢复难度与角色选择', b.getTitle().dailyMode === false && $('titleDaily').textContent.indexOf('每 日 挑 战') >= 0);
      b.startRunChar('bonewalker', 12345, 0); await sleep(20);
      s = b.getState();
      ok('骸骨使徒开局：63/63 生命 / 战斗开始自带 1 层荆棘 / 玩家名骸骨使徒',
        b.getRun().charId === 'bonewalker' && s.player.maxHp === 63 && s.player.hp === 63 && s.player.status.thorns === 1 && s.player.name.indexOf('骸骨使徒') >= 0,
        JSON.stringify({ hp: s.player.hp, thorns: s.player.status.thorns, name: s.player.name }));
      b.startBattle('shade', 12345); await sleep(20);
      s = b.getState();
      ok('意图池精英「噬魂幽影」：88 血，首意图来自 pool（attack 11 / block 8 / weak 1）',
        s.enemy.id === 'shade' && s.enemy.maxHp === 88 && s.enemy.name === '噬魂幽影' &&
        ['attack', 'block', 'weak'].indexOf(s.intent.type) >= 0 &&
        ((s.intent.type === 'attack' && s.intent.base === 11) || (s.intent.type === 'block' && s.intent.base === 8) || (s.intent.type === 'weak' && s.intent.base === 1)),
        JSON.stringify(s.intent));
      b.openTutorial(true); await sleep(10);
      ok('重看新手引导：2 步，连续下一步到末步后关闭',
        b.getTutorial().open === true && b.tutorialGo(1) && b.getTutorial().step === 1 &&
        $('tutNext').textContent === '开始征程' && b.tutorialGo(1) && b.getTutorial().open === false,
        JSON.stringify(b.getTutorial()));
      b.clearTutorialSeen();

      /* ---------- T20b v1.5 R2：9 张新卡效果 / 4 名新敌人与新首领 ---------- */
      // 余烬回响：灼烧 3 + 抽 1
      b.startRun(12345); await sleep(20);
      patchUnit('enemy', { hp: 50 });
      b.setState({ hand: [{ uid: 'r1', id: 'huixiang' }, { uid: 'r2', id: 'zhanhun' }], energy: 3, drawPile: [{ uid: 'd1', id: 'heiyao' }], discardPile: [] });
      await b.playCard(0);
      s = b.getState();
      ok('余烬回响：能量 2 / 敌灼烧 3 / 抽 1 后手牌 2（含抽到的黑曜壁垒）',
        s.energy === 2 && s.enemy.status.burn === 3 && s.hand.length === 2 && s.hand.some(function (c) { return c.id === 'heiyao'; }),
        JSON.stringify({ en: s.energy, burn: s.enemy.status.burn, hand: s.hand.map(function (c) { return c.id; }) }));
      // 铁誓：护甲 5 + 抽 1
      b.startRun(12345); await sleep(20);
      b.setState({ hand: [{ uid: 'r3', id: 'tieyi' }], energy: 3, drawPile: [{ uid: 'd2', id: 'zhanhun' }], discardPile: [] });
      await b.playCard(0);
      s = b.getState();
      ok('铁誓：护甲 7（6 + 骑士被动 1）/ 能量 2 / 抽 1 手牌 1', s.player.block === 7 && s.energy === 2 && s.hand.length === 1 && s.hand[0].id === 'zhanhun',
        JSON.stringify({ block: s.player.block, en: s.energy, hand: s.hand.length }));
      // 余火壁垒：护甲 4 + 灼烧 3
      b.startRun(12345); await sleep(20);
      b.setState({ hand: [{ uid: 'r4', id: 'huobi' }], energy: 3, drawPile: [], discardPile: [] });
      await b.playCard(0);
      s = b.getState();
      ok('余火壁垒：护甲 4（3 + 骑士被动 1）/ 敌灼烧 3 / 能量 2', s.player.block === 4 && s.enemy.status.burn === 3 && s.energy === 2,
        JSON.stringify({ block: s.player.block, burn: s.enemy.status.burn, en: s.energy }));
      // 棘刃：伤害 5 + 自身荆棘 1
      b.startRun(12345); await sleep(20);
      patchUnit('enemy', { hp: 50 });
      b.setState({ hand: [{ uid: 'r5', id: 'jiren' }], energy: 3, drawPile: [], discardPile: [] });
      await b.playCard(0);
      s = b.getState();
      ok('棘刃：敌 50->45 / 自身荆棘 1 / 能量 2', s.enemy.hp === 45 && s.player.status.thorns === 1 && s.energy === 2,
        JSON.stringify({ hp: s.enemy.hp, thorns: s.player.status.thorns, en: s.energy }));
      // 反甲冲锋：2 费 伤害 10 + 荆棘 2
      b.startRun(12345); await sleep(20);
      patchUnit('enemy', { hp: 50 });
      b.setState({ hand: [{ uid: 'r6', id: 'fanjia' }], energy: 3, drawPile: [], discardPile: [] });
      await b.playCard(0);
      s = b.getState();
      ok('反甲冲锋：敌 50->40 / 自身荆棘 2 / 能量 1', s.enemy.hp === 40 && s.player.status.thorns === 2 && s.energy === 1,
        JSON.stringify({ hp: s.enemy.hp, thorns: s.player.status.thorns, en: s.energy }));
      // 血镰：2 费 6×2，吸血 50% 回复 6
      b.startRun(12345); await sleep(20);
      patchUnit('enemy', { hp: 50 });
      patchUnit('player', { hp: 50 });
      b.setState({ hand: [{ uid: 'r7', id: 'xuelian' }], energy: 3, drawPile: [], discardPile: [] });
      await b.playCard(0);
      s = b.getState();
      ok('血镰：敌 50->38（6×2）/ 玩家 50->56（吸血 50% 回复 6）/ 能量 1',
        s.enemy.hp === 38 && s.player.hp === 56 && s.energy === 1,
        JSON.stringify({ ehp: s.enemy.hp, php: s.player.hp, en: s.energy }));
      // 血月盛宴：3 费 9×2，吸血 50%（每段向上取整 5，共回复 10）
      b.startRun(12345); await sleep(20);
      patchUnit('enemy', { hp: 50 });
      patchUnit('player', { hp: 50 });
      b.setState({ hand: [{ uid: 'r8', id: 'xueyan' }], energy: 3, drawPile: [], discardPile: [] });
      await b.playCard(0);
      s = b.getState();
      ok('血月盛宴：敌 50->32（9×2）/ 玩家 50->60（吸血 50% 共回复 10）/ 能量 0',
        s.enemy.hp === 32 && s.player.hp === 60 && s.energy === 0,
        JSON.stringify({ ehp: s.enemy.hp, php: s.player.hp, en: s.energy }));
      // 荆棘王庭：护甲 8 + 荆棘 3 + 抽 1
      b.startRun(12345); await sleep(20);
      b.setState({ hand: [{ uid: 'r9', id: 'jingwang' }], energy: 3, drawPile: [{ uid: 'd3', id: 'zhanhun' }], discardPile: [] });
      await b.playCard(0);
      s = b.getState();
      ok('荆棘王庭：护甲 9（8 + 骑士被动 1）/ 荆棘 3 / 抽 1 手牌 1 / 能量 1',
        s.player.block === 9 && s.player.status.thorns === 3 && s.hand.length === 1 && s.hand[0].id === 'zhanhun' && s.energy === 1,
        JSON.stringify({ block: s.player.block, thorns: s.player.status.thorns, hand: s.hand.length, en: s.energy }));
      // 蓄能壁垒：护甲 3 + 蓄力 1
      b.startRun(12345); await sleep(20);
      b.setState({ hand: [{ uid: 'r10', id: 'chudun' }], energy: 3, drawPile: [], discardPile: [] });
      await b.playCard(0);
      s = b.getState();
      ok('蓄能壁垒：护甲 4（3 + 骑士被动 1）/ 蓄力 1 / 能量 2', s.player.block === 4 && s.player.status.charge === 1 && s.energy === 2,
        JSON.stringify({ block: s.player.block, charge: s.player.status.charge, en: s.energy }));
      // 9 张新卡卡面都能渲染中文描述且含各自关键词
      b.setState({
        hand: [
          { uid: 'v1', id: 'huixiang' }, { uid: 'v2', id: 'tieyi' }, { uid: 'v3', id: 'huobi' },
          { uid: 'v4', id: 'jiren' }, { uid: 'v5', id: 'fanjia' }, { uid: 'v6', id: 'xuelian' },
          { uid: 'v7', id: 'xueyan' }, { uid: 'v8', id: 'jingwang' }, { uid: 'v9', id: 'chudun' }
        ], energy: 3, drawPile: [], discardPile: []
      });
      var r2Descs = Array.prototype.map.call(document.querySelectorAll('#handArea .card .desc'), function (e) { return e.textContent; });
      ok('R2 新卡 9 张卡面描述齐全（灼烧/护盾/荆棘/吸血/蓄力关键词）',
        r2Descs.length === 9 &&
        r2Descs[0].indexOf('灼烧') >= 0 && r2Descs[1].indexOf('护甲') >= 0 && r2Descs[2].indexOf('灼烧') >= 0 &&
        r2Descs[3].indexOf('荆棘') >= 0 && r2Descs[4].indexOf('荆棘') >= 0 && r2Descs[5].indexOf('回复50%') >= 0 &&
        r2Descs[6].indexOf('回复50%') >= 0 && r2Descs[7].indexOf('荆棘') >= 0 && r2Descs[8].indexOf('蓄力') >= 0,
        r2Descs.join(' | '));

      // 泣血怨灵（普通 · 意图池）
      b.startBattle('wraith', 12346); await sleep(20);
      s = b.getState();
      ok('泣血怨灵：66 血 / 意图来自 pool / 立绘 wraith.png',
        s.enemy.id === 'wraith' && s.enemy.name === '泣血怨灵' && s.enemy.maxHp === 66 && s.enemy.hp === 66 &&
        ['attack', 'block', 'weak'].indexOf(s.intent.type) >= 0 &&
        ((s.intent.type === 'attack' && s.intent.base === 11) || (s.intent.type === 'block' && s.intent.base === 7) || (s.intent.type === 'weak' && s.intent.base === 1)) &&
        $('enemyActor').getAttribute('data-enemy') === 'wraith' && $('enemyActor').querySelector('img').getAttribute('src') === 'assets/enemies/wraith.png',
        JSON.stringify({ intent: s.intent, src: $('enemyActor').querySelector('img').getAttribute('src') }));
      // 余烬祭司（普通 · 意图池）
      b.startBattle('cultist', 12346); await sleep(20);
      s = b.getState();
      ok('余烬祭司：68 血 / 意图来自 pool（攻击 12·护甲 8·虚弱 1）/ 立绘 cultist.png',
        s.enemy.id === 'cultist' && s.enemy.name === '余烬祭司' && s.enemy.maxHp === 68 && s.enemy.hp === 68 &&
        ['attack', 'block', 'weak'].indexOf(s.intent.type) >= 0 &&
        ((s.intent.type === 'attack' && s.intent.base === 12) || (s.intent.type === 'block' && s.intent.base === 8) || (s.intent.type === 'weak' && s.intent.base === 1)) &&
        $('enemyActor').getAttribute('data-enemy') === 'cultist' && $('enemyActor').querySelector('img').getAttribute('src') === 'assets/enemies/cultist.png',
        JSON.stringify({ intent: s.intent, src: $('enemyActor').querySelector('img').getAttribute('src') }));
      // 血月女祭司（精英 · 意图池 · 半血狂怒 力量+2 荆棘+2）
      b.startBattle('priestess', 12348); await sleep(20);
      patchUnit('enemy', { hp: 45 });
      b.setState({ hand: [{ uid: 'p9', id: 'zhanhun' }], energy: 3, drawPile: [], discardPile: [] });
      await b.playCard(0);
      s = b.getState();
      ok('血月女祭司：100 血 / 半血狂怒 力量 2 + 荆棘 2 / 立绘 priestess.png',
        s.enemy.id === 'priestess' && s.enemy.name === '血月女祭司' && s.enemy.maxHp === 100 &&
        s.enemy.hp === 39 && s.enemy.phase2 === true && s.enemy.status.strength === 2 && s.enemy.status.thorns === 2 &&
        $('enemyActor').querySelector('img').getAttribute('src') === 'assets/enemies/priestess.png',
        JSON.stringify({ hp: s.enemy.hp, p2: s.enemy.phase2, str: s.enemy.status.strength, th: s.enemy.status.thorns }));
      // 永夜女皇·薇尔（首领 · 意图池）
      b.startBattle('veil', 12346); await sleep(20);
      s = b.getState();
      ok('永夜女皇·薇尔：190 血 / 首领 / 意图来自 pool（攻击 18·护甲 12·虚弱 2）/ 立绘 veil.png',
        s.enemy.id === 'veil' && s.enemy.name === '永夜女皇·薇尔' && s.enemy.maxHp === 190 && s.enemy.hp === 190 &&
        ['attack', 'block', 'weak'].indexOf(s.intent.type) >= 0 &&
        ((s.intent.type === 'attack' && s.intent.base === 18) || (s.intent.type === 'block' && s.intent.base === 12) || (s.intent.type === 'weak' && s.intent.base === 2)) &&
        $('enemyActor').getAttribute('data-enemy') === 'veil' && $('enemyActor').querySelector('img').getAttribute('src') === 'assets/enemies/veil.png',
        JSON.stringify({ intent: s.intent, src: $('enemyActor').querySelector('img').getAttribute('src') }));
      // 偶数种子地图纳入新敌人：12346 第三层普通战含 wraith、第四层含 cultist 与精英 shade；12348 第 4 层精英 priestess
      var map12346 = window.BattleRules.genMap(12346, 1);
      var map12348 = window.BattleRules.genMap(12348, 1);
      ok('R2 地图种子：12346 第三层普通战含 wraith、第四层含 cultist 与精英 shade；12348 第 4 层精英 priestess',
        map12346.nodes.some(function (n) { return n.kind === 'battle' && n.row === 3 && n.enemyId === 'wraith'; }) &&
        map12346.nodes.some(function (n) { return n.kind === 'battle' && n.row === 4 && n.enemyId === 'cultist'; }) &&
        map12346.nodes.some(function (n) { return n.kind === 'elite' && n.row === 4 && n.enemyId === 'shade'; }) &&
        map12348.nodes.some(function (n) { return n.kind === 'elite' && n.row === 4 && n.enemyId === 'priestess'; }),
        map12346.nodes.filter(function (n) { return n.kind === 'boss' || n.kind === 'elite'; }).map(function (n) { return n.id + ':' + n.enemyId; }).join(','));

      /* ---------- T20d R4：成就 / 图鉴 / 历史对局 / 自定义种子与分享码（v1.6） ---------- */
      // 前序开局会留下存档。为分享码和数字种子各准备空槽。
      for (var seedSlot = 1; seedSlot <= CardSave.maxSaveSlots(); seedSlot++) CardSave.clearSave(seedSlot);
      b.resetMetaProgress();
      b.showTitle();
      await sleep(30);
      ok('R4 标题界面新增入口：成就（0/38 徽标，v3.1 共 38 项）/ 图鉴 / 历史对局 / 自定义种子',
        $('titleScreen').classList.contains('show') && $('titleAchCount').textContent === '(0/38)' && !!$('titleAch') && !!$('titleCodex') && !!$('titleHistory') && !!$('titleSeed'), $('titleAchCount').textContent);
      $('titleAch').click(); await sleep(20);
      ok('成就弹层：打开显示 38 项（4 分组），初始 0 项解锁；关闭按钮可用',
        $('achView').classList.contains('show') && document.querySelectorAll('#achGrid .ach-item').length === 38 && document.querySelectorAll('#achGrid .ach-group').length === 4 && document.querySelectorAll('#achGrid .ach-item.unlocked').length === 0 &&
        $('achCount').textContent === '已解锁 0 / 38', $('achCount').textContent);
      $('achClose').click(); await sleep(20);
      ok('成就弹层关闭后移除 .show', !$('achView').classList.contains('show'));
      $('titleCodex').click(); await sleep(20);
      ok('图鉴弹层：卡牌页 53 张（含卡图）', $('codexView').classList.contains('show') && $('codexCount').textContent.indexOf('53 项') >= 0 &&
        document.querySelectorAll('#codexGrid .codex-card').length === 53 && !!document.querySelector('#codexGrid .codex-card img'), $('codexCount').textContent);
      $('codexTabs').querySelector('[data-tab="relics"]').click(); await sleep(10);
      ok('图鉴切遗物页：16 件（12 普通 + 4 首领）', document.querySelectorAll('#codexGrid .codex-card').length === 16 && $('codexCount').textContent.indexOf('16 项') >= 0 && $('codexGrid').textContent.indexOf('灰烬之心') >= 0 && $('codexGrid').textContent.indexOf('余烬王冠') >= 0 && $('codexGrid').textContent.indexOf('守誓铃') >= 0, $('codexCount').textContent);
      $('codexTabs').querySelector('[data-tab="potions"]').click(); await sleep(10);
      ok('图鉴切药水页：7 瓶', document.querySelectorAll('#codexGrid .codex-card').length === 7 && $('codexGrid').textContent.indexOf('火焰药剂') >= 0, $('codexCount').textContent);
      $('codexTabs').querySelector('[data-tab="enemies"]').click(); await sleep(10);
      ok('图鉴切敌人页：19 名（含蚀日魔君·阿撒兹、被借口的永夜女皇与第三幕新敌人立绘）', document.querySelectorAll('#codexGrid .codex-card').length === 19 && $('codexGrid').textContent.indexOf('蚀日魔君·阿撒兹') >= 0 && $('codexGrid').textContent.indexOf('被借口的永夜女皇') >= 0 && $('codexGrid').textContent.indexOf('墓誓祭司') >= 0 && $('codexGrid').textContent.indexOf('无昼之王') >= 0 && !!document.querySelector('#codexGrid .codex-card img'), $('codexCount').textContent);
      $('codexTabs').querySelector('[data-tab="keywords"]').click(); await sleep(10);
      ok('图鉴切关键词页：5 项（守护 / 连携 / 灼痕 / 余烬护盾 / 引爆）', document.querySelectorAll('#codexGrid .codex-card').length === 5 && $('codexCount').textContent.indexOf('关键词') >= 0 && $('codexGrid').textContent.indexOf('守护') >= 0 && $('codexGrid').textContent.indexOf('连携') >= 0 && $('codexGrid').textContent.indexOf('灼痕') >= 0, $('codexCount').textContent);
      $('codexTabs').querySelector('[data-tab="characters"]').click(); await sleep(10);
      ok('图鉴切角色页：4 名（含灰烬法师 / 骸骨使徒 / 灰烬行者与专属立绘）', document.querySelectorAll('#codexGrid .codex-card').length === 4 && $('codexGrid').textContent.indexOf('灰烬法师') >= 0 && $('codexGrid').textContent.indexOf('骸骨使徒') >= 0 && $('codexGrid').textContent.indexOf('灰烬行者') >= 0, $('codexCount').textContent);
      $('codexClose').click(); await sleep(20);
      ok('图鉴弹层关闭', !$('codexView').classList.contains('show'));
      $('titleHistory').click(); await sleep(20);
      ok('历史对局弹层：空记录时显示提示', $('historyView').classList.contains('show') && !!document.querySelector('#historyList .history-empty'), $('historyList').textContent);
      $('historyClose').click(); await sleep(20);
      $('titleSeed').click(); await sleep(20);
      $('seedInput').value = 'abc';
      $('seedStart').click(); await sleep(10);
      ok('自定义种子：非法输入 abc 拒绝开局并提示', $('seedView').classList.contains('show') && $('seedMsg').textContent.indexOf('无效输入') >= 0 && $('titleScreen').classList.contains('show'), $('seedMsg').textContent);
      $('seedInput').value = 'CB1.9ix.b0';
      $('seedStart').click(); await sleep(40);
      var runSeed = b.getRun();
      ok('分享码 CB1.9ix.b0 开局：种子 12345 / 骸骨使徒 / 标准 / 第 1 幕起点地图',
        !!runSeed && runSeed.seed === 12345 && runSeed.charId === 'bonewalker' && runSeed.ascension === 0 && runSeed.chapter === 1 && $('mapView').classList.contains('show') && !$('titleScreen').classList.contains('show') && !$('seedView').classList.contains('show'),
        JSON.stringify(runSeed && { seed: runSeed.seed, charId: runSeed.charId, asc: runSeed.ascension }));
      ok('当前征程分享码回算一致：CB1.9ix.b0', b.getShareCode() === 'CB1.9ix.b0', b.getShareCode());
      if (b.getTutorial().open) b.closeTutorial(true);
      b.showTitle(); await sleep(20);
      $('titleSeed').click(); await sleep(20);
      $('seedRandom').click(); await sleep(10);
      var randSeedVal = $('seedInput').value;
      ok('自定义种子：随机按钮生成 1–999999 数字种子', randSeedVal.length >= 1 && randSeedVal.length <= 6 && !isNaN(+randSeedVal) && +randSeedVal >= 1 && +randSeedVal <= 999999 && $('seedMsg').textContent.indexOf('随机种子') >= 0, randSeedVal);
      $('seedInput').value = '12346';
      $('seedStart').click(); await sleep(40);
      var runSeed2 = b.getRun();
      ok('数字种子 12346 开局：沿用标题当前角色（骸骨使徒）/ 标准 / 种子 12346', !!runSeed2 && runSeed2.seed === 12346 && runSeed2.charId === 'bonewalker' && runSeed2.chapter === 1 && $('mapView').classList.contains('show'),
        JSON.stringify(runSeed2 && { seed: runSeed2.seed, char: runSeed2.charId }));
      if (b.getTutorial().open) b.closeTutorial(true);
      document.querySelector('#mapView .map-node.avail').click(); await sleep(40);
      patchUnit('player', { hp: 1 });
      await b.endTurn(); await sleep(40);
      ok('自定义种子局败北：结算写入历史（1 局 lose · 种子 12346）+ 分享码 CB1.9iy.b0',
        $('result').classList.contains('show') && b.getHistory().list.length === 1 && b.getHistory().list[0].result === 'lose' && b.getHistory().list[0].seed === 12346 &&
        $('resultShare') && $('resultShare').textContent.indexOf('CB1.9iy.b0') >= 0, $('resultExtra') && $('resultExtra').textContent);
      var histSaved = null;
      try { histSaved = JSON.parse(localStorage.getItem('cb.history.v1')); } catch (e) {}
      ok('历史与成就写入 localStorage（cb.history.v1 / cb.ach.v1 清洗后结构）', !!histSaved && histSaved.list.length === 1 && histSaved.list[0].seed === 12346 && !!localStorage.getItem('cb.ach.v1'), String(localStorage.getItem('cb.history.v1')).slice(0, 120));
      $('resultHome').click(); await sleep(30);
      $('titleHistory').click(); await sleep(20);
      ok('历史对局弹层：展示最近 1 局（败北 / 骸骨使徒 / 种子 12346 / 分享码 CB1.9iy.b0）',
        $('historyView').classList.contains('show') && document.querySelectorAll('#historyList .history-item').length === 1 && $('historyList').textContent.indexOf('败北') >= 0 &&
        $('historyList').textContent.indexOf('CB1.9iy.b0') >= 0 && $('historyCount').textContent.indexOf('1 / 20') >= 0, $('historyList').textContent);
      $('historyClose').click(); await sleep(20);
      /* ---------- T20c R5：专属立绘 + 二阶段配乐变体（v1.7） ---------- */
      var charsR5 = b.getCharacters();
      ok('R5 角色专属立绘：骑士 knight.png / 灰烬法师 pyromancer.png / 骸骨使徒 bonewalker.png（不再共用）',
        charsR5.knight.portrait === 'assets/knight.png' && charsR5.pyromancer.portrait === 'assets/pyromancer.png' && charsR5.bonewalker.portrait === 'assets/bonewalker.png',
        [charsR5.knight.portrait, charsR5.pyromancer.portrait, charsR5.bonewalker.portrait].join(' , '));
      ok('R5 噬魂幽影独立立绘 shade.png（不再复用 guard.png）', en.shade.portrait === 'assets/enemies/shade.png', en.shade.portrait);
      var r5paths = ['assets/knight.png', 'assets/pyromancer.png', 'assets/bonewalker.png', 'assets/enemies/shade.png'];
      var r5dims = [];
      for (var ri = 0; ri < r5paths.length; ri++) {
        var rim = new Image();
        await new Promise(function (res) {
          var rt = setTimeout(res, 1500);
          rim.onload = function () { clearTimeout(rt); res(); };
          rim.onerror = function () { clearTimeout(rt); res(); };
          rim.src = r5paths[ri];
        });
        r5dims.push(rim.naturalWidth + 'x' + rim.naturalHeight);
      }
      ok('R5 四张专属立绘均可加载（新增三张 768x1024，骑士原图 1254x1881）', r5dims.length === 4 && r5dims[0].indexOf('0x') !== 0 && r5dims.slice(1).every(function (d) { return d === '768x1024'; }), r5dims.join(' '));
      b.startBattle('shade', 12346); await sleep(20);
      ok('噬魂幽影战：立绘 shade.png / data-enemy=shade / 二阶段配乐变体 shade（未狂怒时不激活）',
        $('enemyActor').getAttribute('data-enemy') === 'shade' && $('enemyActor').querySelector('img').getAttribute('src') === 'assets/enemies/shade.png' &&
        b.getAudio().bgmStyle === 'shade' && b.getAudio().phase2 === false && b.getAudio().phase2Variant === null, JSON.stringify(b.getAudio()));
      patchUnit('enemy', { hp: 45 });
      b.setState({ hand: [{ uid: 'r5a', id: 'zhanhun' }], energy: 3, drawPile: [], discardPile: [] });
      await b.playCard(0);
      ok('噬魂幽影半血狂怒 → 二阶段配乐变体 phase2Variant=shade', b.getState().enemy.phase2 === true && b.getAudio().phase2 === true && b.getAudio().phase2Variant === 'shade', JSON.stringify(b.getAudio()));
      b.startBattle('eclipse', 12345); await sleep(20);
      ok('蚀日魔君战：二阶段配乐变体 eclipse（未狂怒时 phase2Variant=null）', b.getAudio().bgmStyle === 'eclipse' && b.getAudio().phase2 === false && b.getAudio().phase2Variant === null, JSON.stringify(b.getAudio()));
      patchUnit('enemy', { hp: 104 });
      b.setState({ hand: [{ uid: 'r5b', id: 'zhanhun' }], energy: 3, drawPile: [], discardPile: [] });
      await b.playCard(0);
      ok('蚀日魔君半血狂怒 → 二阶段配乐变体 phase2Variant=eclipse', b.getState().enemy.phase2 === true && b.getAudio().phase2Variant === 'eclipse', JSON.stringify(b.getAudio()));
      b.startBattle('molge', 12345); await sleep(20);
      ok('其余敌人二阶段配乐保持 default 原版层', b.getAudio().bgmStyle === 'default' && b.getAudio().phase2Variant === null, JSON.stringify(b.getAudio()));
      /* ---------- T20e R6：语言 / 色盲配色 / UI 缩放 / 触屏与键盘 / PWA（v1.7） ---------- */
      b.startBattle('molge', 12345); await sleep(30);
      var pwaInfo = b.getPwaInfo();
      ok('R6 PWA：manifest 链接 / theme-color / Service Worker 支持标记 / 允许缩放（maximum-scale=5）',
        pwaInfo.manifestHref.indexOf('manifest.webmanifest') >= 0 && pwaInfo.themeColor === '#16122b' && pwaInfo.swSupported === true &&
        document.querySelector('meta[name="viewport"]').content.indexOf('maximum-scale=5') >= 0 &&
        document.querySelector('meta[name="viewport"]').content.indexOf('user-scalable=no') < 0, JSON.stringify(pwaInfo));
      ok('R6 触屏与无障碍：viewport-fit=cover / 手牌 tabindex=0 与 aria-label',
        document.querySelector('meta[name="viewport"]').content.indexOf('viewport-fit=cover') >= 0 &&
        !!document.querySelector('#handArea .card[tabindex="0"][aria-label]') &&
        document.querySelector('#handArea .card').getAttribute('aria-label').indexOf('费用') >= 0,
        document.querySelector('#handArea .card') && document.querySelector('#handArea .card').getAttribute('aria-label'));
      var noticeCloseEl = document.getElementById('v30NoticeClose');
      if (noticeCloseEl && $('v30Notice') && $('v30Notice').classList.contains('show')) { noticeCloseEl.click(); await sleep(30); }
      await sleep(1200);
      var firstCardEl = document.querySelector('#handArea .card');
      var firstUid = firstCardEl.dataset.uid;
      firstCardEl.focus();
      firstCardEl.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter', bubbles: true, cancelable: true }));
      await sleep(20);
      ok('R6 键盘选牌：聚焦手牌按 Enter / Space 选中并抬起（再按取消）', !!document.querySelector('#handArea .card.selected[data-uid="' + firstUid + '"]'), JSON.stringify({ activeIsCard: document.activeElement === firstCardEl, active: document.activeElement && (document.activeElement.className || document.activeElement.tagName), connected: firstCardEl.isConnected, uid: firstUid, inHand: b.getState().hand.some(function (c) { return c.uid === firstUid; }), selected: document.querySelector('#handArea .card.selected') && document.querySelector('#handArea .card.selected').dataset.uid, body: document.body.className, intro: $('intro') && $('intro').className, hand: b.getState().hand.map(function (c) { return c.uid; }).join(',') }));
      var selCardEl = document.querySelector('#handArea .card.selected');
      if (selCardEl) selCardEl.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true, cancelable: true }));
      await sleep(20);
      ok('R6 键盘选牌：再按 Space 取消选中', !document.querySelector('#handArea .card.selected'));
      await sleep(1000);   // 等开战演出预设轻提示（2.2s 自动淡出）结束，再检查语言切换后的可见界面
      b.setLang('en'); await sleep(120);
      var cjkRe = /[\u4e00-\u9fff]/;
      var elVisible = function (el) {
        if (!el || !el.getClientRects || !el.getClientRects().length) return false;
        if (el.closest && el.closest('.sr-only,.v26-sr-only,[aria-hidden="true"]')) return false;
        var toast = el.closest && el.closest('#v24PresetToast');
        if (toast && !toast.classList.contains('show')) return false;
        if (el.checkVisibility && !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
        return true;
      };
      var bodyWalk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      var cjkLeft = [];
      var tn;
      while ((tn = bodyWalk.nextNode())) {
        var pn = tn.parentNode;
        if (pn && pn.tagName && (pn.tagName === 'SCRIPT' || pn.tagName === 'STYLE' || pn.tagName === 'NOSCRIPT')) continue;
        if (!elVisible(pn)) continue;
        var tv = (tn.nodeValue || '').trim();
        if (tv && cjkRe.test(tv)) cjkLeft.push(tv);
      }
      var attrLeft = [];
      document.querySelectorAll('[title],[placeholder],[aria-label],[alt]').forEach(function (el) {
        if (!elVisible(el)) return;
        ['title', 'placeholder', 'aria-label', 'alt'].forEach(function (a) {
          var av = el.getAttribute(a);
          if (av && cjkRe.test(av)) attrLeft.push(a + '=' + av);
        });
      });
      ok('R6 i18n：切英文后当前可见战斗界面无中文残留（文本节点 + title/placeholder/aria-label/alt；隐藏面板不计）',
        b.getLang() === 'en' && document.documentElement.lang === 'en' && document.body.classList.contains('lang-en') &&
        $('endTurn').textContent === 'End Turn' && cjkLeft.length === 0 && attrLeft.length === 0,
        'cjk=' + cjkLeft.slice(0, 12).join(' || ') + ' attrs=' + attrLeft.slice(0, 8).join(' || '));
      var enRun = b.getRun();
      ok('R6 i18n：英文界面下 HUD / 状态 / 手牌 / 敌人意图可读（End Turn / Act / Floor / Block / HP）',
        $('runHud').textContent.indexOf('Act ') >= 0 && $('runHud').textContent.indexOf('Floor ') >= 0 &&
        $('playerPanel').textContent.indexOf('Block') >= 0 && $('handArea').textContent.indexOf('Deal ') >= 0,
        $('runHud').textContent.slice(0, 90));
      b.setLang('zh'); await sleep(100);
      ok('R6 i18n：切回中文完整还原（结束回合 / 第 1/3 幕 / 卡牌名）',
        b.getLang() === 'zh' && document.documentElement.lang === 'zh-CN' && $('endTurn').textContent === '结束回合' &&
        $('runHud').textContent.indexOf('第 1/3 幕') >= 0 && $('handArea').textContent.indexOf('造成 ') >= 0 && document.title.indexOf('烬誓骑士') >= 0,
        $('runHud').textContent.slice(0, 60));
      b.setColorblind(true); await sleep(20);
      ok('R6 色盲友好配色：开启后 body.colorblind + css 变量覆盖 + 写入 settings.colorblind', document.body.classList.contains('colorblind') && b.getColorblind() === true && b.getSettings().colorblind === true && b.readStoredSettings().colorblind === true);
      b.setColorblind(false); await sleep(10);
      ok('R6 色盲友好配色：关闭恢复默认', !document.body.classList.contains('colorblind') && b.getColorblind() === false && b.getSettings().colorblind === false);
      b.setUiScale(1.15); await sleep(20);
      var z115 = document.body.style.zoom;
      b.setUiScale(0.85); await sleep(20);
      var z085 = document.body.style.zoom;
      b.setUiScale(1); await sleep(20);
      ok('R6 界面缩放：1.15 / 0.85 生效并持久化，回标准清空 zoom', z115 === '1.15' && z085 === '0.85' && b.getUiScale() === 1 && document.body.style.zoom === '' && b.getSettings().uiScale === 1 && b.readStoredSettings().uiScale === 1, z115 + ' / ' + z085);
      b.openSettings();
      var onLang = document.querySelector('#langOpts .seg-opt.on');
      var onScale = document.querySelector('#scaleOpts .seg-opt.on');
      ok('R6 设置面板：语言 / 色盲 / 缩放控件同步当前状态', !!onLang && onLang.dataset.lang === 'zh' && !!onScale && onScale.dataset.scale === '1' && !$('setColorblind').classList.contains('on'));
      b.closeSettings();
      /* ---------- T21 收尾 ---------- */
      await sleep(30);
      ok('运行期零报错', errors.length === 0, errors.join(' ; '));
      finish();
    } catch (err) {
      errors.push('fatal: ' + ((err && err.stack) || err));
      finish(String(err));
    }
  })();
})();
`;

/* ---------------- 主流程 ---------------- */
function main() {
  const browser = findBrowser();
  if (!browser) {
    console.error('未找到 Chrome / Edge，可用环境变量 CHROME_PATH 指定浏览器路径');
    process.exit(2);
  }
  const html = fs.readFileSync(SRC, 'utf8');
  const idx = html.lastIndexOf('</body>');
  if (idx < 0) { console.error('index.html 缺少 </body>'); process.exit(2); }
  const injected = html.slice(0, idx) +
    '\n<pre id="e2e-out" style="display:none">PENDING</pre>\n<script>' + HARNESS + '</script>\n' + html.slice(idx);
  fs.writeFileSync(TMP_PAGE, injected, 'utf8');

  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'card-e2e-'));
  const fileUrl = 'file:///' + encodeURI(TMP_PAGE.replace(/\\/g, '/'));
  let out = '';
  try {
    const r = spawnSync(browser, [
      '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--mute-audio',
      '--user-data-dir=' + profile, '--window-size=1600,1000',
      '--virtual-time-budget=' + BUDGET_MS, '--dump-dom', fileUrl
    ], { encoding: 'utf8', maxBuffer: 128 * 1024 * 1024, timeout: 240000 });
    out = r.stdout || '';
    if (!out && r.stderr) console.error(r.stderr.slice(0, 800));
  } finally {
    try { fs.unlinkSync(TMP_PAGE); } catch (e) {}
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
  }

  const m = /<pre[^>]*id="e2e-out"[^>]*>([\s\S]*?)<\/pre>/.exec(out);
  const raw = m ? m[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&') : '';
  if (!m || raw === 'PENDING' || !raw.trim()) {
    console.error('未拿到测试输出（页面可能未跑完或浏览器启动失败）');
    process.exit(1);
  }
  let data;
  try {
    data = JSON.parse(raw);
  } catch (e) {
    console.error('结果不是合法 JSON：' + raw.slice(0, 300));
    process.exit(1);
  }

  let pass = 0, fail = 0;
  for (const r of data.results) {
    if (r.pass) { pass++; console.log('  \u2714 ' + r.name + (r.detail ? '  [' + r.detail + ']' : '')); }
    else { fail++; console.log('  \u2718 ' + r.name + '  [' + r.detail + ']'); }
  }
  if (data.fatal) console.log('  fatal: ' + data.fatal);
  if (data.errors && data.errors.length) console.log('  errors: ' + data.errors.join(' | '));
  console.log('\nE2E: ' + pass + ' passed, ' + fail + ' failed, ' + data.results.length + ' total');
  process.exit(fail ? 1 : 0);
}

main();

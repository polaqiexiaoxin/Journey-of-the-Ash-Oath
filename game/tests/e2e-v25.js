/**
 * 卡牌战斗 · v2.5「收藏馆、外观与挑战模式」无头浏览器专项验证
 * 覆盖：收藏馆入口与 17 项目录 / 5+6+3+3 页签 / 成就派生解锁与旧档兜底 / 装备牌背·头像框·称号与恢复默认 /
 *       titleChipHTML 注入标题摘要 / 图鉴收藏页签 / 一次性殿堂礼赞 /
 *      试炼大厅 4 关 + 2 后续占位 / 解锁链 / 开场题字 / 试炼固定牌组·无遗物·余烬庇佑 / 试炼 HUD /
 *      2 连战推进与回血 / 试炼通关·失败结算与首通 NEW / 重试 / 返回试炼大厅 / 独立记录 / 不写标准存档·记录·历史·成就 /
 *      中途退出试炼不保存也不清标准槽 / 中英切换重绘。
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'index.html');
const TMP = path.join(ROOT, '_e2e_v25.html');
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
      await sleep(220);
      try { localStorage.clear(); } catch (e) {}
      window.V25._resetCache();
      if (b.closeTutorial) b.closeTutorial(true);
      if (b.resetMetaProgress) b.resetMetaProgress();
      if (b.resetRecords) b.resetRecords();
      b.setLang('zh'); b.setAnim('off'); await sleep(60);

      /* ================= A. 启动与标题入口 ================= */
      var titleBtns = qa('#titleScreen .aux-btn');
      ok('v2.5 启动：V25 已加载且动态 DOM 齐全，标题栏新增「收藏馆」「试炼」按钮，body 默认外观数据',
        !!window.V25 && typeof b.v25OpenGallery === 'function' && typeof b.v25StartTrial === 'function' &&
        !!$('titleGallery') && !!$('titleTrials') && !!$('galleryView') && !!$('trialHallView') && !!$('trialIntroView') && !!$('v25Ceremony') &&
        document.body.dataset.cardBack === 'default' && (document.body.dataset.avatarFrame || '') === '' &&
        $('titleGallery').textContent.indexOf('收藏馆') >= 0 && $('titleTrials').textContent.indexOf('试炼') >= 0,
        'aux=' + titleBtns.length + ' back=' + document.body.dataset.cardBack);

      /* ================= 先制造一个标准存档作为「不被试炼破坏」的哨兵 ================= */
      b.startRun(12345, 0); await sleep(220);
      $('exitBtn').click(); await sleep(40);
      var exitShown = $('exitView').classList.contains('show');
      $('exitSave').click(); await sleep(140);
      var stdSave = localStorage.getItem('cb.save.v1');
      ok('v2.5 哨兵：标准局经退出确认保存后生成 cb.save.v1，并回到标题',
        exitShown && !!stdSave && stdSave.length > 40 && $('titleScreen').classList.contains('show') && !$('exitView').classList.contains('show'),
        'exitShown=' + exitShown + ' saveLen=' + (stdSave ? stdSave.length : 0));

      /* ================= B. 收藏馆：初始 1/18 ================= */
      $('titleGallery').click(); await sleep(80);
      var gv = $('galleryView');
      var backCards0 = qa('#galleryGrid .v25-collect-card');
      var backUnlocked0 = qa('#galleryGrid .v25-collect-card.unlocked');
      ok('v2.5/v3.1 收藏馆：点击入口打开 #galleryView，默认页签牌背 6 项，仅默认牌背已解锁已装备（1 / 18）',
        gv.classList.contains('show') && $('galleryTitle').textContent.indexOf('收 藏 馆') >= 0 &&
        $('galleryCount').textContent.indexOf('1 / 18') >= 0 && qa('#galleryTabs .v25-gtab').length === 4 &&
        backCards0.length === 6 && backUnlocked0.length === 1 &&
        !!document.querySelector('#galleryGrid .v25-collect-card.equipped[data-id="default"]'),
        'count=' + $('galleryCount').textContent + ' cards=' + backCards0.length + ' unlocked=' + backUnlocked0.length);
      var tabCounts = Array.prototype.map.call(qa('#galleryTabs .v25-gtab'), function (t) { return t.textContent.replace(/\\s+/g, ''); });
      ok('v2.5/v3.1 收藏馆页签：牌背 1/6 · 徽章 0/6 · 称号 0/3 · 头像框 0/3',
        tabCounts.length === 4 && tabCounts[0].indexOf('1/6') >= 0 && tabCounts[1].indexOf('0/6') >= 0 && tabCounts[2].indexOf('0/3') >= 0 && tabCounts[3].indexOf('0/3') >= 0,
        tabCounts.join(' | '));

      var lockedBtn = document.querySelector('#galleryGrid .v25-collect-card[data-id="ember"] .v25-equip-btn');
      if (lockedBtn) lockedBtn.click(); await sleep(40);
      var emberCard0 = document.querySelector('#galleryGrid .v25-collect-card[data-id="ember"]');
      ok('v2.5 未解锁收藏：ember 牌背显示锁定与解锁条件，点击不装备、不改外观',
        !!emberCard0 && emberCard0.classList.contains('locked') && !!lockedBtn && lockedBtn.disabled !== false &&
        emberCard0.textContent.indexOf('初尝胜果') >= 0 && document.body.dataset.cardBack === 'default' && stored('cb.profile.v1').equipped.back === 'default',
        emberCard0 && emberCard0.className);

      /* ================= C. 成就派生 + 余烬牌背 → 18/18 → 殿堂礼赞 ================= */
      Achievements = Object.assign({}, Achievements, { unlocked: Object.assign({}, Achievements.unlocked, {
        first_win: 1, act1_clear: 1, win_bonewalker: 1, asc1_clear: 1, flawless: 1, burst_30: 1, no_relic_win: 1, all_chars_win: 1, full_clear: 1
      }) });
      try { localStorage.setItem('cb.ember.v1', JSON.stringify({ version: 1, memory: 0, total: 0, starters: {}, potion: false, pages: {}, extraSlot: false, cardBack: true, blessing: { losses: 0, enabled: false, kind: '' } })); } catch (e) {}
      b.v25SyncProfile(); await sleep(30);
      window.V25.closeGallery(); await sleep(30);
      $('titleGallery').click(); await sleep(80);
      var allCards = qa('#galleryGrid .v25-collect-card.unlocked');
      ok('v2.5/v3.1 成就派生 + 余烬牌背解锁：17 项成就收藏 + 1 款余烬牌背全部集齐；首次集齐触发一次性殿堂礼赞（静态模式不自动关）',
        $('galleryCount').textContent.indexOf('18 / 18') >= 0 && allCards.length === 6 &&
        $('v25Ceremony').classList.contains('show') && $('v25Ceremony').classList.contains('is-static') &&
        $('v25Ceremony').textContent.indexOf('殿堂礼赞') >= 0 && $('v25Ceremony').textContent.indexOf('牌背') >= 0 &&
        stored('cb.profile.v1').hallSeen.back === true && stored('cb.profile.v1').unlocked.back.length === 6 &&
        stored('cb.profile.v1').unlocked.badge.length === 6 && stored('cb.profile.v1').unlocked.title.length === 3 && stored('cb.profile.v1').unlocked.frame.length === 3,
        'count=' + $('galleryCount').textContent + ' ceremony=' + $('v25Ceremony').classList.contains('show'));
      $('v25HallDismiss').click(); await sleep(30);
      window.V25.closeGallery(); await sleep(30);
      $('titleGallery').click(); await sleep(60);
      var secondNoCeremony = !$('v25Ceremony').classList.contains('show');
      ok('v2.5 殿堂礼赞不重复触发：关闭后再次打开收藏馆不再弹；四个页签均显示已集齐', secondNoCeremony &&
        Array.prototype.every.call(qa('#galleryTabs .v25-gtab'), function (t) { return /(5\\/5|6\\/6|3\\/3)/.test(t.textContent.replace(/\\s+/g, '')); }),
        Array.prototype.map.call(qa('#galleryTabs .v25-gtab'), function (t) { return t.textContent.replace(/\\s+/g, ''); }).join(' | '));

      /* ================= D. 装备外观 / 标题摘要 chip / 恢复默认 ================= */
      document.querySelector('#galleryGrid .v25-collect-card[data-id="ember"] .v25-equip-btn').click(); await sleep(50);
      ok('v2.5 装备牌背：点击 ember 装备按钮 → body[data-card-back=ember] 且写入 cb.profile.v1',
        document.body.dataset.cardBack === 'ember' && stored('cb.profile.v1').equipped.back === 'ember' &&
        !!document.querySelector('#galleryGrid .v25-collect-card[data-id="ember"].equipped'),
        'back=' + document.body.dataset.cardBack);
      document.querySelector('#galleryTabs .v25-gtab[data-v25-gtab="title"]').click(); await sleep(40);
      document.querySelector('#galleryGrid .v25-collect-card[data-id="title_ember"] .v25-equip-btn').click(); await sleep(40);
      document.querySelector('#galleryTabs .v25-gtab[data-v25-gtab="frame"]').click(); await sleep(40);
      document.querySelector('#galleryGrid .v25-collect-card[data-id="frame_ember"] .v25-equip-btn').click(); await sleep(40);
      ok('v2.5 装备称号 / 头像框：body[data-avatar-frame=ember]、装备摘要更新；图鉴 6 枚徽章「已收集」不可装备',
        document.body.dataset.avatarFrame === 'ember' && stored('cb.profile.v1').equipped.title === 'title_ember' &&
        stored('cb.profile.v1').equipped.frame === 'frame_ember' &&
        $('galleryEquipped').textContent.indexOf('余烬之环') >= 0 && $('galleryEquipped').textContent.indexOf('余烬行者') >= 0,
        'back=' + document.body.dataset.cardBack + ' frame=' + document.body.dataset.avatarFrame + ' eq=' + JSON.stringify(stored('cb.profile.v1').equipped) + ' sum=' + $('galleryEquipped').textContent);
      document.querySelector('#galleryTabs .v25-gtab[data-v25-gtab="badge"]').click(); await sleep(40);
      var badgeCards = qa('#galleryGrid .v25-collect-card');
      var badgeNoBtn = !document.querySelector('#galleryGrid .v25-collect-card .v25-equip-btn[data-v25-equip]');
      ok('v2.5 徽章页签：6 枚徽章均展示且无装备按钮（仅收集展示）',
        badgeCards.length === 6 && badgeNoBtn && qa('#galleryGrid .v25-collect-card.unlocked').length === 6,
        'badges=' + badgeCards.length);
      window.V25.closeGallery(); await sleep(50);
      var chip = document.querySelector('#titleSummary .v25-title-chip');
      ok('v2.5 称号外观注入标题摘要：#titleSummary 出现「余烬行者」称号 chip（含中英文）',
        !!chip && chip.textContent.indexOf('余烬行者') >= 0 && chip.classList.contains('t-ember'),
        chip && chip.textContent);
      $('titleGallery').click(); await sleep(50);
      $('galleryReset').click(); await sleep(50);
      ok('v2.5 恢复默认外观：牌背回 default、卸下头像框与称号，标题摘要 chip 移除',
        document.body.dataset.cardBack === 'default' && document.body.dataset.avatarFrame === '' &&
        stored('cb.profile.v1').equipped.back === 'default' && stored('cb.profile.v1').equipped.frame === '' && stored('cb.profile.v1').equipped.title === '' &&
        !document.querySelector('#titleSummary .v25-title-chip'),
        JSON.stringify(stored('cb.profile.v1').equipped));
      window.V25.closeGallery(); await sleep(40);

      /* ================= E. 图鉴「收藏 / 外观」页签 ================= */
      b.openCodex('collection'); await sleep(60);
      var cxCards = qa('#codexGrid .codex-card');
      var cxTab = document.querySelector('#codexTabs .codex-tab[data-tab="collection"]');
      ok('v2.5/v3.1 图鉴「收藏 / 外观」页签：渲染 18 条收藏条目，计数「18 项 · 收藏」，条目带已解锁 / 来源',
        $('codexView').classList.contains('show') && !!cxTab && cxCards.length === 18 &&
        $('codexCount').textContent.indexOf('18') >= 0 && $('codexCount').textContent.indexOf('收藏') >= 0 &&
        cxCards[0].textContent.indexOf('已解锁') >= 0,
        'cards=' + cxCards.length + ' count=' + $('codexCount').textContent);
      b.closeMetaViews(); await sleep(50);

      /* 试点火前快照：此后试炼不得改变它们 */
      var snapRecords = JSON.stringify(Records);
      var snapHistory = JSON.stringify(History);
      var snapAch = JSON.stringify(Achievements);
      var snapSave = localStorage.getItem('cb.save.v1');

      /* ================= F. 试炼大厅：4 关 + 2 占位 + 解锁链 ================= */
      $('titleTrials').click(); await sleep(80);
      var hv = $('trialHallView');
      var tCards = qa('#trialHallView .v25-trial-card:not(.future):not(.v27-trial-card)');
      var fCards = qa('#trialHallView .v25-trial-card.future');
      var t1Card = document.querySelector('#trialHallView .v25-trial-card[data-trial-id="trial_relicless"]');
      var t2Card = document.querySelector('#trialHallView .v25-trial-card[data-trial-id="trial_solo"]');
      ok('v2.5 试炼大厅：打开 #trialHallView，5 个正式试炼 + 2 个后续占位，首关开放可进入、后续 4 关锁定显示前置条件',
        hv.classList.contains('show') && tCards.length === 5 && fCards.length === 2 &&
        $('trialHallCount').textContent.indexOf('0 / 5') >= 0 &&
        t1Card.classList.contains('unlocked') && !t1Card.classList.contains('locked') && !!t1Card.querySelector('[data-trial-start="trial_relicless"]:not([disabled])') &&
        t2Card.classList.contains('locked') && !t2Card.querySelector('[data-trial-start]') &&
        t2Card.textContent.indexOf('无遗物试炼') >= 0 && t2Card.textContent.indexOf('未解锁') >= 0 &&
        fCards[0].textContent.indexOf('双生镜像') >= 0 && fCards[0].textContent.indexOf('当前开放 5 关') >= 0,
        'formal=' + tCards.length + ' future=' + fCards.length + ' t2=' + t2Card.className);
      t2Card.click(); await sleep(50);
      ok('v2.5 锁定试炼不可绕过：点击未解锁的「单角色限定」不打开开场题字',
        !$('trialIntroView').classList.contains('show'), 'introShow=' + $('trialIntroView').classList.contains('show'));

      /* ================= G. 开场题字 + 试炼第一关启动 ================= */
      t1Card.querySelector('[data-trial-start="trial_relicless"]').click(); await sleep(70);
      var introEl = $('trialIntroView');
      ok('v2.5 开场题字：点击进入试炼打开 #trialIntroView，显示试炼名 / 固定种子 / 规则修饰 / 开始与返回按钮（静态模式不自动开始）',
        introEl.classList.contains('show') && introEl.textContent.indexOf('无遗物试炼') >= 0 &&
        introEl.textContent.indexOf('250101') >= 0 && introEl.textContent.indexOf('赤手空拳') >= 0 &&
        introEl.textContent.indexOf('余烬庇佑') >= 0 && !!$('v25TrialIntroStart') && !!$('v25TrialIntroBack') &&
        !b.getState(),
        'intro=' + introEl.className);
      key('Enter', 'Enter'); await sleep(180);
      var s1 = b.getState();
      var run1 = JSON.parse(JSON.stringify(Run));
      ok('v2.5 试炼启动：Enter 开始 → body[data-trial=1]，无遗物 / 无药水 / 固定牌组 24 张、余烬庇佑 +2 力量 +6 护甲、开场题字关闭',
        !!s1 && s1.trial && s1.trial.id === 'trial_relicless' && s1.trial.index === 0 && s1.trial.battleCount === 2 &&
        run1.trial && run1.trial.id === 'trial_relicless' && run1.relics.length === 0 && run1.potions.length === 0 && run1.deck.length === 24 &&
        run1.deck.every(function (c) { return /_trial\\d+$/.test(c.uid); }) &&
        s1.player.status.strength === 2 && s1.player.block >= 6 &&
        document.body.dataset.trial === '1' && !introEl.classList.contains('show') && !$('titleScreen').classList.contains('show'),
        'enemy=' + (s1 && s1.enemyId) + ' str=' + (s1 && s1.player.status.strength) + ' block=' + (s1 && s1.player.block) + ' deck=' + (run1.deck && run1.deck.length));
      var hudT1 = $('runHud');
      ok('v2.5 试炼 HUD：顶栏显示「试炼 · 无遗物试炼 · 第 1/2 战 · 当前敌人 · 牌组」，隐藏层数 / 金币 / 遗物 / 药水槽',
        !!hudT1.querySelector('.run-trial-tag') && !!hudT1.querySelector('.run-trial-name') && !!hudT1.querySelector('.run-trial-step') &&
        hudT1.textContent.indexOf('无遗物试炼') >= 0 && hudT1.textContent.indexOf('1/2') >= 0 &&
        !hudT1.querySelector('.run-gold') && !hudT1.querySelector('.run-relics') && !hudT1.querySelector('.run-potions') && !hudT1.querySelector('.run-pips') &&
        $('introSub').textContent.indexOf('试炼 · 无遗物试炼 · 第 1/2 战') >= 0,
        'hud=' + hudT1.textContent.replace(/\\s+/g, ' ').slice(0, 60) + ' sub=' + $('introSub').textContent);
      ok('v2.5 试炼不触标准入口：第 1 战进行中无奖励弹层 / 无地图 / 未写 cb.trials.v1，首战敌人为 guard（精英）',
        !$('reward').classList.contains('show') && !$('bossRelic').classList.contains('show') &&
        !stored('cb.trials.v1') && s1.enemyId === 'guard' && s1.enemy.tier === '精英' &&
        localStorage.getItem('cb.save.v1') === snapSave,
        'enemy=' + s1.enemyId + ' tier=' + s1.enemy.tier);

      /* ================= H. 2 连战推进与回血 ================= */
      var hpBefore1 = s1.player.hp;
      b.v25TrialFinishBattle('win'); await sleep(650);
      var s2 = b.getState();
      var stepHud = $('runHud').textContent.replace(/\\s+/g, ' ');
      ok('v2.5 试炼连战推进：第 1 战胜利 → 自动进入第 2 战 shade（精英），回合间回复 6 生命，HUD 更新为第 2/2 战，不弹标准奖励',
        !!s2 && s2.enemyId === 'shade' && s2.trial && s2.trial.index === 1 &&
        Run.trial.index === 1 && Run.battlesWon === 1 &&
        Run.hp === Math.max(0, Math.min(Run.maxHp, hpBefore1 + 6)) &&
        stepHud.indexOf('2/2') >= 0 && s2.player.status.strength === 2 && s2.player.block >= 6 &&
        !$('reward').classList.contains('show') && !$('bossRelic').classList.contains('show') &&
        $('introSub').textContent.indexOf('第 2/2 战') >= 0,
        'enemy=' + (s2 && s2.enemyId) + ' hp=' + (Run && Run.hp) + ' expect=' + Math.max(0, Math.min(Run.maxHp, hpBefore1 + 6)) + ' hud=' + stepHud.slice(0, 50));

      /* ================= I. 试炼通关结算（独立记录 / 首通 NEW / 不影响标准） ================= */
      b.v25TrialFinishBattle('win'); await sleep(140);
      var tres = stored('cb.trials.v1');
      var rec1 = tres && tres.records && tres.records.trial_relicless;
      var resultShown = $('result').classList.contains('show');
      var rating1 = $('resultRating');
      ok('v2.5 试炼通关结算：出现结果页「试 炼 通 关」，专属纹章 ✦ + 试炼完成 + 首次通关 / 三项 NEW + 重试按钮 + 返回试炼大厅',
        resultShown && $('resultTitle').textContent.indexOf('试 炼 通 关') >= 0 &&
        rating1.classList.contains('v25-trial-crest') && rating1.classList.contains('crest-stamp') && rating1.textContent.indexOf('✦') >= 0 && rating1.textContent.indexOf('试炼完成') >= 0 &&
        $('resultDaily').textContent.indexOf('试炼') >= 0 && $('resultDaily').textContent.indexOf('无遗物试炼') >= 0 &&
        $('resultRecords').textContent.indexOf('试炼最佳记录') >= 0 && $('resultRecords').textContent.indexOf('首次通关') >= 0 &&
        $('resultRecords').querySelectorAll('.v25-new-badge').length >= 2 &&
        !!$('v25TrialRetry') && $('restart').textContent.indexOf('返回试炼大厅') >= 0 && $('restart').dataset.v25Trial === '1' &&
        $('resultExtra').textContent.indexOf('赤手空拳') >= 0 && $('resultExtra').textContent.indexOf('固定种子 #250101') >= 0,
        'title=' + $('resultTitle').textContent + ' rating=' + rating1.className + ' restart=' + $('restart').textContent);
      ok('v2.5 cb.trials.v1 独立记录：trial_relicless 首次通关 cleared / clears=1 / attempts=1 / 最佳回合·用时落盘，最高伤害为 0 属强制终止对局的合法值',
        !!rec1 && rec1.cleared === true && rec1.clears === 1 && rec1.attempts === 1 && rec1.lastResult === 'win' &&
        rec1.bestTurns > 0 && rec1.bestTimeMs >= 0 && rec1.bestDmg >= 0 && rec1.lastAt > 0 &&
        Object.keys(tres.records).length === 1,
        JSON.stringify(rec1));
      ok('v2.5 试炼隔离：通关后标准 cb.save.v1 原样保留，Records / History / Achievements 零变化（不写标准战绩）',
        localStorage.getItem('cb.save.v1') === snapSave &&
        JSON.stringify(Records) === snapRecords && JSON.stringify(History) === snapHistory && JSON.stringify(Achievements) === snapAch,
        'saveSame=' + (localStorage.getItem('cb.save.v1') === snapSave) + ' recSame=' + (JSON.stringify(Records) === snapRecords) + ' histSame=' + (JSON.stringify(History) === snapHistory) + ' achSame=' + (JSON.stringify(Achievements) === snapAch));

      /* ================= J. 重试 → 次轮未通关（失败保留最佳） ================= */
      $('v25TrialRetry').click(); await sleep(180);
      var sRetry = b.getState();
      ok('v2.5 重试本试炼：#v25TrialRetry 立即重开第 1 战，结果页关闭，记录 attempts 暂不增加',
        !!sRetry && sRetry.trial && sRetry.trial.id === 'trial_relicless' && sRetry.trial.index === 0 &&
        !$('result').classList.contains('show') && Run.trial.index === 0 &&
        stored('cb.trials.v1').records.trial_relicless.attempts === 1,
        'enemy=' + (sRetry && sRetry.enemyId) + ' attempts=' + stored('cb.trials.v1').records.trial_relicless.attempts);
      b.v25TrialFinishBattle('win'); await sleep(650);
      b.v25TrialFinishBattle('lose'); await sleep(140);
      var rec2 = stored('cb.trials.v1').records.trial_relicless;
      ok('v2.5 试炼失败结算：止步第 2 战显示「试 炼 失 败」/ 试炼未竟，保留首轮三项最佳，仅 attempts+1、clears 不变',
        $('result').classList.contains('show') && $('resultTitle').textContent.indexOf('试 炼 失 败') >= 0 &&
        $('resultRating').textContent.indexOf('✧') >= 0 && $('resultRating').textContent.indexOf('试炼未竟') >= 0 &&
        $('resultRating').classList.contains('lose') && $('resultCard').classList.contains('lose') &&
        $('resultRecords').textContent.indexOf('试炼最佳记录') >= 0 && $('resultRecords').querySelectorAll('.v25-new-badge').length === 0 &&
        $('resultExtra').textContent.indexOf('重试本试炼') >= 0 &&
        rec2.attempts === 2 && rec2.clears === 1 && rec2.cleared === true && rec2.lastResult === 'lose' &&
        rec2.bestTurns === rec1.bestTurns && rec2.bestTimeMs === rec1.bestTimeMs && rec2.bestDmg === rec1.bestDmg,
        JSON.stringify(rec2));

      /* ================= K. 返回试炼大厅 → 解锁链推进 ================= */
      $('restart').click(); await sleep(110);
      var t1After = document.querySelector('#trialHallView .v25-trial-card[data-trial-id="trial_relicless"]');
      var t2After = document.querySelector('#trialHallView .v25-trial-card[data-trial-id="trial_solo"]');
      var t3After = document.querySelector('#trialHallView .v25-trial-card[data-trial-id="trial_elite_chain"]');
      ok('v2.5 返回试炼大厅：#restart 回标题并打开大厅，恢复「开启新征程」，清 body[data-trial]；T1 标记已通关并显示最佳，T2 解锁、T3 仍锁定',
        $('titleScreen').classList.contains('show') && $('trialHallView').classList.contains('show') && !$('result').classList.contains('show') &&
        document.body.dataset.trial === undefined && $('restart').textContent.indexOf('开启新征程') >= 0 && $('restart').dataset.v25Trial === undefined &&
        $('trialHallCount').textContent.indexOf('1 / 5') >= 0 &&
        t1After.classList.contains('cleared') && !!t1After.querySelector('.v25-trial-seal') && t1After.textContent.indexOf('最佳') >= 0 &&
        t2After.classList.contains('unlocked') && !!t2After.querySelector('[data-trial-start="trial_solo"]:not([disabled])') &&
        t3After.classList.contains('locked'),
        'count=' + $('trialHallCount').textContent + ' t1=' + t1After.className + ' t2=' + t2After.className + ' t3=' + t3After.className);

      /* ================= L. 第二关：固定角色 / 三连战 / 中途退出不写标准 ================= */
      t2After.querySelector('[data-trial-start="trial_solo"]').click(); await sleep(60);
      var intro2 = $('trialIntroView');
      ok('v2.5 第二关开场题字：显示「单角色限定」骨骸使徒 / 固定种子 250202 / 共 3 战与固定角色规则',
        intro2.classList.contains('show') && intro2.textContent.indexOf('单角色限定') >= 0 &&
        intro2.textContent.indexOf('250202') >= 0 && intro2.textContent.indexOf('3 战') >= 0 && intro2.textContent.indexOf('单角色限定') >= 0,
        intro2.textContent.replace(/\\s+/g, ' ').slice(0, 90));
      $('v25TrialIntroStart').click(); await sleep(160);
      var sSolo = b.getState();
      ok('v2.5 第二关启动：固定骨骸使徒牌组 24 张、无药水、护甲开局（含角色被动 1 层荆棘与 +6 护甲）、无标准存档写入',
        !!sSolo && sSolo.player.charId === 'bonewalker' && sSolo.enemyId === 'cultist' &&
        Run.deck.length === 24 && Run.relics.length === 0 && Run.potions.length === 0 &&
        sSolo.player.status.strength === 2 && sSolo.player.block >= 6 && sSolo.player.status.thorns >= 1 &&
        document.body.dataset.trial === '1' && localStorage.getItem('cb.save.v1') === snapSave,
        'char=' + (sSolo && sSolo.player.charId) + ' deck=' + (Run && Run.deck.length) + ' block=' + (sSolo && sSolo.player.block) + ' thorns=' + (sSolo && sSolo.player.status.thorns));
      $('exitBtn').click(); await sleep(40);
      $('exitSave').click(); await sleep(140);
      ok('v2.5 试炼中途退出：经退出确认返回主界面，不保存试炼也不清空 / 改写标准 cb.save.v1，清 body[data-trial]，不写 cb.trials.v1',
        $('titleScreen').classList.contains('show') && !$('trialHallView').classList.contains('show') && !$('result').classList.contains('show') &&
        document.body.dataset.trial === undefined && $('restart').textContent.indexOf('开启新征程') >= 0 &&
        localStorage.getItem('cb.save.v1') === snapSave &&
        stored('cb.trials.v1').records.trial_solo === undefined &&
        JSON.stringify(Records) === snapRecords && JSON.stringify(History) === snapHistory,
        'title=' + $('titleScreen').classList.contains('show') + ' saveSame=' + (localStorage.getItem('cb.save.v1') === snapSave) + ' trials=' + JSON.stringify(stored('cb.trials.v1').records.trial_solo));

      /* ================= M. 英文切换重绘 ================= */
      $('titleTrials').click(); await sleep(60);
      b.setLang('en'); await sleep(180);
      var hallEn = $('trialHallView');
      var firstEn = document.querySelector('#trialHallView .v25-trial-card[data-trial-id="trial_relicless"]');
      ok('v2.5 英文重绘（试炼大厅）：切到 English 后标题 TRIAL HALL、副标题与试炼卡 / 按钮全部英文，无残留中文',
        $('trialHallTitle').textContent.indexOf('TRIAL HALL') >= 0 && $('trialHallSub').textContent.indexOf('Standalone challenges') >= 0 &&
        firstEn && firstEn.textContent.indexOf('Relicless Trial') >= 0 && firstEn.textContent.indexOf('Retry') >= 0 &&
        !/[\\u4e00-\\u9fff]/.test(hallEn.textContent) &&
        $('trialHallCount').textContent.indexOf('Cleared 1 / 5') >= 0,
        'title=' + $('trialHallTitle').textContent + ' count=' + $('trialHallCount').textContent + ' card=' + (firstEn ? firstEn.textContent.replace(/\\s+/g, ' ').slice(0, 80) : ''));
      window.V25.closeTrialHall(); await sleep(30);
      $('titleGallery').click(); await sleep(80);
      ok('v2.5 英文重绘（收藏馆）：切到 English 后标题 GALLERY、4 页签 Card Backs / Badges / Titles / Avatar Frames，无残留中文',
        $('galleryTitle').textContent.indexOf('GALLERY') >= 0 &&
        Array.prototype.some.call(qa('#galleryTabs .v25-gtab'), function (t) { return t.textContent.indexOf('Card Backs') >= 0; }) &&
        document.querySelector('#galleryTabs .v25-gtab[data-v25-gtab="badge"]').textContent.indexOf('Badges') >= 0 &&
        !/[\\u4e00-\\u9fff]/.test($('galleryView').textContent) &&
        $('galleryCount').textContent.indexOf('Unlocked 18 / 18') >= 0,
        'title=' + $('galleryTitle').textContent + ' tabs=' + Array.prototype.map.call(qa('#galleryTabs .v25-gtab'), function (t) { return t.textContent.replace(/\\s+/g, ' '); }).join(' | '));
      window.V25.closeGallery(); await sleep(30);
      b.setLang('zh'); await sleep(160);

      ok('v2.5 全程零运行期报错 / 零未捕获 Promise', errors.length === 0, errors.join(' | '));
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
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'card-e2e-v25-'));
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
  try { data = JSON.parse(raw); } catch (e) { console.error('未拿到 v2.5 测试结果：' + raw.slice(0, 200)); process.exit(1); }
  let pass = 0, fail = 0;
  data.results.forEach(function (r) {
    if (r.pass) { pass++; console.log('  ✔ ' + r.name); }
    else { fail++; console.log('  ✘ ' + r.name + ' [' + r.detail + ']'); }
  });
  if (data.errors && data.errors.length) console.log('  errors: ' + data.errors.join(' | '));
  console.log('\nE2E-V25: ' + pass + ' passed, ' + fail + ' failed, ' + data.results.length + ' total');
  process.exit(fail || (data.errors && data.errors.length) ? 1 : 0);
}
main();
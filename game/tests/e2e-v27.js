/**
 * 卡牌战斗 · v2.7「第三幕前置与系统预演」无头浏览器专项验证
 * 覆盖：幕间解锁 / 跳过 / 两个无战斗选项 / 独立 cb.story.v1 / 幂等与回看 / 图鉴回看 /
 *      第 4 角色预告卡不改变 3 角色选角 / 试炼角色试用徽标与机制静态页不写战绩 /
 *      更新弹层首次与 lastSeenVersion / 第三幕默认关闭与开发开关预演 / 压测场景与低帧 toast /
 *      中英与运行期零报错。
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const TMP = path.join(ROOT, '_e2e_v27.html');
const BUDGET_MS = 70000;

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
  var q = function (sel) { return document.querySelector(sel); };
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  function stored(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function snap(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function hasCJK(el) { var t = el ? (el.innerText || el.textContent || '') : ''; return /[\\u3400-\\u9fff]/.test(t); }
  async function finish() {
    await sleep(30);
    document.getElementById('e2e-out').textContent = JSON.stringify({ results: R, errors: errors }).replace(/</g, '\\\\u003c').replace(/>/g, '\\\\u003e');
  }
  (async function () {
    try {
      var b = window.__battle;
      var V = window.V27;
      var V26 = window.V26;
      var BR = window.BattleRules;
      await sleep(320);
      try { localStorage.clear(); } catch (e) {}
      if (b.closeTutorial) b.closeTutorial(true);
      if (b.resetMetaProgress) b.resetMetaProgress();
      if (b.resetRecords) b.resetRecords();
      b.setLang('zh'); b.setAnim('full'); await sleep(60);
      V._resetForTest(); V.applySettings({ lastSeenVersion: '' });
      showTitleScreen(); await sleep(780);
      V.syncTitleExtras(); await sleep(80);

      /* ================= A. 初始状态：入口 / 锁定 / 3 角色契约 ================= */
      var pBtn = $('v27TitlePrologue'), nBtn = $('titleNotice'), teaser = $('v27CharTeaser');
      ok('v2.7 启动：V27 已加载，标题辅助栏新增「幕间」「预告 / 更新」入口，第 4 张预告卡位于角色栏',
        !!V && !!pBtn && !!nBtn && !!teaser && teaser.parentNode === $('charOpts') &&
        pBtn.textContent.indexOf('幕间') >= 0 && nBtn.textContent.indexOf('预告') >= 0,
        'prologue=' + !!pBtn + ' notice=' + !!nBtn + ' teaser=' + !!teaser);
      var charOpts = qa('#charOpts .char-opt');
      ok('v3.0 正式角色列表 4 个（#charOpts .char-opt=4，含灰烬行者）；当前选角仍为 knight',
        charOpts.length === 4 && titleSelectedChar === 'knight' && teaser.classList.contains('locked'),
        'charOpts=' + charOpts.length + ' selected=' + titleSelectedChar + ' locked=' + teaser.classList.contains('locked'));
      ok('v2.7 未通关第二幕：幕间入口锁定、预告卡显示「？」与解锁条件、无 cb.story.v1 / cb.trials.v1 写入',
        pBtn.classList.contains('locked') && teaser.textContent.indexOf('？') >= 0 && teaser.textContent.indexOf('完成幕间') >= 0 &&
        stored('cb.story.v1') === null && stored('cb.trials.v1') === null,
        'proLocked=' + pBtn.classList.contains('locked') + ' teaser=' + teaser.textContent);
      ok('v2.7 无头环境默认不自动弹更新层（测试钩子 / ?skipNotice=1 跳过），首屏不阻塞',
        !$('v27NoticeView').classList.contains('show') && V.maybeShowNotice() === false,
        'noticeOpen=' + $('v27NoticeView').classList.contains('show'));
      pBtn.click(); await sleep(50);
      ok('v2.7 锁定保护：未解锁点击幕间不打开但弹出非阻塞锁定提示，不改存档',
        !$('v27PrologueView').classList.contains('show') && $('v27Toast').classList.contains('show') &&
        V.getToastState().shown && stored('cb.story.v1') === null && titleSelectedChar === 'knight',
        'toast=' + V.getToastState().text);
      V.hideToast();

      /* ================= B. 更新入口（v3.0 公告接管） ================= */
      nBtn.click(); await sleep(50);
      var v30n = $('v30Notice');
      ok('v3.0 更新入口：打开 3.0.0 更新公告（含公告关闭 / 快捷入口）',
        !!v30n && v30n.classList.contains('show') && !!$('v30NoticeOk') && qa('#v30Notice [data-v30-go]').length >= 4,
        'notice=' + (v30n ? v30n.className : 'null') + ' go=' + qa('#v30Notice [data-v30-go]').length);
      if (v30n && $('v30NoticeOk')) { $('v30NoticeOk').click(); await sleep(50); }
      var st1 = stored('cb.settings.v1');
      ok('v3.0 关闭更新公告写入 cb.settings.v1.lastSeenVersion=3.0.0，之后不再自动弹出',
        !v30n.classList.contains('show') && st1 && st1.lastSeenVersion === '3.0.0',
        'saved=' + ((st1 || {}).lastSeenVersion));

      /* ================= C. 通关第二幕解锁 → 幕间解锁提示 / 预告卡揭晓 ================= */
      Records = Object.assign({}, Records, { wins: 1 });
      Achievements = Object.assign({}, Achievements, { unlocked: Object.assign({}, Achievements.unlocked, { first_win: Date.now() }) });
      V.syncTitleExtras(); await sleep(50);
      ok('v3.0 通关后：幕间入口解锁（NEW 标记）、第四角色卡显示「灰烬行者」与机制标签（需完成幕间后解锁）',
        !pBtn.classList.contains('locked') && pBtn.innerHTML.indexOf('v27-new-dot') >= 0 &&
        teaser.textContent.indexOf('灰烬行者') >= 0 && teaser.textContent.indexOf('灼痕') >= 0 && qa('#charOpts .char-opt').length === 4,
        'teaser=' + teaser.textContent + ' locked=' + teaser.classList.contains('locked'));
      $('resultTitle').textContent = '胜  利';
      $('resultExtra').innerHTML = '';
      $('result').classList.add('show'); await sleep(60);
      ok('v2.7 结算页提示：胜利且幕间未读时显示新篇章解锁提示，不改动结算数据',
        !!$('v27ResultPrologueTip') && $('v27ResultPrologueTip').textContent.indexOf('幕间') >= 0,
        'tip=' + (($('v27ResultPrologueTip') || {}).textContent || ''));
      $('result').classList.remove('show'); await sleep(30);
      var selBefore = titleSelectedChar;
      teaser.click(); await sleep(50);
      ok('v2.7 第 4 角色预告卡：点击只打开机制静态页（3 条机制 + 不改选角 / 不开局）',
        $('v27CharView').classList.contains('show') && qa('#v27CharBody .v27-char-mechs li').length === 3 &&
        $('v27CharBody').textContent.indexOf('不进入正式选角') >= 0 && titleSelectedChar === selBefore &&
        $('v27CharTitle').textContent.indexOf('第四位旅人') >= 0,
        'selected=' + titleSelectedChar + ' title=' + $('v27CharTitle').textContent);
      $('v27CharOk').click(); await sleep(30);

      /* ================= D. 幕间流程：跳过 / 2 选项 / 独立存档 / 幂等 / 回看 / 静态模式 ================= */
      var snapSaveBefore = snap('cb.save.v1'), snapAchBefore = snap('cb.ach.v1'), snapHistBefore = snap('cb.history.v1'), snapTrialsBefore = snap('cb.trials.v1');
      var winsBefore = Records.wins;
      pBtn.click(); await sleep(80);
      var pv = $('v27PrologueView');
      ok('v2.7 幕间打开：全屏过场、3 层本地插画仅当前层激活、标题 / 步骤 / 自动播放与跳过提示齐全',
        pv.classList.contains('show') && $('v27ProTitle').textContent.indexOf('幕间') >= 0 &&
        qa('#v27PrologueView .v27-pro-img').length === 3 && qa('#v27PrologueView .v27-pro-img.on').length === 1 &&
        $('v27ProStep').textContent.indexOf('/ 8') >= 0 && $('v27ProHint').textContent.indexOf('跳过') >= 0 &&
        q('#v27ProEmbers').children.length > 0,
        'step=' + $('v27ProStep').textContent + ' on=' + qa('#v27PrologueView .v27-pro-img.on').length + ' embers=' + q('#v27ProEmbers').children.length);
      ok('v2.7 幕间可跳过：跳过按钮可用，自动步进间隔 900ms、最多 8 段 ≤15s', !$('v27ProSkip').disabled && V.PROLOGUE_LINES.length * V.AUTO_STEP_MS <= V.PROLOGUE_MAX_MS);
      $('v27ProSkip').click(); await sleep(40);
      ok('v2.7 点击跳过：立即展开全文（6 段叙事 + 2 个无战斗选项），按钮变为禁用态',
        $('v27ProText').classList.contains('full') && qa('#v27ProText .v27-pro-line').length === 8 &&
        qa('#v27ProText .v27-pro-choice').length === 2 && qa('#v27ProText .v27-pro-opt').length === 4 &&
        $('v27ProSkip').disabled,
        'lines=' + qa('#v27ProText .v27-pro-line').length + ' choices=' + qa('#v27ProText .v27-pro-choice').length);
      ok('v2.7 幕间不触发战斗：打开后仍无战斗状态（titleScreen 仍可见、无手牌 / 敌方回合）',
        $('titleScreen').classList.contains('show') && !document.body.classList.contains('v24-battle'),
        'battle=' + document.body.classList.contains('v24-battle'));
      q('#v27ProText [data-v27-choice="c1"][data-v27-opt="touch"]').click(); await sleep(30);
      ok('v2.7 选项一：可选中并高亮（aria-pressed=true），未完成前不写 cb.story.v1',
        q('#v27ProText [data-v27-choice="c1"][data-v27-opt="touch"]').classList.contains('on') &&
        q('#v27ProText [data-v27-choice="c1"][data-v27-opt="touch"]').getAttribute('aria-pressed') === 'true' &&
        stored('cb.story.v1') === null,
        'story=' + stored('cb.story.v1'));
      q('#v27ProText [data-v27-choice="c2"][data-v27-opt="remember"]').click(); await sleep(50);
      var st2 = stored('cb.story.v1');
      ok('v2.7 幕间完成：写入独立 cb.story.v1（done / doneAt / choices=[touch,remember] / ending）并显示收录提示',
        !!st2 && st2.version === 1 && st2.prologue.done === true && st2.prologue.doneAt > 0 &&
        st2.prologue.choices.join(',') === 'touch,remember' && st2.prologue.ending === 'remember' &&
        !!$('v27ProDone') && $('v27ProDone').textContent.indexOf('收录') >= 0 &&
        $('v27ProText').classList.contains('full') && qa('#v27ProText .v27-pro-choice.on').length === 2 && $('v27ProSkip').disabled,
        JSON.stringify(st2));
      ok('v2.7 幕间不影响标准存档 / 胜场 / 成就 / 历史 / 试炼记录（隔离写入）',
        snap('cb.save.v1') === snapSaveBefore && snap('cb.ach.v1') === snapAchBefore &&
        snap('cb.history.v1') === snapHistBefore && snap('cb.trials.v1') === snapTrialsBefore && Records.wins === winsBefore,
        'saveSame=' + (snap('cb.save.v1') === snapSaveBefore));
      var doneAt1 = st2.prologue.doneAt;
      $('v27ProClose').click(); await sleep(50);
      ok('v2.7 完成后标题刷新：幕间入口 done、NEW 标记消失；预告卡仍为解锁态且选角未变',
        !pv.classList.contains('show') && pBtn.classList.contains('done') && pBtn.innerHTML.indexOf('v27-new-dot') < 0 &&
        teaser.classList.contains('unlocked') && titleSelectedChar === 'knight',
        'done=' + pBtn.classList.contains('done'));
      pBtn.click(); await sleep(60);
      ok('v2.7 幕间可重看：再次进入带 v27-pro-replay 标记', pv.classList.contains('show') && pv.classList.contains('v27-pro-replay'));
      $('v27ProSkip').click(); await sleep(30);
      q('#v27ProText [data-v27-choice="c1"][data-v27-opt="guard"]').click(); await sleep(30);
      q('#v27ProText [data-v27-choice="c2"][data-v27-opt="question"]').click(); await sleep(50);
      var st3 = stored('cb.story.v1');
      ok('v2.7 重看不覆盖首次记录：doneAt 与 choices 保持首次（touch,remember），不重复写标记',
        st3.prologue.doneAt === doneAt1 && st3.prologue.choices.join(',') === 'touch,remember' && st3.prologue.ending === 'remember',
        JSON.stringify(st3.prologue));
      $('v27ProClose').click(); await sleep(30);
      // 点击画面 / Esc 跳过 & anim=off 静态全文
      pBtn.click(); await sleep(50);
      $('v27ProStage').click(); await sleep(30);
      ok('v2.7 点击画面可跳过演出：直接展开全文', $('v27ProText').classList.contains('full') && qa('#v27ProText .v27-pro-line').length === 8);
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true })); await sleep(40);
      ok('v2.7 Esc 关闭幕间回到标题', !pv.classList.contains('show') && $('titleScreen').classList.contains('show'));
      b.setAnim('off'); await sleep(50);
      pBtn.click(); await sleep(50);
      ok('v2.7 animLevel=off：幕间直接静态显示全文与选项，无余烬循环粒子（v27-pro-static）',
        pv.classList.contains('v27-pro-static') && $('v27ProText').classList.contains('full') &&
        qa('#v27ProText .v27-pro-line').length === 8 && q('#v27ProEmbers').children.length === 0,
        'static=' + pv.classList.contains('v27-pro-static') + ' embers=' + q('#v27ProEmbers').children.length);
      $('v27ProClose').click(); await sleep(30);
      b.setAnim('full'); await sleep(50);

      /* ================= E. 图鉴第 8 页签「剧情与结局」（v3.0 接管 v2.7 预告页） ================= */
      $('titleCodex').click(); await sleep(80);
      var actTab = q('#codexTabs .codex-tab[data-tab="act3"]');
      ok('v3.0 图鉴第 8 页签为「剧情与结局」且不破坏既有页签', !!actTab && actTab.textContent.indexOf('剧情与结局') >= 0 &&
        qa('#codexTabs .codex-tab').length >= 8 && q('#codexTabs .codex-tab[data-tab="collection"]') != null,
        'tab=' + (actTab ? actTab.textContent : 'null'));
      actTab.click(); await sleep(80);
      ok('v3.0 图鉴剧情页：19 条目（2 幕概览 + 幕间 + 4 旁白 + 4 支线 + 4 结局 + #24 残页 3 + 短篇 1），含锁定剪影与计数',
        qa('#codexGrid .codex-card').length === 19 && qa('#codexGrid .codex-card.locked').length >= 1 &&
        $('codexCount').textContent.indexOf('剧情与结局') >= 0 && $('codexCount').textContent.indexOf('19') >= 0,
        'cards=' + qa('#codexGrid .codex-card').length + ' locked=' + qa('#codexGrid .codex-card.locked').length + ' count=' + $('codexCount').textContent);
      ok('v3.0 图鉴剧情页不写入标准存档 / 成就 / 试炼记录', snap('cb.save.v1') === snapSaveBefore && snap('cb.ach.v1') === snapAchBefore &&
        stored('cb.trials.v1') === null);
      $('codexClose').click(); await sleep(40);
      ok('v3.0 关闭图鉴后回到标题', !$('codexView').classList.contains('show') && $('titleScreen').classList.contains('show'));

      /* ================= F. 试炼大厅「角色试用」入口（静态机制页，不写战绩） ================= */
      b.v25OpenTrialHall(); await sleep(140);
      var te = $('v27TrialEntry');
      ok('v2.7 试炼大厅新增「角色试用」入口，带明显「试用」徽标且不改变既有 4 关数据',
        !!te && !!q('#v27TrialEntry .v27-trial-badge') && q('#v27TrialEntry .v27-trial-badge').textContent.indexOf('试用') >= 0 &&
        te.textContent.indexOf('角色试用') >= 0 && qa('#trialHallBody .v25-trial-card').length >= 5,
        'entry=' + !!te + ' cards=' + qa('#trialHallBody .v25-trial-card').length);
      q('#v27TrialEntry [data-v27-trial-tease]').click(); await sleep(60);
      ok('v2.7 试用入口打开机制静态页：标明 3.0-alpha 前不开放试玩、不写 cb.trials.v1 / 标准胜场 / 历史 / 成就',
        $('v27CharView').classList.contains('show') && $('v27CharTitle').textContent.indexOf('角色试用') >= 0 &&
        $('v27CharBody').textContent.indexOf('3.0-alpha') >= 0 && $('v27CharBody').textContent.indexOf('不写 cb.trials.v1') >= 0 &&
        qa('#v27CharBody .v27-char-mechs li').length === 3 &&
        snap('cb.trials.v1') === snapTrialsBefore && snap('cb.save.v1') === snapSaveBefore && snap('cb.ach.v1') === snapAchBefore,
        'title=' + $('v27CharTitle').textContent);
      $('v27CharOk').click(); await sleep(30);
      if (b.v25CloseTrialHall) b.v25CloseTrialHall(); await sleep(60);
      ok('v2.7 试用入口不产生试炼记录 / 标准战绩污染', stored('cb.trials.v1') === null && snap('cb.save.v1') === snapSaveBefore &&
        snap('cb.ach.v1') === snapAchBefore && $('titleScreen').classList.contains('show'));

      /* ================= G. 三幕正式启用（v3.0 接管 v2.7 预演口径） ================= */
      ok('v3.0 三幕正式启用：ACT_MAX=3、ACT_NAMES 含第三幕、正式 4 角色、标题进度板可见',
        BR.ACT_MAX === 3 && (3 in BR.ACT_NAMES) && V.getAct3Config().act3Enabled === true &&
        qa('#charOpts .char-opt').length === 4 && !!$('v30TitleProgress') &&
        !document.body.classList.contains('v27-dev-act3'),
        'actMax=' + BR.ACT_MAX + ' ap=' + getComputedStyle($('v27ActProgress')).display);
      b.startRun(12345, 0); await sleep(260);
      ok('v3.0 标准战斗开局：4 角色 HUD 预演保持隐藏、正式选角不变',
        document.body.classList.contains('v24-battle') && getComputedStyle($('v27HudMock')).display === 'none' &&
        titleSelectedChar === 'knight',
        'hud=' + getComputedStyle($('v27HudMock')).display + ' chars=' + qa('#v27HudMock .v27-hud-char').length);
      var mig = V.v27PreviewAct3Migration({ schemaVersion: 1 });
      ok('v2.7 旧档迁移预演钩子：损坏存档返回 ok=false 且不写存储', mig && mig.ok === false && mig.save === null);
      showTitleScreen(); await sleep(820);
      ok('v3.0 返回标题仍为三幕正式口径（无 body.v27-dev-act3）', $('titleScreen').classList.contains('show') && !document.body.classList.contains('v27-dev-act3'));

      /* ================= H. 压测场景 / 低帧 toast 不自动改设置 ================= */
      V.openStressScene({ noMonitor: true }); await sleep(120);
      ok('v2.7 压测场景：5 敌 + 4 角色立绘（含第 4 预告）+ 10 张满手牌 + 全屏特效层，零报错',
        $('v27StressView').classList.contains('show') && qa('#v27StressScene .v27-st-enemy').length === 5 &&
        qa('#v27StressScene .v27-stress-chars figure').length === 4 && qa('#v27StressScene .v27-stress-hand img').length === 10 &&
        qa('#v27StressScene .v27-stress-fx i').length === 24 && $('v27StressNote').textContent.indexOf('45fps') >= 0,
        'enemies=' + qa('#v27StressScene .v27-st-enemy').length + ' hand=' + qa('#v27StressScene .v27-stress-hand img').length);
      V.closeStressScene(); await sleep(40);
      V26.setVisualPreset('full'); await sleep(50); b.persistSettings && b.persistSettings(); await sleep(30);
      var presetBefore = (stored('cb.settings.v1') || {}).visualPreset;
      var lf1 = V.triggerLowFps('test'); await sleep(40);
      ok('v2.7 低帧 toast：触发后顶部非阻塞提示出现（含「轻盈」建议），不自动修改用户视觉预设',
        lf1 === true && $('v27Toast').classList.contains('show') && V.getToastState().shown &&
        $('v27Toast').textContent.indexOf('轻盈') >= 0 && V26.getState().visualPreset === 'full' &&
        (stored('cb.settings.v1') || {}).visualPreset === 'full',
        'presetBefore=' + presetBefore + ' now=' + V26.getState().visualPreset + ' text=' + V.getToastState().text);
      var lf2 = V.triggerLowFps('test'); await sleep(30);
      ok('v2.7 低帧 toast 只提示一次：重复触发返回 false 且不叠加 / 不重复修改', lf2 === false && qa('#v27Toast').length === 1);
      $('v27ToastLite').click(); await sleep(60);
      ok('v2.7 用户点击「切换轻盈」后才切换预设为 lite 并持久化，toast 显示已切换',
        V26.getState().visualPreset === 'lite' && (stored('cb.settings.v1') || {}).visualPreset === 'lite' &&
        V.getToastState().acted === true && $('v27Toast').textContent.indexOf('已切换') >= 0,
        'preset=' + V26.getState().visualPreset + ' toast=' + $('v27Toast').textContent);
      V.hideToast();
      V26.setVisualPreset('full'); await sleep(60);

      /* ================= I. 中英本地化：动态入口 / 幕间 / 弹层 / 预告 / 图鉴页签零中文残留 ================= */
      b.setLang('en'); await sleep(100); V.syncTitleExtras(); await sleep(60);
      ok('v2.7 英文标题：预告 / 更新、幕间、第四位旅人预告卡、第三幕图鉴页签均切换英文',
        $('titleNotice').textContent.indexOf('Preview') >= 0 && pBtn.textContent.indexOf('Interlude') >= 0 &&
        $('v27CharTeaser').textContent.indexOf('Ash Wanderer') >= 0 &&
        q('#codexTabs .codex-tab[data-tab="act3"]').textContent.indexOf('Act III') >= 0,
        'notice=' + $('titleNotice').textContent + ' teaser=' + $('v27CharTeaser').textContent);
      $('titleNotice').click(); await sleep(40);
      ok('v3.0 英文更新公告无中文残留', $('v30Notice').classList.contains('show') && !hasCJK($('v30Notice')));
      $('v30NoticeOk').click(); await sleep(40);
      pBtn.click(); await sleep(60);
      ok('v2.7 英文幕间无中文残留（标题 / 跳过按钮 / 全文与选项）', pv.classList.contains('show') && !hasCJK(pv) &&
        $('v27ProTitle').textContent.indexOf('Interlude') >= 0);
      $('v27ProSkip').click(); await sleep(40);
      ok('v2.7 英文幕间全文与选项无中文残留', $('v27ProText').classList.contains('full') && !hasCJK($('v27ProText')));
      $('v27ProClose').click(); await sleep(40);
      V.openCharView('trial'); await sleep(50);
      ok('v2.7 英文角色试用机制页无中文残留', $('v27CharView').classList.contains('show') && !hasCJK($('v27CharView')));
      $('v27CharOk').click(); await sleep(30);
      b.setLang('zh'); await sleep(100); V.syncTitleExtras(); await sleep(50);

      ok('v2.7 运行期零控制台未捕获错误', errors.length === 0, errors.join(' | '));
    } catch (e) {
      ok('HARNESS_EXCEPTION', false, (e && e.stack) ? e.stack : String(e));
    }
    await finish();
  })();
})();
`;

function main() {
  const browser = findBrowser();
  if (!browser) { console.error('未找到 Chrome / Edge'); process.exit(2); }
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const idx = html.lastIndexOf('</body>');
  fs.writeFileSync(TMP, html.slice(0, idx) + '\n<pre id="e2e-out" style="display:none">PENDING</pre>\n<script>' + HARNESS + '</script>\n' + html.slice(idx), 'utf8');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'card-e2e-v27-'));
  const url = 'file:///' + encodeURI(TMP.replace(/\\/g, '/'));
  let out = '';
  try {
    const r = spawnSync(browser, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--mute-audio',
      '--autoplay-policy=no-user-gesture-required',
      '--user-data-dir=' + profile, '--window-size=1600,1000', '--virtual-time-budget=' + BUDGET_MS, '--dump-dom', url],
      { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 100000 });
    out = r.stdout || '';
  } finally {
    try { fs.unlinkSync(TMP); } catch (e) {}
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
  }
  const m = /<pre[^>]*id="e2e-out"[^>]*>([\s\S]*?)<\/pre>/.exec(out);
  const raw = m ? m[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&') : '';
  let data;
  try { data = JSON.parse(raw); } catch (e) { console.error('未拿到 v2.7 E2E 结果：' + raw.slice(0, 500)); process.exit(1); }
  let pass = 0, fail = 0;
  data.results.forEach(function (r) { if (r.pass) { pass++; console.log('  \u2714 ' + r.name); } else { fail++; console.log('  \u2718 ' + r.name + ' [' + r.detail + ']'); } });
  if (data.errors && data.errors.length) console.log('  errors: ' + data.errors.join(' | '));
  console.log('\nE2E-V27: ' + pass + ' passed, ' + fail + ' failed, ' + data.results.length + ' total');
  process.exit(fail || (data.errors && data.errors.length) ? 1 : 0);
}
main();
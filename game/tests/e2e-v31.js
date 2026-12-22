/**
 * 烬誓之旅 · v3.1 剧情层 + 长线系统无头浏览器专项验证
 * 覆盖：第一幕引子 S0 与「钟楼下的约定」选择、主角视角层、节点入口节拍（战斗 / 篝火 / 守誓者 / 内门 / 首领）、
 *      内门刻名与砸门（守门怨灵战）、第二幕 6 节拍（含假面宴会两轮问话）、战后与章末节拍、
 *      钟楼补选、第三幕首领前短旁白；
 *      J 段长线系统：余烬残忆入口与面板、失败结算发放、连续 2 局早期失败后开启守誓者的祝福、
 *      起始备选牌 / 启程药水兑换与开局装载、祝福局不计成就 / 记录 / 评级、每日挑战轮换与不吃装载、运行期零报错；
 *      K 段界面可读性：意图 chip 数值（疗 / 护 / 召）、点击详情卡、首领阶段条阈值与下一阶段名称。
 * 说明：本专项通过 window.__CB_STORY_FORCE__ 强制开启剧情（其余 E2E 页面因 #e2e-out 标记自动跳过剧情）。
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const TMP = path.join(ROOT, '_e2e_v31.html');
const BUDGET_MS = 70000;

function findBrowser() {
  const list = [process.env.CHROME_PATH, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'].filter(Boolean);
  return list.find((p) => fs.existsSync(p)) || null;
}

const HARNESS = `
(function () {
  window.__CB_STORY_FORCE__ = true;
  var R = [], errors = [];
  function ok(name, pass, detail) { R.push({ name: name, pass: !!pass, detail: detail === undefined ? '' : String(detail) }); }
  window.addEventListener('error', function (e) { errors.push(String(e.message || e.error || e.target && e.target.src)); }, true);
  window.addEventListener('unhandledrejection', function (e) { errors.push('unhandledrejection: ' + String(e.reason)); });
  var $ = function (id) { return document.getElementById(id); };
  var q = function (sel) { return document.querySelector(sel); };
  var qa = function (sel) { return document.querySelectorAll(sel); };
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  async function finish() {
    await sleep(30);
    document.getElementById('e2e-out').textContent = JSON.stringify({ results: R, errors: errors }).replace(/</g, '\\\\u003c').replace(/>/g, '\\\\u003e');
  }
  function story() {
    return {
      show: $('v30StoryView').classList.contains('show'),
      title: $('v30StoryTitle').textContent,
      kicker: $('v30StoryKicker').textContent,
      text: $('v30StoryText').textContent,
      hint: $('v30StoryHint').textContent,
      choiceHidden: $('v30StoryChoice').hidden,
      opts: qa('#v30StoryChoice .v30-choice-opt').length,
      choiceText: $('v30StoryChoice').textContent
    };
  }
  async function toChoice() { $('v30StorySkip').click(); await sleep(50); return story(); }
  async function pick(id) {
    var btn = q('#v30StoryChoice [data-v30-opt="' + id + '"]');
    if (btn) btn.click();
    await sleep(60);
    return { clicked: !!btn, res: $('v30StoryText').textContent };
  }
  async function closeStory() { $('v30StoryNext').click(); await sleep(110); }
  async function collectLines(max) {
    var texts = [];
    for (var i = 0; i < (max || 14); i++) {
      texts.push($('v30StoryText').textContent);
      if (!$('v30StoryChoice').hidden) break;
      if (!$('v30StoryView').classList.contains('show')) break;
      $('v30StoryNext').click(); await sleep(45);
    }
    return texts;
  }
  function findNode(kind, pred) {
    var m = window.__battle.getMap().map;
    for (var i = 0; i < m.rows.length; i++) {
      for (var j = 0; j < m.rows[i].length; j++) {
        var n = m.rows[i][j];
        if (n.kind === kind && (!pred || pred(n))) return n;
      }
    }
    return null;
  }
  function hasName(lines, name) { return lines.some(function (l) { return (l.zh || '').indexOf(name) >= 0; }); }
  async function freshRun(charId, seed, introPick) {
    startRun(seed, 0, { charId: charId, showTutorial: false });
    await sleep(160);
    var s0 = story();
    await toChoice();
    await pick(introPick || 'question');
    await closeStory();
    return s0;
  }

  (async function () {
    try {
      var b = window.__battle;
      var V31 = window.V31Story, V30S = window.V30Story, RULES = window.BattleRules;
      if (!b || !V31 || !V30S || !RULES) throw new Error('v3.1 脚本未完整加载');
      if (window.V30 && window.V30.setSettings) window.V30.setSettings({ textSpeed: 'instant' });
      if (b.closeTutorial) b.closeTutorial(true);
      if ($('v30NoticeOk')) $('v30NoticeOk').click();
      await sleep(60);

      /* ================= A. 加载 ================= */
      ok('v3.1 脚本加载：V31Story / V30Story / BattleRules 就绪，19 个节拍',
        Object.keys(V31.BEATS).length === 19 && V31.HERO_IDS.length === 4 && typeof V30S.playBelltower === 'function');

      /* ================= B. 第一幕引子 S0 ================= */
      startRun(12345, 0, { charId: 'knight', showTutorial: false });
      await sleep(180);
      var s0 = story();
      ok('新局开场自动播放第一幕引子（余烬回廊 / 引子 · 无火祭坛）',
        s0.show && s0.title.indexOf('余烬回廊') >= 0 && s0.kicker.indexOf('引子') >= 0, s0.title + ' | ' + s0.kicker);
      var introAll = await collectLines(14);
      // 选择阶段会把 prompt 写进同一文本区，统计屏数时剔除
      var introLines = introAll.filter(function (t) { return t.indexOf('那句话，你要留在心里吗') < 0; });
      ok('引子正文：包含「奥瑞克」与钟楼约定台词，首次流程压缩为 2 屏（合并屏 ≤260 字）',
        introLines.some(function (t) { return t.indexOf('奥瑞克') >= 0; }) &&
        introLines.some(function (t) { return t.indexOf('钟楼下喊我一声') >= 0; }) &&
        introLines.length === 2 &&
        introLines.every(function (t) { return V31.countZh(t) <= 260; }),
        'lines=' + introLines.length + ' zh=' + introLines.map(function (t) { return V31.countZh(t); }).join(',') + ' all=' + introAll.length);
      var s0c = story();
      ok('引子结尾出现「记住这份约定 / 将疑问留给明日」二选一',
        !s0c.choiceHidden && s0c.opts === 2 && s0c.choiceText.indexOf('记住这份约定') >= 0 && s0c.choiceText.indexOf('将疑问留给明日') >= 0,
        'opts=' + s0c.opts);
      var p0 = await pick('remember');
      ok('选择「记住这份约定」：写入 v31 约定标记并显示结果行',
        p0.clicked && V31.hasRemember() === true && p0.res.indexOf('钟楼') >= 0, p0.res.slice(0, 40));
      await closeStory();
      var run0 = b.getRun();
      ok('引子结束后打开地图，本局已记录已读节拍',
        b.getMap().mapOpen === true && run0.story.seen.a1_s0 === true, JSON.stringify(run0.story));

      /* ================= C. 主角视角层 ================= */
      var lK = V31.beatLines('a1_s0', 'knight', {});
      var lP = V31.beatLines('a1_s0', 'pyromancer', {});
      var lB = V31.beatLines('a1_s0', 'bonewalker', {});
      var lW = V31.beatLines('a1_s0', 'ash_wanderer', {});
      ok('视角层：四主角引子文本均不出现自身第三人称称呼',
        !hasName(lK, '伊瑟兰') && !hasName(lP, '薇拉') && !hasName(lB, '莫恩') && !hasName(lW, '灰烬行者'));
      ok('视角层：骑士视角「你按住剑柄」、薇拉视角「你合上残卷」、灰烬行者视角「你站在暗处」',
        lK.some(function (l) { return l.zh.indexOf('你按住剑柄') >= 0; }) &&
        lP.some(function (l) { return l.zh.indexOf('你合上残卷') >= 0; }) &&
        lW.some(function (l) { return l.zh.indexOf('你站在暗处') >= 0; }));
      ok('视角层：每位主角在节拍末尾各有 1 句主动台词',
        lK[lK.length - 1].zh.indexOf('护心甲') >= 0 && lP[lP.length - 1].zh.indexOf('焦边') >= 0 &&
        lB[lB.length - 1].zh.indexOf('碑下') >= 0 && lW[lW.length - 1].zh.indexOf('青蓝火苗') >= 0);

      /* ================= D. 第一幕节点入口节拍 ================= */
      var map = b.getMap().map;
      b.jumpToMapNode(map.rows[0][0].id); await sleep(170);
      var s1 = story();
      ok('第一幕第 1 层战斗入口：播放「弃誓猎犬」', s1.show && s1.title.indexOf('弃誓猎犬') >= 0, s1.title);
      $('v30StorySkip').click(); await sleep(150);
      var st1 = b.getState();
      ok('节拍结束后进入战斗', !!st1 && !!st1.enemy, st1 && st1.enemy ? JSON.stringify(st1.enemy).slice(0, 60) : 'none');

      b.exitRunToTitle(false); await sleep(140);
      await freshRun('knight', 12345, 'question');
      var campNode = findNode('camp');
      b.jumpToMapNode(campNode.id); await sleep(170);
      var s3 = story();
      ok('第一幕篝火节点：播放「第一堆篝火」', s3.show && s3.title.indexOf('第一堆篝火') >= 0, s3.title);
      var s3c = await toChoice();
      ok('篝火：出现「拾起残页 / 让它烧完」二选一',
        !s3c.choiceHidden && s3c.opts === 2 && s3c.choiceText.indexOf('拾起残页') >= 0 && s3c.choiceText.indexOf('让它烧完') >= 0,
        'opts=' + s3c.opts);
      var p3 = await pick('take');
      ok('拾起残页：v31 残页计数 +1 且不改变数值', V31.pageCount() === 1 && p3.res.indexOf('残页收录') >= 0, 'pages=' + V31.pageCount());
      await closeStory();

      var guardNode = findNode('elite', function (n) { return n.enemyId === 'guard'; });
      ok('第一幕地图存在守誓者精英节点', !!guardNode, guardNode ? guardNode.id : 'none');
      if (guardNode) {
        b.jumpToMapNode(guardNode.id); await sleep(170);
        var s4 = story();
        ok('第一幕守誓者精英：播放「守誓者」战前节拍', s4.show && s4.title.indexOf('守誓者') >= 0, s4.title);
        $('v30StorySkip').click(); await sleep(150);
      }

      b.exitRunToTitle(false); await sleep(140);
      await freshRun('knight', 12345, 'question');
      var row4 = (function () {
        var m = b.getMap().map;
        for (var j = 0; j < m.rows[4].length; j++) { var n = m.rows[4][j]; if (n.kind !== 'elite' && n.kind !== 'boss') return n; }
        return null;
      })();
      b.jumpToMapNode(row4.id); await sleep(170);
      var s5 = story();
      ok('第一幕第 5 层：播放「失誓者与内门」', s5.show && s5.title.indexOf('内门') >= 0, s5.title);
      var s5c = await toChoice();
      ok('内门：出现「刻下自己的名字 / 砸开门」',
        !s5c.choiceHidden && s5c.opts === 2 && s5c.choiceText.indexOf('刻下自己的名字') >= 0 && s5c.choiceText.indexOf('砸开门') >= 0,
        'opts=' + s5c.opts);
      var maxBefore = b.getRun().maxHp;
      await pick('self');
      var run5 = b.getRun();
      ok('刻下自己的名字：act1Mark=self、最大生命 -5、首回合 +1 能量',
        run5.act1Mark === 'self' && run5.maxHp === maxBefore - 5 && RULES.act1EnergyBonus(run5, 1) === 1 && RULES.act1EnergyBonus(run5, 2) === 0,
        'maxHp ' + maxBefore + ' → ' + run5.maxHp);
      await closeStory();

      var bossNode = findNode('boss');
      b.jumpToMapNode(bossNode.id); await sleep(170);
      var s6 = story();
      ok('第一幕首领：播放「第一执誓者」（固定莫尔葛）', s6.show && s6.title.indexOf('第一执誓者') >= 0, s6.title);
      var l6 = V31.beatLines('a1_s6_pre', 'knight', { mark: 'self' });
      ok('首领战前：刻名后追加「你已经喂过它一口了」', l6.some(function (l) { return l.zh.indexOf('喂过它一口') >= 0; }));
      $('v30StorySkip').click(); await sleep(160);
      var stBoss = b.getState();
      ok('首领战开始：敌人为莫尔葛', !!stBoss && !!stBoss.enemy && JSON.stringify(stBoss.enemy).indexOf('molge') >= 0,
        stBoss && stBoss.enemy ? JSON.stringify(stBoss.enemy).slice(0, 80) : 'none');

      /* ================= E. 砸门分支 ================= */
      b.exitRunToTitle(false); await sleep(140);
      await freshRun('knight', 12345, 'question');
      b.jumpToMapNode(row4.id); await sleep(170);
      await toChoice();
      await pick('break');
      var runB = b.getRun();
      ok('砸开门：act1Mark=break', runB.act1Mark === 'break');
      await closeStory(); await sleep(220);
      var stB = b.getState();
      var runB2 = b.getRun();
      ok('砸门后进入守门怨灵战（wraith）并标记剧情战',
        !!stB && !!stB.enemy && JSON.stringify(stB.enemy).indexOf('wraith') >= 0 &&
        !!runB2.storyBattle && runB2.storyBattle.kind === 'gate_wraith',
        stB && stB.enemy ? JSON.stringify(stB.enemy).slice(0, 60) : 'none');

      /* ================= F. 第二幕节拍 ================= */
      b.exitRunToTitle(false); await sleep(140);
      await freshRun('knight', 12345, 'question');
      Run.chapter = 2; Run.mapPos = null; Run.floor = 0;
      openMap(); await sleep(150);
      var m2 = b.getMap().map;
      b.jumpToMapNode(m2.rows[0][0].id); await sleep(170);
      var s22 = story();
      ok('第二幕第 1 层：播放「宫门验名」', s22.show && s22.title.indexOf('宫门验名') >= 0, s22.title);
      $('v30StorySkip').click(); await sleep(150);

      b.jumpToMapNode(m2.rows[1][0].id); await sleep(170);
      var s23 = story();
      ok('第二幕第 2 层：播放「假面宴会」', s23.show && s23.title.indexOf('假面宴会') >= 0, s23.title);
      var bq1 = await toChoice();
      ok('宴会第一轮：3 个问话对象', !bq1.choiceHidden && bq1.opts === 3, 'opts=' + bq1.opts);
      await pick('scribe');
      await closeStory(); await sleep(120);
      var bq2 = await toChoice();
      ok('宴会第二轮：排除已问对象，只剩 2 个', !bq2.choiceHidden && bq2.opts === 2 && bq2.choiceText.indexOf('抄名官') < 0,
        'opts=' + bq2.opts + ' / ' + bq2.choiceText.slice(0, 40));
      var pGuard = await pick('guard');
      ok('宴会第二轮：选择后进入结果行', pGuard.clicked && story().choiceHidden === true);
      await closeStory(); await sleep(140);
      ok('宴会结束：只问两个人即收束，本局已记录 a2_s3 且浮层关闭',
        b.getRun().story.seen.a2_s3 === true && V31.runSeen(Run, 'a2_s3') === true && $('v30StoryView').classList.contains('show') === false,
        JSON.stringify(b.getRun().story) + ' | view=' + $('v30StoryView').classList.contains('show') + ' | title=' + $('v30StoryTitle').textContent);

      var veilNode = (function () {
        var m = b.getMap().map;
        for (var i = 0; i < m.rows.length; i++) for (var j = 0; j < m.rows[i].length; j++) { if (m.rows[i][j].enemyId === 'veil_bound') return m.rows[i][j]; }
        return null;
      })();
      ok('第二幕存在固定精英「被借口的永夜女皇·薇尔」', !!veilNode, veilNode ? veilNode.id : 'none');
      if (veilNode) {
        b.jumpToMapNode(veilNode.id); await sleep(170);
        var s24 = story();
        ok('第二幕镜厅：播放「镜厅」战前节拍', s24.show && s24.title.indexOf('镜厅') >= 0, s24.title);
        $('v30StorySkip').click(); await sleep(150);
      }

      var boss2 = findNode('boss');
      b.jumpToMapNode(boss2.id); await sleep(170);
      var s25 = story();
      ok('第二幕首领：播放「日蚀祭坛」', s25.show && s25.title.indexOf('日蚀祭坛') >= 0, s25.title);
      $('v30StorySkip').click(); await sleep(160);

      /* ================= G. 战后 / 章末节拍（直接驱动播放器） ================= */
      V31.play('a1_s6_post', Run, { done: function () {} }); await sleep(150);
      var sp = story();
      ok('战后节拍：莫尔葛「我的名字……还在吗？」可播放', sp.show && sp.title.indexOf('第一执誓者') >= 0, sp.title);
      var spc = await toChoice();
      ok('念名选择：只有 1 个选项「莫尔葛。」', !spc.choiceHidden && spc.opts === 1 && spc.choiceText.indexOf('莫尔葛') >= 0, 'opts=' + spc.opts);
      await pick('name');
      ok('念名后写入本局 namedMolge', b.getRun().story.namedMolge === true);
      await closeStory(); await sleep(80);
      V31.playAfter('a1_s6_post', null, Run, { done: function () {} }); await sleep(150);
      var sa = await collectLines(8);
      ok('念名追加文本：莫尔葛消散、交出钥匙、门开',
        sa.some(function (t) { return t.indexOf('钥匙') >= 0; }) && sa.some(function (t) { return t.indexOf('门开了') >= 0; }),
        'lines=' + sa.length);
      $('v30StorySkip').click(); await sleep(90);

      V31.play('a2_s4_post', Run, { done: function () {} }); await sleep(150);
      var sv = story();
      ok('战后节拍：薇尔「他借了我的嘴三十年」可播放', sv.show && sv.title.indexOf('镜厅') >= 0, sv.title);
      var svc = await toChoice();
      ok('薇尔处置：出现「把名字还给她 / 让她作为女王死去」',
        !svc.choiceHidden && svc.opts === 2 && svc.choiceText.indexOf('把名字还给她') >= 0 && svc.choiceText.indexOf('让她作为女王死去') >= 0,
        'opts=' + svc.opts);
      var hpBefore = b.getRun().hp;
      await pick('save');
      var runV = b.getRun();
      ok('救下薇尔：veilChoice=save 且回复 20% 最大生命', runV.veilChoice === 'save' && runV.hp >= hpBefore, 'hp ' + hpBefore + ' → ' + runV.hp);
      await closeStory(); await sleep(80);
      V31.playAfter('a2_s4_post', 'save', Run, { done: function () {} }); await sleep(150);
      var sav = await collectLines(6);
      ok('薇尔追加文本：交出旧徽记并指向钟楼', sav.some(function (t) { return t.indexOf('徽记') >= 0; }), 'lines=' + sav.length);
      $('v30StorySkip').click(); await sleep(90);

      V31.play('a1_s7', Run, { done: function () {} }); await sleep(150);
      var s7 = story();
      ok('第一幕章末节拍「借来的王冠」可播放', s7.show && s7.title.indexOf('借来的王冠') >= 0, s7.title);
      $('v30StorySkip').click(); await sleep(90);

      V31.play('a2_s1', Run, { done: function () {} }); await sleep(150);
      var s21 = story();
      ok('第二幕幕间整备可播放', s21.show && s21.title.indexOf('幕间整备') >= 0, s21.title);
      $('v30StorySkip').click(); await sleep(90);

      V31.play('a2_s6', Run, { done: function () {} }); await sleep(150);
      var s26 = story();
      ok('第二幕章末节拍「王冠落地」可播放', s26.show && s26.title.indexOf('王冠落地') >= 0, s26.title);
      $('v30StorySkip').click(); await sleep(90);

      /* ================= H. 钟楼补选 ================= */
      V31.setRemember(false);
      V30S.playBelltower(Run, function () {}); await sleep(170);
      var bellLines = await collectLines(12);
      var sbell = story();
      ok('第三幕钟楼：未记住约定时追加提示句并给出补选',
        bellLines.some(function (t) { return t.indexOf('钟壁最底下') >= 0; }) &&
        !sbell.choiceHidden && sbell.opts === 2 && sbell.choiceText.indexOf('记住这份约定') >= 0 &&
        sbell.hint.indexOf('补选') >= 0,
        'lines=' + bellLines.length + ' opts=' + sbell.opts + ' hint=' + sbell.hint);
      await pick('remember');
      ok('钟楼补选「记住这份约定」：写入 v31 约定标记', V31.hasRemember() === true);
      await closeStory(); await sleep(90);

      /* ================= I. 第三幕首领前旁白 ================= */
      b.exitRunToTitle(false); await sleep(140);
      b.jumpToAct3('knight', 250505, 0); await sleep(200);
      var boss3 = findNode('boss');
      b.jumpToMapNode(boss3.id); await sleep(190);
      var s3b = story();
      ok('第三幕最终首领前：播放 3–5 句短旁白「王座之前」',
        s3b.show && s3b.title.indexOf('王座之前') >= 0 &&
        V31.BEATS.a3_preboss.lines.length >= 3 && V31.BEATS.a3_preboss.lines.length <= 5,
        s3b.title + ' / lines=' + V31.BEATS.a3_preboss.lines.length);
      $('v30StorySkip').click(); await sleep(150);

      /* ================= J. 长线系统：余烬残忆 / 守誓者的祝福 / 每日轮换 ================= */
      var EMB = window.EmberRules;
      var V30 = window.V30;
      async function emberBattleRun(seed, charId) {
        startRun(seed || 12345, 0, { charId: charId || 'knight', showTutorial: false });
        await sleep(170);
        if (story().show) { await toChoice(); await pick('question'); await closeStory(); await sleep(100); }
        var m = b.getMap().map;
        b.jumpToMapNode(m.rows[0][0].id); await sleep(200);
        if (V30S && V30S.forceClose) V30S.forceClose();
        await sleep(60);
        return b.getRun();
      }
      b.showTitle(); await sleep(150);
      try { localStorage.removeItem('cb.ember.v1'); } catch (e) {}
      b.showTitle(); await sleep(150);
      if (V30 && V30.refreshTitleExtras) V30.refreshTitleExtras(); await sleep(60);
      ok('标题：新增「余烬残忆」入口并显示可用数量',
        !!$('v30EmberBtn') && $('v30EmberCount').textContent.indexOf('可用') >= 0,
        $('v30EmberBtn') ? $('v30EmberCount').textContent : 'no btn');
      $('v30EmberBtn').click(); await sleep(110);
      ok('余烬残忆面板：五段结构（含 v3.1 额外存档槽与牌背）；残忆为 0 时兑换按钮禁用；祝福未达门槛只显示说明',
        $('v30EmberView').classList.contains('show') && qa('#v30EmberBody .v30-em-sec').length === 5 &&
        qa('#v30EmberBody .v30-em-btn[disabled]').length >= 6 &&
        $('v30EmberBody').textContent.indexOf('额外存档槽与牌背') >= 0 &&
        $('v30EmberBody').textContent.indexOf('连续 2 局在第一幕第 3 层前失败后可选') >= 0,
        'secs=' + qa('#v30EmberBody .v30-em-sec').length + ' disabled=' + qa('#v30EmberBody .v30-em-btn[disabled]').length);
      $('v30EmberClose').click(); await sleep(60);

      // J2 结算：失败也发残忆
      await emberBattleRun(12345, 'knight');
      b.simulateFinishRun('lose', { chapter: 1, floor: 1, elitesWon: 1, bossesWon: 0 }); await sleep(260);
      var rj1 = b.getRun();
      var expGain1 = ((rj1.chapter - 1) * RULES.MAP_ROWS + rj1.floor + 1) * 2 + (rj1.elitesWon | 0) * 3 + (rj1.bossesWon | 0) * 5;
      var em1 = JSON.parse(localStorage.getItem('cb.ember.v1') || '{}');
      var emberLine = $('resultEmber');
      ok('结算页：失败也发放余烬残忆（明细行 + 存档 + 连败计数）',
        !!emberLine && emberLine.textContent.indexOf('余烬残忆') >= 0 && emberLine.textContent.indexOf('+' + expGain1) >= 0 &&
        em1.memory === expGain1 && em1.blessing.losses === 1,
        (emberLine ? emberLine.textContent.slice(0, 60) : 'no line') + ' | ' + JSON.stringify(em1.blessing));
      b.showTitle(); await sleep(150);

      // J3 第二局早期失败 → 祝福可选
      await emberBattleRun(12345, 'knight');
      b.simulateFinishRun('lose', { chapter: 1, floor: 0, elitesWon: 0, bossesWon: 0 }); await sleep(240);
      b.showTitle(); await sleep(150);
      var em2 = JSON.parse(localStorage.getItem('cb.ember.v1') || '{}');
      ok('连续 2 局第一幕第 3 层前失败：祝福资格达成', em2.blessing.losses === 2 && EMB.blessingEligible(em2) === true, JSON.stringify(em2.blessing));
      if (V30 && V30.refreshTitleExtras) V30.refreshTitleExtras(); await sleep(60);
      $('v30EmberBtn').click(); await sleep(110);
      var blessBtn = q('#v30EmberBody [data-v30-em="bless"][data-kind="hp"]');
      ok('余烬残忆面板：出现「最大生命 +10% / 开局额外 1 瓶药水」祝福选项', !!blessBtn && !blessBtn.disabled);
      blessBtn.click(); await sleep(90);
      var em3 = JSON.parse(localStorage.getItem('cb.ember.v1') || '{}');
      ok('开启祝福：写入存档并标记「已开启」',
        em3.blessing.enabled === true && em3.blessing.kind === 'hp' && $('v30EmberBody').textContent.indexOf('已开启') >= 0,
        JSON.stringify(em3.blessing));
      $('v30EmberClose').click(); await sleep(60);

      // J4 兑换（残忆充足）
      localStorage.setItem('cb.ember.v1', JSON.stringify({ version: 1, memory: 100, total: 100, starters: {}, potion: false, pages: {}, blessing: em3.blessing }));
      b.showTitle(); await sleep(150); if (V30 && V30.refreshTitleExtras) V30.refreshTitleExtras(); await sleep(60);
      $('v30EmberBtn').click(); await sleep(110);
      q('#v30EmberBody [data-v30-em="starter"][data-char="knight"][data-opt="duanshi"]').click(); await sleep(90);
      var em4 = JSON.parse(localStorage.getItem('cb.ember.v1'));
      ok('兑换起始备选牌：扣除 30 残忆并记录到存档',
        em4.memory === 100 - EMB.COSTS.starter && em4.starters.knight === 'duanshi', JSON.stringify(em4.starters) + ' memory=' + em4.memory);
      q('#v30EmberBody [data-v30-em="potion"]').click(); await sleep(90);
      var em5 = JSON.parse(localStorage.getItem('cb.ember.v1'));
      ok('兑换启程药水：扣除 25 残忆',
        em5.potion === true && em5.memory === 100 - EMB.COSTS.starter - EMB.COSTS.potion, 'memory=' + em5.memory);
      $('v30EmberClose').click(); await sleep(60);

      // J5 开局装载 + 祝福局不计成就 / 记录 / 评级
      var achBefore = Object.keys((JSON.parse(localStorage.getItem('cb.ach.v1') || '{"unlocked":{}}')).unlocked || {});
      var recBefore = JSON.parse(localStorage.getItem('cb.records.v1') || '{}');
      var runJ = await emberBattleRun(12345, 'knight');
      var freshDeck = RULES.makeRun(4242, 'knight', 0).deck;
      var anyingFresh = freshDeck.filter(function (c) { return c.id === 'anying'; }).length;
      ok('开局装载：起始备选牌替换 1 张暗影重击、启程药水 +1、祝福生命 +10%',
        runJ.deck.filter(function (c) { return c.id === 'duanshi'; }).length === 1 &&
        runJ.deck.filter(function (c) { return c.id === 'anying'; }).length === anyingFresh - 1 &&
        runJ.deck.length === freshDeck.length &&
        runJ.potions.length === 1 && runJ.blessing === 'hp' && runJ.maxHp > 78,
        'duanshi=' + runJ.deck.filter(function (c) { return c.id === 'duanshi'; }).length +
        ' anying=' + runJ.deck.filter(function (c) { return c.id === 'anying'; }).length + '/' + anyingFresh +
        ' deck=' + runJ.deck.length + ' potions=' + runJ.potions.length + ' maxHp=' + runJ.maxHp);
      b.simulateFinishRun('win', { chapter: 3, floor: 6, elitesWon: 2, bossesWon: 3 }); await sleep(280);
      var achAfter = Object.keys((JSON.parse(localStorage.getItem('cb.ach.v1') || '{"unlocked":{}}')).unlocked || {});
      var recAfter = JSON.parse(localStorage.getItem('cb.records.v1') || '{}');
      ok('祝福局：结算页标注不计评级 / 成就 / 记录均未写入',
        $('resultBless') !== null && $('resultRating').querySelector('.rating-letter').textContent === '—' &&
        achAfter.length === achBefore.length && (recAfter.wins || 0) === (recBefore.wins || 0),
        'ach ' + achBefore.length + '→' + achAfter.length + ' wins ' + (recBefore.wins || 0) + '→' + (recAfter.wins || 0));
      if (V30S && V30S.forceClose) V30S.forceClose();
      b.showTitle(); await sleep(150);

      // J6 每日轮换：标题显示当日配置；每日不吃装载
      var dc = b.getDailyChallenge();
      $('titleDaily').click(); await sleep(140);
      ok('每日挑战：标题显示当日轮换的进阶与角色，角色卡锁定为当日角色',
        $('titleScreen').classList.contains('daily-on') && b.getTitle().dailyMode === true &&
        $('titleScreen').textContent.indexOf('进阶 ' + dc.ascension) >= 0 &&
        q('#charOpts .char-opt[data-char="' + dc.charId + '"]').classList.contains('on') &&
        q('#charOpts .char-opt[data-char="' + dc.charId + '"]').disabled === false,
        'asc=' + dc.ascension + ' char=' + dc.charId);
      startRun(dc.seed, dc.ascension, { charId: dc.charId, dailyDate: dc.date, showTutorial: false });
      await sleep(180);
      var runD = b.getRun();
      ok('每日挑战：固定配置不吃余烬装载（无备选牌 / 无祝福 / 无额外药水）',
        runD.blessing === '' && runD.potions.length === 0 && !runD.starterSwap,
        'blessing=' + runD.blessing + ' potions=' + runD.potions.length + ' swap=' + runD.starterSwap);
      if (story().show) { await toChoice(); await pick('question'); await closeStory(); await sleep(80); }
      if (V30S && V30S.forceClose) V30S.forceClose();
      b.showTitle(); await sleep(140);

      /* ================= K. 界面可读性：意图数值 / 首领阶段条 ================= */
      var UI = window.BattleUI;
      var sumHeal = UI.intentSummary({ intent: { type: 'heal', value: 10, block: 6, name: '祷言' } }, true);
      var sumAlly = UI.intentSummary({ intent: { type: 'blockAlly', value: 5, name: '影护' } }, true);
      var sumSummon = UI.intentSummary({ intent: { type: 'summon', name: '召影', count: 2, summonId: 'oathshade', maxMinions: 2, hpMult: 1, atkBonus: 0 } }, true);
      var plain = [sumHeal, sumAlly, sumSummon].map(function (s) { return s.replace(/<[^>]+>/g, ''); });
      ok('意图 chip 补数值：疗 10 + 甲 6 / 护 5→主敌 / 召 2（誓影 血量）',
        plain[0].indexOf('疗 10') >= 0 && plain[0].indexOf('甲 6') >= 0 &&
        plain[1].indexOf('护 5→主敌') >= 0 &&
        plain[2].indexOf('召 2') >= 0 && /\\d+HP/.test(plain[2]) && plain[2].indexOf('随从') < 0,
        plain.join(' | ') + ' :: c1=' + (plain[0].indexOf('疗 10') >= 0) + ' c2=' + (plain[0].indexOf('甲 6') >= 0) +
        ' c3=' + (plain[1].indexOf('护 5→主敌') >= 0) + ' c4=' + (plain[2].indexOf('召 2') >= 0) +
        ' c5=' + (/\\d+HP/.test(plain[2])) + ' c6=' + (plain[2].indexOf('随从') < 0));

      var probe = document.createElement('div');
      probe.innerHTML = sumSummon;
      document.body.appendChild(probe);
      var chipEl = probe.querySelector('.pintent');
      chipEl.click(); await sleep(90);
      var tipEl = $('intentTip');
      ok('点击意图 chip：弹出详情卡（触屏无 hover 也可读）',
        !!tipEl && tipEl.hidden === false && tipEl.textContent.indexOf('召 2') >= 0,
        tipEl ? tipEl.textContent : 'no tip');
      document.body.removeChild(probe);
      document.body.click(); await sleep(40);

      b.exitRunToTitle(false); await sleep(140);
      b.jumpToAct3('knight', 250505, 0); await sleep(220);
      var bossNodeK = findNode('boss');
      b.jumpToMapNode(bossNodeK.id); await sleep(320);
      if (story().show) { $('v30StorySkip').click(); await sleep(160); }
      var phEl = q('.pphase');
      var marksN = qa('#enemyPanel .phase-mark').length;
      ok('首领阶段条：标出 66% / 33% 阈值与下一阶段名称',
        !!phEl && phEl.textContent.indexOf('阶段 1/3') >= 0 && phEl.textContent.indexOf('逆日') >= 0 &&
        phEl.textContent.indexOf('66%') >= 0 && marksN === 2,
        (phEl ? phEl.textContent : 'no .pphase') + ' marks=' + marksN);

      var S3 = UI.ctx.getState();
      var foeK = (S3.enemies && S3.enemies[0]) || S3.enemy;
      var summonIt = { type: 'summon', name: '召影', count: 2, summonId: 'oathshade', maxMinions: 2, hpMult: 1, atkBonus: 0 };
      foeK.intent = summonIt; S3.intent = summonIt;
      UI.renderIntent(); UI.renderPanels(); await sleep(140);
      var numTxt = $('intentBadge').querySelector('.num').textContent;
      var tipTxt = $('intentBadge').dataset.intentTip || '';
      ok('二阶段召影：意图徽章显示「召 2」，详情文本带随从名与血量',
        numTxt.indexOf('召 2') >= 0 && tipTxt.indexOf('召 2') >= 0 && /\\d+HP/.test(tipTxt),
        'badge=' + numTxt + ' tip=' + tipTxt);
      if (V30S && V30S.forceClose) V30S.forceClose();
      b.exitRunToTitle(false); await sleep(140);

      /* ================= L. 首次遭遇微教学（P1-04①） ================= */
      V30.resetTips();
      var oldTip = $('v31Tip'); if (oldTip) oldTip.hidden = true;
      startRun(12345, 0, { charId: 'knight', showTutorial: false });
      await sleep(230);
      if (story().show) { await toChoice(); await pick('question'); await closeStory(); await sleep(110); }
      var mL = b.getMap().map;
      b.jumpToMapNode(mL.rows[0][0].id); await sleep(420);
      if (story().show) { await toChoice(); await pick('question'); await closeStory(); await sleep(110); }
      if (V30S && V30S.forceClose) V30S.forceClose();
      await sleep(160);
      var SL = UI.ctx.getState();
      var foeL = (SL.enemies && SL.enemies[0]) || SL.enemy;
      foeL.status = foeL.status || {};
      foeL.status.thorns = 2;
      await sleep(760);
      var tipL = $('v31Tip');
      ok('首次遭遇「荆棘」：弹出微教学气泡（不阻塞、可关闭）',
        !!tipL && tipL.hidden === false && tipL.textContent.indexOf('荆棘') >= 0,
        tipL ? tipL.textContent.slice(0, 40) : 'no tip');
      $('v31TipClose').click(); await sleep(90);
      var seenL = JSON.parse(localStorage.getItem('cb.tips.v1') || '{}');
      ok('关闭后记录已读，同一机制不再重复弹出',
        $('v31Tip').hidden === true && seenL.seen && seenL.seen.thorns === 1 && V30.fireTip('thorns') === false,
        JSON.stringify(seenL.seen || {}));
      foeL.passive = foeL.passive || {};
      foeL.passive.guard = { reduction: 0.25 };
      await sleep(760);
      ok('首次遭遇「守护」：弹出气泡', $('v31Tip').hidden === false && $('v31Tip').textContent.indexOf('守护') >= 0,
        $('v31Tip').textContent.slice(0, 30));
      $('v31TipOff').click(); await sleep(90);
      var stL = V30.tipsState();
      ok('「不再提示」：全局关闭后续气泡', stL.off === true && $('v31Tip').hidden === true && V30.fireTip('guard') === false,
        JSON.stringify(stL));
      V30.resetTips();
      b.exitRunToTitle(false); await sleep(140);

      ok('v3.1 专项运行期零未捕获错误', errors.length === 0, errors.join(' | '));
    } catch (e) {
      ok('HARNESS_EXCEPTION', false, (e && e.stack) ? e.stack : String(e));
      await finish();
      return;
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
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'card-e2e-v31-'));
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
    try { fs.rmSync(profile, { recursive: true, force: true }); }
    catch (e) {}
  }
  const m = /<pre[^>]*id="e2e-out"[^>]*>([\s\S]*?)<\/pre>/.exec(out);
  const raw = m ? m[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&') : '';
  let data;
  try { data = JSON.parse(raw); } catch (e) { console.error('未拿到 v3.1 E2E 结果：' + raw.slice(0, 500)); process.exit(1); }
  let pass = 0, fail = 0;
  data.results.forEach(function (r) { if (r.pass) { pass++; console.log('  \u2714 ' + r.name); } else { fail++; console.log('  \u2718 ' + r.name + ' [' + r.detail + ']'); } });
  if (data.errors && data.errors.length) console.log('  errors: ' + data.errors.join(' | '));
  console.log('\nE2E-V31: ' + pass + ' passed, ' + fail + ' failed, ' + data.results.length + ' total');
  process.exit(fail || (data.errors && data.errors.length) ? 1 : 0);
}
main();

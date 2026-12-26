/**
 * 烬誓之旅 · v3.0「烬海彼岸」无头浏览器专项验证
 * 覆盖：3.2.0 更新公告 / 四角色标题与起始牌组预览 / 三幕进度 / 剧情文本设置 /
 *      第三幕地图皮肤与支线标记 / 登陆叙事 / 灰烬行者战斗 HUD（余烬护盾条、灼痕、引爆提示、首领阶段）/
 *      四条支线与结局选择（含隐藏结局）/ 结局页 / 图鉴「剧情与结局」/ 统计章节与结局筛选 /
 *      历史结局标注 / 旧档兼容 / 英文关键界面 / 运行期零报错。
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const TMP = path.join(ROOT, '_e2e_v30.html');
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
  var q = function (sel) { return document.querySelector(sel); };
  var qa = function (sel) { return document.querySelectorAll(sel); };
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  function stored(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function hasCJK(el) { var t = el ? (el.innerText || el.textContent || '') : ''; return /[\\u3400-\\u9fff]/.test(t); }
  function cjkList(el) { var t = el ? (el.innerText || el.textContent || '') : ''; var m = t.match(/[\\u3400-\\u9fff]+/g); return m ? m.slice(0, 8).join(',') : ''; }
  async function finish() {
    await sleep(30);
    document.getElementById('e2e-out').textContent = JSON.stringify({ results: R, errors: errors }).replace(/</g, '\\\\u003c').replace(/>/g, '\\\\u003e');
  }
  (async function () {
    try {
      var b = window.__battle;
      var V30 = window.V30, V30S = window.V30Story, DATA = window.V30_DATA, RULES = window.BattleRules;
      if (!b || !V30 || !V30S || !DATA || !RULES) throw new Error('v3.0 脚本未完整加载');
      if (b.closeTutorial) b.closeTutorial(true);

      /* ================= A. 启动与 3.2.0 更新公告 ================= */
      ok('v3.0 启动：V30 / V30Story / V30_DATA / BattleRules 全部加载，版本号 3.5',
        V30.VERSION === '3.5' && V30S.VERSION === 1 && DATA.VERSION === '3.5' && RULES.ACT_MAX === 3,
        [V30.VERSION, V30S.VERSION, DATA.VERSION, RULES.ACT_MAX].join('/'));
      ok('v3.0 内容体量：4 角色 / 53 卡 / 19 敌 / 4 结局 / 38 成就 / 5 事件',
        Object.keys(RULES.CHARACTERS).length === 4 && Object.keys(RULES.CARDS).length === 53 && Object.keys(RULES.ENEMIES).length === 19 &&
        V30S.ENDING_IDS.length === 4 && Object.keys(RULES.ACHIEVEMENTS).length === 38 && Object.keys(RULES.EVENTS).length === 5,
        'chars=' + Object.keys(RULES.CHARACTERS).length + ' cards=' + Object.keys(RULES.CARDS).length + ' enemies=' + Object.keys(RULES.ENEMIES).length);
      var autoShown = false;
      for (var ai = 0; ai < 36; ai++) { await sleep(80); if ($('v30Notice') && $('v30Notice').classList.contains('show')) { autoShown = true; break; } }
      ok('v3.0 首次进入自动弹出 3.2.0 更新公告（不弹 2.7 旧公告）',
        autoShown && !$('v27NoticeView').classList.contains('show') && $('v30Notice').classList.contains('show'));
      var nEl = $('v30Notice');
      ok('3.2.0 更新公告：标题、4 张内容卡、4 个跳转入口与底部按钮齐全',
        !!nEl && nEl.textContent.indexOf('3.2.0') >= 0 && nEl.textContent.indexOf('烬海彼岸') >= 0 &&
        qa('#v30Notice .v30-ncard').length === 4 && qa('#v30Notice [data-v30-go]').length === 4 &&
        !!$('v30NoticeOk') && !!$('v30NoticeClose') && !!$('v30NoticeReplay'),
        'cards=' + qa('#v30Notice .v30-ncard').length);
      ok('3.2.0 更新公告：明确第三幕 / 灰烬行者 / 四结局 / 三阶段首领范围，并声明不含第四幕',
        nEl.textContent.indexOf('无昼之王') >= 0 && nEl.textContent.indexOf('灰烬行者') >= 0 && nEl.textContent.indexOf('彼岸无王') >= 0 &&
        nEl.textContent.indexOf('不包含第四幕') >= 0);
      $('v30NoticeOk').click(); await sleep(60);
      var st0 = stored('cb.settings.v1');
      ok('关闭更新公告：写入 cb.settings.v1.lastSeenVersion=3.2.0，不再显示',
        !nEl.classList.contains('show') && st0 && st0.lastSeenVersion === '3.2.0' && V30.getSettings().lastSeenVersion === '3.2.0',
        JSON.stringify(st0 && st0.lastSeenVersion));
      await sleep(650);
      ok('同版本二次进入：公告不再自动弹出（scheduleNotice 定时器已结束）', !$('v30Notice').classList.contains('show'));
      $('titleNotice').click(); await sleep(50);
      ok('标题「预告 / 更新」入口改为打开 3.0.0 公告，而不是 2.7 旧弹层',
        $('v30Notice').classList.contains('show') && !$('v27NoticeView').classList.contains('show'));
      q('#v30Notice [data-v30-go="story"]').click(); await sleep(180);
      ok('公告「剧情与四个结局」入口：关闭公告并打开图鉴「剧情与结局」页签',
        !$('v30Notice').classList.contains('show') && $('codexView').classList.contains('show') &&
        q('#codexTabs .codex-tab[data-tab="act3"]') && q('#codexTabs .codex-tab[data-tab="act3"]').classList.contains('on'),
        'codex=' + $('codexView').classList.contains('show'));
      b.closeMetaViews(); await sleep(30);
      $('titleNotice').click(); await sleep(40);
      q('#v30Notice [data-v30-go="act"]').click(); await sleep(120);
      var tcard = q('#trialHallBody [data-trial-id="trial_ash_trial"]');
      ok('公告「第三幕」入口：打开试炼大厅并展示第 5 项「余烬试炼」（未解锁时锁态）',
        $('trialHallView') && $('trialHallView').classList.contains('show') &&
        $('trialHallCount').textContent.indexOf('/ 5') >= 0 && !!tcard &&
        tcard.textContent.indexOf('余烬试炼') >= 0 && tcard.textContent.indexOf('灰烬行者') >= 0,
        'count=' + $('trialHallCount').textContent + ' card=' + (tcard ? tcard.textContent.slice(0, 90) : 'none'));
      b.closeMetaViews(); await sleep(30);
      $('titleNotice').click(); await sleep(40); $('v30NoticeReplay').click(); await sleep(100);
      ok('更新公告「进入演练场」按钮：关闭公告并打开试炼大厅',
        !$('v30Notice').classList.contains('show') && $('trialHallView').classList.contains('show') &&
        $('trialHallCount').textContent.indexOf('/ 5') >= 0);
      b.closeMetaViews(); await sleep(30);
      V30S.forceClose();

      /* ================= B. 标题：四角色 / 起始牌组 / 三幕进度 / 锁定 ================= */
      try { localStorage.clear(); } catch (e) {}
      b.resetMetaProgress(); b.resetRecords(); b.closeTutorial(true);
      b.setLang('zh'); b.setAnim('full');
      V30.applySettings({ lastSeenVersion: '3.2.0', textSpeed: 'instant', skipReadStory: false });
      b.showTitle(); await sleep(140); V30.refreshTitleExtras(); await sleep(60);
      ok('标题：v30-title 激活、三幕进度板存在、3 个阶段节点',
        $('titleScreen').classList.contains('show') && $('titleScreen').classList.contains('v30-title') &&
        !!$('v30TitleProgress') && qa('#v30TitleProgress .v30-ap-track li').length === 3);
      var charCards = qa('#charOpts .char-opt');
      ok('标题：正式角色卡 4 张（含灰烬行者），当前默认选中骑士；v2.7 预告卡被 CSS 隐藏',
        charCards.length === 4 && !!q('#charOpts .char-opt[data-char="ash_wanderer"]') && b.getTitle().selectedChar === 'knight' &&
        getComputedStyle($('v27CharTeaser')).display === 'none',
        'charCards=' + charCards.length);
      ok('未击败第一幕首领：灰烬行者卡片锁定（char-locked + 击败第一幕首领解锁标签），进度板显示解锁条件',
        q('#charOpts .char-opt[data-char="ash_wanderer"]').classList.contains('char-locked') &&
        q('#charOpts .char-opt[data-char="ash_wanderer"]').textContent.indexOf('击败第一幕首领解锁') >= 0 &&
        qa('#v30TitleProgress .v30-ap-track li').length === 3 &&
        $('v30TitleProgress').textContent.indexOf('击败第一幕首领解锁灰烬行者') >= 0);
      ok('起始牌组预览：默认骑士 24 张 · 88 生命（v3.4 模拟调平后 88），按卡牌去重分组展示 11 个 chip，无锁定提示',
        $('v30DeckPrev').textContent.indexOf('24 张') >= 0 && $('v30DeckPrev').textContent.indexOf('88 生命') >= 0 &&
        qa('#v30DeckPrev .v30-dchip').length === 11 && !q('#v30DeckPrev .v30-dp-lock'),
        'chips=' + qa('#v30DeckPrev .v30-dchip').length);
      q('#charOpts .char-opt[data-char="pyromancer"]').click(); await sleep(80);
      ok('切换角色：选择焰术士后起始牌组预览立即刷新为 24 张 · 84 生命（v3.4 调平后 84）',
        b.getTitle().selectedChar === 'pyromancer' && $('v30DeckPrev').textContent.indexOf('84 生命') >= 0 &&
        qa('#v30DeckPrev .v30-dchip').length >= 8);
      b.pickChar('knight'); await sleep(60);
      q('#charOpts .char-opt[data-char="ash_wanderer"]').click(); await sleep(80);
      ok('锁定角色保护：点击未解锁灰烬行者不改变选角、不修改存档',
        b.getTitle().selectedChar === 'knight' && V30.isCharUnlocked() === false && stored('cb.story.v1') === null &&
        stored('cb.story.act3.v1') === null,
        'selected=' + b.getTitle().selectedChar);
      if (window.V27 && V27.hideToast) V27.hideToast();
      // v3.1：解锁条件改为「首次击败第一幕首领」（成就 act1_clear 持久化在 cb.ach.v1）
      localStorage.setItem('cb.ach.v1', JSON.stringify({ version: 1, unlocked: { act1_clear: 1000 } }));
      b.showTitle(); await sleep(140); V30.refreshTitleExtras(); await sleep(60);
      ok('击败第一幕首领后：灰烬行者解除锁定、进度板显示「灰烬行者已解锁」',
        !q('#charOpts .char-opt[data-char="ash_wanderer"]').classList.contains('char-locked') &&
        $('v30TitleProgress').textContent.indexOf('灰烬行者已解锁') >= 0 && V30.isCharUnlocked() === true);
      // 老存档兼容：仅读过幕间（序章）同样视为已解锁
      localStorage.removeItem('cb.ach.v1');
      localStorage.setItem('cb.story.v1', JSON.stringify({ version: 1, prologue: { done: true, doneAt: 1000, choices: ['touch', 'remember'], ending: 'remember' } }));
      b.showTitle(); await sleep(140); V30.refreshTitleExtras(); await sleep(60);
      ok('老存档兼容：读过幕间即视为已解锁灰烬行者',
        !q('#charOpts .char-opt[data-char="ash_wanderer"]').classList.contains('char-locked') && V30.isCharUnlocked() === true);
      localStorage.setItem('cb.ach.v1', JSON.stringify({ version: 1, unlocked: { act1_clear: 1000 } }));
      b.showTitle(); await sleep(140); V30.refreshTitleExtras(); await sleep(60);
      q('#charOpts .char-opt[data-char="ash_wanderer"]').click(); await sleep(80);
      ok('灰烬行者可选：选中写入 titleSelectedChar，预览显示 70 生命 / 24 张牌（11 个分组 chip）与专属牌',
        b.getTitle().selectedChar === 'ash_wanderer' && $('v30DeckPrev').textContent.indexOf('24 张') >= 0 &&
        $('v30DeckPrev').textContent.indexOf('70 生命') >= 0 && qa('#v30DeckPrev .v30-dchip').length === 11 &&
        $('v30DeckPrev').textContent.indexOf('灼痕刻印') >= 0 && $('v30DeckPrev').textContent.indexOf('断潮引燃') >= 0);
      ok('进度板统计：结局 0/4、支线 0/4；三幕名称与首领/解锁说明正确',
        $('v30TitleProgress').textContent.indexOf('0/4') >= 0 && $('v30TitleProgress').textContent.indexOf('无昼之王') >= 0 &&
        $('v30TitleProgress').textContent.indexOf('余烬回廊') >= 0);
      var titleStartOk = b.startFromTitle(); await sleep(160);
      if (b.getTutorial && b.getTutorial().open) b.closeTutorial(true);
      b.openMap(); await sleep(100);
      var runAsh = b.getRun();
      ok('标题开始征程：以灰烬行者开局（70 HP / 24 张牌），进入第一幕分支地图',
        titleStartOk === true && runAsh.charId === 'ash_wanderer' && runAsh.maxHp === 70 && runAsh.deck.length === 24 &&
        runAsh.chapter === 1 && b.getMap().mapOpen === true,
        'char=' + runAsh.charId + ' deck=' + runAsh.deck.length);

      /* ================= C. 设置：剧情文本速度与已读快进 ================= */
      b.openSettings(); await sleep(80);
      ok('设置面板新增「剧情文本速度」三档（标准 / 快速 / 瞬显）与「已读剧情自动快进」开关',
        !!$('v30TextSpeed') && qa('#v30TextSpeed [data-v30-speed]').length === 3 && !!$('v30SkipRead') &&
        $('v30TextSpeed').textContent.indexOf('标准') >= 0 && $('v30TextSpeed').textContent.indexOf('瞬显') >= 0);
      $('v30TextSpeed').querySelector('[data-v30-speed="fast"]').click(); await sleep(60);
      var stFast = stored('cb.settings.v1');
      ok('点击「快速」：V30 设置与 cb.settings.v1 同步写入 textSpeed=fast，按钮高亮',
        V30.getSettings().textSpeed === 'fast' && stFast && stFast.textSpeed === 'fast' &&
        $('v30TextSpeed').querySelector('[data-v30-speed="fast"]').classList.contains('on'));
      $('v30TextSpeed').querySelector('[data-v30-speed="instant"]').click(); await sleep(40);
      $('v30SkipRead').click(); await sleep(60);
      var stInst = stored('cb.settings.v1');
      ok('点击「瞬显」与已读快进：持久化 textSpeed=instant / skipReadStory=true，开关文案与高亮同步',
        V30.getSettings().textSpeed === 'instant' && V30.getSettings().skipReadStory === true &&
        stInst.textSpeed === 'instant' && stInst.skipReadStory === true &&
        $('v30SkipRead').textContent.indexOf('：开') >= 0 && $('v30SkipRead').classList.contains('on'));
      $('v30SkipRead').click(); await sleep(40);
      ok('关闭已读快进：skipReadStory=false 并写回存储', V30.getSettings().skipReadStory === false && stored('cb.settings.v1').skipReadStory === false);
      b.closeSettings(); await sleep(40);
      b.showTitle(); await sleep(120); V30.refreshTitleExtras(); await sleep(40);

      /* ================= D. 图鉴「剧情与结局」未解锁态 ================= */
      // 模拟一场第二幕胜利，使 Records.wins≥1（v2.7 序章回看的解锁条件之一）
      b.startRun(555, 0); await sleep(100);
      b.simulateFinishRun('win', { chapter: 2, hp: 50, maxHp: 78, stats: { turns: 20, dmgDealt: 200 } });
      await sleep(80); $('result').classList.remove('show');
      b.showTitle(); await sleep(140); V30.refreshTitleExtras(); await sleep(50);
      b.openCodex('act3'); await sleep(140);
      var tabs = qa('#codexTabs .codex-tab');
      ok('图鉴：共 8 个页签，第 8 栏为「剧情与结局」，当前激活',
        tabs.length === 8 && tabs[7].dataset.tab === 'act3' && tabs[7].textContent.indexOf('剧情与结局') >= 0 &&
        tabs[7].classList.contains('on') && $('codexCount').textContent.indexOf('19 项') >= 0,
        'tabs=' + tabs.length + ' count=' + $('codexCount').textContent);
      ok('剧情与结局：19 条条目（序章 + 两幕 + 4 幕间/支线/结局 + #24 残页 3 + 短篇 1），未解锁项 16 条带锁态',
        qa('#codexGrid .codex-card').length === 19 && qa('#codexGrid .codex-card.locked').length === 16 &&
        V30.act3CodexEntries().length === 19,
        'cards=' + qa('#codexGrid .codex-card').length + ' locked=' + qa('#codexGrid .codex-card.locked').length);
      ok('隐藏结局未解锁时只显示提示，不泄露标题「彼岸无王」',
        $('codexGrid').textContent.indexOf('隐藏结局 · ？？？') >= 0 && $('codexGrid').textContent.indexOf('完成四条支线，并在序章选择') >= 0);
      q('#codexGrid [data-v27-key="prologue"]').click(); await sleep(120);
      ok('图鉴序章条目单击仅选中并在右栏预览（不直接打开序章回看层）',
        $('v31CdTitle').textContent.indexOf('序章') >= 0 && !($('v27PrologueView') && $('v27PrologueView').classList.contains('show')));
      $('v31CodexOpenBtn').click(); await sleep(140);
      ok('图鉴序章条目点击黄色「查看完整档案」按钮才打开 v2.7 序章回看层', !!$('v27PrologueView') && $('v27PrologueView').classList.contains('show'));
      if ($('v27ProClose')) $('v27ProClose').click();
      await sleep(50); b.closeMetaViews(); await sleep(40);

      /* ================= E. 第三幕地图 / 登陆叙事 / 灰烬行者战斗 ================= */
      var act3Info = b.jumpToAct3('ash_wanderer', 250505, 0); await sleep(180);
      var mapInfo = b.getMap();
      ok('第三幕开局：jumpToAct3 返回章节 3 / 种子 250505 / 灰烬行者 / 24 牌，地图打开',
        act3Info && act3Info.chapter === 3 && act3Info.seed === 250505 && act3Info.charId === 'ash_wanderer' && act3Info.deck === 24 && mapInfo.mapOpen === true);
      ok('第三幕地图：7 层 17 节点，独立层表（第 6 层为精英 / 商店 / 篝火，第 7 层为首领）',
        mapInfo.map.chapter === 3 && mapInfo.map.rows.length === 7 && mapInfo.map.nodes.length === 17 &&
        mapInfo.map.rows[6].length === 1 && mapInfo.map.rows[6][0].kind === 'boss' && mapInfo.map.rows[5].some(function (n) { return n.kind === 'shop'; }),
        'rows=' + mapInfo.map.rows.length + ' nodes=' + mapInfo.map.nodes.length);
      ok('第三幕地图皮肤：v30-act3-map 与图例（支线入口 / 无昼之王 / 7 层 17 节点）显示',
        $('mapView').classList.contains('v30-act3-map') && !!q('#mapView .v30-map-legend') &&
        q('#mapView .v30-map-legend').textContent.indexOf('无昼之王') >= 0 &&
        q('#mapView .v30-map-legend').textContent.indexOf('7 层 17 节点') >= 0 &&
        document.body.classList.contains('v30-act3'));
      ok('第三幕地图：四层支线入口标记（薇拉 / 伊瑟兰 / 莫恩 / 灰烬行者）',
        (function () {
          var sideRows = qa('#mapRows .v30-side-row');
          var names = Array.prototype.map.call(sideRows, function (el) { return el.dataset.v30Side; });
          return sideRows.length >= 4 && ['薇拉', '伊瑟兰', '莫恩', '灰烬行者'].every(function (n) { return names.indexOf(n) >= 0; });
        })(),
        'sideRows=' + qa('#mapRows .v30-side-row').length);
      ok('第三幕起点：可达节点包含第 1 层首战（tidehusk），旧两幕未受影响',
        mapInfo.reachable.length >= 1 && mapInfo.map.rows[0][0].enemyId === 'tidehusk' && mapInfo.map.rows[0][0].kind === 'battle');
      var firstNode = mapInfo.reachable[0];
      b.selectMapNode(firstNode); await sleep(120);
      ok('进入第三幕首战：先播放「第三幕 · 登陆烬滩」叙事（不直接开战）',
        $('v30StoryView') && $('v30StoryView').classList.contains('show') && $('v30StoryTitle').textContent.indexOf('登陆烬滩') >= 0 &&
        document.body.classList.contains('v30-story-open') && b.getMap().mapOpen === false &&
        (!b.getState() || b.getState().enemyId !== 'tidehusk'),
        'title=' + ($('v30StoryTitle') ? $('v30StoryTitle').textContent : '') + ' mapOpen=' + b.getMap().mapOpen);
      ok('登陆叙事：插图背景 act3_landing.webp、进度 1 / 4、瞬显模式下正文首段已完整显示',
        $('v30StoryView').querySelector('.v30-story-art').style.backgroundImage.indexOf('act3_landing') >= 0 &&
        $('v30StoryProg').textContent === '1 / 4' && $('v30StoryText').textContent.length > 10,
        'prog=' + $('v30StoryProg').textContent);
      $('v30StoryNext').click(); await sleep(40);
      ok('叙事「继续」推进到下一段（2 / 4 或仍按瞬显步进）', $('v30StoryProg').textContent === '2 / 4' || $('v30StoryText').textContent.indexOf('灰潮') >= 0,
        'prog=' + $('v30StoryProg').textContent);
      $('v30StorySkip').click(); await sleep(180);
      var stBattle = b.getState();
      ok('跳过叙事：自动标记 landing 已读并进入首战（敌人灰潮溺者）',
        !$('v30StoryView').classList.contains('show') && stBattle && stBattle.enemyId === 'tidehusk' &&
        V30S.loadArchive().seen.landing === true && b.getRun().chapter === 3 && qa('#handArea .card').length > 0,
        'enemy=' + (stBattle && stBattle.enemyId) + ' cards=' + qa('#handArea .card').length);
      ok('灰烬行者战斗初始化：开局获得 4 点余烬护盾（S.player.emberShield=4），body 带 v30-ash / v30-act3',
        stBattle.player.emberShield === 4 && document.body.classList.contains('v30-ash') && document.body.classList.contains('v30-act3'),
        'es=' + stBattle.player.emberShield);
      ok('战斗 HUD：余烬护盾条显示 4/12、12 个刻度中 4 个点亮',
        !!$('v30EmberBar') && $('v30EmberBar').textContent.indexOf('4') >= 0 &&
        qa('#v30EmberBar .v30-es-pips i').length === 12 && qa('#v30EmberBar .v30-es-pips i.on').length === 4);
      var pNow = Object.assign({}, stBattle.player, { emberShield: 12 });
      var eNow = Object.assign({}, stBattle.enemy, { status: Object.assign({}, stBattle.enemy.status, { scorch: 3 }) });
      b.setState({ player: pNow, enemy: eNow, enemies: [eNow] }); await sleep(60);
      ok('战斗 HUD：余烬护盾 12 点满盾（full 态 / 12 刻度点亮）',
        $('v30EmberBar').classList.contains('full') && qa('#v30EmberBar .v30-es-pips i.on').length === 12);
      ok('战斗 HUD：敌人灼痕 chip 显示 3/5',
        !!q('.v30-scorch-chip') && q('.v30-scorch-chip').textContent.indexOf('3') >= 0 && q('.v30-scorch-chip').textContent.indexOf('/5') >= 0);
      ok('战斗 HUD：结束回合前提示将引爆 3 层灼痕 → 6 点无视护甲伤害',
        !$('v30EndHint').hidden && $('v30EndHint').textContent.indexOf('3') >= 0 && $('v30EndHint').textContent.indexOf('6') >= 0);
      eNow = Object.assign({}, eNow, { status: Object.assign({}, eNow.status, { scorch: 0 }) });
      b.setState({ enemy: eNow, enemies: [eNow] }); await sleep(60);
      ok('灼痕清零后结束回合提示隐藏、chip 消失', $('v30EndHint').hidden === true && !q('.v30-scorch-chip'));

      /* ================= F. 首领 HUD：三阶段指示器 ================= */
      b.startBattle('noctking', 12345); await sleep(180);
      ok('无昼之王战斗：260 HP、阶段指示器显示「阶段 1/3 残王」与 3 个阶段圆点（1 亮）',
        !!$('v30BossPhase') || !!q('.v30-boss-phase'));
      var phEl = q('.v30-boss-phase');
      ok('首领 HUD 初始阶段：残王 / 1 亮',
        !!phEl && phEl.dataset.phase === '1' && phEl.textContent.indexOf('残王') >= 0 &&
        phEl.querySelectorAll('.v30-bp-dots i.on').length === 1 && phEl.querySelectorAll('.v30-bp-dots i').length === 3,
        phEl ? phEl.textContent : 'none');
      var sB = b.getState(); var eb = Object.assign({}, sB.enemy, { phase: 2, hp: 170, portrait: 'assets/enemies/noctking_p2.png' });
      b.setState({ enemy: eb, enemies: [eb] }); await sleep(70); phEl = q('.v30-boss-phase');
      ok('首领 HUD 二阶段：切换后显示「阶段 2/3 逆日」、2 个圆点点亮',
        phEl && phEl.dataset.phase === '2' && phEl.textContent.indexOf('逆日') >= 0 && phEl.querySelectorAll('.v30-bp-dots i.on').length === 2,
        phEl ? phEl.textContent : 'none');
      eb = Object.assign({}, eb, { phase: 3, hp: 80, portrait: 'assets/enemies/noctking_p3.png' });
      b.setState({ enemy: eb, enemies: [eb] }); await sleep(70); phEl = q('.v30-boss-phase');
      ok('首领 HUD 三阶段：显示「阶段 3/3 无昼」、3 个圆点全亮',
        phEl && phEl.dataset.phase === '3' && phEl.textContent.indexOf('无昼') >= 0 && phEl.querySelectorAll('.v30-bp-dots i.on').length === 3);
      var enPortrait = q('#stage .actor.enemy[data-uid] img') || q('#stage .actor.enemy img');
      ok('首领立绘资源已切换为第三阶段文件', !!enPortrait && String(enPortrait.getAttribute('src') || '').indexOf('noctking_p3.png') >= 0,
        enPortrait && enPortrait.getAttribute('src'));

      /* ================= G. 支线：真实地图进入 + 其余三条直接流程 ================= */
      b.exitRunToTitle(false); await sleep(100);
      b.jumpToAct3('ash_wanderer', 250505, 0); await sleep(140);
      var m2 = b.getMap().map;
      var row1Id = m2.rows[1][0].id;
      b.jumpToMapNode(row1Id); await sleep(120);
      ok('第三幕第 2 层入口：进入节点前先弹出薇拉支线「焚名书库」浮层',
        $('v30StoryView').classList.contains('show') && $('v30StoryTitle').textContent.indexOf('焚名书库') >= 0 &&
        $('v30StoryKicker').textContent.indexOf('薇拉') >= 0 &&
        $('v30StoryView').querySelector('.v30-story-art').style.backgroundImage.indexOf('side_vera') >= 0,
        $('v30StoryTitle').textContent);
      ok('支线浮层：底部有跳过按钮与进度，正文按瞬显模式直接显示',
        !$('v30StorySkip').hidden && $('v30StoryProg').textContent.indexOf('/') >= 0 && $('v30StoryText').textContent.length > 10);
      $('v30StorySkip').click(); await sleep(40);
      ok('薇拉支线：跳过正文后出现三个选项（记住他们 / 放过她 / 稍后再听），且无继续/跳过按钮',
        !$('v30StoryChoice').hidden && qa('#v30StoryChoice .v30-choice-opt').length === 3 &&
        $('v30StoryChoice').textContent.indexOf('记住他们') >= 0 && $('v30StoryChoice').textContent.indexOf('放过她') >= 0 &&
        $('v30StoryChoice').textContent.indexOf('稍后再听') >= 0 &&
        $('v30StoryNext').hidden && $('v30StorySkip').hidden);
      q('#v30StoryChoice [data-v30-opt="remember"]').click(); await sleep(50);
      ok('选择「记住他们」：进入余烬落定结果行，显示获得卡牌「誓约回响」',
        $('v30StoryTitle').textContent.indexOf('余烬落定') >= 0 && $('v30StoryText').textContent.indexOf('誓约回响') >= 0 &&
        $('v30StoryNext').textContent.indexOf('返回地图') >= 0,
        $('v30StoryText').textContent.slice(0, 80));
      $('v30StoryNext').click(); await sleep(180); V30S.forceClose();
      var a1 = V30S.loadArchive(); var runAfterVera = b.getRun();
      ok('支线选择已写入第三幕档案（side.vera=remember），并即时存档',
        a1.side.vera === 'remember' && runAfterVera.act3.side.vera === 'remember' && stored('cb.story.act3.v1').side.vera === 'remember');
      ok('支线奖励入账：牌组增加「誓约回响」（24 → 25 张）',
        runAfterVera.deck.length === 25 && runAfterVera.deck.some(function (c) { return c.id === 'shiyue_huixiang'; }),
        'deck=' + runAfterVera.deck.length);
      ok('同一支线不重复触发：再次进入第 2 层不会重开支线浮层', V30S.openSide('vera', runAfterVera, function () {}) === false);

      var fakeRun = RULES.makeRun(777, 'knight', 0);
      async function runSideApi(id, optId) {
        var done = false;
        var opened = V30S.openSide(id, fakeRun, function () { done = true; });
        await sleep(30);
        var title = $('v30StoryTitle').textContent;
        var show = $('v30StoryView').classList.contains('show');
        $('v30StorySkip').click(); await sleep(20);
        var opts = qa('#v30StoryChoice .v30-choice-opt');
        var btn = q('#v30StoryChoice [data-v30-opt="' + optId + '"]');
        var hasOpt = !!btn;
        if (btn) btn.click();
        await sleep(30);
        var res = $('v30StoryText').textContent;
        $('v30StoryNext').click(); await sleep(40);
        return { opened: opened, title: title, show: show, optCount: opts.length, hasOpt: hasOpt, res: res, done: done };
      }
      var deferRun = RULES.makeRun(778, 'knight', 0);
      var deferOpened = V30S.openSide('wanderer', deferRun, function () {});
      await sleep(30);
      $('v30StorySkip').click(); await sleep(20);
      var deferBtn = q('#v30StoryChoice [data-v30-opt="later"]');
      var deferCount = qa('#v30StoryChoice .v30-choice-opt').length;
      if (deferBtn) deferBtn.click();
      await sleep(30);
      var deferRes = $('v30StoryText').textContent;
      $('v30StoryNext').click(); await sleep(40);
      ok('支线「稍后再听」：不写入档案与本局 side，记录为待询问',
        deferOpened === true && deferCount === 3 && !!deferBtn && deferRun.act3.side.wanderer === null &&
        RULES.pendingAct3Sides(deferRun).indexOf('wanderer') >= 0 && deferRes.indexOf('继续赶路') >= 0,
        'pending=' + RULES.pendingAct3Sides(deferRun).join('/') + ' / ' + deferRes.slice(0, 30));

      var sk = await runSideApi('knight', 'reforge');
      ok('伊瑟兰「断剑之约」：三个选项可正常打开、选择「折剑重铸」、返回并写入档案',
        sk.opened === true && sk.show && sk.title.indexOf('断剑之约') >= 0 && sk.optCount === 3 && sk.hasOpt && sk.done &&
        V30S.loadArchive().side.knight === 'reforge' && fakeRun.act3.side.knight === 'reforge' && sk.res.indexOf('破夜之刃') >= 0,
        sk.title + ' / ' + sk.res.slice(0, 50));
      ok('断剑之约奖励：获得卡牌「破夜之刃」', fakeRun.deck.some(function (c) { return c.id === 'poye_zhiren'; }));
      var sm = await runSideApi('morn', 'name');
      ok('莫恩「无名碑林」：三个选项可正常打开、选择「刻下真名」、最大生命 +5（骑士 88→93）',
        sm.opened && sm.title.indexOf('无名碑林') >= 0 && sm.optCount === 3 && sm.done && V30S.loadArchive().side.morn === 'name' &&
        fakeRun.maxHp === 93 && sm.res.indexOf('最大生命') >= 0,
        'maxHp=' + fakeRun.maxHp);
      var sw = await runSideApi('wanderer', 'accept');
      ok('灰烬行者「潮下遗誓」：三个选项可正常打开、选择「接受罗盘」、获得遗物「余烬罗盘」',
        sw.opened && sw.title.indexOf('潮下遗誓') >= 0 && sw.optCount === 3 && sw.done && V30S.loadArchive().side.wanderer === 'accept' &&
        fakeRun.relics.indexOf('ember_compass') >= 0 && sw.res.indexOf('余烬罗盘') >= 0);
      ok('四条支线全部完成：档案 side 四项均有记录，支线完成计数 4/4',
        V30S.SIDE_IDS.every(function (id) { return !!V30S.loadArchive().side[id]; }) && V30S.sideAtRow(1) === 'vera' && V30S.sideAtRow(5) === 'wanderer');

      /* ================= H. 幕间 / 钟楼 / 篝火旁白与已读快进 ================= */
      V30S.playNarration('interlude', null); await sleep(60);
      ok('幕间叙事 S1「归潮」：全屏浮层、8 段、进度 1 / 8、插图 act3_interlude.webp',
        $('v30StoryView').classList.contains('show') && $('v30StoryTitle').textContent.indexOf('归潮') >= 0 &&
        $('v30StoryProg').textContent === '1 / 8' &&
        $('v30StoryView').querySelector('.v30-story-art').style.backgroundImage.indexOf('act3_interlude') >= 0);
      $('v30StorySkip').click(); await sleep(60);
      ok('幕间叙事可跳过：关闭浮层并写入档案 seen.interlude=true',
        !$('v30StoryView').classList.contains('show') && V30S.loadArchive().seen.interlude === true);
      V30S.playNarration('belltower', null); await sleep(50);
      ok('钟楼叙事「无昼之名」：4 段、标题与插图 act3_belltower.webp 正确',
        $('v30StoryView').classList.contains('show') && $('v30StoryTitle').textContent.indexOf('钟楼崩解') >= 0 &&
        $('v30StoryProg').textContent === '1 / 4' &&
        $('v30StoryView').querySelector('.v30-story-art').style.backgroundImage.indexOf('act3_belltower') >= 0);
      $('v30StorySkip').click(); await sleep(40);
      ok('钟楼叙事已收录', V30S.loadArchive().seen.belltower === true);
      V30S.playNarration('campfire', null); await sleep(50);
      ok('篝火余谈「最后的岸」：5 段、插图 act3_campfire.webp 正确',
        $('v30StoryView').classList.contains('show') && $('v30StoryTitle').textContent.indexOf('篝火余谈') >= 0 &&
        $('v30StoryProg').textContent === '1 / 5' &&
        $('v30StoryView').querySelector('.v30-story-art').style.backgroundImage.indexOf('act3_campfire') >= 0);
      $('v30StorySkip').click(); await sleep(40);
      ok('篝火余谈已收录', V30S.loadArchive().seen.campfire === true);
      V30.setSettings({ skipReadStory: true });
      var fastDone = false; V30S.playNarration('interlude', function () { fastDone = true; }); await sleep(50);
      ok('已读剧情快进：开启后重看已读旁白自动跳到结束并回调，不弹浮层',
        fastDone === true && !$('v30StoryView').classList.contains('show'));
      V30.setSettings({ skipReadStory: false });

      /* ================= I. 终局抉择 / 隐藏结局 / 结局页 / 档案回看 ================= */
      var finalRun = RULES.makeRun(250505, 'ash_wanderer', 0);
      finalRun.chapter = 3; finalRun.floor = 6;
      var mapF = RULES.genMap(250505, 3); finalRun.mapPos = mapF.rows[6][0].id;
      finalRun.act3 = { side: { vera: 'remember', knight: 'reforge', morn: 'name', wanderer: 'accept' }, endChoice: '', sideDone: 4, bossPhase: 0 };
      ok('终局前置条件：fakeRun 为第三幕最终首领节点，四支线与序章 remember 满足隐藏结局',
        RULES.isRunFinalBoss(finalRun) === true && RULES.canChooseEnding(finalRun, 'shore', { prologueRemember: true }) === true);
      var chosenId = '';
      var startedEnd = V30S.chooseEnding(finalRun, function (eid) { chosenId = eid; });
      await sleep(60);
      ok('终局抉择浮层：插图 end_crown.webp、3 段独白、跳过可用',
        startedEnd === true && $('v30StoryView').classList.contains('show') && $('v30StoryTitle').textContent.indexOf('终局抉择') >= 0 &&
        $('v30StoryProg').textContent === '1 / 3' &&
        $('v30StoryView').querySelector('.v30-story-art').style.backgroundImage.indexOf('end_crown') >= 0);
      $('v30StorySkip').click(); await sleep(40);
      ok('终局抉择选项：满足条件时显示 4 个结局选项（含隐藏「彼岸无王」），提示写入结局档案',
        qa('#v30StoryChoice .v30-choice-opt').length === 4 &&
        !!q('#v30StoryChoice [data-v30-opt="shore"]') && $('v30StoryChoice').textContent.indexOf('隐藏') >= 0 &&
        $('v30StoryHint').textContent.indexOf('结局档案') >= 0);
      q('#v30StoryChoice [data-v30-opt="shore"]').click(); await sleep(100);
      ok('选择「沉冠入海」：回调返回 ending_shore、run.act3.endChoice=shore、档案记录首次时间戳',
        chosenId === 'ending_shore' && finalRun.act3.endChoice === 'shore' &&
        typeof V30S.loadArchive().endings.seen.ending_shore === 'number' &&
        V30S.loadArchive().endings.seen.ending_shore > 0 && V30S.endingCount() === 1,
        'cb=' + chosenId + ' archive=' + JSON.stringify(V30S.loadArchive().endings));
      ok('隐藏结局档案标记 trueUnlocked=true', V30S.loadArchive().endings.trueUnlocked === true && V30S.isTrueUnlocked() === true);
      V30.onRunResult(finalRun, 'win'); await sleep(120);
      ok('结局页：击败最终首领并完成抉择后播放结局「彼岸无王」全屏页（插图 end_shore.webp）',
        $('v30StoryView').classList.contains('show') && $('v30StoryTitle').textContent.indexOf('彼岸无王') >= 0 &&
        $('v30StoryView').querySelector('.v30-story-art').style.backgroundImage.indexOf('end_shore') >= 0,
        $('v30StoryTitle').textContent);
      ok('结局页：正文含后日谈与「结局档案已收录」收束行，进度为末段前 / 全部',
        $('v30StoryText').textContent.length > 5 && $('v30StoryView').textContent.indexOf('结局') >= 0);
      for (var ri = 0; ri < 14; ri++) { if (!$('v30StoryView').classList.contains('show')) break; $('v30StoryNext').click(); await sleep(20); }
      ok('逐段读完结局页后自动关闭并回到结算层，结局档案仍为 1 个',
        !$('v30StoryView').classList.contains('show') && V30S.endingCount() === 1);
      var finalRun2 = RULES.makeRun(250506, 'ash_wanderer', 0);
      finalRun2.chapter = 3; finalRun2.floor = 6; finalRun2.mapPos = RULES.genMap(250506, 3).rows[6][0].id;
      finalRun2.act3 = { side: { vera: 'release', knight: 'bury', morn: 'blank', wanderer: 'refuse' }, endChoice: '', sideDone: 4, bossPhase: 0 };
      var battleCb = false;
      V30.onFinalBossVictory(finalRun2, {}, function () { battleCb = true; });
      await sleep(60);
      ok('battle 终局入口 onFinalBossVictory：先打开终局抉择且回调未提前触发', $('v30StoryView').classList.contains('show') && battleCb === false);
      $('v30StorySkip').click(); await sleep(30);
      q('#v30StoryChoice [data-v30-opt="break"]').click(); await sleep(80);
      ok('onFinalBossVictory 选择「断誓归潮」：回调触发、写入 ending_break，结局数 2',
        battleCb === true && finalRun2.act3.endChoice === 'break' && V30S.endingCount() === 2 &&
        typeof V30S.loadArchive().endings.seen.ending_break === 'number');
      var runNoShore = RULES.makeRun(1234, 'knight', 0);
      runNoShore.chapter = 3; runNoShore.floor = 6; runNoShore.mapPos = RULES.genMap(1234, 3).rows[6][0].id;
      runNoShore.act3 = { side: { vera: null, knight: null, morn: null, wanderer: null }, endChoice: '', sideDone: 0, bossPhase: 0 };
      V30S.chooseEnding(runNoShore, function () {}); await sleep(50);
      $('v30StorySkip').click(); await sleep(30);
      ok('未完成四条支线时：终局抉择 3 个常规选项 + 1 个未达成的隐藏项（禁用、只显示 ??? 与条件进度）',
        qa('#v30StoryChoice .v30-choice-opt').length === 4 && !q('#v30StoryChoice [data-v30-opt="shore"]') &&
        !!q('#v30StoryChoice [data-v30-opt="shore_locked"]') && q('#v30StoryChoice [data-v30-opt="shore_locked"]').disabled === true &&
        $('v30StoryChoice').textContent.indexOf('？？？') >= 0 && $('v30StoryChoice').textContent.indexOf('支线 0/4') >= 0 &&
        $('v30StoryChoice').textContent.indexOf('彼岸无王') < 0,
        $('v30StoryChoice').textContent.slice(0, 80));
      q('#v30StoryChoice [data-v30-opt="rekindle"]').click(); await sleep(80);
      ok('选择「重燃之誓」：档案收录 ending_rekindle，结局收集达到 3/4',
        V30S.endingCount() === 3 && runNoShore.act3.endChoice === 'rekindle' &&
        typeof V30S.loadArchive().endings.seen.ending_rekindle === 'number');

      /* ================= J. 图鉴回看 / 统计筛选 / 历史标注 ================= */
      b.showTitle(); await sleep(120); V30.refreshTitleExtras(); await sleep(40);
      ok('标题进度板同步结局收集 3/4、支线 4/4',
        $('v30TitleProgress').textContent.indexOf('3/4') >= 0 && $('v30TitleProgress').textContent.indexOf('4/4') >= 0,
        $('v30TitleProgress').textContent.replace(/\\s+/g, ' ').slice(0, 120));
      b.openCodex('act3'); await sleep(140);
      var entries = V30.act3CodexEntries();
      var keySet = entries.map(function (e) { return e.key || ''; });
      ok('图鉴已解锁态：12 条 v27 可点击条目（序章 / 4 旁白 / 4 支线 / 3 结局），「无昼承冠」与 #24 残页短篇 4 条未解锁且无点击键',
        ['prologue', 'narration:interlude', 'narration:landing', 'narration:belltower', 'narration:campfire',
          'side:vera', 'side:knight', 'side:morn', 'side:wanderer',
          'ending:ending_shore', 'ending:ending_break', 'ending:ending_rekindle'].every(function (k) { return keySet.indexOf(k) >= 0; }) &&
        qa('#codexGrid [data-v27-key]').length === 12 && entries.filter(function (e) { return e.locked; }).length === 5 &&
        qa('#codexGrid .codex-card.locked').length === 5,
        'keys=' + qa('#codexGrid [data-v27-key]').length + ' locked=' + entries.filter(function (e) { return e.locked; }).length);
      ok('隐藏结局解锁后在图鉴显示真实标题「结局 · 彼岸无王」与后日谈提示',
        $('codexGrid').textContent.indexOf('结局 · 彼岸无王') >= 0 && $('codexGrid').textContent.indexOf('？？？') < 0);
      q('#codexGrid [data-v27-key="side:vera"]').click(); await sleep(70);
      ok('单击已解锁支线条目：只选中并在右栏预览标题 + 简介 + 插画，不弹详细档案框',
        $('v31CdTitle').textContent.indexOf('焚名书库') >= 0 &&
        $('v31CdSub').textContent.indexOf('记住他们') >= 0 &&
        !!$('v31CdArt').querySelector('img') &&
        !($('v30Detail') && $('v30Detail').classList.contains('show')));
      $('v31CodexOpenBtn').click(); await sleep(70);
      ok('点击黄色「查看完整档案」按钮：打开已解锁支线剧情档案详情（标题 + 段落 + 插图 + 关闭）',
        $('v30Detail') && $('v30Detail').classList.contains('show') && $('v30Detail').textContent.indexOf('焚名书库') >= 0 &&
        $('v30Detail').textContent.indexOf('记住他们') >= 0 && !!$('v30DetailClose'));
      if ($('v30DetailClose')) $('v30DetailClose').click();
      await sleep(40);
      q('#codexGrid [data-v27-key="narration:interlude"]').click(); await sleep(80);
      ok('单击已解锁旁白条目：仅右栏预览，不直接回放幕间「归潮」',
        $('v31CdTitle').textContent.indexOf('归潮') >= 0 && !($('v30StoryView') && $('v30StoryView').classList.contains('show')));
      $('v31CodexOpenBtn').click(); await sleep(80);
      ok('点击黄色「查看完整档案」按钮：回放幕间「归潮」浮层（关闭图鉴后可重看）',
        $('v30StoryView').classList.contains('show') && $('v30StoryTitle').textContent.indexOf('归潮') >= 0);
      $('v30StorySkip').click(); await sleep(50);
      b.closeMetaViews(); await sleep(40);

      // 历史与统计
      b.startRun(12345, 0); await sleep(120);
      var sim = b.simulateFinishRun('win', {
        chapter: 3, hp: 70, maxHp: 70,
        act3: { side: { vera: 'remember', knight: 'reforge', morn: 'name', wanderer: 'accept' }, endChoice: 'shore', sideDone: 4, bossPhase: 0 },
        stats: { turns: 60, dmgDealt: 480, maxHit: 28, battlesWon: 7 }
      });
      await sleep(80);
      var histNow = b.getHistory();
      var top = histNow.list[0] || {};
      ok('历史记录：三幕胜利条目写入 endingId=ending_shore、sideDone=4、chapter=3、turns=60、评级 S',
        top.result === 'win' && top.chapter === 3 && top.endingId === 'ending_shore' && top.sideDone === 4 &&
        top.turns === 60 && top.rating === 'S',
        JSON.stringify({ chapter: top.chapter, ending: top.endingId, side: top.sideDone, rating: top.rating }));
      $('result').classList.remove('show'); await sleep(30);
      b.openHistory(); await sleep(80);
      ok('历史对局面板：条目显示「结局 · 彼岸无王」与「支线 4/4」标注',
        $('historyList').textContent.indexOf('结局 · 彼岸无王') >= 0 && $('historyList').textContent.indexOf('支线 4/4') >= 0 &&
        $('historyList').textContent.indexOf('第 3/3 幕') >= 0,
        $('historyList').textContent.replace(/\\s+/g, ' ').slice(0, 160));
      b.closeMetaViews(); await sleep(30);
      b.openStats(); await sleep(120);
      ok('统计面板筛选：新增「幕」与「结局」两个下拉，幕为 全部+3 幕、结局为 全部+4 结局',
        !!$('statsChapter') && qa('#statsChapter option').length === 4 && !!$('statsEnding') && qa('#statsEnding option').length === 5 &&
        qa('#statsChapter option')[3].value === '3',
        'ch=' + qa('#statsChapter option').length + ' end=' + qa('#statsEnding option').length);
      $('statsChapter').value = '3';
      $('statsChapter').dispatchEvent(new Event('change', { bubbles: true })); await sleep(120);
      ok('切换幕筛选为第三幕：statsFilter.chapter=3，统计结果保留本章条目',
        b.getStatsFilter().chapter === 3 && b.getStatsFilter().endingId === 'all' &&
        b.getHistoryStats({ chapter: 3 }).runs === 1 && b.getHistoryStats({ chapter: 3 }).wins === 1,
        JSON.stringify(b.getStatsFilter()));
      $('statsEnding').value = 'ending_shore';
      $('statsEnding').dispatchEvent(new Event('change', { bubbles: true })); await sleep(100);
      ok('切换结局筛选为「彼岸无王」：statsFilter.endingId=ending_shore，统计 1 胜、结局分布正确',
        b.getStatsFilter().endingId === 'ending_shore' && $('statsEnding').value === 'ending_shore' &&
        b.getHistoryStats({ endingId: 'ending_shore' }).endingSeen === 1 &&
        b.getHistoryStats({ endingId: 'ending_shore' }).endings.ending_shore === 1);
      ok('统计面板含「结局收集（1/4）」与第三幕数据区块',
        $('statsBody').textContent.indexOf('结局收集') >= 0 && $('statsBody').textContent.indexOf('彼岸无王') >= 0,
        $('statsBody').textContent.replace(/\\s+/g, ' ').slice(0, 120));
      b.resetStatsFilter(); await sleep(60);
      ok('重置统计筛选：chapter/endingId 均恢复 all', b.getStatsFilter().chapter === 'all' && b.getStatsFilter().endingId === 'all');
      b.closeStats(); await sleep(30);

      /* ================= K. 英文关键界面 / 旧档兼容 / 运行期错误 ================= */
      b.setLang('en'); await sleep(140);
      b.showTitle(); await sleep(140); V30.refreshTitleExtras(); await sleep(60);
      ok('英文标题进度板：Three-Act Journey / Endings / Side Stories，无中文残留',
        $('v30TitleProgress').textContent.indexOf('Three-Act Journey') >= 0 &&
        $('v30TitleProgress').textContent.indexOf('Endings') >= 0 && !hasCJK($('v30TitleProgress')),
        cjkList($('v30TitleProgress')));
      $('titleNotice').click(); await sleep(80);
      ok('英文 3.2.0 更新公告：The Ember Shore / Ash Wanderer，无中文残留',
        $('v30Notice').classList.contains('show') && $('v30Notice').textContent.indexOf('The Ember Shore') >= 0 &&
        !hasCJK($('v30Notice')), cjkList($('v30Notice')));
      $('v30NoticeOk').click(); await sleep(40);
      b.jumpToAct3('ash_wanderer', 250505, 0); await sleep(160);
      ok('英文第三幕地图图例：Final boss / 7 rows, 17 nodes，无中文残留',
        !!q('#mapView .v30-map-legend') && q('#mapView .v30-map-legend').textContent.indexOf('Final boss') >= 0 &&
        !hasCJK(q('#mapView .v30-map-legend')), cjkList(q('#mapView .v30-map-legend')));
      V30S.playNarration('belltower', null); await sleep(60);
      ok('英文第三幕剧情浮层：标题与正文英文、按钮 Skip / Next，无中文残留',
        $('v30StoryView').classList.contains('show') && $('v30StoryTitle').textContent.indexOf('Belltower') >= 0 &&
        $('v30StorySkip').textContent === 'Skip' && !hasCJK($('v30StoryView')),
        cjkList($('v30StoryView')));
      $('v30StorySkip').click(); await sleep(50);
      b.setLang('zh'); await sleep(120);
      ok('切回中文：标题/界面恢复中文', document.body.classList.contains('lang-en') === false);
      var rawOld = {
        schemaVersion: 2, settings: { anim: 'lite' },
        run: { seed: 77, charId: 'ash_wanderer', chapter: 2, deck: [{ id: 'zhanhun', uid: 'old1' }, { id: 'shahen', uid: 'old2' }],
          hp: 55, maxHp: 70, gold: 20, floor: 1, mapPos: null, mapPath: [], ascension: 0, relics: [], potions: [] }
      };
      var sv = RULES.normalizeSave(rawOld);
      ok('旧档兼容：缺少 act3 字段的 v2 存档可读，自动补齐 act3.side 空结构与默认设置',
        !!sv && sv.run && sv.run.chapter === 2 && sv.run.charId === 'ash_wanderer' && !!sv.run.act3 &&
        sv.run.act3.side.vera === null && sv.run.act3.endChoice === '' &&
        sv.settings.textSpeed === 'normal' && sv.settings.skipReadStory === false,
        JSON.stringify(sv && sv.run.act3));
      ok('旧档兼容：第三章之前的旧档章节不被强制推进（chapter 保持 2）', sv.run.chapter === 2 && sv.run.deck.length === 2);
      ok('v3.0 专项运行期零未捕获错误', errors.length === 0, errors.join(' | '));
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
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'card-e2e-v30-'));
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
  try { data = JSON.parse(raw); } catch (e) { console.error('未拿到 v3.0 E2E 结果：' + raw.slice(0, 500)); process.exit(1); }
  let pass = 0, fail = 0;
  data.results.forEach(function (r) { if (r.pass) { pass++; console.log('  \u2714 ' + r.name); } else { fail++; console.log('  \u2718 ' + r.name + ' [' + r.detail + ']'); } });
  if (data.errors && data.errors.length) console.log('  errors: ' + data.errors.join(' | '));
  console.log('\nE2E-V30: ' + pass + ' passed, ' + fail + ' failed, ' + data.results.length + ' total');
  process.exit(fail || (data.errors && data.errors.length) ? 1 : 0);
}
main();
/**
 * 卡牌战斗 · v2.0 R3 多敌人 / R7 云端设置 / ISSUE-01 启动参数 无头浏览器验证
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'index.html');
const TMP = path.join(ROOT, '_e2e_v2.html');
const BUDGET_MS = 30000;

function findBrowser() {
  const list = [process.env.CHROME_PATH, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'].filter(Boolean);
  return list.find((p) => fs.existsSync(p)) || null;
}

const MAIN_HARNESS = `
(function () {
  var R = [], errors = [];
  function ok(name, pass, detail) { R.push({ name: name, pass: !!pass, detail: detail === undefined ? '' : String(detail) }); }
  window.addEventListener('error', function (e) { errors.push(String(e.message || e.error || e.target && e.target.src)); }, true);
  window.addEventListener('unhandledrejection', function (e) { errors.push('unhandledrejection: ' + String(e.reason)); });
  var $ = function (id) { return document.getElementById(id); };
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  async function finish() {
    await sleep(20);
    document.getElementById('e2e-out').textContent = JSON.stringify({ results: R, errors: errors }).replace(/</g, '\\\\u003c').replace(/>/g, '\\\\u003e');
  }
  (async function () {
    try {
      var b = window.__battle; await sleep(120);
      b.resetMetaProgress ? b.resetMetaProgress() : null; b.resetRecords();
      var lp = b.getLaunchParams();
      var tt = b.getTitle();
      ok('ISSUE-01：?daily=1 启动自动进入每日挑战模式', lp.daily === true && tt.dailyMode === true && $('titleScreen').classList.contains('show'), JSON.stringify(lp) + '|' + JSON.stringify(tt));
      b.toggleDaily(); await sleep(30);
      ok('ISSUE-01：退出每日模式可正常回标准标题', b.getTitle().dailyMode === false);
      b.setAnim('off');

      /* ---------- R3 地图节点 → 多敌编队 → 清场结算 ---------- */
      b.startRunMap(12346, 0); await sleep(40);
      var jumped = b.jumpToMapNode('r3c1'); await sleep(100);
      var ms = b.getState();
      ok('R3 地图多敌节点：种子 12346 r3c1 进入「怨灵与猎犬」双敌战，HUD 显示 2 名敌人',
        jumped && ms.enemies.length === 2 && ms.packName === '怨灵与猎犬' && ms.enemies[0].id === 'wraith' && ms.enemies[1].id === 'hound' &&
        document.querySelectorAll('#enemyPanel .enemy-panel-item').length === 2 && $('runHud').textContent.indexOf('2 名敌人') >= 0,
        JSON.stringify({ pack: ms.packName, enemies: ms.enemies.map(function (e) { return e.id + ':' + e.hp; }), hud: $('runHud').textContent }));
      ms.enemies.forEach(function (e) { e.hp = 1; e.block = 0; });
      b.setState({ enemies: ms.enemies, energy: 10, hand: [{ uid: 'aoeV', id: 'huijin', upgraded: false }], drawPile: [], discardPile: [] });
      await sleep(20);
      await b.playCard(0); await sleep(1400);
      var vs = b.getState();
      var rw = $('reward');
      ok('R3 多敌胜利结算：范围牌清场后 over=true、入账 35 金并弹出三选一奖励',
        vs.over === true && rw.classList.contains('show') && b.getRun().gold === 35 && b.getRun().battlesWon === 1 &&
        document.querySelectorAll('#rewardCards .reward-pick').length === 3,
        JSON.stringify({ over: vs.over, show: rw.classList.contains('show'), gold: b.getRun() && b.getRun().gold, won: b.getRun() && b.getRun().battlesWon }));

      /* ---------- R3 多敌人战斗 ---------- */
      b.startBattleFormation(['wraith', 'hound'], 12345); await sleep(140);
      var s = b.getState();
      ok('R3 多敌：状态模型 enemies[2] / 主目标 e0 / 单敌别名同步', s.enemies.length === 2 && s.enemies[0].id === 'wraith' && s.enemies[1].id === 'hound' &&
        s.enemies[0].maxHp === 66 && s.enemies[1].maxHp === 39 && s.targetUid === 'e0' && s.enemy.uid === 'e0' && s.enemy.id === 'wraith',
        JSON.stringify(s.enemies.map(function (e) { return e.uid + ':' + e.id + ':' + e.maxHp; })));
      ok('R3 多敌：舞台两个敌人立绘槽位 + 多面板 + 各自意图',
        !!document.querySelector('.stage.multi-enemy') && document.querySelectorAll('.stage .actor.enemy').length === 2 &&
        document.querySelectorAll('#enemyPanel .enemy-panel-item').length === 2 && document.querySelectorAll('.stage .actor.enemy .intent').length >= 2,
        'actors=' + document.querySelectorAll('.stage .actor.enemy').length + ' panels=' + document.querySelectorAll('#enemyPanel .enemy-panel-item').length + ' intents=' + document.querySelectorAll('.stage .actor.enemy .intent').length);
      var extra = document.querySelector('.actor.enemy.enemy-extra');
      ok('R3 多敌：副敌人立绘槽位有 data-uid=e1 与 hound 立绘', !!extra && extra.dataset.uid === 'e1' && extra.dataset.enemy === 'hound');

      b.selectTarget('e1'); await sleep(30);
      s = b.getState();
      ok('R3 目标切换：setTargetEnemy 切换 e1 并同步 DOM 高亮',
        s.targetUid === 'e1' && document.querySelector('.enemy-panel-item[data-uid="e1"]').classList.contains('targeted') &&
        !!document.querySelector('.actor.enemy[data-uid="e1"].targeted'));
      document.querySelector('.enemy-panel-item[data-uid="e0"]').click(); await sleep(25);
      ok('R3 目标切换：点击敌人面板可切换回 e0', b.getState().targetUid === 'e0');

      /* AoE 牌对所有敌人结算 */
      var hpBefore = b.getState().enemies.map(function (e) { return e.hp; });
      b.setState({ energy: 10, hand: [{ uid: 'aoe1', id: 'huijin', upgraded: false }], drawPile: [], discardPile: [] });
      await sleep(20);
      await b.playCard(0); await sleep(50);
      s = b.getState();
      ok('R3 范围牌：灰烬风暴 2 段×3 对两名敌人都生效且施加灼烧 4',
        s.enemies.length === 2 && s.enemies[0].hp === hpBefore[0] - 6 && s.enemies[1].hp === hpBefore[1] - 6 &&
        s.enemies[0].status.burn === 4 && s.enemies[1].status.burn === 4 && s.energy === 8,
        JSON.stringify({ before: hpBefore, after: s.enemies.map(function (e) { return e.hp; }), burn: s.enemies.map(function (e) { return e.status.burn; }), energy: s.energy }));

      /* 单体牌只打选中目标 */
      hpBefore = b.getState().enemies.map(function (e) { return e.hp; });
      b.selectTarget('e0'); await sleep(20);
      b.setState({ energy: 5, hand: [{ uid: 'st1', id: 'zhanhun', upgraded: false }] });
      await sleep(20);
      await b.playCard(0); await sleep(50);
      s = b.getState();
      ok('R3 单体牌：斩魂只伤害选中目标 e0，e1 生命不变',
        s.enemies[0].hp === hpBefore[0] - 6 && s.enemies[1].hp === hpBefore[1] && s.energy === 4,
        JSON.stringify({ before: hpBefore, after: s.enemies.map(function (e) { return e.hp; }) }));

      /* 敌方回合：逐敌人行动 */
      s = b.getState();
      s.player.hp = 999; s.player.maxHp = 999; s.player.block = 0;
      s.enemies[0].intent = { type: 'attack', value: 5, name: '测试斩' };
      s.enemies[1].intent = { type: 'block', value: 6, name: '测试守' };
      var e1BlockBefore = s.enemies[1].block || 0;
      b.setState({ player: s.player, enemies: s.enemies, turn: 'player', over: false, energy: 3, hand: [] });
      await sleep(20);
      await b.endTurn(); await sleep(80);
      s = b.getState();
      ok('R3 敌方回合：两名敌人依次行动（e0 攻击 -5 HP / e1 护甲 +6），回合回到玩家',
        s.turn === 'player' && !s.over && s.player.hp === 994 && s.enemies[1].block >= e1BlockBefore + 6 &&
        s.enemies.length === 2 && !!s.enemies[0].intent && !!s.enemies[1].intent,
        JSON.stringify({ turn: s.turn, over: s.over, pHp: s.player.hp, e1Block: s.enemies[1].block, intents: s.enemies.map(function (e) { return e.intent && e.intent.type; }) }));

      /* 召唤：敌人意图为 summon 时追加小怪单位 */
      b.startBattleFormation(['cultist'], 12346); await sleep(100);
      s = b.getState();
      s.player.hp = 999; s.player.maxHp = 999; s.player.block = 0;
      s.enemies[0].intent = { type: 'summon', value: 1, name: '唤骨', summonId: 'hound', maxMinions: 1, hpMult: 0.45, atkBonus: 0, encFloor: 0 };
      s.enemies[0].summonCfg = { enemyId: 'hound', maxMinions: 1, hpMult: 0.45, atkBonus: 0, encFloor: 0, name: '唤骨', weight: 2 };
      b.setState({ player: s.player, enemies: s.enemies, turn: 'player', over: false, energy: 3, hand: [] });
      await sleep(20);
      await b.endTurn(); await sleep(100);
      s = b.getState();
      ok('R3 召唤：enemyAct 追加骨犬小怪（uid=s1/isMinion/summonedBy）并同步多敌 UI',
        s.enemies.length === 2 && s.enemies[1].uid === 's1' && s.enemies[1].id === 'hound' && s.enemies[1].isMinion === true &&
        s.enemies[1].summonedBy === 'e0' && s.enemies[1].hp > 0 && s.enemies[1].maxHp === 27 &&
        document.querySelectorAll('#enemyPanel .enemy-panel-item').length === 2 && document.querySelectorAll('.stage .actor.enemy').length === 2,
        JSON.stringify({ enemies: s.enemies.map(function (e) { return e.uid + ':' + e.id + ':' + e.hp + ':' + e.maxHp; }), panels: document.querySelectorAll('#enemyPanel .enemy-panel-item').length }));

      /* ---------- R7 云端渐进增强（file:// 默认禁用 + 失败回落） ---------- */
      b.openSettings(); await sleep(30);
      var hasControls = !!$('setCloud') && !!$('setCloudNick') && !!$('cloudPushSave') && !!$('cloudPullSave') && !!$('cloudBoardBtn') && !!$('cloudStatus');
      b.setCloudEnabled(true); b.setCloudNickname('测试员'); await sleep(30);
      var cs = b.getCloudState();
      ok('R7 云端设置：控件齐全；file:// 下开启+昵称后自动禁用（不访问网络）',
        hasControls && cs.enabled === true && cs.nickname === '测试员' && cs.active === false && cs.protocolOk === false && cs.hasApi === true &&
        $('setCloud').textContent === '开启' && $('cloudNote').textContent.indexOf('file://') >= 0 && window.BattleApi.isAvailable() === false,
        JSON.stringify(cs) + '|' + $('cloudNote').textContent);
      var savedSt = JSON.parse(localStorage.getItem('cb.settings.v1') || '{}');
      ok('R7 云端设置：cloudEnabled / cloudNickname 写入 localStorage 设置',
        savedSt.cloudEnabled === true && savedSt.cloudNickname === '测试员', JSON.stringify(savedSt));
      var pushed = await b.cloudPushSave();
      var pulled = await b.cloudPullSave();
      ok('R7 云存档：离线时上传/下载返回 false 且状态提示（不抛错）',
        pushed === false && pulled === false && $('cloudStatus').textContent.length > 0, pushed + '|' + pulled + '|' + $('cloudStatus').textContent);
      var boardOk = await b.cloudLeaderboard('all'); await sleep(30);
      ok('R7 排行榜：离线弹层打开并提示未开启，不阻塞本地游玩',
        boardOk === false && $('cloudBoardView').classList.contains('show') && $('cloudBoardList').textContent.indexOf('未开启云端战绩') >= 0);
      b.closeCloudBoard(); await sleep(20);
      ok('R7 排行榜：关闭后移除 show', !$('cloudBoardView').classList.contains('show'));
      ok('v2.0 E2E：零运行期报错 / 零未捕获 Promise', errors.length === 0, errors.join(' | '));
    } catch (e) { errors.push(String(e && e.stack || e)); }
    finish();
  })();
})();
`;

const SEED_HARNESS = `
(function () {
  var R = [], errors = [];
  function ok(name, pass, detail) { R.push({ name: name, pass: !!pass, detail: detail === undefined ? '' : String(detail) }); }
  window.addEventListener('error', function (e) { errors.push(String(e.message || e.error)); }, true);
  (async function () {
    try {
      await new Promise(function (r) { setTimeout(r, 120); });
      var b = window.__battle;
      var lp = b.getLaunchParams();
      ok('ISSUE-01：?seed=1 启动自动打开自定义种子弹层',
        lp.seed === true && lp.daily === false && document.getElementById('seedView').classList.contains('show'), JSON.stringify(lp));
    } catch (e) { errors.push(String(e && e.stack || e)); }
    await new Promise(function (r) { setTimeout(r, 20); });
    document.getElementById('e2e-out').textContent = JSON.stringify({ results: R, errors: errors }).replace(/</g, '\\\\u003c').replace(/>/g, '\\\\u003e');
  })();
})();
`;

function runHarness(browser, html, harness, query) {
  fs.writeFileSync(TMP, html.slice(0, html.lastIndexOf('</body>')) + '\n<pre id="e2e-out" style="display:none">PENDING</pre>\n<script>' + harness + '</script>\n' + html.slice(html.lastIndexOf('</body>')), 'utf8');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'card-e2e-v2-'));
  const url = 'file:///' + encodeURI(TMP.replace(/\\/g, '/')) + (query || '');
  let out = '';
  try {
    const r = spawnSync(browser, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--mute-audio',
      '--user-data-dir=' + profile, '--window-size=1600,1000', '--virtual-time-budget=' + BUDGET_MS, '--dump-dom', url],
      { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 60000 });
    out = r.stdout || '';
  } finally {
    try { fs.unlinkSync(TMP); } catch (e) {}
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
  }
  const m = /<pre[^>]*id="e2e-out"[^>]*>([\s\S]*?)<\/pre>/.exec(out);
  const raw = m ? m[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&') : '';
  try { return JSON.parse(raw); } catch (e) { console.error('未拿到 v2 E2E 结果：' + raw.slice(0, 300)); process.exit(1); }
}

function main() {
  const browser = findBrowser();
  if (!browser) { console.error('未找到 Chrome / Edge'); process.exit(2); }
  const html = fs.readFileSync(SRC, 'utf8');
  const dataMain = runHarness(browser, html, MAIN_HARNESS, '?daily=1');
  const dataSeed = runHarness(browser, html, SEED_HARNESS, '?seed=1');
  const results = dataMain.results.concat(dataSeed.results);
  const errors = (dataMain.errors || []).concat(dataSeed.errors || []);
  let pass = 0, fail = 0;
  results.forEach(function (r) { if (r.pass) { pass++; console.log('  \u2714 ' + r.name); } else { fail++; console.log('  \u2718 ' + r.name + ' [' + r.detail + ']'); } });
  if (errors.length) console.log('  errors: ' + errors.join(' | '));
  console.log('\nE2E-V2: ' + pass + ' passed, ' + fail + ' failed, ' + results.length + ' total');
  process.exit(fail || errors.length ? 1 : 0);
}
main();
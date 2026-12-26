/**
 * 烬誓之旅 · v3.1 #18「敌人机制下放」（P1-09）专项 E2E
 * 覆盖：
 *  ① 余烬祭司·熄灼：HUD 独有规则 chip / 意图 tooltip + 每 3 个自身回合熄灭 1 层灼烧（实跑）
 *  ② 墓誓祭司步进仪轨：骨帷护甲→墓誓斩(虚弱)→净焰祷清灼痕→镇魂祷(诅咒)→唤刃召唤（实跑 5 回合）
 *  ③ 泣血怨灵·泣血：命中掉血后玩家下回合治疗 -50%（HUD chip + 药水结算 + 下回合清除）
 *  ④ 暮刃刺客·偷袭：本回合玩家未受伤 +2，已受伤则不加
 *  ⑤ 噬魂幽影·噬魂：玩家有护甲时攻击 +2（无护甲不加）
 *  ⑥ 第二幕血月女祭司变体「血月祭仪」：治疗最低血友军 + 护甲、血纱护友（友军优先）+ 意图文案「护 8→友军」
 * 单视口 1600×900；全程零运行期报错。
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'index.html');
const BUDGET_MS = 150000;

function findBrowser() {
  const list = [process.env.CHROME_PATH, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'].filter(Boolean);
  return list.find((p) => fs.existsSync(p)) || null;
}

const HARNESS = `
(function () {
  var R = [], errors = [];
  function ok(name, pass, detail) { R.push({ name: name, pass: !!pass, detail: detail === undefined ? '' : String(detail) }); }
  window.addEventListener('error', function (e) { errors.push(String(e.message || e.error || (e.target && e.target.src))); }, true);
  window.addEventListener('unhandledrejection', function (e) { errors.push('unhandledrejection: ' + String(e.reason)); });
  var $ = function (id) { return document.getElementById(id); };
  var qa = function (sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); };
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  async function waitFor(fn, max, step) {
    var t0 = performance.now();
    while (performance.now() - t0 < max) { if (fn()) return true; await sleep(step || 20); }
    return false;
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

      /* ================= 1. 余烬祭司·熄灼 ================= */
      b.startBattle('cultist', 12346); await sleep(180);
      var s = b.getState();
      var chipC = document.querySelector('#enemyPanel .chip.trait');
      var badgeC = $('intentBadge');
      $('intentBadge').click(); await sleep(60);
      var tipC = $('intentTip') ? $('intentTip').textContent : '';
      ok('余烬祭司：HUD 独有规则 chip「◆熄灼」+ 意图 tooltip 含「每 3 回合熄灭自身 1 层灼烧」',
        !!s.enemies[0].trait && s.enemies[0].trait.id === 'waneBurn' && !!chipC && chipC.textContent.indexOf('熄灼') >= 0 &&
        (chipC.dataset.token || '').indexOf('每 3 个回合熄灭自身 1 层灼烧') >= 0 &&
        (badgeC.dataset.intentTip || '').indexOf('熄灼') >= 0 && tipC.indexOf('每 3 个回合熄灭自身 1 层灼烧') >= 0,
        'chip=' + (chipC ? chipC.textContent + '/' + chipC.dataset.token : 'none') + ' tip=' + tipC);
      s = b.getState();
      var ec = s.enemies[0];
      ec.intentCfg = { steps: [{ type: 'block', name: '灰幕', value: 8 }], meta: { block: { name: '灰幕' } } };
      ec.intent = { type: 'block', name: '灰幕', value: 8, base: 8 };
      ec.status.burn = 3;
      ec.traitActCount = 2;   // v3.4 BUG-10：本次行动为第 3 个自身回合 → 行动前先熄灼 -1（3→2），再按 2 层灼烧结算 → 伤害 2、剩 1，然后行动
      b.setState({ enemies: s.enemies });
      await sleep(40);
      var hpC0 = ec.hp;
      await b.endTurn();
      s = b.getState();
      var ec2 = s.enemies[0];
      ok('熄灼实跑：第 3 个自身回合行动前先熄 1 层灼烧（3→2），灼烧按 2 层结算：敌 HP -2、灼烧剩 1',
        s.turn === 'player' && ec2.hp === hpC0 - 2 && ec2.status.burn === 1 && ec2.traitActCount === 3,
        'hp ' + hpC0 + '->' + ec2.hp + ' burn=' + ec2.status.burn + ' act=' + ec2.traitActCount + ' turn=' + s.turn);

      /* ================= 2. 墓誓祭司步进仪轨 ================= */
      b.startBattle('cryptpriest', 12346); await sleep(180);
      s = b.getState();
      var cp = s.enemies[0];
      var chipP = document.querySelector('#enemyPanel .chip.trait');
      ok('墓誓祭司：初始意图「骨帷」护甲 12 + HUD chip「◆净誓」+ 意图 tip 含仪轨说明',
        cp.id === 'cryptpriest' && cp.intent.type === 'block' && cp.intent.name === '骨帷' && cp.intent.value === 12 &&
        !!chipP && chipP.textContent.indexOf('净誓') >= 0 && (chipP.dataset.token || '').indexOf('清灼痕') >= 0 &&
        ($('intentBadge').dataset.intentTip || '').indexOf('净誓') >= 0,
        'intent=' + JSON.stringify(cp.intent) + ' chip=' + (chipP ? chipP.dataset.token : 'none'));
      await b.endTurn();   // 行动 1：骨帷护甲 → 下一意图 墓誓斩
      s = b.getState();
      var cpA = s.enemies[0];
      var atkOk = cpA.intent.type === 'attack' && cpA.intent.name === '墓誓斩' && cpA.intent.value === 16 && cpA.intent.alsoWeak === 1;
      ok('步进 1→2：骨帷后意图切到「墓誓斩」攻击 16 并附虚弱 1', atkOk && cpA.block >= 12, 'intent=' + JSON.stringify(cpA.intent) + ' block=' + cpA.block);
      await b.endTurn();   // 行动 2：墓誓斩 → 下一意图 净焰祷（清灼痕）
      s = b.getState();
      var cpB = s.enemies[0];
      ok('步进 2→3：墓誓斩后意图切到「净焰祷」护甲 8 + clearScorch',
        cpB.intent.type === 'block' && cpB.intent.name === '净焰祷' && cpB.intent.clearScorch === true && cpB.intent.value === 8,
        JSON.stringify(cpB.intent));
      cpB.status.scorch = 3;
      s.enemies[0] = cpB;
      b.setState({ enemies: s.enemies }); await sleep(30);
      var hpB0 = cpB.hp;
      await b.endTurn();   // 行动 3（v3.4 BUG-10）：行动前先引爆 3 层灼痕 = 6 伤害并清零，随后净焰祷清 0 层
      s = b.getState();
      var cpC = s.enemies[0];
      ok('步进 3（v3.4 行动前结算）：3 层灼痕在行动前引爆 -6 并归 0，净焰祷后下一意图「镇魂祷」',
        cpC.status.scorch === 0 && cpC.hp === hpB0 - 6 && cpC.intent.type === 'weak' && cpC.intent.name === '镇魂祷' && cpC.intent.alsoVuln === 1,
        'hp ' + hpB0 + '->' + cpC.hp + ' scorch=' + cpC.status.scorch + ' next=' + JSON.stringify(cpC.intent));
      await b.endTurn();   // 行动 4：镇魂祷 → 下一意图 唤刃
      s = b.getState();
      var cpD = s.enemies[0];
      ok('步进 4→5：镇魂祷后意图切到「唤刃」召唤 duskblade',
        cpD.intent.type === 'summon' && cpD.intent.name === '唤刃' && cpD.intent.summonId === 'duskblade' && cpD.intent.value === 1,
        JSON.stringify(cpD.intent));
      await b.endTurn();   // 行动 5：召唤暮刃刺客
      s = b.getState();
      ok('步进 5：唤刃实际召唤出暮刃刺客（e1 / duskblade），召唤后仪轨回到「骨帷」',
        s.enemies.length === 2 && s.enemies[1].id === 'duskblade' && s.enemies[1].uid === 's' + (s.summonSeq | 0) &&
        s.enemies[0].intent.type === 'block' && s.enemies[0].intent.name === '骨帷',
        'enemies=' + s.enemies.map(function (e) { return e.uid + ':' + e.id + ':' + e.hp; }).join(',') + ' next=' + s.enemies[0].intent.name);

      /* ================= 3. 泣血怨灵·泣血 ================= */
      b.startBattle('wraith', 12346); await sleep(180);
      s = b.getState();
      var wr = s.enemies[0];
      wr.intentCfg = { steps: [{ type: 'attack', name: '血泣', value: 10 }, { type: 'block', name: '幽纱', value: 8 }], meta: { attack: { name: '血泣' }, block: { name: '幽纱' } } };
      wr.intent = { type: 'attack', name: '血泣', value: 10, base: 10 };
      wr.intentStep = 1;
      s.player.hp = 60;
      s.player.maxHp = 78;
      s.playerHurtThisRound = false;
      b.setState({ enemies: s.enemies, player: s.player, playerHurtThisRound: false }); await sleep(40);
      ok('泣血怨灵：HUD chip「◆泣血」+ 意图 tip 含「下回合受到的治疗 -50%」',
        document.querySelector('#enemyPanel .chip.trait') && document.querySelector('#enemyPanel .chip.trait').textContent.indexOf('泣血') >= 0 &&
        ($('intentBadge').dataset.intentTip || '').indexOf('下回合受到的治疗 -50%') >= 0,
        ($('intentBadge').dataset.intentTip || ''));
      await b.endTurn();
      s = b.getState();
      var pChip = qa('#playerPanel .statusrow .chip').map(function (x) { return x.textContent; }).join('|');
      var healPreview = window.BattleRules.usePotion({ potions: ['heal_brew'] }, JSON.parse(JSON.stringify(s)), 0);
      ok('泣血命中实跑：攻击造成生命伤害后玩家 hp 60→50，下回合 healDown=1，HUD 显示「泣血 · 治疗-50%」，治疗药剂 20→10',
        s.player.hp === 50 && s.player.healDown === 1 && pChip.indexOf('泣血') >= 0 && pChip.indexOf('治疗-50%') >= 0 &&
        healPreview.ok && healPreview.healed === 10 && healPreview.healDown === true && healPreview.text.indexOf('泣血') >= 0,
        'hp=' + s.player.hp + ' healDown=' + s.player.healDown + ' chips=' + pChip + ' potion=' + JSON.stringify(healPreview));
      await b.endTurn();   // 第二回合怨灵改为幽纱（护甲），endTurn 开头清除 healDown
      s = b.getState();
      var pChip2 = qa('#playerPanel .statusrow .chip').map(function (x) { return x.textContent; }).join('|');
      ok('泣血仅持续下回合：怨灵改放幽纱后，新回合 healDown 归 0 且 HUD 泣血 chip 消失',
        s.turn === 'player' && s.player.healDown === 0 && pChip2.indexOf('泣血') < 0,
        'healDown=' + s.player.healDown + ' chips=' + pChip2);

      /* ================= 4. 暮刃刺客·偷袭 ================= */
      b.startBattle('duskblade', 12346); await sleep(180);
      s = b.getState();
      var dk = s.enemies[0];
      dk.intentCfg = { steps: [{ type: 'attack', name: '暮刃回斩', value: 10 }], meta: { attack: { name: '暮刃回斩' } } };
      dk.intent = { type: 'attack', name: '暮刃回斩', value: 10, base: 10 };
      s.player.hp = 78; s.player.maxHp = 78; s.player.block = 0; s.playerHurtThisRound = false;
      b.setState({ enemies: s.enemies, player: s.player, playerHurtThisRound: false }); await sleep(40);
      ok('暮刃刺客：HUD chip「◆偷袭」+ 意图 tip 含「若玩家本回合尚未受伤，本次攻击 +2」',
        document.querySelector('#enemyPanel .chip.trait') && document.querySelector('#enemyPanel .chip.trait').textContent.indexOf('偷袭') >= 0 &&
        ($('intentBadge').dataset.intentTip || '').indexOf('本次攻击 +2') >= 0,
        ($('intentBadge').dataset.intentTip || ''));
      await b.endTurn();
      s = b.getState();
      var hpAfterAmbush = s.player.hp;
      ok('偷袭实跑（未受伤）：10 点攻击实际打 12（hp 78→66），新回合开始后受伤标记重置',
        hpAfterAmbush === 66 && s.playerHurtThisRound === false, 'hp=' + hpAfterAmbush + ' hurt=' + s.playerHurtThisRound);
      // 第二回合先标记玩家本轮已受伤：攻击回到 10
      s = b.getState();
      s.enemies[0].intent = { type: 'attack', name: '暮刃回斩', value: 10, base: 10 };
      s.enemies[0].intentCfg = { steps: [{ type: 'attack', name: '暮刃回斩', value: 10 }], meta: { attack: { name: '暮刃回斩' } } };
      b.setState({ enemies: s.enemies, playerHurtThisRound: true }); await sleep(30);
      await b.endTurn();
      s = b.getState();
      ok('偷袭实跑（本回合已受伤）：不再加伤，10 点攻击只打 10（hp 66→56）', s.player.hp === 56, 'hp=' + s.player.hp + ' hurt=' + s.playerHurtThisRound);

      /* ================= 5. 噬魂幽影·噬魂 ================= */
      b.startBattle('shade', 12346); await sleep(180);
      s = b.getState();
      var sh = s.enemies[0];
      sh.intentCfg = { steps: [{ type: 'attack', name: '噬魂爪', value: 10 }], meta: { attack: { name: '噬魂爪' } } };
      sh.intent = { type: 'attack', name: '噬魂爪', value: 10, base: 10 };
      s.player.hp = 78; s.player.maxHp = 78; s.player.block = 0;
      b.setState({ enemies: s.enemies, player: s.player }); await sleep(40);
      ok('噬魂幽影：HUD chip「◆噬魂」+ 意图 tip 含「若玩家当前有护甲，噬魂爪攻击 +2」',
        document.querySelector('#enemyPanel .chip.trait') && document.querySelector('#enemyPanel .chip.trait').textContent.indexOf('噬魂') >= 0 &&
        ($('intentBadge').dataset.intentTip || '').indexOf('若玩家当前有护甲，噬魂爪攻击 +2') >= 0,
        ($('intentBadge').dataset.intentTip || ''));
      await b.endTurn();
      s = b.getState();
      var hpNoBlock = s.player.hp;
      s.enemies[0].intent = { type: 'attack', name: '噬魂爪', value: 10, base: 10 };
      s.enemies[0].intentCfg = { steps: [{ type: 'attack', name: '噬魂爪', value: 10 }], meta: { attack: { name: '噬魂爪' } } };
      s.player.block = 5;
      b.setState({ enemies: s.enemies, player: s.player }); await sleep(30);
      await b.endTurn();
      s = b.getState();
      ok('噬魂实跑：无护甲时 10 点（78→68）；有 5 护甲时攻击 12，护甲吸收 5 后仅掉 7 血（68→61）',
        hpNoBlock === 68 && s.player.hp === 61 && s.player.block === 0,
        'noBlock=' + hpNoBlock + ' withBlock=' + s.player.hp + ' block=' + s.player.block);

      /* ================= 6. 第二幕血月女祭司「血月祭仪」变体 ================= */
      b.startBattleFormation(['priestess', 'warden'], 12346); await sleep(180);
      s = b.getState();
      var encV = { enemyId: 'priestess', floor: 1, hpMult: 1.3, atkBonus: 0, variant: 'bloodRitual', pack: [{ enemyId: 'warden', encFloor: 0, hpMult: 0.7, atkBonus: 0 }] };
      var defsV = window.BattleRules.scaleEncounterEnemies(encV, 0);
      var pv = s.enemies[0];
      pv.trait = defsV[0].trait;
      pv.intentCfg = defsV[0].intent;
      pv.intentStep = 3;   // 本次手动设为 heal；行动后 advance 从 step=3 取到 blockAlly（血纱庇护）
      pv.intent = { type: 'heal', name: '血月祭', value: 10, block: 6, base: 10 };
      var wv = s.enemies[1];
      wv.maxHp = defsV[1].maxHp; wv.hp = 10; wv.block = 0;
      wv.intentCfg = { steps: [{ type: 'weak', name: '铁誓低语', value: 1 }], meta: { weak: { name: '铁誓低语' } } };
      wv.intent = { type: 'weak', name: '铁誓低语', value: 1, base: 1 };
      s.player.hp = 78; s.player.status.weak = 0;
      b.setState({ enemies: s.enemies, player: s.player }); await sleep(50);
      var chipV = document.querySelector('#enemyPanel .enemy-panel-item[data-uid="e0"] .chip.trait');
      await b.endTurn();
      s = b.getState();
      var wv1 = s.enemies[1];
      var pv1 = s.enemies[0];
      ok('血月祭仪·治疗实跑：血月祭为生命比例最低的友军（铁誓护卫 10→20）回复 10 并给护甲 +6；HUD chip「◆血月祭仪」',
        !!chipV && chipV.textContent.indexOf('血月祭仪') >= 0 && wv1.hp === Math.min(wv1.maxHp, 20) && wv1.block === 6 &&
        pv1.intent.type === 'blockAlly' && pv1.intent.name === '血纱庇护' && pv1.intent.value === 8,
        'warden hp=' + wv1.hp + '/' + wv1.maxHp + ' block=' + wv1.block + ' next=' + JSON.stringify(pv1.intent) + ' chip=' + (chipV ? chipV.textContent : 'none'));
      var pieV = document.querySelector('#enemyPanel .enemy-panel-item[data-uid="e0"] .pintent');
      ok('血纱意图文案：血月祭仪的 blockAlly 显示「护 8→友军」（区别于影护的「→主敌」）',
        !!pieV && pieV.textContent.indexOf('护 8→友军') >= 0,
        pieV ? pieV.textContent : 'no pintent');
      await b.endTurn();
      s = b.getState();
      var wv2 = s.enemies[1];
      ok('血月祭仪·血纱护友实跑：下一回合血纱为生命比例最低的其他友军披甲 +8（铁誓护卫护甲 6→14）',
        wv2.block === 14 && wv2.hp === Math.min(wv2.maxHp, 20),
        'warden block=' + wv2.block + ' hp=' + wv2.hp);

      ok('全程零运行期报错 / 零未捕获 Promise', errors.length === 0, errors.slice(0, 4).join(' | '));
    } catch (e) { errors.push(String((e && e.stack) || e)); }
    finish();
  })();
})();
`;

function runOnce(browser, vp) {
  const html = fs.readFileSync(SRC, 'utf8');
  const idx = html.lastIndexOf('</body>');
  const tmp = path.join(ROOT, '_e2e_v31_enemy_' + vp.w + '.html');
  fs.writeFileSync(tmp, html.slice(0, idx) + '\n<pre id="e2e-out" style="display:none">PENDING</pre>\n<script>' + HARNESS + '</script>\n' + html.slice(idx), 'utf8');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'card-e2e-enemy-'));
  const url = 'file:///' + encodeURI(tmp.replace(/\\/g, '/'));
  let out = '';
  try {
    const r = spawnSync(browser, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--mute-audio',
      '--autoplay-policy=no-user-gesture-required', '--allow-file-access-from-files', '--user-data-dir=' + profile,
      '--window-size=' + vp.winW + ',' + vp.winH, '--virtual-time-budget=' + BUDGET_MS, '--dump-dom', url],
      { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 180000 });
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
  const vp = { w: 1600, h: 900, winW: 1618, winH: 996 };
  const data = runOnce(browser, vp);
  let pass = 0, fail = 0, total = 0, errs = [];
  (data.results || []).forEach(function (r) {
    total++;
    if (r.pass) { pass++; console.log('  ✔ ' + r.name); }
    else { fail++; console.log('  ✘ ' + r.name + ' [' + r.detail + ']'); }
  });
  if (data.errors && data.errors.length) { errs = data.errors; console.log('  errors: ' + data.errors.slice(0, 6).join(' | ')); }
  console.log('\nE2E-V31-ENEMY: ' + pass + ' passed, ' + fail + ' failed, ' + total + ' total');
  process.exit(fail || errs.length ? 1 : 0);
}
main();
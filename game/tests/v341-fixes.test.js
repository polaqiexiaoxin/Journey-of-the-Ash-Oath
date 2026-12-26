/**
 * 烬誓之旅 · v3.4.1 人工测试 BUG-20~28 回归白盒
 * 覆盖：顶栏点击委托 / 非战斗卡面伤害 / 牌组卡长描述 / 余烬祭司半血力量 /
 *       余烬黄昏主题解锁 / 败北双入口 / 标题与更多抽屉版本号 / 满血文案 / 键位计数刷新。
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const R = require('../src/core/rules.js');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

test('V341-01 回归 BUG-20：顶栏委托用 closest 命中按钮内部 span', () => {
  const src = read('src/ui/v24.js');
  for (const id of ['battleLog', 'fxPresetBtn', 'battleLogClose', 'v24LogBackdrop', 'cardDetailClose']) {
    assert.ok(src.includes("t.closest('#" + id + "')"), '点击委托支持 #' + id + ' 内部子节点');
  }
  assert.ok(src.includes("t.id === 'cardDetail'"), '#cardDetail 仍只按自身点击关闭，避免点内容区误关');
});

test('V341-02 回归 BUG-21：非战斗卡面使用 cardDamage 计算基础伤害', () => {
  const src = read('src/flow/battle.js');
  const block = src.slice(src.indexOf('function cardPreview'), src.indexOf('function cardPreview') + 500);
  assert.ok(block.includes("if (!card) return 0;"));
  assert.ok(block.includes('RULES.cardDamage(card, {}, {}, CONFIG)'), '非战斗分支返回卡面基础伤害');
  assert.ok(!/if\s*\(!S\)\s*return\s+0\s*;/.test(block), '不再无条件返回 0');
  // 基础伤害含升级修正：cardDamage 对 dmg 牌返回数值
  const dmg = R.cardDamage({ dmg: 6 }, {}, {}, R.DEFAULT_CONFIG);
  assert.ok(typeof dmg === 'number' && dmg > 0, '攻击牌基础伤害 > 0');
});

test('V341-03 回归 BUG-22：牌组卡描述区与桌面两级紧缩规则', () => {
  const css = read('src/ui/components.css');
  assert.ok(css.includes('.deck-grid .card.deck-card .desc'), '牌组卡描述区专用样式');
  assert.ok(/\.card\.v32-tight[^{]*\.desc-in/.test(css), '桌面卡牌也应用 v32 紧缩样式');
  const v32 = read('src/ui/v32-ui.js');
  assert.ok(v32.includes("card.closest('.deck-grid')"), 'markOverflow 对牌组/抽牌堆/选牌桌面卡启用紧缩');
});

test('V341-04 回归 BUG-23：双敌余烬祭司半血狂怒 +2 力量', () => {
  const def = R.scaleEnemy('cultist', { hpMult: 1.25, atkBonus: 0, phase2Strength: 2 });
  assert.equal(def.phase2.strength, 2);
  const unit = R.makeEnemyUnit(def, { index: 0, uid: 'e0' });
  assert.equal(unit.phase2Cfg.strength, 2, '单位保留缩放后的阶段配置');
  unit.hp = Math.floor(unit.maxHp / 2);
  const state = { enemy: unit, enemies: [unit] };
  const r = R.triggerPhase2(state, unit);
  assert.equal(r.triggered, true);
  assert.equal(r.strength, 2, '实际增加 2 层力量');
  assert.equal(unit.status.strength, 2);
  assert.equal(unit.phase2, true);
  // 旧单位无 phase2Cfg 时回退基础定义
  const legacy = R.makeEnemyUnit(R.getEnemy('hound'), { index: 0, uid: 'e1' });
  delete legacy.phase2Cfg;
  legacy.hp = Math.floor(legacy.maxHp / 2);
  const r2 = R.triggerPhase2({ enemy: legacy, enemies: [legacy] }, legacy);
  assert.equal(r2.triggered, true);
  assert.ok(r2.strength > 0, '旧单位回退基础 phase2 仍有力量');
});

test('V341-05 回归 BUG-24：余烬黄昏·炽金默认解锁', () => {
  global.RULES = R;
  global.document = { readyState: 'complete', body: null };
  const V26 = require('../src/ui/v26.js').V26;
  assert.equal(V26.isThemeUnlocked('emberdusk', { wins: 0 }, { unlocked: {} }), true);
  assert.equal(V26.isThemeUnlocked('emberdusk', { wins: 0 }, null), true);
  assert.equal(V26.isThemeUnlocked('gothic', { wins: 0 }, { unlocked: {} }), true);
  assert.equal(V26.isThemeUnlocked('frost', { wins: 0 }, { unlocked: {} }), false, '霜蓝仍需首胜');
  const src = read('src/ui/v26.js');
  assert.ok(src.includes("unlockZh: '默认可用'"), '主题卡片文案同步默认可用');
});

test('V341-06 回归 BUG-25：败北结算提供返回主界面入口', () => {
  const html = read('index.html');
  assert.ok(html.includes('id="resultHome"'), '结果页含 #resultHome');
  assert.ok(/id="resultHome"[^>]*hidden/.test(html), '默认隐藏');
  const battle = read('src/flow/battle.js');
  assert.ok(battle.includes('const isNormalLose = result === \'lose\' && !!Run && !Run.trial;'));
  assert.ok(battle.includes('homeBtn.hidden = !isNormalLose;'), '仅普通败北显示返回入口');
  assert.ok(battle.includes("restartBtn.dataset.newRun = '1'"), '败北主按钮标记直接开新局');
  assert.ok(html.includes('resultHome') && html.includes('exitRunToTitle(false)'), '次按钮回标题');
  assert.ok(html.includes("btn.dataset.newRun === '1'"), 'index 主按钮读取新局标记');
});

test('V341-07 回归 BUG-26：标题界面与更多抽屉显示版本号', () => {
  const v30 = read('src/ui/v30.js');
  const vm = /var VERSION = '([^']+)'/.exec(v30);
  assert.ok(vm, 'v30.js 含 VERSION 常量');
  assert.equal(vm[1], '3.5');
  const html = read('index.html');
  assert.ok(html.includes('id="titleVersion"'), '标题界面含版本角标');
  const meta = read('src/flow/meta.js');
  assert.ok(meta.includes("const tv = $('titleVersion')") && meta.includes("tv.textContent = 'v' +"), 'showTitleScreen 动态写入版本');
  assert.ok(v30.includes('id="titleMoreVersion"'), '更多抽屉含版本号');
  assert.ok(v30.includes("'版本 v' + VERSION"), '更多抽屉版本号跟随 VERSION');
  const css = read('src/ui/theme-v30.css');
  assert.ok(css.includes('.title-more-panel .tmp-ver'), '更多抽屉版本样式');
});

test('V341-08 回归 BUG-27：满血时不再出现“回复 0”文案', () => {
  // 治疗药水满血
  const run = R.makeRun(1, 'knight', 0);
  run.potions = ['heal_brew'];
  const state = { player: { hp: run.maxHp, maxHp: run.maxHp, block: 0, status: {} }, enemy: { hp: 30, block: 0, status: {} }, energy: 1 };
  const potionRes = R.usePotion(run, state, 0);
  assert.equal(potionRes.ok, true);
  assert.equal(potionRes.healed, 0);
  assert.ok(!/回复 0 点生命/.test(potionRes.text), '药水文案不含回复 0');
  assert.ok(potionRes.text.includes('生命已满'), '药水文案说明生命已满');
  // 幽泉事件满血
  const x = { hp: run.maxHp, maxHp: run.maxHp, gold: 30, deck: [], relics: [] };
  const evRes = R.applyEventOption(x, 'healing_spring', 'drink', () => 0.1);
  assert.equal(evRes.ok, true);
  assert.equal(evRes.hp, 0);
  assert.ok(!/回复 0 点生命/.test(evRes.text), '幽泉文案不含回复 0');
  assert.ok(evRes.text.includes('生命已满'), '幽泉文案说明生命已满');
  assert.ok(evRes.textEn && evRes.textEn.includes('already full'), '幽泉英文文案同步');
  // 支线薇拉 release 满血
  const r2 = R.makeRun(2, 'knight', 0);
  r2.hp = r2.maxHp;
  const sideRes = R.applyAct3Side(r2, 'vera', 'release');
  assert.equal(sideRes.ok, true);
  assert.equal(sideRes.hp, 0);
  assert.ok(!/回复 0 点生命/.test(sideRes.text), '薇拉支线文案不含回复 0');
  assert.ok(sideRes.text.includes('生命已满'));
  // 无名者 save 满血
  const r3 = R.makeRun(3, 'knight', 0);
  r3.hp = r3.maxHp;
  const veilRes = R.applyVeilChoice(r3, 'save');
  assert.equal(veilRes.ok, true);
  assert.equal(veilRes.hp, 0);
  assert.ok(!/回复 0 点生命/.test(veilRes.text) && !/restore 0 HP/.test(veilRes.textEn || ''), '无名者文案不含 0 回复');
  // 静态：胜利奖励 / 篝火 / 支线 POV 模板
  const render = read('src/ui/render.js');
  assert.ok(render.includes('`生命已满（${meta.hp}/${meta.maxHp}）`'), '胜利奖励满血文案');
  const battle = read('src/flow/battle.js');
  assert.ok(battle.includes("'生命已满，休息只解除疲惫。'"), '篝火满血休息文案');
  const story = read('src/ui/v30-story.js');
  assert.ok(story.includes("sideId === 'vera' && choiceId === 'release' && res.hp <= 0"), '薇拉支线满血特判');
  const i18n = read('src/ui/i18n.js');
  assert.ok(i18n.includes("'生命已满（': 'HP is full ('") && i18n.includes("'生命已满，泉水清冽如常（'"), '中文新词条已入英文词典');
});

test('V341-09 回归 BUG-28：键位重绑同步刷新折叠标题', () => {
  const v26 = read('src/ui/v26.js');
  assert.ok(v26.includes('root.V33UI.updateKeyCount()'), 'syncUI 末尾触发键位计数刷新');
  assert.ok(v26.indexOf('root.V33UI.updateKeyCount()') > v26.indexOf('refreshPanelAria();'), '刷新位于 syncUI 收尾阶段');
  const v33 = read('src/ui/v33-ui.js');
  assert.ok(v33.includes('function updateKeyCount()'), 'v33-ui 导出刷新函数');
  assert.ok(v33.includes("'键位重绑 · 已自定义 ' + n + ' 项'") && v33.includes("'键位重绑 · 默认键位'"), '折叠标题按当前键位动态生成');
  assert.ok(v33.includes('updateKeyCount: updateKeyCount') || /updateKeyCount\s*:\s*updateKeyCount/.test(v33), 'V33UI 暴露 updateKeyCount');
});

test('V341-10 版本与缓存：v3.4.1 全链路同步', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.version, '3.5');
  assert.ok(pkg.scripts.test.includes('tests/v341-fixes.test.js'), 'npm test 纳入 v341-fixes');
  assert.ok(pkg.scripts['test:e2e:v341'], 'npm scripts 含 test:e2e:v341');
  assert.match(read('sw.js'), /CACHE_NAME = 'cb-shell-v3\.(?:4\.1-b(?:[4-9]|[1-9]\d+)|5(?:-b\d+)?)'/);
  assert.ok(read('src/ui/v30.js').includes("var VERSION = '3.5';"));
  assert.ok(read('src/core/v30-data.js').includes("VERSION: '3.5'"));
  assert.ok(read('src/ui/v32-ui.js').includes("window.V32.version = '3.5-ui';"));
  assert.ok(read('src/ui/v33-ui.js').includes("VERSION: '3.5'"));
  assert.ok(read('index.html').includes('id="titleVersion" aria-label="游戏版本">v3.5<'));
});

test('V341-11 回归 BUG-29：顶部 HUD 分隔线不因残留 rotate(45deg) 甩出斜线', () => {
  const css = read('src/ui/theme-v33.css');
  const m = css.match(/body\.v24-battle:not\(\.portrait\) #game #runHud\.run-hud::before\{[^}]*\}/);
  assert.ok(m, '存在桌面对局 HUD ::before 分隔线规则');
  assert.ok(/transform:\s*none\s*!important/.test(m[0]), '::before 显式重置 transform:none，覆盖 theme.css 的 rotate(45deg)');
});

test('V341-12 回归 BUG-30：分岔路可前往节点不因支线徽标 ::after 属性叠加变成黑框', () => {
  const css = read('src/ui/theme-v30.css');
  const m = css.match(/\.map-node\.avail::after\s*\{[^}]*\}/);
  assert.ok(m, '存在可前往节点标签规则');
  assert.ok(/top:\s*auto/.test(m[0]) && /right:\s*auto/.test(m[0]), '::after 显式重置 top/right，覆盖 .v30-side-row::after 的 top:-7px right:-6px');
  assert.ok(/height:\s*auto/.test(m[0]), '高度自适应，不用 top+bottom 拉伸填满节点');
});

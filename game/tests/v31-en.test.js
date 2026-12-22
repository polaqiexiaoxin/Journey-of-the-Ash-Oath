'use strict';
/**
 * 烬誓之旅 · v3.1 #19（P2-05）英文数据与云同步标记白盒
 * 覆盖：v3.0 卡牌/遗物/药水/成就/敌人/关键词英文字段、v31 剧情 Beat 英文、
 * 第三幕叙事/支线/结局英文、云同步「实验性 · 可选」标记与默认关闭。
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const V = require(path.join(ROOT, 'src', 'core', 'v30-data.js'));
const V30S = require(path.join(ROOT, 'src', 'ui', 'v30-story.js'));
const V31S = require(path.join(ROOT, 'src', 'ui', 'v31-story.js'));
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const hasCjk = (s) => /[\u3400-\u9fff]/.test(String(s || ''));

test('V31EN-01 v3.0 卡牌全部具备英文名/标签/风味/描述且无 CJK', () => {
  const ids = Object.keys(V.CARDS);
  assert.strictEqual(ids.length, 16);
  ids.forEach((id) => {
    const c = V.CARDS[id];
    ['nameEn', 'tagEn', 'flavorEn', 'descEn'].forEach((k) => {
      assert.ok(c[k] && String(c[k]).trim().length > 0, id + ' 缺少 ' + k);
      assert.ok(!hasCjk(c[k]), id + '.' + k + ' 残留 CJK：' + c[k]);
    });
  });
});

test('V31EN-02 v3.0 关键词 / 遗物 / 首领遗物 / 药水 / 成就英文说明完整且无 CJK', () => {
  Object.keys(V.KEYWORDS).forEach((id) => {
    const k = V.KEYWORDS[id];
    assert.ok(k.nameEn && k.descEn, 'KEYWORDS ' + id + ' 缺少英文');
    assert.ok(!hasCjk(k.descEn), 'KEYWORDS ' + id + ' descEn 含 CJK');
  });
  ['RELICS', 'BOSS_RELICS', 'POTIONS'].forEach((grp) => {
    assert.ok(Object.keys(V[grp]).length > 0, grp + ' 为空');
    Object.keys(V[grp]).forEach((id) => {
      const it = V[grp][id];
      assert.ok(it.nameEn && it.descEn, grp + ' ' + id + ' 缺少英文');
      assert.ok(!hasCjk(it.descEn), grp + ' ' + id + ' descEn 含 CJK');
    });
  });
  Object.keys(V.ACHIEVEMENTS).forEach((id) => {
    const a = V.ACHIEVEMENTS[id];
    assert.ok(a.nameEn && a.descEn, 'ACHIEVEMENTS ' + id + ' 缺少英文');
    assert.ok(!hasCjk(a.nameEn) && !hasCjk(a.descEn), 'ACHIEVEMENTS ' + id + ' 英文含 CJK');
    if (a.hint) assert.ok(a.hintEn && !hasCjk(a.hintEn), 'ACHIEVEMENTS ' + id + ' hintEn 缺失或含 CJK');
  });
});

test('V31EN-03 v3.0 敌人名称/阶级/意图/二阶段英文完整且无 CJK', () => {
  Object.keys(V.ENEMIES).forEach((id) => {
    const e = V.ENEMIES[id];
    assert.ok(e.nameEn && !hasCjk(e.nameEn), id + ' nameEn 缺失或含 CJK');
    assert.ok(e.tierEn && !hasCjk(e.tierEn), id + ' tierEn 缺失或含 CJK');
    if (e.phase2) {
      assert.ok(e.phase2.nameEn && !hasCjk(e.phase2.nameEn), id + ' phase2.nameEn 缺失或含 CJK');
      if (e.phase2.text) assert.ok(e.phase2.textEn && !hasCjk(e.phase2.textEn), id + ' phase2.textEn 缺失或含 CJK');
    }
    const checkIntents = (ins, tag) => {
      if (!ins) return;
      Object.keys(ins.meta || {}).forEach((k) => {
        const m = ins.meta[k];
        if (m && m.name) assert.ok(m.nameEn && !hasCjk(m.nameEn), tag + '.meta.' + k + ' 缺少 nameEn');
      });
      (ins.steps || []).forEach((st, i) => {
        if (st && st.name) assert.ok(st.nameEn && !hasCjk(st.nameEn), tag + '.steps[' + i + '] 缺少 nameEn');
      });
    };
    checkIntents(e.intent, id);
    (e.phases || []).forEach((ph, i) => {
      assert.ok(ph.nameEn && !hasCjk(ph.nameEn), id + '.phases[' + i + '] 缺少 nameEn');
      checkIntents(ph.intents, id + '.phases[' + i + ']');
    });
  });
});

test('V31EN-04 第三幕叙事 / 支线提示与选项 / 四结局英文完整且无 CJK', () => {
  Object.keys(V30S.NARRATION).forEach((k) => {
    const n = V30S.NARRATION[k];
    assert.ok(n.titleEn && !hasCjk(n.titleEn), 'NARRATION.' + k + '.titleEn');
    (n.lines || []).forEach((ln, i) => {
      assert.ok(ln.en && !hasCjk(ln.en), 'NARRATION.' + k + '#' + i + '.en');
    });
  });
  V30S.SIDE_IDS.forEach((id) => {
    const d = V30S.SIDE_DEFS[id];
    assert.ok(d.titleEn && !hasCjk(d.titleEn), 'SIDE_DEFS.' + id + '.titleEn');
    d.intro.forEach((ln, i) => assert.ok(ln.en && !hasCjk(ln.en), 'SIDE_DEFS.' + id + '#intro' + i));
    assert.ok(d.choice.promptEn && !hasCjk(d.choice.promptEn), 'SIDE_DEFS.' + id + '.choice.promptEn');
    d.choice.options.forEach((o) => {
      assert.ok(o.en && !hasCjk(o.en), 'SIDE_DEFS.' + id + '.' + o.id + '.en');
      assert.ok(o.descEn && !hasCjk(o.descEn), 'SIDE_DEFS.' + id + '.' + o.id + '.descEn');
    });
  });
  V30S.ENDING_IDS.forEach((id) => {
    const e = V30S.ENDINGS[id];
    assert.ok(e.titleEn && !hasCjk(e.titleEn), 'ENDINGS.' + id + '.titleEn');
    assert.ok(e.toneEn && !hasCjk(e.toneEn), 'ENDINGS.' + id + '.toneEn');
    e.lines.forEach((ln, i) => assert.ok(ln.en && !hasCjk(ln.en), 'ENDINGS.' + id + '#' + i));
  });
  const src = read('src/ui/v30-story.js');
  assert.ok((src.match(/promptEn: 'How will you end the Sunless King\\'s reign\?'/g) || []).length >= 2, '终局抉择两处 promptEn 缺失');
  assert.ok((src.match(/kickerEn: 'Act III · Finale'/g) || []).length >= 2, '终局抉择 kickerEn 缺失');
});

test('V31EN-05 v31 全部 19 幕剧情 Beat 台词/选项/提示英文完整且无 CJK', () => {
  const ids = Object.keys(V31S.BEATS);
  assert.strictEqual(ids.length, 19);
  ids.forEach((id) => {
    const beat = V31S.BEATS[id];
    assert.ok(beat.titleEn && !hasCjk(beat.titleEn), id + '.titleEn');
    V31S.HERO_IDS.forEach((h) => {
      V31S.beatLines(id, h, { mark: false, veil: 0 }).forEach((ln, i) => {
        assert.ok(ln.en && !hasCjk(ln.en), id + '/' + h + '#' + i + ' 缺少英文');
      });
    });
    if (beat.choice) {
      assert.ok(beat.choice.promptEn && !hasCjk(beat.choice.promptEn), id + '.choice.promptEn');
      beat.choice.options.forEach((o) => {
        assert.ok(o.en && !hasCjk(o.en), id + '.' + o.id + '.en');
        assert.ok(o.descEn && !hasCjk(o.descEn), id + '.' + o.id + '.descEn');
      });
    }
  });
  const src = read('src/ui/v31-story.js');
  assert.ok(src.includes("'引子 · 无火祭坛': 'Prologue · The Fireless Altar'"), 'KICKER_EN 缺少引子');
  assert.ok(src.includes("'首领 · 阿撒兹': 'Boss · Azaz'"), 'KICKER_EN 缺少第二幕首领');
  assert.ok(src.includes("kicker: beat.kicker, kickerEn: KICKER_EN[beat.kicker] || beat.kicker"), 'play/after 未透传 kickerEn');
});

test('V31EN-06 卡牌与意图英文渲染为完整句 / 无中文拼接', () => {
  const r = read('src/ui/render.js');
  assert.ok(r.includes("const cname = en ? (card.nameEn || trOld(card.name)) : card.name;"), '卡牌名英文回退字典缺失');
  assert.ok(r.includes("return parts.join(' ');"), '英文描述未以空格拼接整句');
  assert.ok(r.includes("en ? `Heal ${it.value || 0}"), '意图 heal 未提供完整英文');
  assert.ok(r.includes("en ? `Block ${it.value || 0} → Main`"), '意图 blockAlly 未提供完整英文');
  const meta = read('src/flow/meta.js');
  assert.ok(meta.includes('item.titleEn = c.nameEn') && meta.includes('it.titleEn = e.nameEn'), '图鉴条目未透传英文');
  assert.ok(meta.includes("' cost · ' + (c.tagEn || c.tag) + ' | ' + c.flavorEn"), '图鉴卡牌英文拼接缺失');
});

test('V31EN-07 v30-data 自动并入 i18n 词典（含意图/事件/关键词/成就提示）', () => {
  const src = read('src/ui/i18n.js');
  ['addNames(V30D.KEYWORDS)', 'addNames(V30D.CARDS)', 'addNames(V30D.ENEMIES)', 'addNames(V30D.EVENTS)', 'root.BattleRules.ENEMIES'].forEach((k) => {
    assert.ok(src.includes(k), 'i18n 合并缺少 ' + k);
  });
  assert.ok(src.includes("'被借口的永夜女皇·薇尔': 'Viel, the Borrowed Eternal Night Queen'") || src.includes('addNames(root.BattleRules.ENEMIES)'), '动态敌人 veil_bound 英文缺失');
  const rules = read('src/core/rules.js');
  assert.ok(rules.includes("nameEn: 'Viel, the Borrowed Eternal Night Queen'"), 'rules veil_bound 缺少 nameEn');
  assert.ok(rules.includes("nameEn: 'Shed the Borrowed Form'"), 'rules veil_bound 二阶段缺少 nameEn');
});

test('V31EN-08 单机收口：云端入口 / 接口 / 词条已删除，高级页保留语言缩放与纯单机说明', () => {
  const html = read('index.html');
  const v30 = read('src/ui/v30.js');
  const i18n = read('src/ui/i18n.js');
  for (const bad of ['setCloudRow', 'setCloudNick', 'cloudPushSave', 'cloudPullSave', 'cloudBoardBtn', 'cloudBoardView', 'src/api.js']) {
    assert.ok(!html.includes(bad), 'index 不应残留 ' + bad);
  }
  assert.ok(html.includes('id="langOpts"') && html.includes('id="scaleOpts"'), '高级页应保留语言与缩放');
  assert.ok(!v30.includes('v31CloudFold') && !v30.includes('setCloud'), 'v30 不应残留云端折叠 / 控件');
  assert.ok(v30.includes('纯单机离线运行：无账号、云存档或在线排行榜，全部数据保存在本机。'), '高级页缺少纯单机离线说明');
  assert.ok(!/云端战绩|排行榜|Cloud records|Cloud Records|Leaderboard/.test(i18n), 'i18n 不应残留云端 / 排行榜词条');
  assert.ok(!fs.existsSync(path.join(ROOT, 'src/api.js')) && !fs.existsSync(path.join(ROOT, 'server')), 'api.js 与 server/ 应已删除');
});

test('V31EN-09 英文证据脚本与 20 张截图已纳入工程脚本', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.strictEqual(pkg.scripts['test:e2e:v31en'], 'node tests/e2e-v31-en.js');
  assert.strictEqual(pkg.scripts['test:preview:v31en'], 'node tests/preview-v31-en.js');
  const dir = path.resolve(ROOT, '..', '预览图', 'v3.2预览图', '04_英文通读');
  assert.ok(fs.existsSync(dir), '缺少英文通读截图目录');
  const pngs = fs.readdirSync(dir).filter((f) => f.endsWith('.png'));
  assert.strictEqual(pngs.length, 20, '英文通读截图应为 20 张，实际 ' + pngs.length);
  assert.ok(pngs.some((f) => f.startsWith('06_settings-adv-en')) && pngs.some((f) => f.startsWith('13_codex-act3-en')), '关键英文截图缺失');
});
/**
 * 烬誓之旅 · v3.5 技能特效重制 · 批次 B 定向 E2E（AOE 2 张 + 防护 ward 12 张）
 * 覆盖：14 张牌映射（经典牌按中文名、v3.0 牌按 id，升级 + 可匹配，黑曜壁垒仍走 obsidian 主体）；
 *       AOE「灰烬风暴 / 回旋斩」主时钟骨架（蓄势首帧可见 → 接触 resolve → sweep 尾扫 → 自清理）、
 *       单目标命中层（火柱/爆燃图集/火雨；弧形切痕/气旋）接触即亮、不遮血条手牌；
 *       12 张 ward 新变体（时钟/阶段 data-stage/可见件数/无 undefined 渐变/不遮 UI/自清理）；
 *       真实 b.playCard：双敌 AOE 双扣血 + 多段回响 + 零残留 + 零异常；四张代表 ward 真实出牌加盾；
 *       anim lite 可用、off 不触发；黑曜壁垒样板回归；--shots 输出 B01–B14 四联分镜与命中主预览。
 * 用法：node tests/e2e-skill-fx-b3.js [--shots]
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const URL_FILE = 'file:///' + encodeURI(path.join(ROOT, 'index.html').replace(/\\/g, '/'));
const PREVIEW_ROOT = path.resolve(ROOT, '..', '预览图', 'v3.5预览图');
const BOARD_DIR = path.join(PREVIEW_ROOT, '分镜');
const WORK_DIR = path.join(os.tmpdir(), 'skillfx-bB-drain-shots');
const WANT_SHOTS = process.argv.includes('--shots');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* 批次 B · 14 张：pal/weight 与 SKILL_AOE_MAP / SKILL_WARD_MAP 一致；cls=true 表示经典牌（运行时无 id，仅中文名） */
const B_AOE = {
  huijin:  { name: '灰烬风暴', variant: 'storm', pal: 'ember',  weight: 'heavy' },
  huixuan: { name: '回旋斩',   variant: 'whirl', pal: 'silver', weight: 'normal' }
};
const B_WARD = [
  { key: 'tieyi',           name: '铁誓',     variant: 'ironoath',     pal: 'silver',   weight: 'normal', cls: true,  bodySel: '.sx-oathb-wall',  dur: 760, disAt: 560, mid: 330, ages: [120, 300, 450, 620], tag: '三面银蓝塔盾', subs: ['① 起誓：足下银蓝誓约法阵点亮 · 三面塔盾轮廓初现', '② 列盾：中盾与左右卫盾三面主从合围 · 银蓝切面映照誓光', '③ 铁誓成：银蓝背焰沿盾后燃起 · 金弧流光珠绕盾巡行', '④ 誓归：银蓝盾影化作星尘碎光 · 法阵余辉渐隐'] },
  { key: 'tiebi',           name: '铁壁反震', variant: 'ironwall',     pal: 'silver',   weight: 'heavy',  cls: true,  bodySel: '.sx-ironwall-shieldwrap',  dur: 800, disAt: 600, mid: 360, ages: [70, 230, 450, 680], tag: '铁壁反震月刃', subs: ['① 镇壁：冰蓝符阵自足下亮起 · 黑铁城门盾影凝聚', '② 反震：交叉金钢梁铆合盾面 · 钢刺外张、迎击点爆闪', '③ 震波：白炽迎击星芒盛放 · 三道冰蓝新月冲击波刃向右推出', '④ 余波：反震月刃向前荡开 · 盾影化作银蓝光屑消散'] },
  { key: 'jingji',          name: '荆棘甲胄', variant: 'bramble',      pal: 'verdant',  weight: 'normal', cls: true,  bodySel: '.sx-bramble-vines',  dur: 800, disAt: 610, mid: 360, ages: [75, 250, 470, 690], tag: '翠棘护心藤甲', subs: ['① 抽芽：翠玉毒藤自足下破土 · 生命法阵浮现', '② 缠藤：墨绿老藤螺旋缠绕躯干 · 玉叶与尖刺次第舒展', '③ 甲成：金托翠玉护心菱核嵌于藤甲中央 · 毒藤护体成型', '④ 归林：藤叶化作翠色萤光 · 菱核余辉散去'] },
  { key: 'jingwang',        name: '荆棘王庭', variant: 'bramblecourt', pal: 'verdant',  weight: 'heavy',  cls: true,  bodySel: '.sx-jw-arch',  dur: 880, disAt: 640, mid: 390, ages: [85, 280, 500, 720], tag: '翠金王庭加冕', subs: ['① 筑庭：黑金柱础与鎏金尖拱自足下升起 · 翠玉纹章初亮', '② 攀藤：王庭攀援藤沿拱柱生长 · 玉叶与尖刺密布', '③ 加冕：翠金王冠悬于骑士盔顶 · 尖拱与藤甲共鸣成庭', '④ 王庭隐：王冠与尖拱化作翠金碎光 · 拱门余晖散尽'] },
  { key: 'huobi',           name: '余火壁垒', variant: 'emberwall',    pal: 'ember',    weight: 'normal', cls: true,  bodySel: '.sx-emberwall-wall',  dur: 830, disAt: 610, mid: 380, ages: [80, 270, 470, 700], tag: '黑曜熔火晶阵', subs: ['① 引火：赤金法阵铺开 · 余烬火星自地面升腾', '② 铸晶：黑曜酒红晶柱错落拔起 · 晶面切面反射火光', '③ 燃晶：体积烈焰自晶柱缝隙与柱顶喷薄而出 · 熔金纹路流淌', '④ 熄晶：烈焰收束为余烬星点 · 晶影与熔光归于法阵'] },
  { key: 'zhongshi_bilei',  name: '终誓壁垒', variant: 'oathwall',     pal: 'oath',     weight: 'heavy',  cls: false, bodySel: '.sx-ow-wrap', dur: 830, disAt: 610, mid: 400, ages: [85, 270, 480, 700], tag: '紫晶终誓圣徽', subs: ['① 启誓：誓约金环自地面展开 · 紫晶星辉汇聚', '② 立盾：紫晶切面菱形盾升起 · 背冠圣徽花瓣次第舒展', '③ 终誓成：十二瓣紫金背冠环绕圣盾 · 三层金轨与金珠巡行', '④ 誓隐：背冠与誓环化作金色星屑 · 紫晶盾影消散'] },
  { key: 'yujin_bizhang',   name: '余烬壁障', variant: 'emberveil',    pal: 'ember',    weight: 'normal', cls: false, bodySel: '.sx-ev-veil', dur: 780, disAt: 560, mid: 360, ages: [70, 250, 440, 650], tag: '余烬烈焰壁障', subs: ['① 聚焰：地面熔金余烬环亮起 · 火星沿斜线升腾', '② 生火：三簇体积火团自右下向左上依次燃起 · 新月火脊初显', '③ 壁成：烈焰连成斜向体积火墙 · 火舌翻腾、熔金余烬映地', '④ 壁散：火墙化作漫天星火与暗烬 · 熔金余辉渐隐'] },
  { key: 'buxi_bilei',      name: '不熄壁垒', variant: 'everflame',    pal: 'obsidian', weight: 'heavy',  cls: false, bodySel: '.sx-ef-shield', dur: 800, disAt: 610, mid: 400, ages: [85, 280, 470, 690], tag: '紫晶圣火壁垒', subs: ['① 聚火：紫冥法阵亮起 · 金红余烬圣火在骑士身后点燃', '② 立盾：紫晶切面圣盾横亘身前 · 晶缝熔金流光初现', '③ 不熄：圣火自盾后喷薄成火翼 · 熔金纹路沿切面流淌', '④ 焰歇：圣火化作余烬碎星 · 紫晶圣盾隐入辉光'] },
  { key: 'huichao_hufu',    name: '灰潮护符', variant: 'tidecharm',    pal: 'tide',     weight: 'normal', cls: false, bodySel: '.sx-tc-dome', dur: 780, disAt: 560, mid: 360, ages: [65, 250, 440, 650], tag: '潮汐经纬护罩', subs: ['① 引潮：潮青水环在足下荡开 · 护符星芒初现', '② 涨潮：菲涅尔水膜与经纬水球罩撑开 · 流动水珠沿弧面滚动', '③ 符成：蓝金星芒护符盘悬于肩侧 · 潮汐水罩流转不息', '④ 潮落：水罩碎作万千水珠散落 · 护符辉光收束'] },
  { key: 'nichaobu',        name: '逆潮步',   variant: 'tidestep',     pal: 'tide',     weight: 'normal', cls: false, bodySel: '.sx-ts-curtain', dur: 770, disAt: 545, mid: 360, ages: [75, 240, 420, 640], tag: '逆潮新月潮刃', subs: ['① 滑步：三道潮青滑步水痕自足下拖出 · 地面潮纹荡开', '② 卷潮：双尖新月潮刃自足下卷起 · 深蓝外浪与冰蓝中波成形', '③ 逆潮成：内弧白沫流线翻涌 · 泡沫水珠沿月刃弧线甩出', '④ 退潮：新月潮刃碎作青蓝水珠与水雾 · 滑痕余光消退'] },
  { key: 'wangzuo_yuwen',   name: '王座余温', variant: 'thronewarm',   pal: 'gold',     weight: 'normal', cls: false, bodySel: '.sx-tw-archwrap', dur: 830, disAt: 600, mid: 400, ages: [75, 260, 460, 690], tag: '王座鎏金圣龛', subs: ['① 余温：暖金辉光自足下漫起 · 光轮背屏初现', '② 升龛：鎏金圣龛拱架升起 · 暖金光柱自天垂落', '③ 温成：光轮背屏与圣龛拱环绕骑士 · 丁达尔金辉洒落周身', '④ 温散：金色光尘缓缓沉降 · 圣龛背屏渐隐于暗处'] },
  { key: 'shiyue_huixiang', name: '誓约回响', variant: 'oathecho',     pal: 'oath',     weight: 'normal', cls: false, bodySel: '.sx-oe-waves', dur: 800, disAt: 565, mid: 340, ages: [65, 240, 440, 660], tag: '誓约声波回响', subs: ['① 起波：黑金誓印刻度盘于肩侧亮起 · 第一层金波荡开', '② 叠音：三层斜倾金音波环交错扩散 · 声波弧层层呼应', '③ 回响：最外圈律动金波条起伏 · 誓印盘与声波环共鸣', '④ 音寂：金色声波碎作金尘星点 · 誓印刻度渐暗'] }
];

function findBrowser() {
  const list = [process.env.CHROME_PATH, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(Boolean);
  return list.find((p) => fs.existsSync(p)) || null;
}
class CDP {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map(); this.errors = [];
    ws.addEventListener('message', (ev) => {
      let msg; try { msg = JSON.parse(String(ev.data)); } catch (e) { return; }
      if (msg.id && this.pending.has(msg.id)) {
        const p = this.pending.get(msg.id); this.pending.delete(msg.id);
        if (msg.error) p.reject(new Error(msg.error.message || JSON.stringify(msg.error))); else p.resolve(msg.result);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        const d = msg.params.exceptionDetails || {};
        this.errors.push('EXC ' + (d.exception && (d.exception.description || d.exception.value) || d.text || 'exception'));
      }
    });
  }
  send(method, params, sessionId) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      const payload = { id, method, params: params || {} };
      if (sessionId) payload.sessionId = sessionId;
      this.ws.send(JSON.stringify(payload));
    });
  }
}
async function launch(browser) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'card-e2e-skillfx-b3-'));
  const proc = spawn(browser, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--mute-audio', '--allow-file-access-from-files',
    '--force-device-scale-factor=1', '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
  const portFile = path.join(profile, 'DevToolsActivePort');
  let port = 0, wsPath = '';
  for (let i = 0; i < 160; i++) {
    if (fs.existsSync(portFile)) { try { const l = fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/); if (l[0] && l[1]) { port = parseInt(l[0], 10); wsPath = l[1]; break; } } catch (e) {} }
    await sleep(50);
  }
  if (!port) { try { proc.kill(); } catch (e) {} throw new Error('Chrome 未启动调试端口'); }
  const ws = new WebSocket('ws://127.0.0.1:' + port + wsPath);
  await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', () => rej(new Error('WebSocket 连接失败'))); });
  const cdp = new CDP(ws);
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  cdp.sid = sessionId;
  await cdp.send('Page.enable', {}, sessionId);
  await cdp.send('Runtime.enable', {}, sessionId);
  cdp.close = async () => { try { await cdp.send('Browser.close'); } catch (e) {} try { ws.close(); } catch (e) {} try { proc.kill(); } catch (e) {} await sleep(150); try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {} };
  return cdp;
}
async function evalJS(cdp, expression) {
  const r = await cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, cdp.sid);
  if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text || 'eval error');
  return r.result ? r.result.value : undefined;
}
async function shotTo(cdp, file) {
  await sleep(35);
  const r = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true }, cdp.sid);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
}
async function waitReady(cdp) {
  for (let i = 0; i < 120; i++) {
    try { if (await evalJS(cdp, "document.readyState==='complete' && !!window.__battle && !!window.V30 && !!window.V30Story && !!window.SkillFX && !!document.getElementById('titleScreen')")) return; } catch (e) {}
    await sleep(50);
  }
  throw new Error('页面启动超时');
}
async function resetPage(cdp, w, h) {
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: w || 2048, height: h || 1152, deviceScaleFactor: 1, mobile: false }, cdp.sid);
  cdp.errors = [];
  await cdp.send('Page.navigate', { url: URL_FILE + '?skipNotice=1&t=' + Date.now() }, cdp.sid);
  await waitReady(cdp);
  await evalJS(cdp, 'try{localStorage.clear()}catch(e){}');
  await cdp.send('Page.reload', {}, cdp.sid);
  await waitReady(cdp);
  await sleep(200);
  await evalJS(cdp, "(function(){ var b=window.__battle; b.closeTutorial && b.closeTutorial(true); b.setAnim('full'); window.V30.applySettings({ lastSeenVersion:'3.2.0', textSpeed:'instant' }); })()");
  await sleep(100);
}

/* 截图前清理：屏幕震动 / 多手牌 / 卡牌残影 / 重叠飘字（每帧末统一停住） */
const SHOT_CLEAN = `
  window.__fxTest.killScreenShake();
  window.__fxTest.cleanShotStage();
  document.querySelectorAll('#handArea > *').forEach(function(k){ if (Number(getComputedStyle(k).opacity || 1) < 0.92) k.style.setProperty('visibility', 'hidden', 'important'); });
  document.querySelectorAll('.card-ghost').forEach(function(n){ n.remove(); });
  document.querySelectorAll('.float, .float-text, .ftext').forEach(function(n){ n.remove(); });
`;

(async function main() {
  const browser = findBrowser();
  if (!browser) { console.error('未找到 Chrome / Edge 可执行文件'); process.exit(1); }
  const cdp = await launch(browser);
  const results = [];
  const ok = (name, pass, detail) => {
    results.push({ name, pass: !!pass, detail });
    console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail !== undefined && !pass ? ' :: ' + String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 1500) : ''));
  };
  if (WANT_SHOTS) { fs.mkdirSync(BOARD_DIR, { recursive: true }); fs.mkdirSync(WORK_DIR, { recursive: true }); }
  const fxSrc = fs.readFileSync(path.join(ROOT, 'src', 'ui', 'fx-skills.js'), 'utf8');
  const battlePath = path.join(ROOT, 'src', 'flow', 'battle.js');

  try {
    await resetPage(cdp, 2048, 1152);

    /* ==================== 1. 静态防线、版本与映射 ==================== */
    const badRandom = fxSrc.indexOf('Math' + '.random') >= 0;
    const dupClass = (fxSrc.match(/<[^>]*>/g) || []).filter((t) => (t.match(/class="/g) || []).length > 1);
    const fxBytes = Buffer.byteLength(fxSrc, 'utf8');
    const battleBytes = fs.statSync(battlePath).size;
    const crlf = fxSrc.indexOf('\r\n') >= 0;
    ok('静态防线：禁 Math.random、无重复 class 属性、LF 行尾、fx-skills≤900KB、battle.js≤150KB',
      !badRandom && dupClass.length === 0 && !crlf && fxBytes <= 900*1024 && battleBytes <= 150 * 1024,
      { fxBytes, battleBytes, dupClass: dupClass.length, badRandom, crlf });
    const pkgVer = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
    const swTxt = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
    const vTag = await evalJS(cdp, 'window.SkillFX && window.SkillFX.versionTag');
    ok('版本固定 v3.5：package.json 3.5、sw.js v3.5 缓存、versionTag=v3.5-remaster-bC',
      pkgVer === '3.5' && /CACHE_NAME = 'cb-shell-v3\.5(?:-b\d+)?'/.test(swTxt) && vTag === 'v3.5-remaster-bC', { pkgVer, vTag });

    const mapRes = await evalJS(cdp, `(function(){
      var S = window.SkillFX, AOE = ${JSON.stringify(B_AOE)}, WARD = ${JSON.stringify(B_WARD)};
      var aoeRows = Object.keys(AOE).map(function(id){
        var d = S.aoeOf({ name: AOE[id].name }), dp = S.aoeOf({ name: AOE[id].name + '+' }), d2 = S.aoeOf({ id: id });
        return { id: id, v: d && d.variant, pal: d && d.palette, w: d && d.weight, plus: dp && dp.variant, byId: d2 && d2.variant };
      });
      var wardRows = WARD.map(function(sp){
        var card = sp.cls ? { name: sp.name } : { id: sp.key, name: sp.name };
        var d = S.wardOf(card), dp = S.wardOf({ name: sp.name + '+' });
        return { key: sp.key, v: d && d.variant, pal: d && d.palette, w: d && (d.weight || 'normal'), acc: d && d.accent, plus: dp && dp.variant };
      });
      return {
        aoeRows: aoeRows, wardRows: wardRows,
        obs: S.wardOf({ id: 'heiyao' }) && S.wardOf({ id: 'heiyao' }).variant,
        nullAoe: S.aoeOf({ id: 'zhanhun' }) === null && S.aoeOf({ id: 'yujin' }) === null && S.aoeOf({ id: 'tieyi' }) === null,
        nullWard: S.wardOf({ id: 'zhanhun' }) === null && S.wardOf({ id: 'yujin' }) === null && S.wardOf({ id: 'fenxin' }) === null,
        slashOk: !!S.slashOf({ id: 'zhanhun' }), lanceOk: !!S.lanceOf({ id: 'shihuo_qiang' }), hexOk: !!S.hexOf({ id: 'fenxin' })
      };
    })()`);
    const aoeOk = Object.keys(B_AOE).every((id, i) => {
      const r = mapRes.aoeRows[i], e = B_AOE[id];
      return r.v === e.variant && r.pal === e.pal && r.w === e.weight && r.plus === e.variant && r.byId === e.variant;
    });
    const wardOk = B_WARD.every((sp, i) => {
      const r = mapRes.wardRows[i];
      return r.v === sp.variant && r.pal === sp.pal && r.w === sp.weight && r.plus === sp.variant;
    });
    ok('映射：AOE 2 张（storm/whirl）+ 防护 12 张（ironoath→oathecho）精确接管，中文名与升级 + 均可匹配，非目标回退 null',
      aoeOk && wardOk && mapRes.obs === 'obsidian' && mapRes.nullAoe && mapRes.nullWard && mapRes.slashOk && mapRes.lanceOk && mapRes.hexOk, mapRes);

    /* ==================== 2. 注入浏览器侧测试工具 ==================== */
    await evalJS(cdp, `(function(){
      window.__fxTest = {
        resetClocks: function(){
          (window.__fxClocks || []).forEach(function(r){ if (!r.finished) { r.finished = true; try { r.done(false); } catch(e){} } });
          window.__fxClocks = [];
          window.__skillFxClockHook = function(duration, allowed, paint, done){
            var r = { duration: duration, allowed: allowed, paint: paint, done: done, finished: false };
            window.__fxClocks.push(r);
            paint(0);
          };
          document.querySelectorAll('#projectileFxSvg .skill-fx, [data-skill-fx$="-impact"], .slash-fx, .ring-fx').forEach(function(n){ n.remove(); });
        },
        restoreRealClock: function(){
          (window.__fxClocks || []).forEach(function(r){ if (!r.finished) { r.finished = true; try { r.done(false); } catch(e){} } });
          window.__fxClocks = [];
          window.__skillFxClockHook = null;
          document.querySelectorAll('#projectileFxSvg .skill-fx, [data-skill-fx$="-impact"]').forEach(function(n){ n.remove(); });
        },
        cleanAllClocks: function(){
          for (var pass = 0; pass < 6; pass++) {
            var any = false;
            (window.__fxClocks || []).forEach(function(r){ if (!r.finished) { any = true; r.finished = true; try { r.done(true); } catch(e){} } });
            if (!any) break;
          }
          document.querySelectorAll('#projectileFxSvg .skill-fx, [data-skill-fx$="-impact"]').forEach(function(n){ n.remove(); });
        },
        watchRoots: function(){
          window.__seenRoots = [];
          if (window.__rootObs) window.__rootObs.disconnect();
          window.__rootObs = new MutationObserver(function(muts){
            muts.forEach(function(m){
              Array.prototype.forEach.call(m.addedNodes || [], function(n){
                if (!n || n.nodeType !== 1) return;
                var list = [n].concat(Array.prototype.slice.call(n.querySelectorAll ? n.querySelectorAll('.skill-fx-ward, .sx-aoe, .skill-fx-impact, .skill-fx-echo') : []));
                list.forEach(function(x){
                  if (!x.classList) return;
                  var v = x.getAttribute && x.getAttribute('data-variant');
                  var key = '';
                  if (x.classList.contains('sx-aoe-impact')) key = 'impact';
                  else if (x.classList.contains('sx-aoe-echo')) key = 'echo';
                  else if (x.classList.contains('sx-aoe')) key = 'aoe';
                  else if (x.classList.contains('skill-fx-ward')) key = 'ward';
                  if (key) window.__seenRoots.push(key + ':' + (v || '?'));
                });
              });
            });
          });
          window.__rootObs.observe(document.body, { childList: true, subtree: true });
        },
        prepBattle: async function(enemyIds, seed){
          var b = window.__battle;
          b.setAnim('off');
          b.startBattleFormation(enemyIds || ['hound'], seed || 12346);
          await new Promise(function(r){ setTimeout(r, 160); });
          b.closeTutorial && b.closeTutorial(true);
          if (window.V30Story && window.V30Story.forceClose) window.V30Story.forceClose();
          b.setAnim('full');
          if (typeof animLevel !== 'undefined') animLevel = 'full';
          window.V26 && window.V26.setFxFlag && window.V26.setFxFlag('flash', true);
          document.getAnimations().forEach(function(a){ try { if (a.effect && a.effect.target && a.effect.target.id === 'game') a.cancel(); } catch(e){} });
          return { anim: (typeof animLevel !== 'undefined' ? animLevel : '?'), segOk: fireballSegmentAllowed() };
        },
        liveSumHp: function(){ return window.__battle.getBattleEnemies().reduce(function(s, e){ return s + e.hp + (e.block || 0); }, 0); },
        overlap: function(r1, r2){
          return !!r1 && !!r2 && r1.width > 0 && r2.width > 0 && !(r1.right <= r2.left || r1.left >= r2.right || r1.bottom <= r2.top || r1.top >= r2.bottom);
        },
        overlapsProtectedUI: function(el){
          if (!el) return ['missing'];
          var r = el.getBoundingClientRect(), hits = [];
          if (!r.width || !r.height) return hits;
          function effOp(x){ var o = 1; while (x && x.nodeType === 1) { if (x.hasAttribute && x.hasAttribute('opacity')) o *= Number(x.getAttribute('opacity')); var cs = getComputedStyle(x); if (cs.opacity != null && cs.opacity !== '') o *= Number(cs.opacity); if (o <= 0.02) break; x = x.parentNode; } return o; }
          function nodeCoversRect(node, ur){
            if (!node || node.tagName === 'defs' || node.tagName === 'linearGradient' || node.tagName === 'radialGradient' || node.tagName === 'filter') return false;
            var cs = getComputedStyle(node);
            if (cs.display === 'none' || cs.visibility === 'hidden') return false;
            if (effOp(node) <= 0.16) return false;
            var nr = node.getBoundingClientRect();
            if (!nr.width || !nr.height) return false;
            var ix0 = Math.max(nr.left, ur.left), ix1 = Math.min(nr.right, ur.right);
            var iy0 = Math.max(nr.top, ur.top), iy1 = Math.min(nr.bottom, ur.bottom);
            if (ix1 <= ix0 || iy1 <= iy0) return false;
            if (node.tagName === 'image') return true;
            var kids = node.querySelectorAll ? Array.from(node.querySelectorAll('path, ellipse, circle, polygon, rect, image')) : [];
            var targets = (typeof node.isPointInFill === 'function') ? [node].concat(kids) : kids;
            if (!targets.length) targets = [node];
            for (var y = iy0 + 4; y < iy1; y += 8) {
              for (var x = ix0 + 4; x < ix1; x += 8) {
                var hit = false;
                for (var ti = 0; ti < targets.length; ti++) {
                  var t = targets[ti], tcs = getComputedStyle(t);
                  if (tcs.display === 'none' || tcs.visibility === 'hidden' || effOp(t) <= 0.16) continue;
                  if (t.tagName === 'image') { var qr = t.getBoundingClientRect(); if (x >= qr.left && x <= qr.right && y >= qr.top && y <= qr.bottom) { hit = true; break; } continue; }
                  if (typeof t.isPointInFill !== 'function') continue;
                  var tctm = null;
                  try { tctm = t.getScreenCTM(); } catch (e2) {}
                  if (!tctm) continue;
                  try {
                    var inv = tctm.inverse(), lp = new DOMPoint(x, y).matrixTransform(inv);
                    var sw = parseFloat(tcs.strokeWidth || '0') || 0;
                    if (t.isPointInFill(lp) || (tcs.stroke && tcs.stroke !== 'none' && sw > 0 && Number(tcs.strokeOpacity || 1) * effOp(t) > 0.16 && t.isPointInStroke(lp))) { hit = true; break; }
                  } catch (e3) {}
                }
                if (hit) return true;
              }
            }
            return false;
          }
          function elHitsRect(ur){
            if (!el.querySelectorAll) return false;
            var cand = (typeof el.isPointInFill === 'function' || el.tagName === 'image') ? [el] : [];
            cand = cand.concat(Array.from(el.querySelectorAll('path, ellipse, circle, polygon, rect, image')));
            for (var ci = 0; ci < cand.length; ci++) {
              var nd = cand[ci];
              var ncs = getComputedStyle(nd);
              if (ncs.display === 'none' || ncs.visibility === 'hidden') continue;
              if (nd.closest && nd.closest('defs')) continue;
              if (nodeCoversRect(nd, ur)) return true;
            }
            return false;
          }
          ['.hpbar', '#intentBadge', '.enemy-intent', '.pintent'].forEach(function(s){
            document.querySelectorAll(s).forEach(function(n){
              var cs = getComputedStyle(n);
              if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity || 1) < 0.05) return;
              var nr = n.getBoundingClientRect();
              if (nr.width > 0 && nr.height > 0 && window.__fxTest.overlap(r, nr) && elHitsRect(nr)) hits.push(s);
            });
          });
          document.querySelectorAll('#handArea > *').forEach(function(n){
            var cs = getComputedStyle(n);
            if (cs.display === 'none' || cs.visibility === 'hidden') return;
            var nr = n.getBoundingClientRect();
            if (nr.width > 0 && nr.height > 0 && window.__fxTest.overlap(r, nr) && elHitsRect(nr)) hits.push('hand');
          });
          return Array.from(new Set(hits));
        },
        cleanShotStage: function(){
          var ha = document.getElementById('handArea');
          if (ha) { try { ha.getAnimations({ subtree: true }).forEach(function(a){ a.cancel(); }); } catch(e){} }
          var st = document.getElementById('sxShotCss');
          if (!st) { st = document.createElement('style'); st.id = 'sxShotCss'; st.textContent = '#handArea * { transition: none !important; } #battleVsTitle, #v31Tip { display: none !important; opacity: 0 !important; }'; document.head.appendChild(st); }
          var vs = document.getElementById('battleVsTitle'); if (vs) { vs.style.setProperty('display', 'none', 'important'); vs.style.setProperty('opacity', '0', 'important'); }
          var tip = document.getElementById('v31Tip'); if (tip) tip.style.setProperty('display', 'none', 'important');
          var kids = Array.prototype.slice.call(document.querySelectorAll('#handArea > *'));
          document.querySelectorAll('.card-ghost, body > .card, #stage > .card').forEach(function(n){ n.remove(); });
          if (kids.length >= 3) {
            var rects = kids.map(function(k){ var c = k.querySelector('.card') || k; return c.getBoundingClientRect().top; });
            var tops = rects.slice().sort(function(a,b){ return a-b; });
            var med = tops[Math.floor(tops.length/2)];
            kids.forEach(function(k, idx){ if (rects[idx] < med - 20) k.style.setProperty('visibility', 'hidden', 'important'); });
          }
        },
        parkActorAnims: function(el, tMs, finishFlash){
          if (!el) return;
          el.getAnimations({ subtree: true }).forEach(function(a){
            try {
              var d = (a.effect && a.effect.getComputedTiming().duration) || 200;
              a.pause();
              a.currentTime = finishFlash ? d : Math.min(tMs, d);
            } catch(e){}
          });
        },
        parkFloats: function(t){
          document.querySelectorAll('.float-text, .ftext, #stage [class*="float"]').forEach(function(n){
            n.getAnimations().forEach(function(a){ try { a.pause(); a.currentTime = t; } catch(e){} });
          });
        },
        killScreenShake: function(){
          var g = document.getElementById('game');
          if (g) g.getAnimations().forEach(function(a){ try { a.cancel(); } catch(e){} });
        }
      };
      return true;
    })()`);

    /* ==================== 3. 12 张 ward 新变体主时钟骨架 ==================== */
    const wardSkels = await evalJS(cdp, `(async function(){
      var S = window.SkillFX, SPEC = ${JSON.stringify(B_WARD.map((w) => ({ key: w.key, name: w.name, cls: w.cls, variant: w.variant, pal: w.pal, weight: w.weight, dur: w.dur, disAt: w.disAt, mid: w.mid, bodySel: w.bodySel })))}, wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
      var b = window.__battle;
      await window.__fxTest.prepBattle(['hound'], 6301);
      var pEl = document.getElementById('playerActor');
      var out = {};
      function effOp(el){ var o = 1, n = el; while (n && n.nodeType === 1) { if (n.hasAttribute('opacity')) o *= Number(n.getAttribute('opacity')); n = n.parentNode; } return o; }
      function countVisible(root){
        var n = 0;
        root.querySelectorAll('path, ellipse, circle, polygon, rect, image, line').forEach(function(el){
          if (el.closest('defs')) return;
          var cs = getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden') return;
          if ((!cs.fill || cs.fill === 'none') && (!cs.stroke || cs.stroke === 'none')) return;
          if (effOp(el) <= 0.12) return;
          var r = el.getBoundingClientRect();
          if (r.width > 0.5 && r.height > 0.5) n++;
        });
        return n;
      }
      for (var i = 0; i < SPEC.length; i++) {
        var sp = SPEC[i];
        window.__fxTest.resetClocks();
        var card = sp.cls ? { name: sp.name } : { id: sp.key, name: sp.name };
        var p = S.playWard(card, pEl);
        var cl = window.__fxClocks[window.__fxClocks.length - 1];
        var root = document.querySelector('#projectileFxSvg .skill-fx-ward');
        var rec = { key: sp.key, found: !!root, clsOk: !!(root && root.classList.contains('sx-ward-' + sp.variant)), variant: root && root.dataset.variant, pal: root && root.dataset.palette, weight: root && root.dataset.weight, durAttr: root && Number(root.dataset.dur), clockDur: cl ? cl.duration : null };
        if (root && cl) {
          rec.stage0 = root.dataset.stage;
          cl.paint(0);
          rec.vis0 = countVisible(root);
          cl.paint(sp.mid);
          rec.visMid = countVisible(root);
          rec.stageMid = root.dataset.stage;
          rec.undef = (root.innerHTML.match(/url\\(#undefined/g) || []).length;
          rec.nan = (root.innerHTML.match(/NaN/g) || []).length;
          rec.bodySel = sp.bodySel;
          rec.bodyOv = window.__fxTest.overlapsProtectedUI(root.querySelector(sp.bodySel));
          rec.rootOv = window.__fxTest.overlapsProtectedUI(root);
          rec.ovOther = rec.rootOv.filter(function(x){ return x !== 'hand'; });
          cl.paint(sp.dur - 22);
          rec.nan += (root.innerHTML.match(/NaN/g) || []).length;
          rec.stageEnd = root.dataset.stage;
          rec.visEnd = countVisible(root);
          cl.finished = true; cl.done(true);
          await wait(0);
          rec.cleaned = !document.querySelector('#projectileFxSvg .skill-fx-ward');
          rec.resolved = await p;
        } else {
          try { cl && (cl.finished = true, cl.done(false)); } catch (e) {}
        }
        out[sp.variant] = rec;
      }
      return out;
    })()`);
    for (const sp of B_WARD) {
      const r = wardSkels[sp.variant] || {};
      ok(`防护·${sp.name}（${sp.variant}）：主时钟 ${sp.dur}ms、阶段 array/rise→${sp.disAt} 后 dissolve、首帧可见、中段成盾、无 undefined 渐变、主体不遮血条/意图/手牌、自清理`,
        !!r.found && !!r.clsOk && r.variant === sp.variant && r.pal === sp.pal && r.weight === sp.weight && r.durAttr === sp.dur &&
        r.vis0 >= 1 && r.visMid >= 6 && r.stageMid !== 'dissolve' && r.stageEnd === 'dissolve' && r.undef === 0 && r.nan === 0 &&
        Array.isArray(r.bodyOv) && r.bodyOv.length === 0 && Array.isArray(r.ovOther) && r.ovOther.length === 0 && r.cleaned === true && r.resolved === true, r);
    }

    /* ==================== 4. AOE 主时钟骨架（直接调用，双敌） ==================== */
    const aoeRes = await evalJS(cdp, `(async function(){
      var S = window.SkillFX, wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
      var b = window.__battle;
      await window.__fxTest.prepBattle(['hound', 'hound'], 6311);
      var pEl = document.getElementById('playerActor');
      var es = Array.prototype.slice.call(document.querySelectorAll('#stage .actor.enemy'));
      function effOp(el){ var o = 1, n = el; while (n && n.nodeType === 1) { if (n.hasAttribute('opacity')) o *= Number(n.getAttribute('opacity')); n = n.parentNode; } return o; }
      function countVisible(root){
        var n = 0;
        root.querySelectorAll('path, ellipse, circle, polygon, rect, image, line').forEach(function(el){
          if (el.closest('defs')) return;
          var cs = getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden') return;
          if ((!cs.fill || cs.fill === 'none') && (!cs.stroke || cs.stroke === 'none')) return;
          if (effOp(el) <= 0.12) return;
          var r = el.getBoundingClientRect();
          if (r.width > 0.5 && r.height > 0.5) n++;
        });
        return n;
      }
      var out = { enemyCount: es.length };

      /* ---- 灰烬风暴 ---- */
      window.__fxTest.resetClocks();
      var p = S.playAoe({ name: '灰烬风暴' }, pEl, es);
      var root = document.querySelector('#projectileFxSvg .sx-aoe-storm');
      var main = window.__fxClocks[0];
      out.storm = { found: !!root, enemyCount: es.length, variant: root && root.dataset.variant, pal: root && root.dataset.palette, weight: root && root.dataset.weight, card: root && root.dataset.card, windup: root && Number(root.dataset.windup), contact: root && Number(root.dataset.contact), dur: root && Number(root.dataset.dur), mainDur: main && main.duration, arms: root ? root.querySelectorAll('.sx-storm-arm').length : 0, waves: root ? root.querySelectorAll('.sx-storm-wave').length : 0 };
      if (root && main) {
        main.paint(0); out.storm.vis0 = countVisible(root);
        main.paint(Math.round(out.storm.windup * 0.6)); out.storm.visW = countVisible(root); out.storm.stageW = root.dataset.stage;
        main.paint(out.storm.contact - 8); out.storm.visC = countVisible(root); out.storm.stageC = root.dataset.stage;
        out.storm.undef = (root.innerHTML.match(/url\\(#undefined/g) || []).length;
        out.storm.nan = (root.innerHTML.match(/NaN/g) || []).length;
        out.storm.ov = window.__fxTest.overlapsProtectedUI(root);
        main.finished = true; main.done(true);
        await wait(0);
        out.storm.resolvedAttr = root.getAttribute('data-resolved');
        out.storm.stageAfter = root.dataset.stage;
        var wake = window.__fxClocks.find(function(c){ return c !== main && !c.finished; });
        out.storm.wakeDur = wake && wake.duration;
        if (wake) { wake.paint(0); out.storm.visWake0 = countVisible(root); wake.paint(Math.min(wake.duration - 1, 160)); out.storm.visWake = countVisible(root); out.storm.nan += (root.innerHTML.match(/NaN/g) || []).length; wake.finished = true; wake.done(true); await wait(0); }
        out.storm.cleaned = !document.querySelector('#projectileFxSvg .sx-aoe-storm');
        out.storm.resolved = await p;
      } else { try { main && (main.finished = true, main.done(false)); } catch (e) {} }

      /* ---- 回旋斩 ---- */
      window.__fxTest.resetClocks();
      var p2 = S.playAoe({ name: '回旋斩' }, pEl, es);
      var root2 = document.querySelector('#projectileFxSvg .sx-aoe-whirl');
      var main2 = window.__fxClocks[0];
      out.whirl = { found: !!root2, variant: root2 && root2.dataset.variant, pal: root2 && root2.dataset.palette, weight: root2 && root2.dataset.weight, card: root2 && root2.dataset.card, windup: root2 && Number(root2.dataset.windup), contact: root2 && Number(root2.dataset.contact), dur: root2 && Number(root2.dataset.dur), mainDur: main2 && main2.duration, rings: root2 ? root2.querySelectorAll('.sx-whirl-ring').length : 0 };
      if (root2 && main2) {
        main2.paint(0); out.whirl.vis0 = countVisible(root2);
        main2.paint(Math.round(out.whirl.windup * 0.55)); out.whirl.visW = countVisible(root2); out.whirl.stageW = root2.dataset.stage;
        main2.paint(out.whirl.contact - 6); out.whirl.visC = countVisible(root2); out.whirl.stageC = root2.dataset.stage;
        out.whirl.longRings = Array.from(root2.querySelectorAll('.sx-whirl-ring path, .sx-whirl-ring')).filter(function(nd){ var d = (nd.getAttribute && nd.getAttribute('d')) || ''; return d.length > 60 && effOp(nd) > 0.25; }).length;
        out.whirl.undef = (root2.innerHTML.match(/url\\(#undefined/g) || []).length;
        out.whirl.nan = (root2.innerHTML.match(/NaN/g) || []).length;
        out.whirl.ov = window.__fxTest.overlapsProtectedUI(root2).filter(function(x){ return x !== 'hand'; });
        out.whirl.bodyOv = window.__fxTest.overlapsProtectedUI(root2.querySelector('.sx-whirl-rings'));
        main2.finished = true; main2.done(true);
        await wait(0);
        out.whirl.resolvedAttr = root2.getAttribute('data-resolved');
        out.whirl.stageAfter = root2.dataset.stage;
        var wake2 = window.__fxClocks.find(function(c){ return c !== main2 && !c.finished; });
        out.whirl.wakeDur = wake2 && wake2.duration;
        if (wake2) { wake2.paint(0); out.whirl.visWake0 = countVisible(root2); wake2.paint(Math.min(wake2.duration - 1, 140)); out.whirl.visWake = countVisible(root2); out.whirl.nan += (root2.innerHTML.match(/NaN/g) || []).length; wake2.finished = true; wake2.done(true); await wait(0); }
        out.whirl.cleaned = !document.querySelector('#projectileFxSvg .sx-aoe-whirl');
        out.whirl.resolved = await p2;
      } else { try { main2 && (main2.finished = true, main2.done(false)); } catch (e) {} }

      /* ---- 命中层：storm-impact / whirl-impact ---- */
      window.__fxTest.resetClocks();
      var pi = S.playImpact({ name: '灰烬风暴' }, es[0], { index: 0 }, function(){ return true; });
      var iroot = document.querySelector('[data-skill-fx="aoe-impact"]');
      var icl = window.__fxClocks[0];
      out.stormImpact = { found: !!iroot, variant: iroot && iroot.dataset.variant, pal: iroot && iroot.dataset.palette, durAttr: iroot && Number(iroot.dataset.dur), atlas: iroot ? iroot.querySelectorAll('.sx-storm-impact-atlasnode').length : 0, pillars: iroot ? iroot.querySelectorAll('.sx-storm-impact-pillar').length : 0 };
      if (iroot && icl) {
        icl.paint(0); out.stormImpact.vis0 = countVisible(iroot);
        icl.paint(150); out.stormImpact.visMid = countVisible(iroot);
        out.stormImpact.pillarOk = Array.from(iroot.querySelectorAll('.sx-storm-impact-pillar')).filter(function(nd){ var d = nd.getAttribute('d') || ''; var r = nd.getBoundingClientRect(); return d.length > 60 && d.indexOf('NaN') < 0 && r.width > 4 && r.height > 40 && effOp(nd) > 0.4; }).length;
        out.stormImpact.undef = (iroot.innerHTML.match(/url\\(#undefined/g) || []).length;
        out.stormImpact.nan = (iroot.innerHTML.match(/NaN/g) || []).length;
        out.stormImpact.ov = window.__fxTest.overlapsProtectedUI(iroot).filter(function(x){ return x !== 'hand'; });
        out.stormImpact.bodyOv = window.__fxTest.overlapsProtectedUI(iroot.querySelector('.sx-storm-impact-pillarwrap'));
        icl.paint(icl.duration - 8); out.stormImpact.visEnd = countVisible(iroot);
        icl.finished = true; icl.done(true);
        await wait(0);
        out.stormImpact.cleaned = !document.querySelector('[data-skill-fx="aoe-impact"]');
        out.stormImpact.resolved = await pi;
      } else { try { icl && (icl.finished = true, icl.done(false)); } catch (e) {} }

      window.__fxTest.resetClocks();
      var pi2 = S.playImpact({ name: '回旋斩' }, es[1], { index: 1 }, function(){ return true; });
      var iroot2 = document.querySelector('[data-skill-fx="aoe-impact"]');
      var icl2 = window.__fxClocks[0];
      out.whirlImpact = { found: !!iroot2, variant: iroot2 && iroot2.dataset.variant, pal: iroot2 && iroot2.dataset.palette, durAttr: iroot2 && Number(iroot2.dataset.dur), cut: iroot2 ? iroot2.querySelectorAll('.sx-whirl-impact-cut').length : 0, cut2: iroot2 ? iroot2.querySelectorAll('.sx-whirl-impact-cut2').length : 0, wave: iroot2 ? iroot2.querySelectorAll('.sx-whirl-impact-wave').length : 0 };
      if (iroot2 && icl2) {
        icl2.paint(0); out.whirlImpact.vis0 = countVisible(iroot2);
        icl2.paint(110); out.whirlImpact.visMid = countVisible(iroot2);
        out.whirlImpact.undef = (iroot2.innerHTML.match(/url\\(#undefined/g) || []).length;
        out.whirlImpact.nan = (iroot2.innerHTML.match(/NaN/g) || []).length;
        out.whirlImpact.ov = window.__fxTest.overlapsProtectedUI(iroot2);
        icl2.paint(icl2.duration - 8); out.whirlImpact.visEnd = countVisible(iroot2);
        icl2.finished = true; icl2.done(true);
        await wait(0);
        out.whirlImpact.cleaned = !document.querySelector('[data-skill-fx="aoe-impact"]');
        out.whirlImpact.resolved = await pi2;
      } else { try { icl2 && (icl2.finished = true, icl2.done(false)); } catch (e) {} }

      /* ---- 多段回响：storm-echo / whirl-echo ---- */
      window.__fxTest.resetClocks();
      var pe = S.playEcho({ name: '灰烬风暴' }, es);
      var eroot = document.querySelector('.sx-aoe-storm-echo');
      var ecl = window.__fxClocks[0];
      out.stormEcho = { found: !!eroot, cls: !!(eroot && eroot.classList.contains('skill-fx-echo')), variant: eroot && eroot.dataset.variant, dur: ecl && ecl.duration };
      if (eroot && ecl) {
        ecl.paint(70); out.stormEcho.vis = countVisible(eroot);
        out.stormEcho.undef = (eroot.innerHTML.match(/url\\(#undefined/g) || []).length;
        out.stormEcho.nan = (eroot.innerHTML.match(/NaN/g) || []).length;
        out.stormEcho.ov = window.__fxTest.overlapsProtectedUI(eroot);
        ecl.finished = true; ecl.done(true); await wait(0);
        out.stormEcho.cleaned = !document.querySelector('.sx-aoe-storm-echo');
        out.stormEcho.resolved = await pe;
      } else { try { ecl && (ecl.finished = true, ecl.done(false)); } catch (e) {} }

      window.__fxTest.resetClocks();
      var pe2 = S.playEcho({ name: '回旋斩' }, es);
      var eroot2 = document.querySelector('.sx-aoe-whirl-echo');
      var ecl2 = window.__fxClocks[0];
      out.whirlEcho = { found: !!eroot2, variant: eroot2 && eroot2.dataset.variant, dur: ecl2 && ecl2.duration };
      if (eroot2 && ecl2) {
        ecl2.paint(70); out.whirlEcho.vis = countVisible(eroot2);
        out.whirlEcho.undef = (eroot2.innerHTML.match(/url\\(#undefined/g) || []).length;
        out.whirlEcho.nan = (eroot2.innerHTML.match(/NaN/g) || []).length;
        out.whirlEcho.ov = window.__fxTest.overlapsProtectedUI(eroot2);
        ecl2.finished = true; ecl2.done(true); await wait(0);
        out.whirlEcho.cleaned = !document.querySelector('.sx-aoe-whirl-echo');
        out.whirlEcho.resolved = await pe2;
      } else { try { ecl2 && (ecl2.finished = true, ecl2.done(false)); } catch (e) {} }

      window.__fxTest.resetClocks();
      return out;
    })()`);
    const sA = aoeRes.storm || {}, wA = aoeRes.whirl || {}, sI = aoeRes.stormImpact || {}, wI = aoeRes.whirlImpact || {}, sE = aoeRes.stormEcho || {}, wE = aoeRes.whirlEcho || {};
    ok('灰烬风暴（storm）主时钟：双敌定位、蓄势首帧可见→压境→接触 resolve 进入 sweep、尾扫可见、无 undefined 渐变、自清理',
      aoeRes.enemyCount === 2 && sA.found && sA.enemyCount === 2 && sA.variant === 'storm' && sA.pal === 'ember' && sA.weight === 'heavy' && sA.card === '灰烬风暴' &&
      sA.mainDur === sA.contact && sA.windup === 150 && sA.arms === 3 && sA.waves === 4 && sA.vis0 >= 2 && sA.stageW === 'windup' && sA.stageC === 'contact' && sA.visC >= 4 &&
      sA.undef === 0 && sA.nan === 0 && Array.isArray(sA.ov) && sA.ov.length === 0 && sA.resolvedAttr === '1' && sA.stageAfter === 'sweep' && sA.visWake0 >= 2 && sA.visWake >= 2 && sA.cleaned === true && sA.resolved === true, sA);
    ok('回旋斩（whirl）主时钟：双敌定位、蓄势→环刃拉满（多段长弧 d）→接触 resolve 进入 sweep、尾扫可见、无 undefined 渐变、自清理',
      wA.found && wA.variant === 'whirl' && wA.pal === 'silver' && wA.weight === 'normal' && wA.card === '回旋斩' &&
      wA.mainDur === wA.contact && wA.windup === 125 && wA.rings === 4 && wA.vis0 >= 2 && wA.stageW === 'windup' && wA.stageC === 'contact' && wA.visC >= 3 && wA.longRings >= 2 &&
      wA.undef === 0 && wA.nan === 0 && Array.isArray(wA.ov) && wA.ov.length === 0 && wA.resolvedAttr === '1' && wA.stageAfter === 'sweep' && wA.visWake0 >= 2 && wA.visWake >= 2 && wA.cleaned === true && wA.resolved === true, wA);
    ok('灰烬风暴命中层（storm-impact）：火柱 3 道 + 爆燃图集 + 首帧即可见、中段爆发、不遮 UI、自清理',
      sI.found && sI.variant === 'storm-impact' && sI.pal === 'ember' && sI.atlas >= 1 && sI.pillars >= 3 && sI.pillarOk >= 3 && sI.vis0 >= 1 && sI.visMid >= 6 && sI.undef === 0 && sI.nan === 0 &&
      Array.isArray(sI.ov) && sI.ov.length === 0 && Array.isArray(sI.bodyOv) && sI.bodyOv.length === 0 && sI.cleaned === true && sI.resolved === true, sI);
    ok('回旋斩命中层（whirl-impact）：弧形切痕 + 第二/三刀 + 气环、首帧即可见、不遮 UI、自清理',
      wI.found && wI.variant === 'whirl-impact' && wI.pal === 'silver' && wI.cut >= 1 && wI.wave >= 1 && wI.vis0 >= 2 && wI.visMid >= 4 && wI.undef === 0 && wI.nan === 0 &&
      Array.isArray(wI.ov) && wI.ov.length === 0 && wI.cleaned === true && wI.resolved === true, wI);
    ok('多段回响（storm-echo / whirl-echo）：独立回响层可见、不遮 UI、自清理并 resolve',
      sE.found && sE.cls && sE.vis >= 3 && sE.undef === 0 && sE.nan === 0 && sE.ov.length === 0 && sE.cleaned && sE.resolved === true &&
      wE.found && wE.vis >= 3 && wE.undef === 0 && wE.nan === 0 && wE.ov.length === 0 && wE.cleaned && wE.resolved === true,
      { stormEcho: sE, whirlEcho: wE });
    ok('浏览器零运行时异常（第 3–4 节）', cdp.errors.length === 0, cdp.errors);

    /* ==================== 5. 真实 b.playCard：双敌 AOE 全流程 ==================== */
    const realPlay = async (cardId, enemyIds, seed) => evalJS(cdp, `(async function(){
      var b = window.__battle, wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
      window.__fxTest.restoreRealClock();
      await window.__fxTest.prepBattle(${JSON.stringify(enemyIds || ['hound'])}, ${seed});
      var esB = b.getBattleEnemies(); esB.forEach(function(e){ e.hp = 60; e.block = 0; });
      var hand = [{ uid: 'h0', id: 'heiyao' }, { uid: 'h1', id: 'shihuo_qiang' }, { uid: 'h2', id: ${JSON.stringify(cardId)} }, { uid: 'h3', id: 'yujin' }, { uid: 'h4', id: 'fenxin' }];
      var st0 = b.getState();
      b.setState({ hand: hand, energy: 9, turnNo: (st0.turnNo || 1) + 1, enemies: esB });
      b.setState({ player: Object.assign({}, b.getState().player, { hp: b.getState().player.maxHp - 30, block: 0 }) });
      var hp0 = b.getBattleEnemies().map(function(e){ return e.hp; });
      await wait(40);
      window.__fxTest.watchRoots();
      window.__playDone = false; window.__playErr = null;
      var block0 = b.getState().player.block || 0;
      b.playCard(2).then(function(){ window.__playDone = true; }, function(e){ window.__playErr = String(e && e.stack || e); window.__playDone = true; });
      for (var i = 0; i < 600 && !window.__playDone; i++) await wait(20);
      var rootAll = (window.__seenRoots || []).slice();
      var roots = Array.from(new Set(rootAll));
      var es1 = b.getBattleEnemies();
      /* 命中余波 / 多段回响 / ward 均为非阻塞播放：出牌收尾后等它们各自时钟结束并自清理（上限 4.4s） */
      var cleanupWait = 0;
      for (var k = 0; k < 220; k++) {
        if (document.querySelectorAll('#projectileFxSvg .skill-fx, [data-skill-fx$="-impact"], .slash-fx, .ring-fx').length === 0) break;
        cleanupWait += 20;
        await wait(20);
      }
      var leftovers = document.querySelectorAll('#projectileFxSvg .skill-fx, [data-skill-fx$="-impact"]').length;
      if (window.__rootObs) { window.__rootObs.disconnect(); window.__rootObs = null; }
      return { done: window.__playDone, err: window.__playErr, roots: roots, rootAll: rootAll, hp0: hp0, hp1: es1.map(function(e){ return e.hp; }), block0: block0, block1: b.getState().player.block || 0, hpP: b.getState().player.hp, handLen: b.getState().hand.length, cleanupWait: cleanupWait, leftovers: leftovers };
    })()`);

    const realHuijin = await realPlay('huijin', ['hound', 'hound'], 7101);
    ok('真实出牌·灰烬风暴：双敌各吃 2 段共 8 伤、多段回响登场、AOE 与命中层各 2 次、自清理零残留、零异常',
      realHuijin.done && !realHuijin.err && realHuijin.roots.includes('aoe:storm') && realHuijin.rootAll.filter((r) => r === 'impact:storm-impact').length >= 2 &&
      realHuijin.roots.includes('echo:storm-echo') && realHuijin.hp0.every((h, i) => h - realHuijin.hp1[i] >= 8) && realHuijin.leftovers === 0, realHuijin);

    const realHuixuan = await realPlay('huixuan', ['hound', 'hound'], 7102);
    ok('真实出牌·回旋斩：双敌各吃 5 伤、AOE 1 次 + 命中层 2 次、自清理零残留、零异常',
      realHuixuan.done && !realHuixuan.err && realHuixuan.roots.includes('aoe:whirl') && realHuixuan.rootAll.filter((r) => r === 'impact:whirl-impact').length >= 2 &&
      realHuixuan.hp0.every((h, i) => h - realHuixuan.hp1[i] >= 5) && realHuixuan.leftovers === 0, realHuixuan);

    const wardRealSpecs = [
      { id: 'tieyi', variant: 'ironoath', minBlock: 6 },
      { id: 'jingwang', variant: 'bramblecourt', minBlock: 8 },
      { id: 'nichaobu', variant: 'tidestep', minBlock: 4 },
      { id: 'shiyue_huixiang', variant: 'oathecho', minBlock: 4 }
    ];
    for (let wi = 0; wi < wardRealSpecs.length; wi++) {
      const ws = wardRealSpecs[wi];
      const rr = await realPlay(ws.id, ['hound'], 7110 + wi);
      ok(`真实出牌·${ws.id}（${ws.variant}）：真实流程触发新 ward（${ws.variant}）并加盾 ≥${ws.minBlock}、自清理零残留、零异常`,
        rr.done && !rr.err && rr.roots.includes('ward:' + ws.variant) && rr.block1 - rr.block0 >= ws.minBlock && rr.leftovers === 0 && rr.block1 >= ws.minBlock, rr);
    }
    ok('浏览器零运行时异常（第 5 节真实出牌）', cdp.errors.length === 0, cdp.errors);

    /* ==================== 6. 动画档位：lite 可用 / off 不触发；黑曜壁垒样板回归 ==================== */
    const animRes = await evalJS(cdp, `(async function(){
      var S = window.SkillFX, wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
      var b = window.__battle, pEl = document.getElementById('playerActor'), out = {};
      window.__fxTest.resetClocks();
      await window.__fxTest.prepBattle(['hound'], 7201);
      b.setAnim('lite');
      window.__fxTest.resetClocks();
      var pL = S.playWard({ name: '铁誓' }, pEl);
      var clL = window.__fxClocks[0];
      var rL = document.querySelector('#projectileFxSvg .sx-ward-ironoath');
      out.lite = { root: !!rL, clock: clL && clL.duration, durAttr: rL && Number(rL.dataset.dur) };
      if (clL) { clL.finished = true; clL.done(true); await wait(0); }
      out.lite.cleaned = !document.querySelector('#projectileFxSvg .sx-ward-ironoath');
      out.lite.resolved = await pL;
      window.__fxTest.resetClocks();
      var pL2 = S.playAoe({ name: '回旋斩' }, pEl, [document.querySelector('#stage .actor.enemy')]);
      var rL2 = document.querySelector('#projectileFxSvg .sx-aoe-whirl');
      out.lite.aoeRoot = !!rL2;
      for (var pass = 0; pass < 6; pass++) { (window.__fxClocks || []).forEach(function(c){ if (!c.finished) { c.finished = true; try { c.done(true); } catch(e){} } }); await wait(0); }
      await pL2;
      window.__fxTest.resetClocks();
      b.setAnim('off');
      var pO = S.playWard({ name: '铁誓' }, pEl);
      var pO2 = S.playAoe({ name: '回旋斩' }, pEl, []);
      var vO = await pO, vO2 = await pO2;
      out.off = { ward: vO, aoeEmpty: vO2, rootW: !!document.querySelector('#projectileFxSvg .sx-ward'), rootA: !!document.querySelector('#projectileFxSvg .sx-aoe'), clocks: (window.__fxClocks || []).filter(function(c){ return !c.finished; }).length };
      b.setAnim('full');
      return out;
    })()`);
    ok('动画档位：lite 下新 ward/AOE 仍完整走时钟并自清理；off 下不创建任何根节点',
      animRes.lite.root && animRes.lite.clock === 760 && animRes.lite.durAttr === 760 && animRes.lite.cleaned && animRes.lite.resolved === true &&
      animRes.lite.aoeRoot && animRes.off.ward === false && animRes.off.aoeEmpty === false && animRes.off.rootW === false && animRes.off.rootA === false && animRes.off.clocks === 0, animRes);

    const heiyaoRes = await evalJS(cdp, `(async function(){
      var S = window.SkillFX, wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
      var b = window.__battle, pEl = document.getElementById('playerActor');
      await window.__fxTest.prepBattle(['hound'], 7202);
      window.__fxTest.resetClocks();
      var p = S.playWard({ id: 'heiyao' }, pEl);
      var root = document.querySelector('#projectileFxSvg .skill-fx-ward');
      var cl = window.__fxClocks[window.__fxClocks.length - 1];
      var out = { found: !!root, variant: root && root.dataset.variant, plates: root ? root.querySelectorAll('.sx-ward-plate').length : 0, pal: root && root.dataset.palette };
      if (root && cl) {
        cl.paint(60); out.stage60 = root.dataset.stage;
        cl.paint(300); out.stage300 = root.dataset.stage;
        out.vis300 = Array.from(root.querySelectorAll('.sx-ward-plate')).filter(function(n){ var o = 1, x = n; while (x && x.nodeType === 1) { if (x.hasAttribute && x.hasAttribute('opacity')) o *= Number(x.getAttribute('opacity')); x = x.parentNode; } return o > 0.5; }).length;
        out.undef = (root.innerHTML.match(/url\\(#undefined/g) || []).length;
        out.dur = cl.duration;
        cl.finished = true; cl.done(true); await wait(0);
        out.cleaned = !document.querySelector('#projectileFxSvg .skill-fx-ward');
      }
      return out;
    })()`);
    ok('黑曜壁垒样板回归：仍走 obsidian 构造（variant=stone / 7 片盾板 / 225ms 后 formed / 自清理）',
      heiyaoRes.found && heiyaoRes.variant === 'stone' && heiyaoRes.plates === 7 && heiyaoRes.vis300 === 7 && heiyaoRes.undef === 0 && heiyaoRes.cleaned === true, heiyaoRes);

    /* ==================== 7. --shots：B01–B14 四联分镜 + 命中主预览 ==================== */
    if (WANT_SHOTS) {
      const shotWard = async (code, sp) => {
        const stage = await evalJS(cdp, `(async function(){
          var b = window.__battle, wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
          window.__fxTest.resetClocks();
          await window.__fxTest.prepBattle(['hound'], 8300 + ${Number(code.slice(1))});
          window.__fxTest.resetClocks();
          var esB = b.getBattleEnemies(); esB[0].hp = 60; esB[0].block = 0;
          var hand = [{ uid: 'h0', id: 'heiyao' }, { uid: 'h1', id: 'shihuo_qiang' }, { uid: 'h2', id: ${JSON.stringify(sp.key)} }, { uid: 'h3', id: 'yujin' }, { uid: 'h4', id: 'fenxin' }];
          var st0 = b.getState();
          b.setState({ hand: hand, energy: 9, turnNo: (st0.turnNo || 1) + 1, enemies: esB });
          b.setState({ player: Object.assign({}, b.getState().player, { hp: b.getState().player.maxHp - 24, block: 0 }) });
          await wait(40);
          document.querySelectorAll('.float-text, .ftext, #stage [class*="float"], .card-ghost').forEach(function(n){ n.remove(); });
          window.__fxTest.parkActorAnims(document.getElementById('playerActor'), 0, true);
          window.__fxTest.cleanShotStage();
          window.__playDone = false;
          b.playCard(2).then(function(){ window.__playDone = true; }, function(){ window.__playDone = true; });
          for (var i = 0; i < 220 && (!window.__fxClocks.length || !document.querySelector('.sx-ward-${sp.variant}')); i++) await wait(8);
          var r = document.querySelector('.sx-ward-${sp.variant}');
          return { ok: !!r, dur: r ? Number(r.dataset.dur) : ${sp.dur} };
        })()`);
        const dir = path.join(WORK_DIR, sp.key);
        fs.mkdirSync(dir, { recursive: true });
        for (let fi = 0; fi < 4; fi++) {
          await evalJS(cdp, `(function(){
            window.__sMain = window.__sMain || window.__fxClocks[0];
            window.__sMain.paint(${sp.ages[fi]});
            window.__fxTest.parkActorAnims(document.getElementById('playerActor'), 0, true);
            document.querySelectorAll('#stage .actor.enemy').forEach(function(el){ window.__fxTest.parkActorAnims(el, 60, true); });
            ${SHOT_CLEAN}
          })()`);
          await shotTo(cdp, path.join(dir, 'frame_' + fi + '.png'));
        }
        await evalJS(cdp, `(async function(){
          for (var t = 0; t < 90; t++) {
            window.__fxTest.cleanAllClocks();
            if (window.__playDone) break;
            await new Promise(function(r){ setTimeout(r, 25); });
          }
          document.querySelectorAll('#projectileFxSvg .skill-fx, [data-skill-fx$="-impact"]').forEach(function(n){ n.remove(); });
          window.__sMain = null;
          return true;
        })()`);
        fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({
          title: `批次 B · ${code} ${sp.name}（${sp.tag}）— 黑曜熔铸 · 体积流体`,
          subtitles: sp.subs,
          note: 'v3.5 技能特效重制 · 批次 B 防护族（实机 2048×1152 原帧直出）'
        }, null, 2), 'utf8');
        const boardOut = path.join(BOARD_DIR, `${code}_${sp.name}_四联分镜.png`);
        execFileSync('python', [path.join(ROOT, 'scripts', 'make-storyboard.py'), '--dir', dir, '--out', boardOut], { stdio: 'pipe' });
        const mainOut = path.join(PREVIEW_ROOT, `${code}_${sp.name}_命中.png`);
        fs.copyFileSync(path.join(dir, 'frame_2.png'), mainOut);
        ok(`批次 B 实拍输出 ${code} ${sp.name}（四联分镜 + 命中主预览）`, stage.ok && fs.existsSync(boardOut) && fs.existsSync(mainOut) && fs.statSync(boardOut).size > 30000 && fs.statSync(mainOut).size > 30000, stage);
      };

      const shotAoe = async (code, spec) => {
        const stage = await evalJS(cdp, `(async function(){
          var b = window.__battle, wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
          var variant = ${JSON.stringify(spec.variant)}, rootSel = variant === 'storm' ? '.sx-aoe-storm' : '.sx-aoe-whirl';
          window.__fxTest.resetClocks();
          await window.__fxTest.prepBattle(['hound', 'hound'], 8400 + ${Number(code.slice(1))});
          window.__fxTest.resetClocks();
          var hand = [{ uid: 'h0', id: 'heiyao' }, { uid: 'h1', id: 'shihuo_qiang' }, { uid: 'h2', id: ${JSON.stringify(spec.key)} }, { uid: 'h3', id: 'yujin' }, { uid: 'h4', id: 'fenxin' }];
          var esB = b.getBattleEnemies(); esB.forEach(function(e){ e.hp = 70; e.block = 0; });
          var st0 = b.getState();
          b.setState({ hand: hand, energy: 9, turnNo: (st0.turnNo || 1) + 1, enemies: esB });
          b.setState({ player: Object.assign({}, b.getState().player, { hp: b.getState().player.maxHp - 24, block: 0 }) });
          await wait(40);
          document.querySelectorAll('.float-text, .ftext, #stage [class*="float"], .card-ghost').forEach(function(n){ n.remove(); });
          window.__fxTest.parkActorAnims(document.getElementById('playerActor'), 0, true);
          window.__fxTest.cleanShotStage();
          window.__shotHp0 = esB.length * 70;
          window.__playDone = false;
          b.playCard(2).then(function(){ window.__playDone = true; }, function(){ window.__playDone = true; });
          for (var i = 0; i < 260 && (!window.__fxClocks.length || !document.querySelector(rootSel)); i++) await wait(8);
          var r = document.querySelector(rootSel);
          window.__sMain = window.__fxClocks[0];
          return { ok: !!r, windup: r ? Number(r.dataset.windup) : 150, contact: r ? Number(r.dataset.contact) : 310, dur: r ? Number(r.dataset.dur) : 700, mainDur: window.__sMain && window.__sMain.duration };
        })()`);
        const dir = path.join(WORK_DIR, spec.key);
        fs.mkdirSync(dir, { recursive: true });
        const f0 = spec.variant === 'storm' ? Math.round(stage.windup - 42) : Math.round(stage.windup * 0.55);
        const f1 = Math.round(stage.contact - (spec.variant === 'storm' ? 14 : 10));
        await evalJS(cdp, `(function(){
          window.__sMain.paint(${Math.max(10, f0)});
          window.__fxTest.parkActorAnims(document.getElementById('playerActor'), 0, true);
          document.querySelectorAll('#stage .actor.enemy').forEach(function(el){ window.__fxTest.parkActorAnims(el, 60, true); });
          ${SHOT_CLEAN}
        })()`);
        await shotTo(cdp, path.join(dir, 'frame_0.png'));
        await evalJS(cdp, `(function(){
          window.__sMain.paint(${f1});
          window.__fxTest.parkActorAnims(document.getElementById('playerActor'), 0, true);
          document.querySelectorAll('#stage .actor.enemy').forEach(function(el){ window.__fxTest.parkActorAnims(el, 60, true); });
          ${SHOT_CLEAN}
        })()`);
        await shotTo(cdp, path.join(dir, 'frame_1.png'));

        const gotHit = await evalJS(cdp, `(async function(){
          var wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
          var main = window.__sMain, wakeDur = ${stage.dur} - ${stage.contact};
          main.finished = true; main.done(true);
          await wait(0);
          window.__sWake = window.__fxClocks.find(function(c){ return c !== main && c.duration === wakeDur && !c.finished; }) || null;
          var echoSel = ${spec.variant === 'storm' ? "'.sx-aoe-storm-echo'" : "'.sx-aoe-whirl-echo'"};
          var mainSel = ${spec.variant === 'storm' ? "'.sx-aoe-storm'" : "'.sx-aoe-whirl'"};
          for (var i = 0; i < 280; i++) {
            var imps = document.querySelectorAll('.sx-aoe-impact');
            if (imps.length >= 2 && document.querySelector(echoSel) && window.__fxTest.liveSumHp() < window.__shotHp0) break;
            await wait(8);
          }
          window.__sWake && window.__sWake.paint(${spec.variant === 'storm' ? 115 : 90});
          (window.__fxClocks || []).forEach(function(c){ if (c !== main && c !== window.__sWake && !c.finished) c.paint(Math.min(${spec.variant === 'storm' ? 150 : 130}, c.duration - 6)); });
          document.querySelectorAll('#stage .actor.enemy').forEach(function(el){ window.__fxTest.parkActorAnims(el, 118, false); });
          window.__fxTest.parkActorAnims(document.getElementById('playerActor'), 0, true);
          window.__fxTest.parkFloats(60);
          ${SHOT_CLEAN}
          return { wakeOk: !!window.__sWake, impactN: document.querySelectorAll('.sx-aoe-impact').length, echoOk: !!document.querySelector(echoSel), rootStill: !!document.querySelector(mainSel), hpNow: window.__fxTest.liveSumHp() };
        })()`);
        await shotTo(cdp, path.join(dir, 'frame_2.png'));

        await evalJS(cdp, `(function(){
          window.__sWake && window.__sWake.paint(${spec.variant === 'storm' ? 430 : 300});
          (window.__fxClocks || []).forEach(function(c){ if (c !== window.__sMain && c !== window.__sWake && !c.finished) c.paint(Math.min(c.duration - 6, ${spec.variant === 'storm' ? 560 : 380})); });
          document.querySelectorAll('#stage .actor.enemy').forEach(function(el){ window.__fxTest.parkActorAnims(el, 320, true); });
          window.__fxTest.parkActorAnims(document.getElementById('playerActor'), 0, true);
          window.__fxTest.parkFloats(130);
          ${SHOT_CLEAN}
        })()`);
        await shotTo(cdp, path.join(dir, 'frame_3.png'));

        await evalJS(cdp, `(async function(){
          for (var t = 0; t < 90; t++) {
            window.__fxTest.cleanAllClocks();
            if (window.__playDone) break;
            await new Promise(function(r){ setTimeout(r, 25); });
          }
          document.querySelectorAll('#projectileFxSvg .skill-fx, [data-skill-fx$="-impact"]').forEach(function(n){ n.remove(); });
          window.__sMain = null; window.__sWake = null;
          return true;
        })()`);
        fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({
          title: `批次 B · ${code} ${spec.name}（${spec.tag}）— 黑曜熔铸 · 体积流体`,
          subtitles: spec.subs,
          note: 'v3.5 技能特效重制 · 批次 B AOE 族（实机 2048×1152 原帧直出，双敌 · 接触结算 + 第二段回响）'
        }, null, 2), 'utf8');
        const boardOut = path.join(BOARD_DIR, `${code}_${spec.name}_四联分镜.png`);
        execFileSync('python', [path.join(ROOT, 'scripts', 'make-storyboard.py'), '--dir', dir, '--out', boardOut], { stdio: 'pipe' });
        const mainOut = path.join(PREVIEW_ROOT, `${code}_${spec.name}_命中.png`);
        fs.copyFileSync(path.join(dir, 'frame_2.png'), mainOut);
        ok(`批次 B 实拍输出 ${code} ${spec.name}（四联分镜 + 命中主预览）`, stage.ok && gotHit.wakeOk && gotHit.impactN >= 2 && (spec.variant === 'storm' ? gotHit.echoOk : !gotHit.echoOk) && fs.existsSync(boardOut) && fs.existsSync(mainOut) && fs.statSync(boardOut).size > 30000 && fs.statSync(mainOut).size > 30000, { stage, gotHit });
      };

      const aoeSpecs = [
        { key: 'huijin', name: '灰烬风暴', variant: 'storm', tag: '双段火浪',
          subs: ['① 旋火蓄势：足下旋火符印与三条火臂聚势起旋 · 焰池初亮', '② 火浪压境：三道旋火臂甩成炽焰火浪横推双敌 · 焰尾铺满战场', '③ 爆燃命中：火柱冲破敌身 · 爆燃图集与火雨同帧倾落', '④ 余烬续燃：双敌残焰持续燃烧 · 火星余烬缓缓升腾'] },
        { key: 'huixuan', name: '回旋斩', variant: 'whirl', tag: '环刃回旋',
          subs: ['① 蓄势旋刃：银蓝旋刃贴身高速起旋 · 足下气环初成', '② 环斩横扫：斜置银蓝环刃旋斩展开 · 冰蓝刃芯斩向双敌', '③ 弧切命中：巨型弧斩切开敌身 · 次刀与气旋同帧爆开', '④ 旋息余波：银蓝气环外扩回卷 · 星屑缓缓飘散'] }
      ];
      for (let ai = 0; ai < aoeSpecs.length; ai++) {
        await shotAoe('B0' + (ai + 1), aoeSpecs[ai]);
      }
      for (let si = 0; si < B_WARD.length; si++) {
        await shotWard('B' + String(si + 3).padStart(2, '0'), B_WARD[si]);
      }
    }

    const failN = results.filter((r) => !r.pass).length;
    console.log(`\n批次 B E2E：${results.length - failN}/${results.length} PASS`);
    await cdp.close();
    process.exit(failN ? 1 : 0);
  } catch (err) {
    console.error('批次 B E2E 异常终止：', err && (err.stack || err.message) || err);
    try { await cdp.close(); } catch (e) {}
    process.exit(1);
  }
})();

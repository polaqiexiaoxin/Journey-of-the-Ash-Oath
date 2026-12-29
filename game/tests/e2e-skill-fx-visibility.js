'use strict';
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const URL_FILE = 'file:///' + encodeURI(path.join(ROOT, 'index.html').replace(/\\/g, '/'));
const PREVIEW_ROOT = path.resolve(ROOT, '..', '预览图', 'v3.5预览图');
const BOARD_DIR = path.join(PREVIEW_ROOT, '分镜');
const WORK_DIR = path.join(os.tmpdir(), 'skillfx-bC-review');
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


const SHOT_CLEAN = `
  window.__fxTest.killScreenShake();
  window.__fxTest.cleanShotStage();
  document.querySelectorAll('#handArea > *').forEach(function(k){ if (Number(getComputedStyle(k).opacity || 1) < 0.92) k.style.setProperty('visibility', 'hidden', 'important'); });
  document.querySelectorAll('.card-ghost').forEach(function(n){ n.remove(); });
  document.querySelectorAll('.float, .float-text, .ftext').forEach(function(n){ n.remove(); });
`;

const C12 = [
  { code: 'C01', key: 'xinghong', name: '猩红契约', sel: '.sx-buff-pact' },
  { code: 'C02', key: 'xueyue', name: '血月契约', sel: '.sx-buff-bloodmoon' },
  { code: 'C03', key: 'xushi', name: '蓄势待发', sel: '.sx-buff-drawnstring' },
  { code: 'C04', key: 'chudun', name: '蓄能壁垒', sel: '.sx-buff-capwall' },
  { code: 'C05', key: 'lingquan', name: '灵泉涌动', sel: '.sx-buff-spring' },
  { code: 'C06', key: 'linghun', name: '灵魂汲取', sel: '.sx-buff-lantern' },
  { code: 'C07', key: 'ranhun', name: '燃魂', sel: '.sx-buff-lotus' },
  { code: 'C08', key: 'eyun', name: '厄运印记', sel: '.sx-hex-doomrift' },
  { code: 'C09', key: 'huixiang', name: '余烬回响', sel: '.sx-hex-echoring' },
  { code: 'C10', key: 'shahen', name: '灼痕刻印', sel: '.sx-hex-slagmark' },
  { code: 'C11', key: 'chaoxia_diyu', name: '潮下低语', sel: '.sx-hex-tidefork' },
  { code: 'C12', key: 'huijin_xiji', name: '灰烬献祭', sel: '.sx-ritual-bloodchalice' }
];

(async function main() {
  const browser = findBrowser();
  if (!browser) { console.error('未找到 Chrome/Edge'); process.exit(2); }
  const cdp = await launch(browser);
  let failed = 0;
  function ok(name, cond, detail) {
    if (!cond) failed++;
    console.log((cond ? '  PASS ' : '  FAIL ') + name + (cond ? '' : '  ' + JSON.stringify(detail)));
  }

  try {
    await resetPage(cdp, 2048, 1152);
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
              if (nodeCoversRect(nd, ur)) { var nb = nd.getBoundingClientRect(); window.__lastHitNode = nd.tagName.toLowerCase() + '.' + (nd.getAttribute('class') || '') + '[' + Math.round(nb.left) + ',' + Math.round(nb.top) + '-' + Math.round(nb.right) + ',' + Math.round(nb.bottom) + ']'; return true; }
            }
            return false;
          }
          ['.hpbar', '#intentBadge', '.enemy-intent', '.pintent', '#energyOrb', '.energy'].forEach(function(s){
            document.querySelectorAll(s).forEach(function(n){
              var cs = getComputedStyle(n);
              if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity || 1) < 0.05) return;
              var nr = n.getBoundingClientRect();
              if (nr.width > 0 && nr.height > 0 && window.__fxTest.overlap(r, nr) && elHitsRect(nr)) hits.push(s + '@' + window.__lastHitNode);
            });
          });
          document.querySelectorAll('#handArea > *').forEach(function(n){
            var cs = getComputedStyle(n);
            if (cs.display === 'none' || cs.visibility === 'hidden') return;
            var nr = n.getBoundingClientRect();
            if (nr.width > 0 && nr.height > 0 && window.__fxTest.overlap(r, nr) && elHitsRect(nr)) hits.push('hand[' + Math.round(nr.left) + ',' + Math.round(nr.top) + '-' + Math.round(nr.right) + ',' + Math.round(nr.bottom) + ']@' + window.__lastHitNode);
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
    await evalJS(cdp, 'window.__fxTest.restoreRealClock(); true');

    // 安装真实时钟下的生命周期观察器（不拦截 paint，不改任何时钟行为）
    await evalJS(cdp, `(function(){
      window.__lifeLog = [];
      window.__lifeWatchers = new Map();
      function effOp(x){ var o = 1; while (x && x.nodeType === 1) { if (x.hasAttribute && x.hasAttribute('opacity')) o *= Number(x.getAttribute('opacity')); var cs = getComputedStyle(x); if (cs.opacity) o *= Number(cs.opacity); x = x.parentNode; } return o; }
      function countVis(el){
        if (!el || !el.querySelectorAll) return 0;
        var ns = el.querySelectorAll('path, polygon, circle, ellipse, rect, image'), n = 0;
        for (var i = 0; i < ns.length; i++) {
          var x = ns[i]; if (x.closest && x.closest('defs')) continue;
          var b = x.getBoundingClientRect();
          if (b.width > 0 && b.height > 0 && effOp(x) > 0.1) n++;
        }
        return n;
      }
      function registerNode(n){
        if (!n || n.nodeType !== 1 || !n.classList) return;
        var isFx = n.getAttribute('data-skill-fx') || n.classList.contains('skill-fx') || n.classList.contains('fireball-flight-layer') || n.classList.contains('fireball-fx') || /sx-|skill-fx-/.test(n.getAttribute('class') || '');
        if (!isFx || n.closest('defs')) return;
        // 只记录顶层特效根，忽略嵌套子容器
        if (n.parentElement && n.parentElement.closest && n.parentElement.closest('[data-skill-fx], .skill-fx, [class*="sx-"]')) return;
        if (window.__lifeWatchers.has(n)) return;
        var rec = { cls: (n.getAttribute('class') || '').slice(0, 90), card: n.getAttribute('data-card') || '', born: performance.now(), dataDur: Number(n.getAttribute('data-dur') || 0), lastAlive: performance.now(), removedAt: 0, stages: [], maxVis: 0, aliveNow: true };
        window.__lifeWatchers.set(n, rec);
        window.__lifeLog.push(rec);
      }
      if (window.__lifeObs) window.__lifeObs.disconnect();
      window.__lifeObs = new MutationObserver(function(muts){
        muts.forEach(function(m){ Array.prototype.forEach.call(m.addedNodes || [], function(n){
          registerNode(n);
          if (n && n.nodeType === 1 && n.querySelectorAll) n.querySelectorAll('[data-skill-fx], .skill-fx, [class*="sx-"]').forEach(registerNode);
        }); });
      });
      window.__lifeObs.observe(document.body, { childList: true, subtree: true });
      // 兜底：已被创建但尚未被观察器捕获的现有根也登记
      document.querySelectorAll('#projectileFxSvg [data-skill-fx], #projectileFxSvg [class*="sx-"], #projectileFxSvg .skill-fx').forEach(registerNode);
      if (window.__lifeTimer) clearInterval(window.__lifeTimer);
      window.__lifeTimer = setInterval(function(){
        window.__lifeWatchers.forEach(function(rec, el){
          if (!document.documentElement.contains(el)) {
            if (rec.aliveNow) { rec.aliveNow = false; rec.removedAt = performance.now(); rec.livedMs = rec.removedAt - rec.born; }
            return;
          }
          rec.lastAlive = performance.now();
          var st = el.getAttribute('data-stage');
          if (st && rec.stages.indexOf(st) < 0) rec.stages.push(st);
          var v = countVis(el);
          if (v > rec.maxVis) rec.maxVis = v;
        });
      }, 14);
      window.__resetLifeLog = function(){
        window.__lifeLog = [];
        window.__lifeWatchers = new Map();
      };
      window.__snapshotLife = function(sel){
        var now = performance.now();
        return window.__lifeLog.filter(function(r){ return !sel || r.cls.indexOf(sel.replace(/^\\./, '')) >= 0; }).map(function(r){
          var lived = r.aliveNow ? (now - r.born) : (r.removedAt - r.born);
          return { cls: r.cls, card: r.card, dataDur: r.dataDur, livedMs: Math.round(lived), aliveNow: r.aliveNow, stages: r.stages, maxVis: r.maxVis };
        });
      };
      return true;
    })()`);

    async function prepReal(key, extraFillIds, foeIds) {
      return evalJS(cdp, '(async function(cfg){' +
        'var b = window.__battle, T = window.__fxTest, wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };' +
        'T.restoreRealClock();' +
        'await T.prepBattle(cfg.foeIds || ["hound"], 9600);' +
        'T.restoreRealClock();' +
        'await wait(60);' +
        'var es = b.getBattleEnemies(); es.forEach(function(e){ e.hp = 150; e.maxHp = 150; e.block = 0; });' +
        'var hand = [{uid:"f0",id:' + JSON.stringify('heiyao') + '},{uid:"f1",id:' + JSON.stringify('shihuo_qiang') + '},{uid:"f2",id:cfg.key},{uid:"f3",id:"heiyao"},{uid:"f4",id:"fenxin"}];' +
        'b.setState({ hand: hand, energy: 12, turnNo: b.getState().turnNo });' +
        'b.setState({ player: Object.assign({}, b.getState().player, { hp: b.getState().player.maxHp - 20, block: 0, emberShield: 0 }) });' +
        'await wait(80);' +
        'window.__resetLifeLog();' +
        'window.__cdpMarkOk = true;' +
        'return { handIds: b.getState().hand.map(function(c){ return c.id; }) };' +
        '})(' + JSON.stringify({ key, foeIds }) + ')');
    }

    console.log('=== 1. 批次 C 12 张：真实 rAF 时钟完整生命周期（不提前夭折、四段全经历、自清理） ===');
    for (const item of C12) {
      const cdpBefore = cdp.errors.length;
      await prepReal(item.key, null, item.key === 'chaoxia_diyu' ? ['hound', 'hound'] : ['hound']);
      const r = await evalJS(cdp, '(async function(cfg){' +
        'var b = window.__battle, wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };' +
        'var idx = b.getState().hand.findIndex(function(c){ return c.id === cfg.key; });' +
        'var done = false, err = null, ret = null, everSeen = false;' +
        'b.playCard(idx).then(function(v){ done = true; ret = v; }, function(e){ done = true; err = String(e && e.stack || e); });' +
        'for (var t = 0; t < 260; t++) {' +
        '  await wait(20);' +
        '  if (document.querySelector(cfg.sel)) everSeen = true;' +
        '  if (everSeen && !document.querySelector(cfg.sel)) break;' +
        '}' +
        'for (var i = 0; i < 150 && !done; i++) await wait(20);' +
        'await wait(60);' +
        'var logs = window.__snapshotLife(cfg.sel);' +
        'var stillInDom = document.querySelectorAll(cfg.sel).length;' +
        'return { done: done, err: err, ret: ret, everSeen: everSeen, logs: logs, stillInDom: stillInDom };' +
        '})(' + JSON.stringify(item) + ')');

      const best = r.logs.slice().sort((a, b) => b.maxVis - a.maxVis)[0] || null;
      const lifeOk = best && !best.aliveNow && best.livedMs >= (best.dataDur - 170);
      const stagesSet = best ? best.stages : [];
      const fourOk = ['gather', 'form', 'surge', 'dissolve'].every(s => stagesSet.indexOf(s) >= 0);
      const cleanOk = r.stillInDom === 0;
      const cdpNew = cdp.errors.slice(cdpBefore);
      ok(`${item.code} ${item.name}：特效根出现且真实播放完整生命周期（寿命 ${best ? best.livedMs : 0}ms / data-dur ${best ? best.dataDur : 0}ms）`,
        !!(r.done && !r.err && best && lifeOk), { rDone: r.done, err: r.err, best, logsCount: r.logs.length });
      ok(`${item.code} ${item.name}：四段真实经历（${stagesSet.join('→')}）、峰值可见图形 ${best ? best.maxVis : 0}、自然结束零残留`,
        !!(fourOk && best && best.maxVis >= 30 && cleanOk && cdpNew.length === 0),
        { stages: stagesSet, maxVis: best && best.maxVis, stillInDom: r.stillInDom, cdpNew });
    }

    console.log('=== 2. 超预算回归：真实依次出满 3 张后第 4 张触发超预算，各主特效照样完整播放 ===');
    const burstCases = [
      { key: 'xinghong', sel: 'sx-buff-pact', name: 'C批猩红契约' },
      { key: 'zhanhun', sel: 'slash', name: '斩击斩魂' },
      { key: 'heiyao', sel: 'ward', name: '防护黑曜壁垒' },
      { key: 'yujin', sel: 'fireball', name: '余烬飞弹' }
    ];
    for (const bc of burstCases) {
      const missile = bc.sel === 'fireball';
      const r = await evalJS(cdp, '(async function(bc){' +
        'var b = window.__battle, T = window.__fxTest, wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };' +
        'T.restoreRealClock();' +
        'await T.prepBattle(["hound"], 9777);' +
        'T.restoreRealClock();' +
        'await wait(60);' +
        'var es = b.getBattleEnemies(); es.forEach(function(e){ e.hp = 400; e.maxHp = 400; e.block = 0; });' +
        'var hand = [{uid:"p0",id:"heiyao"},{uid:"p1",id:"heiyao"},{uid:"p2",id:"heiyao"},{uid:"p3",id:bc.key},{uid:"p4",id:bc.key},{uid:"p5",id:"heiyao"}];' +
        'b.setState({ hand: hand, energy: 12 });' +
        'if (bc.sel === "fireball") await Promise.all(Object.values(emberMissileAtlases).map(function(atlas){ return atlas.decoded; }));' +
        'await wait(80);' +
        'var playedFill = 0;' +
        'for (var k = 0; k < 3; k++) {' +
        '  var iFill = b.getState().hand.findIndex(function(c){ return c.id === "heiyao"; });' +
        '  var okFill = await b.playCard(iFill);' +
        '  if (okFill) playedFill++;' +
        '}' +
        'var overBefore4 = !!(window.V24 && window.V24.isCardBurstOverBudget && window.V24.isCardBurstOverBudget());' +
        'window.__resetLifeLog();' +
        'var idx4 = b.getState().hand.findIndex(function(c){ return c.id === bc.key; });' +
        'var done4 = false, err4 = null;' +
        'var missileFrames = new Map();' +
        'var missileSelector = ".ember-missile-stage:not(.ember-missile-impact-glow)";' +
        'b.playCard(idx4).then(function(){ done4 = true; }, function(e){ done4 = true; err4 = String(e && e.stack || e); });' +
        'await wait(35);' +
        'var overDuring4 = !!(window.V24 && window.V24.isCardBurstOverBudget && window.V24.isCardBurstOverBudget());' +
        'for (var t = 0; t < 220; t++) {' +
        '  await wait(20);' +
        '  document.querySelectorAll(missileSelector + "[data-mode=atlas]").forEach(function(el){' +
        '    var sprite = el.firstElementChild;' +
        '    var bounds = sprite.getBoundingClientRect();' +
        '    if (bounds.width <= 0 || bounds.height <= 0 || Number(getComputedStyle(el).opacity) <= .1) return;' +
        '    if (!missileFrames.has(el.dataset.stage)) missileFrames.set(el.dataset.stage, new Set());' +
        '    missileFrames.get(el.dataset.stage).add(el.dataset.frame);' +
        '  });' +
        '  if (t > 10 && document.querySelectorAll("[class*=\\"sx-\\"], .fireball-flight-layer, .fireball-impact").length === 0 && done4) break;' +
        '}' +
        'await wait(260);' +
        'var logsAll = window.__snapshotLife("");' +
        'var matched = logsAll.filter(function(x){ return bc.sel === "slash" || bc.sel === "ward" ? (x.maxVis >= 12 && x.livedMs >= 220) : (x.cls.indexOf(bc.sel) >= 0); });' +
        'var maxLifeVis = logsAll.reduce(function(m, x){ return Math.max(m, x.maxVis); }, 0);' +
        'var atlasStages = Array.from(missileFrames, function(entry){ return {stage: entry[0], frames: entry[1].size}; });' +
        'var missileClean = !document.querySelector(".fireball-flight-layer, .fireball-impact, " + missileSelector);' +
        'return { playedFill: playedFill, overBefore4: overBefore4, overDuring4: overDuring4, done4: done4, err4: err4, logCount: logsAll.length, matchedCount: matched.length, maxLifeVis: maxLifeVis, atlasStages: atlasStages, missileClean: missileClean, topClasses: logsAll.slice(0, 8).map(function(x){ return x.cls + ":" + x.livedMs; }) };' +
        '})(' + JSON.stringify(bc) + ')');
      const missileVisible = r.atlasStages.map(s => s.stage).join(',') === 'charge,projectile,impact,residual' &&
        r.atlasStages.every(s => s.frames >= 2) && r.missileClean;
      const detail = missile
        ? r.atlasStages.map(s => s.stage + '=' + s.frames).join('→') + '，结束清理=' + r.missileClean
        : '可见特效根 ' + r.matchedCount + ' 个，峰值可见图形 ' + r.maxLifeVis;
      ok('超预算第 4 张【' + bc.name + '】不被预算吞特效（overBudget=' + r.overDuring4 + '，' + detail + '）',
        r.playedFill === 3 && !r.overBefore4 && r.overDuring4 && r.done4 && !r.err4 &&
        (missile ? missileVisible : r.matchedCount >= 1 || r.maxLifeVis >= 25), r);
    }

    const skipScene = await evalJS(cdp, '(async function(){' +
      'var b = window.__battle, T = window.__fxTest, wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };' +
      'T.restoreRealClock(); await T.prepBattle(["hound"], 9823); T.restoreRealClock(); await wait(60);' +
      'var es = b.getBattleEnemies(); es.forEach(function(e){ e.hp = 400; e.maxHp = 400; });' +
      'b.setState({ hand: [{uid:"s0",id:"heiyao"},{uid:"s1",id:"xinghong"},{uid:"s2",id:"xinghong"}], energy: 12 });' +
      'await wait(80);' +
      // 第一张：播放中途真实调用 V24.skipResolve()，当前牌特效应在 260ms 内主动收束清场、不赖屏，力量数值已生效
      'window.__resetLifeLog();' +
      'b.playCard(1).catch(function(){});' +
      'await wait(55);' +
      'var skipRet = window.V24.skipResolve();' +
      'await wait(320);' +
      'var firstLeftAfterSkip = document.querySelectorAll(".sx-buff-pact").length;' +
      'var strAfterFirst = b.getState().player.status.strength;' +
      // 等第一张 playCard 结算彻底完成再打下一张
      'await wait(420);' +
      // 紧接着打第二张（cardPlayed 已自动复位 resolveSkipped）：新牌主特效必须完整播放全生命周期
      'window.__resetLifeLog();' +
      'var idxNext = b.getState().hand.findIndex(function(c){ return c.id === "xinghong"; });' +
      'var doneNext = false, errNext = null;' +
      'b.playCard(idxNext).then(function(){ doneNext = true; }, function(e){ doneNext = true; errNext = String(e); });' +
      'var everSeenNext = false;' +
      'for (var t = 0; t < 220; t++) {' +
      '  await wait(20);' +
      '  if (document.querySelector(".sx-buff-pact")) everSeenNext = true;' +
      '  if (everSeenNext && !document.querySelector(".sx-buff-pact")) break;' +
      '}' +
      'for (var i = 0; i < 100 && !doneNext; i++) await wait(20);' +
      'var nextLogs = window.__snapshotLife("sx-buff-pact");' +
      'var bestNext = nextLogs.slice().sort(function(a, b){ return b.maxVis - a.maxVis; })[0] || null;' +
      'var skipAfterNext = !!(window.V24 && window.V24.isResolveSkipped && window.V24.isResolveSkipped());' +
      'return { skipRet: skipRet, firstLeftAfterSkip: firstLeftAfterSkip, strAfterFirst: strAfterFirst, nextDone: doneNext, nextErr: errNext, everSeenNext: everSeenNext, bestNext: bestNext, nextLeftDom: document.querySelectorAll(".sx-buff-pact").length, skipAfterNext: skipAfterNext };' +
      '})()');
    ok('玩家主动 V24.skipResolve() 时当前牌特效 320ms 内主动收束不赖屏（收束=' + (skipScene.firstLeftAfterSkip === 0) + '）',
      skipScene.skipRet === true && skipScene.firstLeftAfterSkip === 0 && skipScene.strAfterFirst >= 2, skipScene);
    ok('跳过之后紧接着打出下一张牌：resolveSkipped 已自动复位，新牌主特效完整播放四段并自清理（寿命 ' + (skipScene.bestNext ? skipScene.bestNext.livedMs : 0) + 'ms）',
      !!(skipScene.nextDone && !skipScene.nextErr && skipScene.everSeenNext && skipScene.bestNext && !skipScene.bestNext.skipAfterNext &&
        skipScene.bestNext.livedMs >= skipScene.bestNext.dataDur - 170 && skipScene.bestNext.maxVis >= 30 && skipScene.nextLeftDom === 0 &&
        !skipScene.skipAfterNext), skipScene);

    const gateDirect = await evalJS(cdp, '(async function(){' +
      'var b = window.__battle, T = window.__fxTest, wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };' +
      'T.restoreRealClock(); await T.prepBattle(["hound"], 9811); T.restoreRealClock(); await wait(80);' +
      'b.setState({ hand: [{uid:"q0",id:"heiyao"},{uid:"q1",id:"heiyao"},{uid:"q2",id:"heiyao"}], energy: 12 });' +
      'for (var i = 0; i < 3; i++) { await b.playCard(0); }' +
      'await wait(120);' +
      'var overNow = !!(window.V24 && window.V24.isCardBurstOverBudget && window.V24.isCardBurstOverBudget());' +
      'window.__resetLifeLog();' +
      'window.SkillFX.playBuff({ id: "xinghong", name: "猩红契约" }, document.getElementById("playerActor"));' +
      'for (var t = 0; t < 120; t++) { await wait(20); if (t > 20 && !document.querySelector(".sx-buff-pact")) break; }' +
      'var logs = window.__snapshotLife("sx-buff-pact");' +
      'var maxV = logs.reduce(function(m, x){ return Math.max(m, x.maxVis); }, 0);' +
      'var leftN = document.querySelectorAll(".sx-buff-pact").length;' +
      'return { overNow: overNow, logsN: logs.length, maxV: maxV, leftN: leftN };' +
      '})()');
    ok('函数级门控：超预算状态下 SkillFX.playBuff 直接调用正常出根、完整播完自清理（寿命达标，maxV≥30）',
      gateDirect.logsN >= 1 && gateDirect.maxV >= 30 && gateDirect.leftN === 0, gateDirect);

    const allErrs = Array.from(new Set(cdp.errors));
    ok('visibility 全程未捕获浏览器异常 = 0', allErrs.length === 0, allErrs.slice(0, 3));

    console.log(`\n[e2e-skill-fx-visibility] ${failed === 0 ? 'ALL PASS' : 'FAILED=' + failed}`);
    process.exit(failed ? 1 : 0);
  } catch (e) {
    console.error('FATAL', e && e.stack || e);
    process.exit(1);
  } finally {
    try { if (cdp.browser) cdp.browser.kill(); } catch (_) {}
  }
})();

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
const SPEC = [
  {
    "code": "C01",
    "key": "xinghong",
    "name": "猩红契约",
    "fam": "buff",
    "variant": "pact",
    "bodyCls": "buff-c-pact-body",
    "foeIds": [
      "hound"
    ],
    "subs": [
      "① 凝血起誓：赤红法阵点亮 · 三道血晶棱光自虚空汇聚",
      "② 圣契合拢：三面猩红棱镜圣契盾咬合 · 金边铆钉与圣十字亮起",
      "③ 血誓加身：两道天外天瀑金流灌入圣契顶脊 · 背后血色火翼爆燃 · 力量+2",
      "④ 余誓长存：血晶碎光化作金红星尘散落 · 赤红法阵缓缓收束"
    ],
    "num": {
      "str": 2,
      "en": -1
    }
  },
  {
    "code": "C02",
    "key": "xueyue",
    "name": "血月契约",
    "fam": "buff",
    "variant": "bloodmoon",
    "bodyCls": "buff-c-bloodmoon-body",
    "foeIds": [
      "hound"
    ],
    "subs": [
      "① 月引初启：猩红法阵荡开 · 血月晕轮在骑士身后凝聚",
      "② 血月初升：饱满新月悬于肩后 · 外脊血色日珥燃起 · 月引血线初牵",
      "③ 血月当空：五道四层绯红月引流光贯向敌胸 · 血珀菱核印记烙印敌躯 · 力量+1 易伤+2",
      "④ 月沉潮退：绯红流光碎作血珀星尘 · 新月与月引渐隐收束"
    ],
    "num": {
      "str": 1,
      "en": -1,
      "foe0Vuln": 2
    }
  },
  {
    "code": "C03",
    "key": "xushi",
    "name": "蓄势待发",
    "fam": "buff",
    "variant": "drawnstring",
    "bodyCls": "buff-c-drawnstring-body",
    "foeIds": [
      "hound"
    ],
    "subs": [
      "① 引弦：足下金纹法阵旋开 · 金色弓臂光屑开始汇聚",
      "② 开弓：金色新月长弓成形 · 白炽弦线与箭杆缓缓拉满",
      "③ 满弦待发：巨型金弓完全张开 · 白炽箭尖聚能球炽亮 · 电弧沿弓臂游走 · 蓄力+1",
      "④ 敛势：金弓化作金色流光余烬消散 · 锋芒内敛待发"
    ],
    "num": {
      "chg": 1,
      "en": 0,
      "hand": 0
    }
  },
  {
    "code": "C04",
    "key": "chudun",
    "name": "蓄能壁垒",
    "fam": "buff",
    "variant": "capwall",
    "bodyCls": "buff-c-capwall-body",
    "foeIds": [
      "hound"
    ],
    "subs": [
      "① 聚雷：金色法阵亮起 · 棱晶壁垒残片从四周飞来",
      "② 筑垒：金色棱晶壁垒咬合升成 · 四道雷槽渐次充能",
      "③ 雷壁满载：棱晶壁垒金光炽盛 · 蓝白电弧在四槽间噼啪跳跃 · 护甲+3 蓄力+1",
      "④ 雷息：电弧化作细碎电火花散尽 · 壁垒棱光缓缓隐没"
    ],
    "num": {
      "chg": 1,
      "blk": 3,
      "en": -1
    }
  },
  {
    "code": "C05",
    "key": "lingquan",
    "name": "灵泉涌动",
    "fam": "buff",
    "variant": "spring",
    "bodyCls": "buff-c-spring-body",
    "foeIds": [
      "hound"
    ],
    "subs": [
      "① 涌泉初动：青蓝潮纹法阵绽开 · 地面涌起晶莹水雾",
      "② 灵泉升腾：三道螺旋水丝拔泉而起 · 水灵珠悬于泉心",
      "③ 灵泉奔涌：三股水丝旋绕成碧玉水柱 · 皇冠水花刺绽放 · 白沫水珠四溅 · 抽2张牌",
      "④ 泉息归渊：水幕化作万千细水珠洒落 · 青蓝波光渐敛"
    ],
    "num": {
      "hand": 1
    }
  },
  {
    "code": "C06",
    "key": "linghun",
    "name": "灵魂汲取",
    "fam": "buff",
    "variant": "lantern",
    "bodyCls": "buff-c-lantern-body",
    "foeIds": [
      "hound"
    ],
    "subs": [
      "① 魂灯初点：幽青法阵亮起 · 黑曜金笼提灯自虚空中浮现",
      "② 提灯成形：金笼铆钉与镂空骨架闭合 · 灯芯魂火点燃",
      "③ 魂归灯盏：七道青金魂流丝带环绕提灯盘旋 · 魂珠沿丝带持续游入灯芯 · 灯底魂火尾垂落 · 能量+1",
      "④ 灯灭魂寂：七道魂流收束回灯心 · 提灯化作青金火星飘散"
    ],
    "num": {
      "en": 1
    }
  },
  {
    "code": "C07",
    "key": "ranhun",
    "name": "燃魂",
    "fam": "buff",
    "variant": "lotus",
    "bodyCls": "buff-c-lotus-body",
    "foeIds": [
      "hound"
    ],
    "subs": [
      "① 火种聚心：赤金法阵燃起 · 金珀莲心于焰心凝聚成形",
      "② 莲瓣初绽：十二片赤金外瓣率先舒展 · 中瓣内瓣依次旋转张开",
      "③ 红莲盛放：三层共三十片圆润重瓣赤金火莲完全盛放 · 背后体积圣火柱冲天 · 能量+1 抽2张牌",
      "④ 莲化飞灰：赤金莲瓣碎作漫天金红火蝶与流火星尘 · 缓缓飘熄"
    ],
    "num": {
      "en": 1,
      "hand": 1
    }
  },
  {
    "code": "C08",
    "key": "eyun",
    "name": "厄运印记",
    "fam": "hex",
    "variant": "doomrift",
    "bodyCls": "hex-c-rift-body",
    "foeIds": [
      "hound"
    ],
    "subs": [
      "① 厄运凝核：紫黑晶粒自敌人四周虚空吸聚 · 八边晶盘轮廓初显",
      "② 晶轮成形：十二根黑紫立体倒刺自晶盘内伸展出鞘 · 中央虚空裂隙撕开",
      "③ 厄运临身：十二倒刺紫曜晶轮森然全开 · 紫电折闪劈向四方 · 竖直裂隙喷涌紫焰 · 易伤+2",
      "④ 咒印蚀骨：倒刺崩解成紫黑晶屑 · 虚空裂隙闭合 · 残余紫弧熄灭"
    ],
    "num": {
      "en": -1,
      "foe0Vuln": 2
    }
  },
  {
    "code": "C09",
    "key": "huixiang",
    "name": "余烬回响",
    "fam": "hex",
    "variant": "echoring",
    "bodyCls": "hex-c-bell-body",
    "foeIds": [
      "hound"
    ],
    "subs": [
      "① 古钟悬空：暖金法阵亮起 · 黑曜金箍古铜大钟自上方降下",
      "② 钟锤叩击：钟身金箍弦纹亮起 · 钟口金红余烬火苗吐出",
      "③ 金波回响：第一层厚金音波环向外荡开 · 第二轮金环紧随扩散 · 钟口金火翻涌 · 灼烧+3",
      "④ 余音渐杳：两重金色声波环扩散消散 · 古钟碎作金铜星尘隐去"
    ],
    "num": {
      "en": -1,
      "foe0Burn": 3
    }
  },
  {
    "code": "C10",
    "key": "shahen",
    "name": "灼痕刻印",
    "fam": "hex",
    "variant": "slagmark",
    "bodyCls": "hex-c-scar-body",
    "foeIds": [
      "hound"
    ],
    "subs": [
      "① 熔金凝锋：熔岩橙法阵亮起 · 三道碳化暗红抓痕在敌身前浮现",
      "② 巨爪撕裂：三道四层熔金巨爪沿 62° 陡斜轨迹劈落 · 火星飞溅",
      "③ 烙印灼痕：巨爪白炽爪芯亮至极致 · 熔金碎屑四散 · 烙印菱核灼烧敌躯 · 灼痕+2 余烬护盾+2",
      "④ 余烬冷却：白炽爪痕退成暗红余烬细纹 · 火星熄灭 · 烙印渐隐"
    ],
    "num": {
      "en": -1,
      "esh": 2,
      "foe0Scorch": 2
    }
  },
  {
    "code": "C11",
    "key": "chaoxia_diyu",
    "name": "潮下低语",
    "fam": "hex",
    "variant": "tidefork",
    "bodyCls": "hex-c-fork-body",
    "foeIds": [
      "hound",
      "hound"
    ],
    "subs": [
      "① 潮音低回：深潮青蓝法阵绽开 · 三叉戟虚影自深海浮现",
      "② 潮叉破浪：黑曜青金三叉戟成形 · 海灵晶亮起 · 怒潮浪环自戟底荡开",
      "③ 深海重压：三叉戟通体碧光流转 · 水丝缠绕戟身 · 怒潮浪环扩散 · 气泡升腾 · 全体虚弱+1 余烬护盾+2",
      "④ 潮退声沉：水丝与浪环碎作泡沫散逸 · 三叉戟化作青蓝水光消散"
    ],
    "num": {
      "esh": 2,
      "allWeak": 1
    }
  },
  {
    "code": "C12",
    "key": "huijin_xiji",
    "name": "灰烬献祭",
    "fam": "ritual",
    "variant": "bloodchalice",
    "bodyCls": "rit-c-chalice-body",
    "foeIds": [
      "hound"
    ],
    "subs": [
      "① 血祭点燃：金红祭阵亮起 · 黑曜血金圣杯自祭光中升起",
      "② 圣杯盈血：杯身血金棱面点亮 · 血晶珠自四周飞入杯中激起金红涟漪",
      "③ 献祭回火：圣杯口冲天圣火熊熊燃起 · 两颗金珀能量星珠携四层金色尾焰飞回能量球 · 生命-3 能量+2",
      "④ 灰烬落定：圣火收拢成一缕青烟火星 · 圣杯化作金红余烬消散"
    ],
    "num": {
      "hp": -3,
      "en": 2
    }
  }
];


const PREVIEW_DIR = path.join(ROOT, '..', '预览图', 'v3.5预览图');
const SHOT_CLEAN_LOCAL = `
  window.__fxTest.killScreenShake();
  try { var ha0 = document.getElementById('handArea'); if (ha0) ha0.getAnimations({ subtree: true }).forEach(function(a){ a.cancel(); }); } catch (e0) {}
  var st0 = document.getElementById('sxShotCss');
  if (!st0) { st0 = document.createElement('style'); st0.id = 'sxShotCss'; st0.textContent = '#handArea * { transition: none !important; } #battleVsTitle, #v31Tip { display: none !important; opacity: 0 !important; }'; document.head.appendChild(st0); }
  document.querySelectorAll('#handArea > *').forEach(function(k){ k.style.removeProperty('visibility'); });
  document.querySelectorAll('.card-ghost, body > .card, #stage > .card').forEach(function(n){ n.remove(); });
  document.querySelectorAll('.float, .float-text, .ftext').forEach(function(n){ n.remove(); });
`;

(async function main() {
  const wantShots = process.argv.includes('--shots');
  const browser = findBrowser();
  if (!browser) { console.error('未找到 Chrome/Edge'); process.exit(2); }
  const results = [];
  let failed = 0;
  function ok(name, cond, detail) {
    const pass = !!cond;
    if (!pass) failed++;
    console.log((pass ? '  PASS ' : '  FAIL ') + name + (pass ? '' : '  ' + JSON.stringify(detail)));
    results.push({ name, pass, detail: pass ? undefined : detail });
  }

  // 静态预算与版本契约
  const fxSrc = fs.readFileSync(path.join(ROOT, 'src', 'ui', 'fx-skills.js'), 'utf8');
  const battleBuf = fs.readFileSync(path.join(ROOT, 'src', 'flow', 'battle.js'));
  const fxBytes = Buffer.byteLength(fxSrc, 'utf8');
  const battleBytes = battleBuf.length;
  const pkgVer = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
  const swTxt = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const cSegStart = fxSrc.indexOf('function cvRelic(');
  const cSegEnd = fxSrc.indexOf('function skillBuffOf(card)');
  const cSeg = fxSrc.slice(cSegStart, cSegEnd);
  ok('静态：fx-skills.js≤900KB(' + fxBytes + 'B)、LF、禁全文 Math.random；battle.js≤114KB(' + battleBytes + 'B)',
    fxBytes <= 900 * 1024 && fxSrc.indexOf('\r\n') < 0 && fxSrc.indexOf('Math.random') < 0 && battleBytes <= 114 * 1024,
    { fxBytes, battleBytes });
  ok('静态：批次 C 代码段自包含（无 h3( 外部未定义哈希引用）', cSegStart > 0 && cSegEnd > cSegStart && cSeg.indexOf('h3(') < 0, { cSegStart, cSegEnd, hasH3: cSeg.indexOf('h3(') >= 0 });
  ok('版本号保持 v3.5：package.json=3.5、sw.js v3.5 缓存',
    pkgVer === '3.5' && /CACHE_NAME = 'cb-shell-v3\.5(?:-b\d+)?'/.test(swTxt), { pkgVer });

  const cdp = await launch(browser);
  const workRoot = path.join(os.tmpdir(), 'e2e-skillfx-b4');
  fs.mkdirSync(workRoot, { recursive: true });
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

    const vTag = await evalJS(cdp, 'window.SkillFX && window.SkillFX.versionTag');
    ok('SkillFX.versionTag = v3.5-remaster-bC', vTag === 'v3.5-remaster-bC', vTag);

    // 1. 映射契约 + 53 张全量覆盖实测统计
    const mapCheck = await evalJS(cdp, '(function(SPECS){' +
      'var S = window.SkillFX;' +
      'var rows = SPECS.map(function(sp){' +
      '  var fn = sp.fam === "buff" ? S.buffOf : (sp.fam === "hex" ? S.hexOf : S.ritualOf);' +
      '  var dId = fn({ id: sp.key }), dNm = fn({ name: sp.name }), dUp = fn({ name: sp.name + "+" });' +
      '  return { key: sp.key, fam: sp.fam, okId: !!(dId && dId.variant === sp.variant), okNm: !!(dNm && dNm.variant === sp.variant), okUp: !!(dUp && dUp.variant === sp.variant), pal: dId && dId.palette };' +
      '});' +
      'var crossLeak = SPECS.some(function(sp){' +
      '  return sp.fam === "buff" ? (!!S.hexOf({ id: sp.key }) || !!S.ritualOf({ id: sp.key })) : (sp.fam === "hex" ? (!!S.buffOf({ id: sp.key }) || !!S.ritualOf({ id: sp.key })) : (!!S.buffOf({ id: sp.key }) || !!S.hexOf({ id: sp.key })));' +
      '});' +
      'var fxId = S.hexOf({ id: "fenxin" });' +
      'var fenxinPure = !!fxId && ["doomrift","echoring","slagmark","tidefork"].indexOf(fxId.variant) < 0;' +
      'var xyIsBuff = !!S.buffOf({ id: "xueyue" }) && S.hexOf({ id: "xueyue" }) === null;' +
      // 全量 CARDS 覆盖统计（同时探余烬飞弹独立映射）
      'var allIds = Object.keys(CARDS);' +
      'var famFns = { slash: S.slashOf, drain: S.drainOf, aoe: S.aoeOf, lance: S.lanceOf, ward: S.wardOf, buff: S.buffOf, hex: S.hexOf, ritual: S.ritualOf };' +
      'var famCounts = {}, multiHit = [], covered = 0, uncovered = [];' +
      'Object.keys(famFns).forEach(function(k){ famCounts[k] = 0; });' +
      'allIds.forEach(function(id){' +
      '  var c = CARDS[id] || {}, card = { id: id, name: c.name };' +
      '  var hits = [];' +
      '  Object.keys(famFns).forEach(function(k){ if (famFns[k](card)) { famCounts[k]++; hits.push(k); } });' +
      '  if (hits.length) covered++; else uncovered.push(id + "(" + (c.name || "") + ")");' +
      '  if (hits.length > 1) multiHit.push(id + ":" + hits.join("+"));' +
      '});' +
      'return { rows: rows, crossLeak: crossLeak, fenxinPure: fenxinPure, fenxinVariant: fxId && fxId.variant, xyIsBuff: xyIsBuff,' +
      '  totalCards: allIds.length, covered: covered, famCounts: famCounts, uncovered: uncovered, multiHit: multiHit,' +
      '  apiOk: ["slashOf","playSlash","drainOf","playDrain","aoeOf","playAoe","lanceOf","playLance","playEcho","wardOf","playWard","buffOf","playBuff","hexOf","playHex","ritualOf","playRitual","playImpact"].every(function(k){ return typeof S[k] === "function"; }) };' +
      '})(' + JSON.stringify(SPEC) + ')');
    fs.writeFileSync(path.join(workRoot, 'coverage53.json'), JSON.stringify(mapCheck, null, 2));
    console.log('53 覆盖统计:', JSON.stringify({ total: mapCheck.totalCards, covered: mapCheck.covered, famCounts: mapCheck.famCounts, uncovered: mapCheck.uncovered, multiHit: mapCheck.multiHit }));

    ok('映射：12 张批次 C 全部按英文 id / 中文名 / 升级“+”精确命中对应 variant，跨族零串线，API 齐全',
      mapCheck.rows.every(r => r.okId && r.okNm && r.okUp) && !mapCheck.crossLeak && mapCheck.apiOk, mapCheck.rows);
    ok('样板与特殊契约保留：fenxin 走原样板 variant（非批次 C）、xueyue 走 buff 月引且不属于 hex',
      mapCheck.fenxinPure && mapCheck.xyIsBuff, { fenxinVariant: mapCheck.fenxinVariant, xyIsBuff: mapCheck.xyIsBuff });
    ok('全量 CARDS 覆盖实测：所有技能牌（type=skill）至少命中一个专属映射（详见面板明细，非技能牌不强制）',
      await (async () => {
        const nonSkill = await evalJS(cdp, '(function(list){ return list.filter(function(s){ var id = s.split("(")[0]; return CARDS[id] && CARDS[id].type !== "skill"; }); })(' + JSON.stringify(mapCheck.uncovered) + ')');
        const skillMiss = mapCheck.uncovered.filter(u => nonSkill.indexOf(u) < 0);
        return skillMiss.length === 0;
      })(), mapCheck.uncovered);

    // 2. 逐张真实出牌：四段 + 密集 paint + 可见性 + UI 避让 + 数值结算
    for (const sp of SPEC) {
      const sel = `.sx-${sp.fam}-${sp.variant}`;
      const prep = await evalJS(cdp, '(async function(sp){' +
        'var b = window.__battle, T = window.__fxTest, wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };' +
        'T.restoreRealClock();' +
        'await T.prepBattle(sp.foeIds, 9300 + Number(sp.code.slice(1)));' +
        'T.resetClocks();' +
        'var esB = b.getBattleEnemies();' +
        'esB.forEach(function(e){ e.hp = 120; e.maxHp = Math.max(e.maxHp || 120, 120); e.block = 0; var st = e.status || (e.status = {}); st.burn = 0; st.vulnerable = 0; st.scorch = 0; st.weak = 0; });' +
        'b.setState({ enemies: esB });' +
        'var hand = [{ uid: "h0", id: "heiyao" }, { uid: "h1", id: "shihuo_qiang" }, { uid: "h2", id: sp.key }, { uid: "h3", id: "yujin" }, { uid: "h4", id: "fenxin" }];' +
        'b.setState({ hand: hand, energy: 9, turnNo: (b.getState().turnNo || 1) + 2 });' +
        'b.setState({ player: Object.assign({}, b.getState().player, { hp: b.getState().player.maxHp - 30, block: 0, emberShield: 0 }) });' +
        'await wait(60);' +
        'T.parkActorAnims(document.getElementById("playerActor"), 0, true);' +
        'function snap(){ var s = b.getState(), ps = s.player.status || {}; return { hp: s.player.hp, block: s.player.block || 0, esh: s.player.emberShield || 0, str: ps.strength || 0, chg: ps.charge || 0, en: s.energy, handLen: s.hand.length, foes: s.enemies.map(function(e){ var st = e.status || {}; return { vuln: st.vulnerable || 0, weak: st.weak || 0, burn: st.burn || 0, scorch: st.scorch || 0 }; }) }; }' +
        'window.__numBefore = snap();' +
        'window.__playDone = false; window.__playErr = null;' +
        'b.playCard(2).then(function(){ window.__playDone = true; }, function(e){ window.__playDone = true; window.__playErr = String(e && e.stack || e); });' +
        'var sel = ".sx-" + sp.fam + "-" + sp.variant;' +
        'for (var i = 0; i < 150 && !document.querySelector(sel); i++) await wait(10);' +
        'var r = document.querySelector(sel);' +
        'return { found: !!r, playErr: window.__playErr, dataCard: r ? r.getAttribute("data-card") : null,' +
        '  hasBody: r ? !!r.querySelector("." + sp.bodyCls) : false,' +
        '  dur: r ? Number(r.dataset.dur) : 0, formAt: r ? Number(r.dataset.form) : 0, surgeAt: r ? Number(r.dataset.surge) : 0, dissAt: r ? Number(r.dataset.diss) : 0 };' +
        '})(' + JSON.stringify(sp) + ')');

      if (!prep.found) {
        ok(`${sp.code} ${sp.name} 真实出牌生成特效根`, false, prep);
        results.push({ sp, prep, skipped: true });
        continue;
      }

      // 全年龄密集 paint 扫描（直接调用原始 paint，绕过 clock try/catch，让一切异常暴露）
      const dense = await evalJS(cdp, '(function(){' +
        'var r = document.querySelector(' + JSON.stringify(sel) + '), dur = Number(r.dataset.dur);' +
        'var errs = [], removed = false;' +
        'if (!r.__svClock || typeof r.__svClock.paint !== "function") return { noClock: true };' +
        'for (var a = 0; a <= dur + 40; a += 10) {' +
        '  if (!document.documentElement.contains(r)) { removed = true; break; }' +
        '  try { r.__svClock.paint(a); } catch (e) { errs.push("age " + a + ": " + String(e && e.message || e)); if (errs.length >= 5) break; }' +
        '}' +
        'return { errs: errs, removed: removed, dur: dur };' +
        '})()');

      const ages = [
        Math.max(18, Math.round(prep.formAt * 0.48)),
        Math.round(prep.formAt + 45),
        Math.round(prep.surgeAt + 95),
        Math.round(prep.dissAt + (prep.dur - prep.dissAt) * 0.42)
      ];
      const expectedStages = ['gather', 'form', 'surge', 'dissolve'];
      const dir = path.join(workRoot, sp.key);
      fs.mkdirSync(dir, { recursive: true });
      const frames = [];
      for (let fi = 0; fi < 4; fi++) {
        const fr = await evalJS(cdp, '(function(age){' +
          'var r = document.querySelector(' + JSON.stringify(sel) + ');' +
          'if (!r) return { missingRoot: true };' +
          'try { r.__svClock.paint(age); } catch (e) { return { paintErr: String(e && e.stack || e) }; }' +
          'window.__fxTest.parkActorAnims(document.getElementById("playerActor"), 0, true);' +
          'document.querySelectorAll("#stage .actor.enemy").forEach(function(el){ window.__fxTest.parkActorAnims(el, 60, true); });' +
          SHOT_CLEAN_LOCAL +
          'function effOp(x){ var o = 1; while (x && x.nodeType === 1) { if (x.hasAttribute && x.hasAttribute("opacity")) o *= Number(x.getAttribute("opacity")); var cs = getComputedStyle(x); if (cs.opacity) o *= Number(cs.opacity); x = x.parentNode; } return o; }' +
          'var nodes = Array.prototype.slice.call(r.querySelectorAll("path, polygon, circle, ellipse, rect, image, use"));' +
          'var vis = 0;' +
          'nodes.forEach(function(n){ if (n.closest("defs")) return; var b = n.getBoundingClientRect(); if (b.width > 0 && b.height > 0 && effOp(n) > 0.1) vis++; });' +
          'var badAttr = 0, dashCount = 0;' +
          'Array.prototype.slice.call(r.querySelectorAll("*")).forEach(function(el){ Array.prototype.slice.call(el.attributes).forEach(function(a){ if (/NaN|undefined/.test(a.value)) badAttr++; }); });' +
          'var bodyEl = r.querySelector(' + JSON.stringify('.' + sp.bodyCls) + ');' +
          'if (bodyEl) Array.prototype.slice.call(bodyEl.querySelectorAll("*")).forEach(function(el){ Array.prototype.slice.call(el.attributes).forEach(function(a){ if (a.name === "stroke-dasharray") dashCount++; }); });' +
          'var groundLeft = r.querySelectorAll(".sv-b-gpool, .sv-b-soot, .sv-b-ew1, .sv-b-ew2, .sv-b-fg1, .sv-b-fg2, .sv-b-fg3").length;' +
          'var uiHits = window.__fxTest.overlapsProtectedUI(r);' +
          'return { stage: r.getAttribute("data-stage"), vis: vis, badAttr: badAttr, dashCount: dashCount, groundLeft: groundLeft, uiHits: uiHits };' +
          '})(' + ages[fi] + ')');
        frames.push(fr);
        await shotTo(cdp, path.join(dir, 'frame_' + fi + '.png'));
      }

      // 收尾等真实 playCard 完成，再 cleanAllClocks，读结算差值
      const after = await evalJS(cdp, '(async function(){' +
        'var b = window.__battle, T = window.__fxTest, wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };' +
        'for (var t = 0; t < 100 && !window.__playDone; t++) await wait(30);' +
        'var b0 = window.__numBefore;' +
        'T.cleanAllClocks();' +
        'await wait(30);' +
        'var s = b.getState(), ps = s.player.status || {};' +
        'var a1 = { hp: s.player.hp, block: s.player.block || 0, esh: s.player.emberShield || 0, str: ps.strength || 0, chg: ps.charge || 0, en: s.energy, handLen: s.hand.length, foes: s.enemies.map(function(e){ var st = e.status || {}; return { vuln: st.vulnerable || 0, weak: st.weak || 0, burn: st.burn || 0, scorch: st.scorch || 0 }; }) };' +
        'var left = document.querySelectorAll(' + JSON.stringify(sel) + ').length;' +
        'return { playDone: window.__playDone, playErr: window.__playErr, d: { str: a1.str - b0.str, chg: a1.chg - b0.chg, blk: a1.block - b0.block, esh: a1.esh - b0.esh, hp: a1.hp - b0.hp, en: a1.en - b0.en, hand: a1.handLen - b0.handLen, foe0Vuln: (a1.foes[0] ? a1.foes[0].vuln : 0) - (b0.foes[0] ? b0.foes[0].vuln : 0), foe0Burn: (a1.foes[0] ? a1.foes[0].burn : 0) - (b0.foes[0] ? b0.foes[0].burn : 0), foe0Scorch: (a1.foes[0] ? a1.foes[0].scorch : 0) - (b0.foes[0] ? b0.foes[0].scorch : 0), allWeakOk: b0.foes.every(function(f, i){ return ((a1.foes[i] || {}).weak || 0) - (f.weak || 0) === 1; }) }, left: left };' +
        '})()');

      const numOk = Object.keys(sp.num).every(k => {
        if (k === 'allWeak') return after.d.allWeakOk === true;
        return after.d[k] === sp.num[k];
      });
      const visMin = Math.min.apply(null, frames.map(f => f.vis || 0));
      const stagesOk = frames.every((f, i) => f.stage === expectedStages[i]);
      const uiTotal = frames.reduce((s, f) => s + ((f.uiHits || []).length), 0);
      const badAttrTotal = frames.reduce((s, f) => s + (f.badAttr || 0) + (f.dashCount || 0), 0);
      const groundTotal = frames.reduce((s, f) => s + (f.groundLeft || 0), 0);

      ok(`${sp.code} ${sp.name}：data-card 英文 id、主体 class、无 NaN/undefined、无 dasharray 残线`,
        prep.dataCard === sp.key && prep.hasBody && badAttrTotal === 0 && after.playErr === null,
        { dataCard: prep.dataCard, hasBody: prep.hasBody, badAttrTotal, playErr: after.playErr });
      const stageVisOk = (frames[0].vis || 0) >= 8 && (frames[1].vis || 0) >= 20 && (frames[2].vis || 0) >= 60 && (frames[3].vis || 0) >= 25;
      ok(`${sp.code} ${sp.name}：四段时间轴与 data-stage 匹配（gather→form→surge→dissolve）且各段画面饱满`,
        stagesOk && stageVisOk && !frames.some(f => f.paintErr || f.missingRoot),
        { stages: frames.map(f => f.stage), vis: frames.map(f => f.vis), paintErr: frames.map(f => f.paintErr).filter(Boolean) });
      ok(`${sp.code} ${sp.name}：0..dur 全年龄每 10ms 密集 paint 零异常、根不被删`,
        dense.errs.length === 0 && !dense.removed && !dense.noClock, dense);
      ok(`${sp.code} ${sp.name}：4 帧 UI 零遮挡（血条/能量/手牌/意图框）、无漂浮地面火池残留`,
        uiTotal === 0 && groundTotal === 0, { uiHits: frames.map(f => f.uiHits), groundTotal });
      ok(`${sp.code} ${sp.name}：真实数值结算生效 ${JSON.stringify(sp.num)} 且特效时钟清零无残留`,
        numOk && after.left === 0 && after.playDone, { numGot: after.d, numExp: sp.num, left: after.left, playDone: after.playDone });

      if (wantShots) {
        if (!fs.existsSync(PREVIEW_DIR)) fs.mkdirSync(PREVIEW_DIR, { recursive: true });
        const bdir = path.join(PREVIEW_DIR, '分镜');
        if (!fs.existsSync(bdir)) fs.mkdirSync(bdir, { recursive: true });
        const mainPng = path.join(PREVIEW_DIR, `${sp.code}_${sp.name}_命中.png`);
        fs.copyFileSync(path.join(dir, 'frame_2.png'), mainPng);
        const meta = {
          title: `${sp.code} ${sp.name} · v3.5 批次C「黑曜熔铸·体积流体」`,
          note: '黑曜熔铸 · 体积流体 ｜ v3.5 批次C 实机 2048×1152 原帧',
          subtitles: sp.subs
        };
        fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta, null, 2), 'utf8');
        const boardOut = path.join(bdir, `${sp.code}_${sp.name}_四联分镜.png`);
        execFileSync('python', [path.join(ROOT, 'scripts', 'make-storyboard.py'), '--dir', dir, '--out', boardOut], { cwd: ROOT, stdio: 'pipe' });
      }

      await evalJS(cdp, 'window.__fxTest.restoreRealClock(); true');
      results.push({ code: sp.code, name: sp.name, key: sp.key, frames, denseErrs: dense.errs, numDelta: after.d });
    }

    // 3. 附加契约：fenxin 原样板路径不受批次 C 分发污染；anim='off' 门控；余烬飞弹独立文件正常
    const extra = await evalJS(cdp, '(async function(){' +
      'var b = window.__battle, T = window.__fxTest, S = window.SkillFX, wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };' +
      'T.restoreRealClock();' +
      'await T.prepBattle(["hound"], 9444);' +
      'T.resetClocks();' +
      'b.setState({ hand: [{uid:"a0",id:"heiyao"},{uid:"a1",id:"fenxin"},{uid:"a2",id:"heiyao"}], energy: 9 });' +
      'var h0 = document.querySelectorAll(".skill-fx-hex").length;' +
      'b.playCard(1);' +
      'await wait(120);' +
      'var hexRoots = Array.prototype.slice.call(document.querySelectorAll(".skill-fx-hex"));' +
      'var fenxinNonC = hexRoots.some(function(n){ return !/sx-hex-(doomrift|echoring|slagmark|tidefork)/.test(n.getAttribute("class") || ""); });' +
      'T.cleanAllClocks();' +
      'T.restoreRealClock();' +
      // off 门控（直接测公开 playBuff 接口，不依赖战斗队列）
      'b.setAnim("off"); if (typeof animLevel !== "undefined") animLevel = "off";' +
      'await S.playBuff({ id: "xinghong", name: "猩红契约" }, document.getElementById("playerActor"));' +
      'var offRoots = document.querySelectorAll(".sx-buff-pact").length;' +
      'b.setAnim("full"); if (typeof animLevel !== "undefined") animLevel = "full";' +
      // 余烬飞弹独立脚本存在并挂全局
      'var emberScript = Array.prototype.some.call(document.querySelectorAll("script[src]"), function(s){ return /fx-ember-missile\\.js/.test(s.getAttribute("src") || ""); });' +
      'return { fenxinNonC: fenxinNonC, offRoots: offRoots, emberScript: emberScript };' +
      '})()');
    ok('fenxin 焚心咒印保留原样板主体（不落入批次 C 四个新 hex 分支）', extra.fenxinNonC === true, extra);
    ok('特效关闭档（anim=off）正确门控：批次 C playBuff 不生成任何根', extra.offRoots === 0, extra);
    ok('余烬飞弹标杆独立文件 fx-ember-missile.js 仍在 index.html 正常加载', extra.emberScript === true, extra);

    const uniqErrs = Array.from(new Set(cdp.errors));
    ok('全程浏览器 CDP 未捕获异常为 0', uniqErrs.length === 0, uniqErrs.slice(0, 3));

    fs.writeFileSync(path.join(workRoot, 'b4-report.json'), JSON.stringify({ results, cdpErrors: uniqErrs, mapCheck }, null, 2));
    console.log(`\n[e2e-skill-fx-b4] ${failed === 0 ? 'ALL PASS' : 'FAILED=' + failed}  (checks=${results.length})`);
    process.exit(failed ? 1 : 0);
  } catch (e) {
    console.error('FATAL', e && e.stack || e);
    process.exit(1);
  } finally {
    try { if (cdp.browser) cdp.browser.kill(); } catch (_) {}
  }
})();

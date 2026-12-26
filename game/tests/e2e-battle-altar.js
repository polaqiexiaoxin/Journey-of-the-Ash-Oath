/**
 * 战斗视觉回归：node game/tests/e2e-battle-altar.js [--shots 输出目录]（默认 ../预览图/v3.4.1预览图/）
 * 与 e2e-v34 一样使用真实 Chrome/Edge、CDP 与独立临时配置；不连接玩家浏览器。
 * 首场走真实首层遭遇，仅第二场用 __battle.setState 将同一副牌重新分到手牌和抽牌堆。
 */
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { spawn } = require('node:child_process');
const { setTimeout: sleep } = require('node:timers/promises');

const root = path.resolve(__dirname, '..');
const entry = pathToFileURL(path.join(root, 'index.html')).href + '?skipNotice=1';
const arg = process.argv.indexOf('--shots');
const output = arg < 0 ? path.resolve(root, '../预览图/v3.4.1预览图') : path.resolve(process.argv[arg + 1]);
const sizes = [[2048, 1152], [1280, 720], [1366, 768], [1600, 900], [1920, 1080], [2560, 1440]];
const failures = [];
let checks = 0;
function check(name, pass, detail) {
  checks++;
  if (!pass) failures.push(name);
  console.log(pass ? 'OK  ' : 'FAIL', name, detail == null ? '' : JSON.stringify(detail));
}

async function session(run) {
  const chrome = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => p && fs.existsSync(p));
  if (!chrome) throw Error('未找到 Chrome / Edge，请指定 CHROME_PATH');
  const prefix = path.join(os.tmpdir(), 'card-e2e-altar-');
  const profile = fs.mkdtempSync(prefix);
  const proc = spawn(chrome, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--mute-audio', '--allow-file-access-from-files', '--force-device-scale-factor=1', '--remote-debugging-port=0',
    '--user-data-dir=' + profile, 'about:blank'], { stdio: ['ignore', 'ignore', 'inherit'] });
  const closed = new Promise(resolve => proc.once('close', resolve));
  const errors = [];
  const pending = new Map();
  let sid, ws, id = 0, launchError;
  proc.on('error', err => { launchError = err; });
  const send = (method, params = {}, sessionId = sid) => new Promise((resolve, reject) => {
    const n = ++id;
    const timer = setTimeout(() => { pending.delete(n); reject(Error('CDP 超时：' + method)); }, 20000);
    pending.set(n, msg => {
      clearTimeout(timer);
      pending.delete(n);
      if (msg.error) reject(Error(method + ': ' + msg.error.message)); else resolve(msg.result);
    });
    ws.send(JSON.stringify({ id: n, method, params, sessionId }));
  });
  try {
    const file = path.join(profile, 'DevToolsActivePort');
    for (let i = 0; i < 200 && !fs.existsSync(file); i++) {
      if (launchError) throw launchError;
      if (proc.exitCode !== null) throw Error('隔离浏览器启动失败，退出码 ' + proc.exitCode + '，请检查上方浏览器错误');
      await sleep(50);
    }
    const [port, endpoint] = fs.readFileSync(file, 'utf8').trim().split(/\r?\n/);
    ws = new WebSocket(`ws://127.0.0.1:${port}${endpoint}`);
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true });
      ws.addEventListener('error', () => reject(Error('CDP 连接失败')), { once: true });
    });
    ws.addEventListener('message', e => {
      const msg = JSON.parse(String(e.data));
      if (msg.id) pending.get(msg.id)?.(msg);
      if (msg.method === 'Runtime.exceptionThrown') {
        const info = msg.params.exceptionDetails;
        errors.push(info.exception?.description || info.text);
      }
    });
    ws.addEventListener('close', () => {
      for (const cb of pending.values()) cb({ error: { message: '连接中断' } });
    });
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    sid = (await send('Target.attachToTarget', { targetId, flatten: true })).sessionId;
    await send('Page.enable');
    await send('Runtime.enable');
    await run(send);
    check('浏览器运行期无异常', !errors.length, errors);
  } finally {
    if (ws?.readyState === 1) {
      ws.send(JSON.stringify({ id: ++id, method: 'Browser.close' }));
      await Promise.race([closed, sleep(2500)]);
      ws.close();
    }
    if (proc.exitCode === null && proc.pid) { proc.kill(); await Promise.race([closed, sleep(2000)]); }
    // 仅清理由本次 mkdtemp 创建的随机目录，绝不删除用户指定的截图目录。
    if (path.resolve(profile).startsWith(path.resolve(prefix)) && path.dirname(profile) === path.dirname(prefix)) {
      try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 200 }); }
      catch (err) { console.warn('未能清理本次浏览器临时目录：', profile, err.code); }
    }
  }
}

// 序列化后在游戏页执行；所有预期值来自页面实际状态及现有卡牌查询接口。
function audit(count, geometry) {
  const q = s => document.querySelector(s);
  const rect = e => e.getBoundingClientRect();
  const seen = e => !!e && rect(e).width > 0 && rect(e).height > 0 && getComputedStyle(e).visibility !== 'hidden';
  const issues = [];
  const s = __battle.getState(), run = __battle.getRun();
  const cards = [...document.querySelectorAll('#handArea .card')];
  const validate = (sel, value) => {
    const e = q(sel), actual = e?.textContent.replace(/\s/g, '');
    if (!seen(e) || actual !== String(value)) issues.push(`${sel}=${actual}，预期 ${value}`);
  };
  for (const side of ['player', 'enemy']) validate(`#${side}Panel .hptxt`, `${s[side].hp}/${s[side].maxHp}`);
  validate('#energyOrb .val', `${s.energy}/${s.maxEnergy}`);
  validate('#drawPile .cnt', s.drawPile.length);
  validate('#discardPile .cnt', s.discardPile.length);
  validate('#intentBadge .num', s.intent.value);
  validate('#intentBadge .mname', s.intent.name);
  const hud = {
    '.run-act': [run.chapter, BattleRules.ACT_MAX], '.run-txt': [s.floor + 1, s.floorTotal],
    '.run-turn': [s.turnNo + 1], '#runDeckBtn': [run.deck.length]
  };
  for (const [sel, expected] of Object.entries(hud)) {
    const el = q(sel), actual = el?.textContent.match(/\d+/g)?.map(Number);
    if (!seen(el) || JSON.stringify(actual) !== JSON.stringify(expected)) issues.push(`${sel}=${actual}，预期 ${expected}`);
  }
  if (cards.length !== count || s.hand.length !== count) issues.push(`手牌数 ${cards.length}/${s.hand.length}，预期 ${count}`);
  cards.forEach((el, i) => {
    const inst = s.hand[i];
    if (!inst || el.dataset.uid !== String(inst.uid)) return issues.push(`手牌 ${i + 1} 实例错位`);
    const card = cardOf(inst);
    if (el.querySelector('.cost')?.textContent.trim() !== String(card.cost)) issues.push(`${card.name} 费用不符`);
    if (el.classList.contains('no-energy') !== (card.cost > s.energy)) issues.push(`${card.name} 能量标记不符`);
  });
  if (!geometry) return issues;
  const inside = r => r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1;
  const overlap = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
    Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
  const boxes = [];
  for (const id of ['playerPanel', 'runHud', 'settingsBtn', 'soundBtn', 'battleLog', 'enemyPanel',
    'intentBadge', 'drawPile', 'energyOrb', 'endTurn', 'discardPile']) {
    const el = document.getElementById(id);
    if (!seen(el)) { issues.push(id + ' 不可见'); continue; }
    const box = rect(el);
    if (!inside(box)) issues.push(id + ' 出界');
    for (const [name, other] of boxes) if (overlap(box, other)) issues.push(`${name}/${id} 相交`);
    boxes.push([id, box]);
  }
  for (const sel of ['#fxPresetBtn', '#exitBtn']) if (seen(q(sel))) issues.push(sel + ' 未收起');
  const centers = Object.keys(hud).map(q).filter(seen).map(rect).map(r => r.top + r.height / 2);
  if (Math.max(...centers) - Math.min(...centers) > 7) issues.push('HUD 未在同一行');
  const angles = [], positions = [];
  for (const [i, el] of cards.entries()) {
    const r = rect(el), center = r.left + r.width / 2;
    const m = new DOMMatrixReadOnly(getComputedStyle(el).transform);
    const angle = Math.atan2(m.b, m.a) * 180 / Math.PI;
    if (!inside(r) || !inside(rect(el.querySelector('.cost')))) issues.push(`第 ${i + 1} 张牌或费用出界`);
    for (const [name, box] of boxes) if (overlap(r, box)) issues.push(`第 ${i + 1} 张与 ${name} 相交`);
    if (document.elementFromPoint(center, r.top + r.height / 2)?.closest('.card') !== el) issues.push(`第 ${i + 1} 张中心不可点击`);
    if (Math.abs(angle) > 6.1 || (i && angle <= angles[i - 1])) issues.push(`第 ${i + 1} 张角度异常 ${angle.toFixed(1)}`);
    if (i) {
      const stride = (center - positions[i - 1].center) / el.offsetWidth;
      if (Math.abs(stride - .85) > .035) issues.push(`第 ${i + 1} 张与前张重叠率 ${((1 - stride) * 100).toFixed(1)}%`);
    }
    angles.push(angle);
    positions.push({ center, top: r.top });
  }
  if (cards.length !== count) return issues;
  if (count === 1 && (Math.abs(angles[0]) > .1 || Math.abs(positions[0].center - innerWidth / 2) > innerWidth * .01)) issues.push('单张未转正居中');
  if (count > 1 && !(angles[0] < 0 && angles.at(-1) > 0)) issues.push('手牌没有左右展开');
  if (count > 2 && positions[Math.floor(count / 2)].top >= Math.min(positions[0].top, positions.at(-1).top)) issues.push('扇形中间未抬高');
  return issues;
}

async function test(send) {
  const evaluate = async expression => {
    const out = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (out.exceptionDetails) throw Error(out.exceptionDetails.exception?.description || out.exceptionDetails.text);
    return out.result.value;
  };
  const wait = async (expression, label, timeout = 8000) => {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      if (await evaluate(expression)) return;
      await sleep(24);
    }
    throw Error('等待超时：' + label);
  };
  const resize = async (width, height) => {
    await send('Emulation.setDeviceMetricsOverride', { width, height, mobile: false, deviceScaleFactor: 1 });
    await sleep(145); // fitLayout 的 resize 防抖为 60 ms。
  };
  const ready = () => evaluate(`(async () => {
    const images = [...document.querySelectorAll('#stage img, #handArea img, .topbar img')];
    await Promise.all([document.fonts.ready, ...images.map(img => img.decode().catch(() => {
      throw Error('战斗素材解码失败：' + img.src);
    }))]);
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))));
  })()`);
  const shot = async name => {
    const { data } = await send('Page.captureScreenshot', { format: 'png', fromSurface: true, captureBeyondViewport: false });
    const image = Buffer.from(data, 'base64');
    const size = await evaluate('[innerWidth,innerHeight]');
    if (image.readUInt32BE(16) !== size[0] || image.readUInt32BE(20) !== size[1]) throw Error('截图尺寸不符：' + name);
    fs.writeFileSync(path.join(output, name + '.png'), image);
    console.log('PNG ', name, size.join('×'));
  };
  const point = sel => evaluate(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();
    return {x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2)}; })()`);
  const move = p => send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...p });
  const click = async sel => {
    const p = await point(sel);
    await move(p);
    await sleep(50);
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...p, button: 'left', buttons: 1, clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...p, button: 'left', buttons: 0, clickCount: 1 });
  };
  const probe = async (label, n, geometry = false) => {
    const issues = await evaluate(`(${audit})(${n},${geometry})`);
    check(label, !issues.length, issues.length ? issues : null);
  };
  const state = () => evaluate('__battle.getState()');
  const start = () => evaluate(`startRun(8913, 0, {charId:'ash_wanderer', autoBattle:true})`);
  fs.mkdirSync(output, { recursive: true });
  await resize(...sizes[0]);
  await send('Page.navigate', { url: entry });
  await wait("document.readyState === 'complete' && !!window.__battle && !!window.V30", '游戏启动');
  await evaluate(`localStorage.setItem('cb.tips.v1', JSON.stringify({off:true,seen:{}}));
    __battle.closeTutorial(true); __battle.setAnim('full'); V30.applySettings({lastSeenVersion:'3.2.0'});`);
  await sleep(320);
  await start();
  await ready();
  await wait(`document.body.classList.contains('v24-battle') && document.querySelectorAll('#handArea .card').length === __battle.getState().hand.length`, '战斗渲染');
  await wait(`['#battleVsTitle','#playerActor','#enemyActor'].every(sel=>{
    const e=document.querySelector(sel);return e?.offsetWidth && +getComputedStyle(e).opacity > .99 && !e.getAnimations().some(a=>a.playState==='running');
  })`, '立绘与 VS 淡入完成');
  const initial = await state();
  check('真实首战：灰烬行者与狂乱骨犬', initial.enemyId === 'hound' && initial.player.charId === 'ash_wanderer',
    { player: initial.player.name, enemy: initial.enemy.name, hand: initial.hand.map(c => c.id) });
  const title = await evaluate(`(() => { const e=document.querySelector('#battleVsTitle'); return e && {text:e.textContent, opacity:+getComputedStyle(e).opacity, visible:!!e.offsetWidth}; })()`);
  check('VS 显示实际角色名', title?.visible && title.opacity > .9 && title.text.includes(initial.player.name) && title.text.includes(initial.enemy.name), title);
  await shot('01_战斗界面_开场VS_2048x1152');
  await wait("!document.querySelector('#battleVsTitle')?.offsetWidth", 'VS 标题消失');
  await ready();
  await shot('02_战斗界面_正常战斗_2048x1152');
  await probe('初始 HUD、血量、费用、能量、牌堆及意图绑定', initial.hand.length);

  const third = '#handArea .card:nth-child(3)';
  const bounds = () => evaluate(`(() => { const e=document.querySelector('${third}'), r=e.getBoundingClientRect();
    const m=new DOMMatrixReadOnly(getComputedStyle(e).transform);
    return {x:r.left+r.width/2, y:r.top+r.height/2, scale:r.width/e.offsetWidth, angle:Math.atan2(m.b,m.a)*180/Math.PI}; })()`);
  const rest = await bounds();
  await move(await point(third));
  await sleep(400);
  const hovered = await bounds();
  check('悬停上浮、转正并放大 1.08 倍', hovered.y < rest.y - 5 && Math.abs(hovered.angle) < .2 && Math.abs(hovered.scale - 1.08) < .015, hovered);
  await shot('03_战斗界面_手牌悬停');
  await move({ x: 5, y: 5 });
  await sleep(350);

  const attack = '#handArea [data-card-id="yujin"]';
  const cost = await evaluate("cardOf(__battle.getState().hand.find(c=>c.id==='yujin')).cost");
  await move(await point(attack));
  await sleep(350);
  await click(attack);
  await wait(`!!document.querySelector('${attack}.selected')`, '鼠标选牌');
  await click('#enemyActor');
  const flying = await evaluate(`!!document.querySelector('.card-ghost')`);
  check('鼠标出牌创建飞行残影', flying);
  await wait(`__battle.getState().discardPile.length > ${initial.discardPile.length}`, '出牌结算');
  const played = await state();
  check('实际费用扣除、目标掉血、手牌移至弃牌堆', played.energy === initial.energy - cost && played.enemy.hp < initial.enemy.hp &&
    played.hand.length === initial.hand.length - 1 && played.discardPile.at(-1).id === 'yujin',
    { energy: [initial.energy, played.energy], enemyHP: [initial.enemy.hp, played.enemy.hp], discard: played.discardPile.length });
  await probe('出牌后动态绑定', played.hand.length);
  await click('#endTurn');
  await wait(`__battle.getState().turn === 'enemy' && document.querySelector('#endTurn').disabled`, '敌方回合');
  await wait(`__battle.getState().player.hp < ${played.player.hp} && [...document.querySelectorAll('.float.dmg')].some(e => e.textContent === '-' + (${played.player.hp} - __battle.getState().player.hp) && e.getBoundingClientRect().left < innerWidth / 2)`, '玩家实际扣血及伤害飘字');
  await sleep(65);
  const feedback = await evaluate(`Array.from(document.querySelectorAll('.float.actor-feedback')).map(el=>{
    const {top,bottom,left,right}=el.getBoundingClientRect();return {top,bottom,left,right,text:el.textContent};
  })`);
  check('同时触发的伤害、护盾与状态飘字分行显示', feedback.length > 0 && !feedback.some((a,i)=>feedback.slice(i+1).some(b=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top)), feedback.map(f=>f.text));
  await shot('08_战斗界面_受击效果');
  await wait(`__battle.getState().turn === 'player' && __battle.getState().turnNo > ${played.turnNo} && !document.querySelector('#endTurn').disabled`, '下一回合');
  const next = await state();
  check('敌方行动、玩家掉血、进入下回合', next.player.hp < played.player.hp && next.turnNo === played.turnNo + 1 && next.hand.length > 0,
    { hp: [played.player.hp, next.player.hp], shield: [played.player.emberShield, next.player.emberShield], turn: next.turnNo, intent: played.intent.value });
  await probe('新回合动态绑定', next.hand.length);
  check('同场重绘不重播 VS', await evaluate("!document.querySelector('#battleVsTitle')?.offsetWidth"));

  // 新开一场，避免布牌用例干预上面的完整战斗验证。每个场景都保留原 24 张实例总数与抽取顺序。
  await move({ x: 5, y: 5 });
  await start();
  await ready();
  await sleep(1200);
  await wait("!document.querySelector('#battleVsTitle')?.offsetWidth", '新战斗开场结束');
  const opening = await state();
  const ordered = opening.hand.concat(opening.drawPile.slice().reverse());
  for (const [w, h] of sizes) {
    await resize(w, h);
    for (let n = 1; n <= 8; n++) {
      const patch = { hand: ordered.slice(0, n), drawPile: ordered.slice(n).reverse() };
      await evaluate(`__battle.setState(${JSON.stringify(patch)})`);
      await ready();
      await probe(`${w}×${h} · ${n} 张：边界、点击、扇形、控件碰撞及绑定`, n, true);
      if (w === 2048 && n === 1) await shot('04_战斗界面_单张手牌');
      if (w === 2048 && n === 8) await shot('05_战斗界面_八张手牌');
      if (w === 1280 && n === 8) await shot('06_战斗界面_1280x720');
      if (w === 2560 && n === opening.hand.length) await shot('07_战斗界面_2560x1440');
    }
  }
  await evaluate('__battle.setState({energy:0})');
  await probe('零能量时卡牌费用状态和能量球绑定', 8);
  const before = await state();
  await click('#handArea .no-energy');
  await click('#enemyActor');
  const after = await state();
  check('费用不足的牌变暗且不能打出', before.hand.length === after.hand.length && before.enemy.hp === after.enemy.hp &&
    await evaluate(`getComputedStyle(document.querySelector('#handArea .no-energy')).filter.includes('brightness(0.')`));
  await resize(1280,720);
  await evaluate(`__battle.setAnim('off'); __battle.setState({energy:__battle.getState().maxEnergy}); __battle.addPotion('fire_flask'); __battle.addRelic(Object.keys(__battle.getRelics())[0])`);
  await ready();
  const controls = await evaluate(`(() => {
    const button = document.querySelector('#runHud button.run-potion');
    return {potions:__battle.getRun().potions, relic:!!document.querySelector('.run-relic')?.offsetWidth, potion:!!button?.offsetWidth,
      overflow:[...document.querySelectorAll('#handArea .card')].map(c=>{const d=c.querySelector('.desc-in');return [c.dataset.cardId, d.scrollHeight-d.clientHeight]})};
  })()`);
  check('有物品时辅助栏显示药水、遗物',controls.potion && controls.relic,controls);
  if(controls.potion){
    await click('#runHud button.run-potion');
    check('点击药水走真实消耗流程',await evaluate('__battle.getRun().potions.length') === controls.potions.length - 1);
  }
  await evaluate(`__battle.startBattleFormation(['hound','guard','cultist','hound','wraith'],12345)`);
  await ready();
  await wait(`!document.querySelector('#battleVsTitle')?.offsetWidth`, '低动效标题消失');
  await click('#stage .actor.enemy[data-idx="1"]');
  check('720p 五敌点击切换目标并刷新目标标记',await evaluate(`__battle.getState().targetIdx===1 && !!document.querySelector('.actor.enemy.targeted[data-idx="1"]')`));
  const pack = await evaluate(`(() => {
    const selectors = ['#playerPanel','#runHud','#enemyPanel','#multiIntentBar','.actor.player','.actor.enemy:not(.dead)'];
    return [...document.querySelectorAll(selectors.join(','))].map(e=>{const r=e.getBoundingClientRect();return [e.id||e.dataset.uid, ...[r.left,r.top,r.right,r.bottom].map(Math.round)]});
  })()`);
  check('720p 编队与信息条无越界',pack.every(([,x,y,x2,y2])=> x>=0 && y>=0 && x2<=1280 && y2<=720),pack);
  if(process.argv.includes('--extra')) await shot('10_战斗界面_多敌选中_1280x720');
}

session(test).then(() => {
  console.log(`战斗界面检查 ${checks - failures.length}/${checks}；截图：${output}`);
  if (failures.length) process.exitCode = 1;
}).catch(error => { console.error(error); process.exitCode = 1; });

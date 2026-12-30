'use strict';

// Node 22+ and a desktop Chromium. Run from game with:
// node tests/qa-hunt-20261229.js --out <directory> [--only 2,4,17] [--headless]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { setTimeout: delay } = require('node:timers/promises');

const args = process.argv.slice(2);
const option = (key, fallback) => args.includes(key) ? args[args.indexOf(key) + 1] : fallback;
const root = path.resolve(__dirname, '..');
const out = path.resolve(option('--out', '') || fs.mkdtempSync(path.join(os.tmpdir(), 'ember-qa-evidence-')));
const from = Number(option('--from', 1));
const to = Number(option('--to', 50));
const only = option('--only', '').split(',').map(Number).filter(Boolean);
const headless = args.includes('--headless');
const cases = new Map();
const issues = [];
const entry = (id, run) => cases.set(id, run);
const code = id => 'TC-' + String(id).padStart(2, '0');
const format = value => typeof value === 'string' ? value : JSON.stringify(value);
const check = (pass, evidence) => ({ status: pass ? '通过' : 'BUG', evidence: format(evidence) });
const skipped = evidence => ({ status: '无法验证', evidence: format(evidence) });
const missileColdLoadTimeout = '余烬飞弹：等待测试页面及被延迟的图集请求超时';
let browser, server, profile, socket, origin, eventHook;
let nextCommand = 0;
const pending = new Map();
const children = [];

async function until(probe, timeout = 12000, message = '等待浏览器状态超时') {
  const end = Date.now() + timeout;
  do {
    const value = await probe();
    if (value) return value;
    await delay(40);
  } while (Date.now() < end);
  throw new Error(message);
}

function cdp(method, params = {}, timeout = 20000) {
  const id = ++nextCommand;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(method + ' 超时'));
    }, timeout);
    pending.set(id, { resolve, reject, timer });
    socket.send(JSON.stringify({ id, method, params }));
  });
}

async function js(fn, ...params) {
  const expression = typeof fn === 'string' ? fn : '(' + fn + ')(...' + JSON.stringify(params) + ')';
  const value = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true });
  if (value.exceptionDetails) throw new Error(value.exceptionDetails.exception?.description || value.exceptionDetails.text);
  return value.result.value;
}

const read = () => js(() => QA.snapshot());
async function shot(name) {
  const { data } = await cdp('Page.captureScreenshot', { format: 'png', fromSurface: true });
  fs.writeFileSync(path.join(out, name + '.png'), Buffer.from(data, 'base64'));
}

async function start() {
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'results.log'), '');
  const probe = net.createServer();
  const port = await new Promise(resolve => probe.listen(0, '127.0.0.1', () => {
    const port = probe.address().port;
    probe.close(() => resolve(port));
  }));
  origin = 'http://127.0.0.1:' + port;
  server = spawn(process.execPath, [path.join(__dirname, 'serve-game.js'), String(port)], { windowsHide: true });
  children.push(server);
  await until(async () => (await fetch(origin).catch(() => null))?.ok, 8000, '本地测试服务器启动失败');
  const executable = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome', '/usr/bin/chromium'
  ].filter(Boolean).find(file => fs.existsSync(file));
  assert(executable, '未找到 Chromium。可设置 CHROME_PATH');
  profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ember-qa-chrome-'));
  const browserArgs = [
    '--no-first-run', '--no-default-browser-check', '--mute-audio', '--disable-extensions',
    '--disable-gpu', '--remote-debugging-port=0', '--window-size=1560,960',
    '--user-data-dir=' + profile, 'about:blank'
  ];
  if (headless) browserArgs.unshift('--headless=new');
  browser = spawn(executable, browserArgs);
  children.push(browser);
  let stderr = '';
  browser.stderr.on('data', data => { stderr = (stderr + data).slice(-6000); });
  const devTools = await until(() => {
    if (browser.exitCode !== null) throw new Error('Chrome 退出 ' + browser.exitCode + '\n' + stderr);
    try { return fs.readFileSync(path.join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch { return null; }
  }, 10000, '未发现 Chrome 调试端口');
  const tabs = await (await fetch('http://127.0.0.1:' + devTools + '/json/list')).json();
  socket = new WebSocket(tabs.find(tab => tab.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
  socket.addEventListener('message', ({ data }) => {
    const msg = JSON.parse(data);
    if (msg.id) {
      const command = pending.get(msg.id);
      if (!command) return;
      pending.delete(msg.id);
      clearTimeout(command.timer);
      if (msg.error) command.reject(new Error(msg.error.message));
      else command.resolve(msg.result);
      return;
    }
    if (msg.method === 'Runtime.exceptionThrown') issues.push({ exception: msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text });
    if (msg.method === 'Network.responseReceived' && msg.params.response.status === 404) issues.push({ status: 404, url: msg.params.response.url });
    if (eventHook) eventHook(msg);
  });
  await cdp('Page.enable');
  await cdp('Runtime.enable');
  await cdp('Network.enable');
  await cdp('Page.addScriptToEvaluateOnNewDocument', { source: '(' + browserHelpers + ')()' });
  await navigate();
  await viewport(1560, 960);
}

async function navigate() {
  const previous = await js(() => performance.timeOrigin).catch(() => null);
  await cdp('Page.navigate', { url: origin + '/index.html' });
  await until(() => js(last => performance.timeOrigin !== last && document.readyState === 'complete' && typeof __battle !== 'undefined' && !!window.QA, previous).catch(() => false));
}

async function viewport(width, height, deviceScaleFactor = 1, mobile = false) {
  await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile });
}

function browserHelpers() {
  window.__CB_NO_STORY__ = true;
  const get = selector => document.querySelector(selector);
  const all = selector => [...document.querySelectorAll(selector)];
  const sleep = time => new Promise(resolve => setTimeout(resolve, time));
  const show = selector => get(selector)?.classList.contains('show') || false;
  const rect = el => {
    const { x, y, width, height } = el.getBoundingClientRect();
    return { x, y, width, height };
  };
  const center = el => {
    const r = rect(el);
    return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
  };
  const card = (id, index) => ({ id, uid: 'qa-' + index });
  const hand = (ids, energy = 20) => {
    __battle.setState({ hand: ids.map(card), drawPile: [], discardPile: [], energy });
  };
  const setup = (ids = ['hound'], cards = ['zhanhun'], anim = 'off', energy = 20) => {
    __battle.closeTutorial(true);
    __battle.closeMetaViews();
    __battle.closeSettings();
    hideSavePrompt();
    get('#v30NoticeOk')?.click();
    Run = null;
    __battle.setAnim(anim);
    __battle.startBattleFormation(ids, 20261229);
    hand(cards, energy);
  };
  const foe = (index = 0) => S.enemies[index];
  const target = (index = 0) => actorElForEnemy(foe(index));
  const set = (unit, values) => {
    if (values.status) values = { ...values, status: { ...unit.status, ...values.status } };
    Object.assign(unit, values);
    UI.renderAll();
  };
  const saves = () => ({
    active: localStorage.getItem(CardSave.ACTIVE_SLOT_KEY),
    slots: CardSave.listSaveSlots().map(s => CardSave.readSlotRaw(s.slot))
  });
  const intent = (index, values) => set(foe(index), { intent: { name: 'QA', ...values } });
  const snapshot = () => ({
    energy: S.energy, turn: S.turn, turnNo: S.turnNo, over: S.over, resolving,
    hand: S.hand.map(c => c.uid), draw: S.drawPile.map(c => c.uid), discard: S.discardPile.map(c => c.uid),
    hp: S.player.hp, block: S.player.block, shield: S.player.emberShield || 0,
    foes: S.enemies.map(e => ({ id: e.id, uid: e.uid, hp: e.hp, block: e.block, phase: e.phase, scorch: e.status.scorch })),
    stats: { ...S.stats },
    results: all('.show').map(e => e.id).filter(Boolean)
  });
  const observeFx = () => {
    const log = [];
    const seen = new WeakMap();
    const svg = get('#projectileFxSvg');
    const selector = '.ember-missile-stage:not(.ember-missile-impact-glow)';
    const track = el => {
      if (seen.has(el)) return seen.get(el);
      const firstFrame = el.dataset.frame;
      const row = { stage: el.dataset.stage, mode: el.dataset.mode, at: performance.now(),
        frames: firstFrame == null ? [] : [Number(firstFrame)], rect: el.isConnected ? viewportRect(el) : null, opacity: [] };
      seen.set(el, row);
      log.push(row);
      return row;
    };
    const visit = (node, fn) => {
      if (node.nodeType !== 1) return;
      if (node.matches(selector)) fn(node);
      node.querySelectorAll(selector).forEach(fn);
    };
    const observer = new MutationObserver(records => {
      records.forEach(m => {
        m.addedNodes.forEach(n => visit(n, track));
        m.removedNodes.forEach(n => visit(n, e => { track(e).end = performance.now(); }));
        if (m.type === 'attributes' && m.target.matches(selector)) {
          const row = track(m.target);
          if (m.attributeName === 'data-frame') row.frames.push(Number(m.target.dataset.frame));
          if (m.attributeName === 'style' && row.opacity.length < 30) row.opacity.push(Number(m.target.style.opacity));
        }
      });
    });
    observer.observe(svg, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-frame', 'style'] });
    QA.fxObserver?.disconnect();
    QA.fxObserver = observer;
    QA.fx = log;
  };
  const viewportRect = group => {
    const sprite = group.firstElementChild;
    const screen = group.getScreenCTM();
    const top = new DOMPoint(sprite.x.baseVal.value, sprite.y.baseVal.value).matrixTransform(screen);
    const bottom = new DOMPoint(sprite.x.baseVal.value + sprite.width.baseVal.value, sprite.y.baseVal.value + sprite.height.baseVal.value).matrixTransform(screen);
    return { x: Math.min(top.x, bottom.x), y: Math.min(top.y, bottom.y), width: Math.abs(bottom.x - top.x), height: Math.abs(bottom.y - top.y) };
  };
  window.QA = { get, all, show, rect, center, sleep, card, hand, setup, foe, target, set, intent, saves, snapshot, observeFx, viewportRect };
}

async function begin(ids = ['hound'], cards = ['zhanhun'], anim = 'off', energy = 20) {
  if (!headless) await cdp('Page.bringToFront');
  await js((...args) => QA.setup(...args), ids, cards, anim, energy);
  await delay(120);
}

async function mouse(type, point, buttons = 0) {
  await cdp('Input.dispatchMouseEvent', { type, ...point, button: type === 'mouseMoved' && !buttons ? 'none' : 'left', buttons, clickCount: 1 });
}

async function click(point) {
  await mouse('mouseMoved', point);
  await mouse('mousePressed', point, 1);
  await mouse('mouseReleased', point);
}

async function dragCard() {
  const { card, target } = await js(() => ({
    card: QA.center(QA.get('#handArea .card')), target: QA.center(QA.target())
  }));
  await mouse('mouseMoved', card);
  await delay(180);
  await mouse('mousePressed', card, 1);
  await delay(45);
  await mouse('mouseMoved', { x: (card.x + target.x) >> 1, y: (card.y + target.y) >> 1 }, 1);
  await delay(45);
  await mouse('mouseMoved', target, 1);
  await delay(60);
  return target;
}

entry(1, async () => {
  await begin(['hound'], ['zhanhun'], 'off', 1);
  const before = await read();
  await js(() => __battle.playCard(0));
  const after = await read();
  return check(after.energy === 0 && after.hand.length === 0 && after.foes[0].hp === before.foes[0].hp - 6, {
    energy: [before.energy, after.energy], hand: [before.hand.length, after.hand.length], hp: [before.foes[0].hp, after.foes[0].hp]
  });
});

entry(2, async () => {
  await begin(['hound'], ['zhanhun'], 'full', 0);
  await until(() => js(() => {
    const card = QA.get('#handArea .card');
    const { x, y } = QA.center(card);
    const target = QA.center(QA.target());
    return document.elementFromPoint(x, y)?.closest('.card') === card && !card.closest('[inert]') &&
      target.x >= 0 && target.x < innerWidth && target.y >= 0 && target.y < innerHeight &&
      !QA.get('#game').getAnimations().some(a => a.playState === 'running');
  }), 5000, '手牌中心没有命中可交互卡牌');
  const before = await js(() => ({ ...QA.snapshot(), card: QA.rect(QA.get('#handArea .card')) }));
  await js(() => {
    window.qaPointer = [];
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'gotpointercapture', 'lostpointercapture', 'pointercancel']) {
      document.addEventListener(type, e => window.qaPointer.push([type, e.target.closest('.card')?.dataset.uid, e.clientX, e.clientY]), true);
    }
  });
  const target = await dragCard();
  const moving = await js(() => ({ moved: drag?.moved, hasDrag: !!drag, rect: QA.rect(QA.get('#handArea .card')) }));
  if (moving.hasDrag) await shot('TC-02-drag');
  await mouse('mouseReleased', target);
  await delay(500);
  const after = await js(() => ({ ...QA.snapshot(), card: QA.rect(QA.get('#handArea .card')), dragging: !!drag, pointer: window.qaPointer }));
  await shot('TC-02-return');
  const back = Math.abs(before.card.x - after.card.x) < 12 && Math.abs(before.card.y - after.card.y) < 12;
  const evidence = { energy: after.energy, hp: after.foes[0].hp, back, dragging: after.dragging, moving, pointer: after.pointer, card: [before.card, after.card] };
  if (!moving.moved) return skipped(evidence);
  return check(back && !after.dragging && after.energy === before.energy && after.foes[0].hp === before.foes[0].hp && after.hand[0] === before.hand[0], evidence);
});

entry(3, async () => {
  await begin(['hound'], ['yujin', 'yujin'], 'full');
  const data = await js(async () => {
    const inst = S.hand[0];
    const before = QA.snapshot();
    const first = playCard(inst);
    const inFlight = resolving;
    const repeats = [];
    for (let i = 0; i < 5; i++) repeats.push(await playCard(inst));
    await first;
    return { before, after: QA.snapshot(), inFlight, repeats };
  });
  const { before, after, inFlight, repeats } = data;
  return check(inFlight && repeats.every(v => v === false) && before.energy - after.energy === 1 && before.foes[0].hp - after.foes[0].hp === 5 && after.discard.length === 1, {
    inFlight, repeats, energy: [before.energy, after.energy], hp: [before.foes[0].hp, after.foes[0].hp], discard: after.discard
  });
});

entry(4, async () => {
  await begin(['hound'], ['yujin'], 'full');
  await js(() => {
    QA.intent(0, { type: 'block', value: 0 });
    window.qaCast = __battle.playCard(0);
    for (let i = 0; i < 5; i++) QA.get('#endTurn').click();
  });
  const during = await js(() => ({ turn: S.turn, count: S.turnNo, hp: QA.foe().hp, resolving,
    pending: !!S.endTurnPending, label: QA.get('#endTurn').textContent, disabled: QA.get('#endTurn').disabled }));
  await shot('TC-04-pending');
  const afterCard = await js(async () => {
    await window.qaCast;
    return QA.snapshot();
  });
  await until(() => js(initial => S.turn === 'player' && S.turnNo > initial, during.count));
  await delay(400);
  const next = await read();
  await shot('TC-04-after-one-click');
  await begin(['hound'], ['yujin'], 'full');
  const lethal = await js(async () => {
    QA.set(QA.foe(), { hp: 1 });
    const initial = S.turnNo;
    const cast = __battle.playCard(0);
    QA.get('#endTurn').click();
    await cast;
    return { over: S.over, turn: S.turn, initial, count: S.turnNo, pending: !!S.endTurnPending,
      discarded: S.discardPile.map(card => card.id) };
  });
  await begin(['hound'], ['zhanhun'], 'full');
  const stale = await js(async () => {
    const oldCast = __battle.playCard(0);
    QA.get('#endTurn').click();
    QA.setup(['hound'], ['yujin'], 'full');
    QA.intent(0, { type: 'block', value: 0 });
    const newCast = __battle.playCard(0);
    QA.get('#endTurn').click();
    await oldCast;
    const duringNew = { resolving, pending: !!S.endTurnPending, turn: S.turn };
    await newCast;
    return { ...duringNew, newTurn: S.turn, damage: S.stats.dmgDealt };
  });
  return check(during.resolving && during.pending && during.disabled && during.label === '等待出牌结算' && during.turn === 'player' && during.hp === 60 &&
    afterCard.foes[0].hp === 55 && afterCard.discard.includes('qa-0') && next.turnNo === during.count + 1 && next.turn === 'player' &&
    lethal.over && lethal.turn === 'over' && lethal.count === lethal.initial && !lethal.pending && lethal.discarded.includes('yujin') &&
    stale.resolving && stale.pending && stale.turn === 'player' && stale.newTurn === 'enemy' && stale.damage === 5,
  { during, afterCard: { hp: afterCard.foes[0].hp, discarded: afterCard.discard }, next: [next.turn, next.turnNo], lethal, stale });
});

entry(5, async () => {
  await begin(['hound']);
  const d = await js(async () => {
    QA.set(QA.foe(), { hp: 1, status: { burn: 1 } });
    QA.intent(0, { type: 'attack', value: 50 });
    const hp = S.player.hp;
    await endTurn();
    return { hp, finalHp: S.player.hp, foeHp: QA.foe().hp, over: S.over, turn: S.turn };
  });
  return check(d.hp === d.finalHp && d.foeHp === 0 && d.over, d);
});

entry(6, async () => {
  const aoe = await js(() => Object.keys(CARDS).find(id => CARDS[id].aoe && CARDS[id].dmg));
  await begin(['hound', 'guard'], [aoe]);
  const d = await js(async () => {
    const initial = S.turnNo;
    S.enemies.forEach(e => QA.set(e, { hp: 1, block: 0 }));
    await __battle.playCard(0);
    return { ...QA.snapshot(), initial };
  });
  return check(d.over && d.turn === 'over' && d.turnNo === d.initial && d.foes.every(e => e.hp === 0) && d.stats.kills === 2, {
    aoe, enemies: d.foes, turn: [d.turn, d.turnNo], kills: d.stats.kills
  });
});

entry(7, async () => {
  await begin(['hound']);
  const d = await js(async () => {
    QA.set(S.player, { hp: 1, block: 0, status: { thorns: 1 } });
    QA.set(QA.foe(), { hp: 1, block: 0 });
    QA.intent(0, { type: 'attack', value: 10 });
    const terminal = QA.get('#result');
    let count = 0;
    const observer = new MutationObserver(records => { count += records.filter(r => !r.oldValue.split(' ').includes('show')).length; });
    observer.observe(terminal, { attributeFilter: ['class'], attributeOldValue: true });
    await endTurn();
    checkEnd();
    await QA.sleep(50);
    observer.disconnect();
    return { hp: S.player.hp, foe: QA.foe().hp, turn: S.turn, title: QA.get('#resultTitle').textContent.replace(/\s/g, ''), count };
  });
  return check(d.hp === 0 && d.foe === 0 && d.turn === 'over' && d.title === '胜利' && d.count === 1, d);
});

entry(8, async () => {
  await begin();
  const d = await js(() => {
    S.hand = Array.from({ length: 10 }, (_, i) => QA.card('zhanhun', i));
    S.drawPile = [QA.card('zhanhun', 10), QA.card('zhanhun', 11)];
    drawCards(2);
    return QA.snapshot();
  });
  return check(d.hand.length === 10 && d.draw.length === 0 && new Set([...d.hand, ...d.discard]).size === 12, {
    hand: d.hand.length, draw: d.draw.length, discard: d.discard
  });
});

entry(9, async () => {
  const d = await js(() => [1, 2, 3, 4].map(seed => {
    QA.setup();
    rand = RULES.mulberry32(seed);
    S.discardPile = Array.from({ length: 6 }, (_, i) => QA.card('zhanhun', i + 1));
    const drawn = drawCards(6).map(c => c.uid);
    return { seed, drawn, remaining: S.discardPile.length };
  }));
  return check(d.every(x => new Set(x.drawn).size === 6 && x.remaining === 0) && new Set(d.map(x => x.drawn.join())).size > 1, d);
});

for (const [id, hit, expected] of [[10, 7, 0], [11, 11, 4]]) {
  entry(id, async () => {
    await begin();
    const d = await js(value => {
      QA.set(S.player, { emberShield: 7, block: 0 });
      const hp = S.player.hp;
      const result = applyDamage(S.player, value, $('playerActor'));
      return { hit: value, hpBefore: hp, hpAfter: S.player.hp, shield: S.player.emberShield, result };
    }, hit);
    return check(d.shield === 0 && d.hpBefore - d.hpAfter === expected && d.result.shieldAbsorbed === 7, d);
  });
}

entry(12, async () => {
  await begin(['hound'], ['shahen', 'shahen', 'shahen', 'shahen']);
  const d = await js(async () => {
    const stacks = [];
    for (let i = 0; i < 4; i++) {
      await __battle.playCard(0);
      stacks.push(QA.foe().status.scorch);
    }
    QA.intent(0, { type: 'block', value: 0 });
    const hp = QA.foe().hp;
    await endTurn();
    return { stacks, final: QA.foe().status.scorch, loss: hp - QA.foe().hp };
  });
  return check(d.stacks.join() === '2,4,5,5' && d.final === 0 && d.loss === 10, d);
});

entry(13, async () => {
  const multihit = await js(() => Object.keys(CARDS).find(id => CARDS[id].hits > 1 && !CARDS[id].aoe));
  await begin(['hound', 'guard'], [multihit]);
  const d = await js(async () => {
    QA.set(QA.foe(), { hp: 1, block: 0 });
    const before = QA.foe(1).hp;
    await __battle.playCard(0);
    return { foes: QA.snapshot().foes, untouched: QA.foe(1).hp === before, kills: S.stats.kills };
  });
  return check(d.foes[0].hp === 0 && d.untouched && d.kills === 1, { multihit, ...d });
});

entry(14, async () => {
  const formations = [];
  try {
    for (const [width, height] of [[1280, 720], [1920, 1080]]) {
      await viewport(width, height);
      for (const count of [4, 5]) {
        await begin(['hound', 'guard', 'hound', 'guard', 'hound'].slice(0, count));
        const d = await js(async n => {
          const initial = S.enemies.map(e => e.uid);
          if (n === 5) {
            S.enemies.forEach((_, i) => QA.intent(i, i === 0
              ? { type: 'summon', summonId: 'hound', maxMinions: 2, count: 1 }
              : { type: 'block', value: 0 }));
            await endTurn();
          }
          const actors = S.enemies.map(actorElForEnemy);
          const boxes = actors.map(QA.rect);
          const overlaps = boxes.flatMap((a, i) => boxes.slice(i + 1).map((b, j) => ({
            pair: [i, i + j + 1], area: Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) *
              Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y))
          }))).filter(x => x.area > 4);
          const targets = actors.map(el => {
            const point = QA.center(el.querySelector('img'));
            return { point, uid: el.dataset.uid, dragHit: enemyActorAtPoint(point.x, point.y)?.uid };
          });
          return { initial, final: S.enemies.map(e => e.uid), block: QA.foe().block, overlaps, targets };
        }, count);
        for (const target of d.targets) {
          await click(target.point);
          target.clickHit = await js(() => S.targetUid);
        }
        await shot(`TC-14-${count}-enemies-${width}`);
        formations.push({ width, height, count, ...d });
      }
    }
  } finally {
    await viewport(1560, 960);
  }
  return check(formations.every(d => d.initial.join() === d.final.join() && d.final.length === d.count &&
    (d.count === 4 || d.block === 6) && d.overlaps.length === 0 && d.targets.every(t => t.clickHit === t.uid && t.dragHit === t.uid)), formations);
});

entry(15, async () => {
  await begin(['noctking'], ['zhanhun', 'zhanhun', 'zhanhun'], 'full');
  const d = await js(async () => {
    const phase = () => QA.foe().phase;
    const e = QA.foe();
    const result = [];
    for (const ratio of [0.66, 0.33]) {
      QA.set(e, { hp: Math.floor(e.maxHp * ratio) + 1, block: 0 });
      const hp = e.hp;
      const cast = __battle.playCard(0);
      const concurrent = await __battle.playCard(0);
      await cast;
      result.push({ phase: phase(), hp, after: e.hp, concurrent, intent: e.intent?.type, portrait: e.portrait });
    }
    return result;
  });
  return check(d.every((x, i) => x.phase === i + 2 && x.hp - x.after === 6 && x.concurrent === false && !!x.intent), d);
});

entry(16, async () => {
  await begin(['hound'], ['yujin', 'yujin', 'yujin'], 'full');
  const d = await js(async () => {
    await Promise.all(Object.values(emberMissileAtlases).map(a => a.decoded));
    QA.observeFx();
    const times = [];
    for (let i = 0; i < 3; i++) {
      const at = performance.now();
      await __battle.playCard(0);
      times.push(Math.round(performance.now() - at));
    }
    await QA.sleep(2900);
    const charges = QA.fx.filter(x => x.stage === 'charge');
    const residuals = QA.fx.filter(x => x.stage === 'residual');
    return { times, overlap: charges.slice(1).map((next, i) => Math.round(residuals[i]?.end - next.at)),
      ready: Object.values(emberMissileAtlases).map(a => [a.ready, a.image.naturalWidth]), stages: Object.fromEntries(['charge', 'projectile', 'impact', 'residual'].map(stage => [stage,
      QA.fx.filter(x => x.stage === stage).map(x => ({ frames: new Set(x.frames).size, removed: !!x.end }))
    ])), hp: QA.foe().hp, remaining: QA.all('.ember-missile-stage').length };
  });
  return check(Object.values(d.stages).every(list => list.length === 3 && list.every(x => x.frames > 1 && x.removed)) &&
    d.overlap.length === 2 && d.overlap.every(x => x > 0) && d.hp === 45 && d.remaining === 0, d);
});

entry(17, async () => {
  await begin(['hound', 'guard'], ['yujin', 'yujin'], 'full');
  await js(async () => {
    await Promise.all(Object.values(emberMissileAtlases).map(a => a.decoded));
    QA.observeFx();
  });
  const targets = [];
  const impacts = [];
  for (let i = 0; i < 2; i++) {
    await js(index => __battle.selectTarget(index), i);
    await delay(1300);
    const before = await js(index => {
      const image = QA.target(index).querySelector('img');
      const r = QA.rect(image);
      window.qaCast = __battle.playCard(0);
      return { x: r.x + r.width / 2, height: r.height, hp: QA.foe(index).hp };
    }, i);
    const impact = await until(() => js(index => {
      const list = QA.all('.ember-missile-impact');
      const stage = list.at(-1);
      if (!stage || QA.fx.filter(r => r.stage === 'impact').length !== index + 1 || Number(stage.dataset.frame) < 7) return false;
      const r = QA.viewportRect(stage);
      const image = QA.target(index).querySelector('img');
      const target = QA.rect(image);
      return { x: r.x + r.width * 264.5 / 512, width: r.width, targetX: target.x + target.width / 2, targetHeight: target.height };
    }, i));
    await shot('TC-17-target-' + (i + 1));
    await js('window.qaCast');
    const hp = await js(index => QA.foe(index).hp, i);
    impacts.push(impact);
    targets.push({ ...before, loss: before.hp - hp });
  }
  const correct = targets.every((t, i) => {
    const r = impacts[i];
    return Math.abs(r.x - r.targetX) < r.targetHeight * .25 && Math.abs(r.width / r.targetHeight - 1.05 * 512 / 325) < .2 && t.loss === 5;
  });
  return check(correct && impacts.length === 2, { targeting: '单体牌，两张牌分别指定两个目标', targets, impacts });
});

entry(18, async () => {
  await begin(['hound'], ['yujin', 'yujin'], 'full');
  await delay(1300);
  const records = [];
  for (const side of ['left', 'right']) {
    const d = await js(which => {
      const image = QA.target().querySelector('img');
      image.style.translate = '';
      const r = QA.rect(image);
      const targetX = which === 'left' ? r.width * .22 : innerWidth - r.width * .22;
      image.style.translate = (targetX - (r.x + r.width / 2)) + 'px 0';
      QA.observeFx();
      window.qaCast = __battle.playCard(0);
      return { targetX, width: innerWidth };
    }, side);
    const impact = await until(() => js(() => {
      const stage = QA.get('.ember-missile-impact');
      if (!stage || Number(stage.dataset.frame) < 9) return false;
      const { x, width } = QA.viewportRect(stage);
      // Peak opaque body occupies x=105..424 in the 512px atlas tile.
      const start = x + width * 105 / 512, end = x + width * 424 / 512;
      const bounds = QA.get('#projectileFxSvg').getBoundingClientRect();
      return { x, width, frame: Number(stage.dataset.frame), visible: Math.max(0, Math.min(innerWidth, bounds.right, end) - Math.max(0, bounds.left, start)) / (end - start) };
    }));
    await shot('TC-18-' + side);
    await js('window.qaCast');
    records.push({ side, ...d, impact });
    await delay(2800);
  }
  return check(records.every(x => x.impact.visible >= .25), records);
});

entry(19, async () => {
  await cdp('Network.setBypassServiceWorker', { bypass: true });
  await cdp('Network.setCacheDisabled', { cacheDisabled: true });
  const runs = [];
  try {
    for (const { name, stage, anim, delayed, missing } of [
      { name: 'all-slow', stage: '*', anim: 'full', delayed: 4 },
      { name: 'one-slow-lite', stage: 'residual', anim: 'lite', delayed: 1 },
      { name: 'one-missing', stage: 'impact', anim: 'full', delayed: 1, missing: true }
    ]) {
      const requests = new Map();
      eventHook = msg => {
        if (msg.method === 'Fetch.requestPaused') requests.set(msg.params.requestId, msg.params.request.url);
      };
      await cdp('Fetch.enable', { patterns: [{ urlPattern: '*ember-missile-' + stage + '-512.webp' }] });
      const url = origin + '/index.html?qa=' + name;
      await cdp('Page.navigate', { url });
      await until(() => new Set(requests.values()).size >= delayed && js((href, count) => location.href === href &&
        typeof __battle !== 'undefined' && Object.values(emberMissileAtlases).filter(a => !a.ready).length === count, url, delayed).catch(() => false),
      20000, missileColdLoadTimeout);
      const before = await js(async level => {
        QA.setup(['hound'], ['yujin', 'yujin'], level);
        // Let the battle layout and eager image decoding settle while the selected
        // atlas requests are still paused. Measure the cast against a live frame clock.
        let previous = performance.now();
        let stableFrames = 0;
        const deadline = previous + 3000;
        while (stableFrames < 6) {
          const now = await new Promise(requestAnimationFrame);
          stableFrames = now - previous < 45 ? stableFrames + 1 : 0;
          if (now > deadline) throw new Error('冷加载出牌前的浏览器帧率未稳定');
          previous = now;
        }
        QA.observeFx();
        const ready = Object.values(emberMissileAtlases).filter(a => a.ready).length;
        window.qaCast = __battle.playCard(0);
        return ready;
      }, anim);
      // Capture late in the effect so screenshot capture cannot stall the brief charge or flight.
      await until(() => js(() => QA.fx.some(x => x.stage === 'residual' && new Set(x.frames).size >= 2) ||
        (!resolving && !QA.get('.fireball-impact'))));
      if (await js(() => !!QA.get('.ember-missile-residual[data-mode="fallback"]'))) await shot('TC-19-' + name);
      for (const requestId of requests.keys()) {
        if (missing) await cdp('Fetch.failRequest', { requestId, errorReason: 'Failed' });
        else await cdp('Fetch.continueRequest', { requestId });
      }
      eventHook = null;
      await cdp('Fetch.disable');
      const casts = await js(async () => {
        const observeUntilClean = async () => {
          const deadline = performance.now() + 3800;
          while (performance.now() < deadline && QA.get('.fireball-flight-layer, .fireball-impact, .ember-missile-stage')) {
            await QA.sleep(40);
          }
        };
        const summarize = () => ({ hp: QA.foe().hp, stages: QA.fx.map(x => ({
          stage: x.stage, mode: x.mode, frames: new Set(x.frames).size, visible: x.rect?.width > 0, cleaned: !!x.end
        })) });
        await Promise.all(Object.values(emberMissileAtlases).map(a => a.decoded));
        const ready = Object.values(emberMissileAtlases).filter(a => a.ready).length;
        await window.qaCast;
        await observeUntilClean();
        const cold = summarize();
        QA.observeFx();
        await __battle.playCard(0);
        await observeUntilClean();
        return { ready, cold, second: summarize() };
      });
      runs.push({ name, before, delayed, missing: !!missing, ...casts });
    }
    const violations = [];
    const expectStages = (name, cast, mode, lite = false) => {
      if (cast.stages.map(x => x.stage).join() !== 'charge,projectile,impact,residual') violations.push(name + '阶段顺序');
      if (cast.stages.some(x => x.mode !== mode)) violations.push(name + '播放模式');
      if (cast.stages.some(x => !x.visible)) violations.push(name + '可见性');
      // The short lite charge can paint once on a busy cold-load frame. The visibility
      // check still requires a painted sprite. Full animation requires multiple frames.
      if (cast.stages.some(x => x.frames < (lite && x.stage === 'charge' ? 1 : 2))) violations.push(name + '帧数');
      if (cast.stages.some(x => !x.cleaned)) violations.push(name + '清理');
    };
    for (const run of runs) {
      if (run.before !== 4 - run.delayed || run.ready !== (run.missing ? 3 : 4)) violations.push(run.name + '加载状态');
      if (run.cold.hp !== 55 || run.second.hp !== 50) violations.push(run.name + '伤害');
      expectStages(run.name + '首发', run.cold, 'fallback', run.name === 'one-slow-lite');
      expectStages(run.name + '再发', run.second, run.missing ? 'fallback' : 'atlas');
    }
    return { ...check(!violations.length, runs), diagnostic: violations.join('、') };
  } finally {
    eventHook = null;
    await cdp('Fetch.disable');
    await cdp('Network.setCacheDisabled', { cacheDisabled: false });
    await cdp('Network.setBypassServiceWorker', { bypass: false });
  }
});

entry(20, async () => {
  if (headless) return skipped('需要桌面 Chrome 最小化实际窗口');
  await begin(['hound'], ['yujin'], 'full');
  const { windowId } = await cdp('Browser.getWindowForTarget');
  await js(() => {
    QA.observeFx();
    window.qaVisibility = [document.visibilityState];
    document.addEventListener('visibilitychange', () => window.qaVisibility.push(document.visibilityState));
    window.qaCast = __battle.playCard(0);
    return true;
  });
  await until(() => js(() => !!QA.get('.ember-missile-charge')));
  await shot('TC-20-before-minimize');
  try {
    await cdp('Browser.setWindowBounds', { windowId, bounds: { windowState: 'minimized' } });
    await delay(1800);
  } finally {
    await cdp('Browser.setWindowBounds', { windowId, bounds: { windowState: 'normal' } });
  }
  await cdp('Page.bringToFront');
  await delay(3000);
  const d = await js(() => ({
    visibility: window.qaVisibility, running: resolving, hp: QA.foe().hp,
    remaining: QA.all('.ember-missile-stage,.fireball-flight-layer,.fireball-impact').length, stages: QA.fx.map(x => x.stage)
  }));
  await shot('TC-20-restored');
  if (!d.visibility.includes('hidden')) return skipped(d);
  return check(!d.running && d.remaining === 0 && d.hp === 55, d);
});

async function timedMissile(rate) {
  await cdp('Emulation.setCPUThrottlingRate', { rate });
  await begin(['hound'], ['yujin'], 'full');
  return js(async () => {
    await Promise.all(Object.values(emberMissileAtlases).map(a => a.decoded));
    QA.observeFx();
    const start = performance.now();
    await __battle.playCard(0);
    const settle = Math.round(performance.now() - start);
    await QA.sleep(3000);
    const residual = QA.fx.find(x => x.stage === 'residual');
    const impact = QA.fx.find(x => x.stage === 'impact');
    return {
      settle, total: Math.round(residual?.end - start), tail: Math.round(residual?.end - impact?.at),
      frames: QA.fx.map(x => [x.stage, new Set(x.frames).size]), hp: QA.foe().hp
    };
  });
}

entry(21, async () => {
  try {
    const normal = await timedMissile(1);
    const slow = await timedMissile(4);
    return check(slow.hp === normal.hp && slow.frames.length === 4 && slow.frames.every(([, n]) => n > 1) &&
      Math.abs(normal.settle - slow.settle) <= 300 && Math.abs(normal.total - slow.total) <= 400, { normal, slow });
  } finally {
    await cdp('Emulation.setCPUThrottlingRate', { rate: 1 });
  }
});

entry(22, async () => {
  await begin(['hound', 'guard'], ['yujin', 'zhanhun'], 'full');
  const d = await js(async () => {
    await Promise.all(Object.values(emberMissileAtlases).map(a => a.decoded));
    QA.set(QA.foe(), { hp: 6, block: 0 });
    QA.observeFx();
    await __battle.playCard(0);
    for (let i = 0; i < 25 && !QA.get('.ember-missile-residual'); i++) await QA.sleep(40);
    const existed = !!QA.get('.ember-missile-residual');
    await __battle.playCard(0);
    const atDeath = QA.fx.find(x => x.stage === 'residual');
    const hp = QA.foe().hp;
    await QA.sleep(2600);
    return { hp, existed, remaining: QA.all('.ember-missile-residual').length,
      faded: atDeath?.opacity.some(x => x < .8), removed: !!atDeath?.end, deaths: S.stats.kills };
  });
  return check(d.hp === 0 && d.existed && d.faded && d.removed && d.remaining === 0 && d.deaths === 1, d);
});

async function cleanTitle(clearStorage = false) {
  if (clearStorage) await js(() => localStorage.clear());
  await navigate();
  await js(() => {
    QA.get('#v30NoticeOk')?.click();
    __battle.closeTutorial(true);
    __battle.setAnim('off');
  });
}

entry(23, async () => {
  await cleanTitle(true);
  const initial = await js(async () => {
    __battle.startRunChar('knight', 23023, 1);
    const saved = CardSave.readSave().run;
    const startHp = S.enemy.hp;
    QA.hand(['zhanhun']);
    await __battle.playCard(0);
    return { saved, startHp, hurtHp: S.enemy.hp };
  });
  await navigate();
  await until(() => js(() => QA.show('#savePrompt')));
  await shot('TC-23-resume');
  await js(() => QA.get('#saveContinue').click());
  const d = await js(() => ({ seed: Run.seed, node: Run.mapPos, ascension: Run.ascension, hp: S.enemy.hp, deck: Run.deck.length }));
  const x = initial.saved;
  return check(initial.hurtHp < initial.startHp && d.seed === x.seed && d.node === x.mapPos && d.ascension === x.ascension && d.hp === initial.startHp && d.deck === x.deck.length,
    { ...d, enemyHp: [initial.startHp, initial.hurtHp, d.hp] });
});

function seedFourSlots() {
  EmberRules.saveState({ ...EmberRules.emptyState(), extraSlot: true });
  const chars = Object.keys(RULES.CHARACTERS);
  return chars.map((charId, i) => {
    CardSave.setActiveSlot(i + 1);
    __battle.startRunChar(charId, 24000 + i, i);
    return { charId, seed: Run.seed, ascension: i, node: Run.mapPos };
  });
}

entry(24, async () => {
  await cleanTitle(true);
  const expected = await js(seedFourSlots);
  await navigate();
  const slots = await js(() => {
    __battle.openSlots();
    return CardSave.listSaveSlots().map(s => ({ slot: s.slot, valid: s.valid, resume: QA.get('.slot-card[data-slot="' + s.slot + '"] [data-act="use"]')?.textContent }));
  });
  await shot('TC-24-four-slots');
  const loaded = [];
  for (const s of slots) {
    loaded.push(await js(slot => {
      __battle.showTitle();
      __battle.openSlots();
      QA.get('.slot-card[data-slot="' + slot + '"] [data-act="use"]')?.click();
      return { charId: Run?.charId, seed: Run?.seed, ascension: Run?.ascension, node: Run?.mapPos };
    }, s.slot));
  }
  return check(slots.length === 4 && slots.every(s => s.valid && s.resume) && JSON.stringify(loaded) === JSON.stringify(expected), { slots, loaded });
});

entry(25, async () => {
  await cleanTitle(true);
  await js(() => localStorage.setItem(CardSave.SAVE_KEY, '{ broken json'));
  await navigate();
  const startup = await js(() => ({ title: QA.show('#titleScreen'), prompt: QA.show('#savePrompt') }));
  await js(() => __battle.openSlots());
  await shot('TC-25-corrupt-slot');
  const d = await js(() => ({
    corrupt: QA.get('.slot-card.corrupt')?.innerText, dataRetained: localStorage.getItem(CardSave.SAVE_KEY)
  }));
  return check(startup.title && !startup.prompt && d.corrupt?.includes('JSON') && d.dataRetained === '{ broken json', { ...startup, ...d });
});

entry(26, async () => {
  const filename = option('--v35-save', '');
  if (!filename) return skipped('请用 --v35-save 提供早期 v3.5 的实际导出档');
  await cleanTitle(true);
  const raw = fs.readFileSync(filename, 'utf8');
  const expected = JSON.parse(raw).run;
  const imported = await js(text => {
    __battle.openSlots();
    QA.get('.slot-card [data-act="import"][data-slot="1"]').click();
    QA.get('#saveIOText').value = text;
    QA.get('#saveIOImport').click();
    return { message: QA.get('#saveIOMsg').textContent, saved: !!CardSave.readSlot(1) };
  }, raw);
  await shot('TC-26-v35-import');
  if (!imported.saved) return check(false, imported);
  await navigate();
  const d = await js(() => {
    const prompt = QA.show('#savePrompt');
    if (prompt) QA.get('#saveContinue').click();
    return { prompt, seed: Run?.seed, charId: Run?.charId, node: Run?.mapPos, ascension: Run?.ascension,
      hp: Run?.hp, gold: Run?.gold, deck: Run?.deck, battleReady: !!S?.hand?.length && !S.over };
  });
  await shot('TC-26-v35-resume');
  return check(d.prompt && d.battleReady && d.seed === expected.seed && d.charId === expected.charId && d.node === expected.mapPos &&
    d.ascension === expected.ascension && d.hp === expected.hp && d.gold === expected.gold &&
    JSON.stringify(d.deck) === JSON.stringify(expected.deck), { imported, ...d });
});

entry(27, async () => {
  await cleanTitle(true);
  await js(seedFourSlots);
  const confirmation = await js(() => {
    Run = null;
    __battle.showTitle();
    window.qaBefore = QA.saves();
    QA.get('#titleStart').click();
    return { visible: QA.show('#overwriteView'), info: QA.get('#overwriteInfo').textContent, waiting: !Run,
      unchanged: JSON.stringify(QA.saves()) === JSON.stringify(window.qaBefore) };
  });
  await shot('TC-27-overwrite-confirmation');
  const round = await js(() => {
    const unchanged = () => JSON.stringify(QA.saves()) === JSON.stringify(window.qaBefore);
    QA.get('#overwriteCancel').click();
    const cancel = unchanged() && !QA.show('#overwriteView') && QA.show('#titleScreen');
    openSeedDialog();
    startCustomSeed('27127');
    const seedPrompt = QA.show('#overwriteView') && unchanged() && !Run;
    QA.get('#overwriteCancel').dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true }));
    const escape = unchanged() && !QA.show('#overwriteView') && QA.show('#seedView');
    startCustomSeed('27127');
    QA.get('#overwriteConfirm').click();
    const confirmed = QA.show('#mapView') && !QA.show('#seedView') && !QA.show('#overwriteView') && CardSave.readSave()?.run.seed === 27127;
    const beforeSecond = QA.saves();
    clearSave(2);
    localStorage.setItem(CardSave.slotKey(4), '{ damaged slot');
    __battle.showTitle();
    QA.get('#titleStart').click();
    const free = QA.show('#mapView') && CardSave.getActiveSlot() === 2 && CardSave.readSlot(2)?.run.seed === Run?.seed &&
      CardSave.readSlotRaw(4) === '{ damaged slot';
    return { cancel, seedPrompt, escape, confirmed, free,
      otherSlotsRetained: beforeSecond.slots.slice(0, 3).every((raw, i) => raw === window.qaBefore.slots[i]) };
  });
  const defeat = await js(() => {
    QA.get('.map-node.avail')?.click();
    endBattle('lose');
    const freeBefore = !CardSave.readSlotRaw(2);
    const visible = QA.show('#result');
    localStorage.setItem(CardSave.slotKey(2), window.qaBefore.slots[1]);
    const filled = JSON.stringify(QA.saves());
    QA.get('#restart').click();
    const asked = QA.show('#overwriteView') && QA.show('#result');
    QA.get('#overwriteCancel').click();
    const cancelled = !QA.show('#overwriteView') && QA.show('#result') && JSON.stringify(QA.saves()) === filled;
    clearSave(2);
    QA.get('#restart').click();
    return { visible, freeBefore, asked, cancelled, restarted: QA.show('#mapView') && !QA.show('#overwriteView') && CardSave.getActiveSlot() === 2 &&
      CardSave.readSlot(2)?.run.seed === Run?.seed };
  });
  return check(confirmation.visible && confirmation.waiting && confirmation.unchanged &&
    /存档槽 4.*灰烬行者.*进阶 3.*第 1 层/.test(confirmation.info) &&
    Object.values(round).every(Boolean) && Object.values(defeat).every(Boolean), { confirmation, round, defeat });
});

async function finishBoss(seed = 28028) {
  await js(s => {
    __battle.jumpToAct3('knight', s, 0);
    const boss = RULES.getRunMap(Run).rows.flat().find(n => n.kind === 'boss');
    __battle.jumpToMapNode(boss.id);
    S.enemies.forEach(e => { e.hp = 1; e.block = 0; });
    QA.hand(['huijin'], 9);
    window.qaCast = __battle.playCard(0);
    return true;
  }, seed);
  await until(async () => {
    return js(() => {
      const choice = QA.get('[data-v30-opt="rekindle"]:not([disabled])');
      if (choice && choice.offsetWidth) choice.click();
      else {
        const skip = QA.get('#v30StorySkip');
        const next = QA.get('#v30StoryNext');
        if (skip && !skip.hidden && skip.offsetWidth) skip.click();
        else if (next && !next.hidden && next.offsetWidth) next.click();
      }
      return QA.show('#result');
    });
  }, 15000, '最终首领结局未到达结算页');
}

entry(28, async () => {
  await cleanTitle(true);
  await finishBoss();
  await shot('TC-28-ending');
  const d = await js(() => {
    const win = QA.get('#resultTitle').textContent.replace(/\s/g, '');
    const awards = __battle.getAchievements();
    const history = __battle.getHistory().list[0];
    const hasSave = __battle.hasSave();
    QA.get('#restart').click();
    const title = QA.show('#titleScreen');
    if (title) QA.get('#titleStart').click();
    return { win, hasSave, title, seed: Run?.seed, chapter: Run?.chapter, floor: Run?.floor,
      wins: Run?.battlesWon, resultVisible: QA.show('#result'), ending: history?.endingId,
      earned: RULES.countAchievements(awards), retain: JSON.stringify(awards) === JSON.stringify(__battle.getAchievements()) };
  });
  return check(d.win === '胜利' && !d.hasSave && d.seed !== 28028 && d.chapter === 1 && d.floor === 0 && d.wins === 0 &&
    !d.resultVisible && !!d.ending && d.earned > 0 && d.retain, d);
});

entry(29, async () => {
  await cleanTitle(true);
  const before = await js(async () => {
    __battle.startRunChar('knight', 29029, 0);
    __battle.jumpToMapNode(RULES.getRunMap(Run).rows.flat().find(n => n.kind === 'boss').id);
    S.enemies.forEach(e => { e.hp = 1; e.block = 0; });
    QA.hand(['huijin'], 9);
    await __battle.playCard(0);
    return { award: __battle.getAchievements().unlocked.act1_clear, battles: Run.battlesWon };
  });
  await navigate();
  const d = await js(() => {
    const award = __battle.getAchievements().unlocked.act1_clear;
    const snapshot = JSON.stringify(__battle.getAchievements());
    QA.get('#saveContinue').click();
    return { award, retained: snapshot === JSON.stringify(__battle.getAchievements()), node: Run?.mapPos };
  });
  return check(!!before.award && JSON.stringify(before.award) === JSON.stringify(d.award) && d.retained, { before, after: d });
});

entry(30, async () => {
  await cleanTitle(true);
  const results = [];
  for (let chapter = 1; chapter <= 3; chapter++) {
    const map = await js(ch => {
      Run = RULES.makeRun(30030, 'knight');
      Run.chapter = ch;
      return RULES.getRunMap(Run);
    }, chapter);
    const kinds = [...new Set(map.rows.flat().map(n => n.kind))];
    for (const kind of kinds) {
      const d = await js(async (ch, targetKind) => {
        __battle.startRunMap(30030, 0);
        __battle.closeTutorial(true);
        Run.chapter = ch;
        const map = RULES.getRunMap(Run);
        const queue = [{ pos: null, path: [] }];
        const visited = new Set();
        let path = null;
        while (queue.length && !path) {
          const state = queue.shift();
          for (const node of RULES.reachableMapNodes(map, { ...Run, mapPos: state.pos, mapPath: state.path })) {
            if (node.kind === targetKind) { path = [...state.path, node.id]; break; }
            if (visited.has(node.id)) continue;
            visited.add(node.id);
            queue.push({ pos: node.id, path: [...state.path, node.id] });
          }
        }
        if (!path) return { reachable: false };
        const advanceStory = () => {
          const story = QA.get('#v30StoryView.show');
          if (!story) return;
          const choice = story.querySelector('[data-v30-opt]:not([disabled])');
          if (choice?.offsetWidth) choice.click();
          else if (QA.get('#v30StorySkip')?.offsetWidth) QA.get('#v30StorySkip').click();
          else QA.get('#v30StoryNext')?.click();
        };
        const waitFor = async fn => {
          for (let i = 0; i < 120; i++) {
            advanceStory();
            if (fn()) return true;
            await QA.sleep(35);
          }
          return false;
        };
        openMap();
        for (const id of path) {
          if (!await waitFor(() => QA.get('.map-node.avail[data-node="' + id + '"]'))) return { reachable: false, path, stoppedAt: id };
          const epoch = battleEpoch;
          QA.get('.map-node.avail[data-node="' + id + '"]').click();
          const entered = await waitFor(() => battleEpoch !== epoch || QA.show('#shop') || QA.show('#camp') || QA.show('#event'));
          if (!entered) return { entered, path, stoppedAt: id };
          if (QA.show('#event') && eventState?.special === 'elite_gift') {
            QA.get('#eventOpts button:not([disabled])')?.click();
            QA.get('#eventContinue').click();
            if (!await waitFor(() => epoch !== battleEpoch)) return { path, stoppedAt: id, eliteGift: true };
          }
          if (battleEpoch !== epoch) {
            S.enemies.forEach(e => { e.hp = 1; e.block = 0; });
            QA.hand(['huijin'], 9);
            await __battle.playCard(0);
            if (!await waitFor(() => QA.show('#result') || QA.show('#reward') || QA.show('#bossRelic'))) return { path, stoppedAt: id, settled: false };
            if (QA.show('#bossRelic')) pickBossRelic(pendingBossRelics[0]);
            if (QA.show('#reward')) skipReward();
          } else if (QA.show('#shop')) QA.get('#shopLeave').click();
          else if (QA.show('#camp')) {
            QA.get('#campRest').click();
            QA.get('#campContinue').click();
          } else if (QA.show('#event')) {
            QA.get('#eventOpts button:not([disabled])')?.click();
            QA.get('#eventContinue').click();
          }
          if (!await waitFor(() => QA.show('#mapView') || QA.show('#result'))) return { path, stoppedAt: id, finished: false };
        }
        return { path, completed: true, outcome: QA.show('#result') ? 'result' : 'map', chapterAfter: Run.chapter };
      }, chapter, kind);
      results.push({ chapter, kind, ...d });
    }
  }
  fs.writeFileSync(path.join(out, 'TC-30-routes.json'), JSON.stringify(results, null, 2));
  return check(results.every(x => x.completed) && new Set(results.map(x => x.kind)).size === 6, {
    perAct: [1, 2, 3].map(a => results.filter(x => x.chapter === a && x.completed).map(x => x.kind)),
    stopped: results.filter(x => !x.completed)
  });
});

entry(31, async () => {
  const d = await js(() => {
    return ['card', 'relic', 'remove'].map(what => {
      const checks = [-1, 0].map(delta => {
        const run = RULES.makeRun(31031, 'knight');
        const shop = RULES.rollShop(RULES.mulberry32(31031), run);
        const price = what === 'card' ? shop.cards[0].price : what === 'relic' ? shop.relic.price : shop.removePrice;
        assertShopPrice(price);
        run.gold = price + delta;
        const n = run.deck.length, r = run.relics.length;
        const result = what === 'card' ? RULES.shopBuyCard(run, shop, 0) : what === 'relic' ? RULES.shopBuyRelic(run, shop) :
          RULES.shopRemoveCard(run, shop, run.deck[0].uid);
        return { price, delta, ok: typeof result === 'boolean' ? result : !!result?.ok, gold: run.gold, cards: run.deck.length - n, relics: run.relics.length - r };
      });
      return { what, checks };
    });
    function assertShopPrice(price) {
      if (!Number.isFinite(price)) throw new Error('无法读取商店售价');
    }
  });
  return check(d.every(({ what, checks: [poor, exact] }) => !poor.ok && poor.gold === poor.price - 1 && !poor.cards && !poor.relics &&
    exact.ok && exact.gold === 0 && exact.cards === ({ card: 1, relic: 0, remove: -1 })[what] && exact.relics === Number(what === 'relic')), d);
});

entry(32, async () => {
  const d = await js(() => {
    __battle.startRunMap(32032, 0);
    __battle.closeTutorial(true);
    const node = RULES.getRunMap(Run).rows.flat().find(n => n.kind === 'camp');
    __battle.jumpToMapNode(node.id);
    Run.hp = Run.maxHp - 1;
    QA.get('#campRest').click();
    return { hp: Run.hp, max: Run.maxHp, message: QA.get('#campMsg').textContent };
  });
  await shot('TC-32-heal-cap');
  return check(d.hp === d.max && d.message.includes('回复 1'), d);
});

entry(33, async () => {
  const d = await js(() => {
    const cases = [];
    for (const [id, ev] of Object.entries(RULES.EVENTS)) {
      for (const opt of ev.options.filter(x => x.hpCost)) {
        Run = RULES.makeRun(33033, 'knight');
        Run.hp = opt.hpCost;
        eventState = { id, def: ev, done: false, msg: '', result: null };
        UI.renderEvent(eventState, Run);
        QA.get('#event').classList.add('show');
        const button = QA.get('#eventOpts [data-opt="' + opt.id + '"]') ||
          QA.all('#eventOpts button').find(b => Object.values(b.dataset).includes(opt.id));
        const r = eventChoose(opt.id);
        cases.push({ id, opt: opt.id, disabled: button?.disabled, hp: Run.hp, cost: opt.hpCost, rejected: r?.ok === false,
          alternative: QA.all('#eventOpts button:not([disabled])').length > 0 });
      }
    }
    return cases;
  });
  await shot('TC-33-hp-guard');
  return check(d.length > 0 && d.every(x => x.disabled && x.hp === x.cost && x.rejected && x.alternative), d);
});

entry(34, async () => {
  await cleanTitle(true);
  const d = await js(() => {
    __battle.startRunMap(34034, 0);
    __battle.closeTutorial(true);
    const node = QA.get('.map-node.avail');
    const id = node.dataset.node;
    const epoch = battleEpoch;
    for (let i = 0; i < 8; i++) node.click();
    return { selected: Run.mapPos, id, starts: battleEpoch - epoch, pos: Run.mapPath, mapOpen };
  });
  return check(d.selected === d.id && d.starts === 1 && d.pos.length === 0 && !d.mapOpen, d);
});

entry(35, async () => {
  await cleanTitle(true);
  await js(seedFourSlots);
  const setup = await js(() => {
    CardSave.setActiveSlot(2);
    Run = null;
    __battle.showTitle();
    const campaign = QA.saves();
    __battle.v25OpenTrialHall();
    QA.get('[data-trial-start]')?.click();
    QA.get('#v25TrialIntroStart')?.click();
    const trial = Run?.trial?.id || null;
    if (trial) __battle.exitRunToTitle(true);
    QA.get('#trialHallClose')?.click();
    const trialIsolated = JSON.stringify(QA.saves()) === JSON.stringify(campaign);
    __battle.showTitle();
    QA.get('#titleDaily').click();
    QA.get('#titleStart').click();
    const date = Run?.daily;
    const mapSaved = CardSave.readDailySave(date)?.run.mapPos == null;
    QA.get('.map-node.avail')?.click();
    const node = Run?.mapPos;
    const seed = Run?.seed;
    __battle.exitRunToTitle(true);
    const dailySaved = CardSave.readDailySave(date)?.run.mapPos === node;
    const dailyIsolated = JSON.stringify(QA.saves()) === JSON.stringify(campaign);
    return { campaign, trial, trialIsolated, date, node, seed, mapSaved, dailySaved, dailyIsolated };
  });
  await navigate();
  await js(() => {
    QA.get('#v30NoticeOk')?.click();
    QA.get('#titleDaily').click();
  });
  await shot('TC-35-after-daily');
  const d = await js(({ campaign, date, node, seed }) => {
    const unchanged = () => JSON.stringify(QA.saves()) === JSON.stringify(campaign);
    const afterReload = unchanged();
    const label = QA.get('.ts-label').textContent;
    QA.get('#titleStart').click();
    const resumed = Run?.daily === date && Run?.seed === seed && Run?.mapPos === node && S && !S.over && unchanged();
    exitRunToTitle(false);
    const discarded = !CardSave.readDailySave(date) && unchanged();
    QA.get('#titleDaily').click();
    QA.get('#titleStart').click();
    QA.get('.map-node.avail')?.click();
    const oldDate = '2020-01-01';
    const legacy = RULES.makeRun(35353, 'pyromancer', 0);
    legacy.daily = oldDate;
    const legacyRaw = JSON.stringify(RULES.makeSave(legacy, { settings: CardSave.collectSettings() }));
    // 另一日期的独立存档应在结算时保留。
    localStorage.setItem(dailySaveKey('2020-01-02'), legacyRaw.replace(oldDate, '2020-01-02'));
    endBattle('lose');
    const settled = Daily.date === date && Daily.lastResult === 'lose' && !CardSave.readDailySave(date) &&
      CardSave.readDailySave('2020-01-02')?.run.seed === legacy.seed && unchanged();
    exitRunToTitle(false);
    localStorage.setItem(CardSave.slotKey(4), legacyRaw);
    openSlots();
    QA.get('.slot-card[data-slot="4"] [data-act="use"]').click();
    const migrated = Run?.seed === legacy.seed && CardSave.readDailySave(oldDate)?.run.seed === legacy.seed && CardSave.readSlotRaw(4) == null &&
      QA.saves().slots.slice(0, 3).every((raw, i) => raw === campaign.slots[i]) && QA.saves().active === campaign.active;
    return { afterReload, label, resumed, discarded, settled, migrated };
  }, setup);
  const { campaign, ...evidence } = setup;
  return check(setup.trial && setup.trialIsolated && setup.date && setup.node && setup.mapSaved && setup.dailySaved && setup.dailyIsolated &&
    d.label === '继续每日挑战' && d.afterReload && d.resumed && d.discarded && d.settled && d.migrated, { ...evidence, ...d });
});

function inspectLayout() {
  const rect = QA.rect;
  const selectors = ['#playerPanel', '#enemyPanel', '#intentBadge', '#endTurn', '#handArea .card'];
  const boxes = Object.fromEntries(selectors.map(s => [s, rect(QA.get(s))]));
  const cards = QA.all('#handArea .card').map(node => {
    const p = QA.center(node);
    return { id: node.dataset.uid, rect: rect(node), hit: document.elementFromPoint(p.x, p.y)?.closest('.card') === node };
  });
  const violates = b => b.width > 0 && b.height > 0 && (b.x < -3 || b.y < -3 || b.x + b.width > innerWidth + 3 || b.y + b.height > innerHeight + 3);
  const intersect = (a, b) => a.width > 0 && b.width > 0 && Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > 3 &&
    Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > 3;
  const covered = cards.flatMap(c => selectors.slice(0, 4).filter(s => intersect(c.rect, boxes[s])).map(s => c.id + '/' + s));
  const end = QA.center(QA.get('#endTurn'));
  return {
    viewport: [innerWidth, innerHeight, devicePixelRatio], overflow: Object.entries(boxes).filter(([, b]) => violates(b)).map(([s]) => s),
    cardsOutside: cards.filter(c => violates(c.rect)).map(c => c.id), covered,
    cards: cards.map(c => [c.id, c.hit]), endHit: !!document.elementFromPoint(end.x, end.y)?.closest('#endTurn')
  };
}

async function normalBattle(seed) {
  await js(s => {
    QA.setup();
    __battle.startRunMap(s, 0);
    __battle.closeTutorial(true);
    QA.get('.map-node.avail').click();
    QA.get('#v30NoticeOk')?.click();
  }, seed);
  await delay(360);
}

function layoutPass(x) {
  return !x.overflow.length && !x.cardsOutside.length && !x.covered.length && x.cards.length >= 4 && x.cards.every(([, hit]) => hit) && x.endHit;
}

entry(36, async () => {
  await cleanTitle(true);
  const d = [];
  for (const [width, height] of [[1280, 720], [1920, 1080], [2560, 1440]]) {
    await viewport(width, height);
    await normalBattle(36036);
    const result = await js(inspectLayout);
    await shot('TC-36-' + width);
    const point = await js(() => QA.center(QA.get('#handArea .card')));
    await click(point);
    d.push({ ...result, clicked: await js(() => !!selectedUid) });
  }
  await viewport(1560, 960);
  return check(d.every(x => layoutPass(x) && x.clicked), d);
});

entry(37, async () => {
  if (headless) return skipped('需要桌面 Chrome 的原生设置页');
  const d = [];
  const settingsUrl = 'chrome://settings/appearance';
  async function nativeZoom(zoom) {
    await cdp('Page.navigate', { url: settingsUrl });
    await until(() => js(() => typeof chrome.settingsPrivate?.setDefaultZoom === 'function').catch(() => false), 6000, 'Chrome 设置页没有提供原生缩放接口');
    await js(value => chrome.settingsPrivate.setDefaultZoom(value), zoom);
    return js(() => new Promise(resolve => chrome.settingsPrivate.getDefaultZoom(resolve)));
  }
  try {
    await cdp('Emulation.clearDeviceMetricsOverride');
    await nativeZoom(1);
    await navigate();
    const baseline = await js(() => ({ width: innerWidth, dpr: devicePixelRatio }));
    for (const zoom of [.8, 1.25, 1.5]) {
      const setting = await nativeZoom(zoom);
      await navigate();
      await normalBattle(37037);
      const state = await js(inspectLayout);
      await shot('TC-37-' + Math.round(zoom * 100));
      d.push({ zoom, setting, actualScale: state.viewport[2] / baseline.dpr, ...state });
    }
  } finally {
    await nativeZoom(1).catch(() => {});
    await navigate();
    await viewport(1560, 960);
  }
  if (d.some(x => Math.abs(x.actualScale - x.zoom) > .02)) return skipped({ reason: '原生缩放设置未反映到页面 DPR', d });
  return check(d.every(layoutPass), d);
});

entry(38, async () => {
  await js(() => {
    __battle.showTitle();
    __battle.setFontScale(120);
    __battle.setUiScale(1.15);
  });
  await delay(350);
  const title = await js(() => {
    const button = QA.get('#titleStart');
    const r = QA.rect(button);
    const p = QA.center(button);
    return { font: __battle.getFontScale(), zoom: __battle.getUiScale(), startHit: document.elementFromPoint(p.x, p.y)?.closest('#titleStart') === button,
      fits: r.x >= 0 && r.y >= 0 && r.x + r.width <= innerWidth && r.y + r.height <= innerHeight };
  });
  await shot('TC-38-title');
  await normalBattle(38038);
  const battle = await js(inspectLayout);
  await shot('TC-38-battle');
  await js(() => { __battle.setUiScale(1); __battle.setFontScale(100); });
  return check(title.font === 120 && title.zoom === 1.15 && title.startHit && title.fits && layoutPass(battle), { title, battle });
});

async function touch(type, point) {
  await cdp('Input.dispatchTouchEvent', { type, touchPoints: point ? [{ ...point, id: 1 }] : [] });
}

entry(39, async () => {
  await viewport(500, 900, 1, true);
  await cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  try {
    await begin(['hound'], ['zhanhun', 'zhanhun'], 'off', 2);
    await delay(350);
    const data = await js(() => ({
      from: QA.center(QA.get('#handArea .card')),
      to: QA.center(QA.target().querySelector('img') || QA.target()),
      turn: S.turnNo,
      hp: QA.foe().hp
    }));
    await touch('touchStart', data.from);
    await touch('touchMove', { x: (data.from.x + data.to.x) >> 1, y: (data.from.y + data.to.y) >> 1 });
    await touch('touchMove', data.to);
    await touch('touchEnd');
    await delay(400);
    const after = await read();
    await touch('touchStart', await js(() => QA.center(QA.get('#handArea .card'))));
    await delay(780);
    const detail = await js(() => QA.show('#cardDetail'));
    await shot('TC-39-long-press');
    await touch('touchEnd');
    await js(() => QA.get('#cardDetailClose')?.click());
    return check(after.turnNo === data.turn && after.hand.length === 1 && after.energy === 1 && after.foes[0].hp === data.hp - 6 && detail,
      { from: data.from, to: data.to, turn: [data.turn, after.turnNo], hp: [data.hp, after.foes[0].hp], hand: after.hand.length, detail, touch: 'Chrome CDP' });
  } finally {
    await cdp('Emulation.setTouchEmulationEnabled', { enabled: false });
    await viewport(1560, 960);
  }
});

entry(40, async () => {
  const values = [];
  for (const mode of ['full', 'lite', 'off']) {
    await begin(['hound'], ['yujin'], mode, 1);
    values.push(await js(async () => {
      await Promise.all(Object.values(emberMissileAtlases).map(a => a.decoded));
      QA.observeFx();
      await __battle.playCard(0);
      return { level: __battle.getAnim(), hp: QA.foe().hp, energy: S.energy, resolving, stages: [...new Set(QA.fx.map(x => x.stage))] };
    }));
  }
  return check(values.every(v => v.hp === 55 && v.energy === 0 && !v.resolving) && values[0].stages.includes('impact') &&
    values[1].stages.includes('impact') && !values[2].stages.length, values);
});

const offline = value => cdp('Network.emulateNetworkConditions', {
  offline: value, latency: 0, downloadThroughput: -1, uploadThroughput: -1, connectionType: value ? 'none' : 'ethernet'
});

async function waitForWorker() {
  await until(() => js(() => !!navigator.serviceWorker.controller).catch(() => false), 25000, 'Service Worker 没有接管页面');
}

entry(41, async () => {
  await cleanTitle(true);
  await js(() => __battle.startRunChar('knight', 41041, 0));
  await waitForWorker();
  try {
    await offline(true);
    await navigate();
    const d = await js(async () => {
      const prompt = QA.show('#savePrompt');
      QA.get('#saveContinue').click();
      await Promise.all(Object.values(emberMissileAtlases).map(a => a.decoded));
      return {
        offline: !navigator.onLine, prompt, seed: Run?.seed, turn: S?.turn,
        atlas: Object.entries(emberMissileAtlases).map(([k, a]) => [k, a.ready, a.image.naturalWidth]),
        cached: await caches.keys()
      };
    });
    await shot('TC-41-offline');
    return check(d.offline && d.prompt && d.seed === 41041 && d.turn === 'player' && d.atlas.every(([, ready, w]) => ready && w > 0), d);
  } finally {
    await offline(false);
  }
});

entry(42, async () => {
  const cacheName = fs.readFileSync(path.join(root, 'sw.js'), 'utf8').match(/CACHE_NAME = '(cb-shell-v3\.5(?:-b\d+)?)'/)[1];
  await js(async () => {
    const workers = await navigator.serviceWorker.getRegistrations();
    for (const registration of workers) await registration.unregister();
    for (const key of await caches.keys()) await caches.delete(key);
    const old = await caches.open('cb-shell-v3.4.1-b4');
    await old.put('./index.html', new Response('<title>v3.4.1 fixture</title>', { headers: { 'Content-Type': 'text/html' } }));
    await old.put('./src/ui/fx-ember-missile.js', new Response('window.qaOldShell = true;', { headers: { 'Content-Type': 'text/javascript' } }));
  });
  await navigate();
  await waitForWorker();
  const expected = Object.fromEntries(['index.html', 'src/ui/fx-ember-missile.js', 'src/flow/battle.js'].map(file => [file, fs.readFileSync(path.join(root, file), 'utf8')]));
  const d = await js(async (files, name) => {
    const cache = await caches.open(name);
    const confirmed = [];
    for (const [file, data] of Object.entries(files)) {
      const response = await cache.match('./' + file);
      confirmed.push([file, (await response?.text()) === data]);
    }
    return { caches: await caches.keys(), active: navigator.serviceWorker.controller?.scriptURL, version: V30.VERSION, oldMarker: !!window.qaOldShell, confirmed };
  }, expected, cacheName);
  return check(d.caches.join() === cacheName && d.version === '3.5' && !d.oldMarker && d.confirmed.every(([, same]) => same),
    { fixture: '旧缓存名和带标记的旧壳资源', ...d });
});

entry(43, async () => {
  await cleanTitle(true);
  const d = await js(() => {
    __battle.setAnim('off');
    const scopes = [];
    const scan = (name, selector) => {
      const surface = QA.get(selector);
      const walker = document.createTreeWalker(surface, NodeFilter.SHOW_TEXT);
      const missing = [];
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if (n.parentElement.getClientRects().length && !n.parentElement.closest('script,style') &&
          /\b(?:ui|menu|title|battle|settings|shop|map|result|codex|card|enemy|story)\.[a-z_][\w.]+\b/i.test(n.textContent)) missing.push(n.textContent.trim());
      }
      scopes.push({ lang: __battle.getLang(), name, missing: [...new Set(missing)] });
    };
    for (const lang of ['zh', 'en']) {
      __battle.showTitle();
      __battle.setLang(lang);
      scan('title', '#titleScreen');
      for (const [name, selector, open, close] of [
        ['settings', '#settings', openSettings, closeSettings], ['slots', '#slotView', openSlots, closeSlots],
        ['codex', '#codexView', () => openCodex('cards'), closeAllMetaViews],
        ['achievements', '#achView', openAchievements, closeAllMetaViews],
        ['history', '#historyView', openHistory, closeAllMetaViews], ['stats', '#statsView', openStats, closeStats]
      ]) {
        open();
        if (QA.get(selector)) scan(name, selector);
        close();
      }
      __battle.startRunMap(43043, 0);
      scan('map', '#mapView');
      const map = RULES.getRunMap(Run);
      for (const kind of ['shop', 'camp', 'event']) {
        const node = map.rows.flat().find(n => n.kind === kind);
        __battle.jumpToMapNode(node.id);
        scan(kind, '#' + kind);
        closeShop(); closeCamp(); closeEvent();
      }
      __battle.jumpToMapNode(map.startId);
      scan('battle', '#game');
      showResult('lose');
      scan('result', '#result');
      QA.get('#restart').click();
    }
    return scopes;
  });
  const missing = d.filter(x => x.missing.length);
  fs.writeFileSync(path.join(out, 'TC-43-strings.json'), JSON.stringify(d, null, 2));
  await shot('TC-43-en');
  return check(missing.length === 0 && d.length >= 24, { screens: d.map(x => x.lang + '/' + x.name), missing });
});

entry(44, async () => {
  await cleanTitle(true);
  const portraits = [];
  const roles = [['knight', 445, 285], ['pyromancer', 362, 225], ['bonewalker', 410, 195], ['ash_wanderer', 470, 210]];
  try {
    for (const [w, h] of [[1920, 1080], [500, 900]]) {
      await viewport(w, h);
      await until(() => js((width, height) => innerWidth === width && innerHeight === height &&
        document.body.classList.contains('portrait') === (width < height), w, h));
      for (const [id, px, py] of roles) {
        const r = await js(async (id, px, py) => {
          __battle.startRunChar(id, 44044, 0);
          const image = QA.get('#playerPanel .avatar img');
          await image.decode();
          await new Promise(requestAnimationFrame);
          const box = QA.rect(image.parentElement);
          const art = QA.rect(image);
          const x = (art.x + px / image.naturalWidth * art.width - box.x) / box.width;
          const y = (art.y + py / image.naturalHeight * art.height - box.y) / box.height;
          return { id, src: image.getAttribute('src'), width: box.width, clip: getComputedStyle(image.parentElement).overflow,
            head: [x, y], portrait: document.body.classList.contains('portrait') };
        }, id, px, py);
        const dismissTip = await js(() => {
          const tip = QA.get('#v31Tip');
          return tip && !tip.hidden ? QA.center(QA.get('#v31TipOff')) : null;
        });
        if (dismissTip) await click(dismissTip);
        await shot(`TC-44-${w}x${h}-${id}`);
        portraits.push({ w, h, ...r });
      }
    }
  } finally {
    await viewport(1560, 960);
  }
  return check(portraits.every(p => p.src.endsWith('/' + p.id + '.png') && p.width > 0 && p.clip === 'hidden' &&
    p.portrait === (p.w < p.h) && Math.hypot(p.head[0] - .5, p.head[1] - .5) < .42), { portraits });
});

entry(45, async () => {
  await cleanTitle(true);
  await normalBattle(45045);
  const d = [];
  for (const [sample, number] of [['negative', -1], ['large', 1e24], ['wide', 1e20]]) {
    d.push(await js(value => {
      Run.gold = value;
      Run.hp = value;
      S.player.hp = value;
      UI.renderAll();
      const gold = QA.get('.run-gold');
      const hp = QA.get('#playerPanel .hpbar') || QA.get('#playerPanel');
      const text = hp.querySelector('.hptxt') || hp;
      const range = document.createRange();
      const fits = (node, box) => {
        range.selectNodeContents(node);
        const bounds = range.getBoundingClientRect();
        return bounds.x >= Math.max(0, box.x) - 1 && bounds.right <= Math.min(innerWidth, box.x + box.width) + 1;
      };
      return { value, gold: gold.textContent.trim(), hp: hp.textContent.trim(), fit: fits(gold, QA.rect(gold)) && fits(text, QA.rect(hp)) };
    }, number));
    await shot('TC-45-' + sample);
  }
  return check(d.every(x => x.fit), d);
});

entry(46, async () => {
  if (args.includes('--skip-idle')) return skipped('通过 --skip-idle 跳过实时时间测量');
  await begin(['hound'], ['yujin', 'zhanhun'], 'full');
  const pre = await js(async () => {
    await Promise.all(Object.values(emberMissileAtlases).map(a => a.decoded));
    __battle.setVisualPreset('full');
    QA.observeFx();
    window.qaIdle = { at: Date.now(), epoch: battleEpoch, hp: QA.foe().hp, turn: S.turnNo, visibility: [document.visibilityState] };
    document.addEventListener('visibilitychange', () => window.qaIdle.visibility.push(document.visibilityState));
    return { allowed: fireballSegmentAllowed(), atlas: Object.values(emberMissileAtlases).map(a => a.ready) };
  });
  assert(pre.allowed && pre.atlas.every(Boolean), '挂机前图集或前台状态尚未就绪 ' + format(pre));
  await cdp('HeapProfiler.collectGarbage');
  const before = await cdp('Runtime.getHeapUsage');
  const domBefore = await cdp('Memory.getDOMCounters');
  await shot('TC-46-start');
  console.log('TC-46 实时挂机开始，' + new Date().toISOString() + '，等待 30 分钟');
  const start = Date.now();
  const samples = [];
  for (let minute = 5; minute <= 30; minute += 5) {
    await delay(Math.max(0, start + minute * 60000 - Date.now()));
    await cdp('HeapProfiler.collectGarbage');
    const heap = await cdp('Runtime.getHeapUsage');
    const dom = await cdp('Memory.getDOMCounters');
    samples.push({ minute, heap: heap.usedSize, nodes: dom.nodes });
    fs.writeFileSync(path.join(out, 'TC-46-idle-samples.json'), JSON.stringify(samples, null, 2));
  }
  await cdp('Page.bringToFront');
  await until(() => js(() => document.visibilityState === 'visible'), 5000, '恢复操作时 Chrome 游戏页未进入前台');
  const d = await js(async () => {
    const ready = !resolving && S.turn === 'player' && battleEpoch === window.qaIdle.epoch && S.turnNo === window.qaIdle.turn && QA.foe().hp === window.qaIdle.hp;
    const gate = { allowed: fireballSegmentAllowed(), anim: animLevel, hidden: document.hidden, exitOpen, skipped: V24.isResolveSkipped(), atlases: Object.values(emberMissileAtlases).map(a => a.ready) };
    await __battle.playCard(0);
    return { elapsedSeconds: Math.round((Date.now() - window.qaIdle.at) / 1000), ready, gate, visibility: window.qaIdle.visibility,
      hp: QA.foe().hp, stages: QA.fx.map(x => x.stage), remaining: S.hand.length };
  });
  await shot('TC-46-resumed');
  const last = samples.at(-1);
  const growth = last.heap - before.usedSize;
  return check(d.elapsedSeconds >= 1800 && d.ready && d.hp === 55 && d.stages.includes('impact') && d.remaining === 1 &&
    growth < 8 * 1024 * 1024 && last.nodes - domBefore.nodes < 500, { ...d, heapStart: before.usedSize, nodesStart: domBefore.nodes, samples });
});

entry(47, async () => {
  await begin(['hound']);
  const d = await js(async () => {
    QA.set(S.player, { hp: 5000, maxHp: 5000 });
    const start = { turn: S.turnNo, intent: QA.foe().intentStep, hp: S.player.hp, stats: S.stats.turns };
    for (let i = 0; i < 20; i++) QA.get('#endTurn').click();
    const immediately = S.turn;
    for (let i = 0; i < 100 && S.turn === 'enemy'; i++) await QA.sleep(30);
    return { start, immediately, after: { turn: S.turnNo, intent: QA.foe().intentStep, hp: S.player.hp, stats: S.stats.turns, over: S.over } };
  });
  return check(d.immediately === 'enemy' && !d.after.over && d.after.turn === d.start.turn + 1 &&
    d.after.intent === d.start.intent + 1 && d.after.stats === d.start.stats + 1 && d.start.hp - d.after.hp === 14, d);
});

entry(48, async () => {
  await cleanTitle(true);
  const ids = await js(() => Object.keys(CARDS));
  const records = [];
  for (const id of ids) {
    const d = await js(async key => {
      QA.setup(['hound', 'hound'], [key], 'full');
      S.enemies.forEach(e => {
        e.hp = e.maxHp = 999;
        e.block = 8;
        e.status.scorch = 2;
        e.status.burn = 2;
      });
      S.player.hp = Math.floor(S.player.maxHp / 2);
      S.drawPile = [QA.card('zhanhun', 1)];
      const count = new Set();
      const selector = '#projectileFxSvg [data-skill-fx], #projectileFxSvg .skill-fx, #projectileFxSvg [class*="sx-"], .ember-missile-stage, .ring-fx, .slash-path, .beam, .shard, .spark, .star-burst, .v22-shield-flash';
      const track = n => {
        if (n.nodeType !== 1) return;
        for (const el of (n.matches(selector) ? [n] : [...n.querySelectorAll(selector)])) {
          if (!el.isConnected || el.closest('defs')) continue;
          const r = el.getBoundingClientRect();
          if (r.width > 0 && r.height > 0) count.add(el.getAttribute('class'));
        }
      };
      const observer = new MutationObserver(rows => rows.forEach(row => row.addedNodes.forEach(track)));
      observer.observe(document.body, { childList: true, subtree: true });
      const played = await __battle.playCard(0);
      await QA.sleep(160);
      observer.disconnect();
      return { key, name: CARDS[key].name, resolved: played === true && !S.hand.some(c => c.uid === 'qa-0'), fx: [...count].slice(0, 12) };
    }, id);
    if (!d.resolved || !d.fx.length) await shot('TC-48-' + id);
    records.push(d);
  }
  fs.writeFileSync(path.join(out, 'TC-48-all-cards.json'), JSON.stringify(records, null, 2));
  return check(records.length === 53 && records.every(x => x.resolved && x.fx.length), {
    cast: records.filter(x => x.resolved).length, visual: records.filter(x => x.fx.length).length,
    missing: records.filter(x => !x.resolved || !x.fx.length).map(({ key, name, resolved }) => ({ key, name, resolved }))
  });
});

entry(49, async () => {
  const ids = await js(() => Object.keys(RULES.ENEMIES));
  const records = [];
  for (const id of ids) {
    records.push(await js(async key => {
      QA.setup([key], ['zhanhun'], 'off');
      const enemy = QA.foe();
      S.player.hp = S.player.maxHp = 3000;
      const intents = [];
      for (let i = 0; i < 3 && !S.over; i++) {
        intents.push({ type: enemy.intent?.type, value: enemy.intent?.value, step: enemy.intentStep });
        await endTurn();
      }
      const foes = S.enemies.map(e => e.id);
      S.enemies.forEach(e => { e.hp = 1; e.block = 0; });
      QA.hand(['huijin'], 9);
      const turn = S.turnNo;
      await __battle.playCard(0);
      return { key, intents, foes, turn, ended: S.over && S.turn === 'over', alive: S.enemies.filter(e => e.hp > 0).length, hp: S.player.hp };
    }, id));
  }
  fs.writeFileSync(path.join(out, 'TC-49-enemies.json'), JSON.stringify(records, null, 2));
  return check(records.length === 19 && records.every(x => x.intents.length === 3 && x.intents.every(i => i.type) && x.ended && !x.alive && x.hp > 0), {
    enemies: records.length, intentTurns: records.reduce((sum, x) => sum + x.intents.length, 0),
    anomalies: records.filter(x => !x.ended || x.alive || x.intents.some(i => !i.type))
  });
});

entry(50, async () => {
  const unique = [...new Map(issues.map(issue => [JSON.stringify(issue), issue])).values()];
  return check(unique.length === 0, { total: issues.length, unique });
});

async function main() {
  try {
    await start();
    for (let id = from; id <= to; id++) {
      if (only.length && !only.includes(id)) continue;
      const name = code(id);
      let result;
      try {
        result = cases.has(id) ? await cases.get(id)() : skipped('测试脚本未覆盖');
      } catch (error) {
        result = skipped(error.message.replace(/\s+/g, ' ').slice(0, 600));
      }
      if (result.status !== '通过') {
        try { await shot(name); } catch (error) { result.evidence += '；截图失败 ' + error.message; }
        process.exitCode = 1;
      }
      const line = name + ' ' + result.status + ' — ' + result.evidence;
      console.log(line);
      if (process.env.GITHUB_ACTIONS === 'true' && result.status !== '通过') {
        const diagnostic = result.diagnostic || (result.evidence.startsWith(missileColdLoadTimeout) ? '等待图集请求' : '');
        const stage = diagnostic ? '（' + diagnostic + '）' : '';
        console.log('::error title=浏览器回归未通过::' + name + ' ' + result.status + stage);
      }
      fs.appendFileSync(path.join(out, 'results.log'), line + '\n');
    }
  } finally {
    fs.writeFileSync(path.join(out, 'console.json'), JSON.stringify(issues, null, 2));
    if (socket?.readyState === WebSocket.OPEN) {
      try { await cdp('Browser.close', {}, 1500); } catch {}
      socket.close();
    }
    for (const child of children) if (child.exitCode === null) child.kill();
    if (profile && path.dirname(profile) === os.tmpdir() && path.basename(profile).startsWith('ember-qa-chrome-')) {
      try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 4, retryDelay: 200 }); } catch {}
    }
  }
}

main().catch(error => { console.error(error); process.exitCode = 2; });

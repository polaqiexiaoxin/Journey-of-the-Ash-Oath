/** 开始界面状态、布局及截图。node tests/e2e-title-altar.js [--shots 目录]
 * 使用独立的临时浏览器配置，测试存档由现有 makeRun / makeSave / importSaveToSlot 创建。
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
const argument = process.argv.indexOf('--shots');
const output = argument < 0 ? path.resolve(root, '../预览图/v3.5预览图/开始界面') : path.resolve(process.argv[argument + 1]);
const sizes = [[2048, 1152], [1280, 720], [1366, 768], [1600, 900], [1920, 1080], [2560, 1440]];
const failures = [];
let checks = 0;

function check(name, passed, detail) {
  checks++;
  if (!passed) failures.push(name);
  console.log(passed ? 'OK  ' : 'FAIL', name, detail == null ? '' : JSON.stringify(detail));
}

async function session(run) {
  const browser = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/usr/bin/chromium']
    .find(candidate => candidate && fs.existsSync(candidate));
  if (!browser) throw Error('未找到 Chrome / Edge，请指定 CHROME_PATH');
  const prefix = path.join(os.tmpdir(), 'card-e2e-title-');
  const profile = fs.mkdtempSync(prefix);
  const processHandle = spawn(browser, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--mute-audio', '--allow-file-access-from-files', '--force-device-scale-factor=1', '--remote-debugging-port=0',
    '--user-data-dir=' + profile, 'about:blank'], { stdio: ['ignore', 'ignore', 'inherit'], windowsHide: true });
  const closed = new Promise(resolve => processHandle.once('close', resolve));
  const errors = [];
  const pending = new Map();
  let websocket, sessionId, sequence = 0, launchError;
  processHandle.on('error', error => { launchError = error; });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++sequence;
    const timer = setTimeout(() => { pending.delete(id); reject(Error('CDP 超时 ' + method)); }, 20000);
    pending.set(id, message => {
      clearTimeout(timer);
      pending.delete(id);
      if (message.error) reject(Error(method + ' ' + message.error.message)); else resolve(message.result);
    });
    websocket.send(JSON.stringify({ id, method, params, sessionId }));
  });
  try {
    const portFile = path.join(profile, 'DevToolsActivePort');
    for (let attempt = 0; attempt < 200 && !fs.existsSync(portFile); attempt++) {
      if (launchError) throw launchError;
      if (processHandle.exitCode !== null) throw Error('浏览器启动失败，退出码 ' + processHandle.exitCode);
      await sleep(50);
    }
    if (!fs.existsSync(portFile)) throw Error('浏览器启动超时');
    const [port, endpoint] = fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
    websocket = new WebSocket(`ws://127.0.0.1:${port}${endpoint}`);
    await new Promise((resolve, reject) => {
      websocket.addEventListener('open', resolve, { once: true });
      websocket.addEventListener('error', () => reject(Error('浏览器调试连接失败')), { once: true });
    });
    websocket.addEventListener('message', event => {
      const message = JSON.parse(String(event.data));
      if (message.id) pending.get(message.id)?.(message);
      if (message.method === 'Runtime.exceptionThrown') {
        const info = message.params.exceptionDetails;
        errors.push(info.exception?.description || info.text);
      }
    });
    websocket.addEventListener('close', () => {
      for (const callback of pending.values()) callback({ error: { message: '浏览器连接关闭' } });
    });
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    sessionId = (await send('Target.attachToTarget', { targetId, flatten: true })).sessionId;
    await send('Page.enable');
    await send('Runtime.enable');
    await run(send);
    check('浏览器运行期无异常', errors.length === 0, errors.length ? errors : null);
  } finally {
    if (websocket?.readyState === 1) {
      websocket.send(JSON.stringify({ id: ++sequence, method: 'Browser.close' }));
      await Promise.race([closed, sleep(2500)]);
      websocket.close();
    }
    if (processHandle.exitCode === null && processHandle.pid) {
      processHandle.kill();
      await Promise.race([closed, sleep(2000)]);
    }
    const resolved = path.resolve(profile);
    if (resolved.startsWith(path.resolve(prefix)) && path.dirname(resolved) === path.resolve(os.tmpdir())) {
      try { fs.rmSync(resolved, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }); }
      catch (error) { console.warn('浏览器临时目录清理失败', resolved, error.code); }
    }
  }
}

// 在浏览器内读取实际状态，包含控件点击命中、文字裁切及图片等比显示检查。
function auditTitle() {
  const issues = [];
  const screen = document.getElementById('titleScreen');
  const title = __battle.getTitle();
  const visible = element => !!element && element.getBoundingClientRect().width > 0 && element.getBoundingClientRect().height > 0;
  const intersects = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
    Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
  const boxes = [];
  const controls = [...screen.querySelectorAll('#charOpts .char-opt, #ascOpts .asc-opt, #titleSlots, #titleResume, #titleStart, .title-aux-bar > .aux-btn')].filter(visible);
  for (const element of controls) {
    const label = element.id || element.dataset.char || '进阶' + element.dataset.asc;
    const box = element.getBoundingClientRect();
    if (box.left < -1 || box.top < -1 || box.right > innerWidth + 1 || box.bottom > innerHeight + 1) issues.push(label + ' 出界');
    for (const [otherLabel, otherBox] of boxes) if (intersects(box, otherBox)) issues.push(label + ' / ' + otherLabel + ' 相交');
    boxes.push([label, box]);
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    if (getComputedStyle(element).pointerEvents !== 'none' && !element.contains(hit)) issues.push(label + ' 中心被遮挡');
  }
  for (const element of screen.querySelectorAll('.char-name, .char-copy, .asc-head, .asc-opt em, .tr-label, .tr-meta, .title-pick, .ts-label, .title-sub')) {
    if (visible(element) && (element.scrollWidth > element.clientWidth + 2 || element.scrollHeight > element.clientHeight + 2)) {
      issues.push(element.className + ' 文字裁切 ' + element.textContent.trim() +
        ` (${element.clientWidth}×${element.clientHeight} / ${element.scrollWidth}×${element.scrollHeight})`);
    }
  }
  const challenge = __battle.getDailyChallenge();
  const selectedId = title.dailyMode ? challenge.charId : title.selectedChar;
  const selectedAsc = title.dailyMode ? challenge.ascension : title.selectedAsc;
  const selected = screen.querySelector('.char-opt.on');
  if (selected?.dataset.char !== selectedId) issues.push('角色选中态与当前状态不符');
  if (+screen.querySelector('.asc-opt.on')?.dataset.asc !== selectedAsc) issues.push('难度选中态与当前状态不符');
  for (const card of screen.querySelectorAll('.char-opt')) {
    const character = BattleRules.CHARACTERS[card.dataset.char];
    const image = card.querySelector('img');
    const expectedPortrait = character.id === 'knight' ? 'assets/knight_title.webp' : character.portrait;
    if (image.getAttribute('src') !== expectedPortrait || !image.complete || !image.naturalWidth) issues.push(character.id + ' 原画加载错误');
    const expectedObjectFit = 'cover';
    if (getComputedStyle(image).objectFit !== expectedObjectFit || getComputedStyle(image).transform === 'none') issues.push(character.id + ' 原画裁切缩放错误');
    if (!card.classList.contains('char-locked') && !card.querySelector('.ctag-hp')?.textContent.includes(character.maxHp)) issues.push(character.id + ' 生命绑定错误');
    if (card.getAttribute('aria-pressed') !== String(card.classList.contains('on'))) issues.push(character.id + ' 选中语义错误');
  }
  for (const option of screen.querySelectorAll('.asc-opt')) {
    const level = +option.dataset.asc;
    const locked = level > title.unlocked;
    if (option.classList.contains('locked') !== locked || option.disabled !== (locked || title.dailyMode)) issues.push('难度 ' + level + ' 锁定状态错误');
    if (locked && (!option.querySelector('.asc-padlock') || !option.textContent.includes('需 ' + level + ' 胜解锁'))) issues.push('难度 ' + level + ' 锁定提示错误');
  }
  const slots = CardSave.listSaveSlots();
  const pips = [...screen.querySelectorAll('.tss-pip')];
  if (pips.length !== slots.length || +screen.querySelector('.tss-pip.on')?.dataset.slot !== CardSave.getActiveSlot()) issues.push('槽位指示错误');
  if (screen.querySelector('#titleSlotCount').textContent !== CardSave.getActiveSlot() + ' / ' + slots.length) issues.push('槽位数字错误');
  const latest = CardSave.latestSaveSlot();
  const resume = screen.querySelector('#titleResume');
  if (resume.hidden !== !latest) issues.push('续档可见性错误');
  if (latest) {
    const run = CardSave.readSlot(latest).run;
    const expected = `存档槽 ${latest} · ${BattleRules.getCharacter(run.charId).short} · 第 ${run.floor + 1}/${BattleRules.MAP_ROWS} 层 · 生命 ${run.hp}/${run.maxHp}`;
    if (screen.querySelector('#titleResumeMeta').textContent !== expected || +resume.dataset.slot !== latest) issues.push('真实续档摘要错误');
  }
  if (screen.querySelector('#titleVersion').textContent !== 'v' + V30.VERSION) issues.push('版本绑定错误');
  if (screen.querySelector('#titleDailyDate').textContent !== challenge.date.slice(5)) issues.push('系统日期绑定错误');
  return issues;
}

async function test(send) {
  const evaluate = async expression => {
    const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  };
  const wait = async expression => {
    const deadline = Date.now() + 10000;
    while (Date.now() < deadline) {
      if (await evaluate(expression)) return;
      await sleep(40);
    }
    throw Error('等待页面状态超时 ' + expression);
  };
  const ready = async () => {
    await evaluate(`(async () => {
      await document.fonts.ready;
      await Promise.all([...document.querySelectorAll('#charOpts img')].map(img => img.decode()));
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    })()`);
    await sleep(180);
  };
  const resize = async (width, height) => {
    await send('Emulation.setDeviceMetricsOverride', { width, height, mobile: false, deviceScaleFactor: 1 });
    await ready();
  };
  const click = async selector => {
    const point = await evaluate(`(() => { const box = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
      return {x: box.left + box.width / 2, y: box.top + box.height / 2}; })()`);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point });
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', buttons: 1, clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', buttons: 0, clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 2, y: 2 });
    await ready();
  };
  const probe = async label => {
    const issues = await evaluate(`(${auditTitle})()`);
    check(label, issues.length === 0, issues.length ? issues : null);
  };
  const shot = async name => {
    const { data } = await send('Page.captureScreenshot', { format: 'png', fromSurface: true, captureBeyondViewport: false });
    fs.writeFileSync(path.join(output, name + '.png'), Buffer.from(data, 'base64'));
  };
  fs.mkdirSync(output, { recursive: true });
  await send('Emulation.setDeviceMetricsOverride', { width: 2048, height: 1152, mobile: false, deviceScaleFactor: 1 });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await send('Page.navigate', { url: entry });
  await wait("document.readyState === 'complete' && !!window.__battle && !!window.V30");
  await evaluate(`__battle.closeTutorial(true); V30.closeNotice?.(); __battle.setAnim('off'); __battle.showTitle();`);
  await ready();
  await probe('初始无存档、锁定角色与难度、版本及日期');
  await shot('01_开始界面_无存档_2048x1152');
  await click('[data-char="pyromancer"]');
  check('鼠标切换角色即时更新启程配置', await evaluate("__battle.getTitle().selectedChar === 'pyromancer' && document.querySelector('#titleSummary .tsum-char').textContent === BattleRules.getCharacter('pyromancer').short"));
  await click('[data-asc="1"]');
  check('锁定难度保持真实解锁限制', await evaluate('__battle.getTitle().selectedAsc === 0'));

  const saveText = await evaluate(`(() => {
    localStorage.setItem('cb.ach.v1', JSON.stringify({unlocked:{act1_clear:Date.now()}}));
    const records = {...BattleRules.emptyRecords(),wins:2,runs:3};
    localStorage.setItem('cb.records.v1', JSON.stringify(records));
    __battle.reloadRecords();
    const run = BattleRules.makeRun(8913, 'ash_wanderer');
    run.floor = 2; run.chapter = 2; run.hp = run.maxHp - 7;
    const text = JSON.stringify(BattleRules.makeSave(run, {settings:__battle.getSettings(),records}));
    CardSave.importSaveToSlot(text, 2); CardSave.setActiveSlot(2);
    __battle.showTitle(); __battle.pickChar('knight'); __battle.pickAsc(0);
    return text;
  })()`);
  await ready();
  await probe('真实存档摘要、已解锁难度与四角色');
  await shot('02_开始界面_有存档_2048x1152');
  for (const [width, height] of sizes) {
    await resize(width, height);
    await probe(`${width}×${height} 布局及绑定`);
    if (width !== 2048) await shot(`03_开始界面_${width}x${height}`);
  }
  await resize(2048, 1152);
  for (const id of ['pyromancer', 'bonewalker', 'ash_wanderer', 'knight']) {
    await click(`[data-char="${id}"]`);
    await probe(id + ' 选中与原画显示');
  }
  await click('[data-asc="2"]');
  check('已解锁难度与说明即时更新', await evaluate("__battle.getTitle().selectedAsc === 2 && document.getElementById('v31AscDesc').textContent.startsWith('进阶 2') && document.querySelector('#titleSummary .tsum-asc').textContent === '进阶 2'"));
  await probe('进阶 2 选中态');
  await shot('04_开始界面_进阶已选中');
  await click('[data-asc="0"]');
  await click('#titleSlots');
  check('存档槽入口沿用现有弹窗', await evaluate("document.getElementById('slotView').classList.contains('show')"));
  await evaluate('__battle.useSlot(3); __battle.showTitle();');
  await ready();
  await probe('空槽切换后当前槽与最近存档各自刷新');
  await evaluate('EmberRules.saveState({...EmberRules.loadState(),extraSlot:true}); __battle.useSlot(4); __battle.showTitle();');
  await ready();
  await probe('已解锁第四槽动态显示');
  await shot('05_开始界面_四槽指示');
  await evaluate('CardSave.setActiveSlot(2); __battle.showTitle();');
  await click('#titleDaily');
  check('每日挑战沿用当天角色与难度', await evaluate('(() => { const t = __battle.getTitle(); const d = __battle.getDailyChallenge(); return t.dailyMode && document.querySelector(".char-opt.on").dataset.char === d.charId && +document.querySelector(".asc-opt.on").dataset.asc === d.ascension; })()'));
  await probe('每日挑战状态');
  await shot('06_开始界面_每日挑战');
  await click('#titleDaily');
  await click('#titleMoreBtn');
  check('更多抽屉保留原有入口', await evaluate("!document.getElementById('titleMorePanel').hidden && ['titleCodex','titleAch','titleSeed','titleTutorial'].every(id => document.getElementById('titleMorePanel').contains(document.getElementById(id)))"));
  await shot('07_开始界面_更多');
  await click('#titleMoreClose');
  await click('#titleSettings');
  check('设置入口与关闭保持可用', await evaluate("document.getElementById('settings').classList.contains('show')"));
  await click('#settingsClose');
  await probe('关闭设置返回标题');
  for (const [width, height] of [[1280, 720], [1600, 900], [2048, 1152], [2560, 1440]]) {
    await evaluate('__battle.setFontScale(120); __battle.setUiScale(1.15);');
    await resize(width, height);
    await probe(`${width}×${height} 字号120% 界面115%`);
    if (width === 1280) await shot('08_开始界面_1280x720_字号120_UI115');
  }
  await evaluate('__battle.setUiScale(.85);');
  await resize(1280, 720);
  await probe('1280×720 字号120% 界面85%');
  await evaluate('__battle.setUiScale(1); __battle.setFontScale(100); __battle.setLang("en");');
  await ready();
  // 英文的文案断言交由已有英文 E2E，这里检查实际可见文字与控件几何。
  const english = await evaluate(`(() => { const elements = [...document.querySelectorAll('#titleStart, #titleResume, .title-aux-bar > button, .char-name')];
    return elements.filter(e => { const r = e.getBoundingClientRect(); return r.left < 0 || r.top < 0 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || e.scrollWidth > e.clientWidth + 2; }).map(e => e.id || e.className); })()`);
  check('1280×720 英文布局', english.length === 0, english.length ? english : null);
  await shot('09_开始界面_英文_1280x720');
  await evaluate('__battle.setLang("zh"); __battle.setTheme("emberdusk");');
  await ready();
  await probe('余烬黄昏主题入口兼容');
  await evaluate('__battle.setTheme("gothic"); __battle.setHighContrast(true);');
  await ready();
  await probe('高对比设置兼容');
  await evaluate('__battle.setHighContrast(false); __battle.deleteSlot(2); __battle.showTitle();');
  await ready();
  await probe('删除最后存档后续档入口隐藏');
  await evaluate(`CardSave.importSaveToSlot(${JSON.stringify(saveText)}, 2); CardSave.setActiveSlot(2); __battle.showTitle();`);
  await ready();
  await click('#titleResume');
  check('继续征程恢复真实存档', await evaluate("__battle.getRun()?.charId === 'ash_wanderer' && __battle.getRun().floor === 2 && __battle.getRun().hp === __battle.getRun().maxHp - 7"));
  await evaluate('__battle.closeMetaViews(); __battle.showTitle();');
  await click('[data-char="pyromancer"]');
  await click('[data-asc="1"]');
  await click('#titleStart');
  check('开始征程使用当前角色与难度', await evaluate("__battle.getRun()?.charId === 'pyromancer' && __battle.getRun().ascension === 1 && !__battle.getTitle().open"));
}

session(test).then(() => {
  console.log(`开始界面检查 ${checks - failures.length}/${checks}，截图 ${output}`);
  if (failures.length) process.exitCode = 1;
}).catch(error => { console.error(error); process.exitCode = 1; });

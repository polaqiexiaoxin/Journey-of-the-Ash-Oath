/**
 * 卡牌战斗 · 特效层（v1.4 P4-1 拆分自 index.html）
 * ---------------------------------------------------------------
 * 飘字 / 光环 / 星爆 / 刀光 / 光束 / 顿帧 / 屏震 / 火星 / 受击反馈 / 灰烬 / 入场演出。
 * 经典脚本：顶层函数直接挂到全局，由 index.html 主脚本按名调用；依赖 $、animLevel、sleep、S、Run、Sound 等全局。
 */
/* =========================================================
   4. 特效（DOM 粒子 / 飘字 / 顿帧 / 屏震 / 入场）
   ========================================================= */
let floatCount = 0;
const v21FloatPool = [];
const V21_FLOAT_MAX = 12;
const V21_MERGE_MS = 650;
function v21DropFloat(rec) {
  if (!rec) return;
  clearTimeout(rec.timer);
  try { rec.el.remove(); } catch (e) { /* 忽略 */ }
  const i = v21FloatPool.indexOf(rec);
  if (i >= 0) v21FloatPool.splice(i, 1);
}
/* v2.1：飘字六类配色 + 短时间同目标物理伤害合并「总伤害 × 段数」 + 同屏上限 12 个 */
function floatText(text, el, cls = 'dmg') {
  if (!el) return;
  const now = (window.performance && performance.now) ? performance.now() : Date.now();
  for (let i = v21FloatPool.length - 1; i >= 0; i--) {
    const rec = v21FloatPool[i];
    if (!rec.el.isConnected) { clearTimeout(rec.timer); v21FloatPool.splice(i, 1); }
  }
  const m = /^-(\d+)$/.exec(String(text));
  if (cls === 'dmg' && m && !(typeof dmgMergeOn !== 'undefined' && dmgMergeOn === false)) {
    const hit = v21FloatPool.find((f) => f.kind === 'dmg' && f.target === el && now - f.t <= V21_MERGE_MS && f.el.isConnected);
    if (hit) {
      hit.sum += parseInt(m[1], 10);
      hit.count += 1;
      hit.el.textContent = `-${hit.sum} ×${hit.count}`;
      hit.el.classList.remove('merged');
      void hit.el.offsetWidth;
      hit.el.classList.add('merged');
      hit.t = now;
      clearTimeout(hit.timer);
      hit.timer = setTimeout(() => v21DropFloat(hit), 1150);
      return;
    }
  }
  while (v21FloatPool.length >= V21_FLOAT_MAX) v21DropFloat(v21FloatPool[0]);
  const r = el.getBoundingClientRect();
  const d = document.createElement('div');
  const shownCls = cls === 'burn' ? 'fire' : cls;
  d.className = 'float ' + shownCls;
  d.textContent = text;
  const jitter = (floatCount++ % 3) * 8;
  d.style.left = (r.left + r.width / 2 + jitter - 8) + 'px';
  d.style.top = (r.top + r.height * 0.32) + 'px';
  if (el.classList.contains('actor') && document.body.matches('.v24-battle:not(.portrait)')) {
    // 伤害、破盾和状态可能同帧到达。分配各自的空行，流出后才复用。
    const occupied = new Set(v21FloatPool.filter(f => f.target === el).map(f => f.lane));
    let lane = 0;
    while (occupied.has(lane)) lane++;
    d.classList.add('actor-feedback');
    d.dataset.lane = lane;
    const zoom = parseFloat(document.body.style.zoom) || 1;
    const x = r.left + r.width * (el.classList.contains('player') ? 1.12 : .83);
    const y = Math.max(innerHeight * .255, r.top + r.height * .19) + (lane % 6) * innerHeight * .049;
    d.style.left = Math.min(innerWidth * .91, x) / zoom + 'px';
    d.style.top = Math.min(innerHeight * .565, y) / zoom + 'px';
  }
  document.body.appendChild(d);
  const rec = { el: d, target: el, lane: Number(d.dataset.lane), kind: shownCls, sum: m ? parseInt(m[1], 10) : 0, count: 1, t: now, timer: 0 };
  rec.timer = setTimeout(() => v21DropFloat(rec), 1150);
  v21FloatPool.push(rec);
}

function ringFX(el, color = '', scale = 1) {
  if (animLevel === 'off') return;
  const r = el.getBoundingClientRect();
  const d = document.createElement('div');
  d.className = 'ring-fx ' + color;
  const size = Math.max(r.width, r.height) * 0.82 * scale;
  d.style.width = size + 'px';
  d.style.height = size + 'px';
  d.style.left = (r.left + r.width / 2) + 'px';
  d.style.top = (r.top + r.height * 0.45) + 'px';
  document.body.appendChild(d);
  setTimeout(() => d.remove(), 760);
}

function starBurst(el) {
  if (animLevel === 'off') return;
  const r = el.getBoundingClientRect();
  const d = document.createElement('div');
  d.className = 'star-burst';
  const size = Math.max(r.width, r.height) * 0.62;
  d.style.width = size + 'px';
  d.style.height = size + 'px';
  d.style.left = (r.left + r.width / 2) + 'px';
  d.style.top = (r.top + r.height * 0.45) + 'px';
  document.body.appendChild(d);
  setTimeout(() => d.remove(), 430);
}

function damageFlash() {
  if (animLevel === 'off') return;
  if (window.V26 && typeof window.V26.fxAllowed === 'function' && !window.V26.fxAllowed('flash')) return;
  const el = $('dmgflash');
  el.classList.remove('on');
  void el.offsetWidth;
  el.classList.add('on');
}

function fxEnemyList() {
  return (typeof S !== 'undefined' && S && typeof RULES !== 'undefined') ? RULES.enemiesOf(S) : [];
}
function fxActorFor(unit) {
  if (typeof actorElForEnemy === 'function') return actorElForEnemy(unit);
  if (!unit) return $('enemyActor');
  if (typeof S !== 'undefined' && S && Array.isArray(S.enemies) && S.enemies.length > 1) {
    const el = document.querySelector(`#stage .actor.enemy[data-uid="${unit.uid}"]`);
    if (el) return el;
  }
  return $('enemyActor');
}

function slashFX(fromEl, toEl) {
  if (animLevel === 'off') return;
  const svg = $('fxSvg');
  const stageRect = $('stage').getBoundingClientRect();
  const a = fromEl.getBoundingClientRect();
  const b = toEl.getBoundingClientRect();
  const p1 = { x: a.left + a.width / 2 - stageRect.left, y: a.top + a.height * 0.42 - stageRect.top };
  const p2 = { x: b.left + b.width / 2 - stageRect.left, y: b.top + b.height * 0.45 - stageRect.top };
  const mx = (p1.x + p2.x) / 2;
  const my = Math.min(p1.y, p2.y) - Math.abs(p2.x - p1.x) * 0.22;
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', `M ${p1.x} ${p1.y} Q ${mx} ${my} ${p2.x} ${p2.y}`);
  path.setAttribute('class', 'slash-path');
  const len = Math.hypot(p2.x - p1.x, p2.y - p1.y) * 1.25;
  path.style.setProperty('--len', len);
  svg.appendChild(path);
  setTimeout(() => path.remove(), 420);
}

function fireballSegmentAllowed() {
  // v3.5：超预算自动压缩不再吞余烬飞弹主特效（避免第4张“放出去没特效”）；玩家主动点跳过(isResolveSkipped)仍立即收束
  const v24 = window.V24;
  return animLevel !== 'off' && !document.hidden && !exitOpen && !v24?.isResolveSkipped?.();
}

function fireballPoint(el, svg, x, y) {
  if (!el || !svg) return null;
  // 将画面坐标转成 SVG 本地坐标，避免 CSS zoom 和舞台缩放让落点错位。
  const r = (el.querySelector('img') || el).getBoundingClientRect();
  const matrix = svg.getScreenCTM();
  if (!r.width || !r.height || !matrix || !matrix.a || !matrix.d) return null;
  return new DOMPoint(r.left + r.width * x, r.top + r.height * y).matrixTransform(matrix.inverse());
}

function beamFX(targetEl) {
  if (animLevel === 'off') return;
  const a = $('playerActor').getBoundingClientRect();
  const tEl = targetEl || (typeof targetActorEl === 'function' ? targetActorEl() : $('enemyActor'));
  const b = tEl.getBoundingClientRect();
  const x1 = a.left + a.width / 2, y1 = a.top + a.height * 0.42;
  const x2 = b.left + b.width / 2, y2 = b.top + b.height * 0.42;
  const d = document.createElement('div');
  d.className = 'beam';
  d.style.left = x1 + 'px';
  d.style.top = y1 + 'px';
  d.style.width = Math.hypot(x2 - x1, y2 - y1) + 'px';
  d.style.transform = `rotate(${Math.atan2(y2 - y1, x2 - x1)}rad)`;
  document.body.appendChild(d);
  setTimeout(() => d.remove(), 820);
}

/* ---------- v2.2：多目标分叉光束 / 链式电弧 / 召唤裂隙 / 守护闪光 / 击杀余烬 / 清场闪白 ---------- */
function branchStrikeFX(fromEl, toEls, opts) {
  const o = opts || {};
  const list = Array.from(toEls || []).filter(Boolean);
  if (animLevel === 'off' || !list.length) return Promise.resolve();
  const svg = $('fxSvg');
  const stage = $('stage');
  if (!svg || !stage) return Promise.resolve();
  const stageRect = stage.getBoundingClientRect();
  const a = fromEl.getBoundingClientRect();
  const p1 = { x: a.left + a.width * 0.62 - stageRect.left, y: a.top + a.height * 0.38 - stageRect.top };
  const NS = 'http://www.w3.org/2000/svg';
  const n = list.length;
  list.forEach((el, i) => {
    const b = el.getBoundingClientRect();
    if (b.width <= 0 || b.height <= 0) return;
    const p2 = { x: b.left + b.width / 2 - stageRect.left, y: b.top + b.height * 0.44 - stageRect.top };
    const dx = p2.x - p1.x, dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy) * 1.28 + 30;
    const fan = (i - (n - 1) / 2) * Math.min(38, 150 / Math.max(1, n));
    const cx = (p1.x + p2.x) / 2;
    const cy = Math.min(p1.y, p2.y) - Math.abs(dx) * (0.14 + 0.05 * (i % 2)) + fan;
    const d = `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    const delay = i * 28;
    ['fx-branch fx-ember', 'fx-branch fx-core', 'fx-branch fx-hot'].forEach((cls, k) => {
      const path = document.createElementNS(NS, 'path');
      path.setAttribute('d', d);
      path.setAttribute('class', cls);
      path.style.setProperty('--len', String(Math.round(len * (k === 0 ? 1.02 : 1))));
      path.style.animationDelay = (delay + k * 12) + 'ms';
      if (o.color) path.style.stroke = o.color;
      svg.appendChild(path);
      setTimeout(() => path.remove(), 640 + delay);
    });
  });
  return sleep(animLevel === 'lite' ? Math.min(160, 60 + n * 18) : Math.min(250, 80 + n * 34));
}

function chainArcFX(fromEl, toEl, color) {
  if (animLevel === 'off' || !fromEl || !toEl) return;
  const svg = $('fxSvg');
  const stage = $('stage');
  if (!svg || !stage) return;
  const stageRect = stage.getBoundingClientRect();
  const a = fromEl.getBoundingClientRect();
  const b = toEl.getBoundingClientRect();
  const x1 = a.left + a.width / 2 - stageRect.left, y1 = a.top + a.height * 0.42 - stageRect.top;
  const x2 = b.left + b.width / 2 - stageRect.left, y2 = b.top + b.height * 0.42 - stageRect.top;
  const steps = 7;
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const jitter = (i === 0 || i === steps) ? 0 : (Math.random() - 0.5) * 26;
    pts.push([(x1 + (x2 - x1) * t + (i % 2 ? jitter : -jitter * 0.6)).toFixed(1), (y1 + (y2 - y1) * t + jitter * 0.55).toFixed(1)]);
  }
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', 'M ' + pts.map((p) => p.join(' ')).join(' L '));
  path.setAttribute('class', 'fx-chain');
  if (color) path.style.stroke = color;
  svg.appendChild(path);
  setTimeout(() => path.remove(), 560);
}

function riftFX(el) {
  if (animLevel === 'off' || !el) return;
  const r = document.createElement('div');
  r.className = 'v22-rift';
  r.setAttribute('aria-hidden', 'true');
  el.appendChild(r);
  setTimeout(() => r.remove(), 620);
  if (animLevel !== 'lite') {
    const sm = document.createElement('div');
    sm.className = 'v22-smoke';
    sm.setAttribute('aria-hidden', 'true');
    el.appendChild(sm);
    setTimeout(() => sm.remove(), 680);
  }
}

function shieldPulseFX(el) {
  if (animLevel === 'off' || !el) return;
  const d = document.createElement('div');
  d.className = 'v22-shield-flash';
  d.setAttribute('aria-hidden', 'true');
  el.appendChild(d);
  setTimeout(() => d.remove(), 500);
}

function killBurstFX(el) {
  if (animLevel === 'off' || !el) return;
  sparksFX(el, '#ffd07a', 24);
  sparksFX(el, '#ff7a3a', 14);
  ringFX(el, 'gold', 1.15);
  if (animLevel !== 'lite') sparksFX(el, '#fff3cf', 8);
}

function clearFieldFlashFX() {
  if (animLevel === 'off') return;
  const stage = $('stage');
  if (!stage) return;
  const d = document.createElement('div');
  d.className = 'v22-clear-flash';
  d.setAttribute('aria-hidden', 'true');
  stage.appendChild(d);
  setTimeout(() => d.remove(), 520);
}

/* 护卫「守护」连线：护卫 → 被保护的其他存活敌人（拒绝静态连线干扰时仅多敌绘制） */
function refreshAllyLinks() {
  const stage = $('stage');
  if (!stage) return;
  let svg = document.getElementById('allyLinks');
  if (typeof S === 'undefined' || !S || typeof RULES === 'undefined') {
    if (svg) svg.remove();
    return;
  }
  const list = RULES.enemiesOf(S).filter((u) => u && u.hp > 0);
  const links = [];
  if (list.length > 1) {
    list.forEach((g) => {
      if (!RULES.isGuardUnit(g)) return;
      list.forEach((t) => {
        if (t === g || t.uid === g.uid || RULES.isGuardUnit(t)) return;
        links.push([g, t]);
      });
    });
  }
  if (!links.length) {
    if (svg) svg.remove();
    return;
  }
  if (!svg) {
    svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.id = 'allyLinks';
    svg.setAttribute('class', 'ally-links');
    svg.setAttribute('aria-hidden', 'true');
    stage.appendChild(svg);
  }
  const sr = stage.getBoundingClientRect();
  svg.setAttribute('viewBox', `0 0 ${Math.max(1, sr.width)} ${Math.max(1, sr.height)}`);
  svg.setAttribute('width', Math.max(1, sr.width));
  svg.setAttribute('height', Math.max(1, sr.height));
  svg.innerHTML = '';
  links.forEach(([g, t]) => {
    const ge = actorElForEnemy(g), te = actorElForEnemy(t);
    if (!ge || !te) return;
    const gr = ge.getBoundingClientRect(), tr = te.getBoundingClientRect();
    if (gr.width <= 0 || tr.width <= 0) return;
    const x1 = gr.left + gr.width * 0.52 - sr.left, y1 = gr.top + gr.height * 0.38 - sr.top;
    const x2 = tr.left + tr.width * 0.5 - sr.left, y2 = tr.top + tr.height * 0.38 - sr.top;
    const mx = (x1 + x2) / 2, my = Math.min(y1, y2) - 26;
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`);
    p.setAttribute('class', 'guard-link');
    svg.appendChild(p);
  });
}
window.addEventListener('resize', () => {
  clearTimeout(refreshAllyLinks._t);
  refreshAllyLinks._t = setTimeout(refreshAllyLinks, 160);
});

/* ---------- v0.7 打击感：顿帧 / 屏震 / 火星 / 受击反馈 ---------- */

/* 顿帧：把此刻所有进行中的动画（CSS 与 WAAPI）原地冻结 ms 毫秒再原样恢复 */
function hitFreeze(ms = 70) {
  if (animLevel === 'off') return Promise.resolve();
  // #17②：出牌合并队列或玩家跳过动画时不再顿帧
  if (window.V24 && typeof window.V24.isCardBurstOverBudget === 'function' && window.V24.isCardBurstOverBudget()) return Promise.resolve();
  if (window.V24 && typeof window.V24.isResolveSkipped === 'function' && window.V24.isResolveSkipped()) return Promise.resolve();
  const freeze = animLevel === 'lite' ? Math.round(ms * 0.5) : ms;
  window.__skillFxFreezeUntil = Math.max(window.__skillFxFreezeUntil || 0, performance.now() + freeze);
  if (!document.getAnimations) return sleep(freeze);
  const anims = document.getAnimations().filter(a => a.playState === 'running');
  anims.forEach(a => { try { a.pause(); } catch (e) { /* 忽略已失效动画 */ } });
  return sleep(freeze).then(() => anims.forEach(a => { try { a.play(); } catch (e) { /* 忽略 */ } }));
}

/* 屏震：整个 #game 抖一下，amp 为像素幅度（精简模式减半，关闭模式跳过） */
function screenShake(amp = 6, dur = 230) {
  if (animLevel === 'off') return;
  if (animLevel === 'lite') { amp *= 0.4; dur = Math.round(dur * 0.7); }
  $('game').animate([
    { transform: 'translate(0, 0)' },
    { transform: `translate(${(-amp * 0.9).toFixed(1)}px, ${(amp * 0.55).toFixed(1)}px)` },
    { transform: `translate(${(amp * 0.8).toFixed(1)}px, ${(-amp * 0.5).toFixed(1)}px)` },
    { transform: `translate(${(-amp * 0.5).toFixed(1)}px, ${(amp * 0.3).toFixed(1)}px)` },
    { transform: `translate(${(amp * 0.3).toFixed(1)}px, ${(-amp * 0.15).toFixed(1)}px)` },
    { transform: 'translate(0, 0)' }
  ], { duration: dur, easing: 'linear' });
}

/* 火星粒子：从命中点向四周迸射 */
function sparksFX(el, color = '#ffb347', n = 12) {
  if (animLevel === 'off') return;
  if (animLevel === 'lite') n = Math.max(2, Math.ceil(n / 2));
  const r = el.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height * 0.42;
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i');
    p.className = 'spark';
    p.style.color = color;
    const ang = Math.random() * Math.PI * 2;
    const dist = 36 + Math.random() * 96;
    const sz = 3 + Math.random() * 4;
    p.style.left = (cx + (Math.random() - 0.5) * r.width * 0.35) + 'px';
    p.style.top = (cy + (Math.random() - 0.5) * r.height * 0.22) + 'px';
    p.style.width = sz + 'px';
    p.style.height = sz + 'px';
    p.style.setProperty('--dx', (Math.cos(ang) * dist).toFixed(1) + 'px');
    p.style.setProperty('--dy', (Math.sin(ang) * dist - 26).toFixed(1) + 'px');
    p.style.animationDuration = (0.42 + Math.random() * 0.22).toFixed(2) + 's';
    document.body.appendChild(p);
    setTimeout(() => p.remove(), 700);
  }
}

/* v2.0：护甲击碎——从护甲徽章位置迸出金属碎片（受动画强度控制） */
function armorBreakFX(actorEl) {
  if (animLevel === 'off' || !actorEl) return;
  const r = actorEl.getBoundingClientRect();
  const count = animLevel === 'lite' ? 4 : 9;
  for (let i = 0; i < count; i++) {
    const s = document.createElement('span');
    s.className = 'shard';
    const ang = -Math.PI * 0.15 - Math.random() * Math.PI * 0.7;
    const dist = 34 + Math.random() * 46;
    s.style.left = (r.left + r.width * 0.78 + (Math.random() - 0.5) * 16) + 'px';
    s.style.top = (r.top + r.height * 0.28 + (Math.random() - 0.5) * 14) + 'px';
    s.style.setProperty('--dx', (Math.cos(ang) * dist).toFixed(0) + 'px');
    s.style.setProperty('--dy', (Math.sin(ang) * dist).toFixed(0) + 'px');
    s.style.setProperty('--rot', (120 + Math.random() * 220).toFixed(0) + 'deg');
    s.style.width = (5 + Math.random() * 5).toFixed(1) + 'px';
    s.style.height = (8 + Math.random() * 7).toFixed(1) + 'px';
    s.style.animationDelay = (Math.random() * 60).toFixed(0) + 'ms';
    document.body.appendChild(s);
    setTimeout(() => s.remove(), 860);
  }
}

/* 受击反馈：闪白 + 后仰回弹 + 按命中类型换色的火星
   dir：敌人被玩家打 → +1（向右退）；玩家被敌人打 → -1（向左退） */
function hitFeedback(actorEl, unit, r, dir, tier, kind, opts) {
  const img = actorEl.querySelector('img');
  const heavy = tier === 'heavy';
  const flash = img && (!window.V26 || !window.V26.fxAllowed || window.V26.fxAllowed('flash'));
  if (animLevel === 'off' || opts?.skipMotion) {
    // 动画关闭：只保留最轻的受击信息（飘字仍由 applyDamage 输出），不做位移 / 闪白 / 火星
  } else if (animLevel === 'lite') {
    if (flash) {
      img.animate([{ filter: opts?.localFlash ? 'brightness(1.15)' : 'brightness(1.7) saturate(.6)' }, { filter: getComputedStyle(img).filter }], { duration: opts?.localFlash ? 45 : heavy ? 130 : 110, easing: 'ease-out' });
    }
    actorEl.animate([
      { transform: 'translateX(-50%) scale(var(--slot-scale, 1)) translate(0, 0)' },
      { transform: `translateX(-50%) scale(var(--slot-scale, 1)) translate(${dir * (heavy ? 9 : 6)}px, 1px)` },
      { transform: 'translateX(-50%) scale(var(--slot-scale, 1)) translate(0, 0)' }
    ], { duration: heavy ? 180 : 150, easing: 'ease-out' });
  } else {
    const imgMs = heavy ? 220 : 170;
    const actorMs = heavy ? 230 : 190;
    const dist = heavy ? 19 : 12;
    if (flash) {
      img.animate([
        { filter: opts?.localFlash ? 'brightness(1.28)' : `brightness(${heavy ? 4 : 3.2}) saturate(.18) drop-shadow(0 0 9px #fff7)` },
        { filter: getComputedStyle(img).filter }
      ], { duration: opts?.localFlash ? 60 : imgMs, easing: 'ease-out' });
    }
    actorEl.animate([
      { transform: 'translateX(-50%) scale(var(--slot-scale, 1)) translate(0, 0)' },
      { transform: `translateX(-50%) scale(var(--slot-scale, 1)) translate(${dir * dist}px, ${heavy ? 4 : 2}px)` },
      { transform: 'translateX(-50%) scale(var(--slot-scale, 1)) translate(0, 0)' }
    ], { duration: actorMs, easing: 'cubic-bezier(.2,.8,.3,1)' });
  }

  let color = '#ffb347', n = heavy ? 16 : 11;
  if (kind === 'fire') { color = '#ff9a4a'; n += 2; }
  else if (kind === 'poison') { color = '#a9e05a'; }
  else if (kind === 'thorns') { color = '#9fe6a8'; }
  if (r && r.broke) { color = '#ffe9a8'; n = heavy ? 18 : 15; }                        // 破甲：金白
  else if (r && r.hpLoss === 0 && r.absorbed > 0) { color = '#8fb8ff'; n = 8; }      // 护甲吃满：蓝
  else if (!kind && unit && unit.status && unit.status.vulnerable > 0) { color = '#ff7aa8'; n += 4; } // 易伤：粉，更多
  if (!opts?.customSparks) sparksFX(actorEl, color, n);
  if (animLevel !== 'off' && heavy && typeof Sound !== 'undefined') {
    try { if (Sound.crit) Sound.crit(); } catch (e) { /* 轻微音效失败不影响战斗 */ }
  }
  if (r && r.broke) {
    if (!opts?.skipMotion) {
      armorBreakFX(actorEl);
      ringFX(actorEl, 'gold', 1.02);
    }
    if (animLevel !== 'off' && typeof Sound !== 'undefined') {
      try { if (Sound.breakArmor) Sound.breakArmor(); } catch (e) { /* 忽略 */ }
    }
  }
}

/* 背景灰烬粒子：一次性生成，靠 CSS 动画无限循环 */
function spawnEmbers(force) {
  const box = $('embers');
  if (!box) return;
  if (animLevel !== 'full') { box.innerHTML = ''; return; }
  if (box.children.length && !force) return;
  box.innerHTML = '';
  for (let i = 0; i < 12; i++) {
    const e = document.createElement('i');
    e.className = 'ember';
    const size = 1.5 + Math.random() * 2.5;
    const dur = 8 + Math.random() * 8;
    e.style.left = (Math.random() * 100).toFixed(1) + '%';
    e.style.width = size.toFixed(1) + 'px';
    e.style.height = size.toFixed(1) + 'px';
    e.style.setProperty('--drift', ((Math.random() - 0.5) * 120).toFixed(0) + 'px');
    e.style.setProperty('--o', (0.35 + Math.random() * 0.5).toFixed(2));
    e.style.animationDuration = dur.toFixed(1) + 's';
    e.style.animationDelay = (-Math.random() * dur).toFixed(1) + 's';
    box.appendChild(e);
  }
}

/* v2.1 主菜单氛围粒子：三层（低速雾团 / 拖尾火星 / 魂火青焰），数量随窗口面积与 animLevel：full≤60、lite≤24、off=0 */
function spawnTitleParticles(force) {
  const box = $('titleParticles');
  if (!box) return;
  if (animLevel === 'off') { box.innerHTML = ''; box.dataset.level = 'off'; box.dataset.count = '0'; return; }
  if (box.children.length && !force && box.dataset.level === animLevel) return;
  box.innerHTML = '';
  const w = window.innerWidth || 1600, h = window.innerHeight || 900;
  const area = Math.max(0.55, Math.min(1.15, (w * h) / (1600 * 900)));
  const budget = animLevel === 'lite' ? Math.min(24, Math.max(10, Math.round(20 * area))) : Math.min(60, Math.max(24, Math.round(56 * area)));
  const nSoul = Math.max(2, Math.round(budget * 0.22));
  const nMist = animLevel === 'lite' ? 0 : Math.max(2, Math.round(budget * 0.2));
  const nSpark = Math.max(4, budget - nSoul - nMist);
  const mkLayer = (name, depth) => {
    const l = document.createElement('div');
    l.className = 'tp-layer tp-layer-' + name;
    l.dataset.depth = String(depth);
    box.appendChild(l);
    return l;
  };
  const add = (layer, cls, n, mk) => {
    for (let i = 0; i < n; i++) {
      const e = document.createElement('i');
      e.className = 'tp ' + cls;
      mk(e);
      layer.appendChild(e);
    }
  };
  if (nMist) {
    add(mkLayer('mist', 4), 'tp-mist', nMist, (e) => {
      const dur = 17 + Math.random() * 11;
      e.style.left = (Math.random() * 100).toFixed(1) + '%';
      e.style.top = (Math.random() * 88).toFixed(1) + '%';
      e.style.setProperty('--sz', (90 + Math.random() * 120).toFixed(0) + 'px');
      e.style.width = e.style.getPropertyValue('--sz');
      e.style.height = e.style.getPropertyValue('--sz');
      e.style.setProperty('--drift', ((Math.random() - 0.5) * 140).toFixed(0) + 'px');
      e.style.setProperty('--o', (0.16 + Math.random() * 0.18).toFixed(2));
      e.style.animationDuration = dur.toFixed(1) + 's';
      e.style.animationDelay = (-Math.random() * dur).toFixed(1) + 's';
    });
  }
  add(mkLayer('spark', 8), 'tp-spark', nSpark, (e) => {
    const dur = 8 + Math.random() * 9;
    e.style.left = (Math.random() * 100).toFixed(1) + '%';
    e.style.setProperty('--sz', (2.2 + Math.random() * 3.4).toFixed(1) + 'px');
    e.style.setProperty('--drift', ((Math.random() - 0.5) * 160).toFixed(0) + 'px');
    e.style.setProperty('--o', (0.45 + Math.random() * 0.45).toFixed(2));
    e.style.animationDuration = dur.toFixed(1) + 's';
    e.style.animationDelay = (-Math.random() * dur).toFixed(1) + 's';
  });
  add(mkLayer('soul', 6), 'tp-soul', nSoul, (e) => {
    const dur = 12 + Math.random() * 11;
    e.style.left = (4 + Math.random() * 92).toFixed(1) + '%';
    e.style.setProperty('--sz', (3.2 + Math.random() * 3).toFixed(1) + 'px');
    e.style.setProperty('--drift', ((Math.random() - 0.5) * 130).toFixed(0) + 'px');
    e.style.setProperty('--o', (0.35 + Math.random() * 0.35).toFixed(2));
    e.style.animationDuration = dur.toFixed(1) + 's';
    e.style.animationDelay = (-Math.random() * dur).toFixed(1) + 's';
  });
  box.dataset.level = animLevel;
  box.dataset.count = String(nMist + nSpark + nSoul);
}

/* ---------- v2.1 环境动画调度：标题视差 rAF / 页面隐藏或弹层打开时取消 rAF 并暂停环境动画 ---------- */
let v21AmbientRaf = 0;
let v21AmbientPaused = true;
let v21AmbientClock = 0;
let v21AmbientBound = false;
const v21Parallax = { x: 0, y: 0, tx: 0, ty: 0 };
function v21AnimLevel() { return (typeof animLevel !== 'undefined') ? animLevel : 'full'; }
function v21ModalOpen() {
  return !!document.querySelector('.overlay.show, .result.show, .reward.show, .deck-view.show, .picker-view.show, .intro.show, .enrage-banner.show');
}
function v21ShouldPauseAmbient() {
  const title = $('titleScreen');
  const titleShown = !!(title && title.classList.contains('show'));
  return !!(document.hidden || !titleShown || v21ModalOpen() || v21AnimLevel() === 'off');
}
function v21SetAmbientPaused(paused) {
  v21AmbientPaused = !!paused;
  document.documentElement.classList.toggle('v21-ambient-paused', v21AmbientPaused);
  if (v21AmbientPaused && v21AmbientRaf) {
    cancelAnimationFrame(v21AmbientRaf);
    v21AmbientRaf = 0;
  }
}
function v21AmbientFrame() {
  v21AmbientRaf = 0;
  if (v21AmbientPaused) return;
  v21AmbientClock++;
  v21Parallax.x += (v21Parallax.tx - v21Parallax.x) * 0.07;
  v21Parallax.y += (v21Parallax.ty - v21Parallax.y) * 0.07;
  const layers = document.querySelectorAll('#titleParticles .tp-layer');
  for (let i = 0; i < layers.length; i++) {
    const l = layers[i];
    const d = parseFloat(l.dataset.depth) || 4;
    l.style.transform = `translate3d(${(v21Parallax.x * d).toFixed(2)}px,${(v21Parallax.y * d).toFixed(2)}px,0)`;
  }
  v21AmbientRaf = requestAnimationFrame(v21AmbientFrame);
}
function v21SyncAmbient(rebuild) {
  const lvl = v21AnimLevel();
  if (lvl === 'off') {
    const box = $('titleParticles'); if (box) box.innerHTML = '';
    const eb = $('embers'); if (eb) eb.innerHTML = '';
    v21SetAmbientPaused(true);
    return;
  }
  if (rebuild !== false) {
    spawnTitleParticles(true);
    spawnEmbers(true);
  }
  if (v21ShouldPauseAmbient()) { v21SetAmbientPaused(true); return; }
  v21SetAmbientPaused(false);
  if (!v21AmbientRaf) v21AmbientRaf = requestAnimationFrame(v21AmbientFrame);
}
function v21BindAmbient() {
  if (v21AmbientBound) return;
  v21AmbientBound = true;
  document.addEventListener('visibilitychange', () => v21SyncAmbient(false));
  window.addEventListener('pointermove', (e) => {
    const t = $('titleScreen');
    if (!t || !t.classList.contains('show') || v21AnimLevel() === 'off') return;
    if (window.matchMedia && !window.matchMedia('(pointer:fine)').matches) return;
    v21Parallax.tx = ((e.clientX / (window.innerWidth || 1)) - 0.5) * 2;
    v21Parallax.ty = ((e.clientY / (window.innerHeight || 1)) - 0.5) * 2;
  }, { passive: true });
  window.addEventListener('resize', () => { if (v21AnimLevel() !== 'off') v21SyncAmbient(true); });
  const ids = ['titleScreen', 'settings', 'exitView', 'deckView', 'pickView', 'achView', 'codexView', 'historyView', 'seedView', 'reward', 'result', 'bossRelic', 'tutorial', 'savePrompt', 'pileView', 'intro', 'enrageBanner'];
  const obs = new MutationObserver(() => v21SyncAmbient(false));
  ids.forEach((id) => { const el = $(id); if (el) obs.observe(el, { attributes: true, attributeFilter: ['class'] }); });
  // v2.1 修复：观察器挂载后立即同步一次，避免启动时标题已显示但环境 rAF 仍停留在暂停态
  v21SyncAmbient(false);
}
if (document.readyState !== 'loading') v21BindAmbient();
else document.addEventListener('DOMContentLoaded', v21BindAmbient);

/* ---------- v2.1 全流程暗幕/余烬转场（不阻塞输入，220ms 自动消散） ---------- */
function v21ScreenTransition(kind) {
  if (v21AnimLevel() === 'off') return false;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches && document.documentElement.dataset.v21UserAnim !== '1') return false;
  const d = document.createElement('div');
  d.className = 'v21-curtain';
  d.dataset.kind = kind || '';
  document.body.appendChild(d);
  setTimeout(() => d.remove(), 260);
  return true;
}

/* ---------- v2.1 弹层退场虚影（状态立即关闭，120ms 虚影淡出，不拖慢 E2E 与输入） ---------- */
function v21PanelExit(el) {
  if (!el || v21AnimLevel() === 'off') return false;
  const box = el.querySelector('.overlay-box, .deck-box, .result-card, .reward-box') || el.firstElementChild;
  if (!box || !box.getBoundingClientRect) return false;
  const r = box.getBoundingClientRect();
  if (!r.width || !r.height) return false;
  const ghost = document.createElement('div');
  ghost.className = 'v21-exit-ghost';
  ghost.style.left = r.left + 'px';
  ghost.style.top = r.top + 'px';
  ghost.style.width = r.width + 'px';
  ghost.style.height = r.height + 'px';
  const copy = box.cloneNode(true);
  copy.removeAttribute('id');
  copy.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
  copy.style.margin = '0';
  copy.style.width = '100%';
  copy.style.height = '100%';
  copy.style.maxHeight = 'none';
  ghost.appendChild(copy);
  document.body.appendChild(ghost);
  setTimeout(() => ghost.remove(), 150);
  return true;
}

/* ---------- v0.8 OPT-13 开场入场：双方从两侧滑入 + 全屏标题卡（v0.9 按当前敌人动态生成标题） ---------- */
function playIntro() {
  const p = $('playerActor'), e = $('enemyActor'), card = $('intro');
  const title = $('introTitle'), sub = $('introSub');
  const foes = fxEnemyList();
  const multi = foes.length > 1;
  const kindName = S.mapKind && RULES.MAP_KINDS[S.mapKind] ? RULES.MAP_KINDS[S.mapKind].name : '';
  const foeName = multi ? foes.map((u) => u.name).join(' · ') : S.enemy.name;
  if (title) title.innerHTML = `${S.player.name}<span>VS</span>${foeName}`;
  if (sub) {
    const actMax = (window.BattleRules && window.BattleRules.ACT_MAX) || 2;
    const act = Math.min(actMax, Math.max(1, S.act | 0 || 1));
    const tierTxt = multi ? `${foes.length} 名敌人` : (S.enemy.tier || '敌人');
    if (S.trial && S.trial.id) {
      const idx = Math.min(S.trial.battleCount || 1, (S.trial.index | 0) + 1);
      const enT = document.body.classList.contains('lang-en');
      const tierEn = S.enemy.tier === '首领' ? 'Boss' : S.enemy.tier === '精英' ? 'Elite' : 'Enemy';
      sub.textContent = enT
        ? `Trial · ${S.trial.nameEn || S.trial.name} · Battle ${idx}/${S.trial.battleCount || 1} · ${tierEn}`
        : `试炼 · ${S.trial.name} · 第 ${idx}/${S.trial.battleCount || 1} 战 · ${S.enemy.tier || '敌人'}`;
    } else {
      sub.textContent = `第 ${act} / ${actMax} 幕 · 第 ${S.floor + 1} / ${S.floorTotal} 层${kindName ? ' · ' + kindName : ''} · ${tierTxt}`;
    }
  }
  const reduced = reducedMotion();
  const slide = animLevel === 'full' && !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  if (slide) {
    if (p) p.animate([
      { transform: 'translateX(-50%) translateX(-38vw)', opacity: 0 },
      { transform: 'translateX(-50%) translateX(0)', opacity: 1 }
    ], { duration: 620, easing: 'cubic-bezier(.2,.85,.3,1)', fill: 'backwards' });
    const enemyEls = Array.from(document.querySelectorAll('#stage .actor.enemy'));
    enemyEls.forEach((el, i) => {
      const sc = multi ? ' scale(var(--slot-scale, 1))' : '';
      el.animate([
        { transform: `translateX(-50%)${sc} translateX(38vw)`, opacity: 0 },
        { transform: `translateX(-50%)${sc} translateX(0)`, opacity: 1 }
      ], { duration: 620, delay: 80 + i * 60, easing: 'cubic-bezier(.2,.85,.3,1)', fill: 'backwards' });
    });
  }
  if (!card) return;
  clearTimeout(playIntro._t1); clearTimeout(playIntro._t2);
  card.classList.remove('show', 'out');
  if (reduced) return;   // 动画关闭或系统减少动态：不播标题卡
  void card.offsetWidth;
  card.classList.add('show');
  playIntro._t1 = setTimeout(() => { card.classList.remove('show'); card.classList.add('out'); }, 950);
  playIntro._t2 = setTimeout(() => card.classList.remove('out'), 1560);
}


/* v1.4 P4-6 资源优化：预加载关键立绘（解码异步，避免战斗切换时闪烁） */
function preloadPortraits() {
  const list = ['assets/knight.png', 'assets/pyromancer.png', 'assets/bonewalker.png', 'assets/enemies/hound.png', 'assets/enemies/guard.png', 'assets/demon.png'];
  try {
    if (typeof RULES !== 'undefined' && RULES.ENEMIES) {
      Object.keys(RULES.ENEMIES).forEach(function (id) {
        const src = RULES.ENEMIES[id].portrait;
        if (src && list.indexOf(src) < 0) list.push(src);
      });
    }
    if (typeof RULES !== 'undefined' && RULES.CHARACTERS) {
      Object.keys(RULES.CHARACTERS).forEach(function (id) {
        const src = RULES.CHARACTERS[id].portrait;
        if (src && list.indexOf(src) < 0) list.push(src);
      });
    }
  } catch (e) { /* 忽略 */ }
  list.forEach(function (src) {
    try { const im = new Image(); im.decoding = 'async'; im.src = src; } catch (e) { /* 忽略 */ }
  });
}

/* =========================================================
   v2.3：结算评级盖章 + 金色粒子（300ms）/ 新纪录数字滚入 / 统计图生长
   ========================================================= */
function v23ResultFx(rating, newRecords, stats, statsEl) {
  try {
    const box = $('resultCard');
    const rEl = $('resultRating');
    if (rEl && typeof animOn === 'function' && !animOn()) rEl.classList.add('stamped');
    else if (rEl) {
      rEl.classList.remove('stamped');
      void rEl.offsetWidth;
      rEl.classList.add('stamped');
    }
    if (statsEl) {
      const nums = statsEl.querySelectorAll('.rs-item b');
      if (typeof animOn === 'function' && animOn()) {
        nums.forEach(function (n) { n.classList.remove('rolling'); });
        void statsEl.offsetWidth;
        nums.forEach(function (n) { n.classList.add('rolling'); });
        setTimeout(function () { nums.forEach(function (n) { n.classList.remove('rolling'); }); }, 430);
      }
    }
    if (box && rEl && typeof animOn === 'function' && animOn()) {
      const old = box.querySelector('.v23-sparks');
      if (old) old.remove();
      const wrap = document.createElement('div');
      wrap.className = 'v23-sparks rating-' + (rating || 'B');
      wrap.setAttribute('aria-hidden', 'true');
      const count = (rating === 'S' || rating === 'A') ? 16 : 10;
      for (let i = 0; i < count; i++) {
        const sp = document.createElement('i');
        const ang = (Math.PI * 2 * i / count) + (i % 3) * 0.18;
        const dist = 34 + (i % 4) * 13;
        sp.style.setProperty('--dx', Math.round(Math.cos(ang) * dist) + 'px');
        sp.style.setProperty('--dy', Math.round(Math.sin(ang) * dist * 0.72) + 'px');
        sp.style.setProperty('--dl', (i % 5) * 18 + 'ms');
        wrap.appendChild(sp);
      }
      box.appendChild(wrap);
      setTimeout(function () { if (wrap.parentNode) wrap.remove(); }, 950);
    }
    if (box && newRecords && newRecords.length && typeof animOn === 'function' && animOn()) {
      box.classList.remove('v23-newrec');
      void box.offsetWidth;
      box.classList.add('v23-newrec');
      setTimeout(function () { box.classList.remove('v23-newrec'); }, 700);
    }
  } catch (e) { /* 特效失败不影响结算 */ }
}
function animateStatsCharts() {
  const body = $('statsBody');
  if (!body) return false;
  body.classList.remove('in');
  if (typeof animOn === 'function' && !animOn()) { body.classList.add('in'); return true; }
  setTimeout(function () { if (body && body.isConnected) body.classList.add('in'); }, 24);
  return true;
}

/* =========================================================
   v3.0：余烬护盾 / 灼痕引爆 / 首领阶段 / 结局题字（CSS 变量与既有 fx 组合；animLevel=off 静默降级）
   ========================================================= */
function v30EmberBurst(el, strong) {
  try {
    if (!el || typeof animOn === 'function' && !animOn()) return false;
    ringFX(el, 'ember', strong ? 1.25 : 0.9);
    sparksFX(el, '#ffb066', strong ? 14 : 8);
    return true;
  } catch (e) { return false; }
}
function v30ScorchBurst(el, stacks) {
  try {
    if (!el || typeof animOn === 'function' && !animOn()) return false;
    const n = Math.min(16, 4 + Math.max(0, stacks || 0) * 2);
    sparksFX(el, '#ff7a3a', n);
    return true;
  } catch (e) { return false; }
}
function v30PhaseShift(el, phase) {
  try {
    if (!el || typeof animOn === 'function' && !animOn()) return false;
    ringFX(el, phase >= 3 ? 'purple' : 'red', 1.35);
    sparksFX(el, phase >= 3 ? '#b07cff' : '#ff7a4a', 18);
    screenShake(6, 260);
    return true;
  } catch (e) { return false; }
}
function v30EndingGlow(el) {
  try {
    if (!el || typeof animOn === 'function' && !animOn()) return false;
    const wrap = document.createElement('div');
    wrap.className = 'v30-ending-glow';
    wrap.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 14; i++) {
      const sp = document.createElement('i');
      const ang = (Math.PI * 2 * i / 14) + (i % 3) * 0.2;
      const dist = 44 + (i % 4) * 16;
      sp.style.setProperty('--dx', Math.round(Math.cos(ang) * dist) + 'px');
      sp.style.setProperty('--dy', Math.round(Math.sin(ang) * dist * 0.7) + 'px');
      wrap.appendChild(sp);
    }
    el.appendChild(wrap);
    // #17③：结局题字微光 ≤1.2s
    setTimeout(function () { if (wrap.parentNode) wrap.remove(); }, 1100);
    return true;
  } catch (e) { return false; }
}

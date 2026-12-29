/* 余烬飞弹：蓄力、飞行、命中和余烬。 */
const emberMissileTile = 512;
const emberMissileAtlases = Object.fromEntries([
  ['charge', 12, 4],
  ['projectile', 16, 4],
  ['impact', 25, 5],
  ['residual', 16, 4]
].map(([stage, frames, columns]) => {
  const path = `./assets/fx/ember-missile-${stage}-512.webp`;
  const image = new Image();
  const rows = Math.ceil(frames / columns);
  const width = columns * emberMissileTile, height = rows * emberMissileTile;
  const atlas = { image, frames, columns, width, height, ready: false };
  image.src = path;
  atlas.decoded = image.decode().then(() => {
    atlas.ready = image.naturalWidth === width && image.naturalHeight === height;
  }, () => {});
  return [stage, atlas];
}));

function emberMissileMode() {
  return Object.values(emberMissileAtlases).every(atlas => atlas.ready) ? 'atlas' : 'fallback';
}

// 图集尚未解码时也能在同一时钟上演完四段。
const emberMissileFallback = {
  charge: '<circle r="38" fill="#ff6a24" opacity=".24"/><circle r="29" fill="none" stroke="#ff9d45" stroke-width="2"/><path fill="#ff812a" d="M0-39Q9-15 22-12Q40 4 22 24Q0 43-23 23Q-39 2-17-19Q-17 2-9-5Z"/><path fill="#ffe5a0" d="M3-23Q8-7 16 2Q19 17 6 23Q-7 27-15 16Q-18 3-7-3Q-9 7-2 7Z"/>',
  projectile: '<path fill="#f65b20" d="M-49-12Q-32-11-12-23Q16-40 37-22Q56-6 40 15Q21 40-13 23Q-32 16-49 21L-27 4Z"/><path fill="#ffab4f" d="M-32 1Q-16-9 0-20Q22-32 39-13Q51 4 33 19Q10 33-12 14Z"/><ellipse cx="20" rx="22" ry="18" fill="#fff1ba"/>',
  impact: '<circle r="41" fill="#ef6528" opacity=".45"/><circle r="46" fill="none" stroke="#ffb45d" stroke-width="2"/><path fill="#ff982f" d="M1-47L11-20L37-35L27-10L49 4L24 12L33 36L10 26L-1 48L-13 25L-39 38L-29 13L-48 0L-26-10L-32-36L-11-23Z"/><circle r="21" fill="#fff2b9"/>',
  residual: '<path fill="#e85e21" opacity=".8" d="M-44 45Q-33 22-22 27Q-24 13-14 7Q-10 20-5 18Q4 3 0-43Q17-27 16-9Q28-14 24 4Q42 19 36 42Z"/><path fill="#ffbd5f" d="M-22 42Q-14 37-11 26Q-8 37-2 30Q7 22 8 2Q17 11 17 24Q29 30 24 43Z"/><circle cx="-18" cy="-9" r="2" fill="#ff9d45"/><circle cx="29" cy="-20" r="2" fill="#ffb368"/>'
};

function emberMissileSprite(svg, stage, mode) {
  const atlas = emberMissileAtlases[stage];
  const group = document.createElementNS(svg.namespaceURI, 'g');
  group.setAttribute('class', `ember-missile-stage ember-missile-${stage}`);
  group.dataset.stage = stage;
  group.dataset.mode = mode;
  group.style.pointerEvents = 'none';
  const sprite = document.createElementNS(svg.namespaceURI, 'svg');
  sprite.style.overflow = 'hidden';
  group.appendChild(sprite);
  if (mode === 'fallback') {
    sprite.setAttribute('viewBox', '-50 -50 100 100');
    sprite.innerHTML = emberMissileFallback[stage];
    return group;
  }
  const image = document.createElementNS(svg.namespaceURI, 'image');
  image.setAttribute('href', atlas.image.src);
  image.setAttribute('width', atlas.width);
  image.setAttribute('height', atlas.height);
  sprite.appendChild(image);
  return group;
}

function emberMissileSize(group, size, anchorX = .5, anchorY = .5) {
  const sprite = group.firstElementChild;
  sprite.setAttribute('x', -size * anchorX);
  sprite.setAttribute('y', -size * anchorY);
  sprite.setAttribute('width', size);
  sprite.setAttribute('height', size);
}

function emberMissileFrame(group, index) {
  if (group.dataset.frame === String(index)) return;
  group.dataset.frame = index;
  if (group.dataset.mode === 'fallback') return;
  const { columns } = emberMissileAtlases[group.dataset.stage];
  const x = index % columns * emberMissileTile;
  const y = Math.floor(index / columns) * emberMissileTile;
  group.firstElementChild.setAttribute('viewBox', `${x} ${y} ${emberMissileTile} ${emberMissileTile}`);
}

function emberMissileOpacity() {
  return window.V26?.fxAllowed?.('flash') === false ? .55 : animLevel === 'lite' ? .78 : 1;
}

// 512 px 原始画面里，尾焰右侧球头的半不透明主体高度。
const emberMissileProjectileHeights = [109,107,104,106,105,106,109,109,108,106,103,105,109,112,111,111];
const emberLaunchProgress = t => .4*t+.6*(1-(1-t)**2.2);

function emberMissileActorHeight(el, svg) {
  const top = fireballPoint(el, svg, .5, 0);
  const bottom = fireballPoint(el, svg, .5, 1);
  return top && bottom ? bottom.y - top.y : 0;
}

function emberMissileClock(duration, allowed, paint, done) {
  const started = performance.now();
  let raf = 0;
  const fallback = setTimeout(() => stop(allowed()), duration + 32);
  function stop(completed) {
    clearTimeout(fallback);
    cancelAnimationFrame(raf);
    done(completed);
  }
  function tick(now) {
    const age = Math.max(0, now-started);
    if (!allowed()) { stop(false); return; }
    if (age >= duration) { stop(true); return; }
    paint(age);
    raf = requestAnimationFrame(tick);
  }
  raf = requestAnimationFrame(tick);
}


function emberMissilePath(start, end, arc) {
  const dx = end.x-start.x, dy = end.y-start.y;
  return p => {
    const vy = dy-4*arc*(1-2*p), length = Math.hypot(dx, vy);
    return { x:start.x+dx*p, y:start.y+dy*p-4*arc*p*(1-p), ux:length ? dx/length : 1, uy:length ? vy/length : 0 };
  };
}


function emberMissileMantlePaths(age) {
  const a = Math.sin(age*.068), b = Math.cos(age*.053+1.7);
  return [
    `M1.29,0 C1.27,-.72 .79,-1.22 .03,-1.23 C-.67,-1.3 -1.14,-1.29 ${-2.20+.23*a},${-1.37-.22*a}` +
    ` Q-1.72,-1.06 -1.51,-.77 Q-2.34,-.78 ${-2.92+.28*b},${-.52+.29*b} Q-2.16,-.43 -1.69,-.06` +
    ` Q-2.02,.18 ${-2.48-.21*a},${.53+.18*b} Q-1.73,.33 -1.33,.69 Q-1.44,1.02 ${-2.02+.22*b},${1.43+.23*b}` +
    ' C-1.09,1.29 -.89,1.11 -.17,1.25 C.66,1.33 1.31,.68 1.29,0Z',
    `M1.16,-.06 C1.13,-.70 .63,-1.09 .05,-1.05 Q-.69,-1.00 ${-1.78+.17*a},${-1.13-.16*a} Q-1.32,-.72 -.95,-.61` +
    ` Q-1.56,-.48 ${-2.14+.21*b},${-.20+.15*b} Q-1.38,-.22 -1.02,.14 Q-1.43,.56 ${-1.74+.14*b},${.97+.15*b}` +
    ' Q-.90,.72 -.26,1.03 C.52,1.19 1.21,.65 1.16,-.06Z'
  ];
}

function fireballFX(fromEl, toEl, isCurrentBattle, playAnimation, mode = emberMissileMode()) {
  if (!fireballSegmentAllowed()) return Promise.resolve();
  const svg = $('projectileFxSvg');
  const end = fireballPoint(toEl, svg, .5, .5);
  const center = fireballPoint(fromEl, svg, .5, .55);
  if (!center || !end) return Promise.resolve();
  const dir = end.x < center.x ? -1 : 1;
  const start = fireballPoint(fromEl, svg, dir < 0 ? -.02 : 1.02, .55);
  const casterHeight = emberMissileActorHeight(fromEl, svg);
  const targetHeight = emberMissileActorHeight(toEl, svg);
  if (!start || !casterHeight || !targetHeight) return Promise.resolve();

  const lite = animLevel === 'lite';
  const speed = (window.V24?.timeScale?.(100) ?? (lite ? 60 : 100)) / 100;
  const chargeMs = Math.round(240 * speed), flightMs = Math.round(400 * speed);
  if (!chargeMs || !flightMs) return Promise.resolve();
  const playEffect = playAnimation?.effect;
  const playMs = playEffect?.getComputedTiming().endTime ?? 0;
  const duration = playMs + chargeMs + flightMs;
  const stageHeight = svg.clientHeight;
  const distance = Math.max(1, Math.hypot(end.x-start.x, end.y-start.y));
  const arc = Math.min(stageHeight*(lite ? .043 : .092), distance*(lite ? .078 : .128));
  const pathAt = emberMissilePath(start, end, arc);
  const visual = document.createElementNS(svg.namespaceURI, 'g');
  visual.setAttribute('class', 'fireball-flight-layer');
  visual.style.opacity = emberMissileOpacity();
  const atlas = mode === 'atlas';
  const charge = emberMissileSprite(svg, 'charge', mode);
  const projectile = emberMissileSprite(svg, 'projectile', mode);
  // 蓄力最饱满的画面高 242 px，以实际火焰中心为锚点。
  if (atlas) emberMissileSize(charge, casterHeight * .34 * emberMissileTile / 242, 259 / emberMissileTile, 249 / emberMissileTile);
  charge.setAttribute('transform', `translate(${start.x} ${start.y})`);
  emberMissileFrame(charge, 0);
  svg.appendChild(visual);
  const allowed = () => visual.isConnected && isCurrentBattle() && fireballSegmentAllowed();
  const paint = elapsed => {
    if (elapsed < playMs) return;
    // 卡牌残影有独立的渲染层，收束后再开始蓄力。
    if (playEffect?.target?.isConnected) playEffect.target.remove();
    const age = elapsed - playMs;
    if (age < chargeMs) {
      if (!charge.isConnected) visual.appendChild(charge);
      if (!atlas) emberMissileSize(charge, casterHeight * (.22 + .22 * age / chargeMs));
      const step = Math.floor(age * 12 / chargeMs);
      emberMissileFrame(charge, step < 6 ? step : 6 + (step - 6) % 6);
      return;
    }
    charge.remove();
    if (!projectile.isConnected) visual.appendChild(projectile);
    const flightAge = age - chargeMs;
    const head = pathAt(emberLaunchProgress(flightAge / flightMs));
    const angle = Math.atan2(head.uy, head.ux) * 180 / Math.PI;
    projectile.setAttribute('transform', `translate(${head.x} ${head.y}) rotate(${angle})`);
    const frame = Math.floor(flightAge * 16 / flightMs) % 16;
    if (projectile.dataset.frame !== String(frame)) {
      if (atlas) emberMissileSize(projectile, targetHeight * .38 * emberMissileTile / emberMissileProjectileHeights[frame], .623, .5);
      else emberMissileSize(projectile, targetHeight * .63, .70, .5);
      emberMissileFrame(projectile, frame);
    }
  };
  paint(0);
  return new Promise(resolve => emberMissileClock(duration, allowed, paint, () => {
    if (playEffect?.target?.isConnected) playEffect.target.remove();
    visual.remove();
    resolve();
  }));
}

function emberMissileImpactCanvas(svg, center, height) {
  const flashMs = 80, waveMs = 120;
  const size = height * 1.6;
  const surface = document.createElementNS(svg.namespaceURI, 'foreignObject');
  surface.setAttribute('x', center.x - size / 2);
  surface.setAttribute('y', center.y - size / 2);
  surface.setAttribute('width', size);
  surface.setAttribute('height', size);
  const canvas = document.createElement('canvas');
  canvas.className = 'ember-missile-impact-canvas';
  canvas.width = canvas.height = Math.ceil(size * Math.min(window.devicePixelRatio || 1, 2));
  canvas.style.cssText = 'display:block;width:100%;height:100%';
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingQuality = 'high';
  surface.appendChild(canvas);
  ctx.scale(canvas.width / size, canvas.height / size);
  const midpoint = size / 2;
  const flashRadius = height * .4;
  const flash = ctx.createRadialGradient(midpoint, midpoint, 0, midpoint, midpoint, flashRadius);
  flash.addColorStop(0, '#fff');
  flash.addColorStop(.08, '#fff');
  flash.addColorStop(.28, 'rgba(255,255,255,.9)');
  flash.addColorStop(1, 'rgba(255,255,255,0)');
  return {
    surface,
    paint(elapsed) {
      if (elapsed >= waveMs) { surface.remove(); return; }
      ctx.clearRect(0, 0, size, size);
      if (elapsed < flashMs) {
        ctx.globalAlpha = 1 - elapsed / flashMs;
        ctx.fillStyle = flash;
        ctx.fillRect(midpoint - flashRadius, midpoint - flashRadius, 2 * flashRadius, 2 * flashRadius);
      }
      const progress = elapsed / waveMs;
      ctx.globalAlpha = 1 - progress;
      ctx.strokeStyle = '#fff2c6';
      ctx.lineWidth = height * .016;
      const radius = height * (.14 + .66 * progress) - ctx.lineWidth / 2;
      ctx.beginPath();
      ctx.arc(midpoint, midpoint, radius, 0, Math.PI * 2);
      ctx.stroke();
    }
  };
}

function emberBurstFX(targetEl, mode = emberMissileMode()) {
  if (!fireballSegmentAllowed()) return;
  const svg = $('projectileFxSvg');
  const center = fireballPoint(targetEl, svg, .5, .5);
  const foot = fireballPoint(targetEl, svg, .5, .97);
  const height = emberMissileActorHeight(targetEl, svg);
  if (!center || !foot || !height) return;
  const visual = document.createElementNS(svg.namespaceURI, 'g');
  visual.setAttribute('class', 'fireball-impact');
  const opacity = emberMissileOpacity();
  const flashAllowed = window.V26?.fxAllowed?.('flash') !== false;
  // 第 14 帧的主体包围盒为 319×325，中心为 (264.5, 242.5)。
  const impactSize = height * 1.05 * emberMissileTile / 325;
  const impactAnchorX = 264.5 / emberMissileTile, impactAnchorY = 242.5 / emberMissileTile;
  const impactPosition = `translate(${center.x} ${center.y})`;
  const atlas = mode === 'atlas';
  const impact = emberMissileSprite(svg, 'impact', mode);
  if (atlas) emberMissileSize(impact, impactSize, impactAnchorX, impactAnchorY);
  else emberMissileSize(impact, height * .5);
  impact.setAttribute('transform', impactPosition);
  impact.style.opacity = opacity;
  emberMissileFrame(impact, 0);
  const glow = flashAllowed && atlas ? emberMissileSprite(svg, 'impact', mode) : null;
  if (glow) {
    glow.classList.replace('ember-missile-impact', 'ember-missile-impact-glow');
    glow.style.mixBlendMode = 'screen';
    glow.style.opacity = .35;
    emberMissileSize(glow, impactSize * 1.15, impactAnchorX, impactAnchorY);
    glow.setAttribute('transform', impactPosition);
    emberMissileFrame(glow, 0);
  }
  visual.appendChild(impact);
  if (glow) visual.appendChild(glow);
  const contact = flashAllowed ? emberMissileImpactCanvas(svg, center, height) : null;
  if (contact) {
    visual.appendChild(contact.surface);
    contact.paint(0);
  }

  const residual = emberMissileSprite(svg, 'residual', mode);
  // 原始 Alpha 的主体峰值高 191 px，底边位于 342 px。
  if (atlas) emberMissileSize(residual, height * .60 * emberMissileTile / 191, .5, 342 / emberMissileTile);
  residual.setAttribute('transform', `translate(${foot.x} ${foot.y})`);
  emberMissileFrame(residual, 0);
  svg.appendChild(visual);
  const epoch = battleEpoch;
  const allowed = () => visual.isConnected && epoch === battleEpoch && fireballSegmentAllowed();
  const hitstopMs = window.V24?.isCardBurstOverBudget?.() ? 0 : animLevel === 'lite' ? 40 : 80;
  if (hitstopMs) queueMicrotask(() => {
    // 等本次受击动画创建后统一暂停，同一批落点共享一次反馈。
    if (!allowed() || (window.__skillFxFreezeUntil || 0) > performance.now()) return;
    hitFreeze(80);
    if (animLevel === 'full') screenShake(4, 140);
  });
  const impactMs = 900, residualMs = 1500, fadeMs = 260;
  emberMissileClock(impactMs + residualMs + fadeMs, allowed, elapsed => {
    if (contact?.surface.parentNode) contact.paint(elapsed);
    if (elapsed < impactMs) {
      const age = Math.max(0, elapsed - hitstopMs);
      const frame = Math.floor(age * emberMissileAtlases.impact.frames / (impactMs - hitstopMs));
      emberMissileFrame(impact, frame);
      if (!atlas) {
        const progress = elapsed / impactMs;
        emberMissileSize(impact, height * (.5 + .62 * Math.min(progress * 3, 1)));
        impact.style.opacity = opacity * (1 - progress);
      }
      if (glow) emberMissileFrame(glow, frame);
      return;
    }
    impact.remove();
    glow?.remove();
    if (!residual.isConnected) visual.appendChild(residual);
    const residualAge = elapsed - impactMs;
    if (!atlas) emberMissileSize(residual, height * (.52 + .04 * Math.sin(residualAge / 110)), .5, .94);
    emberMissileFrame(residual, Math.floor(residualAge * 24 / 1000) % 16);
    residual.style.opacity = opacity * Math.max(0, 1 - Math.max(0, residualAge - residualMs) / fadeMs);
  }, () => visual.remove());
}

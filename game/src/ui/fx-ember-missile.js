/* 余烬飞弹：保留熔岩暗核与火焰图集，加入 FireballFX v2 风格的裹焰、火粒与爆燃。
   只负责绘制；不接管战斗结算，也不创建第二套音效或镜头反馈。 */
const EMBER_MISSILE_CORE = { path: './assets/fx/ember-missile-core.webp', tile: 96, cols: 6, rows: 4 };
const EMBER_MISSILE_IMPACT = { path: './assets/fx/ember-missile-impact.webp', tile: 224, cols: 5, rows: 5 };
for (const atlas of [EMBER_MISSILE_CORE, EMBER_MISSILE_IMPACT]) {
  atlas.image = new Image();
  atlas.image.src = atlas.path;
  if (atlas.image.decode) atlas.image.decode().catch(() => {}); // 渲染不等待网络，也不阻塞结算
}

// 通过嵌套 SVG 的局部 viewBox 裁切当前帧，避免每帧换资源、DOM 或滤镜。
function emberMissileSprite(atlas, x, y, size, className) {
  return `<svg class="${className}" x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 ${atlas.tile} ${atlas.tile}">` +
    `<image href="${atlas.path}" width="${atlas.tile*atlas.cols}" height="${atlas.tile*atlas.rows}"/></svg>`;
}

function emberMissileFrame(sprite, atlas, index) {
  if (sprite.dataset.frame === String(index)) return;
  const x = (index % atlas.cols) * atlas.tile, y = Math.floor(index / atlas.cols) * atlas.tile;
  sprite.setAttribute('viewBox', `${x} ${y} ${atlas.tile} ${atlas.tile}`);
  sprite.dataset.frame = index;
}

const EMBER_TAU = 2 * Math.PI;
const EMBER_TAILS = [
  { name: 'Outer', reach: 6.8, width: .84, phase: .4 },
  { name: 'Middle', reach: 5.0, width: .58, phase: 1.9 },
  { name: 'Inner', reach: 3.25, width: .29, phase: 3.3 }
];
const emberUnit = n => Math.min(1, Math.max(0, n));
const emberSmooth = n => { const t = emberUnit(n); return t*t*(3-2*t); };
const emberSnap = n => Math.round(n * 10) / 10;
const emberLaunchProgress = t => .4*t+.6*(1-(1-t)**2.2);
const emberOut = t => 1-(1-t)**3;
const emberFlameUse = (name, hot) => `<use class="${name} ${hot ? 'fireball-flame-hot' : 'fireball-flame-warm'}" href="#emberFlameLobe" opacity="0"/>`;

// 主时钟到达接触点即还给结算；掉帧、页面隐藏或跳过都不会把回合挂住。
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

function emberMissileRunes(count) {
  let shapes = '';
  for (let i=0; i<count; i++) {
    const a = i*EMBER_TAU/count, b = a+EMBER_TAU/count-.31, c = b+.14;
    shapes += `<path d="M${Math.cos(a)},${Math.sin(a)} A1,1 0 0,1 ${Math.cos(b)},${Math.sin(b)}"/>` +
      `<circle cx="${Math.cos(c)}" cy="${Math.sin(c)}" r=".029"/>`;
  }
  return `<g class="fireball-runes">${shapes}</g>`;
}

function emberMissilePath(start, end, arc) {
  const dx = end.x-start.x, dy = end.y-start.y;
  return p => {
    const vy = dy-4*arc*(1-2*p), length = Math.hypot(dx, vy);
    return { x:start.x+dx*p, y:start.y+dy*p-4*arc*p*(1-p), ux:length ? dx/length : 1, uy:length ? vy/length : 0 };
  };
}

// 参考 v2：回采同一条弧线，沿法线摆动并收窄。随三层各自的波纹变形，而非旋转一张尾光。
function emberMissileRibbon(pathAt, head, p, radius, distance, elapsed, layer) {
  const cap = Math.max(0, p-radius*.38/distance);
  const reach = layer.reach*radius/distance, used = Math.min(cap, reach);
  if (used < .001) return '';
  const left = [], right = [], n = 16;
  for (let i=0; i<=n; i++) {
    const t = i/n, f = t*used/reach, pt = pathAt(cap-t*used);
    const phase = layer.phase+f*9.5-elapsed*.033;
    const thin = (1-t) * Math.min(1, cap*3/reach);
    const width = radius*layer.width*thin**1.28*(1+.24*Math.sin(phase));
    const wobble = radius*.48*Math.sin(phase*.62+layer.phase)*f;
    const edge = w => {
      const x = pt.x-head.x-pt.uy*w, y = pt.y-head.y+pt.ux*w;
      return [emberSnap(x*head.ux+y*head.uy), emberSnap(y*head.ux-x*head.uy)];
    };
    left.push(edge(wobble+width*(1+.13*Math.sin(2*phase))));
    right.push(edge(wobble-width*(1+.16*Math.cos(1.4*phase))));
  }
  const outline = left.concat(right.reverse());
  let d = `M${outline[0]}`;
  for (let i=1; i<outline.length-1; i++) {
    const [x,y] = outline[i], [nx,ny] = outline[i+1];
    d += `Q${x},${y} ${emberSnap((x+nx)/2)},${emberSnap((y+ny)/2)}`;
  }
  return d+`L${outline[outline.length-1]}Z`;
}

// 石头前缘圆而紧，后缘是不规则火舌；与尾迹不同，这层始终贴着弹芯并沿弧线切向转动。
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

// 出生点取当时的弹道坐标，之后只受惯性和向下的重力影响，不再追随飞弹。
function emberMissileFallingFlames(pathAt, floorAt, radius, flightMs, lite) {
  const count = lite ? 6 : 19;
  return Array.from({length: count}, (_,i) => {
    const at = .045+.90*i/(count-1), p = emberLaunchProgress(at), pt = pathAt(p);
    const spread = Math.sin(i*2.39996), side = radius*(.30+.51*Math.abs(spread))*Math.sign(spread || 1);
    const back = radius*(.46+i%4*.23);
    const x = pt.x-pt.ux*back-pt.uy*side, y = pt.y-pt.uy*back+pt.ux*side;
    return {
      at: at*flightMs, x, y, floor: Math.max(y, floorAt(p)),
      vx: radius*(-pt.ux*(1.36+.47*(i%4))-pt.uy*spread*1.3),
      vy: radius*(.8+.39*(i%5)-pt.uy*.62), gravity:36*radius,
      life: (lite ? 161 : 305)+(i%5)*(lite ? 12 : 23),
      r: radius*(.16+.037*(i%4)+(i%5 === 1 ? .12 : 0)), hot:i%4 < 2
    };
  });
}

function emberMissilePaintFalling(nodes, drops, age, flash) {
  for (let i=0; i<drops.length; i++) {
    const d = drops[i], node = nodes[i], ms = age-d.at;
    if (ms <= 0) break;
    if (ms >= d.life) { node.setAttribute('opacity', '0'); continue; }
    const t = ms/1000, u = ms/d.life;
    const x = d.x+d.vx*t/(1+1.3*t), y = Math.min(d.floor, d.y+d.vy*t+.5*d.gravity*t*t);
    const v = d.vy+d.gravity*t, angle = Math.atan2(-d.vx, v)*180/Math.PI;
    const r = d.r*(1-.61*u), stretch = y === d.floor ? .62 : 1+Math.min(.88,v/210);
    node.setAttribute('transform', `translate(${emberSnap(x)} ${emberSnap(y)}) rotate(${emberSnap(angle)}) scale(${emberSnap(r)} ${emberSnap(r*stretch)})`);
    node.setAttribute('opacity', (flash ? .98 : .79)*emberSmooth(ms/23)*(1-u)**.86);
  }
}

function fireballFX(fromEl, toEl, isCurrentBattle) {
  if (!fireballSegmentAllowed()) return Promise.resolve();
  const svg = $('projectileFxSvg');
  const end = fireballPoint(toEl, svg, .5, .45);
  const center = fireballPoint(fromEl, svg, .5, .49);
  if (!center || !end) return Promise.resolve();
  const dir = end.x < center.x ? -1 : 1;
  const start = fireballPoint(fromEl, svg, dir < 0 ? .16 : .84, .47);
  if (!start) return Promise.resolve();

  const lite = animLevel === 'lite';
  const flash = window.V26?.fxAllowed?.('flash') !== false;
  const speed = (window.V24?.timeScale?.(100) ?? (lite ? 60 : 100)) / 100;
  const chargeMs = Math.round(200 * speed), flightMs = Math.round(225 * speed);
  const duration = chargeMs + flightMs;
  if (!duration) return Promise.resolve();
  const stageHeight = svg.clientHeight;
  const distance = Math.max(1, Math.hypot(end.x-start.x, end.y-start.y));
  const arc = Math.min(stageHeight*(lite ? .043 : .092), distance*(lite ? .078 : .128));
  const pathAt = emberMissilePath(start, end, arc);
  const size = Math.min(lite ? 66 : 90, Math.max(lite ? 44 : 58, stageHeight*(lite ? .103 : .138)));
  const radius = size*.28;
  const groundA = fireballPoint(fromEl, svg, .5, .97)?.y ?? start.y;
  const groundB = fireballPoint(toEl, svg, .5, .97)?.y ?? end.y;
  const floorAt = p => Math.min(stageHeight-4, groundA+(groundB-groundA)*p);
  const layers = lite ? EMBER_TAILS.slice(1) : EMBER_TAILS;
  const drops = emberMissileFallingFlames(pathAt, floorAt, radius, flightMs, lite);
  const scene = document.createElementNS(svg.namespaceURI, 'g');
  scene.setAttribute('class', 'fireball-flight-layer');
  const falling = document.createElementNS(svg.namespaceURI, 'g');
  falling.innerHTML = drops.map(d => emberFlameUse('fireball-falling-ember', d.hot)).join('');
  const orb = document.createElementNS(svg.namespaceURI, 'g');
  orb.setAttribute('class', 'fireball-fx is-charging');
  orb.setAttribute('transform', `translate(${start.x} ${start.y})`);
  const hasRock = EMBER_MISSILE_CORE.image.naturalWidth > 0;
  orb.innerHTML = (lite ? '' : '<g class="fireball-gather">'+emberMissileRunes(5)+emberMissileRunes(3)+
      Array.from({length: 13}, (_,i) => `<path class="fireball-inflow${i%3 === 0 ? ' fireball-gold' : ''}"/>`).join('')+'</g>') +
    `<g class="fireball-tail" visibility="hidden"><ellipse class="fireball-flight-light" rx="${radius*3.6}" ry="${radius*.64}"/>` +
    (lite || !flash ? '' : `<circle class="fireball-approach-light" r="${radius*3.9}"/>`) +
    '<g class="fireball-ribbons">'+layers.map(layer => `<path class="fireball-ribbon" fill="url(#emberTail${layer.name})"/>`).join('')+'</g>' +
    Array.from({length:lite ? 2 : 5}, (_,i) => `<ellipse class="fireball-tongue" fill="url(#${i%2 ? 'emberMissileGlint' : 'emberMissileHeat'})" rx="${radius*(1.35-i*.12)}" ry="${radius*(.89-i*.11)}"/>`).join('') + '</g>' +
    '<g class="fireball-mantle" visibility="hidden"><path class="fireball-mantle-shell"/><path class="fireball-mantle-seam"/></g>' +
    `<g class="fireball-seed"><ellipse class="fireball-core-light" rx="${size*.88}" ry="${size*.74}"/>` +
    (hasRock ? emberMissileSprite(EMBER_MISSILE_CORE,-size/2,-size/2,size,'fireball-core-cold') +
      emberMissileSprite(EMBER_MISSILE_CORE,-size/2,-size/2,size,'fireball-core-hot') :
      `<circle class="fireball-core-fallback" r="${radius}"/>`) + '</g>' +
    (lite || !flash ? '' : `<ellipse class="fireball-leading-heat" cx="${radius*.98}" rx="${radius*.49}" ry="${radius*.58}" opacity="0"/>`);
  const gather = orb.querySelector('.fireball-gather');
  const runes = gather?.querySelectorAll('.fireball-runes') ?? [];
  const inflow = gather?.querySelectorAll('.fireball-inflow') ?? [];
  const seed = orb.querySelector('.fireball-seed');
  const cold = orb.querySelector('.fireball-core-cold');
  const hot = orb.querySelector('.fireball-core-hot');
  const tail = orb.querySelector('.fireball-tail');
  const ribbons = tail.querySelector('.fireball-ribbons');
  const patches = ribbons.children;
  const tongues = tail.querySelectorAll('.fireball-tongue');
  const light = tail.querySelector('.fireball-flight-light');
  const approach = tail.querySelector('.fireball-approach-light');
  const rim = orb.querySelector('.fireball-leading-heat');
  const mantle = orb.querySelector('.fireball-mantle');
  scene.append(falling, orb);
  svg.appendChild(scene);
  const paintFalling = age => emberMissilePaintFalling(falling.children, drops, age, flash);

  function heatUp(elapsed) {
    const t = elapsed / chargeMs;
    const heat = Math.max(0, (t-.27)/.73)**.78;
    const yaw = Math.min(3, Math.floor(t*4));
    if (hasRock) {
      emberMissileFrame(cold, EMBER_MISSILE_CORE, yaw);
      emberMissileFrame(hot, EMBER_MISSILE_CORE, 12+yaw);
    }
    const swell = .37 + .63*Math.sin(t*Math.PI/2) + .075*Math.sin(emberUnit((t-.76)/.24)*Math.PI);
    seed.setAttribute('transform', `scale(${swell}) rotate(${dir*(t*20-20)})`);
    seed.style.setProperty('--ember-heat', heat);
    runes.forEach((rune,i) => {
      rune.setAttribute('transform', `rotate(${(i ? 1 : -1)*dir*t*(135+25*i)+i*29}) scale(${radius*(3.25-.53*i-(1.78-.27*i)*t)})`);
      rune.setAttribute('opacity', (i ? .87 : .51)*Math.sin(Math.PI*emberUnit(t*1.12)));
    });
    inflow.forEach((spark,i) => {
      const age = emberUnit((t-(i%6)*.075)/(.48+(i%4)*.032));
      const a = i*2.4+(i%5===0 ? -1 : 1)*dir*age*1.94;
      const r = radius*(.2+(2.1+i%5*.27)*(1-age**1.37));
      const x = Math.cos(a)*r, y = Math.sin(a)*r*.88, sweep = dir*(i%5===0 ? -.22 : .22);
      const bx = Math.cos(a-sweep)*(r+radius*.30), by = Math.sin(a-sweep)*(r+radius*.30)*.88;
      spark.setAttribute('d', `M${emberSnap(bx)},${emberSnap(by)} Q${emberSnap((bx+x)*.54)},${emberSnap((by+y)*.54)} ${emberSnap(x)},${emberSnap(y)}`);
      spark.setAttribute('opacity', Math.min(1, age/.17)*(1-age**3)*.90);
    });
  }
  let released = false;
  function fly(elapsed) {
    if (!released) {
      released = true;
      orb.classList.remove('is-charging');
      gather?.remove();
      cold?.remove();
      tail.setAttribute('visibility', 'visible');
      mantle.setAttribute('visibility', 'visible');
      seed.style.setProperty('--ember-heat', '1');
    }
    const age = elapsed-chargeMs, t = age/flightMs;
    const p = emberLaunchProgress(t);
    const head = pathAt(p);
    const angle = Math.atan2(head.uy,head.ux)*180/Math.PI;
    const coreScale = 1-.13*t;
    orb.setAttribute('transform', `translate(${head.x} ${head.y})`);
    if (hasRock) emberMissileFrame(hot, EMBER_MISSILE_CORE, 12+((3+Math.floor(t*13))%12));
    seed.setAttribute('transform', `rotate(${dir*(t*156+5)}) scale(${coreScale})`);
    mantle.setAttribute('transform', `rotate(${angle}) scale(${coreScale*radius})`);
    mantle.setAttribute('opacity', (flash ? 1 : .76)*(.72+.28*emberSmooth(age/45)));
    emberMissileMantlePaths(age).forEach((d,i) => mantle.children[i].setAttribute('d', d));
    if (rim) {
      rim.setAttribute('transform', `rotate(${angle}) scale(${coreScale})`);
      rim.setAttribute('opacity', (.35+.09*Math.sin(age*.10))*emberSmooth(t/.12));
    }
    light.setAttribute('cy', floorAt(p)-head.y);
    light.setAttribute('opacity', (flash ? .62 : .39)*Math.sin(Math.PI*(.09+.88*t)));
    if (approach) {
      approach.setAttribute('cx', end.x-head.x);
      approach.setAttribute('cy', end.y-head.y);
      approach.setAttribute('opacity', .46*emberSmooth((t-.59)/.41));
    }
    ribbons.setAttribute('transform', `rotate(${angle})`);
    ribbons.setAttribute('opacity', (flash ? 1 : .78)*(1-.36*emberSmooth((t-.84)/.16)));
    layers.forEach((layer,i) => patches[i].setAttribute('d', emberMissileRibbon(pathAt, head, p, radius, distance, age, layer)));
    tongues.forEach((tongue,i) => {
      const lag = (1.05+i*1.06)*radius/distance, back = p-lag;
      if (back <= 0) { tongue.setAttribute('opacity', '0'); return; }
      const pt = pathAt(back), phase = age*.047+i*2.13;
      const sway = radius*(.22+i*.055)*Math.sin(phase);
      tongue.setAttribute('transform', `translate(${emberSnap(pt.x-head.x-pt.uy*sway)} ${emberSnap(pt.y-head.y+pt.ux*sway)}) rotate(${Math.atan2(pt.uy,pt.ux)*180/Math.PI}) scale(${1+.15*Math.cos(phase)})`);
      tongue.setAttribute('opacity', (flash ? .78 : .44)*(1-i*.115)*emberSmooth(back/lag));
    });
    paintFalling(age);
  }

  heatUp(0);
  const allowed = () => scene.isConnected && isCurrentBattle() && fireballSegmentAllowed();
  return new Promise(resolve => emberMissileClock(duration, allowed,
    elapsed => elapsed < chargeMs ? heatUp(elapsed) : fly(elapsed), completed => {
      if (completed && released) {
        // 接触时消去弹芯和裹焰；已脱落的火粒继续按原方向下坠，不等它们落完才扣血。
        fly(duration);
        svg.querySelector('.fireball-wake-after')?.remove();
        scene.classList.add('fireball-wake-after');
        if (lite) orb.remove();
        else {
          light.remove();
          approach?.remove();
          orb.replaceChildren(tail);
          orb.setAttribute('class', 'fireball-tail-after');
        }
        const linger = Math.max(...drops.map(d => d.at+d.life-flightMs));
        emberMissileClock(linger, allowed, age => {
          paintFalling(flightMs+age);
          if (!lite && age < 110) tail.setAttribute('opacity', (1-age/110)**1.6);
          else if (orb.isConnected) orb.remove();
        }, () => scene.remove());
      } else scene.remove();
      resolve();
    }));
}

// 火雨在命中时发射，各自沿弹道下坠；碰到目标脚下的平面后小弹一次。
function emberMissileDebris(count, yFloor, scale, lite) {
  const g = 1440*scale;
  return Array.from({length:count}, (_,i) => {
    const a = i*2.39996+.19;
    const x = Math.cos(a)*(i%5+2)*1.9*scale, y = -(i%4)*2.4*scale;
    const vx = Math.cos(a)*(115+i%7*22)*scale;
    const vy = (-69-(i%6)*31+Math.sin(a)*66)*scale;
    const floor = Math.max(0, yFloor)-(i%5)*1.7*scale;
    const land = (-vy+Math.sqrt(vy*vy+2*g*Math.max(0,floor-y)))/g;
    return { x,y,vx,vy,g,floor,land, delay:10+i%5*9, life:(lite ? 216 : 545)+i%6*(lite ? 6 : 24), scale };
  });
}

function emberMissilePaintDebris(bit, particle, age) {
  const ms = age-particle.delay;
  if (ms <= 0 || ms >= particle.life) { bit.setAttribute('opacity', '0'); return; }
  const { x,y,vx,vy,g,floor,land,life,scale } = particle;
  const t = ms/1000, u = ms/life;
  const side = s => vx*s/(1+.94*s);
  const landed = t > land, up = -.30*(vy+g*land), b = Math.min(-2*up/g, Math.max(0,t-land));
  const px = x+(landed ? side(land)+.47*side(b) : side(t));
  const py = landed ? Math.min(floor,floor+up*b+.5*g*b*b) : y+vy*t+.5*g*t*t;
  const dv = landed ? (py < floor ? up+g*b : 0) : vy+g*t;
  const stretch = .024*(1-.52*u);
  bit.setAttribute('d', `M${emberSnap(px)},${emberSnap(py)} l${emberSnap(-vx*(landed ? .47 : 1)*stretch)},${emberSnap(Math.min(floor-py, -dv*stretch-.6*scale))}`);
  bit.setAttribute('opacity', .96*emberSmooth(ms/29)*(1-u)**.94);
}

// 参考 v2 的爆燃：白热冲击之后，外围火团向四周炸开，错开一拍的火舌向上卷。
// 中心仍用体积火焰图集，让这些小团只延伸轮廓，不盖掉最后的灰烟。
function emberMissileBurstFlames(radius, lite) {
  const count = lite ? 5 : 12;
  const flames = Array.from({length:count}, (_,i) => {
    const a = (i+.24*Math.sin(i*2.4))*EMBER_TAU/count+.23;
    const reach = radius*(2.13+.36*(i%4));
    return {
      x:Math.cos(a)*reach, y:(Math.sin(a)*.74-.23)*reach,
      r:radius*(.49+.068*(i%5)), delay:i%4*7, life:(lite ? 160 : 265)+i%5*18,
      phase:i*2.4, rising:false, hot:i%3 === 0
    };
  });
  for (let i=0, n=lite ? 1 : 4; i<n; i++) {
    const spread = n === 1 ? 0 : i/(n-1)-.5;
    flames.push({
      x:radius*(spread*2.9+.22), y:-radius*(3.02+(i%3)*.58),
      r:radius*(.62+i%2*.18), delay:38+i*21, life:(lite ? 168 : 300)+i*18,
      phase:i*2.18, rising:true, hot:i%2 === 0
    });
  }
  return flames;
}

function emberMissilePaintBurst(node, flame, age, flash) {
  const ms = age-flame.delay, t = ms/flame.life;
  if (t <= 0 || t >= 1) { node.setAttribute('opacity', '0'); return; }
  const e = flame.rising ? t*(1.5-.5*t) : emberOut(t);
  const wave = flame.phase+.043*ms;
  const sway = (flame.rising ? .66 : .20)*flame.r*e;
  const x = flame.x*e+sway*Math.sin(wave), y = flame.y*e+sway*.43*Math.cos(wave);
  const angle = flame.rising ? 13*Math.sin(wave) : Math.atan2(flame.x, -flame.y)*180/Math.PI+14*Math.sin(wave);
  const r = flame.r*(.53+.47*emberSmooth(t/.24))*(1-.66*t);
  const stretch = (flame.rising ? 1.57 : 1.10)+.23*Math.cos(wave)*(1-t);
  node.setAttribute('transform', `translate(${emberSnap(x)} ${emberSnap(y)}) rotate(${emberSnap(angle)}) scale(${emberSnap(r)} ${emberSnap(r*stretch)})`);
  node.setAttribute('opacity', (flash ? .95 : .73)*emberSmooth(t/.14)*(1-t)**1.56);
}

function fireballImpactFX(targetEl) {
  if (!fireballSegmentAllowed()) return;
  const svg = $('projectileFxSvg');
  const end = fireballPoint(targetEl, svg, .5, .45);
  if (!end) return;
  svg.querySelector('.fireball-impact')?.remove(); // 同时只绘制一处命中余波
  const lite = animLevel === 'lite';
  const flash = window.V26?.fxAllowed?.('flash') !== false;
  const impact = document.createElementNS(svg.namespaceURI, 'g');
  impact.setAttribute('class', 'fireball-impact');
  impact.setAttribute('transform', `translate(${end.x} ${end.y})`);
  const size = Math.min(lite ? 156 : 242, Math.max(lite ? 94 : 125, svg.clientHeight*(lite ? .28 : .39)));
  const ground = fireballPoint(targetEl, svg, .5, .97);
  const foot = Math.max(8, Math.min(svg.clientHeight-5, ground?.y ?? end.y+size*.30)-end.y);
  // 小窗口按舞台高度约束；落地的碎火不是第二次命中判定。
  const scale = size/220;
  const debris = emberMissileDebris(lite ? 5 : 19, foot, scale, lite);
  const flames = emberMissileBurstFlames(size*(lite ? .122 : .129), lite);
  const atlas = EMBER_MISSILE_IMPACT, count = atlas.cols * atlas.rows;
  const hasBurst = atlas.image.naturalWidth > 0;
  impact.innerHTML = (lite ? '' : `<g class="fireball-scorch" transform="translate(0 ${foot})">`+
    `<ellipse class="fireball-scorch-soot" rx="${size*.35}" ry="${size*.073}"/>` +
    `<ellipse class="fireball-scorch-light" rx="${size*.33}" ry="${size*.064}"/>` +
    `<ellipse class="fireball-floor-wave" stroke-width="${2.05*scale}"/></g>`) +
    `<ellipse class="fireball-impact-bloom" rx="${size*.66}" ry="${size*.54}"/>` +
    (flash && !lite ? `<circle class="fireball-impact-glint" r="${size*.56}"/>` : '') +
    `<ellipse class="fireball-impact-ring fireball-ring-hot" stroke-width="${(lite ? 1.7 : 3.7)*scale}"/>` +
    (lite ? '' : `<ellipse class="fireball-impact-ring fireball-ring-rune" stroke-width="${1.6*scale}"/>`) +
    flames.filter(flame => !flame.rising).map(flame => emberFlameUse('fireball-impact-lobe', flame.hot)).join('') +
    (hasBurst ? emberMissileSprite(atlas, -size/2, -size*144/atlas.tile, size, 'fireball-burst-sprite') :
      `<circle class="fireball-impact-fallback" r="${size*.34}"/>`) +
    flames.filter(flame => flame.rising).map(flame => emberFlameUse('fireball-impact-plume', flame.hot)).join('') +
    debris.map((_,i) => `<path class="fireball-debris${i%4 === 0 ? ' fireball-gold' : ''}" stroke-width="${(.95+i%4*.40)*scale}"/>`).join('');
  if (!flash) impact.classList.add('fireball-muted');
  svg.appendChild(impact);
  let sprite = impact.querySelector('.fireball-burst-sprite');
  const fallback = impact.querySelector('.fireball-impact-fallback');
  const bloom = impact.querySelector('.fireball-impact-bloom');
  const lobes = impact.querySelectorAll('.fireball-impact-lobe,.fireball-impact-plume');
  const rings = impact.querySelectorAll('.fireball-impact-ring');
  const rain = impact.querySelectorAll('.fireball-debris');
  const scorch = impact.querySelector('.fireball-scorch');
  const soot = scorch?.querySelector('.fireball-scorch-soot');
  const pool = scorch?.querySelector('.fireball-scorch-light');
  const floorWave = scorch?.querySelector('.fireball-floor-wave');
  const burstMs = lite ? 245 : 450;
  const duration = lite ? 255 : 735, epoch = battleEpoch;
  function paint(age) {
    const heat = emberUnit(age/(lite ? 177 : 270));
    bloom.setAttribute('transform', `scale(${.25+.75*emberOut(heat)})`);
    bloom.setAttribute('opacity', (flash ? .81 : .51)*(.46+.54*emberSmooth(age/32))*(1-heat)**1.75);
    if (sprite) {
      if (age >= burstMs) { sprite.remove(); sprite = null; }
      else {
        const n = Math.min(count-1, Math.floor(age*count/burstMs));
        emberMissileFrame(sprite, atlas, lite ? n-n%2 : n);
      }
    }
    if (fallback) {
      const t = Math.min(1, age/(lite ? 175 : 210));
      fallback.setAttribute('transform', `scale(${.24+.76*emberOut(t)})`);
      fallback.setAttribute('opacity', (flash ? 1 : .69)*(1-t)**1.55);
    }
    lobes.forEach((lobe,i) => emberMissilePaintBurst(lobe, flames[i], age, flash));
    rings.forEach((ring,i) => {
      const a = age-i*44, q = emberUnit(a/(lite ? 183 : 255+i*65));
      const radius = size*(.075+(lite ? .30 : .38+.11*i)*emberOut(q));
      ring.setAttribute('rx', radius);
      ring.setAttribute('ry', radius*(.91+i*.08));
      ring.setAttribute('opacity', (flash ? .88 : .54)*(i ? .73 : 1)*emberSmooth(a/23)*(1-q)**1.5);
      if (i) {
        ring.setAttribute('stroke-dasharray', `${radius*.28} ${radius*.16}`);
        ring.setAttribute('transform', `rotate(${q*52+7})`);
      }
    });
    rain.forEach((bit,i) => emberMissilePaintDebris(bit, debris[i], age));
    if (scorch) {
      const q = emberUnit((age-33)/310), radius = size*(.12+.48*emberOut(q));
      floorWave.setAttribute('rx', radius);
      floorWave.setAttribute('ry', radius*.215);
      floorWave.setAttribute('opacity', (flash ? .66 : .42)*emberSmooth((age-33)/34)*(1-q)**1.6);
      soot.setAttribute('opacity', .68*emberSmooth(age/155)*(1-emberSmooth((age-385)/350)));
      pool.setAttribute('opacity', (flash ? .66 : .46)*emberSmooth(age/120)*(1-emberSmooth((age-155)/525)));
    }
  }
  // 第一帧即锚定命中；爆炸和余火的时间轴不等待，也不控制卡牌伤害。
  paint(0);
  emberMissileClock(duration, () => impact.isConnected && epoch === battleEpoch && fireballSegmentAllowed(), paint, () => impact.remove());
}

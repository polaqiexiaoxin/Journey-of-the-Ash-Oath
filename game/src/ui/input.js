/**
 * 卡牌战斗 · 手牌指针输入 / 提示浮层 / 选中与拖拽（v1.7 R8：从 index.html 拆出的经典脚本）
 * 依赖 index.html 中定义的全局函数与状态（S / selectedUid / showTip 等），仅在浏览器运行期调用。
 */
'use strict';

let drag = null;
let selectAt = 0;   // 选中动作的时间戳，用来忽略紧随其后的同一次 click

/* v2.0 R3：多敌人目标辅助（单敌时全部回落到 #enemyActor，保持旧行为） */
function enemyUnitsNow() {
  return (typeof S !== 'undefined' && S && typeof RULES !== 'undefined') ? RULES.enemiesOf(S) : [];
}
function enemyUnitByUid(uid) {
  const list = enemyUnitsNow();
  for (let i = 0; i < list.length; i++) if (list[i].uid === uid) return list[i];
  return null;
}
function targetActorEl() {
  if (typeof S === 'undefined' || !S) return $('enemyActor');
  const list = enemyUnitsNow();
  if (list.length <= 1) return $('enemyActor');
  const unit = RULES.targetEnemy(S) || list[0];
  const uid = unit && unit.uid;
  const el = uid ? document.querySelector(`#stage .actor.enemy[data-uid="${uid}"]`) : null;
  return el || $('enemyActor');
}
function enemyActorAtPoint(x, y) {
  const acts = Array.from(document.querySelectorAll('#stage .actor.enemy'));
  for (let i = 0; i < acts.length; i++) {
    const a = acts[i];
    const unit = a.dataset && a.dataset.uid ? enemyUnitByUid(a.dataset.uid) : null;
    if (!unit || unit.hp <= 0) continue;
    const r = a.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;
    // 判定区域放宽：立绘主体偏右上，与单敌一致
    if (x > r.left + r.width * 0.05 && x < r.right && y > r.top && y < r.bottom) return { el: a, uid: a.dataset.uid || unit.uid };
  }
  return null;
}
function enemyUnitForEl(el) {
  if (!el || typeof S === 'undefined' || !S) return null;
  if (el.closest && el.closest('#playerPanel')) return S.player;
  const holder = el.closest && el.closest('[data-uid]');
  if (holder && holder.dataset.uid) {
    const u = enemyUnitByUid(holder.dataset.uid);
    if (u) return u;
  }
  const actor = el.closest && el.closest('.actor.enemy');
  if (actor && actor.dataset && actor.dataset.uid) {
    const u = enemyUnitByUid(actor.dataset.uid);
    if (u) return u;
  }
  return RULES.targetEnemy(S) || S.enemy;
}

/* 点击选牌：轻点选中，再点敌人/舞台打出；再点同一张或点空白取消 */
function toggleSelect(inst) {
  if (selectedUid === inst.uid) { clearSelect(); UI.renderHand(); return; }
  selectedUid = inst.uid;
  selectAt = performance.now();
  UI.renderHand();
  Sound.draw();
  showSelectHint(cardOf(inst));
}

function clearCombatVisuals() {
  const stage = $('stage');
  if (stage) stage.classList.remove('aoe-selecting');
  document.body.classList.remove('aoe-selecting');
  document.querySelectorAll('.lethal-preview, .thorns-preview, .drop-hover, .intent-peek').forEach((el) => {
    el.classList.remove('lethal-preview', 'thorns-preview', 'drop-hover', 'intent-peek');
  });
  document.querySelectorAll('#stage .actor.enemy .target-arrow').forEach((el) => {
    el.textContent = '▼ 目标';
    el.style.display = '';
  });
}

function clearSelect() {
  selectedUid = null;
  $('handArea').querySelectorAll('.card.selected').forEach(el => el.classList.remove('selected'));
  $('stageHint').classList.remove('show');
  $('selectTip').classList.remove('show');
  hideLockRing();
  hideDmgPreview();
  hideTargetTrail();
  clearCombatVisuals();
}

/* ---------- v2.0：选中手牌 → 目标的金色指向拖尾光效（纯视觉，不参与命中判定） ---------- */
function hideTargetTrail() {
  const old = document.getElementById('targetTrail');
  if (old) old.remove();
}

function updateTargetTrail(card) {
  hideTargetTrail();
  if (!card) return;
  const anim = (typeof animLevel !== 'undefined') ? animLevel : (document.body.dataset.anim || 'full');
  if (anim === 'off') return;
  const cardEl = document.querySelector('#handArea .card.selected');
  if (!cardEl) return;
  const targetEl = card.target === 'enemy' ? targetActorEl() : $('stage');
  if (!targetEl) return;
  const cr = cardEl.getBoundingClientRect();
  const tr = targetEl.getBoundingClientRect();
  const isEnemy = card.target === 'enemy';
  const sx = cr.left + cr.width * 0.55;
  const sy = cr.top + cr.height * 0.08;
  const ex = isEnemy ? tr.left + tr.width * 0.52 : tr.left + tr.width * 0.5;
  const ey = isEnemy ? tr.top + tr.height * 0.40 : tr.top + tr.height * 0.32;
  const dx = ex - sx, dy = ey - sy;
  const bend = Math.min(160, Math.max(70, Math.abs(dx) * 0.22));
  const cx = sx + dx * 0.44;
  const cy = Math.min(sy, ey) - bend;
  const d = `M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`;
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.id = 'targetTrail';
  svg.setAttribute('class', 'target-trail');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('width', window.innerWidth);
  svg.setAttribute('height', window.innerHeight);
  svg.setAttribute('viewBox', `0 0 ${window.innerWidth} ${window.innerHeight}`);
  const glow = document.createElementNS(NS, 'path');
  glow.setAttribute('class', 'trail-glow');
  glow.setAttribute('d', d);
  const line = document.createElementNS(NS, 'path');
  line.setAttribute('class', 'trail-line');
  line.setAttribute('d', d);
  const orb = document.createElementNS(NS, 'circle');
  orb.setAttribute('class', 'trail-orb');
  orb.setAttribute('cx', sx.toFixed(1));
  orb.setAttribute('cy', sy.toFixed(1));
  orb.setAttribute('r', '3.2');
  const arrow = document.createElementNS(NS, 'path');
  arrow.setAttribute('class', 'trail-arrow');
  arrow.setAttribute('d', `M ${ex.toFixed(1)} ${(ey - 9).toFixed(1)} L ${(ex + 9).toFixed(1)} ${ey.toFixed(1)} L ${ex.toFixed(1)} ${(ey + 9).toFixed(1)} L ${(ex - 9).toFixed(1)} ${ey.toFixed(1)} Z`);
  svg.appendChild(glow);
  svg.appendChild(line);
  svg.appendChild(orb);
  svg.appendChild(arrow);
  document.body.appendChild(svg);
}

function showSelectHint(card) {
  const tip = $('selectTip');
  const multi = enemyUnitsNow().filter((u) => u && u.hp > 0).length > 1;
  if (card.target === 'enemy') {
    if (!multi || typeof langMode !== 'undefined' && langMode === 'en') tip.textContent = '点击敌人打出';
    else tip.textContent = card.aoe ? '点击敌人释放范围牌（伤害所有敌人）' : '点击敌人打出（点其他敌人 / Tab 切换目标）';
  } else tip.textContent = '点击舞台打出';
  tip.classList.add('show');
  if (card.target === 'enemy') showLockRing();
  else $('stageHint').classList.add('show');
  updateDmgPreview();
  updateTargetTrail(card);
}

/* ---------- v2.2：多敌出牌预演（守护减伤 / 破甲 / 击杀 / 荆棘反伤 / 拖拽悬停目标） ---------- */
function predictOnFoe(card, foe) {
  const per = cardPreview(card, foe);           // 与实战同一套公式：力量 / 首攻 / 易伤 / 守护减伤 / 连契指环
  const hits = card.hits || 1;
  const total = per * hits;
  const blockAfter = Math.max(0, (foe.block || 0) - (card.sunder || 0));
  const absorbed = Math.min(blockAfter, total);
  const hpLoss = Math.max(0, total - absorbed);
  const guardRed = (card.type === 'attack' && !card.pierceGuard && typeof RULES !== 'undefined') ? RULES.guardReductionFor(S, foe) : 0;
  const thorns = (card.type === 'attack' && typeof RULES !== 'undefined') ? RULES.thornsOf(foe) : 0;
  // v3.2.1 BUG-09：反伤只结算「命中后目标仍存活」的段数（与 resolveCard 一致）——
  // 致死段不反伤，目标死后剩余段不再结算；用「护甲 + 生命」折算实际生效段数。
  let effHits = hits;
  if (thorns > 0 && foe.hp > 0) {
    if (per > 0) {
      const killHit = Math.ceil((foe.hp + blockAfter) / per);
      effHits = Math.min(hits, killHit);
      if (hpLoss >= foe.hp) effHits = Math.max(0, effHits - 1);
    }
  } else effHits = 0;
  const reflect = thorns * effHits;
  return { per, hits, total, absorbed, hpLoss, guardRed, thorns, reflect, lethal: foe.hp > 0 && hpLoss >= foe.hp };
}

function clearPreviewMarks() {
  document.querySelectorAll('.lethal-preview, .thorns-preview').forEach((el) => el.classList.remove('lethal-preview', 'thorns-preview'));
  document.querySelectorAll('#stage .actor.enemy .target-arrow').forEach((el) => { el.textContent = '▼ 目标'; });
}

function applyPreviewMarks(card, activeFoe) {
  clearPreviewMarks();
  const stage = $('stage');
  if (stage) stage.classList.remove('aoe-selecting');
  document.body.classList.remove('aoe-selecting');
  if (!card || card.target !== 'enemy' || !card.dmg || !S) return;
  const foes = enemyUnitsNow();
  const alive = foes.filter((u) => u && u.hp > 0);
  const multi = foes.length > 1;
  if (card.aoe && alive.length > 1) {
    if (stage) stage.classList.add('aoe-selecting');
    document.body.classList.add('aoe-selecting');
  }
  const targets = card.aoe ? alive : (activeFoe && activeFoe.hp > 0 ? [activeFoe] : []);
  targets.forEach((foe) => {
    const pred = predictOnFoe(card, foe);
    const actor = typeof actorElForEnemy === 'function' ? actorElForEnemy(foe) : null;
    const panel = document.querySelector(`.enemy-panel-item[data-uid="${foe.uid}"]`);
    [actor, panel].forEach((el) => {
      if (!el) return;
      el.classList.toggle('lethal-preview', pred.lethal);
      el.classList.toggle('thorns-preview', pred.reflect > 0);
    });
    if (actor && multi) {
      const arrow = actor.querySelector('.target-arrow');
      if (arrow) {
        let txt = '▼ 目标';
        if (pred.lethal) txt += ' · 击杀';
        else if (pred.reflect > 0) txt += ' · 荆棘';
        arrow.textContent = txt;
      }
    }
  });
}

/* ---------- v0.7 出牌伤害预览：选中 / 拖拽攻击牌时显示预计伤害（v2.2 支持拖拽悬停与多敌标记刷新） ---------- */
function hideDmgPreview() {
  $('dmgPreview').classList.remove('show');
}

/* v2.2：调试 / E2E 读取当前出牌预演（含拖拽悬停目标、击杀与荆棘标记） */
function collectCombatPreview() {
  let card = null;
  if (drag) card = drag.card;
  else if (selectedUid && S && S.hand) {
    const inst = S.hand.find((c) => c.uid === selectedUid);
    if (inst) card = cardOf(inst);
  }
  if (!card || card.target !== 'enemy' || !card.dmg || !S) return null;
  const foes = enemyUnitsNow().filter((u) => u && u.hp > 0);
  const hover = (drag && drag.hoverUid) ? enemyUnitByUid(drag.hoverUid) : null;
  const foe = (hover && hover.hp > 0) ? hover : (RULES.targetEnemy(S) || S.enemy);
  if (!foe) return null;
  const pred = predictOnFoe(card, foe);
  return {
    cardId: card.id || card.name || '', aoe: !!card.aoe,
    targetUid: foe.uid || null, hoverUid: (drag && drag.hoverUid) || null,
    per: pred.per, hits: pred.hits, total: pred.total, absorbed: pred.absorbed, hpLoss: pred.hpLoss,
    lethal: pred.lethal, guardRed: pred.guardRed, thorns: pred.thorns, reflect: pred.reflect,
    aoeSelecting: !!($('stage') && $('stage').classList.contains('aoe-selecting')),
    hoverClass: Array.from(document.querySelectorAll('.drop-hover')).map((el) => el.dataset.uid || '').filter(Boolean),
    lethalUids: Array.from(document.querySelectorAll('.lethal-preview')).map((el) => el.dataset.uid || '').filter(Boolean),
    thornsUids: Array.from(document.querySelectorAll('.thorns-preview')).map((el) => el.dataset.uid || '').filter(Boolean)
  };
}

function refreshCombatPreview() {
  if (typeof S === 'undefined' || !S || !S.hand || S.over) {
    clearPreviewMarks();
    document.querySelectorAll('.drop-hover').forEach((el) => el.classList.remove('drop-hover'));
    const stage = $('stage');
    if (stage) stage.classList.remove('aoe-selecting');
    document.body.classList.remove('aoe-selecting');
    hideDmgPreview();
    return;
  }
  updateDmgPreview();
}

function updateDmgPreview() {
  const box = $('dmgPreview');
  let card = null;
  if (drag) card = drag.card;
  else if (selectedUid && S && S.hand) {
    const inst = S.hand.find(c => c.uid === selectedUid);
    if (inst) card = cardOf(inst);
  }
  document.querySelectorAll('.drop-hover').forEach((el) => el.classList.remove('drop-hover'));
  const stage = $('stage');
  if (!card || card.target !== 'enemy' || !card.dmg || !canPlay(card)) {
    clearPreviewMarks();
    if (stage) stage.classList.remove('aoe-selecting');
    document.body.classList.remove('aoe-selecting');
    hideDmgPreview();
    return;
  }
  const foes = enemyUnitsNow();
  const alive = foes.filter((u) => u && u.hp > 0);
  const multi = foes.length > 1;
  const hoverFoe = (drag && drag.hoverUid) ? enemyUnitByUid(drag.hoverUid) : null;
  const foe = (hoverFoe && hoverFoe.hp > 0) ? hoverFoe : ((typeof RULES !== 'undefined' && S) ? (RULES.targetEnemy(S) || S.enemy) : S.enemy);
  if (drag && drag.hoverUid && foe) {
    const ha = typeof actorElForEnemy === 'function' ? actorElForEnemy(foe) : null;
    const hp = document.querySelector(`.enemy-panel-item[data-uid="${foe.uid}"]`);
    [ha, hp].forEach((el) => { if (el) el.classList.add('drop-hover'); });
  }
  applyPreviewMarks(card, foe);
  const pred = predictOnFoe(card, foe);
  let sub = (card.aoe && multi ? `全体 ×${alive.length} · ` : '') + (pred.hits > 1 ? `共 ${pred.total} · ` : '') + `生命 -${pred.hpLoss}` + (pred.absorbed > 0 ? ` · 护甲 -${pred.absorbed}` : '');
  if (pred.guardRed > 0) sub += ` · 守护 -${Math.round(pred.guardRed * 100)}%`;
  if (pred.reflect > 0) sub += ` · 荆棘反伤 ${pred.reflect}`;
  if (pred.lethal) sub += ' · 可击杀';
  box.innerHTML = `<span class="dp-l">${pred.lethal ? '击杀预测' : '预计伤害'}</span><b class="dp-v">${pred.per}${pred.hits > 1 ? `<i>×${pred.hits}</i>` : ''}</b><span class="dp-s">${sub}</span>`;
  const anchor = multi ? (typeof actorElForEnemy === 'function' ? actorElForEnemy(foe) : targetActorEl()) : $('enemyPanel');
  const r = (anchor || targetActorEl()).getBoundingClientRect();
  box.style.left = (r.left + r.width / 2) + 'px';
  box.style.top = (multi ? Math.max(8, r.top - 56) : r.bottom + 10) + 'px';
  box.classList.add('show');
}

/* ---------- v0.7 状态 / 意图悬停说明（v0.9：新增灼烧/荆棘/蓄力） ---------- */
let tipEl = null;
const tipBox = document.getElementById('tipBox');

function tipHTML(el) {
  if (el.id === 'intentBadge' || (el.classList && (el.classList.contains('intent') || el.classList.contains('pintent')))) {
    const unit = enemyUnitForEl(el) || S.enemy;
    const it = unit ? unit.intent : (S && S.intent);
    if (!it) return '';
    let desc;
    if (it.type === 'attack') {
      desc = `下一招对玩家造成 <b>${it.value}</b> 点伤害`;
      const hits = Math.max(1, it.hits || 1);
      const base = it.base != null ? it.base : it.value;
      const st = unit && unit.status ? unit.status : {};
      const parts = [];
      if (base !== it.value) {
        if (st.strength) parts.push(`基础 ${base} + 力量 ${st.strength}`);
        if (st.weak > 0) parts.push(`虚弱 ×${CONFIG.weakMult}`);
        if (S && S.player && S.player.status && S.player.status.vulnerable > 0) parts.push(`易伤 ×${CONFIG.vulnMult}`);
        if (parts.length) desc += `（${parts.join('，')}）`;
      }
      if (unit && S && typeof RULES !== 'undefined' && RULES.linkBonusFor) {
        const lb = RULES.linkBonusFor(S, unit);
        if (lb > 0) desc += `<br>连携：同系友军存活，本回合该系首次攻击 <b>+${lb}</b>（每回合每系一次）`;
      }
      if (S && S.linkUsed && unit && unit.link && S.linkUsed[unit.link.tag]) desc += '<br><span class="muted">本回合该系连携已触发</span>';
      desc += `<br>攻击次数：<b>${hits}</b> 次`;
      if (S && S.player) {
        const loss = Math.max(0, it.value * hits - (S.player.block || 0));
        desc += `<br>预计损失生命：<b>${loss}</b>（未计连携加成）`;
        if (loss >= S.player.hp) desc += `<br><b class="lethal-tip">致命一击！将直接击败你</b>`;
      }
    } else if (it.type === 'block') desc = `下一招为自身获得 <b>${it.value}</b> 点护甲`;
    else if (it.type === 'summon') desc = `下一招召唤 <b>${it.name || '唤骨'}</b> 小怪（上限 ${it.maxMinions || 1} 只）`;
    else desc = `下一招给予玩家 <b>${it.value}</b> 层虚弱`;
    if (it.type === 'summon') return `<b>${it.name || '唤骨'}</b><br>${desc}`;
    return `<b>${it.name} ${it.value}</b><br>${desc}`;
  }
  // v1.1：HUD 遗物悬停说明
  if (el.dataset && el.dataset.relic) {
    const r = RULES.getRelic(el.dataset.relic);
    if (r) return `<b>${r.name}</b><br>${r.desc}`;
  }
  // v2.1：HUD 药水 / 金币 / 进阶 / 层数 / 牌组 悬停说明
  if (el.classList && el.classList.contains('run-potion')) {
    const idx = parseInt(el.dataset.potionIdx || el.dataset.potionEmpty || '0', 10) || 0;
    const pid = (typeof Run !== 'undefined' && Run && Array.isArray(Run.potions)) ? Run.potions[idx] : null;
    if (!pid) return `<b>空药水栏</b><br>战斗中点击药水使用；每局最多 ${RULES.POTION_SLOTS || 3} 格，可在商店购买或奖励获得`;
    const p = RULES.getPotion(pid);
    if (!p) return '';
    const targetTxt = p.target === 'enemy' ? '<br>目标：当前选中的敌人' : '';
    return `<b>${p.glyph || ''} ${p.name}</b><br>${p.desc}<br>点击使用${targetTxt}`;
  }
  if (el.classList && el.classList.contains('run-gold')) {
    const g = (typeof Run !== 'undefined' && Run) ? (Run.gold || 0) : 0;
    return `<b>金币 ${g}</b><br>用于商店购买卡牌 / 遗物 / 药水，或支付删牌服务；战斗胜利、精英与首领额外掉落。`;
  }
  if (el.classList && el.classList.contains('run-asc')) {
    if (el.classList.contains('run-daily')) return '<b>每日挑战</b><br>固定当日种子、烬誓骑士与进阶 3；每日首次通关计入每日记录。';
    const a = (typeof Run !== 'undefined' && Run) ? (Run.ascension || 0) : 0;
    return `<b>进阶 ${a}</b><br>每级敌人最大生命 +7%；每 3 级敌人全部攻击意图 +1（进阶 1–3 为 +1，4–5 为 +2）；不影响金币与奖励。`;
  }
  if (el.classList && (el.classList.contains('run-act') || el.classList.contains('run-txt'))) {
    if (typeof Run === 'undefined' || !Run) return '';
    const actMax = (window.BattleRules && window.BattleRules.ACT_MAX) || 2;
    const act = Math.min(actMax, Math.max(1, Run.act | 0 || 1));
    return `<b>第 ${act} / ${actMax} 幕 · 第 ${((Run.floor | 0) + 1)} / ${RULES.MAP_ROWS} 层</b><br>当前节点进度与首领倒计时；击败幕终首领后进入下一幕或整局结算。`;
  }
  if (el.classList && el.classList.contains('run-deck')) {
    return '<b>牌组一览（快捷键 D）</b><br>查看当前牌组全部卡牌与数量；战斗中点击可反复查看，不消耗回合。';
  }
  // v2.1：手牌关键词标签悬停说明（延迟 250ms，显示在卡牌上方不遮挡卡面）
  if (el.classList && el.classList.contains('tag') && el.closest && el.closest('.card')) {
    const kw = el.dataset.keyword || el.textContent.trim();
    const tips = {
      '斩击': '单段物理攻击，伤害按力量 / 虚弱 / 易伤正常结算。',
      '连击': '同一张牌连续命中多次；每一段都分别结算格挡、荆棘与易伤。',
      '灼魂': '攻击并附加灼烧；灼烧在目标回合结束结算且无视护甲。',
      '重击': '高费用高伤害单段攻击，更容易触发重击顿帧与屏震。',
      '吸魂': '造成伤害并把其中一部分转化为自身生命（先扣目标护甲后的实际生命损失）。',
      '护盾': '获得格挡，优先抵消即将受到的伤害（护甲在自身回合开始时清零）。',
      '易伤': '施加易伤：目标受到的攻击伤害提高，每回合结束层数 -1。',
      '力量': '获得力量：每段攻击伤害增加，常驻整场战斗。',
      '战术': '战术类效果牌：提供抽牌 / 调整手牌等非直接伤害收益。',
      '涌泉': '回复生命并可能附带护甲，适合在安全回合补充状态。',
      '回能': '回复能量，本回合可继续打出更多牌。',
      '灼烧': '灼烧：目标回合结束时受到等同层数的伤害（无视护甲），随后层数 -1。',
      '吸血': '回复等同于实际造成生命损失比例的生命。',
      '荆棘': '荆棘：被攻击牌命中时对攻击者反弹伤害；也可在打出时获得荆棘层数。',
      '蓄力': '蓄力：下一张攻击牌伤害 ×2，每打出一张攻击牌消耗 1 层。',
      '消耗': '消耗：打出后本场战斗不再回到弃牌堆。',
      '守护': '守护：该敌人存活时，其他友方敌人受到的攻击伤害 -25%（向下取整）；护卫自身不受影响，破誓斩等可无视守护。',
      '连携': '连携：同系友军存活时，该系敌人每回合首次攻击 +2（每回合每系至多触发一次）。',
      '横扫': '横扫：范围攻击牌，对所有存活敌人结算同一伤害（分别计护甲、守护与荆棘）。',
      '破誓': '破誓：对受「守护」保护的目标额外 +3 伤害并无视守护减伤。',
      '破甲': '破甲：出牌时先削减目标最多 6 点护甲，再结算伤害。',
      '猎卫': '猎卫：若击杀「守护」护卫，获得 1 点能量。',
      '换位': '换位：若还有其他存活敌人，攻击后自动切换到下一目标并抽 1 张牌。'
    };
    const t = tips[kw];
    if (t) return `<b>${kw}</b><br>${t}`;
    return '';
  }
  const unit = enemyUnitForEl(el) || S.enemy;
  if (!unit) return '';
  const s = unit.status;
  if (el.classList.contains('guard')) return `<b>🛡 守护</b><br>${RULES.KEYWORDS.guard.desc}`;
  if (el.classList.contains('link')) return `<b>⛓ 连携 +${RULES.LINK_BONUS || 2}</b><br>${RULES.KEYWORDS.link.desc}`;
  if (el.classList.contains('enrage')) {
    const ec = RULES.getEnemy(unit.id || 'molge').phase2 || {};
    return `<b>${ec.name || '狂怒'}</b><br>${ec.text || '半血狂怒：获得强化'}`;
  }
  if (el.classList.contains('str')) return `<b>力量 +${s.strength}</b><br>每段攻击伤害 +${s.strength}（常驻，不随回合衰减）`;
  if (el.classList.contains('vuln')) return `<b>易伤 ${s.vulnerable} 回合</b><br>受到的攻击伤害 ×${CONFIG.vulnMult}；该单位回合结束 -1`;
  if (el.classList.contains('weak')) return `<b>虚弱 ${s.weak} 回合</b><br>造成的攻击伤害 ×${CONFIG.weakMult}（向下取整）；该单位回合结束 -1`;
  if (el.classList.contains('burn')) return `<b>灼烧 ${s.burn} 层</b><br>该单位回合结束时受到 <b>${s.burn}</b> 点伤害（无视护甲），随后层数 -1`;
  if (el.classList.contains('thorns')) return `<b>荆棘 ${s.thorns} 层</b><br>受到攻击牌命中时，对攻击者反弹 <b>${s.thorns}</b> 点伤害（先扣其护甲）`;
  if (el.classList.contains('charge')) return `<b>蓄力 ${s.charge} 层</b><br>下一张攻击牌伤害 ×2，每张消耗 1 层`;
  return '';
}

function positionTip(x, y) {
  const w = tipBox.offsetWidth, h = tipBox.offsetHeight;
  let left = x + 16, top = y + 16;
  if (left + w > window.innerWidth - 8) left = x - w - 14;
  if (top + h > window.innerHeight - 8) top = y - h - 14;
  tipBox.style.left = Math.max(8, left) + 'px';
  tipBox.style.top = Math.max(8, top) + 'px';
}
/* v2.1：关键词 tooltip 显示在卡牌上方，避免遮挡卡面 */
function positionTipAboveCard(el) {
  const card = el.closest && el.closest('.card');
  if (!card) return false;
  const r = card.getBoundingClientRect();
  const w = tipBox.offsetWidth, h = tipBox.offsetHeight;
  const left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2));
  const top = Math.max(8, r.top - h - 10);
  tipBox.style.left = left + 'px';
  tipBox.style.top = top + 'px';
  return true;
}

function showTip(el, x, y) {
  const html = tipHTML(el);
  if (!html) { hideTip(); return; }
  tipEl = el;
  tipBox.innerHTML = html;
  tipBox.classList.add('show');
  if (!(el.classList && el.classList.contains('tag') && positionTipAboveCard(el))) positionTip(x, y);
}

function hideTip() {
  tipEl = null;
  tipBox.classList.remove('show');
  tipBox.innerHTML = '';
}

const TIP_SEL = '.chip, #intentBadge, .intent, .pintent, .run-relic, .run-potion, .run-gold, .run-asc, .run-act, .run-txt, .run-deck, #handArea .card .tag';
let tipDelayTimer = 0;
document.addEventListener('pointerover', (e) => {
  const el = e.target.closest && e.target.closest(TIP_SEL);
  if (!el || el === tipEl) return;
  clearTimeout(tipDelayTimer);
  const isKeyword = !!(el.classList && el.classList.contains('tag') && el.closest && el.closest('.card'));
  const x = e.clientX, y = e.clientY;
  if (isKeyword) { if (tipEl && tipEl !== el) hideTip(); tipDelayTimer = setTimeout(() => { showTip(el, x, y); }, 250); }
  else showTip(el, x, y);
});
document.addEventListener('pointermove', (e) => {
  if (!tipEl) return;
  if (!tipEl.isConnected) { hideTip(); return; }
  if (tipEl.classList && tipEl.classList.contains('tag') && tipEl.closest && tipEl.closest('.card')) { positionTipAboveCard(tipEl); return; }
  positionTip(e.clientX, e.clientY);
});
document.addEventListener('pointerout', (e) => {
  const from = e.target.closest && e.target.closest(TIP_SEL);
  if (!from) return;
  const to = e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest(TIP_SEL);
  if (from !== to) clearTimeout(tipDelayTimer);
  if (!tipEl) return;
  if (from && from === tipEl && to !== from) hideTip();
});
document.addEventListener('pointerdown', () => { clearTimeout(tipDelayTimer); hideTip(); }, true);

function showLockRing(targetEl) {
  let ring = $('lockRing');
  if (!ring) {
    ring = document.createElement('div');
    ring.className = 'lock-ring show';
    ring.id = 'lockRing';
    document.body.appendChild(ring);
  }
  let el = targetEl || null;
  if (!el && drag && drag.hoverUid && typeof enemyUnitByUid === 'function' && typeof actorElForEnemy === 'function') {
    const u = enemyUnitByUid(drag.hoverUid);
    if (u) el = actorElForEnemy(u);
  }
  if (!el) el = targetActorEl();
  const r = el.getBoundingClientRect();
  ring.style.position = 'fixed';
  ring.style.left = (r.left + r.width / 2) + 'px';
  ring.style.top = (r.top + r.height * 0.88) + 'px';
  ring.style.width = (r.width * 0.7) + 'px';
  ring.style.height = (r.width * 0.2) + 'px';
  ring.style.zIndex = 850;
  ring.classList.add('show');
}

function hideLockRing() {
  const ring = $('lockRing');
  if (ring) ring.remove();
}

function attachPointer(el, inst) {
  el.addEventListener('pointerenter', () => {
    if (drag) return;
    el.classList.add('hover');
  });
  el.addEventListener('pointerleave', () => el.classList.remove('hover'));

  el.addEventListener('pointerdown', (e) => {
    if (!S || S.turn !== 'player' || S.over) return;
    e.preventDefault();
    const wasSelected = selectedUid === inst.uid;
    // v3.3.1 BUG-17：拖起前先清掉选中缩放，卡面尺寸/坐标按基础状态测量，避免拖拽尺寸跳变
    if (selectedUid) clearSelect();
    const r = el.getBoundingClientRect();
    const hand = $('handArea');
    const hr = hand ? hand.getBoundingClientRect() : { left: 0, top: 0 };
    const z = parseFloat(document.body.style.zoom) || 1;
    drag = {
      inst, el,
      offX: e.clientX - r.left,
      offY: e.clientY - r.top,
      startX: e.clientX, startY: e.clientY,
      startRect: { left: r.left, top: r.top, width: r.width, height: r.height },
      moved: false,
      wasSelected,
      hoverUid: null,
      card: cardOf(inst)
    };
    el.classList.add('dragging');
    el.classList.remove('hover');
    hideTargetTrail();
    // v3.3.1 BUG-17：#handArea 固定屏幕底部且是卡牌包含块，left/top 必须写容器局部坐标（并换算界面缩放）
    el.style.width = (r.width / z) + 'px';
    el.style.height = (r.height / z) + 'px';
    el.style.left = ((r.left - hr.left) / z) + 'px';
    el.style.top = ((r.top - hr.top) / z) + 'px';
    updateDmgPreview();          // 拖起攻击牌也显示预计伤害
    try { el.setPointerCapture(e.pointerId); } catch (err) { /* 合成事件没有活动指针，忽略 */ }
  });

  el.addEventListener('pointermove', (e) => {
    if (!drag || drag.el !== el) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (Math.hypot(dx, dy) > 5) drag.moved = true;
    // v3.3.1 BUG-17：指针视口坐标 → #handArea 局部坐标，避免再叠加 handArea.top 导致卡牌飞出屏幕
    const hand = $('handArea');
    const hr = hand ? hand.getBoundingClientRect() : { left: 0, top: 0 };
    const z = parseFloat(document.body.style.zoom) || 1;
    el.style.left = (((e.clientX - drag.offX) - hr.left) / z) + 'px';
    el.style.top = (((e.clientY - drag.offY) - hr.top) / z) + 'px';
    updateDropFeedback(e.clientX, e.clientY);
  });

  el.addEventListener('pointerup', (e) => {
    if (!drag || drag.el !== el) return;
    const card = drag.card;
    const wasSelected = drag.wasSelected;
    const multi = enemyUnitsNow().length > 1;
    if (multi && (card.target === 'enemy' || card.vuln || card.burn)) {
      const hitFoe = enemyActorAtPoint(e.clientX, e.clientY);
      if (hitFoe && hitFoe.uid && S && S.targetUid !== hitFoe.uid && typeof setTargetEnemy === 'function') {
        setTargetEnemy(hitFoe.uid);
      }
    }
    const valid = hitTest(card, e.clientX, e.clientY);
    const moved = drag.moved;

    if (moved) {
      if (valid) { cleanupDrag(); playCard(inst); return; }
      // v3.2：非法落点 → 160ms 回弹到原手牌槽位，再重绘手牌
      returnDraggedCard(el, drag, () => { clearSelect(); UI.renderHand(); });
      return;
    }
    cleanupDrag();
    // 轻点：选中 / 取消选中，不再直接出牌
    if (!canPlay(card)) { flashEnergy(); clearSelect(); UI.renderHand(); return; }
    if (wasSelected) { clearSelect(); UI.renderHand(); return; }   // 再点已选中的牌：取消选中
    toggleSelect(inst);
  });

  el.addEventListener('pointercancel', () => {
    if (drag && drag.el === el) {
      returnDraggedCard(el, drag, () => {
        UI.renderHand();
        if (selectedUid && S) {
          const cur = S.hand.find(c => c.uid === selectedUid);
          if (cur) showSelectHint(cardOf(cur));
        }
      });
    }
  });
}

function hitTest(card, x, y) {
  if (S.energy < card.cost) return false;
  if (card.target === 'enemy') {
    if (enemyUnitsNow().length > 1) return !!enemyActorAtPoint(x, y);
    const r = $('enemyActor').getBoundingClientRect();
    // 敌人判定区域放宽：立绘主体偏右上
    return x > r.left + r.width * 0.05 && x < r.right && y > r.top && y < r.bottom;
  }
  const s = $('stage').getBoundingClientRect();
  return x > s.left && x < s.right && y > s.top && y < s.bottom;
}

function updateDropFeedback(x, y) {
  if (!drag) return;
  const card = drag.card;
  const valid = hitTest(card, x, y);
  const hit = card.target === 'enemy' ? enemyActorAtPoint(x, y) : null;
  drag.hoverUid = (hit && hit.uid) || null;
  const stage = $('stage');
  if (stage) {
    const aliveN = enemyUnitsNow().filter((u) => u && u.hp > 0).length;
    const aoeOn = card.target === 'enemy' && !!card.aoe && aliveN > 1;
    stage.classList.toggle('aoe-selecting', aoeOn);
    document.body.classList.toggle('aoe-selecting', aoeOn);
  }
  drag.el.classList.toggle('invalid', !valid && S.energy < card.cost);
  $('stageHint').classList.toggle('show', !!valid && card.target === 'none');

  hideLockRing();
  if (card.target === 'enemy' && valid) showLockRing(hit ? hit.el : null);
  updateDmgPreview();
}

/* v3.2：拖拽取消 / 非法落点 160ms 回弹（WAAPI；禁用动态效果或环境不支持时立即收尾） */
function returnDraggedCard(el, dragObj, after) {
  const finish = () => { cleanupDrag(); if (typeof after === 'function') after(); };
  let skip = false;
  try { skip = (typeof reducedMotion === 'function' && reducedMotion()); } catch (e) { skip = false; }
  if (skip || !el || typeof el.animate !== 'function' || !dragObj || !dragObj.startRect) { finish(); return; }
  try {
    const cur = el.getBoundingClientRect();
    const z = parseFloat(document.body.style.zoom) || 1;
    const dx = Math.round((dragObj.startRect.left - cur.left) / z);
    const dy = Math.round((dragObj.startRect.top - cur.top) / z);
    el.classList.remove('invalid');
    let done = false;
    const once = () => { if (done) return; done = true; finish(); };
    const anim = el.animate([
      { transform: 'translate(0px, 0px) rotate(-3deg) scale(1.06)', opacity: 1 },
      { transform: 'translate(' + dx + 'px,' + dy + 'px) rotate(0deg) scale(.96)', opacity: .35 }
    ], { duration: 160, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'forwards' });
    anim.onfinish = once;
    anim.oncancel = once;
    setTimeout(once, 220);
  } catch (e) { finish(); }
}

function cleanupDrag() {
  if (drag) drag.el.classList.remove('dragging', 'invalid');
  drag = null;
  $('stageHint').classList.remove('show');
  const stage = $('stage');
  if (stage) stage.classList.remove('aoe-selecting');
  document.body.classList.remove('aoe-selecting');
  document.querySelectorAll('.drop-hover').forEach((el) => el.classList.remove('drop-hover'));
  hideLockRing();
  updateDmgPreview();
}

/* 窗口尺寸 / 竖屏切换后延迟重算拖尾（等主脚本完成布局与重渲染） */
window.addEventListener('resize', () => {
  clearTimeout(updateTargetTrail._t);
  updateTargetTrail._t = setTimeout(() => {
    if (!selectedUid || typeof S === 'undefined' || !S || !S.hand) return;
    const inst = S.hand.find(c => c.uid === selectedUid);
    if (inst) updateTargetTrail(cardOf(inst));
  }, 90);
});

/* =========================================================
   v2.1 弹层键盘焦点：打开聚焦首个可交互元素 / Tab 圈闭 / 关闭恢复触发元素
   （Esc 语义仍由各弹层自身处理：退出确认 Esc = 继续游戏）
   ========================================================= */
(function v21InitModalFocus() {
  const FOCUSABLE = 'button:not([disabled]):not([hidden]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  const MODAL_SELECTOR = '.overlay, .deck-view, .picker-view, .result, .reward, .title-screen, .v30-story-view, .v25-trial-intro';
  const stack = [];
  function isShown(el) { return !!(el && el.classList && el.classList.contains('show')); }
  function focusables(root) {
    if (!root) return [];
    return Array.prototype.slice.call(root.querySelectorAll(FOCUSABLE)).filter((n) => {
      if (n.hidden || n.getAttribute('aria-hidden') === 'true') return false;
      if (n.closest && n.closest('[inert]')) return false;
      const r = n.getClientRects();
      return r.length > 0 && n.offsetWidth > 0 && n.offsetHeight > 0;
    });
  }
  function topEntry() {
    for (let i = stack.length - 1; i >= 0; i--) if (stack[i].el.isConnected && isShown(stack[i].el)) return stack[i];
    const shown = Array.prototype.slice.call(document.querySelectorAll(MODAL_SELECTOR)).filter(isShown);
    return shown.length ? { el: shown[shown.length - 1], prev: null } : null;
  }
  function syncGameInert() {
    const game = document.getElementById('game'), title = document.getElementById('titleScreen');
    if (!game || !title) return;
    const hide = isShown(title);
    if (game.inert !== hide) game.inert = hide;
    ['soundBtn', 'settingsBtn', 'exitBtn', 'presetBtn'].forEach((id) => {
      const el = document.getElementById(id);
      if (el && el.inert !== hide) el.inert = hide;
    });
  }
  function focusInitial(el) {
    if (!el || !isShown(el)) return;
    if (el.contains(document.activeElement)) return;
    const preferred = el.querySelector('[data-modal-autofocus]');
    const f = preferred && preferred.getClientRects().length && !preferred.disabled ? [preferred] : focusables(el);
    if (f.length) { try { f[0].focus({ preventScroll: true }); } catch (e) { f[0].focus(); } }
    else { el.setAttribute('tabindex', '-1'); try { el.focus({ preventScroll: true }); } catch (e) { /* 忽略 */ } }
  }
  let lastTrigger = null;
  function noteTrigger(e) {
    // v3.2：优先记录本次点击命中的可聚焦元素（含程序化 click），避免焦点归还到打开弹层前的旧控件
    const t = e && e.target && e.target.closest ? e.target.closest(FOCUSABLE) : null;
    if (t && !(t.closest && t.closest('[inert]'))) { lastTrigger = t; return; }
    const a = document.activeElement;
    if (a && a !== document.body) lastTrigger = a;
  }
  document.addEventListener('pointerdown', noteTrigger, true);
  document.addEventListener('click', noteTrigger, true);
  function pushEntry(el) {
    let prev = document.activeElement && document.activeElement !== document.body ? document.activeElement : null;
    if (lastTrigger && lastTrigger.isConnected && lastTrigger !== el && !el.contains(lastTrigger) && lastTrigger.getClientRects().length) prev = lastTrigger;
    lastTrigger = null;
    stack.push({ el, prev });
    setTimeout(() => focusInitial(el), 0);
    // 某些弹层打开后会在首帧重绘内部节点，若焦点掉回 body 再补一次（不抢用户已移动的焦点）
    setTimeout(() => { if (isShown(el) && document.activeElement === document.body) focusInitial(el); }, 80);
  }
  function popEntry(el) {
    for (let i = stack.length - 1; i >= 0; i--) {
      if (stack[i].el === el) {
        const prev = stack[i].prev;
        stack.splice(i, 1);
        setTimeout(() => {
          if (!prev || !prev.isConnected || !prev.getClientRects().length || (prev.closest && prev.closest('[inert]'))) return;
          const liveTop = topEntry(), ae = document.activeElement;
          // 若焦点已进入另一个新弹层（而非触发元素所在的父界面），不抢焦点
          if (liveTop && liveTop.el.contains(ae) && liveTop.el !== (prev.closest && prev.closest(MODAL_SELECTOR))) return;
          try { prev.focus({ preventScroll: true }); } catch (e) { /* 忽略 */ }
        }, 0);
        break;
      }
    }
  }
  const els = Array.prototype.slice.call(document.querySelectorAll(MODAL_SELECTOR));
  const state = new Map();
  els.forEach((el) => state.set(el, isShown(el)));
  els.forEach((el) => { if (state.get(el)) pushEntry(el); });
  const obs = new MutationObserver((muts) => {
    muts.forEach((m) => {
      const el = m.target;
      if (!state.has(el)) return;
      const was = state.get(el), now = isShown(el);
      if (was === now) return;
      state.set(el, now);
      if (now) pushEntry(el);
      else popEntry(el);
      syncGameInert();
    });
  });
  els.forEach((el) => obs.observe(el, { attributes: true, attributeFilter: ['class'] }));
  // v2.4/v3.1：动态创建的弹层（#cardDetail、#v30Notice、#v30EmberView、#v30StoryView 等）加载后自动注册
  function register(el) {
    if (!el || state.has(el)) return;
    const now = isShown(el);
    state.set(el, now);
    obs.observe(el, { attributes: true, attributeFilter: ['class'] });
    if (now) { pushEntry(el); syncGameInert(); }
  }
  if (document.body && typeof MutationObserver !== 'undefined') {
    new MutationObserver((muts) => {
      muts.forEach((m) => {
        Array.prototype.forEach.call(m.addedNodes || [], (n) => {
          if (!n || n.nodeType !== 1) return;
          if (n.matches && n.matches(MODAL_SELECTOR)) register(n);
          if (n.querySelectorAll) Array.prototype.forEach.call(n.querySelectorAll(MODAL_SELECTOR), register);
        });
      });
    }).observe(document.body, { childList: true });
  }
  syncGameInert();
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab' && e.code !== 'Tab') return;
    const top = topEntry();
    if (!top) return;
    const f = focusables(top.el);
    if (!f.length) { e.preventDefault(); e.stopPropagation(); return; }
    const first = f[0], last = f[f.length - 1];
    const active = document.activeElement;
    if (e.shiftKey) {
      if (active === first || !top.el.contains(active)) { e.preventDefault(); last.focus(); }
    } else if (active === last || !top.el.contains(active)) {
      e.preventDefault(); first.focus();
    }
    e.stopPropagation();
  }, true);
  window.__v21Modal = {
    // 标题界面是基础全屏层：参与焦点圈闭，但不作为“模态弹层”对外汇报，保持既有接口语义
    top: () => { const t = topEntry(); return t && !t.el.classList.contains('title-screen') ? (t.el.id || t.el.className) : ''; },
    focusables: () => { const t = topEntry(); return t ? focusables(t.el).length : 0; },
    register: register
  };
})();

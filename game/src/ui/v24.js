/**
 * 卡牌战斗 · v2.4 战斗演出深化与操作手感（经典脚本，window.V24）
 * ---------------------------------------------------------------
 * 1) 卡牌大图详情 #cardDetail：放大镜 / 右键 / 长按打开，升级前后对比、牌组同名卡对比、关键词说明
 * 2) 战斗日志侧栏 #battleLogPanel：顶栏 #battleLog 按钮（未读红点）最近 10 条事件
 * 3) 结算伤害构成：物理 / 火焰 / 毒素 / 荆棘 / 其他环形图 + 最高单次 / 回合均伤 / 出牌数 + 受伤来源 TOP3
 * 4) 战斗演出预设：完整（full 1.0×）/ 快速（lite 0.6×）/ 极简（off 瞬切），统一映射 animLevel；
 *    设置内保留粒子强度 / 减少动态效果 / 伤害数字合并开关（settings.mergeDmg）
 * 5) 卡牌分级演出、抽/弃/洗牌与状态动画、击杀/阵亡慢动作（可跳过）与音效联动
 * 所有改动仅观测 / 表现层，不修改规则数值、结算顺序与 RNG。
 */
(function (root) {
  'use strict';

  const CATS = [
    { id: 'phys', color: '#e0b25a', zh: '物理', en: 'Physical' },
    { id: 'fire', color: '#ff7a3a', zh: '火焰', en: 'Fire' },
    { id: 'poison', color: '#8fd35a', zh: '毒素', en: 'Poison' },
    { id: 'thorns', color: '#4fc7a4', zh: '荆棘', en: 'Thorns' },
    { id: 'other', color: '#9b8fd0', zh: '其他', en: 'Other' }
  ];
  const CAT_IDS = CATS.map((c) => c.id);
  const PRESETS = {
    full: { id: 'full', level: 'full', zh: '完整', en: 'Full', mult: '1.0×' },
    fast: { id: 'fast', level: 'lite', zh: '快速', en: 'Fast', mult: '0.6×' },
    minimal: { id: 'minimal', level: 'off', zh: '极简', en: 'Minimal', mult: '瞬切' }
  };
  const LEVEL_TO_ID = { full: 'full', lite: 'fast', off: 'minimal' };

  const TAG_DESC = {
    '灼烧': '以灼烧层数在回合结束时持续削血。',
    '吸血': '按造成的实际生命伤害回复自身生命。',
    '荆棘': '被攻击牌命中时对攻击者反弹伤害。',
    '蓄力': '强化下一张攻击牌；每张攻击牌消耗 1 层。',
    '消耗': '打出后本场战斗移出牌堆。',
    '护盾': '获得护甲，抵挡本回合受到的伤害。',
    '易伤': '使目标受到的攻击伤害提高 50%。',
    '破甲': '先击碎目标护甲，再结算伤害。',
    '破誓': '针对受「守护」保护的目标获得加成并穿透减伤。',
    '猎卫': '击杀「守护」护卫时获得额外回馈。',
    '换位': '攻击后切换目标并可能抽牌。',
    '横扫': '范围攻击，命中所有存活敌人。'
  };
  const UP_FIELDS = [
    ['cost', '费用'], ['dmg', '基础伤害'], ['hits', '段数'], ['block', '护甲'], ['draw', '抽牌'],
    ['burn', '灼烧'], ['vuln', '易伤'], ['strength', '力量'], ['thorns', '荆棘'], ['charge', '蓄力'],
    ['energy', '能量'], ['drain', '吸血'], ['sunder', '破甲'], ['guardedBonus', '破誓加成'], ['multiDraw', '换位抽牌']
  ];

  let curRun = null;
  let runAgg = { dmg: blankDmg(), taken: {}, cards: 0 };
  let battle = { dmg: blankDmg(), taken: {}, cards: 0 };
  let log = [];
  let unread = 0;
  let seq = 0;
  let logOpen = false;
  let detail = null;
  let lastResult = null;
  let slow = { active: false, el: null, timer: 0 };
  let lp = { timer: 0, fired: false, x: 0, y: 0, card: null, suppressUntil: 0 };
  let initialized = false;
  /* v3.1 #17（P2-02）：敌方回合 2× 快进 / 出牌演出并发预算（前 3 张完整，第 4 张起合并压缩）/ 出牌动画跳过 / 开战预设轻提示 */
  let enemyFast = false;
  let resolveSkipped = false;
  let burst = { state: null, turnNo: -1, count: 0, limit: 3 };
  let presetToastTimer = 0;
  let lastPresetNotice = null;
  let speedPoll = 0;

  function blankDmg() { return { phys: 0, fire: 0, poison: 0, thorns: 0, other: 0 }; }
  function level() {
    const d = document.body && document.body.dataset ? document.body.dataset.anim : '';
    return (d === 'lite' || d === 'off') ? d : 'full';
  }
  function isEn() { return !!(document.body && document.body.classList.contains('lang-en')); }
  function tr(zh, en) { return isEn() ? en : zh; }
  function enOf(s) {
    try {
      if (root.BattleI18n && typeof root.BattleI18n.t === 'function') return root.BattleI18n.t(String(s == null ? '' : s));
    } catch (e) { /* 忽略 */ }
    return String(s == null ? '' : s);
  }
  function speed() { const l = level(); return l === 'off' ? 0 : l === 'lite' ? 0.6 : 1; }
  function currentS() {
    try { return (typeof S !== 'undefined') ? S : null; } catch (e) { return null; }
  }
  function inEnemyTurn() {
    const st = currentS();
    return !!(st && st.turn === 'enemy' && !st.over);
  }
  function inPlayerResolving() {
    const st = currentS();
    if (!st || st.over) return false;
    try { return !!(typeof resolving !== 'undefined' && resolving) && st.turn === 'player'; } catch (e) { return false; }
  }
  function timeScale(ms) {
    const n = Math.max(0, Number(ms) || 0);
    if (!n) return 0;
    const l = level();
    if (l === 'off') return 0;
    let d = n * (l === 'lite' ? 0.6 : 1);
    if (enemyFast && inEnemyTurn()) d *= 0.5;   // #17①：敌方回合 2× 快进
    return Math.round(d);
  }
  /* ---- #17①：敌方回合 2× 快进（任意点击 / 空格切换） ---- */
  function setEnemyFast(v) {
    enemyFast = !!v;
    syncEnemySpeedUI();
    return enemyFast;
  }
  function toggleEnemyFast() {
    if (!inEnemyTurn()) return false;
    enemyFast = !enemyFast;
    syncEnemySpeedUI();
    try {
      if (level() !== 'off' && typeof Sound !== 'undefined' && Sound.tone) Sound.tone(enemyFast ? 760 : 520, 0.05, 'triangle', 0.02);
    } catch (e) { /* 忽略 */ }
    return enemyFast;
  }
  function isEnemyFast() { return !!(enemyFast && inEnemyTurn()); }
  function refreshTurnSpeed() {
    const st = currentS();
    if (!st || st.over || st.turn !== 'enemy') enemyFast = false;
    if (st && st.over) resolveSkipped = false;
    syncEnemySpeedUI();
    return enemyFast;
  }
  function syncEnemySpeedUI() {
    const body = document.body;
    const battleOn = !!(body && body.classList.contains('v24-battle'));
    const enemyTurn = inEnemyTurn();
    const show = !!(battleOn && enemyTurn);
    if (body) body.classList.toggle('v24-enemy-fast', !!(show && enemyFast));
    const pill = document.getElementById('v24EnemySpeed');
    if (!pill) return;
    pill.hidden = !show;
    pill.classList.toggle('on', !!enemyFast);
    const txt = pill.querySelector('.v24-es-text');
    const label = enemyFast
      ? tr('2× 快进中 · 点击 / 空格恢复 1×', '2× fast-forward · click / Space for 1×')
      : tr('敌方回合 · 点击 / 空格 2× 快进', 'Enemy turn · click / Space for 2×');
    if (txt) txt.textContent = label;
    pill.setAttribute('aria-label', label);
  }
  /* ---- #17②：出牌动画并发预算（前 3 张完整演出，第 4 张起合并压缩） ---- */
  function burstSync(st) {
    const s = st || currentS();
    if (!s) return null;
    if (burst.state !== s || burst.turnNo !== s.turnNo) {
      burst.state = s; burst.turnNo = s.turnNo; burst.count = 0;
    }
    return burst;
  }
  function isCardBurstOverBudget() {
    const st = currentS();
    if (!st) return false;
    const b = burstSync(st);
    return !!(b && b.count > b.limit);
  }
  function getCardBurst() {
    const st = currentS();
    const b = burstSync(st);
    return { count: b ? b.count : 0, limit: burst.limit, over: !!(b && b.count > b.limit), turnNo: b ? b.turnNo : -1 };
  }
  /* ---- #17 可跳过：玩家出牌结算中点击 / 空格跳过余下等待 ---- */
  function skipResolve() {
    if (!inPlayerResolving()) return false;
    resolveSkipped = true;
    return true;
  }
  function isResolveSkipped() { return !!resolveSkipped; }
  function resetResolveSkip() { resolveSkipped = false; }
  /* ---- #17④：开战轻提示当前演出预设 ---- */
  function presetNoticeText(live) {
    const id = LEVEL_TO_ID[level()] || 'full';
    const zhSpd = id === 'full' ? '1.0×' : id === 'fast' ? '0.6×' : '瞬切';
    const enSpd = id === 'full' ? '1.0×' : id === 'fast' ? '0.6×' : 'Instant';
    if (live) {
      return tr('已切换演出预设：' + PRESETS[id].zh + ' · ' + zhSpd + '（下一场自动沿用）',
        'FX preset switched: ' + PRESETS[id].en + ' · ' + enSpd + ' (remembered for next battle)');
    }
    return tr('演出预设：' + PRESETS[id].zh + ' · ' + zhSpd + '（已记住，本场生效）',
      'FX preset: ' + PRESETS[id].en + ' · ' + enSpd + ' (remembered for this battle)');
  }
  function showPresetToast(live) {
    const text = presetNoticeText(live);
    lastPresetNotice = { preset: LEVEL_TO_ID[level()] || 'full', text: text, live: !!live, at: Date.now() };
    const el = document.getElementById('v24PresetToast');
    if (el) {
      el.dataset.live = live ? '1' : '0';
      el.textContent = text;
      el.classList.remove('show');
      void el.offsetWidth;
      el.classList.add('show');
      clearTimeout(presetToastTimer);
      presetToastTimer = setTimeout(() => el.classList.remove('show'), 2000);
    }
    return text;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }
  function R() { return root.BattleRules || (typeof RULES !== 'undefined' ? RULES : null); }
  function cardsMap() {
    if (typeof CARDS !== 'undefined' && CARDS) return CARDS;
    const r = R();
    return (r && r.CARDS) || {};
  }
  function catOf(cat) { return CAT_IDS.indexOf(cat) >= 0 ? cat : 'other'; }
  function catName(cat) { const c = CATS.find((x) => x.id === cat) || CATS[4]; return isEn() ? c.en : c.zh; }
  function sumDmg(d) { return CAT_IDS.reduce((s, k) => s + Math.max(0, Math.round(d[k] || 0)), 0); }
  function addDmg(a, b) { const o = blankDmg(); CAT_IDS.forEach((k) => { o[k] = (a[k] || 0) + (b[k] || 0); }); return o; }
  function addTaken(a, b) { const o = {}; Object.keys(a).forEach((k) => { o[k] = a[k]; }); Object.keys(b).forEach((k) => { o[k] = (o[k] || 0) + b[k]; }); return o; }
  function matchTotal(d, total) {
    const t = Math.max(0, Math.round(Number(total) || 0));
    let sum = sumDmg(d);
    if (sum === t) return d;
    if (sum === 0) { d.other = t; return d; }
    if (sum < t) { d.other += t - sum; return d; }
    let excess = sum - t;
    CAT_IDS.slice().sort((a, b) => d[b] - d[a]).forEach((k) => {
      if (excess <= 0) return;
      const take = Math.min(d[k], excess);
      d[k] -= take;
      excess -= take;
    });
    return d;
  }

  /* ---------------- 卡牌数据辅助 ---------------- */
  function cardIdOf(cardOrId) {
    if (typeof cardOrId === 'string') return cardOrId;
    if (!cardOrId) return null;
    if (cardOrId.id && cardsMap()[cardOrId.id]) return cardOrId.id;
    const map = cardsMap();
    const keys = Object.keys(map);
    for (let i = 0; i < keys.length; i++) {
      if (map[keys[i]] === cardOrId || map[keys[i]].name === cardOrId.name) return keys[i];
    }
    return null;
  }
  function cardFxSpec(cardOrId) {
    const r = R();
    const id = cardIdOf(cardOrId);
    const card = (typeof cardOrId === 'object' && cardOrId) ? cardOrId : (id && cardsMap()[id]) || null;
    const lvl = level();
    if (!card) return { id: id, base: 240, duration: timeScale(240), tier: 'attack', rarity: 'common', level: lvl, speed: speed() };
    const rarity = id && r && r.rarityOf ? r.rarityOf(id) : 'common';
    const isAtk = card.type === 'attack';
    let base = isAtk ? 240 : 330;
    if (rarity === 'rare') base = 400;
    else if (rarity === 'uncommon' && !isAtk) base = 350;
    base = Math.min(420, Math.max(200, base));
    return { id: id, base: base, duration: timeScale(base), tier: rarity === 'rare' ? 'rare' : (isAtk ? 'attack' : 'skill'), rarity: rarity, level: lvl, speed: speed() };
  }
  function descHTML(card) {
    const r = R();
    let dmg = card.dmg || 0;
    if (card.dmg && r && r.cardDamage) {
      try { dmg = r.cardDamage(card, {}, {}, r.DEFAULT_CONFIG); } catch (e) { dmg = card.dmg; }
    }
    const parts = [];
    if (card.dmg) {
      const drainPct = card.drain === true ? 100 : Math.round((card.drain || 0) * 100);
      parts.push(`${card.aoe ? '对所有敌人' : ''}造成 <b>${dmg}</b> 点伤害${card.hits > 1 ? ' ×' + card.hits : ''}${card.drain ? (drainPct >= 100 ? '，回复等量生命' : `，回复${drainPct}%伤害的生命`) : ''}。`);
      if (card.guardedBonus) parts.push(`若目标受「守护」保护，伤害 +<b>${card.guardedBonus}</b> 并无视守护减伤。`);
      if (card.sunder) parts.push(`先击碎目标最多 <b>${card.sunder}</b> 点护甲。`);
      if (card.slayGuard) parts.push(`若击杀「守护」护卫，获得 <b>${card.slayGuard.energy || 0}</b> 点能量${card.slayGuard.draw ? `并抽 <b>${card.slayGuard.draw}</b> 张牌` : ''}。`);
      if (card.swapAfter) parts.push(`若还有其他存活敌人，攻击后切换目标${card.multiDraw ? `并抽 <b>${card.multiDraw}</b> 张牌` : ''}。`);
    }
    if (card.block && card.thorns) parts.push(`获得 <b>${card.block}</b> 点护甲。获得 <b>${card.thorns}</b> 层荆棘。`);
    else if (card.block) parts.push(`获得 <b>${card.block}</b> 点护甲。`);
    else if (card.thorns) parts.push(`获得 <b>${card.thorns}</b> 层荆棘。`);
    if (card.strength && card.vuln) parts.push(`获得 <b>${card.strength}</b> 点力量。给予敌人 <b>${card.vuln}</b> 层易伤。`);
    else {
      if (card.strength) parts.push(`获得 <b>${card.strength}</b> 点力量。`);
      if (card.vuln) parts.push(`给予敌人 <b>${card.vuln}</b> 层易伤。`);
    }
    if (card.burn) parts.push(`给予敌人 <b>${card.burn}</b> 层灼烧。`);
    if (card.charge) parts.push(`获得 <b>${card.charge}</b> 层蓄力（下一张攻击牌伤害 ×2）。`);
    if (card.energy) parts.push(`获得 <b>${card.energy}</b> 点能量。`);
    if (card.draw) parts.push(`抽 <b>${card.draw}</b> 张牌。`);
    if (card.exhaust) parts.push('消耗。');
    return parts.join('');
  }
  function faceHTML(card, id) {
    const r = R();
    const rarity = id && r && r.rarityOf ? r.rarityOf(id) : 'common';
    return `<div class="card v24-big-card ${card.type === 'attack' ? 'atk' : 'skill'}${card.upgraded ? ' upgraded' : ''}" data-card-id="${esc(id)}" data-rarity="${rarity}" style="--hue:${card.hue}">` +
      `<div class="cost">${card.cost}</div>` +
      `<div class="type">${card.type === 'attack' ? '攻击' : '技能'}</div>` +
      `<div class="name">${esc(card.name)}</div>` +
      `<div class="art"><img src="assets/cards/${esc(id)}.webp" alt="" onerror="this.parentElement.classList.add('noimg');this.remove()"><span>${card.glyph || '✦'}</span></div>` +
      `<div class="desc"><span class="desc-in">${descHTML(card)}</span></div>` +
      `<div class="flavor">${esc(card.flavor)}</div>` +
      `<div class="tag" data-keyword="${esc(card.tag)}">${esc(card.tag)}</div>` +
      `</div>`;
  }
  function diffRows(base, up) {
    const rows = [{ field: 'name', label: '名称', before: base.name, after: up.name }];
    UP_FIELDS.forEach(([f, label]) => {
      const a = base[f] == null ? 0 : base[f];
      const b = up[f] == null ? 0 : up[f];
      if (a !== b) {
        const fmt = (f === 'drain') ? ((v) => Math.round((v || 0) * 100) + '%') : ((v) => String(v == null ? 0 : v));
        rows.push({ field: f, label: label, before: fmt(a), after: fmt(b) });
      }
    });
    return rows;
  }
  function keywordsFor(card) {
    const list = [];
    const seen = {};
    const add = (name, desc) => { if (!name || seen[name]) return; seen[name] = 1; list.push({ name: name, desc: desc }); };
    if (card.burn) add('灼烧', '回合结束时受到等同层数的伤害（无视护甲），随后层数 -1。');
    if (card.vuln) add('易伤', '受到的攻击伤害提高 50%，每回合结束层数 -1。');
    if (card.strength) add('力量', '每点力量使攻击牌伤害 +1（多段牌每段均生效）。');
    if (card.thorns) add('荆棘', '被攻击牌命中时，对攻击者反弹等同层数的伤害。');
    if (card.charge) add('蓄力', '下一张攻击牌伤害 ×2，每打出一张攻击牌消耗 1 层。');
    if (card.drain) add('吸血', '按造成的实际生命伤害回复生命（等量或 50%）。');
    if (card.exhaust) add('消耗', '打出后本场战斗移出牌堆，不进入弃牌堆。');
    if (card.sunder) add('破甲', `出牌时先击碎目标最多 ${card.sunder} 点护甲，再结算伤害。`);
    if (card.guardedBonus) add('破誓', `目标受「守护」保护时伤害 +${card.guardedBonus}，并无视守护减伤。`);
    if (card.slayGuard) add('猎卫', '击杀「守护」护卫时获得能量' + (card.slayGuard.draw ? '并抽牌' : '') + '。');
    if (card.swapAfter) add('换位', '若还有其他存活敌人，攻击后切换目标并抽牌。');
    if (card.aoe) add('范围', '对所有存活敌人生效。');
    if (card.tag && TAG_DESC[card.tag]) add(card.tag, TAG_DESC[card.tag]);
    return list;
  }
  function ownedOf(id) {
    let total = 0, up = 0;
    try {
      const deck = (typeof Run !== 'undefined' && Run && Array.isArray(Run.deck)) ? Run.deck : null;
      if (deck) deck.forEach((c) => { if (c && c.id === id) { total++; if (c.upgraded) up++; } });
    } catch (e) { /* 忽略 */ }
    return { total: total, upgraded: up };
  }
  function sourceLabel(src) {
    const m = {
      hand: ['手牌', 'Hand'], reward: ['战后奖励', 'Reward'], shop: ['商店', 'Shop'],
      upgrade: ['升级选牌', 'Upgrade'], remove: ['删牌选牌', 'Remove'], deck: ['牌组', 'Deck'],
      pile: ['牌堆', 'Pile'], view: ['卡牌', 'Card']
    };
    const v = m[src] || m.view;
    return tr(v[0], v[1]);
  }

  /* ---------------- 战斗日志与伤害派生 ---------------- */
  function updateLogBadge() {
    const btn = document.getElementById('battleLog');
    const cnt = document.getElementById('battleLogCount');
    if (btn) btn.classList.toggle('has-new', unread > 0 && !logOpen);
    if (cnt) {
      cnt.hidden = !(unread > 0 && !logOpen);
      cnt.textContent = unread > 99 ? '99+' : String(unread);
    }
  }
  function renderLog() {
    const listEl = document.getElementById('battleLogList');
    const subEl = document.getElementById('battleLogSub');
    if (!listEl) return;
    if (subEl) subEl.textContent = isEn() ? ('Last 10 events · Total ' + log.length) : ('最近 10 条 · 共 ' + log.length + ' 条');
    if (!log.length) {
      listEl.innerHTML = `<div class="v24-log-empty">${tr('暂无战斗事件', 'No battle events yet')}</div>`;
      return;
    }
    const ICONS = { system: '✦', play: '▸', dmg: '⚔', taken: '✸', block: '🛡', status: '✦', draw: '▤', discard: '↩', shuffle: '↻', death: '☠', heal: '✚', turn: '◷', potion: '⚗' };
    const rows = log.slice(-10).reverse().map((e) => {
      const txt = isEn() ? e.en : e.zh;
      return `<div class="v24-log-row k-${e.kind}" data-kind="${e.kind}"><span class="lg-turn">T${e.turn || '—'}</span><span class="lg-ico" aria-hidden="true">${ICONS[e.kind] || '•'}</span><span class="lg-txt">${esc(txt)}</span></div>`;
    }).join('');
    listEl.innerHTML = rows;
  }
  function logEvent(kind, zh, en) {
    let turn = 0;
    try { turn = (typeof S !== 'undefined' && S && S.turnNo) ? S.turnNo : 0; } catch (e) { turn = 0; }
    log.push({ seq: ++seq, turn: turn, kind: kind, zh: zh, en: en });
    if (log.length > 80) log.splice(0, log.length - 80);
    if (logOpen) { renderLog(); unread = 0; }
    else unread++;
    updateLogBadge();
  }
  function snapshotBattle() {
    return { dmg: addDmg(blankDmg(), battle.dmg), taken: addTaken({}, battle.taken), cards: battle.cards };
  }
  function beginRun(run) {
    if (curRun === run && run) return;
    curRun = run || null;
    runAgg = { dmg: blankDmg(), taken: {}, cards: 0 };
    battle = { dmg: blankDmg(), taken: {}, cards: 0 };
    log = [];
    seq = 0;
    unread = 0;
    lastResult = null;
    const staleRep = document.getElementById('v24ResultReport');
    if (staleRep && staleRep.parentNode) staleRep.parentNode.removeChild(staleRep);
    renderLog();
    updateLogBadge();
  }
  function beginBattle(S, run) {
    if (run) beginRun(run);
    battle = { dmg: blankDmg(), taken: {}, cards: 0 };
    log = [];
    seq = 0;
    unread = 0;
    lastResult = null;
    enemyFast = false;
    resolveSkipped = false;
    burst = { state: null, turnNo: -1, count: 0, limit: 3 };
    if (S) burstSync(S);
    const staleRepB = document.getElementById('v24ResultReport');
    if (staleRepB && staleRepB.parentNode) staleRepB.parentNode.removeChild(staleRepB);
    slow.active = false;
    if (slow.timer) clearTimeout(slow.timer);
    document.querySelectorAll('.v24-skip-hint,.v24-slow-ring').forEach((n) => n.remove());
    const foe = S && (S.enemy && (S.enemy.name || S.enemy)) || '';
    const totalFoes = S && Array.isArray(S.enemies) ? S.enemies.length : 1;
    logEvent('system',
      `战斗开始 · ${foe}${totalFoes > 1 ? ` 等 ${totalFoes} 名敌人` : ''}`,
      `Battle start · ${enOf(foe)}${totalFoes > 1 ? ` +${totalFoes - 1} foes` : ''}`);
    document.body.classList.add('v24-battle');
    renderLog();
    updateLogBadge();
    syncEnemySpeedUI();
    // #17④：记住的演出档位在每次进入战斗时轻提示
    showPresetToast(false);
  }
  function damageDealt(cat, n, opts) {
    const v = Math.max(0, Math.round(Number(n) || 0));
    if (!v) return 0;
    const c = catOf(cat);
    battle.dmg[c] += v;
    const o = opts || {};
    if (o.log !== false) {
      const target = o.target || tr('敌人', 'enemy');
      const src = o.source ? `【${o.source}】` : '';
      const srcEn = o.source ? `[${enOf(o.source)}] ` : '';
      logEvent('dmg', `${src}对 ${target} 造成 ${v} 点${catName(c)}伤害`, `${srcEn}Deals ${v} ${catName(c)} damage to ${enOf(target)}`);
    }
    return v;
  }
  function damageTaken(source, n, cat) {
    const v = Math.max(0, Math.round(Number(n) || 0));
    if (!v) return 0;
    const src = source || tr('敌人', 'Enemy');
    battle.taken[src] = (battle.taken[src] || 0) + v;
    logEvent('taken', `${src} 对你造成 ${v} 点伤害`, `${enOf(src)} hits you for ${v} damage`);
    return v;
  }
  function healDone(n, source) {
    const v = Math.max(0, Math.round(Number(n) || 0));
    if (!v) return 0;
    logEvent('heal', `回复 ${v} 点生命${source ? `（${source}）` : ''}`, `Heal ${v} HP${source ? ` (${enOf(source)})` : ''}`);
    return v;
  }
  function cardPlayed(card, id) {
    if (!card) return;
    battle.cards += 1;
    resolveSkipped = false;
    const b = burstSync(currentS());
    if (b) b.count += 1;
    const over = !!(b && b.count > b.limit);
    logEvent('play', `打出【${card.name}】（${card.cost} 费）${over ? ' · 动画合并' : ''}`, `Play ${enOf(card.name)} (${card.cost} cost)${over ? ' · FX merged' : ''}`);
    // #17②：同一回合前 3 张完整演出，第 4 张起并入合并队列（不再叠加施法特效，结算等待压缩到 ≤35ms）
    if (!over) castCardFx(card, id || cardIdOf(card));
  }
  function statusApplied(el, kind, zh, en) {
    statusFx(el, kind);
    if (zh) logEvent('status', zh, en || zh);
  }
  function endBattle(run, S, result) {
    const snap = snapshotBattle();
    if (run) {
      if (curRun !== run) beginRun(run);
      runAgg.dmg = addDmg(runAgg.dmg, snap.dmg);
      runAgg.taken = addTaken(runAgg.taken, snap.taken);
      runAgg.cards += snap.cards;
    }
    logEvent('system', result === 'win' ? '战斗胜利' : '战斗失败', result === 'win' ? 'Battle won' : 'Battle lost');
  }
  function computeReport(dmgIn, takenIn, cardsIn, stats) {
    const st = stats || {};
    const dmg = matchTotal(addDmg(blankDmg(), dmgIn || {}), st.dmgDealt || 0);
    const total = sumDmg(dmg);
    const turns = st.turns || 0;
    const takenAll = Object.keys(takenIn || {}).map((k) => ({ source: k, amount: takenIn[k] })).filter((x) => x.amount > 0).sort((a, b) => b.amount - a.amount);
    return {
      dmg: dmg, total: total, dmgDealt: total, maxHit: st.maxHit || 0,
      avgPerTurn: turns > 0 ? Math.round((total / turns) * 10) / 10 : 0,
      cardsPlayed: cardsIn || 0, taken: takenAll.slice(0, 3), takenTotal: takenAll.reduce((s, x) => s + x.amount, 0), turns: turns
    };
  }
  function getResultReport(run, S) {
    const st = (run && run.stats) || (S && S.stats) || {};
    const useRun = !!(run && curRun === run);
    const src = useRun ? runAgg : snapshotBattle();
    return computeReport(src.dmg, src.taken, src.cards, st);
  }
  function sourceName(src) {
    if (isEn()) {
      if (src === '荆棘反伤') return 'Thorns';
      if (src === '灼烧') return 'Burn';
    }
    return src;
  }
  function renderResultReport(run, S, result) {
    const statsEl = document.getElementById('resultStats');
    if (!statsEl || !statsEl.parentNode) return null;
    let box = document.getElementById('v24ResultReport');
    if (!box) {
      box = document.createElement('div');
      box.id = 'v24ResultReport';
      box.className = 'v24-report';
      statsEl.parentNode.insertBefore(box, statsEl.nextSibling);
    }
    box.classList.toggle('lose', result === 'lose');
    const rep = getResultReport(run, S);
    box.dataset.total = String(rep.total);
    box.dataset.cards = String(rep.cardsPlayed);
    box.dataset.turns = String(rep.turns);
    const total = rep.total;
    let acc = 0;
    const segs = [];
    CATS.forEach((c) => {
      const v = rep.dmg[c.id] || 0;
      if (v > 0 && total > 0) {
        const a = acc / total * 100, b = (acc + v) / total * 100;
        segs.push(`${c.color} ${a.toFixed(2)}% ${b.toFixed(2)}%`);
        acc += v;
      }
    });
    const bg = segs.length ? `conic-gradient(${segs.join(',')})` : 'conic-gradient(rgba(130,120,160,.32) 0 100%)';
    const legend = CATS.map((c) => {
      const v = rep.dmg[c.id] || 0;
      const pct = total > 0 ? Math.round(v / total * 100) : 0;
      return `<div class="v24-leg" data-cat="${c.id}" style="color:${c.color}"><i style="background:${c.color}"></i><span>${isEn() ? c.en : c.zh}</span><b data-val>${v}</b><small>${pct}%</small></div>`;
    }).join('');
    const takenHtml = rep.taken.length
      ? rep.taken.map((x) => `<span class="v24-taken-chip">${esc(sourceName(x.source))}<b>${x.amount}</b></span>`).join('')
      : `<span class="v24-taken-none">${tr('暂无受伤记录', 'No damage taken')}</span>`;
    box.innerHTML =
      `<h3>${tr('伤害构成', 'Damage Breakdown')}</h3>` +
      `<div class="v24-report-grid">` +
        `<div class="v24-donut-wrap" role="img" aria-label="${tr('伤害构成环形图', 'Damage breakdown donut')}"><div class="v24-donut" style="background:${bg}"></div><div class="v24-donut-hole"><b id="v24ReportTotal">${total}</b><small>${tr('总伤害', 'TOTAL')}</small></div></div>` +
        `<div class="v24-legend">${legend}</div>` +
      `</div>` +
      `<div class="v24-report-metrics">` +
        `<div class="v24-metric"><b data-metric="maxHit">${rep.maxHit}</b><span>${tr('最高单次', 'Best Hit')}</span></div>` +
        `<div class="v24-metric"><b data-metric="avg">${rep.avgPerTurn}</b><span>${tr('回合均伤', 'Avg / Turn')}</span></div>` +
        `<div class="v24-metric"><b data-metric="cards">${rep.cardsPlayed}</b><span>${tr('出牌数', 'Cards Played')}</span></div>` +
      `</div>` +
      `<div class="v24-taken"><span class="v24-taken-title">${tr('受伤来源 TOP3', 'Damage Taken TOP3')}</span>${takenHtml}</div>`;
    return rep;
  }
  function onResult(run, S, result) {
    lastResult = { run: run || null, S: S || null, result: result || 'win' };
    return renderResultReport(run, S, result);
  }

  /* ---------------- 视觉特效（仅表现层） ---------------- */
  function pulseClass(el, cls, baseMs) {
    if (!el) return false;
    const d = timeScale(baseMs);
    if (d <= 0) return false;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.style.animationDuration = d + 'ms';
    el.classList.add(cls);
    clearTimeout(el['_v24_' + cls]);
    el['_v24_' + cls] = setTimeout(() => { el.classList.remove(cls); el.style.removeProperty('animation-duration'); }, d + 80);
    return true;
  }
  function drawDone(count, reshuffled) {
    pulseClass(document.getElementById('drawPile'), 'v24-draw-pulse', 280);
    if (reshuffled > 0) {
      pulseClass(document.getElementById('drawPile'), 'v24-shuffle', 440);
      try { if (typeof Sound !== 'undefined' && Sound.shuffle) Sound.shuffle(); } catch (e) { /* 忽略 */ }
      logEvent('shuffle', `弃牌堆洗回抽牌堆（${reshuffled} 张）`, `Reshuffled discard pile (${reshuffled} cards)`);
    }
    if (count > 0) logEvent('draw', `抽了 ${count} 张牌`, `Drew ${count} card${count > 1 ? 's' : ''}`);
  }
  function discardDone(count) {
    pulseClass(document.getElementById('discardPile'), 'v24-discard-pulse', 300);
    logEvent('discard', `弃掉 ${count} 张手牌`, `Discarded ${count} card${count > 1 ? 's' : ''}`);
  }
  function castCardFx(card, cardId) {
    if (!card || level() === 'off') return null;
    const spec = cardFxSpec(cardId || card);
    if (spec.duration <= 0) return null;
    const host = document.getElementById('playerActor') || document.getElementById('stage');
    if (!host) return null;
    const r = host.getBoundingClientRect();
    const el = document.createElement('div');
    el.className = 'v24-cast t-' + spec.tier;
    el.dataset.tier = spec.tier;
    el.dataset.duration = String(spec.duration);
    el.style.left = (r.left + r.width * 0.5) + 'px';
    el.style.top = (r.top + Math.min(96, Math.max(42, r.height * 0.2))) + 'px';
    el.style.setProperty('--v24-dur', spec.duration + 'ms');
    el.innerHTML = `<span class="v24-cast-glyph" aria-hidden="true">${esc(card.glyph || '✦')}</span><span>${esc(card.name)}</span>`;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), Math.max(80, spec.duration) + 140);
    return el;
  }
  function statusFx(el, kind) {
    if (!el || level() === 'off' || !kind) return false;
    const d = timeScale(380);
    if (d <= 0) return false;
    const classes = ['v24-status-pop', 'v24-st-str', 'v24-st-vuln', 'v24-st-burn', 'v24-st-thorns', 'v24-st-charge', 'v24-st-weak'];
    el.classList.remove.apply(el.classList, classes);
    void el.offsetWidth;
    el.style.setProperty('--v24-fx-dur', d + 'ms');
    el.classList.add('v24-status-pop', 'v24-st-' + kind);
    clearTimeout(el._v24st);
    el._v24st = setTimeout(() => { el.classList.remove.apply(el.classList, classes); }, d + 90);
    return true;
  }
  function finishSlow(skipped) {
    if (!slow.active) return false;
    clearTimeout(slow.timer);
    const el = slow.el;
    if (el) {
      el.classList.remove('v24-slowmo-kill', 'v24-slowmo-death', 'v24-slowmo-skip');
      el.classList.add('v24-slowmo-skip');
      el.querySelectorAll('.v24-slow-ring').forEach((n) => n.remove());
      const ref = el;
      setTimeout(() => ref.classList.remove('v24-slowmo-skip'), 30);
    }
    document.querySelectorAll('.v24-skip-hint').forEach((n) => n.remove());
    slow = { active: false, el: null, timer: 0, skipped: !!skipped, skippedAt: skipped ? Date.now() : 0 };
    return true;
  }
  function slowMo(kind, el) {
    if (!el || level() === 'off') return false;
    if (slow.active) finishSlow(true);
    const base = kind === 'death' ? 620 : 560;
    const dur = timeScale(base);
    if (dur <= 0) return false;
    const cls = kind === 'death' ? 'v24-slowmo-death' : 'v24-slowmo-kill';
    el.classList.remove('v24-slowmo-kill', 'v24-slowmo-death', 'v24-slowmo-skip');
    void el.offsetWidth;
    el.classList.add(cls);
    const ring = document.createElement('span');
    ring.className = 'v24-slow-ring';
    ring.setAttribute('aria-hidden', 'true');
    el.appendChild(ring);
    document.querySelectorAll('.v24-skip-hint').forEach((n) => n.remove());
    const hint = document.createElement('div');
    hint.className = 'v24-skip-hint';
    hint.textContent = tr('慢动作 · 点击或按空格跳过', 'Slow motion · click or press Space to skip');
    document.body.appendChild(hint);
    slow = { active: true, el: el, timer: setTimeout(() => finishSlow(false), dur), skipped: false };
    return true;
  }
  function skipSlowMo() { return slow.active ? finishSlow(true) : false; }

  /* ---------------- 战斗日志折叠抽屉（#17⑤：不模态、不抢焦点） / 演出预设 ---------------- */
  function openLog() {
    const panel = document.getElementById('battleLogPanel');
    const bd = document.getElementById('v24LogBackdrop');
    const btn = document.getElementById('battleLog');
    if (!panel) return false;
    logOpen = true;
    unread = 0;
    panel.classList.add('open');
    panel.setAttribute('aria-hidden', 'false');
    panel.removeAttribute('aria-modal');
    // #17⑤：不铺遮罩、不把焦点抢到关闭按钮，保持当前操作上下文
    if (bd) bd.classList.remove('show');
    if (btn) btn.setAttribute('aria-expanded', 'true');
    renderLog();
    updateLogBadge();
    return true;
  }
  function closeLog() {
    const panel = document.getElementById('battleLogPanel');
    const bd = document.getElementById('v24LogBackdrop');
    const btn = document.getElementById('battleLog');
    if (!panel || !logOpen) return false;
    logOpen = false;
    panel.classList.remove('open');
    panel.setAttribute('aria-hidden', 'true');
    if (bd) bd.classList.remove('show');
    if (btn) {
      btn.setAttribute('aria-expanded', 'false');
      const ae = document.activeElement;
      if (!ae || ae === document.body || panel.contains(ae)) {
        try { btn.focus({ preventScroll: true }); } catch (e) { /* 忽略 */ }
      }
    }
    return true;
  }
  function toggleLog() { return logOpen ? closeLog() : openLog(); }
  function syncPresetUI() {
    const id = LEVEL_TO_ID[level()] || 'full';
    const p = PRESETS[id];
    const box = document.getElementById('v24PresetOpts');
    if (box) box.querySelectorAll('.seg-opt').forEach((b) => {
      const bp = PRESETS[b.dataset.preset];
      b.classList.toggle('on', b.dataset.preset === id);
      b.setAttribute('aria-pressed', b.dataset.preset === id ? 'true' : 'false');
      if (bp) b.textContent = tr(bp.zh, bp.en);
    });
    const lbl = document.getElementById('v24PresetLabel');
    if (lbl) lbl.textContent = tr('战斗演出预设', 'Combat FX Preset');
    const note = document.getElementById('v24PresetNote');
    if (note) note.textContent = id === 'full'
      ? tr('完整：完整演出与粒子，动画 1.0×', 'Full: complete effects & particles, 1.0× speed')
      : id === 'fast'
        ? tr('快速：动画 0.6×，跳过部分长演出，粒子与屏震减弱', 'Fast: 0.6× animations, skips long sequences, lighter particles & shake')
        : tr('极简：瞬切结算与出牌，无屏震、无闪白、无慢动作', 'Minimal: instant transitions/cards, no shake, flash, or slow-mo');
    const mb = document.getElementById('v24MergeDmg');
    if (mb) {
      const on = typeof dmgMergeOn === 'undefined' ? true : dmgMergeOn !== false;
      mb.textContent = tr('伤害数字合并：', 'Damage number merge: ') + tr(on ? '开' : '关', on ? 'On' : 'Off');
      mb.classList.toggle('on', on);
      mb.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    const logBtn = document.getElementById('battleLog');
    if (logBtn) {
      const l = logBtn.querySelector('.v24-log-label');
      if (l) l.textContent = tr('战斗日志', 'Battle Log');
      logBtn.title = tr('查看战斗日志（最近 10 条）', 'Open battle log (last 10 events)');
    }
    const fxBtn = document.getElementById('fxPresetBtn');
    if (fxBtn) {
      fxBtn.dataset.preset = id;
      const fl = document.getElementById('fxPresetLabel');
      if (fl) fl.textContent = tr('演出 · ' + p.zh, 'FX · ' + p.en);
      fxBtn.title = tr('切换战斗演出预设（完整 / 快速 / 极简）', 'Cycle combat FX preset (Full / Fast / Minimal)');
    }
  }
  function setPreset(which) {
    const map = { full: 'full', fast: 'lite', lite: 'lite', minimal: 'off', off: 'off' };
    const lvl = map[which];
    if (!lvl) return level();
    const v26 = (typeof window !== 'undefined' && window.V26 && typeof window.V26.setVisualPreset === 'function') ? window.V26 : null;
    if (v26) v26.setVisualPreset(lvl === 'full' ? 'full' : lvl === 'lite' ? 'lite' : 'minimal');
    else if (typeof setAnimLevel === 'function') setAnimLevel(lvl);
    else document.body.dataset.anim = lvl;
    try { if (typeof persistSettings === 'function') persistSettings(); } catch (e) { /* 忽略 */ }
    syncPresetUI();
    if (document.body && document.body.classList.contains('v24-battle')) showPresetToast(true);
    return level();
  }
  function cyclePreset() {
    const cur = LEVEL_TO_ID[level()] || 'full';
    const order = ['full', 'fast', 'minimal'];
    const next = order[(order.indexOf(cur) + 1) % order.length];
    return setPreset(next);
  }
  function syncBattleChrome() {
    let inBattle = false;
    try { inBattle = !!(typeof S !== 'undefined' && S && !(typeof titleOpen !== 'undefined' && titleOpen)); } catch (e) { inBattle = false; }
    document.body.classList.toggle('v24-battle', inBattle);
    syncEnemySpeedUI();
  }
  function syncStaticLabels() {
    const setText = (sel, zh, en) => { const el = document.querySelector(sel); if (el) el.textContent = tr(zh, en); };
    setText('#battleLogPanel .v24-log-head h2', '战斗日志', 'Battle Log');
    setText('#battleLogClose', '收起', 'Collapse');
    setText('#battleLogPanel .v24-log-foot',
      '记录出牌 / 伤害 / 状态 / 抽洗牌 / 击杀，只读派生自战斗事件，不写入存档',
      'Read-only log of cards / damage / status / draw-discard-shuffle / kills, derived from battle events and never saved');
    setText('#cardDetailTitle', '卡牌详情', 'Card Detail');
    setText('#cardDetailClose', '关闭（Esc）', 'Close (Esc)');
    const panel = document.getElementById('battleLogPanel');
    if (panel) panel.setAttribute('aria-label', tr('战斗日志', 'Battle Log'));
  }
  function syncUI() {
    syncPresetUI();
    syncStaticLabels();
    renderLog();
    updateLogBadge();
    syncBattleChrome();
    if (detail) renderDetail();
    if (lastResult) renderResultReport(lastResult.run, lastResult.S, lastResult.result);
    else {
      const oldRep = document.getElementById('v24ResultReport');
      if (oldRep && oldRep.parentNode) oldRep.parentNode.removeChild(oldRep);
    }
  }

  /* ---------------- 卡牌大图详情 ---------------- */
  function extractContext(el) {
    const cardEl = el && el.closest ? el.closest('.card') : null;
    if (!cardEl || cardEl.closest('#cardDetail')) return null;
    let id = cardEl.dataset.cardId || null;
    let uid = cardEl.dataset.uid || null;
    let upgraded = cardEl.classList.contains('upgraded');
    let source = 'view';
    if (cardEl.closest('#handArea')) {
      source = 'hand';
      try {
        const inst = (typeof S !== 'undefined' && S && Array.isArray(S.hand)) ? S.hand.find((c) => c.uid === uid) : null;
        if (inst) { id = inst.id; upgraded = !!inst.upgraded; }
        const c = id ? cardsMap()[id] : null;
        if (c && c.upgraded) upgraded = true;
      } catch (e) { /* 忽略 */ }
    } else if (cardEl.closest('#rewardCards')) source = 'reward';
    else if (cardEl.closest('#shopCards')) source = 'shop';
    else if (cardEl.closest('#pickGrid')) {
      source = (typeof picker !== 'undefined' && picker && picker.mode === 'upgrade') ? 'upgrade' : 'remove';
    } else if (cardEl.closest('#deckGrid')) source = 'deck';
    else if (cardEl.closest('#pileGrid')) source = 'pile';
    return { id: id, uid: uid, upgraded: upgraded, source: source };
  }
  function renderDetail() {
    if (!detail) return;
    const map = cardsMap();
    const r = R();
    const base = map[detail.id];
    if (!base) return;
    const up = (r && r.upgradeCard) ? r.upgradeCard(base) : Object.assign({}, base, { name: base.name + '+', upgraded: true });
    const rarity = (r && r.rarityOf) ? r.rarityOf(detail.id) : 'common';
    const rarityZh = rarity === 'rare' ? '稀有' : rarity === 'uncommon' ? '罕见' : '普通';
    const rarityEn = rarity === 'rare' ? 'Rare' : rarity === 'uncommon' ? 'Uncommon' : 'Common';
    const owned = ownedOf(detail.id);
    const title = document.getElementById('cardDetailTitle');
    if (title) title.textContent = tr('卡牌详情', 'Card Detail');
    const srcEl = document.getElementById('cardDetailSource');
    if (srcEl) srcEl.textContent = sourceLabel(detail.source) + (detail.upgraded ? tr(' · 已升级', ' · Upgraded') : '');
    const close = document.getElementById('cardDetailClose');
    if (close) close.textContent = tr('关闭（Esc）', 'Close (Esc)');
    const rows = diffRows(base, up).filter((x) => x.field !== 'name');
    const upRows = rows.map((x) => `<tr class="chg" data-field="${x.field}"><th>${x.label}</th><td>${esc(x.before)}</td><td class="v24-up-val">→ ${esc(x.after)}</td></tr>`).join('');
    const nameRow = `<tr class="chg" data-field="name"><th>${tr('名称', 'Name')}</th><td>${esc(base.name)}</td><td class="v24-up-val">→ ${esc(up.name)}</td></tr>`;
    const diffHTML = upRows || rows.length ? `<table class="v24-up-table"><tbody>${nameRow}${upRows}</tbody></table>` : `<span class="v24-up-same">${tr('升级后无属性变化', 'No stat changes on upgrade')}</span>`;
    const kws = keywordsFor(base);
    const kwHTML = kws.length
      ? kws.map((k) => `<div class="v24-kw-item"><b>${esc(k.name)}</b><span>${esc(k.desc)}</span></div>`).join('')
      : `<div class="v24-kw-item"><b>—</b><span>${tr('无特殊关键词，按基础费用与效果结算。', 'No special keywords; resolves with its base cost and effects.')}</span></div>`;
    const ownedText = owned.total > 0
      ? tr(`牌组持有同名卡：${owned.total} 张${owned.upgraded ? `（已升级 ${owned.upgraded} 张）` : ''} · 请对比升级前后费用 / 数值`, `Deck already has ${owned.total} copy${owned.total > 1 ? 'ies' : ''}${owned.upgraded ? ` (${owned.upgraded} upgraded)` : ''} · compare before upgrading`)
      : tr('牌组尚未持有同名卡', 'No copy of this card in your deck yet');
    const body = document.getElementById('cardDetailBody');
    if (body) {
      body.innerHTML =
        `<div class="v24-detail-cards">` +
          `<section class="v24-detail-col" data-side="base"><h3>${tr('升级前', 'Before Upgrade')}${!detail.upgraded ? `<span class="v24-cur-badge">${tr('当前', 'Current')}</span>` : ''}</h3>${faceHTML(base, detail.id)}</section>` +
          `<section class="v24-detail-col" data-side="up"><h3>${tr('升级后', 'After Upgrade')}${detail.upgraded ? `<span class="v24-cur-badge">${tr('当前', 'Current')}</span>` : ''}</h3>${faceHTML(up, detail.id)}</section>` +
        `</div>` +
        `<aside class="v24-detail-info">` +
          `<div class="v24-meta-row">` +
            `<span class="v24-meta-chip">${tr('费用', 'Cost')} ${base.cost}</span>` +
            `<span class="v24-meta-chip">${tr(base.type === 'attack' ? '攻击' : '技能', base.type === 'attack' ? 'Attack' : 'Skill')}</span>` +
            `<span class="v24-meta-chip rar-${rarity}">${tr(rarityZh, rarityEn)}</span>` +
            `<span class="v24-meta-chip">${esc(base.tag)}</span>` +
          `</div>` +
          `<p class="v24-owned${owned.total > 0 ? ' has' : ''}" id="cardDetailOwned">${esc(ownedText)}</p>` +
          `<div class="v24-up-diff"><h4>${tr('升级前后对比', 'Upgrade Comparison')}</h4>${diffHTML}</div>` +
          `<div class="v24-keywords"><h4>${tr('关键词与机制', 'Keywords & Mechanics')}</h4>${kwHTML}</div>` +
          `<p class="v24-flavor">${esc(base.flavor)}</p>` +
        `</aside>`;
    }
  }
  function openCardDetail(arg) {
    const o = (typeof arg === 'string') ? { id: arg } : (arg || {});
    const id = o.id || cardIdOf(o.card);
    if (!id || !cardsMap()[id]) return false;
    const overlay = document.getElementById('cardDetail');
    if (!overlay) return false;
    detail = { id: id, upgraded: !!o.upgraded, source: o.source || 'view', uid: o.uid || null, prevFocus: o.prevFocus || document.activeElement || null };
    renderDetail();
    overlay.classList.add('show');
    document.body.classList.add('v24-detail-open');
    window.__v24DetailOpen = true;
    const close = document.getElementById('cardDetailClose');
    setTimeout(() => { if (close && detail) { try { close.focus({ preventScroll: true }); } catch (e) { close.focus(); } } }, 0);
    return true;
  }
  function closeCardDetail() {
    const overlay = document.getElementById('cardDetail');
    if (!detail || !overlay) return false;
    const prev = detail.prevFocus;
    detail = null;
    window.__v24DetailOpen = false;
    overlay.classList.remove('show');
    document.body.classList.remove('v24-detail-open');
    if (prev && prev.isConnected && prev.getClientRects().length) setTimeout(() => { try { prev.focus({ preventScroll: true }); } catch (e) { /* 忽略 */ } }, 0);
    return true;
  }
  function isCardDetailOpen() { return !!detail; }

  /* ---------------- 初始化与事件委托 ---------------- */
  function buildDOM() {
    if (document.getElementById('cardDetail')) return;
    const wrap = document.createElement('div');
    wrap.id = 'v24Root';
    wrap.innerHTML =
      `<button type="button" id="battleLog" aria-controls="battleLogPanel" aria-expanded="false"><span class="v24-ico" aria-hidden="true">▤</span><span class="v24-log-label">战斗日志</span><i id="battleLogCount" hidden>0</i></button>` +
      `<button type="button" id="fxPresetBtn" data-preset="full"><span aria-hidden="true">✦</span><span id="fxPresetLabel">演出 · 完整</span></button>` +
      `<div class="v24-log-backdrop" id="v24LogBackdrop"></div>` +
      `<aside class="v24-log-panel" id="battleLogPanel" aria-hidden="true" aria-label="战斗日志">` +
        `<div class="v24-log-head"><h2>战斗日志</h2><span class="v24-log-sub" id="battleLogSub">最近 10 条</span><button type="button" class="v24-log-close" id="battleLogClose">关闭</button></div>` +
        `<div class="v24-log-list" id="battleLogList" role="log" aria-live="polite"></div>` +
        `<div class="v24-log-foot">记录出牌 / 伤害 / 状态 / 抽洗牌 / 击杀，只读派生自战斗事件，不写入存档</div>` +
      `</aside>` +
      `<div class="v24-enemy-speed" id="v24EnemySpeed" role="status" aria-live="polite" hidden><span class="v24-es-ico" aria-hidden="true">⏩</span><span class="v24-es-text"></span></div>` +
      `<div class="v24-preset-toast" id="v24PresetToast" role="status" aria-live="polite"></div>` +
      `<div class="overlay card-detail-view" id="cardDetail" role="dialog" aria-modal="true" aria-labelledby="cardDetailTitle">` +
        `<div class="v24-detail-box">` +
          `<div class="v24-detail-head"><h2 id="cardDetailTitle">卡牌详情</h2><span class="v24-detail-src" id="cardDetailSource"></span><span class="v24-spacer"></span><button type="button" class="v24-log-close" id="cardDetailClose">关闭（Esc）</button></div>` +
          `<div class="v24-detail-body" id="cardDetailBody"></div>` +
        `</div>` +
      `</div>`;
    document.body.appendChild(wrap);
    // v2.1 焦点圈闭：动态弹层注册
    if (window.__v21Modal && typeof window.__v21Modal.register === 'function') window.__v21Modal.register(document.getElementById('cardDetail'));
    // 设置面板：演出预设快捷按钮 + 伤害数字合并开关
    const quickOpts = document.getElementById('quickAnimOpts');
    const quickRow = quickOpts && quickOpts.closest ? quickOpts.closest('.set-row') : null;
    if (quickRow && !document.getElementById('v24PresetRow')) {
      const row = document.createElement('div');
      row.className = 'set-row v24-set-row';
      row.id = 'v24PresetRow';
      row.innerHTML = `<label id="v24PresetLabel">战斗演出预设</label><div class="seg-opts v24-preset-opts" id="v24PresetOpts" role="group" aria-label="战斗演出预设">` +
        `<button type="button" class="seg-opt" data-preset="full">完整</button><button type="button" class="seg-opt" data-preset="fast">快速</button><button type="button" class="seg-opt" data-preset="minimal">极简</button></div>` +
        `<span class="set-note" id="v24PresetNote"></span>` +
        `<div class="seg-opts"><button type="button" class="set-toggle v24-merge-btn" id="v24MergeDmg" aria-pressed="true">伤害数字合并：开</button></div>`;
      quickRow.parentNode.insertBefore(row, quickRow);
    }
  }

  function bindEvents() {
    document.addEventListener('pointerdown', (e) => {
      const z = e.target && e.target.closest ? e.target.closest('.card-zoom') : null;
      if (z) { e.stopPropagation(); return; }
      if (slow.active) finishSlow(true);
      const c = e.target && e.target.closest ? e.target.closest('.card') : null;
      if (!c || c.closest('#cardDetail')) return;
      if (e.pointerType && e.pointerType !== 'mouse') {
        clearTimeout(lp.timer);
        lp.fired = false; lp.x = e.clientX; lp.y = e.clientY; lp.card = c;
        lp.timer = setTimeout(() => {
          lp.timer = 0;
          lp.fired = true;
          lp.suppressUntil = Date.now() + 450;
          try { if (typeof cleanupDrag === 'function') cleanupDrag(); } catch (err) { /* 忽略 */ }
          const ctx = extractContext(c);
          if (ctx && ctx.id) openCardDetail(Object.assign({}, ctx, { prevFocus: c }));
        }, 520);
      }
    }, true);
    document.addEventListener('pointermove', (e) => {
      if (!lp.timer) return;
      if (Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > 12) { clearTimeout(lp.timer); lp.timer = 0; }
    }, true);
    const clearLp = () => { if (lp.timer) { clearTimeout(lp.timer); lp.timer = 0; } };
    document.addEventListener('pointerup', clearLp, true);
    document.addEventListener('pointercancel', clearLp, true);

    document.addEventListener('contextmenu', (e) => {
      const c = e.target && e.target.closest ? e.target.closest('.card') : null;
      if (!c || c.closest('#cardDetail')) return;
      const ctx = extractContext(c);
      if (!ctx || !ctx.id) return;
      e.preventDefault();
      openCardDetail(Object.assign({}, ctx, { prevFocus: e.target && e.target.closest && e.target.closest('.card') || c }));
    });

    document.addEventListener('click', (e) => {
      // #17①②：敌方回合任意点击切换 2× 快进；玩家出牌结算中点击跳过余下动画等待
      const tg0 = e.target && e.target.closest ? e.target : null;
      const uiHit = tg0 && tg0.closest('button, a, input, select, textarea, label, .card-zoom, #battleLogPanel, .v24-log-panel, #cardDetail, #settings, #titleScreen, .overlay, #enrageBanner, #v31ChartZoom');
      const justSkippedSlow = slow.skipped && slow.skippedAt && (Date.now() - slow.skippedAt < 180);
      if (!uiHit && !justSkippedSlow && !(typeof detail !== 'undefined' && detail) && !logOpen) {
        if (inEnemyTurn()) { toggleEnemyFast(); return; }
        if (inPlayerResolving()) { skipResolve(); return; }
      }
      if (Date.now() < lp.suppressUntil) {
        // 长按抬起后的 ghost click 仅吞掉触发长按的同一张卡牌（窗口 450ms），不误伤随后关闭按钮或其它卡牌点击
        const lpCard = e.target && e.target.closest ? e.target.closest('.card') : null;
        const sameCard = lpCard && lp.card && (lpCard === lp.card || lp.card.contains(lpCard));
        if (sameCard && !lpCard.closest('#cardDetail')) {
          lp.suppressUntil = 0; lp.card = null;
          e.preventDefault(); e.stopPropagation(); return;
        }
      }
      const z = e.target && e.target.closest ? e.target.closest('.card-zoom') : null;
      if (z) {
        e.preventDefault(); e.stopPropagation();
        const c = z.closest('.card');
        const ctx = extractContext(c);
        if (ctx && ctx.id) openCardDetail(Object.assign({}, ctx, { prevFocus: z }));
        return;
      }
      const t = e.target;
      if (t && t.closest) {
        // v3.4.1 BUG-20：按钮/图标内可能含 span / svg，命中需用 closest 而非比较 target.id
        if (t.closest('#battleLog')) { toggleLog(); return; }
        if (t.closest('#fxPresetBtn')) { cyclePreset(); return; }
        if (t.closest('#battleLogClose')) { closeLog(); return; }
        if (t.closest('#v24LogBackdrop')) { closeLog(); return; }
        if (t.closest('#cardDetailClose')) { closeCardDetail(); return; }
      }
      if (t && t.id === 'cardDetail') { closeCardDetail(); return; }
      const pb = e.target && e.target.closest ? e.target.closest('#v24PresetOpts .seg-opt') : null;
      if (pb) {
        document.documentElement.dataset.v21UserAnim = '1';
        const lvl = setPreset(pb.dataset.preset);
        if (lvl !== 'off') { try { if (typeof Sound !== 'undefined' && Sound.turn) Sound.turn(); } catch (err) { /* 忽略 */ } }
        return;
      }
      const mb = e.target && e.target.closest ? e.target.closest('#v24MergeDmg') : null;
      if (mb) {
        const cur = typeof dmgMergeOn === 'undefined' ? true : dmgMergeOn !== false;
        if (typeof setDmgMerge === 'function') setDmgMerge(!cur);
        try { if (typeof persistSettings === 'function') persistSettings(); } catch (err) { /* 忽略 */ }
        syncPresetUI();
        return;
      }
    }, true);

    document.addEventListener('keydown', (e) => {
      const detailOpen = !!detail;
      if (detailOpen) {
        if (e.code === 'Escape' || e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeCardDetail(); return; }
        if (e.key !== 'Tab' && e.code !== 'Tab') { e.stopPropagation(); }
        return;
      }
      // #17③：Boss 阶段横幅 / 结局过场可点击或按空格跳过（横幅显示时优先吃掉按键，不误切 2×）
      const bannerEl = document.getElementById('enrageBanner');
      const spaceKey = e.code === 'Space' || e.key === ' ' || e.key === 'Spacebar';
      const enterKey = e.code === 'Enter' || e.key === 'Enter';
      if (bannerEl && bannerEl.classList.contains('show') && (spaceKey || enterKey || e.code === 'Escape' || e.key === 'Escape')) {
        e.preventDefault(); e.stopPropagation();
        if (typeof showEnrageBanner === 'function' && showEnrageBanner._hide) showEnrageBanner._hide(); else bannerEl.classList.remove('show');
        return;
      }
      const kz2El = e.target && e.target.closest ? e.target.closest('button, a, input, select, textarea, [contenteditable="true"]') : null;
      // 仅可见控件才拦截空格；已隐藏但残留焦点的按钮（如关闭后的公告）不应吞掉 2× 快进快捷键
      const kz2 = kz2El && kz2El.getClientRects().length > 0 ? kz2El : null;
      if (spaceKey && !kz2 && !logOpen) {
        if (inEnemyTurn()) { e.preventDefault(); toggleEnemyFast(); return; }
        if (inPlayerResolving()) { e.preventDefault(); skipResolve(); return; }
      }
      const kz = e.target && e.target.closest ? e.target.closest('.card-zoom') : null;
      if (kz && (e.code === 'Enter' || e.code === 'Space' || e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault(); e.stopPropagation();
        const ctx = extractContext(kz.closest('.card'));
        if (ctx && ctx.id) openCardDetail(Object.assign({}, ctx, { prevFocus: kz }));
        return;
      }
      if (slow.active && (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape')) {
        e.preventDefault(); e.stopPropagation(); skipSlowMo(); return;
      }
      if (logOpen && (e.code === 'Escape' || e.key === 'Escape')) { e.preventDefault(); e.stopPropagation(); closeLog(); return; }
    }, true);
  }

  function init() {
    if (initialized || !document.body) return;
    initialized = true;
    buildDOM();
    bindEvents();
    const ts = document.getElementById('titleScreen');
    if (ts && typeof MutationObserver !== 'undefined') {
      new MutationObserver(() => syncBattleChrome()).observe(ts, { attributes: true, attributeFilter: ['class'] });
    }
    syncPresetUI();
    syncStaticLabels();
    renderLog();
    updateLogBadge();
    syncBattleChrome();
    refreshTurnSpeed();
    // #17①：敌方回合 2× 快进浮条随回合切换（轻量轮询，仅在战斗内更新文案）
    if (!speedPoll && typeof setInterval === 'function') speedPoll = setInterval(syncEnemySpeedUI, 160);
  }

  function hooks() {
    return {
      /* v2.4：卡牌大图详情 / 战斗日志 / 演出预设 / 伤害构成调试钩子 */
      openCardDetail: (id, opts) => openCardDetail(Object.assign({ id: id }, opts || {})),
      closeCardDetail: () => closeCardDetail(),
      isCardDetailOpen: () => isCardDetailOpen(),
      getCardDetail: () => (detail ? JSON.parse(JSON.stringify({ id: detail.id, upgraded: detail.upgraded, source: detail.source })) : null),
      toggleBattleLog: () => toggleLog(),
      openBattleLog: () => openLog(),
      closeBattleLog: () => closeLog(),
      isBattleLogOpen: () => logOpen,
      getBattleLog: () => JSON.parse(JSON.stringify(log.slice(-40))),
      setFxPreset: (id) => setPreset(id),
      cycleFxPreset: () => cyclePreset(),
      getFxPreset: () => ({ id: LEVEL_TO_ID[level()] || 'full', level: level(), speed: speed(), mergeDmg: (typeof dmgMergeOn === 'undefined' ? true : dmgMergeOn !== false) }),
      getFxSpec: (cardId) => cardFxSpec(cardId),
      getTimeScale: (ms) => timeScale(ms),
      setMergeDmg: (v) => {
        const r = (typeof setDmgMerge === 'function') ? setDmgMerge(v) : !!v;
        try { if (typeof persistSettings === 'function') persistSettings(); } catch (e) { /* 忽略 */ }
        return r;
      },
      getResultReport: () => {
        let run = null, st = null;
        try { run = (lastResult && lastResult.run) || (typeof Run !== 'undefined' ? Run : null); st = (lastResult && lastResult.S) || (typeof S !== 'undefined' ? S : null); } catch (e) { /* 忽略 */ }
        return JSON.parse(JSON.stringify(getResultReport(run, st)));
      },
      recordDamage: (cat, n, target) => damageDealt(cat, n, { log: false, target: target || '' }),
      recordDamageTaken: (source, n) => damageTaken(source, n, 'phys'),
      slowMoKill: (kind) => { const el = document.getElementById('enemyActor'); return slowMo(kind === 'death' ? 'death' : 'kill', el); },
      skipSlowMo: () => skipSlowMo(),
      isSlowMoActive: () => slow.active,
      castCardFx: (cardId) => { const map = cardsMap(); return !!castCardFx(map[cardId], cardId); },
      /* v3.1 #17（P2-02）：敌方回合 2× 快进 / 出牌合并预算 / 跳过结算 / 预设轻提示 */
      toggleEnemyFast: () => toggleEnemyFast(),
      setEnemyFast: (v) => setEnemyFast(v),
      isEnemyFast: () => isEnemyFast(),
      refreshTurnSpeed: () => refreshTurnSpeed(),
      skipResolve: () => skipResolve(),
      isResolveSkipped: () => isResolveSkipped(),
      isCardBurstOverBudget: () => isCardBurstOverBudget(),
      getCardBurst: () => getCardBurst(),
      getLastPresetNotice: () => (lastPresetNotice ? Object.assign({}, lastPresetNotice) : null),
      showPresetToast: (live) => showPresetToast(live)
    };
  }

  root.V24 = {
    init: init,
    hooks: hooks,
    timeScale: timeScale,
    speed: speed,
    level: level,
    cardFxSpec: cardFxSpec,
    computeReport: computeReport,
    normalizeDmg: (d, total) => matchTotal(addDmg(blankDmg(), d || {}), total),
    beginRun: beginRun,
    beginBattle: beginBattle,
    endBattle: endBattle,
    onResult: onResult,
    cardPlayed: cardPlayed,
    damageDealt: damageDealt,
    damageTaken: damageTaken,
    healDone: healDone,
    drawDone: drawDone,
    discardDone: discardDone,
    statusFx: statusFx,
    statusApplied: statusApplied,
    logEvent: logEvent,
    slowMo: slowMo,
    skipSlowMo: skipSlowMo,
    onResultReport: renderResultReport,
    openCardDetail: openCardDetail,
    closeCardDetail: closeCardDetail,
    openLog: openLog,
    closeLog: closeLog,
    syncUI: syncUI,
    syncBattleChrome: syncBattleChrome,
    toggleEnemyFast: toggleEnemyFast,
    setEnemyFast: setEnemyFast,
    isEnemyFast: isEnemyFast,
    refreshTurnSpeed: refreshTurnSpeed,
    skipResolve: skipResolve,
    isResolveSkipped: isResolveSkipped,
    isCardBurstOverBudget: isCardBurstOverBudget,
    getCardBurst: getCardBurst,
    getLastPresetNotice: () => (lastPresetNotice ? Object.assign({}, lastPresetNotice) : null),
    showPresetToast: showPresetToast
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(typeof window !== 'undefined' ? window : this);

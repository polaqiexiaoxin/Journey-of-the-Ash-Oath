/**
 * 卡牌战斗 · 渲染层（v1.3：新增分支地图 / 标题难度选择 / 首领遗物三选一 / 药水栏）
 * ---------------------------------------------------------------
 * 负责所有 DOM 模板与渲染：顶部面板 / 牌堆 / 意图 / 回合按钮 / 手牌 /
 * Run HUD（含金币、药水与遗物）/ 牌组一览 / 战后奖励卡 / 结算统计 /
 * 岔路选择 / 商店 / 篝火 / 删牌与升级选牌弹窗 /
 * 分支地图（SVG 连线 + 节点按钮）/ 标题难度选择 / 首领遗物三选一。
 * 不持有战斗状态：由 index.html 在启动时调用 BattleUI.init(ctx) 注入
 *   ctx.getState() / getCards() / getCard(inst) / getConfig() / getRun() /
 *   getRelic(id) / getPotion(id) / getSound() / getSelectedUid() / isFlyIn() / clearFlyIn() /
 *   attachPointer() / previewDamage() / onPanelRerender() / animOn()
 * 经典脚本，浏览器挂 window.BattleUI，file:// 直接可用，无构建。
 */
(function (root) {
  'use strict';

  const ICON = { attack: 'i-swords', block: 'i-shield', weak: 'i-wind', summon: 'i-flame', heal: 'i-heart', blockAlly: 'i-shield' };

  /* ---------------- v3.3.1：哥特鎏金卡框与关键词着色工具 ---------------- */
  const isEnUi = () => !!(document.body && document.body.classList.contains('lang-en'));

  const KW_TOKENS = [
    ['余烬护盾', 'kw-cyan'], ['护盾', 'kw-cyan'], ['护甲', 'kw-cyan'], ['格挡', 'kw-cyan'],
    ['Ember Shield', 'kw-cyan'], ['Shield', 'kw-cyan'], ['Block', 'kw-cyan'], ['block', 'kw-cyan'],
    ['灼烧', 'kw-ember'], ['灼痕', 'kw-ember'], ['引爆', 'kw-ember'], ['Scorch', 'kw-ember'], ['scorch', 'kw-ember'],
    ['Burn', 'kw-ember'], ['burn', 'kw-ember'], ['Detonate', 'kw-ember'],
    ['能量', 'kw-gold'], ['Energy', 'kw-gold'], ['蓄力', 'kw-gold'], ['Charge', 'kw-gold'],
    ['抽牌', 'kw-cyan'], ['抽', 'kw-cyan'], ['Draw', 'kw-cyan'], ['draw', 'kw-cyan'],
    ['力量', 'kw-red'], ['易伤', 'kw-red'], ['Strength', 'kw-red'], ['Vulnerable', 'kw-red'],
    ['虚弱', 'kw-violet'], ['Weak', 'kw-violet'], ['荆棘', 'kw-green'], ['Thorns', 'kw-green']
  ];
  const KW_RE = new RegExp(KW_TOKENS.map((k) => k[0]).join('|'), 'g');
  const KW_CLASS = {};
  KW_TOKENS.forEach((k) => { KW_CLASS[k[0]] = k[1]; });
  function styleCardKeywords(html) {
    if (!html) return '';
    return String(html).replace(KW_RE, (m) => `<span class="kw ${KW_CLASS[m]}">${m}</span>`);
  }

/* 尖拱哥特金属卡框：坐标系 0..240 × 0..350 与 .card 内框精确对应，外部饰件依靠 overflow:visible 绘制 */
/* 尖拱哥特金属卡框：外轮廓 0..240 × 0..350 内闭合，镂空插画窗露出 .art；所有描边使用 non-scaling-stroke 保证线宽一致 */
/* v3.1 #18 P1-09：敌人独有规则 / 变体仪轨的 HUD 可读说明（中英跟随当前语言） */
  function traitInfo(unit) {
    const tr = unit && unit.trait;
    if (!tr || !tr.name) return '';
    const en = document.body.classList.contains('lang-en');
    const name = en ? (tr.nameEn || tr.name) : tr.name;
    const desc = en ? (tr.descEn || tr.desc || '') : (tr.desc || '');
    return { name: name, desc: desc, text: desc ? (name + '：' + desc) : name };
  }
  function traitTip(unit) {
    const t = traitInfo(unit);
    return t ? t.text : '';
  }

  /* v3.1 P1-05③：意图补数值——召唤给出数量与随从血量、治疗给出回复量与护甲、影护给出数值与目标 */
  function summonPreview(it, S, unit) {
    const R = root.BattleRules;
    const want = Math.max(1, it.count || 1);
    const list = (S && Array.isArray(S.enemies) && S.enemies.length) ? S.enemies : (S && S.enemy ? [S.enemy] : []);
    const alive = list.filter((x) => x && x.hp > 0);
    const owned = unit ? alive.filter((x) => x.summonedBy === unit.uid).length : 0;
    const maxMinions = Math.max(0, it.maxMinions || 0);
    let count = want;
    if (maxMinions) count = Math.min(count, Math.max(0, maxMinions - owned));
    count = Math.min(count, Math.max(0, 5 - alive.length));
    let name = '', hp = 0;
    try {
      const def = R && R.scaleEnemy ? R.scaleEnemy(it.summonId || 'hound', {
        floor: it.encFloor != null ? it.encFloor : 0,
        ascension: (S && S.ascension) || 0,
        hpMult: it.hpMult,
        atkBonus: it.atkBonus
      }) : null;
      if (def) { name = def.name || ''; hp = def.maxHp || def.hp || 0; }
    } catch (e) { /* 预览失败不影响出牌 */ }
    return { count: count, want: want, name: name || '随从', hp: hp };
  }
  function intentFull(it, S, unit) {
    if (!it) return '';
    const en = document.body.classList.contains('lang-en');
    const tn = (nm) => (en && window.BattleI18n ? window.BattleI18n.t(nm) : nm);
    if (it.type === 'summon') {
      const p = summonPreview(it, S, unit);
      if (!p.count) return en ? 'Summon 0 (gain 6 Block instead)' : '召 0（改为护甲 +6）';
      return en ? `Summon ${p.count} (${tn(p.name)} ${p.hp} HP)` : '召 ' + p.count + '（' + p.name + ' ' + p.hp + 'HP）';
    }
    if (it.type === 'heal') return en ? `Heal ${it.value || 0}${it.block ? ' + Block ' + it.block : ''}` : '疗 ' + (it.value || 0) + (it.block ? ' + 甲 ' + it.block : '');
    if (it.type === 'blockAlly') {
      // v3.1 #18：血月祭仪「血纱」护友；其他影护仍指向主敌 / 召唤主
      if (unit && unit.trait && unit.trait.blockAllyPick === 'lowest') {
        const list = (S && Array.isArray(S.enemies) && S.enemies.length) ? S.enemies : [];
        const hasOther = list.some((x) => x && x.hp > 0 && x.uid !== unit.uid);
        return en ? `Block ${it.value || 0}${hasOther ? ' → Ally' : ''}` : '护 ' + (it.value || 0) + (hasOther ? '→友军' : '');
      }
      return en ? `Block ${it.value || 0} → Main` : '护 ' + (it.value || 0) + '→主敌';
    }
    return String(it.value);
  }
  function intentShort(it, S, unit) {
    if (!it) return '';
    const en = document.body.classList.contains('lang-en');
    if (it.type === 'summon') return en ? 'Sum ' + summonPreview(it, S, unit).count : '召 ' + summonPreview(it, S, unit).count;
    if (it.type === 'heal') return (en ? 'Heal ' : '疗 ') + (it.value || 0);
    if (it.type === 'blockAlly') return (en ? 'Block ' : '护 ') + (it.value || 0);
    return String(it.value);
  }
  const intentTxt = (it, S, unit) => intentFull(it, S, unit);

  /* v3.1 P1-05③：点击 / 轻触意图 chip 弹出详情卡（触屏没有 hover） */
  function ensureIntentTip() {
    let tip = document.getElementById('intentTip');
    if (tip) return tip;
    tip = document.createElement('div');
    tip.id = 'intentTip';
    tip.className = 'intent-tip';
    tip.hidden = true;
    document.body.appendChild(tip);
    document.addEventListener('click', (e) => {
      const t = e.target && e.target.closest ? e.target.closest('[data-intent-tip]') : null;
      if (!t) { tip.hidden = true; return; }
      e.preventDefault();
      tip.textContent = t.dataset.intentTip || '';
      tip.hidden = false;
      const r = t.getBoundingClientRect();
      const w = tip.offsetWidth, h = tip.offsetHeight;
      const left = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), Math.max(8, window.innerWidth - w - 8));
      let top = r.top - h - 8;
      if (top < 8) top = r.bottom + 8;
      tip.style.left = left + 'px';
      tip.style.top = top + 'px';
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') tip.hidden = true; });
    return tip;
  }

  const UI = {
    ctx: null,
    el: {},

    init(ctx) {
      this.ctx = ctx;
      const $ = (id) => document.getElementById(id);
      this.el = {
        playerPanel: $('playerPanel'),
        enemyPanel: $('enemyPanel'),
        handArea: $('handArea'),
        intentBadge: $('intentBadge'),
        endTurn: $('endTurn'),
        drawPile: $('drawPile'),
        drawCnt: $('drawPile').querySelector('.cnt'),
        discardCnt: $('discardPile').querySelector('.cnt'),
        energyOrb: $('energyOrb'),
        lowhp: $('lowhp'),
        enemyActor: $('enemyActor'),
        stage: $('stage'),
        runHud: $('runHud'),
        reward: $('reward'),
        rewardSub: $('rewardSub'),
        rewardCards: $('rewardCards'),
        rewardExtra: $('rewardExtra')
      };
      ensureIntentTip();
      return this;
    },

    iconSVG(id, cls = 'ico-svg') {
      return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><use href="#${id}"/></svg>`;
    },

    /* ---------------- 面板（血条 / 护甲 / 状态 chip；v2.2 关键词 chip 与折叠 +N） ---------------- */
    statusTokens(unit) {
      const s = unit.status || {};
      const R = root.BattleRules || {};
      const KW = R.KEYWORDS || {};
      const tokens = [];
      if (unit.passive && unit.passive.guard) {
        const pct = Math.round((unit.passive.guard.reduction != null ? unit.passive.guard.reduction : 0.25) * 100);
        tokens.push({ cls: 'guard', html: `${this.iconSVG('i-shield')}守护 ${pct}%`, tip: `${KW.guard ? KW.guard.name : '守护'} ${pct}%` });
      }
      if (unit.link && unit.link.tag) {
        const b = unit.link.bonus != null ? unit.link.bonus : 2;
        tokens.push({ cls: 'link', html: `${this.iconSVG('i-chain')}连携 +${b}`, tip: `连携 +${b}` });
      }
      if (unit.phase2) tokens.push({ cls: 'enrage', html: `${this.iconSVG('i-enrage')}狂怒`, tip: '狂怒' });
      if (s.strength > 0) tokens.push({ cls: 'str', html: `${this.iconSVG('i-dumbbell')}力量 ${s.strength}`, tip: '力量' });
      if (s.vulnerable > 0) tokens.push({ cls: 'vuln', html: `${this.iconSVG('i-crack')}易伤 ${s.vulnerable}`, tip: '易伤' });
      if (s.weak > 0) tokens.push({ cls: 'weak', html: `${this.iconSVG('i-wind')}虚弱 ${s.weak}`, tip: '虚弱' });
      if (s.burn > 0) tokens.push({ cls: 'burn', html: `${this.iconSVG('i-flame')}灼烧 ${s.burn}`, tip: '灼烧' });
      if (s.thorns > 0) tokens.push({ cls: 'thorns', html: `${this.iconSVG('i-thorn')}荆棘 ${s.thorns}`, tip: '荆棘' });
      if (s.charge > 0) tokens.push({ cls: 'charge', html: `${this.iconSVG('i-bolt')}蓄力 ${s.charge}`, tip: '蓄力' });
      if (s.scorch > 0) tokens.push({ cls: 'scorch', html: `✹灼痕 ${s.scorch}/5`, tip: '灼痕：敌方行动前自动引爆，每层 2 点无视护甲伤害' });
      if (unit.emberShield > 0) tokens.push({ cls: 'embershield', html: `⬡余烬护盾 ${unit.emberShield}/12`, tip: '余烬护盾：上限 12，跨回合保留；受击顺序 护甲→余烬护盾→生命；归零时碎盾' });
      if (unit.healDown > 0) tokens.push({ cls: 'weak', html: '泣血 · 治疗-50%', tip: '泣血：本回合受到的治疗 -50%（含卡牌吸血 / 药水 / 遗物回复）' });
      // v3.1 #18 P1-09：敌人独有规则 / 变体仪轨常驻 chip（class=trait，不计入 5 个系统关键词）
      if (unit.trait && unit.trait.name) {
        const tr = traitInfo(unit);
        tokens.push({ cls: 'trait', html: `◆${tr.name}`, tip: tr.text });
      }
      return tokens;
    },

    statusHTML(unit, compact) {
      const tokens = this.statusTokens(unit);
      const tooltip = t => {
        const label = t.html.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]*>/g, '');
        return label.includes(t.tip) ? label : `${label}：${t.tip}`;
      };
      // 护盾与普通护甲同时生效；状态过多时仍应优先显示护盾余量。
      const shield = tokens.findIndex(t => t.cls === 'embershield');
      if (shield > 0) tokens.unshift(...tokens.splice(shield, 1));
      const limit = compact ? 2 : 99;
      if (!tokens.length) return compact ? '' : '<span class="none">—— 无状态 ——</span>';
      const chip = (t) => `<span class="chip ${t.cls}" data-token="${t.tip}" title="${tooltip(t)}">${t.html}</span>`;
      // 保留全部普通词条供竖屏及读屏使用；横屏窄状态行用 +N 展开提示。
      if (!compact && tokens.length > 2) {
        const rest = tokens.slice(2);
        return tokens.slice(0, 2).map(chip).join('') +
          `<span class="hud-overflow">${rest.map(chip).join('')}</span>` +
          `<span class="hud-more" style="display:none" tabindex="0" title="${rest.map(tooltip).join(' / ')}">+${rest.length}</span>`;
      }
      const shown = tokens.slice(0, limit).map(chip).join('');
      if (tokens.length > limit) {
        const rest = tokens.slice(limit).map(tooltip).join(' / ');
        return shown + `<span class="chip more" title="${rest}">+${tokens.length - limit}</span>`;
      }
      return shown;
    },

    intentSummary(unit, multi) {
      if (!unit || !unit.intent) return '';
      const it = unit.intent;
      const S = (this.ctx && this.ctx.getState) ? this.ctx.getState() : null;
      const txt = intentFull(it, S, unit);
      const effHp = S ? ((S.player.hp || 0) + (S.player.block || 0) + (S.player.emberShield || 0)) : 0;
      const lethal = it.type === 'attack' &&
        ((it.value * Math.max(1, it.hits || 1)) >= effHp);
      if (!multi && !it.type) return '';
      const extra = it.type === 'attack' && (it.hits || 1) > 1 ? '×' + it.hits : '';
      const tTip = traitTip(unit);
      const tip = (it.name || '') + '：' + txt + extra + (tTip ? '｜' + tTip : '');
      return `<span class="pintent${lethal ? ' lethal' : ''}" data-type="${it.type}" data-intent-tip="${tip}" title="${tip}" aria-label="${tip}" role="button" tabindex="0">${this.iconSVG(ICON[it.type] || 'i-swords')}${txt}${extra}</span>`;
    },

    /* v3.1 P1-05④：首领阶段条——血条标出阶段阈值刻度，并显示当前阶段与下一阶段名称 */
    phaseInfo(unit) {
      if (!unit || unit.hp <= 0) return { marks: '', label: '' };
      const R = root.BattleRules || {};
      const en = document.body.classList.contains('lang-en');
      const marks = [];
      if (Array.isArray(unit.phases) && unit.phases.length > 1) {
        const total = unit.phases.length;
        const cur = Math.min(total, Math.max(1, unit.phase || 1));
        const next = unit.phases[cur] || null;
        unit.phases.forEach((p) => {
          if (p && p.threshold != null && p.threshold < 1) marks.push(`<i class="phase-mark" style="left:${Math.round(p.threshold * 100)}%"></i>`);
        });
        const curName = (unit.phases[cur - 1] && (en ? unit.phases[cur - 1].nameEn : unit.phases[cur - 1].name)) || '';
        const label = next
          ? (en ? `Phase ${cur}/${total} · next: ${next.nameEn || next.name} @ ${Math.round(next.threshold * 100)}%`
            : `阶段 ${cur}/${total}「${curName}」· 下一阶段「${next.name}」${Math.round(next.threshold * 100)}%`)
          : (en ? `Phase ${cur}/${total} · final: ${curName}` : `阶段 ${cur}/${total}「${curName}」· 终阶段`);
        const short = (en ? 'Phase ' : '阶段 ') + cur + '/' + total + (next ? ' · ' + Math.round(next.threshold * 100) + '%' : '');
        return { marks: marks.join(''), label, short };
      }
      const cfg = (R.ENEMIES && R.ENEMIES[unit.id] && R.ENEMIES[unit.id].phase2) || null;
      if (!cfg) return { marks: '', label: '' };
      marks.push('<i class="phase-mark" style="left:50%"></i>');
      const nm = en ? (cfg.nameEn || cfg.name) : cfg.name;
      const label = unit.phase2
        ? (en ? `Enraged: ${nm}` : `已触发「${nm}」`)
        : (en ? `At 50% HP: ${nm}` : `半血触发「${nm}」50%`);
      return { marks: marks.join(''), label, short: unit.phase2 ? '' : `50% · ${nm}` };
    },

    panelHTML(side, unit, opts) {
      const o = opts || {};
      const hpPct = (unit.hp / unit.maxHp * 100).toFixed(1);
      const status = this.statusHTML(unit, !!o.compact);
      const blockOn = unit.block > 0 ? ' on' : '';
      const img = unit.portrait || (side === 'player' ? 'assets/knight.png' : 'assets/demon.png');
      const tier = side === 'enemy' && unit.tier ? `<span class="ptier">${unit.tier}</span>` : '';
      const intent = side === 'enemy' && o.intent ? this.intentSummary(unit, true) : '';
      const phase = side === 'enemy' ? this.phaseInfo(unit) : { marks: '', label: '' };
      const en = isEnUi();
      const isP = side === 'player';
      const armor = en ? 'Block' : '护甲';
      const badge = unit.tier === '首领' ? 'i-enrage' : unit.tier === '精英' ? 'i-swords' : 'i-skull';
      const crest = !isP && !o.intent && unit.tier ? `<span class="hud-tier" style="display:none" title="${unit.tier}" aria-label="${unit.tier}">${this.iconSVG(badge)}</span>` : '';
      const shield = isP || unit.block > 0 ? `<span class="hud-block${blockOn}" style="display:none" title="${armor} ${unit.block}">${this.iconSVG('i-shield')}<span>${armor}</span><b>${unit.block}</b></span>` : '';
      return `
        <div class="avatar"><img src="${img}" alt=""></div>
        ${crest}
        <div class="pinfo">
          <div class="pname" title="${unit.name}"><span class="pname-txt">${unit.name}${tier}</span>${isP && root.V25 && root.V25.titleChipHTML ? root.V25.titleChipHTML('inline') : ''}${o.compact ? `<span class="php">${unit.hp}/${unit.maxHp}</span>` : ''}${intent}</div>
          <div class="hpbar"><div class="hpghost" style="width:${hpPct}%"></div><div class="hpfill" style="width:${hpPct}%"></div><span class="hptxt">${unit.hp}/${unit.maxHp}</span>${phase.marks}</div>
          ${phase.label ? `<div class="pphase" data-short="${phase.short}" title="${phase.label}"><span>${phase.label}</span></div>` : ''}
          <div class="thinbar"></div>
          <div class="statusrow">${shield}${status}</div>
        </div>
        <div class="blockhex${blockOn}" title="${en ? 'Block' : '护甲'}"><span class="bnum">${unit.block}</span><em>${en ? 'Block' : '护甲'}</em></div>`;
    },

    /* v3.3.1：战场中央偏下的金色对峙标题（桌面横屏显示，概念图同款 灰烬行者 vs 狂乱骨犬） */
    renderVsTitle(S) {
      if (root.V33UI && root.V33UI.renderVsTitle) root.V33UI.renderVsTitle(S);
    },

    /** v2.0 R3 / v2.2：同步敌人立绘槽位（1–2 单排 / 3 展开 / 4–5 两排，主目标描边箭头） */
    syncEnemyActors(S) {
      const R = root.BattleRules;
      const list = (S && Array.isArray(S.enemies) && S.enemies.length) ? S.enemies : (S && S.enemy ? [S.enemy] : []);
      const stage = this.el.stage || document.getElementById('stage');
      const primary = this.el.enemyActor;
      if (!primary || !stage) return;
      const multi = list.length > 1;
      const dense = list.length >= 4;
      stage.classList.toggle('multi-enemy', multi);
      stage.classList.toggle('dense-enemies', dense);
      document.body.classList.toggle('multi-enemy', multi);
      const existing = {};
      stage.querySelectorAll('.actor.enemy.enemy-extra').forEach((el) => { if (el.dataset.uid) existing[el.dataset.uid] = el; });
      // [left%, scale, bottom%, height%, row]；4 敌 = 2 上 + 2 下，5 敌 = 3 上 + 2 下
      const layoutFor = (n) => {
        if (n <= 2) return [
          { l: 58, s: 0.86, b: 0, h: 96, row: 'front' },
          { l: 82, s: 0.78, b: 0, h: 96, row: 'front' }
        ];
        if (n === 3) return [
          { l: 51, s: 0.76, b: 0, h: 92, row: 'front' },
          { l: 69, s: 0.73, b: 0, h: 92, row: 'front' },
          { l: 87, s: 0.69, b: 0, h: 90, row: 'front' }
        ];
        if (n === 4) return [
          { l: 58, s: 0.53, b: 43, h: 56, row: 'top' },
          { l: 82, s: 0.53, b: 43, h: 56, row: 'top' },
          { l: 64, s: 0.62, b: 0, h: 64, row: 'front' },
          { l: 86, s: 0.62, b: 0, h: 64, row: 'front' }
        ];
        return [
          { l: 55, s: 0.52, b: 43, h: 54, row: 'top' },
          { l: 72, s: 0.52, b: 43, h: 54, row: 'top' },
          { l: 89, s: 0.52, b: 43, h: 54, row: 'top' },
          { l: 63, s: 0.60, b: 0, h: 63, row: 'front' },
          { l: 85, s: 0.60, b: 0, h: 63, row: 'front' }
        ];
      };
      const ensureArrow = (el) => {
        if (!el.querySelector('.target-arrow')) {
          const sp = document.createElement('span');
          sp.className = 'target-arrow';
          sp.setAttribute('aria-hidden', 'true');
          sp.textContent = '▼ 目标';
          el.insertBefore(sp, el.firstChild);
        }
      };
      const applyActor = (el, unit, idx) => {
        if (!el || !unit) return;
        ensureArrow(el);
        const uid = unit.uid || ('e' + idx);
        el.dataset.uid = uid;
        el.dataset.idx = String(idx);
        if (el.dataset.enemy !== unit.id) el.dataset.enemy = unit.id || '';
        el.classList.toggle('targeted', multi && uid === S.targetUid && unit.hp > 0);
        el.classList.toggle('dead', unit.hp <= 0);
        el.classList.toggle('is-minion', !!unit.isMinion);
        el.classList.toggle('tier-elite', unit.tier === '精英');
        el.classList.toggle('tier-boss', unit.tier === '首领');
        el.classList.remove('two-row-top', 'two-row-front');
        const img = el.querySelector('img');
        const portrait = unit.portrait || 'assets/demon.png';
        if (img && img.getAttribute('src') !== portrait) {
          img.setAttribute('src', portrait);
          img.alt = unit.name || '';
        }
        if (img) img.alt = unit.name || '';
        el.setAttribute('aria-label', `${unit.name}${unit.tier ? '（' + unit.tier + '）' : ''} ${unit.hp}/${unit.maxHp}${unit.hp <= 0 ? ' 已击败' : ''}${uid === S.targetUid && unit.hp > 0 ? ' · 当前目标' : ''}`);
        if (multi) {
          const lay = layoutFor(list.length)[Math.min(idx, 4)];
          el.style.setProperty('--slot-left', lay.l + '%');
          el.style.setProperty('--slot-scale', String(lay.s));
          el.style.setProperty('--slot-bottom', lay.b + '%');
          el.style.setProperty('--slot-height', lay.h + '%');
          el.style.zIndex = lay.row === 'top' ? String(3 + idx) : String(5 + idx);
          el.classList.add(lay.row === 'top' ? 'two-row-top' : 'two-row-front');
        } else {
          el.style.removeProperty('--slot-left');
          el.style.removeProperty('--slot-scale');
          el.style.removeProperty('--slot-bottom');
          el.style.removeProperty('--slot-height');
          el.style.zIndex = '';
        }
      };
      applyActor(primary, list[0], 0);
      for (let i = 1; i < list.length; i++) {
        const unit = list[i];
        const uid = unit.uid || ('e' + i);
        let el = existing[uid];
        if (!el) {
          el = document.createElement('div');
          el.className = 'actor enemy enemy-extra';
          el.innerHTML = '<span class="target-arrow" aria-hidden="true">▼ 目标</span><div class="actor-glow"></div><img alt=""><div class="intent enemy-intent" data-type="attack"><div class="label">敌方意图</div><div class="ring"><span class="ico"></span><i class="num">0</i></div><div class="mname"></div></div>';
          stage.appendChild(el);
        }
        delete existing[uid];
        applyActor(el, unit, i);
      }
      Object.keys(existing).forEach((uid) => { existing[uid].remove(); });
      if (typeof refreshAllyLinks === 'function') refreshAllyLinks();
    },

    syncEnemyActor(S) {
      this.syncEnemyActors(S);
    },

    /** 同步战斗舞台玩家立绘：随所选角色（烬誓骑士 / 灰烬法师 / 骸骨使徒）切换，修复此前始终显示骑士的问题 */
    syncPlayerActor(S) {
      const unit = S && S.player;
      const actor = document.getElementById('playerActor');
      if (!actor || !unit) return;
      const img = actor.querySelector('img');
      const portrait = unit.portrait || 'assets/knight.png';
      if (img) {
        if (img.getAttribute('src') !== portrait) img.setAttribute('src', portrait);
        if (unit.name && img.alt !== unit.name) img.alt = unit.name;
      }
      const charId = unit.charId || (unit.portrait ? String(unit.portrait).replace(/^assets\//, '').replace(/\.png$/i, '') : 'knight');
      if (actor.dataset.char !== charId) actor.dataset.char = charId;
    },

    renderPanels() {
      const ctx = this.ctx;
      const S = ctx.getState();
      const cfg = ctx.getConfig();
      const Sound = ctx.getSound();
      const el = this.el;
      const R = root.BattleRules;
      const list = (S && Array.isArray(S.enemies) && S.enemies.length) ? S.enemies : (S && S.enemy ? [S.enemy] : []);
      const multi = list.length > 1;
      const low = S.player.hp / S.player.maxHp <= cfg.lowHpRatio;
      this.syncPlayerActor(S);
      el.playerPanel.className = 'panel' + (low ? ' danger' : '');
      el.playerPanel.innerHTML = this.panelHTML('player', S.player);

      if (!multi) {
        el.enemyPanel.className = 'panel enemy-panel-single' + (S.enemy.hp / S.enemy.maxHp <= cfg.lowHpRatio ? ' danger' : '') + (S.enemy.phase2 ? ' enraged' : '');
        el.enemyPanel.innerHTML = this.panelHTML('enemy', S.enemy);
      } else {
        this.syncEnemyActors(S);
        const dense = list.length >= 4;
        let html = '<div class="enemy-panel-list' + (dense ? ' dense' : '') + '">';
        list.forEach((unit) => {
          const targeted = unit.uid === S.targetUid && unit.hp > 0;
          const cls = 'panel enemy-panel-item'
            + (unit.hp / unit.maxHp <= cfg.lowHpRatio ? ' danger' : '')
            + (unit.phase2 ? ' enraged' : '')
            + (targeted ? ' targeted' : '')
            + (unit.hp <= 0 ? ' dead' : '')
            + (unit.isMinion ? ' minion' : '')
            + (unit.tier === '精英' ? ' tier-elite' : '')
            + (unit.tier === '首领' ? ' tier-boss' : '');
          html += `<div class="${cls}" data-uid="${unit.uid}">${this.panelHTML('enemy', unit, { compact: dense, intent: true })}</div>`;
        });
        html += '</div>';
        el.enemyPanel.className = 'panel enemy-panel-wrap multi' + (dense ? ' dense' : '');
        el.enemyPanel.innerHTML = html;
      }
      // 面板用 innerHTML 重建，CSS transition 无法跨节点。只缓存 UI 动画起点，
      // 同一单位的重复重绘接续原时间线；数值和最终宽度始终来自当前状态。
      const seen = this._hpTween || (this._hpTween = new WeakMap());
      const motion = ctx.animOn() && typeof el.playerPanel.animate === 'function' &&
        document.body.matches('.v24-battle:not(.portrait):not(.v26-reduce-motion):not(.reduce-motion)') &&
        !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const now = performance.now();
      const duration = 260;
      const tween = (panel, unit) => {
        const pct = 100 * unit.hp / unit.maxHp;
        let track = seen.get(unit);
        if (!track || !motion || track.to !== pct) {
          // 连击时从上一帧的可见宽度继续，而不是突然跳到上次的终点。
          const progress = track ? Math.min(1, (now - track.at) / duration) : 1;
          const from = motion && track ? track.from + (track.to - track.from) * progress : pct;
          track = { from, to: pct, at: now };
          seen.set(unit, track);
        }
        const elapsed = now - track.at;
        if (track.from === pct || elapsed >= 620) return;
        const frames = [{ width: track.from + '%' }, { width: pct + '%' }];
        const opts = { duration, delay: -elapsed, easing: 'linear', fill: 'backwards' };
        if (elapsed < opts.duration) panel.querySelector('.hpfill').animate(frames, opts);
        if (track.from > pct) panel.querySelector('.hpghost').animate(frames, { ...opts, delay: 140 - elapsed, duration: 480 });
      };
      tween(el.playerPanel, S.player);
      if (multi) el.enemyPanel.querySelectorAll('.enemy-panel-item').forEach((panel, i) => tween(panel, list[i]));
      else tween(el.enemyPanel, S.enemy);
      this.syncEnemyActors(S);
      this.renderVsTitle(S);

      const lowEl = el.lowhp;
      if (low && !lowEl.classList.contains('on')) {
        // 低血红晕对齐 BGM 心跳：算出距下一次心跳（小节起点起每 2 拍一次）的时间，作为动画延迟
        let delay = 0;
        if (Sound.ctx && Sound._bgmTimer && Sound._bgmNext) {
          const barDur = (60 / Sound.bgmBpm) * 4;
          const hb = barDur / 2;
          const barStart = Sound._bgmNext - barDur;
          delay = (((barStart - Sound.ctx.currentTime) % hb) + hb) % hb;
        }
        lowEl.style.animationDelay = delay.toFixed(2) + 's';
      }
      lowEl.classList.toggle('on', low);
      Sound.setTension(low && !S.over);   // 低血量时 BGM 叠一层心跳
      Sound.setDuck(S.turn === 'enemy' && !S.over);   // v0.8 OPT-08：敌方回合压低 BGM
      const anyPhase2 = list.some((u) => u && u.hp > 0 && u.hp / u.maxHp <= 0.5);
      Sound.setPhase2(!S.over && anyPhase2);   // v0.8 OPT-08：敌人半血二阶段

      ctx.onPanelRerender();
    },

    renderPiles() {
      const S = this.ctx.getState();
      const el = this.el;
      el.drawCnt.textContent = S.drawPile.length;
      el.discardCnt.textContent = S.discardPile.length;
      if (el.drawPile) {
        el.drawPile.setAttribute('aria-label', `查看抽牌堆（${S.drawPile.length} 张）`);
        const discardEl = document.getElementById('discardPile');
        if (discardEl) discardEl.setAttribute('aria-label', `查看弃牌堆（${S.discardPile.length} 张）`);
      }
      const zero = S.energy <= 0;
      const ratio = S.maxEnergy > 0 ? Math.max(0, Math.min(1, S.energy / S.maxEnergy)) : 0;
      el.energyOrb.classList.toggle('zero', zero);
      // v3.3.1 BUG-16：把当前能量比例写入 CSS 变量，0/3 明显为空槽、1/3 与 2/3 逐级点亮
      el.energyOrb.style.setProperty('--e-fill', (ratio * 100).toFixed(1) + '%');
      el.energyOrb.querySelector('.val').textContent = `${S.energy}/${S.maxEnergy}`;
    },

    renderIntent() {
      const S = this.ctx.getState();
      const R = root.BattleRules;
      const list = (S && Array.isArray(S.enemies) && S.enemies.length) ? S.enemies : (S && S.enemy ? [S.enemy] : []);
      const multi = list.length > 1;
      const updateBadge = (badge, it, unit) => {
        if (!badge || !it) return;
        const ico = badge.querySelector('.ico');
        const num = badge.querySelector('.num');
        const mname = badge.querySelector('.mname');
        const ring = badge.querySelector('.ring');
        const desktopWide = document.body.classList.contains('v24-battle') && !document.body.classList.contains('portrait');
        const iconId = (it.type === 'attack' && desktopWide) ? 'i-claw' : (ICON[it.type] || (it.type === 'summon' ? 'i-flame' : 'i-swords'));
        if (ico) ico.innerHTML = this.iconSVG(iconId);
        const full = intentFull(it, S, unit);
        const hits0 = Math.max(1, it.hits || 1);
        badge.dataset.lethalLabel = document.body.classList.contains('lang-en') ? 'Lethal' : '致命';
        if (num) num.textContent = intentShort(it, S, unit);
        if (mname) mname.textContent = it.name || '';
        badge.dataset.type = it.type;
        const btTip = traitTip(unit);
        badge.dataset.intentTip = (it.name || '') + '：' + full + (it.type === 'attack' && hits0 > 1 ? '×' + hits0 : '') + (btTip ? '｜' + btTip : '');
        badge.setAttribute('title', badge.dataset.intentTip);
        badge.setAttribute('aria-label', badge.dataset.intentTip);
        const hits = Math.max(1, it.hits || 1);
        const effHp = S && S.player ? ((S.player.hp || 0) + (S.player.block || 0) + (S.player.emberShield || 0)) : 0;
        const lethal = it.type === 'attack' && S && S.player && (it.value * hits >= effHp);
        badge.classList.toggle('lethal', !!lethal);
        if (lethal) badge.dataset.lethal = '1'; else badge.removeAttribute('data-lethal');
        if (ring && !(this.ctx.animOn && !this.ctx.animOn())) {
          ring.style.animation = 'none';
          try {
            ring.animate(
              [{ transform: 'scale(.6)', opacity: 0 }, { transform: 'scale(1.08)', opacity: 1 }, { transform: 'scale(1)' }],
              { duration: 260, easing: 'ease-out' }
            );
          } catch (e) { /* 忽略 */ }
        }
      };
      if (!multi) {
        updateBadge(this.el.intentBadge, S.intent, list[0] || null);
        const bar = document.getElementById('multiIntentBar');
        if (bar) { bar.innerHTML = ''; bar.classList.remove('peek'); }
        return;
      }
      let barHTML = '';
      list.forEach((unit) => {
        const actor = document.querySelector(`#stage .actor.enemy[data-uid="${unit.uid}"]`);
        const badge = actor ? actor.querySelector('.intent') : null;
        updateBadge(badge, unit.intent, unit);
        if (unit && unit.hp > 0 && unit.intent) {
          const it = unit.intent;
          const val = intentFull(it, S, unit);
          const hits = Math.max(1, it.hits || 1);
          const effHp = S && S.player ? ((S.player.hp || 0) + (S.player.block || 0) + (S.player.emberShield || 0)) : 0;
          const lethal = it.type === 'attack' && S && S.player && (it.value * hits >= effHp);
          const mtTip = traitTip(unit);
          const tip = (it.name || '') + '：' + val + (it.type === 'attack' && hits > 1 ? '×' + hits : '') + (mtTip ? '｜' + mtTip : '');
          const lethalLabel = document.body.classList.contains('lang-en') ? 'Lethal' : '致命';
          barHTML += `<div class="mi-item${lethal ? ' lethal' : ''}" data-uid="${unit.uid}" data-type="${it.type}"${lethal ? ` data-lethal-label="${lethalLabel}"` : ''} data-intent-tip="${tip}" title="${tip}"><b>${unit.name}</b><span class="val">${val}${it.type === 'attack' && hits > 1 ? '×' + hits : ''}</span></div>`;
        }
      });
      const bar = document.getElementById('multiIntentBar');
      if (bar) {
        bar.innerHTML = barHTML;
        bar.classList.remove('peek');
        bar.querySelectorAll('.mi-item').forEach((item) => {
          const uid = item.dataset.uid;
          const on = () => {
            bar.classList.add('peek');
            bar.querySelectorAll('.mi-item').forEach((x) => x.classList.toggle('peek', x === item));
            document.querySelectorAll(`#stage .actor.enemy[data-uid="${uid}"], .enemy-panel-item[data-uid="${uid}"]`).forEach((x) => x.classList.add('intent-peek'));
          };
          const off = () => {
            bar.classList.remove('peek');
            item.classList.remove('peek');
            document.querySelectorAll('.intent-peek').forEach((x) => x.classList.remove('intent-peek'));
          };
          item.addEventListener('pointerenter', on);
          item.addEventListener('pointerleave', off);
        });
      }
    },

    renderButton() {
      const S = this.ctx.getState();
      const disabled = S.turn !== 'player' || S.over || !!S.endTurnPending;
      this.el.endTurn.disabled = disabled;
      this.el.endTurn.textContent = S.turn === 'enemy' ? '敌方回合' : S.endTurnPending ? '等待出牌结算' : '结束回合';
    },

    /* ---------------- 卡面描述（v0.9：由字段组合生成，兼容旧 11 张逐字文案） ---------------- */
    descHTML(card) {
      const en = document.body.classList.contains('lang-en');
      const v = this.ctx.previewDamage(card);
      const parts = [];
      if (en) {
        if (card.dmg) {
          const drainPct = card.drain === true ? 100 : Math.round((card.drain || 0) * 100);
          parts.push(`${card.aoe ? 'Deal' : 'Deal'} <b>${v}</b> damage${card.aoe ? ' to all enemies' : ''}${card.hits > 1 ? ' ×' + card.hits : ''}${card.drain ? (drainPct >= 100 ? ', heal equal HP' : `, heal ${drainPct}% of damage as HP`) : ''}.`);
          if (card.guardedBonus) parts.push(`If the target is guarded, deal +<b>${card.guardedBonus}</b> damage and ignore Guard reduction.`);
          if (card.sunder) parts.push(`First shatter up to <b>${card.sunder}</b> Block.`);
          if (card.slayGuard) {
            const sg = card.slayGuard;
            parts.push(`If this kills a Guard warden, gain <b>${sg.energy || 0}</b> Energy${sg.draw ? ` and draw <b>${sg.draw}</b> cards` : ''}.`);
          }
          if (card.swapAfter) parts.push(`If another enemy lives, switch target after attacking${card.multiDraw ? ` and draw <b>${card.multiDraw}</b> cards` : ''}.`);
        }
        if (card.block && card.thorns) parts.push(`Gain <b>${card.block}</b> Block. Gain <b>${card.thorns}</b> Thorns.`);
        else if (card.block) parts.push(`Gain <b>${card.block}</b> Block.`);
        else if (card.thorns) parts.push(`Gain <b>${card.thorns}</b> Thorns.`);
        if (card.strength && card.vuln) parts.push(`Gain <b>${card.strength}</b> Strength. Apply <b>${card.vuln}</b> Vulnerable.`);
        else {
          if (card.strength) parts.push(`Gain <b>${card.strength}</b> Strength.`);
          if (card.vuln) parts.push(`Apply <b>${card.vuln}</b> Vulnerable.`);
        }
        if (card.burn) parts.push(`Apply <b>${card.burn}</b> Burn.`);
        if (card.scorch) parts.push(`Apply <b>${card.scorch}</b> Scorch to ${card.aoe ? 'all enemies' : 'the target'} (max 5).`);
        if (card.scorchAll) parts.push(`Apply <b>${card.scorchAll}</b> Scorch to all enemies (max 5).`);
        if (card.weakAll) parts.push(`Apply <b>${card.weakAll}</b> Weak to all enemies.`);
        if (card.bonusIfShield) parts.push(`If you have Ember Shield, deal <b>${card.bonusIfShield}</b> extra damage.`);
        if (card.bonusIfTargetScorch) parts.push(`If the target has Scorch, deal <b>${card.bonusIfTargetScorch}</b> extra damage.`);
        if (card.pierceGuard) parts.push('Ignore Guard reduction.');
        if (card.emberShield) parts.push(`Gain <b>${card.emberShield}</b> Ember Shield.`);
        if (card.emberShieldIfAttackPlayed) parts.push(`If an Attack was played earlier this turn, gain <b>${card.emberShieldIfAttackPlayed}</b> Ember Shield.`);
        if (card.detonate) parts.push(`Detonate all Scorch on ${card.detonate.target === 'all' ? 'all enemies' : 'the target'}: ${card.detonate.perStack || 3} Ember damage and ${card.detonate.shieldPerStack == null ? 1 : card.detonate.shieldPerStack} Ember Shield per stack.`);
        if (card.killEmberShield || card.killDraw) parts.push(`If this kills the target, ${card.killEmberShield ? `gain <b>${card.killEmberShield}</b> Ember Shield` : ''}${card.killEmberShield && card.killDraw ? ' and ' : ''}${card.killDraw ? `draw <b>${card.killDraw}</b> cards` : ''}.`);
        if (card.drawIfAnyScorch) parts.push(`If any enemy has Scorch, draw <b>${card.drawIfAnyScorch}</b> cards.`);
        if (card.selfHpLoss) parts.push(`Lose <b>${card.selfHpLoss}</b> HP (cannot kill you).`);
        if (card.charge) parts.push(`Gain <b>${card.charge}</b> Charge (next Attack deals ×2 damage).`);
        if (card.energy) parts.push(`Gain <b>${card.energy}</b> Energy.`);
        if (card.draw) parts.push(`Draw <b>${card.draw}</b> cards.`);
        if (card.exhaust) parts.push('Exhaust.');
        return parts.join(' ');
      }
      if (card.dmg) {
        const drainPct = card.drain === true ? 100 : Math.round((card.drain || 0) * 100);
        parts.push(`${card.aoe ? '对所有敌人' : ''}造成 <b>${v}</b> 点伤害${card.hits > 1 ? ' ×' + card.hits : ''}${card.drain ? (drainPct >= 100 ? '，回复等量生命' : `，回复${drainPct}%伤害的生命`) : ''}。`);
        if (card.guardedBonus) parts.push(`若目标受「守护」保护，伤害 +<b>${card.guardedBonus}</b> 并无视守护减伤。`);
        if (card.sunder) parts.push(`先击碎目标最多 <b>${card.sunder}</b> 点护甲。`);
        if (card.slayGuard) {
          const sg = card.slayGuard;
          parts.push(`若击杀「守护」护卫，获得 <b>${sg.energy || 0}</b> 点能量${sg.draw ? `并抽 <b>${sg.draw}</b> 张牌` : ''}。`);
        }
        if (card.swapAfter) parts.push(`若还有其他存活敌人，攻击后切换目标${card.multiDraw ? `并抽 <b>${card.multiDraw}</b> 张牌` : ''}。`);
      }
      if (card.block && card.thorns) {
        parts.push(`获得 <b>${card.block}</b> 点护甲。获得 <b>${card.thorns}</b> 层荆棘。`);
      } else if (card.block) {
        parts.push(`获得 <b>${card.block}</b> 点护甲。`);
      } else if (card.thorns) {
        parts.push(`获得 <b>${card.thorns}</b> 层荆棘。`);
      }
      if (card.strength && card.vuln) {
        parts.push(`获得 <b>${card.strength}</b> 点力量。给予敌人 <b>${card.vuln}</b> 层易伤。`);
      } else {
        if (card.strength) parts.push(`获得 <b>${card.strength}</b> 点力量。`);
        if (card.vuln) parts.push(`给予敌人 <b>${card.vuln}</b> 层易伤。`);
      }
      if (card.burn) parts.push(`给予敌人 <b>${card.burn}</b> 层灼烧。`);
      if (card.scorch) parts.push(`对${card.aoe ? '所有敌人' : '目标'}施加 <b>${card.scorch}</b> 层灼痕（上限 5）。`);
      if (card.scorchAll) parts.push(`对所有敌人施加 <b>${card.scorchAll}</b> 层灼痕（上限 5）。`);
      if (card.weakAll) parts.push(`对所有敌人施加 <b>${card.weakAll}</b> 层虚弱。`);
      if (card.bonusIfShield) parts.push(`若你有余烬护盾，额外造成 <b>${card.bonusIfShield}</b> 点伤害。`);
      if (card.bonusIfTargetScorch) parts.push(`若目标有灼痕，额外造成 <b>${card.bonusIfTargetScorch}</b> 点伤害。`);
      if (card.pierceGuard) parts.push('无视守护减伤。');
      if (card.emberShield) parts.push(`获得 <b>${card.emberShield}</b> 点余烬护盾。`);
      if (card.emberShieldIfAttackPlayed) parts.push(`若本回合此前已打出攻击牌，获得 <b>${card.emberShieldIfAttackPlayed}</b> 点余烬护盾。`);
      if (card.detonate) parts.push(`引爆${card.detonate.target === 'all' ? '所有敌人' : '目标'}的全部灼痕：每层 ${card.detonate.perStack || 3} 点余烬伤害并获 ${card.detonate.shieldPerStack == null ? 1 : card.detonate.shieldPerStack} 点余烬护盾。`);
      if (card.killEmberShield || card.killDraw) parts.push(`若击杀目标，${card.killEmberShield ? `获得 <b>${card.killEmberShield}</b> 点余烬护盾` : ''}${card.killEmberShield && card.killDraw ? '并' : ''}${card.killDraw ? `抽 <b>${card.killDraw}</b> 张牌` : ''}。`);
      if (card.drawIfAnyScorch) parts.push(`若任一敌人有灼痕，抽 <b>${card.drawIfAnyScorch}</b> 张牌。`);
      if (card.selfHpLoss) parts.push(`失去 <b>${card.selfHpLoss}</b> 点生命（不致死）。`);
      if (card.charge) parts.push(`获得 <b>${card.charge}</b> 层蓄力（下一张攻击牌伤害 ×2）。`);
      if (card.energy) parts.push(`获得 <b>${card.energy}</b> 点能量。`);
      if (card.draw) parts.push(`抽 <b>${card.draw}</b> 张牌。`);
      if (card.exhaust) parts.push('消耗。');
      return parts.join('');
    },
    /* v2.0：卡牌稀有度（普通 / 罕见 / 稀有）→ data-rarity，用于卡框与宝石色 */
    rarityOf(id) {
      const R = root.BattleRules;
      return (R && R.rarityOf) ? R.rarityOf(id) : 'common';
    },

    cardInnerHTML(card, inst, framePrefix) {
      const en = document.body.classList.contains('lang-en');
      const bi = window.BattleI18n;
      const trOld = (s) => (en && bi && typeof bi.t === 'function' ? bi.t(s) : s);
      const cname = en ? (card.nameEn || trOld(card.name)) : card.name;
      const ctype = en ? (card.type === 'attack' ? 'Attack' : 'Skill') : (card.type === 'attack' ? '攻击' : '技能');
      const cflavor = en ? (card.flavorEn || trOld(card.flavor || '')) : (card.flavor || '');
      const ctag = en ? (card.tagEn || trOld(card.tag || '')) : (card.tag || '');
      const em = root.V33UI.cardEmblemFor(card);
      return `
        <div class="cost">${card.cost}</div>
        <div class="type"><span class="type-txt">${ctype}</span></div>
        <div class="name" title="${cname}">${cname}</div>
        <div class="art"><img src="assets/cards/${inst.id}.webp" alt="" draggable="false" onerror="this.parentElement.classList.add('noimg');this.remove()"><span>${card.glyph}</span></div>
        <div class="desc"><span class="desc-in">${styleCardKeywords(this.descHTML(card))}</span></div>
        <div class="flavor">${cflavor}</div>
        <div class="tag" data-keyword="${ctag}">${ctag}</div>
        <span class="card-zoom" role="button" tabindex="0" data-card-zoom="${inst.id}" aria-label="${en ? 'View large card: ' + cname : '查看卡牌大图：' + cname}" title="${en ? 'View large card' : '查看卡牌大图'}"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" style="width:11px;height:11px;display:block;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round"><circle cx="10.5" cy="10.5" r="5.6"></circle><path d="M14.8 14.8 L19.5 19.5"></path></svg></span>
        <div class="card-emblem ${em.cls}" aria-hidden="true"><svg viewBox="0 0 24 24"><use href="#${em.icon}"/></svg></div>
        ${framePrefix ? root.V33UI.CARD_FRAME_SVG.replace(/v33cf/g, framePrefix) : ''}`;
    },

    createCardEl(inst, x, y, width, rot, lift = 0, order = 0) {
      const ctx = this.ctx;
      const S = ctx.getState();
      const card = ctx.getCard ? ctx.getCard(inst) : ctx.getCards()[inst.id];
      const en = document.body.classList.contains('lang-en');
      const foes = (S && Array.isArray(S.enemies) && S.enemies.length) ? S.enemies : (S && S.enemy ? [S.enemy] : []);
      const noFoe = card.target === 'enemy' && foes.filter((u) => u && u.hp > 0).length === 0;
      const noEnergy = card.cost > S.energy;
      const reason = noFoe ? (en ? 'No valid target' : '目标无效') : (noEnergy ? (en ? 'Not enough energy' : '能量不足') : '');
      const el = document.createElement('div');
      el.className = 'card ' + (card.type === 'attack' ? 'atk' : 'skill') + (noEnergy ? ' no-energy' : '') + (noFoe ? ' invalid-target' : '') + (width < 165 ? ' compact' : '') + (inst.upgraded ? ' upgraded' : '');
      if (inst.uid === ctx.getSelectedUid()) el.classList.add('selected');
      el.style.fontSize = (width / 10) + 'px';
      el.style.left = x + 'px';
      el.style.top = y + 'px';
      el.style.zIndex = 10 + order;
      el.style.setProperty('--rot', rot.toFixed(2) + 'deg');
      el.style.setProperty('--lift', lift.toFixed(1) + 'px');
      el.style.setProperty('--hue', card.hue);
      el.dataset.rarity = this.rarityOf(inst.id);
      el.dataset.cardId = inst.id;
      el.dataset.uid = inst.uid;
      el.setAttribute('role', 'button');
      el.tabIndex = 0;
      el.setAttribute('aria-label', (en ? (card.nameEn || card.name) : card.name) + '，' + (en ? 'Cost ' : '费用') + card.cost + (reason ? '，' + reason : ''));
      if (reason) { el.dataset.reason = reason; el.title = reason; }
      // 每张横屏手牌独立的渐变引用，避免旧牌飞出时仍引用已移除的 SVG。竖屏与图鉴等原本不显示此框。
      const framed = !document.body.classList.contains('portrait');
      const framePrefix = framed ? 'handFrame' + (this._frameSeq = (this._frameSeq || 0) + 1) : '';
      el.innerHTML = this.cardInnerHTML(card, inst, framePrefix) + (reason ? `<div class="card-reason">${reason}</div>` : '');
      ctx.attachPointer(el, inst);
      return el;
    },

    renderHand() {
      const ctx = this.ctx;
      const S = ctx.getState();
      const handArea = this.el.handArea;
      handArea.innerHTML = '';
      const n = S.hand.length;
      if (!n) { ctx.clearFlyIn(); return; }
      const portrait = document.body.classList.contains('portrait');
      let flyIndex = 0;

      /* 横屏手牌：屏幕坐标算扇形，只在落位时换算本地 zoom。左右预留牌堆及回合操作区。 */
      const placeDesktop = (items) => {
        const k = items.length;
        if (!k) return;
        const z = parseFloat(document.body.style.zoom) || 1;
        const vw = document.documentElement.clientWidth || window.innerWidth;
        const rowHLocal = Math.round((window.innerHeight || 900) * 0.44 / z);
        handArea.style.height = rowHLocal + 'px';
        const hr = handArea.getBoundingClientRect();
        const vh = hr.bottom || window.innerHeight;
        const aspect = 350 / 240;
        const maxRot = Math.min(6, (k - 1) * 3);
        const edge = maxRot * Math.PI / 180;
        const stride = 0.85;
        // 旋转外接框、费用币与悬停放大都计入左右留白，不能靠截断外侧卡牌中心限位。
        const span = Math.max(1.08, Math.cos(edge) + aspect * Math.sin(edge)) + 0.05 + stride * (k - 1);
        const cardW = Math.min(vh * 0.357 / aspect, vw * 0.69 / span);
        const cardH = cardW * aspect;
        const step = cardW * stride;
        const arcLift = cardH * 0.12;
        const cwLocal = cardW / z;
        const chLocal = cardH / z;
        items.forEach((inst, i) => {
          const norm = k > 1 ? (i / (k - 1)) * 2 - 1 : 0;
          const rot = norm * maxRot;
          const rad = Math.abs(rot) * Math.PI / 180;
          const halfSpanY = (cardW / 2) * Math.sin(rad) + (cardH / 2) * Math.cos(rad);
          const botLimit = vh * 0.989 - (1 - norm * norm) * arcLift;
          const centerScreenY = botLimit - halfSpanY;
          const cx = vw / 2 + (i - (k - 1) / 2) * step;
          const topInHand = (centerScreenY - cardH / 2 - hr.top) / z;
          const leftInHand = (cx - cardW / 2 - hr.left) / z;
          const el = this.createCardEl(inst, leftInHand, topInHand, cwLocal, rot, 0, i);
          el.style.width = cwLocal + 'px';
          el.style.height = chLocal + 'px';
          el.style.setProperty('--hand-width', cwLocal + 'px');
          // 侧牌上浮时避开角色脚底，中央留白允许更大抬升。费用、卡名始终保持朝上。
          const clearY = vh * (Math.abs(cx / vw - 0.5) < 0.12 ? 0.53 : 0.58);
          const rise = Math.max(0, Math.min(cardH * 0.085, centerScreenY - cardH * 0.54 - clearY));
          el.style.setProperty('--hand-rise', (-rise / z) + 'px');
          const name = el.querySelector('.name').textContent;
          const units = Array.from(name).reduce((sum, c) => sum + (c.charCodeAt(0) > 255 ? 1 : 0.59), 0);
          el.style.setProperty('--name-limit', (cwLocal * 0.78 / Math.max(1, units)) + 'px');
          el.classList.toggle('hand-long', el.querySelector('.desc-in').textContent.length > (isEnUi() ? 54 : 23));
          el.style.setProperty('--shade', (1 - Math.abs(norm) * 0.04).toFixed(3));
          handArea.appendChild(el);

          const flyDur = (typeof V24 !== 'undefined' && V24.timeScale) ? V24.timeScale(300) : 300;
          if (ctx.isFlyIn(inst.uid) && (!ctx.animOn || ctx.animOn()) && flyDur > 0) {
            const dr = this.el.drawPile.getBoundingClientRect();
            const cr = el.getBoundingClientRect();
            const rotStr = el.style.getPropertyValue('--rot') || '0deg';
            const dx = (dr.left + dr.width / 2 - (cr.left + cr.width / 2)) / z;
            const dy = (dr.top + dr.height / 2 - (cr.top + cr.height / 2)) / z;
            el.animate([
              { transform: `translate(${dx}px, ${dy}px) scale(.32) rotate(${rotStr})`, opacity: 0 },
              { transform: `translate(0, 0) rotate(${rotStr})`, opacity: 1 }
            ], {
              duration: flyDur,
              delay: flyIndex * (typeof V24 !== 'undefined' && V24.timeScale ? V24.timeScale(45) : 45),
              easing: 'cubic-bezier(.2,.85,.3,1)',
              fill: 'backwards'
            });
            flyIndex++;
          }
        });
      };

      if (!portrait) {
        placeDesktop(S.hand);
        ctx.clearFlyIn();
        return;
      }
      const W = handArea.clientWidth;
      const H = handArea.clientHeight;
      handArea.style.height = '';

      const place = (items, topY, rowH) => {
        const k = items.length;
        if (!k) return;
        const tight = S.hand.length > 5;
        const byWidth = (W * 0.86) / (1 + 0.72 * (k - 1));
        const byHeight = rowH * (tight ? 0.68 : 0.58);
        const cardW = Math.min(Math.max(Math.min(byWidth, byHeight), 30), 240);
        const cardH = cardW * 1.5;
        const edge = 46;
        const step = k > 1 ? Math.min(cardW * 0.84, (W - cardW - edge) / (k - 1)) : 0;
        const total = cardW + step * (k - 1);
        const startX = (W - total) / 2;
        const maxRot = Math.min(6.5, 30 / k);
        const arc = cardW * 0.04;
        const baseY = topY + Math.max(0, (rowH - cardH)) - arc;
        items.forEach((inst, i) => {
          const t = k > 1 ? i - (k - 1) / 2 : 0;
          const norm = k > 1 ? t / ((k - 1) / 2) : 0;
          const rot = norm * maxRot;
          const lift = norm * norm * arc;
          const el = this.createCardEl(inst, startX + step * i, baseY, cardW, rot, lift, i);
          el.style.setProperty('--shade', (1 - Math.abs(norm) * 0.13).toFixed(3));
          handArea.appendChild(el);
        });
      };

      if (n <= 5) {
        place(S.hand, 0, H);
      } else {
        const rowH = H / 2 - 2;
        place(S.hand.slice(0, 5), 0, rowH);
        place(S.hand.slice(5), rowH + 4, rowH);
      }
      ctx.clearFlyIn();
    },

    /* ---------------- Run HUD（v1.3：第 N/7 层 · 金币 · 药水 · 遗物 · 牌组数） ---------------- */
    renderRunHud() {
      const el = this.el.runHud;
      if (!el) return;
      const ctx = this.ctx;
      const S = ctx.getState();
      const Run = ctx.getRun();
      // v2.5：试炼局专属 HUD
      if (Run && Run.trial && Run.trial.id) {
        const enT = document.body.classList.contains('lang-en');
        const foeT = S && S.enemy ? S.enemy.name : '';
        el.innerHTML = `<span class="run-trial-tag">${enT ? 'TRIAL' : '试炼'}</span>` +
          `<span class="run-trial-name">${enT ? (Run.trial.nameEn || Run.trial.name) : Run.trial.name}</span>` +
          `<span class="run-trial-step">${enT ? `Battle ${Run.trial.index + 1}/${Run.trial.battleCount}` : `第 <b>${Run.trial.index + 1}</b>/${Run.trial.battleCount} 战`}</span>` +
          `<span class="run-trial-foe">${foeT}</span>` +
          `<span class="run-turn">${enT ? 'Turn ' + S.stats.turns : '第 ' + S.stats.turns + ' 回合'}</span>` +
          `<button type="button" class="run-deck" id="runDeckBtn" title="${enT ? 'View Deck (D)' : '查看牌组（D）'}">${enT ? 'Deck' : '牌组'} ${Run.deck ? Run.deck.length : 0}</button>`;
        return;
      }
      const curEnemy = (S && S.enemy) ? S.enemy : null;
      el.innerHTML = root.V33UI.buildRunHudHTML(S, Run, {
        curEnemy: curEnemy,
        getPotion: ctx.getPotion, getPotionSlots: ctx.getPotionSlots, getRelic: ctx.getRelic
      });
    },

    /* ---------------- v2.1 抽牌堆 / 弃牌堆只读查看（排序：费用 → 类型 → 名称，不改动实际牌堆顺序） ---------------- */
    renderPileView(kind, pile) {
      const ctx = this.ctx;
      const CARDS = ctx.getCards();
      const getCard = (inst) => (ctx.getCard ? ctx.getCard(inst) : CARDS[inst.id]);
      const grid = document.getElementById('pileGrid');
      const titleEl = document.getElementById('pileTitle');
      const countEl = document.getElementById('pileCount');
      const subEl = document.getElementById('pileSub');
      if (!grid) return;
      const en = document.body.classList.contains('lang-en');
      const list0 = Array.isArray(pile) ? pile.slice() : [];
      const atk = list0.filter(c => CARDS[c.id] && CARDS[c.id].type === 'attack').length;
      if (titleEl) titleEl.textContent = kind === 'discard' ? (en ? 'Discard Pile' : '弃牌堆') : (en ? 'Draw Pile' : '抽牌堆');
      if (countEl) countEl.textContent = en
        ? `${list0.length} cards · Attack ${atk} / Skill ${list0.length - atk}`
        : `共 ${list0.length} 张 · 攻击 ${atk} / 技能 ${list0.length - atk}`;
      if (subEl) subEl.textContent = en
        ? (kind === 'discard' ? 'Read-only view · sorted by Cost → Type → Name' : 'Read-only view · order below is sorted only, actual draw order is not revealed')
        : (kind === 'discard' ? '只读查看 · 按 费用 → 类型 → 名称 排序' : '只读查看 · 仅按 费用 → 类型 → 名称 排序，不透露实际抽牌顺序');
      const list = list0.sort((a, b) => {
        const ca = getCard(a), cb = getCard(b);
        if (!ca || !cb) return 0;
        if (ca.cost !== cb.cost) return ca.cost - cb.cost;
        if (ca.type !== cb.type) return ca.type === 'attack' ? -1 : 1;
        return ca.name.localeCompare(cb.name, 'zh');
      });
      grid.innerHTML = '';
      list.forEach((inst) => {
        const card = getCard(inst);
        if (!card) return;
        const el = document.createElement('div');
        el.className = 'card deck-card ' + (card.type === 'attack' ? 'atk' : 'skill') + (inst.upgraded ? ' upgraded' : '');
        el.dataset.cardId = inst.id;
        el.dataset.uid = inst.uid;
        el.dataset.rarity = this.rarityOf(inst.id);
        el.style.setProperty('--hue', card.hue);
        el.innerHTML = this.cardInnerHTML(card, { id: inst.id });
        grid.appendChild(el);
      });
    },

    /* ---------------- 牌组一览（v1.0 P2-4；v3.2 Q5 搜索 / 筛选 / 排序 / 详情栏，只读不编辑） ---------------- */
    renderDeckView(deck) {
      const ctx = this.ctx;
      const CARDS = ctx.getCards();
      const getCard = (inst) => (ctx.getCard ? ctx.getCard(inst) : CARDS[inst.id]);
      const en = !!(document.body && document.body.classList.contains('lang-en'));
      const countEl = document.getElementById('deckCount');
      const grid = document.getElementById('deckGrid');
      if (!grid) return;
      const src = Array.isArray(deck) ? deck : [];
      const atk = src.filter(c => CARDS[c.id] && CARDS[c.id].type === 'attack').length;
      const upN = src.filter(c => c.upgraded).length;
      if (countEl) countEl.textContent = en
        ? `Total ${src.length} · Attack ${atk} / Skill ${src.length - atk}` + (upN ? ` · Upgraded ${upN}` : '')
        : `共 ${src.length} 张 · 攻击 ${atk} / 技能 ${src.length - atk}` + (upN ? ` · 已升级 ${upN}` : '');
      const search = document.getElementById('v32DeckSearch');
      const filters = document.getElementById('v32DeckFilters');
      const sortSel = document.getElementById('v32DeckSort');
      const resultEl = document.getElementById('v32DeckResult');
      const detail = document.getElementById('v32DeckDetail');
      if (search) { search.placeholder = en ? 'Search name or effect…' : '搜索牌名或效果关键词…'; search.setAttribute('aria-label', en ? 'Search deck' : '搜索牌组'); }
      if (filters) {
        filters.setAttribute('aria-label', en ? 'Filter deck' : '筛选牌组');
        const labels = { all: ['All', '全部'], attack: ['Attacks', '攻击'], skill: ['Skills', '技能'], upgraded: ['Upgraded', '已升级'] };
        filters.querySelectorAll('[data-deck-filter]').forEach((b) => { const l = labels[b.dataset.deckFilter] || labels.all; b.textContent = en ? l[0] : l[1]; });
      }
      if (sortSel) {
        sortSel.setAttribute('aria-label', en ? 'Sort deck' : '牌组排序');
        const opts = { cost: ['By Cost', '按费用'], type: ['By Type', '按类型'], name: ['By Name', '按名称'] };
        sortSel.querySelectorAll('option').forEach((o) => { const l = opts[o.value] || opts.cost; o.textContent = en ? l[0] : l[1]; });
      }
      const plainDesc = (card) => String(this.descHTML(card) || card.desc || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
      const txt = (el, cls, s) => { const n = document.createElement('span'); if (cls) n.className = cls; n.textContent = s; el.appendChild(n); return n; };
      let chosenUid = null;
      let state = { filter: 'all', q: '', sort: (sortSel && sortSel.value) || 'cost' };

      const showDetail = (inst, card) => {
        if (!detail) return;
        detail.innerHTML = '';
        if (!inst || !card) {
          const emp = document.createElement('p'); emp.className = 'v32-deck-detail-empty';
          emp.textContent = en ? 'No matching cards. Clear the search or pick another filter.' : '没有符合条件的牌，试试清空搜索或切换筛选。';
          detail.appendChild(emp);
          return;
        }
        const rar = this.rarityOf(inst.id);
        const type = card.type === 'attack' ? (en ? 'Attack' : '攻击') : (en ? 'Skill' : '技能');
        const kick = document.createElement('p'); kick.className = 'v32-deck-detail-kicker';
        kick.textContent = (en ? `${card.cost} Cost · ${type}` : `${card.cost} 费 · ${type}`) + ' · ' + this.rarityLabel(rar) + (inst.upgraded ? (en ? ' · Upgraded' : ' · 已升级') : '');
        detail.appendChild(kick);
        const h = document.createElement('h3'); h.className = 'v32-deck-detail-name';
        h.textContent = (en ? (card.nameEn || card.name) : card.name) + (inst.upgraded ? '+' : '');
        detail.appendChild(h);
        const p = document.createElement('p'); p.className = 'v32-deck-detail-desc';
        p.textContent = plainDesc(card);
        detail.appendChild(p);
        const flavor = en ? (card.flavorEn || card.flavor) : card.flavor;
        if (flavor) { const f = document.createElement('p'); f.className = 'v32-deck-detail-flavor'; f.textContent = flavor; detail.appendChild(f); }
        const same = src.filter((x) => x.id === inst.id).length;
        const sameUp = src.filter((x) => x.id === inst.id && x.upgraded).length;
        const meta = document.createElement('p'); meta.className = 'v32-deck-detail-meta';
        meta.textContent = en
          ? `In deck ×${same}` + (sameUp ? ` (upgraded ×${sameUp})` : '') + ' · Read-only preview; no card is changed.'
          : `牌组中同名 ×${same}` + (sameUp ? `（其中已升级 ×${sameUp}）` : '') + ' · 仅查看，不会修改卡牌。';
        detail.appendChild(meta);
      };

      const draw = () => {
        if (filters) filters.querySelectorAll('[data-deck-filter]').forEach((b) => {
          const on = b.dataset.deckFilter === state.filter;
          b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        const q = String(state.q || '').trim().toLowerCase();
        let list = src.filter((inst) => {
          const c = getCard(inst);
          if (!c) return false;
          if (state.filter === 'attack' && c.type !== 'attack') return false;
          if (state.filter === 'skill' && c.type !== 'skill') return false;
          if (state.filter === 'upgraded' && !inst.upgraded) return false;
          if (!q) return true;
          const hay = [c.name, c.nameEn, c.desc, c.descEn, c.flavor, c.flavorEn, c.type === 'attack' ? '攻击 attack' : '技能 skill', inst.upgraded ? '已升级 upgraded +' : ''].join(' ').toLowerCase();
          return hay.indexOf(q) >= 0;
        });
        const byName = (a, b) => {
          const na = en ? (a.nameEn || a.name) : a.name, nb = en ? (b.nameEn || b.name) : b.name;
          return String(na).localeCompare(String(nb), en ? 'en' : 'zh');
        };
        list = list.slice().sort((a, b) => {
          const ca = getCard(a), cb = getCard(b);
          if (!ca || !cb) return 0;
          if (state.sort === 'name') return byName(ca, cb);
          if (state.sort === 'type') {
            if (ca.type !== cb.type) return ca.type === 'attack' ? -1 : 1;
            if (ca.cost !== cb.cost) return ca.cost - cb.cost;
            return byName(ca, cb);
          }
          if (ca.cost !== cb.cost) return ca.cost - cb.cost;
          if (ca.type !== cb.type) return ca.type === 'attack' ? -1 : 1;
          return byName(ca, cb);
        });
        if (resultEl) resultEl.textContent = en ? `Showing ${list.length} / ${src.length}` : `显示 ${list.length} / ${src.length} 张`;
        grid.innerHTML = '';
        if (!list.length) {
          const emp = document.createElement('div'); emp.className = 'v32-deck-empty';
          emp.textContent = en ? 'No cards match the current search or filter.' : '没有符合条件的牌，试试清空搜索或切换筛选。';
          grid.appendChild(emp);
          chosenUid = null;
          showDetail(null, null);
          return;
        }
        if (!list.some((x) => x.uid === chosenUid)) chosenUid = list[0].uid;
        list.forEach((inst) => {
          const card = getCard(inst);
          const rar = this.rarityOf(inst.id);
          const el = document.createElement('div');
          el.className = 'card deck-card v32-deck-card ' + (card.type === 'attack' ? 'atk' : 'skill') + (inst.upgraded ? ' upgraded' : '') + (inst.uid === chosenUid ? ' v32-deck-on' : '');
          el.dataset.cardId = inst.id;
          el.dataset.uid = inst.uid;
          el.dataset.rarity = rar;
          el.style.setProperty('--hue', card.hue);
          el.innerHTML = this.cardInnerHTML(card, { id: inst.id }) + `<span class="rarity-chip">${this.rarityLabel(rar)}</span>` + (inst.upgraded ? '<span class="v32-deck-up" aria-hidden="true">+</span>' : '');
          el.tabIndex = 0;
          el.setAttribute('role', 'button');
          el.setAttribute('aria-pressed', inst.uid === chosenUid ? 'true' : 'false');
          el.setAttribute('aria-label', (en ? (card.nameEn || card.name) : card.name) + (inst.upgraded ? '+' : '') + ' · ' + plainDesc(card));
          const choose = () => {
            chosenUid = inst.uid;
            grid.querySelectorAll('.v32-deck-card').forEach((x) => {
              const on = x.dataset.uid === chosenUid;
              x.classList.toggle('v32-deck-on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false');
            });
            showDetail(inst, card);
          };
          el.addEventListener('click', choose);
          el.addEventListener('keydown', (ev) => {
            if (ev.key === 'Enter' || ev.key === ' ' || ev.code === 'Enter' || ev.code === 'Space') { ev.preventDefault(); ev.stopPropagation(); choose(); }
          });
          grid.appendChild(el);
        });
        const cur = list.filter((x) => x.uid === chosenUid)[0] || list[0];
        showDetail(cur, getCard(cur));
      };

      if (search) { search.value = state.q; search.oninput = () => { state.q = search.value || ''; draw(); }; }
      if (filters) filters.onclick = (ev) => {
        const b = ev.target && ev.target.closest ? ev.target.closest('[data-deck-filter]') : null;
        if (!b) return;
        state.filter = b.dataset.deckFilter || 'all';
        draw();
      };
      if (sortSel) sortSel.onchange = () => { state.sort = sortSel.value || 'cost'; draw(); };
      draw();
    },

    /* ---------------- 战后三选一奖励（v0.9 P2-3；v1.1 追加精英遗物提示；v3.2 两步确认 + 稀有度徽标） ---------------- */
    rarityLabel(rarity) {
      const en = document.body.classList.contains('lang-en');
      if (rarity === 'rare') return en ? 'Rare' : '稀有';
      if (rarity === 'uncommon') return en ? 'Uncommon' : '罕见';
      return en ? 'Common' : '普通';
    },

    renderReward(options, meta, onPick) {
      const ctx = this.ctx;
      const CARDS = ctx.getCards();
      const en = document.body.classList.contains('lang-en');
      const healLine = meta.noRest
        ? `血契圣杯：战斗胜利后不再休整回复生命（${meta.hp}/${meta.maxHp}）`
        : (meta.healed > 0
          ? `休整回复 +${meta.healed} 生命（${meta.hp}/${meta.maxHp}）`
          : `生命已满（${meta.hp}/${meta.maxHp}）`);
      this.el.rewardSub.innerHTML = `选择一张卡牌加入牌组 <span class="reward-heal">${healLine}</span>`;
      const extra = this.el.rewardExtra;
      if (extra) {
        const parts = [];
        if (meta.relic) {
          const r = meta.relic;
          parts.push(`<span class="reward-relic"><span class="relic-glyph"><img class="item-art" src="assets/relics/${r.id}.jpg" alt=""><span class="sr-only">${r.glyph}</span></span>${r.boss ? '首领遗物' : '精英掉落遗物'} <b>${r.name}</b><span class="rr-desc">${r.desc}</span></span>`);
        }
        if (meta.potion) {
          const p = meta.potion;
          parts.push(`<span class="reward-relic reward-potion"><span class="relic-glyph"><img class="item-art" src="assets/potions/${p.id}.jpg" alt=""><span class="sr-only">${p.glyph}</span></span>获得药水 <b>${p.name}</b><span class="rr-desc">${p.desc}</span></span>`);
        }
        if (meta.actClear) {
          parts.push(`<span class="reward-relic reward-actclear"><span class="relic-glyph">✦</span>幕间晋升 <b>${meta.nextAct || '下一幕'}</b><span class="rr-desc">首领已击败，幕间休整额外回复 ${meta.actClearBonus || 0} 生命（最大生命 20%），领奖后进入下一幕</span></span>`);
        }
        extra.innerHTML = parts.join('');
      }
      const box = this.el.rewardCards;
      box.innerHTML = '';
      const confirmBtn = document.getElementById('rewardConfirm');
      const confirmOn = !(typeof confirmRewardOn !== 'undefined' && confirmRewardOn === false);
      const sub = this.el.rewardSub;
      if (sub) sub.innerHTML += confirmOn ? '' : (en ? ' <span class="reward-direct">Two-step confirmation is off: click a card to add it directly.</span>' : ' <span class="reward-direct">已关闭二次确认：点击卡牌直接加入牌组。</span>');
      const cards = [];
      let selected = -1;
      const baseLabel = (card) => (en ? (card.nameEn || card.name) : card.name) + '，' +
        (en ? (card.type === 'attack' ? 'Attack' : 'Skill') : (card.type === 'attack' ? '攻击' : '技能')) +
        '，' + (en ? 'Cost ' : '费用') + card.cost + '。' + String(this.descHTML(card)).replace(/<[^>]*>/g, '');
      const sync = () => {
        cards.forEach((el, idx) => {
          const on = idx === selected;
          const card = CARDS[options[idx]];
          el.classList.toggle('v32-selected', on);
          el.setAttribute('aria-pressed', on ? 'true' : 'false');
          el.setAttribute('aria-label', baseLabel(card) + (confirmOn
            ? (on
              ? (en ? '（Selected — press Enter or Confirm to add）' : '（已选中：再按 Enter 或点击「确认加入」）')
              : (en ? '（Select reward）' : '（选择此奖励）'))
            : (en ? '（Click to add to deck）' : '（点击直接加入牌组）')));
        });
        if (confirmBtn) {
          confirmBtn.hidden = !confirmOn;
          confirmBtn.disabled = !confirmOn || selected < 0;
          const picked = selected >= 0 ? CARDS[options[selected]] : null;
          confirmBtn.textContent = picked
            ? (en ? 'Add: ' + (picked.nameEn || picked.name) : '确认加入：' + picked.name)
            : (en ? 'Confirm (pick a card first)' : '确认加入牌组（请先选一张）');
          confirmBtn.onclick = () => { if (confirmOn && selected >= 0 && onPick) onPick(selected); };
        }
      };
      options.forEach((id, i) => {
        const card = CARDS[id];
        const rarity = this.rarityOf(id);
        const el = document.createElement('div');
        el.className = 'card reward-pick ' + (card.type === 'attack' ? 'atk' : 'skill');
        el.dataset.cardId = id;
        el.dataset.rarity = rarity;
        el.style.setProperty('--hue', card.hue);
        el.style.animationDelay = (i * 90) + 'ms';
        el.innerHTML = this.cardInnerHTML(card, { id: id }) +
          `<span class="rarity-chip">${this.rarityLabel(rarity)}</span>` +
          `<span class="pick-mark" aria-hidden="true">${en ? '✓ Selected' : '✓ 已选'}</span>`;
        el.setAttribute('role', 'button');
        el.setAttribute('aria-pressed', 'false');
        el.tabIndex = 0;
        el.setAttribute('aria-label', baseLabel(card) + (confirmOn ? (en ? '（Select reward）' : '（选择此奖励）') : (en ? '（Click to add to deck）' : '（点击直接加入牌组）')));
        el.addEventListener('click', () => {
          if (!confirmOn) { if (onPick) onPick(i); return; }
          if (selected === i) { if (onPick) onPick(i); return; }
          selected = i; sync();
        });
        el.addEventListener('keydown', (ev) => {
          if (ev.code === 'Enter' || ev.code === 'Space' || ev.key === 'Enter' || ev.key === ' ') {
            ev.preventDefault(); ev.stopPropagation();
            if (!confirmOn) { if (onPick) onPick(i); return; }
            if (selected === i) { if (onPick) onPick(i); return; }
            selected = i; sync();
          }
        });
        cards.push(el);
        box.appendChild(el);
      });
      /* v3.2 键盘 1/2/3 选中、Enter 确认、S 跳过 → 由 v32-ui.js 委托读取这两个钩子 */
      box._v32Select = (i) => { if (confirmOn && i >= 0 && i < options.length && selected !== i) { selected = i; sync(); } };
      box._v32Direct = confirmOn ? null : (i) => { if (!confirmOn && i >= 0 && i < options.length && onPick) onPick(i); };
      box._v32Confirm = () => { if (confirmOn && selected >= 0 && onPick) onPick(selected); };
      sync();
      this.el.reward.classList.add('show');
    },

    hideReward() {
      this.el.reward.classList.remove('show');
      this.el.rewardCards.innerHTML = '';
      if (this.el.rewardExtra) this.el.rewardExtra.innerHTML = '';
      const confirmBtn = document.getElementById('rewardConfirm');
      if (confirmBtn) { confirmBtn.hidden = true; confirmBtn.disabled = true; confirmBtn.onclick = null; confirmBtn.textContent = '确认加入牌组'; }
    },

    /* ---------------- 岔路选择（v1.1 P2-6）：奖励结算后 → 商店 / 篝火 ---------------- */
    renderRoute(run) {
      const gold = document.getElementById('routeGold');
      if (gold) gold.textContent = `· 当前金币 ${run.gold || 0}`;
    },

    /* ---------------- 商店（v1.1 P2-6）：3 张卡 + 1 件遗物 + 删牌服务 ---------------- */
    renderShop(shop, run) {
      const ctx = this.ctx;
      const CARDS = ctx.getCards();
      const gold = run.gold || 0;
      const en = document.body.classList.contains('lang-en');
      const goldEl = document.getElementById('shopGold');
      if (goldEl) goldEl.innerHTML = `◆ 金币 <b>${gold}</b>`;
      const box = document.getElementById('shopCards');
      const buyLabel = (price, sold, armed) => sold
        ? (en ? 'Sold' : '已售出')
        : (gold < price
          ? (en ? `Not enough gold · Need ${price - gold} more` : `金币不足 · 还差 ${price - gold}`)
          : (armed ? (en ? `Click again · ${price} Gold` : `再次点击确认 · ${price} 金`) : (en ? `Buy · ${price} Gold` : `购买 · ${price} 金`)));
      const armKey = (typeof shopArm !== 'undefined' && shopArm) ? shopArm : '';
      if (box) {
        box.innerHTML = '';
        shop.cards.forEach((o, i) => {
          const card = CARDS[o.id];
          if (!card) return;
          const armed = armKey === ('card:' + i) && !o.sold && gold >= o.price;
          const wrap = document.createElement('div');
          wrap.className = 'shop-offer' + (o.sold ? ' sold' : '') + (armed ? ' v32-armed' : '');
          wrap.dataset.price = o.price;
          const rarity = this.rarityOf(o.id);
          wrap.innerHTML = `<div class="card shop-card ${card.type === 'attack' ? 'atk' : 'skill'}" data-card-id="${o.id}" data-rarity="${rarity}" style="--hue:${card.hue}">${this.cardInnerHTML(card, { id: o.id })}<span class="rarity-chip">${this.rarityLabel(rarity)}</span></div>` +
            `<button type="button" class="shop-buy${(!o.sold && gold < o.price) ? ' poor' : ''}${armed ? ' v32-armed' : ''}" data-kind="card" data-idx="${i}" ${o.sold ? 'disabled' : ''} aria-pressed="${armed ? 'true' : 'false'}">${buyLabel(o.price, o.sold, armed)}</button>`;
          box.appendChild(wrap);
        });
      }
      const relicBox = document.getElementById('shopRelic');
      if (relicBox) {
        if (!shop.relic) {
          relicBox.innerHTML = '<span class="shop-relic none">遗物已售罄</span>';
        } else {
          const r = ctx.getRelic(shop.relic.id);
          const sold = shop.relic.sold;
          const armedR = armKey === 'relic' && !sold && gold >= shop.relic.price;
          relicBox.innerHTML = `<div class="shop-relic${sold ? ' sold' : ''}${armedR ? ' v32-armed' : ''}"><span class="relic-glyph"><img class="item-art" src="assets/relics/${shop.relic.id}.jpg" alt=""><span class="sr-only">${r.glyph}</span></span>` +
            `<div class="relic-info"><b>${r.name}</b><span>${r.desc}</span></div>` +
            `<button type="button" class="shop-buy${(!sold && gold < shop.relic.price) ? ' poor' : ''}${armedR ? ' v32-armed' : ''}" data-kind="relic" ${sold ? 'disabled' : ''} aria-pressed="${armedR ? 'true' : 'false'}">${buyLabel(shop.relic.price, sold, armedR)}</button></div>`;
        }
      }
      const noteEl = document.getElementById('shopConfirmNote');
      if (noteEl) {
        let msg = '';
        if (armKey.indexOf('card:') === 0) {
          const ai = +armKey.slice(5), ao = shop.cards[ai], ac = ao && CARDS[ao.id];
          if (ao && ac && !ao.sold && gold >= ao.price) msg = en
            ? `Confirm purchase: ${ac.nameEn || ac.name} · ${ao.price} Gold — click the same button again; click another item or leave to cancel.`
            : `确认购买「${ac.name}」· ${ao.price} 金——再次点击同一按钮确认；点击其他商品或离开商店可取消。`;
        } else if (armKey === 'relic' && shop.relic && !shop.relic.sold && gold >= shop.relic.price) {
          const rr = ctx.getRelic(shop.relic.id);
          msg = en
            ? `Confirm purchase: ${rr.nameEn || rr.name} · ${shop.relic.price} Gold — click the same button again; click another item or leave to cancel.`
            : `确认购买「${rr.name}」· ${shop.relic.price} 金——再次点击同一按钮确认；点击其他商品或离开商店可取消。`;
        }
        noteEl.textContent = msg;
        noteEl.hidden = !msg;
      }
      const rem = document.getElementById('shopRemoveBtn');
      if (rem) {
        rem.disabled = !!shop.removed;
        rem.textContent = shop.removed
          ? (en ? 'Card Removal · Used' : '删牌服务 · 已使用')
          : (en ? `Card Removal · ${shop.removePrice} Gold` : `删牌服务 · ${shop.removePrice} 金`);
        rem.classList.toggle('poor', !shop.removed && gold < shop.removePrice);
      }
    },

    /* ---------------- 篝火（v1.1 P2-6）：休息回血 / 锻造升级（二选一） ---------------- */
    renderCamp(camp, run) {
      const sub = document.getElementById('campSub');
      if (sub) sub.textContent = `生命 ${run.hp}/${run.maxHp} · 牌组 ${run.deck.length} 张`;
      const rest = document.getElementById('campRest');
      const up = document.getElementById('campUpgrade');
      const cont = document.getElementById('campContinue');
      const restDesc = document.getElementById('campRestDesc');
      const upDesc = document.getElementById('campUpgradeDesc');
      if (restDesc) restDesc.textContent = `回复 ${camp.healAmt} 点生命（${run.hp} → ${Math.min(run.maxHp, run.hp + camp.healAmt)}/${run.maxHp}）`;
      if (upDesc) upDesc.textContent = '选择一张牌升级（非 0 费 -1 费，0 费牌强化数值）';
      const used = !!camp.used;
      const anyUp = run.deck.some((c) => !c.upgraded);
      if (rest) rest.disabled = used;
      if (up) up.disabled = used || !anyUp;
      const msg = document.getElementById('campMsg');
      if (msg) msg.textContent = camp.msg || '';
      if (cont) cont.hidden = !used;
    },

    /* ---------------- 文本事件（v1.2 P2-6 后半）：岔路第三选项 ---------------- */
    renderEvent(ev, run) {
      if (!ev || !ev.def) return;
      const ctx = this.ctx;
      const def = ev.def;
      const en = !!(document.body && document.body.classList.contains('lang-en'));
      const title = document.getElementById('eventTitle');
      const glyph = document.getElementById('eventGlyph');
      const text = document.getElementById('eventText');
      const opts = document.getElementById('eventOpts');
      const msg = document.getElementById('eventMsg');
      const cont = document.getElementById('eventContinue');
      if (title) title.textContent = (en && def.nameEn) ? def.nameEn : (def.name || '奇 遇');
      if (glyph) glyph.textContent = def.glyph || '✦';
      if (text) text.textContent = (en && def.textEn) ? def.textEn : (def.text || '');
      if (opts) {
        opts.innerHTML = '';
        (def.options || []).forEach((o) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'event-opt';
          b.dataset.opt = o.id;
          const can = !ev.done && (ctx.canEventOption ? ctx.canEventOption(ev.id, o.id) : true);
          b.disabled = !can;
          const label = (en && o.labelEn) ? o.labelEn : o.label;
          const note = (en && o.noteEn) ? o.noteEn : (o.note || '');
          b.innerHTML = `<b>${label}</b><span>${note}</span>`;
          opts.appendChild(b);
        });
      }
      if (msg) msg.textContent = (en && ev.msgEn) ? ev.msgEn : (ev.msg || '');
      if (cont) cont.hidden = !ev.done;
    },

    /* ---------------- 删牌 / 升级选牌弹窗（v1.1 P2-4 后半 / P2-6） ---------------- */
    renderPicker(mode, deck) {
      const ctx = this.ctx;
      const CARDS = ctx.getCards();
      const getCard = (inst) => (ctx.getCard ? ctx.getCard(inst) : CARDS[inst.id]);
      const title = document.getElementById('pickTitle');
      const sub = document.getElementById('pickSub');
      const grid = document.getElementById('pickGrid');
      if (!grid) return;
      if (title) title.textContent = mode === 'remove' ? '移 除 一 张 牌' : '锻 造 一 张 牌';
      if (sub) {
        sub.textContent = mode === 'remove'
          ? '选择一张牌从牌组中永久移除（至少保留 1 张）'
          : '选择一张牌升级：非 0 费牌费用 -1，0 费牌强化数值；已升级的牌不可再选';
      }
      const list = deck.slice().sort((a, b) => {
        const ca = getCard(a), cb = getCard(b);
        if (!ca || !cb) return 0;
        if (ca.cost !== cb.cost) return ca.cost - cb.cost;
        if (ca.type !== cb.type) return ca.type === 'attack' ? -1 : 1;
        return ca.name.localeCompare(cb.name, 'zh');
      });
      grid.innerHTML = '';
      list.forEach((inst) => {
        const card = getCard(inst);
        if (!card) return;
        const done = mode === 'upgrade' && inst.upgraded;
        const el = document.createElement('div');
        el.className = 'card deck-card pick-card ' + (card.type === 'attack' ? 'atk' : 'skill') + (done ? ' done' : '') + (inst.upgraded ? ' upgraded' : '');
        el.dataset.uid = inst.uid;
        el.dataset.cardId = inst.id;
        el.dataset.rarity = this.rarityOf(inst.id);
        el.style.setProperty('--hue', card.hue);
        el.innerHTML = this.cardInnerHTML(card, { id: inst.id }) + (done ? '<div class="pick-done">已升级</div>' : '');
        el.setAttribute('role', 'button');
        if (done) { el.tabIndex = -1; el.setAttribute('aria-disabled', 'true'); }
        else el.tabIndex = 0;
        const en = document.body.classList.contains('lang-en');
        const pickDesc = String(this.descHTML(card)).replace(/<[^>]*>/g, '');
        el.setAttribute('aria-label', (en ? (card.nameEn || card.name) : card.name) + (inst.upgraded ? (en ? '+' : '+') : '') +
          '，' + (en ? 'Cost ' : '费用') + card.cost + '。' + pickDesc +
          (done ? (en ? '（Already upgraded）' : '（已升级，不可选）') : (en ? '（Select this card）' : '（选择此牌）')));
        grid.appendChild(el);
      });
    },

    /* ---------------- 结算统计（整局 / 单场共用三格） ---------------- */
    resultStatsHTML(stats) {
      const st = stats || { turns: 0, dmgDealt: 0, maxHit: 0 };
      return `<div class="rs-item"><b data-rs="turns">${st.turns}</b><span>回合数</span></div>` +
        `<div class="rs-item"><b data-rs="dmg">${st.dmgDealt}</b><span>造成伤害</span></div>` +
        `<div class="rs-item"><b data-rs="hit">${st.maxHit}</b><span>最高单次</span></div>`;
    },

    /* ---------------- 最佳记录（v1.0 P1-4）：结算页底部一行 + 新纪录徽标 ---------------- */
    resultRecordsHTML(records, newRecords) {
      if (!records) return '';
      const nr = newRecords || [];
      const mark = (key) => (nr.indexOf(key) >= 0 ? '<i class="nr"><span class="nr-new">NEW</span>新纪录</i>' : '');
      const turns = records.bestTurns == null ? '—' : `${records.bestTurns} 回合`;
      return `<span class="rr-title">最佳纪录</span>` +
        `<span class="rr-item">最少通关 <b>${turns}</b>${mark('bestTurns')}</span>` +
        `<span class="rr-item">最高总伤害 <b>${records.bestDmg}</b>${mark('bestDmg')}</span>` +
        `<span class="rr-item">最高单次 <b>${records.bestHit}</b>${mark('bestHit')}</span>` +
        `<span class="rr-item rr-runs">征程 ${records.wins} 胜 / ${records.runs} 局</span>`;
    },

    /* ---------------- 分支地图（v1.3 P3-1）：SVG 连线 + 节点按钮（7 层，每层 1 或 3 个节点） ---------------- */
    renderMap(map, run, reachableIds) {
      const board = document.getElementById('mapRows');
      const edges = document.getElementById('mapEdges');
      const sub = document.getElementById('mapSub');
      if (!board || !edges || !map) return;
      const ROWS = map.rows.length;
      const H = 560;
      const done = {};
      (run.mapPath || []).forEach((id) => { done[id] = true; });
      const cur = run.mapPos || null;
      const curDone = !!(cur && done[cur]);
      const avail = {};
      (reachableIds || []).forEach((id) => { avail[id] = true; });
      if (sub) {
        const actMax = (root.BattleRules && root.BattleRules.ACT_MAX) || 2;
        const act = Math.min(actMax, Math.max(1, (run.chapter | 0) || 1));
        const actName = (root.BattleRules && root.BattleRules.ACT_NAMES && root.BattleRules.ACT_NAMES[act]) || '';
        sub.textContent = `第 ${act} / ${actMax} 幕${actName ? '（' + actName.split('·')[1] + '）' : ''} · 第 ${(run.floor || 0) + 1} / ${ROWS} 层 · 生命 ${run.hp}/${run.maxHp} · 金币 ${run.gold || 0} · 牌组 ${run.deck.length} 张 · 遗物 ${(run.relics || []).length} 件` +
          (run.ascension ? ` · 进阶 ${run.ascension}` : '') +
          (curDone ? ' · 选择下一站' : (cur ? '' : ' · 点击起点出发'));
      }
      const byId = {};
      map.nodes.forEach((n) => { byId[n.id] = n; });
      const NS = 'http://www.w3.org/2000/svg';
      const cx = (c) => 50 + c * 100;
      const cy = (r) => r * (H / ROWS) + (H / ROWS) / 2;
      edges.setAttribute('viewBox', `0 0 300 ${H}`);
      // v2.0：余烬渐变与发光滤镜（已走路径使用金色余烬轨迹）
      edges.innerHTML = `<defs>
        <linearGradient id="mapEmber" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#fff0c0"/><stop offset=".55" stop-color="#e3a84a"/><stop offset="1" stop-color="#ff7a3c"/>
        </linearGradient>
        <filter id="mapGlow" x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="2.1" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
      </defs>`;
      map.nodes.forEach((n) => {
        n.next.forEach((id) => {
          const t = byId[id];
          if (!t) return;
          const line = document.createElementNS(NS, 'line');
          line.setAttribute('x1', cx(n.col));
          line.setAttribute('y1', cy(n.row));
          line.setAttribute('x2', cx(t.col));
          line.setAttribute('y2', cy(t.row));
          let cls = 'map-edge';
          let isDone = false;
          if (done[n.id] && done[id]) { cls += ' done'; isDone = true; }
          else if ((curDone && cur === n.id && avail[id]) || (!cur && n.id === map.startId && avail[id])) cls += ' avail';
          line.setAttribute('class', cls);
          edges.appendChild(line);
          if (isDone) {
            const spark = document.createElementNS(NS, 'line');
            spark.setAttribute('x1', cx(n.col));
            spark.setAttribute('y1', cy(n.row));
            spark.setAttribute('x2', cx(t.col));
            spark.setAttribute('y2', cy(t.row));
            spark.setAttribute('class', 'map-edge-embers');
            edges.appendChild(spark);
          }
        });
      });
      board.innerHTML = '';
      map.rows.forEach((rowNodes, r) => {
        const row = document.createElement('div');
        row.className = 'map-row';
        row.style.top = (r / ROWS * 100) + '%';
        row.style.height = (100 / ROWS) + '%';
        rowNodes.forEach((n) => {
          const b = document.createElement('button');
          b.type = 'button';
          let state = 'locked';
          if (done[n.id]) state = 'done';
          else if (avail[n.id]) state = 'avail';
          if (cur === n.id) state += ' current';
          b.className = `map-node kind-${n.kind} ${state}`;
          b.dataset.node = n.id;
          b.dataset.kind = n.kind;
          b.dataset.row = n.row;
          b.dataset.name = n.name;
          b.dataset.info = n.desc;
          b.dataset.state = done[n.id] ? 'done' : (avail[n.id] ? 'avail' : 'locked');
          b.style.left = ((50 + n.col * 100) / 300 * 100) + '%';
          b.disabled = !avail[n.id];
          b.title = `${n.name}：${n.desc}`;
          const stateTxt = done[n.id] ? '已完成' : (avail[n.id] ? '可前往' : '未解锁');
          const curTxt = cur === n.id ? (done[n.id] ? ' · 当前所在' : ' · 当前选择') : '';
          b.setAttribute('aria-label', `第 ${n.row + 1} 层 · ${n.name}${n.row === 0 ? '（起点）' : ''} · ${stateTxt}${curTxt}：${n.desc}`);
          b.innerHTML = `<b aria-hidden="true">${n.glyph}</b><span>${n.name}</span>`;
          row.appendChild(b);
        });
        board.appendChild(row);
      });
    },

    /* ---------------- 标题界面（v1.3 P2-7 难度选择；v1.4 角色选择 / 每日挑战；v2.1 暗黑哥特分栏主菜单） ---------------- */
    renderTitle(records, selectedAsc, maxUnlocked, maxAsc, selectedChar, dailyMode, dailyRec, challenge) {
      const rec = records || {};
      const stats = document.getElementById('titleStats');
      const opts = document.getElementById('ascOpts');
      const charBox = document.getElementById('charOpts');
      const wins = rec.wins || 0;
      const runs = rec.runs || 0;
      const chId = selectedChar || 'knight';
      const CH = (root.BattleRules && root.BattleRules.CHARACTERS) || {};
      const curChar = CH[chId] || CH.knight || { short: '烬誓骑士', name: '烬誓骑士·伊瑟兰', maxHp: 78 };
      // v3.1：每日挑战按日期轮换「进阶 0–2 + 三名初始角色」，不再固定骑士 + 进阶 3
      const dailyCharId = (dailyMode && challenge && CH[challenge.charId]) ? challenge.charId : 'knight';
      const dailyAsc = (dailyMode && challenge && typeof challenge.ascension === 'number') ? challenge.ascension : 0;
      const pickChar = dailyMode ? (CH[dailyCharId] || CH.knight) : curChar;
      const pickAsc = dailyMode ? dailyAsc : selectedAsc;
      if (stats) {
        const winPct = runs > 0 ? Math.max(4, Math.min(100, Math.round(wins / runs * 100))) : 0;
        let pips = '';
        for (let p = 1; p <= maxAsc; p++) pips += `<i class="tstat-pip${p <= maxUnlocked ? ' on' : ''}"></i>`;
        const dailyLine = dailyMode && challenge
          ? `<span class="title-daily-line">每日挑战 <b>${challenge.date}</b> · 种子 ${challenge.seed} · 进阶 ${dailyAsc} · ${pickChar.short}</span>` +
            `<span class="title-daily-rec">今日战绩：<b>${dailyRec && dailyRec.date === challenge.date ? (dailyRec.cleared ? '已通关' + (dailyRec.bestTurns ? ' · ' + dailyRec.bestTurns + ' 回合' : '') : (dailyRec.lastResult === 'lose' ? '挑战失败' : '未挑战')) : '未挑战'}</b></span>`
          : '';
        stats.innerHTML =
          `<span class="tstat tstat-runs"><span class="tstat-cap">征程</span><span class="tstat-val"><b>${wins}</b> 胜 / <b>${runs}</b> 局</span>` +
            `<span class="tstat-track" aria-hidden="true"><i style="width:${winPct}%"></i></span></span>` +
          `<span class="tstat tstat-asc"><span class="tstat-cap">已解锁进阶 <b>${maxUnlocked}</b> / ${maxAsc}</span>` +
            `<span class="tstat-pips" aria-hidden="true">${pips}</span></span>` +
          `<span class="title-unlock-tip">每赢 1 局解锁下一级进阶</span>` + dailyLine;
      }
      if (charBox) {
        const glyphIcons = { knight: 'i-swords', pyromancer: 'i-flame', bonewalker: 'i-skull', ash_wanderer: 'i-shield' };
        const tagDefs = {
          knight: [['i-heart', '生命 ' + (CH.knight ? CH.knight.maxHp : 88), 'hp'], ['i-swords', '均衡', 'style'], ['i-shield', '开局护甲 +1', 'misc'], ['i-heart', '胜利回复 +1', 'misc']],
          pyromancer: [['i-heart', '生命 ' + (CH.pyromancer ? CH.pyromancer.maxHp : 84), 'hp'], ['i-flame', '灼烧流', 'style'], ['i-bolt', '灼烧 +1', 'misc'], ['i-flame', '开场灼烧 2', 'misc']],
          bonewalker: [['i-heart', '生命 ' + (CH.bonewalker ? CH.bonewalker.maxHp : 60), 'hp'], ['i-thorn', '荆棘吸血', 'style'], ['i-shield', '开局荆棘 +1', 'misc']],
          ash_wanderer: [['i-heart', '生命 ' + (CH.ash_wanderer ? CH.ash_wanderer.maxHp : 70), 'hp'], ['i-flame', '余烬护盾', 'style'], ['i-shield', '灼痕引爆', 'misc']]
        };
        charBox.innerHTML = '';
        Object.keys(CH).forEach((id) => {
          const c = CH[id];
          const v30Locked = id === 'ash_wanderer' && root.V30 && typeof root.V30.isCharUnlocked === 'function' && !root.V30.isCharUnlocked();
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'char-opt char-' + id + (id === (dailyMode ? dailyCharId : chId) ? ' on' : '') + (dailyMode && id !== dailyCharId ? ' locked' : '') + (v30Locked ? ' locked char-locked' : '');
          b.dataset.char = id;
          b.setAttribute('aria-pressed', String(id === (dailyMode ? dailyCharId : chId)));
          b.disabled = !!dailyMode && id !== dailyCharId;
          b.title = v30Locked ? '击败第一幕首领后解锁' : c.desc;
          const nameParts = String(c.name || c.short).split('·');
          const epithet = nameParts.length > 1 ? nameParts.slice(1).join('·') : '';
          const titlePortrait = id === 'knight' ? 'assets/knight_title.webp' : c.portrait;
          const tags = v30Locked
            ? '<span class="ctag ctag-misc"><svg class="ico-svg ctag-ico" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-book"/></svg>击败第一幕首领解锁</span>'
            : (tagDefs[id] || tagDefs.knight).map(([ico, text, kind]) =>
              `<span class="ctag ctag-${kind}"><svg class="ico-svg ctag-ico" viewBox="0 0 24 24" aria-hidden="true"><use href="#${ico}"/></svg>${text}</span>`).join('');
          const glyph = v30Locked
            ? '<span class="asc-padlock" aria-hidden="true"></span>'
            : `<svg class="ico-svg" viewBox="0 0 24 24" aria-hidden="true"><use href="#${glyphIcons[id] || 'i-flame'}"/></svg>`;
          b.innerHTML =
            `<span class="char-art" aria-hidden="true"><img src="${titlePortrait || ''}" alt="" loading="lazy"><span class="char-art-fade"></span>` +
              `<span class="char-glyph"><span class="char-glyph-inner">${glyph}</span></span><span class="char-mark"><svg class="ico-svg" viewBox="0 0 24 24"><use href="#i-check"/></svg>已选中</span></span>` +
            `<span class="char-copy"><b class="char-name">${c.short}</b>` +
              (epithet ? `<span class="char-epithet">${epithet}</span>` : '') +
              `<span class="char-tags">${tags}</span></span>`;
          charBox.appendChild(b);
        });
      }
      const db = document.getElementById('titleDaily');
      const R0 = root.BattleRules;
      const todayMods = ((challenge && Array.isArray(challenge.mods)) ? challenge.mods : (R0 ? R0.dailyModifiers(challenge && challenge.date) : []))
        .map((id) => R0.DAILY_MODS[id]).filter(Boolean);
      const todayDate = challenge && challenge.date ? challenge.date : '';
      if (db) {
        db.classList.toggle('on', !!dailyMode);
        const dl = db.querySelector('.aux-label');
        if (dl) dl.textContent = dailyMode ? '退 出 每 日' : '每 日 挑 战';
        else db.textContent = dailyMode ? '退 出 每 日' : '每 日 挑 战';
        const dd = document.getElementById('titleDailyDate');
        if (dd) dd.textContent = todayDate ? todayDate.slice(5) : '';
        const dmb = document.getElementById('titleDailyBadges');
        if (dmb) dmb.innerHTML = todayMods.map((m) => `<span class="dmb-chip" data-mod="${m.id}" title="${m.name}：${m.desc}">${m.glyph}<i>${m.short}</i></span>`).join('');
        if (db.dataset) db.dataset.date = todayDate;
        db.setAttribute('title', '每日挑战 ' + todayDate + ' · ' + todayMods.map((m) => m.kind + '·' + m.name + '：' + m.desc).join('；'));
      }
      const affixBar = document.getElementById('dailyAffixBar');
      if (affixBar) {
        affixBar.classList.remove('expanded');
        const chips = todayMods.map((m) => `<span class="dab-chip kind-${m.kind === '挑战' ? 'trial' : m.kind === '机遇' ? 'luck' : 'buff'}" data-mod="${m.id}" title="${m.name}：${m.desc}">${m.glyph}<b>${m.short}</b></span>`).join('');
        const full = todayMods.map((m) => `<div class="daf-row"><b>${m.glyph} ${m.name}</b><span class="daf-kind">${m.kind}</span><em>${m.desc}</em></div>`).join('');
        affixBar.innerHTML = `<button type="button" class="dab-toggle" id="dailyAffixToggle" aria-expanded="false" aria-label="今日每日挑战词缀：点击展开完整说明"><span class="dab-date">今日词缀 · ${todayDate}</span><span class="dab-chips">${chips}</span><span class="dab-hint">悬停 / 点击查看说明</span></button><div class="daily-affix-full" id="dailyAffixFull">${full}</div>`;
      }
      const ts = document.getElementById('titleSub');
      if (ts && root.BattleRules) {
        const c = root.BattleRules.getCharacter(dailyMode ? dailyCharId : chId);
        // v3.1：ACT_MAX 已固定为 3，移除旧的七层 / 骸骨魔王分支，避免旧口径残留
        ts.textContent = `${String(c.name || '').replace('·', ' · ')} —— 三幕分支征程，直抵无昼之王`;
      }
      const sum = document.getElementById('titleSummary');
      if (sum) {
        const ascTxt = dailyMode ? '每日挑战' : (pickAsc === 0 ? '标准' : '进阶 ' + pickAsc);
        sum.innerHTML = `<span class="tsum-cap">启程配置</span><span class="tsum-char">${pickChar.short}</span><i class="tsum-dot" aria-hidden="true"></i><span class="tsum-asc">${ascTxt}</span>` + (root.V25 && root.V25.titleChipHTML ? root.V25.titleChipHTML() : '');
      }
      if (!opts) return;
      // v3.1：进阶说明改为读取 ASCENSION_LADDER（每级只新增一个压力源），不再用旧的线性 +7% / +ceil(a/3) 口径
      const ladder = (root.BattleRules && root.BattleRules.ASCENSION_LADDER) || null;
      const ascChips = (a) => {
        if (a === 0) return `<span class="asc-chips"><span class="asc-chip"><svg class="ico-svg" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-skull"/></svg>标准难度 · 无额外压力</span></span>`;
        const m = ladder ? ladder[a] : null;
        if (!m) return `<span class="asc-chips"><span class="asc-chip">进阶 ${a}</span></span>`;
        const list = [];
        if (m.hp > 0) list.push(`<span class="asc-chip"><svg class="ico-svg" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-heart"/></svg>生命 +${Math.round(m.hp * 100)}%</span>`);
        if (m.atkAll > 0) list.push(`<span class="asc-chip asc-chip-atk"><svg class="ico-svg" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-swords"/></svg>全敌攻击 +${m.atkAll}</span>`);
        if (m.atkElite > m.atkAll) list.push(`<span class="asc-chip asc-chip-atk"><svg class="ico-svg" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-swords"/></svg>精英攻击 +${m.atkElite}</span>`);
        if (m.atkBoss > 0) list.push(`<span class="asc-chip asc-chip-atk"><svg class="ico-svg" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-swords"/></svg>首领攻击 +${m.atkBoss}</span>`);
        if (m.campHeal < 1) list.push(`<span class="asc-chip"><svg class="ico-svg" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-flame"/></svg>篝火回复 −${Math.round((1 - m.campHeal) * 100)}%</span>`);
        if (m.eliteRate > 0) list.push(`<span class="asc-chip"><svg class="ico-svg" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-skull"/></svg>精英出现率上调</span>`);
        return `<span class="asc-chips">${list.join('')}</span>`;
      };
      opts.innerHTML = '';
      for (let a = 0; a <= maxAsc; a++) {
        const locked = a > maxUnlocked;
        const on = a === pickAsc;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'asc-opt' + (on ? ' on' : '') + (locked ? ' locked' : '') + (a === 0 ? ' asc-base' : '');
        b.dataset.asc = String(a);
        b.setAttribute('aria-pressed', String(on));
        b.disabled = locked || !!dailyMode;
        const title = a === 0 ? '标准' : `进阶 ${a}`;
        const chips = ascChips(a);
        const badge = locked ? '<span class="asc-badge">未解锁</span>' : (on ? '<span class="asc-badge asc-badge-on">已选中</span>' : '<span class="asc-badge asc-badge-avail">可挑战</span>');
        const lock = locked ? `<em><svg class="ico-svg asc-lock-ico" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-chain"/></svg><span class="asc-lock-txt">需 ${a} 胜解锁</span><span class="asc-lock-sub">（当前 ${wins} 胜）</span></em>` : '';
        const kindIcon = a === 0 ? 'i-flame' : 'i-skull';
        b.innerHTML = `<span class="asc-head"><svg class="ico-svg asc-kind-ico" viewBox="0 0 24 24" aria-hidden="true"><use href="#${kindIcon}"/></svg>${locked ? '<span class="asc-padlock" aria-hidden="true"></span>' : ''}<b>${title}</b>${badge}</span>${chips}${lock}`;
        opts.appendChild(b);
      }
    },

    /* ---------------- 首领遗物三选一（v1.3）：精英战胜利后弹出 ---------------- */
    renderBossRelics(list) {
      const box = document.getElementById('bossRelicOpts');
      if (!box) return;
      box.innerHTML = '';
      (list || []).forEach((id) => {
        const r = this.ctx.getRelic ? this.ctx.getRelic(id) : null;
        if (!r) return;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'boss-relic-opt';
        b.dataset.relicId = id;
        b.innerHTML = `<span class="br-glyph"><img class="item-art" src="assets/relics/${id}.jpg" alt=""><span class="sr-only">${r.glyph}</span></span><b>${r.name}</b><span class="br-desc">${r.desc}</span>`;
        box.appendChild(b);
      });
    },

    /* ---------------- v1.6 R4：成就 / 图鉴 / 历史对局（标题界面弹层） ---------------- */
    renderAchievements(ach, records, history, recentNewly) {
      const R = root.BattleRules;
      const defs = R ? R.ACHIEVEMENTS : {};
      const unlocked = (ach && ach.unlocked) || {};
      const ids = Object.keys(defs);
      const countEl = document.getElementById('achCount');
      const grid = document.getElementById('achGrid');
      const totalCount = ids.length;   // v2.3：17 → 24
      if (countEl) countEl.textContent = `已解锁 ${Object.keys(unlocked).length} / ${totalCount}`;
      if (!grid) return;
      grid.innerHTML = '';
      const cats = (R && R.ACH_CATEGORIES) ? R.ACH_CATEGORIES : [{ id: 'combat', name: '战斗' }];
      const fresh = Array.isArray(recentNewly) ? recentNewly : [];
      cats.forEach((cat) => {
        const catIds = ids.filter((id) => (defs[id].cat || 'combat') === cat.id);
        if (!catIds.length) return;
        const catUnlocked = catIds.filter((id) => unlocked[id] != null).length;
        const group = document.createElement('section');
        group.className = 'ach-group';
        group.dataset.cat = cat.id;
        group.innerHTML = `<h3 class="ach-group-title"><span>${cat.name}</span><i>${catUnlocked} / ${catIds.length}</i></h3>`;
        const inner = document.createElement('div');
        inner.className = 'ach-group-grid';
        catIds.forEach((id) => {
          const d = defs[id];
          const on = unlocked[id] != null;
          const hidden = !!d.hidden && !on;
          const pr = R ? R.achievementProgress(id, ach, records, history) : { current: on ? 1 : 0, target: 1 };
          const pct = Math.max(0, Math.min(100, Math.round(pr.current / (pr.target || 1) * 100)));
          const el = document.createElement('div');
          el.className = 'ach-item' + (on ? ' unlocked' : ' locked') + ((d.hidden) ? ' hidden-ach' : '') + (hidden ? ' hidden' : '') + (fresh.indexOf(id) >= 0 ? ' newly' : '');
          el.dataset.ach = id;
          el.dataset.cat = cat.id;
          el.dataset.progress = `${pr.current}/${pr.target}`;
          el.innerHTML = `<span class="ach-glyph" aria-hidden="true">${hidden ? '？' : d.glyph}</span>` +
            `<div class="ach-body"><b>${hidden ? '隐藏成就' : d.name}</b>` +
            `<span>${hidden ? '条件提示：' + (d.hint || d.desc) : d.desc}</span>` +
            `<div class="ach-prog" role="progressbar" aria-label="${hidden ? '隐藏成就' : d.name}进度" aria-valuemin="0" aria-valuemax="${pr.target}" aria-valuenow="${pr.current}"><i style="width:${pct}%"></i></div>` +
            `<div class="ach-foot"><em>${on ? '已解锁' + (unlocked[id] > 0 ? ' · ' + new Date(unlocked[id]).toLocaleDateString('zh-CN') : '') : '未解锁'}</em><span class="ach-prog-num">${pr.current} / ${pr.target}</span></div></div>`;
          inner.appendChild(el);
        });
        group.appendChild(inner);
        grid.appendChild(group);
      });
    },

    renderCodex(items, tab) {
      const en = document.body.classList.contains('lang-en');
      const countEl = document.getElementById('codexCount');
      const grid = document.getElementById('codexGrid');
      const tabZh = tab === 'cards' ? '卡牌' : tab === 'relics' ? '遗物' : tab === 'potions' ? '药水' : tab === 'enemies' ? '敌人' : tab === 'keywords' ? '关键词' : tab === 'collection' ? '收藏' : tab === 'act3' ? '剧情与结局' : '角色';
      const tabEn = tab === 'cards' ? 'Cards' : tab === 'relics' ? 'Relics' : tab === 'potions' ? 'Potions' : tab === 'enemies' ? 'Enemies' : tab === 'keywords' ? 'Keywords' : tab === 'collection' ? 'Collection' : tab === 'act3' ? 'Story & Endings' : 'Characters';
      if (countEl) countEl.textContent = en ? `${items.length} items · ${tabEn}` : `${items.length} 项 · ${tabZh}`;
      if (!grid) return;
      grid.innerHTML = '';
      (items || []).forEach((it) => {
        const el = document.createElement('div');
        el.className = 'codex-card';
        if (it.locked) el.classList.add('locked');
        if (it.key) { el.dataset.v27Key = it.key; el.classList.add('v27-codex-item', 'v30-codex-item'); el.tabIndex = 0; el.setAttribute('role', 'button'); }
        const title = en ? (it.titleEn || it.title) : it.title;
        const sub = en ? (it.subEn || it.sub) : it.sub;
        const artHtml = it.img
          ? `<img src="${it.img}" alt="" loading="lazy">`
          : (it.svg ? `<span class="ach-glyph v32-art-icon">${it.svg}</span>` : `<span class="ach-glyph">${it.glyph || '✦'}</span>`);
        el.innerHTML = artHtml + `<div><b>${title}</b><span>${sub}</span></div>`;
        grid.appendChild(el);
      });
    },

    renderHistory(hist) {
      const R = root.BattleRules;
      const list = (hist && Array.isArray(hist.list)) ? hist.list : [];
      const countEl = document.getElementById('historyCount');
      const box = document.getElementById('historyList');
      if (countEl) countEl.textContent = `最近 ${list.length} / ${R ? R.HISTORY_MAX : 20} 局`;
      if (!box) return;
      if (!list.length) {
        box.innerHTML = '<div class="history-empty">还没有已完成的对局。通关或败北后，战绩会记录在这里（最多 20 局）。</div>';
        return;
      }
      const fmtDur = (ms) => {
        if (!ms || ms < 0) return '';
        const s = Math.round(ms / 1000);
        return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
      };
      box.innerHTML = '';
      list.forEach((e) => {
        const ch = R ? R.getCharacter(e.charId) : { short: e.charId };
        const el = document.createElement('div');
        el.className = 'history-item ' + e.result;
        const when = e.at > 0 ? new Date(e.at).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
        const died = (e.result === 'lose' && e.diedTo && R && R.ENEMIES[e.diedTo]) ? ' · 败于 ' + R.ENEMIES[e.diedTo].name : '';
        const dur = fmtDur(e.durationMs);
        const mods = (e.dailyMods && e.dailyMods.length) ? ' · 词缀：' + e.dailyMods.map((id) => R.DAILY_MODS[id] ? R.DAILY_MODS[id].short : '').filter(Boolean).join(' / ') : '';
        const rating = e.rating ? `<i class="hist-rating rating-${e.rating}" title="结算评级 ${e.rating}">${e.rating}</i>` : '';
        const END_TAG = { ending_rekindle: '重燃之誓', ending_break: '断誓归潮', ending_crown: '无昼承冠', ending_shore: '彼岸无王' };
        const endingTag = (e.result === 'win' && e.endingId && END_TAG[e.endingId]) ? `<span class="hist-ending">结局 · ${END_TAG[e.endingId]}</span>` : '';
        const sideTag = (e.result === 'win' && e.sideDone) ? `<span class="hist-ending">支线 ${e.sideDone}/4</span>` : '';
        el.innerHTML = `<b>${e.result === 'win' ? '胜利' : '败北'}</b>${rating}${endingTag}${sideTag}<span>${ch.short}</span><span>${e.ascension ? '进阶 ' + e.ascension : '标准'}</span>` +
          `<span>第 ${e.chapter}/${R ? R.ACT_MAX : 2} 幕</span><span>${e.turns} 回合${dur ? ' · 用时 ' + dur : ''} · ${e.battlesWon} 战 · 伤害 ${e.dmgDealt}</span>` +
          `<span>牌组 ${e.deckSize} · 金币 ${e.gold}${e.daily ? ' · 每日 ' + e.daily : ''}${died}${mods}</span>` +
          `<code>${R ? R.encodeShareCode(e.seed, e.charId, e.ascension) : e.seed}</code>` + (when ? `<span>${when}</span>` : '');
        box.appendChild(el);
      });
    },

    /* ---------------- v2.3：统计面板（纯 CSS / 内联 SVG，无第三方库；从历史对局派生） ---------------- */
    renderStats(stats, filter, total, hist) {
      const R = root.BattleRules;
      const f = filter || { mode: 'all', charId: 'all', ascension: 'all' };
      const st = stats || { runs: 0, wins: 0, losses: 0, winRate: 0, avgTurns: 0, avgDurationMs: 0, maxHit: 0, totalDamage: 0, byChar: {}, byAsc: [], heatmap: [], deaths: [], picks: [], timeline: [] };
      const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
      const en = document.body.classList.contains('lang-en');
      const T = (zh, e) => (en ? e : zh);
      const countEl = document.getElementById('statsCount');
      const subEl = document.getElementById('statsSub');
      const filtersEl = document.getElementById('statsFilters');
      const bodyEl = document.getElementById('statsBody');
      if (countEl) countEl.textContent = T(`当前 ${st.runs} 局 / 总计 ${total ? total.runs : st.runs} 局`, `Current ${st.runs} runs / Total ${total ? total.runs : st.runs} runs`);
      if (subEl) subEl.textContent = T('从历史对局派生（最多最近 20 局）· 支持全部 / 每日 / 标准 / 角色 / 进阶筛选 · 悬停或聚焦图表查看详情', 'Derived from run history (latest 20 runs) · filter by All / Daily / Standard / Character / Ascension · hover or focus charts for details');
      if (filtersEl) {
        const chars = R ? R.CHARACTERS : {};
        const chrOpts = [`<option value="all"${f.charId === 'all' ? ' selected' : ''}>${T('全部角色', 'All Characters')}</option>`].concat(
          Object.keys(chars).map((id) => `<option value="${id}"${f.charId === id ? ' selected' : ''}>${esc(en ? (chars[id].shortEn || chars[id].nameEn || chars[id].short) : chars[id].short)}</option>`)
        ).join('');
        const ascMax = R ? R.ASCENSION_MAX : 5;
        let ascOpts = `<option value="all"${f.ascension === 'all' ? ' selected' : ''}>${T('全部进阶', 'All Ascensions')}</option><option value="0"${String(f.ascension) === '0' ? ' selected' : ''}>${T('标准', 'Standard')}</option>`;
        for (let a = 1; a <= ascMax; a++) ascOpts += `<option value="${a}"${String(f.ascension) === String(a) ? ' selected' : ''}>${T('进阶 ' + a, 'Ascension ' + a)}</option>`;
        const chFilter = f.chapter == null ? 'all' : f.chapter;
        let chapOpts = `<option value="all"${chFilter === 'all' ? ' selected' : ''}>${T('全部幕', 'All Acts')}</option>`;
        for (let c = 1; c <= (R && R.ACT_MAX ? R.ACT_MAX : 3); c++) chapOpts += `<option value="${c}"${String(chFilter) === String(c) ? ' selected' : ''}>${T('第 ' + c + ' 幕', 'Act ' + c)}</option>`;
        const END_NAME = en ? { ending_rekindle: 'The Rekindled Oath', ending_break: 'Oaths Returned to the Tide', ending_crown: 'Bearer of the Sunless Crown', ending_shore: 'A Shore Without Kings' } : { ending_rekindle: '重燃之誓', ending_break: '断誓归潮', ending_crown: '无昼承冠', ending_shore: '彼岸无王' };
        const eFilter = f.endingId || 'all';
        let endOpts = `<option value="all"${eFilter === 'all' ? ' selected' : ''}>${T('全部结局', 'All Endings')}</option>`;
        Object.keys(END_NAME).forEach((id) => { endOpts += `<option value="${id}"${eFilter === id ? ' selected' : ''}>${END_NAME[id]}</option>`; });
        filtersEl.innerHTML =
          `<div class="sf-group sf-modes" role="group" aria-label="${T('对局范围', 'Run Scope')}">` +
            `<button type="button" class="sf-btn${f.mode === 'all' ? ' on' : ''}" data-stats-mode="all">${T('全部', 'All')}</button>` +
            `<button type="button" class="sf-btn${f.mode === 'daily' ? ' on' : ''}" data-stats-mode="daily">${T('每日', 'Daily')}</button>` +
            `<button type="button" class="sf-btn${f.mode === 'standard' ? ' on' : ''}" data-stats-mode="standard">${T('标准', 'Standard')}</button>` +
          `</div>` +
          `<label class="sf-sel">${T('角色', 'Character')}<select id="statsChar" data-stats-char="1">${chrOpts}</select></label>` +
          `<label class="sf-sel">${T('进阶', 'Ascension')}<select id="statsAsc" data-stats-asc="1">${ascOpts}</select></label>` +
          `<label class="sf-sel">${T('幕', 'Act')}<select id="statsChapter" data-v30-stat="chapter">${chapOpts}</select></label>` +
          `<label class="sf-sel">${T('结局', 'Ending')}<select id="statsEnding" data-v30-stat="endingId">${endOpts}</select></label>` +
          `<button type="button" class="sf-reset" id="statsReset">${T('重置筛选', 'Reset Filters')}</button>`;
      }
      if (!bodyEl) return;
      if (!st.runs) {
        bodyEl.innerHTML = en ? '<div class="stats-empty"><b>No Run Data</b><span>No completed runs under the current filter. Clear or lose a run and stats will appear here; try switching or resetting filters.</span></div>' : '<div class="stats-empty"><b>暂无对局数据</b><span>当前筛选下还没有已完成的对局。通关或败北后，统计会自动显示在这里；可尝试切换或重置筛选。</span></div>';
        bodyEl.classList.remove('in');
        return;
      }
      const fmtDur = (ms) => {
        if (!ms || ms < 0) return '—';
        const s = Math.round(ms / 1000);
        return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
      };
      const avgTurns = st.avgTurns ? (Math.round(st.avgTurns * 10) / 10) : 0;
      const avgDur = fmtDur(st.avgDurationMs);
      const ringDash = Math.max(0, Math.min(100, st.winRate));
      const cards =
        `<div class="stats-cards">` +
          `<div class="stat-card stat-winring"><div class="stat-ring-wrap"><svg class="stats-ring" viewBox="0 0 36 36" role="img" aria-label="胜率 ${st.winRate}%"><circle class="sr-bg" cx="18" cy="18" r="15.915" pathLength="100"/><circle class="sr-val" cx="18" cy="18" r="15.915" pathLength="100" stroke-dasharray="${ringDash} 100"/></svg><b>${st.winRate}%</b></div><span>胜率</span></div>` +
          `<div class="stat-card"><b>${st.runs}</b><span>对局数</span></div>` +
          `<div class="stat-card"><b>${st.wins} / ${st.losses}</b><span>胜 / 负</span></div>` +
          `<div class="stat-card"><b>${avgTurns || '—'}</b><span>平均回合</span></div>` +
          `<div class="stat-card"><b>${avgDur}</b><span>平均用时</span></div>` +
          `<div class="stat-card"><b>${st.maxHit}</b><span>最高单次</span></div>` +
          `<div class="stat-card"><b>${st.totalDamage}</b><span>总伤害</span></div>` +
        `</div>`;
      const endingDist = st.endings || {};
      const endingNames = en ? { ending_rekindle: 'The Rekindled Oath', ending_break: 'Oaths Returned to the Tide', ending_crown: 'Bearer of the Sunless Crown', ending_shore: 'A Shore Without Kings' } : { ending_rekindle: '重燃之誓', ending_break: '断誓归潮', ending_crown: '无昼承冠', ending_shore: '彼岸无王' };
      const endingRows = Object.keys(endingNames).map((id) => `<span class="sed-item${endingDist[id] ? ' on' : ''}"><b>${endingNames[id]}</b><i>${endingDist[id] || 0}</i></span>`).join('');
      const endingsCard = `<section class="stats-sec stats-endings"><h3>${T('结局收集', 'Ending Collection')}（${st.endingSeen || 0}/4）</h3><div class="sed-grid">${endingRows}</div></section>`;
      // 角色 × 进阶热力格
      const chars = R ? R.CHARACTERS : {};
      const ascMax = R ? R.ASCENSION_MAX : 5;
      const bucketOf = (r) => !r.runs ? 'none' : (r.winRate >= 75 ? 'h4' : r.winRate >= 50 ? 'h3' : r.winRate >= 25 ? 'h2' : 'h1');
      let heatHead = `<span class="hm-corner">${T('角色 / 进阶', 'Char / Asc')}</span>`;
      for (let a = 0; a <= ascMax; a++) heatHead += `<span class="hm-ah">${a === 0 ? T('标准', 'Standard') : T('进' + a, 'A' + a)}</span>`;
      const heatRows = (st.heatmap || []).map((row, ri) => {
        const chId = row[0] ? row[0].charId : Object.keys(chars)[ri];
        const cname = (chars[chId] && (en ? (chars[chId].shortEn || chars[chId].nameEn || chars[chId].short) : chars[chId].short)) || chId;
        let cells = '';
        row.forEach((r) => {
          const tip = en ? `${cname} · ${r.ascension === 0 ? 'Standard' : 'Ascension ' + r.ascension} · ${r.runs} runs · ${r.wins} wins · ${r.winRate}% win rate` : `${cname} · ${r.ascension === 0 ? '标准' : '进阶 ' + r.ascension} · ${r.runs} 局 · ${r.wins} 胜 · 胜率 ${r.winRate}%`;
          cells += `<div class="hm-cell ${bucketOf(r)}" tabindex="0" role="img" aria-label="${esc(tip)}" data-tip="${esc(tip)}" style="--ci:${r.ascension}"><i>${r.runs ? Math.round(r.winRate) + '%' : '—'}</i><small>${r.runs ? r.wins + '/' + r.runs : ''}</small></div>`;
        });
        return `<div class="hm-row" style="--ri:${ri}"><span class="hm-name">${esc(cname)}</span>${cells}</div>`;
      }).join('');
      const heatmap = `<section class="stats-sec stats-heat"><h3>${T('角色 × 进阶胜率', 'Character × Ascension Win Rate')}</h3><div class="hm-grid" role="table" aria-label="${T('角色进阶胜率热力格', 'Character ascension win-rate heatmap')}">${heatHead}${heatRows}</div></section>`;
      // 阵亡敌人分布
      let deaths;
      if (!st.deaths.length) {
        deaths = `<div class="stats-nodata">${T('暂无败北记录', 'No defeat records')}</div>`;
      } else {
        const maxD = Math.max.apply(null, st.deaths.map((d) => d.count));
        deaths = '<div class="stats-bars">' + st.deaths.map((d) => {
          const w = Math.round(d.count / maxD * 100);
          const tip = en ? `${d.name} · ${d.count} defeats · ${d.pct}% share` : `${d.name} · 造成 ${d.count} 次败北 · 占 ${d.pct}%`;
          return `<div class="sb-row" tabindex="0" data-tip="${esc(tip)}" aria-label="${esc(tip)}"><span class="sb-name">${esc(d.name)}</span><span class="sb-bar"><i style="--w:${w}%"></i></span><span class="sb-val">${d.count} · ${d.pct}%</span></div>`;
        }).join('') + '</div>';
      }
      // 选牌倾向（Top 6）
      let picks;
      if (!st.picks.length) {
        picks = `<div class="stats-nodata">${T('暂无选牌记录（战后选牌或商店购牌后计入）', 'No picks recorded yet (counted from reward picks and shop purchases)')}</div>`;
      } else {
        const top = st.picks.slice(0, 6);
        const maxP = Math.max.apply(null, top.map((p) => p.count));
        picks = '<div class="stats-bars">' + top.map((p) => {
          const w = Math.round(p.count / maxP * 100);
          const tip = en ? `${p.name} · picked ${p.count} times · ${p.pct}% share` : `${p.name} · 选取 ${p.count} 次 · 占 ${p.pct}%`;
          return `<div class="sb-row" tabindex="0" data-tip="${esc(tip)}" aria-label="${esc(tip)}"><span class="sb-name">${esc(p.name)}</span><span class="sb-bar"><i style="--w:${w}%"></i></span><span class="sb-val">${p.count} ${T('次', 'x')} · ${p.pct}%</span></div>`;
        }).join('') + '</div>';
      }
      // 最近 20 局时间线
      const timeline = '<div class="stats-timeline">' + st.timeline.map((e) => {
        const ch = R ? R.getCharacter(e.charId) : { short: e.charId };
        const cname2 = en ? (ch.shortEn || ch.nameEn || ch.short) : ch.short;
        const when = e.at > 0 ? new Date(e.at).toLocaleDateString(en ? 'en-US' : 'zh-CN', { month: '2-digit', day: '2-digit' }) : '—';
        const ascTxt = e.ascension ? (en ? 'Asc ' + e.ascension : '进阶 ' + e.ascension) : T('标准', 'Standard');
        const tip = en ? `${e.result === 'win' ? 'Win' : 'Loss'} · ${cname2} · ${e.ascension ? 'Ascension ' + e.ascension : 'Standard'} · ${e.turns} turns · ${e.dmgDealt} damage${e.daily ? ' · Daily ' + e.daily : ''}${e.rating ? ' · Rating ' + e.rating : ''}` : `${e.result === 'win' ? '胜利' : '败北'} · ${cname2} · ${e.ascension ? '进阶 ' + e.ascension : '标准'} · ${e.turns} 回合 · 伤害 ${e.dmgDealt}${e.daily ? ' · 每日 ' + e.daily : ''}${e.rating ? ' · 评级 ' + e.rating : ''}`;
        return `<div class="stl-row ${e.result}" tabindex="0" data-tip="${esc(tip)}" aria-label="${esc(tip)}"><i class="stl-dot"></i><b>${e.result === 'win' ? T('胜', 'W') : T('负', 'L')}</b><span>${esc(cname2)}</span><span>${e.ascension ? 'A' + e.ascension : T('标准', 'Std')}</span><span>${e.turns} ${T('回合', 'turns')}</span><span>${e.dmgDealt} ${T('伤害', 'DMG')}</span>${e.rating ? `<em class="hist-rating rating-${e.rating}">${e.rating}</em>` : ''}<time>${when}${e.daily ? T(' · 每日', ' · Daily') : ''}</time></div>`;
      }).join('') + '</div>';
      // 键盘可读文字摘要
      const readableParts = [];
      (st.heatmap || []).forEach((row) => {
        if (!row.length) return;
        const cname = (chars[row[0].charId] && chars[row[0].charId].short) || row[0].charId;
        const segs = row.filter((r) => r.runs > 0).map((r) => `${r.ascension === 0 ? '标准' : '进阶 ' + r.ascension} ${r.runs} 局 ${r.winRate}%`);
        if (segs.length) readableParts.push(`${cname}：${segs.join('，')}`);
      });
      if (st.deaths.length) readableParts.push('阵亡分布：' + st.deaths.map((d) => `${d.name} ${d.count} 次`).join('，'));
      if (st.picks.length) readableParts.push('常见选牌：' + st.picks.slice(0, 3).map((p) => `${p.name} ${p.count} 次`).join('，'));
      bodyEl.innerHTML = cards + endingsCard +
        `<div class="stats-grid">` +
          `<div class="stats-col">${heatmap}` +
            `<section class="stats-sec stats-deaths"><h3>阵亡敌人分布</h3>${deaths}</section></div>` +
          `<div class="stats-col">` +
            `<section class="stats-sec stats-picks"><h3>选牌倾向 Top 6</h3>${picks}</section>` +
            `<section class="stats-sec stats-tl"><h3>最近 20 局时间线</h3>${timeline}</section>` +
          `</div>` +
        `</div>` +
        `<p class="stats-readable" aria-label="统计文字摘要">${esc(readableParts.join('；'))}</p>`;
      bodyEl.classList.remove('in');
    },

    renderAll() {
      const S0 = this.ctx ? this.ctx.getState() : null;
      if (S0 && S0.player) this.syncPlayerActor(S0);
      if (S0 && Array.isArray(S0.enemies)) this.syncEnemyActors(S0);
      this.renderPanels();
      this.renderPiles();
      this.renderIntent();
      this.renderButton();
      this.renderHand();
      this.renderRunHud();
      if (typeof refreshAllyLinks === 'function') refreshAllyLinks();
      if (typeof refreshCombatPreview === 'function') refreshCombatPreview();
    }
  };

  root.BattleUI = UI;
})(typeof globalThis !== 'undefined' ? globalThis : this);

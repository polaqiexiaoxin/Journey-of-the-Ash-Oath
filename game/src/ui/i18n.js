/**
 * 卡牌战斗 · 轻量 DOM 国际化层（v1.7 R6）
 * ---------------------------------------------------------------
 * 规则层数据（卡牌 / 敌人 / 遗物 / 事件等）保持中文源，不修改 RULES 导出；
 * en 模式下由 MutationObserver 把界面 DOM 文本与 title / placeholder / aria-label
 * 按词库逐条替换为英文（长词优先），并记住原文，切回 zh 时完整还原。
 * 词库覆盖：静态界面、动态提示、卡牌 / 敌人 / 遗物 / 药水 / 事件 / 成就 / 曲名等。
 */
(function (root) {
  'use strict';

  /* 中文 → 英文词库（长词在前无所谓，运行时统一按长度降序建正则） */
  var DICT = {
    /* ---- 标点 ---- */
    '，': ', ', '。': '. ', '：': ': ', '；': '; ', '（': ' (', '）': ') ', '、': ', ', '！': '! ', '？': '? ', '「': '"', '」': '"',
    /* ---- 界面通用 ---- */
    '第 ': 'Floor ', ' 层': '', '第': '', '幕 · 第': 'Act · Floor', '当前幕': 'Current Act', '回合': 'Turn', '当前': 'Current',
    '关闭': 'Close', '开启': 'On', '开启': 'On', '打开': 'Open', '设置': 'Settings', '成就': 'Achievements', '图鉴': 'Codex', '历史对局': 'Run History',
    '自定义种子': 'Custom Seed', '自 定 义 种 子': 'CUSTOM SEED', '成 就': 'ACHIEVEMENTS', '图 鉴': 'CODEX', '历 史 对 局': 'RUN HISTORY', '设 置': 'SETTINGS',
    '关闭设置': 'Close Settings', '关闭（Esc）': 'Close (Esc)', '关闭（Esc）': 'Close (Esc)',
    '牌 组 一 览': 'DECK OVERVIEW', '战 后 抉 择': 'REWARD', '首 领 遗 物': 'BOSS RELIC', '烬 誓 征 程': 'EMBER OATH', '烬 誓 之 旅': 'EMBER OATH',
    '开 始 征 程': 'START RUN', '每 日 挑 战': 'DAILY CHALLENGE', '新 手 引 导': 'TUTORIAL', '选 择 一 张 牌': 'CHOOSE A CARD',
    '未 完 的 征 程': 'UNFINISHED RUN', '移 除 一 张 牌': 'REMOVE A CARD', '锻 造 一 张 牌': 'FORGE A CARD', '血 契 石 坛': 'BLOOD ALTAR',
    '赌 徒 的 匣 子': 'GAMBLER\'S BOX', '余 烬 圣 坛': 'EMBER SHRINE', '幽 泉': 'HIDDEN SPRING', '遗 物 商 栈': 'RELIC EMPORIUM',
    '篝 火 营 地': 'CAMPFIRE', '奇 遇': 'EVENT', '休 息': 'REST', '锻 造': 'FORGE', '退 出 每 日': 'QUIT DAILY', '分支地图': 'MAP', '标题界面': 'Title',
    '战斗': 'Battle', '精英': 'Elite', '奇遇': 'Event', '商店': 'Shop', '篝火': 'Camp', '首领': 'Boss',
    '遗物商栈': 'Relic Shop', '篝火营地': 'Campfire', '奇遇事件': 'Event', '永夜王庭': 'Eternal Night Court', '余烬回廊': 'Ember Cloister',
    '第一幕·余烬回廊': 'Act 1 · Ember Cloister', '第二幕·永夜王庭': 'Act 2 · Eternal Night Court',
    '选择角色': 'Choose Character', '选择难度': 'Choose Difficulty', '开始征程': 'Start Run', '每日挑战': 'Daily Challenge', '新手引导': 'Tutorial',
    '跳过引导': 'Skip Tutorial', '上一步': 'Prev', '下一步': 'Next', '音效音量': 'SFX Volume', '音乐音量': 'Music Volume', '环境音量': 'Ambient Volume',
    '动画强度': 'Animation', '界面缩放': 'UI Scale', '语言 / Language': 'Language', '色盲友好配色': 'Colorblind Palette', '静音': 'Mute',
    '全开': 'Full', '精简': 'Lite', '紧凑': 'Compact', '标准': 'Standard', '放大': 'Large', '中文': '中文', '已静音': 'Muted',
    '结束回合': 'End Turn', '敌方回合': 'Enemy Turn', '跳过奖励': 'Skip Reward', '离开商店': 'Leave Shop', '继续前进': 'Continue', '继续征程': 'Continue Run',
    '重新开始（放弃进度）': 'Restart (discard progress)', '开启新征程': 'New Run', '用此种子开始': 'Start with Seed', '随机': 'Random', '使用种子': 'Use Seed',
    '点击起点出发': ' · click start node', '· 选择下一站': ' · choose next node', '· 点击起点出发': ' · click start node',
    '金币': 'Gold', '生命': 'HP', '牌组': 'Deck', '遗物': 'Relic', '药水': 'Potion', '进阶': 'Ascension', '回合数': 'Turns', '最高总伤害': 'Best Damage',
    '最高单次': 'Best Hit', '最佳纪录': 'Best Records', '最少通关': 'Fewest Turns', '造成伤害': 'Damage', '新纪录': 'New Record',
    '胜 / 负': 'W / L', '胜  利': 'VICTORY', '败  北': 'DEFEAT', '胜': 'Win', '负': 'Loss', '战斗胜利': 'Victory', '胜利': 'Victory', '败北': 'Defeat',
    '回合数': 'Turns', '· 牌组': ' · Deck', '张': ' cards', '件': ' relics', '瓶': ' potions',
    '能量': 'Energy', '护甲': 'Block', '攻击': 'Attack', '技能': 'Skill', '力量': 'Strength', '易伤': 'Vulnerable', '虚弱': 'Weak', '灼烧': 'Burn',
    '荆棘': 'Thorns', '蓄力': 'Charge', '狂怒': 'Enrage', '消耗': 'Exhaust', '施加': 'Apply', '吸取': 'Drain',
    '抽牌堆': 'Draw', '弃牌堆': 'Discard', '预计伤害': 'Expected DMG', '敌方意图': 'Enemy Intent', '点击敌人打出': 'Click enemy to play',
    '点击舞台打出': 'Click stage to play', '选择一张卡牌加入牌组': 'Choose a card to add to your deck', '选择一张牌升级：非 0 费牌费用 -1，0 费牌强化数值；已升级的牌不可再选': 'Choose a card to upgrade: cost -1 for non-0 cost cards, 0-cost cards get stronger values; upgraded cards cannot be chosen again',
    '选择一张牌升级（非 0 费 -1 费，0 费牌强化数值）': 'Choose a card to upgrade (non-0 cost -1, 0-cost gets stronger values)',
    '选择一张牌从牌组中永久移除（至少保留 1 张）': 'Choose a card to permanently remove from your deck (keep at least 1)',
    '从牌组中永久移除一张牌（每次商店限 1 次）': 'Permanently remove one card from your deck (once per shop)',
    '删牌服务 · 30 金': 'Card Removal · 30 Gold', '删牌服务 · 已使用': 'Card Removal · Used', '遗物已售罄': 'Relics Sold Out', '已售出': 'Sold',
    '空药水栏': 'Empty Potion Slots', '获得药水': 'Potion Obtained', '幕间晋升': 'Act Clear', '检测到尚未完成的征程，是否继续？': 'An unfinished run was found. Continue?',
    '原版数值：敌方 60 / 96 / 180 生命': 'Base values: enemies 60 / 96 / 180 HP', '进阶难度：敌人生命 +7%/级、每 3 级攻击 +1': 'Ascension: enemy HP +7%/level, attack +1 every 3 levels', '每 3 阶攻击 +1（当前 +': ' attack +1 every 3 levels (now +',
    '每赢 1 局解锁下一级进阶': 'Win 1 run to unlock the next Ascension', '已解锁进阶': 'Unlocked Ascension', '当前金币': 'Current Gold', '固定进阶': 'Fixed Ascension',
    '今日战绩：': 'Today: ', '胜': 'W', '负': 'L', '：种子': ': Seed', '· 种子': ' · Seed', '· 进阶': ' · Asc ', '· 固定进阶': ' · Fixed Asc ',
    '· 已升级': ' · Upgraded', '已升级': 'Upgraded', '已锻造：': 'Forged: ', '已休息，回复': 'Rested, recovered ', '休整回复 +': 'Rest heals +',
    '生命（最大生命 20%），领奖后进入下一幕': ' HP (20% max HP); enter next Act after reward', '首领已击败，幕间休整额外回复': 'Boss defeated. Intermission heals ',
    '的双幕征程完成！': ' two-act journey complete!', '通关时牌组': 'Deck at clear', '场战斗 · 牌组': ' battles · Deck', '战全胜 · 牌组': ' flawless battles · Deck',
    '点生命': ' HP', '点护甲': ' Block', '点伤害': ' damage', '层虚弱': ' Weak', '层易伤': ' Vulnerable', '层灼烧': ' Burn', '层荆棘': ' Thorns', '层力量': ' Strength', '层蓄力': ' Charge',
    '抽牌堆': 'Draw', '弃牌堆': 'Discard', '已击败，': ' defeated, ', '面前。': '.', '倒在了': 'Fell to ',
    '牌 组 一 览': 'DECK', '关闭': 'Close', '关闭设置': 'Close Settings',
    '快捷键：1–9 选牌，空格 / T 结束回合，Esc 取消。': 'Hotkeys: 1–9 select card, Space / T end turn, Esc cancel.',
    '每回合有 3 点能量，点击手牌选中（牌会抬起发金光），再点敌人或舞台即可打出。': 'You have 3 Energy each turn. Click a hand card to select it (it lifts and glows), then click the enemy or stage to play it.',
    '看懂敌人意图': 'Read Enemy Intent', '敌人头顶的徽章预告它下一步行动：攻击、护甲、虚弱、召唤、治疗、影护都会直接显示数值（例如「召 2（誓影 30HP）」）。悬停或点击徽章可看完整说明。': 'The badge above the enemy previews its next move: attack, block, weak, summon, heal and shade-guard all show numbers (e.g. "Summon 2 (Oathshade 30HP)"). Hover or click the badge for full details.',
    '攻击牌选中时，敌人下方会显示预计伤害（含力量、虚弱、易伤与护甲吸收）。': 'When an Attack card is selected, expected damage appears below the enemy (including Strength, Weak, Vulnerable, and Block absorption).',
    '守住生命，慢慢变强': 'Survive and Grow Stronger', '护甲在回合开始时清零，敌人的护甲会累积。击败敌人后休整、拿三选一奖励，再在分支地图上选下一站。': 'Your Block resets at turn start; enemy Block accumulates. After winning, rest, pick one of three rewards, then choose your next node on the map.',
    '商店买卡与遗物、篝火休息或升级牌、奇遇以风险换回报——右上角随时可看牌组。': 'Buy cards and relics at shops, rest or upgrade at campfires, trade risk for reward at events — view your deck from the top-right anytime.',
    '药水与首领遗物': 'Potions & Boss Relics', '战斗中点 HUD 的药水槽即可使用，药水效果各异（伤害、治疗、能量、护甲、灼痕、潮息、破夜等），以实际持有的图标与说明为准。击败首领后可从三件首领遗物中选一件，强力但带代价。': 'Click a potion slot in the HUD during battle to use it; effects vary (damage, heal, energy, block, scorch, tide, eclipse...), so read the icon and tooltip of the potion you hold. After defeating a boss, choose one of three boss relics: powerful but costly.',
    '设置（右上齿轮）可调三条音量、静音与动画强度；祝你在三幕征程的尽头击败无昼之王！': 'The gear in the top-right adjusts the three volume sliders, mute, and animation; good luck defeating the Sunless King at the end of the three acts!',
    '欢迎来到烬誓之旅！': 'Welcome to Ember Oath!',
    '余烬为火，誓约为刃。': 'Embers are fire; oaths are blades.', '伤害计算': 'Damage Math', '回合与出牌': 'Turns & Playing Cards',
    '音量与动画强度即时生效，并复用存档里的 settings 字段持久化': 'Volume and animation apply immediately and persist in the save settings field',
    '与右上角声音按钮同步': 'Synced with the sound button at top-right', '全开：完整演出、环境灰烬、粒子与屏震': 'Full: complete effects, ambient embers, particles, screen shake',
    '精简：关闭环境动效，粒子与屏震减半，保留出牌与受击基础演出': 'Lite: no ambient effects, half particles and shake, keeps core play/hit effects',
    '关闭：无动画、无粒子、无屏震、无入场标题卡': 'Off: no animation, particles, shake, or intro card', '全开：完整演出；精简：关闭环境动效并减半粒子与屏震；关闭：无动画': 'Full: complete effects; Lite: no ambient effects, half particles/shake; Off: none',
    '切换界面语言，即时生效并写入存档 settings.lang': 'Switch UI language; applies immediately and saves to settings.lang',
    '蓝橙高对比配色，攻击 / 防御 / 减益状态同时保留文字与图标区分': 'Blue-orange high-contrast palette; attack / defense / debuff states keep text and icon labels',
    '整体缩放界面元素，触屏小屏设备可放大操作区': 'Scale all UI elements; enlarge controls on small touchscreens',
    '颜色友好配色': 'Colorblind Palette', '屏幕暗角': 'Vignette',
    /* ---- 首轮扫描补充 ---- */
    '中文': 'Chinese', '征程': 'Runs', ' 胜 / ': ' wins / ', ' 局': ' runs', '局': 'runs', '需 ': 'Need ', '胜解锁': ' wins to unlock', '解锁': 'unlock',
    '（当前 ': ' (current ', ' 胜）': ' wins)', '伊瑟兰': 'Iselan', '薇拉': 'Vera', '莫恩': 'Morn', ' 费 · ': ' cost · ', ' 费': ' cost', '｜': ' | ',
    '半血狂怒': 'Half-HP Enrage', '半血': 'Half-HP', '给予敌人': 'Apply to enemy', '首领遗物三选一': 'Choose one Boss Relic', '未完成的征程': 'Unfinished Run',
    '空格 / T': 'Space / T', '药水栏': 'Potions', '战斗中点击使用': 'click to use in battle', ' 格': ' slots', '查看牌组': 'View Deck', '费用': 'Cost ',
    '已通关': 'Cleared', '挑战失败': 'Failed', '未挑战': 'Not attempted', '· 回合': ' · turns', '· 回合': ' · turns',
    'Common': 'Common', 'Elite': 'Elite', 'Boss': 'Boss', '购买 · ': 'Buy · ', '幕': ' Act',
    '血契圣杯：战斗胜利后不再休整回复生命（': 'Chalice of Blood: no rest heal after victory (', '已赢 ': 'Won ', ' 场战斗': ' battles', ' 战 · 伤害 ': ' battles · Damage ',
    ' 回合 · ': ' Turns · ', ' 张）': ' cards)', '张）': ' cards)', '场战斗': ' battles', '已赢': 'Won ',
    /* ---- 动态杂项 ---- */
    '已生成随机种子': 'Random seed generated: ', '，点击「用此种子开始」。': '. Click "Start with Seed".',
    '无效输入：请输入 1–4294967295 的种子数字，或粘贴 CB1.9ix.k0 形式的分享码。': 'Invalid input: enter a seed number 1–4294967295, or paste a share code like CB1.9ix.k0.',
    '输入 1–4294967295 的种子数字，或粘贴分享码（如': 'Enter a seed 1–4294967295 or paste a share code (e.g. ', '数字种子 或 CB1.9ix.k0': 'Numeric seed or CB1.9ix.k0',
    '，会同时指定角色与进阶）。': ', which also sets character and Ascension).',
    '（可在标题「自定义种子」中粘贴重玩）': ' (paste in Title > Custom Seed to replay)', '当前征程分享码：': 'Current run share code: ', '最近一局分享码：': 'Last run share code: ',
    '分享码：': 'Share code: ', '已解锁': 'Unlocked', '未解锁': 'Locked', '已解锁 · ': 'Unlocked · ', '项 · ': ' items · ', '最近 ': 'Recent ', ' / 20 局': ' / 20 runs', '已解锁 ': 'Unlocked ',
    '还没有已完成的对局。通关或败北后，战绩会记录在这里（最多 20 局）。': 'No completed runs yet. Results are recorded here after victory or defeat (up to 20 runs).',
    '还没有历史对局：完成一局后会在这里显示可分享的分享码。': 'No run history yet: a shareable code appears here after finishing a run.',
    '尚未解锁，已按当前上限': 'Locked; clamped to current max', '（分享码进阶': ' (share code Asc ', '开局）': ')', '通关时保持满血': 'Clear at full HP', '通关时持有 5 件或更多遗物': 'Clear with 5+ relics',
    '通关时牌组达到 30 张': 'Reach a 30-card deck at clear', '通关时携带 300 枚或更多金币': 'Carry 300+ gold at clear', '单次造成 30 点或更高伤害': 'Deal 30+ damage in one hit',
    '在 20 回合以内通关': 'Clear within 20 turns', '在最高进阶 5 通关': 'Clear at max Ascension 5', '在进阶 3 或更高难度通关': 'Clear at Ascension 3+', '在进阶 1 或更高难度通关': 'Clear at Ascension 1+',
    '完成每日挑战并通关': 'Complete the Daily Challenge', '首次通关一次征程': 'Win a run for the first time', '击败第一幕首领，踏入永夜王庭': 'Defeat Act 1 boss and enter the Eternal Night Court',
    '使用烬誓骑士通关': 'Clear with the Ember Knight', '使用灰烬法师通关': 'Clear with the Ash Mage', '使用骸骨使徒通关': 'Clear with the Bone Apostle',
    '初尝胜果': 'First Taste of Victory', '余烬行者': 'Ember Walker', '誓约之剑': 'Oathblade', '不灭余烬': 'Undying Ember', '白骨荆棘': 'Bone & Thorn', '进阶勇者': 'Ascendant Hero',
    '进阶大师': 'Ascension Master', '进阶传说': 'Ascension Legend', '每日征服者': 'Daily Conqueror', '一击三十': 'Thirty in One', '牌组收藏家': 'Deck Collector',
    '遗物猎人': 'Relic Hunter', '疾风征程': 'Swift Journey', '毫发无伤': 'Unscathed', '富甲一方': 'Wealthy',
    '🏆 新成就：': '🏆 New achievement: ', '新成就：': 'New achievements: ',
    /* ---- v3.1 中期成就 ---- */
    '精英首杀': 'First Elite Kill', '单局击败 1 名精英敌人': 'Defeat 1 elite enemy in a single run',
    '踏入烬海': 'Into the Ember Sea', '抵达第三幕 · 烬海彼岸': 'Reach Act III · The Ember Shore',
    '忍痛割爱': 'Let It Go', '首次在战后三选一中跳过奖励': 'Skip a post-battle reward for the first time',
    '百炼成钢': 'Tempered in Fire', '单局累计升级 3 张牌': 'Upgrade 3 cards in a single run',
    '精简之刃': 'Lean Blade', '通关时牌组不超过 20 张': 'Clear with a deck of 20 cards or fewer',
    '每日一试': 'Daily Attempt', '完成一次每日挑战（无论胜负）': 'Finish a Daily Challenge (win or lose)',
    '使用三名初始角色各通关至少一次': 'Clear once with each of the three starting characters',
    /* ---- v3.1 进阶阶梯说明（标题进阶卡） ---- */
    '标准难度 · 无额外压力': 'Standard · no extra pressure', '生命 +': 'HP +', '全敌攻击 +': 'All enemy attack +',
    '精英攻击 +': 'Elite attack +', '首领攻击 +': 'Boss attack +', '篝火回复 −': 'Campfire heal −', '精英出现率上调': 'Elite rate up',
    /* ---- v3.1 灰烬行者解锁 ---- */
    '击败第一幕首领解锁': 'Beat Act I boss to unlock', '击败第一幕首领后解锁': 'Unlocks after beating the Act I boss',
    '击败第一幕首领后解锁；通关第二幕可先读幕间。': 'Unlocks after defeating the Act I boss; clear Act II to read the Interlude first.',
    '击败第一幕首领解锁灰烬行者；通关第二幕可读幕间': 'Defeat the Act I boss to unlock the Ash Wanderer; clear Act II to read the Interlude',
    '灰烬行者已解锁 · 幕间可回看': 'Ash Wanderer unlocked · Interlude replayable',
    '击败第一幕首领后解锁灰烬行者（通关第二幕可先读幕间）': 'Defeat the Act I boss to unlock the Ash Wanderer (clear Act II to read the Interlude first)',
    '新角色解锁': 'New character unlocked', '击败第一幕首领 · 标题角色栏可选': 'Beat the Act I boss · selectable on the title screen',
    /* ---- v3.1 余烬残忆 / 守誓者的祝福 ---- */
    '余烬残忆': 'Ember Memory', '起始备选牌': 'Starter Sidegrade', '启程药水': 'Departure Potion', '余烬残页补录': 'Ember Page Backfill',
    '守誓者的祝福': "Oathkeeper's Blessing", '已启用': 'Active', '已收录': 'Archived', '已开启': 'On', '关闭祝福': 'Turn off',
    '余烬残忆不足': 'Not enough Ember Memory', '已启用：每局开局随机 1 瓶药水': 'Active: 1 random potion at run start',
    '启程药水 · 每局开局随机 1 瓶': 'Departure potion · 1 random potion at run start',
    '每局结算：到达层数 × 2 + 击败精英 × 3 + 击败首领 × 5，通关另加 20。失败同样结算；不出售任何永久属性。': 'Settled every run: floors reached × 2 + elites × 3 + bosses × 5, plus 20 on a win. Losses pay out too; no permanent stats are sold.',
    '每角色 2 选 1，用 1 张基础牌横向替换 1 张同定位卡（非纯上位），开局自动生效。': 'Pick 1 of 2 per character: swaps one basic card for a same-role sidegrade (not a strict upgrade), applied at run start.',
    '剧情中已拾取的残页免费收录；错过的可用残忆补录，仅解锁图鉴短篇，不给数值。': 'Pages found in story are archived for free; missed ones can be backfilled with memory. Codex text only, no stats.',
    '连续 2 局在第一幕第 3 层前失败后可选': 'Available after 2 consecutive losses before Act I row 3',
    '开启后本局不计入成就、最佳记录、评级与云端排行；可随时关闭。': 'While on, the run does not count for achievements, records, rating or leaderboards; turn it off anytime.',
    '最大生命 +10%': 'Max HP +10%', '开局额外 1 瓶药水': '+1 potion at start',
    '起始备选牌已替换': 'Starter sidegrade applied', '启程药水 +': 'Departure potion +',
    '守誓者的祝福：最大生命 +10%': "Oathkeeper's Blessing: max HP +10%", '守誓者的祝福：额外 1 瓶药水': "Oathkeeper's Blessing: +1 potion",
    '（本局不计成就与评级）': ' (not counted for achievements or rating)', '祝福局不计评级': 'Blessing run: no rating',
    '守誓者的祝福局：本局不计入成就、最佳记录、评级与云端排行。': "Oathkeeper's Blessing run: not counted for achievements, records, rating or leaderboards.",
    '断誓斩 替换 1 张 暗影重击': 'Oathbreak Slash replaces 1 Shadow Smash', '蓄力重斩 替换 1 张 裂空双斩': 'Charged Cleave replaces 1 Riftslash',
    '狱火烙印 替换 1 张 余烬飞弹': 'Hellfire Brand replaces 1 Ember Bolt', '余火壁垒 替换 1 张 黑曜壁垒': 'Ember Wall replaces 1 Obsidian Wall',
    '棘刃 替换 1 张 斩魂': 'Thornblade replaces 1 Soulcut', '荆棘王庭 替换 1 张 铁壁反震': 'Thorn Court replaces 1 Ironwall Counter',
    '破夜之刃 替换 1 张 斩魂': 'Nightbreaker Blade replaces 1 Soulcut', '逆潮步 替换 1 张 黑曜壁垒': 'Countertide Step replaces 1 Obsidian Wall',
    /* ---- 角色 ---- */
    '烬誓骑士': 'Ember Knight', '灰烬法师': 'Ash Mage', '骸骨使徒': 'Bone Apostle', '烬誓骑士·伊瑟兰': 'Ember Knight · Iselan', '灰烬法师·薇拉': 'Ash Mage · Vera', '骸骨使徒·莫恩': 'Bone Apostle · Morn',
    '均衡：标准 24 张初始牌组，无额外被动': 'Balanced: standard 24-card starter deck, no extra passive',
    '灼烧流：初始牌组偏灼烧；敌人回合结束时每层灼烧额外 +1 伤害': 'Burn build: starter deck leans Burn; each Burn stack deals +1 extra damage at enemy turn end',
    '荆棘吸血流：精简吸血与荆棘牌组（24 张）；每场战斗开始获得 1 层荆棘': 'Thorns & Drain build: compact drain/thorns deck (24 cards); start each battle with 1 Thorns',
    '烬誓骑士 · 伊瑟兰 —— 七层分支征程，直抵骸骨魔王': 'Ember Knight · Iselan — a seven-floor branching journey to the Bone Lord',
    '暗黑哥特 · 回合制卡牌': 'Dark Gothic · Turn-Based Card Battler', '卡牌战斗 · 烬誓骑士的征程': 'Card Battle · Ember Knight\'s Journey',
    /* ---- v2.1 主菜单重构新增短标签 ---- */
    '烬誓之旅': 'EMBER OATH', '均衡': 'Balanced', '标准牌组': 'Standard Deck', '灼烧流': 'Burn Build', '灼烧 +1': 'Burn +1',
    '荆棘吸血': 'Thorns & Drain', '开局荆棘 +1': 'Thorns +1 at start', '启程配置': 'Loadout', '可挑战': 'Available',
    '灰烬法师 · 薇拉 —— 七层分支征程，直抵骸骨魔王': 'Ash Mage · Vera — a seven-floor branching journey to the Bone Lord',
    '骸骨使徒 · 莫恩 —— 七层分支征程，直抵骸骨魔王': 'Bone Apostle · Morn — a seven-floor branching journey to the Bone Lord',
    ' —— 七层分支征程，直抵骸骨魔王': ' — a seven-floor branching journey to the Bone Lord',
    '三幕分支征程，直抵无昼之王': 'three-act branching journey to the Sunless King',
    ' —— 三幕分支征程，直抵无昼之王': ' — a three-act branching journey to the Sunless King',
    '烬誓骑士 · 伊瑟兰 —— 三幕分支征程，直抵无昼之王': 'Ember Knight · Iselan — a three-act branching journey to the Sunless King',
    '灰烬法师 · 薇拉 —— 三幕分支征程，直抵无昼之王': 'Ash Mage · Vera — a three-act branching journey to the Sunless King',
    '骸骨使徒 · 莫恩 —— 三幕分支征程，直抵无昼之王': 'Bone Apostle · Morn — a three-act branching journey to the Sunless King',
    '灰烬行者 · 灰烬行者 —— 三幕分支征程，直抵无昼之王': 'Ash Wanderer — a three-act branching journey to the Sunless King',
    '灰烬行者 —— 三幕分支征程，直抵无昼之王': 'Ash Wanderer — a three-act branching journey to the Sunless King',
    /* ---- v2.2 局内退出回主界面 / 续局入口 ---- */
    '返 回 主 界 面': 'MAIN MENU', '返回主界面': 'Main Menu',
    '保存并返回主界面': 'Save & Return to Menu', '放弃本局并返回主界面': 'Abandon Run & Return to Menu', '继续游戏': 'Resume Game',
    '当前征程进度会自动保存，可随时从主界面「继续征程」恢复本局。': 'Run progress is saved automatically. Resume it anytime from the main menu.',
    '放弃将清除当前存档并回到主界面（不记入历史对局），已获得的胜场与成就保留。': 'Abandoning clears the current save and returns to the main menu (not recorded in run history); wins and achievements are kept.',
    '继 续 征 程': 'CONTINUE RUN',
    /* ---- 敌人 ---- */
    '狂乱骨犬': 'Frenzied Bone Hound', '幽铠守卫': 'Spectral Guard', '骸骨魔王·莫尔葛': 'Bone Lord · Molge', '骸骨魔王': 'Bone Lord', '莫尔葛': 'Molge',
    '噬魂幽影': 'Soul-Eater Shade', '泣血怨灵': 'Blood-Weeping Wraith', '余烬祭司': 'Ember Cultist', '血月女祭司': 'Blood Moon Priestess',
    '永夜女皇·薇尔': 'Eternal Night Queen · Viel', '永夜女皇': 'Eternal Night Queen', '薇尔': 'Viel', '蚀日魔君·阿撒兹': 'Eclipse Demon Lord · Azazel', '蚀日魔君': 'Eclipse Demon Lord', '阿撒兹': 'Azazel',
    '火蔷薇': 'Blood Rose', '血蔷薇': 'Blood Rose',
    '狂怒': 'Enrage', '铁壁狂怒': 'Iron Rage', '魔王狂怒': 'Bone Lord\'s Rage', '幽影狂怒': 'Shade\'s Rage', '怨灵狂怒': 'Wraith\'s Rage', '献祭狂怒': 'Sacrifice Rage',
    '血月狂怒': 'Blood Moon Rage', '永夜狂怒': 'Eternal Night Rage', '蚀日狂怒': 'Eclipse Rage',
    '半血狂怒：获得 3 层力量（攻击 +3）': 'Half-HP Enrage: gain 3 Strength (attack +3)', '半血狂怒：荆棘 +2，获得 2 层力量': 'Half-HP Enrage: +2 Thorns, gain 2 Strength',
    '半血狂怒：获得 2 层力量': 'Half-HP Enrage: gain 2 Strength', '半血狂怒：获得 2 层力量（攻击 +2）': 'Half-HP Enrage: gain 2 Strength (attack +2)',
    '半血狂怒：获得 2 层力量，获得 2 层荆棘': 'Half-HP Enrage: gain 2 Strength and 2 Thorns', '半血狂怒：获得 3 层力量，获得 2 层荆棘': 'Half-HP Enrage: gain 3 Strength and 2 Thorns',
    '撕咬': 'Bite', '狂吠': 'Howl', '劈砍': 'Cleave', '重击': 'Heavy Blow', '噬魂爪': 'Soul Claw', '护甲': 'Block', '暗影披风': 'Shadow Cloak', '血泣': 'Blood Weep', '幽纱': 'Ghost Veil',
    '哀嚎': 'Wail', '灼印': 'Scorch Mark', '灰幕': 'Ash Veil', '咒缚': 'Hex Bind', '血月斩': 'Blood Moon Slash', '祭礼帷幕': 'Ritual Veil', '低语诅咒': 'Whispered Curse',
    '永夜斩': 'Eternal Night Slash', '星幕': 'Star Curtain', '梦魇': 'Nightmare', '蚀日斩': 'Eclipse Slash', '黑曜帷幕': 'Obsidian Curtain', '日蚀诅咒': 'Solar Eclipse Curse', '虚弱': 'Weak',
    /* ---- 卡牌名 / 标签 / 风味 ---- */
    '斩魂': 'Soul Sever', '斩击': 'Slash', '断魂之刃，斩尽邪祟。': 'A blade that parts the soul and cleanses all evil.',
    '裂空双斩': 'Skyrend Double Slash', '连击': 'Double Strike', '刀光交错，裂空成痕。': 'Crossed blades leave scars across the sky.',
    '余烬飞弹': 'Ember Bolt', '灼魂': 'Soul Burn', '不灭余烬，追魂索命。': 'Undying embers hunt the soul.',
    '暗影重击': 'Shadow Smash', '暗影凝锋，一击碎骨。': 'Shadow hardens into an edge that shatters bone.',
    '噬魂之触': 'Soul-Devouring Touch', '吸魂': 'Soul Drain', '触之魂灭，噬之身枯。': 'One touch consumes the soul and withers the body.',
    '黑曜壁垒': 'Obsidian Bulwark', '护盾': 'Shield', '黑曜为壁，万法不侵。': 'Obsidian walls turn away all arts.',
    '厄运印记': 'Mark of Doom', '易伤': 'Vulnerable', '厄运缠身，创口难愈。': 'Cursed by ill fortune, wounds never heal.',
    '猩红契约': 'Crimson Pact', '以血立誓，力破万钧。': 'An oath sworn in blood grants boundless might.',
    '血月契约': 'Blood Moon Pact', '战术': 'Tactics', '血月为证，攻守易势。': 'Under the blood moon, offense and defense trade places.',
    '灵泉涌动': 'Spirit Spring', '涌泉': 'Spring', '灵泉自虚空涌流不息。': 'A spirit spring flows endlessly from the void.',
    '灵魂汲取': 'Soul Siphon', '回能': 'Energy Gain', '渴饮魂火，重燃余力。': 'Drink soulfire to restore your strength.',
    '狱火烙印': 'Hellfire Brand', '烙入骨血的余火，久久不熄。': 'Embers branded into bone never fade.',
    '灰烬风暴': 'Ashen Storm', '灰烬卷成风暴，吞没残躯。': 'Ashes rise into a storm that swallows all.',
    '焚心咒印': 'Heartburn Sigil', '以心头血为引，焚尽敌魂。': 'Heartblood fuels a flame that burns the enemy soul.',
    '血饮之刃': 'Blood-Drinking Blade', '吸血': 'Drain', '刃饮敌血，反哺己身。': 'The blade drinks enemy blood to mend its wielder.',
    '噬血狂潮': 'Bloodthirst Tide', '血色潮汐之下，无人幸免。': 'Beneath the crimson tide, none are spared.',
    '荆棘甲胄': 'Thorn Mail', '缠身荆棘，触之即伤。': 'Thorns coil around you, wounding any who touch.',
    '铁壁反震': 'Ironwall Rebound', '铸铁为壁，以震来敌。': 'Forge iron into a wall and shock attackers.',
    '蓄势待发': 'Charging Up', '弓满未发，其势千钧。': 'A drawn bow holds a thousand pounds of force.',
    '蓄力重斩': 'Charged Cleave', '蓄势一斩，开山裂石。': 'One charged strike splits mountains and stone.',
    '燃魂': 'Soul Ignite', '焚尽一缕魂火，换取片刻锋芒。': 'Burn a wisp of soulfire for a moment of edge.',
    '破釜沉舟': 'Burn the Boats', '退路已断，唯有一战。': 'No retreat left — only the fight.',
    '绝杀': 'Final Strike', '一击定生死，再无回头。': 'One strike decides life and death.',
    '余烬回响': 'Ember Echo', '余火低鸣，在灰烬里唤回旧日的回响。': 'Embers hum, echoing old days from the ashes.',
    '余火壁垒': 'Ember Bulwark', '余火为壁，触者自焚。': 'A wall of lingering flame burns those who touch it.',
    '棘刃': 'Thorn Blade', '刃上生棘，伤敌亦护己。': 'Thorns on the blade wound foes and guard the wielder.',
    '反甲冲锋': 'Thorn Charge', '披棘而进，撞碎一切来敌。': 'Charge in thorns and shatter every foe.',
    '血镰': 'Blood Scythe', '弯镰过处，血色成潮。': 'Where the sickle sweeps, blood rises like a tide.',
    '血月盛宴': 'Blood Moon Feast', '血月高悬，此宴无归。': 'Under the hanging blood moon, this feast has no return.',
    '荆棘王庭': 'Thorn Court', '荆棘加冕，王座之下无人幸免。': 'Crowned in thorns — none are spared beneath the throne.',
    '蓄能壁垒': 'Charge Bulwark', '守中藏势，一击待发。': 'Hold position, gather force, and await one strike.',
    '铁誓': 'Iron Oath', '以铁为誓，寸步不让。': 'Sworn in iron — not one step back.',
    /* ---- 遗物 / 药水 / 首领遗物 ---- */
    '余烬王冠': 'Ember Crown', '每场战斗开始时获得 2 点护甲。': 'Start each battle with 2 Block.',
    '疾风翎羽': 'Swift Feather', '每回合多抽 1 张牌。': 'Draw 1 extra card each turn.',
    '战牙': 'War Fang', '每回合第一张攻击牌伤害 +2。': 'First Attack each turn deals +2 damage.',
    '魂火提灯': 'Soulfire Lantern', '每场战斗第一回合额外获得 1 点能量。': 'Gain 1 extra Energy on the first turn of each battle.',
    '棘心护符': 'Thornheart Charm', '每场战斗开始时获得 2 层荆棘。': 'Start each battle with 2 Thorns.',
    '血蔷薇': 'Blood Rose', '战斗胜利后的休整额外回复 4 点生命。': 'Resting after a victory heals 4 extra HP.',
    '灰烬之心': 'Ashen Heart', '每回合能量 +1；每场战斗开始时失去 4 点生命（不会因此致死）。': '+1 Energy each turn; lose 4 HP at the start of each battle (cannot kill you).',
    '泰坦之握': 'Titan\'s Grip', '每回合第一张攻击牌伤害 +4；每回合少抽 1 张牌。': 'First Attack each turn deals +4 damage; draw 1 fewer card each turn.',
    '血契圣杯': 'Chalice of Blood', '每场战斗开始时获得 2 层力量；战斗胜利后不再休整回复生命。': 'Start each battle with 2 Strength; no longer heal when resting after battle.',
    '火焰药剂': 'Fire Flask', '对敌人造成 12 点伤害（先扣护甲）。': 'Deal 12 damage to the enemy (hits Block first).',
    '治疗药剂': 'Healing Brew', '回复 20 点生命（不超过上限）。': 'Heal 20 HP (up to max).',
    '迅捷药剂': 'Swift Tonic', '本回合获得 2 点能量。': 'Gain 2 Energy this turn.',
    '铁肤药剂': 'Iron Skin', '获得 10 点护甲。': 'Gain 10 Block.',
    '普通遗物｜': 'Common Relic | ', '首领遗物｜': 'Boss Relic | ', '· 当前金币': ' · Gold: ', '魂火': 'Soulfire',
    /* ---- 事件 ---- */
    '石坛上的裂痕渗出暗红微光，低语着以血易力的古老契约。': 'Cracks in the altar seep with dark red light, whispering an old pact of blood for power.',
    '献出 8 点生命': 'Offer 8 HP', '随机获得一张稀有卡牌（破釜沉舟 / 绝杀 / 血月盛宴 / 荆棘王庭）': 'Gain a random rare card (Burn the Boats / Final Strike / Blood Moon Feast / Thorn Court)',
    '转身离开': 'Walk Away', '什么也不会发生': 'Nothing happens', '一只镶着铜钉的旧匣子，锁孔里透出微弱的金光。': 'An old bronze-studded box glows faintly from its keyhole.',
    '押上 20 金币': 'Bet 20 Gold', '五成概率赢得一件未拥有遗物，否则只拿回 5 金': '50% chance to win an unowned relic, otherwise get only 5 gold back',
    '收手离开': 'Cash Out', '不冒任何风险': 'Take no risk', '将熄未熄的圣火仍在跳动，仿佛愿意赠予旅人最后一点馈赠。': 'A dying sacred flame still flickers, as if offering a traveler one last gift.',
    '俯身祈祷': 'Kneel and Pray', '免费获得一件未拥有遗物（若已集齐则获得 30 金）': 'Gain an unowned relic for free (30 gold if all collected)',
    '不予打扰': 'Leave It Be', '石缝间淌出一泓清冷的泉水，映着不属于此处的月光。': 'A cool spring trickles between stones, reflecting moonlight not of this place.',
    '掬水饮下': 'Drink from Hands', '回复 15 点生命（不超过上限）': 'Heal 15 HP (up to max)',
    '匣子弹开，只滚出 5 枚金币——这次赌输了。': 'The box pops open with only 5 gold — you lost the bet.', '匣子里没有遗物，只有 40 金币叮当作响。': 'No relic inside, only 40 clinking gold.',
    '圣坛已无更多馈赠，只留下 30 金币。': 'The shrine has no more gifts, leaving only 30 gold.', '匣子开了——你赢得了遗物「': 'The box opens — you won the relic "',
    '」，落入你的行囊。': '" into your pack.', '石坛吞下你的血，': 'The altar drinks your blood, ', '圣火化作遗物「': 'The sacred flame becomes the relic "',
    '你转身离开，夜色重新合拢。': 'You walk away as the night closes in.', '泉水清冽，回复': 'Cool spring water restores ', '化作余烬落入牌组（生命 -': 'turns to embers in your deck (HP -',
    '余火低鸣，在灰烬里唤回旧日的回响。': 'Embers hum, reviving old echoes in the ash.', '获得 10 点护甲。': 'Gain 10 Block.', '回复 20 点生命（不超过上限）。': 'Heal 20 HP (up to max).',
    /* ---- 卡牌描述动态片段 ---- */
    '造成 ': 'Deal ', ' 点伤害（无视护甲），随后层数 -1': ' damage (ignores Block), then stacks -1', ' 点伤害（先扣其护甲）': ' damage (hits Block first)', ' 点伤害': ' damage',
    '，回复等量生命': ', heal equal HP', '，回复': ', heal ', '%伤害的生命': '% of damage as HP', ' 点护甲。获得 ': ' Block. Gain ', ' 层荆棘。': ' Thorns.',
    ' 点护甲。': ' Block.', ' 点力量。给予敌人 ': ' Strength. Apply ', ' 层易伤。': ' Vulnerable.', ' 点力量。': ' Strength.', ' 层灼烧。': ' Burn.',
    ' 层蓄力（下一张攻击牌伤害 ×2）。': ' Charge (next Attack deals ×2 damage).', ' 点能量。': ' Energy.', '抽 ': 'Draw ', ' 张牌。': ' cards.', '消耗。': 'Exhaust.',
    ' 层力量。': ' Strength.', ' 层虚弱。': ' Weak.', ' 层护甲': ' Block', '攻击牌': 'Attack card', ' 点伤害': ' damage',
    '下一招为自身获得': 'Next: gain ', '下一招对玩家造成': 'Next: deal ', '下一招给予玩家': 'Next: apply player ', '下一张攻击牌伤害 ×2，每张消耗 1 层': 'Next Attack deals ×2 damage; consumes 1 stack',
    '（常驻，不随回合衰减）': ' (permanent, does not decay)', '；该单位回合结束 -1': '; -1 at end of that unit\'s turn', '受到的攻击伤害 ×': 'Attack damage taken ×', '造成的攻击伤害 ×': 'Attack damage dealt ×',
    '（向下取整）；该单位回合结束 -1': ' (rounded down); -1 at end of that unit\'s turn', '受到攻击牌命中时，对攻击者反弹': 'When hit by an Attack, retaliate for ', '每段攻击伤害 +': ' damage per hit +',
    '每回合第一张攻击牌伤害 +2。': 'First Attack each turn deals +2 damage.', '每回合第一张攻击牌伤害 +4。': 'First Attack each turn deals +4 damage.',
    '每回合能量 +1；每场战斗开始时失去 4 点生命（不会因此致死）。': '+1 Energy each turn; lose 4 HP at battle start (cannot kill you).',
    '每场战斗开始时获得 2 层力量；战斗胜利后不再休整回复生命。': 'Start each battle with 2 Strength; no longer heal when resting after battle.',
    '每场战斗开始时获得 2 层荆棘。': 'Start each battle with 2 Thorns.', '每场战斗开始时获得 2 点护甲。': 'Start each battle with 2 Block.',
    '每场战斗第一回合额外获得 1 点能量。': 'Gain 1 extra Energy on the first turn of each battle.', '战斗胜利后的休整额外回复 4 点生命。': 'Resting after victory heals 4 extra HP.',
    '每回合多抽 1 张牌。': 'Draw 1 extra card each turn.', '本回合获得 2 点能量。': 'Gain 2 Energy this turn.',
    '半血狂怒：获得 2 层力量': 'Half-HP Enrage: gain 2 Strength', '半血狂怒：获得 3 层力量': 'Half-HP Enrage: gain 3 Strength', '半血狂怒：荆棘 +2，获得 2 层力量': 'Half-HP Enrage: +2 Thorns, gain 2 Strength',
    '当前幕：': 'Current Act: ', ' / ': ' / ', '· 生命': ' · HP', '· 金币': ' · Gold', '· 护甲': ' · Block', '护甲 +': 'Block +', '护甲 -': 'Block -', '力量 +': 'Strength +',
    '战牙 +': 'War Fang +', '灼烧 -': 'Burn -', '荆棘 -': 'Thorns -', '生命 -': 'HP -', '力量 +': 'Strength +', '蓄力 ×2': 'Charge ×2', '护甲击碎': 'Block Broken', '护甲 +': 'Block +',
    '获得': 'Gain ', '回复': 'Heal ', '造成': 'Deal ', '生命': 'HP', '敌方生命 +': 'Enemy HP +', '生命（': 'HP (', '生命（': 'HP (', '：回复': ': Heal ', '：获得': ': Gain ', '：对敌人造成': ': Deal ', '：本回合获得': ': Gain this turn ',
    '张牌。': ' cards.', ' 层虚弱。': ' Weak.', ' 层易伤。': ' Vulnerable.', ' 层灼烧。': ' Burn.', ' 层荆棘。': ' Thorns.', ' 点力量。': ' Strength.', ' 点能量。': ' Energy.', ' 点护甲。': ' Block.',
    '选择下一站': 'Choose next stop', '当前金币': 'Current Gold', '：获得药水': ': Gain potion', '已获得药水': 'Potion gained', '已获得遗物': 'Relic gained',
    /* ---- 设置提示 ---- */
    '设置（音量 / 动画强度）': 'Settings (volume / animation)', '声音开关（M）': 'Sound (M)', '切换卡牌数值组：A 组=10.0s 画面读数，B 组=23–25s 画面读数（Tab）': 'Toggle card value set: Set A = 10.0s reading, Set B = 23–25s reading (Tab)',
    '（点击或按 Tab 切换）': ' (click or press Tab)', '10.0s 无状态画面读数': '10.0s neutral reading', '23–25s / 43.6s 画面读数': '23–25s / 43.6s reading', 'A 组': 'Set A', 'B 组': 'Set B', '—— 无状态 ——': '— Neutral —',
    '· 烬誓骑士': ' · Ember Knight', '—— 七层分支征程，直抵骸骨魔王': '— Seven-floor branching journey to the Bone Lord',
    /* ---- 商店 / 篝火 / 奖励 ---- */
    '休整回复 30% 生命，或锻造升级一张牌': 'Rest to heal 30% HP, or forge to upgrade a card', '休息回复 30% 生命，或锻造升级一张牌': 'Rest to heal 30% HP, or forge to upgrade a card',
    '用金币购买卡牌与遗物，也可花钱删牌': 'Buy cards and relics with gold, or pay to remove a card',
    '普通战斗：胜利获得金币与卡牌奖励': 'Normal battle: win gold and a card reward', '精英战斗：胜利后三选一获得首领遗物': 'Elite battle: choose one of three boss relics after victory',
    '未知事件：以血换牌、赌运气、白得遗物或泉水疗伤': 'Unknown event: trade blood for cards, gamble, find a relic, or heal at a spring',
    '本幕首领：击败后完成征程': 'Act Boss: defeat to clear this act', '幕间休整': 'Intermission', '选择一张卡牌加入牌组': 'Choose a card to add to your deck',
    '· 胜利奖励': ' · Victory Reward', '· 当前金币': ' · Current Gold', '免费休息': 'Free Rest', '免费锻造': 'Free Forge', '已休息': 'Rested', '已锻造': 'Forged',
    '生命已满，休息只解除疲惫。': 'HP is full; resting only eases fatigue.', '已休息，回复 ': 'Rested, healed ', '生命': 'HP', '继续前进': 'Continue',
    '选择一件首领遗物（强力但带代价）': 'Choose one boss relic (powerful but costly)', '精英的宝物箱开启——选择一件首领遗物（强力但带代价）': 'The elite\'s chest opens — choose one boss relic (powerful but costly)',
    '战利品': 'Loot', '金币：商店购买用': 'Gold: used in shops', '胜利！': 'Victory!', '败北……': 'Defeat...', '胜利': 'Victory', '败北': 'Defeat',
    '战斗胜利！选择一张卡牌加入牌组': 'Victory! Choose a card to add to your deck', '战斗胜利！': 'Victory! ',
    /* ---- 其他 ---- */
    '点击选择': 'Click to select', '已选中': 'Selected', '取消选中': 'Deselect', '（已通过）': ' (cleared)', '已通过': 'Cleared', '起点': 'Start',
    '休整': 'Rest', '锻造': 'Forge', '升级': 'Upgrade', '已升级': 'Upgraded', '移除': 'Remove', '确认': 'Confirm', '取消': 'Cancel',
    '本回合': 'This turn', '下一招': 'Next move', '敌方': 'Enemy', '玩家': 'Player', '回合开始': 'Turn Start', '回合结束': 'Turn End',
    '评分': 'Score', '牌组数量': 'Deck Size', '牌组 ': 'Deck ', '层数': 'Stacks', '固定': 'Fixed', '随机': 'Random',
    '未拥有': 'Not owned', '已拥有': 'Owned', '金币不足': 'Not enough gold', '已集齐': 'All collected',
    '普通': 'Common', '稀有': 'Rare', '史诗': 'Epic', '传说': 'Legendary', '普通遗物': 'Common Relic', '首领遗物': 'Boss Relic',
    '目录': 'Catalog', '卡牌': 'Cards', '敌人': 'Enemies', '角色': 'Characters', '遗物': 'Relics', '药水': 'Potions',
    '全部': 'All', '筛选': 'Filter', '已选择': 'Selected', '需要': 'Requires', '免费': 'Free',
    '本回合能量 +1；每场战斗开始时失去 4 点生命（不会因此致死）。': '+1 Energy each turn; lose 4 HP at battle start (cannot kill you).',
    '删除存档': 'Delete Save', '读取存档': 'Load Save', '保存': 'Save', '返回': 'Back', '返回标题': 'Back to Title', '继续': 'Continue',
    '准备就绪': 'Ready', '正在加载': 'Loading', '加载中': 'Loading', '音乐': 'Music', '音效': 'SFX', '环境音': 'Ambient',
    '第 1 / 7 层': 'Floor 1 / 7', '第 2 / 7 层': 'Floor 2 / 7', '第 3 / 7 层': 'Floor 3 / 7', '第 4 / 7 层': 'Floor 4 / 7', '第 5 / 7 层': 'Floor 5 / 7', '第 6 / 7 层': 'Floor 6 / 7', '第 7 / 7 层': 'Floor 7 / 7',
    '· 生命': ' · HP',
    /* v2.0 R7：可选云端设置 / 排行榜（v3.1 #19 P2-05：明确标为实验性 · 可选） */
    '云端战绩（实验性 · 可选，单机默认不用）': 'Cloud records (experimental · optional, off by default)',
    '云端战绩 · 昵称（实验性 · 可选）': 'Cloud Records · Nickname (experimental · optional)',
    '实验性 · 可选：默认关闭，仅 http/https 部署且开启并填写昵称后启用；离线或失败自动回落本地': 'Experimental · optional: off by default. Enabled only on http/https after turning it on and entering a nickname; falls back to local when offline or on failure',
    '云端战绩（可选）': 'Cloud Records (optional)', '云端战绩': 'Cloud Records',
    '昵称（1–32 字）': 'Nickname (1-32 chars)',
    '上传存档': 'Upload Save', '下载存档': 'Download Save', '排行榜': 'Leaderboard', '排 行 榜': 'LEADERBOARD',
    '默认关闭：仅 http/https 部署且开启并填写昵称后启用；离线或失败自动回落本地': 'Off by default: enabled only on http/https with a nickname; falls back to local when offline or failed',
    '已开启：战绩 / 排行榜 / 云存档走可选 Servlet 后端，失败自动回落本地': 'Enabled: runs, leaderboard and cloud saves use the optional Servlet backend; falls back to local on failure',
    '本地单机模式：file:// 下自动禁用云端，全部数据保存在本机': 'Local offline mode: cloud is disabled under file://; all data stays on this device',
    '请填写 1–32 字昵称后使用云端功能': 'Enter a 1-32 char nickname to use cloud features',
    '当前为 file:// 单机模式，云端功能自动禁用': 'Local file:// mode: cloud features are disabled',
    '云端同步已开启': 'Cloud sync enabled', '云端同步未启用（默认离线）': 'Cloud sync disabled (offline by default)',
    '云端同步未启用（默认离线，可回退本地游玩）': 'Cloud sync disabled (offline by default, local play unaffected)',
    '暂无本地存档可上传': 'No local save to upload', '存档已上传云端': 'Save uploaded to cloud',
    '上传失败，已回落本地存档': 'Upload failed, using local save', '云端无存档或读取失败': 'No cloud save or read failed',
    '云端存档损坏，已忽略': 'Corrupted cloud save ignored', '已读取云存档，下次启动/续局生效': 'Cloud save loaded; applies on next launch or resume',
    '读取失败，已保留本地存档': 'Read failed, local save kept', '每日挑战已与服务器同步': 'Daily challenge synced with server',
    '服务器不可用，已回落本地每日挑战': 'Server unavailable, using local daily challenge', '战绩已同步': 'Run submitted',
    '读取中…': 'Loading…', '暂无上榜记录。': 'No records yet.',
    '排行榜读取失败，已保留本地游玩。': 'Leaderboard unavailable; local play unaffected.',
    '未开启云端战绩：设置 → 云端战绩（可选）开启并填写昵称后可用；单机/离线不受影响。': 'Cloud records are off: enable Cloud Records in Settings and enter a nickname; offline play is unaffected.',
    '每日挑战榜 · 前 20 名': 'Daily leaderboard · Top 20', '全服总榜 · 前 20 名': 'All-time leaderboard · Top 20',
    /* v2.1：设置快捷项 / 牌堆查看 / 新手牌原因 / 新 tooltip 标题 */
    '体验快捷项': 'Quick Options', '牌堆查看': 'Pile Viewer',
    '只读查看 · 按 费用 → 类型 → 名称 排序': 'Read-only view · sorted by Cost → Type → Name',
    '减少动态效果：关': 'Reduce Motion: Off', '减少动态效果：开': 'Reduce Motion: On',
    '粒子强度：全开': 'Particles: Full', '粒子强度：精简': 'Particles: Lite', '粒子强度：关闭': 'Particles: Off',
    '与动画强度三档联动，默认跟随系统「减少动态效果」建议值': 'Linked to Animation levels; defaults to the system reduced-motion suggestion',
    '能量不足': 'Not enough energy', '目标无效': 'No valid target',
    '精简：关闭长时雾气/光束等环境动效，粒子与屏震减半，保留标题 ≤24 粒子与出牌基础演出': 'Lite: long ambient fog/beam effects off, particles and screen shake halved, up to 24 title particles and basic play/hit feedback kept',
    '全开：完整演出、环境灰烬、粒子与屏震': 'Full: full effects, ambient embers, particles and screen shake',
    '层数进度与当前遭遇': 'Floor progress & encounter', '空药水栏': 'Empty potion slot',
    '金币：商店购买用': 'Gold: used in shops', '当前幕': 'Current Act',
    '只读查看 · 仅按 费用 → 类型 → 名称 排序，不透露实际抽牌顺序': 'Read-only view · sorted by Cost → Type → Name only; actual draw order is not revealed',
    '查看抽牌堆': 'View draw pile', '查看弃牌堆': 'View discard pile', '已完成': 'Completed', '可前往': 'Available', '当前所在': 'Current', '当前选择': 'Selected',
    /* v2.2 多敌与构筑纵深 */
    '暮刃刺客': 'Duskblade Assassin', '铁誓护卫': 'Iron-Oath Warden', '墓誓祭司': 'Crypt-Oath Priest', '铁誓护卫编队': 'Iron-Oath Escort',
    '暮刃回斩': 'Duskblade Reap', '影步': 'Shadowstep', '割筋': 'Hamstring', '铁誓盾击': 'Oathshield Bash', '结阵': 'Shield Wall',
    '墓誓斩': 'Crypt Oath Slash', '骨帷': 'Bone Veil', '镇魂祷': 'Soul-Calming Prayer', '唤刃': 'Call Blades',
    '暮刃狂怒': 'Duskblade Rage', '铁誓狂怒': 'Iron-Oath Rage', '墓誓狂怒': 'Crypt-Oath Rage',
    '半血狂怒：获得 2 层力量（攻击 +2）': 'Half-HP Enrage: gain 2 Strength (attack +2)',
    '半血狂怒：获得 2 层力量（盾击 +2）': 'Half-HP Enrage: gain 2 Strength (bash +2)',
    '半血狂怒：获得 2 层力量，获得 2 层荆棘': 'Half-HP Enrage: gain 2 Strength and 2 Thorns',
    '回旋斩': 'Whirlwind Slash', '刀光回旋，遍斩阵中诸敌。': 'A wheeling blade cuts through every foe in the line.',
    '断誓斩': 'Oathbreaker Slash', '誓约既断，守护亦成虚妄。': 'Once the oath is broken, even guardianship turns hollow.',
    '破甲重刺': 'Armor-Sundering Thrust', '先碎其甲，再贯其躯。': 'Shatter the plate first, then pierce the flesh.',
    '斩卫': 'Warden Slayer', '护卫倒下之时，阵线随之崩解。': 'When the warden falls, the whole line collapses.',
    '转刃': 'Turning Edge', '刃锋一转，杀意已指下一人。': 'A turn of the blade aims the killing intent at the next foe.',
    '横扫': 'Cleave', '破誓': 'Oathbreak', '破甲': 'Sunder', '猎卫': 'Warden Hunt', '换位': 'Reposition',
    '守护': 'Guard', '连携': 'Link', '关键词': 'Keywords',
    '护卫存活时，其他敌人受到攻击牌伤害降低 25%（向下取整）；护卫自身不受影响，无视守护的牌可穿透。': 'While a warden lives, other enemies take 25% less attack damage (rounded down); the warden itself is unaffected and guard-piercing cards ignore it.',
    '同系敌人同时存活时，每回合该系首次攻击额外造成 +2 伤害；每个敌人回合每系至多触发一次。': 'While same-oath allies live, that oath\'s first attack each enemy turn deals +2 damage (once per oath per turn).',
    '若目标受「守护」保护，伤害 +': 'If the target is guarded, damage +',
    ' 若无视守护减伤。': ' and ignores Guard reduction.', ' 并无视守护减伤。': ' and ignores Guard reduction.',
    '先击碎目标最多 ': 'First shatter up to ', ' 点护甲。': ' Block.',
    '若击杀「守护」护卫，获得 ': 'If this kills a Guard warden, gain ', ' 点能量并抽 ': ' Energy and draw ', ' 张牌。': ' cards.',
    '若还有其他存活敌人，攻击后切换目标': 'If another enemy lives, switch target after attacking', '并抽 ': ' and draw ', '张牌。': ' cards.',
    '若还有其他存活敌人，攻击后切换目标并抽 ': 'If another enemy lives, switch target after attacking and draw ',
    '守誓铃': 'Oathwarden Bell', '连契指环': 'Oathlink Ring', '猎卫徽章': 'Warden-Hunter Medal',
    '战斗开始时若场上有 2 名或更多敌人，获得 8 点护甲。': 'If 2 or more enemies are present at battle start, gain 8 Block.',
    '范围攻击牌对每个目标伤害 +2。': 'Area attacks deal +2 damage to each target.',
    '每击杀一名敌人，回复 3 点生命（不超过上限）。': 'Heal 3 HP (up to max) whenever you kill an enemy.',
    '以寡敌众': 'Outnumbered', '破誓者': 'Oathbreaker', '在单场战斗中击败 4 名或更多敌人': 'Defeat 4 or more enemies in a single battle', '在战斗中击杀一名「守护」护卫': 'Kill a Guard warden in battle',
    '剩余': 'Left', ' 敌': ' foes', '连携 +': 'Link +', '守护 -': 'Guard -', '破甲 -': 'Sunder -', '破誓 +': 'Oathbreak +', '换位 → ': 'Switch → ',
    '连契 +': 'Oathlink +', '连携：同系友军存活，本回合该系首次攻击 ': 'Link: same-oath ally alive; this oath\'s first attack this turn deals ', '（每回合每系一次）': ' (once per oath per turn)',
    '（未计连携加成）': ' (excludes Link bonus)', '本回合该系连携已触发': 'Link already triggered for this oath this turn',
    '可击杀': 'Lethal', '击杀预测': 'Lethal Preview', '荆棘反伤': 'Thorns', '· 可击杀': ' · Lethal', '· 击杀': ' · Kill',
    '当前目标': 'Current Target', '已击败': 'Defeated', '目标': 'Target', '序号': 'Pick',
    '点击敌人释放范围牌（伤害所有敌人）': 'Click an enemy to cast area attack (hits all enemies)', '点击敌人打出（点其他敌人 / Tab 切换目标）': 'Click an enemy to play (click another / Tab to switch target)',
    '点击敌人打出（点其他敌人可切换目标）': 'Click an enemy to play (click another to switch target)',
    '▼ 目标': '▼ Target', '◆ 目标': '◆ Target',
    /* v2.4：卡牌大图 / 战斗日志 / 伤害构成 / 演出预设 */
    '战斗日志': 'Battle Log', '最近 10 条': 'Last 10 events', '卡牌详情': 'Card Detail',
    '升级前': 'Before Upgrade', '升级后': 'After Upgrade', '完整': 'Full', '快速': 'Fast', '极简': 'Minimal',
    '战斗演出预设': 'Combat FX Preset', '伤害数字合并': 'Damage Number Merge', '伤害数字合并：': 'Damage Number Merge: ',
    '伤害构成': 'Damage Breakdown', '回合均伤': 'Avg / Turn', '出牌数': 'Cards Played', '受伤来源 TOP3': 'Damage Taken TOP3',
    '牌组持有同名卡': 'Deck has copies', '无变化': 'No change', '暂无战斗事件': 'No battle events yet', '关闭（Esc）': 'Close (Esc)',
    '查看卡牌大图': 'View large card', '总伤害': 'TOTAL', '最高单次': 'Best Hit', '战斗胜利': 'Battle Won', '战斗失败': 'Battle Lost',
    '慢动作 · 点击或按空格跳过': 'Slow motion · click or press Space to skip',
    '记录出牌 / 伤害 / 状态 / 抽洗牌 / 击杀，只读派生自战斗事件，不写入存档': 'Read-only log of plays, damage, status, draw/shuffle and kills; never saved.',
    '查看战斗日志（最近 10 条）': 'Open battle log (last 10 events)', '切换战斗演出预设（完整 / 快速 / 极简）': 'Cycle combat FX preset (Full / Fast / Minimal)',
    '已升级': 'Upgraded', '当前': 'Current', '升级前后对比': 'Upgrade Comparison', '关键词与机制': 'Keywords & Mechanics',
    '伤害构成环形图': 'Damage breakdown donut', '升级后无属性变化': 'No stat changes on upgrade',
    /* v2.6 主题 / 可访问性 / 键位与数据表 */
    '主题与可访问性（v2.6）': 'Theme & Accessibility (v2.6)', '界面主题': 'UI Theme', '视觉预设': 'Visual Preset',
    '字号缩放': 'Font Scale', '高对比模式': 'High Contrast', '场景音景': 'Scene Ambience',
    '低血脉冲': 'Low-HP Pulse', '致命意图脉冲': 'Lethal Intent Pulse', '暗角聚焦': 'Vignette', '闪白反馈': 'Hit Flash',
    '主题切换过渡': 'Theme Transition', '键位重绑': 'Key Bindings', '恢复默认键位': 'Reset Keys',
    '暗黑哥特·鎏金': 'Gothic · Gilded', '永夜王庭·霜蓝': 'Eternal Night · Frost', '余烬黄昏·炽金': 'Ember Dusk · Molten Gold',
    '默认 · 深靛暗曜与鎏金描边': 'Default · deep indigo with gilded trim', '魂火青与霜银描边': 'Soul-cyan accents with frost-silver trim', '暖褐与炽金余烬': 'Warm umber with molten-gold embers',
    '默认可用': 'Default', '任意一局胜利解锁': 'Win 1 run', '通关第一幕（或累计 3 胜）解锁': 'Clear Act 1 (or 3 wins)',
    '完整': 'Full', '轻盈': 'Lite', '极简': 'Minimal',
    '全粒子 / 全屏震 / 全转场': 'Full particles / shake / transitions', '粒子 ≤30 / 屏震 ×0.4 / 关暗角': 'Particles ≤30 / shake ×0.4 / no vignette',
    '0 循环粒子 / 无屏震 / 无闪白暗角 / 瞬切': 'No looping particles / no shake / no flash or vignette / instant',
    '结束回合': 'End Turn', '查看抽牌堆': 'View Draw Pile', '查看弃牌堆': 'View Discard Pile', '取消 / 返回': 'Cancel / Back',
    '切换目标': 'Cycle Target', '确认': 'Confirm', '上一个（目标 / 选牌）': 'Previous (Target / Pick)', '下一个（目标 / 选牌）': 'Next (Target / Pick)', '查看牌组': 'View Deck',
    '数据表': 'Data Table', '返回图表': 'Show Charts', '分组': 'Section', '数据': 'Data',
    '统计图表数据表': 'Statistics Data Tables', '统计图表数据表替代视图': 'Statistics data table alternative', '暂无可展示的统计数据': 'No statistics available yet',
    '概览': 'Overview', '角色 × 进阶': 'Character × Ascension', '分布': 'Distribution', '最近对局': 'Recent Runs',
    '已解锁': 'Unlocked', '锁定': 'Locked', '该主题尚未解锁': 'This theme is locked',
    '手牌 / 面板 / tooltip 不溢出，超小屏自动封顶 110%': 'Cards / panels / tooltips stay contained; capped at 110% on tiny screens',
    '点击按键后按下新键位；冲突会提示并保持原绑定': 'Click a key then press a new one; conflicts are reported and keep the old binding',
    '请按下新键位（Esc 取消）': 'Press a new key (Esc to cancel)', '已取消键位修改': 'Key rebind cancelled',
    '键位冲突：': 'Key conflict: ', ' 已被「': ' is used by "', '」占用': '"', '该按键不可绑定': 'This key cannot be bound',
    '已绑定：': 'Bound: ', '已恢复默认键位': 'Key bindings reset to defaults'
  };

  var PUNCT = [['，', ', '], ['。', '. '], ['：', ': '], ['；', '; '], ['（', ' ('], ['）', ') '], ['、', ', '], ['！', '! '], ['？', '? '], ['「', '"'], ['」', '"'], ['｜', ' | ']];

  var lang = 'zh';
  var keys = null;
  var regex = null;
  var exact = null;
  var textRecords = new Map();     // TextNode -> { orig, last }
  var attrRecords = new Map();     // Element -> { orig: { attr: zh }, last: { attr: en } }
  var observer = null;
  var translating = false;

  function hasCJK(s) { return /[\u3400-\u9fff]/.test(s); }

  function build() {
    keys = Object.keys(DICT).filter(function (k) { return k && /[\u3400-\u9fff]/.test(k) && DICT[k] !== undefined; });
    keys.sort(function (a, b) { return b.length - a.length; });
    exact = {};
    keys.forEach(function (k) { exact[k] = DICT[k]; });
    var esc = function (s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };
    // 单字/词条统一走长词优先正则，避免中文残留
    regex = new RegExp(keys.map(esc).join('|'), 'g');
  }

  function translateString(s) {
    if (!s || !hasCJK(s)) return s;
    if (exact[s] !== undefined) return exact[s];
    // 结构化短语先整体处理，避免「第 / 幕 / 层」被拆碎
    var pre = s
      .replace(/第\s*(\d+)\s*\/\s*(\d+)\s*幕/g, 'Act $1 / $2')
      .replace(/第\s*(\d+)\s*\/\s*(\d+)\s*层/g, 'Floor $1 / $2')
      .replace(/第\s*(\d+)\s*层/g, 'Floor $1')
      .replace(/第\s*(\d+)\s*\/\s*(\d+)/g, 'Floor $1 / $2')
      .replace(/共\s*(\d+)/g, 'Total $1')
      .replace(/购买\s*·\s*(\d+)\s*金/g, 'Buy · $1 Gold');
    var out = pre.replace(regex, function (m) { return exact[m] !== undefined ? exact[m] : m; });
    for (var i = 0; i < PUNCT.length; i++) {
      if (out.indexOf(PUNCT[i][0]) >= 0) out = out.split(PUNCT[i][0]).join(PUNCT[i][1]);
    }
    out = out.replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').replace(/\s{2,}/g, ' ');
    if (out !== out.trim() && s === s.trim()) out = out.trim();
    return out;
  }

  function doText(node) {
    if (!node || node.nodeType !== 3) return;
    var v = node.nodeValue;
    if (!hasCJK(v)) return;
    var rec = textRecords.get(node);
    if (rec && v === rec.last) return;
    var orig = (rec && rec.last === v) ? rec.orig : v;
    var out = translateString(v);
    if (out === v) { if (!rec) textRecords.set(node, { orig: v, last: v }); return; }
    textRecords.set(node, { orig: orig, last: out });
    node.nodeValue = out;
  }

  function doAttr(el, attr) {
    if (!el || !el.getAttribute) return;
    var v = el.getAttribute(attr);
    if (v == null || !hasCJK(v)) return;
    var rec = attrRecords.get(el);
    if (!rec) { rec = { orig: {}, last: {} }; attrRecords.set(el, rec); }
    if (rec.last[attr] === v) return;
    if (rec.orig[attr] === undefined || (rec.last[attr] !== undefined && rec.last[attr] !== v)) rec.orig[attr] = v;
    var out = translateString(v);
    if (out === v) return;
    rec.last[attr] = out;
    el.setAttribute(attr, out);
  }

  function walk(node) {
    if (!node) return;
    if (node.nodeType === 3) { doText(node); return; }
    if (node.nodeType !== 1 && node.nodeType !== 11) return;
    if (node.nodeType === 1) {
      var tag = node.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT') return;
      ['title', 'placeholder', 'aria-label', 'alt', 'data-reason', 'data-tip'].forEach(function (a) { doAttr(node, a); });
      if (tag === 'TEXTAREA') return;
    }
    var kids = node.childNodes;
    for (var i = 0; i < kids.length; i++) walk(kids[i]);
  }

  function translateDoc() {
    if (lang !== 'en') return;
    translating = true;
    try {
      if (document.title) document.title = translateString(document.title);
      walk(document.body);
    } finally { translating = false; }
  }

  function restoreAll() {
    translating = true;
    try {
      textRecords.forEach(function (rec, node) {
        if (node.isConnected && rec.orig !== undefined) { try { node.nodeValue = rec.orig; } catch (e) {} }
      });
      textRecords.clear();
      attrRecords.forEach(function (rec, el) {
        if (!el.isConnected) return;
        Object.keys(rec.orig).forEach(function (a) {
          try { el.setAttribute(a, rec.orig[a]); } catch (e) {}
        });
      });
      attrRecords.clear();
    } finally { translating = false; }
  }

  function onMutations(muts) {
    if (lang !== 'en' || translating) return;
    translating = true;
    try {
      for (var i = 0; i < muts.length; i++) {
        var m = muts[i];
        if (m.type === 'childList') {
          for (var j = 0; j < m.addedNodes.length; j++) walk(m.addedNodes[j]);
        } else if (m.type === 'characterData') {
          doText(m.target);
        } else if (m.type === 'attributes') {
          doAttr(m.target, m.attributeName);
        }
      }
    } finally { translating = false; }
  }

  function startObserver() {
    if (observer || typeof MutationObserver === 'undefined' || !document.body) return;
    observer = new MutationObserver(onMutations);
    observer.observe(document.body, {
      childList: true, subtree: true, characterData: true,
      attributes: true, attributeFilter: ['title', 'placeholder', 'aria-label', 'alt', 'data-reason', 'data-tip']
    });
  }

  function setLang(v) {
    var next = v === 'en' ? 'en' : 'zh';
    if (next === lang) {
      document.documentElement.lang = next === 'en' ? 'en' : 'zh-CN';
      if (lang === 'en') { try { translateDoc(); } catch (e) { /* 忽略 */ } }
      return lang;
    }
    lang = next;
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
    if (lang === 'en') {
      startObserver();
      translateDoc();
    } else {
      restoreAll();
      if (document.title) document.title = '卡牌战斗 · 烬誓骑士的征程';
    }
    return lang;
  }

  /* ---- v2.3：长线目标 / 统计 / 存档槽 / 每日词缀 / 评级 / 余烬横幅 词条 ---- */
  Object.assign(DICT, {
    /* 标题：每日词缀与存档槽 */
    '今日词缀': 'Today\'s Affixes', '今日': 'Today', '今日每日挑战词缀：点击展开完整说明': 'Today\'s daily challenge affixes: click to expand full details', '今日每日挑战词缀': 'Today\'s Daily Challenge Affixes', '查看全部存档槽': 'View All Save Slots', '3 槽': '3 Slots', '槽': ' Slots', '从': 'From ', '派生': 'derived ', '最多': 'up to ',
    '从历史对局派生（最多最近 20 局）': 'Derived from run history (latest 20 runs)',
    '悬停 / 点击查看说明': 'Hover / click for details', '存 档 槽': 'SAVE SLOTS', '存档槽': 'Save Slot', '主用': 'Active',
    '今日最佳：': 'Today\'s Best: ', '已通关': 'Cleared', '挑战失败': 'Failed', '未挑战': 'Not attempted',
    /* 每日词缀池 */
    '精英强化': 'Elite Guard', '奖励偏移': 'Reward Shift', '启程余烬': 'Opening Surge', '荆棘试炼': 'Opening Thorns', '铁壁开局': 'Iron Opening',
    '精英节点战斗的敌人生命 +15%、攻击意图 +1': 'Enemies at elite nodes have +15% HP and +1 attack intent',
    '战后选牌稀有度权重上调：稀有 +10%、罕见 +5%、普通 −15%': 'Reward rarity weights shifted: Rare +10%, Uncommon +5%, Common -15%',
    '每场战斗首回合额外 +1 能量，起手多抽 1 张牌': 'First turn of each battle: +1 Energy and draw 1 extra card',
    '每场战斗开局获得 2 层荆棘': 'Start each battle with 2 Thorns',
    '每场战斗开局获得 6 点护甲': 'Start each battle with 6 Block',
    '机遇': 'Opportunity', '增益': 'Boon', '挑战': 'Challenge', '构筑': 'Build', '收集': 'Collection',
    /* 成就新增 7 项与分组文案 */
    '横扫千军': 'Sweeping Army', '破誓先锋': 'Oathbreak Vanguard', '构筑大师': 'Deck Architect', '炼金术士': 'Alchemist', '三相归一': 'Trinity United', '日耀疾行': 'Sunlit Sprint', '赤手空拳': 'Bare Hands',
    '在单场战斗中击败 5 名敌人': 'Defeat 5 enemies in a single battle',
    '单局击杀 3 名或更多「守护」护卫': 'Defeat 3 or more Guardian guards in one run',
    '单局击杀 3 名守护护卫': 'Defeat 3 Guardian guards in one run',
    '通关时牌组达到 40 张': 'Finish a run with a deck of 40 cards', '单局使用 8 瓶或更多药水': 'Use 8 or more potions in one run',
    '使用全部三名角色各通关至少一次': 'Win at least once with each of the three characters', '在 15 回合内通关每日挑战': 'Clear the Daily Challenge within 15 turns',
    '不携带任何遗物通关一次征程': 'Clear a run without holding any relics', '通关时不持有任何遗物': 'Clear a run with no relics',
    '隐藏成就': 'Hidden Achievement', '条件提示：': 'Hint: ', '进度': ' progress', '已解锁': 'Unlocked',
    /* 评级与结算 */
    '评级': 'Rating', '结算评级': 'Run Rating', '传奇': 'Legendary', '卓越': 'Exemplary', '坚韧': 'Resilient', '词缀：': 'Affixes: ',
    '每日首胜': 'Daily First Win', '今日最佳成绩已记录': 'Today\'s best has been recorded', '成就解锁': 'Achievement Unlocked', '关闭横幅': 'Close banner',
    /* 历史补充 */
    '败于 ': 'fell to ', '用时 ': 'Time ', '词缀': 'Affixes', ' · 词缀：': ' · Affixes: ',
    /* 统计面板 */
    '统 计 面 板': 'STATISTICS', '统计面板': 'Statistics', '统计': 'Stats',
    '从历史对局派生（最多最近 20 局）· 支持全部 / 每日 / 标准 / 角色 / 进阶筛选 · 悬停或聚焦图表查看详情': 'Derived from run history (latest 20 runs) · filter by All / Daily / Standard / Character / Ascension · hover or focus charts for details',
    '对局范围': 'Run Scope', '全部': 'All', '全部角色': 'All Characters', '全部进阶': 'All Ascensions', '重置筛选': 'Reset Filters',
    '胜率': 'Win Rate', '对局数': 'Runs', '平均回合': 'Avg Turns', '平均用时': 'Avg Time', '总伤害': 'Total Damage',
    '暂无对局数据': 'No Run Data', '当前筛选下还没有已完成的对局。通关或败北后，统计会自动显示在这里；可尝试切换或重置筛选。': 'No completed runs under the current filter. Clear or lose a run and stats will appear here; try switching or resetting filters.',
    '角色 / 进阶': 'Char / Asc', '角色 × 进阶胜率': 'Character × Ascension Win Rate', '角色进阶胜率热力格': 'Character ascension win-rate heatmap',
    '进1': 'A1', '进2': 'A2', '进3': 'A3', '进4': 'A4', '进5': 'A5', '局 ·': ' runs ·', '胜 ·': ' wins ·',
    '阵亡敌人分布': 'Deaths by Enemy', '暂无败北记录': 'No defeat records', '造成': 'Caused ', '次败北': ' defeats', '占': 'share ',
    '选牌倾向 Top 6': 'Top 6 Picks', '暂无选牌记录（战后选牌或商店购牌后计入）': 'No picks recorded yet (counted from reward picks and shop purchases)',
    '选取': 'Picked ', '最近 20 局时间线': 'Recent 20 Runs Timeline', '统计文字摘要': 'Statistics text summary',
    '阵亡分布：': 'Deaths: ', '常见选牌：': 'Common picks: ', '次 ·': ' times ·', '伤害 ': ' DMG ',
    /* 存档槽与导入导出 */
    '导 出 存 档': 'EXPORT SAVE', '导 入 存 档': 'IMPORT SAVE', '导出存档': 'Export Save', '导入存档': 'Import Save', '导出': 'Export', '导入': 'Import',
    '从剪贴板粘贴': 'Paste from Clipboard', '生成导出文本': 'Generate Export Text', '复制文本': 'Copy Text', '导入此槽': 'Import to Slot',
    '存档 JSON 文本': 'Save JSON text', '目标：': 'Target: ', '复制下方 JSON 文本即可备份或分享': 'Copy the JSON below to back up or share',
    '粘贴存档 JSON 文本后点击「导入此槽」': 'Paste save JSON text and click "Import to Slot"',
    '主用槽': 'active slot', '当前主用槽：': 'Current active slot: ', '最近使用的有效存档会自动出现在主菜单「继续征程」': 'The latest valid save appears on the title screen under Continue Run',
    '当前没有可用存档 · 选择空槽「设为当前槽」后开始新征程，或导入 JSON 存档': 'No valid save available · pick an empty slot and Set as Active to start a new run, or import a JSON save',
    '未知时间': 'Unknown time', '数据损坏': 'Corrupt Data', '该槽位存档无法读取（JSON 损坏或版本不兼容），可单独删除或重新导入。': 'This slot cannot be read (corrupt JSON or incompatible version). Delete it or import again.',
    '确认删除？': 'Confirm Delete?', '删除损坏槽': 'Delete Corrupt Slot', '空槽位': 'Empty Slot', '空存档槽 · 设为当前槽后新开局将写入此槽': 'Empty slot · set as active and new runs will be saved here',
    '设为当前槽': 'Set as Active', '删除': 'Delete', '当前主用槽': 'Current active slot',
    '该槽位暂无可导出的有效存档': 'No valid save to export in this slot', '已生成存档 JSON，可点击「复制文本」或手动全选复制': 'Save JSON generated; click "Copy Text" or select all and copy',
    '没有可复制的存档文本': 'No save text to copy', '已复制到剪贴板': 'Copied to clipboard', '复制失败：请手动全选文本并按 Ctrl+C': 'Copy failed: select all text and press Ctrl+C',
    '已从剪贴板粘贴文本，点击「导入此槽」校验并写入': 'Pasted from clipboard; click "Import to Slot" to validate and write',
    '剪贴板为空，请先复制存档 JSON 或直接粘贴到文本框': 'Clipboard is empty; copy the save JSON or paste into the box',
    '浏览器未允许读取剪贴板，请手动粘贴到文本框': 'Clipboard access denied; paste manually into the box',
    '当前环境不支持读取剪贴板，请手动粘贴到文本框': 'Clipboard read unsupported here; paste manually into the box',
    '导入成功：存档已写入存档槽 ': 'Import succeeded: save written to Save Slot ',
    '导入失败：格式错误（不是有效的 JSON 存档文本）': 'Import failed: format error (not valid save JSON)',
    '导入失败：版本不兼容（仅支持当前存档版本 schemaVersion 2）': 'Import failed: incompatible version (only schemaVersion 2 is supported)',
    '导入失败：本地存储写入失败，已保留原存档': 'Import failed: local storage write failed; the original save was kept',
    '导入失败：存档内容损坏或字段不完整': 'Import failed: corrupt save content or missing fields',
    /* ---- v2.5 收藏馆 / 试炼 ---- */
    '收藏馆': 'Gallery', '试炼': 'Trials', '收藏 / 外观': 'Collection / Cosmetics',
    '收 藏 馆': 'GALLERY', '试 炼 大 厅': 'TRIAL HALL',
    '牌背': 'Card Backs', '徽章': 'Badges', '称号': 'Titles', '头像框': 'Avatar Frames',
    '恢复默认外观': 'Restore Default Look', '已装备': 'Equipped', '装备': 'Equip',
    '进入试炼': 'Enter Trial', '再次挑战': 'Retry', '开始试炼': 'Start Trial',
    '返回大厅': 'Back to Hall', '重试本试炼': 'Retry Trial', '返回试炼大厅': 'Back to Trial Hall',
    '试炼完成': 'Trial Cleared', '试炼未竟': 'Trial Failed', '试炼最佳记录': 'Trial Best Record',
    '首次通关': 'FIRST CLEAR', '最佳回合': 'Best Turns', '最佳用时': 'Best Time', '最高伤害': 'Best DMG',
    '解锁条件': 'Unlock', '来源': 'Source', '尚未通关': 'Not cleared yet',
    '未解锁': 'Locked', '已收集': 'Collected', '已通关': 'CLEARED', '后续': 'Later'
  });

  /* ---- v3.0：第三幕 / 第四角色 / 新卡敌遗物药水成就 / 剧情档案词条 ---- */
  Object.assign(DICT, {
    '剧情与结局': 'Story & Endings', '三幕征程': 'Three-Act Journey', '余烬回廊': 'Ember Cloister', '永夜王庭': 'Evernight Court', '烬海彼岸': 'The Ember Shore',
    '灰烬行者': 'Ash Wanderer', '骸骨魔王': 'Bone Sovereign', '阿撒兹': 'Azaz', '无昼之王': 'The Sunless King', '无昼之王·奥瑞克': 'Aureck, the Sunless King',
    '完成序章解锁': 'Finish Prologue', '序章已收录 · 灰烬行者已解锁': 'Prologue archived · Ash Wanderer unlocked', '通关第二幕后进入序章，完成序章解锁灰烬行者': 'Clear Act II, finish the Prologue to unlock the Ash Wanderer',
    '可继续未完成征程': 'Unfinished run available', '起始牌组': 'Starter Deck', '解锁条件': 'Unlock', '剧情档案': 'Story Archive', '支线': 'Side Story', '结局': 'Ending',
    '幕间 · 归潮': 'Interlude · The Returning Tide', '幕间 · 未解锁': 'Interlude · Locked', '第三幕 · 登陆烬滩': 'Act III · Landing on Ember Strand', '第三幕 · 未抵达': 'Act III · Not Yet Reached',
    '钟楼崩解 · 无昼之名': 'The Belltower Falls · The Name of Night', '钟楼 · 未解锁': 'Belltower · Locked', '篝火余谈 · 最后的岸': 'Campfire Talk · The Last Shore', '篝火余谈 · 未解锁': 'Campfire Talk · Locked',
    '结局 · 未解锁': 'Ending · Locked', '隐藏结局 · ？？？': 'Hidden Ending · ???', '第一幕 · 余烬回廊': 'Act I · Ember Cloister', '第二幕 · 永夜王庭': 'Act II · Evernight Court', '第三幕 · 烬海彼岸': 'Act III · The Ember Shore',
    '余烬护盾': 'Ember Shield', '灼痕': 'Scorch', '引爆': 'Detonate', '碎盾': 'Shield Break', '残王': 'The Broken King', '逆日': 'The Reversed Sun', '无昼': 'The Sunless',
    '重燃之誓': 'The Rekindled Oath', '断誓归潮': 'Oaths Returned to the Tide', '无昼承冠': 'Bearer of the Sunless Crown', '彼岸无王': 'A Shore Without Kings',
    '剧情文本速度': 'Story Text Speed', '标准': 'Normal', '快速': 'Fast', '瞬显': 'Instant', '已读剧情自动快进': 'Auto-skip read story', '文本速度仅影响第三幕剧情与结局文字；已读快进不会跳过支线与终局抉择': 'Text speed affects Act III story and endings; auto-skip never skips side choices or the final choice.',
    '更新内容': 'What\'s New', '大版本更新': 'Major Update', '关闭': 'Close', '开始旅程': 'Begin Journey', '进入演练场': 'Enter Trial Hall', '第三幕 · 终局': 'Act III · Finale', '作出选择': 'Choose', '下一段': 'Next', '跳过': 'Skip', '继续': 'Continue', '返回地图': 'Back to Map', '余烬落定': 'Ashes Settled',
    '全部章节': 'All Acts', '全部结局': 'All Endings', '第 1 幕': 'Act 1', '第 2 幕': 'Act 2', '第 3 幕': 'Act 3', '章节': 'Act', '结局分布': 'Ending Distribution', '结局收集': 'Ending Collection',
    '余烬试炼': 'Ember Trial', '角色试用': 'Trial', '潮下遗市': 'Tide Market', '余烬罗盘': 'Ember Compass', '潮汐沙漏': 'Tidal Hourglass', '焚名者之戒': 'Nameburn Ring', '无昼残冕': 'Sunless Crown',
    '灼痕药剂': 'Scorch Flask', '潮息药剂': 'Tide Brew', '蚀日药剂': 'Eclipse Tonic',
    /* v3.0 成就 / 开关 / 序章入口补充 */
    '开': 'On', '关': 'Off', '完成序章后解锁 · 点击查看序章': 'Unlocks after completing the Prologue · Click to view Prologue',
    '烬海终章': 'Ember Shore Finale', '击败无昼之王，通关第三幕': 'Defeat the Sunless King and clear Act III',
    '五痕俱燃': 'Five Scorches Ablaze', '单次引爆 5 层灼痕': 'Detonate 5 Scorch stacks in a single hit',
    '不熄晶壁': 'Unquenchable Bulwark', '单场战斗中余烬护盾达到 12 点': 'Reach 12 Ember Shield in a single battle',
    '四相归一': 'Four Aspects United', '使用四名角色各通关至少一次': 'Clear the game with all four characters at least once',
    '四誓俱全': 'All Four Oaths', '单局完成全部四条角色支线': 'Complete all four character side stories in one run',
    '终局见证者': 'Witness of Endings', '解锁任意 3 个结局': 'Unlock any 3 endings',
    '终局传说': 'Endgame Legend', '在进阶 5 击败无昼之王': 'Defeat the Sunless King at Ascension 5',
    '达成隐藏结局「彼岸无王」': 'Reach the hidden ending "A Shore Without Kings"',
    '集齐四条支线，并在序章记住约定': 'Complete all four side stories and remember the prologue promise',
    /* v3.0 公告 / 地图图例 / 结局语气 / 成就条件 */
    '3.0.0 · 烬海彼岸': '3.0.0 · The Ember Shore',
    '第三幕正式开放：七层烬海、三阶段最终首领无昼之王、第四角色灰烬行者、四条角色支线与四个结局。': 'Act III is open: seven layers of the Ember Shore, the three-phase Sunless King, the Ash Wanderer, four side stories and four endings.',
    '7 层 17 节点 · 6 名新敌 · 无昼之王三阶段（66% 逆日 / 33% 无昼）': '7 rows, 17 nodes · 6 new foes · 3-phase Sunless King (66% Reversed Sun / 33% Sunless)',
    '剧情与四个结局': 'Story & Four Endings',
    '幕间归潮、四条角色支线、终局抉择；重燃 / 断誓 / 承冠 / 隐藏「彼岸无王」': 'Interlude, four side stories, final choice; Rekindle / Break / Crown / hidden Shore',
    '第四角色 · 灰烬行者': 'New Character · Ash Wanderer',
    '70 生命 · 24 张牌 · 余烬护盾 / 灼痕 / 引爆；完成序章解锁': '70 HP · 24 cards · Ember Shield / Scorch / Detonate; finish Prologue to unlock',
    '图鉴与界面升级': 'Codex & UI Upgrade',
    '16 张新卡、4 遗物、3 药水、8 成就、余烬试炼；HUD 护盾条与灼痕提示': '16 cards, 4 relics, 3 potions, 8 achievements, Ember Trial; HUD shield bar and Scorch hints',
    '可随时在图鉴「剧情与结局」回看已解锁内容；本版本不包含第四幕或进阶 6–10。': 'Replay unlocked content anytime in Codex → Story & Endings. This version has no Act IV or Ascension 6–10.',
    '支线节点层：第 2 / 3 / 5 / 6 层入口': 'Side-story rows: entry on rows 2 / 3 / 5 / 6',
    '终点：无昼之王·奥瑞克': 'Final boss: Aureck, the Sunless King',
    '烬海彼岸：7 层 17 节点': 'The Ember Shore: 7 rows, 17 nodes',
    '苦乐参半': 'Bittersweet', '怅然若失': 'Hollow yet free', '孤高悲壮': 'Solitary and solemn', '隐藏结局 · 清澄': 'Hidden Ending · Clear',
    '在 60 回合以内通关': 'Clear within 60 turns', '在 45 回合内通关每日挑战': 'Clear the Daily Challenge within 45 turns',
    '点击继续 / Enter 下一段': 'Click or press Enter', '点击继续返回': 'Click to return', '剧情': 'Story'
  });
  var V30D = root.V30_DATA || null;
  if (V30D) {
    try {
      var addNames = function (src) {
        Object.keys(src || {}).forEach(function (id) {
          var it = src[id];
          if (!it) return;
          if (it.name && it.nameEn) DICT[it.name] = it.nameEn;
          if (it.short && it.shortEn) DICT[it.short] = it.shortEn;
          if (it.desc && it.descEn) DICT[it.desc] = it.descEn;
          if (it.hint && it.hintEn) DICT[it.hint] = it.hintEn;
          if (it.tag && it.tagEn) DICT[it.tag] = it.tagEn;
          if (it.flavor && it.flavorEn) DICT[it.flavor] = it.flavorEn;
          if (it.tier && it.tierEn) DICT[it.tier] = it.tierEn;
          if (it.text && it.textEn) DICT[it.text] = it.textEn;
          if (it.label && it.labelEn) DICT[it.label] = it.labelEn;
          if (it.note && it.noteEn) DICT[it.note] = it.noteEn;
          if (it.phase2) {
            if (it.phase2.name && it.phase2.nameEn) DICT[it.phase2.name] = it.phase2.nameEn;
            if (it.phase2.text && it.phase2.textEn) DICT[it.phase2.text] = it.phase2.textEn;
          }
          var addIntents = function (inSet) {
            if (!inSet) return;
            if (inSet.meta) Object.keys(inSet.meta).forEach(function (k) {
              var m = inSet.meta[k]; if (m && m.name && m.nameEn) DICT[m.name] = m.nameEn;
            });
            (inSet.steps || []).forEach(function (st) { if (st && st.name && st.nameEn) DICT[st.name] = st.nameEn; });
            if (inSet.attack && Array.isArray(inSet.attack)) inSet.attack.forEach(function (nm) { if (nm && it.name && it.nameEn && nm === it.name) DICT[nm] = it.nameEn; });
          };
          addIntents(it.intent);
          (it.phases || []).forEach(function (ph) {
            if (ph.name && ph.nameEn) DICT[ph.name] = ph.nameEn;
            addIntents(ph.intents);
          });
          if (it.options && Array.isArray(it.options)) it.options.forEach(function (opt) {
            if (opt.label && opt.labelEn) DICT[opt.label] = opt.labelEn;
            if (opt.note && opt.noteEn) DICT[opt.note] = opt.noteEn;
          });
        });
      };
      addNames(V30D.KEYWORDS); addNames(V30D.CARDS); addNames(V30D.ENEMIES); addNames(V30D.RELICS); addNames(V30D.BOSS_RELICS);
      addNames(V30D.POTIONS); addNames(V30D.ACHIEVEMENTS); addNames(V30D.CHARACTERS); addNames(V30D.EVENTS);
      if (root.BattleRules && root.BattleRules.ENEMIES) addNames(root.BattleRules.ENEMIES);
    } catch (e) { /* 忽略翻译合并失败 */ }
  }

  build();
  if (typeof document !== 'undefined' && document.body) startObserver();

  root.BattleI18n = {
    get lang() { return lang; },
    setLang: setLang,
    t: translateString,
    translateDoc: translateDoc,
    DICT: DICT
  };
})(typeof window !== 'undefined' ? window : globalThis);
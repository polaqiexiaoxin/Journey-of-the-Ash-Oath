# 02 开发规范与 Agent 交接单 · 烬誓之旅 v3.5

> 文档版本：v12.13（2026-12-28 同步 **开始界面 v3.5 第三档现行增量**：`title-altar.css/js` + `knight_title.webp`、PRECACHE **173**、`index.html` 131,868 B / `render.js` 126,916 B、`e2e-title-altar` 41/41；并保留 v12.12 的 v3.5 技能特效与全量发版口径：`package.json` 3.5 / `cb-shell-v3.5` / `fx-skills.js` 515,142 B ≤ 532,480 B（520 KB）/ `versionTag='v3.5-remaster-bC'`，53/53 张全覆盖，2026-12-27 已完成 v3.5 全量发版与桌面副本同步（exe 68,608 B、PWA v3.5 zip、桌面副本 172/172）；现行交接与命令见 **§0.6（最高优先）** 与 §9.2 后补命令块，§0.5 及更早为历史时点快照）。
> **适用游戏版本：v3.5（`package.json` 3.5 / `cb-shell-v3.5` / PRECACHE 173，2026-12-27 全量发版快照 170，随后开始界面新增 3 项）；2026-12-27 已完成 v3.5 全量发版：exe 已按 v3.5 重建（68,608 B，两阶段冒烟 PASS），`发布物/烬誓之旅_PWA网页版_v3.5.zip` 已重打（39,741,968 B / 256 entries），`烬誓之旅/game` 已同步 `cb-shell-v3.5`（172/172 SHA-256 一致）；开始界面第三档为 2026-12-28 迭代期增量，尚未重新打包 / 重建 exe。** 现行口径优先级：**§0.6（v3.5 交接，最高优先）→ §0.5（v3.3–v3.4.1 界面与规则交接）→ §0.4.1（v3.2.1 补丁）→ §0.4（v3.2.0 收口）→ §0.3 → §0.2 → §0.1**；现行 UI 规范见 `05_UI设计规范与样式基线_卡牌战斗.md`（§0）与 `../方案与评测/界面优化和修改方式.md`，技能特效总纲见 `../方案与评测/技能特效修改文档_v3.5.md`。
> 上游事实与现行资料：`01_游戏视频分析报告_卡牌战斗界面.md`（v5.15，§0.7 为 v3.5 现行事实）· `03_全面测试报告_卡牌战斗.md`（v6.19，§15.7 为 v3.5 全量发版结果）· `04_验收清单_卡牌战斗.md`（§0.5 为现行最新）· `../方案与评测/人工测试与缺陷闭环.md`（v3.5 人工测试清单 + BUG-01～31 台账与完整病历，已合并原两份）· 数值：`game/BALANCE.md`（72,000 局已于 2026-12-27 重跑，指纹 `sha256:3a1450cc03d131e1`）· 运行 / 发版：`game/README.md` / `game/RELEASE.md`。

## 0.6 v3.5 技能特效与文档收口交接（2026-12-26，最高优先；覆盖 §0.5 的版本/体量/命令口径，§0.5 规则与界面事实继续有效）

**版本与实测体量（2026-12-26 现场读取，单位 B）**

| 项目 | 当前值 / 实测字节 | 预算 / 约束 | 说明 |
|---|---|---|---|
| 版本与缓存 | `package.json` **3.5**、`sw.js` **`cb-shell-v3.5`**（PRECACHE **173**：2026-12-27 全量发版时 170，随后开始界面新增 `title-altar.css` / `title-altar.js` / `assets/knight_title.webp` 3 项） | `V30.VERSION` / `V30_DATA.VERSION` / `V33UI.VERSION` = `'3.5'`，`V32.version='3.5-ui'` | `V30.NOTICE_VERSION='3.2.0'` 公告判重不变；版本号固定 3.5 不升小版本 |
| `index.html` | **131,868** | ≤ 276,480 | CSS L809–813 顺序：`battle-altar.css` → `battle-hud.css` → `battle-cards.css` → `battle-skill-fx.css` → `title-altar.css`；JS 先 `fx-ember-missile.js` 后 `fx-skills.js`，`title-altar.js` 在 `v33-ui.js` 之后 |
| `src/flow/battle.js` | **116,689** | ≤ **116,736**（114 KB 专属紧预算，`v30-rules.test.js` 硬断言；另有通用单脚本 ≤230,400 B 红线） | 余量仅 47 B，**改它必须等量替换且绝不往 battle.js 塞特效实现代码** |
| `src/ui/fx.js` | **39,729** | ≤ **51,200**（50 KB） | `fireballSegmentAllowed()` 已去掉 `isCardBurstOverBudget` 拦截，仅保留 `!isResolveSkipped`（超预算不吞余烬飞弹、主动点跳过仍收束） |
| `src/core/rules.js` | **157,823** | ≤ 159,744（156 KB） | 规则与数值自 v3.4.0 定版后未因 v3.5 改动 |
| `src/ui/render.js` | **126,916** | ≤ 184,320（180 KB） | 战斗渲染主体；开始界面第三档输出职业图标 / 骑士标题立绘 / `aria-pressed` / 难度图标与锁形 |
| 战斗样式 | `theme-v33.css` 170,056 · `battle-altar.css` 15,253 · `battle-hud.css` 17,960 · `battle-cards.css` 11,464 · `battle-skill-fx.css` 1,177 | 改动前先看测试断言 | 设置弹窗四标签样式在 `theme-v33.css` |
| 开始界面样式 / 脚本 | `title-altar.css` **29,352** · `title-altar.js` **4,125** · `assets/knight_title.webp` 171,266 | 开始界面现行基线见 `05_UI设计规范与样式基线_卡牌战斗.md` §0.7 | 2048×1152 基准；48 粒 Canvas 余烬；只改表现层，不改规则 / 数值 / 存档 / 原 DOM 契约 |
| `v33-ui.js` | **36,106** | 改动前跑定向测试 | 纯 UI 辅助（HUD、尖拱卡框 SVG、VS 标题等） |
| `src/ui/fx-ember-missile.js` | **25,619** | **标杆本体零改动** | 余烬飞弹（`yujin`）专用；25 帧爆炸图集与岩芯弹体图集已被多族复用 |
| `src/ui/fx-skills.js` | **515,142** | ≤ **532,480 B（520 KB）**（批次 C 上调至 520 KB，四处专项测试断言 `520*1024` 同步；余约 16.9 KB） | **其余 52 张牌已全部专属接管**（4 样板 + 批次 A 22 + 批次 B 14 + 批次 C 12，`versionTag='v3.5-remaster-bC'`）；内部调用 `emberMissileMantlePaths()` 与 `url(#emberMissileHeat/Glint)`，必须在 `fx-ember-missile.js` 之后加载 |

**特效工程交接硬约束**

- **两文件分工保留**：小新已拍板余烬飞弹代码不物理并入 `fx-skills.js`；规格档案已并入 `../方案与评测/技能特效修改文档_v3.5.md` 末尾专章。
- **映射按 `card.id` 而非 `family`**：53 张牌对应 37 个普通 id + 16 个特殊/调用 id；按 family 分桶会导致同族牌共用一个样子（这是早期被否决的根因之一）。
- **动效与美术底线**：黑曜熔铸 · 体积流体 + 四段式接触即结算；严禁平面贴纸盖图、软粉烟团、无核心线框；严禁遮挡手牌/血条/敌人左上意图数字；`full / lite / off` 与无闪光降级必须有可辨轮廓。
- **「无特效」门控铁律（v3.5 批次 C 修复定稿，勿改回）**：① `skillEntryAllowed()` 只判 `skillAnimFull() && !document.hidden`（不查超预算、不查跳结算）；② 运行时 `skillLiveAllowed()` 只拦 `isResolveSkipped`（玩家主动点跳过收束当前牌，下一牌 `cardPlayed` 已复位标志），**绝不拦 `isCardBurstOverBudget`**；③ `fx.js` 的 `fireballSegmentAllowed()` 同样不拦超预算；④ `paint(age)` 抛错会被 `skillFxClock` catch 后 `stop(false)` 静默删根，改绘制代码后必须跑 `e2e-skill-fx-visibility.js`。
- **已知源码/测试暗坑预警**：改特效前必读 `../方案与评测/技能特效制作踩坑与BUG复盘_v3.5.md`（`<defs>` 必须挂进当前 SVG 根节点否则 `url(#undefined)` 黑块、外部图集染色 LUT 材质限制、贴纸尺寸与缩放基线、工具链 `exit code` 假绿等）。

**当前有效测试命令与禁用项（在 `game/` 目录执行）**

```powershell
# 日常迭代最小集（v3.5 现行）
npm test                            # 317/317 白盒全量（快，必跑）
npm run test:e2e:fast                # 7/7 快速冒烟
node tests/e2e-battle-altar.js --extra # 66/66 战斗界面布局/交互/遮挡专项（注意：默认 --shots 目标为 ../预览图/v3.4.1预览图，界面未改时日常验证可用临时目录或跳过重拍）
npm run test:e2e:v341                # 21/21 v3.4.1 修复 + 余烬飞弹本体像素探针与邻帧不泄漏
node tests/e2e-title-altar.js        # 41/41 开始界面第三档浏览器检查（默认重拍 01–09 共 13 张到 ../预览图/v3.5预览图/开始界面/）

# v3.5 技能特效现行契约（b3/b4 均已重写为新契约并全绿）
npm run test:e2e:skillfx             # 13/13 斩击 + 样板契约（加 --shots 为 30/30 并输出分镜/预览到 v3.5预览图）
npm run test:e2e:skillfx-b2          # 14/14 汲取契约（加 --shots 为 19/19）
npm run test:e2e:skillfx-b3          # 30/30 批次 B 契约（AOE 2 + ward 12；加 --shots 为 44/44）
npm run test:e2e:skillfx-b4          # 83/83 批次 C 契约（buff 7 + hex 4 + ritual 1；加 --shots 同 83/83 并出 C01–C12 预览/分镜）
npm run test:e2e:skillfx-visibility  # 34/34 「放出去没特效」防回归（真实 rAF 时钟生命周期 + 超预算第4张 + 主动跳过边界）
node tests/e2e-skill-fx-pilot.js     # 16/16 4 张样板功能回归（常规不覆盖预览；加 --shots 为 20/20 并出样板图）
node tests/e2e-v34.js                # BUG-18/19 内框与 VS 1.2s 专项
npm run test:e2e:v331                # BUG-15/16/17 专项

# 迭代期禁跑 / 禁止随手覆盖的脚本
# - release-check.ps1 全量、全量 E2E、历史专项、视觉矩阵、72,000 局模拟、exe 重建冒烟、PWA zip：统一留到版本末期。
```

**v3.5 文档地图（Agent 接手先看这里，旧路径已失效）**

| 主题 | 现行文件（唯一入口） | 已移入 `文档/历史归档/` 的旧文件 |
|---|---|---|
| 战斗界面 + 设置四标签 + 开始界面第三档 + 概念图 SOP | `../方案与评测/界面优化和修改方式.md`（开始界面过程见 `../方案与评测/开始界面第三档_标题与按钮调整记录_v3.5.md`） | `09_...界面v3.3-v3.4...`、`10_历史归档_战斗界面修改记录_v3.4.1.md` |
| v3.5 技能特效总纲 + 余烬飞弹标杆规格 | `../方案与评测/技能特效修改文档_v3.5.md`（标杆在文末专章） | `08_...旧贴纸版...`、`11_历史归档_余烬飞弹特效修改记录_v3.4.1.md` |
| 特效踩坑复盘 | `../方案与评测/技能特效制作踩坑与BUG复盘_v3.5.md` | — |
| 人工测试用例 + BUG 台账 + 完整病历 | `../方案与评测/人工测试与缺陷闭环.md`（BUG 代码/自动回归已过，人工复测勾选待做） | `12_历史归档_人工测试用例v3.4.0原文.md`、`13_历史归档_人工测试BUG记录v3.2-v3.4原文.md` |

- **桌面副本状态**：2026-12-27 v3.5 全量发版已完成，`烬誓之旅/game` 已同步 v3.5（`cb-shell-v3.5`，172/172 SHA-256 一致），重建的 `烬誓之旅/烬誓之旅.exe`（68,608 B）与 PWA `v3.5.zip` 均已就绪；桌面版与浏览器打开 `game/index.html` 均可验收 v3.5 特效。

---

## 0.5 v3.3–v3.4.1 时点交接增量（2026-12-25；现行版本与体量以 §0.6 为准，规则与界面细节仍有效）

**版本与体量（2026-12-25 实测）**：`package.json` **3.4.1**、`sw.js` `cb-shell-v3.4.1-b4`（PRECACHE **163**）、`V30.VERSION` / `V30_DATA.VERSION` / `V33UI.VERSION` = 3.4.1、`V32.version='3.4.1-ui'`、`V30.NOTICE_VERSION='3.2.0'`；`index.html` **126,280 B ≤ 276,480 B**、`render.js` **126,067 B ≤ 184,320 B**、`rules.js` **157,807 B ≤ 159,744 B**、`battle.js` **109,525 B ≤ 112,640 B**、`theme-v33.css` 166,986 B、`v33-ui.js` 35,990 B、`battle-altar.css` 15,253 B / `battle-hud.css` 17,960 B / `battle-cards.css` 11,464 B；体积预算已按用户授权统一上调 50%。纯单机边界不变（无 `api.js` / `server/` / 云 API / 联网入口）。

**版本线路与改动文件**

| 版本 / 日期 | 范围与关键改动 | 新增 / 改动资产与测试 |
|---|---|---|
| **v3.3.0**（2026-12-23） | 独立视觉升级：战斗界面重设计（全屏底图 `bg_hall_v33.jpg`、顶部信息带、右上图标组、意图纹章、立体牌堆、能量球、符文结束回合、精修手牌框）；设置弹窗四标签重设计（1180×760 固定居中、深靛蓝面板、古铜金描边、四页签 / 主题缩略图 / 分段 / 光晕开关 / 滑块、关闭设置为主按钮）。 | 新增 `src/ui/theme-v33.css`、`src/ui/v33-ui.js`、`assets/bg_hall_v33.jpg`；`index.html`、`sw.js`、版本号与相关测试同步。 |
| **v3.3.1**（2026-12-24） | 修人工测试 **BUG-15/16/17**：首领击杀后战后剧情与幕间三选一不再卡死（`playAfter` 回调兼容）；0/3 能量球显示空槽（`--e-fill` + `.energy#energyOrb.zero`）；卡牌拖拽按 `#handArea` 局部坐标 + zoom 换算，不再飞出场外。 | 新增 `tests/v331-fixes.test.js`（5 条）、`tests/e2e-v331.js`（16 条）；`input.js` / `render.js` / `battle.js` / `v31-story.js` / `theme-v33.css` 等。 |
| **v3.4.0**（2026-12-24） | 修人工测试 **BUG-01～13**（界面 + 规则/平衡）：剧情 19 节拍插画；矮屏顶栏 / 意图牌 / 字号缩放 / 滚动条 / 公告弹窗 / 药水 / 多敌选中修复；**骑士 88 HP + 开局护甲 1 + 胜利回复 1；法师 84 HP + 开场灼烧 2、灼烧 +1、灰烬风暴 4×2、噬魂 drain 0.4；敌方灼烧 / 灼痕改为每个敌人行动前逐敌结算（`tickScorchUnit`），致死跳过行动；双敌随从 `hp×0.25 / atk×0.6`、召唤 `once`、每幕最多 1 场多敌、入场 +4 护甲 +1 抽牌，单怪数值不动**。 | 新增 `tests/v34-fixes.test.js`（10 条）、`test:e2e:v34` 入口；`rules.js` / `battle.js` / `v31-story.js` / `theme-v33.css` / `theme-v30.css` / `components.css` / `v33-ui.js` / `sim.js` 同步；200 局小样本模拟四角色 58.0% / 52.0% / 21.0% / 29.0%。 |
| **v3.4.1**（2026-12-24） | 修人工测试 **BUG-20～28** + 补丁 **BUG-29/30**：顶栏按钮 `closest` 命中；非战斗卡面 `RULES.cardDamage` 预览；牌组 / 抽牌堆长描述完整显示；余烬祭司 `phase2Cfg` 半血 +2 力量生效；余烬黄昏·炽金默认解锁；满血统一“生命已满”；败北结算“开启新征程 / 返回主界面”双入口；标题与更多抽屉版本号；键位计数即时刷新；清除 HUD 斜线；修复分岔路可前往节点黑框。 | 新增 `tests/v341-fixes.test.js`（12 条）、`tests/e2e-v341.js`（16 条）；`v24.js` / `battle.js` / `rules.js` / `v26.js` / `v30-story.js` / `render.js` / `v33-ui.js` / `v30.js` / `meta.js` / `index.html` / `theme-v33.css` / `theme-v30.css` / `components.css` / `i18n.js`。 |
| **2026-12-25 战斗界面重制**（基线 v3.4.1，缓存 b4） | 按定稿「月夜花窗 A + 余烬祭坛 C」重做战斗表现层：新祭坛战场底图、横屏 HUD（顶部单行进度、右上设置/声音/日志、玩家/敌人面板、辅助栏）、单敌意图左上、VS 标题淡入停留淡出、手牌居中扇形与悬停放大、星空能量球 + 古铜金结束回合按钮；不改规则 / 数值 / 流程 / 存档，保留既有 DOM id 与竖屏。 | 新增 `src/ui/battle-altar.css`、`battle-hud.css`、`battle-cards.css`、`assets/bg_altar_ruins.webp`（2048×1152）、`assets/battle-ui/energy_stars.webp`、`assets/battle-ui/endturn_frame.webp`、`tests/e2e-battle-altar.js`（默认输出 `../预览图/v3.4.1预览图/`）；改动 `index.html`、`theme-v33.css`、`render.js`、`v33-ui.js`、`v24.js`、`fx.js`、`sw.js`（b3→b4，PRECACHE 157→163）及测试。 |

**模块与测试入口补充**：新增核心测试文件已在 `package.json` 的 `npm test` 中（19 个文件，**314 条**）；新增命令 `npm run test:e2e:v331`（16）、`npm run test:e2e:v341`（16）、`npm run test:e2e:v34`（入口）；战斗界面重制验收 `node tests/e2e-battle-altar.js --extra`（**66/66**，含 6 档视口 × 1–8 张手牌 48 组布局 / 点击 / 碰撞 / 资源检查、真实首战出牌、0 能量空槽、费用不足、药水 / 遗物辅助栏、720p 五敌切换目标）。2026-12-25 复核：`npm test` **314/314**、`e2e-battle-altar --extra` **66/66**、`e2e-v341` **16/16**、`e2e-fast` **7/7**。v3.3.1 记录 288/288 + e2e-v331 16/16；v3.4.0 记录 298/298 + `e2e-fast` / `e2e-v331` / `e2e-v2` / `e2e-v31-enemy` / `e2e-v31-ui` / `e2e-v26`；详细见 `game/RELEASE.md` 与 `03 §14`。

**现行资料 / 预览 / 边界**：界面规则见 `05 §0`；改动细节见 `../方案与评测/界面优化和修改方式.md`（已合并 v3.4.1 重制说明与设置规范）、`../方案与评测/人工测试与缺陷闭环.md`（BUG-01～30）；预览 `预览图/v3.4.1预览图/`（10 张战斗重制）+ `预览图/v3.4预览图/`（24 张：设置四标签 4 张 + 英文通读 20 张；旧 v3.4 战斗 2 张已入历史预览 zip）；v3.2 / v3.3 在 `发布物/历史预览图_v3.2-v3.3.zip`。v3.4.1 迭代期**未重建 exe / 未重打 PWA zip / 未跑全量 release-check / 全量 E2E / 72,000 局模拟**；`烬誓之旅/game` 运行时前端已同步本轮改动（按 `../方案与评测/界面优化和修改方式.md` §1.5 记录 166/166 哈希一致），发布前仍需按版本末期清单复核同步并重建 / 冒烟。人工测试清单见 `../方案与评测/人工测试与缺陷闭环.md`。

## 0.1 v3.0.0 主体增量（2026-12-21 历史基线，覆盖 v2.7 口径；现行版本号 / 体积 / 发布物见 §0.4）

**版本与体量（v3.0 主体；续修改动见 §0.2，单机收口见 §0.3，最终版本 3.2.0 见 §0.4）**：`V30.VERSION='3.2.0'`、`V30_DATA.VERSION='3.2.0'`、`V30Story.VERSION=1`（档案 schema）、`package.json` 3.2.0、`sw.js` `cb-shell-v3.2.0` / PRECACHE **129**、`index.html` **122,654 字节 ≤184,320（180 KB）**。角色 **4**、卡牌 **53**、敌人 **19**、遗物 **16**（12 普通 + 4 首领遗物）、药水 **7**、第三幕事件池 **5**、成就 **38**（v3.0 时 32，v3.1 +6）、试炼 **5**、幕数 **3**、结局 **4**、支线 **4**。

**模块拆分**

| 文件 | 职责 |
|---|---|
| `src/core/v30-data.js` | v3.0 纯数据（UMD）：关键词 `KEYWORDS`（scorch / emberShield / detonate）、16 新卡 `CARDS`、`ASH_DECK`、灰烬行者 `CHARACTERS`、6 新敌 `ENEMIES`（含 `noctking` 三阶段 / `phases[].portrait`）、遗物 / 首领遗物 / 药水 / 成就 / `EVENTS.tide_market` / `TRIAL` / `ACT3` 剧情标题数据；`VERSION='3.2.0'` |
| `src/core/rules.js` | v3 API：`ACT_MAX=3`、`CHAPTERS[3]` 正式、`act3BattleProfile` / `mapBattleProfile` 7 层 17 节点、`applyAct3Side`、`canChooseEnding` / `applyEndingChoice` / `recordEnding`、`makeHistoryEntry`（`endingId` / `sideDone`）、`normalizeHistory` / `computeHistoryStats`、`setStatsFilter` / `getStatsFilter`、`evaluateAchievements`、`normalizeChapterField` 旧档兼容；战斗规则：灼痕 / 引爆 / 余烬护盾 / 碎盾、阶段切换与半血狂怒 / 召影、三幕 `resultRating` |
| `src/flow/battle.js` | 第三幕节点流程、支线触发与奖励、旁白 / 终局抉择、新机制结算、音效 / 特效 / BGM（noct / eclipse / shore）、历史与成就回写 |
| `src/flow/meta.js`、`src/core/save.js` | 地图 / 图鉴（第 8 页签）、结局判定、设置持久化（`textSpeed` / `skipReadStory` / `lastSeenVersion`）、旧档清洗 |
| `src/ui/i18n.js` | 全量中英词典（含三幕标题副标题、公告、地图图例、剧情 / 结局 / 图鉴文案）；长词优先正则 + MutationObserver 动态翻译 |
| `src/ui/render.js` | 标题 4 角色卡 / 牌组预览、三幕进度板挂载点、图鉴 locked class、战斗 HUD 容器、历史 / 统计筛选 DOM；与 `v25.js` / `v27.js` / `v30.js` 协作，不重复造轮子 |
| `src/ui/v25.js` / `v27.js` | 试炼大厅接入 `trial_ash_trial`；v2.7 序章 / 更新弹层与 v3.0 公告 / 图鉴页签衔接（`data-v30` 标记防止 `v27.js` 覆盖页签） |
| `src/ui/v30.js` | 标题扩展（角色锁定 / 进度板 / 3.0.0 公告 + `persistNow()` / 演练场入口）、地图支线标记与图例、战斗装饰（护盾条 / 灼痕 chip / 首领阶段条与立绘）、图鉴第 8 页签与详情（`--art` 写 `new URL(art, document.baseURI).href`）、历史 / 统计 / 试炼装饰、设置行、语言切换重建 |
| `src/ui/v30-story.js` | 纯 UI 剧情播放器：`NARRATION`（interlude 8 / landing 4 / belltower 4 / campfire 5）、`SIDE_DEFS` 4 条、`ENDINGS` 4 个；`playNarration` / `openSide` / `chooseEnding` / `playEnding` / `forceClose`；`tr()` 双语、逐字速度、已读快进、`animLevel=off` 降级；`cb.story.act3.v1` 由规则 / 档案 API 读写 |
| `src/ui/theme-v30.css` | 第三幕主题：标题进度板、角色锁定卡、公告层、第三幕地图与支线行 / 图例、剧情浮层与 4 结局页、余烬护盾条 / 灼痕 chip / 首领阶段条、图鉴剧情页签、响应式 1600 / 1366 / 500、英文布局 |
| `src/audio/audio.js` / `src/ui/fx.js` | 第三幕 BGM（noct / eclipse / shore）、灼痕 / 碎盾 / 余烬护盾 / 阶段切换 / 结局音效与特效 |
| `src/ui/input.js` / `index.html` | 键位（空格 / 点击 / Esc 推进与关闭）、脚本加载顺序（`v30-data.js` → `v30-story.js` → `v30.js`）；`window.__battle.jumpToAct3(charId, seed, ascension)` 专项测试钩子 |

**数据结构（新增 / 调整）**

- 剧情档案 `cb.story.act3.v1`：`{version:1,seen:{interlude,landing,belltower,campfire:boolean},side:{vera,knight,morn,wanderer:choice|null},endings:{seen:{endingId:timestamp|true},last:string,trueUnlocked:boolean}}`；`SIDE_IDS=['vera','knight','morn','wanderer']`；`ENDING_IDS=['ending_rekindle','ending_break','ending_crown','ending_shore']`；旁白 key `interlude|landing|belltower|campfire`。
- Run 扩展：`run.chapter=3`、`run.act3={side:{...},endChoice:'shore'|...,...}`、`run.turn` / `run.stats` 沿用；`run.hp` / `maxHp` / `deck` 由既有结构承接 4 角色与 24 张起始牌组。
- 设置 `cb.settings.v1`：`lastSeenVersion='3.0.0'`、`textSpeed:'normal'|'fast'|'instant'`、`skipReadStory:boolean`；旧档缺失字段使用默认值。
- 历史条目：新增 `endingId`（`ending_rekindle|ending_break|ending_crown|ending_shore`，入参兼容缩写）与 `sideDone`（0–4）；统计输出 `byChapter`、`endings`、`endingSeen`、`heatmap[4][6]`；筛选 `{chapter:'all'|1|2|3, endingId:'all'|endingId}`。
- 图鉴剧情条目：`V30.act3CodexEntries()` **19 条**（2 幕概览 + 序章 1 + 旁白 4 + 支线 4 + 结局 4 + 余烬残页 3 + 短篇 1）；未解锁 `locked:true` 且 `key` 为空，不写入完成度；隐藏结局未解锁时不显示真名。
- 资源：`assets/ash_wanderer.png`；`assets/enemies/{tidehusk,oathwing,namescribe,tidepriest,oathshade,noctking_p1,noctking_p2,noctking_p3}.png`；`assets/cards/<16 ids>.webp`；`assets/story/{act3_interlude,act3_landing,act3_belltower,act3_campfire,side_vera,side_knight,side_morn,side_wanderer,end_rekindle,end_break,end_crown,end_shore}.webp`；均由 `scripts/gen-v30-assets.py` 生成并纳入 SW 预缓存。

**规则口径（施工不得改错）**

- 灼痕上限 5；敌方回合结束引爆每层 2 点无视护甲余烬伤害后清零；引爆每层 3 点无视护甲伤害 + 1 余烬护盾；余烬护盾上限 12、跨回合保留、受击顺序 护甲 → 余烬护盾 → 生命、归零碎盾全体 3 伤害 + 1 灼痕（`sunless_crown` +1）；灰烬行者 70 HP、24 张起始、开局 4 余烬护盾。
- 无昼之王 260 HP、三阶段阈值 1.0 / 0.66 / 0.33；二阶段半血狂怒 +3 力量 +2 荆棘、二阶段「召影」once 召唤 2 只誓影（`oathshade` 30 HP，`maxMinions=2`）；三阶段首步 3 段攻击。
- 16 新卡 key 与顺序以 `V30_DATA.CARDS` 为准：`shahen,yujin_bizhang,duanchao_yinran,buxi_bilei,shihuo_qiang,huichao_hufu,chaoluo_zhan,wangzuo_yuwen,nichaobu,shiyue_huixiang,huijin_xiji,bumie_yuhuo,canwang_caijue,chaoxia_diyu,poye_zhiren,zhongshi_bilei`；灰烬行者专属 4 张为 `shahen / yujin_bizhang / duanchao_yinran / buxi_bilei`（`buxi_bilei` 不在起始牌组，仅在奖励池）。
- 新遗物：`ember_compass`（开局 +2 余烬护盾）、`sunless_crown`（首领遗物：碎盾灼痕 1→2）、`tide_hourglass`、`nameburn_ring`；新药水：`scorch_flask`（全体灼痕 +2）、`tide_brew`（余烬护盾 +8）、`eclipse_tonic`（全体易伤 2）。
- 支线奖励 / 隐藏结局门槛 / 8 项成就 / 三幕评级口径见 01 §12.4 / §12.6、§14.3 与 `tests/v30-rules.test.js`；不得回改旧 37 卡 / 12 敌 / 3 角色 / 旧遗物药水事件基础数值。

**测试与命令（v3.0 相关）**

```powershell
cd game
npm test                    # 273 条（13 套；含 tests/v30-rules.test.js 34 条、v31-story 20、v31-meta 14、v31-enemy 6）
npm run test:e2e:v30        # 102 条 v3.0 专项 E2E
npm run test:e2e:v31        # 68 条 v3.1 规则 / 剧情 / 界面专项
npm run test:e2e:v31ui      # 108 条四档视口界面专项
npm run test:e2e:v31pace    # 36 条 #17 战斗节奏与弹层布局专项
npm run test:e2e:v31enemy   # 20 条 #18 敌人机制下放专项
npm run test:e2e:v31narrator # 15 条 Windows Narrator 走查修复回归
npm run test:e2e:fast       # 7 条快速冒烟
npm run test:preview:v30    # 38 张，输出 ..\预览图\v3.2预览图\03_剧情与系统\
node --check src/core/v30-data.js src/ui/v30.js src/ui/v30-story.js
```

**里程碑基线结果（2026-12-21 晚，#19 / #24 / #23 / #22 收口；Narrator 与 2026-12-22 路径整理前快照，历史数据；最终以 03 §12 与本文 §0.4 为准）**：`release-check.ps1` 全量 **6/6 exit 0**（`OK：v3.0.0 自检通过`）；`npm test` **273/273**、`e2e-fast` 7/7、全量 `e2e` **342/342**；专项 `comprehensive` 78 / `v2` 20 / `v21` 49 / `a11y` 16 / `pwa` 10 / `touch` 6/6 / `v22` 32 / `v23` 40 / `v24` 37 / `v25` 32 / `v26` 43 / `v27` 44 / `v30` 102 / `v31` 68 / `v31ui` 108 / `v31pace` 36 / `v31enemy` 20 / `v31en` 39 / `v31fix` 15 全部通过；`tests/sim.js` 72,000 局新基线（超时 0，另 `--ember=on` / `--blessing=hp` 各 24,000）写入 `game/BALANCE.md`；`preview-v30` 38 张 + `preview-v31en` 20 张 all clean（v2.1 / v2.3–v2.7 历史预览此前已重拍归档）；`desktop\build.ps1` 重建 `烬誓之旅\烬誓之旅.exe`（**68,096 B**，Narrator 前快照）并两阶段冒烟 PASS，前端 **125/125** SHA-256 一致；`发布物\烬誓之旅_PWA网页版_v3.0.0.zip` 重打包（Narrator 前快照：194 文件；最终 195 文件见下方与 03 §0.10）；根目录 GitHub 开源文件 `LICENSE`（MIT）/ `LICENSE-ASSETS.md`（CC BY-NC-SA 4.0）/ `README.md` / `.gitignore` / `.github/workflows/ci.yml` 已就绪。**【未完成】环境项（现行）**：真实试玩问卷样本、英语母语审校、真实手机 / 平板与低端真机帧率（**Windows Narrator 全量走查与 GitHub Actions 远端触发 #7 已完成；Tomcat + MySQL 联调不加入——联网功能已移除，见 §0.3**）；不阻断单机开源交付。

**Windows Narrator 全量走查结果（2026-12-21 晚，已闭环）**：真实 Windows Narrator + 独立 Chrome（`--force-renderer-accessibility` / CDP 9222）+ UIA 焦点树 + WScript OS Tab/Enter，逐屏走查公告 / 标题与更多抽屉 / 设置四页签 / 新手引导 / 开局·战前·战后·篝火剧情与抉择 / 地图 / 单敌与双敌战斗 / 卡牌详情 / 奖励 / 商店 / 选牌弹窗 / 篝火 / 奇遇 / 成就 / 图鉴 8 页签 / 统计 / 存档槽 / 导入导出 / 自定义种子 / 余烬残忆 / 收藏馆 / 试炼 / 结算。源码修复（`game/`）：① `src/ui/input.js` 扩展模态选择器到 `.title-screen / .v30-story-view / .v25-trial-intro`，标题打开时 `#game` 与顶部 4 按钮 `inert`，动态弹层 MutationObserver 自动注册 + `[data-modal-autofocus]` + 触发元素记录与归还；保留 `__v21Modal.top()` 对标题返回空串的旧语义；② `index.html` 在 `v30-story-open` 时全局 keydown 早退；`#pickView` Enter/Space；`#seedInput` aria-label；`#result` dialog 语义；选牌后按 `data-uid` 恢复焦点；③ `src/ui/render.js` 补齐 `.pintent / #intentBadge / .reward-pick / .pick-card / .card-zoom` 的 `role / tabindex / aria-label / Enter·Space`；④ `src/ui/v26.js` `movePicker` 忽略 `.done`；⑤ `src/ui/v30-story.js` `#v30StoryNext` 自动聚焦、本地化 `aria-label`、选项 / 结果行聚焦；⑥ `src/flow/meta.js` 设置 `#setMute / #animOpts / #setColorblind / #setCloud` 补带设置名的中英 `aria-label`。新增 `tests/e2e-v31-narrator.js` **14/14**（已入 `package.json`、`release-check.ps1` 与两份 CI）；回归通过：`npm test` 273、全量 `e2e` 342、`e2e-fast` 7、`e2e-v21` 49、`v21-a11y` 16、`e2e-v22` 32、`e2e-v24` 37、`e2e-v26` 43（音频淡入测试时钟断言稳定化）、`e2e-v30` 102、`e2e-v31` 68、`e2e-v31ui` 108、`e2e-v31-fixes` 15。按约定未重跑全量 release-check / 模拟 / 预览。发布物：`desktop\build.ps1` 同步前端（未跑 exe 冒烟），`烬誓之旅\game` 前端 125/125 SHA-256 一致，exe 68,096 B（SHA-256 `8a6ada25…f8537e`，见 03 §0.10）；PWA zip 195 文件（2026-12-22 同步 manifest 元数据后重打，**35,309,893 B**，SHA-256 `92d39113…88920cc`，见 03 §0.10）。已知非阻断限制见 03 §0.10（战斗 Tab 沿用目标 / 预设快捷键、无键盘确认出牌、部分按钮名缺上下文等）。

---

## 0.2 v3.0.0 续修规范（v3.1 内部代号，2026-12-21 晚，历史基线；现行见 §0.4）

**版本与体量**：对外 **3.2.0**（`package.json` 3.2.0 / `V30.VERSION='3.2.0'` / `sw.js` `cb-shell-v3.2.0`）；PRECACHE **129**（34 核心壳 + 95 美术）、`index.html` **122,654 ≤ 184,320 B（180 KB 红线）**。角色 4、卡牌 53、敌人 **19**（含 `veil_bound`）、遗物 16（12 普通 + 4 首领）、药水 7、成就 **38**、试炼 5、幕 3、结局 4、支线 4、事件池 5、图鉴第三幕剧情 **19 条**、收藏馆 18 条 / 6 牌背、存档槽最多 4。

**新增 / 改动模块**

| 文件 | 变更 |
|---|---|
| `src/core/ember.js`（新） | `window.EmberRules`：余烬残忆 / 守誓者的祝福纯规则；键 `cb.ember.v1`；`settle / blessingEligible / setBlessing / buyStarter / buyPotion / buyPage / loadout / applyLoadout` |
| `src/ui/v31-story.js`（新） | `window.V31Story`：第一幕 S0–S8、第二幕 6 节拍、第三幕重排、视角层 `getLine(key, heroId)`；键 `cb.story.v31.v1`（`seen / pages{iseran,vera,morn} / remember / introSeen / veil`）；不改 `cb.story.v1` / `cb.story.act3.v1` |
| `src/core/rules.js` | `ASCENSION_LADDER` 新阶梯；第一幕遭遇与敌人数值；`curatedFirstReward / markFirstRewardDone`；`rollBossRelicChoices`（第三幕优先 `sunless_crown`）；`rollPotionDropWithGuarantee / grantPotionBeforeThreat`；经济常量 `GOLD_REWARD=[35,60,70]`、`SHOP_PRICES`（卡 20/35/55、遗物 55、删牌 25）、`CAMPFIRE_HEAL_RATIO=0.25`、`CAMPFIRE_UPGRADE_HEAL_RATIO=0.08`；`DAILY_ASCENSION_POOL=[0,1,2]` / `DAILY_CHAR_POOL` / `dailyRotation`；成就 38 项 + `daily_fast` 45 回合；破甲重刺破甲 4（升级 6）、灵泉涌动升级抽 3、灵魂汲取升级抽 1；**#18 敌人机制下放**：4 名池敌 `trait`（wraith·bloodwail / cultist·waneBurn / duskblade·ambush / shade·soulEater）、cryptpriest `trait` + `intent.steps` 仪轨（保留旧 pool/meta）、priestess `variants.bloodRitual`（治疗 + 血纱护友）、act2 精英 priestess 节点 `variant='bloodRitual'`、节点 / encounter / `scaleEnemy` / `makeEnemyUnit` 透传 `variant` 与 `trait`、`usePotion` 泣血治疗 -50%、`withSummonIntent` 删除 `steps`；体积预算 156 KB |
| `src/flow/battle.js` | 余烬装载 / 结算（`!o.dailyDate && window.EmberRules`：每日不吃装载）；祝福局不计成就 / 记录；首战策展三选一；精英与首领胜后首领遗物三选一；药水保底；第一幕首领击败写 `act1_clear` 并弹「新角色解锁」；v3.1 剧情节拍接入；**#18**：`playerHealMult()` 统一吸血 / 遗物击杀回复泣血倍率、`playerHurtThisRound`（applyDamage / 灼烧 / 新回合重置）、`enemyAct` 偷袭 +2 / 噬魂有甲 +2 / 泣血命中后 `healDown=1` / 熄灼每 3 个自身行动回合 -1 层 / `blockAllyPick='lowest'` 血纱护最低血友军；体积预算 104 KB |
| `src/ui/v30.js` | `isCharUnlocked()` = `act1_clear` 成就或幕间已完成；余烬面板 `openEmber / closeEmber / emberState / onRunSettled / loadoutToast`；微教学 `TIP_DEFS / fireTip / scanTips / tipsState / resetTips`（`cb.tips.v1`、`#v31Tip`、每 500ms 扫描）；**#16 标题两层**：`ensureTitleMore / openTitleMore / resetTitleMoreUI`（`#titleMoreBtn`、`#titleMorePanel`、`#titleMoreExtra`、`#titleMoreGrid`、`#titleMoreClose`，11 个标题入口移入抽屉，首屏回第一层，`aria-expanded` 同步，焦点归还 / Esc / 遮罩关闭）；难度摘要 `syncAscDesc()` → `#v31AscDesc`；**设置四页签**：`ensureSettingsLayout / setTabActive / syncSettingsTabs / syncV31Text / observeSettingsUI / resetAllSettings`（`#v31SetTabs`、`.v31-set-tab`、`#v31SetPanes`、`.v31-set-pane`、折叠组 `#v31FxFold / #v31KeyFold`（§0.3 已移除 `v31CloudFold`）、`#v31SetReset`、`[data-v31-zh/en]` 双语；高级页顶部单机说明 note（不写进 i18n）；`init()` 在 `wrapUI(); bindEvents();` 后补首帧 `decorateTitle()` |
| `src/ui/render.js` | `summonPreview / intentFull / intentShort / intentTxt(it,S,unit)`；`data-intent-tip` 点击 / 轻触弹 `#intentTip`（`ensureIntentTip`，Esc 关闭）；`phaseInfo(unit)` + `.phase-mark` / `.pphase`；**#18**：`traitInfo / traitTip` 中英说明、`statusTokens` 追加 `.chip.trait`（◆规则名）与玩家 `泣血 · 治疗-50%` chip、意图 badge / chip / 多敌意图条 tip 追加特性说明、`intentFull` 的 `blockAlly` 在 `blockAllyPick==='lowest'` 且存在其他存活友军时显示「护 X→友军」 |
| `src/flow/meta.js`、`src/ui/i18n.js` | `TUTORIAL_STEPS` 第 2 步（意图数值）/ 第 4 步（药水与首领遗物）更新；i18n 中英同步（38 成就 / 余烬 / 微教学 / 每日 / 幕间改名） |
| `src/ui/theme-v30.css` | 字号下限（`.card .desc/.type/.tag/.flavor`，≤900px 隐藏 flavor）/ `.card.selected` 1.24× / `.intent-tip` / `.hpbar / .phase-mark / .pphase` / `.v31-tip` / `.map-node.avail::after`（可前往 / GO）/ `.locked` 透明度 .35；**#16**：标题首屏精简隐藏（`.char-epithet / .char-mark`、非锁定 `.ctag-misc`、`.asc-badge / .asc-chips / .asc-lock-ico / .asc-lock-sub`、`#titleDailyBadges{display:none!important}`）、`.title-more-panel / .tmp-sheet / .tmp-head / .tmp-body / .tmp-extra / .tmp-grid / .tmp-close`、`.v31-asc-desc`、`#v31SetTabs / .v31-set-tab`、`.v31-set-pane / .v31-set-desc`、`.v31-fold`、`.v31-set-reset` |
| `scripts/font-floor.js`（新） | 把 `src/ui/*.css` 与 `index.html` 内联 `<style>` 中 <12px 字号抬到 12px；幂等；`--check` 只检查不写（已改写 CSS 315 处 + index 135 处） |
| `index.html` | 加载顺序加 `ember.js`（rules 后）与 `v31-story.js`（v30-story 后、v30 前）；红线 **184,320** |
| `scripts/gen-v30-assets.py` | 重写：矢量纹章占位（无文字 / emoji / 烘焙 / 空框）、`AI_DONE` 37 张跳过、`--force` 重建占位 |

**规则口径（施工不得改错）**

- **敌人机制下放（#18 P1-09）**：① 池敌独有规则（不改 `pool`，`ENEMIES[id].trait` → `unit.trait`）：余烬祭司·熄灼（`waneBurn`：每 3 个自身行动回合、在回合末灼烧结算前熄灭自身 1 层 `status.burn`，`traitActCount` 计数）；泣血怨灵·泣血（`bloodwail`：攻击造成 `hpLoss>0` 后置 `S.player.healDown=1`，下个玩家回合内吸血 / 药水 / 遗物击杀回复 ×0.5 向上取整，`endTurn` 开头清零）；暮刃刺客·偷袭（`ambush`：攻击结算时 `!S.playerHurtThisRound` 则本次首击 +2；`playerHurtThisRound` 在 `applyDamage` 玩家掉血 / 玩家灼烧掉血时置 true，`startPlayerTurn` 重置）；噬魂幽影·噬魂（`soulEater`：攻击结算时 `player.block>0` 则首击 +2）。HUD `.chip.trait` 不计入系统关键词（`KEYWORDS` 仍 5 项）。② 墓誓祭司 `intent.steps`（`nextIntent` 优先 steps）：骨帷 block 12 → 墓誓斩 attack 16+atkBonus + alsoWeak 1 → 净焰祷 block 8 + clearScorch → 镇魂祷 weak 1 + alsoVuln 1 → 唤刃 summon duskblade（count 1 / maxMinions 1 / maxSummons 2 / hpMult .5 / atkBonus 0 / encFloor 0）；旧 `intent.pool / meta` 保留（历史接口与测试仍读）。③ 血月女祭司第二幕精英节点 `variant:'bloodRitual'` → `variants.bloodRitual.intent.steps`：祭礼帷幕 block 12 → 血月斩 attack 14+atkBonus → 血月祭 heal 10 + block 6 → 血纱庇护 blockAlly 8（`trait.blockAllyPick='lowest'`，目标为生命比例最低的其他存活友军，无友军则自身）→ 低语诅咒 weak 1 + alsoVuln 1；基础 `ENEMIES.priestess` 与第一幕不变。④ 每幕小队组合 ≥2（`packName`）：第一幕 怨灵与猎犬 / 余烬祭司与骨犬 / 铁誓护卫编队；第二幕 祭司与怨灵 / 双生怨灵 / 唤骨祭仪 / 铁誓护卫编队；第三幕 焚名书吏与誓翼 / 逆潮祭司与溺者。⑤ 验收：首次 10 场意图签名（trait + 意图形状）≥6 种（seed 12346 / 12348 白盒）；问卷「敌人重复 ≥3.5/5」待真实试玩样本，不伪造。
- **余烬残忆**：结算 = `floorsReached × 2 + elitesWon × 3 + bossesWon × 5 + (win ? 20 : 0)`；`floorsReached = max(1, (chapter-1)*7 + floor + 1)`；兑换 `starter 30 / potion 25 / page 15`；起始备选牌每角色 2 选 1（`STARTER_SWAPS`）替换 1 张同定位牌；启程药水每局 1 瓶随机；残页 `['iseran','vera','morn']`，`buyPage` 成功后调 `V31Story.collectPage`。
- **守誓者的祝福**：连续 2 局 `!win && chapter<=1 && floor<3` 失败后可开启；`hp` = 最大生命 +10%（向上取整并同步回血）；`potion` = 开局 +1 随机药水；中断清零并自动关闭；`run.blessing` 标记的局不计成就 / 最佳记录 / 历史评级。
- **进阶阶梯**（`ASCENSION_LADDER` A0–A5）：A1 HP +5%；A2 HP +6%、精英攻 +1；A3 HP +8%、全员攻 +1、精英攻 +1、精英概率提升；A4 HP +10%、全员攻 +1、精英攻 +1、篝火回复 ×0.75；A5 HP +12%、全员攻 +1、精英 / 首领攻 +1、篝火 ×0.75。
- **每日挑战**：`dailyRotation(dateKey)` 决定角色（knight / pyromancer / bonewalker）与进阶（0–2）+ 3 条词缀 5 选 3；不吃余烬装载；`daily_fast` 45 回合。
- **第一幕**：`ENCOUNTERS[0]` = 狂乱骨犬 → 幽铠守卫（精英，80 HP / 1 荆棘，劈砍 11/13/15、护甲 10/12/14）→ 骸骨魔王·莫尔葛（首领，168 HP，攻 18/20/23/26、护甲 12/14/16、虚弱 2）；永夜女皇·薇尔 190 HP 在第二幕。
- **经济与掉落**：每局首战 `curatedFirstReward(run)` 返回 `['poying','tieyi','yuhuo']`，`markFirstRewardDone` 后不再给；`POTION_DROP_CHANCE={normal:0.35, elite:0.65}`；`rollPotionDropWithGuarantee` 空栏且 `nextRowThreat` 时保底（精英 / 首领不保底）；`grantPotionBeforeThreat` 每幕每层仅一次（`run.potionGrantLog`）；篝火休息 25% 最大生命 + 锻造升级另回 8%；精英 / 首领胜后 `rollBossRelicChoices` 4 选 3（第三幕优先含无昼残冕）。
- **灰烬行者解锁**：`V30.isCharUnlocked()` 读 `cb.ach.v1` 的 `act1_clear` 或幕间 `done`。
- **剧情档案**：`cb.story.v31.v1` `{version:1, seen:{}, pages:{iseran,vera,morn}, remember:false, introSeen:false, veil:''}`，与 `cb.story.v1` / `cb.story.act3.v1` 互不覆盖；幕间显示名改「幕间 · 余烬彼岸」（`PROLOGUE_TITLE`），标识符保持 `prologue`。

**界面口径（#16 标题两层 / 设置四页签，2026-12-21 晚）**

- **标题首屏（第一层）**：只保留 4 角色卡、6 档难度 + `#v31AscDesc` 当前难度摘要、存档槽、启程配置、`#titleStart` / `#titleResume` 与底栏（每日挑战 / 设置 / 更多 3 控件）；首屏可见文本 ≤55（实测 1600 / 1366 / 500 / 360 均 43 项、控件 15）。角色卡隐藏称号 / 徽记 / 未解锁杂项标签；难度卡隐藏徽章与锁图标，保留「需 N 胜解锁」文本。
- **「更多」抽屉（第二层）**：`#titleMoreBtn` 点开 `#titleMorePanel`（默认 `hidden`，`screen.more-open`）；`#titleMoreExtra` 收纳 `#titleStats / #dailyAffixBar / #v30TitleProgress`，`#titleMoreGrid` 收纳 `titleTutorial / titleAch / titleCodex / titleGallery / titleTrials / titleHistory / statsBtn / titleSeed / v30EmberBtn / v27TitlePrologue / titleNotice`（11 个常驻入口）；每次回到标题 `resetTitleMoreUI()` 回到第一层；点遮罩 / `#titleMoreClose` / Esc 关闭并在面板内时把焦点还给 `#titleMoreBtn`。**DOM 仍在文档中，旧测试的 JS `.click()` 选择器全部可用，但 `#titleScreen.innerText` 不含隐藏抽屉文本**（断言词缀 / 统计请读对应节点 `textContent` 或先点开抽屉）。
- **设置四页签**：`.settings-box` 内 `#v31SetTabs`（`role=tablist`，4 个 `.v31-set-tab[data-set-tab=graphics|audio|aux|adv]`，左右方向键切换）→ `#v26SetBlock` 内 `#v31SetPanes` 4 个 `.v31-set-pane[data-pane]`；`setTabActive` 同步 `on / aria-selected / tabindex / hidden`，默认 `graphics`。**画面**（主题 / 字号 / 高对比 / 折叠 `#v31FxFold`：视觉预设 + 5 特效开关 + 动画强度 + 体验快捷项 + 战斗演出预设与伤害合并，可见控件 7）；**音频**（场景音景 + 3 音量滑块 + 静音，5）；**辅助**（剧情文本速度 / 已读快进 / 折叠 `#v31KeyFold` 键位重绑 / 色盲，5）；**高级**（语言 / UI 缩放，5；§0.3 清理后顶部新增纯单机离线说明，无云端折叠）；每页可见控件 ≤8。页脚 `#v31SetReset`「恢复默认设置」：V26 默认 + V30 剧情默认 + 音量 .9/.8/.55 + 取消静音 / 动画 full / 语言 zh / 色盲关 / 缩放 1，调用 `persistSettings()`，**不删存档 / 成就 / 战绩**。`observeSettingsUI()` 监听 `body` 与 `#settings` class，语言切换与打开时重同步；`[data-v31-zh/en]` 文本由 `syncV31Text()` 替换（容器型按钮 / 页签条本身不可带该属性）。

**界面口径（#17 战斗节奏与弹层布局，2026-12-21 晚）**

- **敌方回合 2× 快进**：`V24` 导出 `toggleEnemyFast / setEnemyFast / isEnemyFast / refreshTurnSpeed / skipResolve / isResolveSkipped / isCardBurstOverBudget / getCardBurst / getLastPresetNotice / showPresetToast`；`timeScale(ms)` 在 `full`/`lite` 基础上，仅当 `enemyFast && inEnemyTurn()` 再 ×0.5。`#v24EnemySpeed`（`hidden`，`pointer-events:none`）仅在敌方回合显示「⏩ 敌方回合 · 点击 / 空格 2× 快进」，点击非交互空白或按空格切换 2×，回合结束自动复位；`#enrageBanner` / 战斗日志 / 卡牌详情 / 设置 / 标题打开时不触发。`#v24PresetToast` 开战（`V24.beginBattle`）显示「演出预设：完整 / 快速 / 极简 · 1.0× / 0.6× / 瞬切（已记住，本场生效）」，战斗内切换显示「已切换演出预设：…（下一场自动沿用）」并持久化。
- **出牌队列与结算跳过**：`V24.cardPlayed` 以 `state/turnNo` 为界累计；前 3 张正常演出，第 4 张起 `over=true`，跳过 `castCardFx` 并在日志写「· 动画合并」。`battle.js resolveCard` 的 `fast(ms)`：anim off → 0；`isResolveSkipped()` → 0；`isCardBurstOverBudget()` → `sleep(min(ms,35))`；`fx.js hitFreeze` 同样短路。玩家结算中点击空白或空格调用 `skipResolve()`。敌方回合等待压缩（`endTurn` 260→180/160、灼烧 320→240、末尾 300→180；`enemyAct` 700→420、末尾 320→220）；`showEnrageBanner` 上限 600ms 且点击 / 空格 / Enter / Esc 跳过；`V30Story.getEndingTiming()` = `{transitionMs:280, glowMs:1100, budgetMs:1200}`。
- **战斗日志**：非模态右上角浮层（`.v24-log-backdrop` 隐藏、无 `aria-modal`、打开不抢焦点），`syncStaticLabels` 关闭按钮文案为「收起 / Collapse」；`openLog / closeLog` 仅当焦点在面板内或 body 时归还 `#battleLog`。
- **图鉴两栏抽屉**：`V30` 导出 `ensureCodexDrawer / selectCodexCard / decorateCodex / ensureStatsPage / decorateStats / openChartZoom / closeChartZoom`。`#codexView .v31-codex-box`（1600：1300×724；500 / 360 上下堆叠），左 `#codexGrid` 直接子项仍为 `.codex-card`（加 `.v31-codex-row`），右 `#v31CodexDetail`（`#v31CdArt / #v31CdTag / #v31CdCount / #v31CdTitle / #v31CdSub / #v31CodexOpenBtn`）；选中同步 `.on` + `aria-current="true"`，↑↓ Home End / Enter / Space 选择，剧情条目（非 `v30` 前缀 key）按钮回放完整档案；说明文案取条目内最长 span（`codexSubText`）。
- **统计页**：`#statsBody` 两列 grid（左 `stats-cards` + `stats-grid`，右 `stats-endings` / `picks` / `tl`）；5 个 `.v31-chart-sec` 各插 `.v31-chart-zoom-btn[data-v31-chart=heat|endings|deaths|picks|timeline]`；放大弹层 `#v31ChartZoom.overlay.meta-view.v31-chart-zoom` 克隆目标 section 为 `.v31-cz-clone`（移除按钮），`window` capture 先接管 Esc（避免被 `statsOpen` 全局取消键关闭统计页），关闭回焦触发按钮。`v26-show-data` 数据表视图隐藏 `#statsBody`。
- **试炼大厅**：`v25.js renderTrialHall` 单 `.v25-trial-grid-main` 放 5 关正式试炼（≥1000px 5 列一屏），后续 2 个占位折叠进 `details.v25-trial-more`（默认收起）；`.v25-trial-card.future` 仍在 DOM，`v27.js` 角色试用卡追加在 `#trialHallBody` 末尾。
- **测试注意**：`e2e-v31-pace.js`（36 条，两视口）读 `window.V24.getCardBurst()` / `getLastPresetNotice()`、`window.__battle.setFxPreset / setState / playCard / endTurn / startBattleFormation`；手牌 state 条目只有 `{id, uid}`，攻击牌按 `id==='zhanhun'` 取；`document.body.click()` 用于敌方回合切 2×、结算中跳过；`e2e-v24.js` 日志打开断言已改为「不抢焦点」（`activeElement.id !== 'battleLogClose'`）。

**界面口径（#18 敌人机制下放，2026-12-21 晚）**

- **独有规则 chip**：敌人面板 `statusTokens(unit)` 末尾追加 `{cls:'trait', html:'◆'+规则名, tip: 名称+'：'+说明}`（中英随 `body.lang-en` 切 `nameEn/descEn`）；`theme-v30.css` 末尾 `.chip.trait` 金棕色描边（色盲模式高对比兜底）。玩家受泣血影响时 `unit.healDown>0` 追加 chip「泣血 · 治疗-50%」。
- **意图 tooltip**：`intentSummary` / `renderIntent`（单敌 badge `dataset.intentTip`）/ 多敌 `.mi-item` 的提示统一追加 `｜特性：说明`（`traitTip(unit)`）；点击 badge / chip 仍弹 `#intentTip`。血月祭仪 `blockAlly` 存在其他存活友军时 `intentFull` 返回「护 X→友军」，无友军或旧影护仍为「护 X→主敌」。
- **测试注意**：`e2e-v31-enemy.js`（20 条，1600×900）通过 `__battle.startBattle / startBattleFormation / setState / endTurn` 实跑，变体可从 `BattleRules.scaleEncounterEnemies(encV,0)` 取 `trait/intent` 注入战斗状态；`v31-enemy.test.js` 6 条白盒覆盖 pool 兼容、步进循环、地图 `variant` 透传、每幕小队、前 10 场意图签名、泣血药水结算。
- **定向适配**：`e2e-v22.js` 4 条旧数值断言同步到 v3.1 平衡（斩卫 8→7、破甲重刺 6→4、斩卫击杀不再抽牌），32/32 通过。

**界面 / 规则口径（#19 / #24 / #23，2026-12-21 晚收口）**

- **#19 英文通读（P2-05）**：`v30-data.js` 新卡补 `descEn / flavorEn / tagEn`，`render.js` 英文直出完整卡面 / 升级描述；`v30.js` 图鉴双语、`v31-story.js` `KICKER_EN`、`v30-story.js` `kickerEn / promptEn`、`i18n.js` `V30D` 自动合并、`rules.js` `veil_bound` 英文字段；`index.html` 云端行改「实验性 · 可选」并默认折叠（该行已在 §0.3 单机收口中整体删除，不加入联网功能）；`theme-v30.css` 图鉴英文行不截断。专项：`tests/v31-en.test.js` 9 条、`tests/e2e-v31-en.js` 39 条、`tests/preview-v31-en.js` 20 张（输出 `../预览图/v3.2预览图/04_英文通读/`）。预算：`v30-data.js` ≤26 KB、`render.js` ≤106 KB、`v30-story.js` ≤64 KB。
- **#24 P1-04④ / 余烬残页 / §6.3 / RISK-06**：① 第 3 层精英前破甲保底：`v30-data.js` `ELITE_OATH_GIFT`（中英 3 选项 `keep_poying / keep_duanshi / temp_poying`）；`rules.js` `deckHasGuardBreak / needsEliteGuardBreakGift / applyEliteGuardBreakGift / removeTempBattleCards`（`run.eliteGiftLog` 同幕防重复，临时牌 `tempBattle:true` 战后移除）；`battle.js` `maybeOpenEliteGift` 在 `enterMapNode` 战前弹出 `#event`，`eventChoose / eventContinue / canEventOption` 支持 `special:'elite_gift'`，胜利结算移除临时牌。**rules.js 体积红线 153,600 B，当前 153,598 B（余 2 B）**。② 余烬残页：`V31Story.SHORT_STORY`（`embershort`「余烬短篇 · 钟楼下的约定 / The Promise Beneath the Belltower」4 段中英，3/3 解锁）；`a1_s5` `autoPage:'morn'` 进入即收录；`v30.js` 第三幕图鉴追加残页 3 条 + 短篇 1 条（act3 15→19 条，collection 17→18 条 / 6 牌背）及详情分支。③ 额外存档槽 / 牌背：`ember.js` `COSTS.slot=35 / back=20`、`extraSlot / cardBack` 状态与 `buyExtraSlot / buyCardBack / hasExtraSlot / hasCardBack`；`save.js` `SAVE_SLOT_KEYS[4]='cb.save.slot4.v1'`、`SAVE_SLOT_MAX=4`、`maxSaveSlots()`（旧测试默认仍 3 槽）；`meta.js` 动态槽位；`v25.js` 第 6 款牌背 `page`「余烬残页」+ `theme-v25.css` 皮肤；`v30.js` 余烬面板「额外存档槽与牌背」。④ RISK-06：`theme-v30.css` `@media (max-width:520px)` `.v31-tip` 改两行 grid、可滚动；`v30.js resetTips()` 清空队列 / 定时器。测试：`tests/v31-fixes.test.js` 10 条、`tests/e2e-v31-fixes.js` 15 条；旧基线 `v25-rules` 18 项 / 6 牌背、`e2e-v25` 32/32、`e2e-v31` 68/68。
- **#23 sim.js 适配（BALANCE.md）**：`tests/sim.js` 接入 a1_s5 刻名 / 砸门守门怨灵战、`curatedFirstReward`、`veil_bound` 救 / 杀、#24 精英保底赠牌与临时牌清理、#18 `ambush / soulEater / bloodwail / waneBurn / bloodRitual(blockAllyPick lowest)` 与攻击附带 `alsoWeak / alsoVuln`；修复连携只加首段、`turnNo` 从 1 起、`act1EnergyBonus`；新增可选 `--ember=on` / `--blessing=hp|potion`。全量结果：**3 策略 × 24,000 = 72,000 局**（约 62.5 秒，超时 0），纯规则 greedy 全进阶 骑士 3.3% / 法师 7.2% / 使徒 6.7% / 行者 5.6%，A0 7.9 / 15.5 / 15.0 / 13.0；详见 `game/BALANCE.md`。
- **#22 里程碑收口（2026-12-21 晚）**：`release-check.ps1` 全量 6/6 exit 0（`OK：v3.0.0 自检通过`）：`npm test` **273/273**、`e2e-fast` 7/7、`e2e-comprehensive` 78/78、`e2e-v2` 20/20、`e2e-v21` 49/49、`v21-a11y` 16/16、`pwa-v21` 10/10、`v21-touch` 6/6、`e2e-v22` 32 / `e2e-v23` 40 / `e2e-v24` 37 / `e2e-v25` 32 / `e2e-v26` 43 / `e2e-v27` 44 / `e2e-v30` 102 / `e2e-v31` 68 / `e2e-v31ui` 108 / `e2e-v31pace` 36 / `e2e-v31enemy` 20 / `e2e-v31en` 39 / `e2e-v31fix` 15、全量 `e2e` **342/342**。历史测试适配：`e2e.js`（敌 19、新数值 / 经济 / 首领遗物描述 / 每日轮换 / 图鉴 19 / 键盘与英文检查）、`e2e-v27` / `e2e-v30` / `e2e-v31-pace`（图鉴 15→19）、`e2e-v21-touch`（闭合 details 裁剪可见性 + `__CB_NO_STORY__`）。真实体验修复：切语言重绘战斗动态文案并二次同步 DOM；粗指针竖屏 `run-hud` 让出左右按钮列可换行（修复 500×900 HUD 热区压叠）。预览 `preview-v30` 38 张 + `preview-v31en` 20 张重拍 all clean；`desktop/build.ps1` 重建 `烬誓之旅.exe`（68,096 B），临时整包两阶段冒烟 phase1/phase2 均 PASS，前端 125/125 SHA-256 一致（`sw.js` 为浏览器 PWA 专用，未复制）；`烬誓之旅_PWA网页版_v3.0.0.zip` 重建（194 文件，35,310,145 B）；根目录开源文件 `LICENSE / LICENSE-ASSETS.md / README.md / .gitignore / .github/workflows/ci.yml`，`game/.github/workflows/ci.yml` 同步全量 342 与 273。历史边界：真实问卷 / 英语母语审校 / 真机帧率 / Tomcat+MySQL 联调 / Actions 远端触发未本地执行（不阻断）；Narrator 走查随后于 03 §0.10 完成。

**测试与命令（v3.1 相关）**

```powershell
cd game
npm test                     # 273 条（14 套；v31-story 20 / v31-meta 14 / v31-enemy 6 / v31-en 9 / v31-fixes 10）
npm run test:e2e:v30         # 102 条 v3.0 专项 E2E
npm run test:e2e:v31         # 68 条 v3.1 规则 / 剧情 / 界面专项（含 K/L 段）
npm run test:e2e:v31ui       # 110 条四档视口（1600×900 / 1366×768 / 500×900 / 360×640；V31UI_ONLY=360 只跑单视口）
npm run test:ui:v32          # 127 条 v3.2 四档视口审计
node tests/preview-offline.js # 3 张单机收口设置高级页预览，输出 ..\预览图\v3.2预览图\05_单机设置\
npm run test:e2e:v31pace     # 36 条 #17 战斗节奏与弹层布局专项（1600×900 32 条 + 500×900 4 条）
npm run test:e2e:v31enemy    # 20 条 #18 敌人机制下放专项（1600×900）
npm run test:e2e:v31en       # 39 条 #19 英文通读专项
npm run test:e2e:v31fix      # 15 条 #24 续修补齐专项（保底 / 残页 / 槽位牌背 / 窄屏气泡）
npm run test:e2e:fast        # 7 条快速冒烟
npm run test:preview:v30     # 38 张，输出 ..\预览图\v3.2预览图\03_剧情与系统\
npm run test:preview:v31en   # 20 张英文通读截图，输出 ..\预览图\v3.2预览图\04_英文通读\
node scripts/font-floor.js --check
```

- 测试注意：`b.getState()` 返回深拷贝，改状态须用 `UI.ctx.getState()`；模板字符串正则写 `/\\d+HP/`；`tests/e2e-v31.js` J 段 anying 断言与 `RULES.makeRun(4242,'knight',0).deck` 动态比较。
- **本轮已验证**：`npm test` 247/247、`e2e-fast` 7/7、`e2e-v30` 102/102、`e2e-v31` 68/68、`e2e-v31ui` **108/108**（每视口 27 条 × 4：原 9 条 + #16 新增 18 条，合计新增 72 条）、`preview-v30` 38 张 all clean、`font-floor --check` 通过。**#16 定向回归**：`e2e-comprehensive` 78/78、`e2e-v23` 40/40、`e2e-v26` 43/43、`e2e-v27` 44/44、`e2e-v2` 20/20、`e2e-v24` 37/37（旧用例两处适配：comprehensive G2 每日角色按 `getDailyChallenge(getDailyKey())` 动态判断，v23 中文恢复读 `dailyAffixBar.textContent`）。
- **#17 已验证（2026-12-21 晚）**：`npm test` **247/247**、`e2e-fast` 7/7、新增 `test:e2e:v31pace` **36/36**（1600×900 32 条 + 500×900 4 条：图鉴两栏 / 统计全屏与图表放大 / 试炼一屏 5 关 / 预设记忆与轻提示 / 敌方 1×≤2.5s 与 2×≤1s / 出牌合并 ≤4s / 跳过结算 / Boss 横幅 ≤600ms / 结局 ≤1.2s / 日志非模态）、`e2e-v30` **102/102**、`e2e-v31` **68/68**、`e2e-v31ui` **108/108**、`preview-v30` 38 张 all clean、`font-floor --check` 通过；**#17 定向回归**：`e2e-comprehensive` 78/78、`e2e-v23` 40/40、`e2e-v24` **37/37**（日志打开断言改为不抢焦点）、`e2e-v25` 32/32、`e2e-v26` 43/43、`e2e-v27` 44/44、`e2e-v2` 20/20。`e2e-v31-pace.js` / `test:e2e:v31pace` 已加入 `package.json`、`ci.yml`、`release-check.ps1`（未跑全量自检）。
- **#18 已验证（2026-12-21 晚）**：`npm test` **273/273**（新增 `v31-enemy.test.js` 6 条）、`e2e-fast` 7/7、新增 `test:e2e:v31enemy` **20/20**（1600×900：熄灼 / 墓誓祭司 5 步仪轨含清灼痕与唤刃 / 泣血 HUD+药水 / 偷袭 / 噬魂 / 血月祭仪治疗+血纱护友 + 意图「护 8→友军」）、`e2e-v22` **32/32**（4 条旧数值断言适配 v3.1 平衡）、`e2e-v30` 102/102、`e2e-v31` 68/68、`e2e-v31ui` 108/108、`e2e-comprehensive` 78/78、`preview-v30` 38 张重拍 all clean、`font-floor --check` 通过（仅既有统计 2 处）。`e2e-v31-enemy.js` / `test:e2e:v31enemy` 已加入 `package.json`、`ci.yml`、`release-check.ps1`；预算 `rules.js` 148→156 KB、`battle.js` 100→104 KB。
- **里程碑（2026-12-21 晚已完成）**：全量 E2E **342/342**、`release-check.ps1` 6 步通过；`sim.js` 72,000 局新基线写入 `game/BALANCE.md`；`preview-v30` 38 张 + `preview-v31en` 20 张重拍 all clean；exe 68,096 B 两阶段冒烟 PASS；PWA zip 重打；根目录 LICENSE / LICENSE-ASSETS / README / .gitignore / .github 已就绪。`03` §0.5–§0.9 记录完整过程（§0.9 为里程碑最终结果）；**§0.10 为随后完成的 Narrator 走查与补丁**。
- **【未完成】真实环境项（非本地可验）**：真实试玩问卷样本、英语母语审校、真实手机 / 平板与低端真机帧率（**Windows Narrator 全量走查已完成，见上 / 03 §0.10；GitHub Actions 已推送并远端触发，运行 #7 全部通过；Tomcat + MySQL 联调不加入——联网功能已移除，见 §0.3**）。评测方案 #16–#19/#24/#23/#22 本地范围已全部完成。

---

## 0.3 单机去联网清理（2026-12-22，硬约束继续有效；发布收口最终见 §0.4）

> 本节记录清理时的迭代期口径（当时对外 3.0.0、按约定未重建发布物）；最终版本号已升级 **3.2.1**，exe / PWA zip 已重建并全量自检通过，见 §0.4.1 与 `03 §13.6`。

- **硬约束（不加入联网功能）**：游戏为纯单机离线运行，**不加入**云端战绩开关、战绩自动上传、在线排行榜、云存档上传 / 下载、云端每日挑战、账号体系、联网埋点、任何 `fetch` / Cloud API；不部署服务器，不需要 Tomcat / MySQL / Servlet 后端。**保留**「在线 PWA 首次加载 / 更新」：仅用于本地部署后的安装与离线壳更新（`sw.js` 缓存名清理时 `cb-shell-v3.2.0`，v3.2.0 已升级 `cb-shell-v3.2.0`，PRECACHE 129 项），不访问远程业务接口、不消耗额外云端资源。
- **已删除文件**：`game/src/api.js`（`window.BattleApi`）、`game/server/` 全部（10 个文件：`CLOUD_CHECKLIST.md`、`README.md`、`db/schema.sql`、`pom.xml`、4 个 Servlet、`Db.java`、`web/WEB-INF/web.xml`）。
- **已清理代码**：`rules.js normalizeSettings` 不再输出 `cloudEnabled / cloudNickname`（旧档旧字段安全忽略）；`save.js` 不再写云端字段、不再调用 `applyCloudSettings`；`battle.js` 删除 `submitCloudRun`；`flow/meta.js` 删除 5 个 cloud 状态与整段云端模块，仅保留 `currentDailyChallenge() { return RULES.dailyChallenge(null); }`，移除 `syncCloudDaily / cloudBoardOpen / applyCloudSettings` 与云端控件同步；`fx.js` 移除 `cloudBoardView`；`v26.js` 移除 Esc 关闭 `cloudBoardOpen`；`v30.js` 移除高级页云端行分拣、`v31CloudFold`、重置 `setCloud`，并在高级页顶部插入纯单机说明（不写进 i18n，使用 `data-v31-zh/en`）。
- **已清理界面 / 样式**：`index.html` 删除 `#setCloudRow`、`#cloudBoardView`、`src/api.js`、云端事件监听与调试接口；`theme.css` 删除 `.set-row.set-cloud / #cloudStatus / #cloudBoardView / .cloud-board-*`，`theme-v21.css` 移除 `.cloud-board-list` 滚动条规则，`theme-v27.css` 移除 `.set-cloud` 响应式规则；`theme.css` 保留单机说明注释。高级页现为「顶部单机说明 → 语言 → 界面缩放 → 底部恢复默认说明 → 恢复默认 / 关闭」，仍 5 个可见控件，无空白孤行、无溢出；英文页无中文残留。
- **文案口径**：`i18n.js` 删除云端词条，祝福文案去掉云端排行表述；`ember.js view` 注释去掉云端排行；高级页说明固定为：
  - 中文：`纯单机离线运行：无账号、云存档或在线排行榜，全部数据保存在本机。`
  - 英文：`Offline single-player: no account, cloud saves or online leaderboards; all data stays on this device.`
- **测试口径**：`npm test` **273/273**（`v2-features` 删除 `require('../src/api.js')`，R7 改为单机收口静态断言；`rules` 深比较移除 cloud 字段；`comprehensive` 脚本顺序 14→13 并增补无 `api.js` / `server/` 与无云端入口断言；`v27-rules` PRECACHE 129；`pwa-v21` want 去 `api.js`；`v31-en` V31EN-08 改为静态无云端断言）；定向 E2E：`e2e-v2` **20/20**（R7 五条改为 DOM / API / 存储无云端断言，保持计数）、`e2e-v31-ui` **110/110**（每视口仍 27 条，高级页 marks 改为 `#langOpts` + `#scaleOpts`，折叠组仅 `v31FxFold / v31KeyFold` 并断言无云端入口）、`e2e-v31-en` **39/39**（EN-08～10 改为单机收口三条，英文无 CJK）、`e2e-v31-fixes` **15/15**、`e2e-fast` **7/7**、`pwa-v21` **10/10**（PRECACHE 129 含 95 美术）、`ui-v32-audit` **127/127**、`e2e-v21` **49/49**。
- **本版预览**：`node tests/preview-offline.js` 输出 `预览图/v3.2预览图/05_单机设置/` 3 张：`01_settings-adv-1600.png`、`02_settings-adv-500.png`、`03_settings-adv-en-1600.png`。几何：1600 面板 1180×324、高级面板 1124×180；500 面板 480×287 @ (10,307)、高级面板 460×158；三档 `boxOverflow` / `paneOverflow` 均为 0、`docOverflowX=false`、`leaked=[]`。
- **工程同步**：`package.json` description 改为纯单机；`scripts/release-check.ps1` 语法列表移除 `src/api.js`，并新增检查 `src/api.js` / `server/` 不存在与 `index.html` 不含 `api.js` / 云端入口；`game/README.md` / `game/RELEASE.md` / `game/网页端使用说明.txt` / `desktop/README.md` / `desktop/使用说明.txt` / 根 `README.md` 同步为不加入联网功能口径。`烬誓之旅/game` 前端已同步最终 v3.2.0 源码（**131/131** SHA-256 一致，旧 `api.js` 已移除）；最终 exe 与 PWA zip 重建结果见 §0.4 与 03 §12。

---

## 0.4 v3.2.0 正式升级与发布收口（2026-12-22，历史收口时点）

- **版本与体积**：`package.json` **3.2.0**；`V30.VERSION='3.2.0'`；`V30_DATA.VERSION='3.2.0'`；`V32.version='3.2.0-ui'`；3.2.0 公告中英文案已更新；`sw.js` `CACHE_NAME='cb-shell-v3.2.0'`、PRECACHE **129**（34 核心壳 + 95 美术）；`index.html` **122,654 B ≤ 184,320 B（余 61,666 B）**；`rules.js` 153,598 B 未改；玩法 / 数值 / 流程未改。
- **WebView2 修复**：`index.html` 删除字体 `<link rel="preload" ... crossorigin>`（WebView2 `file://` 下报 `HTMLLinkElement` 资源 error，导致 exe 冒烟失败）；字体仍由 `tokens.css` `@font-face` 加载。**后续勿在 `index.html` 恢复该 preload。**
- **v3.2 布局收口（`src/ui/components.css`，视觉矩阵 24/24 clean）**：44px 顶栏命中区下，桌面 `#fxPresetBtn { top: calc(1.4vh + 4.5vh + 50px) }` 避开 `#battleLog`；竖屏 `.settings-btn / .exit-btn` 重排到 `20% + 1.1vh + 50px / +102px`；桌面（≥701px）`.exit-btn { left: calc(50% + 17.2vh + 24px) }` 避开 A 组；`body.portrait .run-hud` 始终左右让位（左 `44px + 2.6vw` / 右 `104px + 2.6vw`）并 `flex-wrap: wrap` 居中，中英文不压叠。**修改顶栏按钮尺寸 / 位置后必须复跑 `visual-v21.js` 与 `ui-v32-audit.js`。**
- **最终验收**：`scripts/release-check.ps1` **6/6 exit 0**（`OK：v3.2.0 自检通过`）；`npm test` 273/273；`e2e-fast` 7；全量 `e2e` **344/344**；`e2e-v21` 49；`comprehensive` 78；`v2` 20 / `a11y` 16 / `pwa` 10 / `touch` 6 状态 / `v22` 32 / `v23` 40 / `v24` 37 / `v25` 32 / `v26` 43 / `v27` 44 / `v30` 102 / `v31` 68 / `v31-ui` 110 / `v31-pace` 36 / `v31-enemy` 20 / `v31-en` 39 / `v31-fixes` 15 / `v31-narrator` 15；`ui-v32-audit` **237/237**；`visual-v21` **24/24 clean**。模拟未改规则 / 数值，沿用 72,000 局基线 `sha256:a5f2109e96933043`。
- **预览**：`预览图/v3.2预览图/01_核心界面/` 16 张（重拍）、`v3.2预览图/02_主题同步/` 12 张（重拍）、`v3.2预览图/04_英文通读/` 20 张 all clean、`v3.2预览图/05_单机设置/` 3 张（重拍）；历史预览不重拍。
- **最终发布物**：`烬誓之旅\烬誓之旅.exe` **68,096 B**，SHA-256 `e0236e1c01f0fae3b713dffd608063e3bdf4d277832d86a08c53e9c047111f16`，临时整包副本（不复制 `save-data`）两阶段冒烟 PASS；`game` ↔ `烬誓之旅\game` **131/131** SHA-256 一致；`发布物\烬誓之旅_PWA网页版_v3.2.0.zip` **35,552,462 B**、SHA-256 `f7f97fe196d8fe2b83db0d5b951b14c09e69f3a89a64310186c18752cbbd78cd`、198 entries（无 `api.js`、含 `game/package.json`）；旧 `v3.0.0.zip` 已移除。正式 `save-data` 未删除。
- **不做（用户确认）**：需要真实设备 / 第二台设备（真机录屏 / 安全区 / 触控延迟 / 低端帧率）与需要真人 / 外部资源（试玩问卷 / 5–10 人小测 / 英语母语审校）两类**不做，不加入此功能**；联网功能继续不加入。GitHub 推送后由 Actions CI 复核。
- **历史章节说明**：§0.1–§0.3 与正文中出现的 `3.0.0`、`cb-shell-v3.0.0`、`120,622 B`、旧 exe / zip 哈希与"未重建"表述均为迭代快照；v3.2.0 时点数值以本节为准，v3.2.1 现行一律以 §0.4.1 与 `03 §13` 为准。

### 0.4.1 v3.2.1 QA 补丁（2026-12-23，现行最高优先；覆盖 §0.4 的版本 / 体积 / 口径）

- **版本与体积**：`package.json` **3.2.1**；`sw.js` `CACHE_NAME='cb-shell-v3.2.1'`（PRECACHE 129）；`V30.VERSION='3.2.1'`；`V30_DATA.VERSION='3.2.1'`；`V32.version='3.2.1-ui'`；`V30.NOTICE_VERSION='3.2.0'`（公告已读判重仍按 3.2.0，老玩家不重复弹窗）；`index.html` **122,949 B（余 61,371）**；`rules.js` **153,369 B ≤ 153,600 B（余 231）**；`scripts/release-check.ps1` 版本检查同步 3.2.1。
- **修复范围**：`../历史归档/07_历史归档_v3.2.0_QA测试报告.md`（v3.2.0 QA 报告）BUG-01～11（详见 `03 §13`）。**口径变更（后续开发需遵守，2026-12-23 用户拍板 Q1–Q10 全部按推荐）**：① 战斗内用药不写回 `Run.hp`、不落盘，续局统一回到开战快照（`startBattleFromRun` 存档），`endBattle` 才写回；② `#runHud` 药水点击有 350 ms 冷却，调试钩子 `usePotion` 不受限；③ 节点内（商店 / 篝火 / 奇遇 / 选牌）允许退出，退出时仅在 `mapOpen` 落盘，续局回到节点入口快照；④ 卡牌实例 uid 一律经 `nextCardUid` 生成，不得用固定字符串 uid；⑤ `normalizeRun` 必留 `tempBattle` / `eliteGiftLog` / `potionGrantLog` / `storyBattle`（`loadoutNote` 不保留）；⑥ 文案 / 预览须跟随规则字段条件渲染（斩卫 `slayGuard.draw`、荆棘反伤按致死命中段折算）；⑦ **A/B 数值组已从正式 HUD 剥离**：`#presetBtn` 隐藏、点击与 Tab 不再切组、读档忽略 `settings.preset` 统一回落 A 组，仅 `__battle.setPreset/getPreset` 调试钩子保留（正文 §6 / §7 / §10 与 01 / 05 中关于「A 组按钮 / Shift+Tab 切组 / Tab 切预设」的描述按本条作废）；⑧ 性能硬红线不设，真机 / 真人保持「不做」；Q2 / Q10 遗留项已由 **QA-R9 / QA-R10** 在版本末期收口（`03 §13.6`：Run 全字段存档深比较；常规三分支 + 隐藏结局门槛 + 无昼之王 66% / 33% 阈值）。
- **验证（版本末期最终）**：`npm test` **283/283**（`tests/qa-regression.test.js` 10 条 QA-R1～R10，R8 Q4 静态守卫、R9 Q2、R10 Q10）；`release-check.ps1` **6/6 exit 0**（`OK：v3.2.1 自检通过`）；全量 `e2e` **345/345**、`e2e-v21` 49/49；`e2e-fast` 7/7；`comprehensive` 79/79；`v2` 20 / `v22` 32 / `v23` 40 / `v24` 37 / `v25` 32 / `v26` 43 / `v27` 44 / `v30` 102 / `v31` 68 / `v31-ui` 110 / `v31-pace` 36 / `v31-enemy` 20 / `v31-en` 39 / `v31-fixes` 15 / `v21-a11y` 16 / `v31-narrator` 15 / `pwa` 10 / `touch` 6/6 clean；`ui-v32-audit` **237/237**；`visual-v21` **24/24 clean**；`tests/e2e.js` T18 / T5 与 `e2e-v22` Shift+Tab 已适配新口径；`e2e-v23` 统计空态改为动态未出战角色（去除日期依赖）。
- **发布物（2026-12-23 重建）**：`烬誓之旅\烬誓之旅.exe` **68,096 B**，SHA-256 `c87ded252b6ee79e8542b1ef187a705078f30c62391aa0fe49f5f59b0c57b484`，临时副本两阶段冒烟 PASS（phase1 `PASS|combined`；phase2 `save=true prompt=true resumed=true battle=true map=false settingsLang=zh`）；`game` ↔ `烬誓之旅/game` **131/131 SHA-256 一致**；`发布物\烬誓之旅_PWA网页版_v3.2.1.zip` **35,559,185 B**、SHA-256 `39a4d111357d8a522ff2405807a45d8100a0f18ede228bcda9d40a6637e52a30`、**197 entries**（无 `api.js`、无 `save-data`/`node_modules`/临时文件；清单一律整目录 `game/`，含 `tests/qa-regression.test.js`）；旧 `v3.2.0.zip` 已移除；预览 89 张 2026-12-23 重拍；正式 `save-data` 未动；模拟沿用 72,000 局基线 `sha256:a5f2109e96933043`。**历史章节说明**：§0.4 及正文中的 `3.2.0`、`cb-shell-v3.2.0`、`122,654 B`、`rules.js 153,598 B` 等为 v3.2.0 时点快照，现行以本节与 `03 §13` 为准。

---

## 0. 阅读与维护约定

- **读什么**：改规则 / 数值 / 数据先读 01 §0.2、§0.3、§3、§10 与本文 §0.2（优先）、§0.1、§5；改界面读本文 §6；改测试读本文 §9 与 03 §0 / §0.5；查历史只读 03 §6。
- **文档优先级**：`01 事实与数据 > 02 现行规范（§0.2 续修 > §0.1 v3.0 > 正文） > 03 测试报告（§0 / §0.5） > 03 §6 历史归档`；冲突以高优先级为准。
- **当前版本**：**v3.2.0**（含 v3.1 续修、v3.2 界面精修与单机清理）；角色 4 / 卡 53 / 敌 19 / 遗物 16 / 药水 7 / 成就 38 / 试炼 5 / 三幕 / 4 支线 / 4 结局。旧 37 卡 / 12 敌 / 3 角色 / 旧遗物药水事件基础数值与种子 12345 冻结（v3.1 例外见 §0.2）。
- **不做**：v3.0 之后规划与特性；**不加入联网功能**（云端战绩 / 排行榜 / 云存档 / 云端每日挑战 / 账号 / 联网埋点 / 后端部署均已下线，见 §0.3）；进阶 6–10 未启用（上限仍为 5）；试炼占位「双生镜像 / 精简牌组」不可进入；付费 / 在线 PvP、第三方框架重写。
- **维护**：新规则 / 新设定先写 01 数据表与本节规范并补用例；长篇实现过程与旧版本细节只进 04，不往主文档回灌；不保留已实装功能的“未来规划”表述。

---

## 1. 项目现状（v3.2.0；最终数据见 §0.4）

| 项 | 现状 |
|---|---|
| 可运行产物 | 网页单机 `game\index.html`（**122,654 字节 ≤184,320 红线（180 KB），余 61,666 字节**）+ 分层 CSS（`tokens.css`、`components.css`、`theme.css`、`theme-v21`～`v27`、`theme-v30.css`）+ `src/` 脚本；双击即玩、无构建、无外网请求。Windows 单机 `烬誓之旅\烬誓之旅.exe`（**68,096 B**，SHA-256 `e0236e1c…047111f16`，两阶段冒烟 PASS）与 PWA 离线包 `发布物\烬誓之旅_PWA网页版_v3.2.0.zip`（**198 entries / 35,552,462 B**，无 `api.js`；旧 `v3.0.0.zip` 已移除）；源码 `game/` 与桌面前端 **131/131** SHA-256 一致。 |
| 技术栈与加载顺序 | 原生 HTML/CSS/JS；`tokens.css → theme.css → theme-v21.css → … → theme-v27.css → theme-v30.css → components.css → v30-data.js → rules.js → ember.js → save.js → audio.js → render.js → fx.js → i18n.js → input.js → flow/meta.js → flow/battle.js → ui/v24.js → v25.js → v26.js → v27.js → v30-story.js → v31-story.js → v30.js → v32-ui.js → index.html 内联主脚本`（**无 `api.js`**）；音效 / BGM / 场景音景 WebAudio 实时合成。 |
| 版本 | `package.json` **3.2.0**；01 v5.8 / 02 v12.4 / 03 v6.11 / 04 验收清单；`cb-shell-v3.2.0`（**129 项 = 34 核心壳 + 95 美术**）；根目录已就绪 `LICENSE`（MIT）/ `LICENSE-ASSETS.md`（CC BY-NC-SA 4.0）/ `README.md` / `.gitignore` / `.github/workflows/ci.yml`。 |
| 内容规模 | **4 角色**（烬誓骑士 78 HP / 灰烬法师 80 HP / 骸骨使徒 63 HP / 灰烬行者 70 HP）、6 档进阶（0–5，`ASCENSION_LADDER`）、**三幕各 7 层 17 节点**（第三幕含 4 支线）、**53 卡**（旧 37 + 新 16）、**19 敌人**（旧 12 + 新 6，含三阶段无昼之王 260 HP）、**16 遗物**（12 普通 + 4 首领）、**7 药水**、第三幕 5 事件、**38 成就**（4 分组）、17 项收藏外观、**5 试炼 + 2 占位**、**4 支线 + 4 结局**、**8 页图鉴**（卡 53 / 遗物 16 / 药水 7 / 敌 19 / 关键词 5 / 角色 4 / 收藏 18 / 剧情与结局 19 条）、历史 v3 20 局、每日 A0–A2 + 三角色轮换 + 5 取 3 词缀、存档槽 3 + 可购第 4 槽、`cb.story.v1` / `cb.story.act3.v1` / `cb.story.v31.v1` / `cb.ember.v1` / `cb.tips.v1`。 |
| 测试基线 | **最终发布收口（2026-12-22）**：`release-check.ps1` 6/6 `OK：v3.2.0 自检通过`；`npm test` **273/273**；全量 `e2e` **344**；`e2e-fast` 7；`comprehensive` 78；`v2` 20；`v21` 49；`a11y` 16；`pwa` 10；`touch` 6/6 状态；`v22` 32；`v23` 40；`v24` 37；`v25` 32；`v26` 43；`v27` 44；`v30` 102；`v31` 68；`v31-ui` 110；`v31-pace` 36；`v31-enemy` 20；`v31-en` 39；`v31-fixes` 15；`v31-narrator` 15；`ui-v32-audit` **237/237**；`visual-v21` **24/24 clean**；预览 16 + 12 + 20 + 3 张；`sim.js` 72,000 局基线 `sha256:a5f2109e96933043`（规则未改，沿用）。详见 §0.4 与 03 §12。 |
| 素材 | 95 资源：背景 1（+`demon.png` 1）；角色立绘 4（含 `ash_wanderer.png`）；敌人立绘 19 名（含 `noctking_p1/p2/p3`）；卡图 53（**统一 768×768 WebP 纯插画**，v3.0 16 新卡图为 AI 重绘）；`assets/story/` 15 张（幕间 3 张 1024×576 + 第三幕 / 支线 / 结局 12 张 1280×720）；PWA 图标 192/512。 |

### 1.1 目录与脚本（`game/`）

```text
game/
├─ index.html            界面壳 + 内联主脚本（122,654 字节 ≤184,320；v3 新 DOM 由 v30.js / v30-story.js / v31-story.js 动态注入）
├─ manifest.webmanifest + sw.js  cb-shell-v3.2.0；PRECACHE 129（34 核心壳含 theme-v30.css / v30-data.js / ember.js / v30.js / v30-story.js / v31-story.js / v3.2 精修资源 + 95 美术；已移除 api.js）
├─ src/core/rules.js     规则与数值唯一来源（零 DOM，Node 可 require）；src/core/v30-data.js  v3 纯数据（UMD）；src/core/ember.js  v3.1 余烬残忆 / 祝福；src/core/save.js
├─ src/flow/meta.js      标题 / 设置 / 图鉴 / 成就 / 历史 / 种子（纯单机，无联网模块）；src/flow/battle.js  战斗 / 结算 / 奖励 / 牌堆 / 退出 / 余烬 / 剧情节拍
├─ src/ui/               render.js · fx.js · i18n.js · input.js · v24.js～v27.js · v30.js · v30-story.js · v31-story.js · v32-ui.js · theme*.css / tokens.css / components.css
├─ src/audio/audio.js    （不包含 src/api.js；不加入联网功能）
├─ assets/               bg_hall.jpg · 立绘 4 · enemies/*.png（含三阶段）· cards/*.webp×53（768×768）· story/*.webp×15 · icon-192/512.png
├─ tests/                白盒 273（rules 90 + comprehensive 26 + v2 6 + v22 9 + v23 14 + v24 5 + v25 9 + v26 10 + v27 10 + v30 34 + v31-story 20 + v31-meta 14 + v31-enemy 6 + v31-en 9 + v31-fixes 10）
│                        + e2e.js(344) · e2e-fast(7) · e2e-comprehensive(78) · e2e-v2(20) · e2e-v21(49) · a11y(16) · pwa(10) · touch(6 状态)
│                        + e2e-v22(32) · e2e-v23(40) · e2e-v24(37) · e2e-v25(32) · e2e-v26(43) · e2e-v27(44) · e2e-v30(102) · e2e-v31(68) · e2e-v31-ui(110) · ui-v32-audit(237)
│                        + e2e-v31-pace(36) · e2e-v31-enemy(20) · e2e-v31-en(39) · e2e-v31-fixes(15)
│                        + serve-game.js · visual-v21.js · preview-v21～v30.js · preview-v31-en.js · preview-offline.js · sim.js · BALANCE.md
├─ scripts/release-check.ps1 · font-floor.js · gen-v30-assets.py · README.md · RELEASE.md · BALANCE.md · .github/workflows/ci.yml（**无 server/**）
└─ package.json          version 3.2.0；test / test:e2e / test:e2e:fast / test:e2e:comprehensive / test:e2e:v2 / test:e2e:v21 / test:e2e:v21:a11y / test:e2e:v21:pwa / test:e2e:v21:touch / test:e2e:v22 / test:e2e:v23 / test:e2e:v24 / test:e2e:v25 / test:e2e:v26 / test:e2e:v27 / test:e2e:v30 / test:e2e:v31 / test:e2e:v31ui / test:e2e:v31pace / test:e2e:v31enemy / test:e2e:v31en / test:e2e:v31fix / test:preview:v23～v30 / test:preview:v21 / test:preview:v31en / test:visual:v21 / sim
```

> 注：里程碑最终结果以 03 §0.9 为准；单机收口（2026-12-22）以 03 §10 为准：`e2e-v2` 20（R7 改为单机收口五条）、`e2e-v31-ui` **110**，`e2e-v31-en` **39**（EN-08～10 单机收口）、`e2e-v31-fixes` 15、`pwa-v21` 10（PRECACHE 129）、`ui-v32-audit` 127，其他未动专项沿用里程碑计数。

**预览图与验收清单**：当前预览：`..\预览图\v3.2预览图\03_剧情与系统\`（38 张）+ `..\预览图\v3.2预览图\04_英文通读\`（20 张）+ `..\预览图\v3.2预览图\01_核心界面\`（13 张）+ `..\预览图\v3.2预览图\05_单机设置\`（3 张，`tests/preview-offline.js`）；旧版 v2.1（40 文件）、v2.3–v2.7（v2.5 14 / v2.6 13 / v2.7 18 张）已归档到 `..\发布物\历史预览图_v2.0-v2.7.zip`（145 文件，含 v2.0 / v2.2 / 归档预览图）；项目根目录不再保留旧版预览文件夹。验收清单见 `..\文档\现行文档\03_全面测试报告_卡牌战斗.md` §1–§2 / §0.9 / §10；**不加入联网功能，无云端联调清单**。

---

## 2. 范围与边界

### 2.1 当前目标（v3.2.0）

交付「双击即玩、离线可用、零构建、零外链」的暗黑哥特 2D 卡牌《烬誓之旅》v3.0.0：在既有双幕与第 4 角色预告基础之上，正式开放第三幕·烬海彼岸（7 层 17 节点 + 4 支线 + 三阶段最终首领无昼之王 + 4 结局）、第四角色灰烬行者、16 新卡 / 6 新敌 / 4 遗物 / 3 药水 / 5 事件 / 8 成就 / 余烬试炼、剧情档案与图鉴第 8 页签、界面信息层级与战斗 HUD 升级；同步测试、预览、文档、exe 与 PWA 发布物。v3.1 续修再落地：第一幕难度与新进阶阶梯、余烬残忆 / 守誓者的祝福、第一 / 二幕剧情与第三幕重排、卡池 / 经济 / 掉落调整、38 成就、每日轮换、意图数值与阶段条、微教学、字号下限、37 张 AI 重绘美术。其余旧内容（除 01 §0.3 列明项外）与种子 12345 冻结。

### 2.2 范围与不做清单

- **做（已全部实装）**：标题选角 / 难度 / 每日 → 三幕分支地图（含第三幕支线）→ 战斗（单敌 / 多敌编队、4 角色、53 卡、19 敌、三阶段首领、意图数值与阶段条）→ 奖励（首战策展三选一 + 第 3 层精英保底）/ 遗物 16 / 药水 7（保底）/ 商店 / 篝火 / 奇遇 / 升级 / 删牌 → 38 成就 / 8 页图鉴（剧情 19 条）/ 18 收藏外观 / 5 试炼 / 历史 v3 统计 / 存档槽 3 + 可购第 4 槽 / 导入导出 / 每日轮换词缀 / 4 步引导 / 微教学 / 余烬残忆与祝福 → 设置（音量、动画、中英、色盲、缩放、主题、字号、键位、剧情速度；无任何云端控件）→ 纯单机（不加入联网功能，无后端）→ Windows `.exe` 与本地 PWA。
- **v3.0 新增内容**：见 §0.1、01 §0.2 与 01 §11–§14；**v3.1 续修与 #19/#24/#23/#22 里程碑内容**：见 §0.2、01 §0.3 与 03 §0.9。旧 v2.1–v2.7 的逐版本功能清单只在 03 §6.1 与 01 §10 保留摘要，不再在本文重复。
- **不做**：**不加入联网功能**（云端战绩 / 排行榜 / 云存档 / 云端每日挑战 / 账号体系 / 联网埋点 / 后端部署均已下线，`src/api.js` 与 `server/` 已删除，见 §0.3）；抽卡养成、付费 / 广告、在线 PvP、第三方框架重写；评测方案第 4/5 章、商业化与云排行；进阶 6–10 未启用（上限 5）；试炼「双生镜像 / 精简牌组」占位不可进入；不包含任何 v3.0 之后规划或特性（评测方案 #16–#19/#24/#23/#22 本地范围已全部完成）。
- **严禁做进游戏的视频叠层**：评测标题卡、弹幕、UP 水印、播放器 UI、录屏浮标、手绘箭头、「横屏 / 竖屏」「✓ 适配正常」后期字幕、手牌区放大运镜（见 01 §1）。

### 2.3 验收标准（现行 v3.2.0）

| 验收项 | 判定标准 | 证据 |
|---|---|---|
| 规则与数值 | 种子 12345 与结算顺序 / RNG 不变；v3 灼痕 / 引爆 / 余烬护盾 / 碎盾、无昼之王三阶段、结局判定、支线门槛、38 成就、历史 / 统计筛选、旧档兼容；v3.1 余烬残忆 / 祝福 / 新进阶阶梯 / 每日轮换 / 首战策展 / 药水保底 / 经济数值 / 第一幕调整 / 精英保底 / 余烬残页 / 额外槽位牌背；#18 池敌独有规则 / 墓誓祭司步进仪轨 / 血月祭仪变体 / 每幕小队 / 泣血治疗减半 | `npm test` **273/273**（14 套，含 v31-en 9 + v31-fixes 10） |
| 核心与全量交互 | 标题 4 角色、三幕地图、战斗 / 奖励 / 商店 / 篝火 / 奇遇 / 图鉴 8 页签 / 成就 38 / 历史统计 / 存档槽 3+1 / 每日 / 引导 / 设置 / 退出续局，全程零运行期错误 | `test:e2e:fast` 7/7；`test:e2e:comprehensive` 78/78；全量 `test:e2e` **344/344**（最终收口） |
| v3.0 专项 | 灰烬行者选角与锁定、第三幕 17 节点与支线、4 旁白、终局 4 结局（含隐藏「彼岸无王」）、剧情图鉴 19 条、标题进度板与 3.0.0 公告、HUD 护盾 / 灼痕 / 阶段条 / 新机制音画、历史 `endingId / sideDone`、`cb.story.act3.v1`、中英无 CJK | `test:e2e:v30` **102/102**；`test:preview:v30` 38 张 all clean |
| v3.1 专项 | 第一 / 二幕剧情、第三幕支线重排、视角层、余烬残忆与祝福、灰烬行者解锁、每日轮换、38 成就、微教学、意图详情、阶段条、字号下限、四档视口布局、战斗节奏、敌人机制、英文通读、精英保底 / 残页 / 牌背 / 窄屏气泡 | `test:e2e:v31` **68/68**；`v31ui` **110/110**；`v31pace` **36/36**；`v31enemy` **20/20**；`v31en` **39/39**；`v31fix` **15/15**；`ui:v32` **237/237**；`visual-v21` **24/24**；`font-floor.js --check` |
| 旧版回归 | 各版本流程无回归；v2.4 / v2.5 / v2.6 / v2.7 改样式后触屏 44px 与既有选择器契约不回归 | 里程碑：`v2` 20、`v21` 49、`a11y` 16、`pwa` 10、`touch` 6/6、`v22` 32、`v23` 40、`v24` 37、`v25` 32、`v26` 43、`v27` 44 全部通过 |
| 界面与可访问性 | 1600×900 / 1366×768 / 500×900 / 360×640 不溢出 / 不重叠；中英切换无 CJK；色盲 / 缩放 / 动画三档 / 减少动态 / 键盘焦点闭圈 / aria-live 正常；全站字号 ≥12px；粗指针竖屏 HUD 不与固定按钮压叠 | `e2e-v31ui` 110/110；里程碑 `a11y` 16、`touch` 6/6（含 `theme-v21.css` 粗指针 `run-hud` 让位修复）；单机收口后高级页 1600 / 500 / 英文三档预览复核通过（`预览图/v3.2预览图/05_单机设置/`） |
| 数值平衡 | `tests/sim.js` 默认三策略 72,000 局（3 × 24,000），超时 0；纯规则 greedy 全进阶 骑士 3.3% / 法师 7.2% / 使徒 6.7% / 行者 5.6%；A0 7.9 / 15.5 / 15.0 / 13.0；`--ember=on` / `--blessing=hp` 对比与节点通关率详见 `game/BALANCE.md` | `BALANCE.md` 2026-12-21 新基线（指纹 `sha256:a5f2109e96933043`） |
| 资源、文档与发布物 | 95 资源；`index.html` 122,654 ≤184,320；SW 129 项（`cb-shell-v3.2.0`，无 `api.js`）；`preview-v30` 38 张 + `preview-v31en` 20 张 + `v3.2界面精修` 16 张 + `v3.2主题同步` 12 张 + 单机收口 3 张；exe **68,096 B** / SHA-256 `e0236e1c…047111f16`（重建 + 两阶段冒烟 PASS）；PWA zip **v3.2.0 / 198 entries / 35,552,462 B**（旧 v3.0.0 已移除）；01 v5.8 / 02 v12.4 / 03 v6.11 / 04 验收清单 / README / RELEASE / BALANCE 已同步；根目录 LICENSE / LICENSE-ASSETS / README / .gitignore / .github | 最终收口见 §0.4 与 03 §12；`e2e-v31narrator` **15/15** |
| 不做 / 不加入项 | **不做（用户确认）**：真实试玩问卷样本、英语母语审校、真实手机 / 平板与低端真机帧率（需要真人 / 外部资源或真实设备 / 第二台设备）。**不加入**：Tomcat 9 + MySQL 8 联调与任何联网功能（已移除，见 §0.3） | 文档标记不加入此功能，不阻断单机开源交付 |

---

## 3. 硬规则与关键约束

- **规则层纪律**：`src/core/rules.js` 是数值唯一来源且零 DOM（禁止读取 `document` / `window`）；`v30-data.js` 只放纯数据；界面不写魔法数字。DOM 渲染进 `render.js`，声音进 `audio.js`，特效进 `fx.js`，存档 / 设置进 `save.js`，输入进 `input.js`，翻译进 `i18n.js`，元进度流程进 `flow/meta.js`，战斗流程进 `flow/battle.js`，`index.html` 只保留界面壳与装配（**不加入联网功能：无 `api.js` / 无 `fetch` / 无后端**）。
- **已冻结内容（只做加法）**：旧 11 卡 A/B 数值、骸骨魔王七步意图、牌名 / 效果 / 风味 / 招式名 / 按钮 / 标签等界面原文案；旧种子 `12345` 保持单敌旧分布与数值；旧 37 卡 / 12 敌 / 3 角色 / 旧遗物药水事件基础数值不改。**v3.1 例外（已获准）**：第一幕 3 敌（幽铠守卫 80HP / 莫尔葛 168HP / 薇尔移第二幕）、灵泉涌动 / 灵魂汲取 / 破甲重刺、进阶阶梯、经济与掉落、灰烬行者解锁条件（见 §0.2）。
- **运行形态**：纯经典脚本（`file://` 可运行，不用 ES Module / 构建工具 / 外链）；核心游玩不请求外网；新增脚本 / 样式必须同步 `index.html` 加载顺序、`sw.js` PRECACHE 与 `scripts/release-check.ps1` 语法 / 存在检查。
- **文件规模**：`index.html` ≤**180 KB（184,320 B，v3.1 上调 50%）**、任意单文件 ≤150 KB（`index.html` 例外 180 KB）；当前 `index.html` **122,654 字节**（余 61,666）；v3 新样式写 `theme-v30.css`，逻辑写 `src/ui/v30.js` / `v30-story.js` / `v31-story.js`，**禁止**继续向 `index.html` 堆叠标签 / 文本 / 样式；字号不得低于 12px（`node scripts/font-floor.js --check`）。
- **界面层级契约**：标题 `#titleScreen` 1040 < 主菜单弹层 1050 < 设置 `.settings-view` 1060 < 退出确认 `#exitView` 1070 < 过场演出 1080；v3 公告 / 剧情浮层按其 CSS 层级，不得压过 `#exitView` 或遮住关键按钮；基础样式必须在主题覆盖层之前。
- **弹层与焦点契约**：弹层打开时焦点移入、`Tab` 循环、关闭归还触发按钮；`Esc` 优先关当前子流程，退出确认一律等价「继续游戏」；`#pileView` 只读不改牌序；空药水槽 `data-potion-empty`，不可用原因 `data-reason` + `.card-reason`。
- **性能与动效契约**：动画强度 `full / lite / off` 与 `prefers-reduced-motion` 打通；`full` 标题粒子 ≤60、`lite` ≤24、`off` = 0；同屏飘字上限 12；页面隐藏或弹层 / 结算打开时暂停环境 `requestAnimationFrame`；大范围 `backdrop-filter` 已降级，转场可跳过。
- **舞台立绘契约**：`#playerActor img` 由 `render.js` `syncPlayerActor(S)` 按 `S.player.portrait / charId` 同步 `src / alt / data-char`，不得写死单一角色立绘；新角色同步加入 `fx.js` `preloadPortraits`。
- **多敌约束**：`enemies[]` 为多敌状态并保留 `enemy === enemies[0]` 别名；仅偶数种子 `kind === 'battle'` 启用编队；召唤上限 1 只 / 敌（v3 无昼之王 `maxMinions=2` 例外）、场上最多 5 敌、满场 +6 护甲；范围牌 `aoe: true` 对全部存活敌人结算；死亡目标跳过且不重复结算；奇数种子 12345 单敌冻结。
- **单机去联网约束（§0.3）**：**不加入联网功能**；禁止新增 `fetch` / `XMLHttpRequest` / WebSocket / 远程字体 / CDN / 云 API 调用；禁止恢复 `src/api.js`、`server/`、云端战绩、排行榜、云存档、云端每日挑战或账号入口；`normalizeSettings` 不得再输出 `cloudEnabled / cloudNickname`，旧存档旧字段静默忽略；本地存档、本地每日挑战、本地记录与本地部署 PWA 首次加载 / 更新保持原有逻辑。
- **存档兼容**：`cb.save.v1` 保持 `schemaVersion: 2`；`cb.history.v1` 为 version 3（v3 增 `endingId / sideDone`）并兼容 v1/v2；旧档 / 损坏档 / 缺字段自动回落默认；`localStorage` 不可用静默降级；随机全部由种子确定性驱动（`mulberry32`）。
- **文案与资源**：新增界面文本同步 `i18n.js` 中英词条，切英文无 CJK 残留、切回中文完整还原（含 `data-reason` 属性）；卡图统一 `.webp`；资源全部本地，新增资源同步 `sw.js` PRECACHE。
- **流程纪律**：任何视频没有的新设定先进 01 §10、§0.3 与本文 §0.1 / §0.2 / §10 决策表，写清默认值与切换方式，不能只存在于代码里；不得加入 v3.0 之后的内容。

---

## 4. 技术架构

### 4.1 分层与职责

| 文件 | 职责 | 关键入口 |
|---|---|---|
| `index.html` 主脚本 | 界面壳与装配、共享状态、输入 / 弹层调度与 `__battle` 适配 | `bootWithSave / showTitleScreen / startFromTitle / startRun`；流程函数合并到 `__battle` |
| `src/flow/meta.js` | 标题、选角、设置、图鉴、成就、历史、自定义种子、本地每日挑战、继续征程（纯单机，无联网模块） | `window.BattleFlowMeta` |
| `src/flow/battle.js` | 战斗流程、回合结算、奖励、牌堆查看、退出确认、v3 第三幕节点 / 支线 / 终局 | `window.BattleFlowBattle`；`openPileView / closePileView` |
| `rules.js` + `v30-data.js` | 纯规则与数据（零 DOM）：`DEFAULT_CONFIG`、`CHARACTERS` 4、`ENEMIES` 18、`CARDS` 53、`ACT_MAX=3`、`MAP_ROW_KINDS_ACT3`、`RELICS` 16、`POTIONS` 7、`EVENTS`、`ACHIEVEMENTS` 32、`TRIAL`、`ACT3`、每日 / 多敌 / 结局 / 历史统计纯函数 | `window.BattleRules` / `window.V30_DATA` |
| `save.js` | 存档与设置持久化、3 槽、导入导出、`cb.story.act3.v1` 清洗 | `window.CardSave` |
| `i18n.js` | 中英词库 + DOM 翻译观察器；切回中文完整还原；不改 `RULES` 源数据 | `window.BattleI18n.setLang('en'\|'zh')` |
| `input.js` | tooltip、选牌、伤害预览、指针 / 拖拽、多敌切目标、焦点圈闭 | `UI.init` / `showTip / toggleSelect / updateDmgPreview` |
| `audio.js` | 22 合成音效 + v2.6 7 短音效 + v3 音效、BGM（含 noct / eclipse / shore）、环境底噪、三轨音量 | `Sound` / `setBgmStyle` / `setScene` |
| `render.js` | 面板 / 手牌（键盘 + aria）/ 多敌槽位 / HUD / 牌组 / 奖励 / 商店 / 篝火 / 奇遇 / 选牌 / 三幕地图 / 标题 / 结算 / 图鉴 / 历史 / 统计 | `BattleUI`；`renderAchievements / renderCodex / renderHistory` |
| `fx.js` | 飘字 / 环 / 星爆 / 刀光 / 屏震 / 破甲 / 粒子 / 转场 / 预加载；v3 余烬护盾 / 灼痕 / 阶段特效 | `window.BattleFX`；`getFxState()` |
| `ui/v24.js`～`v27.js`、`v30.js`、`v30-story.js` | 观测演出 / 收藏试炼 / 主题可访问性 / 序章与第三幕预示 / v3 界面与剧情播放器 | `V24 / V25 / V26 / V27 / V30 / V30Story` |
| ~~`api.js`~~ | **已删除（§0.3）**：不加入联网功能，无 `window.BattleApi` | — |
| `__battle` | 调试钩子：只读状态 + 调纯函数，不自己算数 | `startRun / startRunMap / selectMapNode / pickReward / jumpToAct3 / openCodex / getShareCode / getHistory / getAudio` 等 |

### 4.2 关键设计取舍

- 不采用事件总线 / 构建工具 / ES Module：`await` 串行流程好读，保住 `file://` 双击即开；逻辑按 `src/core / src/flow / src/ui / src/audio` 分层，单文件均 <150 KB。
- 纯数据与纯规则分离：`rules.js` 可被 Node 直接 require；`v30-data.js` 为 UMD 纯数据，便于白盒与静态校验。
- 素材全部本地：卡图统一 WebP，缺图回落 emoji + `.noimg` 不隐藏卡牌；v3 新资源由 `scripts/gen-v30-assets.py` 生成。

### 4.3 改哪里速查

| 想改 | 位置 |
|---|---|
| 能量 / 起手 / 抽牌 / 上限 / 倍率 | `rules.js` → `DEFAULT_CONFIG` |
| 卡牌数值 / 牌库 / A-B 组 | `rules.js` → `CARDS`、`DECK`、`PRESETS`；v3 新卡在 `v30-data.js`（并入 `BattleRules`） |
| 敌人 / 狂怒 / 意图 / 进阶 / 编队 | `rules.js` → `ENEMIES`、`ENCOUNTERS`、`ASCENSION_*`、`scaleEnemy`、`nextIntent`、`withPackProfile`、`summonEnemy` |
| 角色 | `rules.js` → `CHARACTERS` / `getCharacter`；v3 灰烬行者在 `v30-data.js` |
| 地图 / 幕 / 支线 / 结局 | `rules.js` → `MAP_*`、`genMap`、`advanceChapter`、`act3BattleProfile`、`applyAct3Side`、`canChooseEnding`、`applyEndingChoice`；`render.js` → `renderMap` |
| 遗物 / 首领遗物 / 药水 / 事件 / 奖励 / 商店 | `rules.js` / `v30-data.js`；`render.js` 对应弹层 |
| 记录 / 存档 / 每日 / 设置 / 引导 | 存档键与读写 `save.js` + `rules.js` 纯函数 + `render.js` 弹层 |
| 标题 / 局内退出 / 舞台立绘 | `render.js` `renderTitle / syncPlayerActor`；主脚本 `openExitConfirm / closeExitConfirm / exitRunToTitle / battleEpoch`；`fx.js` `preloadPortraits` |
| 音效 / BGM | `audio.js`；v3 BGM 在 `setBgmStyle` / `setScene` |
| 界面 / 主题 / 可访问性 / 剧情浮层 | `theme*.css`、`ui/v24–v30.js`、`v30-story.js`、`input.js`、`i18n.js` |
| 启动参数（单机收口后无云端） | `save.js`、`flow/meta.js`、`index.html` `readLaunchQuery / applyLaunchParams`（只解析 `skipNotice` 等本地参数，无 `syncCloudDaily`） |

### 4.4 代码风格与红线

- 多行排版、语义化命名、中文注释可接受；UI 不写魔法数字（数值来自 `rules.js`，尺寸用 CSS 变量或 `vh/vw`）。
- 改完数值必须跑 `npm test`；有意改变已测行为同步改用例（用例是规格）。
- 单文件红线：`index.html` ≤**180 KB（184,320 B）**、任意单文件 ≤150 KB（`index.html` 例外）；v3 全部新 DOM 由 `v30.js` / `v30-story.js` / `v31-story.js` 动态注入，不得向 `index.html` 追加；CSS 文件不进 `node --check` 语法列表；字号下限 12px 由 `scripts/font-floor.js --check` 把关。

---

## 5. 规则与数值（实现口径；数据表见 01 §3、§10）

### 5.1 开局与回合状态机

- 玩家先手；起手 4 张，之后每回合抽 5；能量 3/3 每回合回满（可超上限显示 4/3）；`createState()` 不传 enemy 默认骸骨魔王 180（旧测试兼容）。首战由地图起点进入（狂乱骨犬）。
- `startRun → makeRun(seed, charId, ascension) → 地图起点 → newBattle → 玩家回合（能量 3/3、清甲、抽 5/首回合 4）→ 出牌 → 结束回合（弃手牌）→ 敌人逐单位行动（荆棘 / 意图 / 召唤 / 连携）→ 敌状态衰减与灼烧结算 → 刷新意图 → 玩家回合`。
- 任一方全灭 HP ≤0 → `endBattle`：中途胜 → 累计统计 / 金币 / 休整 /（精英先首领遗物三选一）→ 三选一奖励 → 回地图；首领胜或任意败 → `showResult` 整局结算 → 清对应槽存档 → 回标题。第三幕最终首领无昼之王击败后进入终局抉择与结局页（见 §0.1 / 06）。

### 5.2 伤害公式（实现口径）

```text
每段 = max(0, floor((基础 + 力量 + 首张攻击遗物加成) × (攻击者虚弱 ? 0.75 : 1)))
蓄力：该段 ×2（虚弱之后、易伤之前）；命中易伤：round(每段 × 1.5)
多敌：受守护目标（isGuarded 且攻击者非护卫自身）且非 pierceGuard → floor(每段 × (1 - guardReductionFor))；
      范围牌每段先加 relicAoeBonus（连契指环 +2）；破誓牌对受守护目标先加 guardedBonus（断誓斩 +3）再穿透；
      破甲（sunder）在伤害前先扣目标护甲（破甲重刺 6）；v3 新卡按 V30_DATA 与 v30-rules.test.js 公式
结算：先扣护甲 → 余量扣 HP（下限 0）；多段独立结算；吸血 = 实际 HP 伤害 × drain（四舍五入，现有 50%）
荆棘 = 层数直接扣 HP（不过护甲）；斩卫击杀护卫 → 回 1 能量抽 1；转刃结算后切下一存活目标并抽 1
```

锚点：重击 20 对护甲 4 → 甲 -4、血 -16；重击 22 → -22；重击 26 → -26；对受守护目标斩卫 8×0.75=6、断誓斩 7+3=10 穿透守护。v3 余烬护盾在护甲之后吸收伤害（不触发荆棘），碎盾 / 引爆 / 灼痕按 §0.1 规则口径结算。

### 5.3 状态与关键词

| 状态 / 关键词 | 规则 |
|---|---|
| 护甲 | 先扣甲再扣血；击碎飘字；玩家回合开始清零，敌方累积 |
| 力量 / 易伤 / 虚弱 | 力量每层 +1；易伤受伤 ×1.5、回合末 -1；虚弱造成伤害 ×0.75、回合末 -1 |
| 灼烧 | 该单位回合末受等量无视护甲伤害后 -1；可叠加；灰烬法师每层 +1；v3 另有「灼痕」（上限 5，见 §0.1） |
| 荆棘 / 蓄力 / 消耗 | 荆棘受击反弹（击杀者不反、玩家跨回合保留）；蓄力下一张攻击 ×2 后 -1；消耗本场移除 |
| 狂怒 | 敌人半血首次触发一次（幂等，击杀不触发），按 `phase2` 永久加力量 / 荆棘 |
| 守护 / 连携 / 召唤 | 守护 25% 减伤（护卫自身免疫，`pierceGuard` 穿透）；连携同 `tag` 每回合首次攻击 +2；召唤上限 1 / 敌、场限 5、满场 +6 护甲 |
| v3 关键词 | 灼痕 / 引爆 / 余烬护盾 / 碎盾 → 见 §0.1 规则口径；`KEYWORDS` 在 `v30-data.js`，图鉴关键词页签共 5 条 |

### 5.4 规则层速查

- **意图 / 狂怒 / 进阶**：`nextIntent` pattern 同类第 N 次取递增表第 N 项（超取末项），pool 按权重随机；`PHASE2_RATIO=0.5`、`triggerPhase2` 幂等；`ASCENSION_MAX=5`、每级 HP +7%、攻击每 3 级 +1（`ceil(asc/3)`），`unlockedAscension(wins)=clamp(floor(wins),0,5)`。
- **地图**：`MAP_ROWS=7 / MAP_COLS=3`，`genMap(seed, chapter)` 7 层 17 节点，`mulberry32((seed+6101*chapter)>>>0)`；按行缩放（普通 row 0/2/3/4 倍率 1/1.2/1.3/1.45；精英 row 2 倍率 1、row 4 倍率 1.1）；第三幕 7 层 17 节点含 4 支线入口，`MAP_ROW_KINDS_ACT3` 末行 `['boss']`。
- **编队**：`withPackProfile` 仅偶数种子战斗节点；第一幕 row3 怨灵 + 猎犬 0.2、row4 祭司 + 骨犬 0.2 + 召唤；第二幕 row2 / row3 / row4 护卫 0.15 / 0.2；精英 `withEliteEscort` 带铁誓护卫；第二幕 row4 偶数 `s%6===0` 可追加护卫成 4 敌；奇数种子 12345 单敌冻结。
- **每日 / 引导 / 商店 / 奖励 / 奇遇 / 药水**：`DAILY_VERSION=1 / DAILY_ASCENSION=3`；`dateKeyOf → dailySeed (FNV-1a) → dailyChallenge`；词缀池 5 取 3；成绩独立存 `cb.daily.v1`；`TUTORIAL_STEPS=4`，`cb.tutorial.v1` 只自动弹一次；`rollShop` `(seed+4241*(floor+1))`，删牌 30；`rollRewards` `(seed+7777*(floor+1))` 3 抽 3 不重复；`rollEvent` `(seed+5351*(floor+1))`；药水掉落 `(seed+8663*(floor+1)+…)` 普通 35% / 精英 65%。
- **v3 规则**：`act3BattleProfile` / `applyAct3Side` / `canChooseEnding` / `applyEndingChoice` / `recordEnding` / `setStatsFilter` 见 §0.1；完整卡表 / 敌人 / 遗物 / 事件 / 试炼 / 结局数值以 `01 §0.2`、01 §12 与 `tests/v30-rules.test.js` 为准。

### 5.5 单机去联网（v2.0 R7 已下线，**不加入此功能**；2026-12-22 §0.3）

- **决定**：本作纯单机离线运行，**不加入**云端战绩、战绩自动上传、在线排行榜、云存档、云端每日挑战、账号、埋点及任何联网接口；`src/api.js`、`server/` 已整体删除，不再部署或联调 Tomcat / MySQL。
- **保留**：`?daily=1` / `?seed=1` 等本地启动参数仍由主脚本解析；本地每日挑战由 `RULES.dailyChallenge(null)` 驱动；本地存档 / 设置 / 历史 / 成就 / 试炼全部可用。
- **旧存档兼容**：`cb.settings.v1` 中历史 `cloudEnabled / cloudNickname` 字段被 `normalizeSettings` 丢弃，不报错、不回写。
- **PWA**：`sw.js` 仅做本地资源预缓存与更新（`cb-shell-v3.2.0`，129 项，已移除 `./src/api.js`），属于本地部署安装能力，不访问远程业务接口。
- **回归守护**：`v2-features` R7、`e2e-v2` R7 五条、`comprehensive` 脚本顺序与删除断言、`e2e-v31-ui` 高级页与折叠组、`e2e-v31-en` EN-08～10、`v31-en.test.js` V31EN-08、`release-check.ps1` 静态检查共同防止云端入口回流。

### 5.6 存储键

| 键 | 内容 / 版本 | 写入时机 |
|---|---|---|
| `cb.records.v1` | `{version:1, runs, wins, bestTurns, bestDmg, bestHit}` | `showResult`（`Run.recorded` 去重） |
| `cb.save.v1` / `cb.save.slot2.v1` / `cb.save.slot3.v1` | `{schemaVersion:2, savedAt, run, settings, records, unlocks}`；run 含 `chapter`（1..3）与 `daily`；主用 `cb.save.active.v1`，备份 `cb.save.backup.v1` | 战斗开始、地图节点推进；整局结算 `clearSave`；旧 / 损坏档丢弃 |
| `cb.ach.v1` | `{version:1, unlocked:{id:时间戳}}`，**38 项成就**（4 分组：战斗 11 / 构筑 9 / 收集 7 / 挑战 11，隐藏 3；v3 新增 8 + v3.1 新增 6）；`normalizeAchievements` 严格 version 过滤未知 id | 战斗 / 结算 `evaluateAchievements`（祝福局不解锁） |
| `cb.ember.v1`（v3.1） | `{version:1, memory, total, starters:{charId:optionId}, potion:boolean, pages:{iseran,vera,morn}, blessing:{losses,enabled,kind}}`；`EmberRules.normalizeState` 清洗 | 局末结算 / 标题余烬面板 / 开局装载 |
| `cb.story.v31.v1`（v3.1） | `{version:1, seen:{}, pages:{iseran,vera,morn}, remember:boolean, introSeen:boolean, veil:'save'|'slay'|''}`；不改 `cb.story.v1` / `cb.story.act3.v1` | `V31Story` 第一 / 二幕剧情节拍、残页、约定、薇尔选择 |
| `cb.tips.v1`（v3.1） | 微教学已读 / 关闭状态（`V30.tipsState / resetTips`） | 战斗首次遭遇微教学 `#v31Tip` |
| `cb.history.v1` | `{version:3, list:[...]}` 最近 20 局（最新在前）；含 `daily`、`rating`、`endingId / sideDone` 等，兼容 v1/v2 并输出 v3 | 整局结算 `addHistoryEntry` |
| `cb.settings.v1` | 基础键 + v2.4 `mergeDmg` + v2.6 主题 / 字号 / 高对比 / 预设 / 音景 / 特效开关 / `keys` + v2.7 `lastSeenVersion` + v3 `textSpeed / skipReadStory`；旧档缺字段回落默认 | 设置面板 / `persistSettings()` / 关闭公告 |
| `cb.daily.v1` | `{version:1, date, cleared, bestTurns, lastResult, mods}` | 每日挑战结算 |
| `cb.tutorial.v1` | 已读标记 | 引导完成 / 跳过 |
| `cb.profile.v1` | `{version:1, unlocked:{backs,badges,titles,frames}, equipped:{back,frame,title}, hallSeen}`，坏档回落默认 | 收藏派生 / 外观装备 / 殿堂礼赞 |
| `cb.trials.v1` | `{version:1, records:{[trialId]:{attempts, clears, bestTurns, bestTimeMs, bestDmg, clearedAt}}}`，含 v3 `trial_ash_trial`；独立不写标准档 | 试炼结算 |
| `cb.story.v1` | `{version:1, prologue:{seen, done, doneAt, choices:[c1,c2], ending}}`，独立序章记录；重看不覆盖 `doneAt / choices` | 序章完成 |
| `cb.story.act3.v1` | `{version:1, seen:{interlude,landing,belltower,campfire}, side:{vera,knight,morn,wanderer}, endings:{seen,last,trueUnlocked}}`；`normalizeAct3Story` 坏档回落 | 第三幕旁白 / 支线 / 结局完成；不写标准存档 |

---

## 6. 界面、交互与动效

### 6.1 布局与视觉规范

- **横屏（16:10）**：顶部玩家 / 敌人面板（头像·名称·分段血条·状态·护甲）→ 场景区（背景 + 立绘 + 魔法阵 + 意图徽章 / 多敌槽位）→ Run HUD（金币·遗物·首领遗物·药水 3 格·牌组·进阶 / 每日徽标；v3 增余烬护盾条 / 灼痕 chip）→ 分隔条 → 手牌区（能量、抽牌堆、单排扇形手牌、结束回合、弃牌堆）。顶栏静音 / 齿轮 / A 组 / `#exitBtn`（`left: calc(50% + 17.2vh)`，不得压住 A 组）。
- **竖屏（9:16）**：面板上下堆叠 → 场景 → 分隔条 → 控制行 → 手牌双排 5+5；弹层宽度自适应；顶栏 `#exitBtn` 移至左下预设按钮下方。**响应式**：1600×1000 / 1366×768 / 1000×640 / 500×900 无滚动条、无溢出 / 重叠；英文无 CJK。
- **视觉风格**：暗黑哥特·鎏金绘本风；主色暗金 `#C9A45C` / 余烬橙 `#FF7A2F` / 魂火青 `#4FE0C0`；设计令牌在 `tokens.css`（含 gothic / frost / emberdusk 三主题）与 `components.css` 精修层，新样式必须引用 token；完整现行规范见 `05_UI设计规范与样式基线_卡牌战斗.md`；组件四态（hover / active / focus-visible ≥2px 金边 / disabled）；正文对比度 ≥4.5:1；触屏热区 ≥44px；禁止粒子 / 花纹遮挡血条数字与卡牌文本。
- **标题**：**现行 v3.5 第三档基线见 `05_UI设计规范与样式基线_卡牌战斗.md` §0.7 / `界面优化和修改方式.md` 第三章**——`#titleScreen.title-altar` 暗黑祭坛底图（`bg_altar_ruins.webp`）+ 石柱 `.title-pillar-left/right` + 冷蓝光束 `.title-altar-beam` + 地面熔火光 `.title-altar-floor-glow` + 余烬 Canvas `#titleEmberCanvas`；标题暖金渐变柔光 + 独立金线菱形 `.title-ornament`；左栏 **4 张竖版角色卡**（`#charOpts`，`.char-opt` 恒为 4 正式槽，菱形职业徽章 `.char-glyph`，骑士用 `assets/knight_title.webp`，选中 1.045× 金边柔光、未选压暗，未解锁锁定卡显示条件）；右栏 6 档难度 3×2（标准 `i-flame` / 进阶 `i-skull`，锁定 `.locked` 保留锁形与胜场提示，选中 `.on` 暖橙底光 + 底部 2px 熔火光边）+ `#v31AscDesc` 当前难度摘要；`.title-save-panel`（`#titleSlotPips` 槽位 + 青绿 `#titleResume`）、启程配置 `.title-pick`、鎏金 `#titleStart`（4s 扫光 `.ts-sheen`，hover 上浮 2px，动效降级隐藏）；**保留 v3.1 #16 两层结构**：首屏只保留角色 / 难度 / 存档槽 / 启程配置 / 开始按钮与底部 3 控件（每日挑战 / 设置 / 更多，`.title-aux-bar`），三幕进度板、词缀条、引导 / 成就 / 图鉴 / 历史 / 统计 / 试炼 / 收藏馆 / 种子 / 序章 / 余烬 / 公告等 11 入口收进「更多」抽屉 `#titleMorePanel`；有存档显示 `#titleResume`。
- **地图**：`#mapView` SVG 三态连线（locked / avail / done）+ 节点徽章；已走路径金烬 + 当前节点呼吸；第三幕支线节点 / 图例；底部 `#mapExit` 返回主界面。
- **弹层层级**：标题 1040 < 主菜单弹层 1050 < 设置 1060 < 退出确认 1070 < 过场演出 1080；v3 公告 / 剧情浮层不进此层级表压过退出确认；`#exitView` 需以更高优先级选择器压过标题弹层规则。保留既有 DOM id / class / data 属性与 `window.__battle` 契约，结构改动先同步测试。

### 6.2 交互与反馈要点

| 环节 | 实现口径 |
|---|---|
| 抽牌 / 出牌 / 结束回合 | 抽牌飞入 300ms 错开 45ms；出牌残影 260ms → 扣费结算；刀光 165ms → 顿帧（≤90ms 暴击 / 精英）→ 星爆 / 红环 / 飘字（650ms 合并、同屏 ≤12）→ 屏震三档（lite ×0.4、off 关闭）；结束回合手牌飞弃牌堆 300ms 错开 55ms，敌逐单位 700ms 节奏 |
| 选牌 / 目标 / 预览 | 点击选中抬升 + 点敌人 / 舞台出牌；多敌点面板或立绘切目标；Esc / 点空白取消；拖拽高亮 / 可击杀 / 荆棘预览；伤害预览含力量 / 虚弱 / 易伤 / 护甲 / 守护 / 破誓 / 破甲 / AoE 全体 ×N；不可打出显示 `data-reason` |
| 手牌 / 指针 | 扇形弧线中间抬起约 13% 卡宽、单张倾角 ≤6.5°、竖屏双排弧高 4%；金色菱形自定义光标（可关） |
| 键盘与触屏 | `1–9` 选牌；`Enter/Space` 出牌；`空 格/T` 结束回合；`Q/E` 抽 / 弃牌堆；`D` 牌组；`Tab / ArrowLeft / ArrowRight` 多敌循环目标（Shift+Tab 切 A/B）；`M` 静音；`Esc` 取消 / 关弹层；v2.6 9 项键位可重绑并冲突提示；粗指针 44px、长按 520ms 看大图 |
| 动效 / 转场 | 动画三档 full / lite / off 与 `prefers-reduced-motion` 打通；`full` 粒子 ≤60、`lite` ≤24、`off` = 0；转场 180–240ms 可跳过；标题 / 弹层 / 结算环境 rAF 暂停；全部只用 `transform / opacity` |
| 语言 / 色盲 / 缩放 / 主题 | 设置切 `lang zh/en` 全量还原、色盲蓝橙 + 形状双编码、`uiScale 0.85/1/1.15`、3 主题、字号 100/110/120%（≤700px 封顶 110%）、高对比；v3 加 `textSpeed` / `skipReadStory` |
| 局内退出 / 续局 | `#exitBtn / #settingsExit / #mapExit → #exitView`：保存并返回（恢复该节点重开战）/ 放弃并返回（清档不记历史）/ 继续；Esc / 遮罩 = 继续；弹层期间 `sleep` 冻结战斗协程，`battleEpoch++` 作废旧协程；`#titleResume` 续局 |
| v3 剧情交互 | 旁白 / 支线 / 结局浮层由 `v30-story.js` 播放：逐字速度 normal / fast / instant、已读快进、点击 / 空格 / Esc 推进或关闭、`animLevel=off` 或减少动态直接全文；`closeView()` 关闭时必须清空文本与选项容器防语言残留；支线与终局选择不可用返回篡改 |

### 6.3 关键界面清单

- **标题**：`#titleScreen.title-altar`、`.title-pillar-left/right`、`.title-altar-beam`、`.title-altar-floor-glow`、`#titleEmberCanvas`、`.title-ornament`、`.title-save-panel`（`#titleSlotPips`）、`#charOpts`（4 正式 `.char-opt` + `.char-glyph` 职业徽章）、`#ascOpts`（6 档 `.asc-opt` + `.asc-kind-ico` / `.asc-padlock`）+ `#v31AscDesc`、`.title-pick`、`#titleStart`（`.ts-sheen`）、`#titleResume` + `#titleResumeMeta`、底部辅助栏 `.title-aux-bar`（`#titleDaily` / `#titleSettings` / `#titleMoreBtn`）；**第二层抽屉** `#titleMorePanel`（`#titleMoreExtra`：`#titleStats` / `#dailyAffixBar` / `#v30TitleProgress`；`#titleMoreGrid`：`#titleTutorial / #titleAch / #titleCodex / #titleGallery / #titleTrials / #titleHistory / #statsBtn / #titleSeed / #v30EmberBtn / #v27TitlePrologue / #titleNotice`）；v3 `#v30Notice` 3.0.0 公告弹层、灰烬行者锁定卡条件；v2.7 `#v27TitlePrologue`、`#titleNotice` 仍可回看序章 / 2.7 更新说明。
- **战斗内**：多敌槽位 / 密集面板 / 意图徽章 / 关键词 chip / 多意图条 / 目标箭头 / 守护连线；`#playerActor img` 随角色同步；v3 新增余烬护盾条、灼痕 chip、引爆提示、无昼之王阶段条与三阶段立绘（`noctking_p1/p2/p3`）。
- **弹层**：`#deckView`、`#pickView`、`#pileView`（只读）、`#savePrompt`、`#exitView`、`#tutorial`、`#settings`（v3.1 #16：`#v31SetTabs` 四页签「画面 / 音频 / 辅助 / 高级」+ `#v31SetPanes` 4 面板；折叠组仅 `#v31FxFold` / `#v31KeyFold`，§0.3 已移除 `#v31CloudFold`；页脚 `#v31SetReset` 恢复默认；保留 v2.6 主题 / 预设 / 字号 / 键位 / 音景与 v3 剧情行；高级页顶部有单机说明）、`#achView`、`#codexView` 8 页签（卡 53 / 遗物 16 / 药水 7 / 敌 19 / 关键词 5 / 角色 4 / 收藏 18 / 剧情与结局 19 条）、`#historyView`、`#statsView`、`#seedView`、`#galleryView`、`#trialHall`、`#v27NoticeView`、`#v27PrologueView`、`#v27CharView`、`#v27StressView` / `#v27Toast`、`#v30StoryView`（旁白 / 支线 / 结局 / 终局选择）；**无 `#cloudBoardView` / 任何云端弹层**。
- **结算**：胜负文案 + 统计 + 最佳 + 成就 + 分享码 + 结局语气（v3）+ 回顾 / 返回；`showResult` 清对应槽。

---

## 7. 音频

- 合成音效 22 个方法 + v2.6 7 个短音效 + v3 灼痕 / 碎盾 / 余烬护盾 / 阶段切换 / 结局音效；BGM 8 小节 D 小调 76 BPM，`setDuck / setPhase2 / setBgmStyle('default'|'eclipse'|'shade'|'noct'|'shore')`，低血 tension、胜负短句；环境底噪风声 + 烛火。
- 三轨音量 `sfxVol 0.9 / bgmMaster 0.8 / ambVol 0.55`；`setSfxVol / setBgmVol / setAmbVol / getMix`；静音共用（按钮 / M 键 / 设置）；`pauseAll / resumeAll` 保留小节进度；5 场景音景 `title / map / battle / camp / boss`；首次点击 / 按键后才出声，`visibilitychange` 暂停恢复。

---

## 8. 素材规范

| 类别 | 规格 | 替换方式 |
|---|---|---|
| 背景 | 1600×1000 JPG ≤300 KB | `assets/bg_hall.jpg` |
| 角色立绘 | 768×1024 透明 PNG（早期骑士 1254×1881）；4 角色含 `ash_wanderer.png` | `assets/{knight,pyromancer,bonewalker,ash_wanderer}.png` |
| 敌人立绘 | 768×1024 透明 PNG（早期 guard / hound / demon 原尺寸）；19 敌，含 `noctking_p1/p2/p3` 与 v3.1 新敌 | `assets/enemies/<id>.png` |
| 卡图 | 53 张统一 768×768 WebP 纯插画（旧 37 张 0.82 基线 + v3.0 16 张 AI 重绘；无烘焙文字 / 边框） | `assets/cards/<id>.webp` |
| 剧情插画 | 序章 3 张 1024×576 WebP；v3 第三幕 / 支线 / 结局 12 张 WebP；本地无文字 | `assets/story/<name>.webp`，同步 `sw.js` PRECACHE |
| 图标 / 音频 | 内联 SVG `<symbol>`；音频全部 WebAudio 无文件 | `index.html` 顶部 / `src/audio/audio.js` |

约束：全部本地、禁止外链；缺图回落 emoji + `.noimg`，不隐藏卡牌；卡图 `<img loading="lazy" decoding="async">`（手牌立即加载）；资源总数 95。

---

## 9. 验收

### 9.1 测试套件总览（v3.2.1 版本末期收口最终实测，2026-12-23）

| 套件 | 命令 | 规模 / 覆盖 |
|---|---|---|
| 白盒单测 | `npm test` | **283/283**（16 套）：rules 90、comprehensive 26、v2 6、v22 9、v23 14、v24 5、v25 9、26 10、v27 10、v30 34、v31-story 20、v31-meta 14、v31-enemy 6、v31-en 9、v31-fixes 10、**qa-regression 10**（QA-R1～R10：BUG-01～11 回归 + Q2 存档全字段深比较 + Q4 静态守卫 + Q10 四结局 / 无昼之王三阶段阈值） |
| 快速冒烟 | `npm run test:e2e:fast` | **7/7**：标题、PWA、WebP 手牌、英文切换、色盲 + 缩放、零报错 |
| 综合黑盒 | `npm run test:e2e:comprehensive` | **79/79**：main 73 + corrupt-storage 6 |
| v2 / v2.1 基线 | `npm run test:e2e:v2` / `test:e2e:v21` / `test:e2e:v21:a11y` / `test:e2e:v21:pwa` / `test:e2e:v21:touch` | 20 / 49 / 16 / 10（`cb-shell-v3.2.1`、129 项）/ 6/6 状态（v3.2.1 收口全通过） |
| v2.2–v2.7 专项 | `npm run test:e2e:v22` / `v23` / `v24` / `v25` / `v26` / `v27` | 32 / **40** / 37 / 32 / 43 / **44**（v23 统计空态用例改为动态未出战角色，去除日期依赖；全通过） |
| v3.0 专项 | `npm run test:e2e:v30` | **102/102**：灰烬行者 / 第三幕 / 支线 / 4 结局 / 图鉴 19 条 / 公告 / HUD / 新旧档 / 中英 |
| v3.1 专项 | `npm run test:e2e:v31` / `test:e2e:v31ui` | **68/68**（规则 / 剧情 / 界面）+ **110/110**（四档视口；每视口 27 条）；`v31pace` 36/36、`v31enemy` 20/20、`v31en` 39/39、`v31fix` 15/15、`v31narrator` 15/15；`ui-v32-audit` **237/237** |
| 全量 E2E / 综合 | `npm run test:e2e` / `test:e2e:comprehensive` | `comprehensive` **79/79**；全量 `e2e` **345/345**（v3.2.1 最终收口） |
| 预览 / 视觉 | `npm run test:preview:v30`；`test:preview:v31en`；`test:preview:v32` / `:v32themes` / `:offline`；`test:visual:v21` | 2026-12-23 重拍 89 张：`preview-v30` 38 all clean、`preview-v31en` 20 all clean、`v3.2界面精修` 16、`v3.2主题同步` 12（errors=0）、`05_单机设置` 3（errors=0）；`visual-v21` **24/24 clean**；旧版预览不重拍（归档） |
| 数值模拟 | `node tests/sim.js`（`npm run sim`） | **72,000 局**（默认三策略 × 4 角色 × 进阶 0–5 × 1000，约 62.5s，超时 0）；`--ember=on` / `--blessing=hp` 另 48,000 局；规则 / 数值 / 内容未改，v3.2.1 沿用基线 `sha256:a5f2109e96933043`（未重跑）；见 `game/BALANCE.md` |
| 发版自检 | `pwsh -File scripts\release-check.ps1` | 6 步；v3.2.1 最终全量 **6/6 exit 0**（`OK：v3.2.1 自检通过`）；含 v31pace / v31enemy / v31en / v31fix / v31narrator / qa-regression 语法检查 |
| 字号工具 | `node scripts/font-floor.js --check` | 校验 `src/ui/*.css` + `index.html` 内联 `<style>` 无 <12px 字号（幂等，已通过；仅统计规则 2 处既有例外） |
| 单机 exe 冒烟 | `烬誓之旅.exe --smoke-test=<可写临时目录> --smoke-phase=1/2` | v3.2.1 重建后两阶段均 PASS（phase1 `PASS|combined`；phase2 `save=true prompt=true resumed=true battle=true map=false settingsLang=zh`）；存档只写包内 `save-data` |
| 人工 / 环境项 | 见 `..\文档\现行文档\03_全面测试报告_卡牌战斗.md` §0.10 / §10 / §2 | 真实试玩问卷、英语母语审校、真机帧率未执行，不阻断单机开源交付（Narrator 已完成；CI 远端已运行；**不加入联网功能，无 Tomcat/MySQL 联调**） |

**原则**：新增规则行为必须补用例；有意改变已测行为同步改用例；测试结论与缺陷 / 风险清单见 03 §0；历史调试日志只查 03 §6。

### 9.2 交付前自检命令

```powershell
cd game
# 迭代期最小集
npm test; npm run test:e2e:fast; npm run test:e2e:v30; npm run test:e2e:v31; npm run test:e2e:v31ui; npm run test:e2e:v31pace; npm run test:e2e:v31enemy; npm run test:e2e:v31en; npm run test:e2e:v31fix; node --check src/core/v30-data.js src/core/ember.js src/ui/v30.js src/ui/v30-story.js src/ui/v31-story.js; node scripts/font-floor.js --check
# 发版 / 版本末期（已收口 6/6；日常小改只需受影响检查，重动作留到里程碑）
npm run test:e2e:v21; npm run test:e2e:v21:a11y; npm run test:e2e:v21:pwa; npm run test:e2e:v21:touch
npm run test:e2e:v22; npm run test:e2e:v23; npm run test:e2e:v24; npm run test:e2e:v25; npm run test:e2e:v26; npm run test:e2e:v27
npm run test:e2e:comprehensive; npm run test:e2e:v2; npm run test:e2e
npm run test:preview:v21; npm run test:preview:v23; npm run test:preview:v24; npm run test:preview:v25; npm run test:preview:v26; npm run test:preview:v27; npm run test:preview:v30; npm run test:preview:v31en; npm run test:visual:v21
node tests/sim.js
pwsh -NoProfile -ExecutionPolicy Bypass -File scripts\release-check.ps1
```

**v3.4–v3.5 补充现行命令（2026-12-26 追加；上方代码块保留以满足 `release-check.ps1` 历史命令字符串契约，不要删）**

```powershell
npm run test:e2e:v331; node tests/e2e-v34.js; npm run test:e2e:v341
npm run test:e2e:skillfx; npm run test:e2e:skillfx-b2
node tests/e2e-battle-altar.js --extra
```

- 注意上方旧代码块注释写的 `273 条 / 3.2.0` 与行内 `184,320` 部分数字为历史时点值，现行体量与测试计数一律以 **§0.6** 为准。`node scripts/font-floor.js --check` 继续有效（只检查不改写）。

### 9.3 人工 / DOM 核对与已知坑（当前仍有效）

- 1600×1000 / 1366×768 / 1000×640 / 500×900 检查标题、地图、各弹层、多敌 HUD、竖屏手牌无溢出；英文无 CJK；色盲 / 缩放 / 动画三档正常；听感（BGM 变体、半血合唱、胜负短句、环境底噪）与 PWA 离线刷新人工确认。
- 无头 Chrome 最小宽约 500px；不推进 CSS/WAAPI 动画，截图前 `document.getAnimations().forEach(a=>a.finish())` 并移除 `#intro.show/out`；`im.decode()` 虚拟时间下不返回（用 `onload`）；E2E 用 `waitUntil`；真实时间截图用 CDP。
- v2.x 契约坑保留：`#statsBtn` 与 `#titleStats` 不可同 id；`#exitView` 需高优先级 z-index；`startFromTitle()` 不拦旧档（续局走 `#titleResume`）；多敌 `Tab` 循环 vs Shift+Tab 切 A/B；`KeyboardEvent` 必须带 `code`；v25 试炼选择器排除 `.v27-trial-card`；`V26` 字号只调根字号禁止叠乘；`V27` 禁用同名 `animLevel()`、改语言需同步 v24/v26/v27/v30；`theme-v30.css` 不放进 `node --check` 列表。
- v3.0 坑：公告 / 序章默认不阻塞旧 E2E（`?skipNotice=1` 或 headless 默认跳过）；`#v30StoryText` / `#v30StoryChoice` 关闭时必须清空；图鉴第 8 页签加 `data-v30` 防 `v27.js` 覆盖；`requestAnimationFrame` / 主题过渡在 `animLevel=off` 直接终态；灰烬行者英文名 `Ash Wanderer`、试炼占位文案已补英文；改动 `index.html` 前先看当前体积（122,654 字节）与 184,320 字节红线（180 KB，余 61,666）；单机收口：不加入联网功能，勿恢复 `api.js` / `server/` / 云端入口，旧 settings 中 cloud 字段被忽略。
- v3.1 #16 坑：`ensureSettingsLayout` 对 `#v26SetBlock` 做 `host.innerHTML=''` 后原行脱离文档，取 `#v26HC / #v26Ambience / #v26Fx*` 必须从保存的 `rowToggles` 引用找；`titleMorePanel` 默认 `hidden`，`#titleScreen.innerText` 不再包含抽屉文本（读 `dailyAffixBar.textContent` 或先点开），但元素仍在 DOM，旧测试 `.click()` 不失效；每日挑战角色按日期从 `knight / pyromancer / bonewalker` 轮换，E2E 不得写死「当日必为骑士」；无头 Chrome 关闭的 `<details>` 子元素 `getBoundingClientRect()` 仍非零，判定可见性须排除 `details:not([open])` 后代；`svg / 容器` 上 `getAnimations(true)` 传布尔无效，需逐元素 `getAnimations()`；`[data-v31-zh]` 只能标在纯文本节点（整段 `textContent` 替换），按钮 / 页签条本身不可挂。

### 9.4 演示与调试入口

1. 无存档双击 `index.html` → 标题（4 角色 / 难度 / 每日 / 序章 / 设置）→ 首次「开始征程」弹 4 步引导 → 地图。起点首战狂乱骨犬 60 HP → `狱火烙印` 观察灼烧无视护甲 → 胜后休整 +12 → 三选一 → 回地图。
2. 控制台钩子：`__battle.startRunMap(12345)`、`selectMapNode`、`addPotion('fire_flask')`、`pickBossRelic('ashen_heart')`、`pickChar('pyromancer')`、`openCodex('keywords'|'collection'|'story')`、`getShareCode()`、`setLang('en')`、`setColorblind(true)`、`setUiScale(1.15)`、`getPwaInfo()`、`__battle.jumpToAct3(charId, seed, ascension)`。
3. 模块钩子：`window.V24 / V25 / V26 / V27 / V30 / V30Story`（`V30`：`act3CodexEntries / syncTitle / syncLang / persistNow`；`V30Story`：`playNarration / openSide / chooseEnding / playEnding / forceClose`）；测试可用 `_setStorage / _resetCache / _resetForTest` 控制档。

---

## 10. 关键决策口径

| 主题 | 决策 / 默认值 | 切换 / 入口 |
|---|---|---|
| 基础规则 | 起手 4、抽 5、能量 3 可超、手牌上限 10、低血 25%、虚弱 0.75、易伤 1.5；初始牌组 24 张；A/B 预设 A 默认 | `DEFAULT_CONFIG` / `PRESETS` / `setPreset` |
| 意图与狂怒 | 七步 pattern + 递增表；shade 权重池；半血 50% 触发一次加力量 / 荆棘 | `ENEMIES[*].intent` / `phase2` / `PHASE2_RATIO` |
| 旧机制 | 灼烧无视护甲；吸血实伤 ×50%；荆棘反弹；蓄力 ×2（虚弱后易伤前）；消耗本场移除；守护 25%、连携 +2 | `rules.js` / `01 §10` |
| 奖励 / 商店 / 事件 / 药水 | 种子确定性；奖励 3 选 1 可跳；商店 3 卡 + 1 遗物 + 删牌 30；篝火回 30% 或升级；药水 4 种 3 格 35%/65% | `rollRewards / rollShop / rollEvent / POTIONS` |
| 遭遇与进阶 | 进阶 0–5（HP +7%/级、攻击每 3 级 +1）；胜场解锁；偶数种子编队、奇数 12345 单敌冻结 | `ENCOUNTERS / ASCENSION_* / withPackProfile` |
| 地图与幕 | 三幕各 7 层 17 节点；幕间回复 20% 最大生命；第二幕终首 `eclipse`，第三幕终首 `noctking` | `genMap / advanceChapter / ACT_MAX=3` |
| 角色 | 4 角色：骑士 78 / 法师 80 / 使徒 63 / 灰烬行者 70 HP、24 张起始、开局 4 余烬护盾；灰烬行者需通关并完成序章解锁 | `CHARACTERS / makeRun` |
| v3 关键词与终局 | 灼痕 ≤5、引爆、余烬护盾 ≤12、碎盾；无昼之王三阶段（1 / 0.66 / 0.33）；4 结局 + 隐藏「彼岸无王」（`sideDone>=4` 且序章记住约定） | `v30-data.js` / `rules.js` 结局 API / 01 §12 |
| 长线系统 | 每日词缀 5 取 3（`elite_guard / reward_shift / opening_surge / opening_thorns / opening_armor`）仅每日生效；存档槽 3 + 可购第 4 槽 + JSON 导入导出；历史 v3；评级（旧 S/A/B/C，三幕 S=HP≥90% 且 ≤75 回合、A=HP≥55% 或 ≤90 回合） | `DAILY_MODS / save.js / resultRating` |
| 成就 / 图鉴 / 收藏 / 试炼 | 38 成就 4 分组（隐藏 3）；图鉴 8 页签（含剧情 19 条）；18 项收藏外观（6 牌背）；5 试炼 + 2 占位；分享码 `CB1.<seed36>.<k\|p\|b\|a><asc>` | `ACHIEVEMENTS / V30.act3CodexEntries / V25 / V30` |
| 设置 / 可访问性 | 四页签（画面：主题 / 字号 / 高对比 / 折叠特效预设与 5 开关 / 动画 / 演出一键与伤害合并；音频：音景 / 3 音量 / 静音；辅助：剧情文本速度 / 已读快进 / 折叠键位 / 色盲；高级：纯单机说明 + 语言 / 缩放，无云端折叠）+ 恢复默认（不删存档）；三轨音量、`anim(full/lite/off)`、`lang(zh/en)`、`uiScale 0.85/1/1.15`、`mergeDmg`、3 主题、字号 100/110/120%、9 键位、`lastSeenVersion`、`textSpeed`、`skipReadStory` | `normalizeSettings` / `V26` / `V27` / `V30` / `__battle` |
| 单机（不加入联网） | **不加入**云端战绩 / 排行榜 / 云存档 / 云端每日挑战 / 账号 / 联网埋点；无 `api.js`、无 `fetch`、无 `server/`；旧档 cloud 字段忽略；保留本地功能与本地 PWA 首次加载 / 更新 | `rules.js` / `save.js` / `index.html` / `sw.js` |

---

## 11. 施工单模板（复制给 Agent）

```text
项目：暗黑哥特 2D 回合制卡牌战斗「烬誓之旅」（v3.2.0）
路径：`game/`（从项目根目录进入）
必读：01（v5.6，§0.2 / §0.3 与 §11–§14）、02（v12.2，现行优先 §0.2 → §0.1）、03（v6.6，§0.10 为 Narrator 走查）；历史只查 03 §6
任务：<一句话说清要改什么；不得包含 v3.0 之后内容>
范围：只动 <文件/函数>，不改 <不能动的东西>
约束：
- 规则/数值只改 src/core/rules.js（v3 数据在 v30-data.js）；界面数值从 rules.js 取，禁止魔法数字
- rules.js 不得读取 document/window；DOM 改 render.js，声音改 audio.js，特效改 fx.js，存档/设置改 save.js，输入改 input.js，翻译改 i18n.js，元进步进 flow/meta.js，战斗流程 flow/battle.js，index.html 只保留界面壳与装配；**不加入联网功能**（无 api.js / server / fetch / 云端接口）
- 卡图统一 .webp；新增脚本/样式必须 file:// 可加载，并同步 index.html 顺序、sw.js PRECACHE、release-check.ps1；CSS 不进 node --check
- 不实现 §2.2 范围外系统；旧 37 卡 / 12 敌 / 3 角色 / 旧遗物药水事件基础数值、七步意图、原文案、种子 12345 冻结；已实装勿重做
- 保持双击 index.html 与 烬誓之旅.exe 可玩：无构建、无外链、无强制网络；存档只写 烬誓之旅\save-data（测试用临时包）
验收：
- npm test 全绿（新增行为补用例）；至少 test:e2e:fast + 本版本专项；发版跑 release-check.ps1 6/6
- 新增界面文本补 src/ui/i18n.js 英文词条，切英文无 CJK，切回中文还原
- 1600×1000 / 500×900 无溢出；涉及数值重跑 sim 并更新 BALANCE.md；涉及界面重拍本版预览
- 回报：改了哪些文件、行为变化、测试结果、未覆盖项
```

---

## 12. 文档修订记录（文档版本 ≠ 游戏版本；完整历史见 03 §6）

> 当前游戏版本 v3.2.0；下表为文档版本记录（保留最近条目，旧路线规划修订已压缩到 03 §6.2）。附录 A 为历史版本对照，v2.1–v3.0 均已实装，不再代表未来路线。

| 文档版本 | 内容 |
|---|---|
| v11.6 | 2026-12-21 v3.0.0 实装同步；补 §0.1、§1、§9、§13.13–§13.14（v3 收口）。 |
| v11.6（精简整合） | 2026-12-21 按 6 份文档精简方案压缩历史；随后将原 04 / 05 / 06 并入 01 / 03（原文归类到 `文档\`），保留现行规则、数值、路径、命令、DOM 契约与验收标准。 |
| v11.7 | 2026-12-21 晚 v3.1 续修同步：新增 §0.2 现行规范（余烬残忆 / 祝福 / 新进阶阶梯 / 每日轮换 / 38 成就 / 首战策展 / 经济 / 微教学 / 意图 / 字号下限 / 37 张 AI 美术）；更新 §0.1、§1、§2、§3、§6、§9、§10 与命令清单；文档版本 01 v5.1 / 02 v11.7 / 03 v6.1。 |
| v11.8 | 2026-12-21 晚 #16 标题两层与设置四页签同步：§0.2 增界面口径（标题首屏预算 / 更多抽屉 11 入口 / 设置四页签与控件预算 7·5·5·5 / 恢复默认 / 英文同步）与坑位；§6.1 / §6.3 / §9.1 / §9.3 / §10 更新；`e2e-v31ui` 36 → **108**（每视口 27 条 × 4），`preview-v30` 38 张重拍（04 抽屉 / 08 辅助页）；文档版本 02 v11.8 / 03 v6.2。 |
| v11.5 | 2026-12-20 v2.7.0 实装同步。 |
| v11.4 及以前 | 见 03 §6.1 与 §6.2（细节原文见 `文档\历史归档\01_历史归档_版本总册与索引.md`）。 |
| v12.3 | 2026-12-22 单机去联网清理：新增 §0.3；同步 01 §0.4 / 03 §10 / 04 §3.6 与工程文档；不加入联网功能，删除 `src/api.js` / `server/` 与全部云端入口；PRECACHE 129、`index.html` 122,654 B；定向测试全通过，新增 `preview-offline.js` 3 张预览。 |

---

## 13. v2.1–v2.7 历史补丁摘要（均已包含于 v3.0.0；完整过程见 03 §6.1）

- **v2.1**：拆出 `flow/meta.js`、`flow/battle.js`、`theme-v21.css`；设计令牌 / 组件四态 / 弹层焦点圈闭；HUD 与手牌提示、牌堆只读；粒子三档 / 布局 / 触屏 44px / PWA / a11y 基线。
- **v2.2**：多敌编队 / 两排布局 / 目标循环 / 多意图条；守护 / 连携 / 召唤；3 新敌、5 新卡、3 遗物、2 成就、关键词图鉴。
- **v2.3**：每日词缀 5 取 3、历史 v3 与统计面板、成就 24、存档槽 3 + 可购第 4 槽 + JSON 导入导出、S/A/B/C 评级、余烬横幅队列；`ASCENSION_MAX=5`。
- **v2.4**：卡牌大图与升级对比、战斗日志抽屉、结算伤害构成、三档演出预设与伤害合并、分级演出 / 慢动作 / 新音效（只改表现与观测层）。
- **v2.5**：收藏馆 17 项与外观装备、`cb.profile.v1`、试炼大厅 4 关 + 2 占位与 `cb.trials.v1`、图鉴收藏页签、殿堂礼赞。
- **v2.6**：3 主题、3 视觉预设、字号 3 档、高对比、色盲双编码、特效独立开关、9 键位重绑、aria-live 节流、统计图表数据表、5 场景音景 + 7 短音效。
- **v2.7**：序章「序章·余烬彼岸」与 `cb.story.v1`、标题更新弹层与 `lastSeenVersion`、第 4 角色预告 / 试用静态页、第三幕预演开关 `setDevAct3`、图鉴第三幕预告、压测场景与低帧 toast；其第 4 角色预告与第三幕预示已由 v3.0.0 正式内容取代（`v27.js` 仍保留回看与公告入口）。

---

## 附录 A：历史版本路线对照（v2.1–v3.0 均已实装）

| 版本 | 状态 | 历史规划主题 | 实际落地（以正文为准） |
|---|---|---|---|
| v2.1 | ✅ 已实装 | 工程拆分 / 视觉打磨 / PWA / 触屏 / a11y | §13 摘要及 03 §6.1 |
| v2.2 | ✅ 已实装 | 多敌纵深 / 守护 / 连携 / 召唤 | §13 摘要及 03 §6.1 |
| v2.3 | ✅ 已实装 | 每日词缀 / 历史统计 / 存档槽 / 成就 / 评级 | §13 摘要及 03 §6.1 |
| v2.4 | ✅ 已实装 | 战斗观测 / 伤害构成 / 演出预设 | §13 摘要及 03 §6.1 |
| v2.5 | ✅ 已实装 | 收藏馆 / 外观 / 试炼 | §13 摘要及 03 §6.1 |
| v2.6 | ✅ 已实装 | 主题 / 可访问性 / 音景 | §13 摘要及 03 §6.1 |
| v2.7 | ✅ 已实装 | 序章 / 更新弹层 / 第三幕预演 | §13 摘要及 03 §6.1 |
| v3.0 | ✅ 已实装并收口 | 第三幕·烬海彼岸 / 灰烬行者 / 终局 / 界面升级 | **现行 §0.1 与 01 §11–§14** |

> 本附录仅作历史对照，不再包含任何未实装规划；后续版本不在 v3.0.0 文档内规划。
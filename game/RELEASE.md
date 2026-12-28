# 发布与收尾清单（v3.5 · 技能特效升级）

> **文档更名与合并注记（2026-12-26）**：下文历史授权原话中的《人工测试BUG.md》《人工测试用例.md》已于 2026-12-26 合并为唯一现行主文档 `../文档/方案与评测/人工测试与缺陷闭环.md`（原文归档至 `../文档/历史归档/12_...`、`13_...`）；另原 `战斗界面修改文档_v3.4.1.md` 与 `余烬飞弹特效修改文档_v3.4.1.md` 已分别并入 `界面优化和修改方式.md` 与 `技能特效修改文档_v3.5.md`（原档 10、11）。下文 v3.4.x 历史条目中的 `package.json 3.4.1` / 缓存号与 exe 68,096 B 为发布时点记录；当前源码版本为 **3.5 / `cb-shell-v3.5`**，桌面壳 exe 已为 **68,608 B** DPI 版。

> **当前状态（2026-12-27 v3.5 正式全量发版完成）**：`package.json` **3.5** / `sw.js` `cb-shell-v3.5` / PRECACHE **170**。4 张样板 + 批次 A 22 张 + 批次 B 14 张 + **批次 C 12 张**（2026-12-27 小新确认「可以」）全部拍板通过（`fx-skills.js` 52 张新特效 + 余烬飞弹 1 张 = **53/53 张技能牌 100% 专属特效覆盖**）；`fx-skills.js` 实测 **515,142 B** ≤ 532,480 B（520 KB，`versionTag='v3.5-remaster-bC'`）；标杆余烬飞弹 `fx-ember-missile.js`（25,619 B）零改动；`battle.js` 116,689 B（≤116,736 B）数值逻辑未改；`fx.js` 39,729 B（≤51,200 B）。同日修复小新截图反馈的 **BUG-31**（战斗 HUD 左上玩家头像裁剪只露剑尖红缨：`theme-v33.css` 按角色立绘分角色裁剪参数、横/竖屏各一套 + `tests/v35-avatar-crop.test.js` V35A-01～03 白盒回归，证据图 4 张在 `../文档/方案与评测/人工测试截图/BUG-31_*.png`），顺带修竖屏 500×900 设置弹窗页签条给右上关闭按钮让位 44px；修复 `fx-skills.js` 时钟在无 rAF 虚拟时间下不给帧的补帧/看门狗（真实浏览器观感不变）。纯单机（不加入联网功能）。
>
> 2026-12-27 版本末期**全量发布已执行**：`scripts/release-check.ps1` **6/6 exit 0**（`OK：v3.5 自检通过`；`npm test` **317/317**、`e2e:fast` 7/7、各专项 E2E 全绿、全量 `e2e.js` **346/346**、`e2e-v21` 49/49）；长局模拟 `npm run sim` **72,000 局**（92.8 s，规则指纹 `sha256:3a1450cc03d131e1`，规则/数值未改）；视觉矩阵 `test:visual:v21` **24/24 clean**；布局巡检 `test:preview:v21` **48/48 clean**；v3.5 预览 **116 张全量重拍**（5 条 `--shots`：pilot 20/20、skillfx 30/30、skillfx-b2 19/19、skillfx-b3 44/44、skillfx-b4 83/83）；重建 `烬誓之旅\烬誓之旅.exe` **68,608 B**（临时整包副本两阶段冒烟 PASS），`烬誓之旅/game` 与 `game/` 前端 **172/172 SHA-256 一致**，正式 `save-data` 未动；重打 `../发布物/烬誓之旅_PWA网页版_v3.5.zip` **39,741,968 B / 256 entries**（旧 v3.2.1 zip 已移除）；`desktop\使用说明.txt` 与 `烬誓之旅\使用说明.txt` 同步 v3.5；根目录已提交并推送 GitHub。详细结果见 `../文档/现行文档/03_全面测试报告_卡牌战斗.md` §15.7。

## v3.5 发布结果（2026-12-27 全量发版）

- **版本**：`package.json` 3.5 / `sw.js` `cb-shell-v3.5` / PRECACHE 170（未升版）；`fx-skills.js` **515,142 B** ≤ 532,480 B；`fx-ember-missile.js` 25,619 B 零改动；`battle.js` 116,689 B；`fx.js` 39,729 B；`index.html` 131,300 B。
- **全量自检 `scripts/release-check.ps1` 6/6 exit 0（`OK：v3.5 自检通过`）**：[1] 70 个 JS `node --check` + 单机断言；[2] `npm test` **317/317**（新增 `tests/v35-avatar-crop.test.js` V35A-01～03）；[3] `e2e:fast` **7/7**；[4] 专项 `comprehensive` 79、`v2` 20、`v22` 32、`v23` 40、`v24` 37、`v25` 32、`v26` 43、`v27` 44、`v30` 105、`v31` 68、`v31enemy` 20、`v31en` 39、`v31fix` 15、`v31narrator` 15、`v31ui` 110、`v31pace` 36、`v21:a11y` 17、`v21:pwa` 10、`v21:touch` 6；[5] 全量 `e2e.js` **346/346** + `e2e-v21` **49/49**；[6] 版本号与文档核对通过。
- **规则 / 数值回归**：`npm run sim` **72,000 局**（4 角色 × 6 进阶 × 3 策略 × 1000），92.8 s，规则指纹 `sha256:3a1450cc03d131e1`（本轮规则/数值零改动）。
- **视觉回归**：`npm run test:visual:v21` **24/24 clean**；`npm run test:preview:v21` **48/48 clean**（v2.1 遗留巡检脚本校准：滚动容器内可达控件与折叠 `<details>` 内控件不再误报）。
- **预览重拍**：`预览图/v3.5预览图/` **116 张全部重拍**（116/116 文件内容变化：48 命中主预览 + 52 四联分镜 + 16 样板原图），5 条 `--shots` 命令均 PASS：pilot 20/20、skillfx 30/30、skillfx-b2 19/19、skillfx-b3 44/44、skillfx-b4 83/83。（2026-12-28 已按小新确认清理 `样板原图/` 16 张，当前技能特效预览保留 100 张：48 主预览 + 52 分镜。）
- **会话中同步的过期断言（非玩法改动）**：`e2e.js` 61 条（v3.4 调平后骑士 88 生命 / 开局护甲 1 / 胜利休整 +13 / 篝火 22 / 幕间 18 的数值级联、`.art::after` 伪元素、`#titleVersion` aria-label i18n）；`e2e-v22/v30/v31-ui/v31-pace/v21-a11y` 若干；`v33-ui.js` `applyLangTexts` 增加 `titleVersion` aria-label 中英切换；`index.html` / `theme-v30.css` 3 处 12px 字号底线；`theme-v33.css` 竖屏设置页签条 `padding-right:44px`。
- **GitHub Actions CI 修复与审计校准（2026-12-27）**：补齐推送 `预览图/v3.4预览图/04_英文通读/` 20 张（新克隆缺目录曾致 `V31EN-09` 单测失败）；`tests/ui-v32-audit.js` 桌面口径校准到 v3.4.1+/v3.5 现行横屏基线（手牌正文取 `.desc-in` 实际字号 ≥12px 且保留名称/效果/标签层级、HUD 设置/声音/日志 ≥29.5px 且返回/演出预设须隐藏、选中 1.08×、设置测量前等入场动画结束、`auditText` 跳过 `::after` 绘字宿主；竖屏保留 v3.2 口径），本地 237/237；`tests/e2e-v21-touch.js` 设置弹窗测前等待入场缩放动画结束（44px 控件不再偶发量成 43.3px），本地 6/6 clean；`.github/workflows/ci.yml` 步骤标题计数同步现值（317 / 79 / 346 / 17 / 105）。修复提交 `941fd22`、`d7c44c1`；**GitHub Actions run 51989415651（`CI / test`）全步骤 success**。
- **Windows 桌面**：`desktop/build.ps1` 重建 `烬誓之旅/烬誓之旅.exe` **68,608 B**，SHA-256 `8fb73a863eb6c407d7a1bab7a8eacca9a387e9d5633574e6ff9be2cc35c32c9e`；`烬誓之旅/game` 与 `game/` 前端 **172/172 SHA-256 一致**；临时整包副本（不含正式 save-data）两阶段冒烟 **PASS**（phase1 `PASS|combined`，含真实出牌 `phase1c PASS|play=played errs=0`；phase2 `PASS|save=true prompt=true resumed=true battle=true settingsLang=zh errors=`）；正式 `save-data` 未动。
- **PWA 包**：`发布物/烬誓之旅_PWA网页版_v3.5.zip` **39,741,968 B / 256 entries**（SHA-256 `f69204c55f42c24d142a1740cf6542591fc7ac8d55b7d662d3a512151de8c1d8`；含 `game/tests/` 69 个文件，无 `api.js` / `save-data` / `node_modules`）；旧 `v3.2.1.zip` 已移除，3 个历史预览 zip 保留。
- **说明与 Git**：`desktop/使用说明.txt` 与 `烬誓之旅/使用说明.txt` 同步 v3.5；根目录提交并推送 `origin main`（见本提交）。

## v3.5 技能特效升级记录（2026-12-25 起，批次 A 于 2026-12-26 拍板，未发版）

- **范围**：批次 1 斩击 18 张；批次 2 汲取 5 张 + 范围 2 张 + 誓火长枪；批次 3 防护 13 张 + 强化 7 张 + 咒印 5 张（含余火壁垒/不熄壁垒/王座余温/血月契约等联动牌双族同触发）；批次 4 ritual 灰烬献祭（血滴析出 → 余烬飞入能量球回充 → 余灰上飘）。
- **新增文件**：`src/ui/fx-skills.js`、`src/ui/battle-skill-fx.css`、`tests/e2e-skill-fx.js`、`tests/e2e-skill-fx-b2.js`、`tests/e2e-skill-fx-b3.js`、`tests/e2e-skill-fx-b4.js`、`tests/e2e-skill-fx-visibility.js`（批次 C 无特效防回归专项）。
- **修改文件**：`index.html`（引入 CSS/JS、标题角标 v3.5）、`src/flow/battle.js`（`resolveCard` 八族派发）、`sw.js`（`cb-shell-v3.5`）、`tests/pwa-v21.js`、`tests/v30-rules.test.js`（battle.js 预算 114 KB）、`scripts/release-check.ps1`（3.5 / `cb-shell-v3.5`）、版本字面量文件（`v30.js`、`v30-data.js`、`v32-ui.js`、`v33-ui.js`）及 13 个测试文件版本断言。
- **未做（按迭代期约定留待版本末期/指定节点）**：重建 exe、exe 冒烟、PWA zip 打包、全量 release-check、全量 E2E、18,000 局模拟、视觉矩阵、桌面 `烬誓之旅/game` 副本同步。（以上各项均已于 2026-12-27 全量发版完成，见上方「v3.5 发布结果」。）

> ---
> **以下为 v3.4.1 及更早记录**

> **当前状态（2026-12-24 v3.4.1 迭代期，未发版）**：`package.json` **3.4.1** / `sw.js` `cb-shell-v3.4.1-b3` / PRECACHE **157** / `rules.js` **157,807 B ≤159,744 B**、`battle.js` **109,525 B ≤112,640 B**、`theme-v33.css` **167,429 B**、`index.html` **126,146 B ≤276,480 B**；`V30.VERSION='3.4.1'`、`V30_DATA.VERSION='3.4.1'`、`V32.version='3.4.1-ui'`、`V33UI.VERSION='3.4.1'`、`V30.NOTICE_VERSION='3.2.0'`（公告已读判重仍按 3.2.0，不重复弹窗）。内容：v3.4.1 = 统一修复人工测试 BUG-20～28（顶栏点击、非战斗卡面伤害、牌组长描述、余烬祭司半血 +2、余烬黄昏默认解锁、败北双入口、标题/更多版本号、满血文案、键位计数刷新）+ 补丁 BUG-29（顶部 HUD 分隔线旋转溢出斜线）+ 补丁 2 BUG-30（第三幕分岔路可前往节点被“可前往”标签拉成黑框覆盖）；延续 v3.3.x 独立视觉升级与 v3.4.0 修复。纯单机（**不加入联网功能**：无 `api.js` / 无 `server/` / 无云 API）；保留本地 PWA 首次加载 / 更新。
>
> 说明：以下「发版步骤 / CI / 收尾边界」是**版本末期或正式发版**才执行的全量清单；小版本迭代期按下文「迭代期 / 版本末期分工」轻量执行。v3.4.1 迭代期**不重建 exe、不重打 PWA zip、不跑全量 release-check / 全量 E2E / 18,000 局模拟**；桌面 `烬誓之旅/game` 运行时前端副本已同步 v3.4.1。

## v3.4.1 补丁 2 记录（BUG-30，2026-12-24，未发版）

- **问题**：第三幕分岔路第 2 层（支线入口层）3 个可前往节点被黑色竖框覆盖，节点图标与文字不可见。
- **根因**：`.v30-side-row::after`（`top:-7px; right:-6px`）与 `.map-node.avail::after`（`left:50%; bottom:-8px`）命中同一伪元素；`content` 被后者覆盖成“可前往”，但 `top/right` 仍级联生效，标签被拉伸成 22×71px 黑框盖住 65×65 节点。
- **修复**：`src/ui/theme-v30.css` 在 `.map-node.avail::after` 补 `top:auto; right:auto; height:auto`；`sw.js` 缓存名 `cb-shell-v3.4.1-b3`；版本号保持 3.4.1。
- **回归**：`tests/v341-fixes.test.js` 新增 V341-12；`npm test` **314/314**、`npm run test:e2e:v341` **16/16**、`npm run test:e2e:fast` **7/7**；2000×1249 实拍标签恢复 36×15.6px 小胶囊。
- **证据与同步**：`人工测试截图/BUG-30_修复前_分支节点黑框遮罩.png`、`BUG-30_修复后_分支节点恢复正常.png`；`烬誓之旅/game/` 同步改动文件并校验 SHA-256 一致，未动 `save-data`、未重建 exe / PWA zip。

## v3.4.1 补丁记录（BUG-29，2026-12-24，未发版）

- **问题**：战斗顶部居中 HUD 下方出现一条 45° 斜线贯穿月亮窗背景。
- **根因**：`theme.css` 给 `.run-hud::before` 遗留 `transform:translateY(-50%) rotate(45deg)`；`theme-v33.css` 把 `#runHud.run-hud::before` 改作 `width:100%; height:0` 的换行占位条，并在精细度打磨段加 `border-top` / `box-shadow` 作为两行之间的横向分隔线，但漏了重置 `transform`，旋转后把分隔线甩出 HUD。
- **修复**：`src/ui/theme-v33.css` 在 `body.v24-battle:not(.portrait) #game #runHud.run-hud::before` 增加 `transform:none !important;`；`sw.js` 缓存名 `cb-shell-v3.4.1-b2`；版本号保持 3.4.1。
- **回归**：`tests/v341-fixes.test.js` 新增 V341-11；`npm test` **313/313**、`npm run test:e2e:v341` **16/16**、`npm run test:e2e:fast` **7/7**；2000×1249 与 1600×900 实拍斜线消失。
- **证据与同步**：`人工测试截图/BUG-29_修复前_顶部中间斜线.png`、`BUG-29_修复后_顶部中间斜线消失.png`；`烬誓之旅/game/` 同步改动文件并校验 SHA-256 一致，未动 `save-data`、未重建 exe / PWA zip。

## v3.4.1 人工测试 BUG-20～28 修复记录（2026-12-24，未发版）

- **授权与范围**：小新确认“那就按照BUG表来修复”，按《人工测试BUG.md》与《人工测试用例.md》统一修复 BUG-20～28；版本号 **3.4.0 → 3.4.1**；保留全部 DOM id、事件、数值入口与已验收的 v3.3.x 视觉/设置四页签/竖屏布局。
- **交互与卡面（BUG-20/21/22）**：`v24.js` 全局点击委托中 `#battleLog` / `#fxPresetBtn` / `#battleLogClose` / `#v24LogBackdrop` / `#cardDetailClose` 改用 `closest` 命中内部 span/图标；`battle.js` `cardPreview` 非战斗分支改用 `RULES.cardDamage(card, {}, {}, CONFIG)`；`components.css` 新增 `.deck-grid .card.deck-card .desc` 专用区并把 `v32-tight` 两级紧缩改为通用，`v32-ui.js` `markOverflow` 对 `.deck-grid` 桌面卡启用紧缩。
- **规则 / 主题 / 文案（BUG-23/24/27）**：`rules.js` `makeEnemyUnit` 保留 `phase2Cfg`，`triggerPhase2` 优先读取缩放覆盖配置（余烬祭司双敌半血 +2 力量）；`v26.js` `isThemeUnlocked('emberdusk')` 按 TC-SET-04 口径默认解锁；满血奖励副标题（`render.js`）、药水（`rules.js`）、幽泉事件、篝火休息（`battle.js`）、薇拉支线、无名者 save（`rules.js`）及薇拉 POV 模板（`v30-story.js`）统一“生命已满”文案并补 `i18n.js` 英文词条。
- **结算 / 版本 / 键位（BUG-25/26/28）**：`index.html` 结果页新增 `#resultHome` 次按钮，`battle.js` `showResult` 对普通败北设置 `dataset.newRun/newChar/newAsc` 并显示次按钮，主按钮直接开新局，次按钮回标题；标题新增右下角 `#titleVersion`（`meta.js` 动态写版本），`v30.js` 更多抽屉新增 `#titleMoreVersion` 与 `.tmp-ver` 样式；`v33-ui.js` 导出 `updateKeyCount`，`v26.js` `syncUI` 末尾调用。
- **版本推进**：`package.json` 3.4.1（新增 `test:e2e:v341`、`npm test` 追加 `tests/v341-fixes.test.js`）；`v30-data.js` / `v30.js` / `v32-ui.js` / `v33-ui.js` 升至 3.4.1 / `3.4.1-ui`；`sw.js` `CACHE_NAME='cb-shell-v3.4.1-b3'`（PRECACHE 157 不变；b1→b2 为 BUG-29 补丁刷新缓存、b2→b3 为 BUG-30 补丁刷新缓存）；同步旧测试断言与 `scripts/release-check.ps1` 版本断言（未运行该脚本）。
- **定向验证（全绿）**：`npm test` **314/314**（`tests/v341-fixes.test.js` 12 条，含 BUG-29/30 补丁 V341-11/12）；`e2e-v341` **16/16**（真实无头 Chrome，零运行期异常）；`e2e-fast` **7/7**。
- **证据与同步**：修复后截图归档 `文档/方案与评测/人工测试截图/BUG-20/21/22/24/25/26/27/28_修复后_*.png` 共 11 张；`烬誓之旅/game` 同步本轮改动运行时文件并校验 SHA-256 一致（未动 `save-data`）；未重建 exe / 未重打 PWA zip / 未跑全量 release-check / 全量 E2E / 数值模拟（按迭代期约定留到版本末期）。

## v3.4.0 人工测试 BUG-01～13 统一修复记录（2026-12-24，历史基线）

- **授权与范围**：小新确认 v3.3.1 界面可以，要求把《人工测试BUG.md》剩余 BUG 全部修完并推进一版；版本号 **3.3.1 → 3.4.0**（含规则 / 数值与多项 UI 修复，按次版本号推进）；保留全部 DOM id、事件、数值入口与已验收的 v3.3.x 视觉/设置四页签/竖屏布局。
- **界面与交互**：`v31-story.js` 新增 `BEAT_ART` 覆盖 19 节拍并在 `play/playBanquet/playAfter` 传 `art`（BUG-01）；`theme-v33.css` 矮屏 `max-height:820/740` 收紧右上按钮（BUG-02）、单敌意图牌 `left:-132px`（BUG-03）、核心文本字号 `calc(base * var(--v26-fs,1))`（BUG-06）、存活敌人立绘 `pointer-events:auto`（BUG-11）；`components.css` 隐藏卡牌描述原生滚动条（BUG-05）；`theme-v30.css` 公告弹窗 `width:min(88vw,1400px)`（BUG-07）；`v33-ui.js` 药水按钮可点击 + aria-label（BUG-08）。
- **规则与平衡**：`rules.js` 骑士 88 HP + `startBlock:1` + `healOnWin:1`（BUG-09，文档推荐 8/5 经模拟 70.8% 过高，按模拟调平为 1/1）；新增 `tickScorchUnit`，`battle.js` 移除 `endTurn` 旧 DOT、`enemyAct` 每个敌人行动前依次灼烧/灼痕/阶段/意图/decay，致死则击杀并跳过行动（BUG-10）；双敌随从模板 `hpMult:0.25 / atkMult:0.6 / phase2Strength:1`、召唤 `once`、`genMap` 每幕最多 1 场多敌、`MULTI_ENEMY_ENTRY={block:4,draw:1,minEnemies:2}`（BUG-12，单怪数值不动）；法师 84 HP + 开场灼烧 2 + 灼烧 +1、灰烬风暴 4×2、噬魂 drain 0.4（BUG-13）；`sim.js` 同步并接通 `charHealOnWin`。
- **版本推进**：`package.json` 3.4.0（`npm test` 追加 `tests/v34-fixes.test.js`，新增 `test:e2e:v34` 占位脚本）；`v30-data.js` / `v30.js` / `v32-ui.js` / `v33-ui.js` 版本号升至 3.4.0 / `3.4.0-ui`；`sw.js` `CACHE_NAME='cb-shell-v3.4.0-b1'`（PRECACHE 157 不变）；同步 `tests/` 版本断言与 `scripts/release-check.ps1` 版本断言（未运行该脚本）。
- **定向验证（全绿）**：`npm test` **298/298**（新增 `tests/v34-fixes.test.js` 10 条）；`e2e-fast` 7/7、`e2e-v331` 16/16、`e2e-v2` 20/20、`e2e-v31-enemy` 20/20、`e2e-v31-ui` 110/110、`e2e-v26` 43/43；小样本模拟 200 局四角色 58.0% / 52.0% / 21.0% / 29.0%。
- **证据与同步**：修复后截图归档 `文档/方案与评测/人工测试截图/BUG-01_修复后_引子a1_s0显示背景插画.png`、`BUG-06_修复后_设置120字号.png`、`BUG-06_修复后_战斗120字号.png`、`BUG-07_修复后_2560公告弹窗.png`；`烬誓之旅/game` 同步全部改动运行时文件并校验 SHA-256 一致（未动 `save-data`）；未重建 exe / 未重打 PWA zip / 未跑全量 release-check / 全量 E2E / 18,000 局模拟（按迭代期约定留到版本末期）。
- **预览更新与归档（2026-12-24）**：`预览图/v3.4预览图/` 新增 6 张 v3.4.0 实拍核心图（战斗 1600×900 / 1366×768 + 设置四标签 1600×900）+ `04_英文通读/` 20 张（脚本实拍 all clean）；原 `v3.2预览图`（98 张）与 `v3.3预览图`（6 张）整体归档为 `发布物/历史预览图_v3.2-v3.3.zip`（96.9 MB，104 张 PNG）并从 `预览图/` 移除；`preview-v30.js` / `preview-v31-en.js` / `preview-v32-themes.js` / `preview-offline.js` / `ui-v32-audit.js` / `e2e-codex-art.js` / `package.json` 与 `tests/v31-en.test.js` 的输出/校验路径统一改为 `v3.4预览图/`；根 `README.md`、`game/README.md`、`预览图/README.md` 同步更新。
- **历史归档拆分（2026-12-24）**：历史合订本拆为 6 个独立 `.md` 直接置于 `文档/历史归档/` 顶层——`02_历史归档_v3.0版本更新方案.md`、`03_历史归档_UI优化方案_诊断与设计.md`、`04_历史归档_UI优化方案_验收与落地.md`、`05_历史归档_试玩评测_诊断与评分.md`、`06_历史归档_试玩评测_规划与建议.md`、`07_历史归档_v3.2.0_QA测试报告.md`；总册重命名为 `01_历史归档_版本总册与索引.md`（§7 篇目索引已更新）；`01_附录/` 子目录移除，目录内只保留 01–07 七个 `.md`；项目内旧引用路径同步迁移，78 条相对 Markdown 链接校验 0 失效。

## v3.3.1 人工测试 BUG-15/16/17 修复记录（2026-12-24，历史基线）

- **授权与范围**：用户反馈“现在没法测试了”，明确授权立即修复刚登记的 3 个 BUG 并将版本向前推进一版（v3.3.0 → v3.3.1）；不动已验收的设置弹窗与竖屏布局，不改规则 / 数值 / 内容。
- **BUG-15（第一幕首领击杀后卡死，P1）**：`src/flow/battle.js` `runPostBattleStory` 两处 `playAfter(..., next)` 改为 `{ done: next }`（`a1_s6_post` 与 `a2_s4_post`）；`src/ui/v31-story.js` `playAfter` 兼容第 4 参直接传函数（包装为 `{ done: opts }`），防止其他调用点复发。击杀首幕后正常播放战后追加段并弹出幕间三选一奖励，领取/跳过后晋级第二幕地图。
- **BUG-16（0/3 能量仍显示满槽亮青，P2）**：`src/ui/render.js` `renderPiles` 按 `energy/maxEnergy` 写入 CSS 变量 `--e-fill`（0% / 33.3% / 100%）；`src/ui/theme-v33.css` 能量球亮青底色叠加按 `--e-fill` 的暗色液面渐变，并新增 `.energy#energyOrb.zero` 暗靛空槽覆盖（改背景 / box-shadow、压暗高光与数字），覆盖此前亮青 `!important` 规则。0/3 空槽、1/3 低亮、3/3 满槽可辨。
- **BUG-17（拖动卡牌飞出场外，P1）**：根因是 `#handArea` 固定屏幕底部成为卡牌包含块，`input.js` 却写入视口 `left/top`，多出约一个 `handArea.top`（1600×900 ≈504px）且未换算 `body.style.zoom`。重写 `src/ui/input.js` pointerdown/pointermove/pointerup/returnDraggedCard：按 `#handArea.getBoundingClientRect()` 换算局部坐标并除以 zoom；轻点选中 / 再点取消保持；`theme-v33.css` 增加 `.card.dragging` 屏蔽 hover 抬升与过渡、置顶 z-index 与抓取光标。
- **版本推进**：`package.json` 3.3.1（新增 `test:e2e:v331`、`npm test` 追加 `tests/v331-fixes.test.js`）；`v30-data.js` / `v30.js` / `v32-ui.js` / `v33-ui.js` 版本号升至 3.3.1 / `3.3.1-ui`；`sw.js` `CACHE_NAME='cb-shell-v3.3.1-b1'`（PRECACHE 157 不变）；同步 `tests/` 版本与缓存断言、`scripts/release-check.ps1` 版本断言（未运行该脚本）。
- **新增回归**：`tests/v331-fixes.test.js` 5 条白盒（playAfter 兼容与调用点、能量球 `--e-fill`/`.zero`、拖拽局部坐标与 zoom 契约、版本缓存一致）；`tests/e2e-v331.js` 16 条真实无头 Chrome CDP（首幕首领击杀 → 战后剧情 → 幕间三选一 → 晋级第二幕；能量 3/3、0/3、1/3；1600×900 与 UI 缩放 1.15 真实鼠标拖拽跟手 / 不飞出视口 / 非法落点回弹 / 拖到敌人出牌 / 轻点选中取消）。
- **定向验证（全绿）**：`npm test` **288/288**；`e2e-v331` **16/16**；`ui-v32-audit` **237/237**；`e2e-v24` **37/37**；`e2e-v31-ui` **110/110**；`e2e-fast` **7/7**；`font-floor.js --check` 通过；`node --check` 通过。
- **证据与同步**：修复后截图归档 `文档/方案与评测/人工测试截图/BUG-15_修复后_首领击杀弹出幕间奖励.png`、`BUG-16_修复后_0能量空槽.png` / `_特写.png`（含 3/3 对照）、`BUG-17_修复后_拖拽跟手.png`；`烬誓之旅/game` 同步本轮 9 个改动文件并校验运行时文件 SHA-256 一致（未动 `save-data`）；未重建 exe / 未重打 PWA zip / 未跑全量 release-check / 全量 E2E / 数值模拟（按迭代期省积分约定留到版本末期）。

## v3.3.0 迭代期记录（2026-12-23，未发版）

- **范围**：战斗界面重设计（方案A 月夜花窗 + 方案C 暖金余烬 / 祭坛元素融合；新底图 `assets/bg_hall_v33.jpg`；顶部信息带 / 右上图标组 / 意图纹章 / 对称立体牌堆 / 能量球 / 符文结束回合 / 精修卡框）；设置弹窗四标签重设计（1180×760 固定、遮罩模糊、鎏金双层框与角花、四页签线宽图标、主题三缩略图、分段 / 光晕开关 / 滑块、辅助双列、高级维护调试卡、固定底栏与右上角 ×/返回）。
- **改动文件**：新增 `src/ui/theme-v33.css`、`src/ui/v33-ui.js`、`assets/bg_hall_v33.jpg`；`index.html` 接入两份新资源；`sw.js` PRECACHE 154 → 157 并切缓存名；`package.json` / `v30.js` / `v30-data.js` / `v32-ui.js` 版本号升 3.3.0；`tests/` 同步版本号断言与 v31-ui 控件数容差。
- **定向验证（迭代期）**：`npm test` 283/283；`test:e2e:fast` 7/7；`e2e-v24` 37/37、`e2e-v26` 43/43、`e2e-v30` 105/105、`e2e-v31-ui` 110/110、`e2e-v31-en` 39/39；`ui-v32-audit` **237/237**；`font-floor.js --check` 与受影响 `node --check` 通过；1600×900 战斗与设置四标签截图零 JS 异常，竖屏 500×900 保留既有布局并回归检查。
- **留到版本末期 / 里程碑**：重建 exe + 两阶段冒烟、前端哈希比对、打 PWA zip、`release-check.ps1` 全量 6/6、全量 E2E / 历史专项 / 视觉矩阵 / 全量预览重拍、README / RELEASE / BALANCE / 03 集中整理与 GitHub 推送。

## v3.3.0 战斗界面精修补充记录（2026-12-24，未发版）

- **原因与范围**：第一版战斗实机与定稿差距大（用户反馈“像只改了背景”），本轮推倒重做战斗屏布局与手牌卡框样式，严格对齐 `概念图/战斗界面_定稿_A融合C_2048x1152.png`；不删减功能与 ID、不改规则/数值/流程、不动已验收的设置弹窗四页签样式与竖屏布局。
- **主要改动**：`theme-v33.css` 战斗区样式全量精修（全屏出血背景、左右面板+顶中双行横幅+右上系统组、玩家单处余烬护盾条、尖拱意图气泡、金色 VS 标题、`#v31Tip` 左上小卡停靠与弹窗打开自动隐藏、手牌尖拱镂空框/关键词色/弧线排布/选中青辉与多敌暖金目标适配、背景 CSS URL 修正为 `../../assets/bg_hall_v33.jpg` 消除 `src/ui/assets` 404）；`render.js`（卡内 DOM、扇形几何、VS 调用）+ 纯构造器下沉至 `v33-ui.js`（`V33UI.CARD_FRAME_SVG / cardEmblemFor / renderVsTitle / buildRunHudHTML`），`render.js` 回到 **121,588 B ≤ 122,880 B**；`index.html` **121,699 B**（补充 `i-claw`/`i-drop` symbol）；`sw.js` `CACHE_NAME` 升 `cb-shell-v3.3.0-b3`（PRECACHE 157 不变）。
- **定向验证（全绿）**：`npm test` **283/283**、`ui-v32-audit` **237/237**、`e2e-v24` **37/37**、`e2e-v22` **32/32**、`e2e-v31-ui` **110/110**、`e2e-v31-fixes` **15/15**、`e2e-fast` **7/7**、`e2e-codex-art` **18/18**、`font-floor.js --check`（`theme-v33.css` 0 违规）与 `node --check` 通过。
- **预览与桌面副本**：`预览图/v3.3预览图/01_战斗界面_1600x900.png` 与 `06_战斗界面_1366x768.png` 已更新；`烬誓之旅/game` 同步 159 个前端文件（SHA-256 159/159 一致，未动 `save-data`），WebView2 壳直接加载该目录，现有 exe 下次启动即生效（exe 二进制未重编）。
- **仍留版本末期**：重建 exe 二进制 + 两阶段冒烟、PWA zip 重打（及 `tests/pwa-v21.js` 中 `cb-shell-v3.3.0` 缓存名断言同步）、全量 `release-check` 与全量 E2E、`使用说明.txt` 版本与哈希刷新、`03_全面测试报告` 与发布文档集中整理、GitHub 推送。

## v3.3.0 精细度打磨补充记录（当时内部代号 v3.3.1，后正式定为 v3.3.1；2026-12-24，未发版）

- **授权与范围**：用户反馈上轮实机战斗屏“还可以”，主动授权工程体积上限扩大 50% 并要求进一步还原概念图与打磨精细度；仍属 v3.3.0 独立视觉升级，不改规则 / 数值 / 流程，不动已验收的设置弹窗四页签与竖屏 `body.portrait` 布局。
- **工程体积预算统一上调 50%**：`tests/v30-rules.test.js`（`render.js` 120→180 KB、`index.html` 184,320→276,480 B、通用脚本断言 150→225 KB）、`scripts/release-check.ps1`（index 红线 →276,480）、`tests/comprehensive.test.js` 及 `v24/v25/v26/v27/v31-story` 的 index 上限同步 →276,480 B；单文件专项 caps 保持不变。
- **卡框与手牌几何**：`src/ui/v33-ui.js` 的 `V33UI.CARD_FRAME_SVG` 重绘为更精致的镂空尖拱卡框（外轮廓 / 内窗 / class 契约不变，新增深色外描边、金色双线内倒角、尖拱窗顶垂饰与菱形坠、肩部卷草、横栏双线 + 菱形、两侧竖轨菱形珠、底坠与多颗铆钉；`v33-ui.js` **35,177 B**）；`render.js` `placeDesktop` 手牌扇形改为 `centerX 0.495`、卡宽系数 `0.58/(1+0.80(k-1))`、步进 1.0 卡宽、最大旋转 3.6°（1600 宽 4 张基本平铺不叠字，1366 宽仅约 5px 叠边；`render.js` **121,619 B**）。
- **`theme-v33.css` 精细度块（插在设置弹窗段之前，仅 `body.v24-battle:not(.portrait)` 作用域）**：舞台背景提饱和 + 暖金中心光 / 左青蓝 / 右紫红轮廓光 / 顶部月光 + 底部暗角；`.panel` 顶光 + `::after` 改四角鎏金包角；顶中横幅行间金线、金币 / 进阶胶囊、空药水槽虚线菱形、牌组金菱形；VS 标题 44px / mid 30px / 金线 620px；意图纹章 118px、圆环 66px、数字 42px 底 25px、四角包角；能量球 118px（1366 档 108px）；结束回合 222×68 + 四角包角 + 铆钉 + 菱形底饰；牌堆多层立体 + 内嵌金角与角点；右上按钮顶部高光；手牌卡名 23px（1366 档 20.5px）、效果 16px（1366 档 15px）、底部关键词胶囊居中、右下 26px 圆形纹章徽章；选牌时 `#game:has(#handArea .card.selected)` 压暗背景与其他未选牌。修复 `≤1499px` 媒体档把 `height:26.6%` 误写到 `.desc-in` 导致 1366/1280 效果文字只剩一行的问题（现 1366 可完整显示 4 行）。
- **定向验证（2026-12-24 实测全绿）**：`npm test` **283/283**；`ui-v32-audit` **237/237**（7 视口 0 失败）；`e2e-fast` **7/7**；`e2e-v24` **37/37**；`e2e-v31-ui` **110/110**；`font-floor.js --check` 通过（`theme-v33.css` 0 违规）；1600×900 与 1366×768 实拍零 JS 异常；竖屏 500×900 布局未变。`font-floor` 中 `theme-v33.css` 1 处为既有计数非新增违规。
- **预览与桌面副本**：`预览图/v3.3预览图/01_战斗界面_1600x900.png`、`06_战斗界面_1366x768.png` 已更新（02–05 设置图不动）；`sw.js` `CACHE_NAME` 升 `cb-shell-v3.3.0-b4`（PRECACHE 157 不变，`tests/pwa-v21.js` 的 `cb-shell-v3.3.0` 子串断言仍满足）；`烬誓之旅/game` 同步 `index.html` / `manifest.webmanifest` / `src/` / `assets/` 共 **159 个文件 SHA-256 一致（0 不一致）**，未触碰 `save-data`；未重建 exe / 未重打 PWA zip（按迭代期省积分约定留到版本末期）。

## 历史发布结果（v3.2.1，2026-12-23）

- `scripts/release-check.ps1` 全量 **6/6 exit 0**，`OK：v3.2.1 自检通过。`（约 88 s；含 `qa-regression.test.js` 语法检查）。
- `npm test` **283/283**（16 套，含 `tests/qa-regression.test.js` **10 条**：QA-R1～R10，R8 Q4、R9 Q2 存档全字段深比较、R10 Q10 四结局 + 无昼之王三阶段阈值）；`e2e-fast` 7/7；`comprehensive` **79/79**；全量 `e2e` **345/345**；`e2e-v21` 49/49。
- 专项：`v2` 20、`v21` 49、`a11y` 16、`pwa` 10、`touch` **6/6 clean**、`v22` 32、`v23` **40/40**（统计空态改为动态未出战角色，去除日期依赖）、`v24` 37、`v25` 32、`v26` 43、`v27` 44、`v30` **102/102**、`v31` **68/68**、`v31-ui` **110/110**、`v31-pace` 36、`v31-enemy` 20、`v31-en` 39、`v31-fixes` 15、`v31-narrator` 15、`ui-v32-audit` **237/237**、`visual-v21` **24/24 clean**；`font-floor.js --check` 与受影响 `node --check` 通过。
- 平衡模拟：规则 / 数值 / 内容未改，沿用默认三策略 **72,000 局**基线（`--ember=on` / `--blessing=hp` 各 24,000 对照），指纹 `sha256:a5f2109e96933043`（未重跑），见 `BALANCE.md`。
- 预览（2026-12-23 全量重拍 89 张，因 Q4 界面有改动）：`../预览图/v3.2预览图/01_核心界面/` **16 张**、`02_主题同步/` **12 张**（errors=0）、`03_剧情与系统/` **38 张** all clean、`04_英文通读/` **20 张** all clean、`05_单机设置/` **3 张**（errors=0）；历史预览不重拍（归档在 `../发布物/历史预览图_v2.0-v2.7.zip`）。
- 桌面：`烬誓之旅.exe` **68,096 B**，v3.2.1 重建，SHA-256 `c87ded252b6ee79e8542b1ef187a705078f30c62391aa0fe49f5f59b0c57b484`；临时整包副本（不含 `save-data`）两阶段冒烟均 exit 0：phase1 `PASS|combined`（`phase1c:PASS|play=played errs=0`）、phase2 `PASS|save=true prompt=true resumed=true battle=true map=false settingsLang=zh errors=`。`game` ↔ `烬誓之旅/game` **131/131** SHA-256 一致；正式 `save-data` 未删除、未写入；`desktop/使用说明.txt` ↔ `烬誓之旅/使用说明.txt` 同步 v3.2.1。
- PWA：`发布物/烬誓之旅_PWA网页版_v3.2.1.zip` **35,559,185 B**、SHA-256 `39a4d111357d8a522ff2405807a45d8100a0f18ede228bcda9d40a6637e52a30`、**197 entries**（整目录 `game/`，含 `tests/qa-regression.test.js`；无 `api.js` / `save-data` / `node_modules` / `_e2e*` 临时文件）；旧 `v3.2.0.zip` 已移除，`发布物/` 仅保留最新 PWA 包与历史预览 zip。
- 开源与文档：根 `LICENSE`（MIT）、`LICENSE-ASSETS.md`（CC BY-NC-SA 4.0）、`README.md`、`.gitignore`、`.github/workflows/ci.yml`；01 v5.10 / 02 v12.6 / 03 v6.13（§13.6 收口）/ 04 验收清单（§0.2）/ 05 UI 规范 / 06 候选池 / 历史归档 `01` 总册 + `02`–`07` 六篇独立原文（仅追溯）/ README / RELEASE / BALANCE / 使用说明同步 3.2.1。提交并推送 GitHub `main` 后由 GitHub Actions 复核。
- 不做（用户确认）：**需要真实设备 / 第二台设备**（Android Chrome + iOS Safari 真机录屏、安全区 / 地址栏、低端真机与核显帧率）与**需要真人 / 外部资源**（5–10 人可用性小测、真实试玩问卷、英语母语审校）两类**不做，不加入此功能**，见 03 §11.3 / §12.3、04 §2.3 / §3.8。
- **历史：v3.2.0 最终发布结果（2026-12-22）**：`release-check` 6/6 `OK：v3.2.0 自检通过`；`npm test` 273/273；全量 `e2e` 344/344；`comprehensive` 78/78；exe SHA-256 `e0236e1c…`、`v3.2.0.zip` 198 entries；均已被上方 v3.2.1 发布物取代。

## v3.2 界面精修与布局修复（2026-12-22）

- **代码 / 资源**：`src/ui/tokens.css`（设计令牌 + `@font-face EmberOath Serif 700`）、`src/ui/components.css`（精修覆盖层，最后加载）、`src/ui/v32-ui.js`、字体子集 `src/ui/fonts/EmberOathSerif-700-subset.woff2`（189,360 B ≤ 200 KB）与构建工具 `tools/`；Q3–Q11 默认口径与 P1/P2 可落地项全部实装（奖励独立确认、商店 >50 金二次确认、只读牌组搜索 / 筛选 / 排序 / 详情、桌面商店三栏、首次流程压缩、五档 + 特殊视口、三主题、英文 20 张 all clean、图鉴搜索等）。
- **发布收口修复**：
  - `index.html` 删除字体 `<link rel="preload" ... crossorigin>` —— WebView2 `file://` 下报 `HTMLLinkElement` 资源 error；字体仍由 `tokens.css` `@font-face` 加载，后续勿恢复。
  - `components.css` 修复 44px 顶栏命中区下压叠：桌面 `#fxPresetBtn { top: calc(1.4vh + 4.5vh + 50px) }` 避开 `#battleLog`；竖屏 `.settings-btn / .exit-btn` 重排 `20% + 1.1vh + 50px / +102px`；桌面 ≥701px `.exit-btn { left: calc(50% + 17.2vh + 24px) }` 避开 A 组；`body.portrait .run-hud` 始终左右让位并 `flex-wrap: wrap`。`visual-v21` 24/24、`ui-v32-audit` 237/237。
- **预览**：`../预览图/v3.2预览图/01_核心界面/` 16 张、`../预览图/v3.2预览图/02_主题同步/` 12 张、`英文通读/` 20 张 all clean、`v3.2预览图/05_单机设置/` 3 张。
- **界面边界（非阻断）**：游戏内缩放 0.85 / 1 / 1.15（150% 以等效视口压测）；历史散落 z-index 未全部迁令牌。

## 迭代期 / 版本末期分工（省积分约定）

- **小版本迭代期只做**：相关代码 + 对应白盒单测 / 专项 E2E + `test:e2e:fast` + 受影响脚本 `node --check` + `index.html` 字节红线检查；改缓存资源同步 `sw.js`；更新 01–03 必要增量事实；有界面改动才重拍本版本预览。
- **留到版本末期 / 里程碑**：重建 exe + 两阶段冒烟 + 前端哈希比对；打 PWA zip；`release-check.ps1` 全量 6/6；数值模拟（规则 / 数值 / 内容改动时）；视觉矩阵 / 布局巡检；README / RELEASE / BALANCE / 03 集中整理；历史预览按需重拍。
- **判定**：改运行时代码 / 资源 → 做受影响测试，不重建安装包；只改文档 / 预览 → 不跑全量回归与重建；纯 UI / 表现 → 不跑数值模拟；版本末期 `release-check.ps1` 必须 6/6 通过。

## 发版步骤（版本末期 / 用户明确要求时执行）

1. 跑 `pwsh -NoProfile -ExecutionPolicy Bypass -File scripts\release-check.ps1`（6 步：语法检查（含 `ember.js` / `v30*` / `v31*` / `e2e-v31-narrator.js` / `qa-regression.test.js`）→ 单测 283 → fast 7 → 综合 79 / 旧专项 / v30 102 / v31 68 / v31ui 110 / v31pace 36 / v31enemy 20 / v31en 39 / v31fix 15 / v31narrator 15 / a11y 16 / PWA 10 / 触屏 6 → 全量 E2E 345 + v21 49 → 版本与文档核对）；发版另跑 `npx` 等价命令 `npm run test:visual:v21`（24 组）/ `test:preview:v21`（48 状态）。
2. 确认版本一致：`package.json` 3.2.1、`sw.js` `cb-shell-v3.2.1`（PRECACHE 129）、01 v5.10 / 02 v12.6 / 03 v6.13 / 04 验收清单、05 UI 规范、06 候选池、历史归档 `01` 总册 + `02`–`07` 六篇独立原文（仅追溯）、README / RELEASE / 使用说明；文档口径与代码一致（不加入联网功能）。
3. 预览图：`../预览图/v3.2预览图/05_单机设置/` 3 张 + `v3.2预览图/01_核心界面/` **16 张** + `v3.2预览图/02_主题同步/` **12 张** + `v3.2预览图/03_剧情与系统/` 38 张 + `v3.2预览图/04_英文通读/` 20 张（all clean）；历史预览归档在 `../发布物/历史预览图_v2.0-v2.7.zip`。
4. 重建桌面版：`pwsh -NoProfile -ExecutionPolicy Bypass -File ..\desktop\build.ps1`；把整个 `烬誓之旅/` 复制到临时目录（**不复制正式 `save-data`**）运行 `烬誓之旅.exe --smoke-test=<临时输出目录> --smoke-phase=1/2` 两阶段冒烟，并比对 `game/` 与 `烬誓之旅/game/` 前端 SHA-256（保留 `save-data/`，测后清理临时副本与测试目录）。
5. 打包 / 发布：打 tag 后推送；静态托管可上传 `game/`（纯单机，除 `tests/` 外全部静态文件，含 `tokens.css`、`components.css`、`v32-ui.js`、字体子集、`sw.js`；**无 `server/`、无 `api.js`**）；离线包整目录 `game/` 打包为 `../发布物/烬誓之旅_PWA网页版_v3.2.1.zip`（197 entries，35,559,185 B；`[System.IO.Compression.ZipFile]::CreateFromDirectory` 等价于 `Compress-Archive -Path game`，保留 `game/` 顶层目录）。

## CI

- GitHub Actions（根 `.github/workflows/ci.yml`）：Node 22 + 系统 Chrome，`working-directory: game`，依次跑 `npm test`（317）、`font-floor.js --check`、`test:e2e:comprehensive`（79）、全量 `test:e2e`（346）、全部历史专项（`v2`–`v31fix`、`v21:a11y`、`v21:pwa`、`v21:touch`）、`test:ui:v32`（`ui-v32-audit` 237，桌面口径已校准至 v3.4.1+/v3.5 现行基线、竖屏保留 v3.2 口径），以及 **v3.5 技能特效 5 个专项**（`test:e2e:skillfx` 13、`skillfx-b2` 14、`skillfx-b3` 30、`skillfx-b4` 83 项、`skillfx-visibility` 无特效防回归/超预算不吞；不带 `--shots` 不写预览图，约 +2.4 分钟）。2026-12-27 接入后 run **51993086079**（commit `b229336`）全步骤 success；技能特效专项由本地发版 `release-check` 与 Actions 双覆盖，视觉矩阵 / 布局巡检仍在本地执行。
- 其他流水线可复用同一组命令；本地等价命令即 `scripts/release-check.ps1`。

## 收尾边界

- 纯静态、无构建、无外网请求：双击 `game/index.html` 可玩；`index.html` **122,949 字节 ≤184,320**（180 KB 红线，余 61,371 字节）；`assets/` 共 95 项（53 张 768×768 卡图、15 张剧情插画等）；全部美术与 v3.2 新增 CSS / 字体 / 脚本纳入 `sw.js` 预缓存（**PRECACHE 129** = 34 核 + 95 美术，已移除 `api.js`）。
- 本地存储键：`cb.save.v1` / `cb.save.slot2.v1` / `cb.save.slot3.v1` / 可购槽 4 `cb.save.slot4.v1` / `cb.save.active.v1` / `cb.save.backup.v1`、`cb.settings.v1`、`cb.records.v1`、`cb.daily.v1`、`cb.tutorial.v1`、`cb.ach.v1`（38 成就）、`cb.history.v1`、`cb.profile.v1`、`cb.trials.v1`、`cb.story.v1`、`cb.story.act3.v1`、`cb.story.v31.v1`、`cb.ember.v1`、`cb.tips.v1`。
- **纯单机（不加入联网功能）**：云端战绩开关、战绩自动上传、在线排行榜、云存档上传 / 下载、云端每日挑战、账号体系、联网埋点与任何 `fetch` / Cloud API **均不加入**；`src/api.js` 与 `server/` 已整体删除，旧存档 `cloudEnabled / cloudNickname` 自动忽略；不需要 Tomcat / MySQL；保留本地能力与本地部署 PWA 首次加载 / 更新（`sw.js` `cb-shell-v3.2.1`，PRECACHE 129）。
- Windows 单机版：`烬誓之旅/烬誓之旅.exe`（WebView2 独立窗口，存档在 `烬誓之旅/save-data`），最终 v3.2.1 重建 **68,096 B** / SHA-256 `c87ded252b6ee79e8542b1ef187a705078f30c62391aa0fe49f5f59b0c57b484`，两阶段冒烟 PASS；`烬誓之旅/game` 与 `game` 前端 **131/131** SHA-256 一致。
- 已知非阻断项：繁体中文词条包可选未启用；试炼 2 个占位不可进入；Narrator 走查已知限制（见 03 §0.10）；游戏内缩放 0.85 / 1 / 1.15；历史散落 z-index 未全部迁令牌（原 debug `addGold` 空引用已在 v3.2.1 BUG-11 修复）。**不做（用户确认）**：真实试玩问卷样本、英语母语审校、真实手机 / 平板与低端真机帧率（需要真人 / 外部资源或真实设备 / 第二台设备）；Tomcat + MySQL 联调随联网功能不加入。
- 人工验收结论见 `../文档/现行文档/03_全面测试报告_卡牌战斗.md` §13.6（v3.2.1 收口；§12 为 v3.2.0 历史）与 §1–§2；验收清单见 `04_验收清单_卡牌战斗.md` §0.1 / §0.2（§3.8 为 v3.2.0 历史）。
- 预览与文档：预览见上；文档现行 01 v5.10 / 02 v12.6 / 03 v6.13 / 04 验收清单 / 05 UI 规范 / 06 候选池；`方案与评测/` 仅目录说明（预留 v3.3 更新方案）；历史归档为 `历史归档/01_历史归档_版本总册与索引.md`（总册索引）与 `历史归档/02_历史归档_v3.0版本更新方案.md`、`03_历史归档_UI优化方案_诊断与设计.md`、`04_历史归档_UI优化方案_验收与落地.md`、`05_历史归档_试玩评测_诊断与评分.md`、`06_历史归档_试玩评测_规划与建议.md`、`07_历史归档_v3.2.0_QA测试报告.md`（原 v3.0 方案 / UI 方案 / 试玩评测 + v3.2.0 QA 报告，仅作追溯，索引见 01 §7）；`BALANCE.md` 为 72,000 局基线。
- 开源发布：根 `LICENSE`（MIT）与 `LICENSE-ASSETS.md`（美术 / 截图 CC BY-NC-SA 4.0）已就绪；仓库已推送至 GitHub 开源，不盈利、不上架平台；v3.2.1 提交推送后由 CI 复核。
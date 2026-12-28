# 烬誓之旅 · 回合制卡牌战斗（v3.5 · 技能特效升级）

暗黑哥特·鎏金绘本风单人肉鸽卡牌游戏，纯 HTML/CSS/JS，无框架、无构建、无外网请求。双击 `index.html` 即玩；HTTP(S) 下可安装为 PWA 离线游玩。

**Windows 单机版**：`../烬誓之旅/烬誓之旅.exe`（C# WinForms + WebView2 独立窗口，存档在 `../烬誓之旅/save-data`；2026-12-27 按 v3.5 源码重建，**68,608 B**，SHA-256 `8fb73a863eb6c407d7a1bab7a8eacca9a387e9d5633574e6ff9be2cc35c32c9e`，两阶段冒烟 PASS，加载的 `烬誓之旅/game` 前端副本已同步 v3.5、172/172 SHA-256 一致）；**PWA 离线包**：`../发布物/烬誓之旅_PWA网页版_v3.5.zip`（**39,741,968 B / 256 entries**，无 `api.js`；旧 v3.2.1.zip 已移除）。

> **当前状态（2026-12-28：v3.5 全量发版 + 开始界面第三档现行增量；`package.json` 3.5 / `cb-shell-v3.5` / PRECACHE 173）**
>
> - **2026-12-28 开始界面第三档现行增量（迭代期，尚未重建 exe / 重打 zip）**：`src/ui/title-altar.css`（29,352 B）+ `src/ui/title-altar.js`（4,125 B，48 粒余烬 Canvas）+ `assets/knight_title.webp`（171,266 B）已接入，`sw.js` PRECACHE 170 → 173；标题暖光 + 金线菱形 `.title-ornament`、4 张竖版职业徽章角色卡与 1.045× 选中金边、3×2 难度格图标 / 锁定 / 底部 2px 熔火选中边、`.title-save-panel` + 青绿续档、`#titleStart` 4s 扫光与 hover 上浮；`npm test` 317/317、`node tests/e2e-title-altar.js` 41/41。规范见 `../文档/方案与评测/界面优化和修改方式.md` 第三章与 `../文档/现行文档/05_UI设计规范与样式基线_卡牌战斗.md` §0.7，明细见 `../文档/方案与评测/开始界面第三档_标题与按钮调整记录_v3.5.md`；实拍在 `../预览图/v3.5预览图/开始界面/` 顶层 15 张。
> - **技能特效当前进度**：按「黑曜熔铸 · 体积流体」重写 `src/ui/fx-skills.js` 对标余烬飞弹（`fx-ember-missile.js` 标杆本体 25,619 B 零改动）。已拍板通过：样板 4 张（誓火长枪、破釜沉舟、黑曜壁垒、焚心咒印）+ 批次 A 22 张 + 批次 B 14 张（合计 40 张经 `fx-skills.js` 重制的新牌已拍板）。**批次 C 12 张**（buff 7：猩红契约～燃魂；hex 4：厄运印记/余烬回响/灼痕刻印/潮下低语；ritual 1：灰烬献祭）已实装并三轮自审精修、完成 12 张主预览与四联分镜实拍，**已于 2026-12-27 经小新确认「可以」拍板通过**（至此 4 样板 + A 22 + B 14 + C 12 共 52 张 `fx-skills.js` 新特效 + 余烬飞弹 1 张全部拍板）。现在 **53/53 张技能牌 100% 专属特效覆盖**（8 族映射 `slash 18 / drain 5 / aoe 2 / lance 1 / ward 13 / buff 7 / hex 5 / ritual 1` 共 52 张互不重叠，余烬飞弹由独立文件接管 1 张）。另已修复「技能放出去但没特效」问题：入口不再因超预算/跳结算拒绝，`fx.js` 的 `fireballSegmentAllowed` 去掉超预算拦截，运行时 `skillLiveAllowed` 仅在玩家主动点跳过 `V24.skipResolve()` 时收束当前牌（下一张牌自动恢复正常完整播放）。旧贴纸废图 52 张已压缩归档至 `../发布物/历史预览图_v3.4-v3.5旧版.zip`。
> - **版本与预算**：版本号全链路保持 `3.5` / `cb-shell-v3.5`（PRECACHE 173）；`battle.js` 当前 **116,689 B**（预算 116,736 B 内，仅做无特效派发补丁，数值逻辑未改）；`fx.js` **39,729 B**（≤ 51,200 B）；`index.html` **131,868 B**（≤ 276,480 B）；`rules.js` **157,823 B**（≤ 159,744 B）；`render.js` **126,916 B**（≤ 184,320 B）；`v33-ui.js` 36,106 B；`theme-v33.css` 170,056 B；`fx-ember-missile.js` 25,619 B（标杆零改动）；`fx-skills.js` 预算 **532,480 B（520 KB）**，当前 **515,142 B**（`e2e-skill-fx.js` / `-b2.js` / `-b3.js` / `-b4.js` 四处断言 `520*1024` 同步），`SkillFX.versionTag = 'v3.5-remaster-bC'`。
> - **验证**：`npm test` **317/317**、`test:e2e:skillfx` **13/13**（`--shots` 30/30）、`test:e2e:skillfx-b2` **14/14**（`--shots` 19/19）、`test:e2e:skillfx-b3` **30/30**（`--shots` 44/44）、`test:e2e:skillfx-b4` **83/83**（`--shots` 同 83/83）、`test:e2e:skillfx-visibility` **34/34**（真实时钟无特效防回归）、`test:e2e:v341` **21/21**、`e2e-skill-fx-pilot` **16/16**（常规不覆盖预览）、`test:e2e:fast` **7/7**。说明与实拍索引见 `../文档/方案与评测/技能特效修改文档_v3.5.md`（§5.9 / §5.10），技能特效预览 100 张（根层 48 + 分镜 52；`样板原图/` 16 张已于 2026-12-28 清理），开始界面第三档 15 张在 `../预览图/v3.5预览图/开始界面/`。2026-12-27 全量发版已完成：重建 exe（68,608 B）+ 两阶段冒烟 PASS、重打 PWA zip v3.5、桌面副本 172/172 SHA-256 一致、`release-check` **6/6**（`npm test` **317/317**、全量 `e2e.js` **346/346**、`e2e-v21` 49/49）、`npm run sim` 72,000 局（指纹 `sha256:3a1450cc03d131e1`）、视觉矩阵 24/24、布局 48/48、116 张预览全量重拍、GitHub Actions 最新 run `51994028678`（`77002b7`）全绿（详见 `RELEASE.md`「v3.5 发布结果」）。
>
> ---
> **以下为 v3.4.1 及更早记录**
>
> **当前状态（2026-12-24 **v3.4.1 · 人工测试 BUG-20～28 统一修复 + BUG-29/30 补丁**，`package.json` 3.4.1 / `cb-shell-v3.4.1-b3` / PRECACHE 157；exe 与 PWA zip 迭代期不重建）**
>
> - **v3.4.1 补丁 2（2026-12-24，BUG-30）**：`theme-v30.css` 给 `.map-node.avail::after` 补 `top:auto; right:auto; height:auto`，清掉同节点 `.v30-side-row::after` 的 `top:-7px; right:-6px` 级联，修复第三幕分岔路可前往节点被“可前往”标签拉成黑色竖框遮住的问题；`sw.js` 缓存名升 `cb-shell-v3.4.1-b3`；`tests/v341-fixes.test.js` 新增 V341-12；`npm test` **314/314**、`e2e-v341` 16/16、`e2e-fast` 7/7。
> - **v3.4.1 补丁（2026-12-24，BUG-29）**：`theme-v33.css` 给 `#runHud.run-hud::before` 补 `transform:none !important`，清掉 `theme.css` 遗留的 `rotate(45deg)`，修复战斗顶部 HUD 分隔线被旋转成斜线甩到月亮窗背景的问题；`sw.js` 缓存名升 `cb-shell-v3.4.1-b2`；`tests/v341-fixes.test.js` 新增 V341-11；`npm test` **313/313**、`e2e-v341` 16/16、`e2e-fast` 7/7。
> - **v3.4.1 修复（2026-12-24，人工测试 BUG-20～28 一次修完）**：
>   1. **交互/卡面（BUG-20/21/22）**：`v24.js` 顶栏点击委托改 `closest` 命中按钮内部 span/图标；`battle.js` 非战斗 `cardPreview` 改用 `RULES.cardDamage` 基础预览；`.deck-card` 描述区专用高度 + `v32-tight` 桌面通用两级紧缩，牌组/抽牌堆长描述 0 裁切。
>   2. **规则/主题/文案（BUG-23/24/27）**：`makeEnemyUnit` 保留缩放后的 `phase2Cfg`，余烬祭司半血狂怒 +2 力量；「余烬黄昏·炽金」按 TC-SET-04 默认解锁；满血奖励/幽泉/药水/篝火/薇拉支线/无名者统一“生命已满”文案并补英文词条。
>   3. **结算/版本/键位（BUG-25/26/28）**：败北结算新增「返回主界面」次按钮，主按钮直接开新局；标题右下角与更多抽屉显示 `v3.4.1`；`V33UI.updateKeyCount` 随 `syncUI` 即时刷新键位折叠标题。
> - **验证（2026-12-24 全绿）**：`npm test` **312/312**（新增 `tests/v341-fixes.test.js` 10 条）、`e2e-v341` **16/16**、`e2e-fast` **7/7**。修复后截图归档于 `文档/方案与评测/人工测试截图/BUG-2x_修复后_*.png`。`烬誓之旅/game` 运行时前端已同步，现有 exe 下次启动即生效（未重建 exe / 未重打 PWA zip，按迭代期约定留到版本末期）。
> - **v3.4.0 修复（2026-12-24，历史基线，人工测试 BUG-01～13 一次修完）**：
>   1. **剧情插画（BUG-01）**：`ui/v31-story.js` 新增 `BEAT_ART` 覆盖 19 个节拍，`play()/playBanquet()/playAfter()` 三入口统一传 `art`，复用既有 `assets/story/*.webp`，不再黑底。
>   2. **界面与交互（BUG-02/03/05/06/07/08/11）**：矮屏右上按钮收紧避开敌方面板；单敌意图牌左移 132px 不压立绘；卡牌描述隐藏原生滚动条；字号缩放 100/110/120% 覆盖设置与战斗核心文本；公告弹窗响应式放大（2560 下 1400×799）；药水按钮可点击并显示悬停说明；多敌战斗可直接点击怪物立绘切换目标。
>   3. **规则与平衡（BUG-09/10/12/13）**：骑士 88 HP + 开局护甲 1 + 胜利回复 1（按 200 局模拟调平）；法师 84 HP + 开场灼烧 2 + 灼烧 +1、灰烬风暴 4×2、噬魂 drain 0.4；敌方灼烧/灼痕改为**每个敌人行动前逐敌结算**，致死跳过行动；双敌随从模板 `hp×0.25 / atk×0.6`、召唤 `once`、**每幕最多 1 场多敌**、多敌入场 +4 护甲 +1 抽牌，单怪数值不动。
> - **验证（2026-12-24 全绿）**：`npm test` **298/298**（新增 `tests/v34-fixes.test.js` 10 条）、`e2e-fast` **7/7**、`e2e-v331` **16/16**、`e2e-v2` **20/20**、`e2e-v31-enemy` **20/20**、`e2e-v31-ui` **110/110**、`e2e-v26` **43/43**；小样本模拟 200 局四角色 58.0% / 52.0% / 21.0% / 29.0%。修复后截图归档于 `文档/方案与评测/人工测试截图/BUG-01/06/07_修复后_*.png`。`烬誓之旅/game` 运行时前端已同步，现有 exe 下次启动即生效（未重建 exe / 未重打 PWA zip，按迭代期约定留到版本末期）。
> - **v3.3.1 修复（2026-12-24，历史基线）**：BUG-15 首幕首领击杀后卡死（`playAfter` 回调参数修正）、BUG-16 0/3 能量显示空槽（`--e-fill` 液面 + `.energy#energyOrb.zero`）、BUG-17 拖拽卡牌飞出屏幕（`#handArea` 局部坐标 + zoom 换算 + `.card.dragging`）。
> - **v3.3.0 视觉升级（2026-12-24，历史基线）**：独立视觉升级，战斗屏对照定稿概念图 `战斗界面_定稿_A融合C_2048x1152.png` 重做（全屏 `bg_hall_v33.jpg`、月光玫瑰窗祭坛、磨砂金属血条与意图纹章、尖拱手牌卡框、玻璃能量球、立体牌堆与符文结束回合），设置弹窗四页签重设计（1180×760、遮罩模糊、鎏金双层框、主题缩略图、光晕开关/分段/滑块）；随后精细度打磨并统一工程体积预算 +50%。现行界面规范见 `../文档/方案与评测/界面优化和修改方式.md`（v3.3 过程原文见历史归档 `09`）。
> - **版本与体积**：对外 v3.4.1；`index.html` 126,146 B ≤ 276,480 B（270 KB 红线）、`render.js` 122,054 B ≤ 184,320 B（180 KB 红线）、`theme-v33.css` 167,429 B、`v33-ui.js` 37,321 B、单脚本 ≤ 225 KB（230,400 B）；`rules.js` 157,807 B ≤ 159,744 B（156 KB 红线）、`battle.js` 109,525 B ≤ 112,640 B；`V30.VERSION='3.4.1'`、`V30_DATA.VERSION='3.4.1'`、`V32.version='3.4.1-ui'`、`V33UI.VERSION='3.4.1'`、`sw.js` `CACHE_NAME='cb-shell-v3.4.1-b3'`；3.2.0 公告中英文案未变（公告已读判重仍按 3.2.0，不重复弹窗）。
> - **v3.2.1 QA 补丁 + 版本末期收口（2026-12-23，历史基线）**：修复 v3.2.0 QA 报告 BUG-01～11 + Q1–Q10 拍板落地，其中 Q4 将 A/B 数值组按钮与 Tab 切组从正式 HUD 剥离；`release-check.ps1` **6/6 exit 0**；`npm test` **283/283**；全量 `e2e` **345/345**、`e2e-v21` 49/49；`e2e-fast` 7；`comprehensive` **79/79**；`ui-v32-audit` **237/237**；`visual-v21` **24/24 clean**；exe / PWA zip 重建并两阶段冒烟 PASS；`game` ↔ `烬誓之旅/game` 前端 **131/131 SHA-256 一致**；规则 / 数值 / 流程未改，沿用 72,000 局基线 `sha256:a5f2109e96933043`。
> - **v3.2.0 发布收口（2026-12-22，历史时点）**：`release-check.ps1` 6/6 `OK：v3.2.0 自检通过`；`npm test` 273/273；全量 `e2e` 344；`comprehensive` 78；`ui-v32-audit` 237/237；`visual-v21` 24/24；exe 旧哈希 `e0236e1c…` 与 `v3.2.0.zip`（198 entries）已被 v3.2.1 取代。
> - **内容**：4 角色（烬誓骑士 88 HP：开局护甲 +1 / 胜利回复 +1；灰烬法师 84 HP：开场灼烧 2、灼烧 +1；骸骨使徒 63 HP；灰烬行者 70 HP）；53 卡（旧 37 + v3.0 16，统一 768×768 WebP）；19 敌（含被借口的永夜女皇·薇尔 `veil_bound` 与三阶段无昼之王）；16 遗物（12 普通 + 4 首领）；7 药水；38 成就；5 试炼 + 2 占位；3 幕 × 7 层 17 节点；4 支线 / 4 结局；图鉴 8 页签（剧情 19 条）；收藏馆 18 项；存档槽 3 + 可购第 4 槽；进阶 0–5；本地每日挑战。
> - **v3.2 界面精修**：`tokens.css` 设计令牌 + `EmberOath Serif 700` 子集（189,360 B ≤ 200 KB）+ `components.css` 最后加载精修层 + `v32-ui.js`；Q3 `maximum-scale=5`、Q4 奖励独立开关 + 商店 >50 金二次确认、Q5 牌组只读搜索 / 筛选 / 排序 / 详情、Q6 桌面商店三栏、Q7 教程 4→2 与首次流程压缩（原文保留）、Q8 五档 + 特殊视口、Q9 三主题令牌、Q10 英文 2 行卡名 / 14px 效果、Q11 地图「查看牌组」；P1/P2 图鉴搜索、设置行高 44 / 标签 14px、试炼 / 统计 14px、剧情竖屏 16px、竖屏长卡两级紧缩、拖拽取消 160ms 回弹、静态对比度 / 动效 / 无障碍审计。
> - **布局修复（发布收口）**：`components.css` 重排 44px 顶栏按钮与竖屏 HUD——桌面 `#fxPresetBtn` 下移避开 `#battleLog`；竖屏 `.settings-btn / .exit-btn` 重排；桌面 `.exit-btn` 右移 24px；`body.portrait .run-hud` 始终左右让位并换行；`visual-v21` 24/24 clean。
> - **WebView2 修复**：`index.html` 已删除字体 `<link rel="preload" ... crossorigin>`（WebView2 `file://` 下报 `HTMLLinkElement` 资源 error）；字体仍由 `tokens.css` `@font-face` 加载，勿恢复。
> - **v3.2.1 版本末期收口（2026-12-23，最终验收）**：`release-check.ps1` **6/6 exit 0**（`OK：v3.2.1 自检通过`）；`npm test` **283/283**（`qa-regression` 10 条，补 QA-R9 Q2 存档全字段深比较、QA-R10 Q10 四结局 + 无昼之王三阶段阈值）；全量 `e2e` **345/345**、`e2e-v21` 49/49；`e2e-fast` 7；`comprehensive` **79/79**；`v2` 20、`v22` 32、`v23` **40**（修复日期依赖）、`v24` 37、`v25` 32、`v26` 43、`v27` 44、`v30` 102、`v31` 68、`v31-ui` 110、`v31-pace` 36、`v31-enemy` 20、`v31-en` 39、`v31-fixes` 15、`v21-a11y` 16、`v31-narrator` 15、`pwa` 10、`touch` 6/6 clean；`ui-v32-audit` **237/237**；`visual-v21` **24/24 clean**；预览 `v3.2预览图` 89 张全部重拍；exe / PWA zip 重建并两阶段冒烟 PASS（phase1 `PASS|combined`；phase2 `save=true prompt=true resumed=true battle=true map=false settingsLang=zh`）；`game` ↔ `烬誓之旅/game` 前端 **131/131 SHA-256 一致**；旧 v3.2.0 zip 已移除；规则 / 数值 / 流程未改，沿用 72,000 局基线 `sha256:a5f2109e96933043`。
> - **v3.2.0 发布收口（2026-12-22，历史时点）**：`release-check.ps1` 6/6 `OK：v3.2.0 自检通过`；`npm test` 273/273；全量 `e2e` 344；`comprehensive` 78；`ui-v32-audit` 237/237；`visual-v21` 24/24；exe 旧哈希 `e0236e1c…` 与 `v3.2.0.zip`（198 entries）已被 v3.2.1 取代。
> - **预览（v3.4.1 战斗界面重制 + v3.4 设置 / 英文通读）**：`../预览图/v3.4.1预览图/` 存放 v3.4.1 战斗界面重制实拍 10 张（`node tests/e2e-battle-altar.js` 默认输出，说明见 `../文档/方案与评测/界面优化和修改方式.md`）；`../预览图/v3.4预览图/` 保留现行设置弹窗四标签 4 张 + `04_英文通读/` 20 张共 24 张（其中 `01`、`06` 两张旧战斗图已归档至 `../发布物/历史预览图_v3.4-v3.5旧版.zip`）。v3.2 / v3.3 旧预览已整体归档到 `../发布物/历史预览图_v3.2-v3.3.zip`，不再散落于 `预览图/`。
> - **纯单机（不加入联网功能）**：云端战绩 / 在线排行榜 / 云存档 / 云端每日挑战 / 账号 / 联网埋点 / `fetch` / Cloud API 全部不加入；`src/api.js` 与 `server/` 已删除，不部署服务器、不做 Tomcat + MySQL 联调；保留本地数据与本地部署的「在线 PWA 首次加载 / 更新」。
> - **不做（用户确认）**：需要真实设备 / 第二台设备（Android Chrome + iOS Safari 真机录屏、安全区 / 地址栏、低端真机与核显帧率）与需要真人 / 外部资源（5–10 人可用性小测、真实试玩问卷、英语母语审校）两类明确**不做，不加入此功能**。同类标记见文档 01 §0.5、02 §0.4、03 §11.3 / §12.3、04 §2.3 / §3.8。

## 快速开始

```powershell
# 网页版直接玩（相对仓库根目录）
start .\game\index.html

# Windows 单机版（已按最终源码重建）
start .\烬誓之旅\烬誓之旅.exe

# 重建 exe（C# WinForms + WebView2，输出到 ..\烬誓之旅\；保留已有 save-data）
pwsh -NoProfile -ExecutionPolicy Bypass -File .\desktop\build.ps1

# 白盒单测（20 个测试文件 317 条）
cd game; npm test

# 快速冒烟 + v3.0/v3.1 专项 + v3.2 审计
npm run test:e2e:fast; npm run test:e2e:v30; npm run test:e2e:v31; npm run test:e2e:v31ui; npm run test:e2e:v31pace; npm run test:e2e:v31enemy; npm run test:e2e:v31en; npm run test:e2e:v31fix; npm run test:e2e:v31narrator
npm run test:ui:v32

# v3.5 技能特效专项（均不带 --shots 时只跑契约、不写预览图）
npm run test:e2e:skillfx; npm run test:e2e:skillfx-b2; npm run test:e2e:skillfx-b3; npm run test:e2e:skillfx-b4; npm run test:e2e:skillfx-visibility

# 全量无头浏览器 E2E（346 条）
npm run test:e2e

# 预览：v3.2 界面精修 16 张 / 三主题 12 张
npm run test:preview:v32
# 历史基线预览（规则与流程未改，不随 v3.2 重拍）
npm run test:preview:v30; npm run test:preview:v31en

# 数值平衡模拟（默认三策略 72,000 局）
node tests/sim.js

# 发版自检（6 步）
$env:CHROME_PATH='C:\Program Files\Google\Chrome\Application\chrome.exe'; pwsh -NoProfile -ExecutionPolicy Bypass -File scripts\release-check.ps1

# 字号下限检查（不允许 <12px）
node scripts/font-floor.js --check

# 本地静态服务（默认 8090，用于真实 Chrome PWA 安装 / 离线验收）
node tests/serve-game.js 8090
```

## 功能概览

| 模块 | 内容 |
|---|---|
| 界面视觉 | 暗黑哥特·鎏金绘本风：设计令牌、四态按钮与焦点圈、半透明黑曜石面板与金属描边、WebP 卡图与稀有度边框、古卷石板地图、多敌两排舞台、三主题 / 三预设 / 字号 100·110·120% / 高对比 / 色盲双编码 / 9 键位重绑；全站字号 ≥12px；标题两层与设置四页签；图鉴两栏、统计全屏、试炼一屏 5 关 |
| 核心战斗 | 3 能量、抽 5、护甲 / 力量 / 虚弱 / 易伤 / 荆棘 / 灼烧 / 吸血 / 蓄力 / 消耗；多敌 2–5 槽位与目标切换、守护 / 连携 / 召唤；破甲 / 破誓 / 猎卫 / 换位 / 范围加成、灼痕 / 引爆 / 余烬护盾 / 碎盾；意图数值与详情、阶段条、微教学；敌方 2× 快进 / 出牌合并 / 结算跳过 / 日志非模态 |
| 角色 | 4 名：烬誓骑士 88 HP（开局护甲 +1 / 胜利回复 +1）、灰烬法师 84 HP（开场灼烧 2、灼烧 +1）、骸骨使徒 63 HP（吸血荆棘流）、灰烬行者 70 HP（24 张牌，开局 4 余烬护盾，首次击败第一幕首领解锁） |
| 卡牌 | 53 张（旧 37 + v3.0 16；旧卡 2 张微调其余冻结），统一 768×768 WebP 纯插画；每局首战固定策展三选一 `poying / tieyi / yuhuo`；可升级、可删牌 |
| 敌人 | **19 名**（旧 12 + v3.0 6 + v3.1 `veil_bound`「被借口的永夜女皇·薇尔」124 HP 精英）；旧 12 含灰潮溺者 / 誓翼哨兵 / 焚名书吏 / 逆潮祭司 / 誓影 / 无昼之王三阶段；#18 池敌 trait 与墓誓祭司 / 血月女祭司变体；第一幕现行幽铠守卫 80 / 狂乱骨犬 60 / 莫尔葛 168，薇尔移第二幕 |
| 三幕流程 | 第一幕·余烬回廊 → 幕间休整 20% → 第二幕·永夜王庭 → 幕间「归潮」→ 第三幕·烬海彼岸；每幕 7 层 17 节点 DAG；打穿无昼之王并完成终局抉择通关；4 支线 + 4 结局（隐藏「彼岸无王」需 `sideDone>=4` 且序章记住约定） |
| 局内系统 | 三选一奖励；7 药水 3 格（首幕保底）；16 遗物（12 普通 + 4 首领，第三幕优先无昼残冕）；第三幕 5 事件；金币 [35,60,70]；商店卡 20/35/55、遗物 55、删牌 25；篝火 25% / 锻造 +8%；第 3 层精英前破甲 / 破誓保底 |
| 余烬残忆与祝福 | `src/core/ember.js`（`cb.ember.v1`）：结算余烬（层 ×2 + 精英 ×3 + 首领 ×5 + 通关 20）；兑换每角色起始备选牌 30 / 启程药水 25 / 余烬残页 15（`iseran / vera / morn`，集齐 3 张解锁图鉴短篇 4 段）；额外存档槽 35 / 第 6 牌背 20；连续 2 局首幕第 3 层前失败可选祝福（HP +10% 或开局药水），祝福局不计成就 / 记录 |
| 难度与每日 | 进阶 0–5（A0 无修正 → A5 HP +12% / 攻 +1 / 篝火 ×0.75），上限 5；每日挑战 `dailyRotation`（A0–A2、三角色轮换、词缀 5 取 3），独立 `cb.daily.v1` |
| 长线记录 | 38 成就 4 分组（11/9/7/11，隐藏 3）；图鉴 8 页签（卡 53 / 遗物 16 / 药水 7 / 敌 19 / 关键词 5 / 角色 4 / 收藏 18 条 / 剧情与结局 19 条）；收藏 18 项（6 牌背 / 6 徽章 / 3 称号 / 3 头像框）；试炼 5 关 + 2 占位；历史 20 局、统计筛选与热力；分享码 `CB1.<seed36>.<k-p-b><asc>` |
| 剧情与引导 | 第一幕 S0–S8、第二幕 6 节拍、第三幕重排 + 视角层；幕间 / 登陆 / 钟楼 / 营火旁白；文本速度 normal / fast / instant 与已读快进；2 步引导 + 6 条微教学；图鉴剧情 19 条（含余烬残页短篇） |
| 存档 | 槽 1 `cb.save.v1` / 槽 2 `cb.save.slot2.v1` / 槽 3 `cb.save.slot3.v1` / 可购槽 4 `cb.save.slot4.v1`；`cb.save.active.v1`、`cb.save.backup.v1`；其余键 `cb.records.v1`、`cb.settings.v1`、`cb.daily.v1`、`cb.tutorial.v1`、`cb.ach.v1`、`cb.history.v1`、`cb.profile.v1`、`cb.trials.v1`、`cb.story.v1`、`cb.story.act3.v1`、`cb.story.v31.v1`、`cb.ember.v1`、`cb.tips.v1`；支持 JSON 导入导出 |
| 音画与 PWA | WebAudio 实时合成 29 个音效方法、分层 BGM 与二 / 三阶段变体、5 场景音景；`manifest.webmanifest` + `sw.js`（`cb-shell-v3.5`，PRECACHE **170**，包含 `tokens.css / components.css / theme-v33.css / battle-skill-fx.css / v33-ui.js / fx-ember-missile.js / fx-skills.js / 字体子集 / bg_hall_v33.jpg`，已移除 `api.js`）；粗指针 44px 与键盘 / 读屏；37 张 AI 重绘美术；v3.5 技能特效 53/53 专属覆盖 |
| 纯单机（不加入联网功能） | **不加入**云端战绩、战绩自动上传、在线排行榜、云存档上传 / 下载、云端每日挑战、账号或埋点；`src/api.js` 与 `server/` 后端骨架已删除，无任何 `fetch` / 联网接口；全部记录、存档与每日挑战只保存在本机；在线 PWA 仅用于本地部署后的首次加载与更新 |
| 启动参数 | `?daily=1` 直接每日挑战；`?seed=1` 打开自定义种子弹层（`?skipNotice=1` 跳过公告，测试用） |

## 目录结构

```text
game/
├─ index.html             界面壳 + 主脚本装配（131,300 B ≤276,480 红线 270 KB）
├─ manifest.webmanifest + sw.js   PWA 清单与离线 Service Worker（cb-shell-v3.5，PRECACHE 170）
├─ src/core/rules.js      规则与数值唯一来源（157,823 B ≤159,744 B）
├─ src/core/v30-data.js   v3.0 数据表；VERSION='3.5'
├─ src/core/ember.js      v3.1 余烬残忆 / 祝福 / 额外槽位与牌背（window.EmberRules）
├─ src/core/save.js       存档与设置持久化（4 槽上限 / 默认 3 槽 / 主用 / 备份 / 导入导出）
├─ src/flow/meta.js       标题 / 设置 / 图鉴 / 成就 / 历史 / 统计 / 槽位 / 种子 / 收藏试炼 / 引导 / 余烬 / 语言重绘（纯单机）
├─ src/flow/battle.js     战斗 / 结算 / 奖励 / 牌堆 / 退出 / 多敌 / 每日 / 余烬 / 精英保底 / 剧情钩子（116,689 B ≤116,736 B）
├─ src/audio/audio.js     音效、BGM 分层与阶段变体、5 场景音景
├─ src/ui/                render / fx / fx-ember-missile / fx-skills（v3.5 特效）/ i18n / input / v24～v27 / v30 / v30-story / v31-story / v32-ui / v33-ui / tokens.css / components.css / theme*.css（含 theme-v33.css）/ battle-altar.css / battle-hud.css / battle-cards.css / battle-skill-fx.css
├─ assets/                背景、4 角色立绘、19 敌立绘（含三阶段）、53 张 768×768 WebP 卡图、icon-192/512.png、特效图集
├─ assets/story/          幕间 3 张 + 第三幕 / 支线 / 结局 12 张插画
├─ tests/                 白盒 20 个 *.test.js 共 317 条（含 qa-regression 10 / v331-fixes 5 / v34-fixes 10 / v341-fixes 12 / v35-avatar-crop 3）
│                         + e2e.js(346) + e2e-fast(7) + e2e-v341(21) + comprehensive(79) + v2(20) / v21(49) / a11y(17) / pwa(10) / touch(6)
│                         + v22(32) / v23(40) / v24(37) / v25(32) / v26(43) / v27(44) / v30(105) / v31(68) / v31-ui(110) / ui-v32-audit(237)
│                         + v31-pace(36) / v31-enemy(20) / v31-en(39) / v31-fixes(15) / v31-narrator(15)
│                         + v3.5 特效专项：skillfx(13/30 shots) / skillfx-b2(14/19) / skillfx-b3(30/44) / skillfx-b4(83/83) / skillfx-visibility(34) / pilot(16/20)
│                         + serve-game / visual-v21 / preview-* / sim.js / BALANCE.md
├─ tools/                 build-font-subset.mjs + font_subset.py（标题衬线子集构建）
├─ scripts/               release-check.ps1 · font-floor.js · gen-v30-assets.py · make-storyboard.py
├─ BALANCE.md             72,000 局默认三策略基线（2026-12-27 重跑，指纹 sha256:3a1450cc03d131e1，顶部有 v3.5 现行说明）
└─ RELEASE.md             发布与收尾清单（v3.5 全量发版结果置顶，以下为历史记录）
```

加载顺序：`tokens.css → theme.css → theme-v21.css → … → theme-v30.css → components.css → theme-v33.css → battle-altar.css → battle-hud.css → battle-cards.css → battle-skill-fx.css → v30-data.js → rules.js → ember.js → save.js → audio.js → render.js → fx.js → fx-ember-missile.js → fx-skills.js → i18n.js → input.js → flow/meta.js → flow/battle.js → ui/v24.js → v25.js → v26.js → v27.js → v30-story.js → v31-story.js → v30.js → v32-ui.js → v33-ui.js → 内联主脚本`（全部经典引用；`file://` 直开时字体子集加载需浏览器允许本地文件访问，HTTP/PWA 不受影响）。

## 文档

- 游戏总览与设定：`../文档/现行文档/01_游戏视频分析报告_卡牌战斗界面.md`（v5.15，§0.7 为 v3.5 现行事实增量，§0.6 为 v3.3–v3.4.1 规则与界面增量）
- 开发规范与交接：`../文档/现行文档/02_Agent开发提示词_卡牌战斗界面.md`（v12.12，§0.6 为 v3.5 现行交接）
- 测试报告 · 验收：`../文档/现行文档/03_全面测试报告_卡牌战斗.md`（v6.20，§15.7 为 v3.5 全量发版现行最新）与 `../文档/现行文档/04_验收清单_卡牌战斗.md`（§0.5 为 v3.5 全量发版验收，§0.4 为 v3.5 技能特效与文档验收，§0.2 / §3.8 为历史收口）
- 现行 UI 规范与候选池：`../文档/现行文档/05_UI设计规范与样式基线_卡牌战斗.md`、`../文档/现行文档/06_后续版本候选池_卡牌战斗.md`（候选未承诺）
- 方案与评测（现行 5 份）：`../文档/方案与评测/界面优化和修改方式.md`（现行界面唯一规范）、`../文档/方案与评测/技能特效修改文档_v3.5.md`（v3.5 特效总纲，样板/A/B/C 全部拍板）、`../文档/方案与评测/技能特效制作踩坑与BUG复盘_v3.5.md`、`../文档/方案与评测/人工测试与缺陷闭环.md`（人工测试与 BUG-01～31 唯一主文档），另有 `概念图/`（8 张 2048×1152 概念图）与 `人工测试截图/` 素材子目录
- 历史归档：`../文档/历史归档/` 顶层共 13 个 `.md`——`01_历史归档_版本总册与索引.md`（总册索引，只用于追溯；§7 为篇目索引）与 `02`–`07`（v3.0 方案、UI 优化方案、试玩评测、v3.2.0 QA 报告）、`08`（旧贴纸版特效过程）、`09`–`11`（界面/战斗/余烬飞弹合并前原文）、`12`–`13`（人工测试用例/BUG 合并前原文）
- 仓库根说明：`../README.md` · 许可：`../LICENSE`（MIT）与 `../LICENSE-ASSETS.md`（美术 / 截图 CC BY-NC-SA 4.0）
- 发布清单：`RELEASE.md` · 数值平衡：`BALANCE.md` · 单机去联网清理：不加入联网功能（`src/api.js` 与 `server/` 已移除）
- CI：仓库根 `../.github/workflows/ci.yml`（本地 `game/.github/` 为未入库旧副本，不生效）

## 许可与开源说明

- 本项目开源到 GitHub，**不盈利、不上架任何游戏平台、不加联网追踪**；纯单机设计，不加入云端战绩、排行榜、云存档或联网接口，仅保留本地部署的 PWA 首次加载 / 更新。
- 代码采用 **MIT**；`assets/` 美术与 `../预览图/` 现行截图、`../发布物/历史预览图_*.zip` 内历史截图采用 **CC BY-NC-SA 4.0**（非商业、署名、相同方式共享）。v3.0 新增 37 张由 Seedream 5.0 Flash 生成并人工整理；更早素材来源未逐项记录，非商业学习使用，如有异议可通过 Issue 联系替换；音频为 WebAudio 实时合成，无第三方音频文件。

## 版本范围与已知边界

- **v3.5 现行范围**：主体为 v3.2.0 三幕终章（含 v3.1 续修、单机去联网清理与 v3.2 界面精修），叠加 v3.3.0 视觉升级、v3.4.x 界面/平衡修复与 BUG-20～31 修复，以及 v3.5 技能特效 53/53 全覆盖（4 样板 + 批次 A/B/C + 余烬飞弹标杆）；不包含第四幕、进阶 6–10（`ASCENSION_MAX=5`）或任何后续版本规划。
- Windows 单机版：`../烬誓之旅/烬誓之旅.exe` 基于 C# WinForms + WebView2 原生窗口壳，源码 `../desktop/`；2026-12-27 按 v3.5 源码重建为 68,608 B 并两阶段冒烟 PASS；数据写入 `烬誓之旅/save-data`，首次运行需已装 Microsoft Edge WebView2 Runtime；F11 全屏；以 `file://` 加载打包前端副本，不注册 Service Worker、不连接网络。
- **不做（用户确认）**：需要真实设备 / 第二台设备（Android Chrome + iOS Safari 全流程录屏、真实手机安全区 / 地址栏收放、低端真机与核显帧率）与需要真人 / 外部资源（5–10 人可用性小测、真实试玩问卷、英语母语审校）**不做，不加入此功能**。Windows Narrator 全量走查已完成；GitHub Actions 远端 CI 可用（已接入 v3.5 技能特效 5 条专项，最新 run `51994028678` 全绿）；Tomcat + MySQL 联调随联网功能**不加入**。
- 已知非阻断：debug `addGold` 在全新地图 `S=null` 的既有 `renderRunHud` 空引用（正常游玩不触发）；Narrator 走查已知限制（战斗内 Tab 沿用目标 / 预设切换、无键盘确认出牌、部分按钮缺上下文名等，详见 03 §0.10）；繁中词条包为可选规格未启用；试炼 2 个占位不可进入；游戏内缩放 0.85 / 1 / 1.15；历史散落 z-index 未全部迁令牌。
- 英文双轨：v3.0+ 数据带 `*En` 字段直出完整英文句 key；旧界面由 `src/ui/i18n.js` 兜底；新增界面文本必须同步补英文并跑 `npm run test:e2e:v31en` 与 `npm run test:preview:v31en`。
- 清空进度：浏览器控制台执行 `localStorage.clear()` 后刷新（桌面版可删除 `烬誓之旅/save-data` 后重启，删除前请确认）。

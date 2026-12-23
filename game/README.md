# 烬誓之旅 · 回合制卡牌战斗（v3.2.1 · 第三幕·烬海彼岸）

暗黑哥特·鎏金绘本风单人肉鸽卡牌游戏，纯 HTML/CSS/JS，无框架、无构建、无外网请求。双击 `index.html` 即玩；HTTP(S) 下可安装为 PWA 离线游玩。

**Windows 单机版**：`../烬誓之旅/烬誓之旅.exe`（C# WinForms + WebView2 独立窗口，存档在 `../烬誓之旅/save-data`，68,096 B，v3.2.1 重建，SHA-256 `c87ded252b6ee79e8542b1ef187a705078f30c62391aa0fe49f5f59b0c57b484`）；**PWA 离线包**：`../发布物/烬誓之旅_PWA网页版_v3.2.1.zip`（35,559,185 B，SHA-256 `39a4d111357d8a522ff2405807a45d8100a0f18ede228bcda9d40a6637e52a30`，197 entries）。

> **当前状态（2026-12-23 **v3.2.1 QA 补丁 + 版本末期收口**，`package.json` 3.2.1 / `cb-shell-v3.2.1` / PRECACHE 129；exe 与 PWA zip 已于 2026-12-23 按 v3.2.1 重建，可人工测试）**
>
> - **版本与体积**：对外 v3.2.1（修复 v3.2.0 QA 报告 BUG-01～11 + Q1–Q10 拍板落地，其中 Q4 将 A/B 数值组按钮与 Tab 切组从正式 HUD 剥离；见 `../文档/历史归档/01_附录/00_历史附录合订本_卡牌战斗.md` 附录 D 与 `../文档/现行文档/03_全面测试报告_卡牌战斗.md` §13）；`index.html` **122,949 B ≤ 184,320 B（180 KB 红线，余 61,371）**；`rules.js` 153,369 B ≤ 153,600 B（余 231）；`V30.VERSION='3.2.1'`、`V30_DATA.VERSION='3.2.1'`、`V32.version='3.2.1-ui'`；3.2.0 公告中英文案未变（公告已读判重仍按 3.2.0，不重复弹窗）。
> - **内容**：4 角色（烬誓骑士 78 HP / 灰烬法师 80 HP / 骸骨使徒 63 HP / 灰烬行者 70 HP）；53 卡（旧 37 + v3.0 16，统一 768×768 WebP）；19 敌（含被借口的永夜女皇·薇尔 `veil_bound` 与三阶段无昼之王）；16 遗物（12 普通 + 4 首领）；7 药水；38 成就；5 试炼 + 2 占位；3 幕 × 7 层 17 节点；4 支线 / 4 结局；图鉴 8 页签（剧情 19 条）；收藏馆 18 项；存档槽 3 + 可购第 4 槽；进阶 0–5；本地每日挑战。
> - **v3.2 界面精修**：`tokens.css` 设计令牌 + `EmberOath Serif 700` 子集（189,360 B ≤ 200 KB）+ `components.css` 最后加载精修层 + `v32-ui.js`；Q3 `maximum-scale=5`、Q4 奖励独立开关 + 商店 >50 金二次确认、Q5 牌组只读搜索 / 筛选 / 排序 / 详情、Q6 桌面商店三栏、Q7 教程 4→2 与首次流程压缩（原文保留）、Q8 五档 + 特殊视口、Q9 三主题令牌、Q10 英文 2 行卡名 / 14px 效果、Q11 地图「查看牌组」；P1/P2 图鉴搜索、设置行高 44 / 标签 14px、试炼 / 统计 14px、剧情竖屏 16px、竖屏长卡两级紧缩、拖拽取消 160ms 回弹、静态对比度 / 动效 / 无障碍审计。
> - **布局修复（发布收口）**：`components.css` 重排 44px 顶栏按钮与竖屏 HUD——桌面 `#fxPresetBtn` 下移避开 `#battleLog`；竖屏 `.settings-btn / .exit-btn` 重排；桌面 `.exit-btn` 右移 24px；`body.portrait .run-hud` 始终左右让位并换行；`visual-v21` 24/24 clean。
> - **WebView2 修复**：`index.html` 已删除字体 `<link rel="preload" ... crossorigin>`（WebView2 `file://` 下报 `HTMLLinkElement` 资源 error）；字体仍由 `tokens.css` `@font-face` 加载，勿恢复。
> - **v3.2.1 版本末期收口（2026-12-23，最终验收）**：`release-check.ps1` **6/6 exit 0**（`OK：v3.2.1 自检通过`）；`npm test` **283/283**（`qa-regression` 10 条，补 QA-R9 Q2 存档全字段深比较、QA-R10 Q10 四结局 + 无昼之王三阶段阈值）；全量 `e2e` **345/345**、`e2e-v21` 49/49；`e2e-fast` 7；`comprehensive` **79/79**；`v2` 20、`v22` 32、`v23` **40**（修复日期依赖）、`v24` 37、`v25` 32、`v26` 43、`v27` 44、`v30` 102、`v31` 68、`v31-ui` 110、`v31-pace` 36、`v31-enemy` 20、`v31-en` 39、`v31-fixes` 15、`v21-a11y` 16、`v31-narrator` 15、`pwa` 10、`touch` 6/6 clean；`ui-v32-audit` **237/237**；`visual-v21` **24/24 clean**；预览 `v3.2预览图` 89 张全部重拍；exe / PWA zip 重建并两阶段冒烟 PASS（phase1 `PASS|combined`；phase2 `save=true prompt=true resumed=true battle=true map=false settingsLang=zh`）；`game` ↔ `烬誓之旅/game` 前端 **131/131 SHA-256 一致**；旧 v3.2.0 zip 已移除；规则 / 数值 / 流程未改，沿用 72,000 局基线 `sha256:a5f2109e96933043`。
> - **v3.2.0 发布收口（2026-12-22，历史时点）**：`release-check.ps1` 6/6 `OK：v3.2.0 自检通过`；`npm test` 273/273；全量 `e2e` 344；`comprehensive` 78；`ui-v32-audit` 237/237；`visual-v21` 24/24；exe 旧哈希 `e0236e1c…` 与 `v3.2.0.zip`（198 entries）已被 v3.2.1 取代。
> - **预览**：`../预览图/v3.2预览图/01_核心界面/` 16 张、`../预览图/v3.2预览图/02_主题同步/` 12 张、`../预览图/v3.2预览图/04_英文通读/` 20 张 all clean、`../预览图/v3.2预览图/05_单机设置/` 3 张。旧版历史预览不重拍，归档在 `../发布物/历史预览图_v2.0-v2.7.zip`。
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

# 白盒单测（14 套 273 条）
cd game; npm test

# 快速冒烟 + v3.0/v3.1 专项 + v3.2 审计
npm run test:e2e:fast; npm run test:e2e:v30; npm run test:e2e:v31; npm run test:e2e:v31ui; npm run test:e2e:v31pace; npm run test:e2e:v31enemy; npm run test:e2e:v31en; npm run test:e2e:v31fix; npm run test:e2e:v31narrator
npm run test:ui:v32

# 全量无头浏览器 E2E（344 条）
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
| 角色 | 4 名：烬誓骑士 78 HP、灰烬法师 80 HP（灼烧流）、骸骨使徒 63 HP（吸血荆棘流）、灰烬行者 70 HP（24 张牌，开局 4 余烬护盾，首次击败第一幕首领解锁） |
| 卡牌 | 53 张（旧 37 + v3.0 16；旧卡 2 张微调其余冻结），统一 768×768 WebP 纯插画；每局首战固定策展三选一 `poying / tieyi / yuhuo`；可升级、可删牌 |
| 敌人 | **19 名**（旧 12 + v3.0 6 + v3.1 `veil_bound`「被借口的永夜女皇·薇尔」124 HP 精英）；旧 12 含灰潮溺者 / 誓翼哨兵 / 焚名书吏 / 逆潮祭司 / 誓影 / 无昼之王三阶段；#18 池敌 trait 与墓誓祭司 / 血月女祭司变体；第一幕现行幽铠守卫 80 / 狂乱骨犬 60 / 莫尔葛 168，薇尔移第二幕 |
| 三幕流程 | 第一幕·余烬回廊 → 幕间休整 20% → 第二幕·永夜王庭 → 幕间「归潮」→ 第三幕·烬海彼岸；每幕 7 层 17 节点 DAG；打穿无昼之王并完成终局抉择通关；4 支线 + 4 结局（隐藏「彼岸无王」需 `sideDone>=4` 且序章记住约定） |
| 局内系统 | 三选一奖励；7 药水 3 格（首幕保底）；16 遗物（12 普通 + 4 首领，第三幕优先无昼残冕）；第三幕 5 事件；金币 [35,60,70]；商店卡 20/35/55、遗物 55、删牌 25；篝火 25% / 锻造 +8%；第 3 层精英前破甲 / 破誓保底 |
| 余烬残忆与祝福 | `src/core/ember.js`（`cb.ember.v1`）：结算余烬（层 ×2 + 精英 ×3 + 首领 ×5 + 通关 20）；兑换每角色起始备选牌 30 / 启程药水 25 / 余烬残页 15（`iseran / vera / morn`，集齐 3 张解锁图鉴短篇 4 段）；额外存档槽 35 / 第 6 牌背 20；连续 2 局首幕第 3 层前失败可选祝福（HP +10% 或开局药水），祝福局不计成就 / 记录 |
| 难度与每日 | 进阶 0–5（A0 无修正 → A5 HP +12% / 攻 +1 / 篝火 ×0.75），上限 5；每日挑战 `dailyRotation`（A0–A2、三角色轮换、词缀 5 取 3），独立 `cb.daily.v1` |
| 长线记录 | 38 成就 4 分组（11/9/7/11，隐藏 3）；图鉴 8 页签（卡 53 / 遗物 16 / 药水 7 / 敌 19 / 关键词 5 / 角色 4 / 收藏 18 条 / 剧情与结局 19 条）；收藏 18 项（6 牌背 / 6 徽章 / 3 称号 / 3 头像框）；试炼 5 关 + 2 占位；历史 20 局、统计筛选与热力；分享码 `CB1.<seed36>.<k-p-b><asc>` |
| 剧情与引导 | 第一幕 S0–S8、第二幕 6 节拍、第三幕重排 + 视角层；幕间 / 登陆 / 钟楼 / 营火旁白；文本速度 normal / fast / instant 与已读快进；2 步引导 + 6 条微教学；图鉴剧情 19 条（含余烬残页短篇） |
| 存档 | 槽 1 `cb.save.v1` / 槽 2 `cb.save.slot2.v1` / 槽 3 `cb.save.slot3.v1` / 可购槽 4 `cb.save.slot4.v1`；`cb.save.active.v1`、`cb.save.backup.v1`；其余键 `cb.records.v1`、`cb.settings.v1`、`cb.daily.v1`、`cb.tutorial.v1`、`cb.ach.v1`、`cb.history.v1`、`cb.profile.v1`、`cb.trials.v1`、`cb.story.v1`、`cb.story.act3.v1`、`cb.story.v31.v1`、`cb.ember.v1`、`cb.tips.v1`；支持 JSON 导入导出 |
| 音画与 PWA | WebAudio 实时合成 29 个音效方法、分层 BGM 与二 / 三阶段变体、5 场景音景；`manifest.webmanifest` + `sw.js`（`cb-shell-v3.2.1`，PRECACHE **129** = 34 核心壳 + 95 美术，包含 `tokens.css / components.css / 字体子集 / v32-ui.js`，已移除 `api.js`）；粗指针 44px 与键盘 / 读屏；37 张 AI 重绘美术 |
| 纯单机（不加入联网功能） | **不加入**云端战绩、战绩自动上传、在线排行榜、云存档上传 / 下载、云端每日挑战、账号或埋点；`src/api.js` 与 `server/` 后端骨架已删除，无任何 `fetch` / 联网接口；全部记录、存档与每日挑战只保存在本机；在线 PWA 仅用于本地部署后的首次加载与更新 |
| 启动参数 | `?daily=1` 直接每日挑战；`?seed=1` 打开自定义种子弹层（`?skipNotice=1` 跳过公告，测试用） |

## 目录结构

```text
game/
├─ index.html             界面壳 + 主脚本装配（122,949 B ≤184,320 红线 180 KB，余 61,371）
├─ manifest.webmanifest + sw.js   PWA 清单与离线 Service Worker（cb-shell-v3.2.1，PRECACHE 129）
├─ src/core/rules.js      规则与数值唯一来源（153,369 B ≤153,600 B）
├─ src/core/v30-data.js   v3.0 数据表；VERSION='3.2.1'
├─ src/core/ember.js      v3.1 余烬残忆 / 祝福 / 额外槽位与牌背（window.EmberRules）
├─ src/core/save.js       存档与设置持久化（4 槽上限 / 默认 3 槽 / 主用 / 备份 / 导入导出）
├─ src/flow/meta.js       标题 / 设置 / 图鉴 / 成就 / 历史 / 统计 / 槽位 / 种子 / 收藏试炼 / 引导 / 余烬 / 语言重绘（纯单机）
├─ src/flow/battle.js     战斗 / 结算 / 奖励 / 牌堆 / 退出 / 多敌 / 每日 / 余烬 / 精英保底 / 剧情钩子
├─ src/audio/audio.js     音效、BGM 分层与阶段变体、5 场景音景
├─ src/ui/                render / fx / i18n / input / v24～v27 / v30 / v30-story / v31-story / v32-ui / tokens.css / components.css / fonts / theme*.css
├─ assets/                背景、4 角色立绘、19 敌立绘（含三阶段）、53 张 768×768 WebP 卡图、icon-192/512.png
├─ assets/story/          幕间 3 张 + 第三幕 / 支线 / 结局 12 张插画
├─ tests/                 白盒 283（16 套，含 qa-regression 10）+ e2e.js(345) + e2e-fast(7) + comprehensive(79) + v2(20) / v21(49) / a11y(16) / pwa(10) / touch(6)
│                         + v22(32) / v23(40) / v24(37) / v25(32) / v26(43) / v27(44) / v30(102) / v31(68) / v31-ui(110) / ui-v32-audit(237)
│                         + v31-pace(36) / v31-enemy(20) / v31-en(39) / v31-fixes(15) / v31-narrator(15) + serve-game / visual-v21 / preview-* / sim.js / BALANCE.md
├─ tools/                 build-font-subset.mjs + font_subset.py（标题衬线子集构建）
├─ scripts/release-check.ps1 · font-floor.js · gen-v30-assets.py
├─ .github/workflows/ci.yml
├─ BALANCE.md             72,000 局默认三策略基线（指纹 sha256:a5f2109e96933043；规则未改沿用）
└─ RELEASE.md             发布与收尾清单（v3.2.1 最终）
```

加载顺序：`tokens.css → theme.css → theme-v21.css → … → theme-v27.css → theme-v30.css → components.css → v30-data.js → rules.js → ember.js → save.js → audio.js → render.js → fx.js → i18n.js → input.js → flow/meta.js → flow/battle.js → ui/v24.js → v25.js → v26.js → v27.js → v30-story.js → v31-story.js → v30.js → v32-ui.js → 内联主脚本`（全部经典引用；`file://` 直开时字体子集加载需浏览器允许本地文件访问，HTTP/PWA 不受影响）。

## 文档

- 游戏总览与设定：`../文档/现行文档/01_游戏视频分析报告_卡牌战斗界面.md`（v5.10，§0.5 为 v3.2.0 收口 + v3.2.1 QA 补丁）
- 开发规范与交接：`../文档/现行文档/02_Agent开发提示词_卡牌战斗界面.md`（v12.6，§0.4.1 为 v3.2.1 现行规范）
- 测试报告 · 验收：`../文档/现行文档/03_全面测试报告_卡牌战斗.md`（v6.13，§12 为 v3.2.0 发布收口，§13 为 v3.2.1 QA 缺陷修复与 §13.6 版本末期收口）与 `../文档/现行文档/04_验收清单_卡牌战斗.md`（§3.8 为 v3.2.0 发布收口，§0.1 / §0.2 为 v3.2.1 补丁与收口验收）
- 现行 UI 规范与候选池：`../文档/现行文档/05_UI设计规范与样式基线_卡牌战斗.md`、`../文档/现行文档/06_后续版本候选池_卡牌战斗.md`（候选未承诺）
- 方案与评测：`../文档/方案与评测/` 无现行方案（仅目录说明），预留后续 v3.3 更新方案
- 历史归档：`../文档/历史归档/01_历史归档_卡牌战斗.md`（总册索引，只用于追溯；§7 为附录合订本索引）与 `../文档/历史归档/01_附录/00_历史附录合订本_卡牌战斗.md`（6 篇合一：附录 A 原 v3.0 更新方案、B1–B2 原 UI 方案与 v3.2 落地取证、C1–C2 原 v3.0 试玩评测、D v3.2.0 QA 报告）
- 仓库根说明：`../README.md` · 许可：`../LICENSE`（MIT）与 `../LICENSE-ASSETS.md`（美术 / 截图 CC BY-NC-SA 4.0）
- 发布清单：`RELEASE.md` · 数值平衡：`BALANCE.md` · 单机去联网清理：不加入联网功能（`src/api.js` 与 `server/` 已移除）

## 许可与开源说明

- 本项目开源到 GitHub，**不盈利、不上架任何游戏平台、不加联网追踪**；纯单机设计，不加入云端战绩、排行榜、云存档或联网接口，仅保留本地部署的 PWA 首次加载 / 更新。
- 代码采用 **MIT**；`assets/` 美术与 `../预览图/v3.2预览图/03_剧情与系统/`、`../预览图/v3.2预览图/01_核心界面/`、`../预览图/v3.2预览图/02_主题同步/` 截图采用 **CC BY-NC-SA 4.0**（非商业、署名、相同方式共享）。v3.0 新增 37 张由 Seedream 5.0 Flash 生成并人工整理；更早素材来源未逐项记录，非商业学习使用，如有异议可通过 Issue 联系替换；音频为 WebAudio 实时合成，无第三方音频文件。

## 版本范围与已知边界

- v3.2.0 已包含三幕终章主体、v3.1 续修、单机去联网清理与 v3.2 界面精修；不包含第四幕、进阶 6–10（`ASCENSION_MAX=5`）或任何后续版本规划。
- Windows 单机版：`../烬誓之旅/烬誓之旅.exe` 基于 C# WinForms + WebView2 原生窗口壳，源码 `../desktop/`；数据写入 `烬誓之旅/save-data`，首次运行需已装 Microsoft Edge WebView2 Runtime；F11 全屏；以 `file://` 加载打包前端副本，不注册 Service Worker、不连接网络。
- **不做（用户确认）**：需要真实设备 / 第二台设备（Android Chrome + iOS Safari 全流程录屏、真实手机安全区 / 地址栏收放、低端真机与核显帧率）与需要真人 / 外部资源（5–10 人可用性小测、真实试玩问卷、英语母语审校）**不做，不加入此功能**。Windows Narrator 全量走查已完成；GitHub Actions 远端 CI 可用；Tomcat + MySQL 联调随联网功能**不加入**。
- 已知非阻断：debug `addGold` 在全新地图 `S=null` 的既有 `renderRunHud` 空引用（正常游玩不触发）；Narrator 走查已知限制（战斗内 Tab 沿用目标 / 预设切换、无键盘确认出牌、部分按钮缺上下文名等，详见 03 §0.10）；繁中词条包为可选规格未启用；试炼 2 个占位不可进入；游戏内缩放 0.85 / 1 / 1.15；历史散落 z-index 未全部迁令牌。
- 英文双轨：v3.0+ 数据带 `*En` 字段直出完整英文句 key；旧界面由 `src/ui/i18n.js` 兜底；新增界面文本必须同步补英文并跑 `npm run test:e2e:v31en` 与 `npm run test:preview:v31en`。
- 清空进度：浏览器控制台执行 `localStorage.clear()` 后刷新（桌面版可删除 `烬誓之旅/save-data` 后重启，删除前请确认）。
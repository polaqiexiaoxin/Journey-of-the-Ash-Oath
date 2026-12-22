# 烬誓之旅 · 回合制卡牌战斗（v3.0.0 完整版 · 第三幕·烬海彼岸）

暗黑哥特·鎏金绘本风单人肉鸽卡牌游戏，纯 HTML/CSS/JS，无框架、无构建、无外网请求。双击 `index.html` 即玩；HTTP(S) 下可安装为 PWA 离线游玩。

**Windows 单机版**：`../烬誓之旅/烬誓之旅.exe`（C# WinForms + WebView2 独立窗口，存档在 `../烬誓之旅/save-data`）；**PWA 离线包**：`../发布物/烬誓之旅_PWA网页版_v3.0.0.zip`。两者为上一里程碑打包（尚未包含 2026-12-22 单机去联网清理，按迭代省积分约定留待版本末期重建 / 重打）；**最新纯单机源码以 `game/` 为准**（已删除 `api.js` 与 `server/`）。

> **当前状态（2026-12-22，`package.json` 3.0.0 / `cb-shell-v3.0.0` / PRECACHE 129）**（v3.1 里程碑为 2026-12-21；v3.2 界面精修与单机去联网清理见下方新块）
>
> - **v3.0.0 主体**：第三幕·烬海彼岸 7 层 17 节点与三阶段最终首领「无昼之王·奥瑞克」（260 HP）；第四角色「灰烬行者」（70 HP / 24 张起始牌组 / 开局 4 层余烬护盾）；16 张新卡（共 53）、6 名新敌、4 件遗物（共 16 = 12 普通 + 4 首领）、3 瓶药水（共 7）、第三幕事件池 5 个、4 条支线、4 个结局（含隐藏「彼岸无王」）、剧情档案 `cb.story.act3.v1`、试炼 `trial_ash_trial`、图鉴第 8 页签「剧情与结局」。
> - **v3.1 续修**（按 `../文档/方案与评测/烬誓之旅_v3.0_试玩评测与优化方案.md` P0–P2，版本号保持 3.0.0）：第一幕难度调整与 6 档进阶阶梯；余烬残忆与守誓者的祝福；第一 / 二幕主线剧情 + 第三幕支线重排 + 视角层（`cb.story.v31.v1`）；卡池 / 首战策展 / 经济与掉落调整；意图数值与详情、首领阶段条、6 条首次遭遇微教学（`cb.tips.v1`）、4 步新手引导、全站字号 12px 下限；灰烬行者改为首次击败第一幕首领解锁；每日 A0–A2 + 三角色轮换；成就 38（隐藏 3）；37 张 AI 重绘美术（Seedream 5.0 Flash）；`index.html` 红线 180 KB（184,320 B）。
> - **界面与节奏（#16 / #17）**：标题两层（首屏可见文本 ≤55，更多抽屉 11 入口）+ 设置四页签 + 恢复默认；敌方 2× 快进 / 出牌合并 / 结算跳过 / Boss 横幅 ≤600ms / 结局 ≤1.2s；图鉴两栏、统计全屏页 + 图表放大、试炼一屏 5 关、日志非模态。
> - **敌人机制（#18）**：4 名池敌独有规则（熄灼 / 泣血 / 偷袭 / 噬魂）、墓誓祭司 5 步仪轨、血月女祭司「血月祭仪」变体、每幕小队组合；HUD `.chip.trait` 与意图双语说明（仍 5 个关键词）。
> - **英文通读（#19）**：全卡池 / 图鉴 / 战斗 / 敌人 / 剧情与结局补齐完整英文句 key；~~云同步移入高级页并标注「实验性 · 可选」~~（**2026-12-22 单机去联网清理已整体删除，不加入联网功能**，见下方新块）。
> - **精英保底 / 余烬残页 / 槽位牌背 / 窄屏气泡（#24）**：第 3 层精英前破甲 / 破誓保底 3 选项；余烬残页 3 张 + 图鉴短篇 4 段（第三幕剧情 19 条）；余烬可购第 4 存档槽（`cb.save.slot4.v1`，35）与第 6 款牌背（20）；≤520px 微教学气泡两行可滚动；粗指针竖屏 HUD 让位修复。
> - **Windows Narrator 全量走查（已完成）**：真实 Narrator + Chrome + UIA 逐屏走查，修复标题 / 剧情 / 奖励 / 选牌 / 设置的焦点圈闭、自动聚焦、触发元素回焦与可访问名；新增 `npm run test:e2e:v31narrator`（14 条，v3.2 奖励两次确认后为 15 条）并入 `release-check.ps1` 与 CI；`index.html` 里程碑 123,677 B（v3.2）/ 123,286 B（v3.1）；**单机收口后现 120,622 B ≤184,320（余 63,698）**。
> - **里程碑最终验证**：`release-check.ps1` 全量 **6/6 exit 0**；`npm test` **273/273**（14 套）；`e2e-fast` 7/7；全量 `e2e` **342/342**；`v30` 102、`v31` 68、`v31ui` 108、`v31pace` 36、`v31enemy` 20、`v31en` 39、`v31fix` 15、`v31narrator` 14 及全部旧版本专项通过；`preview-v30` 38 张 + `preview-v31en` 20 张 all clean；`tests/sim.js` 默认三策略 **72,000 局**新基线（另对照 48,000 局）；exe 68,096 B（Narrator 补丁后重建，未复跑冒烟），前端 125/125 SHA-256 一致；PWA zip 195 文件（补丁后重打，大小 / SHA-256 见 `../文档/现行文档/03_全面测试报告_卡牌战斗.md` §0.10）。

> **v3.2 界面精修增量（2026-12-22，迭代期；版本号仍 3.0.0）**
>
> - **落地**：按 `../文档/方案与评测/烬誓之旅-v3.0_UI优化与样式更新方案.md` 新增 `src/ui/tokens.css`（设计令牌 + `@font-face EmberOath Serif 700`）、`src/ui/components.css`（精修覆盖层，最后加载）、`src/ui/v32-ui.js`（奖励 1/2/3 · Enter · S、竖屏 ≡ 工具菜单、地图节点 tooltip、溢出检测）与字体子集 `src/ui/fonts/EmberOathSerif-700-subset.woff2`（189,360 B = 184.9 KB ≤ 200 KB，构建脚本 `tools/build-font-subset.mjs` + `tools/font_subset.py`）；卡面名称 / 效果 / 标签字阶与两两不相交、奖励两步确认、稀有度文字 + 色 + 菱形、商店价签 / 余额 / 禁用原因文案、意图致命标签、结算致命一击、toast 2000ms、命中区 ≥44、竖屏选中不遮结束回合 / 能量 / 意图。
> - **入口 / 缓存（v3.2 快照；单机收口后现行见下方）**：`index.html` 123,677 B（现 120,622 B）；`sw.js` PRECACHE 130（现 129 = 移除 `api.js`，另 + tokens.css / components.css / 字体子集 / v32-ui.js）；`package.json` 新增 `test:ui:v32` / `test:preview:v32`；`render.js` 109,967 B ≤ 112 KB 预算。
> - **本版验证**：`npm test` 273/273；`npm run test:ui:v32` 127/127（四档视口 1600×900 / 1366×768 / 500×900 / 360×640）；`e2e-v31-ui` 110/110；`e2e-v31-en` 39/39；`e2e-fast` 7/7；本版预览 `../预览图/v3.2界面精修预览/` 13 张（`npm run test:preview:v32`）。按迭代期约定**未重建 exe、未打 PWA zip、未跑全量回归 / 模拟 / 历史预览重拍**；真机录屏 / 帧率 / 5–10 人小测与 Q3 / Q4 / Q6 / Q8 / Q9 / Q10 待确认项未关闭（详见方案 §14.2）。

> **单机去联网清理增量（2026-12-22，现行；版本号仍 3.0.0）**
>
> - **决定**：**纯单机，不加入联网功能**。删除云端战绩开关、战绩自动上传、在线排行榜、云存档上传 / 下载、云端每日挑战、`src/api.js` 与 `server/` 后端骨架（10 文件）；不加入账号 / 联网埋点 / `fetch` / Cloud API，不需要 Tomcat + MySQL。
> - **保留**：本地存档 / 设置 / 每日挑战 / 历史 / 成就 / 试炼，以及「在线 PWA 首次加载 / 更新」（本地部署、安装所需；`sw.js` 缓存名 `cb-shell-v3.0.0`、PRECACHE **129** = 34 核 + 95 美术）。
> - **界面 / 样式**：设置高级页移除云端折叠与入口，顶部新增中英纯单机说明，仍为语言 + 缩放 5 个可见控件；`theme.css / theme-v21.css / theme-v27.css` 云端样式删除；三档预览 `../预览图/单机去联网清理预览/` 3 张（`node tests/preview-offline.js`，1600 / 500 / 英文 1600），无溢出 / 无错位 / 无 CJK。
> - **定向验证**：`npm test` 273/273；`e2e-v2` 20/20、`e2e-v31-ui` 110/110、`e2e-v31-en` 39/39、`e2e-v31-fixes` 15/15、`e2e-fast` 7/7、`pwa-v21` 10/10、`ui-v32-audit` 127/127、`e2e-v21` 49/49。按省积分约定**未重建 exe、未重打 PWA zip、未跑全量 release-check / 全量 E2E / 模拟 / 视觉矩阵**；`../烬誓之旅/` 与 `../发布物/烬誓之旅_PWA网页版_v3.0.0.zip` 仍为上一里程碑打包，待版本末期统一重建 / 重打。详见 `../文档/现行文档/03_全面测试报告_卡牌战斗.md` §10 与 `../文档/方案与评测/烬誓之旅-v3.0_UI优化与样式更新方案.md` §15。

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

# 快速冒烟 + v3.1 专项 + v3.2 界面精修审计
npm run test:e2e:fast; npm run test:e2e:v30; npm run test:e2e:v31; npm run test:e2e:v31ui; npm run test:e2e:v31pace; npm run test:e2e:v31enemy; npm run test:e2e:v31en; npm run test:e2e:v31fix
npm run test:ui:v32

# 综合黑盒（78 条）
npm run test:e2e:comprehensive

# 历史专项：v2(20) / v2.1(49) / a11y(16) / PWA(10) / 触屏(6) / v2.2(32) / v2.3(40) / v2.4(37) / v2.5(32) / v2.6(43) / v2.7(44)
npm run test:e2e:v2; npm run test:e2e:v21; npm run test:e2e:v21:a11y; npm run test:e2e:v21:pwa; npm run test:e2e:v21:touch
npm run test:e2e:v22; npm run test:e2e:v23; npm run test:e2e:v24; npm run test:e2e:v25; npm run test:e2e:v26; npm run test:e2e:v27

# 本地静态服务（默认 8090，用于真实 Chrome PWA 安装 / 离线验收）
node tests/serve-game.js 8090

# 预览图：v3.0 38 张 + 英文通读 20 张（输出 ../预览图/v3.0预览图/；历史基线，不随 v3.2 重拍）
npm run test:preview:v30; npm run test:preview:v31en
# v3.2 本版预览 13 张（四档视口 · 含英文商店，输出 ../预览图/v3.2界面精修预览/）
npm run test:preview:v32

# 全量无头浏览器 E2E（342 条）
npm run test:e2e

# 数值平衡模拟（默认三策略 72,000 局）
node tests/sim.js

# 发版自检（6 步）
pwsh -NoProfile -ExecutionPolicy Bypass -File scripts\release-check.ps1

# 字号下限检查（不允许 <12px）
node scripts/font-floor.js --check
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
| 局内系统 | 三选一奖励；7 药水 3 格（新增 3 种，首幕保底）；16 遗物（12 普通 + 4 首领，第三幕优先无昼残冕）；第三幕 5 事件；金币 [35,60,70]；商店卡 20/35/55、遗物 55、删牌 25；篝火 25% / 锻造 +8%；第 3 层精英前破甲 / 破誓保底 |
| 余烬残忆与祝福 | `src/core/ember.js`（`cb.ember.v1`）：结算余烬（层 ×2 + 精英 ×3 + 首领 ×5 + 通关 20）；兑换每角色起始备选牌 30 / 启程药水 25 / 余烬残页 15（`iseran / vera / morn`，集齐 3 张解锁图鉴短篇 4 段）；额外存档槽 35 / 第 6 牌背 20；连续 2 局首幕第 3 层前失败可选祝福（HP +10% 或开局药水），祝福局不计成就 / 记录 |
| 难度与每日 | 进阶 0–5（A0 无修正 → A5 HP +12% / 攻 +1 / 篝火 ×0.75），上限 5；每日挑战 `dailyRotation`（A0–A2、三角色轮换、词缀 5 取 3），独立 `cb.daily.v1` |
| 长线记录 | 38 成就 4 分组（11/9/7/11，隐藏 3）；图鉴 8 页签（卡 53 / 遗物 16 / 药水 7 / 敌 19 / 关键词 5 / 角色 4 / 收藏 18 条 / 剧情与结局 19 条）；收藏 18 项（6 牌背 / 6 徽章 / 3 称号 / 3 头像框）；试炼 5 关 + 2 占位；历史 20 局、统计筛选与热力；分享码 `CB1.<seed36>.<k-p-b><asc>` |
| 剧情与引导 | 第一幕 S0–S8、第二幕 6 节拍、第三幕重排 + 视角层；幕间 / 登陆 / 钟楼 / 营火旁白；文本速度 normal / fast / instant 与已读快进；4 步引导 + 6 条微教学；图鉴剧情 19 条（含余烬残页短篇） |
| 存档 | 槽 1 `cb.save.v1` / 槽 2 `cb.save.slot2.v1` / 槽 3 `cb.save.slot3.v1` / 可购槽 4 `cb.save.slot4.v1`（`save.js` 默认 3 槽，`cb.ember.v1` 解锁）；`cb.save.active.v1`、`cb.save.backup.v1`；其余键 `cb.records.v1`、`cb.settings.v1`、`cb.daily.v1`、`cb.tutorial.v1`、`cb.ach.v1`、`cb.history.v1`、`cb.profile.v1`、`cb.trials.v1`、`cb.story.v1`、`cb.story.act3.v1`、`cb.story.v31.v1`、`cb.ember.v1`、`cb.tips.v1`；支持 JSON 导入导出 |
| 音画与 PWA | WebAudio 实时合成 29 个音效方法、分层 BGM 与二 / 三阶段变体、5 场景音景；`manifest.webmanifest` + `sw.js`（`cb-shell-v3.0.0`，PRECACHE **129** = 里程碑 126 + v3.2 tokens.css / components.css / 字体子集 / v32-ui.js 4 项 − 单机收口移除 `api.js` 1 项；首次加载与更新仍走本地部署）；粗指针 44px 与键盘 / 读屏；37 张 AI 重绘美术（灰烬行者立绘、5 新敌 + 无昼之王 3 阶段、16 卡图、8 剧情插画，另 4 结局 CG） |
| 纯单机（不加入联网功能） | **不加入**云端战绩、战绩自动上传、在线排行榜、云存档上传 / 下载、云端每日挑战、账号或埋点；`src/api.js` 与 `server/` 后端骨架已删除，无任何 fetch / 联网接口；全部记录、存档与每日挑战只保存在本机；在线 PWA 仅用于本地部署后的首次加载与更新 |
| 启动参数 | `?daily=1` 直接每日挑战；`?seed=1` 打开自定义种子弹层（`?skipNotice=1` 跳过公告，测试用） |

## 目录结构

```text
game/
├─ index.html             界面壳 + 主脚本装配（123,677 B ≤184,320 红线 180 KB，余 60,643）
├─ manifest.webmanifest + sw.js   PWA 清单与离线 Service Worker（cb-shell-v3.0.0，PRECACHE 129）
├─ src/core/rules.js      规则与数值唯一来源（153,598 B ≤153,600 B；三幕 / 四角色 / 53 卡 / 19 敌 / 16 遗物 / 7 药水 / 5 关键词 / 38 成就 / 4 结局）
├─ src/core/v30-data.js   v3.0 数据表（16 卡 / 6 敌 / 4 遗物含无昼残冕 / 3 药水 / 8 成就 / 潮下遗市 / 余烬试炼 / 第三幕配置）
├─ src/core/ember.js      v3.1 余烬残忆 / 祝福 / 额外槽位与牌背（window.EmberRules）
├─ src/core/save.js       存档与设置持久化（window.CardSave；4 槽上限 / 默认 3 槽 / 主用 / 备份 / 导出导入）
├─ src/flow/meta.js       标题 / 设置 / 图鉴 / 成就 / 历史 / 统计 / 槽位 / 种子 / 收藏试炼 / 引导 / 余烬 / 语言重绘（纯单机，无联网模块）
├─ src/flow/battle.js     战斗 / 结算 / 奖励 / 牌堆 / 退出 / 多敌 / 每日 / 余烬 / 精英保底 / 剧情钩子
├─ src/audio/audio.js     音效、BGM 分层与阶段变体、5 场景音景
├─ src/ui/                render / fx / i18n / input / v24～v27 / v30 / v30-story / v31-story / v32-ui / tokens.css / components.css / fonts / theme*.css
├─ assets/                背景、4 角色立绘、19 敌立绘（含三阶段）、53 张 768×768 WebP 卡图、icon-192/512.png
├─ assets/story/          幕间 3 张 + 第三幕 / 支线 / 结局 12 张插画
├─ tests/                 白盒 273（14 套）+ e2e.js(342) + e2e-fast(7) + comprehensive(78) + v2(20) / v21(49) / a11y(16) / pwa(10) / touch(6)
│                         + v22(32) / v23(40) / v24(37) / v25(32) / v26(43) / v27(44) / v30(102) / v31(68) / v31-ui(110) / ui-v32-audit(127)
│                         + v31-pace(36) / v31-enemy(20) / v31-en(39) / v31-fixes(15) + serve-game / visual-v21 / preview-* / sim.js / BALANCE.md
├─ tools/                 build-font-subset.mjs + font_subset.py（标题衬线子集构建）
├─ scripts/release-check.ps1 · font-floor.js · gen-v30-assets.py（AI_DONE 37 跳过已重绘资产）
├─ .github/workflows/ci.yml
├─ BALANCE.md             72,000 局默认三策略新基线（2026-12-21，指纹 sha256:a5f2109e96933043）
└─ RELEASE.md             发布与收尾清单（里程碑最终态）
```

> 单机去联网清理（2026-12-22）：已删除 `src/api.js` 与 `server/`，移除云端战绩 / 在线排行榜 / 云存档 / 云端每日挑战及全部界面入口；设置高级页保留语言、缩放与纯单机说明。本轮按迭代省积分约定未重建 exe、未重打 PWA zip、未跑全量 release-check，留待版本末期统一执行。

> v3.0 预览 38 张（`preview-v30` 输出到 `../预览图/v3.0预览图/`）与英文通读 20 张（`../预览图/v3.0预览图/英文通读/`，`preview-v31en`）为里程碑基线（all clean，v3.2 未重拍）；v3.2 界面精修本版预览 13 张输出到 `../预览图/v3.2界面精修预览/`（`npm run test:preview:v32`）。旧版本合并归档在 `../发布物/历史预览图_v2.0-v2.7.zip`。

加载顺序：`tokens.css → theme.css → theme-v21.css → … → theme-v27.css → theme-v30.css → components.css → v30-data.js → rules.js → ember.js → save.js → audio.js → render.js → fx.js → i18n.js → input.js → flow/meta.js → flow/battle.js → ui/v24.js → v25.js → v26.js → v27.js → v30-story.js → v31-story.js → v30.js → v32-ui.js → 内联主脚本`（全部经典引用，`file://` 下无 CORS；PWA 仅在 http/https 注册；`file://` 直开时字体子集加载需浏览器允许本地文件访问，HTTP/PWA 不受影响）。

## 文档

- 游戏总览与设定：`../文档/现行文档/01_游戏视频分析报告_卡牌战斗界面.md`（v5.6，v3.0 / v3.1 / 里程碑 / Narrator 增量）
- 开发规范与交接：`../文档/现行文档/02_Agent开发提示词_卡牌战斗界面.md`（v12.2，§0.2 v3.1 续修规范 + Narrator 走查优先）
- 测试报告 · 验收：`../文档/现行文档/03_全面测试报告_卡牌战斗.md`（v6.7，§9 v3.2 界面精修增量 + §0.10 Narrator 走查）与 `../文档/现行文档/05_验收清单_卡牌战斗.md`
- 方案与评测：`../文档/方案与评测/06_v3.0版本更新方案_卡牌战斗.md`、`../文档/方案与评测/烬誓之旅-v3.0_UI优化与样式更新方案.md`（§14 v3.2 落地记录）、`../文档/方案与评测/烬誓之旅_v3.0_试玩评测与优化方案.md`
- 历史归档：`../文档/历史归档/04_历史归档_卡牌战斗.md`（v3.1，只用于追溯）
- 仓库根说明：`../README.md` · 许可：`../LICENSE`（MIT）与 `../LICENSE-ASSETS.md`（美术 / 截图 CC BY-NC-SA 4.0）
- 发布清单：`RELEASE.md` · 数值平衡：`BALANCE.md` · 单机去联网清理：不加入联网功能（`src/api.js` 与 `server/` 已于 2026-12-22 移除）

## 许可与开源说明

- 本项目开源到 GitHub，**不盈利、不上架任何游戏平台、不加联网追踪**；纯单机设计，不加入云端战绩、排行榜、云存档或联网接口，仅保留本地部署的 PWA 首次加载 / 更新。
- 代码采用 **MIT**；`assets/` 美术与 `../预览图/v3.0预览图/`、`../预览图/v3.2界面精修预览/` 截图采用 **CC BY-NC-SA 4.0**（非商业、署名、相同方式共享）。v3.0 新增 37 张由 Seedream 5.0 Flash 生成并人工整理；更早素材来源未逐项记录，非商业学习使用，如有异议可通过 Issue 联系替换；音频为 WebAudio 实时合成，无第三方音频文件。

## 版本范围与已知边界

- v3.0.0 为三幕终章大版本，已包含上述全部 v3.1 续修；不包含第四幕、进阶 6–10（`ASCENSION_MAX=5`）或任何后续版本规划。
- Windows 单机版：`../烬誓之旅/烬誓之旅.exe` 基于 C# WinForms + WebView2 原生窗口壳，源码 `../desktop/`；数据写入 `烬誓之旅/save-data`，首次运行需已装 Microsoft Edge WebView2 Runtime；F11 全屏；以 `file://` 加载打包前端副本，不注册 Service Worker、不连接网络。
- 不加入联网功能，无后端骨架；`server/` 与 `src/api.js` 已删除，不需要部署 Tomcat / MySQL。
- **【未完成】环境项**：真实试玩问卷样本、英语母语审校、真实手机 / 平板与低端真机帧率尚未执行（**Windows Narrator 全量走查已完成，见 `../文档/现行文档/03_全面测试报告_卡牌战斗.md` §0.10；GitHub Actions 已推送并远端触发，运行 #7 全部通过；Tomcat + MySQL 联调不加入——联网功能已移除，见 §10**）；**v3.2 界面精修项**：Android Chrome + iOS Safari 全流程录屏、真实手机安全区 / 地址栏收放、低端核显帧率与 5–10 人可用性小测尚未执行，Q3 / Q4 / Q6 / Q8 / Q9 / Q10 待确认项未关闭（见 `03 §9.3` 与方案 §14.2），不阻断单机开源交付。
- 已知非阻断：debug `addGold` 在全新地图 `S=null` 的既有 `renderRunHud` 空引用（正常游玩不触发）；Narrator 走查已知限制（战斗内 Tab 沿用目标 / 预设切换、无键盘确认出牌、部分按钮缺上下文名等，详见 03 §0.10）；繁中词条包为可选规格未启用；试炼 2 个占位不可进入。
- 英文双轨：v3.0+ 数据带 `*En` 字段直出完整英文句 key；旧界面由 `src/ui/i18n.js` 兜底；新增界面文本必须同步补英文并跑 `npm run test:e2e:v31en` 与 `npm run test:preview:v31en`。
- 清空进度：浏览器控制台执行 `localStorage.clear()` 后刷新（桌面版可删除 `烬誓之旅/save-data` 后重启，删除前请确认）。
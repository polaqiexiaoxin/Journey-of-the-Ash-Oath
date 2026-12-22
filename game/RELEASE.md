# 发布与收尾清单（v3.0.0 完整版 · 第三幕·烬海彼岸）

> 说明：以下「发版步骤 / CI / 收尾边界」是**版本末期或正式发版**才执行的全量清单；小版本迭代期按下文「迭代期 / 版本末期分工」轻量执行。
> **当前状态（2026-12-21 晚，里程碑最终 + Narrator 走查补丁）**：`package.json` 3.0.0 / `sw.js` `cb-shell-v3.0.0` / PRECACHE **126** / `index.html` **123,286 B ≤184,320 B（180 KB 红线，余 61,034）**。源码包含 v3.0.0 主体 + v3.1 续修（P0–P2、37 张 AI 重绘、38 成就、余烬残忆、#16 标题两层 / 设置四页签、#17 战斗节奏与弹层布局、#18 敌人机制下放、#19 英文通读与云同步标记、#24 精英保底 / 余烬残页 / 额外槽位牌背 / 窄屏气泡）+ Windows Narrator 全量走查修复（8 类焦点 / 可访问名 / 弹层圈闭修复，`e2e-v31narrator` 14 条）。

## 里程碑最终结果（2026-12-21 晚，#19 / #24 / #23 / #22）

- `scripts/release-check.ps1` 全量 **6/6 exit 0**（`OK：v3.0.0 自检通过`）。
- `npm test` **273/273**（14 套）；`e2e-fast` 7/7；`comprehensive` 78/78；全量 `e2e` **342/342**。
- 专项：`v2` 20、`v21` 49、`a11y` 16、`pwa` 10、`touch` 6/6、`v22` 32、`v23` 40、`v24` 37、`v25` 32、`v26` 43、`v27` 44、`v30` 102、`v31` 68、`v31ui` 108、`v31pace` 36、`v31enemy` 20、`v31en` 39、`v31fix` 15、`v31narrator` 14；`font-floor.js --check` 通过（仅既有统计规则 2 处）。
- Windows Narrator 全量走查（2026-12-21 晚补完）：真实 Narrator + Chrome + UIA 逐屏走查，修复标题 / 剧情 / 奖励 / 选牌 / 设置焦点与可访问名；新增 `npm run test:e2e:v31narrator` 14/14 并接入 `release-check.ps1` 与 CI；受影响回归通过（`npm test` 273、`e2e` 342、`e2e-fast` 7、`e2e-v21` 49、`v21-a11y` 16、`e2e-v22` 32、`e2e-v24` 37、`e2e-v26` 43、`e2e-v30` 102、`e2e-v31` 68、`e2e-v31ui` 108、`e2e-v31-fixes` 15）；按约定未重跑全量 release-check / 模拟 / 预览。详见 `../文档/现行文档/03_全面测试报告_卡牌战斗.md` §0.10。
- 平衡模拟：默认三策略 **72,000 局**（4 角色 × 进阶 0–5 × 1000 × 3，超时 0）+ `--ember=on` / `--blessing=hp` 各 24,000；`BALANCE.md` 新基线（指纹 `sha256:a5f2109e96933043`）。
- 预览：`preview-v30` 38 张 + `preview-v31en` 20 张 all clean；旧版历史预览此前重拍并归档。
- 桌面：`烬誓之旅.exe` **68,096 B**，SHA-256 `8a6ada25c7352596c041b519fc63e29bb1ca2d39739c5c7da6e00bb871f8537e`（Narrator 补丁后重建，按约定未复跑两阶段冒烟；里程碑基线 68,096 B / `6a796ea3…398395` 两阶段冒烟 PASS）；前端 `game` ↔ `烬誓之旅/game` **125/125** SHA-256 一致。
- PWA：`发布物/烬誓之旅_PWA网页版_v3.0.0.zip` **195 文件**（Narrator 补丁后重打，2026-12-22 同步 manifest 元数据后再次重打；大小 / SHA-256 见 `../文档/现行文档/03_全面测试报告_卡牌战斗.md` §0.10）；无 `_e2e.html` / `.log` / `save-data` / `node_modules`。
- 开源：根目录 `LICENSE`（MIT）、`LICENSE-ASSETS.md`（美术 / 截图 CC BY-NC-SA 4.0）、`README.md`、`.gitignore`、`.github/workflows/ci.yml` 已就绪；本地无 `.git`，未 commit/push。

> 历史归档：v2.7.0 及 v2.0–v2.7 收口记录见 `../文档/现行文档/03_全面测试报告_卡牌战斗.md` §6 与 `../文档/历史归档/04_历史归档_卡牌战斗.md`；本版本严格限定在 v3.0.0 内（含内部 v3.1 续修），不含后续版本规划。

## 迭代期 / 版本末期分工（省积分约定）

- **小版本迭代期只做**：相关代码 + 对应白盒单测 / 专项 E2E + `test:e2e:fast` + 受影响脚本 `node --check` + `index.html` 字节红线检查；改缓存资源同步 `sw.js`；更新 01–03 必要增量事实；有界面改动才重拍本版本预览。
- **留到版本末期 / 里程碑**：重建 exe + 两阶段冒烟 + 前端哈希比对；打 PWA zip；`release-check.ps1` 全量 6/6；数值模拟（规则 / 数值 / 内容改动时）；视觉矩阵 / 布局巡检；README / RELEASE / BALANCE / 03 集中整理；历史预览按需重拍。
- **判定**：改运行时代码 / 资源 → 做受影响测试，不重建安装包；只改文档 / 预览 → 不跑全量回归与重建；纯 UI / 表现 → 不跑数值模拟；版本末期 `release-check.ps1` 必须 6/6 通过。

## 发版步骤（版本末期 / 用户明确要求时执行）

1. 跑 `pwsh -NoProfile -ExecutionPolicy Bypass -File scripts\release-check.ps1`（6 步：语法含 `ember.js` / `v30*` / `v31*` / `e2e-v31-narrator.js` → 单测 273 → fast 7 → 综合 78 / 旧专项 / v30 102 / v31 68 / v31ui 108 / v31pace 36 / v31enemy 20 / v31en 39 / v31fix 15 / v31narrator 14 / a11y 16 / PWA 10 / 触屏 6 → 全量 E2E 342 + v21 49 → 版本与文档核对）。发版另跑 `npm run test:visual:v21`（24 组）/ `test:preview:v21`（48 状态）与旧版预览基线。
2. 确认版本一致：`package.json` 3.0.0、`sw.js` `cb-shell-v3.0.0`（PRECACHE 126 = 31 核心壳 + 95 美术）、现行文档 01 v5.6 / 02 v12.2 / 03 v6.6 / 05 验收清单、方案与评测 06 v1.2、历史归档 04 v3.1、README / RELEASE；文档口径与代码一致。
3. 预览图：`../预览图/v3.0预览图/` 38 张 + `../预览图/v3.0预览图/英文通读/` 20 张（all clean）；旧版归档在 `../发布物/历史预览图_v2.0-v2.7.zip`；`game/` 根目录不放预览图。
4. 重建桌面版：`pwsh -NoProfile -ExecutionPolicy Bypass -File ..\desktop\build.ps1`；随后复制整包到可写临时目录运行 `烬誓之旅.exe --smoke-test=<临时包目录> --smoke-phase=1/2` 两阶段冒烟，并比对 `game/` 与 `烬誓之旅/game/` 前端 SHA-256（保留 `save-data/`，测后清理临时副本与测试存档）。
5. 打包 / 发布：打 tag 后推送；静态托管可上传 `game/`（除 `tests/`、`server/` 外全部静态文件，含 `theme-v30.css`、`v30-data.js`、`ember.js`、`v30.js`、`v30-story.js`、`v31-story.js`、`assets/story/` 15 张插画、`sw.js`）；离线包 `Compress-Archive -Path game -DestinationPath ..\发布物\烬誓之旅_PWA网页版_v3.0.0.zip -CompressionLevel Optimal -Force`。

## CI

- GitHub Actions：根 `.github/workflows/ci.yml` 与 `game/.github/workflows/ci.yml`（Node 22 + 系统 Chrome，`working-directory: game`，跑 `npm test` 273、`test:e2e:comprehensive`、`test:e2e` 342、全部旧版本专项与 `v30` / `v31` / `v31ui` / `v31pace` / `v31enemy` / `v31en` / `v31fix` / `v31narrator`；视觉矩阵 / 布局巡检在本地发版自检执行；未在远端实际触发）。
- 其他流水线可复用同一组命令；本地等价命令即 `scripts/release-check.ps1`。

## 收尾边界

- 纯静态、无构建、无外网请求：双击 `game/index.html` 可玩；`index.html` **123,286 字节 ≤184,320**（180 KB 红线，余 61,034 字节）；v3 新 DOM 由 `v30.js`、`v30-story.js`、`v31-story.js` 动态注入；`assets/` 共 95 项（53 张 768×768 卡图、15 张剧情插画等）；全部美术纳入 `sw.js` 预缓存。
- 本地存储键：`cb.save.v1` / `cb.save.slot2.v1` / `cb.save.slot3.v1` / 可购槽 4 `cb.save.slot4.v1` / `cb.save.active.v1` / `cb.save.backup.v1`、`cb.settings.v1`、`cb.records.v1`、`cb.daily.v1`、`cb.tutorial.v1`、`cb.ach.v1`（38 成就）、`cb.history.v1`、`cb.profile.v1`、`cb.trials.v1`、`cb.story.v1`、`cb.story.act3.v1`、`cb.story.v31.v1`、`cb.ember.v1`、`cb.tips.v1`。
- 可选后端 `src/api.js` + `server/` 默认关闭：仅 http/https + 设置开启 + 昵称时启用；`file://` 与 Windows exe 自动禁用；设置行在高级页默认折叠并标「实验性 · 可选，单机默认不用」；真实 Tomcat + MySQL 未联调。
- Windows 单机版：`烬誓之旅/烬誓之旅.exe`（WebView2 独立窗口，存档在 `烬誓之旅/save-data`），与 `game/` 前端 125/125 SHA-256 一致，已于 2026-12-21 晚按 Narrator 补丁重建（里程碑基线已冒烟通过；补丁后按约定未复跑冒烟）。
- 已知非阻断项：debug `addGold` 在全新地图 `S=null` 时既有 `renderRunHud` 空引用（调试路径，正常游玩不触发）；繁体中文词条包可选未启用；试炼 2 个占位不可进入；Narrator 走查已知限制（战斗内 Tab 沿用目标 / 预设切换、无键盘确认出牌、部分按钮缺上下文名等，见 03 §0.10）。**【未完成】环境项**：真实试玩问卷样本、英语母语审校、真实手机 / 平板与低端真机帧率、Tomcat + MySQL 联调、GitHub Actions 远端实际触发（Windows Narrator 全量走查已完成），不阻断单机开源交付。
- 人工验收结论见 `../文档/现行文档/03_全面测试报告_卡牌战斗.md` §0.10 / §1–§2（§2.1 v2.1 人工基线，§2.2 目视建议，§2.3 环境项）。
- 预览与文档：`预览图/v3.0预览图/` 38 张 + `英文通读/` 20 张；历史预览 `发布物/历史预览图_v2.0-v2.7.zip`；离线包 `发布物/烬誓之旅_PWA网页版_v3.0.0.zip`（195 文件，2026-12-22 同步 manifest 元数据后重打）。文档：现行文档 01 v5.6 / 02 v12.2 / 03 v6.6 / 05 验收清单；方案与评测 06 v1.2；历史归档 04 v3.1；`BALANCE.md` 为 72,000 局新基线。
- 开源发布：根 `LICENSE`（MIT）与 `LICENSE-ASSETS.md`（美术 / 截图 CC BY-NC-SA 4.0）已就绪；仓库不含本机绝对路径；不盈利、不上架平台、默认不联网；上传 GitHub 后由用户自行 `git init` / commit / push。
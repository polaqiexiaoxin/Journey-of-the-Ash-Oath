# 发布与收尾清单（v3.2.0 · 第三幕·烬海彼岸）

> 说明：以下「发版步骤 / CI / 收尾边界」是**版本末期或正式发版**才执行的全量清单；小版本迭代期按下文「迭代期 / 版本末期分工」轻量执行。
> **当前状态（2026-12-22 最终发布收口）**：`package.json` **3.2.0** / `sw.js` `cb-shell-v3.2.0` / PRECACHE **129**（34 核心壳 + 95 美术，含 v3.2 4 项、已移除 `api.js`）/ `index.html` **122,654 B ≤184,320 B（余 61,666）**。`V30.VERSION='3.2.0'`、`V30_DATA.VERSION='3.2.0'`、`V32.version='3.2.0-ui'`；3.2.0 公告中英文案已更新。纯单机（**不加入联网功能**：无 `api.js` / 无 `server/` / 无云 API）；保留本地 PWA 首次加载 / 更新。详见 `../文档/现行文档/03_全面测试报告_卡牌战斗.md` §12 与 `04_验收清单_卡牌战斗.md` §3.8。

## 最终发布结果（v3.2.0，2026-12-22）

- `scripts/release-check.ps1` 全量 **6/6 exit 0**，`OK：v3.2.0 自检通过。`（界面布局修复后最终复跑）。
- `npm test` **273/273**（14 套）；`e2e-fast` 7/7；`comprehensive` 78/78；全量 `e2e` **344/344**；`e2e-v21` 49/49。
- 专项：`v2` 20、`v21` 49、`a11y` 16、`pwa` 10、`touch` 6/6 状态、`v22` 32、`v23` 40、`v24` 37、`v25` 32、`v26` 43、`v27` 44、`v30` 102、`v31` 68、`v31-ui` 110、`v31-pace` 36、`v31-enemy` 20、`v31-en` 39、`v31-fixes` 15、`v31-narrator` 15、`ui-v32-audit` **237/237**、`visual-v21` **24/24 clean**；`font-floor.js --check` 与受影响 `node --check` 通过。
- 平衡模拟：规则 / 数值 / 内容未改，沿用默认三策略 **72,000 局**基线（`--ember=on` / `--blessing=hp` 各 24,000 对照），指纹 `sha256:a5f2109e96933043`，写入 `BALANCE.md`。
- 预览：`../预览图/v3.2预览图/01_核心界面/` **16 张**、`../预览图/v3.2预览图/02_主题同步/` **12 张**、`../预览图/v3.2预览图/04_英文通读/` **20 张** all clean、`../预览图/v3.2预览图/05_单机设置/` **3 张**；历史预览不重拍（归档在 `../发布物/历史预览图_v2.0-v2.7.zip`）。
- 桌面：`烬誓之旅.exe` **68,096 B**，SHA-256 `e0236e1c01f0fae3b713dffd608063e3bdf4d277832d86a08c53e9c047111f16`；临时整包副本（不含 `save-data`）两阶段冒烟均 exit 0：phase1 `PASS|combined`（`phase1c:PASS|play=played errs=0`）、phase2 `PASS|save=true prompt=true resumed=true battle=true map=true settingsLang=zh errors=`。`game` ↔ `烬誓之旅/game` **131/131** SHA-256 一致；正式 `save-data` 未删除。
- PWA：`发布物/烬誓之旅_PWA网页版_v3.2.0.zip` **35,552,462 B**、SHA-256 `f7f97fe196d8fe2b83db0d5b951b14c09e69f3a89a64310186c18752cbbd78cd`、**198 entries**，无 `src/api.js`、含 `game/package.json`；无 `_e2e.html` / `.log` / `save-data` / `node_modules`；旧 `v3.0.0.zip` 已移除，`发布物/` 仅保留最新 PWA 包。
- 开源与文档：根 `LICENSE`（MIT）、`LICENSE-ASSETS.md`（CC BY-NC-SA 4.0）、`README.md`、`.gitignore`、`.github/workflows/ci.yml`；01 v5.8 / 02 v12.4 / 03 v6.11 / 04 验收清单 / 05 UI 规范 / 06 候选池 / 历史总册 01（原 v3.0 方案与 UI 方案见 `01_附录/` 分卷 01–03）/ README / RELEASE / BALANCE / 使用说明同步 3.2.0。推送 GitHub `main` 后由 GitHub Actions 复核。
- 不做（用户确认）：**需要真实设备 / 第二台设备**（Android Chrome + iOS Safari 真机录屏、安全区 / 地址栏、低端真机与核显帧率）与**需要真人 / 外部资源**（5–10 人可用性小测、真实试玩问卷、英语母语审校）两类**不做，不加入此功能**，见 03 §11.3 / §12.3、04 §2.3 / §3.8。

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

1. 跑 `pwsh -NoProfile -ExecutionPolicy Bypass -File scripts\release-check.ps1`（6 步：语法检查（含 `ember.js` / `v30*` / `v31*` / `e2e-v31-narrator.js`）→ 单测 273 → fast 7 → 综合 78 / 旧专项 / v30 102 / v31 68 / v31ui 110 / v31pace 36 / v31enemy 20 / v31en 39 / v31fix 15 / v31narrator 15 / a11y 16 / PWA 10 / 触屏 6 → 全量 E2E 344 + v21 49 → 版本与文档核对）；发版另跑 `npx` 等价命令 `npm run test:visual:v21`（24 组）/ `test:preview:v21`（48 状态）。
2. 确认版本一致：`package.json` 3.2.0、`sw.js` `cb-shell-v3.2.0`（PRECACHE 129）、01 v5.8 / 02 v12.4 / 03 v6.11 / 04 验收清单、05 UI 规范、06 候选池、历史总册 01（`01_附录/` 5 分卷仅追溯）、README / RELEASE / 使用说明；文档口径与代码一致（不加入联网功能）。
3. 预览图：`../预览图/v3.2预览图/05_单机设置/` 3 张 + `v3.2预览图/01_核心界面/` **16 张** + `v3.2预览图/02_主题同步/` **12 张** + `v3.2预览图/03_剧情与系统/` 38 张 + `v3.2预览图/04_英文通读/` 20 张（all clean）；历史预览归档在 `../发布物/历史预览图_v2.0-v2.7.zip`。
4. 重建桌面版：`pwsh -NoProfile -ExecutionPolicy Bypass -File ..\desktop\build.ps1`；把整个 `烬誓之旅/` 复制到临时目录（**不复制正式 `save-data`**）运行 `烬誓之旅.exe --smoke-test=<临时输出目录> --smoke-phase=1/2` 两阶段冒烟，并比对 `game/` 与 `烬誓之旅/game/` 前端 SHA-256（保留 `save-data/`，测后清理临时副本与测试目录）。
5. 打包 / 发布：打 tag 后推送；静态托管可上传 `game/`（纯单机，除 `tests/` 外全部静态文件，含 `tokens.css`、`components.css`、`v32-ui.js`、字体子集、`sw.js`；**无 `server/`、无 `api.js`**）；离线包 `Compress-Archive -Path game -DestinationPath ..\发布物\烬誓之旅_PWA网页版_v3.2.0.zip -CompressionLevel Optimal`。

## CI

- GitHub Actions：根 `.github/workflows/ci.yml` 与 `game/.github/workflows/ci.yml`（Node 22 + 系统 Chrome，`working-directory: game`，跑 `npm test` 273、`test:e2e:comprehensive`、`test:e2e` 344、全部旧版本专项与 `v30` / `v31` / `v31ui` / `ui-v32` / `v31pace` / `v31enemy` / `v31en` / `v31fix` / `v31narrator`；视觉矩阵 / 布局巡检在本地发版自检执行）。v3.2.0 提交推送后由 GitHub Actions 自动复核。
- 其他流水线可复用同一组命令；本地等价命令即 `scripts/release-check.ps1`。

## 收尾边界

- 纯静态、无构建、无外网请求：双击 `game/index.html` 可玩；`index.html` **122,654 字节 ≤184,320**（180 KB 红线，余 61,666 字节）；`assets/` 共 95 项（53 张 768×768 卡图、15 张剧情插画等）；全部美术与 v3.2 新增 CSS / 字体 / 脚本纳入 `sw.js` 预缓存（**PRECACHE 129** = 34 核 + 95 美术，已移除 `api.js`）。
- 本地存储键：`cb.save.v1` / `cb.save.slot2.v1` / `cb.save.slot3.v1` / 可购槽 4 `cb.save.slot4.v1` / `cb.save.active.v1` / `cb.save.backup.v1`、`cb.settings.v1`、`cb.records.v1`、`cb.daily.v1`、`cb.tutorial.v1`、`cb.ach.v1`（38 成就）、`cb.history.v1`、`cb.profile.v1`、`cb.trials.v1`、`cb.story.v1`、`cb.story.act3.v1`、`cb.story.v31.v1`、`cb.ember.v1`、`cb.tips.v1`。
- **纯单机（不加入联网功能）**：云端战绩开关、战绩自动上传、在线排行榜、云存档上传 / 下载、云端每日挑战、账号体系、联网埋点与任何 `fetch` / Cloud API **均不加入**；`src/api.js` 与 `server/` 已整体删除，旧存档 `cloudEnabled / cloudNickname` 自动忽略；不需要 Tomcat / MySQL；保留本地能力与本地部署 PWA 首次加载 / 更新（`sw.js` `cb-shell-v3.2.0`，PRECACHE 129）。
- Windows 单机版：`烬誓之旅/烬誓之旅.exe`（WebView2 独立窗口，存档在 `烬誓之旅/save-data`），最终 v3.2.0 重建 **68,096 B** / SHA-256 `e0236e1c01f0fae3b713dffd608063e3bdf4d277832d86a08c53e9c047111f16`，两阶段冒烟 PASS；`烬誓之旅/game` 与 `game` 前端 **131/131** SHA-256 一致。
- 已知非阻断项：debug `addGold` 在全新地图 `S=null` 时既有 `renderRunHud` 空引用（调试路径，正常游玩不触发）；繁体中文词条包可选未启用；试炼 2 个占位不可进入；Narrator 走查已知限制（见 03 §0.10）；游戏内缩放 0.85 / 1 / 1.15；历史散落 z-index 未全部迁令牌。**不做（用户确认）**：真实试玩问卷样本、英语母语审校、真实手机 / 平板与低端真机帧率（需要真人 / 外部资源或真实设备 / 第二台设备）；Tomcat + MySQL 联调随联网功能不加入。
- 人工验收结论见 `../文档/现行文档/03_全面测试报告_卡牌战斗.md` §12 与 §1–§2；验收清单见 `04_验收清单_卡牌战斗.md` §3.8。
- 预览与文档：预览见上；文档现行 01 v5.8 / 02 v12.4 / 03 v6.11 / 04 验收清单 / 05 UI 规范 / 06 候选池；`方案与评测/` 仅目录说明（预留 v3.3 更新方案）；历史归档为 `历史归档/01_历史归档_卡牌战斗.md`（总册索引）与 `历史归档/01_附录/` 5 个编号分卷（原 v3.0 方案，仅作追溯，索引见 01 §7）；`BALANCE.md` 为 72,000 局基线。
- 开源发布：根 `LICENSE`（MIT）与 `LICENSE-ASSETS.md`（美术 / 截图 CC BY-NC-SA 4.0）已就绪；仓库已推送至 GitHub 开源，不盈利、不上架平台；v3.2.0 提交推送后由 CI 复核。
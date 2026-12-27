# 烬誓之旅 · Windows 桌面壳（C# WinForms + WebView2）

把 `..\game` 的网页版游戏封装成原生 Windows 独立窗口的 `.exe`，双击即玩，无浏览器地址栏、无网络请求。

> **版本状态（2026-12-27 v3.5 正式全量发版完成）**：`../烬誓之旅/game/` 与 `game/` 前端 **172/172 SHA-256 一致**（桌面副本 `cb-shell-v3.5`、PRECACHE 170，含 v3.5 技能特效 53/53 覆盖、v3.4.1 界面重制与 BUG-20～31 修复；无 `api.js`）。`../烬誓之旅/烬誓之旅.exe` 已按 v3.5 源码重建：**68,608 B**，SHA-256 `8fb73a863eb6c407d7a1bab7a8eacca9a387e9d5633574e6ff9be2cc35c32c9e`；使用临时整包副本（robocopy 排除正式 `save-data`，测后已清理）执行两阶段冒烟均 exit 0：phase1 `PASS|combined`（含真实出牌 `phase1c:PASS|play=played errs=0`）、phase2 `PASS|save=true prompt=true resumed=true battle=true settingsLang=zh errors=`。`save-data/` 未被删除、未写入；`desktop/使用说明.txt` 与 `烬誓之旅/使用说明.txt` 已同步 v3.5。PWA zip 为 `发布物/烬誓之旅_PWA网页版_v3.5.zip`（**256 entries / 39,741,968 B**，旧 v3.2.1 zip 已移除）。完整结果见 `../文档/现行文档/03_全面测试报告_卡牌战斗.md` §15.7 与 `04_验收清单_卡牌战斗.md` §0.5。
>
> **以下为历史状态（仅追溯）**：v3.2.1 收口（2026-12-23，前端 131/131、exe 68,096 B / SHA-256 `c87ded25…c57b484`、PWA v3.2.1 197 entries）；v3.2.0 收口（2026-12-22，exe 68,096 B / SHA-256 `e0236e1c…`、PWA v3.2.0 198 entries）；v3.0.0 里程碑与 Narrator 补丁（2026-12-21，前端 125/125、exe 68,096 B）；2026-12-23 DPI 热修（68,608 B / `750e9b7f…`）。这些版本值均已被上方 v3.5 全量发版取代。
>
> **历史状态（2026-12-22 v3.2.0 发布收口，仅追溯）**：exe 68,096 B / SHA-256 `e0236e1c01f0fae3b713dffd608063e3bdf4d277832d86a08c53e9c047111f16`；前端 131/131；`v3.2.0.zip` 198 entries / 35,552,462 B；均已被上方 v3.2.1 取代。
>
> **历史状态（2026-12-21 晚，v3.0.0 里程碑 + Narrator 走查补丁，仅追溯）**：当时 `../烬誓之旅/烬誓之旅.exe`（68,096 B，SHA-256 `8a6ada25c7352596c041b519fc63e29bb1ca2d39739c5c7da6e00bb871f8537e`）与 `../烬誓之旅/game/` 为 125/125 文件同步；补丁后未复跑两阶段冒烟（里程碑基线已 PASS）。这些版本值已被 v3.2.0 发布收口取代。

> **历史记录 · 人工测试热修（2026-12-23 20:51，仅追溯）**：为修复设置弹窗在 125% 系统缩放下被 Windows 位图拉伸发虚的问题，桌面壳 `Program.cs` 声明 Per-Monitor V2 DPI 感知并按系统缩放换算初始窗口尺寸；`烬誓之旅.exe` 当时替换为 **68,608 B / SHA-256 `750e9b7f66a5d1713970abbd12e65f2297db426888dd614005a4e26aa6cd3bc8`**，前端 `game/` 未改动（仍 131/131）。后续 v3.5 全量发版已按 `build.ps1` 重建并更新了正式验收记录与 PWA 离线包。

## 产物
- 输出目录：`..\烬誓之旅\`
  - `烬誓之旅.exe`（约 68 KB，窗口 / 导航拦截 / 全屏 / 测试钩子）
  - `game\`（构建时从 `..\game` 复制的运行所需前端：`index.html`、`src\`、`assets\`、`manifest.webmanifest`；纯单机，不含云端 `api.js`）
  - `Microsoft.Web.WebView2.Core.dll` / `Microsoft.Web.WebView2.WinForms.dll` / `WebView2Loader.dll`（WebView2 SDK 1.0.4402.50）
  - `app.ico`、`使用说明.txt`
- 存档与用户数据：`..\烬誓之旅\save-data\`（WebView2 `UserDataFolder` 显式指定，位于 `卡牌战斗` 文件夹内；删除它即重置存档、设置、成就、历史）

> 不能只拷 `烬誓之旅.exe` 单个文件；必须保留整个 `烬誓之旅` 目录结构。

## 构建

```powershell
# 从仓库根目录执行（desktop 的上一级）
pwsh -NoProfile -ExecutionPolicy Bypass -File .\desktop\build.ps1
```

- 依赖：Windows 自带 `.NET Framework 4.x` 编译器 `C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe`；`desktop\lib\` 已内置 WebView2 引用 DLL。
- 运行依赖：Microsoft Edge WebView2 Runtime（Win10/11 一般已预装）。
- 重新构建会保留已有 `save-data\`，只替换 `game\` 与可执行文件。

## 实机冒烟测试

桌面壳内置测试模式（直接运行打包后的 exe，使用真实 WebView2 渲染并截图）：

```powershell
$root = Split-Path -Parent $PSScriptRoot   # 仓库根目录
$exe = Join-Path $root '烬誓之旅\烬誓之旅.exe'
# 阶段 1：全新存档，标题 → 地图 → 首战 → 出牌 → 写存档
Start-Process $exe -ArgumentList '--smoke-test=C:\temp\cb-exe-test','--smoke-phase=1' -Wait
# 阶段 2：同一 exe 重启，读取存档并继续征程
Start-Process $exe -ArgumentList '--smoke-test=C:\temp\cb-exe-test','--smoke-phase=2' -Wait
Get-Content C:\temp\cb-exe-test\phase1-result.txt,C:\temp\cb-exe-test\phase2-result.txt
```

结果与截图（`phase1-title/map/battle/played.png`、`phase2-boot/resumed.png`）输出到 `--smoke-test` 指定目录。**请把整个 `烬誓之旅/` 复制到临时目录并排除/不复制 `save-data` 后再跑两阶段冒烟，勿删除正式 `save-data`**；`--smoke-test` 目录须可写（如 AppData 临时目录受策略限制，可改用项目内临时目录并在测后清理）。

> **历史记录 · v3.2.1 最终发布收口验证（2026-12-23，已被 v3.5 取代）**：当时 `build.ps1` 重建 exe 68,096 B / SHA-256 `c87ded252b6ee79e8542b1ef187a705078f30c62391aa0fe49f5f59b0c57b484`，前端 131/131 SHA-256 一致；临时整包副本（不含 `save-data`）两阶段冒烟：phase1 exit 0 `PASS|combined`、phase2 exit 0 `PASS|save=true prompt=true resumed=true battle=true map=false settingsLang=zh errors=`；使用说明已同步 v3.2.1。详见 `../文档/现行文档/03_全面测试报告_卡牌战斗.md` §13.6。
>
> **v3.2.0 发布收口验证（2026-12-22，历史）**：`build.ps1` 重建 exe 68,096 B / SHA-256 `e0236e1c01f0fae3b713dffd608063e3bdf4d277832d86a08c53e9c047111f16`，前端 131/131 SHA-256 一致；两阶段冒烟 phase1 `PASS|combined`、phase2 `PASS|save=true prompt=true resumed=true battle=true map=true settingsLang=zh errors=`。
>
> **历史记录（仅追溯）· Narrator 补丁同步（2026-12-21 晚）**：修复 `game/src/ui/input.js`、`index.html`、`src/ui/render.js`、`src/ui/v26.js`、`src/ui/v30-story.js`、`src/flow/meta.js` 后重新执行 `build.ps1`，`烬誓之旅.exe` 68,096 B、SHA-256 `8a6ada25c7352596c041b519fc63e29bb1ca2d39739c5c7da6e00bb871f8537e`；`game/` ↔ `烬誓之旅/game/` 前端 125/125 SHA-256 一致；未复跑两阶段冒烟（按约定留待正式发版）。
>
> **里程碑最终同步验证（2026-12-21 晚，#19 / #24 / #23 / #22）**：重新执行 `build.ps1` 后，`烬誓之旅.exe`（68,096 B，SHA-256 `6a796ea352cc676c0c7253e7e0c351e87280aa56e46b0e0591a70c6746898395`）与 `烬誓之旅/game/` 为最终源码（`使用说明.txt` 同步）；临时整包副本清档两阶段冒烟：phase1 exit=0 `PASS|combined`（title/map true、手牌 4、能量 3、敌 60、play、lang true/true、saved true、errs 0）、phase2 exit=0 `PASS|save=true prompt=true resumed=true battle=true map=false settingsLang=zh errors=`；`game/` ↔ `烬誓之旅/game/` 前端 `index/manifest/src/assets` **125/125** SHA-256 一致（0 缺失 / 0 多出；`sw.js` 为浏览器 PWA 专用不复制），测试临时包与 `save-data` 已清理。冒烟钩子已适配 v3.0 公告与 v3.1 开场 / 续局剧情层（`desktop/Program.cs` 关闭 notice 后设 `window.__CB_NO_STORY__=true`）。
>
> **v2.7.0 版本末期收口同步验证（2026-12-20）**：`烬誓之旅.exe`（67,584 B）与 `烬誓之旅/game/` 为 v2.7.0；清档两阶段冒烟 phase1 = `PASS|combined`、phase2 = `PASS|save=true prompt=true resumed=true battle=true map=false settingsLang=zh errors=`；前端 82/82 SHA-256 一致。提示：`--smoke-test` 目录需可写（若 `C:\temp` 无写入权限可改用项目内临时目录并在测后清理）。

## 设计要点

- `saveDir = <exe 所在目录>\save-data`，通过 `CoreWebView2Environment.CreateAsync(null, saveDir, null)` 强制 WebView2 所有配置与 `localStorage` 落到该目录。
- `NavigationStarting` 只允许 `file:`；`NewWindowRequested` 全部取消；关闭 DevTools、右键菜单、状态栏、浏览器加速键。
- 窗口默认 1600×1000（按屏幕工作区收敛），最小 1000×640，`F11` 切换全屏；任务栏图标 `app.ico`。
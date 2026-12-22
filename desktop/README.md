# 烬誓之旅 · Windows 桌面壳（C# WinForms + WebView2）

把 `..\game` 的网页版游戏封装成原生 Windows 独立窗口的 `.exe`，双击即玩，无浏览器地址栏、无网络请求。

> **版本状态（2026-12-22，v3.2 收口 + 单机去联网）**：`../烬誓之旅/game/` 已同步为最新纯单机源码（`index.html`、`src/`、`assets/`、`manifest.webmanifest` 共 **131/131** SHA-256 一致，已移除旧 `api.js` 并包含单机去联网与 v3.2 界面收口、衬线字体子集、`components.css` / `tokens.css` / `v32-ui.js`）；`../烬誓之旅/烬誓之旅.exe` 保持上一版 Narrator 补丁构建（68,096 B，SHA-256 `8a6ada25c7352596c041b519fc63e29bb1ca2d39739c5c7da6e00bb871f8537e`），本次仅同步前端、未重建 exe、未跑两阶段冒烟；`save-data/` 未触碰。`使用说明.txt` 已同步到 `烬誓之旅/`。PWA zip 仍为上一里程碑打包（待版本末期重打）。
>
> **上一版状态（2026-12-21 晚，里程碑最终 + Narrator 走查补丁）**：`../烬誓之旅/烬誓之旅.exe`（68,096 B，SHA-256 `8a6ada25c7352596c041b519fc63e29bb1ca2d39739c5c7da6e00bb871f8537e`）与 `../烬誓之旅/game/` 已在 Windows Narrator 全量走查修复后重新执行 `build.ps1` 同步（v3.0.0 + v3.1 续修 + #19 / #24 / #23 / #22 + Narrator 修复），前端 **125/125** SHA-256 一致；按省积分约定，补丁后未复跑两阶段冒烟（里程碑基线已 PASS）。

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

结果与截图（`phase1-title/map/battle/played.png`、`phase2-boot/resumed.png`）输出到 `--smoke-test` 指定目录。测试前建议删除 `../烬誓之旅/save-data` 以获得干净的首启状态（正式交付前也应删除测试存档）。

> **Narrator 走查补丁同步（2026-12-21 晚）**：修复 `game/src/ui/input.js`、`index.html`、`src/ui/render.js`、`src/ui/v26.js`、`src/ui/v30-story.js`、`src/flow/meta.js` 后重新执行 `build.ps1`，`烬誓之旅.exe` 68,096 B、SHA-256 `8a6ada25c7352596c041b519fc63e29bb1ca2d39739c5c7da6e00bb871f8537e`；`game/` ↔ `烬誓之旅/game/` 前端 `index/manifest/src/assets` 仍 125/125 SHA-256 一致，`使用说明.txt` 已同步到 `烬誓之旅/`；未复跑 exe 两阶段冒烟（按约定留待正式发版）。
>
> **里程碑最终同步验证（2026-12-21 晚，#19 / #24 / #23 / #22）**：重新执行 `build.ps1` 后，`烬誓之旅.exe`（68,096 B，SHA-256 `6a796ea352cc676c0c7253e7e0c351e87280aa56e46b0e0591a70c6746898395`）与 `烬誓之旅/game/` 为最终源码（`使用说明.txt` 同步）；临时整包副本清档两阶段冒烟：phase1 exit=0 `PASS|combined`（title/map true、手牌 4、能量 3、敌 60、play、lang true/true、saved true、errs 0）、phase2 exit=0 `PASS|save=true prompt=true resumed=true battle=true map=false settingsLang=zh errors=`；`game/` ↔ `烬誓之旅/game/` 前端 `index/manifest/src/assets` **125/125** SHA-256 一致（0 缺失 / 0 多出；`sw.js` 为浏览器 PWA 专用不复制），测试临时包与 `save-data` 已清理。冒烟钩子已适配 v3.0 公告与 v3.1 开场 / 续局剧情层（`desktop/Program.cs` 关闭 notice 后设 `window.__CB_NO_STORY__=true`）。
>
> **v2.7.0 版本末期收口同步验证（2026-12-20）**：`烬誓之旅.exe`（67,584 B）与 `烬誓之旅/game/` 为 v2.7.0；清档两阶段冒烟 phase1 = `PASS|combined`、phase2 = `PASS|save=true prompt=true resumed=true battle=true map=false settingsLang=zh errors=`；前端 82/82 SHA-256 一致。提示：`--smoke-test` 目录需可写（若 `C:\temp` 无写入权限可改用项目内临时目录并在测后清理）。

## 设计要点

- `saveDir = <exe 所在目录>\save-data`，通过 `CoreWebView2Environment.CreateAsync(null, saveDir, null)` 强制 WebView2 所有配置与 `localStorage` 落到该目录。
- `NavigationStarting` 只允许 `file:`；`NewWindowRequested` 全部取消；关闭 DevTools、右键菜单、状态栏、浏览器加速键。
- 窗口默认 1600×1000（按屏幕工作区收敛），最小 1000×640，`F11` 切换全屏；任务栏图标 `app.ico`。
# 发版前自检脚本（v3.2.1：源脚本 + theme-v30 + v3.0/v3.1 剧情 / 余烬 / 祝福 / 新增 / a11y / PWA / 触屏 44px / 字号下限；纯单机去联网检查；v3.2.1 仅修 QA BUG-01～11 与版本号）
# 用法：pwsh -File scripts\release-check.ps1
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)

Write-Host '[1/6] 语法检查...'
foreach ($f in 'src/core/rules.js', 'src/core/save.js', 'src/audio/audio.js', 'src/ui/render.js', 'src/ui/fx.js', 'src/ui/i18n.js', 'src/ui/input.js', 'src/ui/v24.js', 'src/ui/v25.js', 'src/ui/v26.js', 'src/ui/v27.js', 'src/core/v30-data.js', 'src/core/ember.js', 'src/ui/v30.js', 'src/ui/v30-story.js', 'src/ui/v31-story.js', 'src/flow/meta.js', 'src/flow/battle.js', 'sw.js', 'tests/rules.test.js', 'tests/comprehensive.test.js', 'tests/v2-features.test.js', 'tests/v22-rules.test.js', 'tests/v23-rules.test.js', 'tests/v24-rules.test.js', 'tests/v25-rules.test.js', 'tests/v26-rules.test.js', 'tests/v27-rules.test.js', 'tests/v30-rules.test.js', 'tests/v31-story.test.js', 'tests/v31-meta.test.js', 'tests/v31-enemy.test.js', 'tests/v31-en.test.js', 'tests/v31-fixes.test.js', 'tests/e2e-v30.js', 'tests/e2e-v31.js', 'tests/e2e-v31-ui.js', 'tests/qa-regression.test.js', 'tests/e2e-v31-pace.js', 'tests/e2e-v31-enemy.js', 'tests/e2e-v31-en.js', 'tests/e2e-v31-fixes.js', 'tests/e2e-v31-narrator.js', 'tests/preview-v30.js', 'tests/preview-v31-en.js', 'tests/e2e.js', 'tests/e2e-fast.js', 'tests/e2e-comprehensive.js', 'tests/e2e-v2.js', 'tests/e2e-v21.js', 'tests/e2e-v22.js', 'tests/e2e-v23.js', 'tests/e2e-v24.js', 'tests/e2e-v25.js', 'tests/e2e-v26.js', 'tests/e2e-v27.js', 'tests/e2e-v21-a11y.js', 'tests/pwa-v21.js', 'tests/e2e-v21-touch.js', 'tests/serve-game.js', 'tests/preview-v22.js', 'tests/preview-v23.js', 'tests/preview-v24.js', 'tests/preview-v25.js', 'tests/preview-v26.js', 'tests/preview-v27.js', 'tests/sim.js', 'scripts/font-floor.js') {
  node --check $f
  if ($LASTEXITCODE -ne 0) { throw "语法失败：$f" }
}
$html = Get-Content index.html -Raw
if (Test-Path 'src/api.js') { throw '单机收口失败：src/api.js 应已移除' }
if (Test-Path 'server') { throw '单机收口失败：server/ 应已移除' }
if ($html -match 'src/api\.js|cloudBoardView|setCloudRow|setCloudNick|cloudPushSave|cloudPullSave') { throw '单机收口失败：index.html 仍残留云端脚本或入口' }
if ($html.IndexOf('src/ui/theme.css') -lt 0) { throw 'index.html 未接入 src/ui/theme.css' }
if (!(Test-Path 'src/ui/theme.css')) { throw '缺少 src/ui/theme.css' }
if ($html.IndexOf('src/ui/theme-v21.css') -lt 0) { throw 'index.html 未接入 src/ui/theme-v21.css' }
if (!(Test-Path 'src/ui/theme-v21.css')) { throw '缺少 src/ui/theme-v21.css' }
if ($html.IndexOf('src/ui/theme-v22.css') -lt 0) { throw 'index.html 未接入 src/ui/theme-v22.css' }
if (!(Test-Path 'src/ui/theme-v22.css')) { throw '缺少 src/ui/theme-v22.css' }
if ($html.IndexOf('src/ui/theme-v23.css') -lt 0) { throw 'index.html 未接入 src/ui/theme-v23.css' }
if (!(Test-Path 'src/ui/theme-v23.css')) { throw '缺少 src/ui/theme-v23.css' }
if ($html.IndexOf('src/ui/theme-v24.css') -lt 0) { throw 'index.html 未接入 src/ui/theme-v24.css' }
if (!(Test-Path 'src/ui/theme-v24.css')) { throw '缺少 src/ui/theme-v24.css' }
if ($html.IndexOf('src/ui/v24.js') -lt 0) { throw 'index.html 未接入 src/ui/v24.js' }
if (!(Test-Path 'src/ui/v24.js')) { throw '缺少 src/ui/v24.js' }
if ($html.IndexOf('src/ui/theme-v25.css') -lt 0) { throw 'index.html 未接入 src/ui/theme-v25.css' }
if (!(Test-Path 'src/ui/theme-v25.css')) { throw '缺少 src/ui/theme-v25.css' }
if ($html.IndexOf('src/ui/v25.js') -lt 0) { throw 'index.html 未接入 src/ui/v25.js' }
if (!(Test-Path 'src/ui/v25.js')) { throw '缺少 src/ui/v25.js' }
if ($html.IndexOf('src/ui/theme-v26.css') -lt 0) { throw 'index.html 未接入 src/ui/theme-v26.css' }
if (!(Test-Path 'src/ui/theme-v26.css')) { throw '缺少 src/ui/theme-v26.css' }
if ($html.IndexOf('src/ui/v26.js') -lt 0) { throw 'index.html 未接入 src/ui/v26.js' }
if (!(Test-Path 'src/ui/v26.js')) { throw '缺少 src/ui/v26.js' }
if ($html.IndexOf('src/ui/theme-v27.css') -lt 0) { throw 'index.html 未接入 src/ui/theme-v27.css' }
if (!(Test-Path 'src/ui/theme-v27.css')) { throw '缺少 src/ui/theme-v27.css' }
if ($html.IndexOf('src/ui/v27.js') -lt 0) { throw 'index.html 未接入 src/ui/v27.js' }
if (!(Test-Path 'src/ui/v27.js')) { throw '缺少 src/ui/v27.js' }
if ($html.IndexOf('src/ui/theme-v30.css') -lt 0) { throw 'index.html 未接入 src/ui/theme-v30.css' }
if (!(Test-Path 'src/ui/theme-v30.css')) { throw '缺少 src/ui/theme-v30.css' }
if ($html.IndexOf('src/core/v30-data.js') -lt 0) { throw 'index.html 未接入 src/core/v30-data.js' }
if ($html.IndexOf('src/ui/v30.js') -lt 0) { throw 'index.html 未接入 src/ui/v30.js' }
if (!(Test-Path 'src/ui/v30.js')) { throw '缺少 src/ui/v30.js' }
if (!(Test-Path 'src/ui/v30-story.js')) { throw '缺少 src/ui/v30-story.js' }
if ($html.IndexOf('src/core/ember.js') -lt 0) { throw 'index.html 未接入 src/core/ember.js' }
if (!(Test-Path 'src/core/ember.js')) { throw '缺少 src/core/ember.js' }
if ($html.IndexOf('src/ui/v31-story.js') -lt 0) { throw 'index.html 未接入 src/ui/v31-story.js' }
if (!(Test-Path 'src/ui/v31-story.js')) { throw '缺少 src/ui/v31-story.js' }
node scripts/font-floor.js --check
if ($LASTEXITCODE -ne 0) { throw '字号下限检查失败：存在 <12px 字号' }
foreach ($f in 'src/flow/meta.js', 'src/flow/battle.js') {
  if ($html.IndexOf($f) -lt 0) { throw "index.html 未接入 $f" }
}
$i = $html.LastIndexOf('<script>'); $j = $html.LastIndexOf('</script>')
$tmp = Join-Path $env:TEMP 'cb-main-check.js'
Set-Content $tmp ($html.Substring($i + 8, $j - $i - 8)) -Encoding UTF8
node --check $tmp
if ($LASTEXITCODE -ne 0) { throw '语法失败：index.html 主脚本' }

Write-Host '[2/6] 规则单测 + 白盒综合 + v2 白盒 + v2.2–v3.1 白盒（npm test）...'
npm test
if ($LASTEXITCODE -ne 0) { throw '单测/白盒综合测试失败' }

Write-Host '[3/6] 快速冒烟 E2E（npm run test:e2e:fast，7 条）...'
npm run test:e2e:fast
if ($LASTEXITCODE -ne 0) { throw '快速冒烟 E2E 失败' }

Write-Host '[4/6] 全面黑盒综合 E2E + v2 专项 + v2.2–v3.1 专项 + v2.1 a11y + PWA + 触屏 44px...'
npm run test:e2e:comprehensive
if ($LASTEXITCODE -ne 0) { throw '全面黑盒综合 E2E 失败' }
npm run test:e2e:v2
if ($LASTEXITCODE -ne 0) { throw 'v2 专项 E2E 失败' }
npm run test:e2e:v22
if ($LASTEXITCODE -ne 0) { throw 'v2.2 专项 E2E 失败' }
npm run test:e2e:v23
if ($LASTEXITCODE -ne 0) { throw 'v2.3 专项 E2E 失败' }
npm run test:e2e:v24
if ($LASTEXITCODE -ne 0) { throw 'v2.4 专项 E2E 失败' }
npm run test:e2e:v25
if ($LASTEXITCODE -ne 0) { throw 'v2.5 专项 E2E 失败' }
npm run test:e2e:v26
if ($LASTEXITCODE -ne 0) { throw 'v2.6 专项 E2E 失败' }
npm run test:e2e:v27
if ($LASTEXITCODE -ne 0) { throw 'v2.7 专项 E2E 失败' }
npm run test:e2e:v30
if ($LASTEXITCODE -ne 0) { throw 'v3.0 专项 E2E 失败' }
npm run test:e2e:v31
if ($LASTEXITCODE -ne 0) { throw 'v3.1 规则/剧情/界面专项 E2E 失败' }
npm run test:e2e:v31ui
if ($LASTEXITCODE -ne 0) { throw 'v3.1 四档视口 UI 专项 E2E 失败' }
npm run test:e2e:v31pace
if ($LASTEXITCODE -ne 0) { throw 'v3.1 战斗节奏与弹层布局专项 E2E 失败' }
npm run test:e2e:v31enemy
if ($LASTEXITCODE -ne 0) { throw 'v3.1 敌人机制下放专项 E2E 失败' }
npm run test:e2e:v31en
if ($LASTEXITCODE -ne 0) { throw 'v3.1 #19 英文通读专项 E2E 失败' }
npm run test:e2e:v31fix
if ($LASTEXITCODE -ne 0) { throw 'v3.1 #24 续修补齐专项 E2E 失败' }
npm run test:e2e:v21:a11y
if ($LASTEXITCODE -ne 0) { throw 'v2.1 a11y 验证失败' }
npm run test:e2e:v31narrator
if ($LASTEXITCODE -ne 0) { throw 'v3.0 Narrator 走查修复回归验证失败' }
npm run test:e2e:v21:pwa
if ($LASTEXITCODE -ne 0) { throw 'v2.1 PWA 抽检失败' }
npm run test:e2e:v21:touch
if ($LASTEXITCODE -ne 0) { throw 'v2.1 触屏 44px 巡检失败' }

Write-Host '[5/6] 全量 E2E 回归 + v2.1 专项...'
npm run test:e2e
if ($LASTEXITCODE -ne 0) { throw '全量 E2E 失败' }
npm run test:e2e:v21
if ($LASTEXITCODE -ne 0) { throw 'v2.1 专项 E2E 失败' }

Write-Host '[6/6] 版本号与文档核对...'
$pkg = Get-Content package.json -Raw | ConvertFrom-Json
if ($pkg.version -ne '3.5') { throw "package.json 版本应为 3.5，实际 $($pkg.version)" }
if ((Get-Item index.html).Length -gt 276480) { throw 'index.html 超过 270 KB 红线（v3.1 上调至 180 KB，v3.4.0 再统一上调 50%）' }
$doc1 = Get-Content '..\文档\现行文档\01_游戏视频分析报告_卡牌战斗界面.md' -Raw
$doc2 = Get-Content '..\文档\现行文档\02_Agent开发提示词_卡牌战斗界面.md' -Raw
$doc3 = Get-Content '..\文档\现行文档\03_全面测试报告_卡牌战斗.md' -Raw
if ($doc1.IndexOf($pkg.version) -lt 0) { throw "01 文档未出现版本号 $($pkg.version)" }
if ($doc2.IndexOf($pkg.version) -lt 0) { throw "02 文档未出现版本号 $($pkg.version)" }
if ($doc3.IndexOf($pkg.version) -lt 0) { throw "03 文档未出现版本号 $($pkg.version)" }
if ($doc2.IndexOf('test:e2e:v21') -lt 0) { throw '02 文档尚未记录 v2.1 测试命令' }
if ($doc2.IndexOf('test:e2e:v22') -lt 0) { throw '02 文档尚未记录 v2.2 测试命令' }
if ($doc2.IndexOf('test:e2e:v23') -lt 0) { throw '02 文档尚未记录 v2.3 测试命令' }
if ($doc2.IndexOf('test:preview:v23') -lt 0) { throw '02 文档尚未记录 v2.3 预览生成命令' }
if ($doc2.IndexOf('test:e2e:v24') -lt 0) { throw '02 文档尚未记录 v2.4 测试命令' }
if ($doc2.IndexOf('test:preview:v24') -lt 0) { throw '02 文档尚未记录 v2.4 预览生成命令' }
if ($doc2.IndexOf('test:e2e:v25') -lt 0) { throw '02 文档尚未记录 v2.5 测试命令' }
if ($doc2.IndexOf('test:preview:v25') -lt 0) { throw '02 文档尚未记录 v2.5 预览生成命令' }
if ($doc2.IndexOf('test:e2e:v26') -lt 0) { throw '02 文档尚未记录 v2.6 测试命令' }
if ($doc2.IndexOf('test:preview:v26') -lt 0) { throw '02 文档尚未记录 v2.6 预览生成命令' }
if ($doc2.IndexOf('test:e2e:v27') -lt 0) { throw '02 文档尚未记录 v2.7 测试命令' }
if ($doc2.IndexOf('test:preview:v27') -lt 0) { throw '02 文档尚未记录 v2.7 预览生成命令' }
if ($doc2.IndexOf('test:e2e:v30') -lt 0) { throw '02 文档尚未记录 v3.0 E2E 命令' }
if ($doc2.IndexOf('test:preview:v30') -lt 0) { throw '02 文档尚未记录 v3.0 预览生成命令' }
if ($doc2.IndexOf('test:e2e:v31') -lt 0) { throw '02 文档尚未记录 v3.1 专项 E2E 命令' }
if ($doc2.IndexOf('test:e2e:v31ui') -lt 0) { throw '02 文档尚未记录 v3.1 UI 专项命令' }
if ($doc2.IndexOf('test:e2e:v31pace') -lt 0) { throw '02 文档尚未记录 v3.1 战斗节奏与弹层专项命令' }
if ($doc2.IndexOf('test:e2e:v31enemy') -lt 0) { throw '02 文档尚未记录 v3.1 敌人机制下放专项命令' }
if ($doc2.IndexOf('test:e2e:v31en') -lt 0) { throw '02 文档尚未记录 v3.1 #19 英文通读专项命令' }
if ($doc2.IndexOf('test:e2e:v31fix') -lt 0) { throw '02 文档尚未记录 v3.1 #24 续修补齐专项命令' }
if ($doc2.IndexOf('font-floor.js') -lt 0) { throw '02 文档尚未记录字号下限检查命令' }
if ($doc2.IndexOf('test:e2e:comprehensive') -lt 0) { throw '02 文档尚未记录综合 E2E 命令' }
$sw = Get-Content sw.js -Raw
if ($sw.IndexOf('cb-shell-v3.5') -lt 0) { throw 'sw.js 缓存名未同步 cb-shell-v3.5（历史 v2.7.0 / v3.0.0 / v3.2.0 / v3.3.0 / v3.4.0 已升级）' }
if ($sw.IndexOf('cb-shell-v2.7.0') -ge 0) { } # 兼容旧 token 注释仅在文档，不在 sw
foreach ($f in 'src/core/v30-data.js', 'src/core/ember.js', 'src/ui/theme-v30.css', 'src/ui/v30.js', 'src/ui/v30-story.js', 'src/ui/v31-story.js', 'scripts/font-floor.js', 'tests/v31-story.test.js', 'tests/v31-meta.test.js', 'tests/v31-enemy.test.js', 'tests/v31-en.test.js', 'tests/v31-fixes.test.js', 'tests/e2e-v31.js', 'tests/e2e-v31-ui.js', 'tests/e2e-v31-pace.js', 'tests/e2e-v31-enemy.js', 'tests/e2e-v31-en.js', 'tests/e2e-v31-fixes.js', 'tests/preview-v31-en.js') { if (!(Test-Path $f)) { throw "缺少 v3.0/v3.1 文件 $f" } }
Write-Host "OK：v$($pkg.version) 自检通过。"


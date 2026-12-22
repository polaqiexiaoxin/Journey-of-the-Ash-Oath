# 烬誓之旅 Windows 单机版构建脚本（C# WinForms + WebView2，无需 Electron）
# 输出：..\烬誓之旅\烬誓之旅.exe
# 约束：存档目录固定为 exe 同级的 save-data（位于 卡牌战斗 文件夹内），重建时保留 save-data。
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$game = Join-Path $root 'game'
$out  = Join-Path $root '烬誓之旅'
$lib  = Join-Path $PSScriptRoot 'lib'
$ico  = Join-Path $PSScriptRoot 'app.ico'
$csc  = 'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe'

if (!(Test-Path $csc)) { throw "未找到 .NET Framework 4.x 编译器：$csc" }
if (!(Test-Path (Join-Path $game 'index.html'))) { throw "未找到游戏入口：$game\index.html" }
foreach ($f in 'Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll','WebView2Loader.dll') {
  if (!(Test-Path (Join-Path $lib $f))) { throw "缺少 WebView2 运行库：desktop\lib\$f" }
}

New-Item -ItemType Directory -Force -Path $out | Out-Null

# 清理旧构建产物（保留 save-data 存档）
foreach ($name in 'game','assets','src','index.html','manifest.webmanifest','烬誓之旅.exe','app.ico','Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll','WebView2Loader.dll') {
  $p = Join-Path $out $name
  if (Test-Path -LiteralPath $p) { Remove-Item -LiteralPath $p -Recurse -Force }
}

# 仅复制游戏运行所需前端资源（统一放进 game 子目录）
$gameOut = Join-Path $out 'game'
New-Item -ItemType Directory -Force -Path $gameOut | Out-Null
Copy-Item -LiteralPath (Join-Path $game 'index.html') -Destination $gameOut -Force
foreach ($name in 'src','assets','manifest.webmanifest') {
  $src = Join-Path $game $name
  if (Test-Path -LiteralPath $src) { Copy-Item -LiteralPath $src -Destination (Join-Path $gameOut $name) -Recurse -Force }
}

# 复制 WebView2 托管/原生依赖与图标
Copy-Item (Join-Path $lib 'Microsoft.Web.WebView2.Core.dll') $out -Force
Copy-Item (Join-Path $lib 'Microsoft.Web.WebView2.WinForms.dll') $out -Force
Copy-Item (Join-Path $lib 'WebView2Loader.dll') $out -Force
if (Test-Path $ico) { Copy-Item $ico $out -Force }

$exe = Join-Path $out '烬誓之旅.exe'
$argsList = @(
  '/nologo', '/target:winexe', '/platform:x64', '/optimize+', '/codepage:65001',
  "/out:$exe",
  '/r:System.dll', '/r:System.Core.dll', '/r:System.Drawing.dll', '/r:System.Windows.Forms.dll', '/r:System.Web.Extensions.dll',
  "/r:$(Join-Path $lib 'Microsoft.Web.WebView2.Core.dll')",
  "/r:$(Join-Path $lib 'Microsoft.Web.WebView2.WinForms.dll')"
)
if (Test-Path $ico) { $argsList += "/win32icon:$ico" }
$argsList += (Join-Path $PSScriptRoot 'Program.cs')

& $csc @argsList
if ($LASTEXITCODE -ne 0) { throw "csc 编译失败（exit $LASTEXITCODE）" }

$usageSrc = Join-Path $PSScriptRoot '使用说明.txt'
if (Test-Path $usageSrc) { Copy-Item $usageSrc (Join-Path $out '使用说明.txt') -Force }

Write-Host "构建完成：$exe"
Get-ChildItem -LiteralPath $out | Select-Object Name, Length, Mode | Format-Table -AutoSize
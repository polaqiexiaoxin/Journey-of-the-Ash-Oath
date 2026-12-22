# EmberOath Serif 子集字体报告

- 字体族：Noto Serif SC（SIL Open Font License 1.1，见同目录 `OFL.txt`）
- 实例化字重：700（Bold）
- 源文件：`NotoSerifSC-VF.ttf`（Google Fonts 发行版）
- 输出：`EmberOathSerif-700-subset.woff2`，体积 184.9 KB（上限 200 KB）
- 扫描范围：`index.html`、`manifest.webmanifest`、`src/core/v30-data.js`、`src/core/rules.js`、`src/core/ember.js`（共 5 个文件，覆盖标题页/卡名/敌人名/遗物名/剧情入口与结局标题；支线长文回退系统宋体）
- 字符集：1180 个字符，其中汉字 961 个；ASCII 可打印区与常用标点全量包含
- 覆盖率：核心文案源中全部非控制字符均已包含；其余界面文案回退到系统宋体，不会出现豆腐块
- 使用位置：`--font-display-serif`（标题页「烬誓之旅」与角色名、战后抉择、遗物商栈、章节/幕间/结局大标题）
- 回退链：`"EmberOath Serif", "Noto Serif SC", "Source Han Serif SC", "Songti SC", "STSong", "SimSun", serif`

## 重新构建

```powershell
python -m pip install fonttools brotli
node tools/build-font-subset.mjs
```

> 运行时不需要 Python/fontTools；woff2 已随仓库提交。修改了界面文案后重新运行即可刷新子集。

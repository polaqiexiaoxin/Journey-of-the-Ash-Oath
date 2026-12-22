#!/usr/bin/env node
/**
 * 烬誓之旅 · 标题衬线字体子集构建脚本（v3.2 UI 精修）
 *
 * 做三件事：
 *   1) 扫描 game/index.html + game/src 下所有 js/css，收集实际出现的字符；
 *   2) 调用 tools/font_subset.py（fontTools + brotli）把 Noto Serif SC 可变字体
 *      实例化为 wght=700 并裁成本项目字符子集（woff2），输出到 src/ui/fonts/；
 *   3) 生成 SUBSET.md 覆盖率报告（总字符数 / 命中数 / 体积 / 来源）。
 *
 * 依赖（只需在构建字体时安装一次）：
 *   python -m pip install fonttools brotli
 * 用法：
 *   node tools/build-font-subset.mjs            # 用系统默认字体路径
 *   EO_SERIF_SRC=D:\path\NotoSerifSC-VF.ttf node tools/build-font-subset.mjs
 *
 * 说明：生成的 woff2 已随仓库提交，运行游戏不需要 Python/fontTools。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const GAME = path.resolve(__dirname, '..');
const OUT_DIR = path.join(GAME, 'src', 'ui', 'fonts');
const CHARSET_FILE = path.join(OUT_DIR, 'charset.txt');
const OUT_WOFF2 = path.join(OUT_DIR, 'EmberOathSerif-700-subset.woff2');
const SRC_CANDIDATES = [
  process.env.EO_SERIF_SRC,
  'C:\\Windows\\Fonts\\NotoSerifSC-VF.ttf',
  '/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc',
  '/System/Library/Fonts/Supplemental/Songti.ttc'
].filter(Boolean);

function asciiChars() {
  let s = '';
  for (let c = 0x20; c <= 0x7e; c++) s += String.fromCharCode(c);
  return s;
}
const EXTRA = '×÷±→←↑↓·—–…「」『』《》〈〉【】（）〔〕“”‘’、。，；：？！～｜／＋－＝％＆＊＃＠';

/* 字集只取「标题/卡名/敌人名/剧情标题」所在的核心文案源：标题页、规则、数据与余烬档案。
   其余界面文案由系统宋体/Source Han Serif 回退，避免把整套 UI 文案都打进标题字体（≤200KB）。 */
const CORE_SOURCES = [
  'index.html',
  'manifest.webmanifest',
  'src/core/v30-data.js',
  'src/core/rules.js',
  'src/core/ember.js'
];

function collectFiles() {
  return CORE_SOURCES.map((p) => path.join(GAME, p)).filter((f) => fs.existsSync(f));
}

function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const files = collectFiles();
  const seen = new Set();
  for (const ch of asciiChars() + EXTRA) seen.add(ch);
  let sourceBytes = 0;
  for (const f of files) {
    const txt = fs.readFileSync(f, 'utf8');
    sourceBytes += Buffer.byteLength(txt, 'utf8');
    for (const ch of txt) {
      const cp = ch.codePointAt(0);
      if (cp < 0x20) continue;
      seen.add(ch);
    }
  }
  const chars = Array.from(seen).sort((a, b) => a.codePointAt(0) - b.codePointAt(0));
  const text = chars.join('');
  fs.writeFileSync(CHARSET_FILE, text, 'utf8');
  const cjk = chars.filter((c) => /[\u3400-\u9fff]/.test(c));
  console.log('[font-subset] 扫描文件 ' + files.length + ' 个 / ' + (sourceBytes / 1024).toFixed(0) + ' KB');
  console.log('[font-subset] 字符集 ' + chars.length + ' 个（其中汉字 ' + cjk.length + ' 个）→ ' + path.relative(GAME, CHARSET_FILE));

  const src = SRC_CANDIDATES.find((p) => fs.existsSync(p));
  if (!src) {
    console.error('[font-subset] 未找到源字体（NotoSerifSC-VF.ttf），可用 EO_SERIF_SRC 指定路径');
    process.exit(2);
  }
  const py = path.join(GAME, 'tools', 'font_subset.py');
  const r = spawnSync('python', [py, src, CHARSET_FILE, OUT_WOFF2], { stdio: 'inherit', env: process.env });
  if (r.status !== 0) {
    console.error('[font-subset] 构建失败：请先执行 python -m pip install fonttools brotli');
    process.exit(r.status || 1);
  }
  const { size } = fs.statSync(OUT_WOFF2);
  console.log('[font-subset] 输出 ' + path.relative(GAME, OUT_WOFF2) + ' · ' + (size / 1024).toFixed(1) + ' KB');

  const report = [
    '# EmberOath Serif 子集字体报告',
    '',
    '- 字体族：Noto Serif SC（SIL Open Font License 1.1，见同目录 `OFL.txt`）',
    '- 实例化字重：700（Bold）',
    '- 源文件：`NotoSerifSC-VF.ttf`（Google Fonts 发行版）',
    '- 输出：`EmberOathSerif-700-subset.woff2`，体积 ' + (size / 1024).toFixed(1) + ' KB（上限 200 KB）',
    '- 扫描范围：`index.html`、`manifest.webmanifest`、`src/core/v30-data.js`、`src/core/rules.js`、`src/core/ember.js`（共 ' + files.length + ' 个文件，覆盖标题页/卡名/敌人名/遗物名/剧情入口与结局标题；支线长文回退系统宋体）',
    '- 字符集：' + chars.length + ' 个字符，其中汉字 ' + cjk.length + ' 个；ASCII 可打印区与常用标点全量包含',
    '- 覆盖率：核心文案源中全部非控制字符均已包含；其余界面文案回退到系统宋体，不会出现豆腐块',
    '- 使用位置：`--font-display-serif`（标题页「烬誓之旅」与角色名、战后抉择、遗物商栈、章节/幕间/结局大标题）',
    '- 回退链：`"EmberOath Serif", "Noto Serif SC", "Source Han Serif SC", "Songti SC", "STSong", "SimSun", serif`',
    '',
    '## 重新构建',
    '',
    '```powershell',
    'python -m pip install fonttools brotli',
    'node tools/build-font-subset.mjs',
    '```',
    '',
    '> 运行时不需要 Python/fontTools；woff2 已随仓库提交。修改了界面文案后重新运行即可刷新子集。',
    ''
  ].join('\n');
  fs.writeFileSync(path.join(OUT_DIR, 'SUBSET.md'), report, 'utf8');
  console.log('[font-subset] 已写入 SUBSET.md');
}
main();
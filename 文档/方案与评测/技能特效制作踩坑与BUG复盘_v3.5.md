# 《烬誓之旅》技能特效制作踩坑与 BUG 复盘手册（v3.5）

> - **定位**：记录 v3.5 技能特效美术重制（DeepSeek 贴纸版被否决 → 余烬飞弹标杆样板 → 批次 A 22 张与批次 B 14 张拍板 → 批次 C 12 张 2026-12-26 自审定稿 → **2026-12-27 批次 C 拍板通过 · v3.5 全量发版**）全过程真实犯过的错误、踩过的渲染/测试/工具链坑，以及「**技能放出去但没特效**」门控/时钟根因与防线。
> - **配套文件**：现行执行方案与牌表见 [技能特效修改文档_v3.5.md](./技能特效修改文档_v3.5.md)；审美标杆见 [技能特效修改文档_v3.5.md](./技能特效修改文档_v3.5.md) 内「余烬飞弹标杆本体规格档案」专章（原 v3.4.1 标杆小文档已并入，原文存档于历史归档 `11`；代码 `game/src/ui/fx-ember-missile.js` 保持独立文件零改动）。
> - **更新日期**：2026-12-27｜**适用版本**：v3.5（`package.json` `3.5` / `sw.js` `cb-shell-v3.5` / PRECACHE `170`；`versionTag = 'v3.5-remaster-bC'`，`fx-skills.js` **515,142 B** / 上限 **520 KB（532,480 B）**，`battle.js` **116,689 B** / 上限 116,736 B，`fx.js` 39,729 B / 上限 51,200 B）。
> - **行号说明**：下文 `fx-skills.js` 行号基于批次 A 完成版（约 231.8 KB）便于快速定位；批次 B 二次重制后文件为 428.8 KB（428,792 B），批次 C 定稿为 515,142 B（约 503.1 KB），行号已漂移，一律以**函数名 / 类名 / 常量名 Grep 为准**，不要死记行号。

---

## 〇、30 秒症状速查表（先看这张表，能省几小时）

| 你看到的现象 | 最可能的根因 | 第一步怎么查 | 详见 |
| --- | --- | --- | --- |
| 元素在 DOM 里、`rect` 和 `opacity` 都正常，但**完全不显示** | ① `<defs>` 在 `root.innerHTML` 之前插入，已被清空；② `fill="url(#undefined)"`；③ 被后 append 的图集盖住 | 打印 `root.querySelector('defs')`、`el.getAttribute('fill')`（搜 `undefined`）、`document.getElementById(gradId)` 是否非空且 `isConnected` | 2.1 / 2.2 |
| 屏幕上突然出现满屏九宫格火球/图集切片 | `filter` 挂在了嵌套外层 `<svg class="sx-atlas">` 上，击穿视口裁剪 | 检查 `atlas.el.getAttribute('filter')` 应为空，`filter` 只在 `atlas.img`（内层 `<image>`）上 | 2.3 |
| 探针量出火球 `<svg>` 宽 1700+px，以为 CSS 把图集撑爆 | 嵌套 `<svg>` 的 `getBoundingClientRect()` 返回未裁剪 `<image>` 的并集 | 直接看 1:1 截图实际可见火球大小，或算 `viewBox` 缩放比，别信外层 bbox | 2.4 |
| 怎么放大血滴都没用，只看到几个暗红小圆点 | 看到的是纯色 `mist` `<circle>`，真正的 `<path>` 血滴因 2.1/2.2 根本没画 | 裁切 1:1 原像素放大狗胸局部，区分 `<circle>` 雾点与泪滴 `<path>` | 2.1 |
| 血雾/血爆中心橙黄发亮，像普通篝火不像血 | `sxLutBlood` 高光偏金琥珀 + `palCoreGrad` 芯色偏金黄 + 火舌不透明度过高 | 检查 `sxLutBlood` G/B `tableValues` 是否压低、火舌 fill-opacity 是否 ≤0.5 | 1.3 |
| 血鞭像海胆尖刺星芒、冷烟像紫色水晶刺、虹吸像 LED 灯珠 | 直放射硬尖角路径 / 正弦尖端包络 / `stroke-dasharray` 虚线 | 看路径曲率与宽度函数 `widthFn`；去 `dasharray` 改闭合丝带 | 3.1–3.3 |
| 地面或狗身周围飘着「白色月牙碎片」 | 主刀光白刃芯（`.sx-dr-white` / `.sx-blade-4`）在命中后尚未退尽 | 打印亮白元素 `class`；刀身在接触后 92ms 内彻底消退，实拍③藏刀光层 | 4.1 |
| 右上空飘一截孤立白弧、或横穿爆炸团一根细灰杆 | 独立装饰描边环/暗切线半径、长度与主体特效不同步（`ramRim` / `dark`） | 按 `class` 逐个隐藏排查残留线条来源 | 4.4 |
| 12 颗流星全挤在月轮下方一小段像红短杠 | 发射延迟挤在末端 + 只有纵向偏移没横向扇开 | 打印每条流星 `d` 的头尾坐标与 `wAge` 时的进度 `mu` | 3.5 |
| 血瀑左上角蹭到敌方意图牌，但自动遮挡测试全绿 | 测试只检查了 `.sx-drain-strand`，漏查血瀑 `moonBeam` | 把特效全部可见图层纳入检测，或轨迹硬几何绕开 `ibRect.bottom` | 4.2 |
| 实拍截图是主菜单选角页 / 白成一片 / 夹着飞行手牌 | 没 `prepBattle` 进战斗 / 撞上 `brightness(4)` 峰值 / 卡牌残影未清 | 用标准 `prepBattle`、定格 `parkActorAnims(el,118,false)`、`cleanShotStage` | 5.1–5.3 |
| 补丁明明报错退出，终端却显示测试全 PASS（假绿） | PowerShell 在 `python` 失败后继续执行后面的 `node tests/...` | 每条命令之间加 `if ($LASTEXITCODE -ne 0) { exit 1 }` 门禁 | 6.3 |
| 拼接函数后 `node --check` 报 `Unexpected end of input` 或报「函数重复声明」 | 分块文件切分把下一个函数注释带进来 / 正则 `^function` 漏掉 2 空格缩进函数，整块覆盖把原函数尾部 `});` 截掉 | 按 `^\s{0,2}function (\w+)\(` 拆分，按 `^  function NAME\(` 定位整函数区域重建，写完先 `node --check` | 6.7 |
| 批次 B 某张视觉「像贴图 / 土黄砖块 / 一条橙色月牙 / 石块挡骑士」 | 平面几何堆砌未对齐体积流体；实心大片会遮住角色 | 改纵向渐变体积面 / 切面盾 / 镂空拱框；重拍分镜目检 ③ 帧是否遮骑士 | 7.5 |
| 改写 `B_WARD` 一行后 `b3` 报 `SyntaxError: Unexpected token '{'` | 整行重写时用 `rindex(' }')` 替换丢掉了行尾逗号 | 每次补丁后立即 `node --check tests/e2e-skill-fx-b3.js`，补齐行尾逗号 | 6.7 |

---

| 新月/弧形刃画出来变成**两个半圆饼**，内弧完全消失 | `crescentGeom` 漏返回 `d` 字段，模板字符串拼出 `... L NaN ...`，SVG 遇 `NaN` 静默截断后续指令只闭合外弧 | 检查所有拼接进 `d` 的坐标是否含 `NaN`/`undefined`（`G.d` 是否存在），自检同时断言 `!s.includes('NaN')` | 7.6 |
| 火团中心钉着一颗**半透明白圆饼**擦不掉 | 把 `skillVBurstKernel` 里本应在 `la<280ms` 一闪而过的 `.sv-b-bloom` 瞬时光斑常驻锁死在 `la≈116ms` | 做常驻火核时移除 `.sv-b-bloom` 与一次性爆散瓣 `.sv-b-lobes`，paint 只驱动图集帧与自建细火舌 | 7.6 |
| 体积图集被自家火舌糊成**橙色毛球/向日葵花瓣圈**，或甩出一圈**孤立落叶** | 外圈火舌 `r` 过大（50–80px 宽、宽≈高）盖死图集；或 16 瓣等角度环排、抛射距离太远 | 图集当主体，火舌只做细尖贴缘舔烧：`r≈size*0.03..0.056`、`stretch≈1.9`、方向收敛到上方 -90° 扇形 | 7.6 |
| 按 `size=148` 摆三团火，结果散成**三个互不相连的小火苗** | `skillVAtlasMake` 的 `size` 是含透明边画幅边长，可见火焰直径只有约 `0.62×size` | 按可见直径 `0.62×size` 计算重叠，火墙需让相邻图集可见区咬合（如 232/288/206） | 7.6 |
| 紫火背焰里出现一团团**白雾棉球**；盾内莫名有**橙色竖柱火流** | `arcane` 原图集下半部白烟底被 `sxLutVoid` 映射成浅紫白雾；残留辅助火流变量名不叫 `stream` 而叫 `goldFire` | 紫晶盾配 `molten/ember` 原生金红圣火避开烟底；删图层前打印所有 `Fire`/`Stream` 变量名并核 hex 色值 | 7.6 |
| 预览图左上角或骑士头侧出现**蓝色圆角框**（字已没了只剩框） | `fx.js` 飘字节点类名是 `.float`（文字含图标前缀），按文字全等隐藏内层文本会留下空 `.float` 底框 | 实拍 `SHOT_CLEAN` 直接 `querySelectorAll('.float,.float-text,.ftext').forEach(n=>n.remove())` | 7.6 |
| **技能放出去闪都没闪就没特效 / 一闪即逝**，且浏览器控制台 `cdp.errors` 完全没报错 | `paint(age)` 里调了未定义函数（如 `h3`）或数组越界（如 `dirs` 改 2 项循环仍 `i<4`）；异常被 `skillFxClock` 的 `catch(e){stop(false)}` 静默吞掉，而 `done(false)` 回调也会删根 | 写探针在 hook 时钟下从 `0` 到 `dur` 每 10ms 调一次 `paint(age)` 抓真实异常栈；或跑 `e2e-skill-fx-visibility.js` 看 `livedMs` 是否远低于 `data-dur` | 9.1 / 9.4 |
| 平时前 3 张牌有特效，**一回合连打到第 4 张起就没特效**（余烬飞弹也不飞了） | 入口门控（`skillEntryAllowed`）或 `fx.js` 的 `fireballSegmentAllowed()` 查了 `isCardBurstOverBudget()`，超预算时入口直接 `return false` | 检查 `skillEntryAllowed` 只查 `animLevel`/`document.hidden`；`fireballSegmentAllowed` 不含 `isCardBurstOverBudget` | 9.2 |
| 玩家点了「跳过结算」后，特效赖在屏幕上 1 秒不散；或者反过来，把 `isResolveSkipped` 加回入口门控导致跳过后牌没特效 | 混淆「主动跳过」与「超预算自动压缩」的作用域 | **入口不查 `isResolveSkipped`**（`cardPlayed` 已对新牌复位它）；**运行时 `skillLiveAllowed` 查 `isResolveSkipped`**（只收当前牌、不赖屏），运行时也绝不查 `isCardBurstOverBudget` | 9.3 |
| 特效头顶或脚下莫名其妙漂着一个「金色圆盘」，或画面左上角 `(0,0)` 多出一截圆环 | ① 直接调 `skillVBurstKernel` 未剥离地面 7 类元素（`gpool/soot/ew1/ew2/fg1/fg2/fg3`）；② 带绝对坐标的子元素放进 `<g>` 里却漏给 `<g>` 写 `transform="translate(cx,cy)"` | 头顶/随身爆裂一律用已剥离地面的 `cvBurst2`；所有容器 `<g>` 显式写 `translate(cx,cy)` 并 grep 绝对坐标子元素 | 9.4 |
| 特效画面看着没碰手牌/意图框，但 `overlapsProtectedUI` 报遮挡，或者截图里手牌只剩 2 张 | ① `skillVSoftAura` 等大椭圆渐变靠 `isPointInFill` 只看几何边界（不看边缘 alpha 渐变衰减）；② 测试脚本截图前把高出的手牌 `visibility:hidden` 藏起来（既让检测跳过它们漏检，又毁掉预览图手牌完整性） | 收缩 `aura` 半径/上移圆心留 ≥40px 净距；截图前不要隐藏真实手牌，用 CSS 禁 transition 并移除 `.float` 飘字 | 9.5 / 9.6 |
| 自审发现器物像「单薄图标/铜铃贴纸」，但代码里明明写了 8 个波环 | 主波环 opacity 系数误写 `0.24`；波环半径小于器物半宽被器物身挡住；爆裂 `born` 晚于 `surge` 截图点导致刚生成就拍、还没显形；火往下烧且藏底层 | 查每个环的 `opacity`、`rx` 是否 > 器物半宽、`born` 是否早于 `surge` 截图点 ≥40ms；火放器物后上方升腾 | 9.7 |

## 一、审美与素材选型踩坑

### 1.1 「贴纸风 / 线框几何风」被整体否决（DeepSeek 旧 52 张的根本死因）
- **现象**：粗彩描边 + 平涂圆环、实心大饼、规则五角星/四角星、纯线框六边形盾、十字瞄准大粉 X、`ringFX` 静态配色圆环代替施法过程，用户直接否决并要求整套重做。
- **根因**：只有平面符号，没有**体积、材质剖面、流体翻涌和脱离主体的物理粒子**，和已获认可的余烬飞弹（翻滚熔岩弹芯 + 异频尾焰丝带 + 火衣 + 重力火粒 + 湍流爆团）完全不在一个维度。
- **防再犯铁律**：
  1. 不画粗彩描边平涂几何符号；线条只做 0.7–1.2px 金纹/暗缝/裂纹点缀。
  2. **禁用 `#emberFlameLobe` 小叶片 `<use>` 等距排成“圆点串/叶子串”**（旧文档残留的“复用 `#emberFlameLobe`”指引已全部废止）；火舌要用每帧计算的闭合火瓣（`skillPaintFlameLobe` 绕 `(0,-1)` 尖端按 `rot=atan2(ox,-oy)` 旋转朝外）或异频法向丝带。
  3. 同族允许共用引擎，但每张牌必须有独立的「色彩板 + 形状签名 + 材质附加件」（如斩击 17 张各有 `extra` 专属特征），不能换个颜色就是另一张牌。

### 1.2 纸团图集事故：文件名写着血雾，打开是折痕纸团
- **现象**：早期血系命中出现粉红色纸团，冷烟出现灰白纸团，怎么换色都不像液体和烟。
- **根因**：`game/assets/fx/skill-fx-blood.webp` 与 `skill-fx-arcane.webp` 是按 128×128 格切分的烘焙素材，做成帧拼版后实锤是**带放射折痕的粉/白纸团**（或格宽与 `cols/rows` 不匹配切错帧），本身材质就错了。
- **正确方案（已落地）**：
  - 两个废文件**保留在磁盘且保留在 `sw.js` PRECACHE 中不动**（直接删文件会破坏 PRECACHE **170** 项断言和 PWA 离线预缓存契约），只让 `SKILL_ATLASES`（`fx-skills.js` L334–339）里的 `blood` / `arcane` / `soul` 的 `src` 全部改指 `'assets/fx/ember-missile-impact.webp'`（5×5=25 帧、格宽 `224`、真湍流爆炸体积图集），`fireBurst` 同样用它。
  - **做新图集前必做一步**：先写离线拼版脚本，按**代码里真实的 `cell/cols/rows`** 把全部帧铺成关键帧总表，分别放在深色底与亮底上目检，确认无邻帧串色（`e2e-v341` 有 `spill: 0` 邻帧泄漏像素检测）、无折痕硬边、体积明暗连贯，再接入 `SKILL_ATLASES`。

### 1.3 血雾被染成「橙色篝火」：LUT 与火舌色温失控
- **现象**：把图集底换成余烬爆炸后，血爆中心却是一片橙黄火焰色，玩家分不清是流血还是着火。
- **根因**：三处叠加——① `sxLutBlood` 的 G 通道 `tableValues` 给得太高，高光段漏出橙金；② 火舌芯色 `palCoreGrad` 给了 `#ffd27a` 金黄高光；③ 火舌 `lobes` 不透明度过高，把底层湍流图集完全盖死。
- **正确做法**：
  - `sxLutBlood` 走深酒红→猩红（G/B 通道压低，R 通道保持陡升），让火球亮度结构变成血浆体积明暗而不是火焰温度色；
  - 血系 `palCoreGrad` 用 `#ff4f3a → #d81826 → #8c0a18`，**去金黄高光**；
  - 血系火舌 `fill-opacity` 降到 `0.52/0.48`（魂系为 `0.86/0.8`）让湍流图集透出来；冷烟/冰系（`voidsmoke`、`zhanhun`、`poying`、`anying`）火舌数量必须为 **0**（测试硬契约）。

### 1.4 特效色板与卡牌语义/武器颜色脱节
- **现象**：A13 棘刃（绿刃毒刺牌）刀光是绿的，砍上去却炸开一团蓝冰烟，非常出戏；毒绿/冷烟混用默认 `sxLutArcane`（蓝冰色）导致语义串色。
- **正确做法**：`atlas.img` 默认 LUT 在图集创建时按 key 挂（L368：`blood→sxLutBlood`、`arcane→sxLutArcane`、`soul→sxLutSoul`），斩击特殊语义再按 `extra` / `paletteKey` 覆盖（L1615–1616）：
  - `extra === 'voidsmoke'`（A03 暗影重击）→ `sxLutVoid` 紫黑冷烟；
  - `palKey === 'verdant' || palKey === 'venom'`（A13 棘刃）→ `sxLutVerdant` 翡翠毒绿；
  - 潮系（`tide`：A16 潮落斩）→ `tide` 青蓝色板配冷潮水雾（不带火舌）。
  - 敌方意图/伤害红与玩家友方增益（金/青绿）保持语义区分，特效再炫也不能让玩家分不清敌我。

---

## 二、SVG / DOM / 图集渲染机制 BUG（本轮重灾区）

### 2.1 ★ 头号致命坑：`skillAttachDefs` 在 `root.innerHTML` 之前调用

> 这个 BUG 直接让我们多花了好几轮反复调血滴、血鞭和火球参数却完全看不到变化，是本项目特效制作史上最隐蔽的坑，没有之一。

- **代码事实**：`skillAttachDefs(root, defs)`（L298–300）只做 `root.insertBefore(defs, root.firstChild)`。
  - `impactDrainWound`（原 L2966）与 `impactSlash`（原 L1558）都写成了：
    ```js
    skillAttachDefs(root, defs);   // ❌ 先把 <defs> 放进 root
    root.innerHTML = '...';        // ❌ 紧接着 innerHTML 赋值清空 root 全部子节点，<defs> 被一起删掉！
    ```
- **连锁后果**：局部 `<defs>` 里的 `cutG`（切口）、`lensG`（刀口透镜）、`dropG`（血滴）、`jetG`（血鞭）、`palFlameGrad` / `palCoreGrad`（火舌）、`soulFlameG`（魂焰）**全部变成死引用**。
  - SVG 对 `fill="url(#不存在的id)"` 的处理是**静默不绘制，控制台不报任何错**。
  - 页面上还能正常显示的东西只剩两类：① 带全局 `filter`（挂在 `skillEnsureDefs()` 全局 defs 里、不在 `root` 内）的 `atlas` 图集位图；② 用**纯 hex `fill`/`stroke`** 的 `mist` 小圆点、火星细线、`sCore` 线。
  - 于是屏幕上出现了「暗红小圆点」，我们误以为是血滴 `<path>` 太暗/太小，反复放大血滴半径、改血鞭宽度、调不透明度，实际上改的是一堆**根本不在文档树里的渐变引用的幽灵节点**！
  - 同理，斩击 `lensG` 刀口切口也是因此被吞掉的——修复后 22 张斩击③帧全部免费多出一道漂亮的渐变刀口切痕（A01 冰蓝切痕、A03 紫切痕、A13 绿切痕、A17 青蓝切痕）。
- **正确写法（铁律）**：
  ```js
  root.innerHTML = ...;
  skillAttachDefs(root, defs);   // ✅ 永远放在所有 innerHTML 赋值之后
  ```
  后续若还有其他地方要给 `root` 赋 `innerHTML`（如子容器重绘），也要确认没有二次清空携带 `<defs>` 的父节点。
- **交付前审计命令（PowerShell，必跑）**：
  检查每个函数的局部行号，确保每一处 `skillAttachDefs(root, defs)` 的函数内上一次 `root.innerHTML`（或 `root.innerHTML =`）在它**上方**：
  ```powershell
  Select-String -Path game/src/ui/fx-skills.js -Pattern 'skillAttachDefs\(|\.innerHTML\s*=' | Select-Object LineNumber, Line
  ```
- **高效定位手法（别靠肉眼猜）**：
  写一个一次性探针，在 `paint(158)` 定格后遍历 root 内所有设置了 `fill`/`stroke` 含 `url(#...)` 的元素，用正则取出 id，检查 `root.ownerDocument.getElementById(id)` 是否存在；顺手输出 `el.getBoundingClientRect()`、`getComputedStyle(el).opacity`，并用 1:1 原像素裁切局部放大图目检（全图缩小到 1/4 后，30px 血珠只有 7px，肉眼根本分辨不了泪滴形状）。

### 2.2 ★ 渐变构造函数返回值不一致：`mkRad` 返回字符串，`skillRGrad` 返回对象

- **代码实证（同一个文件里紧挨着的写法不一样）**：
  - `lensG = skillRGrad(defs, ...)`（L1557）→ 返回 `{ el, id }` 对象 → 引用写 `url(#' + lensG.id + ')'` ✅
  - `jetG = skillRGrad(defs, ...)`（L3017）→ 返回 `{ el, id }` 对象 → 引用写 `url(#' + jetG.id + ')'` ✅
  - `dropG = mkRad(...)`（L2989，`mkRad` 内部与 L2458 的 `mkRadU` 一样执行 `return id`，返回的是**字符串本身**）→ 误写成 `'url(#' + dropG.id + ')'`，字符串 `.id` 是 `undefined`，拼出 **`fill="url(#undefined)"`** ❌
- **修复**：`dropG` 写 `'url(#' + dropG + ')'`。血滴渐变坐标也一并设为带左上偏移高光的径向渐变（`cx=36% cy=30% r=70%`），才能出现立体泪滴。
- **防再犯检查清单**：
  - 新增渐变时先 Grep 构造函数 `function mkRad` / `function skillRGrad` 看返回值；
  - 探针检查 `el.getAttribute('fill').indexOf('undefined') === -1 && el.getAttribute('fill').indexOf('NaN') === -1`，并正则提取 `#id` 后 `document.getElementById(id)` 验证非空；
  - 同理检查 `d` 属性是否含 `NaN`（`skillRibbonD` 采样器若返回 `NaN` 坐标，path 也会静默消失或只画半截）。

### 2.3 嵌套 `<svg>` 图集被 `filter` 击穿成「满屏九宫格」

- **现象**：给血雾/冷烟图集加 LUT 滤镜后，画面上不是一朵火球，而是铺满屏幕的 5×5 火球矩阵（整张 WebP 原图被画出来了）。
- **根因**：结构是「外层 `<svg class="sx-atlas" viewBox="0 0 224 224">`（负责 224 视口裁剪）+ 内层 `<image width=1120 height=1120 x=-col*224 y=-row*224>`」。如果把 `filter="url(#sxLutBlood)"` 挂在**外层 `<svg>`** 上，SVG 滤镜的离屏画布区域会覆盖整个 `<image>` 原始范围，破坏嵌套视口的 `overflow:hidden` 裁剪语义。
- **铁律（已落地于 L369–374 与 L1615–1616）**：
  1. 外层 `<svg class="sx-atlas">` 的 `viewBox="0 0 224 224"` 和视觉宽高**恒定不变**，永远不加 `filter`；
  2. 平移取格只改内层 `<image>` 的 `x = -col*224`、`y = -row*224`（或包一层 `<g transform="translate(...)">`）；
  3. **`filter` 只挂在内层 `<image>` 上**：`atlas.img.setAttribute('filter', 'url(#sxLutBlood)')`；
  4. 爆炸缩放/抖动一律用绕中心 `(x,y)` 的 `transform`（如 `translate(x,y) scale(s) rotate(r) translate(-x,-y)`）作用在外层 `<svg>` 的定位组上，**不要每帧改 `<image>` 的 `width/height`**（改宽高会改变取格坐标系，把相邻帧拉伸进来）。

### 2.4 嵌套 `<svg>` 的 `getBoundingClientRect()` 返回未裁剪 `<image>` 并集

- **现象**：探针打印 `root.querySelector('.sx-atlas').getBoundingClientRect()`，宽高达 `1734×1734` 或 `1734×973`，一度误判「有全局 CSS 把嵌套 svg 撑成全屏宽」。
- **根因**：浏览器对嵌套 `<svg>` 的几何包围盒计算会包含其内部未裁剪 `<image>` 的变换后几何范围，并不代表用户实际看到的裁剪区域。
- **正确做法**：判断火球视觉尺寸时，用 `viewBox` 边长乘以舞台 CTM 缩放比（例如 `272 × 1.43 ≈ 388px`），或直接从 1:1 实机截图看边缘像素，不要用嵌套 `<svg>` 的 `getBoundingClientRect()` 做大小断言或遮挡判断。

### 2.5 图层顺序混乱：后 `append` / `insertBefore` 的元素盖住先画的血滴血鞭

- **现象**：把血滴、血鞭放进初始 `rootHtml` 字符串里，而图集 `atlas`、`atlas2` 和 16 簇火舌 `lobes` 是后面再 `insertBefore`/`appendChild` 进去的，结果火球图集和火舌压在血滴血鞭上面（尤其半透明亮色叠加时，血色被冲得发白或看不清边缘）。
- **正确做法**：在 `root.innerHTML` 骨架里**一次性用固定顺序建好所有分层 `<g>` 容器**，后续动态节点只 append 到对应的专属层容器内，不往 `root` 根部乱塞：
  ```
  地面透视光池 / 焦痕 / 暗血池污迹 (.sx-drain-pool ...)
    → 主图集层 (atlas / atlas2)
      → 刀口切口 / 火舌 lobes (.sx-pal-lobe)
        → 血鞭喷泉层 (.sx-drain-spray)
          → 血滴与雾微粒层 (.sx-drain-drops / mist)
            → 核心亮斑 / 创口亮边 (.sx-drain-wound-core)
  ```
- **注意测试选择器红线**：
  - 血系第一张 `.sx-atlas` 必须满足 `data-atlas='blood'`（魂系 `'soul'`），新增第二图集不要插在第一个前面打乱顺序；
  - **血系** `.sx-drain-wisp-g path` 数量必须严格 `=== 0`，**魂系** `.sx-drain-wisp-g path` 必须恰好 5 条——所以血系新加的血鞭、高光、丝带**绝对不要放进 `.sx-drain-wisp-g`**，单独开 `.sx-drain-spray` 组。

### 2.6 凭印象写辅助函数名与局部变量名

- **真实翻车记录**：
  - 写了不存在的 `mkPath(...)`，运行时直接 `ReferenceError`（本文件节点创建统一用 `document.createElementNS(SVG_NS, 'path')` 或已有节点模板）；
  - 在 `impactDrainWound` 里写条件 `variant === 'scythe'`，但该函数作用域里**根本没有 `variant` 变量**（魂系标记是布尔变量 `soul`，牌型差异在 `spec.scythe` / `spec.moon`）；
  - 在 `impactDrainWound` 里引用 `size`，但局部半径变量名是 **`R`**（基准约 198）。
- **防再犯铁律**：写补丁前必须 `Read` 目标函数头部变量声明区和 paint 回调前 30 行，确认手头可用的局部变量名；写完先在 `game/` 目录跑 `node --check src/ui/fx-skills.js` 查语法，再用浏览器 E2E 查运行时 `ReferenceError`（`node --check` 查不出未定义变量！测试里务必看「零运行期异常」断言）。

---

## 三、动效曲线与材质造型踩坑

### 3.1 血鞭呈「海胆尖刺星芒」而非液态喷血

- **错误形态**：8 条血鞭全部从精确 `(0,0)` 出发，角度在扇形里机械均分，根部宽度用 `sin(uu*4+0.35)` 在起点收细，整体路径接近直线放射 → 画出来中心 8 个尖角汇聚，像红色海胆或尖刺星芒。
- **正确形态（喷泉抛物弧线）**：
  - 控制点内收抬高、终点向外弯落：`exJ = hxJ*0.16`（根部先往上冲），`eyJ` 高于终点（先上冲后下落），末端 `hyJ` 加 `uJ*uJ * sz1 * 0.58` 重力下坠项 → 形成自然的抛物喷柱，而不是放射直线；
  - 宽度函数用**根部快速饱满、末端渐细**：`半宽 = max(0.1, R*0.062*wmul * pow(1-uu, 1.3) * sqrt(min(1, uu*6+0.35)))`；
  - **牢记 `skillRibbonD` 的 `widthFn(u)` 返回的是半宽**（返回 `10` 画出来的丝带总宽是 `20`），嫌粗或嫌细时按 2 倍换算；
  - 后段透明度按 `pow(1-uJ, 1.7)` 快速衰减，保证 `④` 帧（`age=380`）血鞭已基本退隐，把视觉焦点让给虹吸丝带，不会在狗肋旁留一排竖尖刺。

### 3.2 冷烟丝带呈「紫色水晶刺 / 鲨鱼鳍」

- **错误形态**：烟丝带用少段直线折线或单向尖角，加高亮色填充 → 画出来像一簇硬邦邦的紫色水晶刺或鲨鱼鳍，没有烟的柔软感。
- **正确形态**：
  - 横向 S 形翻卷：`curl = Math.sin(u*5.4 + age*0.016 + ph) * 36 * u`，让烟丝边上升边左右摆动且振幅随 `u` 增大；
  - 宽度两端柔化收圆、整体低透明度多层叠加，配 7 个径向渐变的椭圆体积烟云（`.sx-smoke-puffs`）托底——**烟的主体是体积云团，丝带只做边缘流丝点缀（三七开）**。

### 3.3 虹吸丝带出现「LED 跑马灯灯珠」感

- **错误形态**：为了表现能量流动给 `.sx-drain-sc` 加了 `stroke-dasharray` 虚线动画，定格截图里一串等距小线段像 LED 灯带或虚线尺，非常廉价工程感。
- **正确形态**：
  - **去掉所有 `stroke-dasharray`**；主流束用闭合的实体渐变丝带（`skillRibbonD` 生成闭合 path，`d` 以 `Z` 结尾）；
  - 丝带渐变用线性渐变 5 stops，沿主流动方向排布，首尾 `stop-opacity` 为 `0` / `1`（满足骨架测试 `gx1≈pcx`、`gx2 < gx1-200` 的方向契约，即渐变从敌人侧指向玩家胸口）；
  - 7 股丝带要有主次宽度层级 `swMul = [1.62, 0.66, 1.15, 0.5, 1.34, 0.78, 1.0]`（有主航道也有细丝缠绕），配带长尾的彗星核（`.sx-drain-orb` / `-tail`）与血珠（`.sx-drain-bead`），不要 7 根等粗管子并排。

### 3.4 深红血滴落在深红血雾里「隐身」

- **现象**：血滴用了深酒红到暗红的渐变，周围血雾图集也是深红，两者明度重叠，血滴画出来了也完全融在背景里看不见。
- **正确做法（材质对比而不是盲目加深颜色）**：
  - **立体泪滴形**：`M16,0 Q2.5,-8.2 -10.2,-6 Q-13.5,0 -10.2,6 Q2.5,8.2 16,0 Z`（一端尖尾一端圆肚；注意路径里保留字面 `'Q2.5'`，因为非实拍 `dropsVis` 契约用它识别有效血滴）；
  - **湿润高光偏置**：径向渐变高光点偏到左上方（`cx="36%" cy="30%" r="70%"`），色标 `#ff9a78`（亮高光）→ `#ff3338` → `#d80f20` → `#9e0716` → `#63030e`（深酒红底），让每滴血边缘有一圈亮绯红反光，从暗红血浆里“跳”出来；
  - **运动拉开分布**：血滴半径 `6.2 + hash*2.8`（`SkillParticleField` 的 `shard` 按 `r/6` 缩放，改路径基准尺寸时记得同步缩放比），抛速 `dsp = 460 + pow(hash,1.15)*1250`、`vy = sin(da)*dsp*0.72 - 280`、重力 `g = 1500` 落到地面弹跳，让一部分血滴飞出主血球范围、落在地面和空中形成前后景层次，而不是全挤在中心火球里。

### 3.5 血月流星挤成一簇「平行红短杠」

- **双重根因**：
  1. **时间窗错位**：血月碎裂时刻 `shatterAt` 在 560ms 左右，而实拍 `④` 帧取 `wAge = 700`（距碎裂仅 140ms）。若给每颗流星设置较大递增 `delay`、寿命又只有 156ms，最晚几颗在 700ms 时刚起飞 20ms，自然全缩在月轮根部。
  2. **几何无横向扇开**：轨迹只有沿月轮→骑士连线的纵向位移加一点垂直小偏移，12 条路径几乎是平行弦，叠在一起像一束红筷子。
- **正确做法**：
  - 发射点沿月轮朝向玩家的半侧弧带展开：`laneA = Math.PI*(0.42 + 0.82*(mm/11))`，起点在 `MR*0.92` 圆周上，不要 12 颗全从月心射出；
  - 沿弦向的**法线方向做横向扇形展开**：`spreadP = (mm-5.5)*32`，三次贝塞尔 `P1` 系数 `0.72`、`P2` 系数 `0.28`（离月越远扇面张得越开）；
  - 落点 `T` 紧收敛在骑士胸甲周围小范围（`pChest.x - 16 + ((mm%4)-1.5)*15`、`pChest.y - 12 + (floor(mm/4)-1)*13`）→ 形成「空中宽扇面展开 → 砸向胸口汇聚」的漂亮扇形彗星雨；
  - 错峰 `delay = Math.round(mm*88/11)`，`kHead = pow(mu, 0.78)`、`kTail = max(0, mu-0.46)`，丝带半宽 `12.5*pow(u,1.45)*...`，保证 `wAge=700` 时 `.sx-drain-meteors path` 有 ≥10 条 `opacity>0.08 && d.length>5`；
  - **头圆坐标硬契约**：`.sx-drain-meteor-head-g circle` 里所有 `opacity>0.08` 的圆必须满足 `cx < pcx+80 && cy < pcy+85`（游戏内已加更严的 `pChest.x+48` / `pChest.y+52` 门控，流星刚出月轮未进安全窗时不画头圆）。全程跟随的柔光晕放在独立的 `.sx-drain-meteor-halo-g` 里（半径 34），它不被 `meteor-head-g` 选择器查到，可以全程点亮而不会触发头圆坐标断言失败。

---

## 四、UI 遮挡、层级残留与坐标避碰

### 4.1 主刀光白芯残留形成「白色月牙碎片」或「③ 帧刀光压爆炸云」

- **现象 1**：血系 ③ 帧右下角地面上漂着一枚亮白色月牙状碎片，很像图集漏帧或美工贴错图。排查后实锤是**汲取主刀光的白刃芯 `.sx-dr-white` 在 `wAge=135` 仍有残余透明度**，偏在刀尾末端那一小段，看起来就像地上的白月牙。
- **现象 2**：斩击实拍脚本早期在 ③ 帧调用主刀时钟 `paint(46)`，导致整把厚重新月刀身重新出现，横压在爆炸血雾/火球正前方，像一把模型刀贴在怪物胸口。
- **修复（双管齐下）**：
  - 游戏代码 `paintBladeStrike` 中让刀身在接触后快速退尽：`fade = Math.exp(-wAge/54) * skillUnit(1 - wAge/92)`（92ms 后完全归零，实机手感也更利落不糊切口）；
  - 实拍脚本在 ③ 帧用 `data-shot-hide3="1"` + `display:none !important` **直接隐藏非命中层刀光节点**，只拍纯净命中体积爆发；④ 帧再移除 `[data-shot-hide3]` 恢复刀光残影，并推进到余波帧（如 `w.paint(230)`）。

### 4.2 bbox 遮挡检测误报与局部漏检

- **只用 `getBoundingClientRect()` 的问题**：
  - 误报：一条弯月形丝带或 S 形虹吸带的 bbox 是个大矩形，矩形角压到了意图牌，但曲线本体离得很远，单看 bbox 会疯狂误报导致为了躲假碰撞把曲线改丑；
  - 漏报：细长斜线/细弯曲折线的 bbox 也可能没覆盖局部弯折点。
- **正确方案（已写入两套测试的 `overlapsProtectedUI`）**：
  1. 收集真 UI 保护目标：`.hpbar`、`#intentBadge`、`.enemy-intent`、`.pintent` 及 `#handArea > *`；
  2. 先 bbox 快筛，重叠候选再用 `target.getScreenCTM().inverse()` 把 8px 间隔的屏幕采样点反变换到**目标 SVG 元素的本地用户坐标**，调 `target.isPointInFill(domPoint)` 与 `target.isPointInStroke(domPoint)`（`isPointInStroke` 必须先守卫 `stroke !== 'none'` 且 `stroke-width` 有效，否则 `stroke="none"` 的元素也会误判）；
  3. 只有有效不透明度 `effOp > 0.16`（沿祖先乘积）的填充/描边才算遮挡。
- **局部漏检教训**：`b2.js` 曾有专门的 `strandUiHit` 只检查 `.sx-drain-strand`，没检查血月瀑布 `moonBeam`（`.sx-drain-moonbeam`），导致血瀑左上角曾蹭到意图牌左下角而测试全绿。最终靠**几何硬绕障**根治：血瀑先垂直下落，直到低于 `safeB = ibRect.bottom + 42`（意图牌底边下方 42px）再向右拐弯斜入敌胸，并叠加 ±28px 蛇形液态波 `bsmp` 增加曲线感。批次 B/C 做任何从天而降或斜穿的丝带/光柱，都必须先算出所有敌人与玩家 UI 的 `ibRect`/血条 bbox，把主航道约束在安全走廊内（如虹吸 `sMinY = intent.bottom + 36`、`sMaxY = 614`）。

### 4.3 为躲 UI 乱改几何宽高，撞破形态断言

- **案例（A12 转刃 Z 折紫闪）**：Z 字刀路顶部横杆压过了意图牌上的「14」。如果直接压扁 Z 字或缩短高度，`zFlashHeight > 120` 断言立刻失败；如果改宽度比例又可能撞 `executeThinner` 厚度比断言（`SKILL_SLASH_MAP` 里 `beta` 是厚度比关键参数，不要乱动）。
- **正确解法**：不改曲线相对几何，只用**纯平移偏移**——`SKILL_SLASH_MAP` 给 `qiehuan` 配 `cyOff: 92`（`z-flash` 分支支持 `zox/zoy` 纯平移，不改变 `zFlashHeight`），让整只 Z 字完整平移到意图牌下方安全走廊，实测分镜里 Z 字漂亮且完全不碰 UI。
- **推广**：`SKILL_SLASH_MAP` 里已有的 `cxOff` / `cyOff` / `arcMul` / `widthMul` 优先用来调整牌与牌之间的构图差异；`anying`、`bumie_yuhuo`、`chongzhan`、`duanchao_yinran` 的 `cxOff: 52` 和 `fanjia` 的 `cyOff: 50` 都是已验证避开 UI 的偏移值，新增偏移后必须看四联图确认不遮血条与手牌。

### 4.4 装饰辅线与主体错位：「空飘白弧」与「细灰杆」

- **A14 反甲冲锋右上「空飘白弧」**：早期残留 `ramRim` 元素画的是一段半径扩张到 300ms、颜色用 `pal.hot`（浅奶油白）的圆弧线；而重做后的冲击波是三扇古铜径向扇面 `.sx-ram-fan0/1/2`（角度 `angs=[-46,0,44]`，基础角 `baseA = arc.dir>0 ? -8 : 172`），两套半径、角度、颜色完全对不上，导致主扇面之外右上方飘着一截白色孤弧，像一根白头发。
  - **修复**：`ramRim` 改为贴合三扇扇面外沿的暖金弧，`stroke` 用 `pal.core` 而非浅白 `pal.hot`，角度与 `baseA + angs` 对齐，并跟随扇面同步衰减。
- **斩击 ③ 帧横穿爆炸团的「细灰杆」**：`dark`（暗切线 `.sx-cut-dark`）与 `lensOut`（外透镜）长度按 `len*0.9`（约 430px）画，远超狗胸宽度（约 180px），且在 165ms 时衰减到半透明暗色，像一根横着的长棍子/针穿在火球上。
  - **修复**：在保留处决十字延迟爆裂（`juesha` 的 `lens`/`coreLine` 与 `120ms` 后 `sx-exec-flare`）和潮落裂隙（`chaoluo_zhan`）的前提下，收短非处决普通斩击在 `165ms` 后的外扩线段长度和衰减尾巴；同时 `defs` 恢复后 `lens`（`.sx-wound-outer`，填渐变 `lensG`）要控制在胸腹切口尺度内，呈现「贴合身体的宽切痕」而不是伸出屏幕的长光杆。

---

## 五、实拍截图、探针与测试踩坑

### 5.1 探针没进战斗场景，截到主菜单选角页

- **真实翻车**：第一次写独立 `playImpact` 探针时调了 `resetPage()` 就直接 `playImpact`，截图打开一看是游戏标题/选择角色界面，根本没有骑士和骨犬，白排查半天。
- **原因**：`resetPage()` 只切回标题页，不会自动开启一场战斗。
- **正确流程**：必须调用测试基建里的 `window.__fxTest.prepBattle(enemyIds, seed)`（见 `e2e-skill-fx-b2.js`），它内部做了完整进战斗链路：
  1. `b.setAnim('off')` → `b.startBattleFormation(enemyIds || ['hound'], seed || 12346)`；
  2. `await wait(160)` → `b.closeTutorial(true)`（关新手教程遮罩）→ `V30Story.forceClose()`（关开场剧情）；
  3. `b.setAnim('full')` 恢复完整演出、`V26.setFxFlag('flash', true)`。
  - **每张牌之间必须重新加载页面（`page.reload` / 新建 page）或重置战斗状态**，再 `prepBattle`：否则上一张牌消耗的手牌、扣掉的血量、抽牌堆变化会串到下一张分镜里（出现同一场测试里手牌从两张变成三张、狗血量对不上、牌面费用与画面不符等问题）。

### 5.2 敌方受击 `brightness(4)` 纯白闪光峰值洗白画面

- **现象**：③ 帧截图里骨犬全身发白光、纹理全无，爆炸图集叠在白骨上也泛白失真。
- **根因**：`src/ui/fx.js`（约 L438）受击闪白动画在触发后 **50ms** 达到 `brightness(4)` 峰值；如果实拍定格时正好把敌方受击动画停在 50ms，怪物本身就像一颗白炽灯。
- **正确做法**：实拍定格用 `parkActorAnims(el, 118, false)` 把敌方受击动画**停在 118ms**（避开 50ms 峰值、仍保留适度受击高光），伤害飘字用 `parkFloats(70)` 固定在 70ms 避免互相重叠。开场「烬誓骑士 VS 狂乱骨犬」横幅若还在画面中央，需要等它消失或在探针里推进对应时间后再拍（正式测试四联图通过 `prepBattle` + `wait` 已规避）。

### 5.3 飞行卡牌与残影污染实拍画面

- **现象**：从手牌真实打出卡牌后立刻截图，上一张卡或飞行卡牌的克隆节点还停在屏幕中央/空中。
- **正确做法**：实拍前统一调用 `cleanShotStage`，删除 `.card-ghost, body > .card, #stage > .card`（注意别误删 `#handArea` 里面正常的手牌 DOM），保证四联分镜里手牌区永远是干净摆好的参考牌。

### 5.4 多时钟互相打架：背景丝带/彗核乱入命中帧

- **机制**：`fx-skills.js` 的所有时钟都走 `skillFxClock(duration, allowed, paint, done)`。测试通过注入 `window.__skillFxClockHook` 把它们收集进 `window.__fxClocks` 数组。一场汲取/斩击技能会同时注册「主刀/触达时钟」「余波虹吸时钟」「命中创口时钟」等多个时钟。
- **坑**：如果你只调用其中一个时钟 `paint(t)`，而其他真实时钟还在自然流动（或上一次残留的时钟没停），截图瞬间其它时钟的 DOM 会停在不可控的时间点；反之全部时钟一起推进又会让刀光压在命中层上。
- **正确做法（两套测试现行标准）**：
  - 用 `__fxTest.resetClocks()` 注入 `window.__fxClocks = []`，通过 `silenceExtras` 把非当前控制目标的时钟设为 `finished = true` 并调 `done(true)` 停掉；
  - 按牌指定固定拍帧参数（确保每次重拍可复现）：
    - 斩击 ③：`isExec ? 262 : (id==='yuhuo' ? 158 : 165)`；斩击 ④：`w.paint(fanjia ? 210 : 230)`、`im.paint(isExec ? 380 : (id==='yuhuo' ? 320 : (id==='bumie_yuhuo' ? 340 : 330)))`；
    - 汲取 ③：`sWake.paint(spec.id==='xueyan' ? 92 : 135)`、`sImp.paint(158)`；汲取 ④：`sWake.paint(spec.f4w)`（`xueyan` 为 `700`，其余 `250`）、`sImp.paint(380)`。
- **改这些拍帧参数的底线**：断言依赖的时间窗不能乱挪——例如 `impactDrainWound` 主时钟 `duration` 固定 **760ms** 单时钟；非实拍 `paint(88)` 时血滴有效数与创口尺寸、`paint(90)` 魂丝数量、`paint(700)` 流星数量与头圆位置都是硬契约。

### 5.5 旧贴纸测试契约误跑与断言修改边界

- **事实**：`game/tests/e2e-skill-fx-b3.js` 和 `e2e-skill-fx-b4.js` 是 **DeepSeek 旧贴纸版**写的测试，断言的是旧星环/六边形/卡牌 UI 贴纸 DOM。现行批次 A 完成后，跑它们只会大面积失败，**这不是新特效坏了，而是测试本身已过期**。
- **现行约定**：
  - 批次 A 只维护并已重写 `tests/e2e-skill-fx.js`（斩击 18 张）与 `tests/e2e-skill-fx-b2.js`（汲取 5 张）；
  - **现状更新（2026-12-26 批次 C 完成后）**：`tests/e2e-skill-fx-b3.js`（批次 B 契约，30/30）与 `tests/e2e-skill-fx-b4.js`（批次 C 契约，83/83）**均已重写为现行「黑曜熔铸」新契约并全绿，可正常跑定向回归**。另新增真实时钟防无特效专项 `tests/e2e-skill-fx-visibility.js`（34/34）。切勿拿 DeepSeek 旧贴纸版测试文件覆盖它们。
- **修改测试的红线**：
  - **可以同步改**：经用户明确授权的版本/预算字面量（如 `fx-skills` 预算先后调为 `345,600 B`、450 KB，批次 C 现行 **`520*1024 = 532,480 B`**，断言文案 `fx-skills≤520KB`）、重做后的视觉特征 class/参数；
  - **绝不能放宽**：`package.json` 固定 `3.5`、`sw.js` `cb-shell-v3.5`、PRECACHE 170 项、`battle.js ≤ 114*1024 (116,736 B)`、零 `Math.random`、无重复 `class="`；接触前 0 扣血/0 回血、接触即结算、扣血次数与回血量及 `maxHp` 上限、非汲取/非斩击映射返回 `null`、`lite` 0.6× 缩减、`anim=off` 返回 `false` 且零 DOM 节点、`flash=false` 挂 `is-muted`、不遮真 UI、结束自清理零残留。

### 5.6 运行时 `card.id` 时有时无（37 张经典卡 `undefined`、16 张扩充卡有值），拿 `spec.id` 判牌种必踩空

- **完整源码链（2026-12-26 逐行核实，勿凭静态字典猜测）**：
  1. `rules.js` 的 `CARDS`（L667）是 **53 个键的字典**（键如 `zhanhun`、`xueyin`、`xinghong`、`huijin`、`huijin_xiji`），其中前 37 个经典卡键的模板 value **没有内嵌 `id` 字段**（只有 `name`），后 16 个 v3.0 扩充卡键的 value 手写了 `id` 字段（且与键名一致）。
  2. 牌堆实例 `inst` 形如 `{ uid, id: 'xueyin', upgraded? }`（见 `makeDeck` L2074–2081，`inst.id` 是字典键）。
  3. 出牌 `battle.js` `playCard(inst)`（L708–709）执行 `const card = cardOf(inst)` → `meta.js` `cardOf`（L191–192）执行 `RULES.effectiveCard(CARDS[inst.id], inst.upgraded)` → `rules.js` `effectiveCard`（L1471–1474）直接返回 `CARDS[inst.id]` 模板 value（未升级时连拷贝合并都不做，**不会把 `inst.id` 塞进 `card.id`**）。
  4. 结果：传给 `playSlashFX(card)` / `resolveCard(card)` 的 `card`，**37 张经典卡 `card.id === undefined`，16 张扩充卡 `card.id` 为英文 id**。
  5. `fx-skills.js` 的 `skillLookup`（L3265–3276）先比 `card.id`，找不到再走 `card.name`（去空格/间隔号/尾 `+`）匹配 `cfg.names` 中文名数组——所以 **37 张经典卡全靠 `cfg.names` 中文名兜底命中**；映射表里的键 `xueyin`/`zhanhun` 恰好等于 `CARDS` 字典键，但对无 `id` 的经典卡运行时根本走不到按键匹配这一步。
  6. `skillWrapDef`（L3277–3282）随后写 `o.id = card.id || (cfg.names && cfg.names[0]) || ''`——**经典卡包装后的 `spec.id` 变成中文卡名（如 `'血饮之刃'`），扩充卡则是英文 id（如 `'bumie_yuhuo'`），两套混杂**！
- **为什么测试里写 `spec.id === 'yuhuo'` 能过、实机却可能不灵**：测试脚本里往往自己用映射键构造 `spec = { id: key, ...cfg }`（如测试脚本里 `spec.id==='yuhuo'` 判断拍帧毫秒），这只在测试上下文成立；真实出牌 `card` 来自 `cardOf(inst)`，经典卡 `o.id` 是中文名。
- **铁律（游戏代码 `fx-skills.js` 现有设计已做对，后续必须沿用）**：
  - **游戏逻辑代码里严禁写 `if (spec.id === 'xueyin')` 或 `if (slash.id === 'pofu')` 判牌型**；统一用映射表里的显式配置字段做分支：`variant`（如 `execute`/`pierce`/`z-flash`/`bloodmoon`）、`extra`（`brand`/`oath`/`thorn`/`ram`/`tide`/`detonate`/`voidsmoke`/`undying`/`judgement`/`chargeup`/`break`/`sunder`/`hunt`/`zflash`/`execute`）、`palette`/`paletteKey`、`soul` / `moon` / `scythe` 布尔标记。
  - **任何新增映射项必须写 `names: ['中文名']`**，漏写 `names` 会让 37 张经典卡 `skillLookup` 返回 `null` 静默回退兜底，特效完全不触发！
  - 测试构造标准运行时卡对象时，推荐写 `Object.assign({}, RULES.CARDS[key])`（这样经典卡 `card.id` 也是 `undefined`，最贴近真实出牌），或者直接调用真实 `playCard` / E2E 出牌链路验证。

---

## 六、工具链与补丁工程翻车（省额度、防假绿）

### 6.1 PowerShell 双引号字符串替换 JS 代码（引号地狱）

- **翻车表现**：用 `powershell -Command "(Get-Content ...) -replace "..."` 或在 PowerShell 双引号 `"..."` 里拼含 JS 单双引号和 `\n` 的代码，结果 PowerShell 把 `$var` 当 PS 变量展开成空、`\n` 原样变成两个字符 `\` 和 `n` 写进 JS 文件（换行失效变成语法错误）、内层双引号提前闭合字符串。
- **铁律**：**禁止用 PowerShell 双引号字符串去替换含引号/反斜杠的代码**。一律先用 `Write` 工具写一个 `.py` 文件到 `$env:TEMP`（Python 里用三引号 `'''...'''` 或 `r'''...'''` 原样存 JS 代码），再执行 `python <脚本路径>`。

### 6.2 `python -c "..."` 塞多行复杂代码

- **翻车表现**：在 `python -c "..."` 里写多行替换，外层 PowerShell 引号 + 内层 Python 引号 + JS 字符串三层嵌套，连续多次因转义报错退出，白白烧工具调用轮次。
- **铁律**：只要替换内容超过一行或含引号，就必须走 `$env:TEMP\patch_xxx.py` 独立文件。

### 6.3 补丁脚本失败退出，但后续测试照跑 → 出现「假绿」

- **真实事故**：Python 补丁因锚点不匹配 `AssertionError` 退出（exit code 1），文件**一个字都没改**；但 PowerShell 脚本写的是多行顺序执行：
  ```powershell
  python "$env:TEMP\patch.py"
  node tests\e2e-skill-fx.js   # ❌ python 失败了它照样跑旧文件，输出一堆 PASS！
  ```
  结果终端尾部刷出一片 `13/13 PASS`，让人误以为修改生效且测试通过。
- **铁律（必须写进每一次 PowerShell 调用）**：每条关键命令后立刻检查 `$LASTEXITCODE`：
  ```powershell
  python "$env:TEMP\patch_xxx.py"
  if ($LASTEXITCODE -ne 0) { exit 1 }
  Set-Location 'D:\wendang\AI\卡牌战斗\game'
  node --check src\ui\fx-skills.js
  if ($LASTEXITCODE -ne 0) { exit 1 }
  node tests\e2e-skill-fx.js
  if ($LASTEXITCODE -ne 0) { exit 1 }
  ```
  同时在看结果时养成习惯：先看 Python 脚本有没有打印预期的 `ok bytes = xxx`，没打印新字节数就不认后面的 PASS。

### 6.4 补丁非幂等重跑与「半截写入」

- **翻车 1（非幂等重跑）**：同一轮把 `patch.py` 跑了两次（第一次已成功落盘但没看清输出），第二次锚点 `old` 已经变成 `new`，`count(old)==0` 报错；如果是“找标记位置 insert”型补丁，甚至会**重复插入一整段函数定义**。
- **翻车 2（边替换边写文件）**：脚本里每 replace 一处就写一次文件，第 5 处锚点报错时前 4 处已写进 `fx-skills.js`，留下逻辑半新半旧的脏状态。
- **铁律**：
  1. 每个补丁文件使用**全新唯一文件名**（如 `patch_bB_01.py`、`patch_bB_02.py`），脚本头部加注释「仅执行一次，勿重复运行」；
  2. 脚本内先把原文件 `s = p.read_text(...)` 读入内存，**所有 `assert s.count(old) == 1` 与替换都在内存变量 `s` 上做完，最后一次 `p.write_text(s, encoding='utf-8', newline='\n')` 原子落盘**；
  3. 落盘后统一 `newline='\n'` 保持 LF 行尾（本项目 `fx-skills.js` 3442 行全 LF、0 个 CRLF），避免行尾抖动污染 diff。
- **已执行过的历史补丁不要重跑**：`$env:TEMP` 下的 `patch_v6_bA.py`、`patch_v6_bB_full.py`、`patch_v6_c.py`～`patch_v6_g.py` 等全部已执行落盘，重跑必报 `count=0`。

### 6.5 报错后盲目重试与临时垃圾残留

- 项目 `AGENTS.md` 明确：**遇到报错先定位根因，不要反复重试同一命令烧额度**。
- 报错时先做这三件事再改第二次：① 看完整错误栈的首行（`AssertionError` 是锚点没匹配还是测试断言失败？`ReferenceError` 是哪个变量没定义？）；② 用 `Read` 读报错行附近真实代码，别凭记忆改；③ 必要时写只读诊断探针打印真实 DOM/变量值，一次把根因查清。
- 临时诊断脚本（如 `_diag_tmp.js`、`_probe_drops.js`）**不要留在 `game/tests/` 目录里**（容易被全量测试通配符扫进去，或误导后续 AI 当成正式测试），用完立刻删除。

### 6.6 长流程静默执行让用户觉得「卡死了」

- **真实教训**：本轮曾因连续多轮排查血滴不渲染，超过一小时没有向用户输出阶段性结论，小新两次追问「一个小时50分钟 我怎么感觉你卡住了」。
- **正确节奏**：长批次开发按「读代码定位 → 写一小组改动 → 跑一轮定向测试 → 看 1–2 张关键分镜」切分成小步；每完成一个可验证的小步或发现关键根因，**立刻用一两句通俗中文告诉用户当前进展和下一步**，不要憋着一个小时才回一句话。也不要在小新未确认当前批次前擅自把下一批铺开。

---

### 6.7 批次 B 补丁工程事故（2026-12-26 实装批次 B 时真实发生）

- **事故 1：分块拼接把下一个函数的注释带进 chunk，再替换时从「新注释」起切，截掉上一函数尾部**。
  - 现象：`node --check src/ui/fx-skills.js` 报 `Unexpected end of input`。
  - 根因：临时 part 文件末尾附上了 `wardBTiebi` 之后的函数注释；定位替换时用「插入的注释」当锚点，切掉了 `wardBTiebi` 结尾的 `});
  }`，并且注释重复出现。
  - 修复：不用注释当锚点，改为 `^  function NAME\(` 定位 + 其后第一个 `\n  }\n` 作为整函数结束边界，整区替换。
- **事故 2：首次拆分正则 `^function` 漏掉带 2 空格缩进的函数，三个函数被整体塞进 `wardBEmberWall` 并残留重复副本**。
  - 根因：新函数统一缩进 2 空格（IIFE 内），`re.split(r'^function ')` 只匹配到顶格函数（若前面带缩进的行不会被切开），拆分结果把 `wardBOathWall/wardBEmberVeil/wardBTideWarm` 当成一整块塞进第一个函数体。
  - 修复：拆分改用 `^\s{0,2}function (\w+)\(`；每行去 2 空格缩进再统一加 2 空格（保持风格一致、断言末行 `  }`）；重建 9.5.9–9.5.11 整区并删除遗留 `palKeyFix`；`node --check` 通过。
- **事故 3：补丁里的正则转义错误（非 raw 字符串）**。
  - 现象：补丁 `assert s.count(old)==1` 找不到目标，误以为补丁没落盘。
  - 根因：Python 三引号非 raw 字符串里 `\\(` 实际写入文件的是双反斜杠，而源码只有一个反斜杠，正则不匹配。
  - 修复：带反斜杠的正则补丁一律用 Python `r` 前缀 raw 字符串；写前先 `print(repr(old))` 或 `assert count` 定位。
- **事故 4：测试先失败后补丁，顺序与假绿风险**。
  - 本次没有踩假绿（每次 `python patch.py` 后都紧跟 `node --check` 且每段命令之间有 `$LASTEXITCODE` 判断），但多次在 `python` 报错后仍继续跑了后面的命令，靠手工看输出才没误判。重新强调：`python patch.py; if ($LASTEXITCODE -ne 0) { exit 1 }; node --check ...` 顺序不能省。
- **事故 5：整行重写 `B_WARD` 条目丢掉行尾逗号**。
  - 现象：`node --check tests/e2e-skill-fx-b3.js` 报 `SyntaxError: Unexpected token '{'`（第 32 行 `tiebi` 行）。
  - 根因：python 用 `ln[:a] + newtail` 替换 `tag:` 到行尾，原行以 ` },` 结尾而新行写成 `] }` 少了逗号。
  - 修复：统一给 9 条被改写行补 `,`；之后每次改测试文件都先 `node --check` 再跑。

---

### 6.8 二次重制期间的补丁与实拍脚本坑（2026-12-26）
1. **PowerShell 里 `python -c "...\"...\""` 内嵌转义双引号连环翻车**：PowerShell 会把内层 `\"` 处理成普通 `"`，Python 字符串提前闭合，后半段代码裸露成表达式甚至报 `The '*' operator failed` 之类的解析错，导致补丁根本没写入（前面若没卡住后续测试就会假绿）。**铁律**：复杂补丁一律 `$py = @' ... '@`（`'@` 顶格独占一行）+ `Set-Content -LiteralPath "$env:TEMP\xxx_vN.py" -Value $py -Encoding UTF8` + `python "$env:TEMP\xxx_vN.py"`，每版换新文件名。
2. **删视觉层前靠猜变量名，删了个寂寞**：以为 B10 盾内橙色竖柱变量叫 `stream`（Grep `stream` 找不到），真实变量名是 `goldFire = skillVStreamFlames(..., 'gold', ...)`，火根在盾底往上烧进紫盾。**铁律**：按函数边界提取函数体，列出所有 `skillVStreamFlames` / `*Fire` 赋值变量并核对其颜色参数（`'gold'`/`'#ff...'`），确认后再按精确行删。
3. **多参数几何函数少传中间参数，后面全错位**：`skillVCrescentFlameD(x0,y0,x1,y1,liftH,halfW,waveAmp,ph)` 共 8 参，少写 `waveAmp` 会把 `ph` 挤进 `waveAmp`、`ph` 变成 `undefined` 引发 `hasUndef: true`（`Math.sin(undefined)` 得 `NaN`）；另外若引用了函数外层已被删掉的局部变量 `ph/breathe` 也会 `ReferenceError`。**铁律**：补 8 参显式实参，相位用自包含表达式，不用外层易失联局部变量；写完必查 `innerHTML` 里 `undefined` 和 `NaN` 都为 0。
4. **替换函数体边界别靠固定缩进正则**：文件里有的函数带 2 空格缩进、有的顶格，内部还有嵌套子函数。统一用「跳过字符串（单双引号/反引号）与行/块注释后的大括号深度配对 `extract_func(src, 'funcName')`」定位精确首尾，替换前断言 `src.count(header)==1`，写盘后先 `node --check` 再跑浏览器 E2E 查 `ReferenceError`。

## 七、批次 B / C 专属代码暗坑预警（2026-12-26 核查源码新发现）

> 以下 7.1–7.4 是开工前为写文档逐行核查 `fx-skills.js` 与 `battle.js` 发现的尚未爆发地雷；**批次 B 实装时已全部按预案处理并通过 b3 验证**（AOE 命中分支、`playSkillEcho` aoe 分支、`wardB*` 映射与门控、`buff` 归族继续留给批次 C）。7.5 为批次 B 实装期间新增的实测踩坑。

### 7.1 AOE 填进 `SKILL_AOE_MAP` 后，首段每个敌人身上的命中层会变空
- **触发链**：`battle.js` L817 一旦 `skillAoeOf(card)` 返回非空 `aoeDef`：
  - L822：`await playAoeFX(card, pEl, els, ...)` 播主范围演出；
  - L873–879：进入 `for ti` 每个存活敌人循环时，`aoeLive = !!aoeDef && segOk` 为 `true` → `skillLive` 为 `true` → **跳过 `starBurst(eEl)` / `ringFX(eEl, ...)` 旧兜底**（L881 走不到），改为调用 `playSkillImpactFX(card, eEl, { tier, kind, index: i }, ...)`。
- **地雷**：当前 `playSkillImpactFX`（L3373–3394）只处理了 `lance`、`drain`、`slash` 三种 `*Of`，**没有 `skillAoeOf` 分支**，直接 `return Promise.resolve(false)`！
- **后果**：AOE 首段所有敌人在结算扣血帧**没有任何贴身命中反馈**（不爆星也不冒环，只剩主 `playAoeFX` 画的场面层）。
- **正确接法（只改 `fx-skills.js` 即可，无需改 `battle.js`）**：在 `playSkillImpactFX` 的 `slash` 分支之前加上 `var aoe = skillAoeOf(card); if (aoe) { ... return ...; }`，为每个目标 `eEl` 返回一个轻量、不遮 UI、到点自清理的单体命中层（如灰烬风暴=目标脚下火柱+火星溅射，回旋斩=目标局部十字裂口+气刃切痕），注意多敌时按 `index`/敌位置错开几毫秒层次，并遵守真 UI 遮挡检测。

### 7.2 多段 AOE（如灰烬风暴）第 2 段会被播成「普通斩击刀光」
- **触发链**：`battle.js` L851：第 2 段起（`i > 0`），只要 `(drainDef || aoeDef)` 成立，就调用 `playSkillEcho(card, echoEls, ...)`。
- **地雷**：当前 `playSkillEcho`（L3296–3297）写的是：
  ```js
  var drain = skillDrainOf(card);
  if (!drain) return playSlashEcho(card, els, optsOrAllowed);
  ```
  只要不在汲取表里，**一律回退给斩击刀光 `playSlashEcho`**！
- **正确接法**：在 `playSkillEcho` 中先判 `drain`，再判 `var aoe = skillAoeOf(card); if (aoe) return playAoeEcho(aoe, arr, optsOrAllowed);`（新建 `aoe-echo` 轻量层：范围火雨余波/二次旋风气环，根 class 与 `data-echo` 独立，如 `data-echo="aoe"`，不复用 `drain-echo` 也不掉进 `playSlashEcho`）。单时钟 400–540ms 自清理，不 `await`。

### 7.3 「蓄能壁垒」（护甲+蓄力）与「血月契约」（力量+易伤）的族属与兜底环
- **「蓄能壁垒」数据**：`block: 3` + `charge`，按八大族归属 **`buff` 强化族**（7 张 buff 之一）。
  - `battle.js` L1080 只有 `wardLive`（在 `SKILL_WARD_MAP` 里）才调 `playWardFX`；L1083 `if (!wardLive && !buffDef) ringFX(pEl, '', 0.9)`。
  - 若只放进 `SKILL_BUFF_MAP`：走到 L1197 `if (card.charge)` 分支触发 `callBuff()`（受 `buffPlayed` 单次守卫保护只播一次，后续 `block`/`draw`/`energy` 分支再调 `callBuff` 会自动忽略），且 L1083 默认白色 `ringFX` 因 `buffDef` 存在自动关闭。
  - **结论**：「蓄能壁垒」只放 `SKILL_BUFF_MAP`（不要同时塞进 `SKILL_WARD_MAP`），在 `playBuffFX` 内部针对该变体把**铜金护甲壁垒质感 + 蓄力金光汇入武器**合在一个演出里即可，完全不需要改 `battle.js`。
- **「血月契约」数据**：`strength`（自身力量）+ `vuln`（给敌方易伤）。
  - 只放 `SKILL_BUFF_MAP` 时：L1124 `callBuff()` 在骑士身上播红金血月契约光柱；L1139 敌方易伤走 `callHex(eEl, () => ringFX(eEl, 'pink', 1.0))`，因 `hexDef` 为 `null` 自动播**粉色易伤提示环**。
  - 保留这枚粉色易伤环是项目一贯的状态提示约定（攻击牌命中 `foe.status.vulnerable > 0` 时也保留 `ringFX('pink', 0.55)`，见 L880），不要把它当「贴纸残留」误删。

### 7.4 `ward` 触发字段门控与「潮下低语」多敌重复叠加
- **`ward` 门控条件**：`battle.js` L1080 是 `if (wardLive && (card.block || card.emberShield || card.emberShieldIfAttackPlayed)) playWardFX(card, pEl, skillEpOk)`。已核对批次 B 待做的 12 张 ward **全部满足** `block`、`emberShield` 或 `emberShieldIfAttackPlayed` 至少一项，放入 `SKILL_WARD_MAP` 后均能正常触发，且 `playWardFX` **不 `await`**，沿用 `await fast(240)` 等原节奏。
- **`hex` 多敌重复调用陷阱**：
  - 单体 `hex`（厄运印记 `vuln`、余烬回响 `burn`、灼痕刻印 `scorch`）每个目标只调一次 `callHex(eEl, ...)`；
  - 但**潮下低语**是 `weakAll`（全体虚弱），在 `battle.js` L1109–1116 的 `for` 循环里**对每个存活敌人各调用一次 `playHexFX(card, eEl, skillEpOk)`**（参数第 2 个是该敌人的 `eEl`）。
  - **坑**：如果给潮下低语设计的是「全场大范围潮雾背景 + 敌人额头青潮纹」，直接按单目标函数写就会画出 **N 份全屏潮雾叠在一起**（透明度叠加到过曝、DOM 数量翻 N 倍、甚至多份大气层元素超出遮挡阈值）。
  - **正确做法**：把潮下低语设计成「以每个目标 `eEl` 为中心的局部潮纹落印 + 该敌脚下潮水光池」（天然支持多目标各自绽放、互不重叠），或者在 `playHexFX` 内部对「全屏氛围层」做去重守卫（同一场 epoch / 120ms 内已存在同卡的全局氛围节点则只更新坐标不再新建一份全屏层）。优先推荐局部落印设计，干净可控。

---

### 7.5 批次 B 实装中新增的实测坑（2026-12-26，下一批同样适用）

1. **「好看」不能只看缩略图**：`--shots` 四联分镜 2048×1152 缩到 400px 预览时，厚实银白螺旋月刃（B02）看上去像一根细线，实际 1:1 原帧是清晰月刃——怀疑「太细/看不见」时先裁 1:1 原像素（`%TEMP%` 里 `frame_x.png`）再下结论；反之 B08 的金色切面盾缩略图就显土黄，放大后确认是配色问题，换成黑曜紫晶就对了。
2. **实心大块会盖住角色**：`ward` 特效层在角色 DOM 之上绘制，实心高背石座（B13 第一版）会整块遮住骑士。凡是要包住/立在角色身后的结构（王座、拱门、盾牌），用**镂空描边框架 / 半透明**，不要用实心填充；改完务必看 ② ③ 帧骑士是否完整可见。
3. **渐变方向要「底热顶暗」**：火焰波/火柱/石座之前用横向渐变像贴纸色块；`skillBVertGrad`（`y1=1 → y2=0`, offset 0=底）配底部热色、顶部透明/暗色才有体积感；火柱要「底宽顶尖」（`pow(1-u, 0.72)`），单条粗弧只会像牛角。
4. **voronoi 切面盾可参数化复用**：`skillBShieldHtml` 同时服务 `ironoath`（银蓝冷钢）与 `oathwall`（黑曜紫晶），靠 `dark/mid/light/edge/hi/stroke` 与 `plateSw` 换皮；想换色只改调色参数，不要再复制一份 500 行函数（会很快吃满 450KB 预算）。
5. **新公共件放对位置**：`skillBVertGrad/skillBShieldHtml/skillBVineSmp/skillBThornD` 定义在第一批 ward 函数之前，`wardB*` 与 AOE 函数都能用；`skillBShieldHtml` 返回的板件初始 `opacity=0`，必须在 paint 里按阶段赋 `opacity`，否则实拍 ① 帧可见件数为 0 会被 b3 断言拦住。
6. **测试探针取样**：`setState()` 的 hand/enemies 数组会被战斗流程原地修改，`hp0` 必须在 `playCard` 前读 `getBattleEnemies()`；按 class 收集 root 去重会漏算「同类多目标」次数，需保留带重复的 `rootAll`；回旋斩 `hits:1` 没有 echo，不要断言 `echoOk`。
7. **分镜文案也是代码的一部分**：`B_WARD` 的 `tag`/`subs` 直接印在四联分镜标题上，视觉重做必须同步改写 9 条文案（见 `e2e-skill-fx-b3.js` L31–L42）；改完重跑 `--shots` 使 PNG 标题同步。

---

### 7.6 批次 B 二次重制（去贴纸感、对齐余烬飞弹体积核）实测坑（2026-12-26）
1. **`crescentGeom` 漏返回 `d` → `NaN` 静默截断 SVG path 成「半圆饼」（B12 重灾根因）**：
   - **现象**：B12 逆潮步预期是双尖新月潮刃，实拍出来是左右两个巨大蓝色半圆饼，底部白沫呈两个白球。
   - **根因**：`crescentGeom(x0,y0,x1,y1,lift,w0)` 内部算好了外弧 `d` 和内弧控制点，但 `return {x0,y0,x1,y1,cx,cy,..., ex,ey, nx,ny};` **忘了返回 `d: d`**；调用处 `var G = crescentGeom(...); var d = G.d; ...` 得到 `undefined`，拼进 SVG `d` 属性时变成 `"M... Q... NaN,NaN ..."`。浏览器 SVG 解析器遇到非数值 `NaN` **不抛 JS 异常**，只是丢弃该点之后的全部指令并自动闭合路径 → 内弧被吞、只剩外弧闭合的半圆饼！临时自检脚本只查 `html.indexOf('undefined')` 漏查 `NaN`，因此漏检；正式 `b3` 本就有 `nan===0` 断言，正式测试不会被它蒙混过关。
   - **根治与预防**：`crescentGeom` 返回值补上 `d: d`；所有 SVG 自检**必须同时检查 `'undefined'` 与 `'NaN'`**（大小写敏感匹配 `NaN`）。
2. **拍板内核里的「瞬时光斑」和「爆散瓣」不能拿来常驻循环（B09 白圆饼根因）**：
   - `skillVBurstKernel` 里的 `.sv-b-bloom` 设计寿命是 `la < 280ms` 的一瞬白炽爆闪（放在火心的大白椭圆光斑），如果为了「让火团一直亮」把 paint 参数 `la` 锁在 `~116ms` 常驻，就等于在火团中心**钉死一颗半透明白圆饼**，怎么改外层都像贴了个白饼贴纸！同理 `.sv-b-lobes` 是按 `la` 做一次性爆散衰减的瞬时瓣，不能当持续呼吸的外圈火焰用。
   - **正确配方**：常驻体积火核直接复用 `skillVBurstKernel` 原生图集 + 碎晶粒子部分，**删除其 `.sv-b-lobes` 与 `.sv-b-bloom` 节点**；paint 里把图集内部帧锁在浓郁火芯窗口 `va = 116 + 26*sin(local*0.0085+seed)`（对应图集第 4–9 帧翻卷火芯），外圈火焰用自己的 `skillVFlameMaker` 火舌独立绘制。
3. **外圈矢量火舌一旦「又大又胖又等分环排」，必毁图集体积**：
   - **毛球/向日葵瓣**：`r = size*(0.11..0.16)`、`stretch≈1.1` 的火舌放大后单瓣宽 50–80px（宽几乎等于高，是大圆胖团），16 瓣叠在图集上把图集自己的流体丝缕纹理完全糊死，看起来像棉花糖/向日葵花瓣。
   - **孤立落叶/羽毛串**：火舌方向 0–360° 均匀散开、且 `rise`（上升位移）给到 `size*0.5+` 时，细火舌会脱离火体像一圈飞出去的枯叶/花瓣；串一条金轨珠线更像「金线串糖葫芦」（B09 中途自审直接打回）。
   - **正确参数**：图集本身占体积主体，外圈火舌只做「舔舐火缘的细长尖火苗」——`r = size*(0.03..0.056)`、`stretch = 1.85..2.15`、方向集中在正上方 `-90° ± 39° / ± 64°` 扇形内、`rise = size*(0.13..0.25)` 紧贴火体上缘短距升腾，再用不对称微扰打破对称花形。
4. **`skillVAtlasMake` 的 `size` 含透明边，可见火焰直径约 `0.62×size`**：
   - 写 `size=148` 以为有 148px 宽火焰，实拍可见火焰只有约 85px，三团摆 `(cx+40)/(cx+105)/(cx+170)` 彼此分离像三簇孤立小火苗。
   - 设计火墙/火翼时一律按 `visibleD ≈ 0.62*size` 计算重叠量（B09 最终三簇 `size` 232/288/206 才能连成一气呵成的斜向烈焰墙）。
5. **`arcane` 图集烟底 + `sxLutVoid` LUT = 白雾棉球；圣火配色要贴合卡面语义**：
   - B10 不熄壁垒用 `arcane` 图集 + `sxLutVoid` 染紫火，不管 `palKey` 怎么调，图集下半部的烟雾底都会被 LUT 映射成淡紫白雾团（像两团白棉花），外圈紫火 `obsidian` 色板 `core` 偏浅紫又拉成柳叶/海胆刺。
   - **破法**：B10 名字本叫「不熄壁垒 / 余烬护盾」，紫晶切面圣盾本身已经承担了紫/虚空元素，盾后圣火改用**原生 `fireBurst` 图集（`molten/ember`）的金红余烬圣火**——没有白雾烟底、火丝细腻真实，且与盾面发丝级熔金接缝流光天然呼应，紫+金红撞色高级感远好于满屏紫海胆。
6. **局部单位坐标系下线宽会被外层 `scale(S)` 放大数倍**：
   - 在 `.sv-sh-wrap`（`viewBox` 单位经 `translate(x,y) scale(S*0.9)` 放大到约 90 倍）内部写 `stroke-width="0.038"`，屏幕上实际渲染约 `0.038*90 ≈ 3.4px` 的粗金条，瞬间破坏精细感。改 `0.011 / 0.0055` 才是约 1px / 0.5px 的发丝级熔金接缝。
7. **晶柱阵前密后疏会把体积火挡死成「蜡烛圈」**：
   - B07 初版晶柱 `w:36..42`、中心间距只有 `40..46`，前排黑晶柱把后层火焰挡得严严实实，只从柱顶冒一点小火苗像生日蜡烛。拉大行距缝隙、柱宽收至 `27..40`、让火团在晶柱下层/后层喷出，才能看到「晶缝透火、烈焰冲天」。
8. **实拍预览蓝框残留的真凶是 `.float` 而不是 HUD**：
   - 早期 `SHOT_CLEAN` 去重 `.float-text` 并按 `textContent` 全等隐藏内层 span，结果 `fx.js` 创建的飘字节点是 `<div class="float ward">…</div>`（文字为 `🛡铁誓` 含 emoji 前缀，对不上纯 `'铁誓'`），或者文字藏了外层 `.float` 蓝底圆框没藏，留下一排**空蓝框**；而左上角真正的「🛡 护甲 3」是 HUD 状态条不能删。
   - **正确做法**：`SHOT_CLEAN` 统一 `document.querySelectorAll('.float, .float-text, .ftext').forEach(function(n){ n.remove(); })`，直接移除整个飘字 DOM 节点，既不误伤 HUD 也不留空框。正式 `--shots` 用真实时钟驱动时若担心残留，在每帧截图前调一次 `SHOT_CLEAN`。

## 八、一页纸防再犯检查清单（打印级）

### A. 动手改代码前
- [ ] 版本号锁定 `3.5`、缓存 `cb-shell-v3.5`、PRECACHE `170`；不改战斗数值、卡牌数据、存档结构，`battle.js` ≤ 116,736 B（当前 114,324 B）。
- [ ] 已读目标函数头部与 paint 段，确认局部变量名（如 `R` 不是 `size`，`soul` 布尔量）和已存在的辅助函数名。
- [ ] 已牢记 37 张经典卡运行时 `card.id === undefined`、16 张扩充卡才有英文 `card.id`（`cardOf` 不合并 `inst.id`）；映射项必配 `names: ['中文名']` 兜底，行为分支只用 `variant`/`extra`/`soul`/`moon`/`scythe`/`palette` 显式字段，绝不写 `spec.id === '英文键'`。
- [ ] 若碰 AOE/跨界牌，已对照本手册第七章 4 颗暗坑核对 `playSkillImpactFX`、`playSkillEcho`、`callBuff`/`callHex` 与多敌循环。

### B. 编写 SVG 与渐变时
- [ ] **所有 `root.innerHTML = ...` 都在 `skillAttachDefs(root, defs)` 之前**；且没有后置的子节点 `innerHTML` 把 `<defs>` 所在子树清掉。
- [ ] `mkRad` / `mkRadU` 返回值按字符串用（`url(#' + id + ')'`）；`skillRGrad` 返回值按 `.id` 用（`url(#' + g.id + ')')`；全文无一处 `url(#undefined)`。
- [ ] 嵌套图集外层 `<svg viewBox="0 0 224 224">` 不加 `filter`，`filter` 只挂内层 `<image>`（`atlas.img`），外层 `viewBox` 与宽高固定。
- [ ] 新装饰放进正确的分层 `<g>` 里（不破坏血系 `data-atlas='blood'` 第一张、`.sx-drain-wisp-g path === 0`、魂系恰好 5 条等选择器计数契约）。
- [ ] 色板符合语义：血系深酒红猩红去橙，冷烟零火舌、紫黑/霜蓝配套，毒绿配 `sxLutVerdant`，无 `#emberFlameLobe` 叶片串、无 `stroke-dasharray` 灯珠线、无贴纸几何符号。
- [ ] 源码零 `Math.random`（统一 `skillHash01(seed, i, salt)`），同一标签字符串里不出现两个 `class="`，`versionTag` 按当前批次维护，文件 LF 行尾。

### C. 测试与实拍时
- [ ] 补丁用全新 `.py` 文件名、内存替换 `assert s.count(old)==1` 全部通过后再原子写盘；PowerShell 每条命令后接 `if ($LASTEXITCODE -ne 0) { exit 1 }`。
- [ ] 先 `node --check src/ui/fx-skills.js`，再跑对应非实拍（斩击 `node tests\e2e-skill-fx.js`、汲取 `node tests\e2e-skill-fx-b2.js`），确认非实拍全绿再跑 `--shots`。
- [ ] 不跑未重写的旧贴纸契约（当前仅 `b4` 禁跑；`b3` 已重写为批次 B 现行契约：非实拍 30/30、`--shots` 44/44）；不放宽数值/时序/不遮 UI 硬契约。
- [ ] 遮挡检测覆盖全部可见新图层（不要只查主丝带漏掉光柱/血瀑/全屏雾），优先走 `overlapsProtectedUI` 像素级 `isPointInFill`。
- [ ] 实拍必须 `prepBattle` 进战斗、每张牌前重载页面、`cleanShotStage` 清残影、`parkActorAnims(el, 118, false)` 避开 50ms 白闪峰值、③ 帧按规则处理刀光层、`silenceExtras` 停掉无关时钟。

### D. 交付前
- [ ] 全部四联分镜（不抽检）和主预览**亲自 `Read` 目检**：无纸团、无贴纸、无尖刺/灯珠廉价感、无孤立细线/白弧/残片、无乱码、不遮手牌/血条/敌人意图。
- [ ] 文档里的数字（字节数、通过率、版本、牌 ID、真实 `id` 有无）全部来自实测或源码核对，不靠记忆估算；副标题与实拍图上文字一致。
- [ ] 跑版本相关定向回归：`npm test`（当前基线 317/317）、`npm run test:e2e:v341`（21/21）、`npm run test:e2e:fast`（7/7）及本批次两套专项；迭代期内遵守省积分约定**不重建 exe、不打 PWA zip、不跑全量回归与模拟**（版本末期统一执行）。
- [ ] 汇报写清：改了哪些文件、测试结果、未验证/未执行项，并向用户交付预览图拍板后再进入下一批。

## 九、批次 C 与「技能放出去但没特效」专项排障实录（2026-12-26）

以下全部是本轮实装批次 C 和修「无特效 BUG」时**真实踩过、并靠看截图/跑探针抓出来**的坑，后续修改特效或写测试前逐条对照，别再用同样的方式翻车。

### 9.1 最隐蔽的「没特效」真凶：`skillFxClock` 静默吞异常 + `done` 无条件删根

- **源码机制（必读）**：`fx-skills.js` 的 `skillFxClock(duration, allowed, paint, done)` 在真实时钟分支里：
  - 首帧 `paint(0)` 直接同步调用（不在 `try` 里）；
  - 后续 rAF `tick` 里写的是 `try { paint(age); } catch (e) { stop(false); return; }` —— **异常被静默吞掉**，控制台 `Runtime.exceptionThrown` 收不到，测试的 `cdp.errors` 是 0；
  - `stop(false)` 调 `done(false)`，而 `skillVCRun` 传进去的 `done` 是 `function (completed) { skillCleanRoot(root); settle(true); }` —— **它根本不区分 `completed` 是 true 还是 false，一律删根并 resolve**！
- **本轮真实抓到的两例**：
  1. C08 `cvLightningD` 调了全文件根本不存在的 `h3(` 哈希函数（别的模块里有局部函数不代表全局有），第一帧 `paint(0)` 直接炸；修复为文件内自包含确定性哈希 `cvHash01(seed, k)`，并在 `b4` 加「C 段源码 `h3(` 调用计数 === 0」静态断言。
  2. C01 重构时把 `dirs` 方向数组改成了 2 项，循环却漏改还是 `for (i=0; i<4; i++)`，画到 `i=2` 时 `dirs[2][0]` 抛 `TypeError`，在真实 rAF 下第 2 帧就把根删了（实机看就是「放出去闪一下都没看清就没了」）。改成 `i < dirs.length` 后复测全绿。
- **防再犯铁律**：
  - 任何新写的绘制辅助函数只用本文件已定义或自己内联定义的函数，写完立刻 `grep` 确认函数名存在；
  - 改数组长度时同步改所有遍历它的循环上限（优先 `for (i=0; i<arr.length; i++)`）；
  - **新增牌/改绘制逻辑后必须做「全年龄 `paint` 扫描」**：在测试里逐帧 `paint(age)`（从 0 到 `dur` 每 8–12ms 一次）不抛错、所有 path `d` 不含 `NaN|undefined`；再跑 `visibility` 看真实时钟寿命是否 ≥ `dataDur - 170ms`。

### 9.2 「超预算自动压缩」误杀主特效（第 4 张起连余烬飞弹都不飞）

- **完整链路复盘**：
  - `fx-skills.js` 入口 `skillEntryAllowed()` 最初图省事直接 `return fireballSegmentAllowed()`；而 `fireballSegmentAllowed()` 定义在 `fx.js` L142，包含 `!v24?.isResolveSkipped?.() && !v24?.isCardBurstOverBudget?.()`。
  - 玩家一回合连续出牌时，V24 从第 4 张牌起判定 `isCardBurstOverBudget() === true`（设计本意只是压缩后续节拍等待时间 `fast(ms)` → `min(ms,35)`，不是不让放特效！）。结果第 4 张起 `skillEntryAllowed()` 返回 false → 所有 52 张技能特效全部哑火。
  - 更坑的是：**余烬飞弹 `yujin` 本身也调 `fireballSegmentAllowed()`**（`fx-ember-missile.js` L150 起飞前 return、L287 飞行时钟 `allowed`、L381/L467 爆炸时钟）。`battle.js` 里 `fireball` 分支不走 `slashLive`/`skillLive`，超预算时余烬飞弹既不飞、命中层又被 `showFireballImpact = fireball && fireballSegmentAllowed()` 关掉，连兜底星爆都被跳过 → **第 4 张余烬飞弹只剩跳伤害数字，特效为零**（这是 `visibility` 测试在 `overBudget=true` 下真抓出来的 FAIL，不是推测）。
- **修法**：`skillEntryAllowed()` 独立只判 `skillAnimFull() && !document.hidden`；`fx.js` 的 `fireballSegmentAllowed()` 删掉 `!isCardBurstOverBudget()`，只保留 `animLevel !== 'off' && !document.hidden && !exitOpen && !isResolveSkipped`。
- **验证**：`visibility` 用 `await b.playCard` 依次真实打出前 3 张牌（制造真实 V24 计数），第 4 张打出后读 `V24.isCardBurstOverBudget()` 确认 **`true`**，再验证猩红契约、斩魂、黑曜壁垒、余烬飞弹四族代表全部正常出根并有峰值可见图形。

### 9.3 「跳过结算」不能一刀切：入口与运行时的正确分工

- 我一度把 `isResolveSkipped()` 也从 `fireballSegmentAllowed()` 删掉（让余烬飞弹跳过时也继续飞完），结果 `npm run test:e2e:v341` 立刻报 1 项 FAIL：「余烬飞弹：快速、无闪光、跳过和关闭设置生效」。原因是 `e2e-v341.js` 明确测试 `window.V24.skipResolve()` 后**不应残留 `.fireball-flight-layer` 和 `.fireball-impact`**——**玩家主动点跳过就是不想看这段动画，立即收束是正确产品行为**。
- 同时核查 `v24.js` 源码发现关键事实：`skipResolve()` 只在 `inPlayerResolving()` 时把 `resolveSkipped = true`；而每次 `playCard` 开头（`battle.js` L722）调 `V24.cardPlayed()` 会执行 `resolveSkipped = false`。**所以 `isResolveSkipped` 是单牌作用域标志，不会污染下一张牌。**
- **最终定稿分工（也是后续改特效必须遵守的契约）**：
  - 入口 `skillEntryAllowed()`：**不查** `isResolveSkipped`、**不查** `isCardBurstOverBudget`（新牌永远允许启动主特效）；
  - 运行时 `skillLiveAllowed()`：**查** `isResolveSkipped`（玩家主动点跳过时当前牌立即收束清场，不赖在屏幕上），**绝不查** `isCardBurstOverBudget`（超预算不提前掐停正在播的特效）；
  - `fx-ember-missile.js` 保持零改动，它走 `fireballSegmentAllowed()` 同样满足上面两条边界。
- **效果**（`visibility` 34/34 实测）：超预算第 4 张完整播；主动 `skipResolve()` 后 320ms 内 DOM 清零且力量数值已加；紧接着打出下一张 buff 牌寿命 912ms 四段齐全。

### 9.4 视觉残留与坐标错位三坑（初版 12 张集体中枪）

1. **地面特效库 `skillVBurstKernel` 直接当空中爆裂用**：它默认带地面火池 `sv-b-gpool`、焦痕 `sv-b-soot`、地面余烬 `sv-b-ew1/ew2` 和地面火舌 `sv-b-fg1/fg2/fg3` 共 7 类元素。放到敌人胸口高度后，画面里敌人脚下或头顶就漂着一个**扁平金色圆盘**。修法：另写 `cvBurst2` 只保留体积爆团图集与三维飞溅火星/碎屑，**永久剔除地面 7 类**（`b4` 断言批次 C 根内地面残留类为 0）。
2. **`<g>` 包绝对坐标子元素却漏写 `translate(cx,cy)`**：把一组绝对屏幕坐标画好的环/光晕塞进 `<g class="sc-halo">` 时忘了加 `transform="translate(cx,cy)"`（或里面又混用了相对 `0,0` 坐标），结果在 `(0,0)` 画布左上角留下一个残盘。修法：容器 `<g>` 内子元素统一使用**局部相对坐标**，`<g>` 自身显式 `setAttribute('transform', 'translate('+cx+','+cy+') ...')`，截图目检四角落。
3. **高潮放在 `form` 段 + 一次性粒子早夭 → `surge` 帧空场**：批次 C 的 `b4` 实拍四帧在 `[formAt*0.48, formAt+45, surgeAt+95, dissAt+(dur-dissAt)*0.42]` 采样，主生命周期峰值必须在 `surgeAt` 之后依然饱满。如果把爆裂、散瓣、闪光全放在 `form` 段（100–200ms）放完，粒子寿命设 220ms，`surgeAt+95`（约 330ms）去拍 `surge` 帧时**所有粒子已经死光了**，拍出来像个空场/只剩小图标。修法：器物主形态与环绕丝带做成贯穿 `form → surge` 的持续体，爆裂/波环/火冠的主峰锚定在 `surgeAt` 前后并保证寿命覆盖 `surgeAt + 95ms`（最好持续到 `surgeAt + 300ms` 以上再消散）。

### 9.5 UI 遮挡与 `skillVSoftAura` 的几何边界陷阱

- `overlapsProtectedUI` 用 `isPointInFill()` 检测，对带 `<radialGradient>` 从中心不透明渐变到边缘透明的**柔光椭圆（`skillVSoftAura`）**，**只看外轮廓几何形状**（只要节点 `opacity>0.16`），不管那一圈其实已经快透明了。
- 实例：C11 潮下低语 `skillVSoftAura(ctx.under, ctx.defs, cx, cy + 20, 164, 168, 'tide')` 在**双敌左侧敌人站位**（左敌中心 x≈1199、aura 中心 y≈525）下沿延伸到 y=693，擦到了中央手牌顶边 y=675（手牌保护框往上还有余量），单敌站位时却刚好擦不到。
- 修法：把 C11 的 `aura` 收紧为 `skillVSoftAura(ctx.under, ctx.defs, cx, cy - 12, 140, 130, 'tide')`（下沿退到约 y=623，离手牌顶 52px 净距），并在**双敌左侧站位**下跑 4 帧 `overlapsProtectedUI` 确认 `uiHits=[]`。以后凡是带 `aura`/大椭圆的特效，必须在单敌和双敌左/右站位都测遮挡。

### 9.6 实拍净化脚本反噬：把手牌藏了，既毁预览图又让遮挡检测漏检

- 旧测试的 `cleanShotStage` 会把手牌扇形中 `top < 中位数 - 20` 的高出手牌设 `visibility: hidden !important`，而且后续没有恢复。造成两个后果：
  1. 预览图里扇形手牌**只剩中间 2 张残缺牌**，像界面坏了；
  2. `overlapsProtectedUI` 的可见性过滤会**跳过 `visibility === 'hidden'` 的元素**，等于把最高的那几张手牌从遮挡检查名单里剔掉了——真正的遮挡反而测不出来（假绿）！
- 正确做法（已写进 `b4` 的 `SHOT_CLEAN_LOCAL`）：不隐藏任何真实手牌！只：① 取消 `#handArea` 的 CSS 动画并设 `#handArea * { transition: none !important; }` 让手牌立即归位；② `k.style.removeProperty('visibility')` 保证全部可见；③ 仅移除 `.card-ghost` 飞行残影与 `.float/.float-text/.ftext` 飘字、隐藏 `#battleVsTitle/#v31Tip` 调试标题。然后对所有可见手牌严格跑 `overlapsProtectedUI`。

### 9.7 自审推翻案例：C09「余烬回响」为什么第一版像挂了个铜铃图标

我已经跑通了 83 项测试断言，但自己看正式成片时觉得 C09 太静、太单薄，「角色这么精细，结果放出来像贴了个铃铛图标」，于是主动推翻重制，没有交差了事。复盘它「明明画了 8 个波环却看不见」的 4 个技术原因：

1. **透明度系数笔误**：最粗的 11px 主金环代码里写了 `op = ... * 0.24`（系数 0.24，几乎是透明的），反而是 2px 的细线写了 `0.9`。改为主金环宽 13、透明度系数 **0.88**，白炽次环系数 **0.95**，暖橙中环 **0.55**。
2. **波环被器物本体挡住**：铜钟半宽 96px，原波环最大 `rx` 才 148、第二轮初始 `rx=78` 从钟肚子里往外扩，前几帧全在钟身后面。修法：`baseR` 取 96/92/86（贴着钟缘出生），`spreadR` 128/122/126 让它迅速扩到钟身之外（最终 `rx` 达 210+），中心对准 `(cx, cy+14)`。
3. **爆裂出生时间晚于截图时刻**：`cvBurst2` 的 `b2` 写了 `born = surgeAt + 88`（323ms），而 `surge` 截图点在 `surgeAt + 95`（330ms）——爆裂才出生 **7ms**，尺寸和透明度还没长起来！修法：`b1` 提前到 `surgeAt - 15` 起爆、`b2` 提前到 `surgeAt + 8` 起爆，寿命 680/600ms 保证 `surge` 帧正处鼎盛。
4. **火方向朝下又藏底层**：背火朝下烧且放在最底层被钟身挡完，只剩几根细毛。修法：改成**三簇从钟后向上升腾的金红火冠**（`crownFireL/R/M`，方向 -114°/-66°/-90°，`sizeK` 2.05–2.2，强度 `crownU` 随 surge 起落），视觉体积立刻撑起来。

同理 C07「燃魂」初版花瓣用了带折角的直线路径像「黑折纸飞镖」，改成三层三次贝塞尔曲线（C 指令）圆润花瓣后才像真正的赤金火莲。**教训：测试全绿只代表「没坏、没遮 UI、数值对」，不代表「好看」——最后必须自己亲眼 Read 主预览大图审一遍，看着像图标/贴纸就主动推翻，别拿给用户看。**（小新原话：「跟这么精细的角色立绘比起来像贴图」「水平跟前面的一样，不得掺水」。）

### 9.8 写测试与探针时踩的 7 个真实误区（防假 FAIL / 假 PASS）

1. **把 `playCard` 的 Promise `done` 当成「特效播放完毕」**：`skillVCRun` 在 `age >= formAt + 36`（约 186ms，高潮成形）就会 `settle(true)` resolve，好让后续战斗结算不卡顿；但 DOM 根节点会继续播到 `data-dur`（900/920/1120ms）才自然清理。我第一版 `visibility` 写成「等 `playCard` resolve 后再 `wait(320)` 就检查」，结果在根才活了 500–600ms 时就去断言「寿命应 ≥ dataDur-170」和「`stillInDom === 0`」，20 条 FAIL 里全是 `aliveNow: true`（根活得好好的根本没死）！**正确写法**：轮询「根出现过，且随后从 DOM 自然消失」（超时上限 `dataDur + 1800ms`），再用 `removedAt - born` 算真实寿命并验证自清理。
2. **连续调 `b.playCard` 不 `await` 被 `resolving` 锁静默拒牌**：`battle.js` L710 `if (resolving || deckOpen) return false`。测试里 125ms 间隔连发 3 次 `b.playCard(heiyao)`，实际只有第 1 张打出去了，后 2 张直接 `return false`——所以测出来的 `overBudget` 是 `false`（假场景）。**正确写法**：循环里 `await b.playCard(i)` 依次等每张结算完再打下一张（`skillVCRun` 在 form 末就 resolve，3 张打完很快，照样在同回合内触发 `isCardBurstOverBudget() === true`）。
3. **数值 `before` 基准在 `playCard` 之后才采**：`playCard` 同步开头就扣能量、移除手牌，`resolveCard` 开头就做自伤扣血/加力量（接触即结算）。如果把 `before` 放在「轮询找到特效根之后」采集，采到的已经是扣完费、加完力量的状态，差值算出来是 0（我还一度误以为没结算）。**正确写法**：在调 `b.playCard` **之前**立刻采 `before` 快照。
4. **状态字段路径猜错**：`b.getState().player.strength` 和 `e.vuln` 都是 `undefined`！真实路径是：
   - 玩家：`player.status.strength`（力量）、`player.status.charge`（蓄力），顶层 `player.emberShield`（余烬护盾，不在 `status` 里！）；
   - 敌人：`enemies[i].status.vulnerable`（易伤）、`weak`（虚弱）、`burn`（灼烧）、`scorch`（灼痕）。
   写数值断言前先打印一次 `Object.keys(player.status)` 核对。
5. **把 `skillVFloorSigil` 自带的刻度虚线当「违规残线」**：脚下的法阵辅助函数自带 2 个刻度虚线环（`stroke-dasharray`），这是美术设计元素（批次 A/B 也有）。正确断言是：**全根所有属性无 `NaN|undefined`**，且**主体器物容器 `bodyCls` 内部 `stroke-dasharray` 数量为 0**（器物本身不准用虚线充数），不要把整个根的法阵环一刀切。
6. **观察器类名漏了余烬飞弹**：余烬飞弹的外层根是 `<g class="fireball-flight-layer">`、火球是 `<g class="fireball-fx">`，**不含 `skill-fx` 也不带 `sx-` 前缀**。只看 `sx-` 的 MutationObserver 会得出「余烬飞弹没出根」的错误结论。写特效通用观察器时务必把 `.fireball-flight-layer, .fireball-fx` 也纳入。
7. **合成键盘事件不一定触发跳过**：测试里 `dispatchEvent(new KeyboardEvent('keydown', {key:' '}))` 不一定满足游戏的监听条件（`skippedFlag` 仍为 false），会误以为测过了跳结算。要测跳过契约，直接调用真实 API `window.V24.skipResolve()`（与 `e2e-v341.js` 一致）。

### 9.9 工具链与预览资产保护

- **PowerShell 内联替换 JS/Python 的双层引号地狱**：在 PowerShell 命令行里用 `.Replace` 往 Python 脚本里塞含 JS 单双引号与反斜杠 `\s` 的字符串，连续两次因 `''` 闭合/双反斜杠转义报 `SyntaxError`。最省心的终极办法：**用 `Write` 工具把补丁 Python 脚本直接写成磁盘上的 `.py` 文件**（脚本里用 Python 原始三引号字符串块包 JS 代码），再用 `python` 执行该 `.py` 文件。全程不经 PowerShell 字符串解析，零转义事故。写 JS 文件前一律先 `assert s.count(old) == 1` 再写盘并 `node --check`。
- **`e2e-skill-fx-pilot.js` 不带 `--shots` 也会重写正式样板预览图**：它底部 4 张样板实拍循环原本没有包 `if (WANT_SHOTS)`，导致日常跑 `pilot` 回归时直接把 `预览图/v3.5预览图/分镜/样板*` 和 `样板原图/` 重拍覆盖。已修复为 `if (WANT_SHOTS) for (...)`：常规回归只跑 16 项功能断言（16/16 PASS），**只有显式加 `--shots` 才输出正式预览图**。（`样板原图/` 16 张已于 2026-12-28 清理；运行 `--shots` 会重新生成该目录。）
- **同步 `package.json` scripts**：新增测试文件若需长期使用，在 `game/package.json` `scripts` 中登记（本轮新增 `"test:e2e:skillfx-visibility": "node tests/e2e-skill-fx-visibility.js"`），但**不改 `"version": "3.5"`**；`sw.js` PRECACHE 只收录 `src/`/`assets/` 静态资源，`tests/` 下新增文件不影响 PRECACHE 数量。

## 十、批次 C 新增一页纸检查项（在原「八、检查清单」基础上增补）

- [ ] **防「放出去没特效」三查**：① 入口 `skillEntryAllowed` 不含 `isCardBurstOverBudget` 与 `isResolveSkipped`；② 运行时 `skillLiveAllowed` 只含 `isResolveSkipped`（不含 `isCardBurstOverBudget`）；③ 改完跑 `npm run test:e2e:skillfx-visibility` **34/34 全绿**。
- [ ] **防静默吞错**：新引用的辅助函数在本文件内 Grep 得到定义；数组循环上限用 `.length`；跑过全年龄 `paint` 扫描（0～`dur` 无异常、无 `NaN|undefined`）并亲测真实时钟根寿命 ≥ `dataDur - 170ms`。
- [ ] **防地面金盘与 `(0,0)` 残盘**：空中爆裂只用剥离地面元素的 `cvBurst2`（禁直接裸调未剥离地面的 `skillVBurstKernel` 做头顶爆裂）；容器 `<g>` 必写 `translate(cx,cy)`、内部统一局部坐标。
- [ ] **防高潮空场**：主波环/火冠/爆裂 `born` 早于 `surge` 截图点，寿命覆盖到 `surgeAt + 300ms` 后；主波环 opacity 系数 ≥0.8、外扩半径大于器物半宽。
- [ ] **防截图假绿与残缺手牌**：测试不隐藏真实手牌、不等 `playCard` resolve 就当特效播完、不非 `await` 连发 `playCard`；`before` 数值在 `playCard` 前采；`aura` 在单敌与双敌左站位都跑 `overlapsProtectedUI`。
- [x] **防状态文案造假**：批次 C 未经小新拍板前，所有文档与回复只写「自审定稿、待小新审图拍板」，绝不替用户写「已通过」（已于 2026-12-27 等来小新确认「可以」后统一改标 ✅）；拍板 A/B 的标记原样保留。
- [x] **CSS 裁剪参数只适配旧立绘（BUG-31）**：`theme-v33.css` 玩家头像按 232% / -15.5% 取景只对旧兜帽立绘 `ash_wanderer.png` 成立；换成全身立绘后窗口落到剑尖/上半身。且 `translateY` 百分比正负方向第一次写反（正值向下=窗口上移），靠真实浏览器截图才纠正——**凡是按像素公式换算出新参数，必须回真实浏览器截图确认，不能只信推算**。
- [x] **rAF 时钟在无头虚拟时间下不给帧**：`--virtual-time-budget` 下 rAF 8 秒只触发 3 次而 `setInterval` 触发 160 次，`skillFxClock` 依赖 rAF 累计时长会让 `await playAoeFX` 永久挂起（`e2e-v22` 卡死在第 29 项）；已在 `skillFxClock` 加真实计时器看门狗兜底。**新写的动画 Promise 必须考虑 rAF 被节流（后台标签 / 无头虚拟时间）时也能收束**。

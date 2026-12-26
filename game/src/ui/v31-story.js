/**
 * 烬誓之旅 · v3.1 剧情包（UMD，无构建 / 无外链）
 * - 第一幕 S0–S8（必需 1,400–1,600 字 + 3 张可选残页）、第二幕 6 节拍（1,900–2,300 字）
 * - 第三幕重排：ST-03 提前到第 4 层入口、篝火余谈改到第 5 层清完后、最终首领前 3–5 句短旁白
 * - 主角视角层 getLine(key, heroId)：同伴即玩家时改第二人称，每场给玩家角色 1 句主动台词
 * - 独立存储 cb.story.v31.v1：已读节拍 / 残页 / 引子约定 / 薇尔选择；不改动 cb.story.v1 与 cb.story.act3.v1
 * - 浏览器挂 window.V31Story；Node 可 require 用于白盒测试（无 DOM 时只导出纯函数）
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(root);
  else root.V31Story = factory(root);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';
  var KEY = 'cb.story.v31.v1';
  var VERSION = 1;
  var HERO_IDS = ['knight', 'pyromancer', 'bonewalker', 'ash_wanderer'];
  var HERO_NAME = { knight: '伊瑟兰', pyromancer: '薇拉', bonewalker: '莫恩', ash_wanderer: '灰烬行者' };
  var HERO_NAME_EN = { knight: 'Iseran', pyromancer: 'Vera', bonewalker: 'Morn', ash_wanderer: 'the Ash Wanderer' };
  var PAGE_IDS = ['iseran', 'vera', 'morn'];

  /* =========================================================
     1. 存档（已读节拍 / 残页 / 引子约定 / 薇尔选择）
     ========================================================= */
  function emptyArchive() {
    return {
      version: VERSION,
      seen: {},
      pages: { iseran: false, vera: false, morn: false },
      remember: false,
      introSeen: false,
      veil: ''
    };
  }
  function normalizeArchive(raw) {
    var cur = emptyArchive();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return cur;
    var seen = (raw.seen && typeof raw.seen === 'object' && !Array.isArray(raw.seen)) ? raw.seen : {};
    Object.keys(seen).forEach(function (k) { if (seen[k] === true && typeof k === 'string' && k.length <= 32) cur.seen[k] = true; });
    var pages = (raw.pages && typeof raw.pages === 'object' && !Array.isArray(raw.pages)) ? raw.pages : {};
    PAGE_IDS.forEach(function (k) { cur.pages[k] = pages[k] === true; });
    cur.remember = raw.remember === true;
    cur.introSeen = raw.introSeen === true;
    cur.veil = (raw.veil === 'save' || raw.veil === 'slay') ? raw.veil : '';
    return cur;
  }
  function storage() {
    try { return (root && root.localStorage) || null; } catch (e) { return null; }
  }
  function loadArchive() {
    var st = storage();
    if (!st) return emptyArchive();
    try { return normalizeArchive(JSON.parse(st.getItem(KEY) || 'null')); } catch (e) { return emptyArchive(); }
  }
  function saveArchive(data) {
    var n = normalizeArchive(data);
    var st = storage();
    if (st) { try { st.setItem(KEY, JSON.stringify(n)); } catch (e) { /* 忽略隐私模式写入失败 */ } }
    return n;
  }
  function markSeen(name) {
    if (typeof name !== 'string' || !name) return loadArchive();
    var cur = loadArchive();
    if (!cur.seen[name]) { cur.seen[name] = true; saveArchive(cur); }
    return cur;
  }
  function isSeen(name, arch) { return normalizeArchive(arch == null ? loadArchive() : arch).seen[name] === true; }
  function setRemember(v) {
    var cur = loadArchive();
    cur.remember = v === true;
    saveArchive(cur);
    return cur.remember;
  }
  function hasRemember(arch) { return normalizeArchive(arch == null ? loadArchive() : arch).remember === true; }
  function collectPage(pageId) {
    if (PAGE_IDS.indexOf(pageId) < 0) return loadArchive();
    var cur = loadArchive();
    cur.pages[pageId] = true;
    return saveArchive(cur);
  }
  function pageCount(arch) {
    var a = normalizeArchive(arch == null ? loadArchive() : arch);
    return PAGE_IDS.filter(function (k) { return a.pages[k] === true; }).length;
  }
  function recordVeil(choice) {
    var cur = loadArchive();
    cur.veil = (choice === 'save' || choice === 'slay') ? choice : '';
    saveArchive(cur);
    return cur.veil;
  }

  /* =========================================================
     2. 文本：残页（可选收集，60–80 字，不给数值）
     ========================================================= */
  var PAGES = {
    iseran: {
      id: 'iseran', title: '余烬残页 · 断剑铭文', titleEn: 'Ember Page · The Broken Blade',
      lines: [
        { zh: '残页上是一行被磨平又重刻的铭文：王室近卫以剑立誓，誓不随王座更替。', en: 'A worn inscription, ground flat and carved again: the Royal Guard swears by the blade, and the oath does not change with the throne.' },
        { zh: '背面有一行小字：「若王不再是王，近卫仍是近卫。」', en: 'On the back, small letters: "If the king stops being king, the guard is still the guard."' },
        { zh: '铭文末尾还有半个被磨掉的字，像一个没写完的名字。', en: 'At the end of the inscription half a character has been ground away, like an unfinished name.' }
      ]
    },
    vera: {
      id: 'vera', title: '余烬残页 · 抄名册末页', titleEn: 'Ember Page · The Last Register Page',
      lines: [
        { zh: '残页是抄名册的最后一页，上面只有一个名字，被划掉三次又写回三次。', en: 'The last page of the register: a single name, struck out three times and written back three times.' },
        { zh: '落款是抄名官薇拉。旁边批注：「这一个，我不烧。」', en: 'Signed Scribe Vera. A note beside it: "This one, I will not burn."' },
        { zh: '页脚压着一枚干掉的蜡印，印文已经看不清了。', en: 'A dried wax seal presses the page corner; its device can no longer be read.' }
      ]
    },
    morn: {
      id: 'morn', title: '余烬残页 · 第一块无名碑', titleEn: 'Ember Page · The First Nameless Stone',
      lines: [
        { zh: '残页上拓着一块碑的拓片，碑面空白，只在边角刻着一个小小的「一」。', en: 'A rubbing of a gravestone: blank, with only a small "one" cut in the corner.' },
        { zh: '拓片背面写着：「我数过，这是第一块。后面还会有很多块。」', en: 'On the back: "I counted. This is the first. There will be many more."' },
        { zh: '拓片边缘沾着灰，像是被人从火里抢出来的。', en: 'The edge of the rubbing is stained with ash, as if snatched from a fire.' }
      ]
    }
  };

  /* 集齐第一幕 3 张余烬残页解锁的图鉴短篇（纯内容，不给数值） */
  var SHORT_STORY = {
    id: 'embershort',
    title: '余烬短篇 · 钟楼下的约定', titleEn: 'Ember Short · The Promise Beneath the Belltower',
    lines: [
      { zh: '三张残页拼在一起，纸边恰好接成一圈：断剑的铭文、被划掉三次的名字、第一块无名碑的拓片。', en: 'The three pages fit edge to edge in a ring: the blade inscription, the name struck out three times, the rubbing of the first nameless stone.' },
      { zh: '伊瑟兰认出那是近卫的誓词，薇拉认出那是自己的笔迹，莫恩认出那是自己亲手拓下的第一道刻痕。', en: 'Iseran knows the guard\'s oath; Vera knows her own hand; Morn knows the first notch he ever rubbed from stone.' },
      { zh: '纸背透出一行被火燎黑的字：「钟响之前，把名字还给他。」落款只有一个字——奥瑞克。', en: 'Through the scorched back runs a line: "Before the bell tolls, give him back his name." It is signed with one word — Aureck.' },
      { zh: '残页在掌心慢慢变暖，像有人在很远的地方替你守着一盏还没熄的灯。', en: 'The pages warm slowly in your palm, as if someone far away were keeping one last lamp lit for you.' }
    ]
  };

  /* =========================================================
     3. 文本：第一幕 S0–S7（必需）+ 第二幕 6 节拍
        每行 { zh, en, pov? }；pov 为按主角改写的整句
        hero 为该场给玩家角色的主动台词（按 heroId 追加）
     ========================================================= */
  var BEATS = {
    /* ---------- 第一幕 ---------- */
    a1_s0: {
      id: 'a1_s0', chapter: 1, title: '第一幕 · 余烬回廊', titleEn: 'Act I · The Ember Corridor', kicker: '引子 · 无火祭坛',
      lines: [
        { zh: '余烬回廊没有门。只有一排排刻到一半的名字。', en: 'The Ember Corridor has no gate. Only rows of names carved halfway.' },
        { zh: '你醒来时，手里攥着半张烧焦的誓约。落款是你的名字——名字被烧掉了。', en: 'You wake with half a burned oath in your fist. The signature is your name — and the name has been burned away.' },
        { zh: '灯油快见底了。没有人问你要去哪——他们只是把灯往你这边推了推。', en: 'The oil is nearly gone. No one asks where you are going — they only push their lamps toward you.' },
        { zh: '三盏快熄的灯围着你。伊瑟兰按住剑柄，薇拉合上残卷，莫恩数着碑上的刻痕。', en: 'Three dying lamps ring you. Iseran rests a hand on her hilt, Vera closes her register, Morn counts the notches on the stones.',
          pov: {
            knight: { zh: '三盏快熄的灯围着你。薇拉合上残卷，莫恩数着碑上的刻痕。你按住剑柄，指节发白。', en: 'Three dying lamps ring you. Vera closes her register, Morn counts the notches. You rest a hand on your hilt, knuckles white.' },
            pyromancer: { zh: '三盏快熄的灯围着你。伊瑟兰按住剑柄，莫恩数着碑上的刻痕。你合上残卷，纸角还留着余温。', en: 'Three dying lamps ring you. Iseran rests a hand on her hilt, Morn counts the notches. You close your register; its corner is still warm.' },
            bonewalker: { zh: '三盏快熄的灯围着你。伊瑟兰按住剑柄，薇拉合上残卷。你数着碑上的刻痕，数到第七道停下。', en: 'Three dying lamps ring you. Iseran rests a hand on her hilt, Vera closes her register. You count the notches on the stones and stop at the seventh.' }
          } },
        { zh: '暗处有人开口，声音像被水浸过的火：「钟响之前到王庭来。别让王座再借一个人的嘴说话。」', en: 'Someone speaks from the dark, a voice like fire soaked in water: "Reach the court before the bell. Do not let the throne borrow another mouth."',
          pov: { ash_wanderer: { zh: '你站在暗处，听见自己开口，声音像被水浸过的火：「钟响之前到王庭来。别让王座再借一个人的嘴说话。」', en: 'You stand in the dark and hear yourself speak, a voice like fire soaked in water: "Reach the court before the bell. Do not let the throne borrow another mouth."' } } },
        { zh: '你记得更久以前的事——潮退的傍晚，一个年轻人对你说：「若有一天我成了王，忘了自己是谁，你就在钟楼下喊我一声。我叫奥瑞克。」', en: 'You remember something older — an evening at low tide, a young man saying: "If one day I become king and forget who I am, call to me under the belltower. My name is Aureck."' },
        { zh: '灯芯同时爆了一下。碑林深处传来低吼。', en: 'All three wicks flare at once. Something growls deep in the stones.' },
        { zh: '没有人起身。他们只是把灯举高了一点，好让你看清路。', en: 'No one stands. They only raise their lamps a little, so you can see the way.' }
      ],
      hero: {
        knight: { zh: '你把那半张誓约折好，塞进护心甲的夹层。', en: 'You fold the half-oath and slip it inside your breastplate.' },
        pyromancer: { zh: '你用指腹摩挲誓约的焦边，纸灰沾在手套上。', en: 'You thumb the charred edge of the oath; ash clings to your glove.' },
        bonewalker: { zh: '你把誓约压在最近的一块碑下，像压住一个还没刻的名字。', en: 'You weigh the oath down under the nearest stone, like a name not yet carved.' },
        ash_wanderer: { zh: '你胸口的青蓝火苗跳了一下——你也有过一个名字。', en: 'The blue-green flame in your chest flickers — you too once had a name.' }
      },
      choice: {
        prompt: '那句话，你要留在心里吗？', promptEn: 'Will you keep those words?',
        options: [
          { id: 'remember', zh: '记住这份约定', en: 'Keep this oath in memory', desc: '钟楼下喊他一声——你记得他叫奥瑞克。', descEn: 'Call to him under the belltower — you remember his name is Aureck.', effect: 'remember' },
          { id: 'question', zh: '将疑问留给明日', en: 'Leave the question for tomorrow', desc: '现在还不知道这句话该对谁说。', descEn: 'You do not yet know who those words were meant for.', effect: 'question' }
        ]
      }
    },
    a1_s1: {
      id: 'a1_s1', chapter: 1, title: '第一幕 · 弃誓猎犬', titleEn: 'Act I · The Forsworn Hound', kicker: '第一战',
      lines: [
        { zh: '扑出来的是一条骨犬，项圈上刻着两个字：弃誓。', en: 'A bone hound lunges out of the dark. Two words are cut into its collar: FORSWEAR.' },
        { zh: '它还在守一条没人记得的誓。', en: 'It still guards an oath no one remembers.' },
        { zh: '它的眼睛已经没有了，只剩两点余火还在找你。', en: 'Its eyes are long gone; only two embers still search for you.' }
      ],
      hero: {
        knight: { zh: '你把剑尖压低：「它不是敌人，它是这条回廊的看门狗。」', en: 'You lower your blade: "It is no enemy. It is this corridor\'s watch-dog."' },
        pyromancer: { zh: '你弹去指尖的火星：「烧一条狗不算本事。记住它项圈上的字。」', en: 'You flick a spark from your fingers: "Burning a dog proves nothing. Remember the words on its collar."' },
        bonewalker: { zh: '你数了数它的肋骨：「它死得比它的主人还久。」', en: 'You count its ribs: "It has been dead longer than its master."' },
        ash_wanderer: { zh: '你胸口的火苗偏向它：「它认得我。我不认得它了。」', en: 'The flame in your chest leans toward it: "It knows me. I no longer know it."' }
      }
    },
    a1_s2: {
      id: 'a1_s2', chapter: 1, title: '第一幕 · 余烬铁匠', titleEn: 'Act I · The Ember Smith', kicker: '战后',
      lines: [
        { zh: '骨犬化成灰，项圈落在地上。暗处走出一个蒙眼的铁匠，用断剑敲着铁砧。', en: 'The hound falls to ash; the collar drops. A blindfolded smith steps out of the dark, tapping an anvil with a broken blade.' },
        { zh: '「想走过去，先选一块能护住自己的碎片。」', en: '"If you mean to walk on, first pick a shard that can keep you alive."' },
        { zh: '伊瑟兰：「破甲的那块。守门的家伙身上有倒刺。」', en: 'Iseran: "The sundering shard. The gatekeeper wears barbs."',
          pov: { knight: { zh: '你用剑鞘敲了敲铁砧：「破甲的那块。守门的家伙身上有倒刺。」', en: 'You rap the anvil with your scabbard: "The sundering shard. The gatekeeper wears barbs."' } } },
        { zh: '薇拉：「铁誓更稳。活着才谈得上记名字。」', en: 'Vera: "The iron oath is steadier. You must live before you can remember names."',
          pov: { pyromancer: { zh: '你把残卷夹在腋下：「铁誓更稳。活着才谈得上记名字。」', en: 'You tuck the register under your arm: "The iron oath is steadier. You must live before you can remember names."' } } },
        { zh: '莫恩：「火也不错。烧得慢，但烧得干净。」', en: 'Morn: "Fire is fine too. Slow, but it burns clean."',
          pov: { bonewalker: { zh: '你用刻刀背敲了敲铁砧：「火也不错。烧得慢，但烧得干净。」', en: 'You tap the anvil with the back of your chisel: "Fire is fine too. Slow, but it burns clean."' } } },
        { zh: '铁匠没有催。他把三块碎片摆成一条线，像在等你选一条路。', en: 'The smith does not hurry. He sets the three shards in a row, as if waiting for you to choose a road.' }
      ],
      hero: {
        knight: { zh: '铁匠把三块碎片推到你面前，等你伸手。', en: 'The smith pushes three shards toward you and waits.' },
        pyromancer: { zh: '铁匠把三块碎片推到你面前，火星落在你的袖口上。', en: 'The smith pushes three shards toward you; a spark lands on your sleeve.' },
        bonewalker: { zh: '铁匠把三块碎片推到你面前，其中一块刻着半个名字。', en: 'The smith pushes three shards toward you; one of them bears half a name.' },
        ash_wanderer: { zh: '铁匠把三块碎片推到你面前，没有一块是余烬。', en: 'The smith pushes three shards toward you; none of them is ember.' }
      }
    },
    a1_s3: {
      id: 'a1_s3', chapter: 1, title: '第一幕 · 第一堆篝火', titleEn: 'Act I · The First Fire', kicker: '第 2 层',
      lines: [
        { zh: '第一堆篝火。四个人围着，谁都没有先说话。', en: 'The first fire. Four people sit around it; no one speaks first.' },
        { zh: '伊瑟兰：「我曾向王座立誓。现在，我要去把誓拿回来。」', en: 'Iseran: "I swore an oath to the throne. Now I am going to take it back."',
          pov: { knight: { zh: '你把手按在膝上：「我曾向王座立誓。现在，我要去把誓拿回来。」', en: 'You press a hand to your knee: "I swore an oath to the throne. Now I am going to take it back."' } } },
        { zh: '薇拉：「我烧过很多名字。至少这一个，我想记住。」', en: 'Vera: "I have burned many names. This one, at least, I want to remember."',
          pov: { pyromancer: { zh: '你盯着火：「我烧过很多名字。至少这一个，我想记住。」', en: 'You watch the fire: "I have burned many names. This one, at least, I want to remember."' } } },
        { zh: '莫恩：「名字被忘了，人就真的死了。我不想死第二次。」', en: 'Morn: "When a name is forgotten, the person is truly dead. I do not want to die twice."',
          pov: { bonewalker: { zh: '你数着火边的石子：「名字被忘了，人就真的死了。我不想死第二次。」', en: 'You count the pebbles by the fire: "When a name is forgotten, the person is truly dead. I do not want to die twice."' } } },
        { zh: '灰烬行者没有靠近火。他在暗处补了一句：「门不是锁着的，是里面的人不想让它开。」', en: 'The Ash Wanderer does not come near the fire. From the dark he adds: "The gate is not locked. Someone inside simply does not want it opened."',
          pov: { ash_wanderer: { zh: '你没有靠近火。你在暗处补了一句：「门不是锁着的，是里面的人不想让它开。」', en: 'You do not come near the fire. From the dark you add: "The gate is not locked. Someone inside simply does not want it opened."' } } },
        { zh: '火堆旁有一道旧刻痕，像有人在这里数过多少个夜晚。', en: 'Beside the fire is an old notch, as if someone had counted the nights here.' },
        { zh: '火边压着半张没烧完的纸页。', en: 'Half a page, unburnt, lies pressed beside the fire.' }
      ],
      hero: {
        knight: { zh: '你把断剑横在膝上，火光在刃口上跳。', en: 'You lay your broken blade across your knees; firelight dances on its edge.' },
        pyromancer: { zh: '你伸手烤火，指尖的灼痕比火更亮。', en: 'You hold your hands to the fire; the scorch on your fingers outshines it.' },
        bonewalker: { zh: '你把刻刀插在火边的泥里，像插一块碑。', en: 'You drive your chisel into the earth by the fire like a gravestone.' },
        ash_wanderer: { zh: '你在火光照不到的边界停下，脚下的灰是温的。', en: 'You stop where the firelight ends; the ash under your feet is warm.' }
      },
      choice: {
        prompt: '火边的纸页，你要拾起来吗？', promptEn: 'Will you pick up the page by the fire?',
        options: [
          { id: 'take', zh: '拾起残页', en: 'Pick up the page', desc: '收录「抄名册末页」，不给数值', descEn: 'Archive "The Last Register Page" — no stats', effect: 'page:vera' },
          { id: 'leave', zh: '让它烧完', en: 'Let it burn', desc: '不收录，也不影响结局', descEn: 'Not archived; endings unaffected', effect: 'none' }
        ]
      }
    },
    a1_s4_pre: {
      id: 'a1_s4_pre', chapter: 1, title: '第一幕 · 守誓者', titleEn: 'Act I · The Oathkeeper', kicker: '精英',
      lines: [
        { zh: '守誓者横剑挡在门前，甲胄上每一道刻痕都在发亮。', en: 'An oathkeeper bars the gate, every scratch on his armor glowing.' },
        { zh: '「退回去。里面没有你们要找的王。」', en: '"Go back. There is no king inside for you to find."' },
        { zh: '伊瑟兰认出了他胸前的旧王室徽记：「你是近卫。你守的是谁的誓？」', en: 'Iseran recognizes the old royal crest on his chest: "You are Royal Guard. Whose oath are you keeping?"',
          pov: { knight: { zh: '你认出了他胸前的旧王室徽记：「你是近卫。你守的是谁的誓？」', en: 'You recognize the old royal crest on his chest: "You are Royal Guard. Whose oath are you keeping?"' } } },
        { zh: '他不答话，只把剑横得更低。', en: 'He does not answer. He only lowers the blade.' },
        { zh: '门缝里透出的光很冷，像有人在里面翻书。', en: 'Cold light leaks through the gate crack, as if someone inside were turning pages.' }
      ],
      hero: {
        knight: { zh: '你把剑举到眉心——那是近卫之间认人的姿势。', en: 'You raise your blade to your brow — the old Guard\'s way of recognizing a brother.' },
        pyromancer: { zh: '你在他甲胄的刻痕里看见自己的字迹，一行也没烧干净。', en: 'In the scratches on his armor you see your own handwriting, not one line burned clean.' },
        bonewalker: { zh: '你数了数他甲上的刻痕：三十九道，第四十道还没刻完。', en: 'You count the scratches on his armor: thirty-nine, the fortieth unfinished.' },
        ash_wanderer: { zh: '你认得这副甲胄。它曾属于一个把名字交给你的人。', en: 'You know this armor. It belonged to someone who once gave you their name.' }
      }
    },
    a1_s4_post: {
      id: 'a1_s4_post', chapter: 1, title: '第一幕 · 守誓者', titleEn: 'Act I · The Oathkeeper', kicker: '战后',
      lines: [
        { zh: '守誓者单膝跪下，甲胄上的光一寸寸暗下去。', en: 'The oathkeeper kneels on one knee; the glow fades from his armor inch by inch.' },
        { zh: '「你们要去王庭？替我看一眼——她还记不记得自己叫什么。」', en: '"You are going to the court? Look for me — does she still remember her own name?"' },
        { zh: '伊瑟兰：「我会的。」', en: 'Iseran: "I will."',
          pov: { knight: { zh: '你收起剑：「我会的。」', en: 'You sheathe your blade: "I will."' } } },
        { zh: '他倒下时，甲片里掉出一张很旧的通行令。', en: 'As he falls, a very old pass slips out from between his plates.' },
        { zh: '他的断剑旁落着一页拓片。', en: 'Beside his broken blade lies a rubbing.' }
      ],
      hero: {
        knight: { zh: '你替他把徽记扶正——那是近卫的规矩。', en: 'You straighten his crest for him — as the Guard does.' },
        pyromancer: { zh: '你在名册的空白处记下他的名字，字迹很轻。', en: 'You write his name in the blank of your register, lightly.' },
        bonewalker: { zh: '你把第四十道刻痕补完，然后停手。', en: 'You finish the fortieth scratch, then stop.' },
        ash_wanderer: { zh: '你俯身拾起那枚徽记，它在你掌心没有温度。', en: 'You bend to pick up the crest; it is cold in your palm.' }
      },
      choice: {
        prompt: '断剑旁的拓片，你要收下吗？', promptEn: 'Will you take the rubbing beside the broken blade?',
        options: [
          { id: 'take', zh: '收下拓片', en: 'Take the rubbing', desc: '收录「断剑铭文」，不给数值', descEn: 'Archive "The Broken Blade" — no stats', effect: 'page:iseran' },
          { id: 'leave', zh: '留在原地', en: 'Leave it', desc: '不收录，也不影响结局', descEn: 'Not archived; endings unaffected', effect: 'none' }
        ]
      }
    },
    a1_s5: {
      id: 'a1_s5', chapter: 1, title: '第一幕 · 失誓者与内门', titleEn: 'Act I · The Forsworn and the Inner Gate', kicker: '第 5 层',
      autoPage: 'morn',
      lines: [
        { zh: '内门前坐着一个失誓的祭司，脚下堆着烧剩的名字。', en: 'Before the inner gate sits a forsworn priest, burned names piled at his feet.' },
        { zh: '「王庭的门不是锁着的，是有人从里面顶着。」', en: '"The court gate is not locked. Someone is holding it shut from inside."' },
        { zh: '壁画上画着三位王、三个被烧掉的名字，第四个空框里，是一个没有脸的轮廓。', en: 'The mural shows three kings and three burned names. In the fourth empty frame stands a faceless figure.' },
        { zh: '壁画最下方有一行新刻的小字：奥瑞克。', en: 'At the bottom of the mural, freshly cut: Aureck.' },
        { zh: '「门要一个名字才肯开。」祭司说，「刻你自己的，或者——把门砸开。」', en: '"The gate wants a name before it opens," the priest says. "Carve yours — or break the gate."' },
        { zh: '祭司把烧剩的名字一把把往嘴里塞，咽下去的时候，眼睛是亮的。', en: 'The priest pushes the burned names into his mouth by the handful; when he swallows, his eyes are bright.' },
        { zh: '他每咽下一个名字，地上的灰就少一撮。', en: 'With each name he swallows, a pinch of ash vanishes from the floor.' }
      ],
      hero: {
        knight: { zh: '你把手按在空框上，石头是温的。', en: 'You lay your hand on the empty frame; the stone is warm.' },
        pyromancer: { zh: '你认出那行小字的刀法——和抄名册上的落款是同一只手。', en: 'You recognize the cut of that small line — the same hand that signed the register.' },
        bonewalker: { zh: '你数了数烧剩的名字：二十七个，第十八个是你的旧识。', en: 'You count the burned names: twenty-seven; the eighteenth was someone you knew.' },
        ash_wanderer: { zh: '你在壁画前停了很久。空框里的轮廓，比你更像人。', en: 'You stand before the mural a long while. The faceless figure looks more human than you.' }
      },
      choice: {
        prompt: '内门要一个名字。你决定——', promptEn: 'The gate wants a name. You decide —',
        options: [
          { id: 'self', zh: '刻下自己的名字', en: 'Carve your own name', desc: '最大生命 -5；每场战斗首回合 +1 能量', descEn: 'Max HP -5; +1 energy on the first turn of every battle', effect: 'act1Mark:self' },
          { id: 'break', zh: '砸开门', en: 'Break the gate', desc: '触发一场守门怨灵战，胜利后额外获得 1 件遗物', descEn: 'Fight a Gate Wraith; win to gain 1 extra relic', effect: 'act1Mark:break' }
        ]
      }
    },
    a1_s6_pre: {
      id: 'a1_s6_pre', chapter: 1, title: '第一幕 · 第一执誓者', titleEn: 'Act I · The First Oathkeeper', kicker: '首领 · 莫尔葛',
      lines: [
        { zh: '断剑王座上坐着一个老人，用小刀烧自己前臂上的名字。', en: 'On a throne of broken blades sits an old man, burning the names on his forearm with a knife.' },
        { zh: '「你走到这里，说明门已经饿了。」', en: '"You came this far. That means the gate is hungry."' },
        { zh: '他站起来，骨头在盔甲里响。', en: 'He stands. Bones rattle inside his armor.' },
        { zh: '王座背后刻着三行小字，前两行被刀刮掉了。', en: 'Three small lines are cut behind the throne. The first two have been scraped away.' }
      ],
      hero: {
        knight: { zh: '你认得那把王座——每一柄断剑都是近卫的。', en: 'You know that throne — every broken blade on it was a Guard\'s.' },
        pyromancer: { zh: '你看见他前臂上的名字里，有一行是你抄的。', en: 'Among the names on his forearm, one line is in your handwriting.' },
        bonewalker: { zh: '你数着他烧掉的名字：还剩四个。', en: 'You count the names he burns: four remain.' },
        ash_wanderer: { zh: '你胸口的火忽然冷下去——他烧的是你的同类。', en: 'The fire in your chest suddenly cools — he burns your own kind.' }
      },
      markAfter: 1,
      markLine: { self: { zh: '他停了一下：「……你已经喂过它一口了。很好。那你至少知道疼。」', en: 'He pauses: "...You already fed it once. Good. Then at least you know it hurts."' } }
    },
    a1_s6_post: {
      id: 'a1_s6_post', chapter: 1, title: '第一幕 · 第一执誓者', titleEn: 'Act I · The First Oathkeeper', kicker: '战后',
      lines: [
        { zh: '莫尔葛跪在门前，前臂上的名字一个也没剩。', en: 'Molge kneels before the gate; not one name remains on his forearm.' },
        { zh: '「我的名字……还在吗？」', en: '"My name... is it still there?"' },
        { zh: '门缝里那道光落在他脸上，照出他年轻时的轮廓。', en: 'The light from the gate seam falls on his face and shows what he looked like when young.' }
      ],
      hero: {
        knight: { zh: '你单膝跪下，与他平视。', en: 'You kneel on one knee, level with him.' },
        pyromancer: { zh: '你翻开残卷，纸页被风吹得哗哗响。', en: 'You open your register; the pages rattle in the wind.' },
        bonewalker: { zh: '你把刻刀递过去，又收回来。', en: 'You offer him the chisel, then take it back.' },
        ash_wanderer: { zh: '你胸口的火苗替他亮了一下。', en: 'The flame in your chest flares once, for him.' }
      },
      choice: {
        prompt: '他在等一个回答。', promptEn: 'He is waiting for an answer.',
        options: [
          { id: 'name', zh: '莫尔葛。', en: 'Molge.', desc: '念出他的名字', descEn: 'Speak his name', effect: 'nameMolge' }
        ]
      },
      after: [
        { zh: '他笑了一下，像个终于可以下班的人。', en: 'He smiles, like a man finally off duty.' },
        { zh: '「王庭里那位女王，只是王座借来的一张嘴。真正坐在上面的，是她的影子。」', en: '"The queen in the court is only a mouth the throne borrowed. What truly sits there is her shadow."' },
        { zh: '钥匙落进你手里。他化成灰，门开了。', en: 'A key drops into your hand. He falls to ash, and the gate opens.' }
      ]
    },
    a1_s7: {
      id: 'a1_s7', chapter: 1, title: '第一幕 · 借来的王冠', titleEn: 'Act I · The Borrowed Crown', kicker: '章末',
      lines: [
        { zh: '门开了。回廊尽头是一排镜子——四个人的倒影，都慢了一步。', en: 'The gate opens. At the end of the corridor stands a row of mirrors — four reflections, each one step behind.' },
        { zh: '黑暗里传来一个孩子的声音：「执誓者，你终于来了。」', en: 'From the dark comes a child\'s voice: "Oathkeeper, you have come at last."' },
        { zh: '镜子里的灯一盏盏熄灭，只剩你手里那半张誓约还在发烫。', en: 'The lamps in the mirrors go out one by one; only the half-oath in your hand is still warm.' },
        { zh: '钟声没有响。整座回廊安静得像在等一句话。', en: 'The bell does not ring. The whole corridor is quiet, as if waiting for a sentence.' },
        { zh: '第二幕 · 永夜王庭', en: 'Act II · The Evernight Court' }
      ],
      hero: {
        knight: { zh: '镜子里，你的倒影还握着那半张誓约。', en: 'In the mirror, your reflection still holds the half-oath.' },
        pyromancer: { zh: '镜子里，你的倒影手里多了一页残卷。', en: 'In the mirror, your reflection holds one page more than you.' },
        bonewalker: { zh: '镜子里，你的倒影在数你身后的人。', en: 'In the mirror, your reflection counts the people behind you.' },
        ash_wanderer: { zh: '镜子里没有你。只有一团青蓝的火。', en: 'There is no you in the mirror. Only a blue-green flame.' }
      }
    },
    /* ---------- 第二幕 ---------- */
    a2_s1: {
      id: 'a2_s1', chapter: 2, title: '第二幕 · 幕间整备', titleEn: 'Act II · Before the Court', kicker: '幕间',
      lines: [
        { zh: '回廊尽头是一座没有窗的宫城。城门上悬着一口钟，钟舌被人用布缠住。', en: 'At the corridor\'s end stands a windowless palace. A bell hangs over the gate, its clapper bound in cloth.' },
        { zh: '灰烬行者停在阴影里：「从这里开始，名字要交税。」', en: 'The Ash Wanderer stops in the shadow: "From here on, names are taxed."',
          pov: { ash_wanderer: { zh: '你停在阴影里：「从这里开始，名字要交税。」', en: 'You stop in the shadow: "From here on, names are taxed."' } } },
        { zh: '伊瑟兰：「交什么税？」', en: 'Iseran: "What kind of tax?"',
          pov: { knight: { zh: '你按住剑柄：「交什么税？」', en: 'You rest a hand on your hilt: "What kind of tax?"' } } },
        { zh: '「被记住的，要交出一部分；被忘掉的，就不必交。」他顿了顿，「所以很多人主动忘。」', en: '"The remembered must give up a part; the forgotten pay nothing." He pauses. "So many choose to forget."',
          pov: { ash_wanderer: { zh: '你顿了顿：「被记住的，要交出一部分；被忘掉的，就不必交。所以很多人主动忘。」', en: 'You pause: "The remembered must give up a part; the forgotten pay nothing. So many choose to forget."' } } },
        { zh: '城墙上没有旗。只有一排等着被摘下来的空钩子。', en: 'No banners on the wall — only a row of empty hooks waiting to be taken down.' },
        { zh: '城门下亮起一排灯，灯下站着一排戴面具的卫兵。', en: 'A row of lamps lights beneath the gate, and under them a row of masked guards.' },
        { zh: '钟舌上的布条很新，像是每天都有人来重新缠一遍。', en: 'The cloth on the clapper is fresh, as if someone rewrapped it every day.' },
        { zh: '卫兵的面具上没有眼洞，他们靠灯认人。', en: "The guards' masks have no eye holes; they recognize people by their lamps." },
        { zh: '有人在城门内侧数着脚步声，数到你们停下。', en: 'Someone inside the gate counts footsteps, and stops when you do.' },
        { zh: '伊瑟兰抬头看钟：「它上一次响是什么时候？」没有人回答。', en: 'Iseran looks up at the bell: "When did it last ring?" No one answers.',
          pov: { knight: { zh: '你抬头看钟：「它上一次响是什么时候？」没有人回答。', en: 'You look up at the bell: "When did it last ring?" No one answers.' } } }
      ],
      hero: {
        knight: { zh: '你把近卫徽记扣回胸前，扣得比平时紧。', en: 'You fasten the Guard crest back on your chest, tighter than usual.' },
        pyromancer: { zh: '你把抄名册翻到空白页，笔尖悬着没落。', en: 'You turn your register to a blank page; the pen does not fall.' },
        bonewalker: { zh: '你数了数城门的灯：十九盏，第十九盏还没点。', en: 'You count the gate lamps: nineteen; the nineteenth is unlit.' },
        ash_wanderer: { zh: '你在阴影里退了一步——王庭记得你这种火。', en: 'You step back into the shadow — the court remembers your kind of fire.' }
      },
      markAfter: 3,
      markLine: {
        self: { zh: '薇拉看着你：「你在内门刻过名字。进城之后，别让人再烧你第二次。」', en: 'Vera looks at you: "You carved your name at the inner gate. In the city, do not let them burn you twice."',
          pov: { pyromancer: { zh: '你看着自己被刻过名字的手：「进城之后，别让人再烧我第二次。」', en: 'You look at the hand whose name you carved: "In the city, do not let them burn me twice."' } } },
        break: { zh: '莫恩：「你砸过门。城里的人会记得这件事——也会记得你。」', en: 'Morn: "You broke a gate. The city will remember that — and remember you."',
          pov: { bonewalker: { zh: '你把刻刀翻过来：「我砸过门。城里的人会记得这件事——也会记得我。」', en: 'You turn your chisel over: "I broke a gate. The city will remember that — and remember me."' } } }
      }
    },
    a2_s2: {
      id: 'a2_s2', chapter: 2, title: '第二幕 · 宫门验名', titleEn: 'Act II · The Name Check', kicker: '第 1 层',
      lines: [
        { zh: '守门的书记官翻开名册，笔尖悬在纸上。', en: 'The gate scribe opens his register, pen hovering.' },
        { zh: '「名字。」', en: '"Name."' },
        { zh: '你报出那个被烧掉一半的名字。名册上的字迹立刻开始褪色。', en: 'You give the name that was half burned away. The ink on the page begins to fade at once.' },
        { zh: '书记官摇头：「残名不能进门。要么补全，要么由人担保。」', en: 'The scribe shakes his head: "A broken name cannot enter. Complete it, or bring guarantors."' },
        { zh: '伊瑟兰上前一步：「我担保。」薇拉合上残卷：「我也担保。」莫恩把刻刀放在名册上：「我刻过他的名字，我担保。」', en: 'Iseran steps forward: "I vouch." Vera closes her register: "I too." Morn lays his chisel on the page: "I carved his name. I vouch."',
          pov: {
            knight: { zh: '你上前一步：「我担保。」薇拉合上残卷：「我也担保。」莫恩把刻刀放在名册上：「我刻过他的名字，我担保。」', en: 'You step forward: "I vouch." Vera closes her register: "I too." Morn lays his chisel on the page: "I carved his name. I vouch."' },
            pyromancer: { zh: '伊瑟兰上前一步：「我担保。」你合上残卷：「我也担保。」莫恩把刻刀放在名册上：「我刻过他的名字，我担保。」', en: 'Iseran steps forward: "I vouch." You close your register: "I too." Morn lays his chisel on the page: "I carved his name. I vouch."' },
            bonewalker: { zh: '伊瑟兰上前一步：「我担保。」薇拉合上残卷：「我也担保。」你把刻刀放在名册上：「我刻过他的名字，我担保。」', en: 'Iseran steps forward: "I vouch." Vera closes her register: "I too." You lay your chisel on the page: "I carved his name. I vouch."' }
          } },
        { zh: '书记官看了很久，在名册上写下三个名字，然后放行。', en: 'The scribe looks a long while, writes three names, and lets you pass.' },
        { zh: '「记住，」他说，「在王庭里，忘记是一种礼貌。」', en: '"Remember," he says, "in the court, forgetting is a courtesy."' },
        { zh: '名册的纸比王庭的墙还厚，每一页都写着同一个问题：你是谁。', en: 'The register is thicker than the palace wall; every page asks the same question: who are you.' },
        { zh: '你注意到自己的那一行后面，还留着半句没写完的话。', en: 'Behind your own line, half a sentence is left unfinished.' },
        { zh: '他写完最后一笔，墨迹在纸上停了三秒才干。', en: 'He finishes the last stroke; the ink takes three seconds to dry on the page.' },
        { zh: '门内的街道上没有脚印，像是所有人都在原地站着。', en: 'No footprints on the streets inside; as if everyone had been standing still.' }
      ],
      hero: {
        knight: { zh: '你在他写下你名字的那一行停了一瞬。', en: 'You stop for a breath at the line where he writes your name.' },
        pyromancer: { zh: '你注意到他写你的名字时，笔尖顿了一下。', en: 'You notice his pen hesitate over your own name.' },
        bonewalker: { zh: '你数了数名册上的空白行：还剩四行。', en: 'You count the blank lines in his register: four remain.' },
        ash_wanderer: { zh: '名册上没有你的名字——余烬不在册上。', en: 'Your name is not in his register — embers are not recorded.' }
      }
    },
    a2_s3: {
      id: 'a2_s3', chapter: 2, title: '第二幕 · 假面宴会', titleEn: 'Act II · The Masked Banquet', kicker: '第 2 层',
      lines: [
        { zh: '宫里设宴。所有人戴着面具，桌上没有菜，只有一盏盏写着名字的灯。', en: 'A banquet in the palace. Everyone wears a mask; there is no food, only lamps with names on them.' },
        { zh: '灯油快烧完了。席间没有人去添。', en: 'The lamp oil is nearly gone. No one at the tables refills it.' },
        { zh: '没有人吃东西。每个人都在看自己那盏灯还能撑多久。', en: 'No one eats. Everyone watches how long their own lamp will last.' },
        { zh: '一个戴面具的侍从走过你身边，低声说：「别问太多。问多了，灯会灭得更快。」', en: 'A masked attendant passes and whispers: "Do not ask too much. The more you ask, the faster your lamp dies."' },
        { zh: '你数了数席间的人：十九个，加上你们四个。', en: 'You count the people at the tables: nineteen, plus the four of you.' },
        { zh: '有人举杯，杯里是空的；没有人笑。', en: 'Someone raises a cup; it is empty. No one laughs.' },
        { zh: '乐师在角落拉着没有弦的琴，像在为一场不会开始的婚礼伴奏。', en: 'A musician in the corner plays a stringless lute, as if accompanying a wedding that will never begin.' },
        { zh: '你听见邻桌有人小声说：「今晚要选一个人熄灯。」', en: 'You hear a neighbor murmur: "Tonight someone must put out a lamp."' }
      ],
      hero: {
        knight: { zh: '你在面具下认出三个人的步子——都是近卫。', en: 'Beneath the masks you recognize three gaits — all Royal Guard.' },
        pyromancer: { zh: '你认得这些灯芯：和抄名册用的是同一种纸。', en: 'You know these wicks: the same paper as the name registers.' },
        bonewalker: { zh: '你数了数灯：三百一十七盏。', en: 'You count the lamps: three hundred and seventeen.' },
        ash_wanderer: { zh: '灯里的火都朝你偏了一下，像在认人。', en: 'Every flame in the lamps leans toward you, as if recognizing someone.' }
      },
      choice: {
        prompt: '你可以向两个人问话。先问谁？', promptEn: 'You may question two people. Who first?',
        options: [
          { id: 'scribe', zh: '抄名官', en: 'The Scribe', desc: '薇拉的旧同僚', descEn: 'Vera\'s old colleague', effect: 'ask:scribe' },
          { id: 'guard', zh: '近卫', en: 'The Guard', desc: '伊瑟兰的旧部', descEn: 'Iseran\'s old comrade', effect: 'ask:guard' },
          { id: 'lamplighter', zh: '掌灯人', en: 'The Lamplighter', desc: '莫恩认得的人', descEn: 'Someone Morn knows', effect: 'ask:lamplighter' }
        ]
      },
      answers: {
        scribe: [
          { zh: '抄名官：「名字税不是王座要收的，是有人替王座收的。」', en: 'The Scribe: "The name tax is not collected by the throne. Someone collects it for the throne."' },
          { zh: '「每一百年收一次，收完就换一位王。」', en: '"Once every hundred years. And when it is done, a new king takes the seat."' },
          { zh: '「上一个人收税的时候，我在旁边抄名。」', en: '"When the last collector came, I was copying names beside him."' }
        ],
        guard: [
          { zh: '近卫：「女王陛下已经三个月没有摘下王冠了。」', en: 'The Guard: "Her Majesty has not taken off the crown in three months."' },
          { zh: '「我们只能对着冠说话。」', en: '"We can only speak to the crown."' },
          { zh: '「近卫的誓是向人立的，不是向冠。」', en: "A Guard's oath is sworn to a person, not to a crown." }
        ],
        lamplighter: [
          { zh: '掌灯人：「灯里的名字烧完，人就自由了。」', en: 'The Lamplighter: "When the name in the lamp burns out, the person is free."' },
          { zh: '「他们管这叫恩典。」', en: '"They call it mercy."' },
          { zh: '「只有一盏灯我不敢碰——那一盏是自己灭的。」', en: '"There is one lamp I dare not touch — that one went out on its own."' }
        ]
      },
      second: {
        prompt: '第二个人，你问谁？', promptEn: 'And the second?',
        options: [
          { id: 'scribe', zh: '抄名官', en: 'The Scribe', desc: '名字税的经手人', descEn: 'The one who handles the tax', effect: 'ask:scribe' },
          { id: 'guard', zh: '近卫', en: 'The Guard', desc: '守在王冠外的人', descEn: 'The one who stands outside the crown', effect: 'ask:guard' },
          { id: 'lamplighter', zh: '掌灯人', en: 'The Lamplighter', desc: '知道灯油去哪了', descEn: 'The one who knows where the oil goes', effect: 'ask:lamplighter' }
        ]
      }
    },
    a2_s4_pre: {
      id: 'a2_s4_pre', chapter: 2, title: '第二幕 · 镜厅', titleEn: 'Act II · The Hall of Mirrors', kicker: '中段首领 · 永夜女皇',
      lines: [
        { zh: '镜厅里坐着一个女人，王冠压得很低，遮住了眼睛。', en: 'A woman sits in the hall of mirrors, crown low, covering her eyes.' },
        { zh: '「你们是来跪的，还是来杀的？」她的声音像从很远的地方传来。', en: '"Have you come to kneel, or to kill?" Her voice comes from very far away.' },
        { zh: '伊瑟兰没有跪：「我来要回我的誓。」', en: 'Iseran does not kneel: "I came to take back my oath."',
          pov: { knight: { zh: '你没有跪：「我来要回我的誓。」', en: 'You do not kneel: "I came to take back my oath."' } } },
        { zh: '王冠下传出一声笑——那不是她的声音。', en: 'A laugh comes from under the crown — not her voice.' },
        { zh: '十二面镜子，十二个王冠，只有一个人坐在中间。', en: 'Twelve mirrors, twelve crowns, and only one woman sitting in the middle.' },
        { zh: '灯油的味道在这里淡下去，取而代之的是一股铁锈味。', en: 'The smell of lamp oil thins here, replaced by a tang of rust.' },
        { zh: '薇尔抬起手，镜子里所有的倒影同时抬手。', en: 'Veil raises a hand; every reflection in the mirrors raises one at the same time.' },
        { zh: '镜子里的王冠比她的人更高，像是在替她说话。', en: 'In the mirrors the crown stands taller than the woman, as if speaking for her.' },
        { zh: '薇拉盯着自己的手：「那顶冠内侧的刻字，是我签的。」', en: 'Vera stares at her own hands: "The lettering inside that crown — I signed it."',
          pov: { pyromancer: { zh: '你盯着自己的手：「那顶冠内侧的刻字，是我签的。」', en: 'You stare at your own hands: "The lettering inside that crown — I signed it."' } } }
      ],
      hero: {
        knight: { zh: '你把剑尖朝下——近卫不向王座出鞘，除非王不再是王。', en: 'You point your blade down — a Guard does not draw on the throne unless the king has stopped being king.' },
        pyromancer: { zh: '你认出王冠内侧的刻字：那是抄名官的手笔。', en: 'You recognize the lettering inside the crown: a scribe\'s hand.' },
        bonewalker: { zh: '你数了数镜子：十二面，第十一面里没有她。', en: 'You count the mirrors: twelve; she is missing from the eleventh.' },
        ash_wanderer: { zh: '你胸口的火被王冠压得几乎熄灭。', en: 'The crown presses the flame in your chest almost out.' }
      }
    },
    a2_s4_post: {
      id: 'a2_s4_post', chapter: 2, title: '第二幕 · 镜厅', titleEn: 'Act II · The Hall of Mirrors', kicker: '战后',
      lines: [
        { zh: '王冠滚落在地。薇尔撑着镜面站起来，第一次用她自己的声音说话。', en: 'The crown rolls away. Veil pushes herself up against a mirror and speaks in her own voice for the first time.' },
        { zh: '「他借了我的嘴三十年。」她说，「现在，我可以自己选了。」', en: '"He borrowed my mouth for thirty years," she says. "Now I can choose for myself."' },
        { zh: '她的王袍下露出旧伤，一道一道，像被人反复擦掉又写上。', en: 'Old wounds show beneath her robe, line after line, like words erased and written again.' },
        { zh: '镜子上的裂纹从她掌心一路爬到天花板。', en: 'The crack in the mirror climbs from her palm all the way to the ceiling.' },
        { zh: '她走的时候没有回头，镜子里却多站了一会儿。', en: 'She leaves without looking back, yet lingers a moment longer in the mirrors.' },
        { zh: '伊瑟兰把王冠踢到一边：「我不向借来的东西下跪。」', en: 'Iseran kicks the crown aside: "I do not kneel to borrowed things."',
          pov: { knight: { zh: '你把王冠踢到一边：「我不向借来的东西下跪。」', en: 'You kick the crown aside: "I do not kneel to borrowed things."' } } }
      ],
      hero: {
        knight: { zh: '你把王冠翻过来，冠内侧刻着一个被划掉的名字。', en: 'You turn the crown over; inside it is a name that has been scratched out.' },
        pyromancer: { zh: '你在残卷上找到三十年前那一页，签名是你自己。', en: 'You find the page from thirty years ago in your register. The signature is yours.' },
        bonewalker: { zh: '你数了数她剩下的名字：只有一个。', en: 'You count the names she has left: only one.' },
        ash_wanderer: { zh: '你把王冠推远了一点，它自己又滚回来。', en: 'You push the crown away; it rolls back on its own.' }
      },
      choice: {
        prompt: '你要怎么处置她？', promptEn: 'What will you do with her?',
        options: [
          { id: 'save', zh: '把名字还给她', en: 'Give her back her name', desc: '回复 20% 最大生命；她会在烬海的岸上等你', descEn: 'Heal 20% of Max HP; she will wait for you on the Ember Shore', effect: 'veil:save' },
          { id: 'slay', zh: '让她作为女王死去', en: 'Let her die as queen', desc: '获得 40 金币；她的名字随潮水退去', descEn: 'Gain 40 gold; her name ebbs with the tide', effect: 'veil:slay' }
        ]
      },
      after: {
        save: [
          { zh: '她把一枚旧徽记放进你手里：「钟楼下面，有人还在等一个名字。」', en: 'She puts an old crest into your hand: "Under the belltower, someone is still waiting for a name."' },
          { zh: '镜子里，她的倒影第一次和她同时抬头。', en: 'In the mirror, her reflection lifts its head at the same moment she does.' }
        ],
        slay: [
          { zh: '她最后看了一眼镜子：「也好。至少这一次，是我自己摘的。」', en: 'She looks at the mirror one last time: "Good. At least this time I took it off myself."' },
          { zh: '王冠在地上裂成两半，镜厅的灯全灭了。', en: 'The crown splits in two on the floor; every lamp in the hall goes out.' }
        ]
      }
    },
    a2_s5_pre: {
      id: 'a2_s5_pre', chapter: 2, title: '第二幕 · 日蚀祭坛', titleEn: 'Act II · The Eclipse Altar', kicker: '首领 · 阿撒兹',
      lines: [
        { zh: '祭坛上悬着一轮被咬掉一半的太阳。影子站在祭坛中央，披着摄政的袍子。', en: 'Above the altar hangs a sun with half its disc bitten away. A shadow stands at the center in a regent\'s robe.' },
        { zh: '阿撒兹：「你们以为我在熄灭太阳。我是在止痛。」', en: 'Azaz: "You think I am putting out the sun. I am stopping the pain."' },
        { zh: '「每亮一次，就有人被烧掉名字。烧了八百年，还不够吗？」', en: '"Every dawn burns a name. Eight hundred years of it. Is that not enough?"' },
        { zh: '薇拉：「所以你替王座收税。」', en: 'Vera: "So you collect the tax for the throne."',
          pov: { pyromancer: { zh: '你合上残卷：「所以你替王座收税。」', en: 'You close your register: "So you collect the tax for the throne."' } } },
        { zh: '阿撒兹：「我替它收，至少我记得收了谁的。」', en: 'Azaz: "I collect it, and at least I remember whose names I took."' },
        { zh: '祭坛四周没有守卫——没人愿意站在这里值夜。', en: 'No guards ring the altar — no one wants the night watch here.' },
        { zh: '你注意到祭坛的边缘有一圈干掉的蜡泪，新的压着旧的。', en: 'You notice a ring of dried wax tears around the altar rim, new over old.' },
        { zh: '他脚下的影子比他自己长一倍，像在替谁站着。', en: 'His shadow is twice his own height, as if standing in for someone.' },
        { zh: '他抬起手，日蚀开始移动。', en: 'He raises a hand, and the eclipse begins to move.' },
        { zh: '祭坛的石面上刻着日期，一行一行，一直刻到今天。', en: 'Dates are cut into the altar stone, line after line, up to today.' },
        { zh: '莫恩蹲下摸了摸最后一行：「这是今天的。刻的人还没走。」', en: 'Morn crouches and touches the last line: "This one is today\'s. Whoever cut it has not left."',
          pov: { bonewalker: { zh: '你蹲下摸了摸最后一行：「这是今天的。刻的人还没走。」', en: 'You crouch and touch the last line: "This one is today\'s. Whoever cut it has not left."' } } }
      ],
      hero: {
        knight: { zh: '你把剑举起来：「我向王座立过誓。今天不向影子还。」', en: 'You raise your blade: "I swore to the throne. I do not pay that oath to a shadow."' },
        pyromancer: { zh: '你把残卷按在胸口：「记得，不等于可以替他们决定。」', en: 'You press the register to your chest: "Remembering does not give you the right to decide for them."' },
        bonewalker: { zh: '你数着祭坛的台阶：「八百年，你一个人刻得完吗？」', en: 'You count the altar steps: "Eight hundred years — can you carve them all alone?"' },
        ash_wanderer: { zh: '你胸口的火第一次烧成了红色。', en: 'For the first time the flame in your chest burns red.' }
      }
    },
    a2_s5_post: {
      id: 'a2_s5_post', chapter: 2, title: '第二幕 · 日蚀祭坛', titleEn: 'Act II · The Eclipse Altar', kicker: '战后',
      lines: [
        { zh: '阿撒兹倒在祭坛上，影子先于身体散开。', en: 'Azaz falls on the altar; his shadow unravels before his body does.' },
        { zh: '「你杀死的只是影子。名字……在烬海下面。」', en: '"You killed only a shadow. The names... lie beneath the Ember Sea."' },
        { zh: '日蚀停在半空，像一只被咬住的手。', en: 'The eclipse stops mid-sky, like a hand caught mid-bite.' },
        { zh: '影子散尽的地方，留下一枚没有名字的印章。', en: 'Where the shadow unravels, a seal without a name remains.' },
        { zh: '印章的底面是空的——它从一开始就没打算盖在任何东西上。', en: 'The underside of the seal is blank — it was never meant to stamp anything.' },
        { zh: '薇拉把残卷摊在祭坛上：「他记的名单，我要抄一份。」', en: 'Vera spreads her register on the altar: "The list he kept — I will copy it."',
          pov: { pyromancer: { zh: '你把残卷摊在祭坛上：「他记的名单，我要抄一份。」', en: 'You spread your register on the altar: "The list he kept — I will copy it."' } } }
      ],
      hero: {
        knight: { zh: '你替他把摄政的袍子拉平，像送一个旧部。', en: 'You smooth the regent\'s robe over him, as you would for an old comrade.' },
        pyromancer: { zh: '你在他散开的影子里，看见一行自己的字。', en: 'In his unraveling shadow you see a line in your own hand.' },
        bonewalker: { zh: '你数了数他记得的名字：三百一十七个，一个不少。', en: 'You count the names he remembered: three hundred and seventeen, not one missing.' },
        ash_wanderer: { zh: '你伸手去接他的影子，它从你指间漏走。', en: 'You reach for his shadow; it slips between your fingers.' }
      }
    },
    a2_s6: {
      id: 'a2_s6', chapter: 2, title: '第二幕 · 王冠落地', titleEn: 'Act II · The Crown Falls', kicker: '章末',
      lines: [
        { zh: '王庭的灯一盏盏熄灭，三百一十七盏，没有一盏烧完。', en: 'The lamps of the court go out one by one — three hundred and seventeen, and not one burned to the end.' },
        { zh: '莫恩把最后一盏捧在手里：「这些名字，得有人带走。」', en: 'Morn cradles the last lamp: "Someone has to carry these names out."',
          pov: { bonewalker: { zh: '你把最后一盏捧在手里：「这些名字，得有人带走。」', en: 'You cradle the last lamp: "Someone has to carry these names out."' } } },
        { zh: '灰烬行者终于走到光下：「潮退了。烬海下面，还有一位王。」', en: 'The Ash Wanderer finally steps into the light: "The tide has ebbed. Beneath the Ember Sea there is still a king."',
          pov: { ash_wanderer: { zh: '你终于走到光下：「潮退了。烬海下面，还有一位王。」', en: 'You finally step into the light: "The tide has ebbed. Beneath the Ember Sea there is still a king."' } } },
        { zh: '「他烧掉了自己的名字，只为让黑夜永远不亮。」', en: '"He burned his own name so that the night would never end."',
          pov: { ash_wanderer: { zh: '你接着说：「他烧掉了自己的名字，只为让黑夜永远不亮。」', en: 'You go on: "He burned his own name so that the night would never end."' } } },
        { zh: '钟声第一次响起——被布缠住的钟舌自己挣开了。', en: 'The bell rings for the first time — the bound clapper tears itself free.' },
        { zh: '城门外的风第一次带着咸味，像很远的地方有海。', en: 'For the first time the wind outside the gate tastes of salt, as if a sea lay far away.' },
        { zh: '莫恩把三百一十七盏灯分成四份，一人一袋。', en: 'Morn divides the three hundred and seventeen lamps into four sacks, one each.' },
        { zh: '你们出城的时候，第十九盏灯自己亮了。', en: 'As you leave the city, the nineteenth lamp lights by itself.' },
        { zh: '钟声在城墙上回荡了很久，像在替谁报信。', en: 'The bell echoes along the wall for a long time, as if carrying word for someone.' },
        { zh: '伊瑟兰把剑插回鞘里：「下一站，我不为王座拔剑。」', en: 'Iseran sheathes her blade: "At the next stop, I do not draw for the throne."',
          pov: { knight: { zh: '你把剑插回鞘里：「下一站，我不为王座拔剑。」', en: 'You sheathe your blade: "At the next stop, I do not draw for the throne."' } } }
      ],
      hero: {
        knight: { zh: '你把近卫徽记留在王座前的石阶上。', en: 'You leave the Guard crest on the steps before the throne.' },
        pyromancer: { zh: '你把残卷合上，第一次没有再签落款。', en: 'You close your register and, for once, do not sign it.' },
        bonewalker: { zh: '你把最后一盏灯的灯芯掐灭，名字还在。', en: 'You pinch out the last wick; the name remains.' },
        ash_wanderer: { zh: '你看着钟舌上的布条——那上面写着你自己的旧名。', en: 'You look at the cloth on the clapper — your own old name is written on it.' }
      }
    },
    /* ---------- 第三幕新增：首领前短旁白（3–5 句） ---------- */
    a3_preboss: {
      id: 'a3_preboss', chapter: 3, title: '第三幕 · 王座之前', titleEn: 'Act III · Before the Throne', kicker: '最终首领',
      lines: [
        { zh: '潮线尽头，王座的黑影一动不动。', en: 'At the end of the tide-line, the black shape of the throne does not move.' },
        { zh: '四盏灯亮在岸上：一盏是你的名字，三盏是别人的。', en: 'Four lamps burn on the shore: one is your name, three belong to others.' },
        { zh: '王座上的人抬起头。他没有王冠，只有一双很累的眼睛。', en: 'The one on the throne lifts his head. No crown — only very tired eyes.' },
        { zh: '「你们走了很远。」他说，「远到……我以为没有人会来了。」', en: '"You have come a long way," he says. "So far that... I thought no one would ever come."' }
      ],
      hero: {
        knight: { zh: '你把断剑换到左手，把右手空出来。', en: 'You shift your broken blade to your left hand and leave the right one empty.' },
        pyromancer: { zh: '你把残卷翻到最后一页，那里本来是空的。', en: 'You turn your register to its last page, which was blank until now.' },
        bonewalker: { zh: '你把刻刀握在手里，没有数任何东西。', en: 'You hold your chisel and count nothing at all.' },
        ash_wanderer: { zh: '你胸口的火安静下来，像回到了水里。', en: 'The flame in your chest goes quiet, as if returned to water.' }
      },
      markAfter: 2,
      markLine: {
        save: { zh: '岸上有人替你点了一盏灯——薇尔没有食言。', en: 'Someone lights a lamp for you on the shore — Veil kept her word.' },
        slay: { zh: '岸上有一盏灯始终没有点起来。', en: 'One lamp on the shore never lights.' }
      }
    }
  };

  /* v3.4 BUG-01：V31Story 全节拍背景插画映射（复用 assets/story 既有正式插画，零新增美术）
     — BUG-01 修复：play / playBanquet（两处）/ playAfter 四处统一传 art，避免第一、二幕整章近黑无图 */
  var BEAT_ART = {
    a1_s0: 'assets/story/prologue_wanderer.webp',
    a1_s1: 'assets/story/prologue_gate.webp',
    a1_s2: 'assets/story/prologue_gate.webp',
    a1_s3: 'assets/story/act3_campfire.webp',
    a1_s4_pre: 'assets/story/side_knight.webp',
    a1_s4_post: 'assets/story/side_knight.webp',
    a1_s5: 'assets/story/side_morn.webp',
    a1_s6_pre: 'assets/story/end_crown.webp',
    a1_s6_post: 'assets/story/end_crown.webp',
    a1_s7: 'assets/story/prologue_throne.webp',
    a2_s1: 'assets/story/act3_campfire.webp',
    a2_s2: 'assets/story/side_vera.webp',
    a2_s3: 'assets/story/prologue_throne.webp',
    a2_s4_pre: 'assets/story/act3_belltower.webp',
    a2_s4_post: 'assets/story/act3_belltower.webp',
    a2_s5_pre: 'assets/story/prologue_throne.webp',
    a2_s5_post: 'assets/story/prologue_throne.webp',
    a2_s6: 'assets/story/prologue_throne.webp',
    a3_preboss: 'assets/story/prologue_throne.webp'
  };
  var BEAT_ART_FALLBACK = 'assets/story/prologue_wanderer.webp';
  Object.keys(BEAT_ART).forEach(function (id) { if (BEATS[id]) BEATS[id].art = BEAT_ART[id]; });
  function beatArt(beatId) { return BEAT_ART[beatId] || BEAT_ART_FALLBACK; }

  /* =========================================================
     4. 主角视角层
     ========================================================= */
  function heroName(heroId) { return HERO_NAME[heroId] || ''; }
  function heroNameEn(heroId) { return HERO_NAME_EN[heroId] || ''; }

  /** 单行视角改写：显式 pov 优先，其次把同伴名替换为「你」 */
  function povLine(line, heroId) {
    if (!line) return { zh: '', en: '' };
    var zh = line.zh || '';
    var en = line.en || '';
    if (!heroId || !HERO_NAME[heroId]) return { zh: zh, en: en };
    var ov = line.pov && line.pov[heroId];
    if (ov) return { zh: ov.zh || zh, en: ov.en || en };
    var name = HERO_NAME[heroId];
    if (zh.indexOf(name) >= 0) {
      zh = zh.split(name).join('你');
      zh = zh.replace(/[他她]/g, '你');
    }
    var nameEn = HERO_NAME_EN[heroId];
    if (nameEn && en.indexOf(nameEn) >= 0) en = en.split(nameEn).join('you');
    return { zh: zh, en: en };
  }

  /** 取某节拍在指定主角视角下的行序列（含 markLine / hero 主动台词） */
  function beatLines(beatId, heroId, ctx) {
    var beat = BEATS[beatId];
    if (!beat) return [];
    var c = ctx || {};
    var out = [];
    var base = beat.lines || [];
    var markLine = beat.markLine && beat.markLine[c.mark || ''];
    var markAfter = (typeof beat.markAfter === 'number') ? beat.markAfter : base.length - 1;
    base.forEach(function (ln, i) {
      out.push(povLine(ln, heroId));
      if (markLine && i === markAfter) out.push(povLine(markLine, heroId));
    });
    if (beat.hero && beat.hero[heroId]) out.push({ zh: beat.hero[heroId].zh, en: beat.hero[heroId].en });
    return out;
  }

  /** 第三幕（v30-story）文本的视角改写入口：key 形如 act3:interlude / side:vera / ending:shore */
  function getLine(key, heroId) {
    var s = String(key || '');
    var idx = -1;
    var base = s;
    var m = /^(.*):(\d+)$/.exec(s);
    if (m) { base = m[1]; idx = Number(m[2]); }
    var lines = null;
    if (BEATS[base]) {
      lines = beatLines(base, heroId, {});
    } else {
      var st = root && root.V30Story;
      if (!st) return null;
      var parts = base.split(':');
      if (parts[0] === 'act3' && st.NARRATION && st.NARRATION[parts[1]]) lines = st.NARRATION[parts[1]].lines;
      else if (parts[0] === 'side' && st.SIDE_DEFS && st.SIDE_DEFS[parts[1]]) lines = st.SIDE_DEFS[parts[1]].intro;
      else if (parts[0] === 'ending' && st.ENDINGS && st.ENDINGS[parts[1]]) lines = st.ENDINGS[parts[1]].lines;
    }
    if (!lines) return null;
    var resolved = lines.map(function (ln) { return povLine(ln, heroId); });
    if (idx >= 0) return resolved[idx] || null;
    return resolved;
  }

  /** 统计：视角层改写句数（白盒自检用） */
  function povRewriteCount() {
    var n = 0;
    Object.keys(BEATS).forEach(function (id) {
      var beat = BEATS[id];
      (beat.lines || []).forEach(function (ln) {
        if (ln.pov) n += Object.keys(ln.pov).length;
      });
      if (beat.markLine) Object.keys(beat.markLine).forEach(function (k) {
        var ml = beat.markLine[k];
        if (ml && ml.pov) n += Object.keys(ml.pov).length;
      });
      if (beat.hero) n += Object.keys(beat.hero).length;
    });
    return n;
  }

  /** 文本量统计（汉字数，不含标点外的英文） */
  function countZh(text) {
    var m = String(text || '').match(/[\u4e00-\u9fa5]/g);
    return m ? m.length : 0;
  }
  /** 单节拍汉字数；opts.all=true 时计入主角台词 / 选项 / 追加文本 / 标记行 */
  function beatZhCount(beatId, opts) {
    var beat = BEATS[beatId];
    if (!beat) return 0;
    var o = opts || {};
    var n = 0;
    (beat.lines || []).forEach(function (ln) { n += countZh(ln.zh); });
    if (o.all || o.withHero) {
      Object.keys(beat.hero || {}).forEach(function (h) { n += countZh(beat.hero[h].zh); });
    }
    if (o.all || o.withChoice) {
      if (beat.choice) {
        n += countZh(beat.choice.prompt);
        (beat.choice.options || []).forEach(function (opt) { n += countZh(opt.zh) + countZh(opt.desc); });
      }
      if (beat.second) {
        n += countZh(beat.second.prompt);
        (beat.second.options || []).forEach(function (opt) { n += countZh(opt.zh) + countZh(opt.desc); });
      }
      Object.keys(beat.answers || {}).forEach(function (k) {
        (beat.answers[k] || []).forEach(function (ln) { n += countZh(ln.zh); });
      });
    }
    if (o.all) {
      if (beat.markLine) Object.keys(beat.markLine).forEach(function (k) { n += countZh(beat.markLine[k].zh); });
      if (beat.after) {
        if (Array.isArray(beat.after)) beat.after.forEach(function (ln) { n += countZh(ln.zh); });
        else Object.keys(beat.after).forEach(function (k) { (beat.after[k] || []).forEach(function (ln) { n += countZh(ln.zh); }); });
      }
    }
    return n;
  }
  function chapterZhCount(chapter, opts) {
    return Object.keys(BEATS).filter(function (id) { return BEATS[id].chapter === chapter; })
      .reduce(function (sum, id) { return sum + beatZhCount(id, opts); }, 0);
  }

  /* =========================================================
     5. 浏览器播放器（复用 V30Story.runSequence）
     ========================================================= */
  var KICKER_EN = {
    '引子 · 无火祭坛': 'Prologue · The Fireless Altar',
    '第一战': 'First Battle', '战后': 'After the Battle', '第 2 层': 'Floor 2', '精英': 'Elite',
    '第 5 层': 'Floor 5', '首领 · 莫尔葛': 'Boss · Molge', '章末': 'End of Act',
    '幕间': 'Intermission', '第 1 层': 'Floor 1', '中段首领 · 永夜女皇': 'Mid-Boss · Eternal Night Queen',
    '首领 · 阿撒兹': 'Boss · Azaz', '最终首领': 'Final Boss'
  };
  function isEn() { return typeof document !== 'undefined' && document.body && document.body.classList.contains('lang-en'); }
  function tr(zh, en) { return isEn() ? (en || zh) : zh; }
  function rules() { return root && root.BattleRules ? root.BattleRules : null; }
  function runCharId(Run) { return (Run && Run.charId) || ''; }
  function runMark(Run) { return (Run && Run.act1Mark) || ''; }
  function runVeil(Run) { return (Run && Run.veilChoice) || ''; }

  function markRunSeen(Run, beatId) {
    if (!Run) return;
    if (!Run.story || typeof Run.story !== 'object') Run.story = { seen: {} };
    if (!Run.story.seen || typeof Run.story.seen !== 'object') Run.story.seen = {};
    Run.story.seen[beatId] = true;
  }
  function runSeen(Run, beatId) {
    return !!(Run && Run.story && Run.story.seen && Run.story.seen[beatId]);
  }

  /** 应用选项效果，返回结果文本 */
  function applyEffect(effect, Run, ctx) {
    var R = rules();
    var e = String(effect || '');
    var c = ctx || {};
    if (e === 'remember') { setRemember(true); return { zh: '你把那句话留在心里：钟楼下喊他一声。', en: 'You keep the words: call to him under the belltower.' }; }
    if (e === 'question') { return { zh: '你把疑问留给明日。钟楼会再问你一次。', en: 'You leave the question for tomorrow. The belltower will ask again.' }; }
    if (e.indexOf('page:') === 0) {
      var pid = e.slice(5);
      collectPage(pid);
      var pg = PAGES[pid];
      var lines = pg ? pg.lines : [];
      return {
        zh: '残页收录：' + (pg ? pg.title : pid) + '。' + (lines[0] ? lines[0].zh : ''),
        en: 'Page archived: ' + (pg ? pg.titleEn : pid) + '. ' + (lines[0] ? lines[0].en : '')
      };
    }
    if (e === 'none') return { zh: '你收回手，继续赶路。', en: 'You draw your hand back and walk on.' };
    if (e === 'act1Mark:self') {
      var r1 = R && R.applyAct1Mark ? R.applyAct1Mark(Run, 'self') : { ok: false };
      if (r1 && r1.ok) return { zh: '你在门框上刻下自己的名字：最大生命 -5，每场战斗首回合 +1 能量。', en: 'You carve your name on the gate: Max HP -5, +1 energy on the first turn of every battle.' };
      return { zh: '刻刀滑开了。', en: 'The chisel slips.' };
    }
    if (e === 'act1Mark:break') {
      var r2 = R && R.applyAct1Mark ? R.applyAct1Mark(Run, 'break') : { ok: false };
      if (r2 && r2.ok) return { zh: '你举起武器砸向内门。门后有东西醒了。', en: 'You raise your weapon and strike the gate. Something behind it wakes.' };
      return { zh: '门纹丝不动。', en: 'The gate does not move.' };
    }
    if (e === 'nameMolge') {
      if (Run) { if (!Run.story) Run.story = { seen: {} }; Run.story.namedMolge = true; }
      return { zh: '「莫尔葛。」你念出他的名字。', en: '"Molge." You speak his name.' };
    }
    if (e.indexOf('ask:') === 0) {
      var who = e.slice(4);
      var ans = (c.beat && c.beat.answers && c.beat.answers[who]) || [];
      return { zh: ans.map(function (l) { return l.zh; }).join(''), en: ans.map(function (l) { return l.en; }).join(' ') };
    }
    if (e.indexOf('veil:') === 0) {
      var vc = e.slice(5);
      var rv = R && R.applyVeilChoice ? R.applyVeilChoice(Run, vc) : { ok: false };
      recordVeil(vc);
      if (rv && rv.ok) return { zh: rv.text || '', en: rv.textEn || '' };
      return { zh: '她没有再说话。', en: 'She says nothing more.' };
    }
    return { zh: '', en: '' };
  }

  /**
   * 播放一个节拍。opts: { done, mark, force }
   * 返回 true 表示已接管流程（调用方应等待 done 回调）
   */
  function play(beatId, Run, opts) {
    var o = opts || {};
    var beat = BEATS[beatId];
    var st = root && root.V30Story;
    if (!beat) { if (o.done) o.done({}); return false; }
    if (!o.force && runSeen(Run, beatId)) { if (o.done) o.done({ skipped: true }); return false; }
    // 第一幕第 5 层内门旁壁画：进入节拍即自动收录莫恩残页（纯内容，不给数值）
    if (beat.autoPage && PAGE_IDS.indexOf(beat.autoPage) >= 0) {
      var beforePg = loadArchive();
      if (!beforePg.pages[beat.autoPage]) {
        collectPage(beat.autoPage);
        var pgDef = PAGES[beat.autoPage];
        try {
          if (root.V27 && typeof root.V27.showToast === 'function' && pgDef) {
            root.V27.showToast(tr('残页收录：', 'Page archived: ') + tr(pgDef.title, pgDef.titleEn), 'locked', false);
          }
        } catch (e) { /* 忽略 */ }
      }
    }
    if (!st || typeof st.runSequence !== 'function') { markRunSeen(Run, beatId); if (o.done) o.done({ noPlayer: true }); return false; }
    var heroId = runCharId(Run);
    var ctx = { mark: o.mark || runMark(Run), veil: runVeil(Run) };
    var lines = beatLines(beatId, heroId, ctx);
    // v3.2 Q7 / P1-02：首次流程压缩——序章 9 屏 → 2 屏，第一战 4 屏 → 2 屏（数据原文保留给图鉴 / 档案完整回放）
    var mergeLines = function (arr) {
      return arr.reduce(function (acc, ln) {
        return { zh: (acc.zh ? acc.zh + ' ' : '') + ln.zh, en: (acc.en ? acc.en + ' ' : '') + ln.en };
      }, { zh: '', en: '' });
    };
    if (beatId === 'a1_s0' && lines.length >= 9) {
      lines = [mergeLines([lines[0], lines[1], lines[4]]), mergeLines([lines[5], lines[6], lines[lines.length - 1]])];
    } else if (beatId === 'a1_s1' && lines.length >= 4) {
      lines = [mergeLines([lines[0], lines[1]]), mergeLines([lines[2], lines[lines.length - 1]])];
    }
    var cfg = {
      title: beat.title, titleEn: beat.titleEn, kicker: beat.kicker, kickerEn: KICKER_EN[beat.kicker] || beat.kicker, lines: lines,
      art: beat.art || beatArt(beatId),
      autoSkipKey: null,
      onFinish: function () { markRunSeen(Run, beatId); markSeen(beatId); },
      done: function (res) { if (o.done) o.done(res || {}); }
    };
    if (beat.choice) {
      var mkChoice = function (ch, exclude) {
        return {
          prompt: ch.prompt, promptEn: ch.promptEn,
          options: ch.options.filter(function (opt) { return !exclude || exclude.indexOf(opt.id) < 0; }).map(function (opt) {
            return {
              id: opt.id, zh: opt.zh, en: opt.en, desc: opt.desc, descEn: opt.descEn,
              onPick: function () { return applyEffect(opt.effect, Run, { beat: beat }); }
            };
          })
        };
      };
      cfg.choice = mkChoice(beat.choice);
      cfg.choiceHint = tr('选择写入本局记录', 'This choice is recorded for this run');
      cfg.choiceHintEn = 'This choice is recorded for this run';
    }
    return st.runSequence(cfg);
  }

  /** 假面宴会：两轮问话（3 选 2），第二轮排除已问过的人 */
  function playBanquet(Run, opts) {
    var o = opts || {};
    var beat = BEATS.a2_s3;
    var st = root && root.V30Story;
    if (!beat) { if (o.done) o.done({}); return false; }
    if (!o.force && runSeen(Run, 'a2_s3')) { if (o.done) o.done({ skipped: true }); return false; }
    if (!st || typeof st.runSequence !== 'function') { markRunSeen(Run, 'a2_s3'); if (o.done) o.done({ noPlayer: true }); return false; }
    var heroId = runCharId(Run);
    var lines = beatLines('a2_s3', heroId, {});
    var asked = [];
    var done = function () { markRunSeen(Run, 'a2_s3'); markSeen('a2_s3'); if (o.done) o.done({}); };
    var second = function () {
      if (asked.length >= 2) { done(); return; }   // 只问两个人：3 选 2
      var remain = beat.second.options.filter(function (x) { return asked.indexOf(x.id) < 0; });
      if (!remain.length) { done(); return; }
      st.runSequence({
        title: beat.title, titleEn: beat.titleEn, kicker: beat.kicker, kickerEn: KICKER_EN[beat.kicker] || beat.kicker, lines: [],
        art: beatArt('a2_s3'),
        choice: {
          prompt: beat.second.prompt, promptEn: beat.second.promptEn,
          options: remain.map(function (opt) {
            return {
              id: opt.id, zh: opt.zh, en: opt.en, desc: opt.desc, descEn: opt.descEn,
              onPick: function () { asked.push(opt.id); return applyEffect('ask:' + opt.id, Run, { beat: beat }); }
            };
          })
        },
        choiceHint: tr('你可以问两个人', 'You may question two people'),
        onFinish: function () { second(); },
        done: function () { /* 由 onFinish 接力 */ }
      });
    };
    st.runSequence({
      title: beat.title, titleEn: beat.titleEn, kicker: beat.kicker, kickerEn: KICKER_EN[beat.kicker] || beat.kicker, lines: lines,
      art: beatArt('a2_s3'),
      choice: {
        prompt: beat.choice.prompt, promptEn: beat.choice.promptEn,
        options: beat.choice.options.map(function (opt) {
          return {
            id: opt.id, zh: opt.zh, en: opt.en, desc: opt.desc, descEn: opt.descEn,
            onPick: function () { asked.push(opt.id); return applyEffect('ask:' + opt.id, Run, { beat: beat }); }
          };
        })
      },
      choiceHint: tr('你可以问两个人', 'You may question two people'),
      onFinish: function () { second(); },
      done: function () { /* 由 onFinish 接力 */ }
    });
    return true;
  }

  /** 念名之后的追加文本（莫尔葛消散 / 薇尔结局）；v3.3.1 BUG-15：opts 兼容直接传 done 回调函数 */
  function playAfter(beatId, key, Run, opts) {
    var o = (typeof opts === 'function') ? { done: opts } : (opts || {});
    var beat = BEATS[beatId];
    var st = root && root.V30Story;
    var lines = beat && beat.after ? (key && beat.after[key] ? beat.after[key] : beat.after) : null;
    if (!lines) { if (o.done) o.done({}); return false; }
    if (!st || typeof st.runSequence !== 'function') { if (o.done) o.done({ noPlayer: true }); return false; }
    var heroId = runCharId(Run);
    return st.runSequence({
      title: beat.title, titleEn: beat.titleEn, kicker: beat.kicker, kickerEn: KICKER_EN[beat.kicker] || beat.kicker,
      lines: lines.map(function (ln) { return povLine(ln, heroId); }),
      art: beatArt(beatId),
      onFinish: function () { markSeen(beatId + ':after'); },
      done: function () { if (o.done) o.done({}); }
    });
  }

  /* =========================================================
     6. 导出
     ========================================================= */
  return {
    KEY: KEY, VERSION: VERSION, HERO_IDS: HERO_IDS, HERO_NAME: HERO_NAME, PAGE_IDS: PAGE_IDS,
    BEATS: BEATS, BEAT_ART: BEAT_ART, beatArt: beatArt, PAGES: PAGES, SHORT_STORY: SHORT_STORY,
    emptyArchive: emptyArchive, normalizeArchive: normalizeArchive, loadArchive: loadArchive, saveArchive: saveArchive,
    markSeen: markSeen, isSeen: isSeen, setRemember: setRemember, hasRemember: hasRemember,
    collectPage: collectPage, pageCount: pageCount, recordVeil: recordVeil,
    povLine: povLine, beatLines: beatLines, getLine: getLine, povRewriteCount: povRewriteCount,
    countZh: countZh, beatZhCount: beatZhCount, chapterZhCount: chapterZhCount,
    markRunSeen: markRunSeen, runSeen: runSeen,
    play: play, playBanquet: playBanquet, playAfter: playAfter, applyEffect: applyEffect
  };
});
